// Pakaian prosedural & skala tulang (CLAUDE.md §6). Daftar potongan per karakter ada di
// src/combat/data/characters.json → pakaian; warna = slot palet karakter.
//
// Rig model (GltfRig): tiap potongan dibuat dari bentuk badan pada pose ikat — penampang badan per ketinggian
// (fungsi tumpu: jarak terjauh verteks badan ke tiap arah) — lalu menjadi SkinnedMesh pada kerangka badan yang sama,
// dengan bobot tulang per verteks (kain mengikuti panggul–paha–betis, ikat kepala mengikuti Head, rompi menyalin bobot
// kulit di bawahnya). Karena diukur dari badan, potongan yang sama pas di badan pria/wanita dan proporsi apa pun.
// Rig placeholder: bentuk sederhana yang kaku di sendi placeholder.
//
// Jenis: kainJarik, sarung, celanaPangsi, rompi, kebaya, iket, blangkon, sanggul, kuncir, kepang, selendang, sabuk, gelang;
// hiasan: liontin, pelindungBahu, kubahBahu, bintangRambut, rambutKasar.
import * as THREE from 'three';
import { makeToon, smoothNormalGeometry, outlineMat } from '../fx/toon.js';
import { paletteColor } from './palette.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), FWD = V(0, 0, 1), LEFT = V(1, 0, 0); // ruang ikat: Y atas, menghadap +Z, kiri karakter = +X
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const TORSO = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'];
const geoCache = new Map(); // id karakter|badan → potongan geometri (dipakai bersama semua rig karakter itu)

// ---------------------------------------------------------------------------
// Skala tulang

/**
 * Skala tulang rig model (seragam, tidak dianimasikan klip): tinggi = seluruh model; badan = dada (spine_02, leher
 * dikembalikan); bahu = tulang selangka (bahu melebar & membesar); lengan = lengan atas → tangan; kaki = paha → kaki;
 * kepala = Head. Senjata diberi skala balik agar ukurannya tetap (weapons.json → jangkauan).
 */
export function applyBoneScale(rig, s) {
  const b = rig.bones;
  const set = (n, v) => { if (b[n] && Math.abs(v - 1) > 1e-4) b[n].scale.setScalar(v); };
  rig.model.scale.setScalar(s.tinggi);
  set('spine_02', s.badan); set('neck_01', 1 / s.badan);
  set('clavicle_l', s.bahu / s.badan); set('clavicle_r', s.bahu / s.badan);
  set('upperarm_l', s.lengan / s.bahu); set('upperarm_r', s.lengan / s.bahu);
  set('Head', s.kepala);
  set('thigh_l', s.kaki); set('thigh_r', s.kaki);
  rig.weaponScale = 1 / (s.tinggi * s.lengan);
}

// ---------------------------------------------------------------------------
// Bentuk badan pada pose ikat

class BodyShape {
  /** bodies = SkinnedMesh badan (tanpa mata/alis), hair = Mesh rambut anak tulang Head (ruang lokal Head). */
  constructor(bodies, hair, skeleton) {
    this.skeleton = skeleton;
    this.names = skeleton.bones.map((b) => b.name);
    this.idx = Object.fromEntries(this.names.map((n, i) => [n, i]));
    this.J = {}; this.JM = {};
    skeleton.boneInverses.forEach((m, i) => {
      const w = m.clone().invert();
      this.JM[this.names[i]] = w;
      this.J[this.names[i]] = V().setFromMatrixPosition(w);
    });
    const P = [], N = [], B = [], SI = [], SW = [];
    const p = V(), n = V(), nm = new THREE.Matrix3();
    this.main = null;
    for (const mesh of bodies) {
      const g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal;
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const map = mesh.skeleton.bones.map((bn) => this.idx[bn.name] ?? 0);
      nm.getNormalMatrix(mesh.bindMatrix);
      const start = P.length / 3;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
        let best = 0, bw = -1;
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k), j = map[si.getComponent(i, k)];
          SI.push(j); SW.push(w);
          if (w > bw) { bw = w; best = j; }
        }
        B.push(best);
      }
      if (!this.main || pos.count > this.main.count) this.main = { mesh, start, count: pos.count };
    }
    // Rambut (kaku di Head): ruang lokal Head → ruang ikat.
    this.hairStart = P.length / 3;
    if (hair) {
      const pos = hair.geometry.attributes.position, nor = hair.geometry.attributes.normal;
      const HM = this.JM.Head; nm.getNormalMatrix(HM);
      const h = this.idx.Head;
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(HM);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); SI.push(h, 0, 0, 0); SW.push(1, 0, 0, 0); B.push(h);
      }
    }
    this.n = P.length / 3;
    this.P = new Float32Array(P); this.N = new Float32Array(N);
    this.B = Int16Array.from(B); this.SI = Uint16Array.from(SI); this.SW = Float32Array.from(SW);
    this._grid();
  }

  set(names) { return new Set(names.map((n) => this.idx[n]).filter((i) => i != null)); }

  _grid() {
    const C = 0.05, g = new Map();
    for (let i = 0; i < this.n; i++) {
      const k = `${Math.floor(this.P[i * 3] / C)},${Math.floor(this.P[i * 3 + 1] / C)},${Math.floor(this.P[i * 3 + 2] / C)}`;
      let a = g.get(k); if (!a) g.set(k, a = []); a.push(i);
    }
    this.cell = C; this.grid = g;
  }

  /** Verteks badan terdekat (bila `set`, hanya yang tulang dominannya di set). */
  nearest(p, set) {
    const C = this.cell, cx = Math.floor(p.x / C), cy = Math.floor(p.y / C), cz = Math.floor(p.z / C);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 3 && best < 0; r++) {
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy), Math.abs(z - cz)) !== r) continue;
        const a = this.grid.get(`${x},${y},${z}`); if (!a) continue;
        for (const i of a) {
          if (set && !set.has(this.B[i])) continue;
          const dx = this.P[i * 3] - p.x, dy = this.P[i * 3 + 1] - p.y, dz = this.P[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz;
          if (d < bd) { bd = d; best = i; }
        }
      }
    }
    if (best < 0) {
      for (let i = 0; i < this.n; i++) {
        if (set && !set.has(this.B[i])) continue;
        const dx = this.P[i * 3] - p.x, dy = this.P[i * 3 + 1] - p.y, dz = this.P[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  }

  /**
   * Penampang: untuk verteks (tulang di `set`) dengan t = (p−o)·a di [t0, t1], jarak terjauh ke arah
   * cos θ·r + sin θ·b untuk K sudut (θ = 0 → r). Celah diisi tetangga, lalu dihaluskan.
   */
  section(o, a, r, b, t0, t1, K, set, min = 0.02) {
    const R = new Float32Array(K).fill(-Infinity);
    const cs = new Float32Array(K), sn = new Float32Array(K);
    for (let k = 0; k < K; k++) { cs[k] = Math.cos(TAU * k / K); sn[k] = Math.sin(TAU * k / K); }
    const P = this.P;
    for (let i = 0; i < this.n; i++) {
      if (set && !set.has(this.B[i])) continue;
      const x = P[i * 3] - o.x, y = P[i * 3 + 1] - o.y, z = P[i * 3 + 2] - o.z;
      const t = x * a.x + y * a.y + z * a.z;
      if (t < t0 || t > t1) continue;
      const u = x * r.x + y * r.y + z * r.z, v = x * b.x + y * b.y + z * b.z;
      for (let k = 0; k < K; k++) { const d = u * cs[k] + v * sn[k]; if (d > R[k]) R[k] = d; }
    }
    for (let k = 0; k < K; k++) if (!(R[k] > min)) R[k] = min;
    return smoothRing(R, 2);
  }

  /** Bobot tulang verteks badan terdekat → [[indeks, bobot], …]. */
  weightsAt(p, set) {
    const i = this.nearest(p, set);
    if (i < 0) return [[this.idx.pelvis ?? 0, 1]];
    const out = [];
    for (let k = 0; k < 4; k++) if (this.SW[i * 4 + k] > 0.01) out.push([this.SI[i * 4 + k], this.SW[i * 4 + k]]);
    return out.length ? out : [[this.B[i], 1]];
  }
}

function smoothRing(R, passes) {
  const K = R.length;
  for (let s = 0; s < passes; s++) {
    const c = R.slice();
    for (let k = 0; k < K; k++) R[k] = 0.25 * c[(k + K - 1) % K] + 0.5 * c[k] + 0.25 * c[(k + 1) % K];
  }
  return R;
}

// ---------------------------------------------------------------------------
// Penyusun geometri: potongan = posisi, normal, uv, bobot tulang (4 per verteks), indeks.

class Piece {
  constructor(look) { this.look = look; this.p = []; this.uv = []; this.w = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, u, v, w) { this.p.push(p.x, p.y, p.z); this.uv.push(u, v); this.w.push(w); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
}

/** Bobot → 4 indeks + 4 bobot dinormalkan (dipotong ke 4 terbesar). */
function pack(ws) {
  const s = ws.filter((x) => x[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tot = s.reduce((a, x) => a + x[1], 0) || 1;
  const si = [0, 0, 0, 0], sw = [0, 0, 0, 0];
  s.forEach((x, k) => { si[k] = x[0]; sw[k] = x[1] / tot; });
  if (!s.length) sw[0] = 1;
  return [si, sw];
}

/** Tabung dari cincin { o, r, b, R, m }: verteks o + (cos θ r + sin θ b)(R + m). Lilitan ditutup (θ = 0 dan 2π). */
function tube(pc, rings, K, weightFn, { vScale = 1, flip = false, vNorm = false } = {}) {
  const base = pc.count;
  let vAcc = 0, prev = null;
  rings.forEach((g, j) => {
    const c0 = V().copy(g.o);
    if (prev) vAcc += c0.distanceTo(prev) * vScale;
    prev = c0;
    for (let k = 0; k <= K; k++) {
      const th = TAU * k / K, kk = k % K;
      const m = typeof g.m === 'number' ? g.m : g.m[kk];
      const d = V().copy(g.r).multiplyScalar(Math.cos(th)).addScaledVector(g.b, Math.sin(th));
      const p = V().copy(g.o).addScaledVector(d, g.R[kk] + m);
      pc.vert(p, k / K, vAcc, weightFn(p, j, kk));
    }
  });
  if (vNorm && vAcc > 0) for (let i = base; i < pc.count; i++) pc.uv[i * 2 + 1] /= vAcc; // v: 0 = atas, 1 = bawah
  for (let j = 0; j < rings.length - 1; j++) {
    for (let k = 0; k < K; k++) {
      const a = base + j * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1;
      if (flip) { pc.tri(a, b, c); pc.tri(b, d, c); } else { pc.tri(a, c, b); pc.tri(b, c, d); }
    }
  }
}

/** Bola elips (sumbu dunia) kaku pada satu tulang. */
function ellipsoid(pc, c, rx, ry, rz, bone, seg = 10, rows = 7, rot = null) {
  const base = pc.count, w = [[bone, 1]];
  for (let j = 0; j <= rows; j++) {
    const ph = Math.PI * j / rows;
    for (let k = 0; k <= seg; k++) {
      const th = TAU * k / seg;
      const d = V(Math.sin(ph) * Math.sin(th) * rx, Math.cos(ph) * ry, Math.sin(ph) * Math.cos(th) * rz);
      if (rot) d.applyQuaternion(rot);
      pc.vert(d.add(c), k / seg, j / rows, w);
    }
  }
  for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) {
    const a = base + j * (seg + 1) + k, b = a + 1, cc = a + seg + 1, d = cc + 1;
    pc.tri(a, cc, b); pc.tri(b, cc, d);
  }
}

/** Polihedron kecil (oktahedron/dodekahedron) kaku pada satu tulang. */
function gem(pc, c, size, bone, kind = 'okta', rot = null, scale = null) {
  const g = kind === 'dodeka' ? new THREE.DodecahedronGeometry(size) : new THREE.OctahedronGeometry(size);
  const ng = g.toNonIndexed(), pos = ng.attributes.position, base = pc.count, w = [[bone, 1]];
  const p = V();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    if (scale) p.multiply(scale);
    if (rot) p.applyQuaternion(rot);
    pc.vert(p.add(c), 0.5, 0.5, w);
  }
  for (let i = 0; i < pos.count; i += 3) pc.tri(base + i, base + i + 1, base + i + 2);
  g.dispose(); ng.dispose();
}

/** Kerucut kecil (jumbai rambut kasar) dari titik dasar c ke arah d. */
function cone(pc, c, d, len, rad, bone, seg = 5) {
  const w = [[bone, 1]], base = pc.count;
  const a = V().copy(d).normalize();
  const t1 = Math.abs(a.y) < 0.9 ? V().crossVectors(a, UP).normalize() : V().crossVectors(a, LEFT).normalize();
  const t2 = V().crossVectors(a, t1);
  for (let k = 0; k <= seg; k++) {
    const th = TAU * k / seg;
    pc.vert(V().copy(c).addScaledVector(t1, Math.cos(th) * rad).addScaledVector(t2, Math.sin(th) * rad).addScaledVector(a, -0.01), k / seg, 0, w);
  }
  const tip = pc.vert(V().copy(c).addScaledVector(a, len), 0.5, 1, w);
  for (let k = 0; k < seg; k++) pc.tri(base + k, base + k + 1, tip);
}

/** Pita (strip) di sepanjang titik-titik `pts`, lebar ke arah `side` per titik. */
function ribbon(pc, pts, sides, width, weightFn) {
  const base = pc.count;
  let vAcc = 0;
  pts.forEach((p, i) => {
    if (i) vAcc += p.distanceTo(pts[i - 1]);
    const s = sides[i];
    pc.vert(V().copy(p).addScaledVector(s, -width / 2), 0, vAcc, weightFn(p, i));
    pc.vert(V().copy(p).addScaledVector(s, width / 2), 1, vAcc, weightFn(p, i));
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = base + i * 2;
    pc.tri(a, a + 2, a + 1); pc.tri(a + 1, a + 2, a + 3);
  }
}

// ---------------------------------------------------------------------------
// Potongan pakaian (rig model). S = BodyShape, it = entri characters.json.

/** Titik pada rantai tulang kaki (paha → betis → kaki) pada ketinggian y. */
function legPoint(J, side, y) {
  const a = J['thigh_' + side], b = J['calf_' + side], c = J['foot_' + side];
  if (y >= b.y) return V().lerpVectors(b, a, clamp01((y - b.y) / (a.y - b.y)));
  return V().lerpVectors(c, b, clamp01((y - c.y) / (b.y - c.y)));
}

/** Bobot kain di pinggul–kaki: panggul di atas pangkal paha, paha kiri/kanan menurut sisi, betis di bawah lutut. */
function skirtWeights(S, yHip, yKnee, yAnkle) {
  const I = S.idx;
  return (p) => {
    const s = smooth(-0.06, 0.06, p.x); // 1 = kiri (+X)
    if (p.y >= yHip) return [[I.pelvis, 1]];
    const t = clamp01((yHip - p.y) / Math.max(0.05, yHip - yKnee)) * 0.92;
    if (p.y >= yKnee) return [[I.pelvis, 1 - t], [I.thigh_l, t * s], [I.thigh_r, t * (1 - s)]];
    const u = clamp01((yKnee - p.y) / Math.max(0.05, yKnee - yAnkle)) * 0.85;
    return [[I.thigh_l, (1 - u) * s], [I.thigh_r, (1 - u) * (1 - s)], [I.calf_l, u * s], [I.calf_r, u * (1 - s)]];
  };
}

/** Kain lilit dari pinggang ke `bawah` (0 = mata kaki, 1 = pangkal paha): sarung & kain jarik. */
function wrapSkirt(S, it, look, { roll = false, wiru = false } = {}) {
  const J = S.J, pc = new Piece(look);
  const K = 28;
  const yHip = (J.thigh_l.y + J.thigh_r.y) / 2, yKnee = (J.calf_l.y + J.calf_r.y) / 2, yAnkle = (J.foot_l.y + J.foot_r.y) / 2;
  const yTop = lerp(J.pelvis.y, J.spine_01.y, 0.62) + (it.atas ?? 0);
  const yBot = lerp(yAnkle + 0.02, yHip, it.bawah ?? 0.5);
  const set = S.set(['pelvis', 'spine_01', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r']);
  const zc = (J.pelvis.z + J.spine_01.z) / 2;
  const rows = Math.max(4, Math.round((yTop - yBot) / 0.06));
  const flare = it.kembang ?? 0.03, m0 = it.longgar ?? 0.018;
  const rings = [];
  let prev = null;
  for (let j = 0; j <= rows; j++) {
    const y = lerp(yTop, yBot, j / rows), t = j / rows;
    const o = V(0, y, zc);
    const R = S.section(o, UP, FWD, LEFT, -0.04, 0.04, K, set);
    if (prev) for (let k = 0; k < K; k++) R[k] = Math.max(R[k], prev[k] - (it.ketat ? 0.02 : 0.002)); // kain tidak masuk ke sela kaki
    prev = R;
    let m = m0 + flare * t * t;
    if (wiru) {
      // Wiru: lipatan berderet di depan agak ke kiri.
      const mm = new Float32Array(K);
      for (let k = 0; k < K; k++) { const th = TAU * k / K; const dth = Math.atan2(Math.sin(th - 0.35), Math.cos(th - 0.35)); mm[k] = m + (Math.abs(dth) < 0.3 ? 0.006 * (k % 2 ? 1 : -1) * (1 - Math.abs(dth) / 0.3) : 0); }
      m = mm;
    }
    rings.push({ o, r: FWD, b: LEFT, R, m });
  }
  const wf = skirtWeights(S, yHip, yKnee, yAnkle);
  tube(pc, rings, K, (p) => wf(p), { vNorm: true });
  if (roll) {
    // Gulungan sarung di pinggang.
    const R0 = rings[0].R, o = rings[0].o;
    const ring = (dy, dm) => ({ o: V(o.x, o.y + dy, o.z), r: FWD, b: LEFT, R: R0, m: m0 + dm });
    tube(pc, [ring(0.035, 0.004), ring(0.02, 0.02), ring(0, 0.022), ring(-0.018, 0.006)], K, () => [[S.idx.pelvis, 1]]);
  }
  return pc;
}

function sabuk(S, it, look) {
  const J = S.J, pc = new Piece(look), K = 28;
  const y = lerp(J.pelvis.y, J.spine_01.y, 0.62) + 0.012 + (it.atas ?? 0), h = it.tinggi ?? 0.06;
  const zc = (J.pelvis.z + J.spine_01.z) / 2;
  const set = S.set(['pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r']);
  const o = V(0, y, zc);
  const R = S.section(o, UP, FWD, LEFT, -h / 2 - 0.02, h / 2 + 0.02, K, set);
  const m = 0.03;
  const ring = (dy, dm) => ({ o: V(0, y + dy, zc), r: FWD, b: LEFT, R, m: m + dm });
  const torso = S.set(['pelvis', 'spine_01']);
  tube(pc, [ring(h / 2, -0.004), ring(h / 2 - 0.006, 0), ring(-h / 2 + 0.006, 0), ring(-h / 2, -0.004)], K, (p) => S.weightsAt(p, torso));
  // Simpul + dua ujung menjuntai di sisi depan.
  const sx = it.simpul === 'kanan' ? -1 : 1;
  const th = sx * 0.75, k = Math.round(((th + TAU) % TAU) / TAU * K) % K;
  const dir = V(Math.sin(th), 0, Math.cos(th));
  const c = V(0, y, zc).addScaledVector(dir, R[k] + m + 0.02);
  const pel = S.idx.pelvis;
  ellipsoid(pc, c, 0.032, 0.03, 0.022, pel, 8, 5);
  for (const [dx, len] of [[-0.02, 0.16], [0.022, 0.12]]) {
    const pts = [], sides = [];
    for (let i = 0; i <= 4; i++) {
      pts.push(V().copy(c).addScaledVector(dir, 0.01 + i * 0.006).add(V(dx * sx + sx * i * 0.006, -i * len / 4, 0)));
      sides.push(V(dir.z, 0, -dir.x));
    }
    ribbon(pc, pts, sides, 0.04, () => [[pel, 1]]);
  }
  return pc;
}

function celanaPangsi(S, it, look) {
  const J = S.J, pc = new Piece(look), I = S.idx, K = 20;
  const yHip = (J.thigh_l.y + J.thigh_r.y) / 2, yKnee = (J.calf_l.y + J.calf_r.y) / 2, yAnkle = (J.foot_l.y + J.foot_r.y) / 2;
  const loose = it.longgar ?? 0.035;
  // Bagian pinggul (melingkari kedua paha).
  const yTop = lerp(J.pelvis.y, J.spine_01.y, 0.55), yCr = yHip - 0.1;
  const zc = (J.pelvis.z + J.spine_01.z) / 2;
  const setH = S.set(['pelvis', 'spine_01', 'thigh_l', 'thigh_r']);
  const rings = [];
  for (let j = 0; j <= 4; j++) {
    const y = lerp(yTop, yCr, j / 4);
    rings.push({ o: V(0, y, zc), r: FWD, b: LEFT, R: S.section(V(0, y, zc), UP, FWD, LEFT, -0.035, 0.035, 28, setH), m: 0.014 + loose * 0.5 * j / 4 });
  }
  tube(pc, rings, 28, skirtWeights(S, yHip, yKnee, yAnkle));
  // Kaki celana: lebar, sampai `ujung` (0 = lutut, 1 = mata kaki).
  const yHem = lerp(yKnee, yAnkle + 0.03, it.ujung ?? 0.7);
  for (const side of ['l', 'r']) {
    const set = S.set(['thigh_' + side, 'calf_' + side]);
    const legR = [], n = Math.max(6, Math.round((yHip - 0.02 - yHem) / 0.07));
    let rKnee = 0;
    for (let j = 0; j <= n; j++) {
      const y = lerp(yHip - 0.03, yHem, j / n);
      const o = legPoint(J, side, y);
      const R = S.section(o, UP, FWD, LEFT, -0.035, 0.035, K, set);
      const mean = R.reduce((a, x) => a + x, 0) / K;
      if (y > yKnee) rKnee = mean;
      else for (let k = 0; k < K; k++) R[k] = Math.max(R[k], rKnee * 0.82); // kaki celana tetap lebar di bawah lutut
      legR.push({ o, r: FWD, b: LEFT, R, m: loose * (0.75 + 0.5 * j / n) });
    }
    const T = I['thigh_' + side], C = I['calf_' + side];
    tube(pc, legR, K, (p) => {
      const c = smooth(yKnee + 0.07, yKnee - 0.07, p.y);
      const h = smooth(yHip - 0.12, yHip + 0.02, p.y) * 0.5;
      return [[I.pelvis, h], [T, (1 - c) * (1 - h)], [C, c * (1 - h)]];
    });
  }
  return pc;
}

/** Rompi: kulit badan bagian torso disalin, dipotong (bukaan depan, lubang lengan, leher, pinggang), digeser keluar. */
function rompi(S, it, look) {
  const J = S.J, pc = new Piece(look);
  const mesh = S.main.mesh, g = mesh.geometry, start = S.main.start, idx = g.index;
  const yBot = lerp(J.pelvis.y, J.spine_01.y, 0.55) + (it.bawah ?? 0), yNeck = J.neck_01.y - 0.03;
  const zc = J.spine_02.z, open = it.bukaan ?? 0.055;
  const torso = S.set(TORSO);
  const sh = { l: V().copy(J.upperarm_l).add(V(-0.01, -0.02, 0)), r: V().copy(J.upperarm_r).add(V(0.01, -0.02, 0)) };
  const rArm = it.lubangLengan ?? 0.115;
  const field = (i) => {
    const x = S.P[i * 3], y = S.P[i * 3 + 1], z = S.P[i * 3 + 2];
    if (!torso.has(S.B[i]) && y > yBot + 0.04) return -0.05;
    const w = open + (yNeck - y) * 0.12; // bukaan melebar ke bawah
    const front = Math.max(Math.abs(x) - w, zc + 0.02 - z);
    const p = V(x, y, z);
    return Math.min(y - yBot, yNeck - y, p.distanceTo(sh.l) - rArm, p.distanceTo(sh.r) - rArm, front);
  };
  const F = new Float32Array(S.main.count);
  for (let i = 0; i < S.main.count; i++) F[i] = field(start + i);
  const tebal = it.tebal ?? 0.014;
  const out = (i) => V(S.P[i * 3] + S.N[i * 3] * tebal, S.P[i * 3 + 1] + S.N[i * 3 + 1] * tebal, S.P[i * 3 + 2] + S.N[i * 3 + 2] * tebal);
  const wOf = (i) => { const w = []; for (let k = 0; k < 4; k++) w.push([S.SI[i * 4 + k], S.SW[i * 4 + k]]); return w; };
  const vmap = new Map();
  const vtx = (i) => { let v = vmap.get(i); if (v == null) { v = pc.vert(out(start + i), 0, 0, wOf(start + i)); vmap.set(i, v); } return v; };
  const cut = (a, b) => { // verteks baru di titik nol medan pada rusuk a–b
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    let v = vmap.get(key);
    if (v == null) {
      const t = F[a] / (F[a] - F[b]);
      const pa = out(start + a), pb = out(start + b);
      v = pc.vert(pa.lerp(pb, t), 0, 0, wOf(start + (t < 0.5 ? a : b)));
      vmap.set(key, v);
    }
    return v;
  };
  for (let t = 0; t < idx.count; t += 3) {
    const tri = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
    const ins = tri.map((i) => F[i] >= 0);
    const n = ins.filter(Boolean).length;
    if (n === 0) continue;
    if (n === 3) { pc.tri(vtx(tri[0]), vtx(tri[1]), vtx(tri[2])); continue; }
    // Putar agar urutan tetap (winding) dan verteks "tunggal" di depan.
    for (let r = 0; r < 3; r++) {
      const a = tri[r], b = tri[(r + 1) % 3], c = tri[(r + 2) % 3];
      const ia = F[a] >= 0, ib = F[b] >= 0, ic = F[c] >= 0;
      if (n === 1 && ia) { pc.tri(vtx(a), cut(a, b), cut(a, c)); break; }
      if (n === 2 && !ia && ib && ic) { const ab = cut(a, b), ac = cut(a, c); pc.tri(ab, vtx(b), vtx(c)); pc.tri(ab, vtx(c), ac); break; }
    }
  }
  return pc;
}

/** Selendang: pita miring dari bahu `sisi` menyilang ke pinggul seberang, simpul + dua ujung menjuntai. */
function selendang(S, it, look) {
  const J = S.J, pc = new Piece(look), K = 40;
  const sx = it.sisi === 'kanan' ? -1 : 1;
  const A = V().copy(J['clavicle_' + (sx > 0 ? 'l' : 'r')]).lerp(J['upperarm_' + (sx > 0 ? 'l' : 'r')], 0.55).add(V(0, 0.07, 0));
  const B = V().copy(J['thigh_' + (sx > 0 ? 'r' : 'l')]).add(V(-sx * 0.06, 0.09, 0));
  const along = V().subVectors(A, B).normalize();
  const n = V().crossVectors(along, FWD).normalize(); // normal bidang pita
  const o = V().addVectors(A, B).multiplyScalar(0.5); o.z = J.spine_02.z;
  const b = V().crossVectors(n, FWD).normalize();
  const set = S.set(TORSO);
  const R = S.section(o, n, FWD, b, -0.03, 0.03, K, set);
  const m = it.longgar ?? 0.02, w = it.lebar ?? 0.075;
  const pts = [], sides = [];
  for (let k = 0; k <= K; k++) {
    const th = TAU * k / K, d = V().copy(FWD).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
    pts.push(V().copy(o).addScaledVector(d, R[k % K] + m)); sides.push(n);
  }
  ribbon(pc, pts, sides, w, (p) => S.weightsAt(p, set));
  // Simpul di pinggul seberang + dua ujung menjuntai.
  let low = 0; for (let k = 1; k < K; k++) if (pts[k].y < pts[low].y && pts[k].z > o.z - 0.02) low = k;
  const c = V().copy(pts[low]).add(V(0, 0, 0.012));
  const pel = S.idx.pelvis, th = S.idx[sx > 0 ? 'thigh_r' : 'thigh_l'];
  ellipsoid(pc, c, 0.035, 0.035, 0.025, pel, 8, 5);
  const len = it.ekor ?? 0.4;
  for (const off of [-0.025, 0.03]) {
    const tp = [], ts = [];
    for (let i = 0; i <= 6; i++) {
      tp.push(V().copy(c).add(V(-sx * (off + i * 0.008), -0.02 - i * len / 6, 0.012 + i * 0.004)));
      ts.push(V(1, 0, -0.15).normalize());
    }
    ribbon(pc, tp, ts, w * 0.8, (p) => { const k = clamp01((c.y - p.y) / len); return [[pel, 1 - k * 0.6], [th, k * 0.6]]; });
  }
  return pc;
}

function gelang(S, it, look) {
  const J = S.J, pc = new Piece(look), K = 16;
  const sides = it.sisi === 'kiri' ? ['l'] : it.sisi === 'kanan' ? ['r'] : ['l', 'r'];
  for (const s of sides) {
    const a0 = J['lowerarm_' + s], a1 = J['hand_' + s];
    const ax = V().subVectors(a1, a0); const L = ax.length(); ax.normalize();
    const r = Math.abs(ax.y) < 0.9 ? V().crossVectors(ax, UP).normalize() : V().crossVectors(ax, FWD).normalize();
    const b = V().crossVectors(ax, r);
    const set = S.set(['lowerarm_' + s]);
    const t = (it.letak ?? 0.84) * L, h = it.lebar ?? 0.04;
    const o = V().copy(a0).addScaledVector(ax, t);
    const R = S.section(o, ax, r, b, -h / 2 - 0.01, h / 2 + 0.01, K, set, 0.02);
    const bone = S.idx['lowerarm_' + s];
    const ring = (dt, dm) => ({ o: V().copy(o).addScaledVector(ax, dt), r, b, R, m: 0.01 + dm });
    tube(pc, [ring(-h / 2, -0.003), ring(-h / 2 + 0.005, 0.003), ring(h / 2 - 0.005, 0.003), ring(h / 2, -0.003)], K, () => [[bone, 1]], { flip: true });
  }
  return pc;
}

/** Pusat & jari-jari kepala (verteks Head + rambut) untuk penutup kepala. */
function headFrame(S) {
  const set = S.set(['Head']);
  let minY = Infinity, maxY = -Infinity, cx = 0, cz = 0, n = 0;
  for (let i = 0; i < S.n; i++) {
    if (!set.has(S.B[i])) continue;
    const y = S.P[i * 3 + 1]; if (y > maxY) maxY = y; if (y < minY) minY = y;
  }
  const yEye = lerp(minY, maxY, 0.55);
  for (let i = 0; i < S.n; i++) {
    if (!set.has(S.B[i]) || S.P[i * 3 + 1] < yEye) continue;
    cx += S.P[i * 3]; cz += S.P[i * 3 + 2]; n++;
  }
  return { set, top: maxY, bottom: minY, c: V(cx / n, yEye, cz / n), H: maxY - minY };
}

/** Jarak terjauh verteks kepala dari c searah d (kerucut ±ang). */
function headReach(S, hf, c, d, ang = 0.3) {
  const cosA = Math.cos(ang);
  let best = 0.05;
  for (let i = 0; i < S.n; i++) {
    if (!hf.set.has(S.B[i])) continue;
    const x = S.P[i * 3] - c.x, y = S.P[i * 3 + 1] - c.y, z = S.P[i * 3 + 2] - c.z;
    const l = Math.hypot(x, y, z); if (l < 1e-4) continue;
    const dot = (x * d.x + y * d.y + z * d.z) / l;
    if (dot > cosA && l * dot > best) best = l * dot;
  }
  return best;
}

/** Penutup kepala berbentuk kubah dari garis tepi miring (depan lebih tinggi dari belakang) sampai puncak. */
function headDome(S, hf, pc, { front, back, margin, K = 24, rows = 7, bone }) {
  const c = V().copy(hf.c).add(V(0, 0.01, 0));
  const ringsPts = [];
  for (let j = 0; j <= rows; j++) {
    const row = [];
    for (let k = 0; k < K; k++) {
      const th = TAU * k / K, fz = Math.cos(th);
      const yb = lerp(back, front, (fz + 1) / 2); // tinggi tepi pada arah ini
      const phB = Math.atan2(yb - c.y, 0.09);
      const ph = lerp(phB, Math.PI / 2 - 0.02, Math.pow(j / rows, 0.9));
      const d = V(Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph));
      row.push(V().copy(c).addScaledVector(d, headReach(S, hf, c, d, 0.28) + margin));
    }
    ringsPts.push(row);
  }
  const base = pc.count, w = [[bone, 1]];
  ringsPts.forEach((row, j) => { for (let k = 0; k <= K; k++) pc.vert(row[k % K], k / K, j / rows, w); });
  const top = pc.vert(V().copy(c).add(V(0, headReach(S, hf, c, UP, 0.2) + margin, 0)), 0.5, 1, w);
  for (let j = 0; j < rows; j++) for (let k = 0; k < K; k++) {
    const a = base + j * (K + 1) + k, b2 = a + 1, cc = a + K + 1, d = cc + 1;
    pc.tri(a, b2, cc); pc.tri(b2, d, cc);
  }
  for (let k = 0; k < K; k++) pc.tri(base + rows * (K + 1) + k, base + rows * (K + 1) + k + 1, top);
  return c;
}

function blangkon(S, it, look) {
  const pc = new Piece(look), hf = headFrame(S), bone = S.idx.Head;
  const front = hf.c.y + hf.H * 0.18, back = hf.c.y - hf.H * 0.12;
  const c = headDome(S, hf, pc, { front, back, margin: it.longgar ?? 0.012, bone });
  // Mondolan: tonjolan bulat di belakang kepala.
  const rb = headReach(S, hf, c, V(0, -0.25, -1).normalize(), 0.3);
  const mr = it.mondolan ?? 0.06;
  ellipsoid(pc, V().copy(c).add(V(0, -0.045, -(rb + mr * 0.35))), mr * 1.05, mr * 0.85, mr * 0.8, bone, 10, 7);
  return pc;
}

function iket(S, it, look) {
  const pc = new Piece(look), hf = headFrame(S), bone = S.idx.Head, K = 24;
  const y0 = hf.c.y + hf.H * 0.1, h = it.tinggi ?? 0.04;
  const c = V(hf.c.x, y0, hf.c.z);
  const R = new Float32Array(K);
  for (let k = 0; k < K; k++) { const th = TAU * k / K; R[k] = headReach(S, hf, c, V(Math.sin(th), 0, Math.cos(th)), 0.22); }
  smoothRing(R, 1);
  const m = it.longgar ?? 0.01;
  const ring = (dy, dm) => ({ o: V(c.x, y0 + dy, c.z), r: FWD, b: LEFT, R, m: m + dm });
  // Ikat kepala sedikit miring: lebih rendah di belakang (cincin digeser per arah lewat jari-jari).
  tube(pc, [ring(h / 2, -0.002), ring(h / 2 - 0.006, 0.003), ring(-h / 2 + 0.006, 0.003), ring(-h / 2, -0.002)], K, () => [[bone, 1]]);
  // Simpul di belakang + dua ujung kain.
  const back = V(c.x, y0, c.z - R[K / 2] - m - 0.02);
  ellipsoid(pc, back, 0.032, 0.026, 0.024, bone, 8, 5);
  for (const sx of [-1, 1]) {
    const pts = [], sides = [];
    for (let i = 0; i <= 4; i++) {
      pts.push(V().copy(back).add(V(sx * (0.015 + i * 0.022), -i * 0.03, -0.012 - i * 0.012)));
      sides.push(V(0, 0.4, 1).normalize());
    }
    ribbon(pc, pts, sides, 0.04, () => [[bone, 1]]);
  }
  return pc;
}

function sanggul(S, it, look) {
  const pc = new Piece(look), hf = headFrame(S), bone = S.idx.Head;
  const d = V(0, -0.15, -1).normalize();
  const rb = headReach(S, hf, hf.c, d, 0.3);
  const r = it.ukuran ?? 0.058;
  const c = V().copy(hf.c).addScaledVector(d, rb + r * 0.55).add(V(0, it.tinggi ?? 0, 0));
  ellipsoid(pc, c, r * 1.15, r * 0.9, r * 0.85, bone, 12, 8);
  // Lilitan rambut di sekeliling sanggul.
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  ellipsoid(pc, V().copy(c).addScaledVector(d, -r * 0.35), r * 1.3, r * 0.35, r * 1.05, bone, 12, 5, q);
  return pc;
}

/** Tusuk konde (sanggul) — potongan terpisah karena warnanya lain. */
function tusukKonde(S, it, look) {
  const pc = new Piece(look), hf = headFrame(S), bone = S.idx.Head;
  const d = V(0, -0.15, -1).normalize();
  const rb = headReach(S, hf, hf.c, d, 0.3), r = it.ukuran ?? 0.058;
  const c = V().copy(hf.c).addScaledVector(d, rb + r * 0.55).add(V(0, it.tinggi ?? 0, 0));
  const a = V(1, 0.35, 0.2).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, a);
  ellipsoid(pc, c, 0.006, r * 2.0, 0.006, bone, 6, 3, q);
  ellipsoid(pc, V().copy(c).addScaledVector(a, r * 2.0), 0.014, 0.014, 0.014, bone, 6, 4);
  return pc;
}

function rambutKasar(S, it, look) {
  const pc = new Piece(look), bone = S.idx.Head, hf = headFrame(S);
  const cand = [];
  for (let i = S.hairStart; i < S.n; i++) {
    const ny = S.N[i * 3 + 1], y = S.P[i * 3 + 1];
    if (ny > 0.1 && y > hf.c.y + 0.01 && S.N[i * 3 + 2] < 0.75) cand.push(i);
  }
  if (!cand.length) return pc;
  // Titik tersebar (sampel terjauh) agar jumbai merata.
  const n = Math.min(it.jumlah ?? 22, cand.length), pick = [cand[0]];
  const dmin = new Float32Array(cand.length).fill(Infinity);
  while (pick.length < n) {
    const last = pick[pick.length - 1];
    let bi = 0, bd = -1;
    cand.forEach((i, k) => {
      const d = (S.P[i * 3] - S.P[last * 3]) ** 2 + (S.P[i * 3 + 1] - S.P[last * 3 + 1]) ** 2 + (S.P[i * 3 + 2] - S.P[last * 3 + 2]) ** 2;
      if (d < dmin[k]) dmin[k] = d;
      if (dmin[k] > bd) { bd = dmin[k]; bi = k; }
    });
    pick.push(cand[bi]);
  }
  const len = it.panjang ?? 0.045;
  pick.forEach((i, k) => {
    const p = V(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]);
    const d = V(S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]).add(V(0, 0.6, -0.35)).normalize();
    cone(pc, p, d, len * (0.75 + 0.5 * ((k * 37) % 10) / 10), 0.022, bone);
  });
  return pc;
}

function liontin(S, it, look) {
  const J = S.J, pc = new Piece(look), K = 24;
  const y = J.spine_03.y + 0.01;
  const R = S.section(V(0, y, J.spine_03.z), UP, FWD, LEFT, -0.03, 0.03, K, S.set(TORSO));
  const c = V(0, y, J.spine_03.z + R[0] + 0.025);
  gem(pc, c, it.ukuran ?? 0.05, S.idx.spine_03, 'okta');
  return pc;
}

function shoulderPiece(S, it, look, kind) {
  const J = S.J, pc = new Piece(look);
  const sides = it.sisi === 'kanan' ? ['r'] : it.sisi === 'keduanya' ? ['l', 'r'] : ['l'];
  for (const s of sides) {
    const sx = s === 'l' ? 1 : -1, j = J['upperarm_' + s], bone = S.idx['upperarm_' + s];
    const set = S.set(['upperarm_' + s, 'clavicle_' + s]);
    const R = S.section(V().copy(j), LEFT, UP, FWD, -0.02 * sx, 0.06 * sx, 8, null);
    const top = Math.max(...S.section(V().copy(j), V(sx, 0, 0), UP, FWD, sx > 0 ? -0.01 : -0.08, sx > 0 ? 0.08 : 0.01, 4, set)) || R[0];
    const sz = it.ukuran ?? 0.085;
    const c = V().copy(j).add(V(sx * 0.03, Math.max(0.05, top) + sz * 0.15, 0));
    if (kind === 'batu') gem(pc, c, sz, bone, 'dodeka', null, V(1.05, 0.8, 1.0));
    else {
      // Kubah: setengah bola menghadap atas-luar.
      const q = new THREE.Quaternion().setFromUnitVectors(UP, V(sx * 0.45, 1, 0).normalize());
      const base = pc.count, w = [[bone, 1]], seg = 12, rows = 5;
      for (let r = 0; r <= rows; r++) {
        const ph = (Math.PI / 2) * r / rows;
        for (let k = 0; k <= seg; k++) {
          const th = TAU * k / seg;
          const d = V(Math.sin(ph) * Math.sin(th) * sz * 1.05, Math.cos(ph) * sz * 0.75, Math.sin(ph) * Math.cos(th) * sz).applyQuaternion(q);
          pc.vert(d.add(V().copy(c).add(V(0, -sz * 0.45, 0))), k / seg, r / rows, w);
        }
      }
      for (let r = 0; r < rows; r++) for (let k = 0; k < seg; k++) {
        const a = base + r * (seg + 1) + k, b2 = a + 1, cc = a + seg + 1, d = cc + 1;
        pc.tri(a, cc, b2); pc.tri(b2, cc, d);
      }
    }
  }
  return pc;
}

/**
 * Kuncir: rambut diikat di belakang ubun-ubun lalu menjuntai melengkung ke belakang-bawah (kaku pada Head).
 * it.panjang (m), it.tebal (jari-jari, m). Ikatannya potongan terpisah (kuncirIkat) karena warnanya lain.
 */
function kuncirPath(S, it) {
  const hf = headFrame(S);
  const d = V(0, 0.8, -1).normalize();
  const p0 = V().copy(hf.c).addScaledVector(d, headReach(S, hf, hf.c, d, 0.25) - 0.006);
  const len = it.panjang ?? 0.32;
  const p1 = V().copy(p0).add(V(0, 0.05, -0.15)), p2 = V().copy(p0).add(V(0, -len, -0.13));
  const at = (t) => V().copy(p0).multiplyScalar((1 - t) ** 2).addScaledVector(p1, 2 * (1 - t) * t).addScaledVector(p2, t * t);
  const tan = (t) => V().copy(p1).sub(p0).multiplyScalar(2 * (1 - t)).addScaledVector(V().copy(p2).sub(p1), 2 * t).normalize();
  const r0 = it.tebal ?? 0.04;
  const rad = (t) => r0 * (t < 0.2 ? lerp(0.6, 1.0, t / 0.2) : lerp(1.0, 0.22, Math.pow((t - 0.2) / 0.8, 1.2)));
  return { at, tan, rad, bone: S.idx.Head };
}

function kuncirRing(P, t, R, K) {
  const T = P.tan(t), r = V().crossVectors(T, LEFT).normalize();
  return { o: P.at(t), r, b: V().copy(LEFT).multiplyScalar(1.15), R: new Float32Array(K).fill(R), m: 0 };
}

function kuncir(S, it, look) {
  const pc = new Piece(look), P = kuncirPath(S, it), K = 10, rings = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; rings.push(kuncirRing(P, t, P.rad(t), K)); }
  tube(pc, rings, K, () => [[P.bone, 1]]);
  const tip = P.rad(1);
  ellipsoid(pc, P.at(1), tip, tip, tip, P.bone, 6, 4);
  return pc;
}

function kuncirIkat(S, it, look) {
  const pc = new Piece(look), P = kuncirPath(S, it), K = 10;
  tube(pc, [0.02, 0.045, 0.085, 0.11].map((t, i) => kuncirRing(P, t, P.rad(t) + (i === 0 || i === 3 ? 0.004 : 0.008), K)), K, () => [[P.bone, 1]]);
  return pc;
}

function bintangRambut(S, it, look) {
  const pc = new Piece(look), hf = headFrame(S);
  const d = V(it.sisi === 'kanan' ? -0.75 : 0.75, 0.45, -0.35).normalize();
  const c = V().copy(hf.c).addScaledVector(d, headReach(S, hf, hf.c, d, 0.25) + 0.012);
  gem(pc, c, it.ukuran ?? 0.045, S.idx.Head, 'okta', null, V(1, 1.35, 1));
  return pc;
}

/**
 * Kebaya: badan & lengan diwarnai lewat warnaBadan; potongan ini = bagian bawah kebaya (peplum) dari pinggang sampai
 * `panjang` m di bawah pangkal paha, terbuka di depan (celah ±`bukaan` rad), sedikit mengembang (`kembang`).
 */
function kebayaRings(S, it) {
  const J = S.J, K = 32;
  const yHip = (J.thigh_l.y + J.thigh_r.y) / 2;
  const yTop = lerp(J.pelvis.y, J.spine_01.y, 0.62) + 0.035, yBot = yHip - (it.panjang ?? 0.08);
  const set = S.set(['pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r']);
  const zc = (J.pelvis.z + J.spine_01.z) / 2, rows = 5, out = [];
  let prev = null;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = lerp(yTop, yBot, t), o = V(0, y, zc);
    const R = S.section(o, UP, FWD, LEFT, -0.04, 0.04, K, set);
    if (prev) for (let k = 0; k < K; k++) R[k] = Math.max(R[k], prev[k] - 0.006); // kain jatuh lurus, tidak masuk ke sela kaki
    prev = R;
    out.push({ o, R, m: 0.024 + (it.kembang ?? 0.05) * t * t, t });
  }
  return { rings: out, K, gap: it.bukaan ?? 0.32, yHip };
}

/** Busur tabung terbuka (θ dari g ke 2π−g; θ = 0 = depan) dari cincin kebayaRings. */
function arcTube(pc, rings, K, gap, weightFn, extra = 0, rowsSel = null) {
  const N = 26, base = pc.count, use = rowsSel ? rings.filter((_, j) => rowsSel(j, rings.length)) : rings;
  use.forEach((g, j) => {
    for (let i = 0; i <= N; i++) {
      const th = gap + (TAU - 2 * gap) * i / N, f = (th / TAU) * K, k0 = Math.floor(f) % K, k1 = (k0 + 1) % K, u = f - Math.floor(f);
      const R = lerp(g.R[k0], g.R[k1], u) + g.m + extra;
      const p = V().copy(g.o).addScaledVector(FWD, Math.cos(th) * R).addScaledVector(LEFT, Math.sin(th) * R);
      pc.vert(p, i / N, g.t ?? j / Math.max(1, use.length - 1), weightFn(p));
    }
  });
  for (let j = 0; j < use.length - 1; j++) {
    for (let i = 0; i < N; i++) {
      const a = base + j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      pc.tri(a, c, b); pc.tri(b, c, d);
    }
  }
}

function kebaya(S, it, look) {
  const J = S.J, pc = new Piece(look);
  const { rings, K, gap, yHip } = kebayaRings(S, it);
  const yKnee = (J.calf_l.y + J.calf_r.y) / 2, yAnkle = (J.foot_l.y + J.foot_r.y) / 2;
  arcTube(pc, rings, K, gap, skirtWeights(S, yHip, yKnee, yAnkle));
  return pc;
}

/** List kebaya (warna aksen): pita tepi bawah, kedua tepi bukaan depan, dan list di tengah dada sampai leher. */
function kebayaTepi(S, it, look) {
  const J = S.J, pc = new Piece(look);
  const { rings, K, gap, yHip } = kebayaRings(S, it);
  const yKnee = (J.calf_l.y + J.calf_r.y) / 2, yAnkle = (J.foot_l.y + J.foot_r.y) / 2;
  const wf = skirtWeights(S, yHip, yKnee, yAnkle);
  // Tepi bawah: dua baris terbawah sedikit di luar kain.
  const last = rings[rings.length - 1], up = { ...last, o: V().copy(last.o).add(V(0, 0.028, 0)), t: 0 };
  arcTube(pc, [up, last], K, gap, wf, 0.004);
  // Tepi bukaan depan (kiri & kanan): pita tegak sepanjang tepi kain.
  for (const sgn of [1, -1]) {
    const th = sgn > 0 ? gap : TAU - gap, pts = [], sides = [];
    for (const g of rings) {
      const f = (th / TAU) * K, k0 = Math.floor(f) % K, R = g.R[k0] + g.m + 0.005;
      pts.push(V().copy(g.o).addScaledVector(FWD, Math.cos(th) * R).addScaledVector(LEFT, Math.sin(th) * R));
      sides.push(V().copy(FWD).multiplyScalar(-Math.sin(th)).addScaledVector(LEFT, Math.cos(th)));
    }
    ribbon(pc, pts, sides, 0.026, (p) => wf(p));
  }
  // List tengah dada: dari pinggang ke pangkal leher, menempel di permukaan depan badan.
  const torso = S.set(TORSO), pts = [], sides = [];
  const y0 = rings[0].o.y + 0.02, y1 = J.neck_01.y - 0.05, n = 7;
  for (let i = 0; i <= n; i++) {
    const y = lerp(y0, y1, i / n), o = V(0, y, J.spine_02.z);
    const R = S.section(o, UP, FWD, LEFT, -0.02, 0.02, 16, torso);
    pts.push(V(0, y, o.z + R[0] + 0.012));
    sides.push(LEFT);
  }
  ribbon(pc, pts, sides, it.lebarList ?? 0.03, (p) => S.weightsAt(p, torso));
  return pc;
}

/**
 * Kepang: rambut dikepang dari belakang kepala lalu menjuntai menyusuri punggung sepanjang `panjang` m; anyaman =
 * deret ruas lonjong yang miring bergantian. Ruas atas kaku pada Head, ruas bawah mengikuti dada (spine_03).
 */
function kepangPath(S, it) {
  const J = S.J, hf = headFrame(S);
  const d = V(0, -0.1, -1).normalize();
  const p0 = V().copy(hf.c).addScaledVector(d, headReach(S, hf, hf.c, d, 0.3) - 0.012);
  const len = it.panjang ?? 0.45, r0 = it.tebal ?? 0.032, N = 8;
  const back = S.set(['spine_02', 'spine_03', 'neck_01', 'clavicle_l', 'clavicle_r']);
  const pts = [V().copy(p0)];
  for (let i = 1; i <= N; i++) {
    const y = p0.y - len * i / N, o = V(0, y, J.spine_02.z);
    const R = S.section(o, UP, FWD, LEFT, -0.025, 0.025, 16, back, 0.05);
    pts.push(V(0, y, Math.min(p0.z - 0.012 * i, o.z - R[8] - r0 * 0.9)));
  }
  return { curve: new THREE.CatmullRomCurve3(pts), r0, head: S.idx.Head, dada: S.idx.spine_03 ?? S.idx.Head };
}

function kepang(S, it, look) {
  const pc = new Piece(look), P = kepangPath(S, it), n = it.ruas ?? 9;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / (n + 0.6), c = P.curve.getPointAt(t), T = P.curve.getTangentAt(t);
    const r = P.r0 * lerp(1, 0.62, t);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, T.clone().negate());
    q.multiply(new THREE.Quaternion().setFromAxisAngle(FWD, (i % 2 ? 1 : -1) * 0.42));
    const side = V().crossVectors(T, FWD).normalize().multiplyScalar((i % 2 ? 1 : -1) * r * 0.28);
    ellipsoid(pc, c.add(side), r * 0.95, r * 1.55, r * 0.8, t < 0.3 ? P.head : P.dada, 8, 5, q);
  }
  // Ujung kepang di bawah ikatan: jumbai kecil.
  const tE = 0.985, cE = P.curve.getPointAt(tE), TE = P.curve.getTangentAt(tE);
  cone(pc, cE, TE, 0.06, P.r0 * 0.55, P.dada, 6);
  return pc;
}

function kepangIkat(S, it, look) {
  const pc = new Piece(look), P = kepangPath(S, it), K = 10;
  const ring = (t, R) => {
    const T = P.curve.getTangentAt(t), r = V().crossVectors(T, LEFT).normalize();
    return { o: P.curve.getPointAt(t), r, b: V().copy(LEFT), R: new Float32Array(K).fill(R), m: 0 };
  };
  const rE = P.r0 * 0.62;
  tube(pc, [0.93, 0.945, 0.965, 0.98].map((t, i) => ring(t, rE * (i === 0 || i === 3 ? 0.95 : 1.12))), K, () => [[P.dada, 1]]);
  return pc;
}

const BUILD = {
  kainJarik: (S, it, L) => [wrapSkirt(S, { ketat: true, ...it }, L, { wiru: it.wiru !== false })],
  sarung: (S, it, L) => [wrapSkirt(S, it, L, { roll: true })],
  celanaPangsi: (S, it, L) => [celanaPangsi(S, it, L)],
  rompi: (S, it, L) => [rompi(S, it, L)],
  iket: (S, it, L) => [iket(S, it, L)],
  blangkon: (S, it, L) => [blangkon(S, it, L)],
  sanggul: (S, it, L) => [sanggul(S, it, L), tusukKonde(S, it, { ...L, warna: it.warnaTusuk || 'aksen', motif: null })],
  selendang: (S, it, L) => [selendang(S, it, L)],
  sabuk: (S, it, L) => [sabuk(S, it, L)],
  gelang: (S, it, L) => [gelang(S, it, L)],
  liontin: (S, it, L) => [liontin(S, it, L)],
  pelindungBahu: (S, it, L) => [shoulderPiece(S, it, L, 'batu')],
  kubahBahu: (S, it, L) => [shoulderPiece(S, it, L, 'kubah')],
  bintangRambut: (S, it, L) => [bintangRambut(S, it, L)],
  rambutKasar: (S, it, L) => [rambutKasar(S, it, L)],
  kuncir: (S, it, L) => [kuncir(S, it, L), kuncirIkat(S, it, { ...L, warna: it.warnaIkat || 'kedua', motif: null })],
  kebaya: (S, it, L) => [kebaya(S, it, L), kebayaTepi(S, it, { ...L, jenis: 'kebayaTepi', warna: it.warnaTepi || 'aksen', motif: null })],
  kepang: (S, it, L) => [kepang(S, it, L), kepangIkat(S, it, { ...L, warna: it.warnaIkat || 'aksen', motif: null })],
};
export const JENIS_PAKAIAN = Object.keys(BUILD);
const CLOTH = new Set(['kainJarik', 'sarung', 'celanaPangsi', 'rompi', 'selendang', 'iket', 'kebaya', 'kebayaTepi']); // kain tipis: dua sisi

/** Potongan → BufferGeometry (posisi, normal, uv, skinIndex, skinWeight). */
function toGeometry(pieces) {
  let n = 0, m = 0;
  for (const pc of pieces) { n += pc.count; m += pc.i.length; }
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const index = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  let o = 0, io = 0;
  for (const pc of pieces) {
    pos.set(pc.p, o * 3); uv.set(pc.uv, o * 2);
    pc.w.forEach((w, k) => { const [a, b] = pack(w); si.set(a, (o + k) * 4); sw.set(b, (o + k) * 4); });
    for (let k = 0; k < pc.i.length; k++) index[io + k] = pc.i[k] + o;
    o += pc.count; io += pc.i.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// ---------------------------------------------------------------------------
// Motif kain (tekstur kecil dari warna palet)

function motifTexture(kind, c1, c2) {
  const S = kind === 'tumpal' ? 32 : 16, d = new Uint8Array(S * S * 4); // tumpal: sisi miring segitiga lebih halus
  const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255]; // sRGB langsung dari heks palet
  const a = rgb(c1), b = rgb(c2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let t = 0;
    if (kind === 'kotak') t = ((x % 8) < 2 ? 0.6 : 0) + ((y % 8) < 2 ? 0.6 : 0) + ((x % 8) === 5 || (y % 8) === 5 ? 0.3 : 0);
    else if (kind === 'lereng') t = ((x + y) % 8) < 3 ? 1 : ((x + y) % 8) === 4 ? 0.45 : 0;
    else if (kind === 'tepi') t = y >= S - 3 ? 1 : 0; // pita di tepi bawah (v = 1)
    else if (kind === 'ceplok') {
      // Ceplok: kembang empat kelopak (arah diagonal) berulang dalam petak 8×8, garis petak tipis.
      const u = (x % 8) - 3.5, v = (y % 8) - 3.5, r = Math.hypot(u, v);
      t = r < 1 ? 0.75 : (r < 3.3 && Math.abs(Math.abs(u) - Math.abs(v)) < 1.1) ? 1 : ((x % 8) === 7 || (y % 8) === 7) ? 0.35 : 0;
    }
    else if (kind === 'tumpal') {
      // Tumpal: deret segitiga sama kaki (pucuk ke atas) dengan garis dasar, berulang tiap petak 16×16 (2 petak per sisi).
      const u = (x % 16) - 7.5, v = y % 16;
      t = v >= 14 ? 0.5 : (v >= 2 && Math.abs(u) <= (v - 2) * 0.62) ? 1 : 0;
    }
    t = Math.min(1, t);
    d.set([0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)).concat(255), (y * S + x) * 4);
  }
  const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = kind === 'tepi' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  if (kind === 'kotak') tex.repeat.set(7, 5.5);
  else if (kind === 'lereng') tex.repeat.set(9, 7);
  else if (kind === 'ceplok') tex.repeat.set(6, 10); // ikat kepala: u = keliling (0–1), v = meter
  else if (kind === 'tumpal') tex.repeat.set(14, 3.2);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Pemasangan pada rig model

/**
 * Pakaian rig model: rig.model (klon), rig.skeleton (kerangka badan), rig.bodyMeshes, rig.hairMesh.
 * Geometri dibuat sekali per karakter + badan dasar, material per rig (palet, termasuk varian cermin P2).
 */
export function buildPakaian(rig, palette) {
  const list = rig.def.look?.pakaian || [];
  if (!list.length || !rig.skeleton) return [];
  const key = `${rig.def.id}|${rig.def.look.modelDasar?.badan}|${rig.def.look.modelDasar?.rambut}`;
  let groups = geoCache.get(key);
  if (!groups) {
    const S = new BodyShape(rig.bodyMeshes, rig.hairMesh, rig.skeleton);
    const pieces = [];
    for (const it of list) {
      const fn = BUILD[it.jenis];
      if (!fn) { console.warn(`[pakaian] jenis tidak dikenal: ${it.jenis}`); continue; }
      try {
        for (const pc of fn(S, it, { warna: it.warna, warna2: it.warna2, motif: it.motif, jenis: it.jenis })) if (pc.count) pieces.push(pc);
      } catch (e) { console.warn(`[pakaian] ${it.jenis} gagal dibuat`, e); }
    }
    // Satu mesh per material (warna + motif + sisi) agar panggilan gambar sedikit.
    const byKey = new Map();
    for (const pc of pieces) {
      const L = pc.look, k = `${L.warna}|${L.motif && L.warna2 ? L.motif + ':' + L.warna2 : ''}|${CLOTH.has(L.jenis) ? 2 : 1}`;
      if (!byKey.has(k)) byKey.set(k, { look: L, cloth: CLOTH.has(L.jenis), pieces: [] });
      byKey.get(k).pieces.push(pc);
    }
    groups = [...byKey.values()].map((g) => ({ look: g.look, cloth: g.cloth, geo: toGeometry(g.pieces) }));
    geoCache.set(key, groups);
  }
  const bind = new THREE.Matrix4();
  const meshes = [];
  for (const g of groups) {
    const L = g.look;
    const params = { fog: false, side: g.cloth ? THREE.DoubleSide : THREE.FrontSide };
    if (L.motif && L.warna2) {
      params.map = motifTexture(L.motif, paletteColor(palette, L.warna), paletteColor(palette, L.warna2));
      params.color = 0xffffff;
    } else params.color = paletteColor(palette, L.warna);
    const mat = makeToon(params, { rim: true });
    rig.materials.push(mat);
    const mesh = new THREE.SkinnedMesh(g.geo, mat);
    mesh.name = `pakaian:${L.jenis}`;
    mesh.userData.pakaian = true;
    mesh.frustumCulled = false;
    mesh.bind(rig.skeleton, bind);
    const ol = new THREE.SkinnedMesh(smoothNormalGeometry(g.geo), outlineMat(1, false));
    ol.frustumCulled = false; ol.raycast = () => {};
    ol.bind(rig.skeleton, bind);
    mesh.add(ol);
    rig.model.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

// ---------------------------------------------------------------------------
// Rig placeholder: bentuk sederhana kaku di sendi.

/** Rambut dasar placeholder menurut modelDasar.rambut. */
export function placeholderHair(rig, P, kind) {
  const head = rig.headAnchor, PI = Math.PI;
  rig.part(new THREE.SphereGeometry(0.152, 14, 10, 0, PI * 2, 0, PI * (kind === 'panjang' ? 0.62 : 0.5)), P.hair, head, [0, 0.11, -0.012]);
  if (kind === 'panjang') rig.part(new THREE.SphereGeometry(0.15, 12, 8, 0, PI * 2, PI * 0.35, PI * 0.4), P.hair, head, [0, 0.07, -0.03]);
}

/** Pakaian placeholder: potongan kaku sederhana per jenis. */
export function buildPlaceholderPakaian(rig, P, list = []) {
  const j = rig.j, PI = Math.PI, bulk = rig.def.build?.bulk ?? 1;
  const col = (s) => paletteColor(P, s);
  const open = (r0, r1, h, seg = 14, ts = 0, tl = TAU) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true, ts, tl);
  for (const it of list) {
    const c = col(it.warna);
    switch (it.jenis) {
      case 'blangkon':
        rig.part(new THREE.SphereGeometry(0.158, 14, 8, 0, PI * 2, 0, PI * 0.5), c, rig.headAnchor, [0, 0.1, -0.005]);
        rig.part(new THREE.SphereGeometry(0.065, 10, 8), c, rig.headAnchor, [0, 0.06, -0.15]);
        break;
      case 'iket':
        rig.part(new THREE.TorusGeometry(0.15, 0.022, 6, 18), c, rig.headAnchor, [0, 0.15, 0], [PI / 2, 0, 0]);
        rig.part(new THREE.BoxGeometry(0.03, 0.1, 0.02), c, rig.headAnchor, [0.03, 0.08, -0.16], [0.4, 0, 0.3]);
        rig.part(new THREE.BoxGeometry(0.03, 0.1, 0.02), c, rig.headAnchor, [-0.03, 0.08, -0.16], [0.4, 0, -0.3]);
        break;
      case 'sanggul':
        rig.part(new THREE.SphereGeometry(0.075, 12, 8), c, rig.headAnchor, [0, 0.06, -0.15]);
        break;
      case 'rambutKasar':
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * TAU;
          rig.part(new THREE.ConeGeometry(0.03, 0.08, 5), c, rig.headAnchor, [Math.sin(a) * 0.08, 0.24, Math.cos(a) * 0.08 - 0.02], [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], 0.6);
        }
        break;
      case 'kainJarik': case 'sarung': {
        const len = 0.18 + 0.75 * (1 - (it.bawah ?? 0.5));
        const r1 = 0.21 * bulk + (it.kembang ?? 0.03) * (it.jenis === 'sarung' ? 1.2 : 0.6);
        rig.part(open(0.19 * bulk, r1, len), c, j.hips, [0, 0.04 - len / 2, 0]);
        break;
      }
      case 'celanaPangsi':
        for (const s of ['L', 'R']) {
          rig.part(open(0.1 * bulk, 0.095 * bulk, 0.42), c, j['thigh' + s], [0, -0.2, 0]);
          rig.part(open(0.09 * bulk, 0.1 * bulk, 0.34), c, j['shin' + s], [0, -0.16, 0]);
        }
        break;
      case 'rompi':
        rig.part(open(0.2 * bulk, 0.18 * bulk, 0.36, 16, PI * 0.2, PI * 1.6), c, j.spine, [0, 0.2, 0]);
        break;
      case 'selendang':
        rig.part(new THREE.TorusGeometry(0.2 * bulk, 0.028, 6, 18), c, j.chest, [0, 0.0, 0], [PI / 2, (it.sisi === 'kanan' ? -1 : 1) * 0.7, 0]);
        break;
      case 'sabuk':
        rig.part(new THREE.TorusGeometry(0.175 * bulk, 0.035, 6, 16), c, j.spine, [0, 0.0, 0], [PI / 2, 0, 0]);
        break;
      case 'gelang':
        for (const s of it.sisi === 'kiri' ? ['L'] : it.sisi === 'kanan' ? ['R'] : ['L', 'R']) {
          rig.part(new THREE.TorusGeometry(0.058 * bulk, 0.016, 6, 12), c, j['lArm' + s], [0, -0.22, 0], [PI / 2, 0, 0], 0.6);
        }
        break;
      case 'liontin':
        rig.part(new THREE.OctahedronGeometry(it.ukuran ?? 0.05), c, j.chest, [0, 0.06, 0.19], [0, 0, 0], 0.6);
        break;
      case 'pelindungBahu':
        for (const s of it.sisi === 'keduanya' ? ['L', 'R'] : [it.sisi === 'kanan' ? 'R' : 'L']) rig.part(new THREE.DodecahedronGeometry(it.ukuran ?? 0.09), c, j['uArm' + s], [0.03 * (s === 'L' ? 1 : -1), 0.04, 0]);
        break;
      case 'kubahBahu':
        for (const s of it.sisi === 'keduanya' ? ['L', 'R'] : [it.sisi === 'kanan' ? 'R' : 'L']) rig.part(new THREE.SphereGeometry(it.ukuran ?? 0.095, 10, 8, 0, PI * 2, 0, PI * 0.5), c, j['uArm' + s], [0, 0.03, 0]);
        break;
      case 'kuncir': {
        const k = col(it.warnaIkat || 'kedua');
        rig.part(new THREE.CylinderGeometry(0.014, (it.tebal ?? 0.04) * 0.85, it.panjang ?? 0.32, 8), c, rig.headAnchor, [0, 0.02, -0.25], [-0.45, 0, 0]);
        rig.part(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), k, rig.headAnchor, [0, 0.19, -0.16], [-1.1, 0, 0]);
        break;
      }
      case 'bintangRambut':
        rig.part(new THREE.OctahedronGeometry(it.ukuran ?? 0.045), c, rig.headAnchor, [0.1, 0.2, -0.08], [0, 0, 0], 0.6);
        break;
      case 'kebaya':
        rig.part(open(0.2 * bulk, 0.23 * bulk + (it.kembang ?? 0.05) * 0.6, 0.2, 16, PI * 0.12, PI * 1.76), c, j.hips, [0, 0.02, 0]);
        rig.part(new THREE.BoxGeometry(0.035, 0.3, 0.02), col(it.warnaTepi || 'aksen'), j.spine, [0, 0.22, 0.17 * bulk], [0, 0, 0], 0.6);
        break;
      case 'kepang': {
        const k = col(it.warnaIkat || 'aksen'), n = 6, L = it.panjang ?? 0.45;
        for (let i = 0; i < n; i++) rig.part(new THREE.SphereGeometry((it.tebal ?? 0.032) * lerp(1.1, 0.7, i / n), 8, 6), c, rig.headAnchor, [(i % 2 ? 0.012 : -0.012), -0.02 - (i + 0.5) * L / n, -0.17 - i * 0.012], [0, 0, 0], 0.6);
        rig.part(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 8), k, rig.headAnchor, [0, -0.04 - L, -0.17 - n * 0.012], [0, 0, 0], 0.6);
        break;
      }
      default: break;
    }
  }
}

/** Skala tulang placeholder: tinggi = seluruh badan; lengan & kaki = sendi lengan atas & paha; bahu = jarak sendi bahu. */
export function applyPlaceholderScale(rig, s) {
  const j = rig.j;
  rig.body.scale.setScalar(s.tinggi);
  for (const k of ['uArmL', 'uArmR']) { j[k].scale.setScalar(s.lengan); j[k].position.x *= s.bahu; }
  for (const k of ['thighL', 'thighR']) j[k].scale.setScalar(s.kaki);
  j.hips.position.y *= s.kaki;
  j.head.scale.setScalar(s.kepala);
  rig.weaponScale = 1 / (s.tinggi * s.lengan);
}

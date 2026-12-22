// Alat bantu geometri untuk potongan pakaian & bagian tubuh prosedural (pakaian.js, pakaianMakhluk.js): bentuk badan pada
// pose ikat (BodyShape: penampang, verteks terdekat, bobot tulang) dan penyusun geometri berkulit (Piece, tabung, elips, …).
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0), FWD = V(0, 0, 1), LEFT = V(1, 0, 0); // ruang ikat: Y atas, menghadap +Z, kiri karakter = +X
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
export const TORSO = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'];

// ---------------------------------------------------------------------------
// Bentuk badan pada pose ikat

export class BodyShape {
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

/** `n` titik dari daftar indeks verteks `cand` yang tersebar merata di permukaan badan (titik terjauh berikutnya). */
export function titikMerata(S, cand, n) {
  if (!cand.length) return [];
  const pick = [cand[0]], dm = new Float32Array(cand.length).fill(Infinity);
  while (pick.length < Math.min(n, cand.length)) {
    const q = pick[pick.length - 1];
    let bi = 0, bd = -1;
    cand.forEach((i, k) => {
      const d = (S.P[i * 3] - S.P[q * 3]) ** 2 + (S.P[i * 3 + 1] - S.P[q * 3 + 1]) ** 2 + (S.P[i * 3 + 2] - S.P[q * 3 + 2]) ** 2;
      if (d < dm[k]) dm[k] = d;
      if (dm[k] > bd) { bd = dm[k]; bi = k; }
    });
    pick.push(cand[bi]);
  }
  return pick;
}

export function smoothRing(R, passes) {
  const K = R.length;
  for (let s = 0; s < passes; s++) {
    const c = R.slice();
    for (let k = 0; k < K; k++) R[k] = 0.25 * c[(k + K - 1) % K] + 0.5 * c[k] + 0.25 * c[(k + 1) % K];
  }
  return R;
}

// ---------------------------------------------------------------------------
// Penyusun geometri: potongan = posisi, normal, uv, bobot tulang (4 per verteks), indeks.

export class Piece {
  constructor(look) { this.look = look; this.p = []; this.uv = []; this.w = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, u, v, w) { this.p.push(p.x, p.y, p.z); this.uv.push(u, v); this.w.push(w); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
}

/** Bobot → 4 indeks + 4 bobot dinormalkan (dipotong ke 4 terbesar). */
export function pack(ws) {
  const s = ws.filter((x) => x[1] > 1e-3).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const tot = s.reduce((a, x) => a + x[1], 0) || 1;
  const si = [0, 0, 0, 0], sw = [0, 0, 0, 0];
  s.forEach((x, k) => { si[k] = x[0]; sw[k] = x[1] / tot; });
  if (!s.length) sw[0] = 1;
  return [si, sw];
}

/** Tabung dari cincin { o, r, b, R, m }: verteks o + (cos θ r + sin θ b)(R + m). Lilitan ditutup (θ = 0 dan 2π). */
export function tube(pc, rings, K, weightFn, { vScale = 1, flip = false, vNorm = false } = {}) {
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

/** Bobot verteks dari `bone`: indeks tulang (kaku), daftar [[indeks, bobot], …], atau fungsi posisi → daftar. */
const bobot = (bone) => (typeof bone === 'function' ? bone : Array.isArray(bone) ? () => bone : ((w) => () => w)([[bone, 1]]));

/** Bola elips (sumbu dunia). bone: lihat bobot(). */
export function ellipsoid(pc, c, rx, ry, rz, bone, seg = 10, rows = 7, rot = null) {
  const base = pc.count, w = bobot(bone);
  for (let j = 0; j <= rows; j++) {
    const ph = Math.PI * j / rows;
    for (let k = 0; k <= seg; k++) {
      const th = TAU * k / seg;
      const d = V(Math.sin(ph) * Math.sin(th) * rx, Math.cos(ph) * ry, Math.sin(ph) * Math.cos(th) * rz);
      if (rot) d.applyQuaternion(rot);
      pc.vert(d.add(c), k / seg, j / rows, w(d));
    }
  }
  for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) {
    const a = base + j * (seg + 1) + k, b = a + 1, cc = a + seg + 1, d = cc + 1;
    pc.tri(a, cc, b); pc.tri(b, cc, d);
  }
}

/** Polihedron kecil (oktahedron/dodekahedron) kaku pada satu tulang. */
export function gem(pc, c, size, bone, kind = 'okta', rot = null, scale = null) {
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

/** Kerucut kecil (jumbai rambut kasar, serabut akar) dari titik dasar c ke arah d. bone: lihat bobot(). */
export function cone(pc, c, d, len, rad, bone, seg = 5) {
  const w = bobot(bone)(c), base = pc.count;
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
export function ribbon(pc, pts, sides, width, weightFn) {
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

/** Pusat & jari-jari kepala (verteks Head + rambut) untuk penutup kepala. */
export function headFrame(S) {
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
export function headReach(S, hf, c, d, ang = 0.3) {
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

/**
 * Tabung menyusuri titik-titik `pts` dengan jari-jari rad(t) (t = 0–1; kerangka diangkut sejajar agar tidak terpuntir).
 * tutup = kedua ujung ditutup kipas. weightFn(p, i, k) seperti tube().
 */
export function pathTube(pc, pts, rad, K, weightFn, { tutup = true } = {}) {
  const n = pts.length, rings = [];
  let r = null;
  for (let i = 0; i < n; i++) {
    const T = V().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (!r) r = Math.abs(T.y) < 0.9 ? V().crossVectors(T, UP).normalize() : V().crossVectors(T, LEFT).normalize();
    else r = V().copy(r).addScaledVector(T, -r.dot(T)).normalize();
    rings.push({ o: V().copy(pts[i]), r, b: V().crossVectors(T, r), R: new Float32Array(K).fill(rad(i / (n - 1))), m: 0 });
  }
  const base = pc.count;
  tube(pc, rings, K, weightFn, { flip: true });
  if (!tutup) return;
  for (const [i, awal] of [[0, true], [n - 1, false]]) {
    const c = pc.vert(V().copy(pts[i]), 0.5, awal ? 0 : 1, weightFn(pts[i], i, 0)), o = base + i * (K + 1);
    for (let k = 0; k < K; k++) { if (awal) pc.tri(c, o + k + 1, o + k); else pc.tri(c, o + k, o + k + 1); }
  }
}

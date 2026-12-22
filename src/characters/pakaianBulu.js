// Bagian tubuh Genderuwo (CLAUDE.md §6 & §8), dipasang lewat daftar `pakaian` di characters.json: bulu, surai, wajahJail,
// mataNyala, dadaPolos, cakarJari, ranting. Rancangan sendiri: makhluk hutan yang usil — seringai lebar, alis naik sebelah,
// ranting berdaun tersangkut di surainya. Bulu panjang menutup seluruh pinggul; tidak ada unsur lain dari cerita rakyat
// yang dilarang aturan budaya.
import * as THREE from 'three';
import { TAU, V, UP, FWD, LEFT, clamp01, lerp, TORSO, Piece, ellipsoid, cone, headFrame, headReach, pathTube, titikMerata } from './bentukBadan.js';

const PI = Math.PI;
/** Bilangan acak tetap 0–1 dari n (bentuk sama di setiap perangkat). */
const acak = (n) => { const x = Math.sin(n * 91.7 + 47.3) * 24634.6345; return x - Math.floor(x); };
const putar = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const arahkan = (d) => new THREE.Quaternion().setFromUnitVectors(UP, V().copy(d).normalize());

/**
 * Satu rumpun bulu: bilah melengkung berpenampang segitiga, berpangkal di kulit (titik p, normal n), rebah ke arah `arah`
 * dan terangkat `angkat` × panjang di ujungnya. w = bobot tulang, atau fungsi (u, p) → bobot (u = 0 pangkal … 1 ujung).
 */
function rumpun(pc, p, n, arah, len, lebar, angkat, w) {
  const t = V().copy(arah).addScaledVector(n, -V().copy(arah).dot(n));
  if (t.lengthSq() < 1e-4) t.copy(Math.abs(n.y) < 0.9 ? UP : FWD).addScaledVector(n, -(Math.abs(n.y) < 0.9 ? n.y : n.z));
  t.normalize();
  const s = V().crossVectors(n, t).normalize(), base = pc.count, bb = typeof w === 'function' ? w : () => w;
  const pusat = (u) => V().copy(p).addScaledVector(n, -0.014 * (1 - u) + len * angkat * u * (1.25 - 0.6 * u)).addScaledVector(t, len * (u - 0.08));
  // Pangkal lebar yang terus meruncing (seikat bulu, bukan helai daun).
  for (const [u, l, h] of [[0, 1, 0.8], [0.4, 0.8, 1], [0.74, 0.44, 0.62]]) {
    const c = pusat(u), a = lebar / 2 * l, b = lebar * 0.34 * h, ww = bb(u, c);
    pc.vert(V().copy(c).addScaledVector(s, a).addScaledVector(n, -b * 0.35), 0, u, ww);
    pc.vert(V().copy(c).addScaledVector(n, b), 0.5, u, ww);
    pc.vert(V().copy(c).addScaledVector(s, -a).addScaledVector(n, -b * 0.35), 1, u, ww);
  }
  const uj = pusat(1), tip = pc.vert(uj, 0.5, 1, bb(1, uj));
  for (let j = 0; j < 2; j++) for (let k = 0; k < 3; k++) {
    const a = base + j * 3 + k, b = base + j * 3 + (k + 1) % 3;
    pc.tri(a, b, a + 3); pc.tri(b, b + 3, a + 3);
  }
  for (let k = 0; k < 3; k++) pc.tri(base + 6 + k, base + 6 + (k + 1) % 3, tip);
}

/** Bobot rumpun di sekitar pinggul: pangkal ikut panggul, ujungnya separuh ikut paha di sisinya. */
const bobotPinggul = (I) => (u, p) => {
  const k = 0.62 * clamp01(u * 1.3) * clamp01(Math.abs(p.x) / 0.05);
  return [[I.pelvis, 1 - k], [p.x > 0 ? I.thigh_l : I.thigh_r, k]];
};

/**
 * Bulu lebat: rumpun besar yang saling menindih seperti sirap menutup lengan, bahu, punggung, sisi badan, dan kaki
 * (dada & perut depan, telapak, dan wajah tetap kulit), ditambah tiga lapis bulu panjang yang menutup pinggul.
 */
function bulu(S, it, L) {
  const pc = new Piece({ ...L, motif: 'bulu', warna2: it.warna2 || 'kedua' }), J = S.J, I = S.idx, k = it.panjang ?? 1, m = it.rapat ?? 1;
  const sepanjang = (a, b) => V().subVectors(J[b], J[a]).normalize();
  const ruas = (p, a, b) => { const d = V().subVectors(J[b], J[a]), l = d.lengthSq(); return V().subVectors(p, J[a]).dot(d) / l; };
  const daerah = [];
  for (const s of ['l', 'r']) {
    const x = s === 'l' ? 1 : -1;
    daerah.push([['upperarm_' + s], 26, 0.115, 0.074, sepanjang('upperarm_' + s, 'lowerarm_' + s), (p) => ruas(p, 'upperarm_' + s, 'lowerarm_' + s) > 0.02]);
    daerah.push([['lowerarm_' + s], 28, 0.13, 0.066, sepanjang('lowerarm_' + s, 'hand_' + s), (p) => ruas(p, 'lowerarm_' + s, 'hand_' + s) < 0.8]);
    daerah.push([['clavicle_' + s], 12, 0.14, 0.085, V(x * 1, -0.55, -0.3), (p, n) => n.z < 0.5 && Math.abs(p.x) > 0.06]);
    daerah.push([['thigh_' + s], 18, 0.12, 0.076, V(0, -1, 0), (p) => ruas(p, 'thigh_' + s, 'calf_' + s) > 0.3]);
    daerah.push([['calf_' + s], 18, 0.125, 0.068, V(0, -1, 0), (p) => ruas(p, 'calf_' + s, 'foot_' + s) < 0.8]);
  }
  daerah.push([['spine_01', 'spine_02', 'spine_03'], 50, 0.15, 0.09, null, (p, n) => n.z < 0.35 || Math.abs(p.x) > 0.15]);
  let no = 0;
  for (const [tulang, jumlah, len, lebar, arah, saring] of daerah) {
    const set = S.set(tulang), cand = [], p = V(), n = V();
    for (let i = 0; i < S.hairStart; i++) {
      if (!set.has(S.B[i])) continue;
      p.set(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]); n.set(S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]);
      if (saring(p, n)) cand.push(i);
    }
    for (const i of titikMerata(S, cand, Math.round(jumlah * m))) {
      const q = V(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]), nr = V(S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]).normalize(), a = acak(++no);
      const d = arah ? V().copy(arah) : V(Math.sign(q.x) * 0.3 * clamp01(Math.abs(q.x) / 0.1), -1, 0);
      d.add(V(acak(no + 500) - 0.5, acak(no + 700) - 0.5, acak(no + 900) - 0.5).multiplyScalar(0.35));
      rumpun(pc, q, nr, d, len * k * (0.8 + 0.5 * a), lebar * (0.85 + 0.35 * acak(no + 300)), 0.34 + 0.2 * acak(no + 100), S.weightsAt(q, set));
    }
  }
  // Pinggul: tiga lapis bulu panjang melingkar penuh, makin ke bawah makin panjang, sampai pertengahan paha.
  const zc = (J.pelvis.z + J.spine_01.z) / 2, set = S.set(['pelvis', 'spine_01', 'thigh_l', 'thigh_r']), w = bobotPinggul(I), K = 24;
  for (const [dy, len, jumlah, lebar, angkat] of [[-0.07, 0.3, 15, 0.12, 0.16], [0.0, 0.26, 16, 0.118, 0.2], [0.075, 0.22, 16, 0.11, 0.26]]) {
    const y = J.pelvis.y + dy, R = S.section(V(0, y, zc), UP, FWD, LEFT, -0.04, 0.04, K, set);
    for (let i = 0; i < jumlah; i++) {
      const th = TAU * (i + (dy > 0.05 ? 0.5 : dy < 0 ? 0.25 : 0)) / jumlah, f = th / TAU * K, j = Math.floor(f), r = lerp(R[j % K], R[(j + 1) % K], f - j), n = V(Math.sin(th), 0, Math.cos(th));
      rumpun(pc, V(n.x * r, y, zc + n.z * r), n, V(n.x * 0.1, -1, n.z * 0.1), len * k * (0.88 + 0.24 * acak(i + dy * 900)), lebar, angkat, w);
    }
  }
  return [pc];
}

/** Surai: rumpun besar mengelilingi wajah, belakang kepala, dan leher sampai bahu; jambul bertiga di ubun-ubun; alis tebal naik sebelah. */
function surai(S, it, L) {
  const pc = new Piece({ ...L, motif: 'bulu', warna2: it.warna2 || 'kedua' }), I = S.idx, J = S.J, hf = headFrame(S), k = it.panjang ?? 1;
  const c = V(0, J.Head.y + 0.085, hf.c.z), kepala = [[I.Head, 1]];
  // Tiga cincin di sekeliling kepala: tepi wajah (depan) → tengah → belakang. φ = 0 di ubun-ubun, ±π di dagu.
  [[0.5, 15, 0.15, 2.45, 0.085], [-0.15, 15, 0.19, 2.6, 0.1], [-0.85, 13, 0.2, 2.75, 0.105]].forEach(([z, n, len, batas, lebar], ring) => {
    for (let i = 0; i < n; i++) {
      const ph = lerp(-batas, batas, (i + (ring % 2 ? 0.5 : 0.25)) / n), d = V(Math.sin(ph), Math.cos(ph), z).normalize(), a = acak(i + ring * 40);
      const p = V().copy(c).addScaledVector(d, headReach(S, hf, c, d, 0.3) - 0.006), bawah = clamp01((Math.abs(ph) - 1.1) / 1.2);
      const arah = V(Math.sin(ph) * (0.75 - 0.2 * bawah), lerp(0.55, -1.1, bawah), -0.8 + 0.35 * bawah);
      rumpun(pc, p, d, arah, len * k * (0.85 + 0.35 * a), lebar * (0.9 + 0.25 * acak(i + 77)), 0.42 + 0.16 * a, kepala);
    }
  });
  // Jambul di ubun-ubun: tiga rumpun besar melengkung ke depan-atas.
  for (const [x, len, dz] of [[0, 0.24, 0.12], [0.05, 0.19, -0.1], [-0.055, 0.2, -0.05]]) {
    const d = V(x * 4, 1, 0.12 + dz).normalize(), p = V().copy(c).addScaledVector(d, headReach(S, hf, c, d, 0.3) - 0.01);
    rumpun(pc, p, V(x * 3, 0.55, 1).normalize(), V(x * 5, 1, dz), len * k, 0.085, 0.3, kepala);
  }
  // Leher sampai bahu: rumpun panjang rebah ke luar, ikut dada.
  const set = S.set(['neck_01', 'spine_03', 'clavicle_l', 'clavicle_r']), yL = lerp(J.neck_01.y, J.Head.y, 0.25), zL = J.neck_01.z, R = S.section(V(0, yL, zL), UP, FWD, LEFT, -0.03, 0.03, 20, set);
  for (let i = 0; i < 16; i++) {
    const th = TAU * (i + 0.5) / 16, f = th / TAU * 20, j = Math.floor(f), r = lerp(R[j % 20], R[(j + 1) % 20], f - j), n = V(Math.sin(th), 0.35, Math.cos(th)).normalize();
    const depan = clamp01(Math.cos(th));
    rumpun(pc, V(Math.sin(th) * r, yL - 0.02, zL + Math.cos(th) * r), n, V(n.x, -0.9, n.z), (0.2 - 0.06 * depan) * k * (0.85 + 0.3 * acak(i + 210)), 0.1, 0.5, [[I.neck_01, 0.45], [I.spine_03, 0.55]]);
  }
  // Alis: dua rumpun tiap sisi, yang kanan terangkat (wajah jail).
  const y = J.Head.y;
  for (const sx of [1, -1]) {
    const naik = sx > 0 ? 0 : 0.016;
    for (const [x, len, dy] of [[0.012, 0.062, 0.3], [0.04, 0.066, 0.5]]) rumpun(pc, V(sx * x, y + 0.139 + naik * (x / 0.03), 0.1 - x * 0.35), V(sx * 0.2, 0.25, 1).normalize(), V(sx, dy, -0.3), len, 0.036, 0.22, kepala);
  }
  return [pc];
}

/** Wajah jail: tonjolan alis, pipi terangkat, hidung pesek lebar, dan seringai dari pipi ke pipi dengan gigi besar berjajar; telinga bundar. */
function wajahJail(S, it, L) {
  const b = S.idx.Head, y = S.J.Head.y, kulit = new Piece(L), gelap = new Piece({ ...L, warna: it.warnaMulut || 'rambut', tanpaGaris: true }), gigi = new Piece({ ...L, warna: it.warnaGigi || 'aksen', tanpaGaris: true });
  ellipsoid(kulit, V(0, y + 0.128, 0.066), 0.088, 0.022, 0.04, b, 14, 6);
  ellipsoid(kulit, V(0, y + 0.012, 0.052), 0.092, 0.056, 0.066, b, 16, 9);            // moncong rendah & lebar
  ellipsoid(kulit, V(0, y - 0.034, 0.046), 0.066, 0.032, 0.052, b, 12, 7);            // dagu
  ellipsoid(kulit, V(0, y + 0.063, 0.108), 0.032, 0.018, 0.02, b, 10, 7);             // hidung pesek
  ellipsoid(kulit, V(0, y + 0.092, 0.092), 0.017, 0.032, 0.016, b, 8, 6);
  for (const sx of [1, -1]) {
    ellipsoid(kulit, V(sx * 0.07, y + 0.054, 0.058), 0.028, 0.026, 0.034, b, 10, 7);  // pipi
    ellipsoid(gelap, V(sx * 0.015, y + 0.06, 0.125), 0.008, 0.006, 0.006, b, 6, 4);
    // Telinga bundar lebar.
    const q = putar(UP, sx * 0.5).multiply(putar(FWD, -sx * 0.18));
    ellipsoid(kulit, V(sx * 0.122, y + 0.098, 0.012), 0.044, 0.05, 0.015, b, 12, 7, q);
    ellipsoid(gelap, V(sx * 0.128, y + 0.096, 0.02), 0.026, 0.031, 0.013, b, 10, 6, q);
  }
  // Seringai: lengkung di permukaan moncong, kedua sudutnya naik.
  const at = (th, luar = 0) => V((0.088 + luar) * Math.sin(th), y - 0.012 + 0.062 * (1 - Math.cos(th)), 0.052 + (0.063 + luar) * Math.cos(th));
  const pts = [];
  for (let i = 0; i <= 14; i++) pts.push(at(lerp(-1.12, 1.12, i / 14), -0.002));
  pathTube(gelap, pts, (t) => 0.006 + 0.0135 * Math.sin(PI * t), 7, () => [[b, 1]]);
  for (let i = 0; i < 8; i++) {
    const th = lerp(-0.86, 0.86, i / 7), besar = Math.abs(i - 3.5) < 1 ? 1.18 : i === 1 || i === 6 ? 1.12 : 0.95;
    ellipsoid(gigi, at(th, 0.0085).add(V(0, 0.004, 0)), 0.0098 * besar, 0.0115 * besar, 0.0055, b, 7, 5, putar(UP, th));
  }
  return [kulit, gelap, gigi];
}

/** Mata menyala: bola mata besar tanpa bayangan (selalu terang) dengan biji mata kecil; pendar menempel di Head. */
function mataNyala(S, it, L) {
  const b = S.idx.Head, y = S.J.Head.y + 0.1, r = it.ukuran ?? 0.03, pendar = [];
  const bola = new Piece({ ...L, nyala: true, pendar }), biji = new Piece({ ...L, warna: it.warnaBiji || 'rambut', tanpaGaris: true });
  for (const sx of [1, -1]) {
    const c = V(sx * 0.044, y, 0.074), d = V(sx * 0.12, -0.03, 1).normalize();
    ellipsoid(bola, c, r, r * 0.94, r * 0.8, b, 14, 9);
    ellipsoid(biji, V().copy(c).addScaledVector(d, r * 0.72), r * 0.3, r * 0.16, r * 0.3, b, 9, 5, arahkan(d));
    pendar.push({ tulang: 'Head', at: V().copy(c).addScaledVector(d, r * 0.95), ukuran: it.pendar ?? 0.17, kuat: 0.55 });
  }
  return [bola, biji];
}

/** Dada & perut tanpa bulu: dua bidang dada lebar dan perut membulat, warna kulit. */
function dadaPolos(S, it, L) {
  const pc = new Piece(L), J = S.J, I = S.idx, set = S.set(TORSO), z0 = J.spine_02.z;
  const depan = (x, y) => { const R = S.section(V(x, y, z0), UP, FWD, LEFT, -0.025, 0.025, 16, set); return z0 + R[0]; };
  const yD = lerp(J.spine_03.y, J.neck_01.y, 0.42), yP = lerp(J.pelvis.y, J.spine_02.y, 0.6);
  for (const sx of [1, -1]) ellipsoid(pc, V(sx * 0.082, yD, depan(0.06, yD) - 0.042), 0.1, 0.078, 0.062, [[I.spine_03, 1]], 14, 9, putar(FWD, sx * 0.16));
  ellipsoid(pc, V(0, yP, depan(0, yP) - 0.075), 0.128, 0.16, 0.1, (p) => { const t = clamp01((p.y - J.pelvis.y) / (J.spine_03.y - J.pelvis.y)); return t < 0.5 ? [[I.pelvis, 0.7 - t], [I.spine_01, 0.3 + t]] : [[I.spine_01, 1.6 - t * 1.6], [I.spine_02, t * 1.6 - 0.6]]; }, 16, 10);
  return [pc];
}

/** Cakar pendek melengkung di ujung jari tangan. */
function cakarJari(S, it, L) {
  const pc = new Piece(L), J = S.J, I = S.idx, len = it.panjang ?? 0.045;
  for (const s of ['l', 'r']) for (const j of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    const a = J[`${j}_03_${s}`], b = J[`${j}_04_${s}`], t = I[`${j}_03_${s}`];
    if (!a || !b || t == null) continue;
    const d = V().subVectors(b, a).normalize(), pts = [], n = len * (j === 'thumb' || j === 'pinky' ? 0.8 : 1);
    for (let i = 0; i <= 4; i++) { const u = i / 4; pts.push(V().copy(b).addScaledVector(d, -0.008 + n * u).add(V(0, -0.016 * u * u, 0))); }
    pathTube(pc, pts, (u) => 0.0095 * (1 - 0.88 * u), 6, () => [[t, 1]]);
  }
  return [pc];
}

/** Ranting bambu berdaun kering yang tersangkut di surai. */
function ranting(S, it, L) {
  const kayu = new Piece({ ...L, warna: it.warnaRanting || 'senjata' }), daun = new Piece(L), b = S.idx.Head, w = () => [[b, 1]], y = S.J.Head.y;
  const p0 = V(0.055, y + 0.2, -0.03), pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V().copy(p0).add(V(0.1 * t + 0.03 * Math.sin(t * 5), 0.2 * t, -0.05 * t))); }
  pathTube(kayu, pts, (t) => 0.0085 * (1 - 0.45 * t), 5, w);
  for (const [i, dx, dy, dz, len] of [[3, 0.9, 0.5, 0.25, 0.12], [5, -0.6, 0.9, 0.2, 0.11], [6, 0.7, 0.8, -0.1, 0.125]]) {
    const arah = V(dx, dy, dz).normalize(), n = V(-dz, 0.25, 1).normalize();
    rumpun(daun, pts[i], n, arah, len, 0.042, 0.12, [[b, 1]]);
  }
  return [kayu, daun];
}

/** Jenis → pembuat potongan (rig model), disatukan ke BUILD lewat pakaianMakhluk.js. */
export const BAGIAN_BULU = { bulu, surai, wajahJail, mataNyala, dadaPolos, cakarJari, ranting };

/** Versi sederhana untuk rig placeholder; true bila jenisnya dikenal. */
export function placeholderBulu(rig, P, it, col) {
  const j = rig.j, H = rig.headAnchor, c = col(it.warna), bulk = rig.def.build?.bulk ?? 1;
  const kerucut = (sendi, n, r, y, len, tebal, miring = 0.5) => {
    for (let i = 0; i < n; i++) {
      const a = (i + acak(i + y * 60) * 0.4) / n * TAU;
      rig.part(new THREE.ConeGeometry(tebal, len, 5), i % 3 ? c : col('kedua'), sendi, [Math.sin(a) * r, y, Math.cos(a) * r], [PI - Math.cos(a) * miring, 0, Math.sin(a) * miring], 0.7);
    }
  };
  switch (it.jenis) {
    case 'bulu':
      for (const s of ['L', 'R']) {
        kerucut(j['uArm' + s], 6, 0.075 * bulk, -0.1, 0.17, 0.045); kerucut(j['uArm' + s], 6, 0.07 * bulk, -0.22, 0.17, 0.04);
        kerucut(j['lArm' + s], 6, 0.06 * bulk, -0.08, 0.17, 0.04); kerucut(j['lArm' + s], 6, 0.055 * bulk, -0.2, 0.16, 0.036);
        kerucut(j['thigh' + s], 6, 0.09 * bulk, -0.24, 0.18, 0.045, 0.4); kerucut(j['shin' + s], 6, 0.07 * bulk, -0.16, 0.18, 0.042, 0.4);
      }
      kerucut(j.chest, 9, 0.18 * bulk, 0.12, 0.24, 0.07); kerucut(j.spine, 9, 0.17 * bulk, 0.12, 0.22, 0.065);
      kerucut(j.spine, 12, 0.18 * bulk, -0.08, 0.34, 0.075, 0.25);
      return true;
    case 'surai':
      for (let i = 0; i < 13; i++) {
        const ph = lerp(-2.5, 2.5, i / 12), d = V(Math.sin(ph), Math.cos(ph), -0.35).normalize();
        const m = rig.part(new THREE.ConeGeometry(0.05, 0.2, 5), i % 2 ? c : col('kedua'), H, [d.x * 0.18, 0.1 + d.y * 0.18, d.z * 0.12], [0, 0, 0], 0.7);
        m.quaternion.copy(arahkan(d));
      }
      return true;
    case 'wajahJail':
      rig.part(new THREE.SphereGeometry(0.09, 12, 8), c, H, [0, 0.02, 0.07], [0, 0, 0], 0.7).scale.set(1.1, 0.65, 0.9);
      rig.part(new THREE.BoxGeometry(0.13, 0.03, 0.03), col(it.warnaMulut || 'rambut'), H, [0, 0.012, 0.142], [0, 0, 0], 0);
      rig.part(new THREE.BoxGeometry(0.115, 0.016, 0.03), col(it.warnaGigi || 'aksen'), H, [0, 0.018, 0.146], [0, 0, 0], 0);
      for (const sx of [1, -1]) rig.part(new THREE.SphereGeometry(0.05, 10, 7), c, H, [sx * 0.15, 0.1, 0], [0, 0, 0], 0.7).scale.set(1, 1.1, 0.35);
      return true;
    case 'mataNyala':
      for (const sx of [1, -1]) {
        rig.part(new THREE.SphereGeometry(0.034, 10, 8), c, H, [sx * 0.052, 0.1, 0.13], [0, 0, 0], 0.5);
        rig.part(new THREE.SphereGeometry(0.011, 8, 6), col(it.warnaBiji || 'rambut'), H, [sx * 0.055, 0.098, 0.162], [0, 0, 0], 0);
      }
      return true;
    case 'dadaPolos':
      rig.part(new THREE.SphereGeometry(0.14 * bulk, 12, 8), c, j.chest, [0, 0.06, 0.09]).scale.set(1.15, 0.9, 0.55);
      rig.part(new THREE.SphereGeometry(0.13 * bulk, 12, 8), c, j.spine, [0, 0.06, 0.08]).scale.set(1, 1.1, 0.6);
      return true;
    case 'cakarJari':
      for (const s of ['L', 'R']) for (const x of [-0.03, 0, 0.03]) rig.part(new THREE.ConeGeometry(0.011, 0.06, 5), c, j['hand' + s], [x, -0.1, 0.02], [PI, 0, 0], 0.6);
      return true;
    case 'ranting':
      rig.part(new THREE.CylinderGeometry(0.006, 0.009, 0.2, 5), col(it.warnaRanting || 'senjata'), H, [0.1, 0.3, -0.03], [0, 0, -0.45], 0.6);
      for (const [x, y, r] of [[0.17, 0.37, -1.1], [0.12, 0.42, 0.3]]) rig.part(new THREE.ConeGeometry(0.022, 0.11, 4), c, H, [x, y, -0.03], [0, 0, r], 0.6);
      return true;
    default: return false;
  }
}

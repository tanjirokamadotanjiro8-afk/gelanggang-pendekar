// Badan Naga Tirta (CLAUDE.md §8): ular raksasa beruas tanpa kaki, bersisik hijau kebiruan, berpelat perut pucat, bersirip
// punggung, bermahkota dan berhias emas. Seluruh badan satu SkinnedMesh pada kerangka lurus: 27 sendi tulang punggung
// (kepala → ekor, di sepanjang −Z) + rahang, mata, lidah, dan dua sirip pipi. Geraknya di ularRig.js.
// Mahkota berupa gelang emas dengan pucuk-pucuk ombak yang melengkung ke belakang, kalung bertetes, gelang badan, dan
// ujung ekor emas: rancangan sendiri, bukan salinan mahkota wayang, naga tangga candi, atau naga dari karya mana pun.
import * as THREE from 'three';
import { makeToon, outlineMat, smoothNormalGeometry } from '../fx/toon.js';

export const PANJANG = 5.9;             // sendi kepala → ujung ekor (m)
export const RUAS = 26;                 // jarak antarsendi = PANJANG / RUAS
export const SEG = PANJANG / RUAS;
export const TULANG = { rahang: RUAS + 1, mata: RUAS + 2, lidah: RUAS + 3, siripKi: RUAS + 4, siripKa: RUAS + 5 };
const PELAT = 0.19;                     // panjang satu ruas kulit (m)
const KOLOM = 12;                       // sisi penampang badan
const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;

// Jari-jari badan menurut bagian panjang (0 = sendi kepala, 1 = ujung ekor): leher ramping, perut tebal, ekor meruncing.
const JARI = [[0, 0.135], [0.06, 0.13], [0.15, 0.158], [0.28, 0.198], [0.42, 0.218], [0.56, 0.206], [0.7, 0.165], [0.83, 0.112], [0.93, 0.064], [1, 0.03]];
/** Jari-jari badan (m) pada jarak s dari sendi kepala. */
export function jariBadan(s) {
  const t = clamp01(s / PANJANG);
  let i = 1;
  while (i < JARI.length - 1 && t > JARI[i][0]) i++;
  const [a, ra] = JARI[i - 1], [b, rb] = JARI[i], u = clamp01((t - a) / (b - a));
  return lerp(ra, rb, u * u * (3 - 2 * u) * 0.5 + u * 0.5);
}

/** Bobot tulang punggung di jarak s: dua sendi terdekat. */
const bobotS = (s) => { const j = Math.min(RUAS, Math.max(0, s / SEG)), i = Math.min(RUAS - 1, Math.floor(j)); return [[i, 1 - (j - i)], [i + 1, j - i]]; };
const kaku = (i) => () => [[i, 1]];

/** Titik penampang badan: sudut th dari punggung (0 = atas, ke arah +X), jarak s, tambahan jari-jari m. */
function penampang(s, th, kali = 1, m = 0) {
  const r = jariBadan(s) * kali + m, c = Math.cos(th);
  return V(Math.sin(th) * r * 1.03, c * r * (c < 0 ? 0.88 : 1), -s);
}

// ---------- penyusun geometri ----------
class Rakit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.si = []; this.sw = []; this.i = []; }
  titik(p, n, c, w, u = 0, v = 0) {
    this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.uv.push(u, v);
    const [a, b] = [w[0], w[1] || [0, 0]];
    this.si.push(a[0], b[0], 0, 0); this.sw.push(a[1], b[1], 0, 0);
    return this.p.length / 3 - 1;
  }
  segi3(a, b, c) { this.i.push(a, b, c); }
  /** Muka datar dari daftar titik cembung (urutan berlawanan jarum jam dilihat dari luar). */
  muka(pts, c, w) {
    const n = V().crossVectors(V().subVectors(pts[1], pts[0]), V().subVectors(pts[2], pts[0])).normalize();
    const b = pts.map((p) => this.titik(p, n, c, w(p)));
    for (let k = 1; k < b.length - 1; k++) this.segi3(b[0], b[k], b[k + 1]);
  }
  geometri() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4));
    g.setIndex(this.i);
    return g;
  }
}

/**
 * Selubung dari cincin-cincin titik (rows[j][k], depan → belakang; k berputar dari atas ke +X). Normal halus dihitung
 * dari kisi; warna(j, k) per petak agar batas warna tegas. uv(j, k) → [u, v] titik; bobot(p, j) → bobot tulang.
 */
function selubung(rk, rows, warna, bobot, { uv = null, tutupDepan = false, tutupBelakang = false } = {}) {
  const J = rows.length, K = rows[0].length, N = rows.map((r) => r.map(() => V()));
  const e1 = V(), e2 = V(), n = V();
  for (let j = 0; j < J - 1; j++) for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K, a = rows[j][k], b = rows[j][k1], c = rows[j + 1][k], d = rows[j + 1][k1];
    n.crossVectors(e1.subVectors(d, a), e2.subVectors(c, b));
    for (const v of [N[j][k], N[j][k1], N[j + 1][k], N[j + 1][k1]]) v.add(n);
  }
  for (const r of N) for (const v of r) v.normalize();
  for (let j = 0; j < J - 1; j++) for (let k = 0; k < K; k++) {
    const k1 = (k + 1) % K, w = warna(j, k), q = [[j, k, k], [j, k1, k + 1], [j + 1, k, k], [j + 1, k1, k + 1]];
    const id = q.map(([y, x, ux]) => { const t = uv ? uv(y, ux, j) : [0, 0]; return rk.titik(rows[y][x], N[y][x], w, bobot(rows[y][x], y), t[0], t[1]); });
    rk.segi3(id[0], id[1], id[2]); rk.segi3(id[1], id[3], id[2]);
  }
  for (const [ya, j, arah] of [[tutupDepan, 0, 1], [tutupBelakang, J - 1, -1]]) {
    if (!ya) continue;
    const c = rows[j].reduce((s, p) => s.add(p), V()).multiplyScalar(1 / K), nn = V(0, 0, arah), w = warna(Math.min(j, J - 2), 0);
    const o = rk.titik(c, nn, w, bobot(c, j)), t = rows[j].map((p) => rk.titik(p, nn, w, bobot(p, j)));
    for (let k = 0; k < K; k++) { const k1 = (k + 1) % K; if (arah > 0) rk.segi3(o, t[k1], t[k]); else rk.segi3(o, t[k], t[k1]); }
  }
}

function elips(rk, c, r, warna, bobot, { q = null, seg = 10, baris = 7 } = {}) {
  const id = [];
  for (let j = 0; j <= baris; j++) for (let k = 0; k <= seg; k++) {
    const a = Math.PI * j / baris, b = TAU * k / seg, d = V(Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b));
    const p = V(d.x * r[0], d.y * r[1], d.z * r[2]), n = V(d.x / r[0], d.y / r[1], d.z / r[2]).normalize();
    if (q) { p.applyQuaternion(q); n.applyQuaternion(q); }
    p.add(c); id.push(rk.titik(p, n, warna, bobot(p)));
  }
  for (let j = 0; j < baris; j++) for (let k = 0; k < seg; k++) {
    const a = j * (seg + 1) + k, b = a + 1, d = a + seg + 1, e = d + 1;
    rk.segi3(id[a], id[d], id[b]); rk.segi3(id[b], id[d], id[e]);
  }
}

/**
 * Lempeng tebal dari garis luar 2D [[a, b], …] (searah jarum jam maupun sebaliknya): titik = asal + a·sa + b·sb, tebal ke
 * arah sn; `tipis(b)` mengecilkan tebal ke pucuk. Dipakai untuk pucuk mahkota dan sirip.
 */
function lempeng(rk, garis, { asal, sa, sb, sn, tebal, tipis = () => 1, warna, bobot }) {
  const g = garis.map(([a, b]) => new THREE.Vector2(a, b));
  if (THREE.ShapeUtils.area(g) < 0) g.reverse();
  const kiri = V().crossVectors(sa, sb).dot(sn) > 0 ? 1 : -1; // muka yang berlawanan jarum jam dilihat dari +sn
  const di = (v, s) => V().copy(asal).addScaledVector(sa, v.x).addScaledVector(sb, v.y).addScaledVector(sn, s * tebal * 0.5 * tipis(v.y));
  const atas = g.map((v) => di(v, kiri)), bawah = g.map((v) => di(v, -kiri)), col = typeof warna === 'function' ? warna : () => warna;
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(g, [])) {
    const c = col((g[i].y + g[j].y + g[k].y) / 3);
    rk.muka([atas[i], atas[j], atas[k]], c, bobot); rk.muka([bawah[i], bawah[k], bawah[j]], c, bobot);
  }
  for (let i = 0; i < g.length; i++) { const j = (i + 1) % g.length; rk.muka([bawah[i], bawah[j], atas[j], atas[i]], col((g[i].y + g[j].y) / 2), bobot); }
}

/** Pucuk ombak: melengkung ke belakang lalu menggulung di ujung. a = ke depan, b = ke atas; tinggi h, lebar kaki l. */
const pucukOmbak = (h, l, gulung = 1) => {
  const o = [], depan = (t) => [l * 0.5 - (0.25 * t + 0.95 * t * t) * l * gulung, h * (1.12 * t - 0.12 * t * t)];
  for (let i = 0; i <= 5; i++) o.push(depan(i / 5));
  const [ax, ay] = depan(1);
  o.push([ax - l * 0.42 * gulung, ay - h * 0.09], [ax - l * 0.5 * gulung, ay - h * 0.27], [ax - l * 0.22 * gulung, ay - h * 0.2]); // ujung menggulung
  o.push([-l * 0.42 * gulung + l * 0.02, h * 0.46], [-l * 0.5, h * 0.16], [-l * 0.52, 0]);
  return o;
};

/** Tekstur sisik: dua baris sisik berselang-seling per petak, tepi membulat ke arah ekor. Pengali warna (linear). */
let _sisik = null;
function teksturSisik() {
  if (_sisik) return _sisik;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = (y + 0.5) / N * 2, baris = Math.floor(v), lv = v - baris, u = (((x + 0.5) / N + baris * 0.5) % 1) - 0.5;
    const tepi = 1 - 0.46 * Math.pow(Math.abs(u) * 2, 2.2), sisa = tepi - lv;
    const g = sisa < 0 ? 0.62 : sisa < 0.11 ? 0.42 : sisa < 0.2 ? 0.86 : 1;
    d.set([g * 255, g * 255, g * 255, 255], (y * N + x) * 4);
  }
  const t = _sisik = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------- bagian badan ----------
function badan(sisik, polos, W) {
  const rows = [], info = [], n = Math.round(PANJANG / PELAT), pelat = PANJANG / n;
  const BAND = [[0, 0.93], [0.16, 1.03], [0.58, 1.055], [0.92, 1.05]];
  for (let p = 0; p < n; p++) for (const [u, kali] of BAND) {
    const s = (p + u) * pelat;
    rows.push(Array.from({ length: KOLOM }, (_, k) => penampang(s, TAU * k / KOLOM, kali)));
    info.push({ s, u, p });
  }
  rows.push(Array.from({ length: KOLOM }, (_, k) => penampang(PANJANG, TAU * k / KOLOM, 0.9)));
  info.push({ s: PANJANG, u: 1, p: n });
  const perut = (k) => k >= 4 && k < 8, lipat = (j) => j % 4 === 3;
  const uv = (y, x, j) => [x, lipat(j) ? (y > j ? 1 : 0.97) : info[y].u / 0.95];
  const pilih = (saring) => (rk, warna) => { // petak punggung (bersisik) dan perut/lipatan (polos) dipisah menurut bahan
    const K = KOLOM, tiru = new Rakit();
    selubung(tiru, rows, (j, k) => ({ r: j, g: k, b: 0 }), (p) => bobotS(-p.z), { uv });
    for (let i = 0; i < tiru.i.length; i += 6) {
      const a = tiru.i[i], j = tiru.c[a * 3], k = tiru.c[a * 3 + 1] % K;
      if (!saring(j, k)) continue;
      const c = warna(j, k), baru = new Map();
      for (let t = 0; t < 6; t++) {
        const v = tiru.i[i + t];
        if (!baru.has(v)) baru.set(v, rk.titik(V(...tiru.p.slice(v * 3, v * 3 + 3)), V(...tiru.n.slice(v * 3, v * 3 + 3)), c, [[tiru.si[v * 4], tiru.sw[v * 4]], [tiru.si[v * 4 + 1], tiru.sw[v * 4 + 1]]], tiru.uv[v * 2], tiru.uv[v * 2 + 1]));
        rk.i.push(baru.get(v));
      }
    }
  };
  pilih((j, k) => !lipat(j) && !perut(k))(sisik, () => W.utama);
  pilih((j, k) => lipat(j) || perut(k))(polos, (j) => (lipat(j) ? W.kedua : W.kulit));
  return pelat;
}

/** Sirip punggung: satu bilah melengkung per ruas kulit, tertinggi di tengkuk, mengecil ke ekor. */
function siripPunggung(rk, W, pelat, hindari) {
  for (let p = 1; (p + 0.5) * pelat < PANJANG - 0.45; p++) {
    const s = (p + 0.42) * pelat;
    if (hindari.some((x) => Math.abs(x - s) < 0.11)) continue;
    const t = s / PANJANG, h = lerp(0.19, 0.07, Math.pow(t, 0.55)), l = lerp(0.15, 0.1, t), r = jariBadan(s);
    lempeng(rk, pucukOmbak(h, l, 0.85), { asal: V(0, r * 0.97, -s), sa: V(0, 0, 1), sb: V(0, 1, 0), sn: V(1, 0, 0), tebal: 0.034, tipis: (b) => 1 - 0.75 * clamp01(b / h), warna: W.rambut, bobot: () => bobotS(s) });
  }
}

/** Gelang emas melingkari badan di s0…s1: bidang emas dengan dua bibir emas tua; permata air di kedua sisi. */
function gelang(rk, W, s0, s1, { tebal = 0.026, permata = 0.03, sudut = [1.35, -1.35] } = {}) {
  const b = Math.min(0.024, (s1 - s0) * 0.28), S = [[s0, 0], [s0 + 0.004, tebal * 1.25], [s0 + b, tebal * 1.25], [s0 + b + 0.004, tebal * 0.8], [s1 - b - 0.004, tebal * 0.8], [s1 - b, tebal * 1.25], [s1 - 0.004, tebal * 1.25], [s1, 0]];
  const K = 16, rows = S.map(([s, m]) => Array.from({ length: K }, (_, k) => penampang(s, TAU * k / K, 1.03, m)));
  selubung(rk, rows, (j) => (j <= 2 || j >= 4 ? W.senjata : W.aksen), (p) => bobotS(-p.z));
  const sm = (s0 + s1) / 2;
  for (const a of sudut) elips(rk, penampang(sm, a, 1.03, tebal * 0.8), [permata, permata, permata * 1.15], W.ilmu, () => bobotS(sm), { seg: 8, baris: 6 });
}

/** Kalung lebar di leher dengan tetes-tetes emas yang menjuntai di dada. */
function kalung(rk, W) {
  gelang(rk, W, 0.44, 0.585, { tebal: 0.036, permata: 0.0001, sudut: [] });
  for (let i = -3; i <= 3; i++) {
    const a = Math.PI + i * 0.37, besar = i === 0, s = 0.628 + (besar ? 0.035 : 0.012 * (3 - Math.abs(i)));
    const c = penampang(s, a, 1.05, 0.018), w = () => bobotS(s), L = besar ? 0.075 : 0.05;
    elips(rk, c, [besar ? 0.045 : 0.028, besar ? 0.03 : 0.022, L], W.aksen, w, { seg: 8, baris: 6 });
    if (besar) elips(rk, penampang(s + 0.008, a, 1.05, 0.044), [0.028, 0.018, 0.04], W.ilmu, w, { seg: 8, baris: 6 });
  }
  elips(rk, penampang(0.512, Math.PI, 1.03, 0.032), [0.05, 0.026, 0.04], W.ilmu, () => bobotS(0.512), { seg: 10, baris: 6 }); // permata utama
}

/** Ujung ekor: selongsong emas dan sirip ekor tiga bilah seperti percikan ombak. */
function ujungEkor(rk, W) {
  const s0 = PANJANG - 0.36, w = (s) => () => bobotS(s), K = 12;
  const S = [[s0, 0.0], [s0 + 0.006, 0.02], [s0 + 0.04, 0.02], [s0 + 0.046, 0.012], [PANJANG - 0.06, 0.016], [PANJANG + 0.02, 0.0]];
  selubung(rk, S.map(([s, m]) => Array.from({ length: K }, (_, k) => { const p = penampang(Math.min(s, PANJANG), TAU * k / K, 1.03, m); p.z = -s; return p; })), (j) => (j < 3 ? W.senjata : W.aksen), (p) => bobotS(-p.z), { tutupBelakang: true });
  const e = PANJANG - 0.03;
  for (const [miring, h, l] of [[0.0, 0.34, 0.13], [0.72, 0.25, 0.1], [-0.72, 0.25, 0.1]]) {
    const sb = V(0, Math.sin(miring), -Math.cos(miring)), sa = V(0, Math.cos(miring), Math.sin(miring)).multiplyScalar(miring < 0 ? -1 : 1);
    lempeng(rk, pucukOmbak(h, l, 0.6), { asal: V(0, 0, -e), sa, sb, sn: V(1, 0, 0), tebal: 0.04, tipis: (b) => 1 - 0.7 * clamp01(b / h), warna: miring ? W.rambut : W.ilmu, bobot: w(PANJANG) });
  }
}

/** Kepala: tengkorak + rahang atas, rahang bawah, mata, alis, taring, lidah, sirip pipi. Ruang = sendi kepala, moncong +Z. */
function kepala(rk, W) {
  const K = 14, sup = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.82);
  const cincin = ([z, w, atas, bawah]) => Array.from({ length: K }, (_, k) => {
    const a = TAU * k / K, c = Math.cos(a), m = (atas + bawah) / 2, h = (atas - bawah) / 2;
    return V(sup(Math.sin(a)) * w, m + sup(c) * h, z);
  });
  // [z, setengah lebar, atas, bawah]: moncong membulat sedikit terangkat → pipi lebar → tengkuk.
  const ATAS = [[0.452, 0.03, 0.072, 0.02], [0.44, 0.068, 0.098, 0.0], [0.4, 0.092, 0.108, -0.016], [0.33, 0.104, 0.1, -0.026], [0.25, 0.126, 0.112, -0.032], [0.17, 0.158, 0.142, -0.038], [0.08, 0.176, 0.16, -0.05], [0, 0.156, 0.152, -0.075], [-0.09, 0.132, 0.136, -0.112]];
  selubung(rk, ATAS.map(cincin), (j, k) => (k >= 5 && k < 9 && j < 6 ? W.kedua : j < 7 && (k === 4 || k === 9) ? W.kulit : W.utama), kaku(0), { tutupDepan: true, tutupBelakang: true });
  const BAWAH = [[0.425, 0.03, -0.012, -0.042], [0.405, 0.062, -0.008, -0.062], [0.33, 0.088, -0.012, -0.082], [0.22, 0.112, -0.02, -0.1], [0.1, 0.138, -0.028, -0.118], [0.0, 0.13, -0.04, -0.128], [-0.07, 0.112, -0.06, -0.124]];
  const rahang = kaku(TULANG.rahang);
  selubung(rk, BAWAH.map(cincin), (j, k) => (k < 3 || k >= 11 ? W.kedua : W.kulit), rahang, { tutupDepan: true, tutupBelakang: true });
  // Mata keemasan berbiji tegak, alis tebal yang menurun ke depan (tatapan tegas), lubang hidung.
  for (const x of [1, -1]) {
    const c = V(x * 0.13, 0.078, 0.2), d = V(x * 0.8, 0.12, 0.62).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d), mata = kaku(TULANG.mata);
    elips(rk, c, [0.06, 0.053, 0.036], W.aksen, mata, { q, seg: 12, baris: 8 });
    elips(rk, V().copy(c).addScaledVector(d, 0.022), [0.014, 0.043, 0.019], W.kedua, mata, { q, seg: 8, baris: 7 });
    elips(rk, V().copy(c).addScaledVector(d, 0.036).add(V(x * 0.004, 0.02, 0.006)), [0.01, 0.011, 0.006], W.kulit, mata, { q, seg: 6, baris: 5 });
    const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, x * 0.42, x * -0.3, 'YXZ'));
    elips(rk, V(x * 0.132, 0.142, 0.192), [0.03, 0.016, 0.094], W.kedua, kaku(0), { q: qa, seg: 10, baris: 6 });
    elips(rk, V(x * 0.042, 0.094, 0.425), [0.012, 0.01, 0.014], W.kedua, kaku(0), { seg: 7, baris: 5 });
    // Taring atas dan gigi rahang bawah.
    const taring = (px, py, pz, h, r, b) => {
      const dasar = V(px, py, pz), pucuk = V(px * 0.94, py - h, pz - Math.abs(h) * 0.22), n = 6, c0 = Array.from({ length: n }, (_, k) => V(px + Math.sin(TAU * k / n) * r, py, pz + Math.cos(TAU * k / n) * r));
      for (let k = 0; k < n; k++) rk.muka(h > 0 ? [c0[k], pucuk, c0[(k + 1) % n]] : [c0[k], c0[(k + 1) % n], pucuk], W.kulit, b);
      rk.muka(h > 0 ? c0 : [...c0].reverse(), W.kulit, () => b(dasar));
    };
    taring(x * 0.068, -0.004, 0.385, 0.088, 0.017, kaku(0));
    taring(x * 0.088, -0.022, 0.3, 0.04, 0.012, kaku(0));
    taring(x * 0.05, -0.012, 0.385, -0.04, 0.011, rahang);
    taring(x * 0.08, -0.014, 0.27, -0.034, 0.011, rahang);
    // Sirip pipi: kipas berselaput dengan tiga jari sirip.
    const kipas = [[0.03, 0.06], [-0.06, 0.13], [-0.2, 0.2], [-0.19, 0.115], [-0.3, 0.085], [-0.235, 0.015], [-0.27, -0.07], [-0.15, -0.055], [-0.03, -0.075], [0.04, -0.03]];
    const buka = 0.72, sa = V(-x * Math.sin(buka), 0, Math.cos(buka)); // bagian belakang kipas menjauh dari kepala
    lempeng(rk, kipas, { asal: V(x * 0.158, 0.02, 0), sa, sb: V(0, 1, 0), sn: V(x * Math.cos(buka), 0, Math.sin(buka)), tebal: 0.024, warna: W.rambut, bobot: kaku(x > 0 ? TULANG.siripKi : TULANG.siripKa) });
    // Jari-jari sirip: tiga rusuk gelap yang menyebar dari pangkal ke ujung kipas.
    for (const [a, b] of [[-0.17, 0.165], [-0.24, 0.07], [-0.21, -0.05]]) {
      const arah = V().copy(sa).multiplyScalar(a).add(V(0, b, 0)), panjang = arah.length() / 2;
      elips(rk, V(x * 0.158, 0.02, 0).addScaledVector(arah, 0.5), [0.011, 0.017, panjang], W.kedua, kaku(x > 0 ? TULANG.siripKi : TULANG.siripKa), { q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), arah.normalize()), seg: 6, baris: 6 });
    }
  }
  // Lidah bercabang (warna air), tersembunyi di dalam mulut sampai dijulurkan.
  const lid = kaku(TULANG.lidah);
  lempeng(rk, [[-0.02, -0.013], [0.17, -0.012], [0.25, -0.05], [0.262, -0.044], [0.2, 0.0], [0.262, 0.044], [0.25, 0.05], [0.17, 0.012], [-0.02, 0.013]], { asal: V(0, -0.022, 0.24), sa: V(0, 0, 1), sb: V(1, 0, 0), sn: V(0, 1, 0), tebal: 0.012, warna: W.ilmu, bobot: lid });
}

/** Mahkota ombak: gelang emas di ubun-ubun, pucuk tengah tertinggi, pucuk samping makin rendah ke belakang, permata air. */
function mahkota(rk, W) {
  const c = V(0, 0.128, 0.055), rx = 0.142, rz = 0.158, K = 18, b0 = kaku(0), miring = 0.16;
  const di = (a, r, y) => { const x = Math.sin(a) * rx * r, z = Math.cos(a) * rz * r; return V(c.x + x, c.y + y + z * miring, c.z + z); };
  const P = [[0.9, -0.03], [1.07, -0.028], [1.12, -0.012], [1.05, -0.006], [1.05, 0.032], [1.12, 0.038], [1.07, 0.056], [0.9, 0.05]];
  // Cincin mendatar: baris = profil luar dari bawah ke atas (k berputar dari depan ke +X).
  const rows = P.map(([r, y]) => Array.from({ length: K }, (_, k) => di(TAU * k / K, r, y)));
  selubung(rk, rows, (j) => (j === 3 ? W.aksen : W.senjata), b0);
  const atas = 0.04, naik = V(0, 1, 0), maju = V(0, 0, 1), sn = V(1, 0, 0);
  const pucuk = (x, z, h, l, tebal = 0.042) => lempeng(rk, pucukOmbak(h, l), { asal: V(x, c.y + atas + (z - c.z) * miring, z), sa: maju, sb: naik, sn, tebal, tipis: (b) => 1 - 0.55 * clamp01(b / h), warna: W.aksen, bobot: b0 });
  pucuk(0, c.z + 0.125, 0.27, 0.135, 0.05);
  for (const x of [1, -1]) { pucuk(x * 0.088, c.z + 0.082, 0.215, 0.115); pucuk(x * 0.138, c.z - 0.01, 0.165, 0.105); pucuk(x * 0.108, c.z - 0.1, 0.12, 0.09); }
  elips(rk, V(0, c.y + 0.032, c.z + rz * 1.1), [0.036, 0.044, 0.026], W.ilmu, b0, { seg: 10, baris: 7 });
  for (const a of [0.75, -0.75, 1.6, -1.6]) elips(rk, di(a, 1.08, 0.014), [0.02, 0.022, 0.02], W.ilmu, b0, { seg: 7, baris: 5 });
}

/** Gelang-gelang emas di badan (jarak dari sendi kepala, m). */
const GELANG = [1.42, 2.34, 3.26, 4.14, 4.9];

// Geometri badan per palet: disusun sekali lalu dipakai ulang di laga berikutnya (menyusunnya terasa sebagai jeda di HP).
const tersusun = new Map();
// Bahan yang sedang tidak dipakai: disimpan, bukan dibuang, agar shader-nya tidak dirakit lagi di laga berikutnya.
const bahanBebas = [];

/** { geo: [sisik, polos], tepi: garis tepi gabungan, segitiga } untuk palet P. */
function geometriBadan(P) {
  const kunci = [P.primary, P.secondary, P.accent, P.skin, P.hair, P.weapon, P.glow].join();
  let hasil = tersusun.get(kunci);
  if (hasil) return hasil;
  const warna = (h) => new THREE.Color(h);
  const W = { utama: warna(P.primary), kedua: warna(P.secondary), aksen: warna(P.accent), kulit: warna(P.skin), rambut: warna(P.hair), senjata: warna(P.weapon), ilmu: warna(P.glow) };
  const sisik = new Rakit(), polos = new Rakit();
  const pelat = badan(sisik, polos, W);
  siripPunggung(polos, W, pelat, [...GELANG, 0.51]);
  for (const s of GELANG) gelang(polos, W, s - 0.042, s + 0.042, { tebal: 0.024, permata: 0.028 });
  kalung(polos, W); ujungEkor(polos, W); kepala(polos, W); mahkota(polos, W);
  const geo = [sisik.geometri(), polos.geometri()];
  // Satu garis tepi untuk seluruh badan (gabungan kedua geometri, normal dihaluskan).
  const semua = new Rakit(), n0 = sisik.p.length / 3;
  for (const k of ['p', 'n', 'uv', 'c', 'si', 'sw']) semua[k] = sisik[k].concat(polos[k]);
  semua.i = sisik.i.concat(polos.i.map((v) => v + n0));
  hasil = { geo, tepi: smoothNormalGeometry(semua.geometri()), segitiga: semua.i.length / 3 };
  tersusun.set(kunci, hasil);
  return hasil;
}

/**
 * Menyusun badan. P = palet (kunci kode). Mengembalikan { grup, tulang[], bahan[], kerangka }; `tulang[0…RUAS]` tulang
 * punggung (datar: semua anak grup, diletakkan ularRig di ruang petarung), lalu TULANG.* anak sendi kepala.
 */
export function buatBadanUlar(P) {
  const { geo, tepi, segitiga } = geometriBadan(P);
  const grup = new THREE.Group(); grup.name = 'badanUlar';
  const tulang = [];
  const sendi = (nama, induk, x, y, z) => { const b = new THREE.Bone(); b.name = nama; b.position.set(x, y, z); induk.add(b); tulang.push(b); return b; };
  for (let i = 0; i <= RUAS; i++) sendi(`ruas_${i}`, grup, 0, 0, -i * SEG);
  const H = tulang[0];
  sendi('rahang', H, 0, -0.05, 0.02); sendi('mata', H, 0, 0.078, 0.2); sendi('lidah', H, 0, -0.022, 0.24); sendi('siripKi', H, 0.158, 0.02, 0); sendi('siripKa', H, -0.158, 0.02, 0);
  grup.updateMatrixWorld(true);
  const kerangka = new THREE.Skeleton(tulang), ikat = new THREE.Matrix4();
  const bahan = bahanBebas.pop() || [makeToon({ vertexColors: true, map: teksturSisik(), fog: false }, { rim: true }), makeToon({ vertexColors: true, fog: false }, { rim: true })];
  const pasang = (g, m, nama) => { const o = new THREE.SkinnedMesh(g, m); o.name = nama; o.frustumCulled = false; o.bind(kerangka, ikat); grup.add(o); return o; };
  geo.forEach((g, i) => pasang(g, bahan[i], i ? 'polos' : 'sisik'));
  pasang(tepi, outlineMat(1, false), 'outline').raycast = () => {};
  // buang() hanya melepas buffer GPU; isi geometri dan bahannya disimpan untuk laga berikutnya.
  const buang = () => { for (const g of [...geo, tepi]) g.dispose(); for (const m of bahan) m.emissive.setRGB(0, 0, 0); bahanBebas.push(bahan); kerangka.dispose(); };
  return { grup, tulang, kerangka, bahan, segitiga, buang };
}

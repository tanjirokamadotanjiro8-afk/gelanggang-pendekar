// Batang pohon prosedural untuk Pamungkas Amuk Alas (Buto Alas): kulit beralur, pucuk patah, akar yang tercabut dengan
// tanah menempel, dan lumut. Benda padat (toon + garis tepi), warna dari palet pemiliknya; tanah memakai warna arena.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeToon, smoothNormalGeometry, outlineMat } from './toon.js';

/** Ukuran batang (m): titik asal = permukaan tanah tempat ia tumbuh, +Y = ke arah pucuk; pegang = tinggi genggaman. */
export const BATANG = { panjang: 2.9, pegang: 0.62, jari: 0.19 };
const TAU = Math.PI * 2, TANAH = 0xb98b57;
const acak = (n) => { const x = Math.sin(n * 91.7 + 47.3) * 43758.5453; return x - Math.floor(x); };

/** Jari-jari batang pada tinggi y: melebar di pangkal, mengecil ke pucuk. */
export const jariBatang = (y) => BATANG.jari * (1 + 0.6 * Math.exp(-Math.max(0, y) / 0.2)) * (1 - 0.24 * Math.max(0, y) / BATANG.panjang);

function dariCincin(rings, K, tutup = null) {
  const p = [], ix = [];
  for (const r of rings) for (let k = 0; k < K; k++) p.push(...r[k]);
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < K; k++) {
    const a = j * K + k, b = j * K + (k + 1) % K, c = a + K, d = b + K;
    ix.push(a, c, b, b, c, d);
  }
  if (tutup) {
    const n = p.length / 3, o = (rings.length - 1) * K;
    p.push(...tutup);
    for (let k = 0; k < K; k++) ix.push(o + k, n, o + (k + 1) % K);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Tabung menyusuri titik-titik dengan jari-jari rad(t), ujung meruncing (akar). */
function akar(pts, rad, K = 6) {
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), M = pts.length - 1;
  return dariCincin(pts.map((p, i) => {
    t.subVectors(pts[Math.min(M, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    a.crossVectors(t, Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up).normalize(); b.crossVectors(t, a);
    const r = rad(i / M);
    return Array.from({ length: K }, (_, k) => { const s = Math.sin(TAU * k / K) * r, c = Math.cos(TAU * k / K) * r; return [p.x + a.x * c + b.x * s, p.y + a.y * c + b.y * s, p.z + a.z * c + b.z * s]; });
  }), K, pts[M].toArray());
}

/** @returns THREE.Group batang (pangkal di titik asal, pucuk ke +Y). */
export function buatBatang(P) {
  const L = BATANG.panjang, K = 16, grp = new THREE.Group();
  // Kulit batang: 16 sisi berselang-seling menonjol/masuk → alur kulit kayu yang sedikit terpilin.
  const rings = [];
  for (let j = 0; j <= 9; j++) {
    const y = -0.12 + (L + 0.12) * (j / 9), r = jariBatang(y);
    rings.push(Array.from({ length: K }, (_, k) => {
      const a = TAU * k / K + y * 0.16, q = r * (k % 2 ? 1.06 : 0.86) * (1 + 0.07 * Math.sin(j * 2.3 + k * 1.1));
      const patah = j === 9 ? 0.34 * acak(k + 3) - 0.12 : 0; // pucuk patah bergerigi
      return [Math.cos(a) * q, y + patah, Math.sin(a) * q];
    }));
  }
  const kulit = [dariCincin(rings, K)];
  // Dahan patah pendek.
  for (const [y, a, n] of [[1.35, 0.6, 0.26], [1.95, 3.4, 0.32], [2.35, 1.9, 0.2]]) {
    const r = jariBatang(y) * 0.8, d = new THREE.Vector3(Math.cos(a), 0.75, Math.sin(a)).normalize(), p = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    kulit.push(akar([p, p.clone().addScaledVector(d, n * 0.6), p.clone().addScaledVector(d, n)], (t) => 0.055 * (1 - 0.35 * t)));
  }
  // Kayu segar di patahan: tutup cekung + serpih tajam.
  const atas = rings[9].map((v) => new THREE.Vector3(...v));
  const kayu = [dariCincin([atas.map((v) => [v.x, v.y, v.z]), atas.map((v) => [v.x * 0.55, L - 0.08, v.z * 0.55])], K, [0, L - 0.14, 0])];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.ConeGeometry(0.035, 0.22 + 0.16 * acak(i + 60), 4), a = TAU * (i / 4) + 0.4;
    g.translate(Math.cos(a) * 0.08, L + 0.04, Math.sin(a) * 0.08); kayu.push(g);
  }
  // Akar yang tercabut: melebar lalu menekuk ke bawah, tanah masih menempel di sela-selanya.
  const akarG = [];
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i / 8) + acak(i) * 0.4, n = 0.42 + 0.34 * acak(i + 20), pts = [];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5, r = 0.14 + n * (0.75 * t + 0.25 * t * t), aa = a + Math.sin(t * 3 + i) * 0.22;
      pts.push(new THREE.Vector3(Math.cos(aa) * r, 0.02 - 0.5 * t * t * (0.7 + 0.6 * acak(i + 40)) - 0.06 * Math.sin(t * 7 + i), Math.sin(aa) * r));
    }
    akarG.push(akar(pts, (t) => 0.075 * (1 - 0.82 * t)));
  }
  const tanah = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.DodecahedronGeometry(0.12 + 0.07 * acak(i + 80), 0), a = TAU * (i / 7);
    g.rotateX(i); g.translate(Math.cos(a) * 0.17, -0.14 - 0.12 * acak(i + 90), Math.sin(a) * 0.17); tanah.push(g);
  }
  const lumut = [];
  for (const [y, a, s] of [[0.32, 0.9, 1.1], [0.95, 2.6, 0.9], [1.6, 4.9, 1.0], [2.2, 0.2, 0.8], [1.95, 3.5, 0.7]]) {
    const g = new THREE.IcosahedronGeometry(0.15 * s, 1), r = jariBatang(y) * 0.86;
    g.scale(1, 1.4, 0.5); g.rotateY(Math.PI / 2 - a); g.translate(Math.cos(a) * r, y, Math.sin(a) * r); lumut.push(g);
  }
  const rapi = (list) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); n.computeVertexNormals(); return n; }));
  for (const [list, warna] of [[kulit, P.primary], [akarG, P.weapon], [kayu, P.accent], [tanah, TANAH], [lumut, P.secondary]]) {
    const g = rapi(list), m = new THREE.Mesh(g, makeToon({ color: warna, fog: false, side: list === kayu ? THREE.DoubleSide : THREE.FrontSide }));
    m.add(new THREE.Mesh(smoothNormalGeometry(g), outlineMat(1.2, false)));
    grp.add(m);
  }
  return grp;
}

/** Buang geometri & material batang. */
export function buangBatang(grp) {
  grp.removeFromParent();
  grp.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
}

// Model senjata buatan kode: bilah dari THREE.Shape + ExtrudeGeometry, hulu/gagang/cincin dari LatheGeometry.
// Material toon + garis tepi (CLAUDE.md §3); bentuk mengikuti bentuk tradisional senjata aslinya (CLAUDE.md §7).
// Parameter (panjang, lebar, tebal, warna, varian) dibaca dari src/combat/data/weapons.json → model.
//
// Kerangka kanonik setiap senjata: titik genggam di (0,0,0); bilah ke −Y; sisi mata/depan ke +Z; sisi pipih ±X.
// Pada tulang hand_r (soket rotasi [−π/2,0,0]) bilah keluar dari sisi ibu jari dan mata searah buku jari.
// Penanda weaponBase (pangkal bilah) & weaponTip (ujung) dipakai kapsul hitbox dan jejak senjata.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeToon, smoothNormalGeometry, outlineMat } from '../fx/toon.js';
import { bladeLength, bowGeometry, variantOf } from '../combat/weapons.js';

const PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V2 = (x, y) => new THREE.Vector2(x, y);

/** Warna model: heks "#RRGGBB" atau nama slot palet pemakai (mis. "glow"). */
export function weaponColor(c, P) {
  if (typeof c === 'number') return c;
  if (typeof c === 'string' && c[0] === '#') return parseInt(c.slice(1), 16);
  return P?.[c] ?? 0xb0b0b0;
}

export const triCount = (geo) => (geo.index ? geo.index.count : geo.attributes.position.count) / 3;

/**
 * Membangun model senjata dari entri weapons.json.
 * @param {object} w entri senjata
 * @param {{palette?:object, variant?:string, materials?:THREE.Material[], pratinjau?:boolean}} opts materials: daftar material
 *   rig (untuk kilat kena); pratinjau: model untuk layar Pilih Senjata (Tangan Kosong: kepalan sederhana di dalam balutan)
 * @returns {{group:THREE.Group, tip:THREE.Object3D, base:THREE.Object3D, tris:number, kiri?:{group, tip, base}}}
 *   kiri = bagian tangan kiri senjata dua tangan (Tangan Kosong), dipasang pada soket `kiri` di weapons.json
 */
export function createWeaponModel(w, { palette, variant, materials = [], pratinjau = false } = {}) {
  const build = BUILDERS[w.model.bentuk];
  if (!build) throw new Error(`Bentuk senjata tidak dikenal: ${w.model.bentuk}`);
  const ctx = new Ctx(w, palette, materials, variant, pratinjau);
  build(ctx);
  ctx.group.userData.tris = ctx.tris;
  return { group: ctx.group, tip: ctx.tip, base: ctx.base, tris: ctx.tris, kiri: ctx.kiri || null };
}

class Ctx {
  constructor(w, P, materials, variant, pratinjau = false) {
    this.w = w; this.M = w.model; this.P = P; this.materials = materials; this.variant = variant; this.pratinjau = pratinjau;
    this.group = new THREE.Group();
    this.group.name = `senjata:${w.id}`;
    this.tris = 0;
    this.ol = w.model.garisTepi ?? 1;
  }

  col(key) { return weaponColor(this.M.warna?.[key] ?? key, this.P); }

  mesh(geo, params, { parent = this.group, pos, rot, outline = this.ol } = {}) {
    const mat = makeToon({ fog: false, ...params }, { rim: true });
    this.materials.push(mat);
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    if (outline > 0) {
      // Bilah tipis membawa geometri garis tepi sendiri (normal sebidang bilah), lainnya normal dihaluskan.
      const ol = new THREE.Mesh(geo.userData.outline || smoothNormalGeometry(geo), outlineMat(outline, false));
      ol.raycast = () => {};
      m.add(ol);
    }
    parent.add(m);
    this.tris += triCount(geo);
    return m;
  }

  marker(kind, pos, parent = this.group) {
    const o = new THREE.Object3D();
    o.name = kind === 'tip' ? 'weaponTip' : 'weaponBase';
    o.position.set(...pos);
    parent.add(o);
    this[kind] = o;
    return o;
  }
}

const ckey = (x, y) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;

/**
 * Normal keluar sebidang (2D) di tiap titik garis tepi bentuk, termasuk lubang (menghadap ke dalam lubang = menjauhi bahan).
 * Dipakai garis tepi bilah: pelat setipis 2–8 mm tidak cocok dengan normal yang dihaluskan (garis tepi bergerigi).
 */
function contourNormals(shape, divisions) {
  const map = new Map();
  const add = (pts, outer) => {
    const n = pts.length;
    if (n > 2 && pts[0].equals(pts[n - 1])) pts = pts.slice(0, -1);
    const flip = outer ? THREE.ShapeUtils.isClockWise(pts) : !THREE.ShapeUtils.isClockWise(pts);
    for (let i = 0, m = pts.length; i < m; i++) {
      const a = pts[(i - 1 + m) % m], b = pts[(i + 1) % m];
      let nx = b.y - a.y, ny = -(b.x - a.x);
      if (flip) { nx = -nx; ny = -ny; }
      const l = Math.hypot(nx, ny) || 1;
      map.set(ckey(pts[i].x, pts[i].y), [nx / l, ny / l]);
    }
  };
  const ext = shape.extractPoints(divisions);
  add(ext.shape, true);
  for (const h of ext.holes) add(h, false);
  return map;
}

/**
 * Bilah dari garis tepi 2D (u = melintang, +u = sisi depan/mata; v = sepanjang bilah dari pangkal).
 * Diekstrusi setebal `tebal`; ketebalan tiap titik dikali thick(u, v) (penampang menipis ke mata);
 * dipetakan ke kerangka kanonik: u → +Z, v → −Y (mulai di y = −pangkal), tebal → X. Normal dihaluskan.
 * userData.outline = geometri garis tepi dengan normal sebidang bilah (+ sedikit ke sisi pipih).
 */
function bladeGeometry(shape, { pangkal, tebal, thick, uv, color, holeSegments = 8 }) {
  let g = new THREE.ExtrudeGeometry(shape, { depth: tebal, bevelEnabled: false, curveSegments: holeSegments });
  const cn = contourNormals(shape, holeSegments);
  const pos = g.attributes.position;
  const uvs = g.attributes.uv;
  const cols = color ? new Float32Array(pos.count * 3) : null;
  const oln = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i), z = pos.getZ(i) - tebal / 2;
    const k = thick ? thick(u, v) : 1;
    pos.setXYZ(i, z * k, -(pangkal + v), u);
    if (uv) { const [a, b] = uv(u, v); uvs.setXY(i, a, b); }
    if (cols) cols.set(color(u, v), i * 3);
    const [nu, nv] = cn.get(ckey(u, v)) || [0, 0];
    const nx = Math.sign(z) * 0.3, l = Math.hypot(nx, nu, nv) || 1;
    oln.set([nx / l, -nv / l, nu / l], i * 3);
  }
  if (cols) g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  let ol = new THREE.BufferGeometry();
  ol.setAttribute('position', pos.clone());
  ol.setAttribute('normal', new THREE.BufferAttribute(oln, 3));
  ol = mergeVertices(ol, 1e-6);
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-6);
  g.computeVertexNormals();
  g.userData.outline = ol;
  return g;
}

/** LatheGeometry dari profil [jari-jari, y]; bend(y) menggeser ke +Z (lengkung), sx memipihkan sumbu X. */
function latheGeometry(profile, segments, { bend, sx = 1 } = {}) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => V2(r, y)), segments);
  if (bend || sx !== 1) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setX(i, p.getX(i) * sx);
      if (bend) p.setZ(i, p.getZ(i) + bend(y));
    }
    g.computeVertexNormals();
  }
  return g;
}

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mixRgb = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------------------
// Pamor: tekstur prosedural garis keperakan berlapis di atas besi gelap (sepanjang bilah = sumbu x tekstur).

const pamorCache = new Map();
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

function pamorTexture(M, variantId) {
  const key = `${M.warna.bilah}|${M.warna.pamor}|${M.pamor?.lapis}|${variantId}`;
  let tex = pamorCache.get(key);
  if (tex) return tex;
  const W = 256, H = 64;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = M.warna.bilah;
  g.fillRect(0, 0, W, H);
  const rnd = seeded(hashStr(key));
  const lapis = M.pamor?.lapis ?? 9;
  g.strokeStyle = M.warna.pamor;
  g.lineCap = 'round';
  // Lapisan garis bergelombang searah bilah (rapat di tengah, makin jarang ke tepi).
  for (let i = 0; i < lapis; i++) {
    const y0 = H * (0.1 + 0.8 * (i + 0.5) / lapis);
    const f1 = 0.015 + rnd() * 0.035, f2 = 0.07 + rnd() * 0.09;
    const a1 = 1.2 + rnd() * 2.6, a2 = 0.4 + rnd() * 1.0, ph = rnd() * 6.283;
    g.globalAlpha = 0.35 + rnd() * 0.4;
    g.lineWidth = 0.8 + rnd() * 1.3;
    g.beginPath();
    for (let x = 0; x <= W; x += 4) {
      const y = y0 + Math.sin(x * f1 + ph) * a1 + Math.sin(x * f2 + ph * 1.7) * a2;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
  // Serpih pendek di antara lapisan.
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = H * (0.08 + rnd() * 0.84), l = 3 + rnd() * 9;
    g.globalAlpha = 0.2 + rnd() * 0.35;
    g.lineWidth = 0.6 + rnd() * 0.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (rnd() - 0.5) * 2); g.stroke();
  }
  g.globalAlpha = 1;
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 2;
  pamorCache.set(key, tex);
  return tex;
}

/**
 * Tabung yang menyapu sepanjang kurva di bidang YZ (gagang melengkung atau bersiku): ctrl = titik [y, z];
 * radius(s) = jari-jari di sepanjang kurva (s 0–1); sx memipihkan sumbu X; kedua ujung ditutup.
 * uv: x sepanjang kurva, y keliling (untuk tekstur ukiran gagang).
 */
function sweepGeometry(ctrl, radius, { segments = 16, radial = 10, sx = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(ctrl.map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const pos = [], nor = [], uv = [], idx = [];
  const c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const row = radial + 1;
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    curve.getPointAt(s, c); curve.getTangentAt(s, t);
    n.crossVectors(t, X).normalize();
    const r = radius(s);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(ca * r * sx, c.y + n.y * sa * r, c.z + n.z * sa * r);
      const nx = ca / sx, l = Math.hypot(nx, sa) || 1;
      nor.push(nx / l, (n.y * sa) / l, (n.z * sa) / l);
      uv.push(s, j / radial);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  // Tutup kedua ujung (kipas dari titik tengah, normal searah kurva).
  for (const [i, sign] of [[0, -1], [segments, 1]]) {
    const s = i / segments;
    curve.getPointAt(s, c); curve.getTangentAt(s, t);
    const ci = pos.length / 3;
    pos.push(c.x, c.y, c.z); nor.push(t.x * sign, t.y * sign, t.z * sign); uv.push(s, 0.5);
    const r0 = pos.length / 3;
    for (let j = 0; j < radial; j++) {
      const k = (i * row + j) * 3;
      pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(t.x * sign, t.y * sign, t.z * sign); uv.push(s, j / radial);
    }
    for (let j = 0; j < radial; j++) {
      const a = r0 + j, b = r0 + ((j + 1) % radial);
      if (sign > 0) idx.push(ci, a, b); else idx.push(ci, b, a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Ukiran: garis sulur melingkar (spiral bersambung) — pola hias umum, bukan lambang atau motif khas tertentu.
const ukiranCache = new Map();

/** Spiral Archimedes kecil (± putaran) di kanvas, dimulai dari luar. */
function spiral(g, x, y, r, turns, dir) {
  g.beginPath();
  const n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = dir * turns * PI * 2 * t, rr = r * (1 - 0.85 * t);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.stroke();
}

/**
 * kind 'bilah': kanvas sepanjang bilah (x, 0 = pangkal) × melintang (bawah = punggung, atas = mata):
 * pita mata terang di sisi depan, alur di sisi punggung, dan sulur ukiran di dekat pangkal.
 * kind 'hulu': kanvas sepanjang gagang (x) × keliling (y): cincin ukiran di kedua ujung dan sulur di kepala hulu.
 */
function ukiranTexture(M, kind) {
  const key = `${kind}|${JSON.stringify(M.warna)}|${M.ukiran?.lapis}`;
  let tex = ukiranCache.get(key);
  if (tex) return tex;
  const blade = kind === 'bilah';
  const W = blade ? 1024 : 256, H = 64;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const Y = (b) => (1 - b) * H; // b: 0 = punggung, 1 = mata (tekstur dibalik vertikal)
  if (blade) {
    const gr = g.createLinearGradient(0, Y(0), 0, Y(1));
    gr.addColorStop(0, M.warna.bilah); gr.addColorStop(0.66, M.warna.bilah); gr.addColorStop(0.92, M.warna.mata); gr.addColorStop(1, M.warna.mata);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // Ukiran digores dua lapis: alur gelap (turunan warna bilah) lalu garis terang warna ukiran di atasnya,
    // cukup tebal agar terbaca di pratinjau dan di HP.
    const gelap = new THREE.Color(M.warna.bilah).multiplyScalar(0.45).getStyle();
    const gores = (draw, lw) => {
      g.strokeStyle = gelap; g.globalAlpha = 0.9; g.lineWidth = lw + 1.8; draw();
      g.strokeStyle = M.warna.ukiran; g.globalAlpha = 1; g.lineWidth = lw; draw();
    };
    gores(() => { g.beginPath(); g.moveTo(W * 0.035, Y(0.13)); g.lineTo(W * 0.86, Y(0.13)); g.stroke(); }, 1.8); // alur punggung
    // Sulur: batang bergelombang dengan spiral bergantian di atas/bawah, di sepertiga bilah dekat pangkal.
    const n = (M.ukiran?.lapis ?? 4) * 2, x0 = W * 0.05, x1 = W * 0.4, yc = 0.38, amp = 0.1;
    gores(() => {
      g.beginPath();
      for (let i = 0; i <= 80; i++) {
        const t = i / 80, x = lerp(x0, x1, t), y = Y(yc + amp * Math.sin(t * n * PI));
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }, 3);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = lerp(x0, x1, t), up = k % 2 ? -1 : 1;
      gores(() => spiral(g, x + 4, Y(yc + up * (amp + 0.11)), H * 0.14, 1.4, up), 2.4);
    }
  } else {
    g.fillStyle = M.warna.hulu; g.fillRect(0, 0, W, H);
    g.strokeStyle = M.warna.ukiranHulu;
    g.globalAlpha = 1; g.lineWidth = 3;
    for (const x of [0.06, 0.1, 0.62, 0.66]) { g.beginPath(); g.moveTo(W * x, 0); g.lineTo(W * x, H); g.stroke(); }
    g.lineWidth = 2.6;
    for (const [x, y, d] of [[0.76, 0.25, 1], [0.76, 0.75, -1], [0.88, 0.5, 1], [0.88, 0.0, -1], [0.88, 1.0, -1]]) spiral(g, W * x, H * y, H * 0.17, 1.5, d);
  }
  g.globalAlpha = 1;
  tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = blade ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.anisotropy = 2;
  ukiranCache.set(key, tex);
  return tex;
}

// ---------------------------------------------------------------------------
// Rantai lentur (visual saja)

const _cv = new THREE.Vector3(), _cd = new THREE.Vector3(), _co = new THREE.Vector3(), _cu = new THREE.Vector3(), _cq = new THREE.Quaternion();
const _cm = new THREE.Matrix4(), _ci = new THREE.Matrix4(), _cs = new THREE.Vector3(1, 1, 1);
const Y_UP = new THREE.Vector3(0, 1, 0);
const _cr90 = new THREE.Quaternion().setFromAxisAngle(Y_UP, PI / 2);
const _cx = new THREE.Vector3(), _cz = new THREE.Vector3(), _cw = new THREE.Vector3();
const clampDt = (dt) => Math.min(1 / 30, Math.max(0, dt));

/**
 * Rantai lentur: titik sambung rantai disimulasikan (Verlet + ikuti-pemimpin) di ruang dunia, tergantung dari ujung
 * gagang. update(dt, { k, tip, pusat, putar }): k = bobot arah paksa (0 = menjuntai oleh gravitasi);
 * tip = titik dunia yang dituju rantai (ujung kapsul hitbox serangan) → rantai melecut lurus ke arahnya;
 * pusat = pusat badan → rantai terentang keluar mendatar (serangan memutar); putar = laju putar (rad/dtk) → rantai
 * berputar mendatar mengelilingi ujung gagang (Pamungkas). Tanpa tip/pusat/putar: lurus sepanjang sumbu senjata.
 * Hanya tampilan: penanda weaponTip/weaponBase tetap kaku (hitbox dikalibrasi dari pose kaku); jejak memakai
 * titik rantai (trailPoints).
 * Pilihan: pita = lempeng pipih (selendang) — sisi lebar tiap lempeng dibawa sejajar dari genggaman ke ujung
 * (tidak berpilin, tidak berselang 90° seperti mata rantai); udara = redaman laju per detik (kecil = lebih melayang);
 * lantai = [tinggi titik di lantai, tinggi ujung/bandul di lantai] (m).
 */
export class ChainFlex {
  constructor(group, links, bandul, { top, n, seg, ujung = 0, pita = false, udara = 0.08, lantai = [0.025, 0.07] }) {
    this.group = group; this.links = links; this.bandul = bandul;
    this.top = top; this.n = n; this.seg = seg; this.ujung = ujung || seg;
    this.pita = pita; this.udara = udara; this.lantai = lantai;
    // Titik 0..n = sambungan mata (0 = ujung gagang), n+1 = ujung bandul. Mula-mula dalam ruang lokal kelompok
    // senjata (pose kanonik lurus ke −Y, untuk pratinjau).
    this.x = Array.from({ length: n + 2 }, (_, i) => new THREE.Vector3(0, -this._off(i), 0));
    this.xp = this.x.map((v) => v.clone());
    this.d = this.x.map(() => new THREE.Vector3());
    this.a = new THREE.Vector3();
    this.phase = 0;
    this.ready = false;
    bandul.matrixAutoUpdate = false;
    this._write(true, 1);
  }

  /** Jarak titik i dari genggaman sepanjang sumbu senjata (pose kaku). */
  _off(i) { return this.top + Math.min(i, this.n) * this.seg + (i > this.n ? this.ujung : 0); }

  /** Posisi kaku titik i (dunia). */
  _rigid(i, out) { return out.set(0, -this._off(i), 0).applyMatrix4(this.group.matrixWorld); }

  update(dt, { k = 0, putar = 0, tip = null, pusat = null } = {}) {
    this.group.updateWorldMatrix(true, false);
    const x = this.x, xp = this.xp, d = this.d, n = this.n, m = n + 1;
    const a0 = this._rigid(0, _co);
    const sc = (this._rigid(1, _cd).distanceTo(a0) || this.seg) / this.seg; // skala dunia kelompok senjata
    const L = this.seg * sc, Lb = this.ujung * sc;
    if (!this.ready || this.a.distanceToSquared(a0) > 16) {
      // Mulai (atau pindah jauh): rantai menjuntai lurus ke bawah dari gagang.
      for (let i = 0; i <= m; i++) { x[i].set(a0.x, a0.y - (this._off(i) - this.top) * sc, a0.z); xp[i].copy(x[i]); }
      this.a.copy(a0); this.ready = true;
    } else if (this.a.distanceToSquared(a0) > 0.25) {
      // Gagang meloncat (mis. posisi awal ronde): geser seluruh rantai tanpa menambah kecepatan.
      _cv.subVectors(a0, this.a);
      for (let i = 0; i <= m; i++) { x[i].add(_cv); xp[i].add(_cv); }
      this.a.copy(a0);
    }
    const h = clampDt(dt);
    if (h > 0) {
      const S = h > 1 / 50 ? 2 : 1, hs = h / S;
      const damp = Math.pow(this.udara, hs), gy = -9.8 * hs * hs, vmax = 18 * hs;
      for (let s = 1; s <= S; s++) {
        x[0].lerpVectors(this.a, a0, s / S);
        for (let i = 1; i <= m; i++) { // Verlet + redaman + batas laju
          const p = x[i], q = xp[i];
          _cv.subVectors(p, q).multiplyScalar(damp);
          const v2 = _cv.lengthSq();
          if (v2 > vmax * vmax) _cv.multiplyScalar(vmax / Math.sqrt(v2));
          q.copy(p);
          p.add(_cv); p.y += gy;
        }
        // Ikuti-pemimpin: panjang tiap mata tetap; lantai ikut dalam lintasan yang sama (tidak menembus tanah).
        // Koreksi ini hampir tidak menambah laju (xp ikut digeser 85%; titik di lantai 100%, bergesek), jadi
        // tarikan tangan & lantai tidak memompa energi: rantai menjuntai tenang, hanya sedikit berayun.
        for (let i = 1; i <= m; i++) {
          const l = i > n ? Lb : L, lo = this.lantai[i >= n ? 1 : 0];
          _cd.subVectors(x[i], x[i - 1]);
          const dl = _cd.length() || 1;
          _cv.copy(x[i - 1]).addScaledVector(_cd, l / dl);
          const lantai = _cv.y < lo;
          if (lantai) _cv.y = lo;
          xp[i].addScaledVector(d[i].subVectors(_cv, x[i]), lantai ? 1 : 0.85);
          x[i].copy(_cv);
          if (lantai) { // diam di tanah: laju tegak hilang, laju mendatar bergesek
            xp[i].y = x[i].y;
            xp[i].x += (x[i].x - xp[i].x) * 0.35; xp[i].z += (x[i].z - xp[i].z) * 0.35;
          }
        }
      }
    }
    x[0].copy(a0); xp[0].copy(a0); this.a.copy(a0);
    if (putar) this.phase += putar * h;
    if (this.pita) this.wave = (this.wave || 0) + 15 * h;
    if (k > 0.001) {
      let dir = null;
      if (tip) dir = _cu.subVectors(tip, a0);
      else if (pusat) dir = _cu.set(a0.x - pusat.x, 0, a0.z - pusat.z).normalize().setY(-0.12);
      if (dir && dir.lengthSq() > 1e-6) dir.normalize(); else dir = null;
      // Pita (selendang): riak lecutan kecil merambat dari genggaman ke ujung, tegak lurus arah lecut.
      const riak = this.pita && dir ? _cw.set(0, 1, 0).addScaledVector(dir, -dir.y) : null;
      if (riak) { if (riak.lengthSq() > 1e-4) riak.normalize(); else riak.set(1, 0, 0); }
      for (let i = 1; i <= m; i++) {
        let t;
        if (putar) {
          // Pusaran: mendatar mengelilingi ujung gagang, ujung rantai sedikit tertinggal & turun.
          const th = this.phase - 0.035 * i, r = (this._off(i) - this.top) * sc;
          t = _cd.set(a0.x + Math.cos(th) * r, a0.y - 0.02 * i, a0.z + Math.sin(th) * r);
        } else if (dir) {
          t = _cd.copy(a0).addScaledVector(dir, (this._off(i) - this.top) * sc);
          if (riak) t.addScaledVector(riak, Math.sin(this.wave - i * 0.55) * 0.07 * sc * (i / m));
        } else t = this._rigid(i, _cd);
        x[i].lerp(t, k);
      }
    }
    this._write(false, sc);
  }

  /** Titik jejak (dunia): ujung bandul & pertengahan rantai. */
  trailPoints(tipOut, baseOut) {
    tipOut.copy(this.x[this.n + 1]);
    baseOut.copy(this.x[Math.ceil(this.n / 2)]);
  }

  /** Matriks mata rantai & bandul (ruang lokal kelompok senjata). local = titik sudah dalam ruang lokal. */
  _write(local, sc) {
    const n = this.n, x = this.x;
    if (!local) _ci.copy(this.group.matrixWorld).invert();
    _cs.setScalar(sc);
    // Pita: sumbu lebar mulai dari sumbu X genggaman, lalu dibawa sejajar dari lempeng ke lempeng.
    if (this.pita) { _cx.set(1, 0, 0); if (!local) _cx.transformDirection(this.group.matrixWorld); }
    for (let j = 0; j <= n; j++) {
      _cd.subVectors(x[j], x[j + 1]); // ke arah pangkal (mata simetris; bandul: leher di atas)
      const l = _cd.length();
      if (l > 1e-6) _cd.divideScalar(l); else _cd.set(0, 1, 0);
      const p = j === n ? x[n] : _cv.addVectors(x[j], x[j + 1]).multiplyScalar(0.5);
      if (this.pita) {
        _cx.addScaledVector(_cd, -_cx.dot(_cd));
        if (_cx.lengthSq() < 1e-8) _cx.set(_cd.y, -_cd.x, 0);
        if (_cx.lengthSq() < 1e-8) _cx.set(1, 0, 0);
        _cx.normalize();
        _cz.crossVectors(_cx, _cd);
        _cm.makeBasis(_cx, _cd, _cz).scale(_cs).setPosition(p);
      } else {
        _cq.setFromUnitVectors(Y_UP, _cd);
        if (j < n && j % 2) _cq.multiply(_cr90); // mata berselang tegak lurus
        _cm.compose(p, _cq, _cs);
      }
      if (!local) _cm.premultiply(_ci);
      if (j === n) this.bandul.matrix.copy(_cm);
      else this.links.setMatrixAt(j, _cm);
    }
    this.bandul.matrixWorldNeedsUpdate = true;
    this.links.instanceMatrix.needsUpdate = true;
  }
}

const _fa = new THREE.Vector3(), _fb = new THREE.Vector3();

/**
 * Arah paksa rantai lentur menurut keadaan petarung (dipakai rig model & placeholder): selama ancang-ancang rantai
 * terayun bebas, 5 frame terakhir melecut ke ujung kapsul hitbox; aktif = lurus ke sana (serangan memutar: terentang
 * keluar dari badan); pulih = dilepas perlahan. Pamungkas berputar: pusaran mendatar.
 */
export function flexState(f) {
  if (!f) return { k: 0 };
  if (f.state === 'ultimate' && f.ultSpin) return { k: 1, putar: f.ultSpin };
  const m = f.move;
  if (f.state === 'attack' && f.ph && m?.hitbox && m.type !== 'projectile') {
    const { st, ac, rc } = f.ph, fr = f.stateFrame;
    const k = fr < st ? smooth(0, 1, (fr + 5 - st) / 5) : fr < st + ac ? 1 : 1 - clamp01((fr - st - ac) / Math.max(1, rc * 0.5));
    if (k <= 0.001) return { k: 0 };
    if (m.putaran) return { k, pusat: f.pos };
    if (typeof f.hitCapsule === 'function') { f.hitCapsule(m, _fa, _fb); return { k, tip: _fb }; }
    return { k };
  }
  return { k: 0 };
}

/**
 * Putaran badan (rad, sumbu tegak) untuk serangan `putaran` (Ayunan Putar rantai berbandul): ancang-ancang memutar
 * balik sedikit, lalu satu putaran penuh selama fase aktif. fr = frame keadaan (boleh pecahan).
 */
export function spinAngle(f, fr = f?.stateFrame) {
  if (f?.state !== 'attack' || !f.move?.putaran || !f.ph) return 0;
  const { st, ac } = f.ph, back = 0.7;
  if (fr < st) return -back * smooth(0, 1, (fr + 1) / st);
  if (fr < st + ac) return -back + (2 * PI + back) * smooth(0, 1, (fr - st + 1) / ac);
  return 0;
}

// ---------------------------------------------------------------------------

/**
 * Balutan kain tangan (Tangan Kosong): tabung lonjong tertutup tepinya, dari lengan bawah (+lengan) sampai buku jari
 * (−panjang) di kerangka senjata (−Y = arah jari, ±X = telapak/punggung tangan, ±Z = lebar telapak). Lilitan kain =
 * garis miring warna kain/lipit (warna verteks) sebanyak `lilitan` putaran.
 */
function balutGeometry(B, cKain, cLipit, radial = 14) {
  const L0 = B.lengan ?? 0.035, L1 = B.panjang ?? 0.095;
  const a0 = B.tebal ?? 0.028, b0 = B.lebar ?? 0.05, bw = B.pergelangan ?? 0.034, n = B.lilitan ?? 4;
  // [t, tebal (X), lebar (Z), geser y] — t 0 = ujung lengan, 1 = buku jari; baris pertama & terakhir = tepi melipat ke dalam
  const rows = [[0, 0.8 * a0, 0.62 * bw, 0.004], [0, 0.86 * a0, 0.82 * bw, 0], [0.12, 0.84 * a0, 0.9 * bw, 0], [0.24, 0.82 * a0, bw, 0],
    [0.38, 0.92 * a0, 0.86 * b0, 0], [0.52, a0, 0.97 * b0, 0], [0.66, a0, b0, 0], [0.8, a0, b0, 0], [0.9, 0.96 * a0, 0.98 * b0, 0],
    [1, 0.9 * a0, 0.93 * b0, 0], [1, 0.66 * a0, 0.7 * b0, -0.008]];
  const pos = [], col = [], idx = [], row = radial + 1;
  for (const [t, a, b, dy] of rows) {
    const y = lerp(L0, -L1, t) + dy;
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * PI * 2;
      pos.push(Math.cos(th) * a, y, Math.sin(th) * b);
      // lilitan miring: fase menurut keliling + panjang; tepi lipatan sedikit lebih gelap
      const f = (j / radial + t * n) % 1, band = smooth(0.0, 0.12, f) * (1 - smooth(0.62, 0.74, f));
      col.push(...mixRgb(cLipit, cKain, band));
    }
  }
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const p = i * row + j, q = p + row;
      idx.push(p, p + 1, q, p + 1, q + 1, q); // sisi depan menghadap ke luar
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Cermin geometri pada sumbu X (urutan segitiga dibalik agar sisi depan tetap di luar). */
function cerminX(g) {
  g.scale(-1, 1, 1);
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  g.computeVertexNormals();
  return g;
}

const BUILDERS = {
  /** Tongkat bambu (senjata bawaan Raka): digenggam di sepertiga, ujung panjang searah −Y. */
  tongkat(ctx) {
    const { w, M } = ctx;
    const J = w.jangkauan;
    const g = new THREE.Group();
    g.position.set(0, -0.03, 0);
    ctx.group.add(g);
    const tipY = -(J - 0.03), top = M.belakang + 0.03, bottom = tipY - 0.025;
    const k = (J - 0.03) / 1.45; // ruas mengikuti panjang
    ctx.mesh(new THREE.CylinderGeometry(M.tebal, M.tebal, top - bottom, 8), { color: ctx.col('batang') }, { parent: g, pos: [0, (top + bottom) / 2, 0], outline: 1 });
    const ring = new THREE.CylinderGeometry(M.tebal + 0.008, M.tebal + 0.008, 0.035, 8);
    for (const y of [-1.38, -0.9, -0.3, 0.25]) ctx.mesh(ring, { color: ctx.col('ruas') }, { parent: g, pos: [0, y < 0 ? y * k : y, 0], outline: 0.5 });
    ctx.mesh(new THREE.CylinderGeometry(M.tebal + 0.01, M.tebal + 0.01, 0.12, 8), { color: ctx.col('ujung') }, { parent: g, pos: [0, tipY + 0.05, 0], outline: 0.6 });
    ctx.marker('tip', [0, tipY, 0], g);
    ctx.marker('base', [0, -(M.pangkal - 0.03), 0], g);
  },

  /** Busur (senjata bawaan Sekar): lengan melengkung sepanjang Z, tali ke arah +Y; diskalakan menurut jangkauan. */
  busur(ctx) {
    const { w, M } = ctx;
    const b = bowGeometry(w);
    const G = new THREE.Group();
    G.position.set(0, -0.04, 0);
    G.scale.setScalar(b.s);
    ctx.group.add(G);
    const W = new THREE.Group();
    W.position.set(0, b.r, 0);
    W.rotation.y = PI / 2;
    G.add(W);
    ctx.mesh(new THREE.TorusGeometry(b.r, 0.026, 6, 24, b.A), { color: ctx.col('lengan') }, { parent: W, rot: [0, 0, -PI / 2 - b.A / 2], outline: 1 });
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, b.sz * 2, 4), new THREE.MeshBasicMaterial({ color: ctx.col('tali'), fog: false }));
    str.rotation.x = PI / 2; str.position.set(0, b.sy, 0);
    G.add(str);
    ctx.tris += triCount(str.geometry);
    ctx.mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), { color: ctx.col('pegangan') }, { parent: G, rot: [PI / 2, 0, 0], outline: 0.6 });
    ctx.mesh(new THREE.OctahedronGeometry(0.05), { color: ctx.col('permata') }, { parent: G, pos: [0, b.sy, b.sz], outline: 0.5 });
    ctx.marker('tip', [0, b.sy, b.sz], G);
    ctx.marker('base', [0, 0, b.baseZ], G);
  },

  /**
   * Keris: bilah sempit dengan pangkal lebar asimetris (gandik berkembang kacang di depan, greneng di belakang),
   * varian lurus atau berlekuk (luk ganjil), pamor keperakan berlapis, ganja asimetris, mendak, hulu sedikit melengkung.
   */
  keris(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal;
    const Wb = M.lebarPangkal, Wm = M.lebarBilah;
    const variant = variantOf(w.id, ctx.variant);
    const n = variant?.luk || 0;
    const v0 = 0.16 * Lb, v1 = 0.965 * Lb;
    // Garis tengah: lurus, atau gelombang n luk (amplitudo mereda ke ujung).
    const C = (y) => {
      if (!n || y <= v0) return 0;
      const t = Math.min(1, (y - v0) / (v1 - v0));
      return 0.36 * Wm * smooth(0, 0.1, t) * (1 - 0.45 * t) * (1 - smooth(0.9, 1, t)) * Math.sin(PI * n * t);
    };
    const hw = (y) => {
      const s = clamp01((y - v0) / (Lb - v0));
      return (Wm / 2) * (1 - 0.32 * s) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 6)));
    };
    const fb = 0.5 * Wb; // lebar gandik di pangkal (sisi depan)
    const F = (y) => (y >= v0 ? C(y) + hw(y) : lerp(fb, Wm / 2, smooth(0.03 * Lb, v0, y)));
    const B = (y) => (y >= v0 ? C(y) - hw(y) : -lerp(0.4 * Wb, Wm / 2, smooth(0, v0, y)));

    const pts = [V2(B(0), 0)];
    // Kembang kacang: lekuk kecil melengkung di ujung depan gandik.
    const kk = Wb / 0.085;
    pts.push(V2(fb - 0.004 * kk, 0), V2(fb - 0.004 * kk, 0.006 * kk), V2(fb + 0.006 * kk, 0.004 * kk), V2(fb + 0.008 * kk, 0.01 * kk), V2(fb + 0.003 * kk, 0.016 * kk));
    const yStart = Math.max(0.03 * Lb, 0.022 * kk); // di atas kembang kacang
    const N = n ? 30 + n * 5 : 30;
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = lerp(yStart, Lb, 1 - Math.pow(1 - t, 1.12));
      pts.push(V2(i === N ? C(Lb) : F(y), y));
    }
    for (let i = N - 1; i >= 0; i--) {
      const t = i / N, y = lerp(v0, Lb, 1 - Math.pow(1 - t, 1.12));
      pts.push(V2(B(y), y));
    }
    // Greneng: gerigi kecil di sisi belakang pangkal.
    const gz = [0.12, 0.02];
    for (let k = 1; k <= 6; k++) {
      const y = lerp(gz[0] * Lb, gz[1] * Lb, k / 6);
      pts.push(V2(B(y) - (k % 2 ? 0.0035 * kk : 0), y));
    }
    const shape = new THREE.Shape(pts);
    const blade = bladeGeometry(shape, {
      pangkal: P0, tebal: T,
      thick: (u, y) => {
        const f = F(y), b = B(y), c = (f + b) / 2, h = Math.max(1e-4, (f - b) / 2);
        const d = Math.min(1, Math.abs(u - c) / h);
        return (1 - 0.68 * Math.pow(d, 1.6)) * (1 - 0.55 * smooth(0.75 * Lb, Lb, y));
      },
      uv: (u, y) => [clamp01(y / Lb), clamp01((u - B(y)) / Math.max(1e-4, F(y) - B(y)))],
    });
    ctx.mesh(blade, { map: pamorTexture(M, variant?.id || 'lurus'), color: 0xffffff });

    // Ganja: pelat asimetris di bawah bilah, ujung depan meruncing.
    const hg = 0.014;
    const ganja = new THREE.Shape([
      V2(-0.42 * Wb, 0), V2(0.5 * Wb, 0), V2(0.6 * Wb, -0.002), V2(0.52 * Wb, -0.007), V2(0.3 * Wb, -hg),
      V2(-0.36 * Wb, -hg), V2(-0.46 * Wb, -0.008),
    ]);
    ctx.mesh(bladeGeometry(ganja, { pangkal: P0, tebal: T * 1.5 }), { color: ctx.col('ganja') });
    // Mendak: cincin di antara ganja dan hulu.
    const yG = -(P0 - hg);
    ctx.mesh(latheGeometry([[0.007, yG - 0.0002], [0.0115, yG + 0.001], [0.0125, yG + 0.0045], [0.0115, yG + 0.0085], [0.0075, yG + 0.011]], 10), { color: ctx.col('mendak') }, { outline: 0.6 });
    // Hulu: sedikit melengkung ke depan.
    const yH = yG + 0.011;
    ctx.mesh(latheGeometry([
      [0.0085, yH], [0.0105, yH + 0.006], [0.0122, yH + 0.018], [0.0128, yH + 0.032], [0.0124, yH + 0.046],
      [0.0118, yH + 0.056], [0.0132, yH + 0.066], [0.0138, yH + 0.074], [0.0118, yH + 0.082], [0.006, yH + 0.087], [0, yH + 0.0885],
    ], 10, { sx: 0.88, bend: (y) => 2.4 * Math.pow(Math.max(0, y - (yH + 0.02)), 2) }), { color: ctx.col('hulu') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -(P0 + Lb), C(Lb)]);
  },

  /**
   * Kujang: bilah pipih melengkung dengan perut menonjol (beuteung), tadah di pangkal perut, ujung lancip (papatuk),
   * gerigi di punggung (eluk), beberapa lubang kecil (mata); gagang kayu pendek dengan selut.
   */
  kujang(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal;
    const k = Lb / 0.3;
    const C = (y) => -0.11 * Lb * Math.pow(clamp01(y / Lb), 2.2); // bilah condong ke belakang menuju ujung
    const wf = (y) => {
      const s = clamp01(y / Lb);
      const belly = 0.036 * k * (0.3 + 0.7 * Math.pow(Math.sin(PI * Math.min(1, s / 0.92)), 1.1)) * Math.pow(Math.max(0, 1 - s * s * s), 0.75);
      const tadah = 0.006 * k * Math.exp(-Math.pow((s - 0.14) / 0.045, 2));
      return Math.max(0, belly - tadah);
    };
    const wb = (y) => 0.0105 * k * Math.pow(Math.max(0, 1 - Math.pow(clamp01(y / Lb), 1.6)), 0.8);
    const F = (y) => C(y) + wf(y), B = (y) => C(y) - wb(y);

    const pts = [V2(B(0), 0)];
    const NF = 34;
    for (let i = 0; i <= NF; i++) { const y = Lb * i / NF; pts.push(V2(i === NF ? C(Lb) : F(y), y)); }
    // Punggung dari ujung ke pangkal, dengan gerigi (eluk) di bagian tengah-atas.
    const gerigi = M.gerigi ?? 4, gTop = 0.78 * Lb, gBot = 0.42 * Lb;
    const step = Lb / 22;
    for (let y = Lb - step; y > gTop + 1e-6; y -= step) pts.push(V2(B(y), y));
    for (let j = 0; j < gerigi; j++) {
      const ya = lerp(gTop, gBot, j / gerigi), yb = lerp(gTop, gBot, (j + 0.55) / gerigi);
      pts.push(V2(B(ya) - 0.0018 * k, ya), V2(B(yb) + 0.0045 * k, yb));
    }
    for (let y = gBot; y > 1e-6; y -= step) pts.push(V2(B(y), y));
    const shape = new THREE.Shape(pts);
    // Mata: lubang kecil di badan bilah, condong ke sisi perut.
    const nHole = M.lubang ?? 3;
    for (let i = 0; i < nHole; i++) {
      const y = Lb * (0.3 + i * (0.28 / Math.max(1, nHole - 1)));
      const hole = new THREE.Path();
      hole.absarc(C(y) + 0.42 * wf(y), y, 0.0042 * k, 0, PI * 2, true);
      shape.holes.push(hole);
    }
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const rel = (u, y) => clamp01((u - B(y)) / Math.max(1e-4, F(y) - B(y)));
    const blade = bladeGeometry(shape, {
      pangkal: P0, tebal: T, holeSegments: 8,
      thick: (u, y) => (1 - 0.7 * smooth(0.45, 1, rel(u, y))) * (1 - 0.5 * smooth(0.8 * Lb, Lb, y)),
      color: (u, y) => mixRgb(cBody, cEdge, smooth(0.72, 0.96, rel(u, y))),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    // Selut (cincin logam) dan gagang kayu pendek.
    ctx.mesh(latheGeometry([[0.009, -P0 - 0.0005], [0.0135, -P0 + 0.002], [0.0145, -P0 + 0.008], [0.0135, -P0 + 0.013], [0.0115, -P0 + 0.0155]], 10), { color: ctx.col('selut') }, { outline: 0.6 });
    const yH = -P0 + 0.015;
    ctx.mesh(latheGeometry([
      [0.0115, yH], [0.0125, yH + 0.011], [0.0135, yH + 0.036], [0.0145, yH + 0.066], [0.0152, yH + 0.091],
      [0.0135, yH + 0.102], [0.007, yH + 0.107], [0, yH + 0.108],
    ], 10, { sx: 0.9 }), { color: ctx.col('gagang') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -(P0 + Lb), C(Lb)]);
  },

  /** Golok: bilah tebal bermata satu yang melebar ke ujung, ujung sedikit melengkung; gagang kayu dengan cincin (sopal). */
  golok(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal;
    const W0 = M.lebarPangkal, W1 = M.lebarUjung;
    const sTip = 0.83;
    const spine0 = (s) => -0.3 * W0 - 0.1 * W1 * s;            // punggung hampir lurus
    const spine = (s) => spine0(s) + 0.16 * W1 * smooth(0.84, 1, s); // turun sedikit menjelang ujung
    const width = (s) => lerp(W0, W1, Math.pow(s, 1.25));       // melebar ke ujung
    const front0 = (s) => spine0(s) + width(s);
    const tipU = spine(1);
    // Busur ujung: perempat elips dari mata (s = sTip) ke titik ujung.
    const cx = tipU, cy = sTip * Lb, rx = front0(sTip) - tipU, ry = (1 - sTip) * Lb;
    const front = (y) => {
      const s = y / Lb;
      if (s <= sTip) return front0(s);
      const q = clamp01((y - cy) / ry);
      return cx + rx * Math.sqrt(Math.max(0, 1 - q * q));
    };
    const pts = [V2(spine(0), 0)];
    const NF = 16;
    for (let i = 0; i <= NF; i++) { const s = sTip * i / NF; pts.push(V2(front0(s), s * Lb)); }
    const NA = 9;
    for (let i = 1; i <= NA; i++) { const th = (i / NA) * PI / 2; pts.push(V2(cx + rx * Math.cos(th), cy + ry * Math.sin(th))); }
    const NB = 18;
    for (let i = NB - 1; i >= 1; i--) { const s = i / NB; pts.push(V2(spine(s), s * Lb)); }
    const shape = new THREE.Shape(pts);
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const rel = (u, y) => clamp01((u - spine(y / Lb)) / Math.max(1e-4, front(y) - spine(y / Lb)));
    const blade = bladeGeometry(shape, {
      pangkal: P0, tebal: T,
      thick: (u, y) => (1 - 0.78 * smooth(0.4, 1, rel(u, y))) * (1 - 0.45 * smooth(0.86 * Lb, Lb, y)),
      color: (u, y) => mixRgb(cBody, cEdge, smooth(0.7, 0.93, rel(u, y))),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    // Sopal (cincin) dan gagang kayu yang ujungnya sedikit melengkung ke sisi mata.
    ctx.mesh(latheGeometry([[0.012, -P0 - 0.002], [0.0168, -P0 + 0.001], [0.0175, -P0 + 0.008], [0.0168, -P0 + 0.014], [0.0135, -P0 + 0.017]], 10), { color: ctx.col('sopal') }, { outline: 0.6 });
    const yH = -P0 + 0.016;
    ctx.mesh(latheGeometry([
      [0.0125, yH], [0.0135, yH + 0.015], [0.015, yH + 0.045], [0.0158, yH + 0.075], [0.015, yH + 0.105],
      [0.0145, yH + 0.125], [0.0175, yH + 0.14], [0.017, yH + 0.148], [0.009, yH + 0.152], [0, yH + 0.153],
    ], 10, { sx: 0.85, bend: (y) => 1.2 * Math.pow(Math.max(0, y - 0.02), 2) }), { color: ctx.col('gagang') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, spine(0) + W0 / 2]);
    ctx.marker('tip', [0, -(P0 + Lb), tipU]);
  },

  /**
   * Kerambit (Minangkabau): bilah kecil melengkung serupa cakar, mata di sisi dalam lengkung; gagang pendek melengkung
   * searah dengan cincin di ujungnya. Dipegang terbalik: bilah keluar dari sisi kelingking, cincin di jari telunjuk.
   */
  kerambit(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal, Wd = M.lebar;
    const th = THREE.MathUtils.degToRad(M.lengkung ?? 85);
    const R = Lb / (2 * Math.sin(th / 2)); // tali busur pangkal→ujung = panjang bilah = kapsul hitbox
    const cen = (s) => [R * (1 - Math.cos(th * s)), R * Math.sin(th * s)];
    const out = (s) => [-Math.cos(th * s), Math.sin(th * s)]; // ke luar lengkung = sisi punggung
    const wid = (s) => Wd * Math.pow(Math.max(0, 1 - Math.pow(s, 1.5)), 0.75);
    const ws = (s) => 0.42 * wid(s), we = (s) => 0.58 * wid(s);
    const at = (s, d) => { const [cu, cv] = cen(s), [nu, nv] = out(s); return V2(cu + nu * d, cv + nv * d); };
    const N = 18, pts = [];
    for (let i = 0; i <= N; i++) pts.push(at(i / N, -we(i / N)));        // mata (dalam lengkung): pangkal → ujung
    for (let i = N - 1; i >= 0; i--) pts.push(at(i / N, ws(i / N)));      // punggung: ujung → pangkal
    // posisi melintang (0 = punggung, 1 = mata) & sepanjang lengkung dari titik bilah
    const where = (u, v) => {
      const du = u - R, s = clamp01(Math.atan2(v, -du) / th), off = Math.hypot(du, v) - R;
      return [s, clamp01((ws(s) - off) / Math.max(1e-4, ws(s) + we(s)))];
    };
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const blade = bladeGeometry(new THREE.Shape(pts), {
      pangkal: P0, tebal: T,
      thick: (u, v) => { const [s, r] = where(u, v); return (1 - 0.72 * smooth(0.4, 1, r)) * (1 - 0.45 * smooth(0.75, 1, s)); },
      color: (u, v) => mixRgb(cBody, cEdge, smooth(0.6, 0.9, where(u, v)[1])),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    // Selut kecil di pangkal bilah, gagang kayu melengkung, cincin logam di ujung gagang.
    ctx.mesh(latheGeometry([[0.0075, -P0 - 0.002], [0.0105, -P0], [0.0108, -P0 + 0.005], [0.009, -P0 + 0.008]], 10, { sx: 0.75 }), { color: ctx.col('cincin') }, { outline: 0.5 });
    ctx.mesh(sweepGeometry([[-P0 + 0.004, 0.0015], [-0.015, 0], [0.015, 0.003], [0.03, 0.0085]],
      (s) => 0.0092 * (0.9 + 0.12 * Math.sin(PI * s)), { segments: 12, radial: 10, sx: 0.72 }), { color: ctx.col('gagang') }, { outline: 0.6 });
    const C = M.cincin || {}, rr = C.jari ?? 0.019;
    const ring = new THREE.Shape();
    ring.absarc(0.014, -0.045, rr, 0, PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0.014, -0.045, C.lubang ?? 0.0115, 0, PI * 2, true);
    ring.holes.push(hole);
    ctx.mesh(bladeGeometry(ring, { pangkal: 0, tebal: 0.0055, holeSegments: 12 }), { color: ctx.col('cincin') }, { outline: 0.5 });

    const [tu, tv] = cen(1);
    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -(P0 + tv), tu]);
  },

  /**
   * Mandau (Dayak): bilah panjang bermata satu yang sedikit melebar ke ujung, ujung serong, takik kecil di punggung
   * dekat pangkal, ukiran sulur pada bilah; hulu tanduk berukir yang melengkung di kepala, lilitan rotan, simpai logam.
   */
  mandau(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal, W0 = M.lebarPangkal, W1 = M.lebarUjung;
    const sTip = 0.86;
    const spine0 = (s) => -0.3 * W0 + 0.0035 * Math.sin(PI * s);       // punggung hampir lurus, sedikit cekung
    const spine = (s) => spine0(s) + 0.2 * W1 * smooth(0.9, 1, s);     // turun ke titik ujung (ujung serong)
    const width = (s) => lerp(W0, W1, Math.pow(s, 1.15));               // melebar ke ujung
    const front0 = (s) => spine0(s) + width(s);
    const tipU = spine(1);
    const cx = tipU, cy = sTip * Lb, rx = front0(sTip) - tipU, ry = (1 - sTip) * Lb;
    const arc = (q) => Math.pow(Math.max(0, 1 - Math.pow(q, 1.5)), 1 / 1.5); // lengkung ujung agak bersudut
    const front = (y) => { const s = y / Lb; return s <= sTip ? front0(s) : cx + rx * arc(clamp01((y - cy) / ry)); };
    const pts = [V2(spine(0), 0)];
    const NF = 22;
    for (let i = 0; i <= NF; i++) { const s = sTip * i / NF; pts.push(V2(front0(s), s * Lb)); }
    const NA = 10;
    for (let i = 1; i <= NA; i++) { const q = i / NA; pts.push(V2(i === NA ? tipU : cx + rx * arc(q), cy + ry * q)); }
    // Punggung dari ujung ke pangkal, dengan takik kecil di dekat pangkal.
    const NB = 24, nTakik = M.takik ?? 3, tTop = 0.2, tBot = 0.06;
    for (let i = NB - 1; i >= 1; i--) {
      const s = i / NB;
      if (s < tTop && s > tBot) continue;
      if (s <= tBot) break;
      pts.push(V2(spine(s), s * Lb));
    }
    for (let j = 0; j < nTakik; j++) {
      const sa = lerp(tTop, tBot, j / nTakik), sb = lerp(tTop, tBot, (j + 0.45) / nTakik), sc = lerp(tTop, tBot, (j + 0.9) / nTakik);
      pts.push(V2(spine(sa), sa * Lb), V2(spine(sb) + 0.0042, sb * Lb), V2(spine(sc), sc * Lb));
    }
    for (let s = tBot; s > 1e-6; s -= 1 / NB) pts.push(V2(spine(s), s * Lb));
    const rel = (u, y) => clamp01((u - spine(y / Lb)) / Math.max(1e-4, front(y) - spine(y / Lb)));
    const blade = bladeGeometry(new THREE.Shape(pts), {
      pangkal: P0, tebal: T,
      thick: (u, y) => (1 - 0.75 * smooth(0.42, 1, rel(u, y))) * (1 - 0.45 * smooth(0.86 * Lb, Lb, y)),
      uv: (u, y) => [clamp01(y / Lb), rel(u, y)],
    });
    ctx.mesh(blade, { map: ukiranTexture(M, 'bilah'), color: 0xffffff });
    // Simpai logam, hulu tanduk berukir (lurus di genggaman, melengkung ke sisi punggung di kepala), lilitan rotan.
    ctx.mesh(latheGeometry([[0.0098, -P0 - 0.002], [0.0142, -P0 + 0.001], [0.0148, -P0 + 0.008], [0.0134, -P0 + 0.013], [0.011, -P0 + 0.015]], 10, { sx: 0.82 }), { color: ctx.col('simpai') }, { outline: 0.6 });
    const y0 = -P0 + 0.013;
    const hulu = sweepGeometry([[y0, 0], [0, 0], [0.055, -0.003], [0.088, -0.014], [0.106, -0.034], [0.108, -0.052]],
      (s) => 0.0118 + 0.0024 * smooth(0.5, 0.75, s) - 0.0058 * smooth(0.82, 1, s), { segments: 20, radial: 10, sx: 0.82 });
    ctx.mesh(hulu, { map: ukiranTexture(M, 'hulu'), color: 0xffffff }, { outline: 0.6 });
    ctx.mesh(new THREE.SphereGeometry(0.0105, 8, 6), { color: ctx.col('hulu') }, { pos: [0, 0.093, 0.004], outline: 0.6 });
    for (const y of [-P0 + 0.021, 0.05]) {
      ctx.mesh(latheGeometry([[0.0116, y - 0.0045], [0.0137, y - 0.0025], [0.0137, y + 0.0025], [0.0116, y + 0.0045]], 10, { sx: 0.84 }), { color: ctx.col('rotan') }, { outline: 0.5 });
    }

    ctx.marker('base', [0, -P0, spine(0) + W0 / 2]);
    ctx.marker('tip', [0, -(P0 + Lb), tipU]);
  },

  /**
   * Rencong (Aceh): bilah lurus meruncing bermata satu, punggung lurus datar sampai ujung, mata melengkung naik ke
   * ujung, lancip kecil menurun di pangkal sisi mata; gagang tanduk yang menekuk ±90° ke arah punggung bilah
   * (gagang bersiku) dan menebal di sikunya, dengan selut logam.
   */
  rencong(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal, W0 = M.lebarPangkal;
    const sp = -0.32 * W0;                                              // punggung lurus
    const wd = (s) => W0 * Math.pow(Math.max(0, 1 - s), 0.82);          // meruncing, mata naik ke ujung
    const e0 = sp + W0, s1 = 0.08;
    const pts = [V2(sp, 0), V2(e0 + 0.0015, 0), V2(e0 + 0.011, 0.0055), V2(e0 + 0.005, 0.0145), V2(sp + wd(s1) + 0.0005, s1 * Lb)];
    const N = 24;
    for (let i = 1; i <= N; i++) { const s = lerp(s1, 1, i / N); pts.push(V2(i === N ? sp : sp + wd(s), s * Lb)); }
    for (let i = N - 1; i >= 1; i--) pts.push(V2(sp, (i / N) * Lb));
    const rel = (u, y) => clamp01((u - sp) / Math.max(1e-4, wd(y / Lb) + (y < s1 * Lb ? 0.004 : 0)));
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const blade = bladeGeometry(new THREE.Shape(pts), {
      pangkal: P0, tebal: T,
      thick: (u, y) => (1 - 0.74 * smooth(0.3, 1, rel(u, y))) * (1 - 0.5 * smooth(0.7 * Lb, Lb, y)),
      color: (u, y) => mixRgb(cBody, cEdge, smooth(0.6, 0.92, rel(u, y))),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    ctx.mesh(latheGeometry([[0.0085, -P0 - 0.002], [0.0118, -P0 + 0.001], [0.0122, -P0 + 0.007], [0.0108, -P0 + 0.012]], 10, { sx: 0.82 }), { color: ctx.col('selut') }, { outline: 0.6 });
    const y0 = -P0 + 0.011;
    const hulu = sweepGeometry([[y0, 0], [-0.01, 0], [0.028, -0.001], [0.044, -0.007], [0.053, -0.02], [0.056, -0.036], [0.056, -0.05]],
      (s) => lerp(0.0085, 0.0102, smooth(0, 0.45, s)) + 0.0042 * Math.exp(-Math.pow((s - 0.63) / 0.12, 2)) - 0.0012 * smooth(0.85, 1, s),
      { segments: 20, radial: 10, sx: 0.8 });
    ctx.mesh(hulu, { color: ctx.col('hulu') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, sp + W0 / 2]);
    ctx.marker('tip', [0, -(P0 + Lb), sp]);
  },

  /**
   * Badik (Bugis & Makassar): bilah pendek bermata satu, punggung lurus, perut sedikit menggembung ke arah mata,
   * ujung runcing; hulu melengkung ke sisi mata (seperti gagang pistol) dengan selut logam.
   */
  badik(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal, W0 = M.lebarPangkal, Wp = M.lebarPerut;
    const sp = (s) => -0.3 * W0 + 0.0035 * smooth(0.82, 1, s);          // punggung lurus, sedikit turun ke ujung
    const wMid = (s) => W0 + (Wp - W0) * smooth(0.12, 0.6, s) - 0.0025 * Math.exp(-Math.pow((s - 0.1) / 0.06, 2));
    const wd = (s) => (s <= 0.6 ? wMid(s) : wMid(0.6) * Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.6) / 0.4, 2.2))));
    const pts = [V2(sp(0), 0)];
    const N = 26;
    for (let i = 0; i <= N; i++) { const s = i / N; pts.push(V2(sp(s) + (i === N ? 0 : wd(s)), s * Lb)); }
    for (let i = N - 1; i >= 1; i--) { const s = i / N; pts.push(V2(sp(s), s * Lb)); }
    const rel = (u, y) => clamp01((u - sp(y / Lb)) / Math.max(1e-4, wd(y / Lb)));
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const blade = bladeGeometry(new THREE.Shape(pts), {
      pangkal: P0, tebal: T,
      thick: (u, y) => (1 - 0.74 * smooth(0.4, 1, rel(u, y))) * (1 - 0.45 * smooth(0.8 * Lb, Lb, y)),
      color: (u, y) => mixRgb(cBody, cEdge, smooth(0.62, 0.92, rel(u, y))),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    ctx.mesh(latheGeometry([[0.0085, -P0 - 0.002], [0.0115, -P0 + 0.001], [0.0118, -P0 + 0.007], [0.0102, -P0 + 0.012]], 10, { sx: 0.8 }), { color: ctx.col('selut') }, { outline: 0.6 });
    const y0 = -P0 + 0.011;
    const hulu = sweepGeometry([[y0, 0], [-0.01, 0], [0.018, 0.003], [0.036, 0.012], [0.048, 0.026], [0.053, 0.04]],
      (s) => lerp(0.0092, 0.0108, smooth(0, 0.5, s)) + 0.0035 * smooth(0.75, 1, s), { segments: 18, radial: 10, sx: 0.78 });
    ctx.mesh(hulu, { color: ctx.col('hulu') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, sp(0) + W0 / 2]);
    ctx.marker('tip', [0, -(P0 + Lb), sp(1)]);
  },

  /**
   * Celurit (Madura): bilah besi melengkung seperti bulan sabit — leher pendek dari gagang lalu melengkung makin tajam
   * ke sisi mata; mata di sisi dalam lengkung, punggung tebal di sisi luar; gagang kayu lurus dengan selut logam.
   * Tali busur pangkal→ujung bilah = panjang bilah = kapsul hitbox (seperti kerambit).
   */
  celurit(ctx) {
    const { w, M } = ctx;
    const Lb = bladeLength(w), P0 = M.pangkal, T = M.tebal, Wd = M.lebar;
    const TH = THREE.MathUtils.degToRad(M.lengkung ?? 150);
    // Garis tengah dari kelengkungan: nol di leher, naik halus, sedikit mereda menjelang ujung.
    const N = 40, kap = (s) => smooth(0, 0.22, s) * (1 - 0.25 * smooth(0.75, 1, s));
    let tot = 0;
    for (let i = 0; i < N; i++) tot += kap((i + 0.5) / N);
    const cen = [[0, 0]], ang = [0];
    let a = 0, cu = 0, cv = 0;
    for (let i = 0; i < N; i++) {
      const da = (TH * kap((i + 0.5) / N)) / tot;
      cu += Math.sin(a + da / 2) / N; cv += Math.cos(a + da / 2) / N;
      a += da;
      cen.push([cu, cv]); ang.push(a);
    }
    const sc = Lb / Math.hypot(cu, cv);
    for (const c of cen) { c[0] *= sc; c[1] *= sc; }
    const wid = (s) => Wd * lerp(0.78, 1, smooth(0, 0.35, s)) * Math.pow(Math.max(0, 1 - Math.pow(s, 1.8)), 0.6);
    const ws = (s) => 0.42 * wid(s), we = (s) => 0.58 * wid(s);
    // ke luar lengkung (sisi punggung) = kiri arah garis; mata menghadap pusat lengkung (+u di pangkal)
    const at = (i, d) => V2(cen[i][0] - Math.cos(ang[i]) * d, cen[i][1] + Math.sin(ang[i]) * d);
    const pts = [];
    for (let i = 0; i <= N; i++) pts.push(at(i, -we(i / N)));      // mata: pangkal → ujung
    for (let i = N - 1; i >= 0; i--) pts.push(at(i, ws(i / N)));    // punggung: ujung → pangkal
    // posisi sepanjang lengkung (s) & melintang (0 = punggung, 1 = mata) dari titik bilah
    const where = (u, v) => {
      let bi = 0, bd = Infinity;
      for (let i = 0; i <= N; i++) { const d = (u - cen[i][0]) ** 2 + (v - cen[i][1]) ** 2; if (d < bd) { bd = d; bi = i; } }
      const s = bi / N, off = -(u - cen[bi][0]) * Math.cos(ang[bi]) + (v - cen[bi][1]) * Math.sin(ang[bi]);
      return [s, clamp01((ws(s) - off) / Math.max(1e-4, ws(s) + we(s)))];
    };
    const cBody = rgb(ctx.col('bilah')), cEdge = rgb(ctx.col('mata'));
    const blade = bladeGeometry(new THREE.Shape(pts), {
      pangkal: P0, tebal: T,
      thick: (u, v) => { const [s, r] = where(u, v); return (1 - 0.74 * smooth(0.35, 1, r)) * (1 - 0.45 * smooth(0.8, 1, s)); },
      color: (u, v) => mixRgb(cBody, cEdge, smooth(0.62, 0.9, where(u, v)[1])),
    });
    ctx.mesh(blade, { color: 0xffffff, vertexColors: true });
    // Selut logam di pangkal bilah, gagang kayu lurus yang sedikit menggembung, ujung gagang membulat.
    ctx.mesh(latheGeometry([[0.0112, -P0 - 0.003], [0.0158, -P0], [0.0165, -P0 + 0.009], [0.0158, -P0 + 0.018], [0.0128, -P0 + 0.021]], 10, { sx: 0.85 }), { color: ctx.col('selut') }, { outline: 0.6 });
    const yA = -P0 + 0.019, yB = M.belakang ?? 0.05;
    ctx.mesh(latheGeometry([
      [0.0126, yA], [0.0136, yA + 0.02], [0.0146, yA + 0.06], [0.0148, (yA + yB) / 2 + 0.02], [0.0144, yB - 0.03],
      [0.0152, yB - 0.012], [0.0142, yB - 0.003], [0.008, yB + 0.003], [0, yB + 0.004],
    ], 10, { sx: 0.86 }), { color: ctx.col('gagang') }, { outline: 0.6 });

    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -(P0 + cen[N][1]), cen[N][0]]);
  },

  /**
   * Tombak: mata tombak bermata dua yang meruncing dengan tulang tengah, lurus atau berlekuk (luk ganjil);
   * methuk (cincin di pangkal mata), sopal logam di ujung landeyan, landeyan kayu panjang yang sedikit menggembung di
   * tengah, dan tunjung (penutup logam) di ujung belakang. Digenggam ±0,4 m dari ujung belakang.
   * Kapsul hitbox: dari model.pangkal (bagian depan landeyan) sampai ujung mata.
   */
  tombak(ctx) {
    const { w, M } = ctx;
    const J = w.jangkauan, Lm = M.mata, T = M.tebal, R = M.landeyan;
    const y0 = J - Lm; // pangkal mata, diukur dari titik genggam
    const variant = variantOf(w.id, ctx.variant);
    const n = variant?.luk || 0;
    const Wm = M.lebar * (n ? 0.86 : 1);
    const v0 = 0.12 * Lm, v1 = 0.95 * Lm;
    const C = (y) => {
      if (!n || y <= v0) return 0;
      const t = Math.min(1, (y - v0) / (v1 - v0));
      return 0.34 * Wm * smooth(0, 0.1, t) * (1 - 0.4 * t) * (1 - smooth(0.88, 1, t)) * Math.sin(PI * n * t);
    };
    // Lebar setengah: leher sempit, melebar di sepertiga bawah, lalu meruncing (lekuk: lebih ramping & rata).
    const peak = n ? 0.12 : 0.24;
    const hw = (y) => {
      const t = clamp01(y / Lm);
      const grow = lerp(n ? 0.55 : 0.34, 1, smooth(0, peak, t));
      return (Wm / 2) * grow * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, t - peak) / (1 - peak), n ? 2.2 : 1.35)), 0.8);
    };
    const NS = 28 + n * 6, pts = [];
    for (let i = 0; i <= NS; i++) { const y = (i / NS) * Lm; pts.push(V2(i === NS ? C(Lm) : C(y) + hw(y), y)); }
    for (let i = NS - 1; i >= 0; i--) { const y = (i / NS) * Lm; pts.push(V2(C(y) - hw(y), y)); }
    const rel = (u, y) => clamp01(Math.abs(u - C(y)) / Math.max(1e-4, hw(y)));
    const cBody = rgb(ctx.col('mata')), cEdge = rgb(ctx.col('pinggir'));
    const head = bladeGeometry(new THREE.Shape(pts), {
      pangkal: y0, tebal: T,
      thick: (u, y) => (1 - 0.8 * smooth(0.12, 1, rel(u, y))) * (1 - 0.4 * smooth(0.82 * Lm, Lm, y)),
      color: (u, y) => mixRgb(cBody, cEdge, smooth(0.6, 0.92, rel(u, y))),
    });
    ctx.mesh(head, { color: 0xffffff, vertexColors: true });
    // methuk, sopal, landeyan (menggembung di tengah), tunjung
    ctx.mesh(latheGeometry([[0.008, -y0 - 0.004], [0.0165, -y0], [0.0185, -y0 + 0.009], [0.0178, -y0 + 0.017], [0.0138, -y0 + 0.024]], 10), { color: ctx.col('methuk') }, { outline: 0.6 });
    const sA = -y0 + 0.022, sB = -y0 + 0.115;
    ctx.mesh(latheGeometry([[0.0168, sA], [0.0186, sA + 0.006], [0.0182, sB - 0.008], [0.0188, sB - 0.003], [0.0172, sB]], 10), { color: ctx.col('sopal') }, { outline: 0.6 });
    const yS = sB - 0.004, yE = M.belakang - 0.03, shaft = [];
    for (let i = 0; i <= 8; i++) shaft.push([R * (1 + 0.12 * Math.sin((PI * i) / 8)), lerp(yS, yE, i / 8)]);
    ctx.mesh(latheGeometry(shaft, 8), { color: ctx.col('landeyan') }, { outline: 1 });
    ctx.mesh(latheGeometry([[R * 1.02, yE - 0.004], [R * 1.12, yE + 0.01], [R * 1.08, yE + 0.03], [R * 0.7, yE + 0.04], [0, yE + 0.042]], 10), { color: ctx.col('tunjung') }, { outline: 0.6 });

    ctx.marker('base', [0, -M.pangkal, 0]);
    ctx.marker('tip', [0, -J, C(Lm)]);
  },

  /**
   * Rantai berbandul (senjata bawaan rekaan Bara Geni): gagang kayu pendek bercincin besi, rantai mata-mata besi
   * (InstancedMesh, ±14 mata), dan bandul pemberat bulat lonjong di ujung. Rantainya lentur (ChainFlex): menjuntai saat
   * diam, lurus sepanjang sumbu senjata saat menyerang, berputar mendatar saat Pamungkas. Penanda tetap kaku (hitbox).
   */
  rantai(ctx) {
    const { w, M } = ctx;
    const J = w.jangkauan, P0 = M.pangkal;
    const Rb = M.bandul, Lb = 2.25 * Rb;                // bandul: jari-jari & panjang
    const n = M.mata, seg = Math.max(0.03, (J - P0 - Lb) / n);
    const R = M.jariMata, tube = M.tebalMata;
    // Gagang kayu (genggaman di titik asal) + cincin besi tempat rantai terkait.
    ctx.mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.17, 8), { color: ctx.col('gagang') }, { pos: [0, -0.015, 0], outline: 0.6 });
    ctx.mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 8), { color: ctx.col('cincin') }, { pos: [0, 0.075, 0], outline: 0.5 });
    ctx.mesh(new THREE.TorusGeometry(0.02, 0.006, 4, 8), { color: ctx.col('cincin') }, { pos: [0, -P0 + 0.012, 0], rot: [0, PI / 2, 0], outline: 0.5 });
    // Mata rantai: torus dipanjangkan sepanjang Y; jarak antarpusat = panjang dalam mata (saling mengait).
    const link = new THREE.TorusGeometry(R, tube, 3, 6);
    link.scale(1, (seg / 2 + tube) / R, 1);
    const mat = makeToon({ color: ctx.col('rantai'), fog: false }, { rim: true });
    ctx.materials.push(mat);
    const links = new THREE.InstancedMesh(link, mat, n);
    const ol = new THREE.InstancedMesh(smoothNormalGeometry(link), outlineMat(ctx.ol, false), n);
    ol.instanceMatrix = links.instanceMatrix; // matriks bersama: garis tepi selalu ikut
    links.frustumCulled = ol.frustumCulled = false;
    ol.raycast = () => {};
    ctx.group.add(links, ol);
    ctx.tris += triCount(link) * n;
    // Bandul: lonjong membulat, leher kecil di atas (terkait mata terakhir), digantung di titik asal kelompoknya.
    const prof = [[0.001, 0], [0.011, -0.004], [0.013, -0.016], [Rb * 0.55, -0.32 * Lb], [Rb * 0.92, -0.5 * Lb], [Rb, -0.62 * Lb],
      [Rb * 0.9, -0.8 * Lb], [Rb * 0.55, -0.95 * Lb], [0.001, -Lb]];
    const bandul = ctx.mesh(latheGeometry(prof, 8), { color: ctx.col('bandul') }, { outline: ctx.ol });
    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -J, 0]);
    ctx.group.userData.flex = new ChainFlex(ctx.group, links, bandul, { top: P0, n, seg, ujung: Lb });
  },

  /**
   * Selendang besi (rekaan, senjata bawaan Nyi Kabut): selendang kain panjang yang dianyam dengan lempeng besi tipis.
   * Ujung selendang digulung dan disimpul di genggaman; lempeng besi berjajar di tengah kain dengan sela kain di
   * antaranya; ujung bebas berumbai. Lentur seperti rantai (ChainFlex mode pita), hitbox tetap dari pose kaku.
   */
  selendang(ctx) {
    const { w, M } = ctx;
    const J = w.jangkauan, P0 = M.pangkal, Lr = M.rumbai;
    const n = M.lempeng, seg = Math.max(0.03, (J - P0 - Lr) / n);
    const lebar = M.lebar, tebal = M.tebal;
    // Gulungan ujung selendang di genggaman + simpul kecil di bawahnya.
    ctx.mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.15, 8), { color: ctx.col('gagang') }, { pos: [0, 0.005, 0], outline: 0.6 });
    ctx.mesh(new THREE.SphereGeometry(0.03, 8, 6), { color: ctx.col('tepi') }, { pos: [0, -P0 + 0.035, 0], outline: 0.5 });
    // Kain (sedikit lebih panjang dari sela lempeng agar tampak bersambung) + lempeng besi di tengahnya.
    const kain = new THREE.BoxGeometry(lebar, seg * 1.04, tebal * 0.55);
    const lempeng = new THREE.BoxGeometry(lebar * 0.74, seg * 0.84, tebal);
    const matKain = makeToon({ color: ctx.col('tepi'), fog: false, side: THREE.DoubleSide }, { rim: true });
    const matLempeng = makeToon({ color: ctx.col('lempeng'), fog: false }, { rim: true });
    ctx.materials.push(matKain, matLempeng);
    const links = new THREE.InstancedMesh(kain, matKain, n);
    const plates = new THREE.InstancedMesh(lempeng, matLempeng, n);
    const ol = new THREE.InstancedMesh(smoothNormalGeometry(kain), outlineMat(ctx.ol, false), n);
    plates.instanceMatrix = ol.instanceMatrix = links.instanceMatrix; // matriks bersama
    links.frustumCulled = plates.frustumCulled = ol.frustumCulled = false;
    ol.raycast = plates.raycast = () => {};
    ctx.group.add(links, plates, ol);
    ctx.tris += (triCount(kain) + triCount(lempeng)) * n;
    // Rumbai: simpul bulat + juntaian benang mengerucut, digantung di titik asal kelompoknya.
    const prof = [[0.001, 0], [0.012, -0.004], [0.02, -0.018], [0.013, -0.032], [0.016, -0.04], [0.026, -0.6 * Lr],
      [0.03, -0.9 * Lr], [0.016, -Lr], [0.001, -Lr]];
    const rumbai = ctx.mesh(latheGeometry(prof, 8), { color: ctx.col('rumbai') }, { outline: ctx.ol });
    ctx.marker('base', [0, -P0, 0]);
    ctx.marker('tip', [0, -J, 0]);
    ctx.group.userData.flex = new ChainFlex(ctx.group, links, rumbai, {
      top: P0, n, seg, ujung: Lr, pita: true, udara: 0.035, lantai: [0.026, 0.04],
    });
  },

  /**
   * Sumpit (Dayak): tabung tiup kayu yang panjang dan lurus dengan lubang di tengahnya, sedikit lebih tebal di pangkal
   * tiup; simpai pengikat di dekat kedua ujung. Anak sumpit (proyektil) dibuat di src/combat/projectiles.js.
   */
  sumpit(ctx) {
    const { w, M } = ctx;
    const J = w.jangkauan, R = M.jari, h = M.lubang;
    const yT = -J, yM = M.belakang;          // mulut tabung (ujung depan) & pangkal tiup
    const Rt = R * 0.92, Rm = R * 1.05;
    const prof = [[h, yT + 0.03], [h, yT], [Rt * 0.9, yT], [Rt, yT + 0.006]];
    for (let i = 1; i <= 9; i++) prof.push([lerp(Rt, Rm, i / 10), lerp(yT + 0.006, yM - 0.006, i / 10)]);
    prof.push([Rm, yM - 0.006], [Rm * 0.9, yM], [h, yM], [h, yM - 0.03]);
    ctx.mesh(latheGeometry(prof, 10), { color: ctx.col('tabung') }, { outline: 1 });
    // Ujung lubang yang gelap (bukan hitam murni) di kedua ujung.
    const hole = new THREE.CircleGeometry(h * 1.02, 8);
    ctx.mesh(hole, { color: ctx.col('lubang') }, { pos: [0, yT + 0.02, 0], rot: [PI / 2, 0, 0], outline: 0 });
    ctx.mesh(hole, { color: ctx.col('lubang') }, { pos: [0, yM - 0.02, 0], rot: [-PI / 2, 0, 0], outline: 0 });
    // Simpai pengikat dekat mulut tabung dan dekat pangkal tiup.
    for (const [y, r] of [[yT + 0.06, lerp(Rt, Rm, 0.03)], [yM - 0.07, Rm]]) {
      ctx.mesh(latheGeometry([[r * 0.98, y - 0.013], [r * 1.14, y - 0.008], [r * 1.14, y + 0.008], [r * 0.98, y + 0.013]], 10), { color: ctx.col('cincin') }, { outline: 0.5 });
    }

    ctx.marker('base', [0, -M.pangkal, 0]);
    ctx.marker('tip', [0, -J, 0]);
  },

  /**
   * Tangan Kosong (senjata bawaan Ratri): balutan kain di kedua tangan, bukan senjata. Kapsul hitbox = pergelangan
   * (pangkal) → depan kepalan (jangkauan) searah jari; bagian & penanda tangan kiri di ctx.kiri (soket `kiri`).
   * Balutan (`userData.balut`) diskalakan menurut ukuran tangan pemakai (rig.js mountWeapon); penanda tidak.
   * Pratinjau (layar Pilih Senjata): kepalan sederhana berwarna kulit di dalam balutan, tangan kiri dicerminkan.
   */
  tanganKosong(ctx) {
    const { w, M } = ctx;
    const B = M.balut || {}, kain = rgb(ctx.col('kain')), lipit = rgb(ctx.col('lipit'));
    const sisi = (parent, kiri) => {
      const bal = new THREE.Group();
      bal.name = 'balut';
      parent.add(bal);
      // Dua sisi: bagian dalam balutan yang tampak dari ujung terbuka berwarna kain, bukan garis tepi hitam.
      ctx.mesh(balutGeometry(B, kain, lipit), { color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }, { parent: bal });
      if (ctx.pratinjau) {
        // Kepalan: badan tangan lonjong + jari tergenggam (menonjol ke sisi telapak, +X) + ibu jari melintang di depan.
        const k = (g) => (kiri ? cerminX(g) : g);
        const tangan = new THREE.SphereGeometry(1, 12, 8);
        tangan.scale(0.024, 0.066, 0.043); tangan.translate(0.002, -0.06, 0.002);
        ctx.mesh(k(tangan), { color: ctx.col('kulit') }, { parent: bal, outline: 0.6 });
        const jari = new THREE.SphereGeometry(1, 10, 6);
        jari.scale(0.02, 0.024, 0.042); jari.translate(0.016, -0.106, 0.001);
        ctx.mesh(k(jari), { color: ctx.col('kulit') }, { parent: bal, outline: 0.6 });
        const ibu = new THREE.CapsuleGeometry(0.0095, 0.034, 3, 8);
        ibu.rotateX(0.95); ibu.translate(0.03, -0.088, 0.022);
        ctx.mesh(k(ibu), { color: ctx.col('kulit') }, { parent: bal, outline: 0.6 });
      }
      return bal;
    };
    const balR = sisi(ctx.group, false);
    ctx.marker('base', [0, -M.pangkal, 0]);
    ctx.marker('tip', [0, -w.jangkauan, 0]);
    const G = new THREE.Group();
    G.name = `senjata:${w.id}:kiri`;
    const balL = sisi(G, true);
    const pen = (name, y) => { const o = new THREE.Object3D(); o.name = name; o.position.set(0, y, 0); G.add(o); return o; };
    ctx.kiri = { group: G, base: pen('weaponBaseKiri', -M.pangkal), tip: pen('weaponTipKiri', -w.jangkauan) };
    ctx.group.userData.balut = [balR, balL];
  },
};

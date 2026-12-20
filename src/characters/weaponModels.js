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
 * @param {{palette?:object, variant?:string, materials?:THREE.Material[]}} opts materials: daftar material rig (untuk kilat kena)
 * @returns {{group:THREE.Group, tip:THREE.Object3D, base:THREE.Object3D, tris:number}}
 */
export function createWeaponModel(w, { palette, variant, materials = [] } = {}) {
  const build = BUILDERS[w.model.bentuk];
  if (!build) throw new Error(`Bentuk senjata tidak dikenal: ${w.model.bentuk}`);
  const ctx = new Ctx(w, palette, materials, variant);
  build(ctx);
  ctx.group.userData.tris = ctx.tris;
  return { group: ctx.group, tip: ctx.tip, base: ctx.base, tris: ctx.tris };
}

class Ctx {
  constructor(w, P, materials, variant) {
    this.w = w; this.M = w.model; this.P = P; this.materials = materials; this.variant = variant;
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

// ---------------------------------------------------------------------------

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
};

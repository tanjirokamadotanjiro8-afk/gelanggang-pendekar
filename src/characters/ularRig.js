// Rig Naga Tirta (CLAUDE.md §6 & §8): ular raksasa beruas tanpa kaki, digerakkan prosedural tanpa berkas model.
// Tiap keadaan petarung menentukan garis lintasan badan: leher tegak melengkung S (kepala setinggi ±1,8 m), lalu badan di
// tanah meliuk seperti ular sungguhan (kurva serpenoid; gelombangnya diam di tanah saat ular merayap maju). Sendi-sendi
// mengejar lintasan itu di ruang dunia, kepala cepat dan ekor tertinggal, lalu jarak antarsendi disamakan kembali.
// Lompat = melenting: leher menegang ke atas sementara ekor tetap menapak (naga ini tidak terbang).
// Lintasan khusus: Sapuan Ekor (gulungan yang berputar), Lilitan Naga (spiral mengelilingi lawan; `f.grab`), dan lintasan
// dunia dari adegan Pamungkas (`rig.lintasan`, diisi adeganMakhluk.js).
// Antarmuka sama dengan ProceduralRig / GltfRig: root, updateFromFighter(dt, f), flash(), setWeapon(), penanda serangan.
import * as THREE from 'three';
import { weaponOf } from '../combat/weapons.js';
import { buatBadanUlar, jariBadan, PANJANG, RUAS, SEG, TULANG } from './ularBadan.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const halus = (t) => t * t * (3 - 2 * t);
const naikHalus = (a, b, x) => halus(clamp01((x - a) / (b - a)));
const dekati = (v, t, dt, laju) => v + (t - v) * (1 - Math.exp(-dt * laju));
const rad = THREE.MathUtils.degToRad;
const _T = new THREE.Vector3(), _U = new THREE.Vector3(), _X = new THREE.Vector3(), _P = new THREE.Vector3(), _L = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qk = new THREE.Quaternion(), _e = new THREE.Euler();

/** Garis lintasan badan: titik berurutan dengan panjang kumulatif; ambil(s) = titik sejauh s dari awal (di luar: lurus). */
export class Lintasan {
  constructor(maks = 460) { this.p = new Float32Array(maks * 3); this.s = new Float32Array(maks); this.maks = maks; this.n = 0; this._i = 1; }
  kosong() { this.n = 0; this._i = 1; return this; }
  tambah(x, y, z) {
    const n = this.n, p = this.p;
    if (n >= this.maks) return this;
    if (n) {
      const l = Math.hypot(x - p[n * 3 - 3], y - p[n * 3 - 2], z - p[n * 3 - 1]);
      if (l < 1e-5) return this;
      this.s[n] = this.s[n - 1] + l;
    } else this.s[0] = 0;
    p[n * 3] = x; p[n * 3 + 1] = y; p[n * 3 + 2] = z; this.n++;
    return this;
  }
  get panjang() { return this.n ? this.s[this.n - 1] : 0; }
  ambil(s, out) {
    const { p, n } = this, S = this.s;
    if (n < 2) return out.set(p[0], p[1], p[2]);
    let i = clamp(this._i, 1, n - 1);
    while (i < n - 1 && S[i] < s) i++;
    while (i > 1 && S[i - 1] > s) i--;
    this._i = i;
    const t = (s - S[i - 1]) / (S[i] - S[i - 1]), a = i * 3 - 3, b = i * 3;
    return out.set(p[a] + (p[b] - p[a]) * t, p[a + 1] + (p[b + 1] - p[a + 1]) * t, p[a + 2] + (p[b + 2] - p[a + 2]) * t);
  }
}

// Leher: 7 titik [kanan, atas, depan] m dari sendi kepala turun ke pangkal di tanah.
const LEHER = {
  diam: [0, 1.76, 0.29, 0, 1.73, 0.05, 0, 1.44, -0.18, 0, 1.02, -0.1, 0, 0.62, 0.17, 0, 0.27, 0.06, 0, 0.21, -0.36],
  jalan: [0, 1.66, 0.42, 0, 1.66, 0.18, 0, 1.4, -0.06, 0, 1.0, -0.04, 0, 0.62, 0.14, 0, 0.27, 0, 0, 0.21, -0.42],
  lari: [0, 1.34, 0.78, 0, 1.38, 0.54, 0, 1.24, 0.26, 0, 0.95, 0.1, 0, 0.6, 0.04, 0, 0.28, -0.2, 0, 0.2, -0.6],
  tangkis: [0, 1.28, 0.02, 0, 1.36, -0.22, 0, 1.18, -0.46, 0, 0.88, -0.3, 0, 0.72, 0.12, 0, 0.42, 0.4, 0, 0.21, 0.08],
  goyah: [0, 1.5, -0.6, 0, 1.64, -0.4, 0, 1.52, -0.12, 0, 1.14, 0.06, 0, 0.7, 0.15, 0, 0.29, 0.03, 0, 0.21, -0.4],
  terlempar: [0.1, 0.8, -0.95, 0.06, 1.02, -0.8, 0, 1.28, -0.46, 0, 1.28, -0.06, 0, 1.0, 0.2, 0, 0.66, 0.16, 0, 0.36, -0.1],
  rebah: [0.62, 0.15, 0.92, 0.42, 0.16, 0.8, 0.14, 0.17, 0.6, 0.02, 0.19, 0.3, 0.14, 0.2, 0, 0.12, 0.2, -0.28, 0, 0.21, -0.56],
  menang: [0, 2.08, 0.24, 0, 2.06, 0, 0, 1.78, -0.23, 0, 1.28, -0.14, 0, 0.76, 0.16, 0, 0.3, 0.08, 0, 0.21, -0.34],
  kalah: [0, 0.74, 0.74, 0, 0.94, 0.62, 0, 1.12, 0.36, 0, 1.04, 0.06, 0, 0.68, -0.04, 0, 0.3, -0.02, 0, 0.21, -0.38],
  melenting: [0, 1.66, 0.34, 0, 1.66, 0.1, 0, 1.42, -0.12, 0, 1.06, -0.12, 0, 0.72, 0.08, 0, 0.36, 0.06, 0, 0.12, -0.2],
  sapu: [0, 1.44, 0.18, 0, 1.46, -0.06, 0, 1.24, -0.26, 0, 0.9, -0.24, 0, 0.56, -0.02, 0, 0.28, 0.06, 0, 0.2, -0.1],
};
const DIAM = { angguk: 0.06, toleh: 0, miring: 0, mulut: 0, lidah: 0, mata: 1, sirip: 0, alfa: 1.5, gel: 2.7, ekor: 0.28, regang: 1, gembung: 0, gembungS: 0, laju: 11, ikut: 30 };
const SKALAR = Object.keys(DIAM).filter((k) => !['laju', 'ikut', 'gembungS'].includes(k));

/** Leher yang menjulur ke [kanan, atas, depan] dengan kepala menunduk `angguk` rad: kurva Bezier dari pangkal di tanah. */
function julur(kanan, atas, depan, angguk = 0.08, pangkal = [0, 0.21, -0.4]) {
  const L = Math.min(0.62, 0.3 + depan * 0.25), a = [kanan, atas, depan], d = pangkal, o = [];
  const b = [kanan * 0.7, atas + Math.sin(angguk) * L, depan - Math.cos(angguk) * L], c = [d[0], d[1] + 0.16, d[2] + 0.72];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, u = 1 - t;
    for (let k = 0; k < 3; k++) o.push(u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
  }
  return o;
}
const campur = (A, B, t) => A.map((v, i) => v + (B[i] - v) * t);
/** Menggeser leher ke kanan (m, penuh di kepala, nol di pangkal). */
const geserKanan = (A, x) => A.map((v, i) => (i % 3 === 0 ? v + x * Math.pow(1 - i / 18, 1.4) : v));

// Bahan bayangan badan yang sedang tidak dipakai (disimpan agar shader-nya tidak dirakit lagi di laga berikutnya).
const bayanganBebas = [];
/** Bayangan pita badan: titik-titiknya diratakan ke lantai dan memudar saat badan terangkat. userData.uLantai = tinggi lantai. */
function bahanBayangan() {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const uLantai = m.userData.uLantai = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLantai = uLantai;
    sh.vertexShader = 'uniform float uLantai;\nattribute float gelap;\nvarying float vGelap;\n' + sh.vertexShader.replace('#include <skinning_vertex>',
      '#include <skinning_vertex>\n  vGelap = gelap * (1.0 - 0.94 * smoothstep(0.3, 0.75, transformed.y - uLantai));\n  transformed.y = uLantai + 0.022;');
    sh.fragmentShader = 'varying float vGelap;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= vGelap;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bayangan-ular';
  return m;
}

export class UlarRig {
  constructor(def, palette) {
    this.def = def; this.palette = palette;
    this.weapon = weaponOf(def);
    this.isUlar = true;
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    const B = this.badan = buatBadanUlar(palette);
    this.tulang = B.tulang; this.materials = B.bahan;
    this.body.add(B.grup);
    this.time = Math.random() * 10; this.flashT = 0;
    // Penanda yang dipakai kode bersama: kepala (gigitan, lemparan) dan ekor (Sapuan Ekor, `tangan: "kiri"`).
    const titik = (induk, nama, x, y, z) => { const o = new THREE.Object3D(); o.name = nama; o.position.set(x, y, z); induk.add(o); return o; };
    const K = this.tulang[0];
    this.weaponBase = titik(K, 'weaponBase', 0, -0.13, 0.24); this.weaponTip = titik(K, 'weaponTip', 0, 0.16, 0.3);
    this.weaponBaseL = titik(this.tulang[RUAS - 6], 'weaponBaseKiri', 0, 0, 0); this.weaponTipL = titik(this.tulang[RUAS], 'weaponTipKiri', 0, 0, -0.22);
    this.throwHand = titik(K, 'mulut', 0, -0.02, 0.5);
    this.j = { handR: this.throwHand, handL: titik(K, 'mahkota', 0, 0.4, 0.05), chest: this.tulang[5] };
    this.headAnchor = K;
    this.weaponGroup = this.weaponGroupL = null; this.weaponMaterials = []; this.weaponTris = 0;
    this.footTip = this.footBase = null;
    // Sendi: letak di dunia (menetap antar-frame) dan lintasan sasarannya.
    this.dunia = Array.from({ length: RUAS + 1 }, () => new THREE.Vector3());
    this.sasar = Array.from({ length: RUAS + 1 }, () => new THREE.Vector3());
    this.lokal = Array.from({ length: RUAS + 1 }, () => new THREE.Vector3());
    this.kurva = new Lintasan(170); this.kurva2 = new Lintasan(260);
    this.P = { ...DIAM, leher: [...LEHER.diam] };
    this.fase = 0;          // fase gelombang badan (rad), maju bersama jarak tempuh
    this.lintasan = null;   // lintasan dunia dari adegan Pamungkas: { jalur, kepala, regang, tebal, lihat, bobotLihat }
    this.siapDunia = false;
    this._bayangan();
    this.updateFromFighter(0, { pos: this.root.position, yaw: 0, state: 'idle', stateFrame: 0 });
    this.siapDunia = false; // letak pertama di arena dihitung dari awal
  }

  /** Bayangan: pita gelap yang mengikuti badan dan diratakan ke tanah, ditambah cakram di bawah leher. */
  _bayangan() {
    const g = this.blob = new THREE.Group(), pos = [], si = [], sw = [], al = [], idx = [], N = RUAS * 2;
    for (let j = 0; j <= N; j++) {
      const s = j * SEG / 2, i = Math.min(RUAS - 1, j >> 1), t = j / 2 - i, r = jariBadan(s) * 1.12;
      for (const x of [-1, 0, 1]) { pos.push(x * r, 0, -s); si.push(i, i + 1, 0, 0); sw.push(1 - t, t, 0, 0); al.push(x ? 0.25 : 1); }
      if (j < N) for (const k of [0, 1]) { const a = j * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
    }
    const geo = this.geoBayang = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('gelap', new THREE.Float32BufferAttribute(al, 1));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); geo.setIndex(idx);
    const m = this.bahanBayang = bayanganBebas.pop() || bahanBayangan();
    this.uLantai = m.userData.uLantai;
    const pita = new THREE.SkinnedMesh(geo, m); pita.frustumCulled = false; pita.renderOrder = 1; pita.bind(this.badan.kerangka, new THREE.Matrix4());
    this.cakram = new THREE.Mesh(new THREE.CircleGeometry(0.62, 22), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, fog: false }));
    this.cakram.rotation.x = -PI / 2; this.cakram.position.y = 0.02; this.cakram.renderOrder = 1;
    g.add(pita, this.cakram); this.root.add(g);
  }

  setWeapon() { /* makhluk tidak memakai senjata */ }
  flash(s = 1) { this.flashT = Math.max(this.flashT, s); }
  worldPos(obj, target) { return obj.getWorldPosition(target); }

  // ---------- pose per keadaan ----------
  /** Sasaran pose: titik leher + besaran kepala & badan (lihat DIAM). toleh & miring: positif = ke kanan (rad). */
  _sasaran(f, fr) {
    const t = this.time, T = { ...DIAM, leher: LEHER.diam };
    const goyang = Math.sin(t * 1.15), napas = Math.sin(t * 1.9);
    T.lidah = this._julurLidah(t);
    if (Math.sin(t * 0.83 + 1) > 0.985) T.mata = 0.08; // berkedip
    switch (f.state) {
      case 'walk': T.leher = LEHER.jalan; T.alfa = 1.0; T.gel = 2.4; T.laju = 9; break;
      case 'run': T.leher = LEHER.lari; T.alfa = 0.72; T.gel = 2.3; T.ekor = 0.12; T.angguk = 0.12; T.laju = 9; T.sirip = -0.5; break;
      case 'air': T.leher = LEHER.melenting; T.alfa = 0.9; T.angguk = 0.16; T.sirip = 0.6; T.laju = 16; T.ikut = 44; break;
      case 'landing': T.leher = campur(LEHER.diam, LEHER.tangkis, 0.55); T.laju = 26; break;
      case 'attack': this._serang(f, fr, T); break;
      case 'block': T.leher = LEHER.tangkis; T.angguk = 0.42; T.alfa = 1.75; T.sirip = -0.8; T.laju = 26; T.ikut = 40; T.lidah = 0; break;
      case 'blockstun': T.leher = campur(LEHER.tangkis, LEHER.goyah, 0.16 + 0.1 * Math.sin(t * 60)); T.angguk = 0.5; T.alfa = 1.8; T.sirip = -0.8; T.mata = 0.4; T.laju = 44; T.ikut = 50; T.lidah = 0; break;
      case 'stagger': case 'knockback': case 'held': {
        const k = f.stunTotal ? clamp01(f.stun / f.stunTotal) : 0.8, s = f.state === 'knockback' ? 1 : 0.8;
        T.leher = geserKanan(campur(LEHER.diam, LEHER.goyah, k * s), Math.sin(t * 22) * 0.09 * k);
        T.angguk = -0.55 * k * s; T.miring = Math.sin(t * 21) * 0.2 * k; T.mulut = 0.5 * k; T.mata = 0.15; T.sirip = -0.8; T.lidah = 0; T.laju = 32; T.ikut = 46; break;
      }
      case 'parried': {
        const k = clamp01(f.stun / Math.max(1, f.stunTotal || 1)), w = t * 7;
        T.leher = geserKanan(campur(LEHER.diam, LEHER.goyah, 0.35 + 0.45 * k), Math.sin(w) * 0.2); T.miring = Math.sin(w) * 0.42; T.angguk = 0.2 * Math.cos(w * 0.5); T.mata = 0.3; T.mulut = 0.25; T.lidah = 0.8; T.sirip = -0.6; T.laju = 14; break;
      }
      case 'launch': case 'koAir': T.leher = geserKanan(LEHER.terlempar, Math.sin(t * 9) * 0.25); T.angguk = -0.9; T.miring = Math.sin(t * 8) * 0.5; T.mulut = 0.6; T.mata = 0.08; T.alfa = 1.2; T.sirip = 0.3; T.lidah = 0.4; T.laju = 20; T.ikut = 26; break;
      case 'knockdown': case 'ko': T.leher = LEHER.rebah; T.angguk = 0.06; T.toleh = -0.6; T.miring = 0.5; T.mata = 0.06; T.mulut = 0.16; T.lidah = f.state === 'ko' ? 0.7 : 0.35; T.alfa = 1.15; T.ekor = 0; T.sirip = -0.9; T.laju = 15; T.ikut = 24; break;
      case 'getup': { const k = halus(clamp01(fr / Math.max(1, f.bangunFrame))); T.leher = campur(LEHER.rebah, LEHER.diam, k); T.mata = k; T.toleh = -0.6 * (1 - k); T.miring = Math.sin(k * 14) * 0.25 * (1 - k); T.alfa = lerp(1.15, 1.5, k); T.laju = 20; T.lidah = 0; break; }
      case 'defeat': T.leher = LEHER.kalah; T.angguk = 0.85; T.mata = 0.35; T.sirip = -0.9; T.ekor = 0; T.lidah = 0; T.laju = 6; break;
      case 'victory': T.leher = geserKanan(LEHER.menang, Math.sin(t * 1.7) * 0.14); T.angguk = -0.1 + Math.sin(t * 1.7) * 0.06; T.mulut = 0.75 * Math.pow(Math.max(0, Math.sin(t * 1.4)), 3); T.sirip = 1; T.alfa = 1.7; T.ekor = 0.7; T.laju = 7; break;
      case 'ultimate': T.leher = LEHER.menang; T.sirip = 1; T.alfa = 1.7; T.mulut = 0.2; T.laju = 9; T.lidah = 0; break;
      default: break;
    }
    if (['idle', 'walk', 'block', 'defeat'].includes(f.state)) {
      T.leher = T.leher.map((v, i) => { const w = Math.pow(1 - i / 20, 1.3); return i % 3 === 0 ? v + goyang * 0.055 * w : i % 3 === 1 ? v + napas * 0.014 * w : v + Math.cos(t * 1.15) * 0.02 * w; });
      T.toleh += goyang * 0.05; T.miring -= goyang * 0.04;
    }
    return T;
  }

  /** Lidah bercabang menjulur dua kali cepat setiap beberapa detik. */
  _julurLidah(t) { const u = (t * 0.41) % 1; return u < 0.16 ? Math.pow(Math.sin(u / 0.16 * TAU), 2) : 0; }

  /** Serangan: kepala (atau ekor) mengikuti hitbox di data; ancang-ancang menarik leher ke belakang. */
  _serang(f, fr, T) {
    if (!f.ph || !f.move) return;
    const { st, ac, rc } = f.ph, a = clamp01((fr + 1) / st), b = clamp01((fr - st) / Math.max(1, ac - 1)), c = clamp01((fr - st - ac) / Math.max(1, rc));
    const lepas = fr >= st - 2, pulih = fr >= st + ac, sisa = pulih ? 1 - naikHalus(0.15, 0.95, c) : 1, o = f.move.hitbox?.offset || [0, 1.1, 1.3];
    T.lidah = 0; T.laju = lepas && !pulih ? 74 : 24; T.ikut = lepas && !pulih ? 90 : 48;
    const pukul = (ancang, kena) => { T.leher = !lepas ? campur(LEHER.diam, ancang, halus(a)) : campur(LEHER.diam, kena, sisa); };
    switch (f.moveId) {
      case 'light1': case 'light2': { // Patuk: dari kanan, lalu dari kiri
        const s = f.moveId === 'light1' ? 1 : -1;
        pukul(geserKanan(campur(LEHER.diam, LEHER.goyah, 0.62), 0.36 * s), geserKanan(julur(o[0], o[1] + 0.02, o[2] - 0.22, 0.1), lerp(0.1, -0.12, b) * s));
        T.toleh = (lepas ? lerp(-0.1, 0.12, b) * sisa : -0.42 * a) * s; T.miring = (lepas ? 0.35 * sisa : -0.2 * a) * s;
        T.mulut = lepas ? (b < 0.7 ? 1 : 0.1) * sisa : 0.55 * a; T.angguk = lepas ? 0.1 : -0.15 * a; T.sirip = lepas ? 0.7 * sisa : 0.3; T.alfa = lerp(1.5, 1.15, lepas ? sisa : a * 0.4);
        break;
      }
      case 'light3': { // Gigitan Menerjang: merunduk ke belakang, lalu seluruh badan terlontar lurus ke depan
        const ancang = campur(LEHER.goyah, LEHER.tangkis, 0.35);
        pukul(ancang, julur(0, o[1] + 0.04, o[2] - 0.2, 0.06, [0, 0.21, -0.15]));
        T.mulut = lepas ? (b < 0.75 ? 1.12 : 0.05) * sisa : 0.7 * a; T.angguk = lepas ? 0.02 : -0.32 * a; T.sirip = lepas ? sisa : 0.8 * a;
        T.alfa = lepas ? lerp(1.5, 0.55, sisa) : lerp(1.5, 1.85, a); T.regang = lepas ? 1 + 0.1 * sisa : 1;
        break;
      }
      case 'heavy': // Sapuan Ekor (gulungan berputar: _kurvaSapuan)
        T.leher = campur(LEHER.diam, LEHER.sapu, lepas ? sisa : halus(clamp01(a * 1.6))); T.angguk = 0.16; T.mulut = lepas ? 0.35 * sisa : 0.1; T.sirip = 0.8 * sisa; T.ekor = 0;
        T.miring = lepas ? lerp(0.3, -0.3, b) * sisa : 0.25 * a; T.ikut = 90; T.laju = 26;
        break;
      case 'air': // Tukik: dari atas, kepala menghunjam ke depan-bawah
        pukul(campur(LEHER.melenting, LEHER.goyah, 0.55), julur(0, o[1] + 0.16, o[2] - 0.12, 0.75, [0, 0.4, -0.3]));
        T.angguk = lepas ? 0.7 * sisa : -0.4 * a; T.mulut = lepas ? (b < 0.8 ? 1 : 0.1) * sisa : 0.6 * a; T.sirip = 0.8; T.alfa = 0.9;
        break;
      case 'ranged': // Percik Tirta: air naik di leher, lalu disemburkan
        pukul(campur(LEHER.diam, LEHER.goyah, 0.5), julur(0, 1.5, 0.62, 0.04));
        T.gembung = lepas ? 0 : 0.42 * Math.sin(PI * clamp01(a * 1.05)); T.gembungS = lerp(2.3, 0.15, a);
        T.mulut = lepas ? 0.95 * sisa : 0; T.angguk = lepas ? 0.02 : -0.28 * a; T.sirip = lepas ? 0.5 * sisa : 0.6 * a;
        break;
      case 'jurus': { // Lilitan Naga: merapat ke tanah, lalu menerjang untuk melilit (lilitannya: _kurvaLilit)
        const ancang = campur(LEHER.tangkis, LEHER.goyah, 0.25);
        pukul(ancang, julur(0, o[1] + 0.06, o[2] - 0.25, 0.1, [0, 0.21, -0.2]));
        T.alfa = lepas ? lerp(1.5, 0.6, sisa) : lerp(1.5, 1.95, a); T.mulut = lepas ? 0.3 * sisa : 0; T.angguk = lepas ? 0.12 : 0.2 * a; T.sirip = lepas ? sisa : -0.6; T.regang = lepas ? 1 + 0.08 * sisa : 1;
        break;
      }
      default: break;
    }
  }

  // ---------- lintasan badan ----------
  /** Leher (Catmull-Rom lewat 7 titik) lalu badan di tanah (serpenoid), di ruang petarung (x = kiri), kepala → ekor. */
  _kurvaPose(P, f) {
    const K = this.kurva.kosong(), N = P.leher, at = (i, k) => N[clamp(i, 0, 6) * 3 + k];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
      const t = j / 5, t2 = t * t, t3 = t2 * t, v = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k);
        v[k] = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      }
      K.tambah(-v[0], v[1], v[2]);
    }
    let x = -at(6, 0), y = at(6, 1), z = at(6, 2);
    K.tambah(x, y, z);
    const lantai = -f.pos.y, total = PANJANG * P.regang, h0 = Math.atan2(-(at(6, 0) - at(5, 0)), at(6, 2) - at(5, 2)), ds = 0.075, Ln = K.panjang;
    for (let s = 0; K.panjang < total + 0.1 && K.n < K.maks; s += ds) {
      const h = h0 + (PI - h0) * naikHalus(0, 0.9, s) + P.alfa * naikHalus(0, 0.75, s) * Math.sin(TAU * s / P.gel + this.fase);
      const dasar = lantai + jariBadan((Ln + s) / P.regang) * 0.9, dy = clamp((dasar - y) * 3.2, -0.93, 0.6) * ds, dh = Math.sqrt(Math.max(1e-6, ds * ds - dy * dy));
      x += Math.sin(h) * dh; z += Math.cos(h) * dh; y += dy;
      K.tambah(x, y, z);
    }
    return K;
  }

  /**
   * Sapuan Ekor: badan di tanah menjadi gulungan di sekeliling pangkal leher yang berputar, dengan ekor terjulur di
   * sudut `sudut` (derajat, kanan positif) sejauh `jari` m — sudut yang sama dengan kapsul hitbox `sapuan`.
   */
  _kurvaSapuan(P, sudut, jari, tinggal) {
    const K = this.kurva2.kosong(), A = this.kurva, N = P.leher;
    // Leher tetap; dari pangkalnya badan menggulung ke luar.
    let n = 0;
    while (n < A.n && n <= 30) { K.tambah(A.p[n * 3], A.p[n * 3 + 1], A.p[n * 3 + 2]); n++; }
    const sisa = PANJANG * P.regang - K.panjang, r1 = 0.56, lurus = jari - r1, putar = clamp((sisa - lurus) / 0.36, 0.6, 6), a = rad(sudut), bx = -N[18], bz = N[20];
    const titik = (ang, r, s) => K.tambah(-Math.sin(ang) * r + bx * (1 - clamp01(r / r1)), jariBadan(PANJANG - Math.max(0, sisa - s)) * 0.92, Math.cos(ang) * r + bz * (1 - clamp01(r / r1)));
    for (let i = 1; i <= 26; i++) { const u = i / 26; titik(a - putar * (1 - u), lerp(0.06, r1, Math.pow(u, 0.7)), (sisa - lurus) * u); }
    for (let i = 1; i <= 14; i++) { const u = i / 14; titik(a + tinggal * Math.pow(u, 1.6), lerp(r1, jari, u), sisa - lurus + lurus * u); }
    return K;
  }

  /**
   * Lilitan Naga: lintasan dari belakang naga menuju sisi kanan lawan, lalu melingkarinya naik sebagai spiral, dan
   * kepala menatap wajahnya dari atas. Badan meluncur di lintasan itu mengikuti kepala. Urutan titik: ekor → kepala.
   */
  _kurvaLilit(f) {
    const G = f.grab, L = G.lilit || {}, K = this.kurva2.kosong(), o = this._keLokal(G.opp.pos, f, _a);
    const cx = o.x, cz = o.z, dasar = o.y, R = lerp(0.52, 0.4, L.remas ?? 0), putaran = 1.75, naik = 0.46;
    for (let z = -8; z < cz - 0.75; z += 0.25) K.tambah(cx - R * naikHalus(-1.2, cz - 0.8, z) + Math.sin(z * 2.4) * 0.16 * naikHalus(0, -1.2, z), 0.18, z);
    const n = 44, y0 = dasar + 0.3;
    for (let i = 0; i <= n; i++) {
      const th = putaran * TAU * i / n;
      K.tambah(cx - Math.cos(th) * R, y0 + naik * th / TAU, cz + Math.sin(th) * R);
    }
    const y1 = y0 + naik * putaran;
    // Kepala lepas dari lilitan di sisi dekat, naik, lalu menunduk menatap lawan.
    const lepas = [[cx, y1, cz - R], [cx - 0.24, y1 + 0.2, cz - R - 0.12], [cx - 0.12, y1 + 0.52, cz - R - 0.22], [cx, y1 + 0.74, cz - R - 0.12], [cx, y1 + 0.78, cz - R + 0.06]];
    for (let i = 0; i < 4; i++) for (let j = 1; j <= 4; j++) {
      const t = j / 4, p = (k) => lepas[clamp(k, 0, 4)], v = [0, 1, 2].map((k) => { const a = p(i - 1)[k], b = p(i)[k], c = p(i + 1)[k], d = p(i + 2)[k]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); });
      K.tambah(v[0], v[1], v[2]);
    }
    return K;
  }

  // ---------- langkah utama ----------
  updateFromFighter(dt, f) {
    this.time += dt;
    if (f.stateFrame !== this._fr || f.state !== this._st) { this._sub = 0; this._fr = f.stateFrame; this._st = f.state; } else this._sub += dt;
    const fr = f.stateFrame + Math.min(0.999, this._sub * 60), P = this.P, T = this._sasaran(f, fr);
    // Saat bertarung kepala sedikit menoleh ke kamera agar wajah dan mahkotanya terbaca dari samping.
    const cam = f.game?.mode === 'fight' && !f.game.ultimate ? f.game.camera?.cam : null;
    if (cam && !['knockdown', 'ko'].includes(f.state)) {
      const kn = (cam.position.x - f.pos.x) * -Math.cos(f.yaw) + (cam.position.z - f.pos.z) * Math.sin(f.yaw);
      T.toleh += (f.state === 'attack' ? 0.2 : 0.5) * clamp(kn / 3, -1, 1);
    }
    for (const k of SKALAR) P[k] = dekati(P[k], T[k], dt, T.laju);
    P.gembungS = T.gembungS;
    const kl = 1 - Math.exp(-dt * T.laju);
    for (let i = 0; i < 21; i++) P.leher[i] += (T.leher[i] - P.leher[i]) * kl;

    // Pindah tempat seketika (awal ronde, layar roster): seluruh badan ikut dipindah, tidak terseret.
    const sn = Math.sin(f.yaw), cs = Math.cos(f.yaw), px = f.pos.x, py = f.pos.y, pz = f.pos.z;
    const lompat = !this.siapDunia || (!this.lintasan && f.state !== 'ultimate' && this._pos && Math.hypot(px - this._pos.x, pz - this._pos.z) > 1.4);
    // Fase gelombang badan mengikuti jarak tempuh, sehingga badan tampak merayap di jalurnya sendiri.
    if (this._pos && !lompat && dt > 0) {
      const dx = px - this._pos.x, dz = pz - this._pos.z, maju = dx * sn + dz * cs, samping = Math.abs(dx * cs - dz * sn), J0 = Math.max(0.35, 1 - P.alfa * P.alfa / 4 + Math.pow(P.alfa, 4) / 64);
      if (f.pos.y < 0.05) this.fase = (this.fase - TAU * (maju + samping * 0.7) / J0 / P.gel) % TAU;
    }
    (this._pos ||= new THREE.Vector3()).copy(f.pos);
    if (!['attack', 'ultimate'].includes(f.state)) this.fase = (this.fase - dt * 0.12) % TAU;

    // Lintasan sasaran tiap sendi, di dunia.
    const keDunia = (v) => v.set(px + v.x * cs + v.z * sn, py + v.y, pz - v.x * sn + v.z * cs), S = this.sasar, regang = this.lintasan?.regang ?? P.regang;
    let ikut = T.ikut, lurus = 0; // lurus = 1: seluruh badan tepat di lintasan (tanpa ekor tertinggal)
    if (this.lintasan) {
      const J = this.lintasan;
      for (let i = 0; i <= RUAS; i++) J.jalur.ambil(J.kepala - i * SEG * regang, S[i]);
      ikut = J.ikut ?? 200; lurus = 1;
    } else if (f.grab?.lilit) {
      const K = this._kurvaLilit(f), L = f.grab.lilit, R = this._regangLilit = 1.24, depan = lerp(K.panjang - 6.6, K.panjang, L.lilit ?? 1);
      for (let i = 0; i <= RUAS; i++) keDunia(K.ambil(depan - i * SEG * R, S[i]));
      ikut = 70; lurus = 1;
    } else {
      let K = this._kurvaPose(P, f);
      for (let i = 0; i <= RUAS; i++) K.ambil(i * SEG * P.regang, S[i]);
      if (f.state === 'attack' && f.move?.sapuan && f.ph) {
        const { st, ac, rc } = f.ph, M = f.move.sapuan, tarik = 34, b = (fr - st) / Math.max(1, ac - 1);
        const sudut = fr < st - 3 ? lerp(180, M.dari + tarik, halus(clamp01(fr / Math.max(1, st - 3)))) : fr < st ? lerp(M.dari + tarik, M.dari, (fr - st + 3) / 3) : b <= 1 ? lerp(M.dari, M.ke, b) : lerp(M.ke, -180, 1 - Math.pow(1 - clamp01((fr - st - ac) / Math.max(1, rc)), 2));
        const w = naikHalus(0, 0.5, fr / st) * (1 - naikHalus(0.45, 0.95, (fr - st - ac) / Math.max(1, rc)));
        K = this._kurvaSapuan(P, sudut, M.jari + 0.12, fr < st ? 0.2 : b < 1 ? 0.42 * (1 - 0.6 * b) : -0.1);
        for (let i = 0; i <= RUAS; i++) S[i].lerp(K.ambil(i * SEG * P.regang, _P), w);
        lurus = w;
      }
      for (let i = 0; i <= RUAS; i++) {
        // Ujung ekor terangkat dan melambai pelan.
        const u = naikHalus(0.82, 1, i / RUAS) * P.ekor;
        if (u > 0) { S[i].y += u; S[i].x += Math.sin(this.time * 2.3 + i * 0.5) * 0.16 * u; }
        keDunia(S[i]);
      }
    }

    // Sendi mengejar sasarannya; kepala nyaris seketika, ekor tertinggal. Lalu jarak antarsendi & tanah ditegakkan.
    const W = this.dunia, ruas = SEG * (f.grab?.lilit && !this.lintasan ? this._regangLilit : regang);
    for (let i = 0; i <= RUAS; i++) {
      if (lompat) { W[i].copy(S[i]); continue; }
      const laju = ikut * lerp(lerp(1, 0.2, naikHalus(0.16, 0.92, i / RUAS)), 1, lurus);
      W[i].lerp(S[i], 1 - Math.exp(-dt * laju));
    }
    this._ruas = dekati(this._ruas ?? ruas, ruas, lompat ? 1 : dt, this.lintasan ? 60 : 14);
    for (let i = 1; i <= RUAS; i++) {
      _T.subVectors(W[i], W[i - 1]);
      const l = _T.length();
      if (l > 1e-5) W[i].copy(W[i - 1]).addScaledVector(_T, this._ruas / l);
      const dasar = jariBadan(i * SEG) * 0.86; // tidak menembus tanah
      if (W[i].y < dasar) W[i].y = dasar;
    }
    this.siapDunia = true;
    for (let i = 0; i <= RUAS; i++) { const w = W[i], l = this.lokal[i], x = w.x - px, z = w.z - pz; l.set(x * cs - z * sn, w.y - py, x * sn + z * cs); }
    this._pasang(P, f, dt);
    this._cahaya(dt, P, py, !!f.grab?.lilit);
    if (this.ekstra) this.ekstra(f);
  }

  /** Letak & arah tulang punggung dari titik-titik sendi (kerangka diangkut dari ekor ke kepala), lalu kepala & wajah. */
  _pasang(P, f, dt) {
    const L = this.lokal, B = this.tulang, J = this.lintasan, tebal = this._tebal = dekati(this._tebal ?? 1, J?.tebal ?? 1, dt, 9), remas = f.grab?.lilit?.remas ?? 0;
    _U.set(0, 1, 0);
    let sebelum = null;
    for (let i = RUAS; i >= 0; i--) {
      if (i === 0) _T.subVectors(L[0], L[1]); else if (i === RUAS) _T.subVectors(L[i - 1], L[i]); else _T.subVectors(L[i - 1], L[i + 1]);
      if (_T.lengthSq() < 1e-10) _T.set(0, 0, 1); _T.normalize();
      if (sebelum) _U.applyQuaternion(_q.setFromUnitVectors(sebelum, _T));
      (sebelum ||= this._sebelum ||= new THREE.Vector3()).copy(_T);
      // Di tanah punggung selalu di atas; bagian yang tegak mengikuti lengkung badan.
      const datar = 1 - Math.abs(_T.y), rendah = clamp01((jariBadan(i * SEG) + 0.55 - (L[i].y + f.pos.y)) / 0.4), w = (J || f.grab ? 0.35 : 0.6) * clamp01(datar * 1.6) * rendah;
      if (w > 0) { _X.set(0, 1, 0).addScaledVector(_T, -_T.y); if (_X.lengthSq() > 1e-4) _U.lerp(_X.normalize(), w); }
      // Leher yang tegak: perut selalu menghadap lawan (sumbu kiri badan = sumbu kiri petarung), tidak terpuntir.
      const tegak = J || f.grab ? 0 : 0.6 * naikHalus(12, 7, i) * clamp01((L[i].y + f.pos.y - jariBadan(i * SEG) - 0.08) / 0.3);
      if (tegak > 0) { _X.crossVectors(_T, _a.set(1, 0, 0)); if (_X.lengthSq() > 1e-3) _U.lerp(_X.normalize(), tegak); }
      _U.addScaledVector(_T, -_U.dot(_T)).normalize();
      _X.crossVectors(_U, _T);
      B[i].quaternion.setFromRotationMatrix(_m.makeBasis(_X, _U, _T));
      B[i].position.copy(L[i]);
      // Tebal badan: napas, air yang naik di leher (Percik Tirta), perasan lilitan, ukuran di adegan.
      const s = i * SEG, g = P.gembung ? P.gembung * Math.exp(-Math.pow((s - P.gembungS) / 0.26, 2)) : 0;
      const k = (1 + 0.018 * Math.sin(this.time * 1.9 - s * 0.9) + g + remas * 0.07 * Math.sin(PI * clamp01(s / 5))) * tebal;
      B[i].scale.set(k, k, i === 0 ? k : 1);
    }
    // Kepala: arah pandang dari pose (atau dari adegan: arah lintasan yang dibelokkan ke titik `lihat`).
    const K = B[0], buka = P.mulut * 0.2;
    if (J) {
      _qk.copy(K.quaternion);
      if (J.lihat && J.bobotLihat > 0) { this._keLokal(J.lihat, f, _P).sub(L[0]).normalize(); this._arahkan(_P, _q); _qk.slerp(_q, J.bobotLihat); }
      if (J.miring) _qk.multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), J.miring));
      P.mulut = dekati(P.mulut, J.mulut ?? 0, dt, 26); P.sirip = dekati(P.sirip, J.sirip ?? 1, dt, 14); P.lidah = dekati(P.lidah, J.lidah ?? 0, dt, 20); P.mata = dekati(P.mata, J.mata ?? 1.1, dt, 20);
    } else if (f.grab?.lilit) {
      _P.copy(this._keLokal(f.grab.opp.pos, f, _P)); _P.y += 1.45; _P.sub(L[0]).normalize(); this._arahkan(_P, _qk);
      _qk.slerp(K.quaternion, 1 - (f.grab.lilit.lilit ?? 1));
      P.mulut = dekati(P.mulut, 0.25 + 0.6 * remas, dt, 30); P.sirip = 1;
    } else _qk.setFromEuler(_e.set(P.angguk - buka, -P.toleh, -P.miring, 'YXZ'));
    K.quaternion.copy(_qk);
    for (const [i, w] of [[1, 0.42], [2, 0.18], [3, 0.06]]) B[i].quaternion.slerp(_qk, w);
    // Rahang, mata, lidah, sirip pipi.
    B[TULANG.rahang].rotation.x = P.mulut * 0.82;
    B[TULANG.mata].scale.y = clamp(P.mata, 0.06, 1.2);
    const l = P.lidah, G = B[TULANG.lidah];
    G.scale.set(Math.min(1, l * 4) + 1e-3, 1, l + 1e-3); G.rotation.x = 0.1 + Math.sin(this.time * 34) * 0.24 * l;
    const kibar = P.sirip * 0.5 + Math.sin(this.time * 3.1) * 0.04;
    B[TULANG.siripKi].rotation.y = -kibar; B[TULANG.siripKa].rotation.y = kibar;
  }

  /** Titik dunia → ruang petarung (x = kiri). */
  _keLokal(p, f, out) { const s = Math.sin(f.yaw), c = Math.cos(f.yaw), x = p.x - f.pos.x, z = p.z - f.pos.z; return out.set(x * c - z * s, p.y - f.pos.y, x * s + z * c); }
  /** Putaran yang mengarahkan +Z ke `d` dengan +Y sedekat mungkin ke atas. */
  _arahkan(d, q) { _b.set(0, 1, 0); if (Math.abs(d.y) > 0.98) _b.set(0, 0, 1); _X.crossVectors(_b, d).normalize(); _b.crossVectors(d, _X); return q.setFromRotationMatrix(_m.makeBasis(_X, _b, d)); }

  /** Kilat saat kena, bayangan tetap di tanah. */
  _cahaya(dt, P, py, lilit) {
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 6);
      const v = this.flashT * 0.85;
      for (const m of this.materials) m.emissive.setRGB(v, v, v);
    }
    this.uLantai.value = -py;
    this.cakram.position.y = 0.02 - py; this.cakram.visible = !this.lintasan && !lilit;
    this.cakram.position.x = this.lokal[6].x * 0.5; this.cakram.position.z = this.lokal[6].z * 0.5;
  }

  dispose() { this.badan.buang(); this.geoBayang.dispose(); bayanganBebas.push(this.bahanBayang); this.cakram.geometry.dispose(); this.cakram.material.dispose(); }
}

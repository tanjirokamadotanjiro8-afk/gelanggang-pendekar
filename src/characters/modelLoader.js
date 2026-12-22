// Pemuat model: membaca assets/models.config.json, memuat model dasar (pria/wanita, assets/characters/*.glb),
// rambut (rambut.glb, anak tulang Head) dan pustaka animasi (assets/animations/*.glb) yang memakai rig yang sama
// (CLAUDE.md §6). Tampilan tiap karakter dibuat lewat kode dari characters.json → modelDasar, skalaTulang,
// warnaBadan, pakaian (src/characters/pakaian.js). Bila berkas model/animasi tidak ada atau gagal dimuat,
// rig placeholder prosedural dipakai.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ProceduralRig, mountWeapon, unmountWeapon, mountFists, blobRadius } from './rig.js';
import { computePose, putarBadan, SALTO_PUSAT } from './animator.js';
import { makeToon, smoothNormalGeometry, outlineMat } from '../fx/toon.js';
import { feel, phaseFrames } from '../combat/tuning.js';
import { weaponOf, movesFor, CHARACTER_MOVES } from '../combat/weapons.js';
import common from '../combat/data/common.json';
import { ROSTER } from './roster.js';
import { paletteColor } from './palette.js';
import { buildPakaian, applyBoneScale } from './pakaian.js';
import { flexState, spinAngle } from './weaponModels.js';
import { ApiRig } from './apiRig.js';
import { UlarRig } from './ularRig.js';

const BASE = import.meta.env.BASE_URL;
let config = { characters: {}, sounds: {} };
const baseCache = new Map();   // model dasar (pria/wanita) → gltf
const hairLib = new Map();     // nama rambut (cepak, panjang, …) → Mesh di ruang lokal tulang Head
const clipLib = new Map();     // nama klip → AnimationClip
const mirrorCache = new Map(); // nama klip → klip cermin
const calibCache = new Map();  // karakter|senjata|jangkauan|kecepatan → { pelvisScale, hitbox }

/** Ringkasan untuk laporan/uji: karakter yang memakai model, klip yang dimuat, klip yang kurang. */
export const modelInfo = { karakter: {}, modelDasar: [], rambut: [], klip: [], kurang: [] };

export async function loadModelConfig() {
  try {
    const res = await fetch(`${BASE}models.config.json`, { cache: 'no-cache' });
    if (res.ok) config = await res.json();
  } catch (e) {
    console.warn('[model] models.config.json tidak terbaca, memakai placeholder.', e);
  }
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const jobs = [];
  for (const a of config.animasi || []) {
    jobs.push(loader.loadAsync(`${BASE}${a.url}`).then((g) => { for (const c of g.animations) clipLib.set(c.name, c); }).catch((e) => {
      console.warn(`[model] Animasi ${a.url} tidak dimuat.`, e);
    }));
  }
  for (const [id, c] of Object.entries(config.modelDasar || {})) {
    if (!c?.url) continue;
    jobs.push(loader.loadAsync(`${BASE}${c.url}`).then((g) => baseCache.set(id, g)).catch((e) => {
      console.warn(`[model] Gagal memuat model dasar ${c.url}; karakter berbadan ${id} memakai placeholder.`, e);
    }));
  }
  if (config.rambut?.url) {
    jobs.push(loader.loadAsync(`${BASE}${config.rambut.url}`).then((g) => {
      g.scene.traverse((o) => { if (o.isMesh && o.parent) hairLib.set(o.name || o.parent.name, o); });
    }).catch((e) => console.warn(`[model] Rambut ${config.rambut.url} tidak dimuat.`, e)));
  }
  await Promise.all(jobs);
  modelInfo.klip = [...clipLib.keys()].sort();
  modelInfo.modelDasar = [...baseCache.keys()];
  modelInfo.rambut = [...hairLib.keys()];
  const kurang = new Set();
  for (const c of Object.values(config.characters || {})) for (const n of clipNames(c.klip)) if (!clipLib.has(n)) kurang.add(n);
  for (const def of ROSTER) modelInfo.karakter[def.id] = def.bentuk !== 'humanoid' ? 'prosedural' : usable(def) ? 'model' : 'placeholder';
  for (const k of Object.values(config.kelasSenjata || {})) for (const n of clipNames(k.klip)) if (!clipLib.has(n)) kurang.add(n);
  modelInfo.kurang = [...kurang];
  if (kurang.size) console.warn('[model] Klip tidak ditemukan (dipakai klip cadangan):', [...kurang].join(', '));
  if (typeof window !== 'undefined') window.__modelInfo = modelInfo;
  return config;
}

export const getModelConfig = () => config;

function clipNames(v, out = new Set()) {
  if (!v) return out;
  if (typeof v === 'string') out.add(v);
  else if (Array.isArray(v)) v.forEach((x) => clipNames(x, out));
  else if (typeof v === 'object') { if (v.klip) out.add(v.klip); else Object.values(v).forEach((x) => clipNames(x, out)); }
  return out;
}

/** Model dipakai hanya bila model dasarnya termuat, karakter punya peta klip di config, dan klip 'diam' tersedia. */
function usable(def) {
  const c = config.characters?.[def.id];
  if (!c || !baseCache.has(def.look?.modelDasar?.badan)) return false;
  const idle = norm(c.klip?.diam);
  return !!(idle && clipLib.has(idle.klip));
}

/**
 * Membuat rig untuk karakter: model GLTF bila tersedia, jika tidak placeholder. Makhluk yang tidak berbentuk manusia
 * selalu memakai rig prosedural sendiri: `bentuk: "bolaApi"` (Banaspati, apiRig.js; model dasar `pria` hanya dipakai untuk
 * wujud manusia api di Pamungkasnya) dan `bentuk: "ular"` (Naga Tirta, ularRig.js).
 * opts.weapon = entri weapons.json (bawaan karakter bila kosong), opts.variant = varian senjata (mis. luk keris).
 */
export function createRig(def, palette, opts = {}) {
  if (def.bentuk === 'bolaApi') return new ApiRig(def, palette, { gltf: baseCache.get('pria') });
  if (def.bentuk === 'ular') return new UlarRig(def, palette);
  if (usable(def)) {
    try { return new GltfRig(def, palette, baseCache.get(def.look.modelDasar.badan), config.characters[def.id], opts); } catch (e) {
      console.warn(`[model] Rig model ${def.id} gagal dibuat; memakai placeholder.`, e);
      modelInfo.karakter[def.id] = 'placeholder';
    }
  }
  return new PlaceholderRig(def, palette, opts);
}

/** Bobot kuda-kuda menurut keadaan petarung: penuh saat menapak, berkurang saat berlari/terhuyung, nol di udara/rebah. */
function stanceTarget(f) {
  if (!f) return 1;
  switch (f.state) {
    case 'run': return 0.35;
    case 'stagger': case 'knockback': case 'parried': return 0.6;
    case 'victory': return 0.5;
    case 'air': case 'launch': case 'koAir': case 'knockdown': case 'ko': case 'getup': case 'defeat': case 'held': return 0;
    case 'attack': case 'ultimate': return f.grounded ? 1 : 0;
    default: return 1;
  }
}
const easeTo = (v, target, dt, rate = 10) => v + (target - v) * (1 - Math.exp(-dt * rate));

class PlaceholderRig extends ProceduralRig {
  updateFromFighter(dt, f) {
    const { pose, sharp } = computePose(f, this.poseSet, this.time);
    this.update(dt, pose, sharp);
    // Kuda-kuda (characters.json → kudaKuda): condong & bungkuk di atas pose placeholder.
    const st = this.def.stance;
    if (st && (st.condong || st.bungkuk)) {
      this.stanceW = easeTo(this.stanceW ?? 1, stanceTarget(f), dt);
      const w = this.stanceW, c = (st.condong ?? 0) * w, b = (st.bungkuk ?? 0) * w;
      this.j.spine.rotation.x += c + b * 0.4;
      this.j.chest.rotation.x += b * 0.6;
      this.j.head.rotation.x -= (c + b) * 0.85;
    }
    const spin = spinAngle(f);
    if (spin) this.body.rotation.y += spin;
    const { sudut, turun } = putarBadan(f);
    if (sudut) {
      const h = SALTO_PUSAT * (this.def.look?.skala?.tinggi ?? 1);
      this.body.rotation.x += sudut;
      this.body.position.y += h * (1 - Math.cos(sudut)) - turun;
      this.body.position.z -= h * Math.sin(sudut);
    }
    if (this.ekstra) this.ekstra(f);
    this.weaponGroup?.userData.flex?.update(dt, flexState(f));
  }
}

// ---------------------------------------------------------------------------
// Klip: normalisasi spesifikasi & pencerminan kiri↔kanan

/** Spesifikasi klip config → objek seragam. */
function norm(spec) {
  if (!spec) return null;
  if (typeof spec === 'string') return { klip: spec };
  if (Array.isArray(spec)) return spec.length ? norm(spec[0]) : null;
  return spec.klip ? spec : null;
}

const mirrorBone = (n) => (n.endsWith('_l') ? n.slice(0, -2) + '_r' : n.endsWith('_r') ? n.slice(0, -2) + '_l' : n);

/** Klip dicerminkan pada bidang tengah tubuh: tulang _l↔_r ditukar, kuaternion (x,−y,−z,w), posisi (−x,y,z). */
function mirroredClip(clip) {
  let m = mirrorCache.get(clip.name);
  if (m) return m;
  const tracks = clip.tracks.map((t) => {
    const dot = t.name.lastIndexOf('.');
    const bone = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
    const v = t.values.slice();
    if (prop === 'quaternion') for (let i = 0; i < v.length; i += 4) { v[i + 1] = -v[i + 1]; v[i + 2] = -v[i + 2]; }
    else if (prop === 'position') for (let i = 0; i < v.length; i += 3) v[i] = -v[i];
    return new t.constructor(`${mirrorBone(bone)}.${prop}`, t.times, v);
  });
  m = new THREE.AnimationClip(`${clip.name}|cermin`, clip.duration, tracks);
  mirrorCache.set(clip.name, m);
  return m;
}

function getClip(spec) {
  const c = clipLib.get(spec.klip);
  if (!c) return null;
  return spec.cermin ? mirroredClip(c) : c;
}

// Keadaan petarung → kunci klip di config. Kunci cadangan bila klip tidak tersedia.
const STATE_KEY = {
  idle: 'diam', walk: 'jalan', run: 'lari', air: 'lompat', landing: 'mendarat', block: 'tangkis', blockstun: 'tangkisKena',
  stagger: 'kena', knockback: 'terpental', parried: 'dipatahkan', launch: 'terlempar', koAir: 'terlempar',
  knockdown: 'rebah', ko: 'rebah', getup: 'bangun', victory: 'menang', defeat: 'kalah', held: 'tertangkap', lesat: 'lari',
};
const FALLBACK = {
  jalan: 'diam', lari: 'jalan', lompat: 'diam', mendarat: 'diam', tangkis: 'diam', tangkisKena: 'tangkis', kena: 'diam',
  terpental: 'kena', dipatahkan: 'terpental', terlempar: 'terpental', rebah: 'terlempar', bangun: 'diam', menang: 'diam', kalah: 'diam',
  tertangkap: 'terlempar', terlilit: 'kena',
};
const LOOP_KEYS = new Set(['diam', 'jalan', 'lari', 'lompat', 'menang']);
const FADE_GROUP = {
  kena: 'kena', terpental: 'kena', dipatahkan: 'kena', tangkisKena: 'kena', tangkis: 'tangkis', lompat: 'lompat', mendarat: 'mendarat',
  terlempar: 'terlempar', rebah: 'rebah', bangun: 'bangun', menang: 'menang', kalah: 'kalah', tertangkap: 'kena', terlilit: 'kena',
};

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _k = Array.from({ length: 12 }, () => new THREE.Vector3()); // vektor kerja IK lengan (tiupan sumpit)
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Interpolasi linear sepotong-sepotong pada titik [x, y] terurut. */
function piecewise(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (x <= x1) { const [x0, y0] = pts[i - 1]; return x1 > x0 ? lerp(y0, y1, (x - x0) / (x1 - x0)) : y1; }
  }
  return pts[pts.length - 1][1];
}

/** Bobot rotasi tulang oleh kode selama serangan: naik saat ancang-ancang, penuh saat aktif, turun saat pemulihan. */
function attackWeight(f, power) {
  if (!f || f.state !== 'attack' || !f.ph) return 0;
  const { st, ac, rc } = f.ph, fr = f.stateFrame;
  return fr < st ? Math.pow((fr + 1) / st, power) : fr < st + ac ? 1 : 1 - clamp01((fr - st - ac) / Math.max(1, rc * 0.7));
}

/**
 * Pukulan yang diarahkan kode (`raih`): w = bobot IK lengan, s = perpindahan letak ancang-ancang → pukul (dilecut dalam
 * `lecut` frame terakhir sebelum frame aktif).
 */
function raihWeight(f, R, sub = 0) {
  if (!f || f.state !== 'attack' || !f.ph) return { w: 0, s: 1 };
  const { st, ac, rc } = f.ph, fr = f.stateFrame + sub, halus = (x) => x * x * (3 - 2 * x);
  if (fr >= st) return { w: fr < st + ac ? 1 : halus(1 - clamp01((fr - st - ac) / Math.max(1, rc * 0.75))), s: 1 };
  if (!R.ancang) return { w: Math.pow(Math.min(1, (fr + 1) / st), 2), s: 1 };
  const L = R.lecut ?? 4;
  return { w: halus(clamp01((fr + 1) / (st * 0.5))), s: halus(clamp01((fr + 1 - (st - L)) / L)) };
}

/** Waktu klip serangan untuk frame fr: dampak tepat di frame aktif pertama (sinkron hitbox). */
function attackTime(spec, ph, fr, hold, dur) {
  const { st, ac, rc } = ph;
  const mulai = spec.mulai ?? 0, dampak = spec.dampak ?? (mulai + dur) / 2, akhir = Math.min(spec.akhir ?? dur, dur);
  const aktif = Math.min(spec.aktif ?? 0.06, Math.max(0, akhir - dampak));
  const pts = [[0, mulai]];
  if (spec.puncak != null) {
    const reach = Math.max(1, st - (hold || 0) - (hold ? 0 : 2));
    pts.push([reach, spec.puncak]);
    if (hold) pts.push([Math.max(reach, st - 2), spec.puncak]);
  }
  pts.push([st, dampak], [st + ac, dampak + aktif], [st + ac + rc, akhir]);
  return piecewise(pts, fr);
}

// ---------------------------------------------------------------------------

/** Rig dari model GLTF (rig humanoid Quaternius) dengan AnimationMixer. Antarmuka sama dengan ProceduralRig. */
class GltfRig {
  constructor(def, palette, gltf, cfg, opts = {}) {
    this.def = def; this.palette = palette; this.cfg = cfg;
    this.weapon = weaponOf(def, opts.weapon);
    this.weaponVariant = opts.variant ?? null;
    // Klip per kelas senjata (models.config.json → kelasSenjata): sikap, tangkis, serangan ringan & berat.
    this.classKlip = config.kelasSenjata?.[this.weapon.kelas]?.klip || {};
    this.isModel = true;
    this.materials = [];
    this.flashT = 0; this.time = 0;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const model = skeletonClone(gltf.scene);
    this.body.add(model);
    this.model = model;
    this.bones = {};
    model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    // Badan: mesh berkulit terbesar = kerangka acuan pakaian; mata & alis tidak diukur.
    this.bodyMeshes = [];
    model.traverse((o) => {
      if (o.isSkinnedMesh && (o.material?.name || '').toLowerCase() !== 'mata' && !/brow/i.test(o.name)) this.bodyMeshes.push(o);
    });
    this.skeleton = this.bodyMeshes.reduce((a, o) => (!a || o.geometry.attributes.position.count > a.n ? { s: o.skeleton, n: o.geometry.attributes.position.count } : a), null)?.s;
    // Rambut (characters.json → modelDasar.rambut) menempel pada tulang Head.
    const hair = hairLib.get(def.look.modelDasar.rambut);
    if (hair && this.bones.Head) {
      this.hairMesh = new THREE.Mesh(hair.geometry, hair.material);
      this.hairMesh.name = `rambut:${def.look.modelDasar.rambut}`;
      this.bones.Head.add(this.hairMesh);
    }
    this._materials(model);
    // Pakaian prosedural (characters.json → pakaian) pada kerangka badan yang sama.
    this.pakaian = buildPakaian(this, palette);
    // Skala tulang (proporsi × skalaTulang): tinggi, badan, bahu, lengan, kaki, kepala; senjata diberi skala balik.
    applyBoneScale(this, def.look.skala);
    this.mixer = new THREE.AnimationMixer(model);
    this.root.updateMatrixWorld(true); // pose ikat: dasar untuk soket

    // Senjata buatan kode (weapons.json) dipasang pada tulang tangan dengan soket `tulang` + `pegangan`.
    const T = config.tulang || {};
    const bone = (n, alt) => this.bones[n] || this.bones[alt] || model;
    this.j = {
      handR: bone(T.tanganKanan, 'hand_r'), handL: bone(T.tanganKiri, 'hand_l'),
      footR: bone(T.kakiKanan, 'foot_r'), shinR: bone(T.betisKanan, 'calf_r'), chest: bone(T.dada, 'spine_03'),
      hips: bone(T.panggul, 'pelvis'), uArmL: bone(T.lenganAtasKiri, 'upperarm_l'), uArmR: bone(T.lenganAtasKanan, 'upperarm_r'),
    };
    this.headAnchor = bone(T.kepala, 'Head');
    // Ukuran tangan model dasar (pergelangan → buku jari tengah) dibanding tangan wanita (8,67 cm): skala balutan Tangan Kosong.
    const mid = this.bones.middle_01_r;
    this.ukuranTangan = mid ? THREE.MathUtils.clamp(mid.position.length() / 0.0867, 0.7, 1.6) : 1;
    this._mountWeapon();
    // Jejak tendangan mengikuti ujung kaki kanan & betis (menimpa titik placeholder).
    this.footTip = bone(T.ujungKakiKanan, 'ball_leaf_r');
    this.footBase = bone(T.betisKanan, 'calf_r');
    this.throwHand = bone(cfg.lemparDari || T.tanganKiri, 'hand_l');

    const blob = new THREE.Mesh(new THREE.CircleGeometry(blobRadius(def), 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.renderOrder = 1;
    this.blob = blob; this.root.add(blob);

    this._saved = []; // nilai tulang sebelum penyesuaian pasca-mixer (dipulihkan sebelum mixer berikutnya)
    this.stanceW = 1; // bobot kuda-kuda (0–1), mengikuti keadaan petarung
    this.hitAlt = 0;
    this._loadCalibration();
  }

  /** Senjata di tulang tangan dari akhiran `tulang` (hand_r / hand_l), soket `pegangan` (ruang lokal tulang). */
  _mountWeapon() {
    const w = this.weapon;
    if (!w.model) { mountFists(this, this.j.handR, this.j.handL, [0, 0.13, 0]); return; } // makhluk: kepalan, tanpa senjata
    const b = this.bones[w.tulang] || (/_l$/.test(w.tulang || '') ? this.j.handL : this.j.handR);
    const kiri = w.kiri ? { parent: this.bones[w.kiri.tulang] || this.j.handL, socket: w.kiri.pegangan } : null;
    mountWeapon(this, b, w.pegangan, kiri);
  }

  /**
   * Kalibrasi per karakter + senjata: tinggi panggul (proporsi badan ≠ rig animasi) & kapsul hitbox dari tulang.
   * Setelahnya klip diam dimulai dari awal.
   */
  _loadCalibration() {
    const w = this.weapon;
    this.moves = movesFor(this.def, w.id);
    const key = `${this.def.id}|${w.id}|${w.jangkauan}|${w.kecepatan}`;
    let cal = calibCache.get(key);
    if (!cal) {
      // Kalibrasi di titik asal menghadap +Z (rig mungkin sudah berada di arena saat senjata diganti).
      const r = this.root, pos = r.position.clone(), q = r.quaternion.clone();
      r.position.set(0, 0, 0); r.quaternion.identity();
      cal = this._calibrate();
      r.position.copy(pos); r.quaternion.copy(q); r.updateMatrixWorld(true);
      calibCache.set(key, cal);
    }
    this.pelvisScale = cal.pelvisScale;
    this.hitboxTable = cal.hitbox;
    this.mixer.stopAllAction();
    this.act = null; this.key = null; this.spec = null;
    this.entT = 0; this.subT = 0; this.lastFrame = -1; this.lastState = null;
    this._setEntry('diam', this._spec('diam'), 0);
    this.mixer.update(0);
  }

  /** Ganti senjata (layar/Panel Setel): model lama dilepas, klip kelas & kalibrasi hitbox diperbarui. Makhluk: tidak berlaku. */
  setWeapon(weapon, variant = this.weaponVariant) {
    if (this.def.alami) return;
    this._restore();
    unmountWeapon(this);
    this.weapon = weapon;
    this.weaponVariant = variant;
    this.classKlip = config.kelasSenjata?.[weapon.kelas]?.klip || {};
    this._mountWeapon();
    this._loadCalibration();
  }

  /** Pulihkan nilai tulang sebelum penyesuaian pasca-mixer (urutan terbalik: nilai yang disimpan dua kali kembali ke asal). */
  _restore() {
    for (let i = this._saved.length - 1; i >= 0; i--) this._saved[i][0].copy(this._saved[i][1]);
    this._saved.length = 0;
  }

  // ---------- material: toon + garis tepi, warna dari palet per wilayah tubuh (characters.json → warnaBadan) ----------
  _materials(model) {
    const W = config.wilayah || [];
    const N = 16, data = new Uint8Array(N * 4);
    W.forEach((name, i) => {
      const s = paletteColor(this.palette, this.def.look.warnaBadan?.[name] || 'kulit', 'kulit');
      data.set([(s >> 16) & 255, (s >> 8) & 255, s & 255, 255], i * 4);
    });
    const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.paletteTexture = tex;
    const palMat = makeToon({ map: tex, fog: false }, { rim: true });
    this.materials.push(palMat);
    const meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const src = o.material;
      const name = (src?.name || '').toLowerCase();
      if (name === 'palet') o.material = palMat;
      else {
        const m = makeToon({ color: src.color ? src.color.getHex() : 0xffffff, map: src.map || null, fog: false }, { rim: true });
        this.materials.push(m); o.material = m;
      }
      o.frustumCulled = false;
      if (name === 'mata' || /brow/i.test(o.name)) continue; // mata & alis tipis: tanpa garis tepi
      const g = smoothNormalGeometry(o.geometry);
      let ol;
      if (o.isSkinnedMesh) { ol = new THREE.SkinnedMesh(g, outlineMat(1, false)); ol.bind(o.skeleton, o.bindMatrix); }
      else ol = new THREE.Mesh(g, outlineMat(1, false));
      ol.frustumCulled = false;
      ol.raycast = () => {};
      o.add(ol);
    }
  }

  mat(color, opts = {}) {
    const m = makeToon({ color, fog: false, ...opts }, { rim: true });
    this.materials.push(m); return m;
  }

  part(geo, color, parent, pos = [0, 0, 0], rot = [0, 0, 0], outline = 1) {
    const mesh = new THREE.Mesh(geo, this.mat(color));
    mesh.position.set(...pos); mesh.rotation.set(...rot);
    if (outline) mesh.add(new THREE.Mesh(smoothNormalGeometry(geo), outlineMat(outline, false)));
    parent.add(mesh); return mesh;
  }

  flash(s = 1) { this.flashT = Math.max(this.flashT, s); }

  // ---------- pemilihan klip ----------
  /** Klip dari kelas senjata lebih dulu (sikap, tangkis, serangan ringan & berat), lalu dari karakter. */
  _spec(key, moveId, ultPose) {
    const K = this.cfg.klip || {}, C = this.classKlip || {}, U = config.klipUmum || {};
    if (key === 'serangan') {
      const s = C.serangan?.[moveId] ?? K.serangan?.[moveId];
      // Pamungkas dan serangan dua bagian (ancang + pukul, mis. Tapak Dorong): bagian dipilih menurut pose.
      // Cengkeraman (makhluk besar): bagian `banting` = mengangkat lawan, membanting, lalu pulih.
      const pick = s && (moveId === 'ultimate' || (s.ancang && s.pukul))
        ? (ultPose === 'strike' ? s.pukul : ultPose === 'penutup' ? s.penutup || s.pukul : s[ultPose] || s.ancang) || s.pukul : s;
      const n = norm(pick);
      return n && clipLib.has(n.klip) ? n : this._spec('diam');
    }
    for (let k = key, guard = 0; k && guard < 6; k = FALLBACK[k], guard++) {
      let spec = C[k] ?? K[k] ?? U[k];
      if (Array.isArray(spec)) spec = spec[this.hitAlt % spec.length];
      const n = norm(spec);
      if (n && clipLib.has(n.klip)) return { ...n, _key: k };
    }
    return norm(C.diam ?? K.diam);
  }

  _setEntry(key, spec, fade) {
    const clip = getClip(spec);
    if (!clip) return;
    const act = this.mixer.clipAction(clip);
    this.key = key; this.spec = spec; this.entT = 0;
    if (act === this.act) return; // klip yang sama: lanjut tanpa lompatan (mis. terlempar → rebah)
    act.reset();
    act.setEffectiveTimeScale(1); act.setEffectiveWeight(1);
    const loop = spec.ulang ?? LOOP_KEYS.has(spec._key || key);
    act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    act.clampWhenFinished = true;
    act.time = spec.mulai ?? 0;
    act.play();
    if (this.act && fade > 0) act.crossFadeFrom(this.act, fade, false);
    else if (this.act) this.act.stop();
    this.act = act;
  }

  _fadeFor(key) {
    const T = config.transisi || {};
    if (key.startsWith('serangan')) return T.serangan ?? 0.06;
    return T[FADE_GROUP[key]] ?? T.bawaan ?? 0.14;
  }

  _entryKey(f) {
    if (f.state === 'attack') {
      // Serangan dua bagian: segmen `ancang` selama ancang-ancang, segmen `pukul` mulai `ganti` frame sebelum
      // frame aktif (perpindahan klip yang cepat = hentakan, mis. dua telapak didorong ke depan).
      const s = this.classKlip.serangan?.[f.moveId] ?? this.cfg.klip?.serangan?.[f.moveId];
      if (s?.banting && (f.grab || f.sudahBanting)) return [`serangan:${f.moveId}:banting`, this._spec('serangan', f.moveId, 'banting')];
      if (s?.mendarat && f.luncur?.mendarat >= 0) return [`serangan:${f.moveId}:mendarat`, this._spec('serangan', f.moveId, 'mendarat')]; // Terkaman sudah menapak
      if (s?.ancang && s?.pukul && f.ph) {
        const anc = f.stateFrame < f.ph.st - (s.ganti ?? 3);
        return [`serangan:${f.moveId}:${anc ? 'ancang' : 'pukul'}`, this._spec('serangan', f.moveId, anc ? 'windup' : 'strike')];
      }
      return [`serangan:${f.moveId}`, this._spec('serangan', f.moveId)];
    }
    if (f.state === 'ultimate') {
      const k = f.ultPose === 'strike' ? 'pukul' : f.ultPose === 'windup' || !f.ultPose ? 'ancang' : f.ultPose; // penutup atau bagian lain
      return [`serangan:ultimate:${k}`, this._spec('serangan', 'ultimate', f.ultPose)];
    }
    const key = f.state === 'held' && f.heldLilit ? 'terlilit' : STATE_KEY[f.state] || 'diam';
    return [key, null];
  }

  /** Lama keadaan (frame) untuk segmen 'pas'. */
  _stateFrames(f) {
    switch (f.state) {
      case 'landing': return common.landingLag * (f.pulih ?? 1);
      case 'getup': return f.bangunFrame ?? feel.terlempar.bangunFrame;
      case 'knockdown': return f.rebahFrame ?? feel.terlempar.rebahFrame;
      default: return f.stateFrame + Math.max(1, f.stun || 0);
    }
  }

  updateFromFighter(dt, f) {
    this.time += dt;
    // Keadaan baru (atau keadaan sama yang dimulai ulang, mis. terkena lagi saat terhuyung) → klip baru.
    const restarted = f.state === this.lastState && f.stateFrame < this.lastFrame;
    const [key, attackSpec] = this._entryKey(f);
    if (key !== this.key || restarted) {
      if (restarted || (key === 'kena' && this.key !== 'kena')) this.hitAlt++;
      const spec = attackSpec || this._spec(key);
      const sameClip = this.act && getClip(spec) === this.act.getClip();
      if (restarted && sameClip && !key.startsWith('serangan')) this.act.time = spec.mulai ?? 0;
      this._setEntry(key, spec, this._fadeFor(key));
    }
    if (f.stateFrame !== this.lastFrame || f.state !== this.lastState) this.subT = 0; else this.subT += dt;
    this.lastFrame = f.stateFrame; this.lastState = f.state;
    this.entT += dt;

    const act = this.act, spec = this.spec;
    if (act) {
      const dur = act.getClip().duration;
      const fr = f.stateFrame + Math.min(0.999, this.subT * 60);
      if (f.state === 'attack' && f.ph && spec.angkat != null) {
        act.paused = true;
        act.time = Math.min(dur, this._waktuBanting(spec, f, fr));
      } else if ((f.state === 'attack') && f.ph && spec.dampak != null) {
        act.paused = true;
        act.time = Math.min(dur, attackTime(spec, f.ph, fr, f.holdFrames, dur));
      } else if (spec.pas) {
        act.paused = true;
        const total = Math.max(1, this._stateFrames(f));
        act.time = lerp(spec.mulai ?? 0, Math.min(spec.akhir ?? dur, dur), clamp01(fr / total));
      } else if (spec.akhir != null || (spec.mulai && !LOOP_KEYS.has(spec._key || this.key))) {
        act.paused = true;
        act.time = Math.min(Math.min(spec.akhir ?? dur, dur), (spec.mulai ?? 0) + this.entT * (spec.laju ?? 1));
      } else {
        act.paused = false;
        let ts = 1;
        if (spec.kecepatanAsli) {
          const sp = f.speedXZ || 0;
          ts = f.state === 'run' ? THREE.MathUtils.clamp(sp / spec.kecepatanAsli, 0.6, 1.6) : THREE.MathUtils.clamp(sp / spec.kecepatanAsli, 0.5, 2.4);
          if (f.state === 'walk' && f.localMove && f.localMove.y < -0.25) ts = -ts; // mundur: langkah diputar balik
        }
        act.setEffectiveTimeScale(ts);
      }
    }
    // Ayunan Putar (senjata ber-`putaran`, mis. rantai berbandul): seluruh badan berputar 360° di sumbu tegak.
    const spin = spinAngle(f, f.stateFrame + Math.min(0.999, this.subT * 60));
    if (spin !== this.body.rotation.y) { this.body.rotation.y = spin; this.root.updateMatrixWorld(true); }
    // Salto lompatan kedua (ilmu peringan tubuh) & telentang saat dicengkeram: seluruh badan berputar di sekitar panggul.
    const { sudut, turun } = putarBadan(f, Math.min(0.999, this.subT * 60));
    if (sudut !== this.body.rotation.x || turun !== this._turun) {
      const h = SALTO_PUSAT * (this.def.look?.skala?.tinggi ?? 1);
      this._turun = turun;
      this.body.rotation.x = sudut;
      this.body.position.set(0, h * (1 - Math.cos(sudut)) - turun, -h * Math.sin(sudut));
      this.root.updateMatrixWorld(true);
    }
    // Mixer hanya menulis nilai yang berubah; pulihkan dulu penyesuaian frame lalu agar tidak menumpuk.
    this._restore();
    this.mixer.update(dt);
    this.stanceW = easeTo(this.stanceW, stanceTarget(f), dt);
    // Letak tangan tetap (`raih.tetap`: tangkis & menang raksasa, sikap & langkah kera) menyatu dengan klip secara halus.
    const T = spec?.raih?.tetap ? spec.raih : null;
    if (T) this._letakTangan(T, dt);
    if (this.raihT) {
      this.raihT.w = easeTo(this.raihT.w, T ? 1 : 0, dt, f.state === 'attack' ? 30 : 14);
      if (!T && this.raihT.w < 0.02) this.raihT = null;
    }
    this._post(spec, f);
    // Senjata lentur (rantai): menjuntai, lurus saat menyerang, berputar saat Pamungkas.
    this.weaponGroup?.userData.flex?.update(dt, flexState(f));

    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 6);
      const v = this.flashT * 0.85;
      for (const m of this.materials) m.emissive.setRGB(v, v, v);
    }
    this.blob.position.y = (0.02 - this.root.position.y) / this.root.scale.y;
    const h = Math.max(0, this.root.position.y), s = 1 / (1 + h * 0.6);
    this.blob.scale.set(s, s, s);
  }

  /**
   * Setelah mixer — rotasi tulang oleh kode untuk gerak yang tidak ada klipnya: skala panggul per badan,
   * kaki tendang (`tendang`), dan arah bilah (`arahBilah`, mis. klip pukulan dipakai sebagai tusukan keris).
   */
  _post(spec, f, progress) {
    const pelvis = this.bones.pelvis;
    if (pelvis && this.pelvisScale !== 1) {
      this._saved.push([pelvis.position, pelvis.position.clone()]);
      pelvis.position.multiplyScalar(this.pelvisScale);
    }
    this._stance(this.stanceW);
    if (f?.state === 'held' && f.heldLilit) this._meronta(f);
    if (spec?.tendang) {
      const w = progress ?? attackWeight(f, 2); // kaki baru dilecut menjelang dampak
      if (w > 0.001) {
        for (const b of [this.bones.thigh_r, this.bones.calf_r]) if (b) this._saved.push([b.quaternion, b.quaternion.clone()]);
        this._kick(spec.tendang, w);
      }
    }
    if (f?.grab) this._pegang(f.grab.opp);
    else if (this.raihT && progress == null) this._raih(this.raihT.R, this.raihT.w);
    else if (spec?.raih) {
      const { w, s } = progress != null ? { w: progress, s: 1 } : raihWeight(f, spec.raih, Math.min(0.999, this.subT * 60));
      if (w > 0.001) this._raih(spec.raih, w, s);
    }
    if (f && this.ekstra) this.ekstra(f, spec);
    const hand = this.weaponGroup?.parent;
    if (spec?.mulut && hand) {
      const w = progress ?? attackWeight(f, 1);
      if (w > 0.001) this._mouth(spec, w);
    } else if (spec?.arahBilah && hand) {
      const w = progress ?? attackWeight(f, 1);
      if (w > 0.001) {
        this._saved.push([hand.quaternion, hand.quaternion.clone()]);
        this._aim(hand, spec.arahBilah, w);
      }
    }
  }

  /**
   * Terlilit (Lilitan Naga): badan menggeliat ke kiri-kanan dan melenting ke belakang setiap diremas (heldTilt); lengan
   * terjepit di sisi badan lewat `raih.tetap` pada klip `terlilit`.
   */
  _meronta(f) {
    const w = Math.min(1, f.stateFrame / 10), g = Math.sin(this.time * 15) * 0.12 * w, k = f.heldTilt * 1.6;
    this.model.getWorldQuaternion(_q3);
    const x = _k[1].set(1, 0, 0).applyQuaternion(_q3).clone(), z = _k[1].set(0, 0, 1).applyQuaternion(_q3).clone();
    for (const [n, a, b] of [['spine_01', -0.5 * k, g * 0.6], ['spine_02', -0.6 * k, g], ['neck_01', -0.7 * k, -g * 1.2], ['Head', -0.9 * k, -g]]) {
      const B = this.bones[n];
      if (!B) continue;
      this._saved.push([B.quaternion, B.quaternion.clone()]);
      this._rotWorld(B, x, a); this._rotWorld(B, z, b);
    }
  }

  /**
   * Letak tangan `raih.tetap` yang dituju, dikejar halus bila keadaan berganti. `langkah` { maju, angkat, fase, beda } =
   * buku jari menapak bergantian seirama klip jalan/lari: terangkat saat diayun ke depan, menapak saat ditarik ke belakang.
   */
  _letakTangan(T, dt) {
    const q = this.raihT || (this.raihT = { w: 0, R: {} }), G = T.langkah, k = q.w > 0.05 ? 1 - Math.exp(-dt * 26) : 1;
    const fase = G && this.act ? this.act.time / this.act.getClip().duration * Math.PI * 2 + (G.fase ?? 0) : 0;
    for (const [sisi, geser] of [['kanan', 0], ['kiri', G?.beda ?? Math.PI]]) {
      const p = T[sisi];
      if (!p) { q.R[sisi] = null; continue; }
      const mau = G ? [p[0], p[1] + G.angkat * Math.max(0, -Math.sin(fase + geser)), p[2] + G.maju * Math.cos(fase + geser)] : p;
      q.R[sisi] = q.R[sisi] ? q.R[sisi].map((v, i) => lerp(v, mau[i], k)) : [...mau];
    }
    q.R.condong = lerp(q.R.condong ?? 0, T.condong ?? 0, k);
  }

  /** Waktu klip bagian `banting`: angkat (mulai → angkat), ditahan, dibanting (→ jatuh), lalu pulih (→ akhir). */
  _waktuBanting(spec, f, fr) {
    const mulai = spec.mulai ?? 0, jatuh = spec.jatuh ?? spec.angkat, akhir = spec.akhir ?? jatuh, S = f.grab;
    if (S) return S.fase === 'angkat' ? lerp(mulai, spec.angkat, S.p) : S.fase === 'tahan' ? spec.angkat : lerp(spec.angkat, jatuh, S.p);
    const { st, ac, rc } = f.ph;
    return lerp(jatuh, akhir, clamp01((fr - st - ac - rc * 0.25) / Math.max(1, rc * 0.75)));
  }

  /** Kedua tangan memegang badan lawan yang dicengkeram (IK dua tulang). */
  _pegang(o) {
    if (!o) return;
    const pusat = SALTO_PUSAT * (o.def.look?.skala?.tinggi ?? 1), y = o.pos.y + (o.def.tinggiPusat ?? pusat) - (o.heldTurun || 0);
    this.model.getWorldQuaternion(_q3);
    for (const s of ['r', 'l']) {
      for (const n of ['upperarm_', 'lowerarm_']) if (this.bones[n + s]) this._saved.push([this.bones[n + s].quaternion, this.bones[n + s].quaternion.clone()]);
      const T = _k[0].set(s === 'r' ? -0.2 : 0.2, -0.1, -0.12).applyQuaternion(_q3);
      T.x += o.pos.x; T.y += y; T.z += o.pos.z;
      this._reach('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s, T, 1);
    }
  }

  /**
   * Pukulan yang diarahkan kode (`raih`: { kanan, kiri, condong }): pergelangan tangan dibawa ke titik [kanan, atas, depan]
   * (meter dari kaki, ruang petarung) lewat IK dua tulang, badan condong tambahan `condong` rad dari spine_01 & spine_02 —
   * dipakai makhluk besar yang harus menunduk untuk memukul lawan yang jauh lebih pendek. `raih.ancang` = letak tangan &
   * condong saat ancang-ancang; s = 0–1 perpindahan ancang → pukul (melengkung lewat titik `raih.lewat` bila ada).
   * `raih.tetap: true` = letak tangan ditahan selama keadaan itu (tangkis, menang), bukan mengikuti fase serangan.
   */
  _raih(R, w, s = 1) {
    const B = this.bones, A = s < 1 ? R.ancang : null;
    const condong = A ? lerp(A.condong ?? 0, R.condong ?? 0, s) : R.condong ?? 0;
    this.model.getWorldQuaternion(_q3);
    if (condong) {
      const ax = _k[1].set(1, 0, 0).applyQuaternion(_q3);
      for (const [n, k] of [['spine_01', 0.55], ['spine_02', 0.45], ['neck_01', -0.6]]) {
        if (!B[n]) continue;
        this._saved.push([B[n].quaternion, B[n].quaternion.clone()]);
        this._rotWorld(B[n], ax, condong * k * w);
      }
      this.model.getWorldQuaternion(_q3);
    }
    this.root.getWorldPosition(_k[2]);
    for (const [x, sisi] of [['r', 'kanan'], ['l', 'kiri']]) {
      const p = R[sisi], a = A?.[sisi], v = R.lewat?.[sisi];
      if (!p) continue;
      for (const n of ['upperarm_', 'lowerarm_']) if (B[n + x]) this._saved.push([B[n + x].quaternion, B[n + x].quaternion.clone()]);
      const g = (i) => (a ? (v ? (1 - s) * (1 - s) * a[i] + 2 * s * (1 - s) * v[i] + s * s * p[i] : lerp(a[i], p[i], s)) : p[i]);
      const T = _k[0].set(-g(0), g(1), g(2)).multiplyScalar(this.root.scale.y).applyQuaternion(_q3).add(_k[2]);
      this._reach('upperarm_' + x, 'lowerarm_' + x, 'hand_' + x, T, w);
    }
  }

  /**
   * Kuda-kuda karakter (characters.json → kudaKuda) di atas klip, bobot w: panggul diturunkan `rendah` m, kaki
   * dilebarkan `lebar` m (IK dua tulang paha–betis; telapak tetap di tempat & arahnya), badan condong `condong` rad
   * dari spine_01, punggung bungkuk `bungkuk` rad (spine_02/03); leher & kepala diputar balik agar tetap menatap lawan,
   * ditambah `kepala` rad (negatif = menengadah; mis. klip diam yang sudah menunduk).
   */
  _stance(w) {
    const st = this.def.stance, B = this.bones;
    if (!st || !(w > 0.001) || !B.pelvis) return;
    const K = this.root.scale.y; // badan yang sedang mengecil atau membesar (Tumbuh Sekejap)
    const rendah = (st.rendah ?? 0) * w * K, lebar = (st.lebar ?? 0) * w * K, condong = (st.condong ?? 0) * w, bungkuk = (st.bungkuk ?? 0) * w, kepala = (st.kepala ?? 0) * w;
    if (!rendah && !lebar && !condong && !bungkuk && !kepala) return;
    const S = this._st || (this._st = {
      p: [new THREE.Vector3(), new THREE.Vector3()], q: [new THREE.Quaternion(), new THREE.Quaternion()],
      ax: new THREE.Vector3(), fwd: new THREE.Vector3(), d: new THREE.Vector3(), s: new THREE.Vector3(),
    });
    const save = (o) => this._saved.push([o, o.clone()]);
    this.model.updateMatrixWorld(true);
    this.model.getWorldQuaternion(_q3);
    const ax = S.ax.set(1, 0, 0).applyQuaternion(_q3); // sumbu kiri model: putaran positif = condong ke depan
    const fwd = S.fwd.set(0, 0, 1).applyQuaternion(_q3);
    const sides = ['l', 'r'];
    const legs = (rendah || lebar) && sides.every((s) => B['thigh_' + s] && B['calf_' + s] && B['foot_' + s]);
    if (legs) sides.forEach((s, i) => { B['foot_' + s].getWorldPosition(S.p[i]); B['foot_' + s].getWorldQuaternion(S.q[i]); });
    if (rendah) {
      save(B.pelvis.position);
      const par = B.pelvis.parent;
      par.getWorldQuaternion(_q).invert();
      par.getWorldScale(S.s);
      B.pelvis.position.add(S.d.set(0, -rendah, 0).applyQuaternion(_q).divide(S.s));
      B.pelvis.updateMatrixWorld(true);
    }
    const turn = (n, a) => { const b = B[n]; if (!b || !a) return; save(b.quaternion); this._rotWorld(b, ax, a); };
    turn('spine_01', condong);
    turn('spine_02', bungkuk * 0.55); turn('spine_03', bungkuk * 0.45);
    turn('neck_01', -(condong + bungkuk) * 0.55 + kepala * 0.5); turn('Head', -(condong + bungkuk) * 0.35 + kepala * 0.5);
    if (legs) {
      sides.forEach((s, i) => {
        for (const n of ['thigh_', 'calf_', 'foot_']) save(B[n + s].quaternion);
        const T = S.p[i].addScaledVector(ax, (i === 0 ? 1 : -1) * lebar / 2);
        this._reach('thigh_' + s, 'calf_' + s, 'foot_' + s, T, 1, fwd);
        const foot = B['foot_' + s];
        foot.parent.getWorldQuaternion(_q).invert();
        foot.quaternion.copy(_q.multiply(S.q[i]));
        foot.updateMatrixWorld(true);
      });
    }
  }

  /** Memutar tulang `a` rad mengelilingi sumbu dunia `axis`. */
  _rotWorld(bone, axis, a) {
    _q2.setFromAxisAngle(axis, a);
    bone.getWorldQuaternion(_q);
    _q2.multiply(_q);
    bone.parent.getWorldQuaternion(_q).invert();
    bone.quaternion.copy(_q.multiply(_q2));
    bone.updateMatrixWorld(true);
  }

  /** Memutar tulang tangan agar bilah (weaponBase → weaponTip) menunjuk ke [kanan, atas, depan] (ruang petarung), bobot w. */
  _aim(hand, d, w) {
    if (!this.weaponTip || !this.weaponBase) return;
    this.model.getWorldQuaternion(_q3);
    _v2.set(-d[0], d[1], d[2]).normalize().applyQuaternion(_q3); // kanan petarung = −X model
    hand.updateWorldMatrix(true, true);
    this.weaponTip.getWorldPosition(_v);
    _v.sub(this.weaponBase.getWorldPosition(_v3)).normalize();
    _q2.setFromUnitVectors(_v, _v2);
    hand.getWorldQuaternion(_q);
    _q2.multiply(_q); // orientasi dunia tangan yang diinginkan
    hand.parent.getWorldQuaternion(_q).invert();
    _q2.premultiply(_q);
    hand.quaternion.slerp(_q2, w);
    hand.updateMatrixWorld(true);
  }

  /**
   * Tangan ke mulut (`mulut`, mis. tiupan sumpit — tidak ada klip yang membawa tangan kanan ke mulut):
   * IK dua tulang kedua lengan di atas klip. Pegangan senjata (tangan kanan) `depan` m di depan mulut dan tabung
   * diarahkan `arahBilah`; tangan kiri `kiri` m lebih jauh di sepanjang tabung. Dua putaran agar genggaman tepat.
   */
  _mouth(spec, w) {
    const head = this.bones.Head, hand = this.weaponGroup?.parent, M = spec.mulut;
    if (!head || !hand) return;
    const d = spec.arahBilah || [0, 0, 1];
    this.model.getWorldQuaternion(_q3);
    const fwd = _k[0].set(0, 0, 1).applyQuaternion(_q3), up = _k[1].set(0, 1, 0);
    const dir = _k[2].set(-d[0], d[1], d[2]).normalize().applyQuaternion(_q3);
    head.updateWorldMatrix(true, false);
    const mouth = head.getWorldPosition(_k[3]).addScaledVector(fwd, M.mulutDepan ?? 0.1).addScaledVector(up, M.mulutAtas ?? 0.035);
    const grip = _k[4].copy(mouth).addScaledVector(dir, M.depan ?? 0.12); // titik genggam yang diinginkan
    for (const b of ['upperarm_r', 'lowerarm_r', 'upperarm_l', 'lowerarm_l']) if (this.bones[b]) this._saved.push([this.bones[b].quaternion, this.bones[b].quaternion.clone()]);
    this._saved.push([hand.quaternion, hand.quaternion.clone()]);
    const target = _k[5].copy(grip);
    for (let pass = 0; pass < 2; pass++) {
      this._reach('upperarm_r', 'lowerarm_r', 'hand_r', target, w);
      this._aim(hand, d, w);
      // geser sasaran pergelangan sebesar selisih titik genggam (soket senjata) dari yang diinginkan
      this.weaponGroup.getWorldPosition(_k[6]);
      _k[7].subVectors(grip, _k[6]);
      target.copy(hand.getWorldPosition(_k[8])).add(_k[7]);
    }
    const left = _k[9].copy(grip).addScaledVector(dir, M.kiri ?? 0.28).addScaledVector(up, -0.05);
    this._reach('upperarm_l', 'lowerarm_l', 'hand_l', left, w);
  }

  /**
   * IK dua tulang: pergelangan (tangan/telapak) ke sasaran T, siku/lutut tetap di sisi semula (kutub dari pose klip;
   * bila tungkai hampir lurus, arah `poleHint` — mis. depan untuk lutut).
   */
  _reach(un, ln, hn, T, w, poleHint) {
    const U = this.bones[un], L = this.bones[ln], H = this.bones[hn];
    if (!U || !L || !H) return;
    U.updateWorldMatrix(true, true);
    const S = U.getWorldPosition(_k[10]), E = L.getWorldPosition(_v), W = H.getWorldPosition(_v2);
    const a = S.distanceTo(E), b = E.distanceTo(W);
    const st = _v3.subVectors(T, S);
    let dist = st.length();
    if (dist < 1e-4 || a < 1e-4 || b < 1e-4) return;
    st.divideScalar(dist);
    dist = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, dist));
    const along = (a * a - b * b + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, a * a - along * along));
    const pole = _k[11].subVectors(E, S);
    pole.addScaledVector(st, -pole.dot(st));
    if (poleHint && pole.lengthSq() < 9e-4) pole.copy(poleHint).addScaledVector(st, -poleHint.dot(st));
    if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).addScaledVector(st, st.y);
    pole.normalize();
    const E2 = pole.multiplyScalar(h).addScaledVector(st, along).add(S); // siku baru (pole dipakai ulang)
    this._turnBone(U, E.sub(S).normalize(), W.copy(E2).sub(S).normalize(), w);
    L.updateWorldMatrix(true, true);
    const E3 = L.getWorldPosition(_v), W3 = H.getWorldPosition(_v2);
    const tgt = S.addScaledVector(st, dist); // sasaran yang terjangkau (S dipakai ulang)
    this._turnBone(L, W3.sub(E3).normalize(), tgt.sub(E3).normalize(), w);
  }

  /** Memutar tulang (ruang dunia) agar arah `from` menjadi `to`, dicampur bobot w. */
  _turnBone(bone, from, to, w) {
    _q2.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(_q);
    _q2.multiply(_q);
    bone.parent.getWorldQuaternion(_q).invert();
    _q2.premultiply(_q);
    bone.quaternion.slerp(_q2, w);
    bone.updateMatrixWorld(true);
  }

  /** Mengangkat paha & betis kanan ke arah [kanan, atas, depan] (ruang petarung), dicampur bobot w. */
  _kick(t, w) {
    const thigh = this.bones.thigh_r, calf = this.bones.calf_r;
    if (!thigh || !calf) return;
    const d = t.arah || [0, 0.4, 1];
    this.model.getWorldQuaternion(_q3);
    _v2.set(-d[0], d[1], d[2]).normalize().applyQuaternion(_q3); // kanan petarung = −X model
    for (const b of [thigh, calf]) {
      b.parent.updateWorldMatrix(true, false);
      b.updateMatrixWorld(true);
      b.getWorldQuaternion(_q);
      _v.copy(Y_AXIS).applyQuaternion(_q); // tulang menunjuk ke +Y lokal
      _q2.setFromUnitVectors(_v, _v2).multiply(_q); // orientasi dunia yang diinginkan
      b.parent.getWorldQuaternion(_q).invert();
      _q2.premultiply(_q);
      b.quaternion.slerp(_q2, w);
      b.updateMatrixWorld(true);
    }
  }

  // ---------- kalibrasi ----------
  _calibrate() {
    const out = { pelvisScale: 1, hitbox: {} };
    const pelvis = this.bones.pelvis;
    const toes = ['ball_l', 'ball_r'].map((n) => this.bones[n]).filter(Boolean);
    const pose = (spec, t, progress, stance = true) => {
      this._restore();
      this.mixer.stopAllAction();
      const a = this.mixer.clipAction(getClip(spec));
      a.reset().play(); a.paused = true; a.time = t;
      this.mixer.update(0);
      if (pelvis) pelvis.position.multiplyScalar(out.pelvisScale);
      this.root.updateMatrixWorld(true);
      if (stance) this._stance(1); // kuda-kuda karakter ikut menentukan letak bilah
      if (spec.tendang) this._kick(spec.tendang, progress ?? 1);
      if (spec.raih) this._raih(spec.raih, progress ?? 1);
      if (spec.arahBilah && this.weaponGroup) this._aim(this.weaponGroup.parent, spec.arahBilah, progress ?? 1);
      this.root.updateMatrixWorld(true);
      // (aksi tidak dihentikan di sini: stop() mengembalikan tulang ke pose ikat sebelum posisinya dibaca)
    };
    // Panggul: ujung kaki menapak (±1,5 cm seperti pose ikat) saat diam.
    const idle = this._spec('diam');
    if (pelvis && toes.length && idle) {
      pose(idle, 0, 1, false);
      const P = pelvis.getWorldPosition(_v).y;
      const toe = Math.min(...toes.map((b) => b.getWorldPosition(_v2).y));
      if (P > 0.3) out.pelvisScale = THREE.MathUtils.clamp((P - toe + 0.015) / P, 0.85, 1.2);
    }
    // Hitbox mengikuti tulang pada frame aktif (awal, tengah, akhir):
    // senjata = kapsul weaponBase → weaponTip (6 angka per baris), digeser utuh agar titik `titikSenjata` (60%)
    // tetap dalam `batasGeser` dari offset data; tendangan = bola di ujung kaki (3 angka).
    const H = config.hitbox || {};
    if (H.dariTulang !== false) {
      const lim = H.batasGeser ?? 0.35, tPt = H.titikSenjata ?? 0.6;
      const local = (p) => [-p.x, p.y, p.z]; // [kanan, atas, depan] — petarung menghadap +Z, kanan = −X
      const r3 = (x) => +x.toFixed(3);
      for (const [id, m] of Object.entries(this.moves)) {
        if (CHARACTER_MOVES.includes(id)) continue; // jurus/jarak jauh/Pamungkas = ilmu: hitbox dari data, bukan bilah
        const spec = this._spec('serangan', id, 'strike'); // serangan dua bagian: klip pukulannya
        if (!m.hitbox || !spec || spec._key || spec.dampak == null || !clipLib.has(spec.klip)) continue;
        const o = m.hitbox.offset;
        if (o[2] < 0.3) continue; // serangan area di sekitar badan (mis. Perisai Cadas) tetap dari data
        const ph = phaseFrames(m), dur = getClip(spec).duration, rows = [];
        const kick = !!(m.tendang || spec.tendang);
        // Pukulan tangan kiri (senjata dua tangan, mis. Tangan Kosong): kapsul dari penanda tangan kiri.
        const kiri = m.tangan === 'kiri' && this.weaponTipL && this.weaponBaseL;
        const tipM = kiri ? this.weaponTipL : this.weaponTip, baseM = kiri ? this.weaponBaseL : this.weaponBase;
        for (const p of [0, 0.5, 1]) {
          const fr = ph.st + p * Math.max(0, ph.ac - 1);
          pose(spec, attackTime(spec, ph, fr, 0, dur), 1);
          if (kick || !tipM || !baseM) {
            const pt = local((kick ? this.footTip : m.tangan === 'kiri' ? this.j.handL : this.j.handR).getWorldPosition(_v));
            rows.push(o.map((x, i) => r3(x + THREE.MathUtils.clamp(pt[i] - x, -lim, lim))));
          } else {
            const A = local(baseM.getWorldPosition(_v)), B = local(tipM.getWorldPosition(_v2));
            const d = A.map((a, i) => { const c = a + (B[i] - a) * tPt; return THREE.MathUtils.clamp(c - o[i], -lim, lim) + o[i] - c; });
            rows.push([...A.map((a, i) => r3(a + d[i])), ...B.map((b, i) => r3(b + d[i]))]);
          }
        }
        out.hitbox[id] = rows;
      }
    }
    this._restore();
    this.mixer.stopAllAction();
    return out;
  }
}

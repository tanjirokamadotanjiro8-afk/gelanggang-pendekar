// Pemuat model: membaca assets/models.config.json, memuat model karakter (assets/characters/*.glb)
// dan pustaka animasi (assets/animations/*.glb) yang memakai rig yang sama (CLAUDE.md §6).
// Bila berkas model/animasi tidak ada atau gagal dimuat, rig placeholder prosedural dipakai.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ProceduralRig } from './rig.js';
import { computePose } from './animator.js';
import { makeToon, smoothNormalGeometry, outlineMat } from '../fx/toon.js';
import { feel, phaseFrames } from '../combat/tuning.js';
import common from '../combat/data/common.json';

const BASE = import.meta.env.BASE_URL;
let config = { characters: {}, sounds: {} };
const gltfCache = new Map();   // id karakter → gltf
const clipLib = new Map();     // nama klip → AnimationClip
const mirrorCache = new Map(); // nama klip → klip cermin
const calibCache = new Map();  // id karakter → { pelvisScale, hitbox }

/** Ringkasan untuk laporan/uji: karakter yang memakai model, klip yang dimuat, klip yang kurang. */
export const modelInfo = { karakter: {}, klip: [], kurang: [] };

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
  for (const [id, c] of Object.entries(config.characters || {})) {
    if (!c || !c.url) continue;
    jobs.push(loader.loadAsync(`${BASE}${c.url}`).then((g) => gltfCache.set(id, g)).catch((e) => {
      console.warn(`[model] Gagal memuat ${c.url} untuk ${id}; memakai placeholder.`, e);
    }));
  }
  await Promise.all(jobs);
  modelInfo.klip = [...clipLib.keys()].sort();
  const kurang = new Set();
  for (const [id, c] of Object.entries(config.characters || {})) {
    for (const n of clipNames(c.klip)) if (!clipLib.has(n)) kurang.add(n);
    modelInfo.karakter[id] = usable(id) ? 'model' : 'placeholder';
  }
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

/** Model dipakai hanya bila berkasnya termuat dan klip 'diam' tersedia. */
function usable(id) {
  const c = config.characters?.[id];
  if (!c || !gltfCache.has(id)) return false;
  const idle = norm(c.klip?.diam);
  return !!(idle && clipLib.has(idle.klip));
}

/** Membuat rig untuk karakter: model GLTF bila tersedia, jika tidak placeholder. */
export function createRig(def, palette) {
  if (usable(def.id)) {
    try { return new GltfRig(def, palette, gltfCache.get(def.id), config.characters[def.id]); } catch (e) {
      console.warn(`[model] Rig model ${def.id} gagal dibuat; memakai placeholder.`, e);
      modelInfo.karakter[def.id] = 'placeholder';
    }
  }
  return new PlaceholderRig(def, palette);
}

class PlaceholderRig extends ProceduralRig {
  updateFromFighter(dt, f) {
    const { pose, sharp } = computePose(f, this.def, this.time);
    this.update(dt, pose, sharp);
    // Kuncir rambut Sekar bergoyang (pegas sederhana).
    if (this.tail) {
      const sway = Math.sin(this.time * 6) * 0.12 + (f.speedXZ || 0) * 0.06;
      this.tail.forEach((seg, i) => { seg.rotation.x = 0.25 + sway * (i + 1) * 0.5; });
    }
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
  knockdown: 'rebah', ko: 'rebah', getup: 'bangun', victory: 'menang', defeat: 'kalah',
};
const FALLBACK = {
  jalan: 'diam', lari: 'jalan', lompat: 'diam', mendarat: 'diam', tangkis: 'diam', tangkisKena: 'tangkis', kena: 'diam',
  terpental: 'kena', dipatahkan: 'terpental', terlempar: 'terpental', rebah: 'terlempar', bangun: 'diam', menang: 'diam', kalah: 'diam',
};
const LOOP_KEYS = new Set(['diam', 'jalan', 'lari', 'lompat', 'menang']);
const FADE_GROUP = {
  kena: 'kena', terpental: 'kena', dipatahkan: 'kena', tangkisKena: 'kena', tangkis: 'tangkis', lompat: 'lompat', mendarat: 'mendarat',
  terlempar: 'terlempar', rebah: 'rebah', bangun: 'bangun', menang: 'menang', kalah: 'kalah',
};

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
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
  constructor(def, palette, gltf, cfg) {
    this.def = def; this.palette = palette; this.cfg = cfg;
    this.isModel = true;
    this.materials = [];
    this.flashT = 0; this.time = 0;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const model = skeletonClone(gltf.scene);
    model.scale.setScalar(cfg.scale ?? 1);
    this.body.add(model);
    this.model = model;
    this.bones = {};
    model.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this._materials(model);
    this.mixer = new THREE.AnimationMixer(model);
    this.root.updateMatrixWorld(true); // pose ikat: dasar untuk soket & hiasan

    // Soket senjata pada tulang tangan; senjata dibangun oleh kode karakter (raka.js / sekar.js).
    const T = config.tulang || {};
    const bone = (n, alt) => this.bones[n] || this.bones[alt] || model;
    const socket = (s) => {
      const b = bone(s?.tulang);
      const o = new THREE.Object3D();
      if (s?.posisi) o.position.set(...s.posisi);
      if (s?.rotasi) o.rotation.set(...s.rotasi);
      b.add(o); return o;
    };
    const w = cfg.senjata || {};
    const wb = w.tulang || T.tanganKanan || 'hand_r';
    const rightHand = wb === (T.tanganKanan || 'hand_r');
    this.j = {
      handR: rightHand ? socket(w) : bone(T.tanganKanan, 'hand_r'),
      handL: rightHand ? bone(T.tanganKiri, 'hand_l') : socket(w),
      footR: bone(T.kakiKanan, 'foot_r'), shinR: bone(T.betisKanan, 'calf_r'), chest: bone(T.dada, 'spine_03'),
      hips: bone(T.panggul, 'pelvis'), uArmL: bone(T.lenganAtasKiri, 'upperarm_l'), uArmR: bone(T.lenganAtasKanan, 'upperarm_r'),
    };
    this.headAnchor = bone(T.kepala, 'Head');
    if (def.buildWeapon) def.buildWeapon(this, palette);
    // Jejak tendangan mengikuti ujung kaki kanan & betis (menimpa titik placeholder).
    this.footTip = bone(T.ujungKakiKanan, 'ball_leaf_r');
    this.footBase = bone(T.betisKanan, 'calf_r');
    this.throwHand = bone(cfg.lemparDari || T.tanganKiri, 'hand_l');
    this._decorations(cfg.hiasan || [], palette);

    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.renderOrder = 1;
    this.blob = blob; this.root.add(blob);

    // Kalibrasi sekali per karakter: tinggi panggul (proporsi badan ≠ rig animasi) & hitbox dari tulang.
    let cal = calibCache.get(def.id);
    if (!cal) { cal = this._calibrate(); calibCache.set(def.id, cal); }
    this.pelvisScale = cal.pelvisScale;
    this.hitboxTable = cal.hitbox;

    this.act = null; this.key = null; this.spec = null;
    this.entT = 0; this.subT = 0; this.lastFrame = -1; this.lastState = null; this.hitAlt = 0;
    this._saved = []; // nilai tulang sebelum penyesuaian pasca-mixer (dipulihkan sebelum mixer berikutnya)
    this._setEntry('diam', this._spec('diam'), 0);
    this.mixer.update(0);
  }

  // ---------- material: toon + garis tepi, warna dari palet per wilayah tubuh ----------
  _materials(model) {
    const W = config.wilayah || [];
    const N = 16, data = new Uint8Array(N * 4);
    W.forEach((name, i) => {
      const slot = this.cfg.warna?.[name] || 'skin';
      const s = this.palette[slot] ?? this.palette.skin;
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

  /** Hiasan buatan kode, dipasang pada pose ikat: posisi dunia → ruang lokal tulang. */
  _decorations(list, P) {
    const geo = {
      bola: (s) => new THREE.SphereGeometry(s, 12, 10),
      oktahedron: (s) => new THREE.OctahedronGeometry(s),
      dodekahedron: (s) => new THREE.DodecahedronGeometry(s),
      kubah: (s) => new THREE.SphereGeometry(s, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    };
    for (const h of list) {
      const b = this.bones[h.tulang];
      if (!b || !geo[h.bentuk]) continue;
      const mesh = this.part(geo[h.bentuk](h.ukuran ?? 0.05), P[h.warna] ?? P.accent, b, [0, 0, 0], [0, 0, 0], 0.6);
      b.worldToLocal(mesh.position.set(...h.posisi));
      mesh.quaternion.copy(b.getWorldQuaternion(_q).invert()); // tegak menurut dunia pada pose ikat
    }
  }

  flash(s = 1) { this.flashT = Math.max(this.flashT, s); }

  // ---------- pemilihan klip ----------
  _spec(key, moveId, ultPose) {
    const K = this.cfg.klip || {};
    if (key === 'serangan') {
      const s = K.serangan?.[moveId];
      const pick = moveId === 'ultimate' && s ? (ultPose === 'strike' ? s.pukul : s.ancang) || s.pukul : s;
      const n = norm(pick);
      return n && clipLib.has(n.klip) ? n : this._spec('diam');
    }
    for (let k = key, guard = 0; k && guard < 6; k = FALLBACK[k], guard++) {
      let spec = K[k];
      if (Array.isArray(spec)) spec = spec[this.hitAlt % spec.length];
      const n = norm(spec);
      if (n && clipLib.has(n.klip)) return { ...n, _key: k };
    }
    return norm(K.diam);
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
    if (f.state === 'attack') return [`serangan:${f.moveId}`, this._spec('serangan', f.moveId)];
    if (f.state === 'ultimate') return [`serangan:ultimate:${f.ultPose === 'strike' ? 'pukul' : 'ancang'}`, this._spec('serangan', 'ultimate', f.ultPose)];
    const key = STATE_KEY[f.state] || 'diam';
    return [key, null];
  }

  /** Lama keadaan (frame) untuk segmen 'pas'. */
  _stateFrames(f) {
    switch (f.state) {
      case 'landing': return common.landingLag;
      case 'getup': return feel.terlempar.bangunFrame;
      case 'knockdown': return feel.terlempar.rebahFrame;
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
      if ((f.state === 'attack') && f.ph && spec.dampak != null) {
        act.paused = true;
        act.time = Math.min(dur, attackTime(spec, f.ph, fr, f.holdFrames, dur));
      } else if (spec.pas) {
        act.paused = true;
        const total = Math.max(1, this._stateFrames(f));
        act.time = lerp(spec.mulai ?? 0, Math.min(spec.akhir ?? dur, dur), clamp01(fr / total));
      } else if (spec.akhir != null || (spec.mulai && !LOOP_KEYS.has(spec._key || this.key))) {
        act.paused = true;
        act.time = Math.min(Math.min(spec.akhir ?? dur, dur), (spec.mulai ?? 0) + this.entT);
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
    // Mixer hanya menulis nilai yang berubah; pulihkan dulu penyesuaian frame lalu agar tidak menumpuk.
    for (const [target, value] of this._saved) target.copy(value);
    this._saved.length = 0;
    this.mixer.update(dt);
    this._post(spec, f);

    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 6);
      const v = this.flashT * 0.85;
      for (const m of this.materials) m.emissive.setRGB(v, v, v);
    }
    this.blob.position.y = 0.02 - this.root.position.y;
    const h = Math.max(0, this.root.position.y), s = 1 / (1 + h * 0.6);
    this.blob.scale.set(s, s, s);
  }

  /** Setelah mixer: skala panggul per badan + kaki tendang (tidak ada klip tendangan). */
  _post(spec, f, progress) {
    const pelvis = this.bones.pelvis;
    if (pelvis && this.pelvisScale !== 1) {
      this._saved.push([pelvis.position, pelvis.position.clone()]);
      pelvis.position.multiplyScalar(this.pelvisScale);
    }
    if (spec?.tendang) {
      let w = 0;
      if (progress != null) w = progress;
      else if (f && f.state === 'attack' && f.ph) {
        const { st, ac, rc } = f.ph, fr = f.stateFrame;
        w = fr < st ? Math.pow((fr + 1) / st, 2) : fr < st + ac ? 1 : 1 - clamp01((fr - st - ac) / Math.max(1, rc * 0.7)); // kaki baru dilecut menjelang dampak
      }
      if (w > 0.001) {
        for (const b of [this.bones.thigh_r, this.bones.calf_r]) if (b) this._saved.push([b.quaternion, b.quaternion.clone()]);
        this._kick(spec.tendang, w);
      }
    }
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
    const pose = (spec, t, progress) => {
      this.mixer.stopAllAction();
      const a = this.mixer.clipAction(getClip(spec));
      a.reset().play(); a.paused = true; a.time = t;
      this.mixer.update(0);
      if (pelvis) pelvis.position.multiplyScalar(out.pelvisScale);
      this.root.updateMatrixWorld(true);
      if (spec.tendang) this._kick(spec.tendang, progress ?? 1);
      this.root.updateMatrixWorld(true);
      // (aksi tidak dihentikan di sini: stop() mengembalikan tulang ke pose ikat sebelum posisinya dibaca)
    };
    // Panggul: ujung kaki menapak (±1,5 cm seperti pose ikat) saat diam.
    const idle = this._spec('diam');
    if (pelvis && toes.length && idle) {
      pose(idle, 0);
      const P = pelvis.getWorldPosition(_v).y;
      const toe = Math.min(...toes.map((b) => b.getWorldPosition(_v2).y));
      if (P > 0.3) out.pelvisScale = THREE.MathUtils.clamp((P - toe + 0.015) / P, 0.85, 1.2);
    }
    // Hitbox: pusat mengikuti titik senjata/ujung kaki pada frame aktif (awal, tengah, akhir).
    const H = config.hitbox || {};
    if (H.dariTulang !== false) {
      const lim = H.batasGeser ?? 0.35, tPt = H.titikSenjata ?? 0.6;
      for (const [id, m] of Object.entries(this.def.data.moves)) {
        const spec = norm(this.cfg.klip?.serangan?.[id]);
        if (!m.hitbox || !spec || !clipLib.has(spec.klip) || spec.dampak == null) continue;
        if (m.hitbox.offset[2] < 0.3) continue; // serangan area di sekitar badan (mis. Perisai Cadas) tetap dari data
        const ph = phaseFrames(m), dur = getClip(spec).duration, rows = [];
        for (const p of [0, 0.5, 1]) {
          const fr = ph.st + p * Math.max(0, ph.ac - 1);
          pose(spec, attackTime(spec, ph, fr, 0, dur), 1);
          let pt;
          if (spec.tendang) pt = this.footTip.getWorldPosition(_v);
          else if (this.weaponTip && this.weaponBase) pt = this.weaponBase.getWorldPosition(_v).lerp(this.weaponTip.getWorldPosition(_v2), tPt);
          else pt = this.j.handR.getWorldPosition(_v);
          const bone = [-pt.x, pt.y, pt.z]; // [kanan, atas, depan] — petarung menghadap +Z, kanan = −X
          rows.push(m.hitbox.offset.map((o, i) => +(o + THREE.MathUtils.clamp(bone[i] - o, -lim, lim)).toFixed(3)));
        }
        out.hitbox[id] = rows;
      }
    }
    this.mixer.stopAllAction();
    return out;
  }
}

// Pemuat model: membaca assets/models.config.json. Jika karakter punya 'url' (.glb/.gltf),
// model itu dipakai beserta animasinya; jika tidak, rig placeholder prosedural dipakai.
// Penggantian model cukup dengan mengubah satu file konfigurasi tersebut.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ProceduralRig } from './rig.js';
import { computePose } from './animator.js';
import { gradientMap, smoothNormalGeometry, outlineMat } from '../fx/toon.js';

const BASE = import.meta.env.BASE_URL;
let config = { characters: {}, sounds: {} };
const gltfCache = new Map();

export async function loadModelConfig() {
  try {
    const res = await fetch(`${BASE}models.config.json`, { cache: 'no-cache' });
    if (res.ok) config = await res.json();
  } catch (e) {
    console.warn('[model] models.config.json tidak terbaca, memakai placeholder.', e);
  }
  const loader = new GLTFLoader();
  const jobs = [];
  for (const [id, c] of Object.entries(config.characters || {})) {
    if (!c || !c.url) continue;
    jobs.push(loader.loadAsync(`${BASE}${c.url}`).then((g) => gltfCache.set(id, g)).catch((e) => {
      console.warn(`[model] Gagal memuat ${c.url} untuk ${id}; memakai placeholder.`, e);
    }));
  }
  await Promise.all(jobs);
  return config;
}

export const getModelConfig = () => config;

/** Membuat rig untuk karakter: GLTF bila tersedia, jika tidak placeholder. */
export function createRig(def, palette) {
  const gltf = gltfCache.get(def.id);
  if (gltf) return new GltfRig(def, palette, gltf, config.characters[def.id]);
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

function findBone(root, name, fallbackRe) {
  let found = null;
  if (name) root.traverse((o) => { if (!found && o.isBone && o.name === name) found = o; });
  if (!found && fallbackRe) root.traverse((o) => { if (!found && o.isBone && fallbackRe.test(o.name)) found = o; });
  return found;
}

/** Rig dari model GLTF (mis. Quaternius) dengan AnimationMixer. */
class GltfRig {
  constructor(def, palette, gltf, cfg) {
    this.def = def; this.palette = palette; this.cfg = cfg;
    this.materials = [];
    this.flashT = 0; this.time = 0;
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const model = skeletonClone(gltf.scene);
    model.scale.setScalar(cfg.scale ?? 1);
    model.rotation.y = cfg.rotationY ?? 0;
    this.body.add(model);
    this.model = model;
    this._recolor(model);

    this.mixer = new THREE.AnimationMixer(model);
    this.clips = {};
    const clipFor = (n) => gltf.animations.find((a) => a.name === n) || gltf.animations.find((a) => a.name.toLowerCase().includes(String(n).toLowerCase()));
    for (const [key, name] of Object.entries(cfg.clips || {})) {
      const clip = clipFor(name);
      if (clip) this.clips[key] = this.mixer.clipAction(clip);
    }
    this.currentKey = null;

    // Pasang senjata ke tulang tangan memakai pembangun senjata placeholder yang sama.
    this.j = {
      handR: findBone(model, cfg.handBone, /hand.*r$|r.*hand|fist.*r/i) || model,
      handL: findBone(model, cfg.offHandBone, /hand.*l$|l.*hand|fist.*l/i) || model,
      footR: findBone(model, null, /foot.*r|r.*foot/i) || model,
      shinR: findBone(model, null, /(shin|calf|lowerleg).*r|r.*(shin|calf|lowerleg)/i) || model,
      chest: findBone(model, null, /chest|spine.*2|upperchest/i) || model,
    };
    this.headAnchor = findBone(model, null, /head/i) || model;
    model.updateMatrixWorld(true);
    this._pending = ['handR', 'handL', 'footR', 'shinR'].map((k) => ({ bone: this.j[k], before: new Set(this.j[k].children) }));
    if (def.buildWeapon) def.buildWeapon(this, palette);
    // Skala senjata dinormalkan terhadap skala dunia tulang (model Quaternius sering berskala 100×).
    const ws = new THREE.Vector3();
    for (const { bone, before } of this._pending) {
      bone.getWorldScale(ws);
      for (const ch of bone.children) {
        if (before.has(ch) || ch.isBone) continue;
        ch.scale.setScalar(1 / Math.max(1e-4, ws.x));
        if (cfg.weaponRotation) ch.rotation.set(...cfg.weaponRotation);
      }
    }

    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.renderOrder = 1;
    this.blob = blob; this.root.add(blob);
  }

  mat(color, opts = {}) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap, fog: false, ...opts });
    this.materials.push(m); return m;
  }

  part(geo, color, parent, pos = [0, 0, 0], rot = [0, 0, 0], outline = 1) {
    const mesh = new THREE.Mesh(geo, this.mat(color));
    mesh.position.set(...pos); mesh.rotation.set(...rot);
    if (outline) mesh.add(new THREE.Mesh(smoothNormalGeometry(geo), outlineMat(outline, false)));
    parent.add(mesh); return mesh;
  }

  _recolor(model) {
    const map = this.cfg.recolor || {};
    const P = this.palette;
    const meshes = [];
    model.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const conv = (src) => {
        const name = (src.name || '').toLowerCase();
        let color = src.color ? src.color.getHex() : 0xffffff;
        for (const [k, slot] of Object.entries(map)) if (name.includes(k.toLowerCase()) && P[slot] !== undefined) { color = P[slot]; break; }
        const m = new THREE.MeshToonMaterial({ color, map: src.map || null, gradientMap, fog: false });
        this.materials.push(m); return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
      // Garis tepi inverted hull, juga untuk SkinnedMesh.
      const g = smoothNormalGeometry(o.geometry);
      let ol;
      if (o.isSkinnedMesh) { ol = new THREE.SkinnedMesh(g, outlineMat(1, false)); ol.bind(o.skeleton, o.bindMatrix); }
      else ol = new THREE.Mesh(g, outlineMat(1, false));
      ol.frustumCulled = false;
      o.add(ol);
    }
  }

  flash(s = 1) { this.flashT = Math.max(this.flashT, s); }

  _clipKey(f) {
    const s = f.state;
    if (s === 'attack') {
      const id = f.moveId;
      if (id.startsWith('light') || id === 'air') return 'light';
      if (id === 'heavy') return 'heavy';
      return 'jurus';
    }
    return ({ idle: 'idle', walk: 'walk', run: 'run', air: 'jump', landing: 'idle', block: 'block', blockstun: 'block',
      stagger: 'hit', knockback: 'hit', parried: 'hit', launch: 'knockdown', koAir: 'knockdown', knockdown: 'knockdown',
      ko: 'knockdown', getup: 'idle', ultimate: 'ultimate', victory: 'victory' })[s] || 'idle';
  }

  updateFromFighter(dt, f) {
    this.time += dt;
    let key = this._clipKey(f);
    if (!this.clips[key]) key = 'idle';
    const act = this.clips[key];
    if (act && key !== this.currentKey) {
      const prev = this.currentKey && this.clips[this.currentKey];
      act.reset().play();
      act.setLoop(['idle', 'walk', 'run', 'block'].includes(key) ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      act.clampWhenFinished = true;
      if (prev) act.crossFadeFrom(prev, 0.08, false);
      this.currentKey = key;
    }
    // Animasi serangan disinkronkan dengan data frame (antisipasi/aktif/pulih) agar hitbox pas.
    if (act && f.state === 'attack' && f.move) {
      const total = f.move.startup + f.move.active + f.move.recovery;
      act.paused = true;
      act.time = Math.min(1, f.stateFrame / total) * act.getClip().duration;
    } else if (act) act.paused = false;
    this.mixer.update(dt);
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 6);
      const v = this.flashT * 0.85;
      for (const m of this.materials) m.emissive.setRGB(v, v, v);
    }
    this.blob.position.y = 0.02 - this.root.position.y;
  }
}

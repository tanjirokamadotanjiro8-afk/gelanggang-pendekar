// Rig placeholder prosedural: humanoid dari bentuk sederhana dengan animasi pose.
// Antarmuka yang sama dipakai oleh GltfRig (modelLoader.js): root, update(dt, f), flash(), weaponTip/weaponBase, setWeapon().
import * as THREE from 'three';
import { smoothNormalGeometry, outlineMat, makeToon } from '../fx/toon.js';
import { createWeaponModel } from './weaponModels.js';
import { buildPoseSet } from './weaponPoses.js';
import { weaponOf } from '../combat/weapons.js';
import { paletteColor } from './palette.js';
import { placeholderHair, buildPlaceholderPakaian, applyPlaceholderScale } from './pakaian.js';

const JOINTS = ['hips', 'spine', 'chest', 'head', 'uArmL', 'lArmL', 'handL', 'uArmR', 'lArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export function lerpPose(a, b, t) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k], vb = b[k];
    if (typeof va === 'number' || typeof vb === 'number') {
      out[k] = (va ?? 0) + ((vb ?? 0) - (va ?? 0)) * t;
    } else {
      const A = va || [0, 0, 0], B = vb || [0, 0, 0];
      out[k] = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    }
  }
  return out;
}

export const ease = {
  out: (t) => 1 - (1 - t) * (1 - t),
  in: (t) => t * t,
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  back: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};

export class ProceduralRig {
  /**
   * @param {object} def definisi karakter (poses, anims jurus/jarak jauh/Pamungkas, look: warna badan, rambut, pakaian, skala)
   * @param {object} palette palet (mungkin varian cermin)
   * @param {{weapon?:object, variant?:string}} opts senjata dari weapons.json (bawaan karakter bila kosong; makhluk: tanpa senjata)
   */
  constructor(def, palette, opts = {}) {
    this.def = def;
    this.palette = palette;
    this.weapon = weaponOf(def, opts.weapon);
    this.weaponVariant = opts.variant ?? null;
    // Pose serangan ringan & berat menurut kelas senjata; pose lain milik karakter.
    this.poseSet = buildPoseSet(def, this.weapon.kelas);
    this.materials = [];
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.j = {};
    this.flashT = 0;
    this.walkPhase = 0;
    this.time = 0;
    this.extraSpin = 0;
    this._build();
    this.current = {};
    this.setPoseImmediate(this.poseSet.poses.idle);
  }

  mat(color, opts = {}) {
    const m = makeToon({ color, fog: false, ...opts }, { rim: true });
    this.materials.push(m);
    return m;
  }

  part(geo, color, parent, pos = [0, 0, 0], rot = [0, 0, 0], outline = 1) {
    const mesh = new THREE.Mesh(geo, this.mat(color));
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    if (outline) {
      const ol = new THREE.Mesh(smoothNormalGeometry(geo), outlineMat(outline, false));
      mesh.add(ol);
    }
    parent.add(mesh);
    return mesh;
  }

  joint(name, parent, pos) {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...pos);
    parent.add(g);
    this.j[name] = g;
    return g;
  }

  _build() {
    const P = this.palette;
    const d = this.def.build || {};
    const look = this.def.look || {};
    const bulk = d.bulk ?? 1;
    const j = (n, p, pos) => this.joint(n, p, pos);
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
    // Warna bagian badan dari wilayah tubuh yang sama dengan rig model (characters.json → warnaBadan).
    const W = look.warnaBadan || {};
    const c = (region, fallback) => paletteColor(P, W[region] || fallback, fallback);

    const hips = j('hips', this.body, [0, 0.95, 0]);
    this.part(new THREE.CylinderGeometry(0.17 * bulk, 0.19 * bulk, 0.2, 12), c('panggul', 'kedua'), hips, [0, 0, 0]);
    const spine = j('spine', hips, [0, 0.1, 0]);
    this.part(cap(0.16 * bulk, 0.16), c('badan', 'utama'), spine, [0, 0.12, 0]);
    const chest = j('chest', spine, [0, 0.2, 0]);
    this.part(cap(0.18 * bulk, 0.12), c('badan', 'utama'), chest, [0, 0.08, 0]);
    const head = j('head', chest, [0, 0.3, 0]);
    this.part(new THREE.SphereGeometry(0.14, 16, 12), c('kepala', 'kulit'), head, [0, 0.1, 0]);
    this.headAnchor = head;

    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const sh = j('uArm' + side, chest, [0.22 * s * bulk, 0.16, 0]);
      this.part(new THREE.SphereGeometry(0.075 * bulk, 10, 8), c('lengan', 'utama'), sh, [0, 0, 0]);
      this.part(cap(0.06 * bulk, 0.2), c('lengan', 'utama'), sh, [0, -0.14, 0]);
      const el = j('lArm' + side, sh, [0, -0.28, 0]);
      this.part(cap(0.05 * bulk, 0.18), c('lenganBawah', 'kulit'), el, [0, -0.13, 0]);
      const hand = j('hand' + side, el, [0, -0.27, 0]);
      this.part(new THREE.SphereGeometry(0.058, 10, 8), c('tangan', 'kulit'), hand, [0, -0.03, 0]);

      const th = j('thigh' + side, hips, [0.1 * s, -0.05, 0]);
      this.part(cap(0.085 * bulk, 0.3), c('paha', 'kedua'), th, [0, -0.22, 0]);
      const kn = j('shin' + side, th, [0, -0.44, 0]);
      this.part(cap(0.068 * bulk, 0.3), c('betis', 'kedua'), kn, [0, -0.2, 0]);
      const ft = j('foot' + side, kn, [0, -0.43, 0]);
      this.part(cap(0.055, 0.12), P[d.footSlot] ?? P.hair, ft, [0, -0.02, 0.06], [Math.PI / 2, 0, 0]);
    }

    // Rambut dasar + pakaian (characters.json → modelDasar.rambut, pakaian), skala tulang, senjata,
    // dan titik jejak tendangan (ujung kaki kanan & betis).
    placeholderHair(this, P, look.modelDasar?.rambut);
    buildPlaceholderPakaian(this, P, look.pakaian || []);
    if (look.skala) applyPlaceholderScale(this, look.skala);
    this._mountWeapon();
    this.footTip = new THREE.Object3D(); this.footTip.position.set(0, -0.05, 0.12); this.j.footR.add(this.footTip);
    this.footBase = new THREE.Object3D(); this.footBase.position.set(0, 0.2, 0); this.j.shinR.add(this.footBase);

    // Bayangan cakram (blob) — murah untuk HP.
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(blobRadius(this.def), 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, fog: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    blob.renderOrder = 1;
    this.blob = blob;
    this.root.add(blob);
  }

  /** Model senjata di tangan placeholder: tangan dari akhiran `tulang` (_l kiri, _r kanan), soket `peganganPlaceholder`. */
  _mountWeapon() {
    const w = this.weapon;
    if (!w.model) { mountFists(this, this.j.handR, this.j.handL, [0, -0.13, 0]); return; }
    const hand = /_l$/.test(w.tulang || '') ? this.j.handL : this.j.handR;
    mountWeapon(this, hand, w.peganganPlaceholder, w.kiri ? { parent: this.j.handL, socket: w.kiri.peganganPlaceholder } : null);
  }

  /** Ganti senjata (layar/Panel Setel): model lama dilepas, pose kelas baru dipakai. Makhluk: tidak berlaku. */
  setWeapon(weapon, variant = this.weaponVariant) {
    if (this.def.alami) return;
    unmountWeapon(this);
    this.weapon = weapon;
    this.weaponVariant = variant;
    this.poseSet = buildPoseSet(this.def, weapon.kelas);
    this._mountWeapon();
  }

  setPoseImmediate(pose) {
    this.current = lerpPose(pose, pose, 0);
    this._applyPose(this.current);
  }

  /** Bergerak menuju pose target dengan kecepatan tertentu (lebih tinggi = lebih tajam). */
  blendTo(pose, dt, speed = 16) {
    const t = 1 - Math.exp(-dt * speed);
    this.current = lerpPose(this.current, pose, t);
    this._applyPose(this.current);
  }

  _applyPose(p) {
    for (const name of JOINTS) {
      const r = p[name];
      const jn = this.j[name];
      if (!jn) continue;
      if (r) jn.rotation.set(r[0], r[1], r[2]); else jn.rotation.set(0, 0, 0);
    }
    const u = this.def.ukuran ?? 1; // makhluk besar: geseran badan ikut membesar
    this.body.position.y = (p.y ?? 0) * u;
    this.body.position.z = (p.z ?? 0) * u;
    this.body.rotation.x = p.lean ?? 0;
    this.body.rotation.y = p.twist ?? 0;
    this.body.rotation.z = p.roll ?? 0;
  }

  flash(strength = 1) { this.flashT = Math.max(this.flashT, strength); }

  /** Dipanggil tiap frame render. pose dihitung oleh characters/animator.js */
  update(dt, targetPose, sharp) {
    this.time += dt;
    this.blendTo(targetPose, dt, sharp);
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt * 6);
      const v = this.flashT * 0.85;
      for (const m of this.materials) m.emissive.setRGB(v, v, v);
    }
    // bayangan tetap di tanah walau tubuh melompat (root.y diatur fighter view)
    this.blob.position.y = (0.02 - this.root.position.y) / this.root.scale.y;
    const h = Math.max(0, this.root.position.y);
    const s = 1 / (1 + h * 0.6);
    this.blob.scale.set(s, s, s);
  }

  worldPos(obj, target) { return obj.getWorldPosition(target); }
}

/** Jari-jari bayangan cakram (m): mengikuti lebar badan (hurtbox 0,42 m → 0,55 m). */
export const blobRadius = (def) => 0.55 * (def.stats?.hurtR ?? 0.42) / 0.42;

/**
 * Makhluk tanpa senjata: penanda kepalan kanan & kiri (weaponBase = pergelangan, weaponTip = depan kepalan, `tip` di
 * ruang lokal tangan) untuk jejak pukulan dan kalibrasi hitbox. Tidak ada model yang dipasang.
 */
export function mountFists(rig, handR, handL, tip) {
  const mark = (parent, p, name) => { const o = new THREE.Object3D(); o.name = name; o.position.set(...p); parent.add(o); return o; };
  rig.weaponGroup = rig.weaponGroupL = null;
  rig.weaponMaterials = [];
  rig.weaponBase = mark(handR, [0, 0, 0], 'weaponBase'); rig.weaponTip = mark(handR, tip, 'weaponTip');
  rig.weaponBaseL = mark(handL, [0, 0, 0], 'weaponBaseKiri'); rig.weaponTipL = mark(handL, tip, 'weaponTipKiri');
  rig.weaponTris = 0;
}

/**
 * Memasang model senjata ke objek tangan/soket. Dipakai rig placeholder & rig model.
 * Material senjata ikut daftar material rig (kilat saat terkena). Penanda weaponTip/weaponBase diisi.
 * Senjata dua tangan (Tangan Kosong): bagian kiri dipasang pada `kiri.parent` dengan soket `kiri.socket`
 * (penanda weaponTipKiri/weaponBaseKiri). Balutan tangan mengikuti ukuran tangan pemakai: rig.ukuranTangan
 * (tangan model dasar dibanding tangan wanita) × skala tulang lengan, atau `skala` soket untuk tangan placeholder.
 */
export function mountWeapon(rig, parent, socket = {}, kiri = null) {
  const mats = [];
  const built = createWeaponModel(rig.weapon, { palette: rig.palette, variant: rig.weaponVariant, materials: mats });
  const place = (g, sk) => {
    if (sk?.posisi) g.position.set(...sk.posisi);
    if (sk?.rotasi) g.rotation.set(...sk.rotasi);
    // Skala balik skala tulang tangan (lengan & tinggi karakter): ukuran senjata tetap menurut weapons.json.
    g.scale.setScalar(rig.weaponScale ?? 1);
  };
  place(built.group, socket);
  parent.add(built.group);
  rig.weaponGroup = built.group;
  rig.weaponMaterials = mats;
  rig.weaponTip = built.tip;
  rig.weaponBase = built.base;
  rig.weaponGroupL = rig.weaponTipL = rig.weaponBaseL = null;
  if (built.kiri && kiri?.parent) {
    place(built.kiri.group, kiri.socket);
    kiri.parent.add(built.kiri.group);
    rig.weaponGroupL = built.kiri.group;
    rig.weaponTipL = built.kiri.tip;
    rig.weaponBaseL = built.kiri.base;
  }
  const balut = built.group.userData.balut;
  if (balut) {
    const inv = 1 / (rig.weaponScale ?? 1), sk = socket?.skala, k = rig.ukuranTangan ?? 1;
    for (const b of balut) {
      if (sk) b.scale.set(sk[0] * inv, sk[1] * inv, sk[2] * inv);
      else b.scale.setScalar(k * inv);
    }
  }
  rig.weaponTris = built.tris;
  rig.materials.push(...mats);
  return built;
}

/** Melepas model senjata: geometri & material toon dibuang (material garis tepi & tekstur pamor dipakai bersama). */
export function unmountWeapon(rig) {
  const g = rig.weaponGroup;
  if (!g) return;
  for (const x of [g, rig.weaponGroupL]) {
    if (!x) continue;
    x.parent?.remove(x);
    x.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
  for (const m of rig.weaponMaterials || []) m.dispose();
  const gone = new Set(rig.weaponMaterials || []);
  rig.materials = rig.materials.filter((m) => !gone.has(m));
  rig.weaponGroup = rig.weaponTip = rig.weaponBase = null;
  rig.weaponGroupL = rig.weaponTipL = rig.weaponBaseL = null;
  rig.weaponMaterials = [];
}

export { JOINTS };

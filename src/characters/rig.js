// Rig placeholder prosedural: humanoid dari bentuk sederhana dengan animasi pose.
// Antarmuka yang sama dipakai oleh GltfRig (modelLoader.js): root, update(dt, f), flash(), weaponTip/weaponBase.
import * as THREE from 'three';
import { smoothNormalGeometry, outlineMat, gradientMap } from '../fx/toon.js';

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
   * @param {object} def definisi karakter (palette, poses, buildExtras, buildWeapon)
   * @param {object} palette palet (mungkin varian cermin)
   */
  constructor(def, palette) {
    this.def = def;
    this.palette = palette;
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
    this.setPoseImmediate(def.poses.idle);
  }

  mat(color, opts = {}) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap, fog: false, ...opts });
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
    const bulk = d.bulk ?? 1;
    const j = (n, p, pos) => this.joint(n, p, pos);
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);

    const hips = j('hips', this.body, [0, 0.95, 0]);
    this.part(new THREE.CylinderGeometry(0.17 * bulk, 0.19 * bulk, 0.2, 12), P.secondary, hips, [0, 0, 0]);
    const spine = j('spine', hips, [0, 0.1, 0]);
    this.part(cap(0.16 * bulk, 0.16), P.primary, spine, [0, 0.12, 0]);
    this.part(new THREE.TorusGeometry(0.165 * bulk, 0.035, 6, 16), P.accent, spine, [0, 0.0, 0], [Math.PI / 2, 0, 0]);
    const chest = j('chest', spine, [0, 0.2, 0]);
    this.part(cap(0.18 * bulk, 0.12), P.primary, chest, [0, 0.08, 0]);
    const head = j('head', chest, [0, 0.3, 0]);
    this.part(new THREE.SphereGeometry(0.14, 16, 12), P.skin, head, [0, 0.1, 0]);
    this.headAnchor = head;

    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const sh = j('uArm' + side, chest, [0.22 * s * bulk, 0.16, 0]);
      this.part(new THREE.SphereGeometry(0.075 * bulk, 10, 8), P.primary, sh, [0, 0, 0]);
      this.part(cap(0.06 * bulk, 0.2), P.primary, sh, [0, -0.14, 0]);
      const el = j('lArm' + side, sh, [0, -0.28, 0]);
      this.part(cap(0.05 * bulk, 0.18), P.skin, el, [0, -0.13, 0]);
      this.part(new THREE.CylinderGeometry(0.056 * bulk, 0.056 * bulk, 0.08, 8), P.accent, el, [0, -0.2, 0], [0, 0, 0], 0.6);
      const hand = j('hand' + side, el, [0, -0.27, 0]);
      this.part(new THREE.SphereGeometry(0.058, 10, 8), P.skin, hand, [0, -0.03, 0]);

      const th = j('thigh' + side, hips, [0.1 * s, -0.05, 0]);
      this.part(cap(0.085 * bulk, 0.3), P.secondary, th, [0, -0.22, 0]);
      const kn = j('shin' + side, th, [0, -0.44, 0]);
      this.part(cap(0.068 * bulk, 0.3), P.secondary, kn, [0, -0.2, 0]);
      const ft = j('foot' + side, kn, [0, -0.43, 0]);
      this.part(cap(0.055, 0.12), d.footColor ?? P.hair, ft, [0, -0.02, 0.06], [Math.PI / 2, 0, 0]);
    }

    // Tambahan khas karakter (rambut, aksesori) dan senjata.
    if (this.def.buildExtras) this.def.buildExtras(this, P);
    if (this.def.buildWeapon) this.def.buildWeapon(this, P);

    // Bayangan cakram (blob) — murah untuk HP.
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, fog: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.02;
    blob.renderOrder = 1;
    this.blob = blob;
    this.root.add(blob);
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
    this.body.position.y = p.y ?? 0;
    this.body.position.z = p.z ?? 0;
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
    this.blob.position.y = 0.02 - this.root.position.y;
    const h = Math.max(0, this.root.position.y);
    const s = 1 / (1 + h * 0.6);
    this.blob.scale.set(s, s, s);
  }

  worldPos(obj, target) { return obj.getWorldPosition(target); }
}

export { JOINTS };

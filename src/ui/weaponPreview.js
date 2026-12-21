// Pratinjau 3D senjata yang berputar (layar Pilih Senjata).
// Renderer kecil terpisah (kanvas sendiri, latar transparan); cahaya mengikuti gaya aktif (src/config/gaya.json lewat style.js).
import * as THREE from 'three';
import { createWeaponModel } from '../characters/weaponModels.js';
import { getStyle } from '../core/style.js';

const _box = new THREE.Box3(), _c = new THREE.Vector3();

export class WeaponPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    const st = getStyle();
    this.scene.add(new THREE.HemisphereLight(st.ambient.sky, st.ambient.ground, st.ambient.intensity));
    const sun = new THREE.DirectionalLight(st.light.color, st.light.intensity);
    sun.position.set(...st.light.direction).multiplyScalar(10);
    this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.01, 60);
    // Sumbu panjang senjata dimiringkan (diagonal bingkai); senjata berputar pada sumbu panjangnya.
    this.tilt = new THREE.Group();
    this.tilt.rotation.z = -0.5;
    this.pivot = new THREE.Group();
    this.tilt.add(this.pivot);
    this.scene.add(this.tilt);
    this.t = 0;
    this.frames = 0;
    this.info = { id: null, variant: null, tris: 0, frames: 0 };
    this.size = new THREE.Vector3(1, 1, 1);
    this._w = 0; this._h = 0;
  }

  /** Menampilkan senjata (entri weapons.json): bilah tegak ke atas, berputar pada sumbu tegak. */
  show(w, { palette, variant } = {}) {
    this._clear();
    this.mats = [];
    const built = createWeaponModel(w, { palette, variant, materials: this.mats, pratinjau: true });
    const g = built.group;
    // Senjata dua tangan (Tangan Kosong): kepalan kiri di samping kepalan kanan.
    if (built.kiri) { built.kiri.group.position.set(0, 0, -0.11); g.add(built.kiri.group); }
    // Kerangka kanonik: bilah ke −Y (busur: lengan sepanjang Z) → sumbu panjang ditegakkan, ujung di atas.
    if (w.model.bentuk === 'busur') g.rotation.x = -Math.PI / 2; else g.rotation.z = Math.PI;
    g.updateMatrixWorld(true);
    _box.setFromObject(g);
    g.position.sub(_box.getCenter(_c));
    _box.getSize(this.size);
    this.model = g;
    this.pivot.add(g);
    this.info = { id: w.id, variant: variant ?? null, tris: built.tris, frames: 0 };
    this._w = 0; // paksa hitung ulang bingkai kamera
  }

  _fit() {
    const w = this.canvas.clientWidth || 200, h = this.canvas.clientHeight || 200;
    if (w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    // Bingkai: proyeksi sumbu panjang (miring) + lebar putaran.
    const s = this.size, rxz = Math.hypot(s.x, s.z) / 2, hy = s.y / 2;
    const a = Math.abs(this.tilt.rotation.z), c = Math.cos(a), sn = Math.sin(a);
    const fy = hy * c + rxz * sn, fx = hy * sn + rxz * c;
    const tv = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), th = tv * cam.aspect;
    const d = Math.max(fy / tv, fx / th) * 1.1 + rxz;
    const el = 0.16;
    cam.position.set(0, Math.sin(el) * d, Math.cos(el) * d);
    cam.lookAt(0, 0, 0);
  }

  frame(dt) {
    if (!this.model) return;
    this._fit();
    this.t += Math.min(dt, 0.1);
    this.pivot.rotation.y = this.t * 0.9;
    this.renderer.render(this.scene, this.camera);
    this.info.frames = ++this.frames;
  }

  _clear() {
    if (!this.model) return;
    this.pivot.remove(this.model);
    this.model.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const m of this.mats || []) m.dispose();
    this.model = null;
  }

  dispose() {
    this._clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

// Kamera duel: mengunci kedua petarung, zoom halus mengikuti jarak, tidak menembus objek,
// dan bergetar sesuai kekuatan pukulan (model "trauma").
import * as THREE from 'three';
import { segmentVsCylinders } from './collision.js';
import { feel } from '../combat/tuning.js';

const _mid = new THREE.Vector3(), _desired = new THREE.Vector3(), _look = new THREE.Vector3(), _tmp = new THREE.Vector3();

export class DuelCamera {
  constructor(aspect) {
    this.cam = new THREE.PerspectiveCamera(48, aspect, 0.1, 400);
    this.cam.position.set(0, 3, 10);
    this.pos = new THREE.Vector3(0, 3, 10);
    this.look = new THREE.Vector3(0, 1, 0);
    this.side = 1;
    this.axis = new THREE.Vector2(1, 0);
    this.dist = 8;
    this.collDist = Infinity; // jarak maksimum akibat tabrakan (diperhalus)
    this.trauma = 0;
    this.time = 0;
    this.cinematic = null;
    this.colliders = [];
    this.kickOff = new THREE.Vector3();   // sentakan searah pukulan
    this.fovPunch = 0;                    // sentakan zoom (derajat)
    this.baseFov = 48;
    this.focus = null;                    // { f, zoom } saat gerak lambat pukulan penentu
    this.besar = { jarak: 0, tinggi: 0, pandang: 0 }; // tambahan karena ada makhluk besar (characters.json → besar.kamera)
  }

  /** Getaran 'trauma' (0–1). Besar simpangan dikali getaran.kekuatan dari rasa-pukulan.json / Panel Setel. */
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  /** Sentakan kamera searah pukulan (dx,dz = arah pukulan di bidang XZ). */
  kick(dx, dz, amount) { if (amount > 0) this.kickOff.set(this.kickOff.x + dx * amount, this.kickOff.y - amount * 0.25, this.kickOff.z + dz * amount); }
  fovKick(deg) { if (deg > 0) this.fovPunch = Math.max(this.fovPunch, deg); }

  snap(f1, f2) { this.update(1, f1, f2, true); }

  update(dt, f1, f2, instant = false) {
    this.time += dt;
    const k = (rate) => (instant ? 1 : 1 - Math.exp(-dt * rate));
    if (this.cinematic) {
      // potong = pindah sudut kamera seketika (potongan adegan), tanpa gerakan antara.
      if (this.cinematic.potong) { this.cinematic.potong = false; this.pos.copy(this.cinematic.pos); this.look.copy(this.cinematic.look); }
      this.pos.lerp(this.cinematic.pos, k(7));
      this.look.lerp(this.cinematic.look, k(9));
    } else {
      _mid.addVectors(f1.pos, f2.pos).multiplyScalar(0.5);
      const dx = f2.pos.x - f1.pos.x, dz = f2.pos.z - f1.pos.z;
      const sep = Math.hypot(dx, dz);
      // Sumbu antarpetarung; dibekukan saat sangat dekat agar kamera tidak berputar liar.
      if (sep > 0.6) {
        const ax = dx / sep, az = dz / sep;
        const t = k(3.5);
        this.axis.x += (ax - this.axis.x) * t; this.axis.y += (az - this.axis.y) * t;
        this.axis.normalize();
      }
      const ax = this.axis.x, az = this.axis.y;
      // Tegak lurus sumbu; pilih sisi yang paling dekat dengan posisi kamera sekarang (tanpa lompatan sisi).
      let px = -az, pz = ax;
      const cx = this.pos.x - _mid.x, cz = this.pos.z - _mid.z;
      if (px * cx + pz * cz < 0) { px = -px; pz = -pz; }
      // Makhluk besar di gelanggang: kamera otomatis menjauh, naik, dan memandang lebih tinggi (masuk/keluar halus).
      const B = this.besar, kb = k(2.6);
      for (const key of ['jarak', 'tinggi', 'pandang']) {
        const to = Math.max(f1.besar?.kamera?.[key] ?? 0, f2.besar?.kamera?.[key] ?? 0);
        B[key] += (to - B[key]) * kb;
      }
      // Zoom halus mengikuti jarak petarung.
      let targetDist = THREE.MathUtils.clamp(3.6 + sep * 0.9, 5.0, 14.5) + B.jarak;
      if (this.focus) targetDist *= this.focus.zoom;
      this.dist += (targetDist - this.dist) * k(2.6);
      const height = 1.6 + this.dist * 0.15 + B.tinggi;
      // Sedikit di belakang pemain 1 (sudut 3/4) agar arah depan terasa.
      _desired.set(
        _mid.x + px * this.dist - ax * this.dist * 0.22,
        height,
        _mid.z + pz * this.dist - az * this.dist * 0.22
      );
      _look.set(_mid.x, 1.05 + B.pandang + Math.max(f1.pos.y, f2.pos.y) * 0.35, _mid.z);
      // Gerak lambat pukulan penentu: pandangan condong ke petarung yang kalah.
      if (this.focus) { const F = this.focus.f, p = F.pos; _look.lerp(_tmp.set(p.x, 0.9 * (F.ukuran ?? 1) + p.y * 0.6, p.z), 0.45); }

      // Tidak menembus objek: tarik kamera ke depan rintangan, lepas perlahan.
      const t = segmentVsCylinders(_look, _desired, this.colliders, 0.35);
      const full = _desired.distanceTo(_look);
      const allowed = t < 1 ? Math.max(2.2, full * t - 0.2) : full;
      this.collDist = allowed < this.collDist ? allowed : this.collDist + (allowed - this.collDist) * k(2.0);
      if (this.collDist < full) {
        _desired.sub(_look).setLength(this.collDist).add(_look);
        _desired.y = Math.max(_desired.y, height * 0.85);
      }
      this.pos.lerp(_desired, k(this.collDist < full ? 14 : 5.5));
      this.look.lerp(_look, k(8));
    }
    this.pos.y = Math.max(0.4, this.pos.y);

    // Getaran (trauma²) × kekuatan, ditambah sentakan searah pukulan.
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const amp = feel.getaran.kekuatan;
    const s = this.trauma * this.trauma * amp;
    const tt = this.time * 60;
    const ox = (Math.sin(tt * 1.7) + Math.sin(tt * 3.1) * 0.5) * 0.22 * s;
    const oy = (Math.sin(tt * 2.3 + 1) + Math.sin(tt * 4.7) * 0.5) * 0.18 * s;
    this.kickOff.multiplyScalar(Math.exp(-dt * 11));
    this.cam.position.set(this.pos.x + ox + this.kickOff.x * amp, this.pos.y + oy + this.kickOff.y * amp, this.pos.z + this.kickOff.z * amp);
    this.cam.lookAt(this.look);
    this.cam.rotation.z += Math.sin(tt * 1.3) * 0.03 * s;
    // Sentakan zoom singkat pada pukulan berat & pamungkas.
    this.fovPunch *= Math.exp(-dt * 9);
    if (this.fovPunch < 0.01) this.fovPunch = 0;
    const fov = this.baseFov - this.fovPunch * amp;
    if (Math.abs(this.cam.fov - fov) > 1e-3) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
  }

  /** Arah maju/kanan kamera di bidang XZ untuk memetakan joystick. */
  basis() {
    const fx = this.look.x - this.pos.x, fz = this.look.z - this.pos.z;
    const l = Math.hypot(fx, fz) || 1;
    return { fx: fx / l, fz: fz / l, rx: -fz / l, rz: fx / l };
  }
}

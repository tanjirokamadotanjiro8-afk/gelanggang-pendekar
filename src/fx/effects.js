// Pengelola efek visual: partikel benturan, cincin kejut, perisai batu, jejak senjata, adegan Pamungkas, kabut.
import * as THREE from 'three';
import { ParticleSystem } from './particles.js';
import { WeaponTrail } from './trails.js';
import { makeToon, smoothNormalGeometry, outlineMat } from './toon.js';
import { feel } from '../combat/tuning.js';

const _t = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sh = new THREE.Vector3();
const EMBER = 0xffd27a, DEEP = 0xc8281e; // bara kuning & merah tua (ilmu api)

/** Warna jejak senjata (weapons.json → warnaJejak): heks, atau "ilmu" = warna cahaya ilmu karakter (CLAUDE.md §2). */
export function trailColor(f) {
  const c = f.weapon?.warnaJejak;
  if (typeof c === 'string' && c[0] === '#') return parseInt(c.slice(1), 16);
  return f.palette.glow;
}

export class Effects {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.add = new ParticleSystem(scene, 700, { additive: true });
    this.dust = new ParticleSystem(scene, 400, { additive: false });
    this.rings = [];
    this.ringGeo = new THREE.RingGeometry(0.8, 1.0, 40);
    this.trails = new Map();
    this.trailsEnabled = true;
    this.quality = 1;
    // Duri batu untuk Gempa Tujuh Lapis (instanced, 7 lapis × 12).
    const spikeGeo = new THREE.ConeGeometry(0.35, 1.6, 5);
    spikeGeo.translate(0, 0.8, 0);
    this.spikeMax = 7 * 12;
    this.spikes = new THREE.InstancedMesh(spikeGeo, makeToon({ color: 0x9c9a8e, fog: false }), this.spikeMax);
    this.spikeOutline = new THREE.InstancedMesh(smoothNormalGeometry(spikeGeo), outlineMat(1.4, false), this.spikeMax);
    this.spikes.count = 0; this.spikeOutline.count = 0;
    this.spikes.frustumCulled = this.spikeOutline.frustumCulled = false;
    scene.add(this.spikes, this.spikeOutline);
    this.spikeList = [];
    // Perisai Cadas: batu-batu mengorbit.
    this.shields = new Map();
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._p = new THREE.Vector3();
    this._bind();
  }

  setQuality(level) {
    this.quality = level;
    this.add.limit = Math.round(this.add.max * [0.35, 0.65, 1][level]);
    this.dust.limit = Math.round(this.dust.max * [0.3, 0.6, 1][level]);
    this.trailsEnabled = level >= 1;
    for (const t of this.trails.values()) t.enabled = this.trailsEnabled;
  }

  n(x) { return Math.max(1, Math.round(x * [0.4, 0.7, 1][this.quality])); }

  attachFighter(f) {
    this.trails.set(f, new WeaponTrail(this.game.scene, trailColor(f)));
    const grp = new THREE.Group();
    const geo = new THREE.DodecahedronGeometry(0.22, 0);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(geo, makeToon({ color: 0x9c9a8e, fog: false, emissive: 0x3a2200 }));
      m.add(new THREE.Mesh(smoothNormalGeometry(geo), outlineMat(1, false)));
      grp.add(m);
    }
    grp.visible = false;
    this.game.scene.add(grp);
    this.shields.set(f, grp);
  }

  detachAll() {
    for (const t of this.trails.values()) this.game.scene.remove(t.mesh);
    for (const s of this.shields.values()) this.game.scene.remove(s);
    this.trails.clear(); this.shields.clear();
    this.add.clear(); this.dust.clear();
    this.spikeList.length = 0;
  }

  ring(pos, color, { size = 3, life = 0.35, y = 0.05, flat = true, additive = true } = {}) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false }));
    m.position.set(pos.x, flat ? y : pos.y, pos.z);
    if (flat) m.rotation.x = -Math.PI / 2; else m.lookAt(this.game.camera.cam.position);
    m.renderOrder = 6;
    this.game.scene.add(m);
    this.rings.push({ m, t: 0, life, size });
  }

  _bind() {
    const g = this.game;
    g.on('hit', (e) => {
      const c = new THREE.Color(e.color);
      const s = e.strength;
      const k = feel.percikan[e.kelas] ?? 1;   // banyak & cepatnya percikan menurut kelas
      // Percikan searah pukulan (garis-garis pendek) + semburan bulat + kilat benturan.
      const dx = e.dir?.x || 0, dz = e.dir?.z || 0;
      for (let i = 0, n = this.n(10 * k); i < n; i++) {
        const sp = (6 + Math.random() * 7) * Math.sqrt(k);
        this.add.emit({ pos: e.pos, vel: { x: dx * sp + (Math.random() - 0.5) * 5, y: (Math.random() - 0.2) * 5, z: dz * sp + (Math.random() - 0.5) * 5 }, life: 0.16 + Math.random() * 0.1, size: 0.12, endSize: 0.02, color: 0xfff4d0, drag: 5 });
      }
      this.add.burst(e.pos, this.n(8 * k), { speed: 4 * k, color: c, life: 0.4, size: 0.3, drag: 3 });
      this.add.emit({ pos: e.pos, life: 0.12, size: 1.1 * k, endSize: 0.2, color: 0xffffff, alpha: 0.9 });
      const ring = feel.cincinKejut[e.kelas] || 0;
      if (ring > 0) this.ring(e.pos, c, { size: ring, flat: false, life: 0.25 });
      if (e.reaction === 'knockback' || e.reaction === 'launch') {
        const p = e.def.pos;
        this.dust.burst({ x: p.x, y: 0.15, z: p.z }, this.n(6 * k), { speed: 2.5, spread: 1.4, color: 0xc8a070, life: 0.5, size: 0.3, endSize: 0.6, drag: 3, alpha: 0.55 });
      }
      e.def.rig?.flash(s === 'light' ? 0.7 : 1);
    });
    // Antisipasi serangan berat: kilau di ujung senjata/kaki tepat sebelum memukul.
    g.on('anticipate', (e) => {
      const f = e.f, rig = f.rig;
      const kick = e.move?.tendang && rig.footTip;
      const obj = kick ? rig.footTip : e.move?.tangan === 'kiri' && rig.weaponTipL ? rig.weaponTipL : rig.weaponTip;
      if (!obj) return;
      const flex = !kick && rig.weaponGroup?.userData.flex;
      if (flex?.ready) flex.trailPoints(_t, _b); else obj.getWorldPosition(_t);
      this.add.emit({ pos: _t, life: 0.22, size: 1.0, endSize: 0.05, color: 0xffffff });
      this.add.emit({ pos: _t, life: 0.3, size: 0.6, endSize: 0.1, color: f.palette.glow });
      this.ring(_t, f.palette.glow, { size: feel.antisipasi.kilauCincin, flat: false, life: 0.14 });
    });
    g.on('block', (e) => {
      this.add.burst(e.pos, this.n(10), { speed: 5, color: 0xbfe6ff, life: 0.2, size: 0.12, drag: 5 });
      this.ring(e.pos, 0x9fd8ff, { size: 1.2, flat: false, life: 0.18 });
      // Lentur (Selendang Besi): selendang melilit tangkisan — percik warna jejak senjata di titik tangkis.
      if (e.lentur) this.add.burst(e.pos, this.n(8), { speed: 3, color: trailColor(e.att), life: 0.3, size: 0.16, drag: 4 });
    });
    // Pecah Tangkis (Golok): serpih kilat besar + cincin, yang bertahan terhuyung terbuka.
    g.on('guardBreak', (e) => {
      this.add.burst(e.pos, this.n(24), { speed: 8, color: 0xffd9a0, life: 0.3, size: 0.16, drag: 4 });
      this.add.emit({ pos: e.pos, life: 0.2, size: 1.8, endSize: 0.3, color: 0xffffff, alpha: 0.9 });
      this.ring(e.pos, 0xffc070, { size: 2.6, flat: false, life: 0.3 });
      e.def.rig?.flash(0.8);
    });
    g.on('parry', (e) => {
      this.add.burst(e.pos, this.n(30), { speed: 9, color: 0xffffff, life: 0.35, size: 0.18, drag: 4 });
      this.add.emit({ pos: e.pos, life: 0.25, size: 2.6, endSize: 0.4, color: 0xfff2a0 });
      this.ring(e.pos, 0xfff2a0, { size: 3.2, flat: false, life: 0.35 });
      e.def.rig?.flash(0.6);
    });
    g.on('armorHit', (e) => {
      this.dust.burst(e.pos, this.n(8), { speed: 4, color: 0x9c9a8e, life: 0.5, size: 0.14, gravity: 12, drag: 1 });
      e.def.rig?.flash(0.4);
    });
    g.on('shieldBlock', (e) => this.dust.burst(e.pos, this.n(10), { speed: 4, color: 0x9c9a8e, life: 0.5, size: 0.14, gravity: 12, drag: 1 }));
    g.on('projectileEnd', (e) => {
      if (e.kind === 'rock') this.dust.burst(e.pos, this.n(8), { speed: 3, color: 0x8a8478, life: 0.5, size: 0.14, gravity: 10 });
      else if (e.kind === 'kabut') this.mistPuff(e.pos, e.palette, 0.7);
      else if (e.kind === 'ember') {
        // Bola bara pecah: percik api + asap tipis.
        this.add.burst(e.pos, this.n(14), { speed: 4.5, color: e.color ?? 0xff8a2a, life: 0.35, size: 0.22, drag: 3 });
        this.add.burst(e.pos, this.n(6), { speed: 2.5, color: EMBER, life: 0.5, size: 0.12, gravity: 4 });
        this.dust.emit({ pos: e.pos, vel: { x: 0, y: 1.2, z: 0 }, life: 0.7, size: 0.4, endSize: 0.9, color: 0x3a2a24, alpha: 0.4, drag: 1 });
      }
      else this.add.burst(e.pos, this.n(8), { speed: 3.5, color: e.color ?? 0xffffff, life: 0.28, size: 0.16 }); // panah cahaya pecah
    });
    // Ilmu kabut: pendekar larut (kepulan kabut menutup badan) dan muncul kembali (kabut tersibak).
    g.on('larut', (e) => this.mistPuff(e.pos, e.f.palette, e.besar ? 1.6 : 1));
    g.on('muncul', (e) => {
      this.mistPuff(e.pos, e.f.palette, 0.8);
      this.ring({ x: e.pos.x, y: 0.05, z: e.pos.z }, e.f.palette.glow, { size: 2.2, life: 0.3, additive: false });
    });
    g.on('clash', (e) => { this.add.burst(e.pos, this.n(20), { speed: 6, color: 0xffe0a0, life: 0.3, size: 0.2 }); });
    // Ilmu peringan tubuh: lompatan kedua menjejak angin (cincin & pusaran di bawah kaki).
    g.on('jump', (e) => { if (e.ganda && e.f.pos) this.windBurst(e.f.pos, e.f.palette, 0.8); });
    // Tapak Daun Jatuh: mulai menukik (kilat ilmu) dan menghantam tanah (embusan melebar + debu).
    g.on('luncur', (e) => this.add.emit({ pos: { x: e.dari.x, y: e.dari.y + 1.0, z: e.dari.z }, life: 0.18, size: 1.2, endSize: 0.1, color: e.f.palette.glow, alpha: 0.8 }));
    g.on('luncurMendarat', (e) => {
      this.windBurst(e.pos, e.f.palette, 1.2);
      this.dust.burst({ x: e.pos.x, y: 0.12, z: e.pos.z }, this.n(10), { speed: 3, spread: 1.4, color: 0xc8a070, life: 0.55, size: 0.3, endSize: 0.7, drag: 3, alpha: 0.55 });
      this.game.camera.shake(feel.getaran.jatuhKeras);
    });
    g.on('land', (e) => {
      const p = e.f.pos;
      this.dust.burst({ x: p.x, y: 0.1, z: p.z }, this.n(e.hard ? 16 : 6), { speed: e.hard ? 3.5 : 2, spread: 1.4, color: 0xc8a070, life: 0.6, size: 0.3, endSize: 0.6, drag: 3, alpha: 0.6 });
      if (e.hard) this.game.camera.shake(feel.getaran.jatuhKeras);
    });
    g.on('step', (e) => {
      if (!e.run || this.quality < 1) return;
      const p = e.f.pos;
      this.dust.emit({ pos: { x: p.x, y: 0.08, z: p.z }, vel: { x: -e.f.vel.x * 0.1, y: 0.6, z: -e.f.vel.z * 0.1 }, life: 0.45, size: 0.22, endSize: 0.5, color: 0xc8a070, alpha: 0.5, drag: 2 });
    });
    g.on('active', (e) => {
      const f = e.f;
      if (e.move.sapuan && f.rig?.j?.handR) {
        // Cambuk Bara dilepas: kilat api di tangan.
        f.rig.j.handR.getWorldPosition(_t);
        this.add.emit({ pos: _t, life: 0.16, size: 1.2, endSize: 0.1, color: 0xffffff, alpha: 0.85 });
        this.ring(_t, f.palette.glow, { size: 1.6, flat: false, life: 0.2 });
      }
      if (e.move.type === 'shield') {
        const p = f.pos;
        this.ring(p, 0xe0a040, { size: 5.2, life: 0.4 });
        this.dust.burst({ x: p.x, y: 0.2, z: p.z }, this.n(24), { speed: 6, spread: 1.6, up: 2, color: 0x9c9a8e, life: 0.7, size: 0.18, gravity: 14, drag: 1 });
        this.add.burst({ x: p.x, y: 1, z: p.z }, this.n(14), { speed: 4, color: 0xe0a040, life: 0.4, size: 0.25 });
        this.game.camera.shake(feel.getaran.perisai);
      }
    });
  }

  /** Dipanggil tiap frame render. */
  update(dt) {
    const g = this.game;
    for (const f of [g.f1, g.f2]) {
      if (!f || !f.rig) continue;
      const tr = this.trails.get(f);
      const rig = f.rig;
      let active = false;
      if (f.state === 'ultimate' && f.ultJejak) { active = true; tr?.setIntensity(feel.jejak.berat.terang); }
      else if (f.state === 'attack' && f.move?.trail && f.ph) {
        // Jejak menurut kelas: berat lebih terang dan bertahan lebih lama setelah fase aktif.
        const fr = f.stateFrame, ph = f.ph;
        const J = feel.jejak[f.move.kelas] || feel.jejak.ringan;
        active = fr >= ph.st - 2 && fr < ph.st + ph.ac + J.sisaFrame;
        tr?.setIntensity(J.terang);
      }
      const kick = f.state === 'attack' && f.move?.tendang && rig.footTip;
      // Pukulan tangan kiri (Tangan Kosong): jejak dari balutan tangan kiri.
      const kiri = !kick && f.state === 'attack' && f.move?.tangan === 'kiri' && rig.weaponTipL;
      const tipObj = kick ? rig.footTip : kiri ? rig.weaponTipL : rig.weaponTip;
      const baseObj = kick ? rig.footBase : kiri ? rig.weaponBaseL : rig.weaponBase;
      if (tr && tipObj && baseObj) {
        // Sumber jejak berganti (kaki ↔ tangan kanan ↔ tangan kiri): jejak lama dihapus agar tidak tersambung melintang.
        if (tr.sumber !== tipObj) { tr.pts.length = 0; tr.sumber = tipObj; }
        // Senjata lentur (rantai): jejak mengikuti ujung & pertengahan rantai yang disimulasikan.
        const flex = !kick && rig.weaponGroup?.userData.flex;
        if (flex?.ready) flex.trailPoints(_t, _b);
        else { tipObj.getWorldPosition(_t); baseObj.getWorldPosition(_b); }
        // Tebasan Lebar (khusus senjata, mis. mandau): ujung jejak diperpanjang searah bilah sebesar tambahan
        // jari-jari hitbox, agar area kena yang lebih luas terlihat.
        const lebar = !kick && f.state === 'attack' ? f.move?.lebar : 0;
        if (lebar > 1) {
          const L = _d.subVectors(_t, _b).length();
          if (L > 1e-4) _t.addScaledVector(_d, (f.move.hitbox.radius * (1 - 1 / lebar)) / L);
        }
        tr.update(_t, _b, active);
      }
      // Cambuk Bara (jurus sapuan): bara berkumpul di tangan, lalu rantai api menyapu busur di depan badan.
      if (f.state === 'attack' && f.move?.sapuan && f.ph) this._sweep(f);
      // Ilmu peringan tubuh: melayang (angin tipis di bawah kaki) dan menukik (Tapak Daun Jatuh: angin tersibak).
      if (f.melayang && Math.random() < 0.7 * (this.quality + 1) / 3) {
        const a = Math.random() * Math.PI * 2, P = f.palette;
        this.add.emit({ pos: { x: f.pos.x + Math.cos(a) * 0.35, y: f.pos.y + 0.05, z: f.pos.z + Math.sin(a) * 0.35 }, vel: { x: Math.cos(a) * 1.4, y: -1.2, z: Math.sin(a) * 1.4 }, life: 0.4, size: 0.14, endSize: 0.02, color: Math.random() < 0.6 ? P.glow : 0xffffff, alpha: 0.7, drag: 2 });
      }
      if (f.state === 'attack' && f.luncur && f.luncur.mendarat < 0 && f.ph && f.stateFrame >= f.ph.st) {
        const P = f.palette;
        for (let i = 0; i < this.n(3); i++) {
          this.add.emit({ pos: { x: f.pos.x + (Math.random() - 0.5) * 0.6, y: f.pos.y + 0.4 + Math.random() * 1.1, z: f.pos.z + (Math.random() - 0.5) * 0.6 }, vel: { x: -f.vel.x * 0.25, y: -f.vel.y * 0.25, z: -f.vel.z * 0.25 }, life: 0.35, size: 0.16, endSize: 0.02, color: i % 2 ? P.glow : 0xffffff, drag: 3 });
        }
      }
      // Diperlambat anak sumpit: bintik pucat (warna jejak sumpit) turun pelan di sekitar badan.
      if (f.lambat > 0 && Math.random() < 0.4 * (this.quality + 1) / 3) {
        const a = Math.random() * Math.PI * 2;
        this.add.emit({ pos: { x: f.pos.x + Math.cos(a) * 0.4, y: f.pos.y + 0.25 + Math.random() * 1.3, z: f.pos.z + Math.sin(a) * 0.4 }, vel: { x: 0, y: -0.7, z: 0 }, life: 0.55, size: 0.1, endSize: 0.02, color: f.lambatWarna ?? 0xe3ebc8, alpha: 0.8 });
      }
      // Debu terseret saat terpental atau ditarik (Kait Tarik celurit: terhuyung sambil meluncur).
      const dragged = f.state === 'knockback' || (f.state === 'stagger' && f.lastPull);
      if (dragged && feel.terpental.debu && Math.hypot(f.vel.x, f.vel.z) > 1.5 && Math.random() < 0.6 * (this.quality + 1) / 3) {
        this.dust.emit({ pos: { x: f.pos.x + (Math.random() - 0.5) * 0.3, y: 0.08, z: f.pos.z + (Math.random() - 0.5) * 0.3 }, vel: { x: -f.vel.x * 0.1, y: 0.8, z: -f.vel.z * 0.1 }, life: 0.5, size: 0.22, endSize: 0.55, color: 0xc8a070, alpha: 0.5, drag: 2 });
      }
      // Perisai Cadas
      const sh = this.shields.get(f);
      if (sh) {
        sh.visible = f.armorFrames > 0;
        if (sh.visible) {
          const t = performance.now() / 1000;
          const fade = Math.min(1, f.armorFrames / 20);
          sh.children.forEach((m, i) => {
            const a = t * 3 + (i / sh.children.length) * Math.PI * 2;
            m.position.set(f.pos.x + Math.cos(a) * 0.95, f.pos.y + 0.6 + (i % 3) * 0.35 + Math.sin(t * 4 + i) * 0.08, f.pos.z + Math.sin(a) * 0.95);
            m.rotation.set(t * 2 + i, t * 3, 0);
            m.scale.setScalar(fade);
          });
          if (Math.random() < 0.3 * this.quality) this.add.emit({ pos: { x: f.pos.x + (Math.random() - 0.5), y: f.pos.y + Math.random() * 1.6, z: f.pos.z + (Math.random() - 0.5) }, vel: { x: 0, y: 1.2, z: 0 }, life: 0.5, size: 0.12, color: 0xe0a040 });
        }
      }
    }
    // Cincin
    for (const r of this.rings) {
      r.t += dt;
      const k = r.t / r.life;
      r.m.scale.setScalar(0.3 + k * r.size);
      r.m.material.opacity = 1 - k;
    }
    this.rings = this.rings.filter((r) => { if (r.t >= r.life) { g.scene.remove(r.m); r.m.material.dispose(); return false; } return true; });
    // Duri batu
    let n = 0;
    for (const s of this.spikeList) {
      s.t += dt;
      if (s.t > s.life) continue;
      const up = Math.min(1, s.t / 0.12);
      const down = s.t > s.life - 0.3 ? (s.life - s.t) / 0.3 : 1;
      const h = s.h * up * down;
      this._p.set(s.x, -0.2, s.z);
      this._q.setFromEuler(new THREE.Euler(s.tx, s.ry, s.tz));
      this._s.set(s.w, Math.max(0.01, h), s.w);
      this._m.compose(this._p, this._q, this._s);
      if (n < this.spikeMax) { this.spikes.setMatrixAt(n, this._m); this.spikeOutline.setMatrixAt(n, this._m); n++; }
    }
    this.spikeList = this.spikeList.filter((s) => s.t <= s.life);
    this.spikes.count = this.spikeOutline.count = n;
    this.spikes.instanceMatrix.needsUpdate = this.spikeOutline.instanceMatrix.needsUpdate = true;

    this.add.update(dt);
    this.dust.update(dt);
  }

  /** Cambuk Bara: rantai api dari tangan kanan ke ujung kapsul sapuan (melengkung sedikit), bara berjatuhan di belakangnya. */
  _sweep(f) {
    const fr = f.stateFrame, { st, ac } = f.ph, P = f.palette;
    const hand = f.rig?.j?.handR;
    if (hand) hand.getWorldPosition(_sh); else f.localToWorld([-0.3, 1.1, 0.4], _sh);
    if (fr < st) {
      if (Math.random() < 0.8) this.add.emit({ pos: _sh, vel: { x: (Math.random() - 0.5) * 1.5, y: 0.8 + Math.random(), z: (Math.random() - 0.5) * 1.5 }, life: 0.25, size: 0.2, endSize: 0.04, color: Math.random() < 0.5 ? P.glow : EMBER });
      return;
    }
    if (fr > st + ac + 2) return;
    f.hitCapsule(f.move, _sa, _sb);
    const n = this.n(12);
    for (let i = 1; i <= n; i++) {
      const t = i / n, sag = Math.sin(t * Math.PI) * 0.25;
      const x = _sh.x + (_sb.x - _sh.x) * t, z = _sh.z + (_sb.z - _sh.z) * t, y = _sh.y + (_sb.y - _sh.y) * t - sag;
      const col = i % 3 === 0 ? EMBER : i % 3 === 1 ? P.glow : P.accent;
      this.add.emit({ pos: { x, y, z }, life: 0.12 + Math.random() * 0.08, size: 0.34 - t * 0.12, endSize: 0.06, color: col });
      if (Math.random() < 0.25) this.add.emit({ pos: { x, y, z }, vel: { x: (Math.random() - 0.5) * 2, y: 1 + Math.random() * 1.5, z: (Math.random() - 0.5) * 2 }, life: 0.45, size: 0.12, endSize: 0.02, color: EMBER, drag: 1 });
    }
    this.add.emit({ pos: _sb, life: 0.18, size: 0.7, endSize: 0.1, color: P.glow });
  }

  /**
   * Rantai api (ilmu) berputar di atas kepala pendekar. Bila senjatanya rantai lentur, bara menempel di titik-titik
   * rantai yang sedang berputar; senjata lain: lengkung titik bara mengelilingi pusat di atas kepala.
   */
  fireWhirl(f, phase, k = 1) {
    const P = f.palette, flex = f.rig?.weaponGroup?.userData.flex;
    if (flex?.ready) {
      const pts = flex.x, m = pts.length - 1;
      for (let i = 2; i <= m; i += 2) {
        const t = i / m, col = i === m ? EMBER : (i >> 1) % 2 ? P.glow : P.accent;
        this.add.emit({ pos: pts[i], life: 0.1, size: (0.16 + 0.2 * t) * (0.5 + 0.5 * k), endSize: 0.04, color: col });
      }
      if (Math.random() < 0.5 * k) this.add.emit({ pos: pts[m], vel: { x: (Math.random() - 0.5) * 2, y: 1.2 + Math.random(), z: (Math.random() - 0.5) * 2 }, life: 0.4, size: 0.12, endSize: 0.02, color: EMBER, drag: 1 });
      return;
    }
    const cx = f.pos.x, cz = f.pos.z, cy = f.pos.y + 2.35;
    const n = this.n(10);
    for (let i = 0; i < n; i++) {
      const a = phase - i * 0.22, r = (0.25 + (i / n) * 1.05) * k;
      const col = i === 0 ? EMBER : i % 2 ? P.glow : P.accent;
      this.add.emit({ pos: { x: cx + Math.cos(a) * r, y: cy - i * 0.02, z: cz + Math.sin(a) * r }, life: 0.1, size: 0.3 * (1 - i / n * 0.5), endSize: 0.05, color: col });
    }
  }

  /** Pusaran api di titik (x, z): bara naik berpilin, asap gelap; k = kekuatan 0–1. */
  vortex(x, z, k, f, phase) {
    const P = f.palette, n = this.n(9 * k);
    for (let i = 0; i < n; i++) {
      const h = Math.random() * 3.6, a = phase * 1.5 + Math.random() * Math.PI * 2;
      const r = (0.45 + h * 0.2 + Math.random() * 0.15) * (0.6 + 0.4 * k);
      const sp = 4 + h * 1.2;
      const col = [P.glow, P.accent, EMBER, DEEP][i % 4];
      this.add.emit({ pos: { x: x + Math.cos(a) * r, y: 0.1 + h, z: z + Math.sin(a) * r }, vel: { x: -Math.sin(a) * sp, y: 2.5 + Math.random() * 2, z: Math.cos(a) * sp }, life: 0.3 + Math.random() * 0.2, size: 0.32 + h * 0.05, endSize: 0.05, color: col, drag: 2 });
    }
    if (Math.random() < 0.35 * k) this.dust.emit({ pos: { x: x + (Math.random() - 0.5) * 1.4, y: 0.2, z: z + (Math.random() - 0.5) * 1.4 }, vel: { x: 0, y: 2.2, z: 0 }, life: 1.0, size: 0.5, endSize: 1.4, color: 0x2a1a14, alpha: 0.4, drag: 0.5 });
  }

  /** Pukulan akhir Pusaran Bara: tiang api menyembur ke atas. */
  firePillar(x, z, f) {
    const P = f.palette;
    for (let i = 0, n = this.n(40); i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.7;
      this.add.emit({ pos: { x: x + Math.cos(a) * r, y: 0.2 + Math.random() * 0.5, z: z + Math.sin(a) * r }, vel: { x: Math.cos(a) * 2, y: 9 + Math.random() * 7, z: Math.sin(a) * 2 }, life: 0.5 + Math.random() * 0.3, size: 0.5, endSize: 0.08, color: [P.glow, P.accent, EMBER][i % 3], drag: 1.5 });
    }
    this.add.emit({ pos: { x, y: 1.4, z }, life: 0.3, size: 3.2, endSize: 0.5, color: 0xffffff, alpha: 0.85 });
    this.dust.burst({ x, y: 0.3, z }, this.n(10), { speed: 3, spread: 1.6, up: 2, color: 0x2a1a14, life: 1.1, size: 0.6, endSize: 1.6, drag: 1.5, alpha: 0.45 });
  }

  /** Kepulan kabut (ilmu kabut) setinggi badan di pos: abu-ungu pucat (palet aksen, ilmu, utama); k = besar. */
  mistPuff(pos, P, k = 1) {
    const cols = [P.accent, P.glow, P.primary];
    for (let i = 0, n = this.n(18 * k); i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.45 * k, sp = 0.6 + Math.random() * 1.4 * k;
      this.dust.emit({
        pos: { x: pos.x + Math.cos(a) * r, y: 0.15 + Math.random() * 1.5, z: pos.z + Math.sin(a) * r },
        vel: { x: Math.cos(a) * sp, y: 0.2 + Math.random() * 0.6, z: Math.sin(a) * sp },
        life: 0.75 + Math.random() * 0.5, size: 0.6 * k, endSize: 1.4 * k, color: cols[i % 3], alpha: 0.65, drag: 2.5,
      });
    }
    this.add.emit({ pos: { x: pos.x, y: 1.0, z: pos.z }, life: 0.22, size: 1.6 * k, endSize: 0.3, color: P.glow, alpha: 0.5 });
  }

  /**
   * Kabut Pekat: gumpalan kabut lebar bergulung rendah di sekitar pusat (lawan) selama adegan; k = tebal 0–1.
   * Partikel tidak diberi garis tepi (CLAUDE.md §3).
   */
  fogBank(c, k, f) {
    if (k <= 0.01) return;
    const P = f.palette, cols = [P.accent, P.glow, P.primary, P.accent];
    for (let i = 0, n = this.n(1.4 * k); i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 6.5;
      this.dust.emit({
        pos: { x: c.x + Math.cos(a) * r, y: 0.1 + Math.random() * 1.3, z: c.z + Math.sin(a) * r },
        vel: { x: -Math.sin(a) * 0.6, y: 0.1, z: Math.cos(a) * 0.6 },
        life: 1.3 + Math.random() * 0.6, size: 1.4 + Math.random(), endSize: 2.6, color: cols[i % 4], alpha: 0.32 * k, drag: 0.6,
      });
    }
  }

  /** Sabetan Kabut Pekat: kabut & cahaya ilmu tersapu melintasi lawan dari arah Nyi Kabut. */
  mistSlash(att, def, last) {
    const P = att.palette;
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    const px = -uz, pz = ux, n = this.n(last ? 26 : 14);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1) - 0.5, y = 1.0 + t * 0.9;
      const x = def.pos.x + px * t * 1.6 - ux * 0.25, z = def.pos.z + pz * t * 1.6 - uz * 0.25;
      this.add.emit({ pos: { x, y, z }, vel: { x: ux * 3, y: 0, z: uz * 3 }, life: 0.18 + Math.random() * 0.1, size: 0.3, endSize: 0.04, color: i % 2 ? P.glow : 0xffffff, drag: 3 });
      if (i % 2 === 0) this.dust.emit({ pos: { x, y, z }, vel: { x: ux * 2.2 + (Math.random() - 0.5), y: 0.3, z: uz * 2.2 + (Math.random() - 0.5) }, life: 0.6, size: 0.4, endSize: 1.1, color: P.accent, alpha: 0.45, drag: 2 });
    }
    if (last) this.ring({ x: def.pos.x, y: 0.05, z: def.pos.z }, P.glow, { size: 6, life: 0.5 });
  }

  /** Ilmu angin: embusan melingkar dari titik pos (kaki) — pusaran titik cahaya ilmu + cincin datar; k = besar. */
  windBurst(pos, P, k = 1) {
    const y0 = pos.y ?? 0;
    for (let i = 0, n = this.n(16 * k); i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, sp = (3 + Math.random() * 2.5) * k;
      this.add.emit({ pos: { x: pos.x + Math.cos(a) * 0.3, y: y0 + 0.12 + Math.random() * 0.3, z: pos.z + Math.sin(a) * 0.3 }, vel: { x: Math.cos(a) * sp - Math.sin(a) * 1.5, y: 0.5, z: Math.sin(a) * sp + Math.cos(a) * 1.5 }, life: 0.32 + Math.random() * 0.2, size: 0.15, endSize: 0.03, color: i % 3 ? P.glow : 0xffffff, drag: 3 });
    }
    this.ring(pos, P.glow, { size: 2.2 * k, life: 0.32, y: y0 + 0.05 });
  }

  /**
   * Jejak angin (Seribu Langkah Angin, luncur): titik-titik cahaya ilmu sepanjang ruas a→b yang bertahan sebentar,
   * sedikit berpilin — lintasan-lintasan yang berurutan membentuk bintang di sekeliling lawan.
   */
  windStreak(a, b, P) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    if (L < 0.05) return;
    const n = Math.min(this.n(14), Math.max(2, Math.ceil(L / 0.22)));
    const px = -dz / L, pz = dx / L;
    for (let i = 0; i < n; i++) {
      const t = (i + Math.random()) / n, s = (Math.random() - 0.5) * 0.5, w = Math.sin(t * Math.PI * 2) * 0.15;
      this.add.emit({
        pos: { x: a.x + dx * t + px * w, y: a.y + dy * t + (Math.random() - 0.5) * 0.35, z: a.z + dz * t + pz * w },
        vel: { x: px * s + dx / L * 0.6, y: 0.25, z: pz * s + dz / L * 0.6 },
        life: 0.55 + Math.random() * 0.4, size: 0.17, endSize: 0.03, color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? P.glow : P.accent, drag: 1.5,
      });
    }
  }

  /** Antisipasi Pamungkas: tenaga berkumpul ke dada pendekar (t = 0→1). */
  gather(f, t) {
    const n = this.n(4);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const r = 2.4 * (1 - t * 0.5);
      const ox = Math.sin(ph) * Math.cos(th) * r, oy = Math.cos(ph) * r * 0.7, oz = Math.sin(ph) * Math.sin(th) * r;
      const life = 0.28;
      this.add.emit({ pos: { x: f.pos.x + ox, y: f.pos.y + 1.1 + oy, z: f.pos.z + oz }, vel: { x: -ox / life, y: -oy / life, z: -oz / life }, life, size: 0.22, endSize: 0.05, color: i % 2 ? 0xffffff : f.palette.glow });
    }
  }

  /** Satu lapis gempa: lingkaran duri batu di sekitar pusat. */
  spikeLayer(cx, cz, radius, count, height) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      this.spikeList.push({ x: cx + Math.cos(a) * radius, z: cz + Math.sin(a) * radius, h: height * (0.7 + Math.random() * 0.6), w: 0.8 + Math.random() * 0.6, ry: Math.random() * 6, tx: (Math.random() - 0.5) * 0.5, tz: (Math.random() - 0.5) * 0.5, t: 0, life: 1.3 });
    }
    this.dust.burst({ x: cx, y: 0.2, z: cz }, this.n(10), { speed: radius * 1.5 + 2, spread: 1.6, up: 1.5, color: 0x9a8070, life: 0.7, size: 0.35, endSize: 0.8, drag: 2, alpha: 0.6 });
  }
}

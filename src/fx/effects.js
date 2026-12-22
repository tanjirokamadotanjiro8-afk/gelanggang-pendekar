// Pengelola efek visual: partikel benturan, cincin kejut, perisai batu, jejak senjata, adegan Pamungkas, kabut,
// gelombang kejut tenaga dalam, retakan lantai & lempeng tanah (Tapak Gunung).
import * as THREE from 'three';
import { ParticleSystem } from './particles.js';
import { WeaponTrail } from './trails.js';
import { makeToon, smoothNormalGeometry, outlineMat } from './toon.js';
import { feel } from '../combat/tuning.js';
import { percikAir, rayap, remasan, sapuanEkor, kelapaPecah, kerikilJatuh } from './efekMakhluk.js';

const _t = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sh = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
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
    this.rings = []; this.ringPool = [];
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
    // Tapak Gunung: retakan lantai bercahaya (alur gelap + cahaya ilmu aditif; instanced, tanpa garis tepi) dan
    // lempeng tanah arena yang mencuat atau terlempar (toon + garis tepi, instanced).
    const retakGeo = new THREE.PlaneGeometry(1, 1);
    retakGeo.rotateX(-Math.PI / 2);
    this.retakMax = 180;
    const retakMat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, ...o });
    this.retakAlur = new THREE.InstancedMesh(retakGeo, retakMat({ color: 0x3a2414, opacity: 0.85, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), this.retakMax);
    this.retakPendar = new THREE.InstancedMesh(retakGeo, retakMat({ color: 0xffffff, blending: THREE.AdditiveBlending, polygonOffsetFactor: -2, polygonOffsetUnits: -3 }), this.retakMax);
    this.retakCahaya = new THREE.InstancedMesh(retakGeo, retakMat({ color: 0xffffff, blending: THREE.AdditiveBlending, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), this.retakMax);
    for (const m of [this.retakAlur, this.retakPendar, this.retakCahaya]) { m.count = 0; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); }
    this.retak = null;
    const slabGeo = new THREE.BoxGeometry(1, 1, 1);
    this.lempengMax = 64;
    this.lempengMesh = new THREE.InstancedMesh(slabGeo, makeToon({ color: 0xb98b57, fog: false }), this.lempengMax);
    this.lempengGaris = new THREE.InstancedMesh(smoothNormalGeometry(slabGeo), outlineMat(1.4, false), this.lempengMax);
    this.lempengMesh.count = 0; this.lempengGaris.count = 0;
    this.lempengMesh.frustumCulled = this.lempengGaris.frustumCulled = false;
    scene.add(this.lempengMesh, this.lempengGaris);
    this.lempengList = [];
    // Amuk Alas: potongan batang pohon yang pecah (ikut dihitung di _lempengUpdate; warna dari palet saat dipakai).
    const kayuGeo = new THREE.CylinderGeometry(0.5, 0.56, 1, 7);
    this.kayuMax = 12;
    this.kayuMesh = new THREE.InstancedMesh(kayuGeo, makeToon({ color: 0x5e4a32, fog: false }), this.kayuMax);
    this.kayuGaris = new THREE.InstancedMesh(smoothNormalGeometry(kayuGeo), outlineMat(1.4, false), this.kayuMax);
    this.kayuMesh.count = 0; this.kayuGaris.count = 0;
    this.kayuMesh.frustumCulled = this.kayuGaris.frustumCulled = false;
    scene.add(this.kayuMesh, this.kayuGaris);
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
    this.lempengList.length = 0;
    this.retak = null;
    this.retakAlur.count = this.retakPendar.count = this.retakCahaya.count = 0;
    this.lempengMesh.count = this.lempengGaris.count = 0;
    this.kayuMesh.count = this.kayuGaris.count = 0;
  }

  /**
   * Cincin siap pakai (ujung simpanan). Cincin dipakai ulang, bukan dibuang: material baru tiap pukulan membuat shader-nya
   * dikompilasi ulang (HP tersendat). Cincin pipih cukup digambar sekali (forceSinglePass).
   */
  cincin() {
    if (!this.ringPool.length) this.ringPool.push(new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false })));
    return this.ringPool[this.ringPool.length - 1];
  }

  /** Cincin melebar sampai jari-jari 0,3 + size m selama life dtk; pudar = pangkat pemudaran (besar = terang sampai akhir). */
  ring(pos, color, { size = 3, life = 0.35, y = 0.05, flat = true, additive = true, hadap = null, alpha = 1, pudar = 1 } = {}) {
    const m = this.cincin(), M = m.material;
    this.ringPool.pop();
    M.color.set(color); M.opacity = 1; M.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    m.position.set(pos.x, flat ? y : pos.y, pos.z);
    // hadap = arah tegak lurus bidang cincin (gelombang kejut yang melaju), selain itu menghadap kamera.
    if (flat) m.rotation.set(-Math.PI / 2, 0, 0); // cincin bekas pakai: putaran lamanya ditimpa seluruhnya
    else if (hadap) m.lookAt(pos.x + hadap.x, pos.y + (hadap.y || 0), pos.z + hadap.z);
    else m.lookAt(this.game.camera.cam.position);
    m.renderOrder = 6;
    this.game.scene.add(m);
    this.rings.push({ m, t: 0, life, size, alpha, pudar });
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
      else if (e.kind === 'bongkah') this.bongkahPecah(e.pos, e.palette);
      else if (e.kind === 'air') percikAir(this, e.pos, e.palette, 0.8);
      else if (e.kind === 'kelapa') kelapaPecah(this, e.pos, e.palette);
      else if (e.kind === 'kerikil') kerikilJatuh(this, e.pos, e.palette);
      else if (e.kind === 'apiKejar' || e.kind === 'letik') this.apiPucat(e.pos, e.palette, e.kind === 'letik' ? 0.5 : 0.7);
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
    // Terkaman (Genderuwo): tanah tersibak saat melompat dan saat mendarat, tanpa cahaya angin.
    g.on('terkam', (e) => this.dust.burst({ x: e.f.pos.x, y: 0.12, z: e.f.pos.z }, this.n(10), { speed: 2.8, spread: 1.4, color: 0xc8a070, life: 0.5, size: 0.3, endSize: 0.7, drag: 3, alpha: 0.55 }));
    g.on('luncur', (e) => e.f.def.unsur === 'angin' && this.add.emit({ pos: { x: e.dari.x, y: e.dari.y + 1.0, z: e.dari.z }, life: 0.18, size: 1.2, endSize: 0.1, color: e.f.palette.glow, alpha: 0.8 }));
    g.on('luncurMendarat', (e) => {
      if (e.f.def.unsur === 'angin') this.windBurst(e.pos, e.f.palette, 1.2);
      this.dust.burst({ x: e.pos.x, y: 0.12, z: e.pos.z }, this.n(e.f.besar ? 18 : 10), { speed: 3, spread: 1.4, color: 0xc8a070, life: 0.55, size: 0.3, endSize: 0.7, drag: 3, alpha: 0.55 });
      this.game.camera.shake(feel.getaran.jatuhKeras);
    });
    g.on('land', (e) => {
      const p = e.f.pos, B = e.f.besar ? 1.6 : 1;
      this.dust.burst({ x: p.x, y: 0.1, z: p.z }, this.n((e.hard ? 16 : 6) * B), { speed: (e.hard ? 3.5 : 2) * B, spread: 1.4, color: 0xc8a070, life: 0.6, size: 0.3 * B, endSize: 0.6 * B, drag: 3, alpha: 0.6 });
      if (e.hard || e.f.besar) this.game.camera.shake(feel.getaran.jatuhKeras);
    });
    // Makhluk besar: cengkeraman (debu tersentak), bantingan (tanah retak terangkat di sekeliling lawan).
    g.on('grab', (e) => {
      this.add.emit({ pos: e.pos, life: 0.14, size: 1.1, endSize: 0.2, color: 0xffffff, alpha: 0.8 });
      this.dust.burst({ x: e.def.pos.x, y: 0.15, z: e.def.pos.z }, this.n(8), { speed: 2.5, spread: 1.4, color: 0xc8a070, life: 0.45, size: 0.26, endSize: 0.6, drag: 3, alpha: 0.55 });
    });
    g.on('banting', (e) => this.hantamTanah(e.pos, e.att.palette, 0.8));
    // Lilitan Naga: remasan memeras air; lontaran terakhir memercik ke segala arah.
    g.on('hit', (e) => { if (e.remas) remasan(this, e.pos, e.att.palette); });
    g.on('lontar', (e) => { const p = { x: e.pos.x, y: 1.0, z: e.pos.z }; remasan(this, p, e.att.palette, 1.8); percikAir(this, p, e.att.palette, 1.4, e.att.forward(_d)); });
    g.on('bolaLepas', (e) => this.apiPucat(e.pos, e.f.palette, 0.35));
    g.on('step', (e) => {
      const p = e.f.pos;
      if (e.f.def.bentuk === 'ular') { rayap(this, e.f); return; }
      if (e.f.besar) { // derap raksasa: kepulan debu di telapak yang mendarat
        const s = Math.sin(e.f.walkPhase) >= 0 ? 1 : -1, q = e.f.localToWorld([s * 0.3, 0.08, 0.25], _t);
        this.dust.burst(q, this.n(5), { speed: 1.6, spread: 1.5, color: 0xc8a070, life: 0.5, size: 0.28, endSize: 0.7, drag: 3, alpha: 0.5 });
        return;
      }
      if (!e.run || this.quality < 1) return;
      this.dust.emit({ pos: { x: p.x, y: 0.08, z: p.z }, vel: { x: -e.f.vel.x * 0.1, y: 0.6, z: -e.f.vel.z * 0.1 }, life: 0.45, size: 0.22, endSize: 0.5, color: 0xc8a070, alpha: 0.5, drag: 2 });
    });
    g.on('active', (e) => {
      const f = e.f;
      if (e.move.rendah) { // Sapuan Ekor dilepas: cincin debu di sekeliling badan
        this.ring(f.pos, 0xc8a070, { size: e.move.sapuan.jari, life: 0.32, additive: false, alpha: 0.6 });
        this.game.camera.shake(feel.getaran.sapuanEkor);
      } else if (e.move.sapuan && f.rig?.j?.handR) {
        // Cambuk Bara dilepas: kilat api di tangan.
        f.rig.j.handR.getWorldPosition(_t);
        this.add.emit({ pos: _t, life: 0.16, size: 1.2, endSize: 0.1, color: 0xffffff, alpha: 0.85 });
        this.ring(_t, f.palette.glow, { size: 1.6, flat: false, life: 0.2 });
      }
      if (e.move.dorong) {
        // Tapak Dorong dilepas: kilat di depan kedua telapak + cincin tegak yang menghadap arah dorongan.
        const P = f.palette, fwd = f.forward(_d);
        f.localToWorld([0, e.move.hitbox.offset[1], 0.55], _t);
        this.add.emit({ pos: _t, life: 0.14, size: 0.8, endSize: 0.15, color: P.glow, alpha: 0.6 });
        this.ring(_t, P.glow, { size: 1.3, flat: false, hadap: fwd, life: 0.22, alpha: 0.8 });
        this.add.burst(_t, this.n(10), { speed: 4.5, color: P.glow, life: 0.28, size: 0.14, drag: 3 });
        this.game.camera.shake(feel.getaran.tapakDorong);
      }
      if (e.move.hentak) this._hentakKaki(f, e.move);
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
      if (f.hover) this._kobar(f, dt);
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
      // Sapuan Ekor (sapuan rendah): debu & air terseret di sepanjang ekor.
      if (f.state === 'attack' && f.move?.sapuan && f.ph) { if (f.move.rendah) sapuanEkor(this, f); else this._sweep(f); }
      // Tapak Dorong (jurus dorong): tenaga berkumpul di telapak, lalu gelombang kejut melaju di depan badan.
      if (f.state === 'attack' && f.move?.dorong && f.ph) this._gelombang(f);
      // Hentak Bumi (jurus hentak): gelombang tanah melebar dari kaki yang menghentak.
      if (f.state === 'attack' && f.move?.hentak && f.ph) this._gelombangTanah(f);
      // Ilmu peringan tubuh: melayang (angin tipis di bawah kaki) dan menukik (Tapak Daun Jatuh: angin tersibak).
      if (f.melayang && Math.random() < 0.7 * (this.quality + 1) / 3) {
        const a = Math.random() * Math.PI * 2, P = f.palette;
        this.add.emit({ pos: { x: f.pos.x + Math.cos(a) * 0.35, y: f.pos.y + 0.05, z: f.pos.z + Math.sin(a) * 0.35 }, vel: { x: Math.cos(a) * 1.4, y: -1.2, z: Math.sin(a) * 1.4 }, life: 0.4, size: 0.14, endSize: 0.02, color: Math.random() < 0.6 ? P.glow : 0xffffff, alpha: 0.7, drag: 2 });
      }
      if (f.state === 'attack' && f.luncur && f.luncur.mendarat < 0 && f.ph && f.stateFrame >= f.ph.st && f.def.unsur === 'angin') {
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
      r.m.material.opacity = (r.alpha ?? 1) * (1 - (r.pudar === 1 ? k : Math.pow(k, r.pudar)));
    }
    this.rings = this.rings.filter((r) => { if (r.t >= r.life) { g.scene.remove(r.m); this.ringPool.push(r.m); return false; } return true; });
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
    this._retakUpdate(dt);
    this._lempengUpdate(dt);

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
      const r = 2.4 * (1 - t * 0.5) * Math.sqrt(f.ukuran);
      const ox = Math.sin(ph) * Math.cos(th) * r, oy = Math.cos(ph) * r * 0.7, oz = Math.sin(ph) * Math.sin(th) * r;
      const life = 0.28;
      this.add.emit({ pos: { x: f.pos.x + ox, y: f.pos.y + 1.1 * f.ukuran + oy, z: f.pos.z + oz }, vel: { x: -ox / life, y: -oy / life, z: -oz / life }, life, size: 0.22, endSize: 0.05, color: i % 2 ? 0xffffff : f.palette.glow });
    }
  }

  /**
   * Tapak Dorong: tenaga berkumpul di kedua telapak selama ancang-ancang; pada frame aktif, cincin tegak di ujung
   * kapsul gelombang (yang memanjang, lihat Fighter.hitCapsule) + riak cahaya di sepanjang jalur dan debu di tanah.
   */
  _gelombang(f) {
    const fr = f.stateFrame, { st, ac } = f.ph, P = f.palette;
    if (fr < st - 8 || fr > st + ac + 1) return;
    if (fr < st) {
      for (const h of [f.rig?.j?.handR, f.rig?.j?.handL]) {
        if (!h || Math.random() > 0.6) continue;
        h.getWorldPosition(_t);
        const a = Math.random() * Math.PI * 2, r = 0.35;
        this.add.emit({ pos: { x: _t.x + Math.cos(a) * r, y: _t.y + (Math.random() - 0.5) * 0.4, z: _t.z + Math.sin(a) * r }, vel: { x: -Math.cos(a) * r / 0.18, y: 0, z: -Math.sin(a) * r / 0.18 }, life: 0.18, size: 0.16, endSize: 0.04, color: Math.random() < 0.6 ? P.glow : 0xffffff });
      }
      return;
    }
    if (f._gelFr === fr) return; // satu cincin per frame logika
    f._gelFr = fr;
    f.hitCapsule(f.move, _sa, _sb);
    const fwd = f.forward(_d), k = (fr - st + 1) / Math.max(1, ac);
    this.ring(_sb, P.glow, { size: 0.7 + 0.5 * k, flat: false, hadap: fwd, life: 0.22, alpha: 0.7 });
    for (let i = 0, n = this.n(3); i < n; i++) {
      const t = Math.random(), a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.35;
      // riak di tepi gelombang (bukan di porosnya) agar bentuk cincin tetap terbaca
      this.add.emit({ pos: { x: _sa.x + (_sb.x - _sa.x) * t + fwd.z * Math.cos(a) * r, y: _sa.y + Math.sin(a) * r, z: _sa.z + (_sb.z - _sa.z) * t - fwd.x * Math.cos(a) * r }, vel: { x: fwd.x * 5, y: 0, z: fwd.z * 5 }, life: 0.16, size: 0.14, endSize: 0.02, color: P.glow, alpha: 0.8, drag: 4 });
    }
    this.dust.emit({ pos: { x: _sb.x, y: 0.1, z: _sb.z }, vel: { x: fwd.x * 3, y: 0.8, z: fwd.z * 3 }, life: 0.45, size: 0.3, endSize: 0.8, color: 0xc8a070, alpha: 0.45, drag: 2.5 });
  }

  /**
   * Tapak Gunung: retakan bercahaya menjalar di lantai dari titik a (telapak) ke b (lawan; bila meleset: ke depan),
   * bercabang, dengan bintang retak di sekitar telapak dan lawan. Ruas muncul berurutan menurut jaraknya dari a
   * (`laju` m/dtk); cahayanya berdenyut tiap hantaman (retakDenyut) dan memudar setelah adegan (retakSelesai).
   */
  retakJalar(a, b, P, { laju = 9, bintangB = true } = {}) {
    const segs = [], R = Math.random, max = this.retakMax;
    const add = (ax, az, bx, bz, d0, w) => { if (segs.length < max) segs.push({ ax, az, bx, bz, d0, d1: d0 + Math.hypot(bx - ax, bz - az), w }); };
    const jalur = (x, z, ang, L, d, w, n) => {
      for (let i = 0; i < n; i++) {
        const a2 = ang + (R() - 0.5) * 0.7, l = L / n;
        const nx = x + Math.sin(a2) * l, nz = z + Math.cos(a2) * l;
        add(x, z, nx, nz, d, w * (1 - 0.45 * i / n));
        d += l; x = nx; z = nz;
      }
    };
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L, dir = Math.atan2(dx, dz);
    const n = Math.max(3, Math.round(L / 0.45));
    const pts = [[a.x, a.z, 0]];
    for (let i = 1; i <= n; i++) {
      const t = i / n, j = i === n ? 0 : (i % 2 ? 1 : -1) * (0.1 + R() * 0.22);
      const x = a.x + dx * t + px * j, z = a.z + dz * t + pz * j, [x0, z0, d0] = pts[i - 1];
      add(x0, z0, x, z, d0, 1);
      pts.push([x, z, d0 + Math.hypot(x - x0, z - z0)]);
    }
    for (let i = 1; i < pts.length - 1; i++) {
      if (R() > 0.6) continue;
      const side = R() < 0.5 ? 1 : -1;
      jalur(pts[i][0], pts[i][1], dir + side * (0.5 + R() * 0.7), 0.45 + R() * 0.6, pts[i][2], 0.6, 2);
    }
    for (let k = 0; k < 6; k++) jalur(a.x, a.z, (k / 6) * Math.PI * 2 + R() * 0.5, 0.3 + R() * 0.35, 0, 0.7, 2);
    const Lj = pts[pts.length - 1][2];
    if (bintangB) for (let k = 0; k < 8; k++) jalur(b.x, b.z, (k / 8) * Math.PI * 2 + R() * 0.4, 0.9 + R() * 0.8, Lj, 0.85, 3);
    this.retak = { segs, t: 0, laju, P, kilat: 1, pudar: -1 };
  }

  /** Cahaya retakan menyala terang sesaat (denyut Tapak Gunung). */
  retakDenyut(k = 1) { if (this.retak) this.retak.kilat = Math.max(this.retak.kilat, k); }

  /** Retakan memudar (setelah adegan Pamungkas). */
  retakSelesai() { if (this.retak && this.retak.pudar < 0) this.retak.pudar = 0; }

  _retakUpdate(dt) {
    const R = this.retak;
    if (!R) return;
    R.t += dt;
    R.kilat *= Math.exp(-dt * 5);
    let fade = 1;
    if (R.pudar >= 0) { R.pudar += dt; fade = Math.max(0, 1 - R.pudar / 1.6); }
    const reach = R.t * R.laju;
    let n = 0;
    const vis = [];
    for (const s of R.segs) {
      if (reach <= s.d0) continue;
      const k = Math.min(1, (reach - s.d0) / Math.max(1e-3, s.d1 - s.d0));
      const ex = s.ax + (s.bx - s.ax) * k, ez = s.az + (s.bz - s.az) * k;
      const len = Math.hypot(ex - s.ax, ez - s.az);
      if (len < 1e-3) continue;
      this._q.setFromAxisAngle(_UP, Math.atan2(ex - s.ax, ez - s.az));
      this._p.set((s.ax + ex) / 2, 0.028, (s.az + ez) / 2);
      this._s.set(0.11 * s.w, 1, len + 0.04);
      this._m.compose(this._p, this._q, this._s); this.retakAlur.setMatrixAt(n, this._m);
      this._s.set(0.3 * s.w, 1, len + 0.16);
      this._m.compose(this._p, this._q, this._s); this.retakPendar.setMatrixAt(n, this._m);
      this._s.set(0.045 * s.w, 1, len + 0.02);
      this._m.compose(this._p, this._q, this._s); this.retakCahaya.setMatrixAt(n, this._m);
      vis.push(s);
      n++;
    }
    this.retakAlur.count = this.retakPendar.count = this.retakCahaya.count = n;
    for (const m of [this.retakAlur, this.retakPendar, this.retakCahaya]) m.instanceMatrix.needsUpdate = true;
    const glow = (0.55 + 0.9 * R.kilat) * fade;
    this.retakCahaya.material.color.setHex(R.P.glow).multiplyScalar(glow);
    this.retakPendar.material.color.setHex(R.P.glow).multiplyScalar(0.3 * glow);
    this.retakAlur.material.opacity = 0.85 * fade;
    // Bintik cahaya naik dari celah retakan.
    if (vis.length && fade > 0.3 && Math.random() < (0.5 + R.kilat) * (this.quality + 1) / 3) {
      const s = vis[(Math.random() * vis.length) | 0], t = Math.random();
      this.add.emit({ pos: { x: s.ax + (s.bx - s.ax) * t, y: 0.05, z: s.az + (s.bz - s.az) * t }, vel: { x: 0, y: 1.2 + Math.random() * 1.5, z: 0 }, life: 0.45, size: 0.12, endSize: 0.02, color: R.P.glow, drag: 1 });
    }
    if (fade <= 0) { this.retak = null; this.retakAlur.count = this.retakPendar.count = this.retakCahaya.count = 0; }
  }

  /**
   * Lempeng tanah arena di (x, z): mode 'sentak' = terangkat miring menjauhi pusat (cx, cz) lalu tertahan mencuat;
   * 'lontar' = terlempar ke atas sambil berputar, lalu jatuh. lama = pengali umur lempeng.
   */
  lempeng(x, z, mode, cx, cz, lama = 1) {
    if (this.lempengList.length >= this.lempengMax) return;
    const R = Math.random, arah = Math.atan2(x - cx, z - cz), lontar = mode === 'lontar';
    this.lempengList.push({
      x, z, y: lontar ? 0.02 : -0.12, ry: R() * Math.PI, mode, t: 0, life: lontar ? 1.4 : (1.5 + R() * 0.4) * lama,
      w: 0.36 + R() * 0.3, d: 0.32 + R() * 0.28, h: 0.12 + R() * 0.06, tilt: 0.25 + R() * 0.35, arah,
      vx: lontar ? Math.sin(arah) * (1 + R() * 2.2) : 0, vz: lontar ? Math.cos(arah) * (1 + R() * 2.2) : 0, vy: lontar ? 6 + R() * 4 : 0,
      rx: 0, rz: 0, avx: lontar ? (R() - 0.5) * 12 : 0, avz: lontar ? (R() - 0.5) * 12 : 0,
    });
  }

  /** Potongan kayu di sepanjang batang pohon yang pecah: terlempar berputar, jatuh, lalu tergeletak sebentar. */
  kayu(batang, P) {
    this.kayuMesh.material.color.set(P.primary);
    const N = [6, 8, 10][this.quality], R = Math.random;
    for (let i = 0; i < N && i < this.kayuMax; i++) {
      const p = _t.set(0, 0.2 + 2.5 * (i + 0.5) / N, 0).applyMatrix4(batang.matrixWorld), a = R() * Math.PI * 2, v = 1.2 + R() * 2.4;
      this.lempengList.push({
        kayu: true, mode: 'lontar', x: p.x, y: Math.max(0.2, p.y), z: p.z, ry: R() * Math.PI, t: 0, life: 1.7, w: 0.2 + R() * 0.12, d: 0.2 + R() * 0.12, h: 0.32 + R() * 0.4,
        vx: Math.sin(a) * v, vz: Math.cos(a) * v, vy: 3.5 + R() * 4, rx: R() * 3, rz: R() * 3, avx: (R() - 0.5) * 14, avz: (R() - 0.5) * 14,
      });
    }
  }

  _lempengUpdate(dt) {
    let n = 0, nk = 0;
    for (const s of this.lempengList) {
      s.t += dt;
      if (s.t > s.life) continue;
      let y;
      if (s.mode === 'lontar') {
        s.vy -= 20 * dt; s.y += s.vy * dt; s.x += s.vx * dt; s.z += s.vz * dt; s.rx += s.avx * dt; s.rz += s.avz * dt;
        if (s.kayu && s.y < 0.12 && s.vy < 0) { s.y = 0.12; s.vy *= -0.3; s.vx *= 0.6; s.vz *= 0.6; s.avx *= 0.35; s.avz *= 0.35; }
        if (s.y < -0.3) { s.t = s.life + 1; continue; }
        y = s.y;
        this._q.setFromEuler(_e.set(s.rx, s.ry, s.rz));
      } else {
        const t = s.t;
        y = t < 0.09 ? -0.12 + 0.32 * (t / 0.09) : t < 0.24 ? 0.2 - 0.16 * ((t - 0.09) / 0.15) : 0.04;
        if (t > s.life - 0.35) y -= 0.3 * (t - (s.life - 0.35)) / 0.35;
        _ax.set(Math.cos(s.arah), 0, -Math.sin(s.arah));
        this._q.setFromAxisAngle(_ax, -s.tilt * Math.min(1, t / 0.09));
        this._q.multiply(_q2.setFromAxisAngle(_UP, s.ry));
      }
      this._p.set(s.x, y, s.z);
      this._s.set(s.w, s.h, s.d);
      if (s.kayu) {
        if (nk >= this.kayuMax) continue;
        this._s.multiplyScalar(Math.min(1, (s.life - s.t) / 0.25)); // menyusut sebelum hilang
        this._m.compose(this._p, this._q, this._s);
        this.kayuMesh.setMatrixAt(nk, this._m); this.kayuGaris.setMatrixAt(nk++, this._m);
        continue;
      }
      this._m.compose(this._p, this._q, this._s);
      this.lempengMesh.setMatrixAt(n, this._m); this.lempengGaris.setMatrixAt(n, this._m);
      n++;
    }
    this.lempengList = this.lempengList.filter((s) => s.t <= s.life);
    this.lempengMesh.count = this.lempengGaris.count = n;
    this.lempengMesh.instanceMatrix.needsUpdate = this.lempengGaris.instanceMatrix.needsUpdate = true;
    if (nk || this.kayuMesh.count) {
      this.kayuMesh.count = this.kayuGaris.count = nk;
      this.kayuMesh.instanceMatrix.needsUpdate = this.kayuGaris.instanceMatrix.needsUpdate = true;
    }
  }

  /** Tapak Gunung — ancang-ancang: tenaga berkumpul ke telapak kanan yang diangkat (t = 0→1). */
  tapakKumpul(f, t) {
    const h = f.rig?.j?.handR;
    if (!h) return;
    h.getWorldPosition(_t);
    const P = f.palette;
    for (let i = 0, n = this.n(2); i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = (Math.random() - 0.5) * 2, r = 0.9 - 0.4 * t;
      const ox = Math.cos(a) * r, oy = b * r * 0.6, oz = Math.sin(a) * r, life = 0.22;
      this.add.emit({ pos: { x: _t.x + ox, y: _t.y + oy, z: _t.z + oz }, vel: { x: -ox / life, y: -oy / life, z: -oz / life }, life, size: 0.18, endSize: 0.05, color: i % 2 ? 0xffffff : P.glow });
    }
    this.add.emit({ pos: _t, life: 0.08, size: 0.35 + 0.5 * t, endSize: 0.1, color: P.glow, alpha: 0.8 });
  }

  /** Tapak Gunung — telapak menghantam lantai di pos: kilat, cincin datar, debu, lempeng kecil mencuat. */
  tapakHentak(pos, P) {
    this.add.emit({ pos: { x: pos.x, y: 0.35, z: pos.z }, life: 0.22, size: 2.4, endSize: 0.3, color: 0xffffff, alpha: 0.9 });
    this.ring({ x: pos.x, y: 0.06, z: pos.z }, P.glow, { size: 3.2, life: 0.45, y: 0.06 });
    this.ring({ x: pos.x, y: 0.07, z: pos.z }, 0xffffff, { size: 2.0, life: 0.25, y: 0.07 });
    this.add.burst({ x: pos.x, y: 0.3, z: pos.z }, this.n(16), { speed: 5, color: P.glow, life: 0.4, size: 0.2, drag: 3 });
    this.dust.burst({ x: pos.x, y: 0.15, z: pos.z }, this.n(14), { speed: 4, spread: 1.6, up: 1.2, color: 0xc8a070, life: 0.7, size: 0.35, endSize: 0.9, drag: 2.5, alpha: 0.6 });
    for (let i = 0, n = this.n(5); i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, r = 0.45 + Math.random() * 0.3;
      this.lempeng(pos.x + Math.sin(a) * r, pos.z + Math.cos(a) * r, 'sentak', pos.x, pos.z);
    }
  }

  /** Tapak Gunung — denyut ke-i di bawah lawan (c): retakan menyala, lempeng di sekelilingnya tersentak naik. */
  tapakDenyut(c, i, P) {
    this.retakDenyut(1);
    this.ring({ x: c.x, y: 0.06, z: c.z }, P.glow, { size: 3 + i * 0.5, life: 0.35, y: 0.06 });
    for (let k = 0, n = this.n(6 + i); k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.5, r = 0.75 + Math.random() * 0.7;
      this.lempeng(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 'sentak', c.x, c.z);
    }
    this.dust.burst({ x: c.x, y: 0.15, z: c.z }, this.n(10), { speed: 3, spread: 1.6, up: 1, color: 0xc8a070, life: 0.6, size: 0.3, endSize: 0.8, drag: 2.5, alpha: 0.55 });
    for (let k = 0, n = this.n(14); k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.4;
      this.add.emit({ pos: { x: c.x + Math.sin(a) * r, y: 0.05, z: c.z + Math.cos(a) * r }, vel: { x: 0, y: 2.5 + Math.random() * 3, z: 0 }, life: 0.4, size: 0.2, endSize: 0.03, color: k % 3 ? P.glow : 0xffffff, drag: 1.5 });
    }
  }

  /** Tapak Gunung — lantai di bawah lawan (c) meledak: lempeng terlempar, tiang cahaya, debu tebal. */
  tapakLedak(c, P) {
    this.retakDenyut(1.4);
    for (let k = 0, n = this.n(12); k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = 0.15 + Math.random() * 0.8;
      this.lempeng(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, 'lontar', c.x, c.z);
    }
    for (let i = 0, n = this.n(36); i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.6;
      this.add.emit({ pos: { x: c.x + Math.cos(a) * r, y: 0.15, z: c.z + Math.sin(a) * r }, vel: { x: Math.cos(a) * 1.5, y: 8 + Math.random() * 7, z: Math.sin(a) * 1.5 }, life: 0.5 + Math.random() * 0.3, size: 0.42, endSize: 0.06, color: i % 3 ? P.glow : 0xffffff, drag: 1.5 });
    }
    this.add.emit({ pos: { x: c.x, y: 1.0, z: c.z }, life: 0.3, size: 3.0, endSize: 0.4, color: 0xffffff, alpha: 0.85 });
    this.ring({ x: c.x, y: 0.06, z: c.z }, P.glow, { size: 7, life: 0.55, y: 0.06 });
    this.dust.burst({ x: c.x, y: 0.3, z: c.z }, this.n(16), { speed: 4.5, spread: 1.6, up: 2.5, color: 0xc8a070, life: 1.0, size: 0.45, endSize: 1.3, drag: 2, alpha: 0.6 });
  }

  /** Tapak Gunung — hantaman telapak penutup di udara (pos), searah dir: kilat + cincin tegak + percik ilmu. */
  tapakPukul(pos, dir, P) {
    this.add.emit({ pos, life: 0.25, size: 2.6, endSize: 0.3, color: 0xffffff, alpha: 0.9 });
    this.ring(pos, P.glow, { size: 3.2, flat: false, hadap: dir, life: 0.35 });
    this.ring(pos, 0xffffff, { size: 1.8, flat: false, hadap: dir, life: 0.22 });
    this.add.burst(pos, this.n(30), { speed: 9, color: P.glow, life: 0.4, size: 0.24, drag: 3 });
  }

  /** Hentak Bumi, kaki menghantam: tanah di bawah telapak pecah dan cincin gelombang mulai melebar. */
  _hentakKaki(f, m) {
    const H = m.hentak, P = f.palette, kaki = f.localToWorld([0.25, 0, 0.5], _t);
    const lama = (H.jari - 0.2) / ((H.jari - H.dari) / (f.ph.ac / 60)); // cincin seiring laju gelombang
    this.ring(f.pos, P.glow, { size: H.jari - 0.2, life: lama, y: 0.07, alpha: 0.35, pudar: 4 });
    this.ring(f.pos, 0xc8a070, { size: H.jari - 0.5, life: lama, y: 0.05, alpha: 0.9, pudar: 4, additive: false });
    for (let k = 0, n = this.n(6); k < n; k++) {
      const a = Math.random() * Math.PI * 2, r = 0.2 + Math.random() * 0.4;
      this.lempeng(kaki.x + Math.sin(a) * r, kaki.z + Math.cos(a) * r, 'lontar', kaki.x, kaki.z);
    }
    this.dust.burst({ x: kaki.x, y: 0.2, z: kaki.z }, this.n(16), { speed: 4, spread: 1.6, up: 1.6, color: 0xc8a070, life: 0.7, size: 0.4, endSize: 1.0, drag: 2.5, alpha: 0.6 });
  }

  /**
   * Hentak Bumi, tiap frame aktif: gundukan tanah terangkat di lingkaran gelombang (jari-jari sama dengan hitbox di
   * CombatSystem._hentak) bersama debu dan sobekan lumut.
   */
  _gelombangTanah(f) {
    const fr = f.stateFrame, { st, ac } = f.ph, H = f.move.hentak, P = f.palette;
    if (fr < st || fr >= st + ac || f._hentakFr === fr) return; // sekali per frame logika
    f._hentakFr = fr;
    const p = Math.min(1, (fr - st + 1) / ac), R = H.dari + (H.jari - H.dari) * p, n = this.n(3 + 3 * p);
    for (let k = 0; k < n; k++) {
      const a = fr * 2.4 + (k / n) * Math.PI * 2 + Math.random() * 0.3, x = f.pos.x + Math.sin(a) * R, z = f.pos.z + Math.cos(a) * R;
      this.lempeng(x, z, 'sentak', f.pos.x, f.pos.z, 0.42);
      this.dust.emit({ pos: { x, y: 0.12, z }, vel: { x: Math.sin(a) * 2.2, y: 1.6, z: Math.cos(a) * 2.2 }, life: 0.45, size: 0.3, endSize: 0.8, color: 0xc8a070, alpha: 0.5, drag: 3 });
      if (k % 2 === 0) this.dust.emit({ pos: { x, y: 0.15, z }, vel: { x: Math.sin(a) * 1.5, y: 3 + Math.random() * 1.5, z: Math.cos(a) * 1.5 }, life: 0.6, size: 0.13, endSize: 0.08, color: P.secondary, gravity: 11, alpha: 1 });
    }
  }

  /** Benda sangat berat menghantam tanah di pos (bantingan, batang Amuk Alas): lempeng tersentak, debu, cincin; k = besar. */
  hantamTanah(pos, P, k = 1) {
    this.ring({ x: pos.x, y: 0.06, z: pos.z }, 0xc8a070, { size: 3.2 * k, life: 0.4, y: 0.06, additive: false, alpha: 0.8 });
    this.add.emit({ pos: { x: pos.x, y: 0.4, z: pos.z }, life: 0.16, size: 1.9 * k, endSize: 0.3, color: 0xffffff, alpha: 0.7 });
    for (let i = 0, n = this.n(9 * k); i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, r = (0.6 + Math.random() * 0.5) * k;
      this.lempeng(pos.x + Math.sin(a) * r, pos.z + Math.cos(a) * r, i % 3 ? 'sentak' : 'lontar', pos.x, pos.z, 0.8);
    }
    this.dust.burst({ x: pos.x, y: 0.2, z: pos.z }, this.n(20 * k), { speed: 4 * k, spread: 1.7, up: 1.4, color: 0xc8a070, life: 0.8, size: 0.4 * k, endSize: 1.1 * k, drag: 2.5, alpha: 0.6 });
    this.dust.burst({ x: pos.x, y: 0.3, z: pos.z }, this.n(8 * k), { speed: 5, spread: 1.2, up: 2, color: P.secondary, life: 0.7, size: 0.13, gravity: 12, drag: 1 });
  }

  /** Lempar Bongkah pecah: tanah, akar, dan lumut berhamburan. */
  bongkahPecah(pos, P) {
    this.dust.burst(pos, this.n(12), { speed: 4, color: P.primary, life: 0.6, size: 0.18, gravity: 11, drag: 1 });
    this.dust.burst(pos, this.n(5), { speed: 3.5, color: P.secondary, life: 0.6, size: 0.14, gravity: 11, drag: 1 });
    this.dust.burst(pos, this.n(6), { speed: 1.8, color: 0xc8a070, life: 0.6, size: 0.35, endSize: 0.8, drag: 2.5, alpha: 0.5 });
  }

  /**
   * Api pucat kebiruan (Banaspati) menyembur di pos: lidah api biru (campuran biasa, tetap biru di depan langit senja),
   * inti putih, dan percik aditif; k = besar.
   */
  apiPucat(pos, P, k = 1) {
    const cols = [P.glow, P.skin, P.primary, P.skin];
    for (let i = 0, n = this.n(14 * k); i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (1.2 + Math.random() * 2.6) * k;
      this.dust.emit({ pos: { x: pos.x + Math.cos(a) * 0.1, y: pos.y + (Math.random() - 0.5) * 0.2, z: pos.z + Math.sin(a) * 0.1 }, vel: { x: Math.cos(a) * sp, y: 1 + Math.random() * 2.4, z: Math.sin(a) * sp }, life: 0.3 + Math.random() * 0.25, size: 0.36 * k + 0.08, endSize: 0.04, color: cols[i % 4], alpha: 0.85, drag: 2.5 });
    }
    this.add.burst(pos, this.n(8 * k), { speed: 4 * k + 1, color: P.glow, life: 0.3, size: 0.13, drag: 3 });
    this.add.emit({ pos, life: 0.14, size: 1.3 * k, endSize: 0.1, color: 0xffffff, alpha: 0.75 });
  }

  /** Badan api yang melayang (Banaspati): serpih nyala naik dan tertinggal di belakang; lebih rapat saat bergerak cepat. */
  _kobar(f, dt) {
    const r = f.rig;
    if (!r.isApi || f.state === 'ultimate' && r.geni?.wujud > 0.5) return;
    const redup = r.P.redup, laju = r.lajuDunia.length(), cepat = f.state === 'lesat' || (f.state === 'attack' && ['heavy', 'air'].includes(f.moveId));
    this.kobarT = (this.kobarT || 0) + dt * (redup > 0.5 ? 5 : cepat ? 70 : 13 + laju * 3) * this.quality;
    if (this.kobarT < 1) return;
    const P = f.palette, c = r.kepala.getWorldPosition(_t);
    for (; this.kobarT >= 1; this.kobarT--) {
      const a = Math.random() * Math.PI * 2, s = 0.24 * r.P.sx, x = c.x + Math.cos(a) * s, y = c.y + (Math.random() - 0.2) * 0.3, z = c.z + Math.sin(a) * s;
      if (redup > 0.5) { this.dust.emit({ pos: { x, y: c.y + 0.1, z }, vel: { x: 0, y: 0.7, z: 0 }, life: 0.8, size: 0.14, endSize: 0.4, color: P.primary, alpha: 0.3, drag: 1 }); continue; }
      this.dust.emit({ pos: { x, y, z }, vel: { x: r.tiup.x * 1.6 + (Math.random() - 0.5) * 0.4, y: 0.5 + r.tiup.y * 1.3, z: r.tiup.z * 1.6 + (Math.random() - 0.5) * 0.4 }, life: cepat ? 0.4 : 0.32, size: cepat ? 0.26 : 0.15, endSize: 0.02, color: [P.primary, P.glow, P.skin, P.glow][(Math.random() * 4) | 0], alpha: 0.85, drag: 1.2 });
      if (Math.random() < 0.3) this.add.emit({ pos: { x, y, z }, vel: { x: (Math.random() - 0.5) * 0.8, y: 1.4, z: (Math.random() - 0.5) * 0.8 }, life: 0.45, size: 0.06, endSize: 0.01, color: P.glow, drag: 0.6 });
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

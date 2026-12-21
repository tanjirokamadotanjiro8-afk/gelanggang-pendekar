// Adegan Pamungkas sinematik (3–5 detik): kamera bergerak, latar menggelap, lalu kembali ke duel.
import * as THREE from 'three';
import { feel } from './tuning.js';

const _v = new THREE.Vector3();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => t * t * (3 - 2 * t);
// Kabut Pekat: arah kemunculan Nyi Kabut di sekeliling lawan (rad, relatif arah asalnya); pukulan terakhir dari depan.
const ARAH_KABUT = [1.25, -2.1, 2.75, -0.85, 2.0, -2.9, 0.7];

export class UltimateScene {
  constructor(game, att, def) {
    this.game = game;
    this.att = att;
    this.def = def;
    this.m = att.moves.ultimate;
    this.frame = 0;
    const dist = Math.hypot(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    this.hit = dist <= this.m.range && !def.invulnerable;
    this.duration = this.hit ? this.m.duration : 80;
    this.kind = this.m.jenis; // characters.json → pamungkas.jenis
    this.stars = [];
    this.origin = att.pos.clone();
    this.target = def.pos.clone();
    this.side = Math.random() < 0.5 ? 1 : -1;
    att.yaw = Math.atan2(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    this.yaw0 = att.yaw;
    att.ultPose = 'windup';
    // Kabut Pekat: kabut pucat (warna aksen palet) menebal menutup arena, alih-alih latar malam.
    this.kabut = this.kind === 'kabutPekat'
      ? { warna: new THREE.Color(att.palette.accent).multiplyScalar(0.55), dekat: 0.96, jauh: 0.86, redup: 0.6, langit: 0.9 } : null;
    game.arena.setDarken(this.kabut ? 0.55 : 1, this.kabut);
    game.emit('ultimateStart', { f: att, name: this.m.name, hit: this.hit });
    this.cam = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    game.camera.cinematic = this.cam;
    this._camera();
  }

  get done() { return this.frame >= this.duration; }

  /** Pukulan akhir = kelas 'pamungkas' (terlempar); pukulan di tengah adegan = 'pamungkasBeruntun' (menahan lawan). */
  _hitData(dmg, final) {
    const m = this.m;
    return final
      ? { damage: dmg, kelas: 'pamungkas', push: m.finalPush, hitstun: m.finalHitstun, unblockable: true, meterGain: 0 }
      : { damage: dmg, kelas: 'pamungkasBeruntun', push: 0, hitstun: m.holdHitstun, unblockable: true, meterGain: 0 };
  }

  _strike(dmg, final, pos) {
    const g = this.game;
    const p = pos || _v.set(this.def.pos.x, this.def.pos.y + 1.0, this.def.pos.z);
    const dir = { x: Math.sin(this.att.yaw), z: Math.cos(this.att.yaw) };
    g.combat.resolve(this.att, this.def, this._hitData(dmg, final), p.clone ? p.clone() : p, false, dir);
  }

  tick() {
    const f = this.frame++;
    const att = this.att, g = this.game, m = this.m;
    att.ultPose = f < 45 ? 'windup' : 'strike';
    // Antisipasi: tenaga berkumpul ke tubuh pendekar sebelum dilepaskan.
    if (f < feel.antisipasi.pamungkasKumpulFrame) g.fx.gather(att, f / feel.antisipasi.pamungkasKumpulFrame);
    if (f === 45) { g.emit('ultimateRelease', { f: att }); g.camera.shake(feel.getaran.pamungkasLepas); g.camera.fovKick(feel.getaran.fovKick.pamungkas); }

    if (this.kind === 'gempaLapis') {
      if (f === 45) g.fx.spikeLayer(att.pos.x, att.pos.z, 0.6, 8, 1.2);
      if (this.hit) {
        for (let i = 0; i < m.layers; i++) {
          if (f === m.firstLayerFrame + i * m.layerInterval) {
            const rad = 1.4 + i * 1.25;
            g.fx.spikeLayer(att.pos.x, att.pos.z, rad, 8 + i, 1.2 + i * 0.25);
            g.fx.spikeLayer(this.def.pos.x, this.def.pos.z, 0.5 + (i % 2) * 0.4, 4, 1.1 + i * 0.2);
            g.emit('quake', { layer: i });
            g.camera.shake(feel.getaran.gempaLapis + i * 0.05);
            if (i < m.layers - 1) this._strike(m.layerDamage, false);
            else this._strike(m.layerDamage + m.finalDamage, true);
          }
        }
      }
    } else if (this.kind === 'pusaranBara') {
      this._pusaranBara(f);
    } else if (this.kind === 'kabutPekat') {
      this._kabutPekat(f);
    } else {
      // Sekar: seberkas cahaya bintang dilepas ke langit (ilmu, tanpa busur), lalu hujan bintang menghujam lawan.
      if (f === 45) {
        for (let i = 0; i < 30; i++) g.fx.add.emit({ pos: { x: att.pos.x, y: 1.6 + i * 0.4, z: att.pos.z }, vel: { x: 0, y: 25, z: 0 }, life: 0.5, size: 0.35, color: att.palette.glow });
      }
      if (this.hit) {
        for (let i = 0; i < m.stars; i++) {
          if (f === m.firstStarFrame + i * m.starInterval - 12) {
            const last = i === m.stars - 1;
            const a = Math.random() * Math.PI * 2, r = last ? 0 : 0.3 + Math.random() * 0.9;
            this.stars.push({ x: this.def.pos.x + Math.cos(a) * r, z: this.def.pos.z + Math.sin(a) * r, y: 14, vy: -26, last, size: last ? 1.4 : 0.6 });
          }
        }
      }
      for (const s of this.stars) {
        if (s.dead) continue;
        s.y += s.vy / 60;
        g.fx.add.emit({ pos: { x: s.x, y: s.y, z: s.z }, life: 0.35, size: s.size, endSize: 0.05, color: 0xeaf2ff });
        g.fx.add.emit({ pos: { x: s.x + (Math.random() - 0.5) * 0.3, y: s.y + 0.4, z: s.z + (Math.random() - 0.5) * 0.3 }, life: 0.5, size: s.size * 0.6, color: 0x9fd8ff });
        if (s.y <= 1.0) {
          s.dead = true;
          const p = new THREE.Vector3(s.x, 1.0, s.z);
          g.fx.add.burst(p, s.last ? 60 : 14, { speed: s.last ? 12 : 6, color: 0xeaf2ff, life: 0.5, size: 0.25 });
          g.fx.ring(p, 0x9fd8ff, { size: s.last ? 7 : 2.5, life: 0.4 });
          g.emit('starImpact', { last: s.last });
          if (s.last) this._strike(m.starDamage + m.finalDamage, true, p);
          else this._strike(m.starDamage, false, p);
        }
      }
    }
    this._camera();
    if (this.done) this.end();
  }

  /**
   * Bara: rantai api (ilmu — tampil dengan senjata apa pun; rantai berbandul ikut berputar) diputar di atas kepala,
   * dilepas menjadi pusaran api yang bergerak ke lawan, melilit `turns` kali, lalu meledak ke atas (pukulan akhir).
   */
  _pusaranBara(f) {
    const att = this.att, def = this.def, g = this.game, m = this.m;
    att.ultSpin = f < 45 ? 5 + f * 0.25 : 17; // laju putar rantai lentur (rad/dtk)
    this.phase = (this.phase || 0) + att.ultSpin / 60;
    const c = this.vortex || (this.vortex = { x: att.pos.x, z: att.pos.z, k: 0 });
    // Rantai api berputar di atas kepala; setelah dilepas tetap membara lebih redup selama pusaran hidup.
    g.fx.fireWhirl(att, this.phase, f < 45 ? Math.min(1, 0.3 + f / 45) : 0.45);
    if (f === 45) {
      g.fx.ring({ x: att.pos.x, y: 0.05, z: att.pos.z }, att.palette.glow, { size: 5, life: 0.45 });
      g.fx.add.burst({ x: att.pos.x, y: 2.2, z: att.pos.z }, g.fx.n(30), { speed: 9, color: att.palette.accent, life: 0.45, size: 0.3, drag: 2 });
    }
    if (f < 45) return;
    // Pusaran bergerak dari depan Bara ke lawan; bila meleset, melaju ke depan lalu padam.
    const fwd = { x: Math.sin(att.yaw), z: Math.cos(att.yaw) };
    const reach = m.firstTurnFrame - 8;
    const t = ease(clamp01((f - 45) / Math.max(1, reach - 45)));
    const sx = att.pos.x + fwd.x * 0.9, sz = att.pos.z + fwd.z * 0.9;
    const tx = this.hit ? def.pos.x : sx + fwd.x * 4, tz = this.hit ? def.pos.z : sz + fwd.z * 4;
    c.x = sx + (tx - sx) * t; c.z = sz + (tz - sz) * t;
    const lastF = m.firstTurnFrame + (m.turns - 1) * m.turnInterval;
    c.k = this.hit ? Math.min(1, 0.45 + (f - 45) / 40) * (f > lastF ? Math.max(0, 1 - (f - lastF) / 25) : 1)
      : Math.max(0, 1 - (f - 45) / 50);
    if (c.k > 0.02) g.fx.vortex(c.x, c.z, c.k, att, this.phase);
    if (!this.hit) return;
    for (let i = 0; i < m.turns; i++) {
      if (f !== m.firstTurnFrame + i * m.turnInterval) continue;
      const last = i === m.turns - 1;
      const p = new THREE.Vector3(def.pos.x, def.pos.y + 1.0, def.pos.z);
      g.fx.ring({ x: c.x, y: 0.05, z: c.z }, i % 2 ? att.palette.accent : att.palette.glow, { size: last ? 6 : 2.6, life: last ? 0.5 : 0.3 });
      g.emit('vortexTurn', { i, last });
      if (last) {
        g.fx.firePillar(c.x, c.z, att);
        this._strike(m.turnDamage + m.finalDamage, true, p);
      } else this._strike(m.turnDamage, false, p);
    }
  }

  /**
   * Nyi Kabut: kabut pekat (ilmu) menebal menutup arena, ia larut di dalamnya, lalu muncul dari beberapa arah di
   * sekeliling lawan — tiap kali memukul sekali lalu larut lagi; pukulan terakhir dari depan melempar lawan.
   * Bila meleset, ia muncul kembali di tempatnya.
   */
  _kabutPekat(f) {
    const att = this.att, def = this.def, g = this.game, m = this.m;
    g.fx.fogBank(this.hit ? def.pos : att.pos, f < 45 ? 0.35 + 0.65 * f / 45 : f > this.duration - 40 ? Math.max(0, (this.duration - f) / 40) : 1, att);
    if (f === 45) {
      g.arena.setDarken(1, this.kabut);
      att.larut = true;
      g.emit('larut', { f: att, pos: att.pos.clone(), besar: true });
    }
    // Pose: ancang-ancang selama larut, klip pukul (dimulai ulang tiap kemunculan) saat muncul.
    att.ultPose = f < 45 ? 'windup' : (this.kPose || 'windup');
    if (f < 45) return;
    if (!this.hit) {
      if (f === 66) { att.larut = false; g.emit('muncul', { f: att, pos: att.pos.clone() }); }
      return;
    }
    const lead = 6, stay = 9;
    const a0 = this.a0 ?? (this.a0 = Math.atan2(this.origin.x - def.pos.x, this.origin.z - def.pos.z));
    for (let i = 0; i < m.strikes; i++) {
      const t = m.firstStrikeFrame + i * m.strikeInterval, last = i === m.strikes - 1;
      if (f === t - lead) {
        // Muncul 1,15 m dari lawan pada arah ke-i, menghadapnya; klip pukul dimulai ulang.
        const a = a0 + (last ? 0 : ARAH_KABUT[i % ARAH_KABUT.length]);
        const R = (g.arena?.radius ?? 13) - 0.6;
        let x = def.pos.x + Math.sin(a) * 1.15, z = def.pos.z + Math.cos(a) * 1.15;
        const d = Math.hypot(x, z);
        if (d > R) { x *= R / d; z *= R / d; }
        att.pos.set(x, 0, z);
        att.yaw = Math.atan2(def.pos.x - x, def.pos.z - z);
        att.larut = false;
        att.ultPose = this.kPose = 'strike';
        g.emit('muncul', { f: att, pos: att.pos.clone() });
      }
      if (f === t) {
        const p = new THREE.Vector3(def.pos.x, def.pos.y + 1.0, def.pos.z);
        g.fx.mistSlash(att, def, last);
        g.emit('kabutStrike', { i, last });
        if (last) this._strike(m.strikeDamage + m.finalDamage, true, p);
        else this._strike(m.strikeDamage, false, p);
      }
      if (!last && f === t + stay) {
        att.larut = true;
        att.ultPose = this.kPose = 'windup';
        g.emit('larut', { f: att, pos: att.pos.clone() });
      }
    }
  }

  _camera() {
    const f = this.frame, att = this.att, def = this.def;
    const yaw = this.kind === 'kabutPekat' ? this.yaw0 : att.yaw; // Nyi Kabut berpindah-pindah: kamera tetap tenang
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -fz * this.side, rz = fx * this.side;
    const c = this.cam;
    if (f < 50) {
      // Orbit dekat dari depan-samping, sudut rendah.
      const a = 0.4 + (f / 50) * 1.1;
      const ox = fx * Math.cos(a) + rx * Math.sin(a), oz = fz * Math.cos(a) + rz * Math.sin(a);
      c.pos.set(att.pos.x + ox * 3.2, 0.9 + f * 0.004, att.pos.z + oz * 3.2);
      c.look.set(att.pos.x, 1.2, att.pos.z);
    } else if (this.kind === 'pusaranBara' && f < 110 && this.vortex) {
      // Dari belakang-samping Bara, rendah, menatap pusaran yang tumbuh dan bergerak.
      const t = (f - 50) / 60, v = this.vortex;
      c.pos.set(att.pos.x - fx * 3.4 + rx * 2.4, 1.0 + t * 0.6, att.pos.z - fz * 3.4 + rz * 2.4);
      c.look.set(v.x, 1.5 + t * 1.2, v.z);
    } else if (this.kind === 'kabutPekat' && this.hit) {
      // Kabut Pekat: kamera tinggi mengitari lawan perlahan; Nyi Kabut muncul bergantian dari segala arah.
      const t = Math.min(1, (f - 50) / Math.max(1, this.duration - 50));
      const a = Math.atan2(rx, rz) + 0.35 + t * 1.4, r = 5.4 - t * 1.2;
      c.pos.set(def.pos.x + Math.sin(a) * r, 4.4 - t * 1.0, def.pos.z + Math.cos(a) * r);
      c.look.set(def.pos.x, 0.95, def.pos.z);
    } else if (this.kind === 'hujanBintang' && f < 100) {
      const t = (f - 50) / 50;
      c.pos.set(att.pos.x - fx * 3 + rx * 2, 1.2, att.pos.z - fz * 3 + rz * 2);
      c.look.set(att.pos.x + fx * 2, 1.5 + t * 10, att.pos.z + fz * 2);
    } else {
      const mx = (att.pos.x + def.pos.x) / 2, mz = (att.pos.z + def.pos.z) / 2;
      const t = Math.min(1, (f - 50) / Math.max(1, this.duration - 50));
      const dist = 9 - t * 2;
      const h = this.kind === 'hujanBintang' ? 6.5 - t * 1.5 : this.kind === 'pusaranBara' ? 3.6 + t * 1.6 : 3.0 + t * 1.5;
      c.pos.set(mx + rx * dist - fx * 2, h, mz + rz * dist - fz * 2);
      c.look.set(def.pos.x * 0.6 + mx * 0.4, 1.0, def.pos.z * 0.6 + mz * 0.4);
    }
  }

  end() {
    const g = this.game;
    this.att.ultPose = null;
    this.att.ultSpin = 0;
    this.att.larut = false;
    this.att.setState('idle');
    this.att.move = null;
    g.arena.setDarken(0);
    g.camera.cinematic = null;
    g.ultimate = null;
    g.emit('ultimateEnd', { f: this.att });
  }
}

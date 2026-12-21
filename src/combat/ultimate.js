// Adegan Pamungkas sinematik (3–5 detik): kamera bergerak, latar menggelap, lalu kembali ke duel.
import * as THREE from 'three';
import { feel } from './tuning.js';

const _v = new THREE.Vector3();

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
    att.ultPose = 'windup';
    game.arena.setDarken(1);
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

  _camera() {
    const f = this.frame, att = this.att, def = this.def;
    const yaw = att.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const rx = -fz * this.side, rz = fx * this.side;
    const c = this.cam;
    if (f < 50) {
      // Orbit dekat dari depan-samping, sudut rendah.
      const a = 0.4 + (f / 50) * 1.1;
      const ox = fx * Math.cos(a) + rx * Math.sin(a), oz = fz * Math.cos(a) + rz * Math.sin(a);
      c.pos.set(att.pos.x + ox * 3.2, 0.9 + f * 0.004, att.pos.z + oz * 3.2);
      c.look.set(att.pos.x, 1.2, att.pos.z);
    } else if (this.kind === 'hujanBintang' && f < 100) {
      const t = (f - 50) / 50;
      c.pos.set(att.pos.x - fx * 3 + rx * 2, 1.2, att.pos.z - fz * 3 + rz * 2);
      c.look.set(att.pos.x + fx * 2, 1.5 + t * 10, att.pos.z + fz * 2);
    } else {
      const mx = (att.pos.x + def.pos.x) / 2, mz = (att.pos.z + def.pos.z) / 2;
      const t = Math.min(1, (f - 50) / Math.max(1, this.duration - 50));
      const dist = 9 - t * 2;
      const h = this.kind === 'hujanBintang' ? 6.5 - t * 1.5 : 3.0 + t * 1.5;
      c.pos.set(mx + rx * dist - fx * 2, h, mz + rz * dist - fz * 2);
      c.look.set(def.pos.x * 0.6 + mx * 0.4, 1.0, def.pos.z * 0.6 + mz * 0.4);
    }
  }

  end() {
    const g = this.game;
    this.att.ultPose = null;
    this.att.setState('idle');
    this.att.move = null;
    g.arena.setDarken(0);
    g.camera.cinematic = null;
    g.ultimate = null;
    g.emit('ultimateEnd', { f: this.att });
  }
}

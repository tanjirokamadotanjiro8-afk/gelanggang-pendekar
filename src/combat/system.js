// Penyelesaian serangan: hitbox vs hurtbox, tangkis/tepis, kerusakan, Tenaga, hit-stop, getaran.
// Hit-stop, getaran, dan reaksi ditentukan oleh KELAS serangan (ringan/berat/pamungkas) — nilai di data/rasa-pukulan.json.
import * as THREE from 'three';
import common from './data/common.json';
import { feel, reactionFor, STRENGTH_OF } from './tuning.js';
import { sphereCapsule } from '../core/collision.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _mid = new THREE.Vector3();

export class CombatSystem {
  constructor(game) { this.game = game; }

  checkMelee(att, def, m) {
    if (def.invulnerable) return;
    const center = att.localToWorld(m.hitbox.offset, _c);
    const r = def.hurtbox(_a, _b);
    if (!sphereCapsule(center, m.hitbox.radius, _a, _b, r)) return;
    att.hitDone = true;
    // titik benturan: di antara pusat hitbox dan tubuh lawan
    _mid.set(def.pos.x, Math.min(Math.max(center.y, def.pos.y + 0.6), def.pos.y + 1.5), def.pos.z).lerp(center, 0.45);
    this.resolve(att, def, m, _mid, false);
  }

  /**
   * @param h data serangan (move atau projectile): damage, kelas, hitstun, push, dsb.
   * @returns 'hit' | 'block' | 'parry' | 'armor' | null
   */
  resolve(att, def, h, pos, isProjectile, dir) {
    const g = this.game;
    if (def.invulnerable) return null;
    let dx, dz;
    if (dir) { dx = dir.x; dz = dir.z; } else {
      dx = def.pos.x - att.pos.x; dz = def.pos.z - att.pos.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    }

    // Tangkis hanya dari arah depan.
    const fwd = def.forward(_a);
    const facing = -(fwd.x * dx + fwd.z * dz); // >0 bila serangan datang dari depan
    const arc = Math.cos(THREE.MathUtils.degToRad(common.block.arcDegrees / 2));
    if (def.isBlocking && facing >= arc && !h.unblockable) {
      const P = common.parry;
      const sincePress = def.buffer.frame - def.blockPressFrame;
      const spam = def.blockPressFrame - def.prevBlockPress < P.spamLockoutFrames;
      if (def.state === 'block' && sincePress <= P.windowFrames && !spam) {
        // TEPIS: lawan terhuyung sesaat.
        def.meter = Math.min(common.meter.max, def.meter + common.meter.parryGain);
        if (!isProjectile) { att.stun = P.attackerStunFrames; att.vel.set(0, att.vel.y, 0); att.setState('parried'); }
        def.blockPressFrame = -999;
        g.addHitstop(feel.hitstopMs.tepis);
        g.emit('parry', { att, def, pos: pos.clone() });
        g.camera.shake(feel.getaran.tepis);
        return 'parry';
      }
      const chip = Math.round((h.damage || 0) * common.block.chipScale);
      def.hp = Math.max(1, def.hp - chip);
      def.stun = h.blockstun || 10;
      def.vel.x = dx * (h.push || 1) * 0.9; def.vel.z = dz * (h.push || 1) * 0.9;
      def.setState('blockstun');
      att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0) * common.meter.gainOnBlockMul);
      g.addHitstop(feel.hitstopMs.tangkis);
      g.emit('block', { att, def, pos: pos.clone(), h });
      g.camera.shake(feel.getaran.tangkis);
      return 'block';
    }

    // KENA
    const C = common.combo;
    const scale = Math.max(h.unblockable ? 0.85 : C.minScale, 1 - C.scalingPerHit * def.comboCount);
    const kelas = h.kelas || 'ringan';
    const reaction = reactionFor(kelas);
    const armored = def.armorFrames > 0 && reaction !== 'launch';
    const dmg = Math.max(1, Math.round((h.damage || 0) * scale * (armored ? (def.moves.jurus.armorDamageScale ?? 0.3) : 1)));
    def.hp = Math.max(0, def.hp - dmg);
    def.comboCount++;
    def.comboDamage += dmg;
    att.hitConfirmed = true;
    att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0));
    def.meter = Math.min(common.meter.max, def.meter + dmg * common.meter.gainOnHitTakenPerDamage);

    const strength = STRENGTH_OF[kelas] || 'light';
    let stopMs, applied = reaction;
    if (armored && def.hp > 0) {
      g.emit('armorHit', { att, def, pos: pos.clone(), dmg });
      stopMs = feel.hitstopMs.ringan;
      applied = 'armor'; // ditahan Perisai Cadas: tidak ada reaksi
    } else {
      def.applyReaction(h, reaction, dx, dz);
      stopMs = feel.hitstopMs[kelas] ?? feel.hitstopMs.ringan;
    }
    g.addHitstop(stopMs);
    const G = feel.getaran;
    g.camera.shake(G[kelas] ?? G.ringan);
    g.camera.kick(dx, dz, G.dorongKamera[kelas] || 0);
    g.camera.fovKick(G.fovKick[kelas] || 0);
    g.emit('hit', { att, def, pos: pos.clone(), dir: { x: dx, z: dz }, dmg, kelas, strength, reaction: applied, hitstopMs: stopMs, isProjectile, combo: def.comboCount, color: att.palette.glow });
    if (def.hp <= 0) g.emit('ko', { att, def });
    return armored ? 'armor' : 'hit';
  }
}

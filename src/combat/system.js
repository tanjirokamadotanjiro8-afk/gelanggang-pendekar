// Penyelesaian serangan: hitbox vs hurtbox, tangkis/tepis, kerusakan, Tenaga, hit-stop, getaran.
import * as THREE from 'three';
import common from './data/common.json';
import { sphereCapsule } from '../core/collision.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _mid = new THREE.Vector3();

export const STRENGTH = { stagger: 'light', knockback: 'heavy', launch: 'ultimate' };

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
   * @param h data serangan (move atau projectile) dengan damage, reaction, hitstun, dsb.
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
        g.hitstop = Math.max(g.hitstop, P.hitstop);
        g.emit('parry', { att, def, pos: pos.clone() });
        g.camera.shake(0.25);
        return 'parry';
      }
      const chip = Math.round((h.damage || 0) * common.block.chipScale);
      def.hp = Math.max(1, def.hp - chip);
      def.stun = h.blockstun || 10;
      def.vel.x = dx * (h.push || 1) * 0.9; def.vel.z = dz * (h.push || 1) * 0.9;
      def.setState('blockstun');
      att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0) * common.meter.gainOnBlockMul);
      g.hitstop = Math.max(g.hitstop, 3);
      g.emit('block', { att, def, pos: pos.clone(), h });
      g.camera.shake((h.shake || 0.1) * 0.5);
      return 'block';
    }

    // KENA
    const C = common.combo;
    const scale = Math.max(h.unblockable ? 0.85 : C.minScale, 1 - C.scalingPerHit * def.comboCount);
    const armored = def.armorFrames > 0 && h.reaction !== 'launch';
    const dmg = Math.max(1, Math.round((h.damage || 0) * scale * (armored ? (def.moves.jurus.armorDamageScale ?? 0.3) : 1)));
    def.hp = Math.max(0, def.hp - dmg);
    def.comboCount++;
    def.comboDamage += dmg;
    att.hitConfirmed = true;
    att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0));
    def.meter = Math.min(common.meter.max, def.meter + dmg * common.meter.gainOnHitTakenPerDamage);

    const strength = h.strength || STRENGTH[h.reaction] || 'light';
    if (armored && def.hp > 0) {
      g.emit('armorHit', { att, def, pos: pos.clone(), dmg });
      g.hitstop = Math.max(g.hitstop, 3);
    } else {
      def.applyReaction(h, dx, dz);
      g.hitstop = Math.max(g.hitstop, h.hitstop ?? 4);
    }
    def.rigFlash = 1;
    g.camera.shake(h.shake ?? (strength === 'heavy' ? 0.3 : 0.12));
    g.emit('hit', { att, def, pos: pos.clone(), dmg, strength, reaction: h.reaction, isProjectile, combo: def.comboCount, color: att.palette.glow });
    if (def.hp <= 0) g.emit('ko', { att, def });
    return armored ? 'armor' : 'hit';
  }
}

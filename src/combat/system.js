// Penyelesaian serangan: hitbox vs hurtbox, tangkis/tepis, kerusakan, Tenaga, hit-stop, getaran.
// Hit-stop, getaran, dan reaksi ditentukan oleh KELAS serangan (ringan/berat/pamungkas) — nilai di data/rasa-pukulan.json.
// Properti khusus senjata (data/weapons.json): seranganBalik (Keris), jatuhkan (Kujang), pecahTangkis (Golok),
// sisiBelakang (Rencong), balasTepis (Badik), tarik (Celurit), lemahDekat (Tombak, anak sumpit), perlambat (anak sumpit,
// Kabut Merayap), lentur (Selendang Besi);
// tebasanLebar (Mandau) sudah melebarkan hitbox di weapons.js.
import * as THREE from 'three';
import common from './data/common.json';
import { feel, reactionFor, STRENGTH_OF } from './tuning.js';
import { segmentSegmentDist } from '../core/collision.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _c = new THREE.Vector3(), _d = new THREE.Vector3(), _mid = new THREE.Vector3();

export class CombatSystem {
  constructor(game) { this.game = game; }

  /** Kapsul serangan (sepanjang bilah, atau bola untuk tendangan) vs kapsul hurtbox lawan. */
  checkMelee(att, def, m) {
    if (def.invulnerable) return;
    const r = att.hitCapsule(m, _p, _q);
    const hr = def.hurtbox(_a, _b);
    if (segmentSegmentDist(_p, _q, _a, _b, _c, _d) > r + hr) return;
    att.hitDone = true;
    // titik benturan: titik kapsul serangan terdekat ke tubuh lawan, ditarik sedikit ke arah tubuh
    _mid.set(def.pos.x, Math.min(Math.max(_c.y, def.pos.y + 0.6), def.pos.y + 1.5), def.pos.z).lerp(_c, 0.45);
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
        if (!isProjectile) {
          att.stun = P.attackerStunFrames; att.vel.set(0, att.vel.y, 0); att.setState('parried');
          def.tepisFrame = def.buffer.frame; // untuk Balas Tepis (Badik): serangan pertama yang kena sesudah ini
        }
        def.blockPressFrame = -999;
        g.addHitstop(feel.hitstopMs.tepis);
        g.emit('parry', { att, def, pos: pos.clone() });
        g.camera.shake(feel.getaran.tepis);
        return 'parry';
      }
      // Lentur (Selendang Besi): selendang melilit tangkisan — bagian kerusakan yang masuk lebih besar dari chip biasa.
      const chip = Math.round((h.damage || 0) * (h.lentur ?? common.block.chipScale));
      def.hp = Math.max(1, def.hp - chip);
      if (h.pecahTangkis && !isProjectile) {
        // PECAH TANGKIS (Golok): tangkisan biasa dipecah — lawan terbuka beberapa frame (Tepis tetap mengalahkannya).
        def.stun = h.pecahTangkis; def.stunTotal = h.pecahTangkis;
        def.vel.x = dx * (h.push || 1) * 0.5; def.vel.z = dz * (h.push || 1) * 0.5;
        def.setState('parried');
        att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0) * common.meter.gainOnBlockMul);
        g.addHitstop(feel.hitstopMs.berat);
        g.emit('guardBreak', { att, def, pos: pos.clone(), h });
        g.camera.shake(feel.getaran.berat);
        return 'guardBreak';
      }
      def.stun = h.blockstun || 10;
      def.vel.x = dx * (h.push || 1) * 0.9; def.vel.z = dz * (h.push || 1) * 0.9;
      def.setState('blockstun');
      att.meter = Math.min(common.meter.max, att.meter + (h.meterGain || 0) * common.meter.gainOnBlockMul);
      g.addHitstop(feel.hitstopMs.tangkis);
      g.emit('block', { att, def, pos: pos.clone(), h, chip, lentur: !!h.lentur });
      g.camera.shake(feel.getaran.tangkis);
      return 'block';
    }

    // KENA
    const C = common.combo;
    const scale = Math.max(h.unblockable ? 0.85 : C.minScale, 1 - C.scalingPerHit * def.comboCount);
    const kelas = h.kelas || 'ringan';
    const baseReaction = reactionFor(kelas);
    const armored = def.armorFrames > 0 && baseReaction !== 'launch';
    // Kaitan (Kujang): lawan dijatuhkan (lontaran rendah → rebah → bangun) alih-alih reaksi kelasnya.
    const trip = !!h.jatuhkan && !armored;
    // Kait Tarik (Celurit): lawan di tanah terhuyung dan ditarik mendekat. Hanya sebagai pembuka (bukan di tengah kombo),
    // agar tarikan tidak bisa diulang tanpa henti; di tengah kombo serangan berat terpental seperti biasa.
    const dist = Math.hypot(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    const pull = !!h.tarik && !armored && !trip && def.comboCount === 0 && def.pos.y < 0.05 && def.state !== 'launch'
      && dist > h.tarik.jarak + 0.05;
    const reaction = trip ? 'launch' : pull ? 'stagger' : baseReaction;
    // Serang balik (Keris): lawan sedang menyerang (ancang-ancang atau fase aktif) → kerusakan tambahan.
    const counter = !!h.seranganBalik && def.state === 'attack' && !!def.ph && def.stateFrame < def.ph.st + def.ph.ac;
    // Serang sisi (Rencong): kena lebih dari `sudut` derajat dari arah hadap lawan (samping atau belakang).
    const sisi = h.sisiBelakang && !isProjectile && facing < Math.cos(THREE.MathUtils.degToRad(h.sisiBelakang.sudut))
      ? (facing < Math.cos(THREE.MathUtils.degToRad(120)) ? 'belakang' : 'samping') : null;
    // Balas Tepis (Badik): serangan pertama yang kena dalam `jendela` frame sesudah Tepis berhasil. Pukulan pertama
    // sesudah Tepis (senjata apa pun, termasuk jurus) memakai kesempatan itu.
    let balas = false;
    if (!isProjectile && att.tepisFrame >= 0) {
      balas = !!h.balasTepis && att.buffer.frame - att.tepisFrame <= h.balasTepis.jendela;
      att.tepisFrame = -999;
    }
    // Lemah di jarak dekat (Tombak, anak sumpit): kedua petarung lebih dekat dari `jarak` → kerusakan dikali `kali`.
    const dekat = !!h.lemahDekat && dist < h.lemahDekat.jarak;
    const bonus = (counter ? 1 + h.seranganBalik : 1) * (sisi ? 1 + h.sisiBelakang.bonus : 1) * (balas ? 1 + h.balasTepis.bonus : 1)
      * (dekat ? h.lemahDekat.kali : 1);
    const dmg = Math.max(1, Math.round((h.damage || 0) * scale * (armored ? (def.moves.jurus.armorDamageScale ?? 0.3) : 1) * bonus));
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
    // Tarikan: laju awal ke arah penyerang yang habis oleh gesekan terhuyung tepat di `jarak` meter dari penyerang.
    const pulled = pull && def.state === 'stagger';
    def.lastPull = pulled;
    if (pulled) {
      const v = Math.sqrt(2 * common.knockback.friction * Math.max(0, dist - h.tarik.jarak));
      def.vel.x = -dx * v; def.vel.z = -dz * v;
    }
    // Anak sumpit, Kabut Merayap: gerak lawan diperlambat sesaat (tidak bila ditangkis atau ditahan Perisai Cadas).
    const slowed = !!h.perlambat && applied !== 'armor' && def.hp > 0;
    if (slowed) def.slowDown(h.perlambat.frame, h.perlambat.kali, h.warna?.jejak ?? att.palette.glow);
    g.addHitstop(stopMs);
    const G = feel.getaran;
    g.camera.shake(G[kelas] ?? G.ringan);
    g.camera.kick(dx, dz, G.dorongKamera[kelas] || 0);
    g.camera.fovKick(G.fovKick[kelas] || 0);
    g.emit('hit', { att, def, pos: pos.clone(), dir: { x: dx, z: dz }, dmg, kelas, strength, reaction: applied, hitstopMs: stopMs, isProjectile, combo: def.comboCount, color: att.palette.glow, bunyi: h.bunyi, counter, trip: trip && applied === 'launch', sisi, balas, tarik: pulled, dekat, lambat: slowed });
    if (def.hp <= 0) g.emit('ko', { att, def });
    return armored ? 'armor' : 'hit';
  }
}

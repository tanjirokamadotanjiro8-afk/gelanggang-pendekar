// Penyelesaian serangan: hitbox vs hurtbox, tangkis/tepis, kerusakan, Tenaga, hit-stop, getaran.
// Hit-stop, getaran, dan reaksi ditentukan oleh KELAS serangan (ringan/berat/pamungkas) — nilai di data/rasa-pukulan.json.
// Properti khusus senjata (data/weapons.json): seranganBalik (Keris), jatuhkan (Kujang), pecahTangkis (Golok),
// sisiBelakang (Rencong), balasTepis (Badik), tarik (Celurit), lemahDekat (Tombak, anak sumpit), perlambat (anak sumpit,
// Kabut Merayap), lentur (Selendang Besi);
// tebasanLebar (Mandau) sudah melebarkan hitbox di weapons.js.
// Makhluk (CLAUDE.md §8): super armor makhluk besar, cengkeraman (`cengkeram`, juga lilitan yang meremas), gelombang tanah
// (`hentak`), dan sapuan rendah yang bisa dilompati (`rendah`).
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
    if (m.hentak) { this._hentak(att, def, m); return; }
    // Sapuan rendah (Sapuan Ekor): lawan yang melompat (kaki di atas `rendah` m) atau melesat lolos.
    if (m.rendah && (def.pos.y > m.rendah || def.state === 'lesat')) return;
    // Lawan yang melompat atau melesat tidak bisa dicengkeram.
    if (m.cengkeram && (def.pos.y > (m.cengkeram.naikMaks ?? 0.35) || def.state === 'launch' || def.state === 'lesat')) return;
    const r = att.hitCapsule(m, _p, _q);
    const hr = def.hurtbox(_a, _b);
    if (segmentSegmentDist(_p, _q, _a, _b, _c, _d) > r + hr) return;
    att.hitDone = true;
    // titik benturan: titik kapsul serangan terdekat ke tubuh lawan, ditarik sedikit ke arah tubuh
    _mid.set(def.pos.x, def.tinggiKena(_c.y), def.pos.z).lerp(_c, 0.45);
    // Cengkeraman menembus tangkisan biasa, tetapi kalah oleh Tepis. Sesama makhluk besar terlalu berat untuk diangkat:
    // serangan itu menjadi pukulan berat biasa.
    if (m.cengkeram && !def.besar && !this._tepisSiap(att, def)) {
      att.mulaiCengkeram(def);
      this.game.addHitstop(feel.hitstopMs.tangkis);
      this.game.camera.shake(feel.getaran.cengkeram);
      this.game.emit('grab', { att, def, pos: _mid.clone() });
      return;
    }
    this.resolve(att, def, m, _mid, false);
  }

  /**
   * Gelombang tanah (jurus `hentak`, mis. Hentak Bumi): cincin yang melebar dari `dari` ke `jari` m di sekeliling
   * penyerang selama fase aktif, selebar `lebar` m. Hanya mengenai lawan yang kakinya di bawah `tinggi` m — melompat
   * (atau Lesat) meloloskan diri; menangkis dari depan tetap berlaku.
   */
  _hentak(att, def, m) {
    const H = m.hentak, ph = att.ph;
    const p = Math.min(1, (att.stateFrame - ph.st + 1) / ph.ac), R = H.dari + (H.jari - H.dari) * p;
    const d = Math.hypot(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    if (d - def.hurtR > R || d + def.hurtR < R - H.lebar) return;
    if (def.pos.y > H.tinggi || def.state === 'lesat') return;
    att.hitDone = true;
    _mid.set(def.pos.x, def.pos.y + 0.35, def.pos.z);
    this.resolve(att, def, m, _mid, false);
  }

  /** Tangkisan yang baru ditekan (jendela Tepis), bukan tekanan beruntun, dan menghadap penyerang. */
  _tepisSiap(att, def) {
    if (def.state !== 'block') return false;
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z, l = Math.hypot(dx, dz) || 1, fwd = def.forward(_a);
    return -(fwd.x * dx + fwd.z * dz) / l >= Math.cos(THREE.MathUtils.degToRad(common.block.arcDegrees / 2)) && this._jendelaTepis(def);
  }

  _jendelaTepis(def) {
    const P = common.parry;
    const spam = def.blockPressFrame - def.prevBlockPress < P.spamLockoutFrames;
    return def.state === 'block' && def.buffer.frame - def.blockPressFrame <= P.windowFrames && !spam;
  }

  /**
   * @param h data serangan (move atau projectile): damage, kelas, hitstun, push, dsb. `remas` = remasan pada lawan yang
   *   sedang dililit (`held`, yang kebal terhadap serangan lain): melukai tanpa reaksi.
   * @returns 'hit' | 'block' | 'parry' | 'armor' | null
   */
  resolve(att, def, h, pos, isProjectile, dir) {
    const g = this.game;
    if (def.invulnerable && !h.remas) return null;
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
      if (this._jendelaTepis(def)) {
        // TEPIS: lawan terhuyung sesaat.
        def.meter = Math.min(common.meter.max, def.meter + common.meter.parryGain);
        if (!isProjectile) {
          att.stun = Math.round(P.attackerStunFrames * att.pulih); att.vel.set(0, att.vel.y, 0); att.setState('parried');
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
    // Makhluk besar yang tidak sedang goyah tidak "dikombo": pukulan ringan berulang tidak ikut mengecil kerusakannya.
    if (def.besar && !def.inHitstun) { def.comboCount = 0; def.comboDamage = 0; }
    const scale = Math.max(h.unblockable ? 0.85 : C.minScale, 1 - C.scalingPerHit * def.comboCount);
    const kelas = h.kelas || 'ringan';
    const baseReaction = reactionFor(kelas);
    const armored = def.armorFrames > 0 && baseReaction !== 'launch';
    // Kaitan (Kujang): lawan dijatuhkan (lontaran rendah → rebah → bangun) alih-alih reaksi kelasnya.
    const trip = !!h.jatuhkan && !armored;
    // Kait Tarik (Celurit): lawan di tanah terhuyung dan ditarik mendekat. Hanya sebagai pembuka (bukan di tengah kombo),
    // agar tarikan tidak bisa diulang tanpa henti; di tengah kombo serangan berat terpental seperti biasa.
    const dist = Math.hypot(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    // Makhluk besar terlalu berat untuk ditarik.
    const pull = !!h.tarik && !armored && !trip && !def.besar && def.comboCount === 0 && def.pos.y < 0.05 && def.state !== 'launch'
      && dist > h.tarik.jarak + 0.05;
    // Makhluk besar yang masih goyah lalu kena serangan berat lagi tumbang (rebah): pemulihannya lambat, jadi tanpa ini
    // serangan berat bisa diulang tanpa henti.
    const tumbang = !!def.besar?.tumbang && baseReaction === 'knockback' && !armored && def.inHitstun && def.comboCount > 0;
    const reaction = trip || tumbang ? 'launch' : pull ? 'stagger' : baseReaction;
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
    // Super armor makhluk besar: serangan ringan melukai penuh tetapi tidak menyentak, menghentikan, atau memperpanjang
    // goyahnya. Serangan berat, kaitan, tarikan, Tepis, dan Pamungkas tetap berlaku.
    const tahan = !!def.besar?.tahanRingan && kelas === 'ringan' && !armored && !trip && !pull && def.hp > 0;
    let stopMs, applied = reaction;
    if (h.remas && def.hp > 0) {
      stopMs = feel.hitstopMs.remas;
      applied = 'lilit'; // tetap terlilit
    } else if (armored && def.hp > 0) {
      g.emit('armorHit', { att, def, pos: pos.clone(), dmg });
      stopMs = feel.hitstopMs.ringan;
      applied = 'armor'; // ditahan Perisai Cadas: tidak ada reaksi
    } else if (tahan) {
      stopMs = feel.hitstopMs.ringan;
      applied = 'tahan';
    } else {
      def.applyReaction(tumbang && !trip ? { ...h, jatuhkan: { naik: def.besar.tumbang }, push: 2 } : h, reaction, dx, dz);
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
    g.camera.shake(h.remas ? G.remas : G[kelas] ?? G.ringan);
    g.camera.kick(dx, dz, G.dorongKamera[kelas] || 0);
    g.camera.fovKick(G.fovKick[kelas] || 0);
    g.emit('hit', { att, def, pos: pos.clone(), dir: { x: dx, z: dz }, dmg, kelas, strength, reaction: applied, hitstopMs: stopMs, isProjectile, combo: def.comboCount, color: att.palette.glow, bunyi: h.bunyi, counter, trip: trip && applied === 'launch' && !h.banting, banting: !!h.banting, lilit: !!h.cengkeram?.lilit, tumbang: tumbang && applied === 'launch', sisi, balas, tarik: pulled, dekat, lambat: slowed, remas: !!h.remas });
    if (def.hp <= 0) g.emit('ko', { att, def });
    return armored ? 'armor' : 'hit';
  }
}

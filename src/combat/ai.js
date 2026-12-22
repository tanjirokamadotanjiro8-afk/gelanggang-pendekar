// Lawan CPU dengan 3 tingkat kesulitan (dan tingkat di antaranya). Menghasilkan input virtual yang sama dengan pemain.
import { lightIds } from './weapons.js';

export const DIFFICULTY = {
  mudah:  { label: 'Mudah',  reaction: 26, block: 0.18, parry: 0.0,  aggression: 0.35, comboLen: 2, cancel: 0.0, ranged: 0.15, jump: 0.01, ult: 0.4, whiffPunish: 0.1 },
  sedang: { label: 'Sedang', reaction: 15, block: 0.45, parry: 0.12, aggression: 0.6,  comboLen: 3, cancel: 0.35, ranged: 0.35, jump: 0.02, ult: 0.8, whiffPunish: 0.4 },
  sulit:  { label: 'Sulit',  reaction: 8,  block: 0.7,  parry: 0.35, aggression: 0.82, comboLen: 4, cancel: 0.8, ranged: 0.5,  jump: 0.02, ult: 1.0, whiffPunish: 0.85 },
};

const URUT = Object.keys(DIFFICULTY);
/** Tingkat berupa angka (Jalur Tantangan): 0 = mudah, 1 = sedang, 2 = sulit; pecahan = campuran dua tingkat terdekat. */
export function campurTingkat(t) {
  const x = Math.max(0, Math.min(URUT.length - 1, t)), i = Math.min(URUT.length - 2, Math.floor(x));
  const { label, ...a } = DIFFICULTY[URUT[i]], b = DIFFICULTY[URUT[i + 1]];
  const p = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v + (b[k] - v) * (x - i)]));
  return { ...p, reaction: Math.round(p.reaction), comboLen: Math.round(p.comboLen) }; // frame & jumlah pukulan: bilangan bulat
}

export class CpuController {
  /** level = 'mudah' | 'sedang' | 'sulit', atau angka 0–2 (campurTingkat). */
  constructor(level = 'sedang', seed = Math.random()) {
    this.p = typeof level === 'number' ? campurTingkat(level) : DIFFICULTY[level] || DIFFICULTY.sedang;
    this.t = 0;
    this.plan = 'approach';
    this.planT = 0;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.comboPressed = 0;
    this.blocking = 0;
    this.seenAttackFrame = -1;
    this.reactQueue = [];
    this.rnd = mulberry(Math.floor(seed * 1e9));
  }

  /** Mengembalikan {wx, wz, mag, pressed, blockHeld, jumpHeld} */
  think(me, opp) {
    const out = this._think(me, opp);
    // Senjata pendek (characters.json → cpu.rapat): mendekat dengan berlari agar cepat melewati jangkauan lawan.
    if (me.def.cpu?.rapat && out.mag >= 0.65) {
      const dx = opp.pos.x - me.pos.x, dz = opp.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
      const w = Math.hypot(out.wx, out.wz) || 1;
      if (d > 1.1 && d < 4.5 && (out.wx * dx + out.wz * dz) / (d * w) > 0.7) out.mag = 1;
    }
    return out;
  }

  _think(me, opp) {
    const r = this.rnd, p = this.p;
    // Profil CPU per karakter (characters.json → cpu): pengali agresi & serangan jarak jauh, jurus dari jauh/dekat.
    const prof = me.def.cpu || {};
    const aggr = Math.min(0.95, p.aggression * (prof.agresi ?? 1));
    const rangedP = Math.min(0.9, p.ranged * (prof.jarakJauh ?? 1));
    this.t++;
    const out = { wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: false, jumpHeld: false };
    const dx = opp.pos.x - me.pos.x, dz = opp.pos.z - me.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const tx = dx / dist, tz = dz / dist;
    // Jarak serang mengikuti senjata (keris pendek, tongkat panjang); paling jauh 2,3 m seperti sebelumnya.
    // Senjata yang lemah di jarak dekat (Tombak) boleh menyerang dari lebih jauh; Sumpit menembak dari jarak tembaknya.
    const L1 = me.moves.light1, shooter = L1?.type === 'projectile';
    const weak = shooter ? L1.projectile.lemahDekat : L1?.lemahDekat;
    const cap = shooter ? 7 : weak ? 3.2 : me.besar ? 3.4 : 2.3; // makhluk besar: lengannya jauh lebih panjang
    const oppR = opp.hurtR ?? HURT_R;
    // Makhluk melayang (Terjang Api) dan kera besar (Terkaman, type luncur) menerjang jauh dengan serangan beratnya.
    const terkam = me.moves.heavy?.luncur;
    const reach = Math.min(cap, reachOf(L1, oppR)), reachH = terkam ? terkam.jarak + me.bodyR + oppR - 0.3 : Math.min(me.hover ? 3.3 : cap, reachOf(me.moves.heavy, oppR));
    const jaga = me.hover && opp.besar; // kecil & rapuh melawan makhluk besar: sambar lalu menjauh, pancing ayunannya
    const near = weak ? weak.jarak + 0.25 : 0; // lebih dekat dari ini: mundur dulu (bila sempat)
    // Jurus gelombang kejut (type dorong, mis. Tapak Dorong) & gelombang tanah (type hentak, mis. Hentak Bumi):
    // dilepas dari jarak menengah (cpu.jurusTengah).
    // Jurus cengkeraman (Lilitan Naga) dilepas begitu lawan yang menapak ada dalam jangkauan terjangannya.
    const J = me.moves.jurus, lilit = J?.type === 'cengkeram';
    // Hujan kerikil dilepas dari jarak menengah sampai jauh.
    const reachD = J?.dorong ? J.dorong.jari + J.hitbox.radius + oppR : J?.hentak ? J.hentak.jari * 0.85 : lilit ? reachOf(J, oppR) : J?.projectile?.hujan ? 9 : 0;

    // Reaksi bertunda terhadap serangan lawan (meniru waktu reaksi manusia).
    const oppAttacking = (opp.state === 'attack' && opp.stateFrame < (opp.ph?.st ?? 0)) || opp.state === 'ultimate';
    if (oppAttacking && this.seenAttackFrame !== opp.buffer.frame - opp.stateFrame) {
      this.seenAttackFrame = opp.buffer.frame - opp.stateFrame;
      const willBlock = r() < p.block && dist < 4.5;
      const willParry = willBlock && r() < p.parry;
      const delay = Math.max(1, Math.round(p.reaction * (0.7 + r() * 0.6)));
      const st = opp.ph?.st ?? 10, H = opp.move?.hentak;
      if (opp.move?.cengkeram && willBlock && !me.besar) {
        // Cengkeraman makhluk besar menembus tangkisan biasa: Tepis tepat waktu, atau lompat/menjauh.
        // (Terhadap sesama makhluk besar ia hanya pukulan berat biasa: cukup ditangkis.)
        if (willParry) this.reactQueue.push({ at: this.t + Math.max(delay, st - 3 - Math.floor(r() * 4)), kind: 'parry', startup: st });
        else this.reactQueue.push({ at: this.t + Math.max(delay, st - (me.hover ? 8 : 14)), kind: 'hindar', startup: st });
      } else if (H && dist < H.jari + 1 && r() < p.block) {
        // Gelombang tanah: melompat (Lesat bagi makhluk melayang) tepat sebelum gelombang tiba, atau menangkis.
        const tiba = st + (opp.ph?.ac ?? 0) * Math.min(1, Math.max(0, (dist - H.dari) / (H.jari - H.dari)));
        if (r() < 0.55) this.reactQueue.push({ at: this.t + Math.max(delay, Math.round(tiba) - (me.hover ? 4 : 13)), kind: 'lompat', startup: st });
        else this.reactQueue.push({ at: this.t + delay, kind: 'block', startup: Math.round(tiba) });
      } else if (opp.move?.rendah && willBlock && !willParry && r() < 0.5 && dist < reachOf(opp.move, me.hurtR ?? HURT_R) + 0.6) {
        // Sapuan rendah (Sapuan Ekor): dilompati tepat sebelum ekor tiba (Lesat bagi makhluk melayang).
        this.reactQueue.push({ at: this.t + Math.max(delay, st - (me.hover ? 3 : 7)), kind: 'lompat', startup: st });
      } else this.reactQueue.push({ at: this.t + delay, kind: willParry ? 'parry' : willBlock ? 'block' : 'none', startup: st });
    }
    // Serangan jarak jauh lawan: tangkis, atau (anak sumpit yang melesat lurus) bergeser ke samping.
    if (opp.state === 'attack' && opp.move?.type === 'projectile' && opp.stateFrame === 1) {
      const roll = r(), hujan = opp.move.projectile?.hujan, st = opp.ph?.st ?? 18;
      if (hujan) {
        // Hujan kerikil jatuh di tempat berdiri saat dilepas: berlari keluar dari sana, atau menangkis selama batu berjatuhan.
        if (roll < p.block * 0.85) this.reactQueue.push({ at: this.t + Math.max(Math.round(p.reaction * 0.8), st - 1), kind: 'sisih', startup: hujan.waktu });
        else if (roll < p.block * 0.85 + 0.25) this.reactQueue.push({ at: this.t + st + hujan.waktu - 10, kind: 'block', startup: hujan.jeda * (opp.move.projectile.count - 1) });
      } else if (roll < p.block * 0.8) this.reactQueue.push({ at: this.t + Math.round(p.reaction * 0.8), kind: 'block', startup: 18 });
      else if (opp.move.projectile?.kind === 'dart' && roll < p.block * 0.8 + 0.3 && me.actionable) { this.plan = 'strafe'; this.planT = 24; }
    }
    for (const q of this.reactQueue) {
      // Ayunan makhluk besar lambat: niat menangkis tetap berlaku walau CPU masih terhuyung atau menyelesaikan serangannya.
      if (q.at === this.t && (me.actionable || (opp.besar && q.kind === 'block'))) {
        if (q.kind === 'block') this.blocking = q.startup + 14;
        else if (q.kind === 'parry') { this.blocking = 16; out.pressed.push('block'); }
        else if (q.kind === 'sisih') { this.sisih = { n: Math.round(q.startup * (0.8 + r() * 0.3)), s: r() < 0.5 ? 1 : -1, maju: r() < 0.6 ? 0.8 : -0.5 }; if (me.hover) out.pressed.push('jump'); }
        else if (q.kind === 'lompat') { out.pressed.push('jump'); this.reactQueue = this.reactQueue.filter((x) => x.at >= this.t && x !== q); return out; }
        else if (q.kind === 'hindar') {
          // Melompat mundur, melesat ke samping (makhluk melayang), atau mundur dari jangkauan cengkeraman.
          const lompat = me.hover || r() < 0.6, s = this.strafe;
          if (me.hover) { out.wx = -tz * s - tx * 0.4; out.wz = tx * s - tz * 0.4; } else { out.wx = -tx; out.wz = -tz; }
          out.mag = 1;
          if (lompat) out.pressed.push('jump');
          this.plan = 'retreat'; this.planT = 16;
          this.reactQueue = this.reactQueue.filter((x) => x.at >= this.t && x !== q);
          return out;
        }
      }
    }
    this.reactQueue = this.reactQueue.filter((q) => q.at >= this.t);
    // Menyisih dari hujan kerikil: berlari menyamping (sambil mendekat atau menjauh); berhenti bila lawan sudah terjangkau.
    if (this.sisih) {
      if (this.sisih.n-- <= 0 || me.inHitstun || dist < reach) this.sisih = null;
      else if (me.actionable) { const { s, maju } = this.sisih; out.wx = -tz * s + tx * maju; out.wz = tx * s + tz * maju; out.mag = 1; return out; }
    }

    if (this.blocking > 0) {
      this.blocking--;
      // Pemulihan makhluk besar lama: begitu pukulannya lewat, lepaskan tangkisan untuk membalas.
      if (opp.besar && opp.state === 'attack' && opp.ph && !opp.grab && opp.stateFrame >= opp.ph.st + opp.ph.ac && r() < p.whiffPunish) this.blocking = 0;
      if (this.blocking === 0 || opp.state === 'parried') this.blocking = 0;
      out.blockHeld = this.blocking > 0;
      if (out.blockHeld && me.state !== 'block' && me.state !== 'blockstun' && !out.pressed.includes('block')) out.pressed.push('block');
      if (out.blockHeld) return out;
    }

    // Lanjutkan rantai serangan.
    if (me.state === 'attack' && me.moveId?.startsWith('light')) {
      const idx = parseInt(me.moveId.slice(5), 10);
      // Senjata berkombo lebih dari 4 (Kerambit): rantai CPU ikut lebih panjang.
      const len = p.comboLen + Math.max(0, lightIds(me.moves).length - 4);
      // Makhluk besar tidak tersentak pukulan ringan: begitu ia mengayun, hentikan kombo lalu bertahan (sekali putusan per serangan).
      if (opp.besar?.tahanRingan && opp.state === 'attack' && opp.ph && opp.stateFrame < opp.ph.st) {
        const id = opp.buffer.frame - opp.stateFrame;
        if (this.ayunan?.id !== id) this.ayunan = { id, henti: r() < p.block };
        if (this.ayunan.henti) {
          if (!opp.move.cengkeram || me.besar) this.blocking = Math.max(this.blocking, opp.ph.st + opp.ph.ac - opp.stateFrame + 3);
          return out;
        }
      }
      // Sesama makhluk besar: patukan ringan yang kena tidak menyentak lawan, jadi dipotong ke serangan berat (sekali putusan per pukulan).
      if (me.besar && opp.besar?.tahanRingan && me.hitConfirmed && me.move?.kelas === 'ringan' && me.move.cancel?.includes('heavy')) {
        const id = me.buffer.frame - me.stateFrame;
        if (this.potong?.id !== id) this.potong = { id, ya: r() < p.cancel };
        if (this.potong.ya) { out.pressed.push('heavy'); return out; }
      }
      if (me.hitConfirmed && r() < p.cancel && me.meter >= 100 && idx >= 2) out.pressed.push('jurus');
      else if (idx < len && (me.hitConfirmed || r() < 0.5)) { if (this.t % 3 === 0) out.pressed.push('light'); }
      return out;
    }
    // Ilmu peringan tubuh (lompat ganda & melayang): di udara kadang melompat lagi, melayang, atau meluncur (jurus udara).
    if (me.state === 'air' && me.peringan) return this._udara(me, opp, out, dist, tx, tz, prof);
    this.layang = undefined;
    // Lesat (makhluk melayang): Serang selagi melesat bila lawan sudah dekat.
    if (me.state === 'lesat') {
      out.wx = me.lesat.x; out.wz = me.lesat.z; out.mag = 1;
      if (dist < 2.1 && me.stateFrame >= 3 && !opp.invulnerable && r() < 0.3 * aggr) out.pressed.push('light');
      return out;
    }
    if (!me.actionable) return out;

    // Hukum lawan yang terhuyung/meleset.
    const oppVulnerable = opp.state === 'parried' || (opp.state === 'attack' && opp.stateFrame > (opp.ph?.st ?? 0) + (opp.ph?.ac ?? 0) && !opp.hitConfirmed);
    if (oppVulnerable && dist < Math.max(reach, reachH) - 0.1 && r() < p.whiffPunish) {
      out.pressed.push(dist < reach - 0.1 && (dist > reachH - 0.1 || r() < 0.5) ? 'light' : 'heavy');
      return out;
    }

    // Pamungkas
    if (me.meter >= 300 && dist < (me.moves.ultimate.range * 0.8) && !opp.invulnerable && r() < p.ult * 0.05) { out.pressed.push('ultimate'); return out; }

    this.planT--;
    if (this.planT <= 0) {
      const roll = r();
      const backOff = 0.25 + 0.45 * aggr; // peluang mundur ke jarak senjata saat terlalu dekat
      if (dist < near) this.plan = roll < backOff ? 'retreat' : roll < backOff + 0.2 ? 'strafe' : 'attack';
      else if (shooter && dist <= reach) this.plan = roll < aggr ? 'attack' : roll < aggr + 0.25 ? 'strafe' : 'wait';
      else if (jaga && dist > reach) this.plan = roll < 0.4 ? 'ranged' : roll < 0.7 ? 'approach' : 'strafe';
      else if (dist > 6) this.plan = roll < rangedP ? 'ranged' : 'approach';
      else if (dist > reach) this.plan = roll < aggr ? 'approach' : roll < aggr + 0.25 ? 'strafe' : 'wait';
      else this.plan = roll < aggr ? 'attack' : roll < aggr + 0.2 ? 'retreat' : 'strafe';
      this.planT = 15 + Math.floor(r() * 30);
      if (r() < 0.3) this.strafe *= -1;
    }

    switch (this.plan) {
      case 'approach':
        out.wx = tx; out.wz = tz; out.mag = dist > 5 ? 1 : 0.7;
        if (reachD && dist > reach * (J.hentak ? 0.7 : lilit ? 0.6 : 1) && dist < reachD - 0.3 && me.meter >= J.cost && !opp.invulnerable && (!(J.hentak || lilit) || opp.pos.y < 0.05)
          && r() < 0.06 * (prof.jurusTengah ?? 0)) { out.pressed.push('jurus'); this.planT = 0; break; }
        if (dist < reach - 0.4) { this.plan = 'attack'; }
        else if ((me.hover || terkam) && dist > reach && dist < reachH && !opp.invulnerable && r() < 0.05 * aggr * (prof.terkam ?? 1)) { out.pressed.push('heavy'); this.planT = 0; break; } // Terjang Api, Terkaman dari jauh
        if (r() < p.jump * (prof.lompat ?? 1)) out.pressed.push('jump');
        break;
      case 'strafe':
        out.wx = -tz * this.strafe + tx * 0.2; out.wz = tx * this.strafe + tz * 0.2; out.mag = 0.6;
        if (me.hover && r() < 0.03 * (prof.lompat ?? 1)) out.pressed.push('jump'); // Lesat ke samping
        break;
      case 'retreat':
        out.wx = -tx; out.wz = -tz; out.mag = 0.6;
        if (me.hover && dist < 2.4 && r() < (jaga ? 0.3 : 0.08) * (prof.lompat ?? 1)) out.pressed.push('jump'); // Lesat menjauh
        if (near && dist > near + 0.6) this.planT = 0; // sudah di jarak senjata: rencana baru
        break;
      case 'ranged':
        if ((prof.jurusJauh ?? 0) > 0 && me.meter >= 100 && r() < prof.jurusJauh) { out.pressed.push('jurus'); this.planT = 0; }
        else if (me.cooldowns.ranged <= 0) { out.wx = -tx; out.wz = -tz; out.mag = 0.6; out.pressed.push('jurus'); this.planT = 0; }
        else if (jaga && dist < 5) { out.wx = -tz * this.strafe; out.wz = tx * this.strafe; out.mag = 0.7; }
        else { out.wx = tx; out.wz = tz; out.mag = 1; }
        break;
      case 'attack':
        if (dist > reach) { out.wx = tx; out.wz = tz; out.mag = 0.8; break; }
        {
          const roll = r(), cengkeram = me.moves.heavy?.cengkeram;
          // Mencengkeram lawan yang bertahan; melawan makhluk ber-super armor lebih sering memukul berat (menyentaknya).
          if (cengkeram && opp.isBlocking && dist < reachH && r() < 0.65) out.pressed.push('heavy');
          else if (lilit && opp.isBlocking && !opp.besar && me.meter >= J.cost && r() < 0.65) out.pressed.push('jurus');
          else if (opp.besar?.tahanRingan && dist < reachH && r() < 0.45) out.pressed.push('heavy');
          else if (roll < 0.62) out.pressed.push('light');
          else if (roll < 0.85) out.pressed.push(dist < reachH && !(terkam && r() < 0.6) ? 'heavy' : 'light'); // Terkaman lambat: jarang dipakai dari dekat
          else if (me.meter >= 100 && ((prof.jurusDekat ?? 1) >= 1 || r() < prof.jurusDekat)) out.pressed.push('jurus');
          else out.pressed.push('light');
        }
        this.planT = 20 + Math.floor(r() * 20);
        this.plan = jaga ? 'retreat' : 'wait';
        break;
      default: break;
    }
    return out;
  }

  /** CPU di udara untuk pendekar ber-ilmu peringan tubuh (characters.json → cpu.lompat = pengali seringnya melompat). */
  _udara(me, opp, out, dist, tx, tz, prof) {
    const r = this.rnd, k = prof.lompat ?? 1, j = me.moves.jurus;
    if (this.layang === undefined) this.layang = r() < 0.5;
    out.jumpHeld = this.layang;
    if (dist > 1.6) { out.wx = tx; out.wz = tz; out.mag = 1; }
    if (j?.luncur?.udara && !me.airJurusUsed && me.meter >= j.cost && !opp.invulnerable
      && dist > 1.2 && dist < (j.luncur.jarak ?? 5) + 1.0 && r() < 0.05 * k) out.pressed.push('jurus');
    else if (!me.gandaUsed && me.vel.y < 1.5 && r() < 0.06 * k) out.pressed.push('jump');
    else if (!me.airAttackUsed && dist < 1.8 && me.vel.y < 0 && r() < 0.15) out.pressed.push('light');
    return out;
  }
}

const HURT_R = 0.42; // jari-jari hurtbox bawaan (Fighter.hurtR; per karakter di characters.json → statistik.badan)

/**
 * Jarak pusat-ke-pusat terjauh yang masih kena: ujung kapsul senjata + jari-jari + hurtbox lawan + laju maju.
 * Proyektil senjata (anak sumpit): titik lepas + 85% jarak terbang.
 */
function reachOf(m, hurtR = HURT_R) {
  const pd = m?.type === 'projectile' ? m.projectile : null;
  if (pd) return (pd.depan ?? 0.7) + (pd.speed * pd.life / 60) * 0.85;
  const hb = m?.hitbox;
  if (!hb) return 2.2;
  if (m.sapuan) return m.sapuan.jari + hb.radius + hurtR; // kapsul yang berputar mengelilingi badan (Sapuan Ekor)
  const lunge = (m.lunge || 0) * (0.35 * m.startup + Math.min(2, m.active)) / 60;
  return hb.offset[2] + 0.4 * (hb.panjang || 0) + hb.radius + hurtR + lunge;
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Petarung: mesin keadaan logika (60 Hz tetap). Visual ditangani rig terpisah.
import * as THREE from 'three';
import common from './data/common.json';
import { InputBuffer } from '../core/input.js';
import { feel, phaseFrames } from './tuning.js';
import { defaultWeaponFor, getWeapon, movesFor, naturalWeapon, variantOf, isWeapon } from './weapons.js';

export const DT = 1 / 60;
const G = common.gravity;
const ACTIONABLE = new Set(['idle', 'walk', 'run']);
const STUN = new Set(['stagger', 'knockback', 'parried', 'blockstun']);
const _v = new THREE.Vector3();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const halus = (t) => t * t * (3 - 2 * t);
/** Lama salto lompatan kedua (ilmu peringan tubuh), frame. */
export const SALTO_FRAME = 26;

export class Fighter {
  /** weapon = { id, varian } dari weapons.json; bawaan = senjata bawaan karakter. Makhluk: diabaikan (serangan bawaan tubuh). */
  constructor(game, slot, def, palette, weapon = {}) {
    this.game = game;
    this.slot = slot;
    this.def = def;
    this.palette = palette;
    this.stats = def.stats; // characters.json → statistik (nyawa, jalan, lari, lompat, berat, tempo, badan)
    this.peringan = def.peringan || null; // characters.json → ilmu.peringan (lompat ganda & melayang)
    // Makhluk (CLAUDE.md §8): besar = super armor & pemulihan lambat; hover = melayang, tombol Lompat = Lesat.
    this.besar = def.besar || null;
    this.ukuran = def.ukuran ?? 1;               // tinggi badan dibanding pendekar biasa
    this.pulih = this.besar?.pemulihan ?? 1;     // pengali lama pemulihan (serangan, terhuyung, rebah, bangun)
    this.hover = def.melayang || null;
    this.setWeapon(weapon.id, weapon.varian);
    this.maxHp = this.stats.hp;
    this.buffer = new InputBuffer(feel.bufferFrame);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.meter = 0;
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.stateFrame = 0;
    this.move = null; this.moveId = null; this.ph = null;
    this.stunTotal = 0;
    this.hitDone = false; this.hitConfirmed = false;
    this.stun = 0;
    this.armorFrames = 0;
    this.cooldowns = { ranged: 0, lesat: 0 };
    this.comboCount = 0;
    this.comboDamage = 0;
    this.blockHeld = false;
    this.blockPressFrame = -999;
    this.prevBlockPress = -999;
    this.tepisFrame = -999; // frame Tepis berhasil terakhir (Balas Tepis, Badik)
    this.lambat = 0;        // sisa frame diperlambat anak sumpit
    this.lambatKali = 1;    // pengali laju jalan/lari selama diperlambat
    this.lambatWarna = null;
    this.lastPull = false;  // terhuyung karena Kait Tarik (efek debu terseret)
    this.runFrames = 0;
    this.walkPhase = 0;
    this.localMove = { x: 0, y: 0 };
    this.speedXZ = 0;
    this.airAttackUsed = false;
    this.ultPose = null;
    this.ultSpin = 0;       // laju putar senjata lentur saat Pamungkas (Pusaran Bara), rad/dtk
    this.larut = false;     // larut dalam kabut (Langkah Kabut, Kabut Pekat): tak terlihat & kebal
    // Ilmu peringan tubuh: lompatan kedua dipakai, sisa frame melayang (tahan Lompat) & melayang di puncak, salto.
    this.gandaUsed = false; this.layangSisa = this.peringan?.layangFrame ?? 0; this.puncakSisa = 0; this.saltoSisa = 0;
    this.saltoTotal = SALTO_FRAME;
    this.airJurusUsed = false;
    this.gravMul = 1;       // pengali gravitasi frame ini (melayang, meluncur)
    this.melayang = false;  // sedang melayang frame ini (jatuh dibatasi ilmu.peringan.layangJatuh)
    this.luncur = null;     // keadaan jurus luncur (Tapak Daun Jatuh)
    this.grab = null;       // sedang mencengkeram lawan: { opp, t, p, fase, lilit } (cengkeraman makhluk besar)
    this.heldTilt = 0;      // miring badan saat dicengkeram (rad, untuk rig)
    this.heldTurun = 0;     // badan yang dibanting merapat ke tanah (m, untuk rig)
    this.heldLilit = false; // terlilit (Lilitan Naga): berdiri terjepit, bukan terangkat (untuk rig)
    this.sudahBanting = false; // pemulihan sesudah membanting (klip bantingan diteruskan)
    this.lesat = null;      // arah Lesat (makhluk melayang)
    this.buffer.clear();
  }

  get grounded() { return this.pos.y <= 1e-4 && this.vel.y <= 0; }
  get actionable() { return ACTIONABLE.has(this.state); }
  get invulnerable() { return this.larut || ['held', 'knockdown', 'getup', 'ko', 'ultimate', 'victory', 'defeat'].includes(this.state); }
  get isBlocking() { return this.state === 'block' || this.state === 'blockstun'; }
  get inHitstun() { return STUN.has(this.state) && this.state !== 'blockstun' || this.state === 'launch'; }
  forward(out = new THREE.Vector3()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  setState(s) {
    if (this.grab && s !== 'attack') this._lepasCengkeram(); // terganggu saat mencengkeram: lawan terlepas
    this.state = s; this.stateFrame = 0;
    this.gravMul = 1; this.melayang = false;
    if (s !== 'held') { this.heldTilt = 0; this.heldTurun = 0; this.heldLilit = false; }
    if (s !== 'air' && s !== 'attack') this.saltoSisa = 0;
    if (this.larut && s !== 'attack' && s !== 'ultimate') this.larut = false; // kabut tidak pernah tertinggal
  }

  /** Pengali laju gerak (jalan, lari, lompat) — < 1 selama diperlambat anak sumpit. */
  get slowMul() { return this.lambat > 0 ? this.lambatKali : 1; }

  /** Diperlambat anak sumpit: `frame` frame, laju dikali `kali` (yang lebih lama/lebih lambat dipakai). */
  slowDown(frame, kali, warna) {
    if (this.lambat <= 0 || kali < this.lambatKali) this.lambatKali = kali;
    this.lambat = Math.max(this.lambat, frame);
    if (warna) this.lambatWarna = warna;
  }

  /** Jari-jari hurtbox (characters.json → statistik.badan.jari). */
  get hurtR() { return this.stats.hurtR ?? 0.42; }
  /** Jari-jari badan untuk tabrakan antarpetarung & rintangan (0,45 m untuk hurtbox 0,42 m). */
  get bodyR() { return 0.45 * this.hurtR / 0.42; }

  /** Lama rebah & bangun (frame): makhluk besar lebih lambat pulih. */
  get rebahFrame() { return Math.round(feel.terlempar.rebahFrame * this.pulih); }
  get bangunFrame() { return Math.round(feel.terlempar.bangunFrame * this.pulih); }

  /** Kapsul hurtbox (titik bawah, atas, jari-jari); tinggi & titik bawah dari statistik.badan. */
  hurtbox(a, b) {
    a.set(this.pos.x, this.pos.y + (this.stats.hurtY ?? 0.35), this.pos.z);
    b.set(this.pos.x, this.pos.y + (this.stats.hurtH ?? 1.5), this.pos.z);
    return this.hurtR;
  }

  /** Tinggi titik benturan (dunia) yang masih di badan: pendekar 0,6–1,5 m; makhluk menurut hurtbox-nya. */
  tinggiKena(y) {
    const lo = this.def.makhluk ? this.stats.hurtY : 0.6, hi = this.def.makhluk ? this.stats.hurtH : 1.5;
    return Math.min(Math.max(y, this.pos.y + lo), this.pos.y + hi);
  }

  /**
   * Senjata dipakai: serangan ringan & berat dari weapons.json, jurus/jarak jauh/Pamungkas tetap milik karakter.
   * Dipanggil ulang bila nilai senjata diubah di Panel Setel (refreshMoves). Makhluk tidak memakai sistem senjata:
   * weaponId = null dan serangan ringan/berat/udara dari characters.json → serangan.
   */
  setWeapon(id, varian) {
    const alami = naturalWeapon(this.def);
    if (alami) { this.weaponId = null; this.weapon = alami; this.weaponVariant = null; this.refreshMoves(); return; }
    this.weaponId = isWeapon(id) ? id : defaultWeaponFor(this.def.id);
    this.weapon = getWeapon(this.weaponId);
    this.weaponVariant = variantOf(this.weaponId, varian)?.id ?? null;
    this.refreshMoves();
  }

  refreshMoves() {
    this.moves = movesFor(this.def, this.weaponId);
    if (this.moveId && this.moves[this.moveId]) this.move = this.moves[this.moveId];
  }

  /**
   * Kapsul hitbox serangan jarak dekat: titik a, b (dunia) diisi, jari-jari dikembalikan.
   * Senjata: kapsul sepanjang bilah (pangkal → ujung). Bila rig model punya tabel kalibrasi dari posisi tulang
   * (frame aktif awal–tengah–akhir) tabel itu dipakai; jika tidak, kapsul searah hadap di offset data.
   * Tendangan & serangan area: bola (a = b). Sapuan (jurus `sapuan`): kapsul yang berputar di depan badan.
   * Dorong (jurus gelombang kejut `dorong`): kapsul lurus di depan telapak yang memanjang.
   */
  hitCapsule(m, a, b) {
    const hb = m.hitbox;
    if (m.sapuan) {
      // Sapuan busur (mis. Cambuk Bara): kapsul dari `pangkal` m ke `jari` m di depan badan, memutar dari `dari`° ke `ke`°
      // (kanan positif) selama fase aktif.
      const S = m.sapuan, ph = this.ph;
      const p = ph ? clamp01((this.stateFrame - ph.st) / Math.max(1, ph.ac - 1)) : 0;
      const ang = THREE.MathUtils.degToRad(S.dari + (S.ke - S.dari) * p), sn = Math.sin(ang), cs = Math.cos(ang), y = hb.offset[1];
      this.localToWorld([sn * S.pangkal, y, cs * S.pangkal], a);
      this.localToWorld([sn * S.jari, y, cs * S.jari], b);
      return hb.radius;
    }
    if (m.dorong) {
      // Gelombang kejut (mis. Tapak Dorong): kapsul lurus di depan telapak dari `dari` m, ujungnya memanjang sampai
      // `jari` m selama fase aktif — lawan di mana pun di sepanjang jalur gelombang terkena.
      const D = m.dorong, ph = this.ph, y = hb.offset[1];
      const p = ph ? clamp01((this.stateFrame - ph.st + 1) / Math.max(1, ph.ac)) : 1;
      this.localToWorld([0, y, D.dari], a);
      this.localToWorld([0, y, D.dari + (D.jari - D.dari) * p], b);
      return hb.radius;
    }
    const tab = this.rig?.hitboxTable?.[this.moveId];
    if (tab && this.ph && tab.length === 3) {
      const p = clamp01((this.stateFrame - this.ph.st) / Math.max(1, this.ph.ac - 1)) * 2;
      const i0 = Math.min(1, Math.floor(p)), t = p - i0;
      const A = tab[i0], B = tab[i0 + 1];
      const at = (k) => A[k] + (B[k] - A[k]) * t;
      this.localToWorld([at(0), at(1), at(2)], a);
      if (A.length >= 6) this.localToWorld([at(3), at(4), at(5)], b); else b.copy(a);
      return hb.radius;
    }
    const o = hb.offset, L = hb.panjang || 0;
    if (L > 0) {
      this.localToWorld([o[0], o[1], o[2] - 0.6 * L], a);
      this.localToWorld([o[0], o[1], o[2] + 0.4 * L], b);
    } else { this.localToWorld(o, a); b.copy(a); }
    return hb.radius;
  }

  /** Posisi dunia dari offset lokal [kanan, atas, depan]. */
  localToWorld(off, out = new THREE.Vector3()) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    // kanan karakter = -X lokal saat menghadap +Z
    const rx = -c, rz = s;
    return out.set(
      this.pos.x + rx * off[0] + s * off[2],
      this.pos.y + off[1],
      this.pos.z + rz * off[0] + c * off[2]
    );
  }

  /**
   * @param inp {wx, wz, mag, pressed[], blockHeld}
   * @param opp Fighter lawan
   */
  tick(inp, opp) {
    this.buffer.window = feel.bufferFrame; // dapat diubah langsung dari Panel Setel
    this.buffer.tick();
    for (const a of inp.pressed) {
      if (a === 'block') { this.prevBlockPress = this.blockPressFrame; this.blockPressFrame = this.buffer.frame; }
      this.buffer.press(a);
    }
    this.blockHeld = inp.blockHeld;
    if (this.cooldowns.ranged > 0) this.cooldowns.ranged--;
    if (this.cooldowns.lesat > 0) this.cooldowns.lesat--;
    if (this.lambat > 0) this.lambat--;
    if (this.armorFrames > 0) this.armorFrames--;
    if (this.saltoSisa > 0) this.saltoSisa--;
    this.gravMul = 1; this.melayang = false;

    const dx = opp.pos.x - this.pos.x, dz = opp.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    this.toOpp = { x: dx / (dist || 1), z: dz / (dist || 1), dist };
    const desiredYaw = Math.atan2(dx, dz);

    // Gerak relatif hadap (untuk animasi langkah samping).
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this.localMove.x = inp.wx * -fz + inp.wz * fx; // kanan layar ≈ kanan karakter
    this.localMove.y = inp.wx * fx + inp.wz * fz;

    if (this.actionable && this.comboCount) { this.comboCount = 0; this.comboDamage = 0; }

    switch (this.state) {
      case 'idle': case 'walk': case 'run':
        this._ground(inp, opp, desiredYaw);
        break;
      case 'air':
        if (this.peringan && this._peringan(inp)) break;
        if (this._airJurus(opp)) break;
        if (!this.airAttackUsed && this.buffer.consume('light')) { this.airAttackUsed = true; this.startMove('air', opp); }
        else this._turnToward(desiredYaw, 0.15);
        // sedikit kendali di udara
        this.vel.x += inp.wx * 4 * DT; this.vel.z += inp.wz * 4 * DT;
        break;
      case 'attack':
        this._attack(inp, opp);
        break;
      case 'lesat':
        this._lesat(inp, opp, desiredYaw);
        break;
      case 'held': // dicengkeram makhluk besar: posisi diatur pencengkeram
        this.vel.set(0, 0, 0);
        if (opp.grab?.opp !== this) this.setState(this.pos.y > 0.05 ? 'air' : 'idle');
        break;
      case 'block':
        this._turnToward(desiredYaw, 0.3);
        this.vel.x = 0; this.vel.z = 0;
        if (!this.blockHeld) this.setState('idle');
        break;
      case 'blockstun': case 'stagger': case 'knockback': case 'parried':
        this._friction(common.knockback.friction);
        if (--this.stun <= 0) this.setState(this.state === 'blockstun' && this.blockHeld ? 'block' : 'idle');
        break;
      case 'landing':
        this.vel.x = 0; this.vel.z = 0;
        if (this.stateFrame >= Math.round(common.landingLag * this.pulih)) this.setState('idle');
        break;
      case 'knockdown':
        this._friction(10);
        if (this.stateFrame >= this.rebahFrame) this.setState('getup');
        break;
      case 'getup':
        if (this.stateFrame >= this.bangunFrame) this.setState('idle');
        break;
      case 'ko':
        this._friction(10);
        break;
      case 'ultimate': case 'victory': case 'defeat':
        this.vel.x = 0; this.vel.z = 0;
        break;
      default: break;
    }

    this._physics();
    this.stateFrame++;
  }

  _turnToward(yaw, rate) {
    let d = yaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * rate;
  }

  _friction(k) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp < 1e-4) return;
    const ns = Math.max(0, sp - k * DT);
    this.vel.x *= ns / sp; this.vel.z *= ns / sp;
  }

  /** Lompatan kedua, melayang, dan jurus udara dapat dipakai lagi (di tanah / lompatan baru). */
  _resetUdara() {
    this.gandaUsed = false; this.airJurusUsed = false; this.puncakSisa = 0;
    this.layangSisa = this.peringan?.layangFrame ?? 0;
  }

  /**
   * Ilmu peringan tubuh (characters.json → ilmu.peringan): tekan Lompat sekali lagi di udara → lompatan kedua (salto),
   * melayang sebentar di puncaknya (`layangPuncak` frame); tahan Lompat saat jatuh → melayang turun pelan
   * (`layangJatuh` m/dtk, paling lama `layangFrame` frame per lompatan). true = lompatan kedua dimulai frame ini.
   */
  _peringan(inp) {
    const P = this.peringan;
    if (!this.gandaUsed && this.buffer.consume('jump')) {
      this.gandaUsed = true;
      this.vel.y = P.lompatGanda * this.slowMul;
      const sp = this.stats.walk * 1.15 * this.slowMul, len = Math.hypot(inp.wx, inp.wz);
      if (inp.mag > 0.2 && len > 0) { this.vel.x = inp.wx / len * sp; this.vel.z = inp.wz / len * sp; }
      else { this.vel.x *= 0.4; this.vel.z *= 0.4; }
      this.puncakSisa = P.layangPuncak ?? 0;
      this.saltoSisa = SALTO_FRAME;
      this.game.emit('jump', { f: this, ganda: true });
      return true;
    }
    if (this.gandaUsed && this.puncakSisa > 0 && this.vel.y < 1.0) {
      this.puncakSisa--;
      this.gravMul = 0.12; this.vel.y *= 0.9;
      this.melayang = true;
    } else if (inp.jumpHeld && this.vel.y < 0 && this.layangSisa > 0) {
      this.layangSisa--;
      this.melayang = true;
    }
    return false;
  }

  /** Jurus yang dapat dipakai di udara (luncur `udara: true`, mis. Tapak Daun Jatuh): sekali per lompatan. */
  _airJurus(opp) {
    const j = this.moves.jurus;
    if (!j?.luncur?.udara || this.airJurusUsed || this.meter < j.cost || !this.buffer.peek('jurus')) return false;
    this.buffer.consume('jurus');
    this.meter -= j.cost;
    this.airJurusUsed = true;
    this.startMove('jurus', opp);
    return true;
  }

  _ground(inp, opp, desiredYaw) {
    if (!this.grounded) { this.setState('air'); return; }
    if (this.tryActions(inp, opp, ['ultimate', 'jurus', 'ranged', 'heavy', 'light'])) return;
    if (this.blockHeld) { this.setState('block'); this.vel.x = 0; this.vel.z = 0; return; }
    if (this.hover && this.cooldowns.lesat <= 0 && this.buffer.consume('jump')) { this._lesatMulai(inp); return; }
    if (!this.hover && this.buffer.consume('jump')) {
      this.vel.y = this.stats.jump;
      const sp = (this.state === 'run' ? this.stats.run * 0.75 : this.stats.walk) * this.slowMul;
      this.vel.x = inp.wx * sp; this.vel.z = inp.wz * sp;
      this.airAttackUsed = false;
      this._resetUdara();
      this.setState('air');
      this.game.emit('jump', { f: this });
      return;
    }
    const mag = inp.mag;
    if (mag > 0.12) {
      this.runFrames = (mag > 0.85 || inp.run) ? this.runFrames + 1 : 0;
      const running = this.runFrames > 5;
      const sp = (running ? this.stats.run : this.stats.walk * Math.min(1, mag / 0.7)) * this.slowMul;
      const len = Math.hypot(inp.wx, inp.wz) || 1;
      const tx = inp.wx / len * sp, tz = inp.wz / len * sp;
      const k = 1 - Math.exp(-DT * 20);
      this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
      const st = running ? 'run' : 'walk';
      if (this.state !== st) this.state = st;
      // Saat lari menjauh/menyamping, hadap arah lari; selain itu kunci ke lawan.
      const toward = (inp.wx * this.toOpp.x + inp.wz * this.toOpp.z) / len;
      if (running && toward < 0.3) this._turnToward(Math.atan2(inp.wx, inp.wz), 0.25);
      else this._turnToward(desiredYaw, 0.25);
      const prev = this.walkPhase;
      this.walkPhase += sp * DT * (running ? 2.3 : 2.9) / this.ukuran; // badan besar: langkah lebih panjang
      if (!this.hover && Math.floor(prev / Math.PI) !== Math.floor(this.walkPhase / Math.PI)) this.game.emit('step', { f: this, run: running });
    } else {
      this.runFrames = 0;
      const k = 1 - Math.exp(-DT * 18);
      this.vel.x -= this.vel.x * k; this.vel.z -= this.vel.z * k;
      if (this.state !== 'idle') this.state = 'idle';
      this._turnToward(desiredYaw, 0.25);
    }
    this.speedXZ = Math.hypot(this.vel.x, this.vel.z);
  }

  /**
   * Lesat (makhluk melayang, characters.json → melayang.lesat): pengganti lompat — melesat rendah-cepat ke arah joystick
   * (diam: ke arah lawan) selama `frame` frame, lalu tidak bisa dipakai lagi selama `jeda` frame. Selama melesat ia lolos
   * dari gelombang tanah dan cengkeraman, dan bisa langsung menyerang (Serang = serangan `air`).
   */
  _lesatMulai(inp) {
    const len = Math.hypot(inp.wx, inp.wz);
    this.lesat = len > 0.2 ? { x: inp.wx / len, z: inp.wz / len } : { x: this.toOpp.x, z: this.toOpp.z };
    this.cooldowns.lesat = this.hover.lesat.jeda;
    this.runFrames = 0;
    this.setState('lesat');
    this.game.emit('jump', { f: this, lesat: true });
  }

  _lesat(inp, opp, desiredYaw) {
    const L = this.hover.lesat, f = this.stateFrame;
    const k = f < L.frame * 0.6 ? 1 : lerp(1, 0.3, (f - L.frame * 0.6) / Math.max(1, L.frame * 0.4));
    this.vel.x = this.lesat.x * L.laju * k * this.slowMul; this.vel.z = this.lesat.z * L.laju * k * this.slowMul;
    this._turnToward(desiredYaw, 0.2);
    if (f >= 3) {
      if (this.buffer.consume('light')) { this.startMove('air', opp); return; }
      if (this.tryActions(inp, opp, ['ultimate', 'jurus', 'ranged', 'heavy'])) return;
    }
    if (f >= L.frame) this.setState('idle');
  }

  /** Coba memulai aksi dari buffer; `allowed` membatasi (dipakai untuk cancel). */
  tryActions(inp, opp, allowed) {
    const b = this.buffer;
    if (allowed.includes('ultimate') && b.peek('ultimate') && this.meter >= this.moves.ultimate.cost) {
      b.consume('ultimate');
      this.meter -= this.moves.ultimate.cost;
      this.startMove('ultimate', opp);
      this.game.startUltimate(this, opp);
      return true;
    }
    if (b.peek('jurus')) {
      const len = Math.hypot(inp.wx, inp.wz);
      const away = len > 0.4 && (inp.wx * this.toOpp.x + inp.wz * this.toOpp.z) / len < -0.5;
      const canJurus = allowed.includes('jurus') && this.meter >= this.moves.jurus.cost;
      const canRanged = allowed.includes('ranged') && this.cooldowns.ranged <= 0;
      if (away && canRanged) { b.consume('jurus'); this.startMove('ranged', opp); return true; }
      if (canJurus && !away) { b.consume('jurus'); this.meter -= this.moves.jurus.cost; this.startMove('jurus', opp); return true; }
      if (!canJurus && canRanged) { b.consume('jurus'); this.startMove('ranged', opp); return true; }
    }
    if (allowed.includes('heavy') && b.consume('heavy')) { this.startMove('heavy', opp); return true; }
    if (allowed.includes('light') && b.consume('light')) { this.startMove('light1', opp); return true; }
    return false;
  }

  startMove(id, opp) {
    const m = this.moves[id];
    this.move = m; this.moveId = id;
    this.ph = phaseFrames(m);
    if (this.pulih !== 1) { // makhluk besar: pemulihan serangan lebih lama
      const rc = Math.round(this.ph.rc * this.pulih);
      this.ph = { ...this.ph, rc, total: this.ph.st + this.ph.ac + rc };
    }
    this.hitDone = false; this.hitConfirmed = false;
    this.sudahBanting = false;
    this.setState(id === 'ultimate' ? 'ultimate' : 'attack');
    // Arahkan otomatis ke lawan pada awal serangan (bantuan bidik ringan).
    if (opp && this.toOpp && this.toOpp.dist < 7) this.yaw = Math.atan2(this.toOpp.x, this.toOpp.z);
    if (this.grounded) { this.vel.x *= 0.3; this.vel.z *= 0.3; }
    if (m.type === 'projectile' && id === 'ranged') this.cooldowns.ranged = m.cooldown;
    this.luncur = null;
    if (m.type === 'luncur' && m.luncur) this._luncurMulai(m);
    this.game.emit('moveStart', { f: this, id, move: m });
  }

  /** Jumlah frame ancang-ancang yang ditahan (serangan berat), 0 bila tidak ada. */
  get holdFrames() {
    if (this.state !== 'attack' || !this.move?.antisipasi || !this.ph) return 0;
    return Math.max(0, Math.min(feel.antisipasi.tahanFrame, this.ph.st - 3));
  }

  /** Sedang menahan ancang-ancang (untuk getar & kilau). */
  get anticipating() {
    const h = this.holdFrames;
    return h > 0 && this.stateFrame >= this.ph.st - h && this.stateFrame < this.ph.st;
  }

  _attack(inp, opp) {
    const m = this.move, f = this.stateFrame;
    const { st, ac, rc, speed } = this.ph;
    const fwd = this.forward(_v);

    if (this.grab) { this._cengkeramTick(m, opp); return; }
    if (this.luncur) this._luncurTick(m, f, opp);
    else if (this.grounded) {
      if (f < st + ac && m.lunge) {
        // Badan besar bersentuhan dari jarak lebih jauh: jangan terus mendorong lawan.
        const close = this.toOpp.dist < (this.besar || opp.besar ? Math.max(1.05, this.bodyR + opp.bodyR + 0.1) : 1.05);
        // Kecepatan serangan memendekkan frame; laju maju dikali agar jaraknya tetap.
        const k = close ? 0 : m.lunge * speed * (f < st ? 0.35 : 1.0);
        this.vel.x = fwd.x * k; this.vel.z = fwd.z * k;
      } else this._friction(20);
    }

    const hold = this.holdFrames;
    if (hold && f === st - hold) this.game.emit('anticipate', { f: this, id: this.moveId, move: m });

    // Langkah Kabut (type teleport): larut dalam kabut di tengah ancang-ancang, muncul di samping lawan sebelum memukul.
    if (m.type === 'teleport' && m.teleport) {
      const T = m.teleport;
      if (f === Math.round(T.larut * st)) {
        this.larut = true;
        this.game.emit('larut', { f: this, pos: this.pos.clone() });
      }
      if (f === Math.round(T.muncul * st)) this._muncul(opp, T.jarak);
    }

    if (f === st) {
      this.game.emit('active', { f: this, id: this.moveId, move: m });
      if (m.type === 'projectile') this.game.projectiles.spawn(this, m.projectile);
      if (m.type === 'shield') this.armorFrames = m.armorFrames;
    }
    if (f >= st && f < st + ac && !this.hitDone && (m.hitbox || m.hentak)) {
      this.game.combat.checkMelee(this, opp, m);
      if (this.grab) { this._cengkeramTick(m, opp); return; }
    }

    // Rantai serangan ringan (juga saat meleset) dan cancel ke jurus saat kena.
    if (m.next && f >= st + ac - 1 && this.buffer.consume('light')) { this.startMove(m.next, opp); return; }
    if (this.hitConfirmed && f >= st && m.cancel && m.cancel.length) {
      if (this.tryActions(inp, opp, m.cancel)) { this.game.emit('cancel', { f: this }); return; }
    }

    if (!this.grounded && this.moveId === 'air' && this.pos.y <= 1e-4) { this.setState('landing'); return; }
    if (f >= st + ac + rc) this.setState(this.grounded ? 'idle' : 'air');
  }

  /**
   * Cengkeraman yang membanting (serangan `cengkeram`, mis. Buto Alas): dimulai CombatSystem saat tangan menangkap lawan.
   * Lawan diangkat dari tempatnya tertangkap (`angkat` frame) ke `puncak`, ditahan (`tahan`), lalu dibanting (`banting`)
   * ke `jatuh`; keduanya letak kaki lawan [depan, tinggi] m dari kaki pencengkeram. Frame serangan ditahan di akhir fase
   * aktif selama itu; sesudahnya pemulihan biasa.
   */
  mulaiCengkeram(opp) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = opp.pos.x - this.pos.x, dz = opp.pos.z - this.pos.z;
    const lilit = this.move.cengkeram.lilit ? { lilit: 0, remas: 0 } : null;
    this.grab = { opp, t: 0, p: 0, fase: lilit ? 'lilit' : 'angkat', dari: [s * dz - c * dx, opp.pos.y, s * dx + c * dz], lilit };
    opp.vel.set(0, 0, 0);
    opp.setState('held');
    opp.heldLilit = !!lilit;
  }

  _cengkeramTick(m, opp) {
    if (m.cengkeram.lilit) { this._lilitTick(m, opp); return; }
    const C = m.cengkeram, S = this.grab, A = S.dari, B = C.puncak, D = C.jatuh, M = C.miring ?? 1.2;
    const t = S.t++, a = C.angkat, b = a + C.tahan;
    this.vel.x = 0; this.vel.z = 0;
    this.stateFrame = this.ph.st + this.ph.ac - 1;
    let x = 0, h, d, miring;
    if (t < a) {
      const u = halus(t / a);
      x = lerp(A[0], 0, u); h = lerp(A[1], B[1], u); d = lerp(A[2], B[0], u);
      miring = u * M; S.fase = 'angkat'; S.p = t / a;
    } else if (t < b) { [d, h] = B; miring = M; S.fase = 'tahan'; S.p = (t - a) / C.tahan; }
    else {
      const u = Math.min(1, (t - b + 1) / C.banting);
      d = lerp(B[0], D[0], u); h = lerp(B[1], D[1], u * u); miring = lerp(M, 1.5, u);
      opp.heldTurun = 0.68 * u * u; // telentang di tanah: pusat badan turun dari setinggi panggul ke tebal badan
      S.fase = 'banting'; S.p = u;
    }
    this.localToWorld([x, h, d], opp.pos);
    opp.yaw = this.yaw + Math.PI;
    opp.heldTilt = miring;
    if (t >= b + C.banting - 1) this._banting(m, opp);
  }

  /**
   * Cengkeraman yang melilit (`cengkeram.lilit`, mis. Lilitan Naga): lawan ditarik ke `letak` [depan, tinggi] m selagi badan
   * melingkarinya (`lilit` frame), diremas `remas.kali` kali tiap `remas.jeda` frame (masing-masing `remas.damage`), lalu
   * lilitan mengencang (`lepas` frame) dan melontarkannya (kerusakan penutup `damage`, `push`, `naik`).
   * grab.lilit = { lilit, remas } (0–1) dibaca rig: seberapa jauh badan melingkar & seberapa kencang.
   */
  _lilitTick(m, opp) {
    const C = m.cengkeram, S = this.grab, R = C.remas, L = S.lilit, t = S.t++, akhir = C.lilit + R.kali * R.jeda;
    this.vel.x = 0; this.vel.z = 0;
    this.stateFrame = this.ph.st + this.ph.ac - 1;
    const u = halus(clamp01(t / C.lilit));
    L.lilit = u; S.p = u;
    this.localToWorld([lerp(S.dari[0], 0, u), lerp(S.dari[1], C.letak[1], u), lerp(S.dari[2], C.letak[0], u)], opp.pos);
    opp.yaw = this.yaw + Math.PI;
    if (t < C.lilit) { opp.heldTilt = 0.05 * u; return; }
    if (t >= akhir) { // mengencang terakhir kali, lalu dilontarkan
      S.fase = 'lepas'; L.remas = halus(clamp01((t - akhir + 1) / C.lepas));
      opp.heldTilt = 0.05 + 0.12 * L.remas;
      if (t >= akhir + C.lepas - 1) this._banting(m, opp);
      return;
    }
    S.fase = 'remas';
    const k = (t - C.lilit) % R.jeda, tekan = R.jeda - 5; // mengencang di akhir tiap jeda, lalu mengendur
    L.remas = k >= tekan ? (k - tekan + 1) / 5 : Math.max(0, 1 - (k + 1) / 5) * (t - C.lilit >= R.jeda ? 1 : 0);
    opp.heldTilt = 0.05 + 0.1 * L.remas;
    if (k !== R.jeda - 1) return;
    const pos = opp.pos.clone(); pos.y += 1.0;
    this.game.combat.resolve(this, opp, { ...m, damage: R.damage, kelas: 'ringan', meterGain: 0, remas: true }, pos, false);
    if (opp.hp <= 0) { this.grab = null; this.sudahBanting = true; } // kalah oleh remasan: lilitan terlepas
  }

  /** Lawan membentur tanah (atau dilontarkan lilitan): kerusakan cengkeraman, lalu ia terpental rendah dan rebah. */
  _banting(m, opp) {
    const C = m.cengkeram, lilit = !!C.lilit;
    this.grab = null;
    this.sudahBanting = true;
    opp.pos.y = 0;
    opp.setState('stagger'); opp.stun = 1; opp.stunTotal = 1; // tidak lagi `held` (kebal) saat kerusakan dihitung
    const pos = opp.pos.clone(); pos.y += lilit ? 1.0 : 0.35;
    this.game.emit(lilit ? 'lontar' : 'banting', { att: this, def: opp, pos: opp.pos.clone() });
    this.game.combat.resolve(this, opp, { ...m, damage: C.damage, push: C.push ?? 2.5, jatuhkan: { naik: C.naik ?? 5 }, banting: true }, pos, false);
  }

  _lepasCengkeram() {
    const o = this.grab.opp;
    this.grab = null;
    if (o.state === 'held') { o.vel.set(0, 0, 0); o.setState(o.pos.y > 0.05 ? 'air' : 'idle'); }
  }

  /**
   * Jurus luncur (type `luncur`, mis. Tapak Daun Jatuh) — characters.json → jurus.luncur: dari tanah melompat
   * (`naik` m/dtk) selama ancang-ancang; dari udara melayang di tempat (`angkat` m/dtk, gravitasi dikurangi). Pada frame
   * aktif pertama meluncur lurus ke depan lawan (`laju` m/dtk, paling jauh `jarak` m, berhenti sebelum badan
   * bertabrakan) sambil menebas ke bawah; hitbox aktif sampai 3 frame setelah mendarat, lalu pemulihan.
   * Terkaman (`tunda`): jongkok dulu (bagian ancang-ancang), lalu melompat ke tempat lawan berdiri saat itu; selagi di udara
   * sasarannya hanya bisa bergeser `kejar` m/dtk, jadi lawan yang berlari ke samping lolos.
   */
  _luncurMulai(m) {
    const L = m.luncur, fwd = this.forward(_v);
    this.luncur = { udara: this.pos.y > 0.05, mendarat: -1, akhir: -1, h0: 0 };
    if (!this.luncur.udara) { if (!L.tunda) this.vel.set(fwd.x * (L.maju ?? 0), L.naik, fwd.z * (L.maju ?? 0)); }
    else { this.vel.x *= 0.3; this.vel.z *= 0.3; this.vel.y = Math.max(0, this.vel.y) * 0.3 + (L.angkat ?? 1.2); }
  }

  _luncurTick(m, f, opp) {
    const L = m.luncur, S = this.luncur, { st, ac } = this.ph;
    if (f < st) {
      this.gravMul = S.udara ? 0.25 : 1;
      const T = S.sasaran;
      if (L.tunda && !S.udara) {
        const lepas = Math.round(L.tunda * st);
        if (f < lepas) this._friction(30);
        else if (f === lepas) {
          const d = this.forward(_v);
          this.vel.set(d.x * (L.maju ?? 0), L.naik, d.z * (L.maju ?? 0));
          S.sasaran = { x: opp.pos.x, z: opp.pos.z };
          this.game.emit('terkam', { f: this });
        } else if (T) {
          const dx = opp.pos.x - T.x, dz = opp.pos.z - T.z, k = Math.min(1, ((L.kejar ?? 0) * DT) / (Math.hypot(dx, dz) || 1));
          T.x += dx * k; T.z += dz * k;
        }
      }
      if (T) this._turnToward(Math.atan2(T.x - this.pos.x, T.z - this.pos.z), 0.3);
      else if (this.toOpp.dist < 9) this._turnToward(Math.atan2(this.toOpp.x, this.toOpp.z), 0.3);
      return;
    }
    if (f === st) {
      const T = S.sasaran, jauh = T ? Math.hypot(T.x - this.pos.x, T.z - this.pos.z) || 1 : this.toOpp.dist;
      const ux = T ? (T.x - this.pos.x) / jauh : this.toOpp.x, uz = T ? (T.z - this.pos.z) / jauh : this.toOpp.z, h = Math.max(0, this.pos.y);
      const d = Math.min(L.jarak ?? 5, Math.max(0, jauh - this.bodyR - opp.bodyR - 0.05));
      const n = Math.max(4, Math.min(ac - 3, Math.ceil(Math.hypot(d, h) / (L.laju * DT))));
      this.yaw = Math.atan2(ux, uz);
      this.vel.set(ux * d / (n * DT), -h / (n * DT), uz * d / (n * DT));
      S.akhir = st + n; S.h0 = h;
      this.game.emit('luncur', { f: this, dari: this.pos.clone() });
    }
    if (S.mendarat < 0) {
      this.gravMul = 0;
      // Meluncur dari ketinggian: selesai saat menyentuh tanah; luncur datar (mulai di tanah): setelah n frame.
      if (f > st && (S.h0 > 0.05 ? this.pos.y <= 1e-4 : f >= S.akhir)) this._luncurMendarat(f);
    } else this._friction(30);
  }

  _luncurMendarat(f) {
    const S = this.luncur;
    if (!S || S.mendarat >= 0 || f < this.ph.st) return;
    S.mendarat = f;
    this.pos.y = 0;
    this.vel.set(this.vel.x * 0.15, 0, this.vel.z * 0.15);
    this.ph = { ...this.ph, ac: Math.max(1, f - this.ph.st + 3) };
    this.game.emit('land', { f: this, hard: false });
    this.game.emit('luncurMendarat', { f: this, pos: this.pos.clone() });
  }

  /**
   * Muncul dari kabut `jarak` m dari lawan, di sampingnya (±80° dari garis kedua petarung, sedikit condong ke sisi
   * asal), menghadap lawan. Sisi dipilih acak; bila terlalu dekat tepi arena, sisi yang lebih ke dalam.
   */
  _muncul(opp, jarak) {
    const dx = this.pos.x - opp.pos.x, dz = this.pos.z - opp.pos.z;
    const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    const R = (this.game.arena?.radius ?? 9) - 0.6;
    const spot = (s) => ({ x: opp.pos.x + (-uz * s * 0.985 + ux * 0.17) * jarak, z: opp.pos.z + (ux * s * 0.985 + uz * 0.17) * jarak });
    const s = Math.random() < 0.5 ? 1 : -1;
    let p = spot(s);
    const q = spot(-s);
    if (Math.hypot(p.x, p.z) > R && Math.hypot(q.x, q.z) < Math.hypot(p.x, p.z)) p = q;
    const d = Math.hypot(p.x, p.z);
    if (d > R) { p.x *= R / d; p.z *= R / d; }
    this.pos.set(p.x, 0, p.z);
    this.vel.set(0, 0, 0);
    this.yaw = Math.atan2(opp.pos.x - p.x, opp.pos.z - p.z);
    this.larut = false;
    this.game.emit('muncul', { f: this, pos: this.pos.clone() });
  }

  /** Dipanggil sistem pertarungan saat terkena serangan. */
  /** reaction = 'stagger' (terhuyung) | 'knockback' (terpental) | 'launch' (terlempar), ditentukan dari kelas serangan. */
  applyReaction(h, reaction, dirX, dirZ) {
    const airborne = this.pos.y > 0.05 || this.state === 'launch';
    const cl = feel.terlempar;
    this.lastReaction = reaction;
    if (this.hp <= 0) {
      this.vel.set(dirX * cl.jauh, cl.naik * 0.9, dirZ * cl.jauh);
      this.setState('koAir');
      return;
    }
    if (reaction === 'launch' || airborne) {
      // Kaitan (properti khusus senjata, mis. Kujang) memakai tinggi lontaran sendiri: lawan terjatuh, bukan terlempar jauh.
      // Makhluk besar terlempar lebih rendah dan lebih dekat (besar.lontar).
      const L = this.besar?.lontar ?? 1;
      const up = (reaction === 'launch' ? (h.jatuhkan?.naik ?? cl.naik) : cl.naikJuggle) * L;
      this.vel.set(dirX * (h.push || cl.jauh) * L, up, dirZ * (h.push || cl.jauh) * L);
      this.pos.y = Math.max(this.pos.y, 0.05);
      this.setState('launch');
      return;
    }
    this.stun = Math.round(h.hitstun * this.pulih);
    this.stunTotal = this.stun;
    const w = 1 / this.stats.weight;
    this.vel.x = dirX * h.push * w * 1.6; this.vel.z = dirZ * h.push * w * 1.6;
    this.setState(reaction === 'knockback' ? 'knockback' : 'stagger'); // dimulai ulang agar animasi menyentak
  }

  _physics() {
    if (this.state === 'held') return;
    const onGround = this.pos.y <= 1e-4;
    if (!onGround || this.vel.y > 0) this.vel.y -= G * DT * this.gravMul;
    if (this.melayang && this.peringan && this.vel.y < -this.peringan.layangJatuh) this.vel.y = -this.peringan.layangJatuh;
    this.pos.addScaledVector(this.vel, DT);
    if (this.pos.y < 0) {
      this.pos.y = 0;
      const wasFalling = this.vel.y < 0;
      this.vel.y = 0;
      if (wasFalling && !onGround) this._land();
    }
  }

  _land() {
    this._resetUdara();
    if (this.state === 'attack' && this.luncur) { this._luncurMendarat(this.stateFrame); return; }
    this.game.emit('land', { f: this, hard: this.state === 'launch' || this.state === 'koAir' });
    if (this.state === 'air') { this.vel.x *= 0.2; this.vel.z *= 0.2; this.setState('landing'); }
    else if (this.state === 'launch') this.setState('knockdown');
    else if (this.state === 'koAir') this.setState('ko');
    else if (this.state === 'attack' && this.moveId === 'air') this.setState('landing');
  }
}

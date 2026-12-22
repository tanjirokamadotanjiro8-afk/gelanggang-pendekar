// Inti game: render, loop langkah tetap 60 Hz, alur ronde, mode (Jalur Tantangan, Lawan CPU, Latihan, Tonton).
import * as THREE from 'three';
import common from '../combat/data/common.json';
import { Arena } from './arena.js';
import { DuelCamera } from './camera.js';
import { PlayerInput } from './input.js';
import { PerfMonitor } from './perf.js';
import { DUEL, jalurAktif, menangDuel, mulaiJalur, pilihanSah } from './tantangan.js';
import { initStyle, cycleStyle, getStyle, styleSelectorEnabled } from './style.js';
import { separateCircles, pushOutOfStatic, clampToArena } from './collision.js';
import { Fighter } from '../combat/fighter.js';
import { CombatSystem } from '../combat/system.js';
import { ProjectileManager } from '../combat/projectiles.js';
import { UltimateScene } from '../combat/ultimate.js';
import { buangMakhluk, selesaiMakhluk, siapkanMakhluk } from '../combat/adeganMakhluk.js';
import { CpuController } from '../combat/ai.js';
import { getChar } from '../characters/roster.js';
import { PALETTES, mirrorPalette } from '../characters/palette.js';
import { createRig, getModelConfig } from '../characters/modelLoader.js';
import { feel } from '../combat/tuning.js';
import { getWeapon, isWeapon, randomWeapon, randomVariant, onWeaponChange } from '../combat/weapons.js';
import { TunePanel } from '../ui/tunePanel.js';
import { Effects } from '../fx/effects.js';
import { audio } from '../fx/audio.js';
import { Hud } from '../ui/hud.js';
import { Screens } from '../ui/screens.js';
import { TouchControls, isTouchDevice } from '../ui/touch.js';
import { RosterView } from '../ui/rosterView.js';

const STEP = 1 / 60;
const STEP_MS = 1000 / 60;
const params = new URLSearchParams(location.search);

export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.listeners = {};
    this.speed = Math.max(1, Math.min(16, parseInt(params.get('speed') || '1', 10)));

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.maxPR = 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPR));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    initStyle();
    this.camera = new DuelCamera(innerWidth / innerHeight);
    this.arena = new Arena(this.scene);
    this.camera.colliders = this.arena.colliders;
    this.combat = new CombatSystem(this);
    this.projectiles = new ProjectileManager(this);
    this.fx = new Effects(this);
    this.input = new PlayerInput();

    this.hud = new Hud(uiRoot);
    this.hud.show(false);
    this.touch = new TouchControls(uiRoot, this.input);
    this.touch.show(false);
    this.screens = new Screens(uiRoot, audio);
    this._toolbar();
    this.perf = new PerfMonitor(uiRoot, (q) => this._applyQuality(q));

    this.mode = 'menu';
    this.paused = false;
    this.tunePause = false;  // laga dihentikan sementara selama Panel Setel terbuka
    this.hitstopMs = 0;   // hit-stop dalam milidetik waktu nyata (nilai dari rasa-pukulan.json / Panel Setel)
    this.slow = null;     // gerak lambat setelah pukulan KO
    this.ultimate = null;
    this.f1 = null; this.f2 = null;
    this.acc = 0;
    this.last = performance.now();
    this.menuT = 0;
    this.result = null;
    // s1/s2 = id senjata (weapons.json; null = bawaan karakter), k1/k2 = varian (mis. luk keris).
    this.matchCfg = { p1: 'raka', p2: 'sekar', diff: 'sedang', mode: 'vs', s1: null, s2: null, k1: null, k2: null };
    // Nilai senjata diubah di Panel Setel → serangan petarung & model senjata diperbarui langsung.
    onWeaponChange((id, key) => this._refreshWeapons(id, key));

    this._bindEvents();
    addEventListener('resize', () => this._resize());
    this._resize();
    this.stats = { hits: 0, blocks: 0, parries: 0, ultimates: 0, cancels: 0, jurus: 0, ranged: 0, slowmo: 0, decisive: 0 };
    window.__game = this;
  }

  // ---------- event bus ----------
  on(t, fn) { (this.listeners[t] ||= []).push(fn); }
  emit(t, e) { const l = this.listeners[t]; if (l) for (const fn of l) fn(e); }

  _bindEvents() {
    this.on('hit', (e) => {
      if (e.remas) audio.air('remas'); // Lilitan Naga: bunyi remasan, bukan gigitan
      else audio.hit(e.strength, e.bunyi); // proyektil ilmu tidak membawa bunyi senjata; anak sumpit membawa 'tiup'
      if (this.matchCfg.mode === 'training' || e.strength !== 'light') this.hud.damageNumber(e.pos, this.camera.cam, e.dmg, e.strength);
      // Properti khusus senjata: teks singkat di atas benturan.
      if (e.counter) { audio.counter(); this.hud.damageNumber(e.pos, this.camera.cam, 'SERANG BALIK', 'special', 0.45); }
      if (e.trip) this.hud.damageNumber(e.pos, this.camera.cam, 'TERKAIT', 'special', 0.45);
      if (e.banting) this.hud.damageNumber(e.pos, this.camera.cam, e.lilit ? 'DILONTARKAN' : 'DIBANTING', 'special', 0.45);
      if (e.tumbang) this.hud.damageNumber(e.pos, this.camera.cam, 'TUMBANG', 'special', 0.45);
      if (e.sisi) { audio.counter(); this.hud.damageNumber(e.pos, this.camera.cam, e.sisi === 'belakang' ? 'DARI BELAKANG' : 'DARI SAMPING', 'special', 0.45); }
      if (e.balas) { audio.counter(); this.hud.damageNumber(e.pos, this.camera.cam, 'BALAS TEPIS', 'special', 0.45); }
      if (e.tarik) { audio.pull(); this.hud.damageNumber(e.pos, this.camera.cam, 'TERTARIK', 'special', 0.45); }
      if (e.dekat) this.hud.damageNumber(e.pos, this.camera.cam, 'TERLALU DEKAT', 'block', 0.3);
      if (e.lambat) this.hud.damageNumber(e.pos, this.camera.cam, 'LAMBAT', 'special', e.dekat ? 0.6 : 0.45);
    });
    this.on('block', (e) => { audio.block(e.h?.bunyi); if (this.matchCfg.mode === 'training') this.hud.damageNumber(e.pos, this.camera.cam, 'TANGKIS', 'block'); });
    this.on('guardBreak', (e) => { audio.guardBreak(); this.hud.damageNumber(e.pos, this.camera.cam, 'TANGKISAN PECAH', 'special', 0.3); });
    this.on('parry', (e) => { audio.parry(); this.hud.damageNumber(e.pos, this.camera.cam, 'TEPIS!', 'heavy'); });
    this.on('armorHit', (e) => { audio.block(); this.hud.damageNumber(e.pos, this.camera.cam, e.dmg, 'block'); });
    this.on('step', (e) => {
      if (e.f.def.bentuk === 'ular') { audio.air('rayap'); return; }
      if (!e.f.besar) { audio.step(e.run); return; }
      audio.raksasa('langkah'); // makhluk besar: derap berat yang sedikit menggetarkan kamera
      if (this.mode === 'fight') this.camera.shake(feel.getaran.langkahBesar);
    });
    this.on('jump', (e) => (e.lesat ? audio.apiBiru('lesat') : e.ganda ? audio.angin('ganda') : audio.jump()));
    this.on('land', (e) => audio.land(e.hard));
    this.on('active', (e) => {
      const m = e.move;
      if (m.type === 'projectile') audio.throw(m.projectile.kind);
      else if (m.rendah) audio.air('sapu');
      else if (['shield', 'sapuan', 'dorong', 'hentak', 'cengkeram'].includes(m.type) || (m.type === 'luncur' && e.id === 'jurus')) audio.jurus(e.f.def.unsur);
      else audio.whoosh(m.kelas === 'berat' ? 'heavy' : 'light', m.bunyi);
    });
    this.on('moveStart', (e) => { if (e.id === 'jurus' && e.move.type === 'projectile') audio.jurus(e.f.def.unsur); });
    this.on('bolaLepas', (e) => audio.throw(e.kind)); // Semburan Banaspati: bola api lepas satu per satu
    this.on('ultimateStart', (e) => { audio.ultimate(e.f.def.unsur); this.hud.flash(0.85); this.hud.showUltimate(e.name, e.f.def.name, true); });
    this.on('ultimateEnd', () => this.hud.showUltimate('', '', false));
    this.on('quake', (e) => audio.quake(e.layer));
    this.on('starImpact', (e) => audio.star(e.last));
    this.on('vortexTurn', (e) => audio.flame(e.i, e.last));
    // Ilmu kabut: larut (Langkah Kabut, Kabut Pekat) & muncul kembali; sabetan Kabut Pekat.
    this.on('larut', (e) => audio.mist(false, e.besar));
    this.on('muncul', () => audio.mist(true));
    this.on('kabutStrike', (e) => audio.whoosh(e.last ? 'heavy' : 'light', 'selendang'));
    // Ilmu angin (Damar Seta): luncur mendarat, lesatan & tebasan Seribu Langkah Angin.
    this.on('luncurMendarat', (e) => (e.f.def.unsur === 'angin' ? audio.angin('mendarat') : audio.usil('gedebuk')));
    this.on('anginDash', () => audio.angin('dash'));
    this.on('anginStrike', (e) => audio.whoosh(e.last ? 'heavy' : 'light', 'cakar'));
    // Ilmu tenaga dalam (Ratri Kencana): Tapak Gunung.
    this.on('tapakHentak', () => audio.tapak('hentak'));
    this.on('tapakDenyut', (e) => audio.tapak('denyut', e.i));
    this.on('tapakLedak', () => audio.tapak('ledak'));
    this.on('tapakPukul', () => audio.tapak('pukul'));
    // Makhluk besar: Hentak Bumi menggetarkan kamera saat kaki menghantam tanah; cengkeraman & bantingan.
    this.on('active', (e) => { if (e.move.hentak) this.camera.shake(feel.getaran.hentakBumi); });
    this.on('grab', (e) => (e.att.move?.cengkeram?.lilit ? audio.air('lilit') : audio.raksasa('cengkeram')));
    this.on('banting', () => { audio.raksasa('banting'); this.camera.shake(feel.getaran.banting); });
    this.on('lontar', () => { audio.air('lontar'); this.camera.shake(feel.getaran.lontarLilit); });
    // Amuk Alas (Buto Alas): batang pohon tercabut, ayunan, hantaman. Geni Sungsang (Banaspati): berubah wujud, lidah api.
    this.on('amuk', (e) => audio.raksasa(e.jenis, e.last));
    this.on('geni', (e) => audio.apiBiru(e.jenis, e.last));
    this.on('gerbang', (e) => audio.air(e.jenis, e.i)); // Penjaga Gerbang (Naga Tirta)
    // Genderuwo: Terkaman, kerikil & kelapa yang jatuh, Tumbuh Sekejap.
    this.on('terkam', () => audio.usil('terkam'));
    this.on('usil', (e) => audio.usil(e.jenis, e.i));
    this.on('projectileEnd', (e) => { if (e.kind === 'kelapa' || e.kind === 'kerikil') audio.usil(e.kind); });
    this.on('hit', () => this.stats.hits++);
    this.on('block', () => this.stats.blocks++);
    this.on('parry', () => this.stats.parries++);
    this.on('ultimateStart', () => this.stats.ultimates++);
    this.on('cancel', () => this.stats.cancels++);
    this.on('moveStart', (e) => { if (e.id === 'jurus') this.stats.jurus++; if (e.id === 'ranged') this.stats.ranged++; });
    this.on('anticipate', (e) => audio.charge(e.f.def.unsur));
    this.on('ko', (e) => {
      if (this.roundState !== 'fight' || this.koPending) return;
      this.koPending = true;
      // Pukulan penentu kemenangan (atau KO lawan latihan) → gerak lambat lebih dalam + kamera mendekat.
      const decisive = this.training || this.wins[e.att.slot] + 1 >= this.roundsToWin;
      this.startSlowmo(decisive ? feel.gerakLambat.penentu : feel.gerakLambat.ronde, e.def);
      this.stats.slowmo++;
      if (decisive) this.stats.decisive++;
      this.emit('decisive', { decisive, att: e.att, def: e.def });
    });
  }

  _toolbar() {
    const bar = document.createElement('div');
    bar.className = 'toolbar menu';
    const style = document.createElement('button');
    style.className = 'tbtn';
    const setLabel = () => { style.textContent = `Gaya ${getStyle().id}`; style.title = getStyle().name; };
    if (!styleSelectorEnabled()) style.style.display = 'none';
    setLabel();
    style.addEventListener('click', (e) => { e.stopPropagation(); cycleStyle(); setLabel(); this.hud.showBanner(getStyle().name, 40); });
    const fps = document.createElement('button');
    fps.className = 'tbtn';
    fps.textContent = 'FPS';
    fps.addEventListener('click', (e) => { e.stopPropagation(); fps.classList.toggle('on', this.perf.toggle()); });
    // Panel Setel (rasa pukulan & senjata): membuka panel menghentikan sementara laga Lawan CPU/Latihan;
    // di mode Tonton laga tetap berjalan agar perubahan nilai langsung terlihat.
    const tune = document.createElement('button');
    tune.className = 'tbtn';
    tune.textContent = 'Setel';
    tune.title = 'Panel Setel — rasa pukulan & senjata (T)';
    tune.addEventListener('click', (e) => { e.stopPropagation(); this.tunePanel.toggle(); });
    this.tunePanel = new TunePanel(this.uiRoot, {
      currentWeapon: () => (this.mode === 'fight' ? this.f1?.weaponId : null), // panel membuka senjata P1
      onToggle: (open) => {
        tune.classList.toggle('on', open);
        this.tunePause = open && this.mode === 'fight' && this.matchCfg.mode !== 'watch';
        if (!open) { this.input.sample(); this.input.keys.clear(); } // buang tekanan selama panel terbuka
      },
    });
    const pause = document.createElement('button');
    pause.className = 'tbtn jeda';
    pause.textContent = '❚❚';
    pause.addEventListener('click', (e) => { e.stopPropagation(); this.togglePause(); });
    bar.append(style, tune, fps, pause);
    this.uiRoot.appendChild(bar);
    this.toolbar = bar; this.pauseBtn = pause; this.fpsBtn = fps; this.tuneBtn = tune;
    this.styleLabel = setLabel;
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyT') this.tunePanel.toggle();
      if (e.code === 'KeyF') fps.classList.toggle('on', this.perf.toggle());
      if (e.code === 'KeyV' && styleSelectorEnabled()) { cycleStyle(); setLabel(); this.hud.showBanner(getStyle().name, 40); }
      if (e.code === 'Escape' || e.code === 'KeyP') this.togglePause();
    });
    setTimeout(() => fps.classList.toggle('on', this.perf.visible));
  }

  _applyQuality(q) {
    this.fx.setQuality(q.fx);
    for (const t of this.fx.trails.values()) t.enabled = q.trails;
    this.fx.trailsEnabled = q.trails;
    this.arena.leafEnabled = q.leaves;
    this.maxPR = q.pr;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPR));
    this._resize();
  }

  _resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.cam.aspect = w / h;
    // Layar sempit (potret/kecil) → FOV sedikit lebih lebar agar kedua petarung terlihat.
    this.camera.baseFov = w / h < 1.3 ? 62 : 48;
    this.camera.cam.fov = this.camera.baseFov - this.camera.fovPunch;
    this.camera.cam.updateProjectionMatrix();
  }

  /** Hit-stop: semua logika berhenti selama ms (waktu nyata). Yang terpanjang menang. */
  addHitstop(ms) { this.hitstopMs = Math.max(this.hitstopMs, ms || 0); }

  /** Gerak lambat { skala, ms, zoom } dengan kamera condong ke `focus`. Dimulai setelah hit-stop selesai. */
  startSlowmo(cfg, focus) {
    this.slow = { scale: cfg.skala, remain: cfg.ms, total: cfg.ms };
    this.camera.focus = focus ? { f: focus, zoom: cfg.zoom ?? 1 } : null;
  }

  _slowScale(ms) {
    const s = this.slow;
    if (!s) return 1;
    s.remain -= ms;
    if (s.remain <= 0) { this.slow = null; this.camera.focus = null; return 1; }
    const t = s.remain / s.total;              // 1 → 0
    const k = t > 0.35 ? 1 : t / 0.35;         // kembali normal perlahan di 35% terakhir
    return 1 + (s.scale - 1) * k;
  }

  start() {
    const loop = (now) => {
      requestAnimationFrame(loop);
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (dt > 0.25) dt = 0.25;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
    if (params.get('autotest')) {
      // Uji CPU vs CPU: ?s1=/s2= id senjata atau "acak" (bawaan uji = acak, seperti mode Tonton); ?k1=/k2= varian.
      const pick = (v, k) => { const id = v && v !== 'acak' ? v : randomWeapon(); return [isWeapon(id) ? id : null, k || randomVariant(id)]; };
      const [s1, k1] = pick(params.get('s1'), params.get('k1')), [s2, k2] = pick(params.get('s2'), params.get('k2'));
      this.startMatch({ p1: params.get('p1') || 'raka', p2: params.get('p2') || 'sekar', diff: params.get('diff') || 'sulit', mode: 'watch', rounds: parseInt(params.get('rounds') || '1', 10), s1, s2, k1, k2 });
    } else if (params.get('roster')) {
      // Mode uji roster: ?roster=siluet (siluet gelap) atau ?roster=warna.
      new RosterView(this, params.get('roster'));
    } else this.showTitle();
  }

  // ---------- layar ----------
  _menuMode() {
    this.mode = 'menu';
    this.hud.show(false); this.touch.show(false);
    this.toolbar.classList.add('menu'); this.perf.setMenu(true);
    this.paused = false;
    this.tunePanel.close(); this.tunePause = false;
    if (!this.f1) this._spawnFighters('raka', 'sekar');
    this.f1.reset(-2.2, 0, Math.PI / 2); this.f2.reset(2.2, 0, -Math.PI / 2);
    if (this.ultimate) selesaiMakhluk(this.ultimate);
    this.ultimate = null; this.camera.cinematic = null; this.arena.setDarken(0);
    this.projectiles.clear();
    audio.playMusic('menu');
  }

  _unlock() { audio.unlock(getModelConfig().sounds); audio.playMusic(this.mode === 'fight' ? 'fight' : 'menu'); }

  showTitle() {
    this._menuMode();
    const once = () => { this._unlock(); };
    this.uiRoot.addEventListener('pointerdown', once, { once: true });
    addEventListener('keydown', once, { once: true });
    this.screens.title({
      onTantangan: () => { this._unlock(); this._fullscreen(); this.showJalur(); },
      onVs: () => { this._unlock(); this._fullscreen(); this.showSelect('vs'); },
      onTraining: () => { this._unlock(); this._fullscreen(); this.showSelect('training'); },
      onWatch: () => { this._unlock(); this.showSelect('watch'); },
      musicOn: audio.musicOn,
      onToggleMusic: () => { audio.setMusic(!audio.musicOn); return audio.musicOn; },
    });
  }

  _fullscreen() {
    if (!isTouchDevice()) return;
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
    }
  }

  showSelect(mode) {
    this._menuMode();
    const prev = this.matchCfg.mode === mode ? this.matchCfg : undefined;
    const tantangan = mode === 'tantangan';
    this.screens.charSelect({
      mode,
      defaults: { ...prev, p1: pilihanSah(prev?.p1, 'raka'), p2: pilihanSah(prev?.p2, 'sekar') },
      // Jalur yang sedang berjalan baru diganti setelah petarung (dan senjatanya) dipilih; sebelum itu masih bisa kembali.
      onBack: () => (tantangan && jalurAktif() ? this.showJalur() : this.showTitle()),
      onConfirm: ({ p1, p2, diff }) => {
        if (tantangan && getChar(p1).makhluk) { mulaiJalur({ id: p1 }); this.showJalur(); return; }
        // CPU (dan lawan latihan) memilih senjata secara acak.
        const acak = (id) => { // makhluk tidak memakai senjata
          if (getChar(id).makhluk) return [null, null];
          const s = randomWeapon();
          return [s, randomVariant(s)];
        };
        const [s2, k2] = acak(p2);
        if (mode === 'watch' || getChar(p1).makhluk) {
          // Tonton (kedua CPU memilih acak) atau P1 memilih makhluk: layar Pilih Senjata dilewati.
          const [s1, k1] = mode === 'watch' ? acak(p1) : [null, null];
          this.matchCfg = { p1, p2, diff, mode, s1, s2, k1, k2 };
          this.showArena(mode);
          return;
        }
        const keep = prev && prev.p1 === p1 && prev.s1;
        this.matchCfg = { p1, p2, diff, mode, s1: keep ? prev.s1 : null, k1: keep ? prev.k1 : null, s2, k2 };
        this.showWeaponSelect(mode);
      },
    });
  }

  /** Layar Pilih Senjata (P1). Senjata awal = pilihan terakhir, atau senjata bawaan karakter. */
  showWeaponSelect(mode) {
    const c = this.matchCfg;
    this.screens.weaponSelect({
      char: getChar(c.p1),
      selected: c.s1,
      variant: c.k1,
      lanjut: mode === 'tantangan' ? 'Lihat Jalur' : 'Pilih Arena',
      onBack: () => this.showSelect(mode),
      onConfirm: ({ id, variant }) => {
        this.matchCfg = { ...this.matchCfg, s1: id, k1: variant };
        if (mode === 'tantangan') { mulaiJalur({ id: c.p1, s: id, k: variant }); this.showJalur(); } else this.showArena(mode);
      },
    });
  }

  /**
   * Layar Jalur Tantangan (tantangan.js): dari judul melanjutkan jalur yang tersimpan (belum ada: pilih petarung dulu);
   * setelah duel menampilkan hasilnya. hasil = { menang, skor, jalur?, baru?, tamat? }.
   */
  showJalur(hasil = null) {
    const jalur = hasil?.jalur ?? jalurAktif();
    if (!jalur) { this.showSelect('tantangan'); return; }
    this.toolbar.classList.add('menu'); this.perf.setMenu(true); // setelah duel: bilah alat ke pojok atas, tidak menutupi hasil
    this.screens.jalur({
      jalur, hasil,
      onMulai: () => {
        const { id, s, k, lawan, duel } = jalur, l = lawan[duel];
        this.startMatch({ mode: 'tantangan', p1: id, s1: s, k1: k, p2: l.id, s2: l.s, k2: l.k, diff: DUEL[duel].tingkat, duel });
      },
      onBaru: () => this.showSelect('tantangan'),
      onTitle: () => this.showTitle(),
    });
  }

  showArena(mode) {
    this.screens.arenaSelect({
      onBack: () => (mode === 'watch' || getChar(this.matchCfg.p1).makhluk ? this.showSelect(mode) : this.showWeaponSelect(mode)),
      onConfirm: () => this.startMatch(this.matchCfg),
    });
  }

  // ---------- pertandingan ----------
  /** w1/w2 = { id, varian } senjata (kosong = senjata bawaan karakter). */
  _spawnFighters(id1, id2, w1 = {}, w2 = {}) {
    for (const f of [this.f1, this.f2]) if (f?.rig) { this.scene.remove(f.rig.root); f.rig.dispose?.(); buangMakhluk(f); }
    this.fx.detachAll();
    const d1 = getChar(id1), d2 = getChar(id2);
    const p1 = PALETTES[d1.paletteKey];
    const p2 = id1 === id2 ? mirrorPalette(PALETTES[d2.paletteKey]) : PALETTES[d2.paletteKey];
    this.f1 = new Fighter(this, 0, d1, p1, w1);
    this.f2 = new Fighter(this, 1, d2, p2, w2);
    for (const f of [this.f1, this.f2]) {
      f.rig = createRig(f.def, f.palette, { weapon: f.weapon, variant: f.weaponVariant });
      this.scene.add(f.rig.root);
      this.fx.attachFighter(f);
    }
    for (const f of [this.f1, this.f2]) siapkanMakhluk(this, f);
  }

  /**
   * Menggambar benda yang baru akan muncul di tengah laga satu kali sekarang (1 piksel; tertimpa gambar berikutnya).
   * Shader dirakit driver pada gambar pertamanya, jadi sentakannya jatuh di awal laga, bukan di tengah jurus.
   */
  gambarSekali(benda) {
    const R = this.renderer, layar = R.getViewport(new THREE.Vector4()), asal = [];
    for (const b of benda) {
      this.scene.add(b);
      b.traverse((o) => { asal.push([o, o.visible, o.frustumCulled]); o.frustumCulled = false; if (o.userData.tampilNanti) o.visible = true; });
    }
    R.setViewport(0, 0, 1, 1);
    R.render(this.scene, this.camera.cam);
    R.setViewport(layar);
    for (const [o, tampak, potong] of asal) { o.visible = tampak; o.frustumCulled = potong; }
    for (const b of benda) b.removeFromParent();
  }

  /**
   * Nilai senjata berubah di Panel Setel (id/key kosong = semua dikembalikan ke bawaan): serangan petarung diperbarui;
   * model senjata (panjang) & kalibrasi hitbox dibangun ulang bila jangkauan atau kecepatan berubah.
   */
  _refreshWeapons(id, key) {
    for (const f of [this.f1, this.f2]) {
      if (!f?.weaponId || (id && f.weaponId !== id)) continue; // makhluk: tanpa senjata
      f.weapon = getWeapon(f.weaponId);
      f.refreshMoves();
      if (!key || key === 'jangkauan' || key === 'kecepatan') f.rig?.setWeapon?.(f.weapon, f.weaponVariant);
    }
  }

  /** cfg.s1/s2 kosong = senjata bawaan karakter, cfg.rounds kosong = bawaan (nilai lama tidak terbawa ke pertandingan baru). */
  startMatch(cfg) {
    this.matchCfg = { ...this.matchCfg, s1: null, s2: null, k1: null, k2: null, rounds: null, ...cfg };
    const c = this.matchCfg;
    this.tunePanel.close();
    this.screens.clear();
    this._spawnFighters(c.p1, c.p2, { id: c.s1, varian: c.k1 }, { id: c.s2, varian: c.k2 });
    this.mode = 'fight';
    this.toolbar.classList.remove('menu'); this.perf.setMenu(false);
    this.training = c.mode === 'training';
    this.cpu1 = c.mode === 'watch' ? new CpuController(c.diff, 0.37) : null;
    this.cpu2 = this.training ? null : new CpuController(c.diff, 0.71);
    this.roundsToWin = c.rounds || common.roundsToWin;
    this.wins = [0, 0];
    this.round = 0;
    this.result = null;
    this.f1.meter = 0; this.f2.meter = 0;
    this.hud.setup(this.f1, this.f2, this.roundsToWin, !this.training);
    this.hud.setWins(0, 0);
    this.hud.show(true);
    this.touch.setFighter(this.f1.def);
    this.touch.show(isTouchDevice() && c.mode !== 'watch');
    this.hud.training(this.training ? 'LATIHAN — lawan diam · nyawa & Tenaga terisi otomatis' : '');
    this.input.enabled = c.mode !== 'watch';
    audio.playMusic('fight');
    this._startRound();
  }

  _startRound() {
    this.round++;
    this.f1.reset(-3, 0, Math.PI / 2);
    this.f2.reset(3, 0, -Math.PI / 2);
    this.projectiles.clear();
    if (this.ultimate) selesaiMakhluk(this.ultimate);
    this.ultimate = null;
    this.camera.cinematic = null;
    this.arena.setDarken(0);
    this.hud.showUltimate('', '', false);
    this.camera.side = 1;
    this.camera.pos.set(0, 4, 10);
    this.camera.snap(this.f1, this.f2);
    this.timeLeft = common.roundSeconds;
    this.koPending = false;
    this.hitstopMs = 0;
    this.slow = null;
    this.camera.focus = null;
    if (this.training) { this.roundState = 'fight'; this.hud.showBanner('Latihan', 50); return; }
    this.roundState = 'intro';
    this.stateT = 0;
    const duel = this.matchCfg.mode === 'tantangan' && this.round === 1 ? `Duel ${this.matchCfg.duel + 1} · ` : '';
    this.hud.showBanner(this.roundsToWin > 1 && this.wins[0] === this.roundsToWin - 1 && this.wins[1] === this.roundsToWin - 1 ? 'Ronde Penentuan' : `${duel}Ronde ${this.round}`, 60);
    audio.announce();
  }

  startUltimate(att, def) { this.ultimate = new UltimateScene(this, att, def); }

  /** Logika laga berhenti (layar jeda atau Panel Setel terbuka). */
  get halted() { return this.paused || this.tunePause; }

  togglePause() {
    if (this.mode !== 'fight' || this.result) return;
    this.tunePanel.close();
    this.paused = !this.paused;
    if (this.paused) {
      this.screens.pause({
        judul: this.matchCfg.mode === 'tantangan' ? `Jeda — Duel ${this.matchCfg.duel + 1} dari ${DUEL.length}` : 'Jeda',
        onResume: () => this.togglePause(),
        onRestart: () => { this.paused = false; this.startMatch(this.matchCfg); },
        onQuit: () => { this.paused = false; this.showTitle(); },
      });
    } else this.screens.clear();
  }

  _playerInput() {
    const s = this.input.sample();
    const b = this.camera.basis();
    const wx = s.x * b.rx + s.y * b.fx;
    const wz = s.x * b.rz + s.y * b.fz;
    return { wx, wz, mag: s.mag, pressed: s.pressed, blockHeld: s.blockHeld, jumpHeld: s.jumpHeld, run: s.run };
  }

  static idleInput() { return { wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: false, jumpHeld: false }; }

  /** Satu langkah logika 60 Hz. */
  step() {
    if (this.mode !== 'fight' || this.halted) return;
    if (this.ultimate) { this.ultimate.tick(); return; }

    const f1 = this.f1, f2 = this.f2;
    const canAct = this.roundState === 'fight';
    let in1 = Game.idleInput(), in2 = Game.idleInput();
    if (canAct) {
      in1 = this.cpu1 ? this.cpu1.think(f1, f2) : this._playerInput();
      in2 = this.cpu2 ? this.cpu2.think(f2, f1) : Game.idleInput();
    } else if (!this.cpu1) this.input.sample(); // buang input saat intro
    f1.tick(in1, f2);
    if (this.ultimate) return; // Pamungkas dimulai oleh P1
    f2.tick(in2, f1);
    if (this.ultimate) return;

    // Tabrakan badan, rintangan, batas arena.
    // Lompatan melewati badan pendekar (1,1 m), tetapi tidak melewati makhluk besar; Lesat menembus lawan;
    // lawan yang sedang dicengkeram menempel pada pencengkeramnya.
    const bawah = f1.pos.y <= f2.pos.y ? f1 : f2;
    const airGap = Math.abs(f1.pos.y - f2.pos.y) > 1.1 * bawah.ukuran;
    const lewat = [f1, f2].some((f) => ['knockdown', 'held', 'lesat'].includes(f.state));
    if (!airGap && !lewat) separateCircles(f1.pos, f2.pos, f1.bodyR, f2.bodyR, f1.stats.weight, f2.stats.weight);
    for (const f of [f1, f2]) {
      pushOutOfStatic(f.pos, f.bodyR, this.arena.solid);
      if (clampToArena(f.pos, this.arena.radius) && (f.state === 'knockback' || f.state === 'launch')) {
        if (Math.hypot(f.vel.x, f.vel.z) > 4) { this.camera.shake(feel.getaran.dinding); this.emit('land', { f, hard: false }); }
        f.vel.x *= 0.3; f.vel.z *= 0.3;
      }
    }
    this.projectiles.tick();
    this._roundLogic();
  }

  _roundLogic() {
    const f1 = this.f1, f2 = this.f2;
    this.stateT++;
    if (this.training) {
      // Lawan latihan: pulih otomatis bila tidak sedang dikombo.
      if (f2.actionable) { f2.idleT = (f2.idleT || 0) + 1; if (f2.idleT > 90) { f2.hp = f2.maxHp; } } else f2.idleT = 0;
      if (f1.actionable) { f1.idleT2 = (f1.idleT2 || 0) + 1; if (f1.idleT2 > 120) f1.meter = Math.min(300, f1.meter + 3); } else f1.idleT2 = 0;
      if (f2.hp <= 0 && (f2.state === 'ko')) { f2.hp = f2.maxHp; f2.setState('getup'); }
      if (f1.hp < f1.maxHp && f1.actionable) f1.hp = Math.min(f1.maxHp, f1.hp + 5);
      if (this.stateT % 6 === 0) this.hud.training(`LATIHAN — kombo terakhir: <b>${f2.lastCombo || 0}</b> pukulan, <b>${f2.lastComboDmg || 0}</b> kerusakan · Tenaga terisi bila diam`);
      if (f2.comboCount > 0) { f2.lastCombo = f2.comboCount; f2.lastComboDmg = f2.comboDamage; }
      if (this.koPending && !this.slow && this.hitstopMs <= 0) { this.koPending = false; }
      return;
    }
    if (this.roundState === 'intro') {
      if (this.stateT === 75) { this.hud.showBanner('Mulai!', 40); this.roundState = 'fight'; this.stateT = 0; }
      return;
    }
    if (this.roundState === 'fight') {
      this.timeLeft = Math.max(0, this.timeLeft - STEP);
      if (this.koPending || this.timeLeft <= 0) {
        this.roundState = 'ko';
        this.stateT = 0;
        const ko = this.koPending;
        let winner = f1.hp > f2.hp ? 0 : f2.hp > f1.hp ? 1 : -1;
        this.roundWinner = winner;
        if (winner >= 0) this.wins[winner]++;
        this.hud.setWins(this.wins[0], this.wins[1]);
        this.hud.showBanner(ko ? 'K.O.!' : 'Waktu Habis', 100);
        audio.ko();
      }
      return;
    }
    if (this.roundState === 'ko') {
      const w = this.roundWinner;
      if (this.stateT === 110 && w >= 0) {
        const wf = w === 0 ? f1 : f2;
        if (wf.actionable || wf.state === 'block') wf.setState('victory');
        const lf = w === 0 ? f2 : f1; // yang kalah dan masih berdiri (waktu habis) → pose kalah
        if (lf.actionable || lf.state === 'block') lf.setState('defeat');
        this.hud.showBanner(`${wf.def.name} unggul`, 90);
      }
      if (this.stateT >= 200) {
        if (this.wins[0] >= this.roundsToWin || this.wins[1] >= this.roundsToWin) this._endMatch();
        else this._startRound();
      }
    }
  }

  _endMatch() {
    const c = this.matchCfg;
    const w = this.wins[0] > this.wins[1] ? 0 : 1;
    const wf = w === 0 ? this.f1 : this.f2;
    this.result = { winner: w, winnerName: wf.def.name, wins: [...this.wins], rounds: this.round };
    this.roundState = 'done';
    this.touch.show(false);
    this.hud.show(false);
    this.emit('matchEnd', this.result);
    if (c.mode === 'tantangan') { this.showJalur({ menang: w === 0, skor: [...this.wins], ...(w === 0 && menangDuel(c.duel)) }); return; }
    let title, sub;
    if (c.mode === 'watch') { title = `${wf.def.name} Menang`; sub = `CPU vs CPU · ${this.wins[0]} – ${this.wins[1]}`; }
    else if (w === 0) { title = 'Menang!'; sub = `${wf.def.name} menguasai gelanggang · ${this.wins[0]} – ${this.wins[1]}`; }
    else { title = 'Kalah'; sub = `${wf.def.name} terlalu kuat kali ini · ${this.wins[0]} – ${this.wins[1]}`; }
    this.screens.result({
      title, sub,
      onRematch: () => this.startMatch(c),
      onSelect: () => this.showSelect(c.mode),
      onTitle: () => this.showTitle(),
    });
  }

  /** Satu frame render. */
  frame(dt) {
    if (this.mode === 'roster') {
      const cam = this.rosterView.frame(dt);
      this.renderer.render(this.scene, cam);
      this.perf.frame(dt, `${this.renderer.info.render.calls} draw`);
      return;
    }
    // Logika langkah tetap 60 Hz. Hit-stop memakan waktu nyata lebih dulu (tepat sesuai ms),
    // sisanya menjadi waktu game (dikali skala gerak lambat). Mode uji 'speed' mempercepat semuanya.
    let ts = this.slow ? this._slowScale(0) : 1;
    if (this.mode === 'fight' && !this.halted) {
      let ms = dt * 1000 * this.speed;
      if (this.hitstopMs > 0) { const use = Math.min(ms, this.hitstopMs); this.hitstopMs -= use; ms -= use; }
      ts = this._slowScale(ms);
      this.acc += ms * ts;
      let n = 0;
      const max = 6 * this.speed;
      while (this.acc >= STEP_MS && n < max) {
        this.step();
        this.acc -= STEP_MS;
        n++;
        // Hit-stop yang baru terjadi menelan sisa waktu frame ini.
        if (this.hitstopMs > 0) { const use = Math.min(this.acc, this.hitstopMs); this.hitstopMs -= use; this.acc -= use; }
      }
      if (n >= max) this.acc = 0;
    } else if (this.mode !== 'fight') {
      this._menuTick(dt);
    }
    const frozen = this.hitstopMs > 0 && this.mode === 'fight';
    const animDt = this.halted ? 0 : dt * ts;

    const f1 = this.f1, f2 = this.f2;
    if (f1) {
      for (const f of [f1, f2]) {
        const r = f.rig;
        r.root.position.copy(f.pos);
        r.root.rotation.y = f.yaw;
        r.root.visible = !f.larut; // larut dalam kabut (Langkah Kabut, Kabut Pekat)
        // Getar petarung yang terkena saat hit-stop; getar kecil saat menahan ancang-ancang.
        if (frozen && f.comboCount > 0 && (f.inHitstun || f.state === 'koAir')) {
          const a = feel.beku.getarKena;
          r.root.position.x += (Math.random() - 0.5) * a;
          r.root.position.z += (Math.random() - 0.5) * a;
        } else if (!this.halted && f.anticipating) {
          const a = feel.antisipasi.getarTahan;
          r.root.position.x += (Math.random() - 0.5) * a;
          r.root.position.z += (Math.random() - 0.5) * a;
        }
        r.updateFromFighter(frozen ? animDt * feel.beku.animasi : animDt, f);
      }
      if (this.mode === 'fight') {
        this.camera.update(dt, f1, f2);
        this.hud.update(f1, f2, this.training ? undefined : this.timeLeft);
        this.touch.setUltimateReady(f1.meter >= 300 && !this.cpu1);
      }
    }
    this.arena.update(animDt);
    this.projectiles.render(animDt);
    this.fx.update(animDt);
    this.renderer.render(this.scene, this.camera.cam);
    const info = this.renderer.info.render;
    this.perf.frame(dt, `${info.calls} draw`);
  }

  _menuTick(dt) {
    // Latar menu: kedua pendekar bersiaga, kamera berputar pelan.
    this.menuT += dt;
    const a = this.menuT * 0.15;
    const f1 = this.f1, f2 = this.f2;
    if (!f1) return;
    f1.stateFrame++; f2.stateFrame++;
    this.camera.cinematic = this.camera.cinematic || { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    this.camera.cinematic.pos.set(Math.sin(a) * 7.5, 2.4, Math.cos(a) * 7.5);
    this.camera.cinematic.look.set(0, 1.1, 0);
    this.camera.update(dt, f1, f2);
  }
}

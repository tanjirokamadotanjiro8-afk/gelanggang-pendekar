// Audio prosedural (Web Audio API): efek pukulan/langkah dengan variasi pitch acak, dan musik
// bernuansa gamelan (laras pentatonik ala slendro, saron, bonang, kempul, gong, kendang) — semua dibuat sendiri.
// Bila assets/models.config.json → "sounds" berisi berkas CC0, berkas itu dipakai untuk bunyi yang sesuai.

const BASE = import.meta.env.BASE_URL;
const rand = (a, b) => a + Math.random() * (b - a);
const vary = (amt = 0.06) => 1 + (Math.random() * 2 - 1) * amt;   // variasi pitch acak ±6%

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicOn = true;
    this.samples = {};
    this.lastStep = 0;
  }

  /** Harus dipanggil dari gestur pengguna. */
  unlock(soundConfig) {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.8;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    // Gema ruang sederhana untuk gamelan
    this.verb = c.createConvolver();
    this.verb.buffer = this._impulse(2.2, 2.5);
    const vg = c.createGain(); vg.gain.value = 0.35;
    this.verb.connect(vg).connect(this.master);
    this.noiseBuf = this._noise(1.0);
    if (soundConfig) this._loadSamples(soundConfig);
  }

  async _loadSamples(cfg) {
    for (const [key, list] of Object.entries(cfg)) {
      if (!Array.isArray(list) || !list.length) continue;
      this.samples[key] = [];
      for (const path of list) {
        try {
          const res = await fetch(`${BASE}${path}`);
          const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this.samples[key].push(buf);
        } catch (e) { console.warn('[audio] gagal memuat', path, e); }
      }
    }
  }

  _sample(key, gain = 1) {
    const list = this.samples[key];
    if (!list || !list.length) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = list[Math.floor(Math.random() * list.length)];
    src.playbackRate.value = vary(0.08);
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(g).connect(this.sfx);
    src.start();
    return true;
  }

  _noise(sec) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  _impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  get ok() { return this.ctx && this.enabled && this.ctx.state === 'running'; }

  // ---------- Blok penyusun ----------
  _env(g, t, a, peak, d) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _noiseHit(t, { freq = 1200, q = 1, type = 'bandpass', gain = 0.5, dur = 0.12, dest } = {}) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = vary(0.1);
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    this._env(g, t, 0.003, gain, dur);
    src.connect(f).connect(g).connect(dest || this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  _tone(t, { freq, type = 'sine', gain = 0.3, a = 0.004, dur = 0.3, slide = 1, dest } = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    const g = c.createGain();
    this._env(g, t, a, gain, dur);
    o.connect(g).connect(dest || this.sfx);
    o.start(t); o.stop(t + a + dur + 0.05);
  }

  // ---------- Efek suara ----------
  hit(strength = 'light') {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary();
    if (strength === 'light') {
      if (this._sample('hitLight')) return;
      this._noiseHit(t, { freq: 2200 * v, q: 0.8, gain: 0.55, dur: 0.07 });
      this._tone(t, { freq: 180 * v, type: 'triangle', gain: 0.5, dur: 0.09, slide: 0.5 });
    } else if (strength === 'heavy') {
      if (this._sample('hitHeavy')) return;
      this._noiseHit(t, { freq: 900 * v, q: 0.7, gain: 0.7, dur: 0.16 });
      this._tone(t, { freq: 110 * v, type: 'sine', gain: 0.9, dur: 0.22, slide: 0.45 });
      this._noiseHit(t + 0.01, { freq: 4000 * v, q: 2, gain: 0.25, dur: 0.05 });
    } else {
      this._noiseHit(t, { freq: 600 * v, q: 0.6, gain: 0.9, dur: 0.35 });
      this._tone(t, { freq: 70 * v, type: 'sine', gain: 1.0, dur: 0.5, slide: 0.4 });
      this._tone(t, { freq: 523 * v, type: 'triangle', gain: 0.2, dur: 0.6, dest: this.verb });
    }
  }

  whoosh(strength = 'light') {
    if (!this.ok) return;
    if (this._sample('whoosh', 0.6)) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.12);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    const dur = strength === 'heavy' ? 0.22 : 0.13;
    f.frequency.setValueAtTime(500 * v, t);
    f.frequency.exponentialRampToValueAtTime(2600 * v, t + dur);
    const g = c.createGain(); this._env(g, t, dur * 0.6, strength === 'heavy' ? 0.35 : 0.22, dur * 0.6);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur * 1.4);
  }

  /** Ancang-ancang serangan berat: tarikan napas/desir naik singkat. */
  charge(id) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.05);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300 * v, t);
    f.frequency.exponentialRampToValueAtTime(1400 * v, t + 0.1);
    const g = c.createGain(); this._env(g, t, 0.07, 0.16, 0.05);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.2);
    this._tone(t, { freq: (id === 'sekar' ? 660 : 220) * v, type: 'triangle', gain: 0.08, a: 0.05, dur: 0.08, slide: 1.5 });
  }

  block() {
    if (!this.ok) return;
    if (this._sample('block')) return;
    const t = this.ctx.currentTime, v = vary(0.05);
    // Kayu beradu (tongkat/busur): nada pendek inharmonik
    this._tone(t, { freq: 640 * v, type: 'square', gain: 0.12, dur: 0.06 });
    this._tone(t, { freq: 1013 * v, type: 'triangle', gain: 0.2, dur: 0.09 });
    this._noiseHit(t, { freq: 3000 * v, q: 3, gain: 0.25, dur: 0.05 });
  }

  parry() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    // Denting bonang tinggi — tanda Tepis berhasil.
    for (const [f, g] of [[1046, 0.35], [1568, 0.2], [2093, 0.12]]) this._tone(t, { freq: f * vary(0.01), gain: g, dur: 0.6, dest: this.verb });
    this._tone(t, { freq: 1046, gain: 0.3, dur: 0.4 });
  }

  step(run) {
    if (!this.ok) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStep < 0.12) return;
    this.lastStep = now;
    if (this._sample('step', run ? 0.5 : 0.3)) return;
    this._noiseHit(now, { freq: 320 * vary(0.15), q: 0.9, type: 'lowpass', gain: run ? 0.22 : 0.12, dur: 0.06 });
  }

  jump() { if (this.ok) this._noiseHit(this.ctx.currentTime, { freq: 700 * vary(), q: 0.8, gain: 0.15, dur: 0.1 }); }
  land(hard) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { freq: 250 * vary(), type: 'lowpass', gain: hard ? 0.6 : 0.25, dur: hard ? 0.25 : 0.1 });
    if (hard) this._tone(t, { freq: 60 * vary(), gain: 0.6, dur: 0.3, slide: 0.6 });
  }

  throw(kind) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (kind === 'rock') { this.whoosh('heavy'); this._noiseHit(t, { freq: 400 * vary(), gain: 0.2, dur: 0.08 }); }
    else { this._tone(t, { freq: 220 * vary(), type: 'triangle', gain: 0.25, dur: 0.12, slide: 2.2 }); this._noiseHit(t, { freq: 5000, q: 1, gain: 0.12, dur: 0.12 }); }
  }

  jurus(id) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (id === 'raka') {
      this._tone(t, { freq: 55, gain: 0.9, dur: 0.6, slide: 0.7 });
      this._noiseHit(t, { freq: 200, type: 'lowpass', gain: 0.7, dur: 0.5 });
    } else {
      for (let i = 0; i < 3; i++) this._tone(t + i * 0.05, { freq: [1318, 1568, 1976][i], gain: 0.18, dur: 0.5, dest: this.verb });
    }
  }

  ultimate(id) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._gong(t, 0.9);
    this._tone(t, { freq: 98, type: 'sawtooth', gain: 0.08, a: 0.6, dur: 1.4, slide: 1.5 });
    if (id === 'sekar') for (let i = 0; i < 6; i++) this._tone(t + 0.3 + i * 0.08, { freq: 1568 * Math.pow(1.122, i), gain: 0.12, dur: 0.5, dest: this.verb });
  }

  quake(layer) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._noiseHit(t, { freq: 180 + layer * 20, type: 'lowpass', gain: 0.7, dur: 0.3 });
    this._tone(t, { freq: 50 + layer * 6, gain: 0.7, dur: 0.3, slide: 0.6 });
  }

  star(last) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._tone(t, { freq: (last ? 784 : 1568) * vary(0.04), gain: last ? 0.4 : 0.15, dur: last ? 1.0 : 0.25, dest: this.verb });
    this._noiseHit(t, { freq: 3000, q: 0.7, gain: last ? 0.6 : 0.2, dur: last ? 0.4 : 0.1 });
  }

  ko() { if (this.ok) this._gong(this.ctx.currentTime, 1.0); }
  ui() { if (this.ok) this._tone(this.ctx.currentTime, { freq: 880 * vary(0.02), gain: 0.12, dur: 0.12, dest: this.verb }); }
  announce() { if (this.ok) { const t = this.ctx.currentTime; this._kempul(t, 196); } }

  // ---------- Instrumen gamelan ----------
  _metal(t, f, gain, dur, partials, dest) {
    for (const [mul, g] of partials) this._tone(t, { freq: f * mul, gain: gain * g, a: 0.002, dur: dur / Math.sqrt(mul), dest });
  }
  _saron(t, f, gain = 0.25) { this._metal(t, f, gain, 0.9, [[1, 1], [2.76, 0.25], [5.4, 0.08]], this.music); this._tone(t, { freq: f, gain: gain * 0.3, dur: 0.9, dest: this.verb }); }
  _bonang(t, f, gain = 0.16) { this._metal(t, f, gain, 0.6, [[1, 1], [1.52, 0.3], [3.0, 0.1]], this.music); }
  _kempul(t, f) {
    const c = this.ctx;
    for (const [mul, g, det] of [[1, 0.5, 0], [1, 0.4, 1.5], [2.1, 0.12, 0]]) {
      const o = c.createOscillator(); o.frequency.value = f * mul + det;
      const gg = c.createGain(); this._env(gg, t, 0.01, g * 0.5, 2.2);
      o.connect(gg).connect(this.music); o.start(t); o.stop(t + 2.4);
    }
  }
  _gong(t, gain = 0.8) {
    const c = this.ctx;
    for (const [f, g] of [[68, 1], [69.2, 0.8], [136.5, 0.3], [205, 0.1]]) {
      const o = c.createOscillator(); o.frequency.value = f;
      const gg = c.createGain(); this._env(gg, t, 0.03, gain * g * 0.5, 4.5);
      o.connect(gg); gg.connect(this.master); gg.connect(this.verb);
      o.start(t); o.stop(t + 4.8);
    }
  }
  _kendang(t, low) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(low ? 120 : 240, t);
    o.frequency.exponentialRampToValueAtTime(low ? 70 : 170, t + 0.12);
    const g = c.createGain(); this._env(g, t, 0.002, low ? 0.45 : 0.25, low ? 0.2 : 0.09);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.3);
    if (!low) this._noiseHit(t, { freq: 1800, q: 1, gain: 0.08, dur: 0.04, dest: this.music });
  }

  // ---------- Pengatur musik ----------
  /** mode: 'menu' (tenang) | 'fight' (cepat) */
  playMusic(mode = 'menu') {
    if (!this.ctx) return;
    this.musicMode = mode;
    if (this.musicTimer) return;
    // Laras 5 nada (perkiraan slendro, rasio dibuat sendiri)
    const base = 262;
    this.scale = [1, 1.145, 1.315, 1.51, 1.735, 2, 2.29, 2.63].map((r) => base * r);
    // Balungan 16 ketukan (indeks laras); 0 = pin (diam)
    this.balungan = [3, 2, 3, 1, 3, 2, 1, 6, 2, 3, 5, 3, 2, 1, 2, 6].map((x) => x - 1);
    this.beat = 0;
    this.nextT = this.ctx.currentTime + 0.1;
    const tick = () => {
      if (!this.ctx) return;
      const bpm = this.musicMode === 'fight' ? 132 : 84;
      const spb = 60 / bpm;
      while (this.nextT < this.ctx.currentTime + 0.25) {
        if (this.musicOn && this.enabled) this._scheduleBeat(this.nextT, spb);
        this.nextT += spb;
        this.beat++;
      }
    };
    this.musicTimer = setInterval(tick, 60);
  }

  _scheduleBeat(t, spb) {
    const b = this.beat % 16;
    const n = this.balungan[b];
    const f = this.scale[(n + 8) % 8] / 2;
    const fight = this.musicMode === 'fight';
    this._saron(t, f * 2, fight ? 0.2 : 0.16);
    // Bonang: imbal dua kali lebih cepat, bergantian nada atas/bawah
    const nx = this.balungan[(b + 1) % 16];
    this._bonang(t, this.scale[n] * 2, fight ? 0.1 : 0.07);
    this._bonang(t + spb / 2, this.scale[(nx + 2) % 8] * 2, fight ? 0.08 : 0.05);
    if (b % 4 === 2) this._kempul(t, f / 2);
    if (b === 15) this._gong(t + spb * 0.9, fight ? 0.5 : 0.4);
    if (fight) {
      this._kendang(t, b % 2 === 0);
      if (b % 4 === 3) this._kendang(t + spb * 0.5, false);
    } else if (b % 4 === 0) this._kendang(t, true);
  }

  setMusic(on) { this.musicOn = on; }
}

export const audio = new AudioEngine();

// Audio prosedural (Web Audio API): efek pukulan/langkah dengan variasi pitch acak, dan musik
// bernuansa gamelan (laras pentatonik ala slendro, saron, bonang, kempul, gong, kendang) — semua dibuat sendiri.
// Bila assets/models.config.json → "sounds" berisi berkas CC0, berkas itu dipakai untuk bunyi yang sesuai.

const BASE = import.meta.env.BASE_URL;
const rand = (a, b) => a + Math.random() * (b - a);
const vary = (amt = 0.06) => 1 + (Math.random() * 2 - 1) * amt;   // variasi pitch acak ±6%
// Jenis bunyi senjata (src/combat/data/weapons.json → bunyi). kayu = bunyi lama (tongkat, busur); tiup = anak sumpit;
// rantai = rantai berbandul (hantaman besi berat + gemerincing mata rantai); selendang = selendang besi (lecutan kain
// + gemerisik lempeng besi); tangan = Tangan Kosong (pukulan/tendangan: debam tumpul, tanpa denting).
// Makhluk (serangan bawaan, tanpa senjata): raksasa = kepalan besar (debam sangat dalam); jilat = kibasan & gigitan api;
// gigit = rahang besar mengatup (Naga Tirta); kera = cakar pendek di tangan yang berat (Genderuwo).
const METAL = new Set(['tusuk', 'sabet', 'bacok', 'cakar', 'tebas', 'sabit', 'rantai', 'selendang']);
// Desir: [frek awal, frek akhir, lama ringan, lama berat, gain ringan, gain berat, Q]
const WHOOSH = {
  tusuk: [1300, 4400, 0.08, 0.14, 0.18, 0.3, 1.8],
  sabet: [3200, 1000, 0.13, 0.2, 0.22, 0.34, 1.6],
  bacok: [280, 1400, 0.18, 0.28, 0.3, 0.42, 1.1],
  cakar: [2400, 5600, 0.06, 0.1, 0.16, 0.26, 2.2],
  tebas: [2200, 650, 0.17, 0.27, 0.27, 0.4, 0.9],
  sabit: [1500, 3600, 0.15, 0.24, 0.24, 0.36, 1.3],
  rantai: [380, 1100, 0.18, 0.3, 0.3, 0.42, 0.9],
  selendang: [650, 2300, 0.17, 0.27, 0.22, 0.34, 0.8],
  tangan: [520, 1700, 0.07, 0.13, 0.17, 0.28, 0.9],
  raksasa: [150, 680, 0.2, 0.32, 0.4, 0.55, 0.8],
  jilat: [420, 2300, 0.13, 0.24, 0.26, 0.4, 0.7],
  gigit: [300, 1250, 0.14, 0.26, 0.28, 0.46, 0.9],
  kera: [260, 1500, 0.15, 0.26, 0.32, 0.48, 0.85],
};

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
  /** Bunyi kena. bunyi = jenis senjata (weapons.json → bunyi): kayu | tusuk | sabet | bacok | cakar | tebas | sabit | tiup | tangan; kosong = kayu/ilmu. */
  hit(strength = 'light', bunyi = null) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary();
    if (strength !== 'ultimate' && METAL.has(bunyi)) { this._metalHit(t, v, strength === 'heavy', bunyi); return; }
    if (strength !== 'ultimate' && bunyi === 'tangan') {
      // Tangan Kosong: debam tumpul kepalan/telapak + tepukan pendek; berat = debam lebih dalam dan panjang.
      const heavy = strength === 'heavy';
      this._noiseHit(t, { freq: 1300 * v, q: 0.7, gain: heavy ? 0.6 : 0.45, dur: heavy ? 0.09 : 0.05 });
      this._noiseHit(t, { freq: 3100 * v, q: 1.4, gain: 0.22, dur: 0.025 });
      this._tone(t, { freq: (heavy ? 92 : 135) * v, type: 'sine', gain: heavy ? 0.95 : 0.65, dur: heavy ? 0.22 : 0.12, slide: 0.5 });
      return;
    }
    if (strength !== 'ultimate' && bunyi === 'raksasa') {
      // Kepalan raksasa: debam rendah yang berat dan panjang.
      const heavy = strength === 'heavy';
      this._noiseHit(t, { freq: 520 * v, q: 0.6, type: 'lowpass', gain: heavy ? 0.95 : 0.75, dur: heavy ? 0.24 : 0.15 });
      this._noiseHit(t, { freq: 1500 * v, q: 0.9, gain: 0.3, dur: 0.04 });
      this._tone(t, { freq: (heavy ? 58 : 76) * v, type: 'sine', gain: heavy ? 1.0 : 0.85, dur: heavy ? 0.36 : 0.22, slide: 0.5 });
      return;
    }
    if (strength !== 'ultimate' && bunyi === 'jilat') {
      // Sambaran api: letupan nyala pendek + gemeretak, dentum kecil.
      const heavy = strength === 'heavy';
      this._roar(t, heavy ? 0.34 : 0.2, heavy ? 0.7 : 0.5, 500, heavy ? 3000 : 2400);
      this._tone(t, { freq: (heavy ? 120 : 190) * v, type: 'sine', gain: heavy ? 0.6 : 0.36, dur: heavy ? 0.2 : 0.09, slide: 0.5 });
      this._crackle(t, heavy ? 5 : 3, 0.08);
      return;
    }
    if (strength !== 'ultimate' && bunyi === 'gigit') {
      // Rahang mengatup: ketukan ganda yang keras (gigi beradu) + debam badan yang tersentak.
      const heavy = strength === 'heavy';
      this._tone(t, { freq: 420 * v, type: 'square', gain: 0.1, dur: 0.035, slide: 0.6 });
      this._noiseHit(t, { freq: 1900 * v, q: 1.6, gain: heavy ? 0.5 : 0.4, dur: 0.035 });
      this._noiseHit(t + 0.03, { freq: 1200 * v, q: 1.2, gain: heavy ? 0.42 : 0.28, dur: 0.05 });
      this._tone(t, { freq: (heavy ? 84 : 118) * v, type: 'sine', gain: heavy ? 0.9 : 0.62, dur: heavy ? 0.24 : 0.13, slide: 0.5 });
      return;
    }
    if (strength !== 'ultimate' && bunyi === 'kera') {
      // Cakaran: tiga goresan rapat di atas debam telapak yang berat.
      const heavy = strength === 'heavy';
      for (let i = 0; i < 3; i++) this._noiseHit(t + i * 0.016, { freq: (2500 - i * 330) * v, q: 1.8, gain: 0.26, dur: 0.035 });
      this._noiseHit(t, { freq: 700 * v, q: 0.7, type: 'lowpass', gain: heavy ? 0.85 : 0.6, dur: heavy ? 0.18 : 0.1 });
      this._tone(t, { freq: (heavy ? 72 : 104) * v, type: 'sine', gain: heavy ? 0.95 : 0.7, dur: heavy ? 0.28 : 0.15, slide: 0.5 });
      return;
    }
    if (strength !== 'ultimate' && bunyi === 'tiup') {
      // Anak sumpit menancap: ketukan kecil yang tajam, tanpa dentum.
      this._noiseHit(t, { freq: 3400 * v, q: 2.2, gain: 0.3, dur: 0.035 });
      this._tone(t, { freq: 620 * v, type: 'triangle', gain: 0.22, dur: 0.05, slide: 0.7 });
      if (strength === 'heavy') this._tone(t, { freq: 150 * v, type: 'sine', gain: 0.45, dur: 0.12, slide: 0.55 });
      return;
    }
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

  /**
   * Desir ayunan menurut jenis senjata: tusuk = desis pendek tinggi, sabet = sapuan melengkung, bacok = desir berat rendah,
   * cakar = kibasan sangat singkat dan tinggi, tebas = sapuan lebar yang turun.
   */
  whoosh(strength = 'light', bunyi = null) {
    if (!this.ok) return;
    const heavy = strength === 'heavy';
    const W = WHOOSH[bunyi];
    if (!W && this._sample('whoosh', 0.6)) return;
    const [f0, f1, dl, dh, gl, gh, q] = W || [500, 2600, 0.13, 0.22, 0.22, 0.35, 1.4];
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.12);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    const dur = heavy ? dh : dl;
    f.frequency.setValueAtTime(f0 * v, t);
    f.frequency.exponentialRampToValueAtTime(f1 * v, t + dur);
    const g = c.createGain(); this._env(g, t, dur * 0.6, heavy ? gh : gl, dur * 0.6);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + dur * 1.4);
  }

  /**
   * Kena senjata logam: tusuk = tajam & tipis, sabet = sayatan berdesing, bacok = hantaman berat,
   * cakar = dua goresan cepat yang tipis, tebas = sapuan lebar yang berat dengan desing panjang.
   */
  _metalHit(t, v, heavy, bunyi) {
    const k = heavy ? 1.25 : 1;
    if (bunyi === 'tusuk') {
      this._noiseHit(t, { freq: 4200 * v, q: 1.6, gain: 0.42 * k, dur: 0.045 });
      this._tone(t, { freq: 340 * v, type: 'triangle', gain: 0.38 * k, dur: 0.06, slide: 0.55 });
      this._tone(t, { freq: 2350 * v, type: 'sine', gain: 0.07, dur: 0.12 });
      if (heavy) this._tone(t, { freq: 120 * v, type: 'sine', gain: 0.6, dur: 0.16, slide: 0.5 });
    } else if (bunyi === 'sabet') {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2;
      f.frequency.setValueAtTime(3600 * v, t); f.frequency.exponentialRampToValueAtTime(1100 * v, t + 0.1);
      const g = c.createGain(); this._env(g, t, 0.004, 0.5 * k, 0.11);
      src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + 0.16);
      this._tone(t, { freq: 1870 * v, type: 'sine', gain: 0.1, dur: 0.16 });
      this._tone(t, { freq: 170 * v, type: 'triangle', gain: 0.45 * k, dur: 0.09, slide: 0.5 });
    } else if (bunyi === 'cakar') {
      this._noiseHit(t, { freq: 5200 * v, q: 2.4, gain: 0.34 * k, dur: 0.03 });
      this._noiseHit(t + 0.028, { freq: 3900 * v, q: 2.4, gain: 0.28 * k, dur: 0.035 });
      this._tone(t, { freq: 460 * v, type: 'triangle', gain: 0.26 * k, dur: 0.05, slide: 0.6 });
      if (heavy) this._tone(t, { freq: 140 * v, type: 'sine', gain: 0.5, dur: 0.14, slide: 0.5 });
    } else if (bunyi === 'sabit') {
      // Celurit: sayatan melengkung yang naik lalu mengait (dua lapis desing pendek).
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.9;
      f.frequency.setValueAtTime(1500 * v, t); f.frequency.exponentialRampToValueAtTime(3900 * v, t + 0.09);
      const g = c.createGain(); this._env(g, t, 0.004, 0.48 * k, 0.12);
      src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + 0.17);
      this._tone(t, { freq: 1620 * v, type: 'sine', gain: 0.09, dur: 0.18 });
      this._tone(t + 0.03, { freq: 2410 * v, type: 'sine', gain: 0.05, dur: 0.12 });
      this._tone(t, { freq: 150 * v, type: 'triangle', gain: 0.5 * k, dur: heavy ? 0.18 : 0.1, slide: 0.5 });
    } else if (bunyi === 'rantai') {
      // Bandul besi menghantam (dentum rendah) + gemerincing mata rantai yang menyusul.
      this._noiseHit(t, { freq: 620 * v, q: 0.7, gain: 0.7 * k, dur: heavy ? 0.2 : 0.14 });
      this._tone(t, { freq: 88 * v, type: 'sine', gain: 0.9 * k, dur: heavy ? 0.26 : 0.18, slide: 0.45 });
      for (let i = 0; i < 4; i++) this._tone(t + 0.02 + i * 0.022, { freq: (2400 + i * 310) * v * vary(0.08), type: 'triangle', gain: 0.05, dur: 0.05 });
    } else if (bunyi === 'selendang') {
      // Selendang besi: lecutan kain yang tajam + gemerisik lempeng besi tipis.
      this._noiseHit(t, { freq: 3000 * v, q: 1.2, gain: 0.5 * k, dur: 0.04 });
      this._noiseHit(t + 0.01, { freq: 900 * v, q: 0.7, gain: 0.45 * k, dur: heavy ? 0.14 : 0.09 });
      this._tone(t, { freq: 130 * v, type: 'sine', gain: 0.55 * k, dur: heavy ? 0.2 : 0.12, slide: 0.5 });
      for (let i = 0; i < 5; i++) this._tone(t + 0.015 + i * 0.018, { freq: (3100 + i * 260) * v * vary(0.1), type: 'triangle', gain: 0.035, dur: 0.035 });
    } else if (bunyi === 'tebas') {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
      f.frequency.setValueAtTime(2600 * v, t); f.frequency.exponentialRampToValueAtTime(650 * v, t + 0.16);
      const g = c.createGain(); this._env(g, t, 0.005, 0.6 * k, 0.16);
      src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + 0.22);
      this._tone(t, { freq: 1460 * v, type: 'sine', gain: 0.09, dur: 0.22 });
      this._tone(t, { freq: 130 * v, type: 'sine', gain: 0.7 * k, dur: heavy ? 0.24 : 0.16, slide: 0.5 });
    } else { // bacok
      this._noiseHit(t, { freq: 750 * v, q: 0.8, gain: 0.75 * k, dur: heavy ? 0.2 : 0.13 });
      this._tone(t, { freq: 96 * v, type: 'sine', gain: 0.95 * k, dur: heavy ? 0.26 : 0.18, slide: 0.45 });
      this._tone(t, { freq: 930 * v, type: 'triangle', gain: 0.09, dur: 0.14 });
    }
  }

  /** Ancang-ancang serangan berat: tarikan napas/desir naik singkat; nada menurut unsur ilmu karakter. */
  charge(unsur) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.05);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300 * v, t);
    f.frequency.exponentialRampToValueAtTime(1400 * v, t + 0.1);
    const g = c.createGain(); this._env(g, t, 0.07, 0.16, 0.05);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.2);
    if (unsur === 'usil') { this._kekeh(t + 0.02, 2, 190 * v, 0.3); return; }
    const nada = { bintang: 660, api: 165, kabut: 294, alas: 82, apiBiru: 494, tirta: 330 }[unsur] || 220;
    this._tone(t, { freq: nada * v, type: 'triangle', gain: unsur === 'alas' ? 0.2 : 0.08, a: 0.05, dur: unsur === 'alas' ? 0.16 : 0.08, slide: 1.5 });
    if (unsur === 'api' || unsur === 'apiBiru') this._crackle(t, 3, 0.06);
  }

  /** Desah kabut: derau pita lebar yang naik (muncul) atau turun (larut), lembut dan berembus. */
  mist(muncul = false, besar = false) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.06), dur = besar ? 0.8 : muncul ? 0.24 : 0.36;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime((muncul ? 500 : 2400) * v, t);
    f.frequency.exponentialRampToValueAtTime((muncul ? 2600 : 420) * v, t + dur);
    const g = c.createGain(); this._env(g, t, muncul ? dur * 0.7 : 0.03, besar ? 0.4 : 0.28, muncul ? 0.06 : dur);
    src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.1);
    this._tone(t, { freq: (muncul ? 392 : 587) * v, type: 'sine', gain: 0.07, a: 0.04, dur: dur * 0.8, slide: muncul ? 1.5 : 0.67, dest: this.verb });
  }

  /** Letik api: beberapa ketukan derau pendek acak. */
  _crackle(t, n, gain) {
    for (let i = 0; i < n; i++) this._noiseHit(t + Math.random() * 0.12, { freq: rand(2500, 5200), q: 3, gain: gain * rand(0.6, 1), dur: 0.012 });
  }

  /** Semburan api: derau lowpass yang membesar lalu reda (lama dur, puncak gain). */
  _roar(t, dur, gain, from = 300, to = 1600) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur * 0.4);
    f.frequency.exponentialRampToValueAtTime(from, t + dur);
    const g = c.createGain(); this._env(g, t, dur * 0.3, gain, dur * 0.7);
    src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.1);
  }

  /** Tangkis: bunyi = senjata penyerang. Logam (rantai, selendang besi, keris, kujang, golok, kerambit, mandau, rencong, badik, celurit, tombak) berdenting, kayu/ilmu beradu tumpul, anak sumpit berdetik, tangan kosong bertepuk tumpul. */
  block(bunyi = null) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.05);
    if (bunyi === 'tiup') {
      this._tone(t, { freq: 1900 * v, type: 'triangle', gain: 0.12, dur: 0.04 });
      this._noiseHit(t, { freq: 4600 * v, q: 2.5, gain: 0.16, dur: 0.03 });
      return;
    }
    if (bunyi === 'raksasa' || bunyi === 'kera') {
      // Kepalan raksasa tertahan: debam tumpul yang mendorong.
      this._noiseHit(t, { freq: 480 * v, q: 0.7, type: 'lowpass', gain: 0.6, dur: 0.12 });
      this._tone(t, { freq: 98 * v, type: 'sine', gain: 0.6, dur: 0.18, slide: 0.6 });
      return;
    }
    if (bunyi === 'jilat') {
      this._roar(t, 0.16, 0.32, 600, 1800);
      this._tone(t, { freq: 260 * v, type: 'triangle', gain: 0.14, dur: 0.06, slide: 0.6 });
      return;
    }
    if (bunyi === 'gigit') {
      // Gigitan tertahan: gigi beradu dengan senjata, tumpul dan pendek.
      this._tone(t, { freq: 520 * v, type: 'square', gain: 0.09, dur: 0.04, slide: 0.7 });
      this._noiseHit(t, { freq: 1500 * v, q: 1.4, gain: 0.34, dur: 0.045 });
      this._tone(t, { freq: 130 * v, type: 'sine', gain: 0.4, dur: 0.12, slide: 0.6 });
      return;
    }
    if (bunyi === 'tangan') {
      // Pukulan/tendangan tertahan lengan: tepukan tumpul pendek.
      this._noiseHit(t, { freq: 1700 * v, q: 0.9, gain: 0.3, dur: 0.04 });
      this._tone(t, { freq: 240 * v, type: 'triangle', gain: 0.2, dur: 0.06, slide: 0.6 });
      return;
    }
    if (METAL.has(bunyi)) {
      // Logam beradu: parsial inharmonik dengan dengung pendek.
      for (const [f, g, d] of [[1180, 0.16, 0.2], [1730, 0.1, 0.16], [2690, 0.06, 0.12]]) this._tone(t, { freq: f * v, gain: g, dur: d });
      this._noiseHit(t, { freq: 5200 * v, q: 2, gain: 0.22, dur: 0.04 });
      return;
    }
    if (this._sample('block')) return;
    // Kayu beradu (tongkat/busur): nada pendek inharmonik
    this._tone(t, { freq: 640 * v, type: 'square', gain: 0.12, dur: 0.06 });
    this._tone(t, { freq: 1013 * v, type: 'triangle', gain: 0.2, dur: 0.09 });
    this._noiseHit(t, { freq: 3000 * v, q: 3, gain: 0.25, dur: 0.05 });
  }

  /** Pecah Tangkis (Golok): retakan keras + denting turun. */
  guardBreak() {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.04);
    this._noiseHit(t, { freq: 520 * v, q: 0.6, gain: 0.9, dur: 0.22 });
    this._tone(t, { freq: 640 * v, type: 'triangle', gain: 0.32, dur: 0.32, slide: 0.25 });
    for (const [f, g] of [[1240, 0.14], [1910, 0.08]]) this._tone(t, { freq: f * v, gain: g, dur: 0.25 });
    this._tone(t, { freq: 80 * v, gain: 0.7, dur: 0.3, slide: 0.6 });
  }

  /** Kait Tarik (Celurit): sentakan turun yang menarik. */
  pull() {
    if (!this.ok) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.04);
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
    f.frequency.setValueAtTime(2600 * v, t); f.frequency.exponentialRampToValueAtTime(420 * v, t + 0.22);
    const g = c.createGain(); this._env(g, t, 0.02, 0.32, 0.2);
    src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + 0.3);
    this._tone(t, { freq: 330 * v, type: 'triangle', gain: 0.18, dur: 0.2, slide: 0.5 });
  }

  /** Serang Balik (Keris): aksen naik singkat. */
  counter() {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._tone(t, { freq: 880, type: 'triangle', gain: 0.16, dur: 0.07 });
    this._tone(t + 0.05, { freq: 1320, type: 'triangle', gain: 0.18, dur: 0.12, dest: this.verb });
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
    else if (kind === 'ember') {
      // Lontar Bara: semburan api pendek + dentum lepas.
      this._roar(t, 0.35, 0.45, 260, 1900);
      this._tone(t, { freq: 120 * vary(), type: 'sine', gain: 0.35, dur: 0.14, slide: 0.6 });
      this._crackle(t + 0.05, 3, 0.07);
    }
    else if (kind === 'kabut') {
      // Kabut Merayap: embusan panjang yang lembut.
      this._roar(t, 0.5, 0.3, 380, 1300);
      this._tone(t, { freq: 294 * vary(), type: 'sine', gain: 0.08, dur: 0.3, slide: 0.8, dest: this.verb });
    }
    else if (kind === 'angin') {
      // Sayat Angin: desau tajam + siulan naik.
      this.angin('dash');
      this._tone(t, { freq: 1200 * vary(), type: 'sine', gain: 0.07, dur: 0.22, slide: 1.6, dest: this.verb });
    }
    else if (kind === 'gelombang') {
      // Riak Tenaga: dentum telapak yang dalam + desau gelombang.
      this._tone(t, { freq: 90 * vary(), type: 'sine', gain: 0.55, dur: 0.25, slide: 0.55 });
      this._noiseHit(t, { freq: 300 * vary(), type: 'lowpass', gain: 0.4, dur: 0.18 });
      this._tone(t, { freq: 440 * vary(), type: 'triangle', gain: 0.06, dur: 0.3, slide: 0.7, dest: this.verb });
    }
    else if (kind === 'bongkah') {
      // Lempar Bongkah: ayunan berat + tanah yang rontok.
      this.whoosh('heavy', 'raksasa');
      this._retak(t + 0.05, 4, 0.14);
    }
    else if (kind === 'apiKejar') {
      // Semburan Banaspati: tiap bola api kecil melenting keluar dengan letupan lembut.
      this._roar(t, 0.24, 0.3, 500, 2600);
      this._tone(t, { freq: 494 * vary(0.12), type: 'sine', gain: 0.12, dur: 0.16, slide: 1.5, dest: this.verb });
    }
    else if (kind === 'letik') {
      // Letik Api: percikan kecil yang melesat.
      this._noiseHit(t, { freq: 2600 * vary(), q: 1.1, gain: 0.26, dur: 0.1 });
      this._tone(t, { freq: 740 * vary(), type: 'triangle', gain: 0.12, dur: 0.09, slide: 1.4 });
      this._crackle(t, 2, 0.06);
    }
    else if (kind === 'air') {
      // Percik Tirta: air tersembur dari mulut.
      this.air('sembur');
    }
    else if (kind === 'kelapa') {
      // Sambit Kelapa: ayunan tangan yang berat.
      this.whoosh('heavy', 'kera');
    }
    else if (kind === 'kerikil') {
      // Lempar Kerikil: segenggam batu kecil bergemeretak lepas dari telapak.
      this.whoosh('heavy', 'kera');
      this._retak(t + 0.02, 9, 0.16);
    }
    else if (kind === 'dart') {
      // Tiupan sumpit: embusan napas pendek + desis anak sumpit yang melesat.
      this._noiseHit(t, { freq: 520 * vary(), q: 0.7, type: 'lowpass', gain: 0.35, dur: 0.07 });
      this._noiseHit(t + 0.02, { freq: 6200 * vary(), q: 3, gain: 0.1, dur: 0.09 });
      this._tone(t, { freq: 180 * vary(), type: 'sine', gain: 0.18, dur: 0.05, slide: 0.6 });
    }
    else { this._tone(t, { freq: 220 * vary(), type: 'triangle', gain: 0.25, dur: 0.12, slide: 2.2 }); this._noiseHit(t, { freq: 5000, q: 1, gain: 0.12, dur: 0.12 }); }
  }

  /** Bunyi jurus menurut unsur ilmu karakter (characters.json → ilmu.unsur). */
  jurus(unsur) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (unsur === 'batu') {
      this._tone(t, { freq: 55, gain: 0.9, dur: 0.6, slide: 0.7 });
      this._noiseHit(t, { freq: 200, type: 'lowpass', gain: 0.7, dur: 0.5 });
    } else if (unsur === 'angin') {
      // Tapak Daun Jatuh: embusan berpusar lalu menukik.
      this.angin('dash');
      this._roar(t, 0.4, 0.22, 900, 3000);
      for (let i = 0; i < 2; i++) this._tone(t + i * 0.06, { freq: [1175, 1760][i], gain: 0.07, dur: 0.35, dest: this.verb });
    } else if (unsur === 'tenaga') {
      // Tapak Dorong: dentum tenaga dalam + desau gelombang kejut.
      this._tone(t, { freq: 70, gain: 0.85, dur: 0.45, slide: 0.6 });
      this._noiseHit(t, { freq: 240, type: 'lowpass', gain: 0.55, dur: 0.35 });
      this._roar(t + 0.03, 0.4, 0.35, 260, 1100);
    } else if (unsur === 'alas') {
      // Hentak Bumi: kaki raksasa menghantam tanah, gelombang tanah bergemuruh menjauh.
      this._tone(t, { freq: 38, gain: 1.0, dur: 0.8, slide: 0.55 });
      this._noiseHit(t, { freq: 170, type: 'lowpass', gain: 0.95, dur: 0.5 });
      this._roar(t + 0.04, 0.6, 0.5, 90, 420);
      this._retak(t + 0.03, 9, 0.24); this._retak(t + 0.22, 6, 0.14);
    } else if (unsur === 'apiBiru') {
      // Semburan Banaspati: tarikan api yang mengembang sebelum bola-bola api lepas.
      this._roar(t, 0.55, 0.42, 380, 2400);
      this._tone(t, { freq: 370, type: 'sine', gain: 0.09, a: 0.08, dur: 0.45, slide: 1.33, dest: this.verb });
      this._crackle(t + 0.1, 4, 0.07);
    } else if (unsur === 'usil') {
      // Lempar Kerikil: tangan mengeruk kerikil sambil terkekeh.
      this._noiseHit(t, { freq: 900, q: 0.8, gain: 0.26, dur: 0.16 });
      this._retak(t + 0.02, 7, 0.14);
      this._kekeh(t + 0.06, 3, 172, 0.34);
    } else if (unsur === 'tirta') {
      // Lilitan Naga: badan ular melesat membelah air sambil mendesis.
      this.air('desis');
      this._roar(t, 0.35, 0.4, 240, 1500);
    } else if (unsur === 'api') {
      // Cambuk Bara: lecutan api yang menyapu.
      this._roar(t, 0.45, 0.6, 320, 2600);
      this._tone(t, { freq: 140, type: 'sawtooth', gain: 0.06, dur: 0.3, slide: 0.5 });
      this._crackle(t + 0.08, 5, 0.08);
    } else {
      for (let i = 0; i < 3; i++) this._tone(t + i * 0.05, { freq: [1318, 1568, 1976][i], gain: 0.18, dur: 0.5, dest: this.verb });
    }
  }

  ultimate(unsur) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._gong(t, 0.9);
    this._tone(t, { freq: 98, type: 'sawtooth', gain: 0.08, a: 0.6, dur: 1.4, slide: 1.5 });
    if (unsur === 'bintang') for (let i = 0; i < 6; i++) this._tone(t + 0.3 + i * 0.08, { freq: 1568 * Math.pow(1.122, i), gain: 0.12, dur: 0.5, dest: this.verb });
    if (unsur === 'api') { this._roar(t + 0.4, 1.6, 0.5, 200, 1200); this._crackle(t + 0.5, 8, 0.07); }
    if (unsur === 'angin') {
      // Seribu Langkah Angin: angin berpusar makin kencang dengan nada naik.
      this._roar(t + 0.3, 1.8, 0.3, 700, 2800);
      for (let i = 0; i < 4; i++) this._tone(t + 0.35 + i * 0.12, { freq: [587, 784, 880, 1175][i] * vary(0.01), gain: 0.08, a: 0.05, dur: 0.6, dest: this.verb });
    }
    if (unsur === 'tenaga') {
      // Tapak Gunung: gemuruh dalam dari tanah.
      this._roar(t + 0.3, 2.0, 0.45, 110, 520);
      this._tone(t + 0.3, { freq: 49, gain: 0.5, a: 0.3, dur: 1.6, slide: 0.8 });
    }
    if (unsur === 'alas') {
      // Amuk Alas: gemuruh hutan rendah (raungan & batang yang tercabut dibunyikan adegannya lewat raksasa()).
      this._roar(t + 0.2, 1.8, 0.4, 80, 380);
    }
    if (unsur === 'apiBiru') {
      // Geni Sungsang: api mengembang dengan nada kaca yang menggantung.
      this._roar(t + 0.3, 1.8, 0.42, 320, 1900);
      for (let i = 0; i < 3; i++) this._tone(t + 0.35 + i * 0.2, { freq: [494, 659, 740][i] * vary(0.01), gain: 0.08, a: 0.12, dur: 0.9, dest: this.verb });
      this._crackle(t + 0.5, 6, 0.06);
    }
    if (unsur === 'tirta') {
      // Penjaga Gerbang: air bergemuruh dan berpusar, nada rendah yang naik (desis & hantaman ombak dibunyikan adegannya).
      this._roar(t + 0.25, 2.2, 0.42, 140, 900);
      for (let i = 0; i < 3; i++) this._tone(t + 0.35 + i * 0.18, { freq: [220, 262, 330][i] * vary(0.01), gain: 0.09, a: 0.12, dur: 0.9, dest: this.verb });
    }
    if (unsur === 'usil') {
      // Tumbuh Sekejap: kekeh panjang yang makin rendah (mengecil, tumbuh, dan hantaman dibunyikan adegannya).
      this._kekeh(t + 0.3, 6, 205, 0.4);
      for (let i = 0; i < 3; i++) this._tone(t + 0.35 + i * 0.16, { freq: [330, 294, 247][i] * vary(0.01), gain: 0.07, a: 0.03, dur: 0.4, dest: this.verb });
    }
    if (unsur === 'kabut') {
      // Kabut Pekat: kabut bergulung menebal (gemuruh lembut rendah) dengan nada pelog yang menggantung.
      this._roar(t + 0.3, 2.2, 0.38, 220, 800);
      for (let i = 0; i < 3; i++) this._tone(t + 0.4 + i * 0.25, { freq: [294, 311, 392][i] * vary(0.01), gain: 0.09, a: 0.2, dur: 1.0, dest: this.verb });
    }
  }

  /**
   * Ilmu angin (Damar Seta): embusan menurut jenis — ganda (lompatan kedua), dash (lesatan/luncur),
   * mendarat (Tapak Daun Jatuh menyentuh tanah).
   */
  angin(jenis) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, c = this.ctx, v = vary(0.08);
    const S = { ganda: [600, 2400, 0.22, 0.2, 0.9], dash: [900, 3800, 0.12, 0.28, 1.6], mendarat: [2200, 380, 0.3, 0.28, 0.8] };
    const [f0, f1, dur, gain, q] = S[jenis] || S.ganda;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0 * v, t); f.frequency.exponentialRampToValueAtTime(f1 * v, t + dur);
    const g = c.createGain(); this._env(g, t, dur * 0.4, gain, dur * 0.6);
    src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.1);
    if (jenis === 'mendarat') this._noiseHit(t, { freq: 260 * v, type: 'lowpass', gain: 0.3, dur: 0.12 });
    if (jenis === 'ganda') this._tone(t, { freq: 784 * v, type: 'sine', gain: 0.05, a: 0.02, dur: 0.25, slide: 1.3, dest: this.verb });
  }

  /**
   * Ilmu tenaga dalam (Ratri Kencana), Tapak Gunung: hentak (telapak menghantam lantai), denyut ke-i (tenaga berdenyut
   * lewat retakan), ledak (lantai di bawah lawan meledak), pukul (hantaman telapak penutup di udara).
   */
  tapak(jenis, i = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (jenis === 'hentak') {
      this._tone(t, { freq: 46 * vary(0.03), gain: 0.95, dur: 0.7, slide: 0.6 });
      this._noiseHit(t, { freq: 180, type: 'lowpass', gain: 0.8, dur: 0.45 });
      this._retak(t + 0.04, 7, 0.22);
    } else if (jenis === 'denyut') {
      this._tone(t, { freq: (58 + i * 5) * vary(0.03), gain: 0.7, dur: 0.32, slide: 0.65 });
      this._noiseHit(t, { freq: 220 + i * 25, type: 'lowpass', gain: 0.55, dur: 0.25 });
      this._retak(t, 2 + i, 0.18);
    } else if (jenis === 'ledak') {
      this._tone(t, { freq: 40, gain: 1.0, dur: 0.9, slide: 0.5 });
      this._noiseHit(t, { freq: 420, type: 'lowpass', gain: 0.9, dur: 0.6 });
      this._retak(t + 0.03, 10, 0.25);
    } else if (jenis === 'pukul') {
      this._tone(t, { freq: 75 * vary(0.03), gain: 0.85, dur: 0.4, slide: 0.55 });
      this._noiseHit(t, { freq: 320, type: 'lowpass', gain: 0.6, dur: 0.25 });
      this._tone(t, { freq: 523, type: 'triangle', gain: 0.07, dur: 0.6, dest: this.verb });
    }
  }

  /**
   * Raksasa (Buto Alas): langkah (derap berat), cengkeram, banting (lawan menghantam tanah); Amuk Alas: raung (geraman
   * panjang), cabut (akar-akar putus saat batang ditarik), ayun (batang menyapu), hantam (batang menghantam tanah).
   */
  raksasa(jenis, last = false) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.06);
    if (jenis === 'langkah') {
      if (t - this.lastStep < 0.16) return;
      this.lastStep = t;
      this._noiseHit(t, { freq: 170 * v, type: 'lowpass', gain: 0.5, dur: 0.16 });
      this._tone(t, { freq: 54 * v, gain: 0.55, dur: 0.2, slide: 0.6 });
    } else if (jenis === 'cengkeram') {
      this._noiseHit(t, { freq: 800 * v, q: 0.8, gain: 0.5, dur: 0.07 });
      this._tone(t, { freq: 105 * v, type: 'triangle', gain: 0.5, dur: 0.16, slide: 0.7 });
      this._geram(t + 0.03, 0.32, 0.2, 82 * v);
    } else if (jenis === 'banting') {
      this._tone(t, { freq: 44 * v, gain: 1.0, dur: 0.55, slide: 0.55 });
      this._noiseHit(t, { freq: 300, type: 'lowpass', gain: 0.9, dur: 0.32 });
      this._retak(t + 0.03, 6, 0.2);
    } else if (jenis === 'raung') {
      this._geram(t, 1.05, 0.5, 74);
      this._roar(t, 1.1, 0.35, 180, 900);
    } else if (jenis === 'cabut') {
      this._roar(t, 0.7, 0.5, 90, 340);
      for (let i = 0; i < 4; i++) this._retak(t + i * 0.13, 4, 0.26);
      this._tone(t, { freq: 62, type: 'triangle', gain: 0.4, a: 0.2, dur: 0.5, slide: 1.5 });
    } else if (jenis === 'ayun') {
      const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(130 * v, t); f.frequency.exponentialRampToValueAtTime(760 * v, t + 0.2);
      f.frequency.exponentialRampToValueAtTime(160 * v, t + 0.42);
      const g = c.createGain(); this._env(g, t, 0.18, 0.75, 0.24);
      src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.4); src.stop(t + 0.5);
    } else if (jenis === 'hantam') {
      this._tone(t, { freq: last ? 36 : 52, gain: 1.0, dur: last ? 0.95 : 0.4, slide: 0.5 });
      this._noiseHit(t, { freq: last ? 420 : 620, type: 'lowpass', gain: 0.9, dur: last ? 0.6 : 0.25 });
      this._noiseHit(t, { freq: 900 * v, q: 1.2, gain: 0.35, dur: 0.06 }); // kayu
      this._retak(t + 0.02, last ? 10 : 4, 0.24);
    }
  }

  /**
   * Genderuwo: kekeh (tertawa jail), terkam (geraman pendek saat melompat), gedebuk (mendarat), kerikil (batu kecil jatuh ke
   * tanah), kelapa (kelapa pecah); Tumbuh Sekejap: kecil (menciut), tilik (langkah kaki kecil), colek ke-i, besar (tumbuh
   * tiba-tiba), hantam (kedua kepalan menghantam tanah).
   */
  usil(jenis, i = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.06);
    if (jenis === 'kekeh') this._kekeh(t, 4, 185 * v, 0.36);
    else if (jenis === 'terkam') {
      this._geram(t, 0.3, 0.32, 112 * v);
      this._desir(t, 300 * v, 1500 * v, 0.26, 0.34, 0.8);
    } else if (jenis === 'gedebuk') {
      this._noiseHit(t, { freq: 240 * v, type: 'lowpass', gain: 0.75, dur: 0.24 });
      this._tone(t, { freq: 60 * v, gain: 0.7, dur: 0.24, slide: 0.55 });
      this._retak(t + 0.02, 3, 0.12);
    } else if (jenis === 'kerikil') {
      if (t - (this.lastKerikil ?? -1) < 0.03) return;
      this.lastKerikil = t;
      this._noiseHit(t, { freq: rand(1500, 2600), q: 2.2, gain: 0.3, dur: 0.028 });
      this._noiseHit(t + 0.035, { freq: rand(1900, 3200), q: 2.6, gain: 0.13, dur: 0.02 });
    } else if (jenis === 'kelapa') {
      this._noiseHit(t, { freq: 780 * v, q: 1.3, gain: 0.6, dur: 0.07 });
      this._tone(t, { freq: 250 * v, type: 'triangle', gain: 0.35, dur: 0.09, slide: 0.55 });
      this._tetes(t + 0.03, 3, 0.09);
    } else if (jenis === 'kecil') {
      this._tone(t, { freq: 420, type: 'triangle', gain: 0.24, dur: 0.3, slide: 3.2 });
      this._desir(t, 700, 4200, 0.28, 0.32, 0.9);
      this._kekeh(t + 0.26, 4, 330, 0.24);
    } else if (jenis === 'tilik') {
      this._noiseHit(t, { freq: 1300 * v, q: 1.2, gain: 0.13, dur: 0.02 });
    } else if (jenis === 'colek') {
      this._tone(t, { freq: (620 + i * 90) * v, type: 'triangle', gain: 0.22, dur: 0.07, slide: 1.5 });
      this._noiseHit(t, { freq: 1500 * v, q: 1, gain: 0.25, dur: 0.03 });
      this._kekeh(t + 0.08, 2, 340, 0.2);
    } else if (jenis === 'besar') {
      this._tone(t, { freq: 52, gain: 0.95, a: 0.03, dur: 0.75, slide: 1.9 });
      this._desir(t, 160, 1500, 0.42, 0.62, 0.7);
      this._geram(t + 0.08, 0.8, 0.5, 66);
    } else if (jenis === 'hantam') {
      this._tone(t, { freq: 36, gain: 1.0, dur: 0.95, slide: 0.5 });
      this._noiseHit(t, { freq: 420, type: 'lowpass', gain: 0.95, dur: 0.6 });
      this._retak(t + 0.02, 12, 0.24); this._retak(t + 0.24, 6, 0.13);
    }
  }

  /** Kekeh: n suku tawa pendek yang makin rendah (gelombang gergaji lewat dua pita suara, buatan kode). */
  _kekeh(t, n, f0, gain) {
    const c = this.ctx, g0 = c.createGain(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter();
    f1.type = f2.type = 'bandpass'; f1.Q.value = 3.5; f2.Q.value = 5;
    f1.frequency.value = 520 + f0 * 1.1; f2.frequency.value = 980 + f0 * 1.9;
    g0.gain.value = gain; f1.connect(g0); f2.connect(g0); g0.connect(this.sfx);
    for (let i = 0; i < n; i++) {
      const at = t + i * 0.115, o = c.createOscillator(), g = c.createGain(), f = f0 * (1 - i * 0.045) * vary(0.02);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.18, at); o.frequency.exponentialRampToValueAtTime(f * 0.82, at + 0.085);
      this._env(g, at, 0.012, 1 - i * 0.09, 0.075);
      o.connect(g); g.connect(f1); g.connect(f2); o.start(at); o.stop(at + 0.12);
    }
  }

  /** Geraman raksasa: dua gelombang gergaji rendah yang bergetar lewat tapis suara (bukan rekaman). */
  _geram(t, dur, gain, f0) {
    const c = this.ctx, f = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain();
    f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(260, t);
    f.frequency.linearRampToValueAtTime(620, t + dur * 0.35); f.frequency.linearRampToValueAtTime(240, t + dur);
    f2.type = 'lowpass'; f2.frequency.value = 1500;
    this._env(g, t, dur * 0.22, gain, dur * 0.78);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 27; lg.gain.value = f0 * 0.12; lfo.connect(lg);
    for (const m of [1, 1.51]) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * m, t); o.frequency.linearRampToValueAtTime(f0 * m * 1.35, t + dur * 0.35); o.frequency.linearRampToValueAtTime(f0 * m * 0.8, t + dur);
      lg.connect(o.frequency);
      o.connect(f); o.start(t); o.stop(t + dur + 0.08);
    }
    f.connect(f2).connect(g).connect(this.sfx);
    lfo.start(t); lfo.stop(t + dur + 0.08);
  }

  /**
   * Api pucat Banaspati: lesat (menerjang cepat); Geni Sungsang: wujud (berubah menjadi manusia api / kembali),
   * langkah (telapak tangan api menyentuh tanah), lidah (lidah api terjulur), jilat (kena), sembur (penutup).
   */
  apiBiru(jenis, last = false) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.06);
    if (jenis === 'lesat') {
      this._roar(t, 0.3, 0.4, 420, 3000);
      this._tone(t, { freq: 587 * v, type: 'sine', gain: 0.06, dur: 0.2, slide: 1.5, dest: this.verb });
    } else if (jenis === 'wujud') {
      this._roar(t, last ? 0.5 : 0.9, 0.6, 260, 2600);
      this._crackle(t + 0.05, 7, 0.08);
      this._tone(t, { freq: 185, type: 'triangle', gain: 0.18, a: 0.1, dur: 0.6, slide: last ? 0.6 : 1.8 });
    } else if (jenis === 'langkah') {
      this._noiseHit(t, { freq: 420 * v, type: 'lowpass', gain: 0.32, dur: 0.08 });
      this._crackle(t, 2, 0.05);
    } else if (jenis === 'lidah') {
      this._roar(t, 0.42, 0.55, 500, 3400);
      this._tone(t, { freq: 330 * v, type: 'sawtooth', gain: 0.05, dur: 0.3, slide: 1.8 });
    } else if (jenis === 'jilat') {
      this._roar(t, 0.18, 0.45, 700, 2600);
      this._crackle(t, 3, 0.08);
      this._tone(t, { freq: 170 * v, type: 'sine', gain: 0.4, dur: 0.1, slide: 0.55 });
    } else if (jenis === 'sembur') {
      this._roar(t, 0.95, 0.85, 260, 2600);
      this._tone(t, { freq: 60, gain: 0.85, dur: 0.6, slide: 0.55 });
      this._crackle(t, 9, 0.08);
    }
  }

  /**
   * Air & badan Naga Tirta: rayap (sisik terseret), desis, sembur (Percik Tirta), sapu (ekor menyapu tanah), lilit
   * (badan melingkari lawan), remas, lontar (lilitan terlepas); Penjaga Gerbang: pusar (melingkari arena), ombak ke-i
   * (gelombang menutup ke tengah), terjang (menukik dari atas), hantam (kepala menghantam tanah).
   */
  air(jenis, i = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime, v = vary(0.06);
    if (jenis === 'rayap') {
      if (t - this.lastStep < 0.2) return;
      this.lastStep = t;
      this._desir(t, 900 * v, 420 * v, 0.24, 0.1, 0.8);
    } else if (jenis === 'desis') {
      this._desir(t, 3200 * v, 5600 * v, 0.42, 0.2, 1.3);
    } else if (jenis === 'sembur') {
      this._desir(t, 500 * v, 2100 * v, 0.2, 0.42, 0.8);
      this._tetes(t + 0.03, 4, 0.12);
    } else if (jenis === 'sapu') {
      this._desir(t, 180 * v, 900 * v, 0.34, 0.6, 0.7);
      this._noiseHit(t + 0.05, { freq: 260 * v, type: 'lowpass', gain: 0.4, dur: 0.22 });
      this._tetes(t + 0.1, 3, 0.08);
    } else if (jenis === 'lilit') {
      this._desir(t, 420 * v, 1500 * v, 0.34, 0.4, 0.8);
      this._tone(t, { freq: 96 * v, type: 'triangle', gain: 0.45, dur: 0.24, slide: 0.75 });
      this._desir(t + 0.05, 2800, 4400, 0.3, 0.1, 1.2);
    } else if (jenis === 'remas') {
      this._tone(t, { freq: 128 * v, type: 'triangle', gain: 0.5, dur: 0.16, slide: 0.62 });
      this._noiseHit(t, { freq: 620 * v, q: 1.1, gain: 0.42, dur: 0.09 });
      this._tetes(t + 0.02, 3, 0.1);
    } else if (jenis === 'lontar') {
      this._tone(t, { freq: 58 * v, gain: 0.9, dur: 0.42, slide: 0.55 });
      this._desir(t, 1700, 320, 0.34, 0.6, 0.7);
      this._tetes(t + 0.04, 7, 0.13);
    } else if (jenis === 'pusar') {
      this._roar(t, 1.5, 0.5, 160, 1100);
      this._desir(t, 3000, 5200, 0.7, 0.14, 1.2);
    } else if (jenis === 'ombak') {
      this._roar(t, 0.55, 0.62, 200 + i * 30, 1500 + i * 150);
      this._tone(t, { freq: (62 + i * 6) * v, gain: 0.65, dur: 0.34, slide: 0.6 });
      this._tetes(t + 0.1, 5, 0.1);
    } else if (jenis === 'terjang') {
      this._geram(t, 0.5, 0.42, 92);
      this._desir(t, 2600, 700, 0.42, 0.42, 0.8);
    } else if (jenis === 'hantam') {
      this._tone(t, { freq: 38, gain: 1.0, dur: 0.9, slide: 0.5 });
      this._noiseHit(t, { freq: 480, type: 'lowpass', gain: 0.95, dur: 0.6 });
      this._roar(t + 0.03, 1.0, 0.6, 300, 2000);
      this._tetes(t + 0.12, 12, 0.13);
      this._retak(t + 0.02, 6, 0.2);
    }
  }

  /** Desir berpita yang bergeser dari f0 ke f1 (Hz). */
  _desir(t, f0, f1, dur, gain, q = 1) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain(); this._env(g, t, dur * 0.35, gain, dur * 0.65);
    src.connect(f).connect(g).connect(this.sfx); src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.1);
  }

  /** Titik-titik air: nada pendek yang naik (gelembung), acak dalam ±0,2 dtk. */
  _tetes(t, n, gain) {
    for (let i = 0; i < n; i++) this._tone(t + Math.random() * 0.2, { freq: rand(520, 1500), type: 'sine', gain: gain * rand(0.5, 1), dur: 0.05, slide: rand(1.4, 2.1) });
  }

  /** Retak batu/tanah: ketukan derau pendek berpita sedang (lebih rendah dari gemeretak api). */
  _retak(t, n, gain) {
    for (let i = 0; i < n; i++) this._noiseHit(t + Math.random() * 0.16, { freq: rand(700, 2100), q: 2.5, gain: gain * rand(0.6, 1), dur: 0.02 + Math.random() * 0.02 });
  }

  /** Lilitan Pusaran Bara: gemuruh api; yang terakhir meledak lebih besar. */
  flame(i, last) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    this._roar(t, last ? 0.9 : 0.28, last ? 0.85 : 0.35, 250 + (i % 3) * 40, last ? 2400 : 1500);
    if (last) this._tone(t, { freq: 62, gain: 0.8, dur: 0.6, slide: 0.55 });
    this._crackle(t, last ? 8 : 2, 0.07);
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

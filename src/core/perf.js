// Penghitung FPS (bisa dimatikan) dan pengatur kualitas adaptif.
// Bila fps turun: kurangi efek dulu (partikel/daun → jejak → pixel ratio). Logika & input tidak disentuh.
const STEPS = [
  { name: 'Tinggi', fx: 2, trails: true, leaves: true, pr: 1.5 },
  { name: 'Sedang', fx: 1, trails: true, leaves: false, pr: 1.5 },
  { name: 'Hemat', fx: 1, trails: false, leaves: false, pr: 1.25 },
  { name: 'Ringan', fx: 0, trails: false, leaves: false, pr: 1.0 },
];

export class PerfMonitor {
  constructor(root, apply) {
    this.apply = apply;
    this.el = document.createElement('div');
    this.el.className = 'fps';
    root.appendChild(this.el);
    this.visible = localStorage.getItem('gp.fps') !== '0';
    this.el.style.display = this.visible ? '' : 'none';
    this.frames = 0; this.acc = 0; this.fps = 60;
    this.low = 0; this.high = 0;
    this.step = 0;
    this.auto = true;
    this.worst = 0;
    this.apply(STEPS[0]);
  }

  toggle() {
    this.visible = !this.visible;
    localStorage.setItem('gp.fps', this.visible ? '1' : '0');
    this.el.style.display = this.visible ? '' : 'none';
    return this.visible;
  }

  setMenu(menu) { this.el.classList.toggle('menu', menu); }

  frame(dt, renderInfo) {
    this.frames++; this.acc += dt;
    this.worst = Math.max(this.worst, dt);
    if (this.acc < 0.5) return;
    this.fps = this.frames / this.acc;
    if (this.auto && !document.hidden) {
      // Turunkan bila rata-rata < 52 fps selama ±2 detik; naikkan lagi bila stabil ≥ 58 selama ±8 detik.
      if (this.fps < 52) { this.low++; this.high = 0; } else if (this.fps >= 58) { this.high++; this.low = 0; } else { this.low = 0; this.high = 0; }
      if (this.low >= 4 && this.step < STEPS.length - 1) { this.step++; this.low = 0; this.apply(STEPS[this.step]); }
      else if (this.high >= 16 && this.step > 0) { this.step--; this.high = 0; this.apply(STEPS[this.step]); }
    }
    if (this.visible) {
      const ms = (this.worst * 1000).toFixed(0);
      this.el.textContent = `${this.fps.toFixed(0)} fps · maks ${ms} ms\nKualitas: ${STEPS[this.step].name}${renderInfo ? ` · ${renderInfo}` : ''}`;
    }
    this.frames = 0; this.acc = 0; this.worst = 0;
  }
}

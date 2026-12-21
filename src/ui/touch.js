// Kontrol sentuh: joystick virtual dinamis di kiri, tombol aksi di kanan (multi-sentuh via Pointer Events).
const BUTTONS = [
  { id: 'light', label: 'Serang' },
  { id: 'heavy', label: 'Berat' },
  { id: 'jump', label: 'Lompat' },
  { id: 'jurus', label: 'Jurus<span class="cost">1 bar</span>' },
  { id: 'block', label: 'Tangkis' },
  { id: 'ultimate', label: 'Pamung-<br>kas<span class="cost">3 bar</span>' },
];

export class TouchControls {
  constructor(root, input) {
    this.input = input;
    this.el = document.createElement('div');
    this.el.className = 'touch';
    this.el.innerHTML = `<div class="joyzone"></div><div class="joy idle"><div class="knob"></div></div><div class="tbtns"></div>`;
    root.appendChild(this.el);
    this.zone = this.el.querySelector('.joyzone');
    this.joy = this.el.querySelector('.joy');
    this.knob = this.el.querySelector('.knob');
    this.btnWrap = this.el.querySelector('.tbtns');
    this.btns = {};
    for (const b of BUTTONS) {
      const e = document.createElement('div');
      e.className = `abtn ${b.id}`;
      e.innerHTML = b.label;
      this.btnWrap.appendChild(e);
      this.btns[b.id] = e;
      const down = (ev) => { ev.preventDefault(); e.setPointerCapture?.(ev.pointerId); e.classList.add('down'); input.pressAction(b.id); if (navigator.vibrate && b.id !== 'block') navigator.vibrate(8); };
      const up = (ev) => { ev.preventDefault(); e.classList.remove('down'); input.releaseAction(b.id); };
      e.addEventListener('pointerdown', down);
      e.addEventListener('pointerup', up);
      e.addEventListener('pointercancel', up);
      e.addEventListener('lostpointercapture', up);
    }
    this.joyId = null;
    this.radius = 55;
    this._restJoy();
    this.zone.addEventListener('pointerdown', (ev) => {
      if (this.joyId !== null) return;
      ev.preventDefault();
      this.joyId = ev.pointerId;
      this.zone.setPointerCapture?.(ev.pointerId);
      this.cx = ev.clientX; this.cy = ev.clientY;
      this.joy.style.left = `${this.cx}px`; this.joy.style.top = `${this.cy}px`;
      this.joy.className = 'joy active';
      this._moveKnob(ev.clientX, ev.clientY);
    });
    this.zone.addEventListener('pointermove', (ev) => { if (ev.pointerId === this.joyId) { ev.preventDefault(); this._moveKnob(ev.clientX, ev.clientY); } });
    const end = (ev) => {
      if (ev.pointerId !== this.joyId) return;
      this.joyId = null;
      input.touchMove.active = false; input.touchMove.x = 0; input.touchMove.y = 0;
      this.knob.style.transform = '';
      this._restJoy();
    };
    this.zone.addEventListener('pointerup', end);
    this.zone.addEventListener('pointercancel', end);
  }

  _restJoy() {
    const r = this.zone.getBoundingClientRect();
    this.joy.className = 'joy idle';
    this.joy.style.left = `${r.left + Math.min(130, r.width * 0.4)}px`;
    this.joy.style.top = `${window.innerHeight - 110}px`;
  }

  _moveKnob(x, y) {
    let dx = x - this.cx, dy = y - this.cy;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) { dx *= this.radius / d; dy *= this.radius / d; }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const nx = dx / this.radius, ny = -dy / this.radius;
    const mag = Math.min(1, Math.hypot(nx, ny));
    const dead = 0.15;
    const tm = this.input.touchMove;
    tm.active = true;
    if (mag < dead) { tm.x = 0; tm.y = 0; return; }
    const s = (mag - dead) / (1 - dead) / mag;
    tm.x = nx * s; tm.y = ny * s;
  }

  /** Tulisan tombol mengikuti petarung pemain: makhluk melayang tidak melompat, tombolnya menjadi Lesat. */
  setFighter(def) { this.btns.jump.textContent = def.melayang ? 'Lesat' : 'Lompat'; }
  setUltimateReady(ready) { this.btns.ultimate.classList.toggle('ready', ready); }
  show(v) { this.el.style.display = v ? '' : 'none'; if (v) this._restJoy(); }
}

export const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// Input: keyboard + sentuh, dengan input buffer ±6 frame logika.
export const ACTIONS = ['light', 'heavy', 'jump', 'jurus', 'block', 'ultimate'];

export class InputBuffer {
  constructor(windowFrames = 6) {
    this.window = windowFrames;
    this.frame = 0;          // hanya maju saat logika berjalan (tidak saat hit-stop)
    this.presses = {};
  }
  press(a) { this.presses[a] = this.frame; }
  peek(a) { const f = this.presses[a]; return f !== undefined && this.frame - f <= this.window; }
  consume(a) { if (this.peek(a)) { delete this.presses[a]; return true; } return false; }
  tick() { this.frame++; }
  clear() { this.presses = {}; }
}

/** Status kontrol pemain: gerak (x kanan, y maju di layar), tombol tahan, dan tekanan baru. */
export class PlayerInput {
  constructor() {
    this.move = { x: 0, y: 0 };
    this.held = new Set();
    this.queue = [];         // tekanan baru sejak frame logika terakhir
    this.keys = new Set();
    this.touchMove = { x: 0, y: 0, active: false };
    this.runKey = false;
    this.enabled = true;
    this._bindKeyboard();
  }

  _bindKeyboard() {
    const map = { KeyJ: 'light', KeyK: 'heavy', Space: 'jump', KeyU: 'jurus', KeyL: 'block', KeyI: 'block', KeyO: 'ultimate' };
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      const a = map[e.code];
      if (a) { this.pressAction(a); e.preventDefault(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.runKey = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const a = map[e.code];
      if (a) this.releaseAction(a);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.runKey = false;
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.held.clear(); this.runKey = false; });
  }

  pressAction(a) { if (!this.enabled) return; this.queue.push(a); this.held.add(a); }
  releaseAction(a) { this.held.delete(a); }

  /** Dibaca sekali per frame logika. */
  sample() {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    let mag = Math.hypot(x, y);
    if (mag > 0) { x /= mag; y /= mag; mag = this.runKey ? 1 : 0.7; x *= mag; y *= mag; }
    if (this.touchMove.active) { x = this.touchMove.x; y = this.touchMove.y; mag = Math.hypot(x, y); }
    const pressed = this.queue; this.queue = [];
    return { x, y, mag, pressed, blockHeld: this.held.has('block'), jumpHeld: this.held.has('jump'), run: this.runKey };
  }
}

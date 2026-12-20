// Layar menu: judul, pilih karakter, pilih arena, hasil, jeda.
import { ROSTER } from '../characters/roster.js';
import { PALETTES } from '../characters/palette.js';
import { ARENAS } from '../core/arena.js';
import { DIFFICULTY } from '../combat/ai.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

export const CONTROLS_HTML = `
<table class="controls-table">
<tr><td>Gerak</td><td>Joystick kiri · WASD / panah (Shift = lari)</td></tr>
<tr><td>Lari cepat</td><td>Dorong joystick penuh</td></tr>
<tr><td>Serang</td><td>Tombol Serang · J (tekan beruntun: rantai 4 pukulan)</td></tr>
<tr><td>Berat</td><td>Tombol Berat · K</td></tr>
<tr><td>Lompat</td><td>Tombol Lompat · Spasi (Serang di udara = tendangan jatuh)</td></tr>
<tr><td>Jurus</td><td>Tombol Jurus · U (1 bar). Tanpa bar / sambil menjauh = serangan jarak jauh</td></tr>
<tr><td>Tangkis</td><td>Tahan Tangkis · L. Tekan tepat sebelum kena = TEPIS</td></tr>
<tr><td>Pamungkas</td><td>Tombol muncul saat 3 bar penuh · O</td></tr>
<tr><td>Cancel</td><td>Serang yang kena → langsung Jurus / Berat</td></tr>
<tr><td>Lainnya</td><td>Esc jeda · F penghitung FPS · V ganti gaya tampilan</td></tr>
</table>`;

export class Screens {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.el = document.createElement('div');
    root.appendChild(this.el);
  }

  clear() { this.el.innerHTML = ''; }

  _btn(label, onClick, cls = '') {
    const b = document.createElement('button');
    b.className = `btn ${cls}`;
    b.innerHTML = label;
    b.addEventListener('click', (e) => { e.stopPropagation(); this.audio.ui(); onClick(); });
    return b;
  }

  title({ onVs, onTraining, onWatch, musicOn, onToggleMusic }) {
    this.clear();
    const s = document.createElement('div');
    s.className = 'screen clear';
    s.innerHTML = `<div class="title-logo"><h1>Gelanggang Pendekar</h1><p>Adu Ilmu di Nusa Candra</p></div>`;
    const col = document.createElement('div'); col.className = 'menu-col';
    col.append(this._btn('Lawan CPU', onVs), this._btn('Latihan', onTraining, 'secondary'), this._btn('Tonton CPU vs CPU', onWatch, 'secondary'));
    const mus = this._btn(`Musik: ${musicOn ? 'Nyala' : 'Mati'}`, () => { const on = onToggleMusic(); mus.innerHTML = `Musik: ${on ? 'Nyala' : 'Mati'}`; }, 'secondary');
    mus.style.fontSize = '13px';
    col.append(mus);
    s.append(col);
    const h = document.createElement('div'); h.className = 'hint';
    h.innerHTML = 'Pendekar empat perguruan beradu ilmu di gelanggang kepulauan Nusa Candra.<br>Mainkan dalam posisi mendatar. Keyboard juga didukung.';
    s.append(h);
    this.el.append(s);
  }

  charSelect({ mode, onConfirm, onBack, defaults }) {
    this.clear();
    let p1 = defaults?.p1 || 'raka', p2 = defaults?.p2 || 'sekar', diff = defaults?.diff || 'sedang';
    let picking = 1;
    const s = document.createElement('div'); s.className = 'screen';
    const title = document.createElement('h2'); title.className = 'screen-title';
    const cards = document.createElement('div'); cards.className = 'cards';
    const info = document.createElement('div'); info.className = 'info';
    const row = document.createElement('div'); row.className = 'menu-row';
    const seg = document.createElement('div'); seg.className = 'seg';
    for (const [k, v] of Object.entries(DIFFICULTY)) {
      const b = document.createElement('button'); b.textContent = v.label; b.dataset.k = k;
      b.addEventListener('click', () => { diff = k; this.audio.ui(); render(); });
      seg.append(b);
    }
    const label1 = mode === 'training' ? 'Lawan latihan' : mode === 'watch' ? 'CPU 2' : 'Lawan CPU';
    const render = () => {
      title.textContent = picking === 1 ? (mode === 'watch' ? 'Pilih CPU 1' : 'Pilih Pendekar') : `Pilih ${label1}`;
      cards.innerHTML = '';
      for (const c of ROSTER) {
        const P = PALETTES[c.paletteKey];
        const d = document.createElement('div');
        d.className = `card ${c.locked ? 'locked' : ''} ${c.id === p1 ? 'sel' : ''} ${c.id === p2 ? 'sel2' : ''}`;
        d.style.setProperty('--c1', hex(P.primary)); d.style.setProperty('--c2', hex(P.secondary));
        d.innerHTML = `${c.id === p1 ? '<span class="tag">P1</span>' : ''}${c.id === p2 ? '<span class="tag" style="left:auto;right:8px;background:#9fd8ff">' + (mode === 'vs' ? 'CPU' : 'P2') + '</span>' : ''}
          <div class="nm">${c.name}</div><div class="sc">${c.school}</div><div class="el">${c.element}<br>${c.weapon}</div>${c.locked ? '<span class="lock">Segera</span>' : ''}`;
        if (!c.locked) d.addEventListener('click', () => { this.audio.ui(); if (picking === 1) p1 = c.id; else p2 = c.id; render(); });
        cards.append(d);
      }
      const cur = ROSTER.find((c) => c.id === (picking === 1 ? p1 : p2));
      const mv = cur.data?.moves;
      info.innerHTML = `<b>${cur.name}</b> — ${cur.blurb}<br>Jurus: <b>${mv.jurus.name}</b> · Jarak jauh: <b>${mv.ranged.name}</b> · Pamungkas: <b>${mv.ultimate.name}</b>`;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === diff));
      seg.style.display = (picking === 2 && mode !== 'training') ? '' : 'none';
      row.innerHTML = '';
      row.append(this._btn('Kembali', () => { if (picking === 2) { picking = 1; render(); } else onBack(); }, 'secondary'));
      row.append(this._btn(picking === 1 ? 'Lanjut' : 'Pilih Arena', () => {
        if (picking === 1) { picking = 2; render(); } else onConfirm({ p1, p2, diff });
      }));
    };
    s.append(title, cards, info, seg, row);
    this.el.append(s);
    render();
  }

  arenaSelect({ onConfirm, onBack }) {
    this.clear();
    let sel = 'hutan';
    const s = document.createElement('div'); s.className = 'screen';
    s.innerHTML = '<h2 class="screen-title">Pilih Arena</h2>';
    const cards = document.createElement('div'); cards.className = 'cards';
    const grads = { hutan: ['#e8794a', '#4e7a2a'], dermaga: ['#1a2a50', '#0a1020'] };
    for (const a of ARENAS) {
      const d = document.createElement('div');
      d.className = `card ${a.locked ? 'locked' : ''} ${a.id === sel ? 'sel' : ''}`;
      d.style.width = 'clamp(160px, 28vw, 240px)';
      d.style.setProperty('--c1', grads[a.id][0]); d.style.setProperty('--c2', grads[a.id][1]);
      d.innerHTML = `<div class="nm">${a.name}</div><div class="el">${a.desc}</div>${a.locked ? '<span class="lock">Segera</span>' : ''}`;
      cards.append(d);
    }
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Kembali', onBack, 'secondary'), this._btn('Mulai!', () => onConfirm(sel)));
    s.append(cards, row);
    this.el.append(s);
  }

  result({ title, sub, onRematch, onSelect, onTitle }) {
    this.clear();
    const s = document.createElement('div'); s.className = 'screen';
    s.innerHTML = `<div class="title-logo"><h1>${title}</h1><p>${sub}</p></div>`;
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Ulangi', onRematch), this._btn('Pilih Pendekar', onSelect, 'secondary'), this._btn('Judul', onTitle, 'secondary'));
    s.append(row);
    this.el.append(s);
  }

  pause({ onResume, onRestart, onQuit }) {
    this.clear();
    const s = document.createElement('div'); s.className = 'screen';
    s.innerHTML = '<h2 class="screen-title">Jeda</h2>' + CONTROLS_HTML;
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Lanjut', onResume), this._btn('Ulangi', onRestart, 'secondary'), this._btn('Keluar', onQuit, 'secondary'));
    s.append(row);
    this.el.append(s);
  }
}

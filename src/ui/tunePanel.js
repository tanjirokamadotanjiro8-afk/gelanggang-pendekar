// Panel Setel: penggeser rasa pukulan untuk dicoba langsung di HP.
// Nilai bawaan ada di src/combat/data/rasa-pukulan.json; perubahan di panel hanya tersimpan di perangkat ini.
// "Salin Nilai" menyalin semua nilai sebagai teks untuk ditempel ke sesi berikutnya.
import { FEEL_SLIDERS, getFeel, getDefault, setFeel, resetFeel, isDefault, formatValue, feelText } from '../combat/tuning.js';

const decimals = (step) => (String(step).split('.')[1] || '').length;

export class TunePanel {
  /** @param {HTMLElement} root  @param {{onToggle?: (open:boolean)=>void}} opts */
  constructor(root, { onToggle } = {}) {
    this.onToggle = onToggle;
    this.isOpen = false;
    const el = (this.el = document.createElement('div'));
    el.className = 'tune';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Panel Setel');
    el.innerHTML = `
      <div class="tune-head"><b>Panel Setel</b><button class="tbtn" data-act="close" aria-label="Tutup">✕</button></div>
      <div class="tune-note">Rasa pukulan · berlaku langsung · tersimpan di perangkat ini saja</div>
      <div class="tune-rows"></div>
      <div class="tune-actions">
        <button class="btn" data-act="copy">Salin Nilai</button>
        <button class="btn" data-act="reset">Bawaan</button>
        <button class="btn" data-act="close">Tutup</button>
      </div>
      <div class="tune-msg"></div>
      <textarea readonly spellcheck="false" aria-label="Nilai untuk disalin"></textarea>`;
    this.msg = el.querySelector('.tune-msg');
    this.ta = el.querySelector('textarea');
    this.resetBtn = el.querySelector('[data-act="reset"]');

    const rows = el.querySelector('.tune-rows');
    this.rows = FEEL_SLIDERS.map((s) => {
      const row = document.createElement('label');
      row.className = 'tune-row';
      row.innerHTML = `<span>${s.label}</span><output></output><input type="range" min="${s.min}" max="${s.max}" step="${s.step}">`;
      const input = row.querySelector('input');
      const out = row.querySelector('output');
      input.dataset.path = s.path;
      input.addEventListener('input', () => {
        const v = Number(Number(input.value).toFixed(decimals(s.step)));
        setFeel(s.path, v);
        this._show(s, input, out);
        this.ta.classList.remove('show');
        this.msg.textContent = '';
      });
      rows.appendChild(row);
      return { s, input, out };
    });

    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') this.close();
      else if (act === 'reset') { resetFeel(); this.refresh(); this.msg.textContent = 'Kembali ke nilai bawaan.'; this.ta.classList.remove('show'); }
      else if (act === 'copy') this.copy();
    });
    // Sentuhan & tombol di panel tidak boleh menggerakkan petarung atau memicu pintasan game.
    for (const t of ['pointerdown', 'touchstart']) el.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape') this.close();
    });
    root.appendChild(el);
    this.refresh();
  }

  _show(s, input, out) {
    const v = getFeel(s.path);
    const def = getDefault(s.path);
    input.value = String(v);
    out.textContent = v === def ? formatValue(s, v) : `${formatValue(s, v)} · bawaan ${formatValue(s, def)}`;
    out.classList.toggle('changed', v !== def);
    this.resetBtn.disabled = isDefault();
  }

  refresh() { for (const r of this.rows) this._show(r.s, r.input, r.out); }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.refresh();
    this.msg.textContent = '';
    this.ta.classList.remove('show');
    this.el.classList.add('open');
    this.onToggle?.(true);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('open');
    if (document.activeElement && this.el.contains(document.activeElement)) document.activeElement.blur();
    this.onToggle?.(false);
  }

  toggle() { if (this.isOpen) this.close(); else this.open(); }

  /** Salin semua nilai sebagai teks; teks selalu ditampilkan agar bisa disalin manual bila perlu. */
  async copy() {
    const text = feelText();
    const ta = this.ta;
    ta.value = text;
    ta.classList.add('show');
    ta.scrollIntoView({ block: 'nearest' });
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { ok = false; }
    if (!ok) {
      try {
        ta.focus({ preventScroll: true });
        ta.select();
        ta.setSelectionRange(0, text.length);
        ok = document.execCommand('copy');
      } catch { ok = false; }
    }
    this.msg.textContent = ok
      ? 'Nilai tersalin ✓ — tempel di pesan sesi berikutnya.'
      : 'Salin otomatis tidak tersedia — tekan lama teks di bawah, lalu Salin.';
    this.lastCopy = { text, ok };
    return ok;
  }
}

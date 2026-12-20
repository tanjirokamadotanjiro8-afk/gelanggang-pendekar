// Panel Setel: penggeser rasa pukulan dan statistik senjata untuk dicoba langsung di HP.
// Nilai bawaan ada di src/combat/data/rasa-pukulan.json dan src/combat/data/weapons.json;
// perubahan di panel hanya tersimpan di perangkat ini.
// "Salin Nilai" menyalin semua nilai sebagai teks untuk ditempel ke sesi berikutnya.
import { FEEL_SLIDERS, getFeel, getDefault, setFeel, resetFeel, isDefault, formatValue, feelText } from '../combat/tuning.js';
import {
  listWeapons, isWeapon, weaponSliders, getWeaponValue, getWeaponDefault, setWeaponValue, resetWeapons, weaponsAreDefault,
  formatWeaponValue, weaponText,
} from '../combat/weapons.js';

const decimals = (step) => (String(step).split('.')[1] || '').length;

export class TunePanel {
  /** @param {HTMLElement} root  @param {{onToggle?: (open:boolean)=>void, currentWeapon?: ()=>string|null}} opts */
  constructor(root, { onToggle, currentWeapon } = {}) {
    this.onToggle = onToggle;
    this.currentWeapon = currentWeapon;
    this.isOpen = false;
    const el = (this.el = document.createElement('div'));
    el.className = 'tune';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Panel Setel');
    el.innerHTML = `
      <div class="tune-head"><b>Panel Setel</b><button class="tbtn" data-act="close" aria-label="Tutup">✕</button></div>
      <div class="tune-note">Rasa pukulan · berlaku langsung · tersimpan di perangkat ini saja</div>
      <div class="tune-rows"></div>
      <div class="tune-sec"><b>Senjata</b><select class="tune-wsel" aria-label="Senjata yang disetel"></select></div>
      <div class="tune-note">Statistik senjata · berlaku untuk petarung yang memakainya</div>
      <div class="tune-rows tune-wrows"></div>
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

    // Senjata: pilih senjata, lalu penggeser kecepatan, kerusakan, jangkauan, dan properti khususnya.
    this.wsel = el.querySelector('.tune-wsel');
    this.wsel.innerHTML = listWeapons().map((w) => `<option value="${w.id}">${w.nama}</option>`).join('');
    this.wrows = el.querySelector('.tune-wrows');
    this.wsel.addEventListener('change', () => this._buildWeaponRows(this.wsel.value));
    this._buildWeaponRows(this.wsel.value);

    el.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') this.close();
      else if (act === 'reset') {
        resetFeel(); resetWeapons(); this.refresh();
        this.msg.textContent = 'Kembali ke nilai bawaan.'; this.ta.classList.remove('show');
      }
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
    this._resetState();
  }

  _resetState() { this.resetBtn.disabled = isDefault() && weaponsAreDefault(); }

  /** Baris penggeser untuk satu senjata (atribut data-senjata, terpisah dari data-path rasa pukulan). */
  _buildWeaponRows(id) {
    this.wrows.textContent = '';
    this.wid = id;
    this.wRowList = weaponSliders(id).map((s) => {
      const row = document.createElement('label');
      row.className = 'tune-row';
      row.innerHTML = `<span>${s.label}</span><output></output><input type="range" min="${s.min}" max="${s.max}" step="${s.step}">`;
      const input = row.querySelector('input'), out = row.querySelector('output');
      input.dataset.senjata = s.key;
      input.addEventListener('input', () => {
        setWeaponValue(id, s.key, Number(Number(input.value).toFixed(decimals(s.step))));
        this._showWeapon(s, input, out);
        this.ta.classList.remove('show');
        this.msg.textContent = '';
      });
      this.wrows.appendChild(row);
      return { s, input, out };
    });
    for (const r of this.wRowList) this._showWeapon(r.s, r.input, r.out);
  }

  _showWeapon(s, input, out) {
    const v = getWeaponValue(this.wid, s.key), def = getWeaponDefault(this.wid, s.key);
    input.value = String(v);
    out.textContent = v === def ? formatWeaponValue(s, v) : `${formatWeaponValue(s, v)} · bawaan ${formatWeaponValue(s, def)}`;
    out.classList.toggle('changed', v !== def);
    this._resetState();
  }

  refresh() {
    for (const r of this.rows) this._show(r.s, r.input, r.out);
    for (const r of this.wRowList) this._showWeapon(r.s, r.input, r.out);
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    const cur = this.currentWeapon?.();
    if (cur && isWeapon(cur) && cur !== this.wsel.value) { this.wsel.value = cur; this._buildWeaponRows(cur); }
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
    const text = `${feelText()}\n\n${weaponText()}`;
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

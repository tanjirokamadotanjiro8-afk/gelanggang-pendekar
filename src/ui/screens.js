// Layar menu: judul, pilih karakter, pilih senjata, pilih arena, Jalur Tantangan, hasil, jeda.
import { byJenis, getChar } from '../characters/roster.js';
import { PALETTES } from '../characters/palette.js';
import { ARENAS } from '../core/arena.js';
import { DUEL, kemajuan, terkunci } from '../core/tantangan.js';
import { DIFFICULTY } from '../combat/ai.js';
import { listWeapons, getWeapon, defaultWeaponFor, variantsOf, variantOf, weaponLabel, weaponStats, WEAPON_CLASSES } from '../combat/weapons.js';
import { WeaponPreview } from './weaponPreview.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const GEMBOK = '<svg class="gembok" viewBox="0 0 12 14" aria-hidden="true"><path d="M3 6V4a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="1" y="6" width="10" height="7.5" rx="1.6" fill="currentColor"/></svg>';

export const CONTROLS_HTML = `
<table class="controls-table">
<tr><td>Gerak</td><td>Joystick kiri · WASD / panah (Shift = lari)</td></tr>
<tr><td>Lari cepat</td><td>Dorong joystick penuh</td></tr>
<tr><td>Serang</td><td>Tombol Serang · J (tekan beruntun: rantai 4 pukulan)</td></tr>
<tr><td>Berat</td><td>Tombol Berat · K</td></tr>
<tr><td>Lompat</td><td>Tombol Lompat · Spasi (Serang di udara = tendangan jatuh). Banaspati tidak melompat: tombol ini = Lesat</td></tr>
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
    this._cleanup = [];
  }

  clear() {
    for (const fn of this._cleanup.splice(0)) fn();
    this.el.innerHTML = '';
  }

  _btn(label, onClick, cls = '') {
    const b = document.createElement('button');
    b.className = `btn ${cls}`;
    b.innerHTML = label;
    b.addEventListener('click', (e) => { e.stopPropagation(); this.audio.ui(); onClick(); });
    return b;
  }

  title({ onTantangan, onVs, onTraining, onWatch, musicOn, onToggleMusic }) {
    this.clear();
    const s = document.createElement('div');
    s.className = 'screen clear judul';
    s.innerHTML = `<div class="title-logo"><h1>Gelanggang Pendekar</h1><p>Adu Ilmu di Nusa Candra</p></div>`;
    const col = document.createElement('div'); col.className = 'menu-col';
    col.append(this._btn('Jalur Tantangan', onTantangan), this._btn('Lawan CPU', onVs), this._btn('Latihan', onTraining, 'secondary'), this._btn('Tonton CPU vs CPU', onWatch, 'secondary'));
    const mus = this._btn(`Musik: ${musicOn ? 'Nyala' : 'Mati'}`, () => { const on = onToggleMusic(); mus.innerHTML = `Musik: ${on ? 'Nyala' : 'Mati'}`; }, 'secondary kecil');
    col.append(mus);
    s.append(col);
    const h = document.createElement('div'); h.className = 'hint';
    h.innerHTML = 'Pendekar dan makhluk cerita rakyat beradu ilmu di gelanggang kepulauan Nusa Candra.<br>Mainkan dalam posisi mendatar. Keyboard juga didukung.';
    s.append(h);
    this.el.append(s);
  }

  /** Pilih petarung (P1 lalu lawannya). Jalur Tantangan hanya memilih P1; lawannya diacak (core/tantangan.js). */
  charSelect({ mode, onConfirm, onBack, defaults }) {
    this.clear();
    const tantangan = mode === 'tantangan';
    let p1 = defaults?.p1 || 'raka', p2 = defaults?.p2 || 'sekar', diff = defaults?.diff in DIFFICULTY ? defaults.diff : 'sedang';
    let picking = 1;
    let tab = getChar(p1).jenis; // tab Pendekar / Makhluk
    let intip = null;            // makhluk terkunci yang kartunya diketuk: hanya keterangannya yang tampil
    const s = document.createElement('div'); s.className = 'screen csel';
    const head = document.createElement('div'); head.className = 'csel-head';
    const title = document.createElement('h2'); title.className = 'screen-title';
    const tabs = document.createElement('div'); tabs.className = 'seg tabs';
    for (const [k, label] of [['pendekar', 'Pendekar'], ['makhluk', 'Makhluk']]) {
      const b = document.createElement('button'); b.textContent = label; b.dataset.tab = k;
      b.addEventListener('click', (e) => { e.stopPropagation(); if (tab === k) return; tab = k; intip = null; this.audio.ui(); render(); });
      tabs.append(b);
    }
    head.append(title, tabs);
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
      title.textContent = picking === 1 ? (mode === 'watch' ? 'Pilih CPU 1' : 'Pilih Petarung') : `Pilih ${label1}`;
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
      const list = byJenis(tab);
      cards.style.setProperty('--n', Math.max(4, list.length)); // semua kartu tab ini dalam satu baris (layar mendatar)
      cards.dataset.tab = tab;
      cards.innerHTML = '';
      for (const c of list) {
        const P = PALETTES[c.paletteKey], kunci = terkunci(c.id); // makhluk terkunci sampai dikalahkan di Jalur Tantangan
        const satu = c.id === p1, dua = c.id === p2 && !tantangan;
        const d = document.createElement('div');
        d.className = `card ${c.locked || kunci ? 'locked' : ''} ${satu ? 'sel' : ''} ${dua ? 'sel2' : ''} ${c.id === intip ? 'intip' : ''}`;
        d.dataset.id = c.id;
        d.style.setProperty('--c1', hex(P.primary)); d.style.setProperty('--c2', hex(P.secondary));
        d.innerHTML = `${satu ? '<span class="tag">P1</span>' : ''}${dua ? '<span class="tag" style="left:auto;right:8px;background:#9fd8ff">' + (mode === 'vs' ? 'CPU' : 'P2') + '</span>' : ''}
          <div class="nm">${c.name}</div><div class="sc">${c.school}</div><div class="el">${c.element}<br>${c.weapon || 'Tanpa senjata'}</div>${c.locked ? '<span class="lock">Segera</span>' : kunci ? `<span class="lock atas">${GEMBOK}Terkunci</span>` : ''}`;
        if (!c.locked) d.addEventListener('click', () => {
          this.audio.ui();
          intip = kunci ? c.id : null;
          if (!kunci) { if (picking === 1) p1 = c.id; else p2 = c.id; }
          render();
        });
        cards.append(d);
      }
      const pilihan = getChar(picking === 1 ? p1 : p2), cur = intip ? getChar(intip) : pilihan;
      const mv = cur.moves;
      // Makhluk: teks info cerita rakyat (aturan budaya CLAUDE.md §8), lalu cara bertarungnya (terkunci: cara membukanya).
      info.innerHTML = `<b>${cur.name}</b> — ${cur.info ? `<span class="asal-info">${cur.info}</span><br>` : ''}${intip
        ? `<b class="ket">Terkunci:</b> kalahkan ${cur.name} di Jalur Tantangan untuk memakainya.<br>Pilihan sekarang: <b>${pilihan.name}</b>`
        : `${cur.blurb}<br>Jurus: <b>${mv.jurus.name}</b> · Jarak jauh: <b>${mv.ranged.name}</b> · Pamungkas: <b>${mv.ultimate.name}</b>`}${intip ? ''
        : tantangan ? `<br><span class="ket">Jalur Tantangan: ${DUEL.length} duel beruntun melawan pendekar dan makhluk acak, makin lama makin sulit.</span>`
          : list.some((c) => terkunci(c.id)) ? '<br><span class="ket">Makhluk yang terkunci terbuka setelah dikalahkan di Jalur Tantangan.</span>' : ''}`;
      seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === diff));
      seg.style.display = (picking === 2 && mode !== 'training') ? '' : 'none';
      row.innerHTML = '';
      row.append(this._btn('Kembali', () => { intip = null; if (picking === 2) { picking = 1; tab = getChar(p1).jenis; render(); } else onBack(); }, 'secondary'));
      // Makhluk tidak memakai senjata: layar Pilih Senjata dilewati.
      const tanpaSenjata = mode === 'watch' || getChar(p1).makhluk;
      row.append(this._btn(picking === 1 && !tantangan ? 'Lanjut' : !tanpaSenjata ? 'Pilih Senjata' : tantangan ? 'Lihat Jalur' : 'Pilih Arena', () => {
        if (picking === 1 && !tantangan) { picking = 2; tab = getChar(p2).jenis; intip = null; render(); } else onConfirm({ p1, p2, diff });
      }));
    };
    s.append(head, cards, info, seg, row);
    this.el.append(s);
    render();
  }

  /**
   * Layar Pilih Senjata (setelah pilih karakter): pratinjau 3D berputar, nama, asal, teks info, 3 bar statistik
   * (jangkauan, kecepatan, kekuatan), properti khusus, dan varian (luk keris). Senjata bawaan karakter diberi tanda.
   */
  weaponSelect({ char, selected, variant, lanjut = 'Pilih Arena', onConfirm, onBack }) {
    this.clear();
    let id = selected || defaultWeaponFor(char.id);
    let vid = variantOf(id, variant)?.id ?? null;
    const palette = PALETTES[char.paletteKey];
    const s = document.createElement('div'); s.className = 'screen wsel';
    s.innerHTML = `<h2 class="screen-title">Pilih Senjata — ${char.name}</h2>
      <div class="wsel-main">
        <div class="wsel-view"><canvas></canvas></div>
        <div class="wsel-info">
          <div class="wsel-head"><h3></h3><div class="seg wvar"></div></div>
          <div class="asal"></div>
          <div class="txt"></div>
          <div class="wbars"></div>
          <div class="wsel-khusus"></div>
        </div>
      </div>
      <div class="wcards"></div>`;
    const q = (sel) => s.querySelector(sel);
    const preview = new WeaponPreview(q('canvas'));
    window.__weaponPreview = preview.info;
    let raf = 0, last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      preview.frame((now - last) / 1000); last = now;
      window.__weaponPreview = preview.info;
    };
    raf = requestAnimationFrame(loop);
    this._cleanup.push(() => { cancelAnimationFrame(raf); preview.dispose(); window.__weaponPreview = null; });

    const bar = (label, st) => `<div class="wbar"><span>${label}</span><span class="track"><i style="width:${Math.round(st.isi * 100)}%"></i></span><output>${st.teks}</output></div>`;
    const render = (rebuild = true) => {
      const w = getWeapon(id);
      const st = weaponStats(id);
      const vs = variantsOf(id);
      q('h3').textContent = w.nama;
      q('.asal').textContent = `${WEAPON_CLASSES[w.kelas]?.nama || w.kelas} · ${w.asal}`;
      q('.txt').textContent = w.info;
      q('.wbars').innerHTML = bar('Jangkauan', st.jangkauan) + bar('Kecepatan', st.kecepatan) + bar('Kekuatan', st.kekuatan);
      const k = w.khusus;
      q('.wsel-khusus').innerHTML = `Kombo <b>${st.kombo}</b> serangan ringan${k ? ` · <b>${k.nama}</b>: ${k.teks}` : ''}`;
      const seg = q('.wvar');
      seg.innerHTML = '';
      seg.style.display = vs.length > 1 ? '' : 'none';
      for (const v of vs) {
        const b = document.createElement('button');
        b.textContent = v.nama; b.dataset.v = v.id;
        b.classList.toggle('on', v.id === vid);
        b.addEventListener('click', (e) => { e.stopPropagation(); this.audio.ui(); vid = v.id; render(); });
        seg.append(b);
      }
      const cards = q('.wcards');
      cards.innerHTML = '';
      for (const x of listWeapons()) {
        const d = document.createElement('div');
        d.className = `wcard ${x.id === id ? 'sel' : ''}`;
        d.dataset.id = x.id;
        d.innerHTML = `${x.id === defaultWeaponFor(char.id) ? '<span class="tag">Bawaan</span>' : ''}<div class="nm">${x.nama}</div><div class="kl">${WEAPON_CLASSES[x.kelas]?.nama || x.kelas}</div>`;
        d.addEventListener('click', (e) => {
          e.stopPropagation(); this.audio.ui();
          if (x.id === id) return;
          id = x.id; vid = variantsOf(id)[0]?.id ?? null; render();
        });
        cards.append(d);
      }
      if (rebuild) preview.show(w, { palette, variant: vid });
    };
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Kembali', onBack, 'secondary'), this._btn(lanjut, () => onConfirm({ id, variant: vid })));
    s.append(row);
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

  /**
   * Layar Jalur Tantangan: lima duel berderet (sudah menang, berikutnya, menunggu) dengan tingkatnya. Setelah sebuah duel:
   * hasilnya, makhluk yang baru terbuka, dan duel berikutnya (kalah: duel yang sama diulang).
   */
  jalur({ jalur, hasil, onMulai, onBaru, onTitle }) {
    this.clear();
    const { duel, lawan } = jalur, aku = getChar(jalur.id), nama = (id) => getChar(id).name;
    const maju = kemajuan(), tamat = duel >= DUEL.length, usai = hasil?.menang ? duel - 1 : duel; // usai = duel yang barusan
    const judul = tamat ? 'Jalur Tantangan Selesai!' : !hasil ? 'Jalur Tantangan' : hasil.menang ? 'Menang!' : 'Kalah';
    const skor = hasil && `${Math.max(...hasil.skor)} – ${Math.min(...hasil.skor)}`;
    const teks = tamat ? `<b>${aku.name}</b> mengalahkan kelima lawannya`
      : !hasil ? `<b>${aku.name}</b>${aku.makhluk ? '' : ` · ${weaponLabel(jalur.s || defaultWeaponFor(aku.id), jalur.k)}`} · duel ${duel + 1} dari ${DUEL.length}`
        : hasil.menang ? `<b>${aku.name}</b> mengalahkan <b>${nama(lawan[usai].id)}</b> ${skor} · berikutnya duel ${duel + 1} dari ${DUEL.length}`
          : `<b>${nama(lawan[usai].id)}</b> menang ${skor} · duel ${duel + 1} bisa langsung diulang`;
    const s = document.createElement('div'); s.className = 'screen jalur';
    s.innerHTML = `<h2 class="screen-title">${judul}</h2><div class="jteks">${teks}</div>
      ${hasil?.baru ? `<div class="jbaru">Makhluk terbuka: <b>${nama(hasil.baru)}</b> sekarang bisa dipakai lewat tab Makhluk</div>` : ''}
      <div class="cards jcards"></div>
      <div class="hint">Makhluk terbuka: ${maju.terbuka.length} dari ${maju.makhluk}${maju.tamat ? ` · Jalur selesai: ${maju.tamat}×` : ''} · ${maju.tersimpan ? 'Kemajuan tersimpan di perangkat ini' : 'Peramban menolak penyimpanan: kemajuan hilang saat halaman ditutup'}</div>`;
    const cards = s.querySelector('.jcards');
    cards.style.setProperty('--n', DUEL.length);
    DUEL.forEach((D, i) => {
      const c = getChar(lawan[i].id), P = PALETTES[c.paletteKey], d = document.createElement('div');
      const st = i < duel ? 'menang' : i === duel ? 'kini' : 'nanti';
      d.className = `card jcard ${st}`;
      d.dataset.id = c.id; d.dataset.duel = i + 1;
      d.style.setProperty('--c1', hex(P.primary)); d.style.setProperty('--c2', hex(P.secondary));
      d.innerHTML = `<span class="tag">Duel ${i + 1}${st === 'menang' ? ' · Menang' : ''}</span>
        <div class="nm">${c.name}</div><div class="sc">${D.peran}</div>
        <div class="el">${!c.makhluk ? weaponLabel(lawan[i].s || defaultWeaponFor(c.id), lawan[i].k) : terkunci(c.id) ? `${GEMBOK}Kalahkan untuk membukanya` : 'Makhluk · sudah terbuka'}</div>
        <div class="tingkat" title="Tingkat ${i + 1} dari ${DUEL.length}">${DUEL.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>`;
      cards.append(d);
    });
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Judul', onTitle, 'secondary'), this._btn('Jalur Baru', onBaru, tamat ? '' : 'secondary'));
    if (!tamat) row.append(this._btn(`${hasil && !hasil.menang ? 'Ulangi' : 'Mulai'} Duel ${duel + 1}`, onMulai));
    s.append(row);
    this.el.append(s);
  }

  result({ title, sub, onRematch, onSelect, onTitle }) {
    this.clear();
    const s = document.createElement('div'); s.className = 'screen';
    s.innerHTML = `<div class="title-logo"><h1>${title}</h1><p>${sub}</p></div>`;
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Ulangi', onRematch), this._btn('Pilih Petarung', onSelect, 'secondary'), this._btn('Judul', onTitle, 'secondary'));
    s.append(row);
    this.el.append(s);
  }

  pause({ judul, onResume, onRestart, onQuit }) {
    this.clear();
    const s = document.createElement('div'); s.className = 'screen';
    s.innerHTML = `<h2 class="screen-title">${judul}</h2>${CONTROLS_HTML}`;
    const row = document.createElement('div'); row.className = 'menu-row';
    row.append(this._btn('Lanjut', onResume), this._btn('Ulangi', onRestart, 'secondary'), this._btn('Keluar', onQuit, 'secondary'));
    s.append(row);
    this.el.append(s);
  }
}

// Mode Jalur Tantangan: susunan lawan, kemajuan, dan kunci makhluk (CLAUDE.md §8). Urutan & tingkat duel ada di
// src/combat/data/tantangan.json; layarnya di src/ui/screens.js, alurnya di src/core/game.js.
// Kemajuan disimpan di perangkat (localStorage, kunci "gp.tantangan"). Bila penyimpanan diblokir atau isinya rusak,
// mode ini tetap jalan dan kemajuan hanya berlaku selama halaman terbuka.
import susunan from '../combat/data/tantangan.json';
import { byJenis, getChar, playable } from '../characters/roster.js';
import { isWeapon, randomWeapon, randomVariant, variantOf } from '../combat/weapons.js';

export const DUEL = susunan.duel;
const KUNCI = 'gp.tantangan';
// ?buka=semua: semua makhluk terbuka untuk uji. Tidak menulis apa pun ke kemajuan yang tersimpan.
const bukaSemua = new URLSearchParams(location.search).get('buka') === 'semua';

const petarung = (id) => playable().find((c) => c.id === id) || null;
const makhluk = (id) => !!petarung(id)?.makhluk;

/** Entri lawan/petarung dari simpanan: senjata yang tidak dikenal diganti senjata bawaan (null). */
const bersihkan = (x) => (makhluk(x.id) || !isWeapon(x.s) ? { id: x.id, s: null, k: null } : { id: x.id, s: x.s, k: variantOf(x.s, x.k)?.id ?? null });

/** Jalur dari simpanan, atau null bila isinya tidak sah (mis. karakter atau susunan duel sudah berubah). */
function jalurSah(j) {
  if (!j || !petarung(j.id) || !Array.isArray(j.lawan) || j.lawan.length !== DUEL.length) return null;
  if (!Number.isInteger(j.duel) || j.duel < 0 || j.duel >= DUEL.length) return null;
  if (!j.lawan.every((l, i) => l && petarung(l.id)?.jenis === DUEL[i].jenis)) return null;
  return { ...bersihkan(j), lawan: j.lawan.map(bersihkan), duel: j.duel };
}

function muat() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KUNCI) || 'null'); } catch { /* diblokir atau rusak: mulai dari awal */ }
  return {
    v: 1,
    terbuka: Array.isArray(d?.terbuka) ? [...new Set(d.terbuka.filter(makhluk))] : [],
    tamat: Number.isInteger(d?.tamat) && d.tamat > 0 ? d.tamat : 0,
    jalur: jalurSah(d?.jalur),
  };
}

let tersimpan = true;
function simpan() {
  try { localStorage.setItem(KUNCI, JSON.stringify(data)); tersimpan = true; } catch { tersimpan = false; }
}

const data = muat();

/** Makhluk terkunci di tab Makhluk sampai dikalahkan di Jalur Tantangan. */
export const terkunci = (id) => makhluk(id) && !bukaSemua && !data.terbuka.includes(id);

/** Ringkasan untuk layar: makhluk terbuka, jumlah jalur yang ditamatkan, dan apakah kemajuan bisa disimpan. */
export const kemajuan = () => ({ terbuka: [...data.terbuka], makhluk: byJenis('makhluk').filter((c) => !c.locked).length, tamat: data.tamat, tersimpan });

/** Jalur yang sedang berjalan: { id, s, k, lawan: [{ id, s, k }], duel } (duel = indeks duel berikutnya), atau null. */
export const jalurAktif = () => (data.jalur && !terkunci(data.jalur.id) ? data.jalur : null);

function kocok(daftar, rnd) {
  const a = [...daftar];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Lawan acak untuk tiap duel: tidak ada yang berulang dan bukan petarung pemain. Makhluk yang belum terbuka didahulukan,
 * jadi semua makhluk bisa dibuka tanpa bergantung pada untung-untungan; yang nyawanya terbesar menjadi bos.
 */
export function susunLawan(id, rnd = Math.random) {
  const butuh = (jenis) => DUEL.filter((d) => d.jenis === jenis).length;
  const calon = (jenis) => kocok(playable().filter((c) => c.jenis === jenis && c.id !== id), rnd);
  const antre = {
    pendekar: calon('pendekar').slice(0, butuh('pendekar')),
    makhluk: calon('makhluk').sort((a, b) => data.terbuka.includes(a.id) - data.terbuka.includes(b.id)).slice(0, butuh('makhluk')).sort((a, b) => a.stats.hp - b.stats.hp),
  };
  return DUEL.map(({ jenis }) => {
    const c = antre[jenis].shift();
    const s = c.makhluk ? null : randomWeapon(rnd); // CPU memilih senjata acak, seperti mode Lawan CPU
    return { id: c.id, s, k: s ? randomVariant(s, rnd) : null };
  });
}

/** Jalur baru untuk petarung pilihan pemain (menggantikan jalur yang sedang berjalan). */
export function mulaiJalur({ id, s = null, k = null }) {
  data.jalur = { ...bersihkan({ id, s, k }), lawan: susunLawan(id), duel: 0 };
  simpan();
  return data.jalur;
}

/**
 * Duel ke-`duel` dimenangkan. Hasil: { lawan, baru: makhluk yang baru terbuka (id) atau null, tamat: jalur selesai }.
 * Jalur yang selesai dikosongkan; makhluk yang sudah terbuka tetap terbuka.
 */
export function menangDuel(duel) {
  const j = data.jalur;
  if (!j || j.duel !== duel) return null;
  const { id } = j.lawan[duel], baru = makhluk(id) && !data.terbuka.includes(id) ? id : null;
  if (baru) data.terbuka.push(id);
  j.duel++;
  const tamat = j.duel >= DUEL.length;
  if (tamat) { data.tamat++; data.jalur = null; }
  simpan();
  return { jalur: j, lawan: id, baru, tamat };
}

/** Pilihan awal di layar pilih petarung: makhluk yang masih terkunci diganti pendekar cadangan. */
export const pilihanSah = (id, cadangan) => (id && petarung(id) && !terkunci(id) ? getChar(id).id : cadangan);

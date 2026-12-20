// Daftar petarung. Struktur siap untuk 4 karakter; dua terakhir menyusul di tahap berikutnya.
import raka from './raka.js';
import sekar from './sekar.js';

export const ROSTER = [
  raka,
  sekar,
  { id: 'bara', name: 'Bara Geni', school: 'Perguruan Tungku Merah', element: 'Ilmu Api', weapon: 'Rantai Berbandul', paletteKey: 'bara', locked: true, blurb: 'Segera hadir.' },
  { id: 'kabut', name: 'Nyi Kabut', school: 'Perguruan Lembah Sunyi', element: 'Ilmu Kabut', weapon: 'Selendang Besi', paletteKey: 'kabut', locked: true, blurb: 'Segera hadir.' },
];

export const getChar = (id) => ROSTER.find((c) => c.id === id && !c.locked) || raka;
export const playable = () => ROSTER.filter((c) => !c.locked);

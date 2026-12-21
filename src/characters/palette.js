// Palet karakter dibaca dari src/combat/data/characters.json → palet (HARUS sama dengan tabel di CLAUDE.md §2).
// Slot data (bahasa Indonesia) dipetakan ke kunci kode: utama→primary, kedua→secondary, aksen→accent, kulit→skin,
// rambut→hair, senjata→weapon, ilmu→glow.
import data from '../combat/data/characters.json';

const SLOT = { utama: 'primary', kedua: 'secondary', aksen: 'accent', kulit: 'skin', rambut: 'hair', senjata: 'weapon', ilmu: 'glow' };
/** Nama slot palet (data) → kunci palet kode; kunci kode dibiarkan. */
export const slotKey = (s) => SLOT[s] || s;
const hexNum = (s) => parseInt(String(s).replace('#', ''), 16);

export const PALETTES = Object.fromEntries(data.karakter.map((c) => [
  c.id, Object.fromEntries(Object.entries(c.palet).map(([k, v]) => [slotKey(k), hexNum(v)])),
]));

/** Warna dari slot palet ("utama", "kulit", …) atau heks "#rrggbb". */
export function paletteColor(P, slot, fallback = 'accent') {
  if (typeof slot === 'string' && slot.startsWith('#')) return hexNum(slot);
  return P[slotKey(slot)] ?? P[slotKey(fallback)] ?? 0x888888;
}

/** Varian palet pemain 2 untuk pertandingan cermin (CLAUDE.md §2). */
export function mirrorPalette(p) {
  const dark = (c) => {
    const r = ((c >> 16) & 255) * 0.75, g = ((c >> 8) & 255) * 0.75, b = (c & 255) * 0.75;
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  };
  return { ...p, primary: dark(p.primary), secondary: dark(p.secondary) };
}

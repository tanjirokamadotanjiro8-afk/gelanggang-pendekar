// Uji gaya: 3 varian tampilan yang dapat diganti lewat tombol di layar.
// Nilai harus tetap dalam batas CLAUDE.md §3–§4.
import { setToonLevels, outlineUniforms } from '../fx/toon.js';

export const STYLE_VARIANTS = [
  {
    id: 'A', name: 'A Klasik',
    outline: 0.022, toon: [0.42, 0.72, 1.0],
    sky: { top: 0x3b2a6b, mid: 0xe8794a, horizon: 0xffc27a, bottom: 0x4a2f3a, sun: 0xfff0c0 },
    fog: 0xd98a63, hemiSky: 0xffb98a, hemiGround: 0x3b2a3a, sunColor: 0xffd2a0,
  },
  {
    id: 'B', name: 'B Tebal',
    outline: 0.036, toon: [0.30, 0.66, 1.0],
    sky: { top: 0x24104a, mid: 0xc2407a, horizon: 0xff8a5c, bottom: 0x2e1830, sun: 0xffe0a0 },
    fog: 0xa8506a, hemiSky: 0xff9fb0, hemiGround: 0x2a1830, sunColor: 0xffc090,
  },
  {
    id: 'C', name: 'C Halus',
    outline: 0.012, toon: [0.55, 0.80, 1.0],
    sky: { top: 0x2a5a7a, mid: 0x9ac0b0, horizon: 0xffd88a, bottom: 0x3a4038, sun: 0xffffe0 },
    fog: 0xc8b890, hemiSky: 0xfff0c0, hemiGround: 0x384030, sunColor: 0xffe6b8,
  },
];

const KEY = 'gp.style';
let current = 0;
const listeners = new Set();

export function initStyle() {
  const saved = localStorage.getItem(KEY);
  const idx = STYLE_VARIANTS.findIndex((v) => v.id === saved);
  current = idx >= 0 ? idx : 0;
  apply();
}
export function getStyle() { return STYLE_VARIANTS[current]; }
export function cycleStyle() { current = (current + 1) % STYLE_VARIANTS.length; localStorage.setItem(KEY, getStyle().id); apply(); return getStyle(); }
export function onStyleChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function apply() {
  const s = getStyle();
  setToonLevels(s.toon);
  outlineUniforms.uThick.value = s.outline;
  for (const fn of listeners) fn(s);
}

// Pengatur gaya visual. Semua NILAI ada di src/config/gaya.json; file ini hanya menerapkannya.
// Pilih gaya lewat tombol "Gaya 1/2/3" di pojok layar, tombol V, atau parameter URL ?gaya=1|2|3.
import config from '../config/gaya.json';
import { setToonLevels, outlineUniforms, styleUniforms } from '../fx/toon.js';

const KEY = 'gp.gaya';
const IDS = Object.keys(config.styles);
let current = String(config.default);
const listeners = new Set();

export const styleSelectorEnabled = () => config.selectorEnabled !== false && IDS.length > 1;

export function initStyle() {
  let id = String(config.default);
  if (styleSelectorEnabled()) {
    const fromUrl = new URLSearchParams(location.search).get('gaya');
    const saved = localStorage.getItem(KEY);
    if (fromUrl && config.styles[fromUrl]) { id = fromUrl; localStorage.setItem(KEY, id); }
    else if (saved && config.styles[saved]) id = saved;
  }
  current = id;
  apply();
}

/** Gaya aktif: { id, name, outline, toon, saturation, light, ambient, rim, sky, fog, ... } */
export function getStyle() { return { id: current, ...config.styles[current] }; }

export function setStyle(id) {
  if (!config.styles[id]) return getStyle();
  current = String(id);
  localStorage.setItem(KEY, current);
  apply();
  return getStyle();
}

export function cycleStyle() { return setStyle(IDS[(IDS.indexOf(current) + 1) % IDS.length]); }
export function onStyleChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function apply() {
  const s = getStyle();
  setToonLevels(s.toon);
  outlineUniforms.uThick.value = s.outline;
  outlineUniforms.uOutlineColor.value.set(s.outlineColor);
  styleUniforms.uRimColor.value.set(s.rim.color);
  styleUniforms.uRimStrength.value = s.rim.strength;
  styleUniforms.uRimWidth.value = s.rim.width;
  styleUniforms.uSaturation.value = s.saturation;
  for (const fn of listeners) fn(s);
}

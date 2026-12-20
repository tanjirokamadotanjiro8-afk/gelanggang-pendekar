// Nilai rasa pukulan yang sedang dipakai. Bawaan dibaca dari data/rasa-pukulan.json;
// Panel Setel dapat mengubah sebagian nilai secara langsung (tersimpan di perangkat ini saja).
import defaults from './data/rasa-pukulan.json';

/** Penggeser di Panel Setel. path = lokasi nilai di rasa-pukulan.json. */
export const FEEL_SLIDERS = [
  { path: 'hitstopMs.ringan', label: 'Hit-stop ringan', min: 0, max: 150, step: 5, unit: 'ms' },
  { path: 'hitstopMs.berat', label: 'Hit-stop berat', min: 0, max: 200, step: 5, unit: 'ms' },
  { path: 'hitstopMs.pamungkas', label: 'Hit-stop pamungkas', min: 0, max: 300, step: 10, unit: 'ms' },
  { path: 'getaran.kekuatan', label: 'Kekuatan getaran', min: 0, max: 2, step: 0.05, unit: '×' },
  { path: 'kecepatanSerangan', label: 'Kecepatan serangan', min: 0.6, max: 1.6, step: 0.05, unit: '×' },
  { path: 'bufferFrame', label: 'Buffer input', min: 0, max: 12, step: 1, unit: 'frame' },
];

const KEY = 'gp.setel';
const clone = (o) => JSON.parse(JSON.stringify(o));

/** Objek nilai hidup — dibaca langsung oleh kode pertarungan, kamera, efek. */
export const feel = clone(defaults);

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const set = (obj, path, v) => {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = v;
};

// Tanda tangan nilai bawaan: bila file data berubah, nilai lama di perangkat diabaikan.
const signature = JSON.stringify(FEEL_SLIDERS.map((s) => get(defaults, s.path)));
const listeners = new Set();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved || saved.base !== signature) return;
    for (const s of FEEL_SLIDERS) {
      const v = saved.values?.[s.path];
      if (typeof v === 'number' && v >= s.min && v <= s.max) set(feel, s.path, v);
    }
  } catch { /* abaikan nilai rusak */ }
}
function save() {
  const values = {};
  for (const s of FEEL_SLIDERS) values[s.path] = get(feel, s.path);
  localStorage.setItem(KEY, JSON.stringify({ base: signature, values }));
}
load();

export const getFeel = (path) => get(feel, path);
export const getDefault = (path) => get(defaults, path);

export function setFeel(path, value) {
  set(feel, path, value);
  save();
  for (const fn of listeners) fn(path, value);
}

export function resetFeel() {
  for (const s of FEEL_SLIDERS) set(feel, s.path, get(defaults, s.path));
  localStorage.removeItem(KEY);
  for (const fn of listeners) fn(null);
}

export function isDefault() { return FEEL_SLIDERS.every((s) => get(feel, s.path) === get(defaults, s.path)); }

export function onFeelChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const fmt = (s, v) => (s.unit === '×' ? `${v.toFixed(2)}×` : `${v} ${s.unit}`);
export const formatValue = (s, v = get(feel, s.path)) => fmt(s, v);

/** Teks untuk tombol "Salin Nilai": mudah dibaca + JSON yang bisa langsung ditulis ke rasa-pukulan.json. */
export function feelText() {
  const json = {};
  for (const s of FEEL_SLIDERS) set2(json, s.path, get(feel, s.path));
  const lines = FEEL_SLIDERS.map((s) => `- ${s.label}: ${fmt(s, get(feel, s.path))}${get(feel, s.path) === get(defaults, s.path) ? '' : ` (bawaan ${fmt(s, get(defaults, s.path))})`}`);
  return ['Nilai Panel Setel — Gelanggang Pendekar (rasa pukulan)', ...lines, `JSON rasa-pukulan: ${JSON.stringify(json)}`].join('\n');
}
function set2(obj, path, v) {
  const keys = path.split('.');
  const last = keys.pop();
  let o = obj;
  for (const k of keys) o = o[k] ||= {};
  o[last] = v;
}

/** Frame fase serangan setelah pengali kecepatan serangan (rasa pukulan) dan kecepatan senjata (weapons.json). */
export function phaseFrames(m) {
  const s = (feel.kecepatanSerangan || 1) * (m.kecepatan || 1);
  const st = Math.max(1, Math.round(m.startup / s));
  const ac = Math.max(1, Math.round(m.active / s));
  const rc = Math.max(1, Math.round(m.recovery / s));
  return { st, ac, rc, total: st + ac + rc, speed: s };
}

/** Kelas → kekuatan (dipakai efek & audio). */
export const STRENGTH_OF = { ringan: 'light', berat: 'heavy', pamungkas: 'ultimate', pamungkasBeruntun: 'heavy' };
/** Reaksi data (bahasa Indonesia) → keadaan petarung. */
export const STATE_OF_REACTION = { terhuyung: 'stagger', terpental: 'knockback', terlempar: 'launch' };
export const reactionFor = (kelas) => STATE_OF_REACTION[feel.reaksi[kelas] || 'terhuyung'];

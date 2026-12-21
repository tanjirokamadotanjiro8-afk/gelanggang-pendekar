// Sistem senjata Nusantara. Semua nilai dibaca dari data/weapons.json (CLAUDE.md §7):
// - serangan ringan & berat efektif per senjata (data kelas × pengali senjata),
// - statistik untuk layar Pilih Senjata (jangkauan, kecepatan, kekuatan),
// - nilai sementara dari Panel Setel (tersimpan di perangkat ini saja) + teks "Salin Nilai".
// Jurus, jarak jauh, dan Pamungkas tidak diatur di sini: tetap milik karakter.
import data from './data/weapons.json';
import chars from './data/characters.json';

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const set = (obj, path, v) => {
  const keys = path.split('.');
  const last = keys.pop();
  let o = obj;
  for (const k of keys) o = o[k] ||= {};
  o[last] = v;
};

/** Urutan senjata di layar & Panel Setel. */
export const WEAPON_IDS = data.senjata.map((w) => w.id);
export const WEAPON_CLASSES = data.kelas;
export const BAR = data.bar;
const DEFAULTS = Object.fromEntries(data.senjata.map((w) => [w.id, w]));
/** Nilai hidup (bawaan + perubahan Panel Setel). */
const live = Object.fromEntries(data.senjata.map((w) => [w.id, clone(w)]));

export const getWeapon = (id) => live[id] || live[WEAPON_IDS[0]];
export const getDefaultWeapon = (id) => DEFAULTS[id] || DEFAULTS[WEAPON_IDS[0]];
export const listWeapons = () => WEAPON_IDS.map((id) => live[id]);
export const isWeapon = (id) => !!live[id];

/** Senjata bawaan karakter (characters.json → senjataBawaan); makhluk tidak memakai senjata (null). */
export function defaultWeaponFor(charId) {
  const c = chars.karakter.find((x) => x.id === charId), id = c?.senjataBawaan;
  if (c?.jenis === 'makhluk') return null;
  return id && live[id] ? id : WEAPON_IDS[0];
}

const alami = new Map();
/**
 * Pengganti data senjata untuk makhluk (serangan bawaan tubuh, bukan senjata): tanpa id, nama, model, dan properti
 * khusus — hanya kelas pose/klip, bunyi, dan warna jejak yang dibaca kode bersama. Pendekar: null.
 */
export function naturalWeapon(def) {
  if (!def?.alami) return null;
  let w = alami.get(def.id);
  if (!w) {
    alami.set(def.id, w = {
      id: null, nama: '', kelas: def.alami.kelas, bunyi: def.alami.bunyi, warnaJejak: 'ilmu',
      jangkauan: 0, kecepatan: 1, kerusakan: 1, khusus: null, model: null,
    });
  }
  return w;
}

/** Data senjata yang dipakai rig/petarung: makhluk → serangan bawaan; selain itu senjata `w` atau senjata bawaan. */
export const weaponOf = (def, w = null) => naturalWeapon(def) || w || getWeapon(defaultWeaponFor(def.id));

export function randomWeapon(rnd = Math.random) {
  return WEAPON_IDS[Math.min(WEAPON_IDS.length - 1, Math.floor(rnd() * WEAPON_IDS.length))];
}

export const variantsOf = (id) => getWeapon(id).model.varian || [];
export function variantOf(id, variantId) {
  const v = variantsOf(id);
  return v.find((x) => x.id === variantId) || v[0] || null;
}
export function randomVariant(id, rnd = Math.random) {
  const v = variantsOf(id);
  return v.length ? v[Math.min(v.length - 1, Math.floor(rnd() * v.length))].id : null;
}

/** Nama tampilan: "Keris Luk 7", "Golok". */
export function weaponLabel(id, variantId) {
  if (!id) return ''; // makhluk: tanpa senjata
  const w = getWeapon(id), v = variantOf(id, variantId);
  return v && v.luk ? `${w.nama} ${v.nama}` : w.nama;
}

/** Ukuran busur dari parameter model (jari-jari & sudut lengkung), diskalakan menurut jangkauan. */
export function bowGeometry(w) {
  const r = w.model.jari, A = w.model.sudut;
  const sy = r - r * Math.cos(A / 2), sz = r * Math.sin(A / 2);
  const s = w.jangkauan / Math.hypot(sy, sz);
  return { r, A, sy, sz, s, baseZ: 0.05 };
}

/** Panjang bilah (m) = panjang kapsul hitbox: dari pangkal bilah sampai ujung senjata. */
export function bladeLength(w) {
  if (w.model.bentuk === 'busur') {
    const b = bowGeometry(w);
    return b.s * Math.hypot(b.sy, b.sz - b.baseZ);
  }
  return Math.max(0.05, w.jangkauan - (w.model.pangkal ?? 0));
}

/**
 * Serangan ringan & berat efektif senjata: frame dari kelas (dibagi `kecepatan` di phaseFrames),
 * kerusakan dikali `kerusakan`, panjang kapsul hitbox = panjang bilah, properti khusus ditempel ke serangan yang disebut:
 * seranganBalik / jatuhkan / pecahTangkis / sisiBelakang / balasTepis / tarik / lemahDekat dibaca sistem pertarungan;
 * tebasanLebar melebarkan jari-jari kapsul hitbox (dan jejak) dengan pengali `lebar`; putaran mengganti hitbox dengan bola
 * di sekitar badan (rig memutar badan 360° selama fase aktif); lentur (Selendang Besi) = bagian kerusakan yang tetap masuk
 * walau ditangkis (pengganti chipScale).
 * Serangan proyektil (type: projectile, mis. anak sumpit): data kena (kerusakan, reaksi, Tenaga, bunyi) disalin ke
 * `projectile`, ditambah warna anak sumpit dari model; anakSumpit menempelkan `perlambat` & `lemahDekat` ke proyektil.
 */
export function weaponMoves(id) {
  const w = getWeapon(id);
  const cls = data.kelas[w.kelas];
  const L = bladeLength(w);
  const k = w.khusus;
  const out = {};
  for (const [mid, base] of Object.entries(cls.serangan)) {
    const m = clone(base);
    m.damage = Math.max(1, Math.round(base.damage * w.kerusakan));
    m.kecepatan = w.kecepatan;
    m.senjata = w.id;
    m.bunyi = w.bunyi;
    if (!m.tendang && m.hitbox) m.hitbox.panjang = L;
    if (m.type === 'projectile') {
      const C = w.model.warna || {};
      m.projectile = {
        ...m.projectile, kelas: m.kelas, damage: m.damage, hitstun: m.hitstun, blockstun: m.blockstun, push: m.push,
        meterGain: m.meterGain, bunyi: w.bunyi, senjata: w.id, warna: { anak: C.anak, gabus: C.gabus, jejak: w.warnaJejak },
      };
    }
    if (k && (k.serangan || []).includes(mid)) {
      if (k.jenis === 'seranganBalik') m.seranganBalik = k.bonus;
      else if (k.jenis === 'jatuhkan') m.jatuhkan = { naik: k.naik };
      else if (k.jenis === 'pecahTangkis') m.pecahTangkis = k.frame;
      else if (k.jenis === 'tebasanLebar') { m.lebar = k.lebar; m.hitbox.radius = Math.round(base.hitbox.radius * k.lebar * 1000) / 1000; }
      else if (k.jenis === 'sisiBelakang') m.sisiBelakang = { bonus: k.bonus, sudut: k.sudut };
      else if (k.jenis === 'balasTepis') m.balasTepis = { bonus: k.bonus, jendela: k.jendela };
      else if (k.jenis === 'tarik') m.tarik = { jarak: k.jarak };
      else if (k.jenis === 'lemahDekat') m.lemahDekat = { jarak: k.jarak, kali: k.kali };
      else if (k.jenis === 'putaran') {
        // Ayunan Putar (Rantai Berbandul): senjata diputar di sekeliling badan — hitbox bola di sekitar badan
        // (jari-jari = jangkauan × jari), kena dari segala arah; tidak dikalibrasi dari tulang.
        m.putaran = true;
        m.hitbox = { offset: [0, base.hitbox.offset[1], 0], radius: Math.round(w.jangkauan * k.jari * 1000) / 1000 };
      }
      else if (k.jenis === 'lentur') m.lentur = k.chip; // Selendang Besi: melilit tangkisan, sebagian kerusakan tetap masuk
      else if (k.jenis === 'anakSumpit') {
        const h = m.type === 'projectile' ? m.projectile : m;
        if (m.type === 'projectile') h.perlambat = { kali: k.lambat, frame: k.frame };
        h.lemahDekat = { jarak: k.jarak, kali: k.kali };
      }
    }
    out[mid] = m;
  }
  return out;
}

/** Serangan milik karakter (tidak bergantung senjata). */
export const CHARACTER_MOVES = ['jurus', 'ranged', 'ultimate'];

/** Serangan bawaan makhluk (characters.json → serangan): dipakai apa adanya, tanpa pengali senjata. */
function naturalMoves(def) {
  const out = clone(def.alami.serangan);
  for (const m of Object.values(out)) { m.kecepatan = 1; m.senjata = null; m.bunyi ??= def.alami.bunyi; }
  return out;
}

/**
 * Serangan efektif petarung: ringan & berat dari senjata — atau serangan bawaan makhluk — (kecepatan dikali tempo
 * serangan karakter, characters.json → statistik.tempo), jurus/jarak jauh/Pamungkas dari data karakter.
 */
export function movesFor(def, weaponId) {
  const own = def.moves || {}, out = def.alami ? naturalMoves(def) : weaponMoves(weaponId);
  const tempo = def.stats?.tempo ?? 1;
  if (tempo !== 1) for (const m of Object.values(out)) m.kecepatan = Math.round(m.kecepatan * tempo * 1000) / 1000;
  for (const id of CHARACTER_MOVES) if (own[id]) out[id] = own[id];
  return out;
}

/** Id serangan rantai ringan senjata (light1..lightN), berurutan. */
export const lightIds = (moves) => Object.keys(moves).filter((k) => /^light\d+$/.test(k)).sort();

const fmtNum = (v, d) => v.toFixed(d).replace('.', ',');

/** 3 bar statistik layar Pilih Senjata: isi 0–1 menurut rentang `bar` di weapons.json. */
export function weaponStats(id) {
  const w = getWeapon(id), moves = weaponMoves(id);
  const lights = lightIds(moves);
  const fr = (n) => Math.max(1, Math.round(n / w.kecepatan));
  const total = (m) => fr(m.startup) + fr(m.active) + fr(m.recovery);
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const perSec = 60 / avg(lights.map((k) => total(moves[k])));
  const power = avg([...lights, 'heavy'].map((k) => moves[k].damage));
  // Rentang bar [min, maks] atau [min, maks, "log"] (skala logaritmik: senjata pendek tetap terbedakan).
  const norm = (v, [a, b, skala]) => clamp01(skala === 'log' ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a));
  const J = w.jangkauan;
  return {
    jangkauan: { nilai: J, isi: norm(J, BAR.jangkauan), teks: J >= 1 ? `${fmtNum(J, 2)} m` : `${Math.round(J * 100)} cm` },
    kecepatan: { nilai: perSec, isi: norm(perSec, BAR.kecepatan), teks: `${fmtNum(perSec, 1)}/dtk` },
    kekuatan: { nilai: power, isi: norm(power, BAR.kekuatan), teks: `${Math.round(power)}` },
    kombo: lights.length,
  };
}

// ---------------------------------------------------------------------------
// Panel Setel: nilai senjata sementara (per perangkat). Bawaan tetap di weapons.json.

/** Penggeser senjata. key = lokasi nilai pada entri senjata di weapons.json. */
export function weaponSliders(id) {
  const b = getDefaultWeapon(id);
  const r2 = (x) => Math.round(x * 100) / 100;
  const list = [
    { key: 'kecepatan', label: 'Kecepatan', min: 0.6, max: 1.6, step: 0.05, unit: '×' },
    { key: 'kerusakan', label: 'Kerusakan', min: 0.5, max: 1.8, step: 0.05, unit: '×' },
    { key: 'jangkauan', label: 'Jangkauan', min: r2(b.jangkauan * 0.6), max: r2(b.jangkauan * 1.4), step: 0.01, unit: 'm' },
  ];
  const k = b.khusus;
  if (k?.jenis === 'seranganBalik') list.push({ key: 'khusus.bonus', label: 'Bonus serang balik', min: 0, max: 1, step: 0.05, unit: '%' });
  if (k?.jenis === 'jatuhkan') list.push({ key: 'khusus.naik', label: 'Tinggi kaitan', min: 2, max: 7, step: 0.5, unit: 'm/s' });
  if (k?.jenis === 'pecahTangkis') list.push({ key: 'khusus.frame', label: 'Lama pecah tangkis', min: 20, max: 80, step: 2, unit: 'frame' });
  if (k?.jenis === 'tebasanLebar') list.push({ key: 'khusus.lebar', label: 'Lebar tebasan', min: 1, max: 2, step: 0.05, unit: '×' });
  if (k?.jenis === 'sisiBelakang') {
    list.push({ key: 'khusus.bonus', label: 'Bonus serang sisi', min: 0, max: 1.5, step: 0.05, unit: '%' });
    list.push({ key: 'khusus.sudut', label: 'Sudut serang sisi', min: 30, max: 120, step: 5, unit: '°' });
  }
  if (k?.jenis === 'balasTepis') {
    list.push({ key: 'khusus.bonus', label: 'Bonus balas tepis', min: 0, max: 2, step: 0.1, unit: '%' });
    list.push({ key: 'khusus.jendela', label: 'Waktu balas tepis', min: 15, max: 90, step: 5, unit: 'frame' });
  }
  if (k?.jenis === 'tarik') list.push({ key: 'khusus.jarak', label: 'Jarak akhir tarikan', min: 0.9, max: 1.6, step: 0.05, unit: 'm' });
  if (k?.jenis === 'putaran') list.push({ key: 'khusus.jari', label: 'Jari-jari putaran', min: 0.8, max: 1.6, step: 0.05, unit: '×' });
  if (k?.jenis === 'lentur') list.push({ key: 'khusus.chip', label: 'Tembus tangkisan', min: 0.1, max: 0.6, step: 0.05, unit: '%' });
  if (k?.jenis === 'anakSumpit') {
    list.push({ key: 'khusus.lambat', label: 'Laju saat lambat', min: 0.3, max: 0.9, step: 0.05, unit: '%' });
    list.push({ key: 'khusus.frame', label: 'Lama lambat', min: 30, max: 180, step: 10, unit: 'frame' });
  }
  if (k?.jenis === 'lemahDekat' || k?.jenis === 'anakSumpit') {
    const far = k.jenis === 'anakSumpit';
    list.push({ key: 'khusus.jarak', label: 'Batas jarak dekat', min: far ? 1.0 : 0.6, max: far ? 3.0 : 1.8, step: 0.05, unit: 'm' });
    list.push({ key: 'khusus.kali', label: 'Kerusakan jarak dekat', min: 0.2, max: 1, step: 0.05, unit: '%' });
  }
  return list;
}

const KEY = 'gp.setel.senjata';
// Tanda bawaan per senjata: nilai tersimpan hanya dipakai bila bawaan senjata itu di weapons.json belum berubah
// (menambah senjata baru tidak menghapus nilai Panel Setel senjata lain).
const signatureOf = (id) => JSON.stringify(weaponSliders(id).map((s) => get(DEFAULTS[id], s.key)));
const signature = Object.fromEntries(WEAPON_IDS.map((id) => [id, signatureOf(id)]));
const listeners = new Set();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved || typeof saved.base !== 'object' || !saved.base) return;
    for (const id of WEAPON_IDS) {
      if (saved.base[id] !== signature[id]) continue;
      for (const s of weaponSliders(id)) {
        const v = saved.values?.[id] ? get(saved.values[id], s.key) : undefined;
        if (typeof v === 'number' && v >= s.min && v <= s.max) set(live[id], s.key, v);
      }
    }
  } catch { /* abaikan nilai rusak / penyimpanan tidak tersedia */ }
}
function save() {
  const values = {};
  for (const id of WEAPON_IDS) for (const s of weaponSliders(id)) set(values, `${id}.${s.key}`, get(live[id], s.key));
  try { localStorage.setItem(KEY, JSON.stringify({ base: signature, values })); } catch { /* penyimpanan penuh/terkunci */ }
}
load();

export const getWeaponValue = (id, key) => get(getWeapon(id), key);
export const getWeaponDefault = (id, key) => get(getDefaultWeapon(id), key);

export function setWeaponValue(id, key, value) {
  set(live[id], key, value);
  save();
  for (const fn of listeners) fn(id, key, value);
}

export function resetWeapons() {
  for (const id of WEAPON_IDS) for (const s of weaponSliders(id)) set(live[id], s.key, get(DEFAULTS[id], s.key));
  try { localStorage.removeItem(KEY); } catch { /* abaikan */ }
  for (const fn of listeners) fn(null);
}

export const weaponsAreDefault = () => WEAPON_IDS.every((id) => weaponSliders(id).every((s) => get(live[id], s.key) === get(DEFAULTS[id], s.key)));
export function onWeaponChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function formatWeaponValue(s, v) {
  if (s.unit === '×') return `${v.toFixed(2)}×`;
  if (s.unit === '%') return `${Math.round(v * 100)}%`;
  if (s.unit === 'm') return `${v.toFixed(2)} m`;
  if (s.unit === '°') return `${v}°`;
  return `${v} ${s.unit}`;
}

/** Baris teks "Salin Nilai" untuk senjata + JSON yang bisa langsung ditulis ke weapons.json. */
export function weaponText() {
  const json = {};
  const lines = WEAPON_IDS.map((id) => {
    const parts = weaponSliders(id).map((s) => {
      const v = get(live[id], s.key), d = get(DEFAULTS[id], s.key);
      set(json, `${id}.${s.key}`, v);
      return `${s.label.toLowerCase()} ${formatWeaponValue(s, v)}${v === d ? '' : ` (bawaan ${formatWeaponValue(s, d)})`}`;
    });
    return `- ${live[id].nama}: ${parts.join(', ')}`;
  });
  return ['Senjata (weapons.json):', ...lines, `JSON senjata: ${JSON.stringify(json)}`].join('\n');
}

// Daftar karakter dari src/combat/data/characters.json (CLAUDE.md §5): definisi siap pakai untuk petarung, rig,
// layar, CPU. Nilai tidak ditulis di sini — ubah characters.json.
import data from '../combat/data/characters.json';
import { getDefaultWeapon } from '../combat/weapons.js';
import { slotKey } from './palette.js';

const SKALA = ['tinggi', 'bahu', 'lengan', 'kaki', 'kepala', 'badan'];

/** Skala tulang akhir = proporsi (superhero/biasa/remaja) × skalaTulang karakter. */
function boneScale(c) {
  const base = data.proporsi[c.modelDasar?.proporsi] || data.proporsi.superhero || {};
  const s = c.skalaTulang || {};
  return Object.fromEntries(SKALA.map((k) => [k, (base[k] ?? 1) * (s[k] ?? 1)]));
}

/** Pose placeholder: pose lain ditimpakan di atas pose idle (kecuali tanpaSiaga); anim jurus/jarak jauh/Pamungkas juga. */
function placeholderPoses(p) {
  const idle = p.pose.idle;
  const poses = {};
  for (const [k, v] of Object.entries(p.pose)) {
    const { tanpaSiaga, ...rest } = v;
    poses[k] = k === 'idle' || tanpaSiaga ? rest : { ...idle, ...rest };
  }
  const anims = {};
  for (const [k, a] of Object.entries(p.anim || {})) anims[k] = { windup: { ...idle, ...a.windup }, strike: { ...idle, ...a.strike } };
  return { poses, anims };
}

function makeDef(c) {
  const st = c.statistik;
  const ph = c.placeholder || { pose: { idle: {} } };
  const { poses, anims } = placeholderPoses(ph);
  return {
    id: c.id,
    name: c.nama,
    jenis: c.jenis,
    school: c.perguruan,
    latar: c.latar,
    blurb: c.ringkas,
    element: c.ilmu.nama,
    unsur: c.ilmu.unsur,
    defaultWeapon: c.senjataBawaan,
    weapon: getDefaultWeapon(c.senjataBawaan).nama,
    paletteKey: c.id,
    stats: {
      hp: st.nyawa, walk: st.jalan, run: st.lari, jump: st.lompat, weight: st.berat,
      tempo: st.tempo ?? 1, hurtR: st.badan?.jari ?? 0.42, hurtH: st.badan?.tinggi ?? 1.5,
    },
    moves: { jurus: c.jurus, ranged: c.ilmu.jarakJauh, ultimate: c.pamungkas },
    // Ilmu peringan tubuh (mis. Damar Seta): lompat ganda & melayang (ilmu.peringan), null bila tidak punya.
    peringan: c.ilmu.peringan || null,
    look: { modelDasar: c.modelDasar || {}, skala: boneScale(c), warnaBadan: c.warnaBadan || {}, pakaian: c.pakaian || [] },
    stance: c.kudaKuda || {},
    cpu: c.cpu || {},
    build: { bulk: ph.bulk ?? 1, footSlot: slotKey(ph.warnaKaki || 'rambut') },
    poses,
    anims,
    locked: false,
  };
}

export const ROSTER = data.karakter.map(makeDef);
export const getChar = (id) => ROSTER.find((c) => c.id === id && !c.locked) || ROSTER[0];
export const playable = () => ROSTER.filter((c) => !c.locked);

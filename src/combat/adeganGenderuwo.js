// Tumbuh Sekejap — Pamungkas Genderuwo (dipanggil dari ultimate.js).
// Ia terkekeh, melompat ke depan lawan, lalu mengecil tepat saat lawan menyerang: serangan itu lewat di atas kepalanya.
// Selagi kecil ia berlari memutari lawan dan mencolek pundaknya dari belakang, kembali ke depan sambil terkekeh, lalu
// tiba-tiba membesar menjulang dan menghantamkan kedua kepalannya. Ukuran badan = skala `rig.root` (kembali 1 di akhir adegan).
import * as THREE from 'three';
import { feel } from './tuning.js';
import { kepulUsil } from '../fx/efekMakhluk.js';
import { clamp01, halus, kelapangan, lerp, naik, palingLega, pilihPose, sudutLapang } from './adeganBantu.js';

const LOMPAT = 24, DARAT = 42, KECIL = 45, TEBAS = 57, LARI = 64; // melompat, mendarat, mengecil, serangan lawan lewat, mulai berlari
const MINI = 0.34, RAKSASA = 2.15;                               // pengali ukuran badan
const M_KECIL = 28, M_PULIH = 56;                                // meleset: mengecil, lalu kembali seperti semula
const LETIH = 24;                                                // frame setelah hantaman sampai ia kembali ke ukuran semula
const _p = new THREE.Vector3();

/** Akhir adegan: ukuran dan letak badan dikembalikan. */
export function selesaiTumbuh(S) {
  if (S.att.rig) S.att.rig.root.scale.setScalar(1);
  S.att.pos.y = 0; S.att.speedXZ = 0;
}

/** Frame mulai kembali ke ukuran semula. */
const pulihPada = (S) => (!S.hit ? M_PULIH : S.tuntas ? S.tuntas + 22 : S.m.finalFrame + LETIH);

/** Ukuran badan pada frame f: mengecil → (merunduk) → membesar melewati ukuran raksasa lalu menetap → semula. */
function ukuranBadan(S, f) {
  const G = S.m.growFrame, pulih = pulihPada(S), mulai = S.hit ? KECIL : M_KECIL;
  let k = lerp(1, MINI, naik(mulai, mulai + 6, f));
  if (S.hit && (!S.tuntas || S.tuntas >= G)) {
    k *= 1 - 0.18 * naik(G - 10, G - 4, f);
    const u = clamp01((f - G + 3) / 6);
    if (u > 0) k = lerp(k, RAKSASA, 1 - (1 - u) ** 3) * (1 + 0.13 * Math.sin(Math.PI * clamp01((f - G) / 11)));
  }
  const u = clamp01((f - pulih) / 7);
  return u > 0 ? lerp(k, 1, halus(u)) * (1 + 0.1 * Math.sin(Math.PI * clamp01((f - pulih - 2) / 9))) : k;
}

/** Titik di sekeliling lawan: a = 0 di depan (arah datangnya), π di belakang, lewat sisi kamera; sejauh r, tetap di arena. */
function sekeliling(S, a, r, out) {
  const s = Math.sin(S.yaw0), c = Math.cos(S.yaw0), d = S.pusat, u = -Math.cos(a) * r, v = Math.sin(a) * r * S.side;
  out.set(d.x + s * u - c * v, 0, d.z + c * u + s * v);
  const R = (S.game.arena?.radius ?? 13) - 0.6, l = Math.hypot(out.x, out.z);
  return l > R ? out.multiplyScalar(R / l) : out;
}

/** Letak Genderuwo kecil: memutar ke belakang lawan, melonjak mencolek, memutar kembali, melonjak lagi, lalu melompat mundur. */
function letakKecil(S, f, out) {
  const { m, def } = S, P1 = m.firstPokeFrame, P2 = P1 + m.pokeInterval, r0 = S.dekat, r1 = def.bodyR + 0.5;
  const lonjak = 0.62 + Math.max(0, def.ukuran - 1) * 1.25;
  if (f < LARI) return sekeliling(S, 0, r0, out);
  if (f < P1 - 6) { const u = (f - LARI) / (P1 - 6 - LARI); return sekeliling(S, Math.PI * lerp(u, halus(u), 0.6), lerp(r0, r1, naik(0, 0.5, u)), out); }
  if (f < P1 + 6) { const t = Math.sin(Math.PI * (f - P1 + 6) / 12); sekeliling(S, Math.PI, r1 - 0.24 * t, out).y = lonjak * t; return out; }
  if (f < P2 - 6) { const u = (f - P1 - 6) / (P2 - P1 - 12); return sekeliling(S, Math.PI * (1 - lerp(u, halus(u), 0.6)), r1, out); }
  if (f < P2) { const t = Math.sin(Math.PI * (f - P2 + 6) / 12); sekeliling(S, 0, r1 - 0.24 * t, out).y = lonjak * t; return out; }
  const u = clamp01((f - P2) / 11), kekeh = f > P2 + 13 && f < m.growFrame - 9 ? Math.abs(Math.sin((f - P2 - 13) * 0.42)) * 0.07 : 0;
  sekeliling(S, 0, lerp(r1 - 0.24, S.jauh, u), out).y = lonjak * (1 - u * u) + kekeh;
  return out;
}

/** Serangan lawan yang lewat di atas kepalanya: tebasan atau pukulan setinggi dada (bukan proyektil, cengkeraman, sapuan rendah). */
function pilihTebasan(def) {
  return ['heavy', 'light3', 'light2', 'light1'].find((id) => {
    const M = def.moves[id];
    return M?.hitbox && M.hitbox.offset[1] >= 0.9 && !M.rendah && !M.cengkeram && !M.luncur && !M.teleport && M.type !== 'projectile';
  });
}

/** Memutar hadap petarung ke arah `yaw`, paling banyak `laju` rad per frame. */
function toleh(x, yaw, laju) {
  const d = Math.atan2(Math.sin(yaw - x.yaw), Math.cos(yaw - x.yaw));
  x.yaw += Math.max(-laju, Math.min(laju, d * 0.32));
}

/** Lawan (logika petarung berhenti selama adegan): menyerang angin, celingukan, lalu menoleh ke arah colekan. */
function lawan(S, f) {
  const { def, game: g, m } = S, P1 = m.firstPokeFrame, P2 = P1 + m.pokeInterval, depan = S.yaw0 + Math.PI;
  if (S.terbang) { S._terbang(); return; }
  if (def.pos.y > 0) def.pos.y = Math.max(0, def.pos.y - 0.09);
  if (def.hp <= 0) return;
  if (f === LOMPAT + 2) {
    const id = pilihTebasan(def);
    if (def.state !== 'idle') def.setState('idle');
    if (id) { def.startMove(id, null); S.tahan = TEBAS - def.ph.st - f; }
  }
  if (def.state === 'attack') {
    // Ancang-ancang ditahan (atau dipercepat) agar serangannya lewat tepat setelah Genderuwo mengecil.
    if (S.tahan > 0) S.tahan--; else { def.stateFrame += 1 - S.tahan; S.tahan = 0; }
    if (def.stateFrame === def.ph.st) g.emit('active', { f: def, id: def.moveId, move: def.move });
    if (def.stateFrame >= def.ph.total || f >= P1 - 6) def.setState('idle');
  } else {
    def.stateFrame++;
    if (['stagger', 'knockback'].includes(def.state) && --def.stun <= 0) def.setState('idle');
  }
  if (f < LARI + 4 || f > P2 + 7) toleh(def, depan, 0.3);
  else if (f < P1) toleh(def, depan + 0.75 * Math.sin((f - LARI - 4) * 0.2), 0.12);
  else if (f > P1 + 7 && f < P2) toleh(def, S.yaw0, 0.3);
}

/**
 * Tumbuh Sekejap. Kena: terkekeh → melompat ke depan lawan → mengecil saat lawan menyerang → dua colekan di pundak →
 * membesar tiba-tiba (lawan terdorong) → hantaman dua kepalan (pukulan akhir) → kembali ke ukuran semula.
 * Meleset (80 frame): mengecil, melonjak-lonjak di tempat, lalu kembali ke ukuran semula.
 */
export function tumbuhSekejap(S, f) {
  const { att, def, game: g, m } = S, fx = g.fx, P = att.palette, kena = S.hit, G = m.growFrame, A = m.finalFrame;
  const s = Math.sin(S.yaw0), c = Math.cos(S.yaw0);
  if (f === 0) {
    S.pusat = { x: def.pos.x, z: def.pos.z };
    const lebar = (def.hurtR - 0.42) * 0.9;
    S.dekat = 1.75 + lebar; S.jauh = 1.7 + lebar;
  }
  // Lawan sudah kalah oleh colekan atau dorongan: ia terpental, Genderuwo kembali ke ukuran semula lebih cepat.
  if (kena && def.hp <= 0 && !S.tuntas) { S.tuntas = f; S.akhirLawan = def.pos.clone(); S.terbang = true; S.duration = Math.min(S.duration, f + 58); }
  const pulih = pulihPada(S);
  if (att.rig) att.rig.root.scale.setScalar(ukuranBadan(S, f));
  if (f === 5) g.emit('usil', { jenis: 'kekeh' });
  if (f === pulih) { kepulUsil(fx, att.pos, P, kena && (!S.tuntas || S.tuntas >= G) ? 2.2 : 1.1); g.emit('usil', { jenis: 'kecil' }); }
  if (f === pulih + 14) g.emit('usil', { jenis: 'kekeh' });
  if (!kena) { meleset(S, f); return; }

  // Bagian klip menurut frame.
  const P1 = m.firstPokeFrame, P2 = P1 + m.pokeInterval, fp = S.tuntas ? Math.min(f, S.tuntas) : f;
  att.ultPose = f >= pulih + 2 ? 'penutup' : S.tuntas && S.tuntas < G && f > S.tuntas + 8 ? 'ejek'
    : pilihPose([[0, 'windup'], [LOMPAT, 'lompat'], [DARAT - 2, 'merunduk'], [LARI - 2, 'lari'], [P1 - 7, 'colek'], [P1 + 6, 'lari'], [P2 - 7, 'colek'], [P2 + 11, 'ejek'], [G - 10, 'merunduk'], [G - 3, 'angkat'], [A - 17, 'himpun'], [A - 5, 'strike']], fp);
  lawan(S, f);

  // Melompat ke depan lawan dengan kedua tangan terangkat.
  if (f === LOMPAT) {
    const q = sekeliling(S, 0, S.dekat, _p);
    S.dari = { x: att.pos.x, z: att.pos.z }; S.ke = { x: q.x, z: q.z };
    S.tinggi = 0.55 + Math.min(0.7, Math.hypot(q.x - att.pos.x, q.z - att.pos.z) * 0.09);
    g.emit('usil', { jenis: 'terkam' });
    fx.dust.burst({ x: att.pos.x, y: 0.12, z: att.pos.z }, fx.n(10), { speed: 2.8, spread: 1.6, color: 0xc8a070, life: 0.5, size: 0.35, endSize: 0.9, drag: 2.5, alpha: 0.6 });
  }
  if (f > LOMPAT && f <= DARAT) {
    const t = (f - LOMPAT) / (DARAT - LOMPAT);
    att.pos.set(lerp(S.dari.x, S.ke.x, t), S.tinggi * 4 * t * (1 - t), lerp(S.dari.z, S.ke.z, t));
    if (f === DARAT) { att.pos.y = 0; g.emit('usil', { jenis: 'gedebuk' }); g.camera.shake(feel.getaran.tumbuhSekejap * 0.6); }
  }
  // Mengecil dalam kepulan debu.
  if (f === KECIL) { kepulUsil(fx, att.pos, P, 1.3); g.emit('usil', { jenis: 'kecil' }); }

  // Selagi kecil: berlari memutari lawan, melonjak mencolek pundaknya.
  if (f > DARAT && f < G - 3 && !S.tuntas) {
    const x0 = att.pos.x, z0 = att.pos.z, y0 = att.pos.y, q = letakKecil(S, f, _p), dx = q.x - x0, dz = q.z - z0, v = Math.hypot(dx, dz);
    att.pos.copy(q);
    att.speedXZ = v * 60 / MINI;
    const melonjak = (f >= P1 - 6 && f < P1 + 6) || f >= P2 - 6;
    toleh(att, melonjak || f < LARI ? Math.atan2(S.pusat.x - q.x, S.pusat.z - q.z) : Math.atan2(dx, dz), melonjak ? 1.2 : 0.6);
    if (f >= LARI && v > 0.02) {
      if (f % 2 === 0) fx.dust.emit({ pos: { x: x0, y: 0.08, z: z0 }, vel: { x: 0, y: 0.5, z: 0 }, life: 0.35, size: 0.16, endSize: 0.45, color: 0xc8a070, alpha: 0.5, drag: 2 });
      if (f % 5 === 0 && !melonjak) g.emit('usil', { jenis: 'tilik' });
    }
    // Jejak mata yang menyala.
    if (v > 0.06 || Math.abs(q.y - y0) > 0.05) fx.add.emit({ pos: { x: q.x + Math.sin(att.yaw) * 0.12, y: q.y + 0.58, z: q.z + Math.cos(att.yaw) * 0.12 }, life: 0.26, size: 0.17, endSize: 0.02, color: P.glow, alpha: 0.75 });
  }
  if (S.tuntas && f < G && att.pos.y > 0) att.pos.y = Math.max(0, att.pos.y - 0.09);
  for (let i = 0; i < m.pokes; i++) {
    if (f !== P1 + i * m.pokeInterval || S.tuntas) continue;
    const p = new THREE.Vector3(lerp(def.pos.x, att.pos.x, 0.4), def.pos.y + 1.3 * def.ukuran, lerp(def.pos.z, att.pos.z, 0.4));
    g.emit('usil', { jenis: 'colek', i });
    S._strike(m.pokeDamage, false, p);
    if (def.hp > 0) { def.setState('stagger'); def.stun = def.stunTotal = 13; }
  }
  if (S.tuntas && S.tuntas < G) return;
  if (f === P2 + 14) g.emit('usil', { jenis: 'kekeh' });

  // Tiba-tiba membesar: tanah terangkat, lawan terdorong mundur.
  if (f === G - 3) { g.emit('usil', { jenis: 'besar' }); kepulUsil(fx, att.pos, P, 2.4); att.pos.y = 0; att.yaw = S.yaw0; att.speedXZ = 0; }
  if (f === G) {
    fx.hantamTanah(att.pos, P, 1.5);
    fx.ring({ x: att.pos.x, y: 0.05, z: att.pos.z }, P.glow, { size: 6, life: 0.45 });
    g.camera.shake(feel.getaran.tumbuhSekejap * 1.4); g.camera.fovKick(feel.getaran.fovKick.pamungkas);
    S._strike(m.growDamage, false);
    if (def.hp > 0) { def.setState('knockback'); def.stun = def.stunTotal = A - G + 6; }
    S.dorong = 0.115;
  }
  if (S.dorong > 0.003 && !S.terbang) {
    def.pos.x += s * S.dorong; def.pos.z += c * S.dorong; S.dorong *= 0.86;
    const R = (g.arena?.radius ?? 13) - 0.6, r = Math.hypot(def.pos.x, def.pos.z);
    if (r > R) { def.pos.x *= R / r; def.pos.z *= R / r; }
  }
  if (S.tuntas && S.tuntas < A) return;
  // Kedua kepalan dihantamkan dari atas.
  if (f === A - 6) g.emit('usil', { jenis: 'terkam' });
  if (f === A) {
    const p = def.pos.clone(); p.y = 0;
    g.emit('usil', { jenis: 'hantam' });
    fx.hantamTanah(p, P, 2.1);
    fx.ring({ x: p.x, y: 0.05, z: p.z }, P.accent, { size: 7, life: 0.5, additive: false, alpha: 0.8 });
    g.camera.shake(feel.getaran.pamungkasLepas); g.camera.fovKick(feel.getaran.fovKick.pamungkas);
    S.akhirLawan = def.pos.clone();
    S._strike(m.finalDamage, true);
    S.terbang = true;
  }
}

/** Meleset: mengecil, melonjak-lonjak di tempat sambil terkekeh, lalu kembali ke ukuran semula. */
function meleset(S, f) {
  const { att, game: g } = S, P = att.palette;
  att.ultPose = f < M_KECIL - 4 ? 'windup' : f < M_KECIL + 6 ? 'merunduk' : f < M_PULIH + 2 ? 'ejek' : 'penutup';
  if (f === M_KECIL) { kepulUsil(g.fx, att.pos, P, 1.3); g.emit('usil', { jenis: 'kecil' }); }
  att.pos.y = f > M_KECIL + 6 && f < M_PULIH ? Math.abs(Math.sin((f - M_KECIL - 6) * 0.29)) * 0.16 : 0;
}

/**
 * Kamera Tumbuh Sekejap: dekat ke wajah yang menyeringai → menyamping saat ia melompat dan serangan lawan lewat di atasnya →
 * rendah di samping lawan selama ia berlari dan mencolek → rendah di dekat kaki lawan menatap Genderuwo kecil, lalu ditarik
 * mundur dan mendongak saat ia membesar → menyamping saat kedua kepalan jatuh → wajahnya yang terkekeh lagi.
 */
export function kameraTumbuh(S, f, c, A) {
  const { fx, fz, rx, rz } = A, o = S.origin, m = S.m, n = S.att.pos, C = S.pusat || S.target, q = S.def.pos;
  const G = m.growFrame, F = m.finalFrame, P2 = m.firstPokeFrame + m.pokeInterval, pulih = pulihPada(S);
  const taruh = (px, py, pz, lx, ly, lz) => { c.pos.set(px, py, pz); c.look.set(lx, ly, lz); };
  c.dekat = 0;
  // Kepalanya sedikit menoleh ke kanan: sudut kamera dekat dihitung dari arah wajahnya, bukan dari arah badannya.
  const WAJAH = 0.17;
  if (f < LOMPAT || !S.hit) {
    // Meleset: mundur sedikit agar badan kecilnya terlihat.
    const t = clamp01(f / LOMPAT), a = 0.6 - 0.3 * t + WAJAH * S.side, u = S.hit ? 0 : naik(M_KECIL - 6, M_KECIL + 4, f) * (1 - naik(M_PULIH, M_PULIH + 8, f)), r = 2.55 - 0.4 * t + 0.2 * u;
    const lx = o.x + fx * 0.5, lz = o.z + fz * 0.5;
    if (f <= 1) c.potong = true;
    taruh(lx + (fx * Math.cos(a) + rx * Math.sin(a)) * r, lerp(1.35, 0.75, u), lz + (fz * Math.cos(a) + rz * Math.sin(a)) * r, lx, lerp(1.58, 0.5, u), lz);
  } else if (f >= pulih + 7) {
    // Penutup: wajahnya dari dekat.
    if (f === pulih + 7) { S.sudut = sudutLapang(S, n, S.att.yaw, 3, [0.45, 0.8, 1.2].flatMap((a) => [WAJAH + a, WAJAH - a])); c.potong = true; }
    const t = clamp01((f - pulih - 7) / 32), y = S.att.yaw - S.sudut * (1 - 0.15 * t), r = 2.9 - 0.35 * t;
    const lx = n.x + Math.sin(S.att.yaw) * 0.45, lz = n.z + Math.cos(S.att.yaw) * 0.45;
    taruh(lx + Math.sin(y) * r, 1.3, lz + Math.cos(y) * r, lx, 1.55, lz);
  } else if (f < LARI + 2) {
    // Lompatan dan serangan yang lewat di atas kepala: dari samping, mendekat dan merendah.
    const t = naik(LOMPAT + 6, KECIL + 6, f), mx = lerp((o.x + C.x) / 2, C.x - fx * 0.95, t), mz = lerp((o.z + C.z) / 2, C.z - fz * 0.95, t);
    const d = lerp(6.0 + Math.hypot(C.x - o.x, C.z - o.z) * 0.3, 4.1, t);
    if (f === LOMPAT) c.potong = true;
    taruh(mx + rx * d + fx * 0.3, lerp(1.7, 0.85, t), mz + rz * d + fz * 0.3, mx, lerp(1.85, 0.95, t), mz);
  } else if (f < P2 + 13 || (S.tuntas && S.tuntas < G)) {
    // Memutari lawan: kamera rendah di samping, bergeser pelan searah larinya.
    const t = clamp01((f - LARI) / (P2 - LARI)), a = -0.28 + 0.56 * t, d = 4.6 - 0.3 * t, k = S.tuntas ? 0.4 * naik(S.tuntas, S.tuntas + 14, f) : 0;
    const lx = lerp(C.x - fx * 0.15, q.x, k), lz = lerp(C.z - fz * 0.15, q.z, k);
    if (f === LARI + 2) c.potong = true;
    taruh(lx + (rx * Math.cos(a) + fx * Math.sin(a)) * d, 1.0 + 0.2 * t, lz + (rz * Math.cos(a) + fz * Math.sin(a)) * d, lx, 0.98, lz);
  } else if (f < F - 14) {
    // Dari dekat kaki lawan: Genderuwo kecil terkekeh, lalu menjulang memenuhi pandangan sebelum kamera ditarik mundur.
    const t = clamp01((f - P2 - 13) / 24), u = naik(G - 3, G + 4, f), w = naik(G + 3, G + 18, f);
    const D = lerp(lerp(1.7 - 0.3 * t, 4.0, u), 6.9, w), b = lerp(lerp(0.45 + WAJAH * S.side, 0.6, u), 0.85, w);
    if (f === P2 + 13) c.potong = true;
    c.dekat = 1 - naik(G - 3, G + 12, f);
    taruh(n.x + (fx * Math.cos(b) + rx * Math.sin(b)) * D, lerp(0.55, 0.75, w), n.z + (fz * Math.cos(b) + rz * Math.sin(b)) * D, n.x + fx * (0.1 + 0.6 * w), lerp(lerp(0.5, 2.2, u), 2.65, w), n.z + fz * (0.1 + 0.6 * w));
  } else {
    // Hantaman: menyamping, raksasa dan lawan terlihat utuh; kamera mundur mengikuti lawan yang terpental.
    const u = halus(clamp01((f - F - 2) / 22)), e = Math.min(1, 2.4 / (Math.hypot(q.x - C.x, q.z - C.z) || 1));
    const lx = lerp((n.x + C.x) / 2, (n.x + lerp(C.x, q.x, e)) / 2, u), lz = lerp((n.z + C.z) / 2, (n.z + lerp(C.z, q.z, e)) / 2, u), d = 7.3 + 0.9 * u;
    if (f === F - 14) {
      // Sudut yang lapang sejak awal sampai lawan terpental 3,4 m; terhadap lawan besar kamera berdiri lebih jauh.
      const kali = 1 + 0.45 * Math.max(0, S.def.ukuran - 1), lihat = [n, C, { x: C.x + fx * 3.4, z: C.z + fz * 3.4 }];
      const dari = (a, maju, r) => kelapangan(S, lx + fx * maju + Math.sin(S.yaw0 - a) * r, lz + fz * maju + Math.cos(S.yaw0 - a) * r, lihat);
      S.sudutHantam = S.yaw0 - palingLega([1.35, 1.05, 1.65, 0.8].flatMap((a) => [a * S.side, -a * S.side]), (a) => Math.min(dari(a, 0, Math.min(9.5, 7.3 * kali)), dari(a, 1.2, Math.min(9.5, 8.2 * kali))));
      c.potong = true;
    }
    taruh(lx + Math.sin(S.sudutHantam) * d, 0.9 + 0.5 * u, lz + Math.cos(S.sudutHantam) * d, lx, lerp(2.7, 1.7, naik(F - 5, F + 9, f)), lz);
  }
}

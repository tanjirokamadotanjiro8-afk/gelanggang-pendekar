// Adegan Pamungkas makhluk (dipanggil dari ultimate.js): Amuk Alas (Buto Alas) dan Geni Sungsang (Banaspati).
// Amuk Alas: batang pohon digerakkan lewat tabel bingkai di ruang petarung [kanan, atas, depan]; kedua tangan mengikutinya (IK).
// Geni Sungsang: adegan mengisi `S.geni` (wujud, langkah tangan, lidah api); ApiRig yang menggambarnya (apiRig.js).
import * as THREE from 'three';
import { feel } from './tuning.js';
import { segmentVsCylinders } from '../core/collision.js';
import { BATANG, buatBatang, buangBatang, jariBatang } from '../fx/batangPohon.js';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const halus = (t) => t * t * (3 - 2 * t);
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

// Bingkai batang: [frame, genggaman kanan, atas, depan, arah pucuk kanan, atas, depan, condong badan (rad), bobot tangan, laju].
// laju: 0 = halus (masuk-keluar pelan), 1 = tetap (ayunan). Frame dihitung dari awal adegan; frame ayunan & hantaman
// di characters.json (firstSwingFrame, swingInterval) harus sama dengan bingkai "KENA" di bawah.
const DEPAN = 0.95, G0 = BATANG.pegang;
const KENA_A = 128, KENA_B = 162, KENA_C = 204, TUMBUH = 34, TEGAK = 46, GENGGAM = 58, LEPAS = 88, LOMPAT = 98, DARAT = 120;
const BINGKAI = [
  [TUMBUH, 0, G0 - 3.0, DEPAN, 0, 1, 0, -0.1, 0, 0],
  [TEGAK, 0, G0, DEPAN, 0, 1, 0, 0.15, 0, 0],
  [GENGGAM, 0, G0, DEPAN, 0, 1, 0, 0.5, 1, 0],
  [63, 0.02, G0 + 0.16, DEPAN, 0.03, 1, -0.05, 0.36, 1, 0],
  [68, 0, G0 + 0.06, DEPAN, -0.02, 1, 0.02, 0.46, 1, 0],
  [73, -0.02, G0 + 0.3, DEPAN, -0.05, 1, -0.07, 0.3, 1, 0],
  [78, 0, G0 + 0.18, DEPAN, 0.03, 1, 0.02, 0.4, 1, 0],
  [LEPAS, 0.05, 1.5, 0.85, 0.05, 1, -0.12, 0, 1, 0],
  [LOMPAT, 0.42, 1.95, 0.55, 0.22, 0.86, -0.46, -0.1, 1, 0],
  [110, 0.4, 2.3, 0.35, 0.2, 0.62, -0.76, -0.15, 1, 0],
  [DARAT, 0.8, 1.6, 0.35, 0.8, 0.4, -0.45, 0.3, 1, 0],
  [124, 0.85, 1.35, 0.32, 0.93, 0.14, -0.34, 0.28, 1, 0],
  [KENA_A, 0.3, 1.05, 0.92, 0.22, 0.02, 0.97, 0.42, 1, 1],
  [131, -0.38, 1.1, 0.8, -0.78, 0.06, 0.62, 0.35, 1, 1],
  [136, -0.72, 1.3, 0.42, -0.97, 0.2, -0.1, 0.18, 1, 0],
  [150, -0.8, 1.42, 0.3, -0.93, 0.26, -0.25, 0.12, 1, 0],
  [158, -0.82, 1.38, 0.28, -0.91, 0.17, -0.38, 0.22, 1, 0],
  [KENA_B, -0.3, 1.05, 0.92, -0.22, 0.02, 0.97, 0.42, 1, 1],
  [165, 0.38, 1.12, 0.8, 0.78, 0.08, 0.62, 0.34, 1, 1],
  [170, 0.74, 1.45, 0.42, 0.95, 0.3, -0.05, 0.12, 1, 0],
  [182, 0.45, 2.15, 0.4, 0.4, 0.85, -0.34, -0.12, 1, 0],
  [193, 0.16, 2.5, 0.2, 0.06, 0.6, -0.8, -0.3, 1, 0],
  [199, 0.14, 2.55, 0.14, 0.05, 0.48, -0.88, -0.34, 1, 0],
  [KENA_C, 0.16, 0.95, 1.12, 0, -0.1, 0.99, 0.62, 1, 1],
  [214, 0.16, 0.9, 1.12, 0, -0.12, 0.99, 0.62, 1, 0],
  [222, 0.2, 1.2, 0.9, 0, 0.1, 0.99, 0.35, 0, 0],
];
// Meleset (80 frame): batang direnggut cepat dan diayun sekali di tempat, lalu lapuk.
const BINGKAI_MELESET = [
  [28, 0, G0 - 3.0, DEPAN, 0, 1, 0, -0.1, 0, 0],
  [40, 0, G0, DEPAN, 0, 1, 0, 0.2, 0, 0],
  [46, 0, G0, DEPAN, 0, 1, 0, 0.45, 1, 0],
  [54, 0.5, 1.6, 0.6, 0.5, 0.8, -0.35, 0, 1, 0],
  [59, 0.85, 1.35, 0.32, 0.93, 0.14, -0.34, 0.25, 1, 0],
  [63, 0.3, 1.05, 0.92, 0.22, 0.02, 0.97, 0.4, 1, 1],
  [66, -0.38, 1.1, 0.8, -0.78, 0.06, 0.62, 0.35, 1, 1],
  [70, -0.72, 1.3, 0.42, -0.97, 0.2, -0.1, 0.18, 1, 0],
  [78, -0.76, 1.3, 0.36, -0.95, 0.2, -0.2, 0.1, 0, 0],
];
// Bagian klip (assets/models.config.json → characters.buto.klip.serangan.ultimate) menurut frame.
const POSE = [[0, 'windup'], [TEGAK - 2, 'cabut'], [79, 'angkat'], [LOMPAT, 'lompat'], [DARAT - 1, 'ayunA'], [151, 'ayunB'], [190, 'penutup'], [226, 'windup']];
const POSE_MELESET = [[0, 'windup'], [39, 'cabut'], [48, 'angkat'], [55, 'ayunA'], [76, 'windup']];

/** Letak batang pada frame f (boleh pecahan): { G: genggaman, D: arah pucuk, condong, w }. */
function letak(tabel, f, out) {
  let i = 1;
  while (i < tabel.length - 1 && f > tabel[i][0]) i++;
  const A = tabel[i - 1], B = tabel[i];
  let t = clamp01((f - A[0]) / Math.max(1, B[0] - A[0]));
  if (!B[9]) t = halus(t);
  const L = (k) => A[k] + (B[k] - A[k]) * t;
  out.G.set(L(1), L(2), L(3)); out.D.set(L(4), L(5), L(6)).normalize();
  out.condong = L(7); out.w = L(8);
  return out;
}

const pilihPose = (daftar, f) => { let p = daftar[0][1]; for (const [fr, nama] of daftar) if (f >= fr) p = nama; return p; };

/** Titik [kanan, atas, depan] petarung → dunia, dari letak & hadap rig (halus antar-frame) atau petarung. */
function keDunia(att, v, out) {
  const s = Math.sin(att.yaw), c = Math.cos(att.yaw);
  // depan = (sin, cos); kanan = (−cos, sin)
  return out.set(att.pos.x - c * v.x + s * v.z, att.pos.y + v.y, att.pos.z + s * v.x + c * v.z);
}
function arahDunia(att, v, out) {
  const s = Math.sin(att.yaw), c = Math.cos(att.yaw);
  return out.set(-c * v.x + s * v.z, v.y, s * v.x + c * v.z);
}

/** Memasang letak batang & membawa kedua tangan ke batang (dipanggil rig setelah klip; `rig.ekstra`). */
function pegangBatang(S, rig) {
  const B = S.batang, att = S.att;
  const L = letak(S.tabel, S.fBatang ?? 0, S._letak || (S._letak = { G: new THREE.Vector3(), D: new THREE.Vector3(), condong: 0, w: 0 }));
  const G = keDunia(att, L.G, _a), D = arahDunia(att, L.D, _b);
  if (B) {
    B.quaternion.setFromUnitVectors(UP, D);
    B.position.copy(G).addScaledVector(D, -BATANG.pegang);
    B.updateMatrixWorld(true);
  }
  if (!rig.bones) { // placeholder: kedua lengan lurus ke batang
    if (L.w > 0.5) for (const [x, naik] of [['R', 0], ['L', 0.42]]) {
      const U = rig.j['uArm' + x], E = rig.j['lArm' + x], T = _c.copy(G).addScaledVector(D, naik);
      U.parent.updateWorldMatrix(true, false);
      const arah = T.sub(_d.setFromMatrixPosition(U.parent.matrixWorld).add(_e.copy(U.position).applyQuaternion(U.parent.getWorldQuaternion(_q)))).normalize();
      U.quaternion.setFromUnitVectors(_e.set(0, -1, 0), arah).premultiply(_q.invert());
      E.rotation.set(-0.12, 0, 0);
    }
    return;
  }
  // Meraung (sebelum menggenggam & setelah hantaman): kedua tangan terbentang, dada membusung.
  const roar = S.raung ?? 0;
  if (roar > 0.001) rig._raih(S.menang ? { kanan: [0.8, 2.35, 0.35], kiri: [-0.8, 2.35, 0.35], condong: -0.2 } : { kanan: [1.0, 1.5, 0.3], kiri: [-1.0, 1.5, 0.3], condong: -0.28 }, roar);
  if (L.w < 0.001 && Math.abs(L.condong) < 0.01) return;
  rig._raih({ condong: L.condong * (1 - roar) }, 1);
  if (L.w < 0.001) return;
  const bones = rig.bones;
  for (const [x, naik] of [['r', 0], ['l', 0.42]]) {
    const U = bones['upperarm_' + x], H = bones['hand_' + x];
    if (!U || !H) continue;
    for (const n of ['upperarm_', 'lowerarm_', 'hand_']) rig._saved.push([bones[n + x].quaternion, bones[n + x].quaternion.clone()]);
    const P = _c.copy(G).addScaledVector(D, naik);         // titik di poros batang
    const S0 = U.getWorldPosition(_d), n = _e.subVectors(S0, P);
    n.addScaledVector(D, -n.dot(D)).normalize();           // sisi batang yang menghadap bahu
    const T = P.clone().addScaledVector(n, jariBatang(BATANG.pegang + naik) + 0.05);
    rig._reach('upperarm_' + x, 'lowerarm_' + x, 'hand_' + x, T, L.w);
    // Telapak menempel ke batang: jari mengarah ke poros batang.
    const dir = _d.set(0, 1, 0).applyQuaternion(H.getWorldQuaternion(_q));
    const ke = _e.subVectors(P, H.getWorldPosition(new THREE.Vector3())).normalize();
    rig._turnBone(H, dir.clone(), ke, L.w);
  }
}

/**
 * Amuk Alas: Buto meraung, sebatang pohon mati menyembul dari tanah di depannya, ia merenggutnya sampai tercabut beserta
 * akarnya, melompat ke lawan, mengayunkannya dua kali (kanan → kiri, lalu balik), dan menghantamkannya dari atas sampai
 * batang itu pecah (pukulan akhir). Bila meleset: batang direnggut dan diayun sekali di tempat.
 */
export function amukAlas(S, f) {
  const { att, def, game: g, m } = S, fx = g.fx, P = att.palette, kena = S.hit;
  const t0 = kena ? TUMBUH : 28, tegak = kena ? TEGAK : 40, lepas = kena ? LEPAS : 50;
  if (f === 0) {
    S.tabel = kena ? BINGKAI : BINGKAI_MELESET;
    if (att.rig) att.rig.ekstra = () => pegangBatang(S, att.rig);
  }
  // Lawan sudah kalah oleh ayunan: ia terpental, batang selesai diayun lalu ditahan, adegan diakhiri lebih cepat.
  if (kena && def.hp <= 0 && !S.tuntas && f < KENA_C) { S.tuntas = f; S.akhirLawan = def.pos.clone(); S.terbang = true; S.geser = null; S.duration = Math.min(S.duration, f + 55); }
  const fb = S.fBatang = S.tuntas ? Math.min(f, S.tuntas + 14) : f;
  att.ultPose = pilihPose(kena ? POSE : POSE_MELESET, fb);
  S.menang = kena && f > KENA_C;
  S.raung = f < t0 ? halus(clamp01((f - 4) / 10)) * (1 - halus(clamp01((f - t0 + 6) / 6))) : kena && f > 224 ? halus(clamp01((f - 224) / 12)) : 0;
  if (f === 8 || (kena && f === 226)) { g.emit('amuk', { jenis: 'raung' }); g.camera.shake(feel.getaran.amukAlas * 0.7); }

  // Batang pohon mati menyembul dari tanah di depannya.
  const pangkal = (r = DEPAN) => keDunia(att, _c.set(0, 0, r), new THREE.Vector3());
  if (f === t0) {
    S.batang = att.batang || (att.batang = buatBatang(P));
    S.batang.visible = true;
    g.scene.add(S.batang);
    g.emit('amuk', { jenis: 'cabut' });
  }
  if (S.batang && f >= t0 && f < tegak && (f - t0) % 4 === 0) {
    const p = pangkal();
    for (let i = 0; i < 2; i++) { const a = Math.random() * Math.PI * 2; fx.lempeng(p.x + Math.sin(a) * 0.45, p.z + Math.cos(a) * 0.45, 'sentak', p.x, p.z, 1.6); }
    fx.dust.burst({ x: p.x, y: 0.15, z: p.z }, fx.n(8), { speed: 2.4, spread: 1.4, up: 1.6, color: 0xc8a070, life: 0.6, size: 0.35, endSize: 0.9, drag: 2.5, alpha: 0.6 });
  }
  // Direnggut: tiap sentakan melontarkan tanah; terakhir tercabut beserta akarnya.
  const sentak = kena ? [61, 71] : [46];
  if (sentak.includes(f) || f === lepas - 4) {
    const p = pangkal(), akhir = f === lepas - 4;
    g.emit('amuk', { jenis: akhir ? 'banting' : 'cabut' });
    g.camera.shake(feel.getaran.amukAlas * (akhir ? 1.2 : 0.6));
    fx.dust.burst({ x: p.x, y: 0.2, z: p.z }, fx.n(akhir ? 22 : 9), { speed: akhir ? 4.5 : 2.6, spread: 1.4, up: 2, color: 0xc8a070, life: 0.7, size: 0.38, endSize: 1.0, drag: 2.5, alpha: 0.6 });
    fx.dust.burst({ x: p.x, y: 0.3, z: p.z }, fx.n(akhir ? 16 : 6), { speed: 4, up: 2.5, color: P.weapon, life: 0.8, size: 0.12, gravity: 12, drag: 0.8 });
    for (let i = 0, n = akhir ? 7 : 2; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random(); fx.lempeng(p.x + Math.sin(a) * 0.55, p.z + Math.cos(a) * 0.55, akhir && i % 2 ? 'lontar' : 'sentak', p.x, p.z, 1.2); }
  }
  // Tanah rontok dari akar selama batang diayun.
  if (S.batang && f > lepas && f % 2 === 0 && S.batang.visible) {
    const p = S.batang.position;
    fx.dust.emit({ pos: { x: p.x + (Math.random() - 0.5) * 0.4, y: p.y, z: p.z + (Math.random() - 0.5) * 0.4 }, vel: { x: 0, y: -0.5, z: 0 }, life: 0.6, size: 0.12, color: 0xb98b57, gravity: 12, drag: 0.5 });
  }

  if (!kena) {
    if (f === 60) g.emit('amuk', { jenis: 'ayun' });
    if (f >= 60 && f <= 67) sapuanDebu(S);
    if (f === 76) lapuk(S);
    return;
  }

  // Lompatan raksasa ke dekat lawan (jarak batang), mendarat dengan hentakan.
  if (f === LOMPAT) {
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z, l = Math.hypot(dx, dz) || 1, jarak = 2.15 + (def.ukuran - 1) * 0.6;
    const R = (g.arena?.radius ?? 13) - 0.7;
    S.dari = { x: att.pos.x, z: att.pos.z };
    S.ke = { x: def.pos.x - dx / l * jarak, z: def.pos.z - dz / l * jarak };
    const r = Math.hypot(S.ke.x, S.ke.z);
    if (r > R) { S.ke.x *= R / r; S.ke.z *= R / r; }
    S.tinggiLompat = 1.1 + Math.min(1.2, Math.hypot(S.ke.x - S.dari.x, S.ke.z - S.dari.z) * 0.16);
    g.emit('amuk', { jenis: 'langkah' });
    fx.dust.burst({ x: att.pos.x, y: 0.15, z: att.pos.z }, fx.n(12), { speed: 3, spread: 1.6, color: 0xc8a070, life: 0.6, size: 0.4, endSize: 1.0, drag: 2.5, alpha: 0.6 });
  }
  if (f > LOMPAT && f <= DARAT) {
    const t = (f - LOMPAT) / (DARAT - LOMPAT);
    att.pos.set(S.dari.x + (S.ke.x - S.dari.x) * t, f === DARAT ? 0 : S.tinggiLompat * 4 * t * (1 - t), S.dari.z + (S.ke.z - S.dari.z) * t);
    if (f === DARAT) { fx.hantamTanah(att.pos, P, 0.7); g.emit('amuk', { jenis: 'banting' }); g.camera.shake(feel.getaran.amukAlas); }
  }
  // Dua ayunan mendatar: lawan terseret searah ayunan; Buto kembali menghadapnya.
  for (let i = 0; i < m.swings; i++) {
    const t = m.firstSwingFrame + i * m.swingInterval, arah = i % 2 ? 1 : -1; // −1 = ke kiri Buto
    if (S.tuntas) break;
    if (f === t - 5) g.emit('amuk', { jenis: 'ayun' });
    if (f >= t - 3 && f <= t + 4) sapuanDebu(S);
    if (f === t) {
      g.emit('amuk', { jenis: 'hantam' });
      S._strike(m.swingDamage, false);
      if (def.hp > 0) { def.setState('knockback'); def.stun = m.swingInterval; } // terhuyung hebat sampai ayunan berikutnya
      const kn = arahDunia(att, _c.set(arah, 0, 0.25), new THREE.Vector3());
      S.geser = { x: kn.x, z: kn.z, laju: 0.13 };
      serpih(S, new THREE.Vector3(def.pos.x, def.pos.y + 1.0 * Math.min(1.3, def.ukuran), def.pos.z), 10);
    }
  }
  if (def.state === 'knockback') { def.stateFrame++; def.stun = Math.max(1, def.stun - 1); }
  if (S.geser && S.geser.laju > 0.004) {
    const R = (g.arena?.radius ?? 13) - 0.6, G = S.geser;
    def.pos.x += G.x * G.laju; def.pos.z += G.z * G.laju; G.laju *= 0.86;
    const r = Math.hypot(def.pos.x, def.pos.z);
    if (r > R) { def.pos.x *= R / r; def.pos.z *= R / r; }
  }
  if (f > KENA_A + 8 && f < KENA_C - 6) {
    const to = Math.atan2(def.pos.x - att.pos.x, def.pos.z - att.pos.z);
    att.yaw += Math.atan2(Math.sin(to - att.yaw), Math.cos(to - att.yaw)) * 0.14;
  }
  // Hantaman dari atas: batang pecah menimpa lawan, lawan terlempar.
  const akhir = m.firstSwingFrame + m.swings * m.swingInterval + 8;
  if (S.terbang) S._terbang();
  if (S.tuntas) return;
  if (f === akhir - 7) g.emit('amuk', { jenis: 'ayun' });
  if (f === akhir) {
    const p = def.pos.clone(); p.y = 0;
    g.emit('amuk', { jenis: 'hantam', last: true });
    fx.hantamTanah(p, P, 1.5);
    g.camera.shake(feel.getaran.pamungkasLepas);
    S._strike(m.finalDamage, true);
    S.terbang = true;
  }
  if (f === akhir + 1) lapuk(S, true);
}

/** Debu yang tersapu di bawah ujung batang selama ayunan. */
function sapuanDebu(S) {
  const B = S.batang, fx = S.game.fx;
  if (!B) return;
  for (let i = 0, n = fx.n(4); i < n; i++) {
    const y = 0.9 + Math.random() * 1.9, p = _d.set(0, y, 0).applyMatrix4(B.matrixWorld);
    fx.dust.emit({ pos: { x: p.x, y: Math.max(0.1, p.y - 0.2), z: p.z }, vel: { x: 0, y: 0.4, z: 0 }, life: 0.34, size: 0.34, endSize: 0.8, color: 0xd8b888, alpha: 0.4, drag: 2 });
  }
}

/** Serpih kulit kayu & lumut di titik kena. */
function serpih(S, p, n) {
  const fx = S.game.fx, P = S.att.palette;
  fx.dust.burst(p, fx.n(n), { speed: 5, up: 1.5, color: P.primary, life: 0.6, size: 0.13, gravity: 12, drag: 0.8 });
  fx.dust.burst(p, fx.n(n * 0.6), { speed: 4, up: 1.5, color: P.accent, life: 0.5, size: 0.1, gravity: 12, drag: 0.8 });
}

/** Batang habis dipakai: pecah berhamburan di sepanjang batang (hantam = pecah karena hantaman terakhir). */
function lapuk(S, hantam = false) {
  const B = S.batang, fx = S.game.fx, P = S.att.palette;
  if (!B || !B.visible) return;
  B.updateMatrixWorld(true);
  for (let i = 0; i <= 8; i++) {
    const p = new THREE.Vector3(0, BATANG.panjang * i / 8, 0).applyMatrix4(B.matrixWorld);
    p.y = Math.max(0.15, p.y);
    fx.dust.burst(p, fx.n(hantam ? 7 : 4), { speed: hantam ? 5.5 : 2.2, up: hantam ? 3 : 0.5, color: i % 3 === 1 ? P.accent : P.primary, life: 0.8, size: 0.17, gravity: 12, drag: 0.7 });
    fx.dust.burst(p, fx.n(2), { speed: 2, up: 1, color: i % 2 ? P.secondary : P.weapon, life: 0.7, size: 0.2, gravity: 10, drag: 1 });
  }
  if (hantam) fx.kayu(B, P);
  B.visible = false;
}

// ---------- Geni Sungsang (Banaspati) ----------
const WUJUD = 45, TAPAK = 58, SAMPAI = 108, JULUR = 113; // berubah wujud, mulai berjalan, tiba di depan lawan, lidah menjulur
const JARAK_LIDAH = 1.95;                                 // jarak manusia api ke lawan (m)
const M_WUJUD = 28, M_JULUR = 38, M_PULANG = 60;          // meleset: wujud, juluran, kembali

/**
 * Geni Sungsang: bola api membesar lalu meledak menjadi manusia api yang berdiri terbalik; ia berjalan dengan kedua tangan
 * (kaki menghadap ke atas) ke hadapan lawan, menjulurkan lidah api, menjilat `licks` kali dari kiri dan kanan, lalu
 * lidah itu memutih dan menyembur (pukulan akhir), dan ia padam kembali menjadi bola api. Bila meleset: ia berubah wujud
 * di tempat, lidahnya menjilat udara sekali.
 */
export function geniSungsang(S, f) {
  const { att, def, game: g, m } = S, fx = g.fx, P = att.palette, kena = S.hit;
  if (f === 0) S.geni = { wujud: 0, bola: 1, bolaNaik: 0, jalan: 0, langkah: 0.3, condong: 0, lidah: 0, ujung: new THREE.Vector3(), kibas: 0, ayun: 0, kilat: 0, kilatBola: 0, lidahBola: 1.4 };
  const G = S.geni, jadi = kena ? WUJUD : M_WUJUD;
  if (att.rig) att.rig.geni = G;
  const maju = (d) => ({ x: Math.sin(att.yaw) * d, z: Math.cos(att.yaw) * d });
  // Lawan sudah kalah oleh jilatan: adegan dituntaskan lebih cepat.
  if (kena && def.hp <= 0 && !S.tuntas) { S.tuntas = f; S.akhirLawan = def.pos.clone(); S.terbang = true; S.duration = Math.min(S.duration, f + 58); }

  // Bola api menggelegak, naik, dan membesar.
  if (f < jadi) {
    const t = f / jadi;
    G.bolaNaik = 0.35 * halus(t); G.bola = 1 + 0.75 * t * t; G.lidahBola = 1.4 + t; G.kilatBola = t > 0.72 ? (t - 0.72) / 0.28 : 0;
    att.ultPose = 'windup';
    if (f === 4) g.emit('geni', { jenis: 'lidah' });
    if (f % 6 === 0) fx.apiPucat({ x: att.pos.x, y: 1.1 + G.bolaNaik, z: att.pos.z }, P, 0.35 + t * 0.4);
  }
  // Meledak menjadi manusia api.
  if (f === jadi) {
    g.emit('geni', { jenis: 'wujud' });
    g.camera.shake(feel.getaran.geniSungsang);
    ledakan(S, att.pos, 1.5);
  }
  const pulang = kena ? (S.tuntas ? S.tuntas + 34 : m.firstLickFrame + m.licks * m.lickInterval + 26) : M_PULANG;
  if (f >= jadi) {
    att.ultPose = 'strike';
    G.wujud = f < pulang ? clamp01((f - jadi + 1) / 11) : 1 - clamp01((f - pulang) / 9);
    G.bola = f < pulang ? 1.75 * (1 - clamp01((f - jadi) / 7)) : clamp01((f - pulang - 4) / 10);
    G.kilatBola = f < pulang ? 1 : 1 - clamp01((f - pulang - 6) / 12); G.bolaNaik = f < pulang ? 0.35 : 0.35 * (1 - clamp01((f - pulang) / 22));
    G.lidahBola = f < pulang ? 2.2 : 1.6;
    if (f === pulang) { g.emit('geni', { jenis: 'wujud', last: true }); ledakan(S, att.pos, 1.0); }
    // Api naik dari sekujur badan.
    if (f < pulang && f % 2 === 0) for (let i = 0, n = fx.n(2); i < n; i++) {
      const p = keDunia(att, _c.set((Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 1.5, (Math.random() - 0.5) * 0.4), new THREE.Vector3());
      fx.dust.emit({ pos: p, vel: { x: 0, y: 1.5 + Math.random() * 1.4, z: 0 }, life: 0.36, size: 0.2, endSize: 0.02, color: Math.random() < 0.6 ? P.glow : P.skin, alpha: 0.8, drag: 1 });
    }
  }
  if (!kena) {
    const t = clamp01((f - M_JULUR) / 9) * (1 - clamp01((f - M_JULUR - 13) / 7)), d = maju(2.7);
    G.lidah = f >= M_JULUR ? halus(t) : 0;
    G.kibas = Math.cos(clamp01((f - M_JULUR) / 18) * Math.PI) * 0.9; G.ayun = G.kibas;
    G.ujung.set(att.pos.x + d.x, 1.05, att.pos.z + d.z);
    if (f === M_JULUR) g.emit('geni', { jenis: 'lidah' });
    if (f >= M_JULUR) apiLidah(S, G);
    return;
  }

  // Berjalan dengan kedua tangan ke hadapan lawan; tiap telapak tangan meninggalkan percik api di tanah.
  if (f === TAPAK) {
    const dx = def.pos.x - att.pos.x, dz = def.pos.z - att.pos.z, l = Math.hypot(dx, dz) || 1, jarak = JARAK_LIDAH + (def.hurtR - 0.42) * 0.9;
    const R = (g.arena?.radius ?? 13) - 0.6;
    S.dari = { x: att.pos.x, z: att.pos.z };
    S.ke = { x: def.pos.x - dx / l * jarak, z: def.pos.z - dz / l * jarak };
    const r = Math.hypot(S.ke.x, S.ke.z);
    if (r > R) { S.ke.x *= R / r; S.ke.z *= R / r; }
    S.jauh = Math.hypot(S.ke.x - S.dari.x, S.ke.z - S.dari.z);
    S.mundur = l < jarak;
    G.langkah = Math.min(0.62, Math.max(0.24, S.jauh / 11));
    S.fase = Math.PI * Math.max(3, Math.round(S.jauh / (G.langkah * 1.55))) * (S.mundur ? -1 : 1);
  }
  if (f > TAPAK && f <= SAMPAI && S.ke) {
    const t = (f - TAPAK) / (SAMPAI - TAPAK), k = t < 0.15 ? t * t / 0.3 : (t - 0.075) / 0.925; // berangkat halus, lalu laju tetap
    const lalu = Math.floor(G.jalan / Math.PI);
    att.pos.set(S.dari.x + (S.ke.x - S.dari.x) * k, 0, S.dari.z + (S.ke.z - S.dari.z) * k);
    G.jalan = S.fase * k; G.condong = 0.16 * (S.mundur ? -1 : 1) * Math.sin(Math.PI * Math.min(1, t * 1.05));
    if (Math.floor(G.jalan / Math.PI) !== lalu) {
      const sisi = Math.floor(G.jalan / Math.PI) % 2 === 0 ? 1 : -1, p = keDunia(att, _c.set(0.27 * sisi, 0.08, 0.3), new THREE.Vector3());
      g.emit('geni', { jenis: 'langkah' });
      fx.apiPucat(p, P, 0.32);
    }
  }
  if (f > SAMPAI) G.condong *= 0.9;

  // Lidah api menjulur lalu mencambuk bergantian dari atas-kiri dan bawah-kanan; tepat di frame jilatan ia terjulur penuh.
  const dada = def.pos.y + 1.05 * Math.min(1.35, def.ukuran), akhir = m.firstLickFrame + m.licks * m.lickInterval + 8;
  if (f === JULUR && !S.tuntas) g.emit('geni', { jenis: 'lidah' });
  if (f >= JULUR && !S.sembur) {
    const d = maju(0.25), n = (f - m.firstLickFrame) / m.lickInterval, i = Math.min(m.licks, Math.max(0, Math.round(n)));
    const ph = i < m.licks ? Math.max(-0.5, Math.min(0.5, n - i)) : -0.5 * clamp01((akhir - f) / (akhir - m.firstLickFrame - (m.licks - 0.5) * m.lickInterval)); // −0,5 menarik diri … 0 kena
    const arah = i % 2 ? -1 : 1;
    G.lidah = S.tuntas ? Math.max(0, G.lidah - 0.12) : halus(clamp01((f - JULUR) / 11)) * (0.62 + 0.38 * Math.cos(ph * Math.PI));
    G.ayun = -2 * ph * arah; G.kibas = 1.6 * ph * arah;
    if (!S.tuntas) G.ujung.set(def.pos.x + d.x, dada, def.pos.z + d.z);
    G.kilat = f >= akhir - 12 && !S.tuntas ? clamp01((f - akhir + 12) / 12) * 0.85 : Math.max(0, G.kilat - 0.1);
    apiLidah(S, G);
  }
  for (let i = 0; i < m.licks; i++) {
    if (S.tuntas || f !== m.firstLickFrame + i * m.lickInterval) continue;
    const s = i % 2 ? 1 : -1, p = new THREE.Vector3(def.pos.x, dada, def.pos.z);
    g.emit('geni', { jenis: 'jilat' });
    g.camera.shake(feel.getaran.geniSungsang);
    fx.apiPucat(p, P, 0.8);
    S._strike(m.lickDamage, false, p);
    if (def.hp > 0) { def.setState('knockback'); def.stun = m.lickInterval + 6; def.stunTotal = def.stun; }
    const kn = arahDunia(att, _c.set(s, 0, 0.35), new THREE.Vector3());
    S.geser = { x: kn.x, z: kn.z, laju: 0.045 };
  }
  if (def.state === 'knockback') { def.stateFrame++; def.stun = Math.max(1, def.stun - 1); }
  if (S.geser && S.geser.laju > 0.003 && !S.terbang) {
    const R = (g.arena?.radius ?? 13) - 0.6, K = S.geser;
    def.pos.x += K.x * K.laju; def.pos.z += K.z * K.laju; K.laju *= 0.84;
    const r = Math.hypot(def.pos.x, def.pos.z);
    if (r > R) { def.pos.x *= R / r; def.pos.z *= R / r; }
  }
  if (S.terbang) S._terbang();
  if (S.tuntas) return;
  // Semburan terakhir: lidah memutih, meledak di badan lawan, lalu tertarik kembali.
  if (f === akhir) {
    const p = new THREE.Vector3(def.pos.x, dada, def.pos.z);
    g.emit('geni', { jenis: 'sembur' });
    g.camera.shake(feel.getaran.pamungkasLepas);
    ledakan(S, def.pos, 1.9);
    S._strike(m.finalDamage, true, p);
    S.terbang = true; S.sembur = f; S.akhirLawan ||= def.pos.clone();
  }
  if (S.sembur) { G.lidah = Math.max(0, 1 - (f - S.sembur) / 9); G.kilat = Math.max(0, G.kilat - 0.07); G.kibas *= 0.8; }
}

/** Serpih nyala yang naik dari sepanjang lidah api (perkiraan lengkungnya; tidak bergantung pada rig). */
function apiLidah(S, G) {
  if (G.lidah < 0.2) return;
  const { att, game: g } = S, fx = g.fx, P = att.palette, U = G.ujung, mx = att.pos.x + Math.sin(att.yaw) * 0.25, mz = att.pos.z + Math.cos(att.yaw) * 0.25;
  for (let i = 0, n = fx.n(2); i < n; i++) {
    const s = Math.random() * G.lidah, y = 0.32 + (U.y - 0.32) * s * s + (G.ayun || 0) * 0.42 * s * (1 - s) * 2;
    fx.dust.emit({ pos: { x: mx + (U.x - mx) * s, y: y + 0.05, z: mz + (U.z - mz) * s }, vel: { x: (Math.random() - 0.5) * 0.5, y: 1.1 + Math.random() * 1.3, z: (Math.random() - 0.5) * 0.5 }, life: 0.3, size: 0.17, endSize: 0.02, color: Math.random() < 0.5 ? P.glow : P.skin, alpha: 0.85, drag: 1.5 });
  }
}

/** Ledakan api pucat: tiang nyala biru, kilat putih, dan cincin di tanah. */
function ledakan(S, pos, k) {
  const fx = S.game.fx, P = S.att.palette, cols = [P.primary, P.glow, P.skin, P.glow];
  for (let i = 0, n = fx.n(22 * k); i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.35 * k;
    fx.dust.emit({ pos: { x: pos.x + Math.cos(a) * r, y: 0.15 + Math.random() * 1.1, z: pos.z + Math.sin(a) * r }, vel: { x: Math.cos(a) * 1.6 * k, y: 3 + Math.random() * 4.5, z: Math.sin(a) * 1.6 * k }, life: 0.45 + Math.random() * 0.25, size: 0.42, endSize: 0.05, color: cols[i % 4], alpha: 0.85, drag: 2.2 });
  }
  fx.add.burst({ x: pos.x, y: 1.0, z: pos.z }, fx.n(16 * k), { speed: 7 * k, color: P.glow, life: 0.4, size: 0.16, drag: 3 });
  fx.add.emit({ pos: { x: pos.x, y: 1.0, z: pos.z }, life: 0.2, size: 2.4 * k, endSize: 0.3, color: 0xffffff, alpha: 0.85 });
  fx.ring({ x: pos.x, y: 0.05, z: pos.z }, P.glow, { size: 2.6 * k, life: 0.4 });
}

/**
 * Awal laga: benda yang baru muncul di tengah aksi makhluk (manusia api, batang pohon, bongkah, bola api, cincin kejut)
 * dibuat dan digambar sekali lebih dulu, supaya HP tidak tersendat saat jurus atau Pamungkas pertama kali keluar.
 */
export function siapkanMakhluk(game, f) {
  if (!f.def.makhluk) return;
  const M = f.moves, jenis = M.ultimate.jenis, benda = [game.fx.cincin()];
  for (const m of [M.jurus, M.ranged]) if (m.projectile) benda.push(game.projectiles.siapkan(f, m.projectile));
  if (jenis === 'geniSungsang') benda.push(f.rig.siapkan());
  if (jenis === 'amukAlas') benda.push(f.batang = buatBatang(f.palette));
  game.gambarSekali(benda);
}

/** Petarung diganti (laga baru): membuang benda yang disiapkan untuknya. */
export function buangMakhluk(f) { if (f.batang) { buangBatang(f.batang); f.batang = null; } }

/** Membersihkan adegan (juga bila pertandingan dihentikan di tengah adegan). */
export function selesaiMakhluk(S) {
  if (S.batang) { S.batang.removeFromParent(); S.batang = null; }
  if (S.att.rig) { S.att.rig.ekstra = null; if (S.geni) S.att.rig.geni = null; }
  if (S.kind === 'amukAlas') S.att.pos.y = 0;
}

/** Kamera adegan tidak terhalang lentera, batu, atau bambu: ditarik ke depan rintangan. */
export function kameraJernih(S) {
  const c = S.cam, t = segmentVsCylinders(c.look, c.pos, S.game.camera.colliders, 0.4);
  if (t >= 1) return;
  const full = _a.subVectors(c.pos, c.look).length();
  c.pos.copy(c.look).addScaledVector(_a.divideScalar(full), Math.max(2.8, full * t - 0.2));
}

/** Memilih sisi kamera adegan (kiri/kanan arah serang) yang paling sedikit terhalang rintangan arena. */
export function pilihSisi(S) {
  const o = S.origin, d = S.target, s = Math.sin(S.yaw0), k = Math.cos(S.yaw0), cols = S.game.camera.colliders;
  const nilai = (sisi) => {
    const rx = -k * sisi, rz = s * sisi, titik = [[o.x + s * 2.2, o.z + k * 2.2, 5.4], [(o.x + d.x) / 2, (o.z + d.z) / 2, 8], [d.x * 0.7 + o.x * 0.3, d.z * 0.7 + o.z * 0.3, 6.4]];
    return titik.reduce((n, [x, z, r]) => n + Math.min(1, segmentVsCylinders(_a.set(x, 1.4, z), _b.set(x + rx * r, 1.8, z + rz * r), cols, 0.4)), 0);
  };
  const beda = nilai(1) - nilai(-1);
  return Math.abs(beda) < 0.05 ? S.side : beda > 0 ? 1 : -1;
}

/**
 * Kamera Amuk Alas: dekat ke wajah saat meraung → menyamping saat pohon dicabut → mengikuti lompatan → menyorot kedua
 * petarung saat ayunan → rendah dari sisi lawan saat hantaman terakhir. A = { fx, fz, rx, rz } arah depan & samping.
 */
export function kameraAmukAlas(S, f, c, A) {
  const { att } = S, o = S.origin, k = att.ukuran / 1.7;
  const def = S.akhirLawan ? { pos: S.akhirLawan } : S.def; // lawan yang sudah terpental kalah tidak dikejar kamera
  const { fx, fz, rx, rz } = A;
  const taruh = (px, py, pz, lx, ly, lz) => { c.pos.set(px, py, pz); c.look.set(lx, ly, lz); };
  if (f < (S.hit ? TUMBUH : 28)) {
    // Wajah raksasa dari bawah, mendekat perlahan.
    const t = clamp01(f / TUMBUH), a = 0.55 - 0.3 * t, r = (3.3 - 0.6 * t) * k;
    taruh(o.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r, 1.35 * k, o.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r, o.x + fx * 0.2, 2.0 * k, o.z + fz * 0.2);
    if (f <= 1) c.potong = true;
  } else if (!S.hit || f < LOMPAT) {
    const t = clamp01((f - TUMBUH) / (LOMPAT - TUMBUH));
    if (f === (S.hit ? TUMBUH : 28)) c.potong = true;
    taruh(o.x + fx * (2.6 - 0.8 * t) + rx * (5.4 - 0.6 * t), 1.5 + 0.3 * t, o.z + fz * (2.6 - 0.8 * t) + rz * (5.4 - 0.6 * t), o.x + fx * 0.75, 1.45, o.z + fz * 0.75);
  } else if (f < DARAT + 3) {
    // Lompatan: dari samping, kedua petarung terlihat.
    const mx = (o.x + def.pos.x) / 2, mz = (o.z + def.pos.z) / 2, d = 6.6 + Math.hypot(def.pos.x - o.x, def.pos.z - o.z) * 0.35;
    taruh(mx + rx * d, 2.1, mz + rz * d, (att.pos.x + mx) / 2, 1.5 + att.pos.y * 0.4, (att.pos.z + mz) / 2);
  } else if (f < KENA_C - 22) {
    const t = clamp01((f - DARAT) / 62), mx = att.pos.x * 0.45 + def.pos.x * 0.55, mz = att.pos.z * 0.45 + def.pos.z * 0.55;
    const d = 6.6 - 0.8 * t;
    taruh(mx + rx * d + fx * (1.2 + 1.2 * t), 2.3 - 0.5 * t, mz + rz * d + fz * (1.2 + 1.2 * t), mx, 1.35, mz);
  } else {
    // Hantaman terakhir: rendah di samping-depan, mendongak ke batang yang jatuh.
    const t = clamp01((f - KENA_C + 22) / 60), b = S.bidik || (S.bidik = { x: def.pos.x, z: def.pos.z }), d = 4.9 + 1.4 * t;
    taruh(b.x + rx * d + fx * 1.9, 0.75 + 0.5 * t, b.z + rz * d + fz * 1.9, b.x * 0.55 + att.pos.x * 0.45, 1.5 - 0.15 * t, b.z * 0.55 + att.pos.z * 0.45);
  }
}

/**
 * Kamera Geni Sungsang: dekat ke wajah bola api → rendah di depan saat manusia api mendarat dengan kedua tangan →
 * menyusur tanah mengikuti langkahnya → sekejap dekat ke wajahnya yang terbalik saat lidah menjulur → dari samping saat
 * lidah api mencambuk → mundur mengikuti lawan yang terpental oleh semburan terakhir.
 */
export function kameraGeni(S, f, c, A) {
  const { att } = S, o = S.origin, { fx, fz, rx, rz } = A, jadi = S.hit ? WUJUD : M_WUJUD;
  const def = S.akhirLawan ? { pos: S.akhirLawan } : S.def;
  const taruh = (px, py, pz, lx, ly, lz) => { c.pos.set(px, py, pz); c.look.set(lx, ly, lz); };
  if (f < jadi - 2) {
    const t = f / jadi, a = 0.62 - 0.34 * t, r = 2.5 - 0.35 * t;
    taruh(o.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r, 1.0 + 0.1 * t, o.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r, o.x, 1.18 + 0.25 * t, o.z);
    if (f <= 1) c.potong = true;
  } else if (!S.hit || f < TAPAK + 14) {
    const t = clamp01((f - jadi) / 26), a = 0.75 - 0.2 * t, r = 3.9 - 0.4 * t;
    taruh(att.pos.x + (fx * Math.cos(a) + rx * Math.sin(a)) * r, 0.55, att.pos.z + (fz * Math.cos(a) + rz * Math.sin(a)) * r, att.pos.x, 1.0, att.pos.z);
  } else if (f < SAMPAI + 4) {
    // Menyusur tanah di samping-belakang, menatap lawan yang makin dekat.
    const t = clamp01((f - TAPAK - 14) / 30), d = 4.4 - 0.3 * t;
    if (f === TAPAK + 14) c.potong = true;
    taruh(att.pos.x + rx * d - fx * (1.5 - 1.0 * t), 0.7 + 0.25 * t, att.pos.z + rz * d - fz * (1.5 - 1.0 * t), att.pos.x + fx * 1.0, 1.12, att.pos.z + fz * 1.0);
  } else if (f < JULUR + 9) {
    // Wajah terbalik dari dekat; lidah api melesat melewati kamera.
    const t = (f - SAMPAI - 4) / 14;
    if (f === SAMPAI + 4) c.potong = true;
    const d = 1.3 + 0.2 * t, s = 0.62;
    taruh(att.pos.x + fx * d + rx * s, 0.4, att.pos.z + fz * d + rz * s, att.pos.x + fx * 0.15, 0.47, att.pos.z + fz * 0.15);
  } else {
    // Setelah terpental, kamera ikut bergeser ke arah lawan (paling jauh 2,4 m).
    const e = S.akhirLawan ? Math.min(1, 2.4 / (Math.hypot(S.def.pos.x - def.pos.x, S.def.pos.z - def.pos.z) || 1)) : 0;
    const lx = def.pos.x + (S.def.pos.x - def.pos.x) * e, lz = def.pos.z + (S.def.pos.z - def.pos.z) * e;
    const mx = (att.pos.x + lx) / 2, mz = (att.pos.z + lz) / 2, b = S.bidik || (S.bidik = { x: mx, z: mz });
    if (f === JULUR + 9) c.potong = true;
    b.x += (mx - b.x) * 0.12; b.z += (mz - b.z) * 0.12;
    const t = clamp01((f - SAMPAI) / 80), u = clamp01((f - (S.sembur || S.tuntas || 1e9)) / 26), d = 4.7 - 0.6 * t + 2.1 * halus(u);
    taruh(b.x + rx * d + fx * (0.4 + 0.7 * t), 1.05 + 0.25 * t + 0.5 * u, b.z + rz * d + fz * (0.4 + 0.7 * t), b.x, 1.0 + 0.15 * u, b.z);
  }
}

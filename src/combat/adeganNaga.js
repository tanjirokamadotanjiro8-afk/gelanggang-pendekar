// Penjaga Gerbang — Pamungkas Naga Tirta (dipanggil dari adeganMakhluk.js / ultimate.js).
// Naga bangkit dari tanah, melesat melingkari lawan sambil memanggil ombak yang menutup ke tengah, menanjak membentuk
// lengkung gerbang di atasnya, lalu menukik dengan mulut terbuka. Badannya mengalir di sepanjang satu garis lintasan dunia:
// adegan mengisi `rig.lintasan` (jalur, letak kepala, regangan, tebal), UlarRig yang menempatkan ruas-ruasnya.
import * as THREE from 'three';
import { feel } from './tuning.js';
import { Lintasan } from '../characters/ularRig.js';
import { RUAS } from '../characters/ularBadan.js';
import { aturOmbak, buatOmbak, percikAir, tetesAir } from '../fx/efekMakhluk.js';
import { TAU, bezier, clamp01, halus, keDunia, lerp, lewatKunci, naik, sudutLapang } from './adeganBantu.js';

const BANGKIT = 45, MELINGKAR = 134, PUNCAK = 154, TUKIK = 170; // mulai melesat, mulai menanjak penuh, di puncak, menukik
const JARI = 3.5, PUNCAK_Y = 4.5, REGANG = 2.45, TEBAL = 1.55; // lingkaran (m), tinggi puncak, badan memanjang & menebal
const TUTUP = 13;                                             // frame sebuah ombak menutup dari luar ke tengah
const M_TERJANG = 46;                                         // meleset: kepala menghunjam di tempat
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _k = new THREE.Vector3();

/** Awal laga: ombak dibuat sekali (digambar lebih dulu bersama benda makhluk lain). */
export function siapkanNaga(f) { return (f.ombak = [buatOmbak(f.palette), buatOmbak(f.palette)]); }
export function buangNaga(f) { for (const o of f.ombak || []) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); } f.ombak = null; }
export function selesaiNaga(S) {
  for (const o of S.att.ombak || []) { o.removeFromParent(); o.visible = true; }
  if (S.att.rig) S.att.rig.lintasan = null;
  S.att.pos.y = 0;
}

/** Leher & badan saat bangkit di tempat: garis dari ekor ke kepala; t = 0 (tegak biasa) … 1 (menjulang), m = menghunjam. */
function garisBangkit(S, J, t, m = 0) {
  const { att } = S, K = J.jalur.kosong(), H = lerp(1.72, 3.05, t), w = S.frame * 0.05;
  const tambah = (x, y, z) => { keDunia(att, _k.set(x, y, z), _p); K.tambah(_p.x, _p.y, _p.z); };
  for (let z = -10; z < -0.55; z += 0.22) tambah(0.5 * Math.sin(z * 1.75 + 0.6) * naik(-0.5, -1.6, z), 0.21 * J.tebal, z);
  const tegak = [[-0.4, 0.22], [0.16, 0.34], [0.3, 0.3 * H], [0.05, 0.6 * H], [-0.3, 0.86 * H], [-0.16, H], [0.42, 0.985 * H]];
  const hunjam = [[-0.4, 0.22], [0.2, 0.36], [0.72, 1.0], [1.2, 1.5], [1.75, 1.42], [2.2, 0.95], [2.42, 0.4]];
  const N = tegak.map((p, i) => [lerp(p[0], hunjam[i][0], m), lerp(p[1], hunjam[i][1], m)]), at = (i) => N[Math.min(6, Math.max(0, i))];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const u = j / 5, v = [0, 1].map((k) => { const a = at(i - 1)[k], b = at(i)[k], c = at(i + 1)[k], d = at(i + 2)[k]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); });
    tambah(Math.sin(w + i * 0.5) * 0.1 * (i + u) / 6 * (1 - m), v[1], v[0]);
  }
  tambah(Math.sin(w + 3) * 0.1 * (1 - m), N[6][1], N[6][0]);
  J.kepala = K.panjang;
}

/** Pusat lingkaran: sedekat mungkin dengan lawan, tetap di dalam arena, dan jalurnya tidak menembus rumpun bambu atau batu. */
function pusatLingkaran(S) {
  const g = S.game, R = (g.arena?.radius ?? 13) + 0.5 - JARI, t = S.target, C = g.arena?.solid || [];
  let pilih = null;
  for (const d of [0, 0.6, 1.2, 1.8]) for (let i = 0; i < (d ? 10 : 1); i++) {
    let x = t.x + Math.sin(i / 10 * TAU) * d, z = t.z + Math.cos(i / 10 * TAU) * d;
    const l = Math.hypot(x, z);
    if (l > R) { x *= R / l; z *= R / l; }
    let n = 0.3 * Math.hypot(x - t.x, z - t.z);
    for (const c of C) n += 2 * Math.max(0, c.r + 0.5 - Math.abs(Math.hypot(c.x - x, c.z - z) - JARI));
    if (!pilih || n < pilih.n) pilih = { x, z, n };
  }
  return pilih;
}

/**
 * Lintasan penuh, diteruskan dari bentuk badan saat itu (sendi-sendi rig, ekor → kepala): turun ke lingkaran, mengelilingi
 * lawan satu putaran lebih, menanjak di sisi jauh dari kamera sampai puncak, lalu menukik ke tengah.
 */
function garisLingkar(S, rig) {
  const J = S.J, K = J.jalur.kosong(), C = S.pusat, W = rig.dunia, s = Math.sin(S.yaw0), c = Math.cos(S.yaw0);
  for (let i = RUAS; i >= 0; i--) K.tambah(W[i].x, W[i].y, W[i].z);
  const A = J.tanda = { mulai: K.panjang };
  const rx = -c * S.side, rz = s * S.side; // ke arah kamera adegan
  const f0 = Math.atan2(S.origin.x - C.x, S.origin.z - C.z), jauh = Math.atan2(-rx, -rz);
  const beda = Math.atan2(Math.sin(jauh - f0), Math.cos(jauh - f0)), putar = beda < 0 ? -1 : 1, masuk = 1.22;
  const cincin = (a, r, h, out) => out.set(C.x + Math.sin(a) * r, h, C.z + Math.cos(a) * r);
  // Dari kepala yang menjulang turun ke lingkaran.
  const a0 = f0 + putar * masuk, P0 = _a.copy(W[0]), P1 = _b.set(P0.x + s * 1.5, P0.y + 0.1, P0.z + c * 1.5), P3 = cincin(a0, JARI, 0.45, new THREE.Vector3());
  const P2 = _c.set(P3.x - Math.cos(a0) * putar * 2.4, 0.5, P3.z + Math.sin(a0) * putar * 2.4);
  for (let i = 1; i <= 22; i++) { bezier(P0, P1, P2, P3, i / 22, _p); K.tambah(_p.x, _p.y, _p.z); }
  // Mengelilingi lawan (meliuk naik-turun), 1,6 rad terakhir sambil menanjak dan menyempit.
  const total = Math.abs(beda) + TAU - masuk, naikDari = total - 1.6;
  for (let a = 0.07; a < total; a += 0.07) {
    const u = clamp01((a - naikDari) / 1.6), g = 1 - u;
    cincin(a0 + putar * a, lerp(JARI, 1.95, u * u) + Math.sin(a * 4.2) * 0.14 * g, 0.45 + 0.1 * Math.sin(a * 5.5) * g + 3.1 * halus(u) * u, _p);
    K.tambah(_p.x, _p.y, _p.z);
    if (u === 0) A.tanjak = K.panjang;
  }
  // Puncak: kepala melengkung ke depan di atas lawan, menghadap kamera.
  const a1 = a0 + putar * total, Q0 = cincin(a1, 1.95, 3.55, new THREE.Vector3()), Q3 = new THREE.Vector3(C.x - rx * 0.75, PUNCAK_Y, C.z - rz * 0.75);
  _a.set(Q0.x + Math.cos(a1) * putar * 1.1 - rx * 0.1, 4.35, Q0.z - Math.sin(a1) * putar * 1.1 - rz * 0.1); _b.set(Q3.x - rx * 1.2, PUNCAK_Y + 0.1, Q3.z - rz * 1.2);
  for (let i = 1; i <= 14; i++) { bezier(Q0, _a, _b, Q3, i / 14, _p); K.tambah(_p.x, _p.y, _p.z); }
  A.puncak = K.panjang;
  // Menukik tegak ke lawan.
  _a.set(Q3.x + rx * 1.5, PUNCAK_Y + 0.35, Q3.z + rz * 1.5); _b.set(C.x + rx * 0.35, 2.6, C.z + rz * 0.35); _c.set(C.x, 0.42, C.z);
  for (let i = 1; i <= 14; i++) { bezier(Q3, _a, _b, _c, i / 14, _p); K.tambah(_p.x, _p.y, _p.z); }
  A.kena = K.panjang;
  A.kunci = [[BANGKIT - 1, A.mulai], [BANGKIT + 6, A.mulai + 1.3], [MELINGKAR, A.tanjak + 1.2], [PUNCAK, A.puncak], [TUKIK, A.puncak + 0.16], [S.m.diveFrame, A.kena]];
}

/** Ombak ke-i menutup dari lingkaran ke tengah, lalu pecah di badan lawan. */
function ombak(S, f) {
  const { m, att, def, game: g } = S, O = att.ombak, C = S.pusat, fx = g.fx, P = att.palette;
  if (!O) return;
  for (const o of O) if (o.parent && !O.some((q, k) => q === o && S.ombakAktif[k])) o.removeFromParent();
  for (let i = 0; i < m.waves; i++) {
    const kena = m.firstWaveFrame + i * m.waveInterval, t = (f - kena + TUTUP) / TUTUP, k = i % O.length;
    if (t < 0 || t > 1.6 || (S.tuntas && f - S.tuntas > 8)) { if (S.ombakAktif[k] === i + 1) S.ombakAktif[k] = 0; continue; }
    const o = O[k];
    if (S.ombakAktif[k] !== i + 1) { S.ombakAktif[k] = i + 1; g.scene.add(o); g.emit('gerbang', { jenis: 'ombak', i }); }
    const u = clamp01(t), r = lerp(JARI - 0.35, 0.95, u * (0.55 + 0.45 * u)), pecah = clamp01((t - 1) / 0.6);
    aturOmbak(o, C.x, C.z, r * (1 + 0.6 * pecah), (0.3 + 1.2 * halus(Math.min(1, u * 1.4))) * (1 - 0.7 * pecah), Math.min(1, t * 4) * (1 - pecah), f / 60);
    o.rotation.y = (i % 2 ? -1 : 1) * f * 0.035;
    if (f % 2 === 0 && t < 1) for (let j = 0, n = fx.n(3); j < n; j++) { const a = Math.random() * TAU; tetesAir(fx, { x: C.x + Math.sin(a) * r, y: 0.9, z: C.z + Math.cos(a) * r }, P, 0.3, 1.2); }
    if (f !== kena || S.tuntas) continue;
    const dada = new THREE.Vector3(def.pos.x, def.pos.y + 0.95 * Math.min(1.35, def.ukuran), def.pos.z);
    g.camera.shake(feel.getaran.penjagaGerbang);
    percikAir(fx, dada, P, 1.7);
    fx.ring({ x: def.pos.x, y: 0.05, z: def.pos.z }, P.glow, { size: 2.2, life: 0.4 });
    S._strike(m.waveDamage, false, dada);
    if (def.hp > 0) { def.setState('knockback'); def.stun = m.waveInterval + 8; def.stunTotal = def.stun; }
  }
}

/**
 * Penjaga Gerbang. Kena: bangkit → melingkari lawan (tiga ombak menutup ke tengah) → menanjak ke puncak → menukik
 * (pukulan akhir, lawan terpental). Meleset (80 frame): bangkit lalu menghunjam sekali di tempat.
 */
export function penjagaGerbang(S, f) {
  const { att, def, game: g, m } = S, fx = g.fx, P = att.palette, rig = att.rig, kena = S.hit;
  if (f === 0) {
    S.J = { jalur: new Lintasan(), kepala: 0, regang: 1, tebal: 1, ikut: 12, lihat: new THREE.Vector3(), bobotLihat: 0, miring: 0, mulut: 0, sirip: 1, lidah: 0, mata: 1.1 };
    S.ombakAktif = [0, 0]; S.pusat = kena ? pusatLingkaran(S) : { x: S.target.x, z: S.target.z };
    g.emit('gerbang', { jenis: 'desis' });
  }
  const J = S.J;
  att.ultPose = 'windup';
  if (rig && 'lintasan' in rig && !S.lepas) rig.lintasan = J;
  // Lawan yang sedang di udara turun ke tanah sebelum ombak datang.
  if (!S.terbang && def.pos.y > 0) def.pos.y = Math.max(0, def.pos.y - 0.09);
  if (kena && def.hp <= 0 && !S.tuntas) { S.tuntas = f; S.akhirLawan = def.pos.clone(); S.terbang = true; S.duration = Math.min(S.duration, f + 58); }

  const dada = _d.set(def.pos.x, def.pos.y + 1.2, def.pos.z);
  if (f < BANGKIT) {
    // Bangkit: leher menjulang makin tinggi, air berputar naik dari tanah di sekelilingnya.
    const t = halus(clamp01(f / 36)), hunjam = kena ? 0 : naik(M_TERJANG - 6, M_TERJANG, f);
    J.ikut = lerp(10, 90, clamp01(f / 20)); J.tebal = lerp(1, kena ? 1.3 : 1.15, t); J.regang = lerp(1, kena ? 1.35 : 1.15, t);
    J.lihat.copy(dada); J.bobotLihat = 0.7 * t * (1 - hunjam); J.sirip = 1; J.mata = 1.15; J.lidah = 0;
    J.mulut = kena ? naik(30, 42, f) * 0.95 : lerp(naik(18, 30, f) * 0.6, 1.1, hunjam);
    garisBangkit(S, J, t, hunjam);
    if (f % 2 === 0) for (let i = 0, n = fx.n(3); i < n; i++) {
      const a = f * 0.3 + i / n * TAU, r = 0.75 + 0.35 * Math.random();
      fx.dust.emit({ pos: { x: att.pos.x + Math.sin(a) * r, y: 0.1 + Math.random() * 1.6 * t, z: att.pos.z + Math.cos(a) * r }, vel: { x: Math.cos(a) * 2.6, y: 1.6 + 2 * t, z: -Math.sin(a) * 2.6 }, life: 0.5, size: 0.15, endSize: 0.03, color: i % 2 ? P.glow : 0xf4ffff, alpha: 0.9, drag: 1.2 });
    }
  }
  if (!kena) { meleset(S, f); return; }

  if (f === BANGKIT) {
    if (rig?.dunia) garisLingkar(S, rig);
    g.emit('gerbang', { jenis: 'pusar' });
    percikAir(fx, { x: att.pos.x, y: 0.4, z: att.pos.z }, P, 2);
    fx.hantamTanah(att.pos, P, 0.6);
  }
  if (f >= BANGKIT && J.tanda && !S.lepas) {
    // Badan mengalir di sepanjang lintasan; menukik makin cepat.
    const T = J.tanda, K = m.diveFrame, lalu = J.kepala;
    J.kepala = f < TUKIK || f > K ? lewatKunci(T.kunci, f) : lerp(T.puncak + 0.16, T.kena, Math.pow((f - TUKIK) / (K - TUKIK), 1.7));
    if (S.tuntas) J.kepala = Math.min(J.kepala, T.tanjak);
    J.ikut = 220; J.regang = lerp(1.35, REGANG, naik(BANGKIT, BANGKIT + 40, f)); J.tebal = lerp(1.3, TEBAL, naik(BANGKIT, BANGKIT + 30, f));
    const atas = naik(MELINGKAR + 6, PUNCAK, f) * (1 - naik(TUKIK, TUKIK + 5, f));
    J.lihat.copy(dada); J.bobotLihat = atas; J.miring = 0; J.lidah = 0;
    J.mulut = f < MELINGKAR ? 0.35 : f < K + 3 ? lerp(0.25, 1.15, naik(PUNCAK - 4, TUKIK, f)) : 0.2;
    J.sirip = f < MELINGKAR || f >= TUKIK ? 0.2 : 1; J.mata = 1.2;
    // Air tersibak di belakang kepala.
    if (J.kepala - lalu > 0.12) for (let i = 0, n = fx.n(3); i < n; i++) {
      J.jalur.ambil(lerp(lalu, J.kepala, i / n) - 0.5, _p);
      tetesAir(fx, _p, P, 0.7, 1.4);
      if (_p.y < 1) fx.dust.emit({ pos: { x: _p.x, y: 0.12, z: _p.z }, vel: { x: 0, y: 0.8, z: 0 }, life: 0.5, size: 0.4, endSize: 1.0, color: i % 2 ? 0xf4ffff : P.glow, alpha: 0.45, drag: 2 });
    }
  }
  ombak(S, f);
  // Ombak menyeret lawan ke tengah lingkaran dan menahannya di sana.
  if (!S.terbang && f > m.firstWaveFrame && f < m.diveFrame) { def.pos.x += (S.pusat.x - def.pos.x) * 0.12; def.pos.z += (S.pusat.z - def.pos.z) * 0.12; }
  if (def.state === 'knockback' || def.state === 'stagger') { def.stateFrame++; def.stun = Math.max(1, def.stun - 1); }
  if (S.terbang) S._terbang();
  if (S.tuntas) { if (f === S.tuntas + 26) pulang(S); return; }

  if (f === TUKIK - 6) g.emit('gerbang', { jenis: 'terjang' });
  if (f === m.diveFrame) {
    const p = new THREE.Vector3(def.pos.x, 0.9, def.pos.z), s = Math.sin(S.yaw0), c = Math.cos(S.yaw0);
    g.emit('gerbang', { jenis: 'hantam' });
    percikAir(fx, p, P, 3.4);
    fx.hantamTanah({ x: def.pos.x, y: 0, z: def.pos.z }, P, 1.7);
    fx.ring({ x: def.pos.x, y: 0.05, z: def.pos.z }, P.glow, { size: 5, life: 0.5 });
    g.camera.shake(feel.getaran.pamungkasLepas); g.camera.fovKick(feel.getaran.fovKick.pamungkas);
    S.akhirLawan = def.pos.clone();
    att.pos.set(def.pos.x - s * 1.0, 0, def.pos.z - c * 1.0); att.yaw = S.yaw0;
    S._strike(m.finalDamage, true, p);
    S.terbang = true; S.mahkota = f;
  }
  // Mahkota air: ombak terbalik yang melebar dari titik hantam.
  if (S.mahkota && att.ombak && f - S.mahkota <= 18) {
    const o = att.ombak[0], t = (f - S.mahkota) / 18;
    if (!o.parent) g.scene.add(o);
    S.ombakAktif[0] = t < 1 ? 99 : 0;
    aturOmbak(o, S.akhirLawan.x, S.akhirLawan.z, 0.8 + 3.6 * Math.sqrt(t), 1.75 * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75)), 0.9 * (1 - t * t), f / 60);
  }
  if (f === m.diveFrame + 16) pulang(S);
  if (f === m.diveFrame + 34) g.emit('gerbang', { jenis: 'desis' });
}

/** Lintasan dilepas: badan kembali ke sikap tegak di dekat kepalanya, menghadap lawan. */
function pulang(S) {
  const { att, def, game: g } = S, rig = att.rig, J = S.J;
  S.lepas = true;
  if (S.tuntas) { // belum menukik: naga berhenti di tempat kepalanya berada
    J.jalur.ambil(J.kepala - 0.6, _p);
    const R = (g.arena?.radius ?? 13) - 0.7, r = Math.hypot(_p.x, _p.z), k = r > R ? R / r : 1;
    att.pos.set(_p.x * k, 0, _p.z * k); att.yaw = Math.atan2(S.akhirLawan.x - att.pos.x, S.akhirLawan.z - att.pos.z);
  }
  if (rig) rig.lintasan = null;
}

/** Meleset: kepala menghunjam sekali ke tanah di depannya, air memercik, lalu kembali tegak. */
function meleset(S, f) {
  const { att, game: g } = S, fx = g.fx, P = att.palette, J = S.J;
  if (f === BANGKIT) S.lepasPada = M_TERJANG + 10;
  if (f >= BANGKIT && !S.lepas) {
    J.mulut = f < M_TERJANG + 2 ? 1.1 : 0.15; J.bobotLihat = 0; J.ikut = 90;
    garisBangkit(S, J, 1, naik(M_TERJANG - 6, M_TERJANG, f) * (1 - 0.5 * naik(M_TERJANG + 4, M_TERJANG + 10, f)));
  }
  if (f === M_TERJANG - 6) g.emit('gerbang', { jenis: 'terjang' });
  if (f === M_TERJANG) {
    const p = keDunia(att, _c.set(0, 0.2, 2.4), new THREE.Vector3());
    g.emit('gerbang', { jenis: 'ombak', i: 1 });
    percikAir(fx, p, P, 1.8); fx.hantamTanah({ x: p.x, y: 0, z: p.z }, P, 0.8);
    g.camera.shake(feel.getaran.penjagaGerbang);
  }
  if (f === S.lepasPada) { S.lepas = true; if (att.rig) att.rig.lintasan = null; }
}

/**
 * Kamera Penjaga Gerbang: rendah di depan naga yang bangkit → tinggi di atas gelanggang saat ia melingkar dan ombak menutup →
 * rendah di samping lawan, mendongak ke kepala naga di puncak → mengikuti lawan yang terpental → naga tegak kembali.
 */
export function kameraGerbang(S, f, c, A) {
  const { fx, fz, rx, rz } = A, o = S.origin, C = S.pusat || S.target, m = S.m, n = S.att.pos, q = S.def.pos;
  const taruh = (px, py, pz, lx, ly, lz) => { c.pos.set(px, py, pz); c.look.set(lx, ly, lz); };
  const akhir = S.tuntas ? S.tuntas + 27 : m.diveFrame + 28;
  if (!S.hit || f < BANGKIT + 2) {
    // Meleset: pandangan turun mengikuti kepala yang menghunjam.
    const t = clamp01(f / BANGKIT), a = 0.85 - 0.3 * t, r = 4.5 - 0.1 * t, u = S.hit ? 0 : naik(M_TERJANG - 8, M_TERJANG + 4, f), e = 0.3 + 0.9 * u, d = r + 1.3 * u;
    taruh(o.x + (fx * Math.cos(a) + rx * Math.sin(a)) * d + fx * 0.5 * u, 0.95 - 0.25 * t + 0.35 * u, o.z + (fz * Math.cos(a) + rz * Math.sin(a)) * d + fz * 0.5 * u, o.x + fx * e, lerp(lerp(1.35, 2.15, halus(t)), 1.2, u), o.z + fz * e);
    if (f <= 1) c.potong = true;
  } else if (f >= akhir) {
    // Penutup: naga tegak kembali sebagai penjaga, dilihat rendah dari depan-samping.
    if (f === akhir) { S.sudut = sudutLapang(S, n, S.att.yaw, 4.8, [0.7, 1.1, 1.5].flatMap((a) => [a * -S.side, a * S.side])); c.potong = true; }
    const t = clamp01((f - akhir) / 40), y = S.att.yaw - S.sudut * (1 - 0.12 * t), r = 4.7 - 0.5 * t;
    taruh(n.x + Math.sin(y) * r, 0.65, n.z + Math.cos(y) * r, n.x + Math.sin(S.att.yaw) * 0.25, 1.4, n.z + Math.cos(S.att.yaw) * 0.25);
  } else if (f < PUNCAK - 3 || S.tuntas) {
    // Dari atas: seluruh lingkaran terlihat, kamera berputar pelan dan turun.
    const t = clamp01((f - BANGKIT) / (MELINGKAR - BANGKIT)), a = -0.35 + 0.5 * t, r = 8.2 - 1.2 * t, dx = rx * Math.cos(a) + fx * Math.sin(a), dz = rz * Math.cos(a) + fz * Math.sin(a);
    const e = 0.42 * (1 - naik(BANGKIT, BANGKIT + 34, f)), k = S.tuntas ? 0.4 * naik(S.tuntas, S.tuntas + 14, f) : 0; // mula-mula naga ikut terlihat; lawan yang kalah diikuti
    const lx = lerp(lerp(C.x, o.x, e), q.x, k), lz = lerp(lerp(C.z, o.z, e), q.z, k);
    if (f === BANGKIT + 2) c.potong = true;
    taruh(lx + dx * (r + e * 4), 5.2 - 1.3 * t + e, lz + dz * (r + e * 4), lx, lerp(0.7, 1.7, naik(MELINGKAR - 6, PUNCAK, f)), lz);
  } else {
    // Rendah di samping lawan: gerbang naga menjulang, lalu hantaman; kamera mundur selagi lawan terpental.
    const t = clamp01((f - PUNCAK) / 14), u = halus(clamp01((f - m.diveFrame - 3) / 24));
    const lx = lerp(C.x, lerp(n.x, q.x, 0.42), u), lz = lerp(C.z, lerp(n.z, q.z, 0.42), u), d = 6.7 + 1.5 * u;
    if (f === PUNCAK - 3) c.potong = true;
    taruh(lx + rx * d + fx * 1.7 * (1 - u), 0.7 + 0.7 * u, lz + rz * d + fz * 1.7 * (1 - u), lx, lerp(lerp(2.35, 2.6, t), 1.3, naik(TUKIK, m.diveFrame + 6, f)), lz);
  }
}

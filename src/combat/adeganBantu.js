// Alat bersama adegan Pamungkas makhluk (adeganMakhluk.js, adeganNaga.js, adeganGenderuwo.js).
import * as THREE from 'three';
import { segmentVsCylinders } from '../core/collision.js';

export const TAU = Math.PI * 2;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const halus = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
/** Naik halus dari 0 (x ≤ a) ke 1 (x ≥ b). */
export const naik = (a, b, x) => halus(clamp01((x - a) / (b - a)));

/** Bagian klip/pose menurut frame: daftar [[frame mulai, nama], …]. */
export const pilihPose = (daftar, f) => { let p = daftar[0][1]; for (const [fr, nama] of daftar) if (f >= fr) p = nama; return p; };

/** Titik [kanan, atas, depan] petarung → dunia. */
export function keDunia(att, v, out) {
  const s = Math.sin(att.yaw), c = Math.cos(att.yaw);
  // depan = (sin, cos); kanan = (−cos, sin)
  return out.set(att.pos.x - c * v.x + s * v.z, att.pos.y + v.y, att.pos.z + s * v.x + c * v.z);
}

/** Arah [kanan, atas, depan] petarung → dunia. */
export function arahDunia(att, v, out) {
  const s = Math.sin(att.yaw), c = Math.cos(att.yaw);
  return out.set(-c * v.x + s * v.z, v.y, s * v.x + c * v.z);
}

/** Interpolasi monoton lewat titik-titik kunci [[x, y], …] (tanpa lewat batas): laju halus tanpa mundur. */
export function lewatKunci(kunci, x) {
  const n = kunci.length;
  if (x <= kunci[0][0]) return kunci[0][1];
  if (x >= kunci[n - 1][0]) return kunci[n - 1][1];
  let i = 1;
  while (x > kunci[i][0]) i++;
  const d = (k) => (k < 1 || k >= n ? 0 : (kunci[k][1] - kunci[k - 1][1]) / (kunci[k][0] - kunci[k - 1][0]));
  const m = (k) => { const a = d(k), b = d(k + 1); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }; // rata-rata harmonik
  const [x0, y0] = kunci[i - 1], [x1, y1] = kunci[i], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t;
  return y0 * (2 * t3 - 3 * t2 + 1) + m(i - 1) * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m(i) * h * (t3 - t2);
}

/** Kurva Bezier kubik antara vektor a → d (kendali b, c), ditulis ke out. */
export function bezier(a, b, c, d, t, out) {
  const u = 1 - t, A = u * u * u, B = 3 * u * u * t, C = 3 * u * t * t, D = t * t * t;
  return out.set(a.x * A + b.x * B + c.x * C + d.x * D, a.y * A + b.y * B + c.y * C + d.y * D, a.z * A + b.z * B + c.z * C + d.z * D);
}

const _dari = new THREE.Vector3(), _ke = new THREE.Vector3();
/** Bagian garis pandang (0–1) yang bebas rintangan dari kamera di (x, z) ke titik yang paling terhalang di daftar `titik`. */
export function kelapangan(S, x, z, titik) {
  const cols = S.game.camera.colliders;
  _ke.set(x, 1.0, z);
  return titik.reduce((t, q) => Math.min(t, segmentVsCylinders(_dari.set(q.x, 1.3, q.z), _ke, cols, 0.4)), 1);
}

/** Pilihan pertama di `daftar` yang nilainya ≥ 1, atau yang nilainya tertinggi. */
export function palingLega(daftar, nilai) {
  let pilih = daftar[0], lega = -1;
  for (const a of daftar) {
    const t = nilai(a);
    if (t > lega + 0.05) { lega = t; pilih = a; }
    if (t >= 1) break;
  }
  return pilih;
}

/**
 * Sudut kamera (radian dari arah hadap `yaw`; + = sisi kanan petarung) yang paling lapang di sekitar titik `p` sejauh `r`:
 * yang pertama di daftar yang bebas rintangan, atau yang paling sedikit terhalang.
 */
export const sudutLapang = (S, p, yaw, r, daftar) => palingLega(daftar, (a) => kelapangan(S, p.x + Math.sin(yaw - a) * r, p.z + Math.cos(yaw - a) * r, [p]));

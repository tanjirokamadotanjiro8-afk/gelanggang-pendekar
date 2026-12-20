// Tabrakan sederhana buatan sendiri: kapsul (hurtbox), bola (hitbox), lingkaran XZ (badan & rintangan).
import * as THREE from 'three';

const _ab = new THREE.Vector3(), _ap = new THREE.Vector3(), _c = new THREE.Vector3();

/** Jarak titik p ke segmen a-b. */
export function pointSegmentDist(p, a, b) {
  _ab.subVectors(b, a); _ap.subVectors(p, a);
  const t = THREE.MathUtils.clamp(_ap.dot(_ab) / Math.max(1e-6, _ab.lengthSq()), 0, 1);
  _c.copy(a).addScaledVector(_ab, t);
  return _c.distanceTo(p);
}

/** Bola vs kapsul. */
export function sphereCapsule(center, r, capA, capB, capR) {
  return pointSegmentDist(center, capA, capB) <= r + capR;
}

/** Dorong dua lingkaran agar tidak bertumpuk (bobot berdasar massa). */
export function separateCircles(a, b, ra, rb, wa = 1, wb = 1) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const min = ra + rb;
  if (d >= min || d < 1e-6) return false;
  const push = (min - d);
  const nx = dx / d, nz = dz / d;
  const ta = wb / (wa + wb), tb = wa / (wa + wb);
  a.x -= nx * push * ta; a.z -= nz * push * ta;
  b.x += nx * push * tb; b.z += nz * push * tb;
  return true;
}

/** Dorong lingkaran keluar dari rintangan statis {x,z,r}. */
export function pushOutOfStatic(p, r, obstacles) {
  for (const o of obstacles) {
    const dx = p.x - o.x, dz = p.z - o.z;
    const d = Math.hypot(dx, dz), min = r + o.r;
    if (d < min && d > 1e-6) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
  }
}

/** Batas arena melingkar. */
export function clampToArena(p, radius) {
  const d = Math.hypot(p.x, p.z);
  if (d > radius) { p.x *= radius / d; p.z *= radius / d; return true; }
  return false;
}

/**
 * Raycast segmen (from→to) terhadap silinder vertikal {x,z,r,h}. Mengembalikan t terkecil (0..1) atau 1.
 * Dipakai kamera agar tidak menembus batang bambu/lentera.
 */
export function segmentVsCylinders(from, to, cylinders, pad = 0.25) {
  let best = 1;
  const dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y;
  const a = dx * dx + dz * dz;
  if (a < 1e-8) return 1;
  for (const c of cylinders) {
    const fx = from.x - c.x, fz = from.z - c.z;
    const R = c.r + pad;
    const b = 2 * (fx * dx + fz * dz);
    const cc = fx * fx + fz * fz - R * R;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) continue;
    const sq = Math.sqrt(disc);
    if (cc < 0) continue; // titik awal di dalam silinder: abaikan
    const t = (-b - sq) / (2 * a);
    if (t >= 0 && t < best) {
      const y = from.y + dy * t;
      if (y <= (c.h ?? 99)) best = t;
    }
  }
  return best;
}

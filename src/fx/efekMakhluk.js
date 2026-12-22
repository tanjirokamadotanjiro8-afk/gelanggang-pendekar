// Efek khas makhluk yang dipanggil dari effects.js, proyektil, dan adegan Pamungkas: air Naga Tirta; kelapa, kerikil, dan
// kepulan debu Genderuwo.
// `fx` = Effects: fx.add (partikel cahaya), fx.dust (partikel biasa), fx.ring, fx.n (jumlah menurut kualitas).
// Warna air dari palet pemiliknya: ilmu (glow), sirip (hair); buih putih.
import * as THREE from 'three';

const TANAH = 0xc8a070, BUIH = 0xf4ffff, TAU = Math.PI * 2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** Air memercik di pos: titik air melenting lalu jatuh, buih putih, riak di tanah bila dekat tanah; k = besar. */
export function percikAir(fx, pos, P, k = 1, arah = null) {
  for (let i = 0, n = fx.n(12 * k); i < n; i++) {
    const a = Math.random() * TAU, sp = (1.4 + Math.random() * 2.6) * Math.sqrt(k), dx = arah ? arah.x * 2.4 : 0, dz = arah ? arah.z * 2.4 : 0;
    fx.dust.emit({ pos, vel: { x: Math.cos(a) * sp + dx, y: 1.6 + Math.random() * 3 * Math.sqrt(k), z: Math.sin(a) * sp + dz }, life: 0.5 + Math.random() * 0.25, size: 0.13 + Math.random() * 0.1 * k, endSize: 0.05, color: i % 3 === 0 ? BUIH : i % 3 === 1 ? P.glow : P.hair, gravity: 13, drag: 0.6, alpha: 0.95 });
  }
  fx.add.emit({ pos, life: 0.14, size: 0.9 * k, endSize: 0.2, color: P.glow, alpha: 0.7 });
  if (pos.y < 1.2) fx.ring({ x: pos.x, y: 0.05, z: pos.z }, P.glow, { size: 1.0 * k, life: 0.35, additive: false, alpha: 0.75 });
}

/** Titik-titik air yang tertinggal di belakang benda yang bergerak cepat. */
export function tetesAir(fx, pos, P, sebar = 0.25, naik = 0.6) {
  fx.dust.emit({ pos: { x: pos.x + (Math.random() - 0.5) * sebar, y: Math.max(0.05, pos.y + (Math.random() - 0.5) * sebar), z: pos.z + (Math.random() - 0.5) * sebar }, vel: { x: (Math.random() - 0.5) * 1.2, y: naik + Math.random() * 1.2, z: (Math.random() - 0.5) * 1.2 }, life: 0.42, size: 0.15, endSize: 0.04, color: Math.random() < 0.35 ? BUIH : P.glow, gravity: 10, drag: 0.8, alpha: 0.9 });
}

/** Sapuan Ekor: debu dan air terseret di sepanjang ekor yang menyapu tanah (sekali per frame logika). */
export function sapuanEkor(fx, f) {
  const fr = f.stateFrame, { st, ac } = f.ph, P = f.palette;
  if (fr < st || fr >= st + ac || f._sapuFr === fr) return;
  f._sapuFr = fr;
  f.hitCapsule(f.move, _a, _b);
  const S = f.move.sapuan, putar = Math.sign(S.ke - S.dari) || 1, dx = _b.x - _a.x, dz = _b.z - _a.z, l = Math.hypot(dx, dz) || 1;
  const gx = (-dz / l) * putar, gz = (dx / l) * putar; // arah gerak ujung ekor
  for (let i = 0, n = fx.n(4); i < n; i++) {
    const t = 0.35 + Math.random() * 0.65, x = _a.x + dx * t, z = _a.z + dz * t;
    fx.dust.emit({ pos: { x, y: 0.1, z }, vel: { x: gx * 2.4 * t + dx / l, y: 0.9 + Math.random(), z: gz * 2.4 * t + dz / l }, life: 0.45, size: 0.26, endSize: 0.75, color: TANAH, alpha: 0.55, drag: 3 });
  }
  for (let i = 0, n = fx.n(3); i < n; i++) fx.dust.emit({ pos: { x: _b.x, y: 0.2, z: _b.z }, vel: { x: gx * 4 + (Math.random() - 0.5) * 2, y: 1 + Math.random() * 2, z: gz * 4 + (Math.random() - 0.5) * 2 }, life: 0.45, size: 0.14, endSize: 0.04, color: i % 2 ? P.glow : BUIH, gravity: 11, drag: 0.8, alpha: 0.95 });
}

/** Ular besar merayap: debu halus terseret di samping badannya. */
export function rayap(fx, f) {
  for (let i = 0, n = fx.n(3); i < n; i++) {
    const s = Math.random() < 0.5 ? 1 : -1, q = f.localToWorld([s * (0.2 + Math.random() * 0.25), 0.07, -0.3 - Math.random() * 1.4], _a);
    fx.dust.emit({ pos: q, vel: { x: -f.vel.x * 0.12, y: 0.35, z: -f.vel.z * 0.12 }, life: 0.5, size: 0.2, endSize: 0.55, color: TANAH, alpha: 0.4, drag: 2.5 });
  }
}

/** Lilitan Naga: tiap remasan memeras air dari lilitan (cincin mendatar + titik air ke segala arah). */
export function remasan(fx, pos, P, k = 1) {
  fx.ring({ x: pos.x, y: pos.y, z: pos.z }, P.glow, { size: 1.0 * k, life: 0.24, y: pos.y, alpha: 0.9 });
  for (let i = 0, n = fx.n(9 * k); i < n; i++) {
    const a = (i / n) * TAU + Math.random() * 0.4, sp = 2.6 + Math.random() * 1.8;
    fx.dust.emit({ pos: { x: pos.x + Math.cos(a) * 0.45, y: pos.y - 0.4 + Math.random() * 0.8, z: pos.z + Math.sin(a) * 0.45 }, vel: { x: Math.cos(a) * sp, y: 0.8 + Math.random() * 1.6, z: Math.sin(a) * sp }, life: 0.4, size: 0.13, endSize: 0.04, color: i % 2 ? P.glow : BUIH, gravity: 11, drag: 1, alpha: 0.95 });
  }
}

/** Tumbuh Sekejap (Genderuwo): kepulan debu tebal saat badannya mengecil atau membesar tiba-tiba; k = besar. */
export function kepulUsil(fx, pos, P, k = 1) {
  const cols = [0xf2e4c4, TANAH, P.accent, 0xe0c8a0];
  for (let i = 0, n = fx.n(16 + 8 * k); i < n; i++) {
    const a = Math.random() * TAU, r = 0.25 * k * Math.random(), sp = (0.8 + Math.random() * 1.6) * k;
    fx.dust.emit({ pos: { x: pos.x + Math.cos(a) * r, y: pos.y + 0.15 + Math.random() * 1.1 * k, z: pos.z + Math.sin(a) * r }, vel: { x: Math.cos(a) * sp, y: 0.5 + Math.random() * 1.1 * k, z: Math.sin(a) * sp }, life: 0.4 + Math.random() * 0.25, size: 0.34 * k + 0.1, endSize: 0.75 * k, color: cols[i % 4], alpha: 0.85, drag: 3 });
  }
  fx.add.emit({ pos: { x: pos.x, y: pos.y + 0.8 * k, z: pos.z }, life: 0.15, size: 1.5 * k, endSize: 0.3, color: P.glow, alpha: 0.6 });
  fx.ring({ x: pos.x, y: 0.05, z: pos.z }, 0xe8d2a8, { size: 1.7 * k, life: 0.35, additive: false, alpha: 0.8 });
}

/** Profil ombak yang menggulung ke dalam (jari-jari 1 = dinding luar), dari kaki luar ke bibir ombak lalu ke dalam. */
const PROFIL = [[1.16, 0], [1.05, 0.16], [0.99, 0.36], [0.95, 0.56], [0.88, 0.7], [0.78, 0.74], [0.7, 0.68], [0.68, 0.58], [0.75, 0.6], [0.82, 0.54], [0.86, 0.4], [0.88, 0.2], [0.86, 0]];
const OMBAK_V = `
attribute vec2 aAir;
varying vec2 vAir;
void main() { vAir = aAir; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Air berpita tegas seperti toon: pangkal gelap, badan terang, bibir berbuih, ditambah alur air yang naik.
const OMBAK_F = `
uniform vec3 uDalam, uBadan, uBuih;
uniform float uWaktu, uAlfa;
varying vec2 vAir;
void main() {
  float a = vAir.x, y = vAir.y + 0.045 * sin(a * 9.0 + uWaktu * 5.0) + 0.03 * sin(a * 17.0 - uWaktu * 8.0);
  float alur = sin(a * 24.0 + 1.6 * sin(vAir.y * 5.0 + a * 3.0 - uWaktu * 7.0));
  vec3 c = y < 0.3 ? uDalam : y < 0.68 ? uBadan : uBuih;
  if (y > 0.12 && y < 0.68 && alur > 0.9 - 0.35 * y) c = mix(c, uBuih, 0.7);
  if (y >= 0.68 && y < 0.8 && alur < -0.55) c = uBadan;
  gl_FragColor = vec4(c, uAlfa * (y < 0.3 ? 0.72 : y < 0.68 ? 0.82 : 0.95));
  #include <colorspace_fragment>
}`;

/**
 * Ombak melingkar (Penjaga Gerbang): cincin air yang menggulung ke tengah. Dibuat sekali di awal laga; adegan mengatur
 * skala (jari-jari, tinggi), `waktu`, dan `alfa` lewat aturOmbak. Tanpa garis tepi (efek ilmu).
 */
export function buatOmbak(P) {
  const K = 56, N = PROFIL.length, pos = [], air = [], idx = [];
  for (let i = 0; i <= K; i++) {
    const a = (i / K) * TAU, puncak = 1 + 0.14 * Math.sin(a * 7) + 0.09 * Math.sin(a * 13 + 1);
    PROFIL.forEach(([r, y], j) => { pos.push(Math.sin(a) * r, y * puncak, Math.cos(a) * r); air.push(a, j <= 6 ? y / 0.74 : j <= 8 ? 1 : y / 0.74 * 0.8); });
  }
  for (let i = 0; i < K; i++) for (let j = 0; j < N - 1; j++) { const p = i * N + j, q = p + N; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aAir', new THREE.Float32BufferAttribute(air, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader: OMBAK_V, fragmentShader: OMBAK_F, transparent: true, side: THREE.DoubleSide,
    uniforms: { uDalam: { value: new THREE.Color(P.primary) }, uBadan: { value: new THREE.Color(P.glow) }, uBuih: { value: new THREE.Color(BUIH) }, uWaktu: { value: 0 }, uAlfa: { value: 1 } },
  }));
  m.frustumCulled = false; m.renderOrder = 3;
  return m;
}

/** Ombak di (x, z): jari-jari r, tinggi h (kali), tembus pandang alfa, waktu (dtk) untuk alur airnya. */
export function aturOmbak(o, x, z, r, h, alfa, waktu) {
  o.position.set(x, 0, z); o.scale.set(r, h, r);
  o.material.uniforms.uAlfa.value = alfa; o.material.uniforms.uWaktu.value = waktu;
}

/** Kelapa pecah: serpih sabut & tampuk, tetes air kelapa. */
export function kelapaPecah(fx, pos, P) {
  fx.dust.burst(pos, fx.n(12), { speed: 4, color: P.secondary, life: 0.55, size: 0.13, gravity: 11, drag: 1 });
  fx.dust.burst(pos, fx.n(5), { speed: 3, color: P.accent, life: 0.5, size: 0.11, gravity: 11, drag: 1 });
  fx.dust.burst(pos, fx.n(6), { speed: 3.2, color: BUIH, life: 0.4, size: 0.07, gravity: 12, drag: 1 });
}

/** Kerikil jatuh ke tanah (atau mengenai batang bambu): dua-tiga batu melenting kecil dan debu tipis. */
export function kerikilJatuh(fx, pos, P) {
  fx.dust.burst({ x: pos.x, y: pos.y + 0.05, z: pos.z }, fx.n(4), { speed: 2.2, color: P.weapon, life: 0.4, size: 0.075, gravity: 11, drag: 1 });
  fx.dust.emit({ pos: { x: pos.x, y: pos.y + 0.05, z: pos.z }, vel: { x: 0, y: 0.5, z: 0 }, life: 0.4, size: 0.25, endSize: 0.55, color: TANAH, alpha: 0.4, drag: 2 });
}

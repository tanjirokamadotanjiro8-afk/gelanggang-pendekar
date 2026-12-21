// Rig Banaspati (CLAUDE.md §8): makhluk berwujud api yang digerakkan prosedural, tanpa rig humanoid Quaternius.
// - Bola api melayang: bola halus dengan mahkota lidah api yang tertiup menurut geraknya; warna berjenjang dari inti
//   putih ke tepi biru (semua dari palet). Api tidak diberi garis tepi (CLAUDE.md §3).
// - Wajah di permukaan bola: lubang mata berekor nyala, alis api, mulut lebar tanpa taring (rancangan sendiri, sengaja
//   bukan bentuk hiasan kepala kala).
// - Manusia api (Pamungkas Geni Sungsang): badan dasar `pria` (atau boneka sederhana bila model tidak ada) berbahan api,
//   polos tanpa rincian, berjalan dengan kedua tangan & kedua kaki menghadap ke atas; lidah api keluar dari mulutnya.
// Antarmuka sama dengan ProceduralRig / GltfRig: root, updateFromFighter(dt, f), flash(), setWeapon(), penanda serangan.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { weaponOf } from '../combat/weapons.js';
import { spritePendar, teksturPendar } from '../fx/pendar.js';

const JARI = 0.3;        // jari-jari bola api (m)
const PI = Math.PI;
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const halus = (t) => t * t * (3 - 2 * t);
const dekati = (v, t, dt, laju) => v + (t - v) * (1 - Math.exp(-dt * laju));
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

// ---------- bahan api ----------
const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform float uWaktu;
uniform float uGetar;
#ifdef PANAS
attribute float panas;
#endif
varying vec3 vN;
varying vec3 vV;
varying float vPanas;
varying float vRiak;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #ifdef MANUSIA
  transformed += normal * 0.022; // selubung api: lekuk badan dihaluskan
  #endif
  #include <skinning_vertex>
  #ifdef KOBARAN
  float ky = max(0.0, position.y);
  transformed.x += sin(uWaktu * 7.0 + ky * 9.0 + modelMatrix[3].x * 3.0) * ky * 0.22;
  transformed.z += cos(uWaktu * 6.1 + ky * 8.0 + modelMatrix[3].z * 3.0) * ky * 0.18;
  #endif
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  // Permukaan yang menghadap ke atas ikut menjilat ke atas (badan manusia api).
  float g = sin(wp.x * 31.0 + uWaktu * 9.0) * sin(wp.z * 27.0 - uWaktu * 7.0) * sin(wp.y * 19.0 - uWaktu * 14.0);
  vec3 nw = normalize(mat3(modelMatrix) * objectNormal);
  wp.y += uGetar * max(0.0, nw.y + 0.35) * max(0.0, g) * 1.6;
  wp.xyz += nw * uGetar * 0.25 * g;
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  vN = normalize(transformedNormal);
  vV = -mv.xyz;
  vRiak = sin(wp.y * 26.0 - uWaktu * 13.0 + sin(wp.x * 17.0 + uWaktu * 4.0) * 1.4);
  #if defined( PANAS )
  vPanas = panas;
  #elif defined( MANUSIA )
  vPanas = 1.0 - 0.72 * smoothstep(0.45, 1.75, wp.y); // terpanas di bawah, makin biru ke atas seperti nyala
  #else
  vPanas = 1.0;
  #endif
}`;
const FRAG = /* glsl */`
uniform vec3 uInti;
uniform vec3 uPucat;
uniform vec3 uBiru;
uniform vec3 uTepi;
uniform vec3 uAmbang;
uniform float uKilat;
uniform float uRedup;
varying vec3 vN;
varying vec3 vV;
varying float vPanas;
varying float vRiak;
void main() {
  // Jenjang warna rata (cel): makin menghadap kamera makin panas; ujung lidah api lebih biru; tepi jenjang beriak.
  float f = abs(dot(normalize(vN), normalize(vV))) - (1.0 - vPanas) * 0.62 + vRiak * 0.045 - uRedup * 0.42;
  vec3 c = f > uAmbang.x ? uInti : f > uAmbang.y ? uPucat : f > uAmbang.z ? uBiru : uTepi;
  c *= 1.0 - uRedup * 0.45;
  gl_FragColor = vec4(mix(c, vec3(1.0), clamp(uKilat, 0.0, 1.0)), 1.0);
  #include <colorspace_fragment>
}`;

/** Bahan api berjenjang: inti (aksen), pucat (kulit), biru (utama), tepi (kedua) dari palet. */
function bahanApi(P, defines = {}, ambang = [0.8, 0.5, 0.24]) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, defines,
    uniforms: {
      uWaktu: { value: 0 }, uGetar: { value: 0 }, uKilat: { value: 0 }, uRedup: { value: 0 },
      uInti: { value: new THREE.Color(P.accent) }, uPucat: { value: new THREE.Color(P.skin) },
      uBiru: { value: new THREE.Color(P.primary) }, uTepi: { value: new THREE.Color(P.secondary) },
      uAmbang: { value: new THREE.Vector3(...ambang) },
    },
  });
}

// ---------- bola api ----------
// Lidah mahkota di ruang api (+Y = arah tiupan, +Z = sisi wajah): [azimut°, miring° dari puncak, panjang m, laju, ketajaman 2^n].
const LIDAH = [
  [0, 0, 0.36, 3.1, 4],
  [42, 27, 0.2, 4.3, 5], [116, 30, 0.29, 3.7, 5], [186, 25, 0.33, 4.9, 5], [258, 31, 0.28, 3.3, 5], [322, 28, 0.19, 4.6, 5],
  [82, 60, 0.14, 5.3, 5], [134, 58, 0.2, 4.1, 5], [180, 61, 0.21, 5.7, 5], [228, 58, 0.2, 4.5, 5], [280, 60, 0.14, 5.1, 5],
];

/** Bola api: geometri bola dengan mahkota lidah api yang dihitung ulang tiap frame (siluetnya ikut berkobar). */
class BolaApi {
  constructor(P) {
    let g = new THREE.IcosahedronGeometry(1, 10);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-4);
    const n = g.attributes.position.count;
    this.n = n;
    this.arah = new Float32Array(g.attributes.position.array); // arah satuan tiap verteks
    this.idx = g.index.array;
    this.bobot = LIDAH.map(([az, mi, , , k]) => {
      const a = az * PI / 180, m = mi * PI / 180, T = [-Math.sin(a) * Math.sin(m), Math.cos(m), Math.cos(a) * Math.sin(m)], w = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let c = Math.max(0, this.arah[i * 3] * T[0] + this.arah[i * 3 + 1] * T[1] + this.arah[i * 3 + 2] * T[2]);
        for (let j = 0; j < k; j++) c *= c;
        w[i] = c < 0.002 ? 0 : c;
      }
      return { w, T };
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('panas', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.bahan = bahanApi(P, { PANAS: '' });
    this.mesh = new THREE.Mesh(g, this.bahan);
    this.mesh.frustumCulled = false;
    this.perbarui(0, 1);
  }

  /** t = waktu (dtk), lidah = pengali panjang lidah api. */
  perbarui(t, lidah) {
    const { n, arah, idx } = this, pos = this.geo.attributes.position.array, nor = this.geo.attributes.normal.array, pan = this.geo.attributes.panas.array;
    for (let i = 0, k = 0; i < n; i++, k += 3) {
      const x = arah[k], y = arah[k + 1], z = arah[k + 2];
      const r = JARI * (1 + 0.022 * Math.sin(x * 7 + t * 8) * Math.sin(y * 6 - t * 9)), puncak = y > 0 ? y * y * 0.05 : 0;
      pos[k] = x * r; pos[k + 1] = y * r + puncak * lidah; pos[k + 2] = z * r; pan[i] = puncak;
    }
    for (let j = 0; j < LIDAH.length; j++) {
      const [, , L, laju] = LIDAH[j], { w, T } = this.bobot[j], ph = j * 2.4;
      const len = L * lidah * (0.78 + 0.26 * Math.sin(t * laju * 2.2 + ph) + 0.12 * Math.sin(t * laju * 5.1 + ph * 1.7));
      const bx = 0.42 * Math.sin(t * laju * 1.6 + ph), bz = 0.42 * Math.cos(t * laju * 1.3 + ph * 1.3);
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const u = w[i];
        if (u === 0) continue;
        const e = u * len;
        pos[k] += e * (T[0] * 0.55 + bx * u); pos[k + 1] += e; pos[k + 2] += e * (T[2] * 0.55 + bz * u);
        pan[i] += e;
      }
    }
    for (let i = 0; i < n; i++) pan[i] = 1 - Math.min(1, pan[i] / 0.24);
    nor.fill(0);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz; nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz; nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
    }
    for (let k = 0; k < nor.length; k += 3) { const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1; nor[k] /= l; nor[k + 1] /= l; nor[k + 2] /= l; }
    for (const a of ['position', 'normal', 'panas']) this.geo.attributes[a].needsUpdate = true;
  }
}

// ---------- wajah ----------
/**
 * Wajah api di permukaan bola berjari-jari R: pita-pita yang mengikuti garis tengah (azimut, elevasi dalam rad; azimut
 * positif = kanan makhluk) dengan setengah lebar yang meruncing. atur() mengubah ekspresinya.
 */
class WajahApi {
  constructor(P, R) {
    this.R = R;
    const gelap = new THREE.Color(P.hair).multiplyScalar(0.34), alis = new THREE.Color(P.hair), terang = new THREE.Color(P.accent), lidah = new THREE.Color(P.skin);
    const NU = 12, NV = 4;
    this.NU = NU; this.NV = NV;
    this.pita = [['mata', 1, gelap], ['mata', -1, gelap], ['mulut', 0, gelap], ['lidah', 0, lidah], ['biji', 1, terang], ['biji', -1, terang], ['alis', 1, alis], ['alis', -1, alis]];
    const per = (NU + 1) * (NV + 1), n = per * this.pita.length, col = new Float32Array(n * 3), idx = [];
    this.pita.forEach(([, , w], p) => {
      for (let i = 0; i < per; i++) w.toArray(col, (p * per + i) * 3);
      for (let u = 0; u < NU; u++) for (let v = 0; v < NV; v++) {
        const a = p * per + u * (NV + 1) + v, b = a + NV + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    });
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geo.setIndex(idx);
    this.bahan = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.bahan);
    this.mesh.frustumCulled = false;
    this.atur({ mata: 1, mulut: 0.1, alis: 1, senyum: 0.6, lirik: 0 });
  }

  atur(E) {
    const L = this._akhir;
    if (L && Math.abs(L.mata - E.mata) + Math.abs(L.mulut - E.mulut) + Math.abs(L.alis - E.alis) + Math.abs(L.senyum - E.senyum) + Math.abs(L.lirik - E.lirik) < 0.012) return;
    this._akhir = { ...E };
    const pos = this.geo.attributes.position.array, { NU, NV } = this;
    let k = 0;
    for (const [jenis, s] of this.pita) {
      let garis, lebar, r = this.R;
      if (jenis === 'mata') { // tetes nyala: gemuk di dalam, ekornya tertarik ke luar-atas
        garis = (u) => [s * (0.17 + 0.98 * u), 0.05 + 0.13 * E.alis * (u - 0.3) + 0.36 * u * u];
        lebar = (u) => 0.2 * E.mata * Math.pow(Math.sin(PI * Math.pow(u, 0.62)), 0.8) * (1 - 0.35 * u) + 0.012;
      } else if (jenis === 'biji') { // bara putih di dalam lubang mata
        const c = 0.42 + s * E.lirik * 0.14;
        garis = (u) => [s * (c - 0.075 + 0.15 * u), 0.09 + 0.02 * u];
        lebar = (u) => 0.078 * Math.min(1, E.mata) * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2));
        r *= 1.02;
      } else if (jenis === 'alis') {
        garis = (u) => [s * (0.1 + 0.86 * u), 0.33 - 0.13 * E.alis + (0.16 + 0.17 * E.alis) * u + 0.1 * u * u + (1 - E.mata) * -0.06];
        lebar = (u) => 0.075 * Math.pow(1 - u, 0.7) + 0.008;
        r *= 1.07;
      } else if (jenis === 'mulut') { // lebar, sudutnya melengkung ke atas seperti ujung nyala
        garis = (u) => { const x = 2 * u - 1; return [x * (0.74 - 0.16 * E.mulut), -0.4 - 0.08 * E.mulut + E.senyum * 0.2 * x * x + 0.1 * Math.max(0, Math.abs(x) - 0.75)]; };
        lebar = (u) => (0.03 + 0.23 * E.mulut) * Math.pow(Math.sin(PI * clamp(u, 0.001, 0.999)), 0.6);
      } else { // lidah api di dalam mulut yang terbuka
        garis = (u) => { const x = 2 * u - 1; return [x * 0.36, -0.47 - 0.16 * E.mulut + 0.05 * x * x]; };
        lebar = (u) => 0.13 * clamp01(E.mulut * 1.5 - 0.35) * Math.pow(Math.sin(PI * clamp(u, 0.001, 0.999)), 0.7);
        r *= 1.012;
      }
      for (let iu = 0; iu <= NU; iu++) {
        const u = iu / NU, A = garis(Math.max(0, u - 0.01)), B = garis(Math.min(1, u + 0.01)), C = garis(u);
        const tx = B[0] - A[0], ty = B[1] - A[1], l = Math.hypot(tx, ty) || 1, w = lebar(u);
        for (let iv = 0; iv <= NV; iv++) {
          const v = (iv / NV) * 2 - 1, az = C[0] - (ty / l) * w * v, el = C[1] + (tx / l) * w * v * Math.sign(tx || 1), ce = Math.cos(el);
          pos[k++] = -Math.sin(az) * ce * r; pos[k++] = Math.sin(el) * r; pos[k++] = Math.cos(az) * ce * r;
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

/** Kobaran lepas: nyala berbentuk tetes yang meliuk (kaki, pinggul, punggung manusia api). */
function geoKobaran() {
  const pts = [];
  for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push(new THREE.Vector2(t < 0.28 ? 0.13 * Math.sin((t / 0.28) * PI / 2) : 0.13 * Math.pow(Math.max(0, 1 - (t - 0.28) / 0.72), 1.25), -0.1 + t * 0.62)); }
  return new THREE.LatheGeometry(pts, 9);
}

// ---------- lidah api manusia api ----------
const RUAS = 22, SISI = 11;
/** Lidah api: tabung sepanjang kurva dari mulut ke ujung, menebal menjelang ujung lalu meruncing. */
class LidahApi {
  constructor(P) {
    const n = (RUAS + 1) * SISI, idx = [];
    for (let i = 0; i < RUAS; i++) for (let j = 0; j < SISI; j++) {
      const a = i * SISI + j, b = i * SISI + (j + 1) % SISI, c = a + SISI, d = b + SISI;
      idx.push(a, b, c, b, d, c);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    this.bahan = bahanApi({ ...P, skin: P.weapon }, {}, [0.86, 0.6, 0.3]);
    this.mesh = new THREE.Mesh(this.geo, this.bahan);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false; this.mesh.userData.tampilNanti = true; // tetap ikut game.gambarSekali
  }

  /** titik(s, out) = letak poros pada s 0–1; k = panjang yang sudah menjulur (0–1); tebal = pengali ketebalan. */
  perbarui(titik, k, t, tebal = 1) {
    this.mesh.visible = k > 0.03;
    if (!this.mesh.visible) return;
    const pos = this.geo.attributes.position.array, nor = this.geo.attributes.normal.array, A = _a, B = _b, T = _c, S = _d, N = _e;
    for (let i = 0, q = 0; i <= RUAS; i++) {
      const u = i / RUAS;
      titik(u * k, A); titik(Math.min(1, u + 0.02) * k, B);
      if (i === RUAS) { titik(k * 0.97, T); B.copy(A).multiplyScalar(2).sub(T); }
      T.subVectors(B, A).normalize();
      S.crossVectors(T, UP); if (S.lengthSq() < 1e-6) S.set(1, 0, 0); S.normalize();
      N.crossVectors(S, T);
      const ujung = u > 0.7 ? Math.pow(Math.max(0, 1 - (u - 0.7) / 0.3), 0.75) : 1;
      const r = tebal * Math.min(1, 0.3 + k * 0.9) * (0.036 + 0.05 * halus(clamp01((u - 0.1) / 0.6))) * ujung * (1 + 0.26 * Math.sin(u * 21 - t * 27) + 0.12 * Math.sin(u * 43 - t * 41));
      for (let j = 0; j < SISI; j++) {
        const a = (j / SISI) * PI * 2, cs = Math.cos(a), sn = Math.sin(a);
        const nx = S.x * cs + N.x * sn, ny = S.y * cs + N.y * sn, nz = S.z * cs + N.z * sn;
        nor[q] = nx; pos[q++] = A.x + nx * r; nor[q] = ny; pos[q++] = A.y + ny * r; nor[q] = nz; pos[q++] = A.z + nz * r;
      }
    }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
}

// ---------- manusia api ----------
/** Boneka sederhana dengan nama tulang yang sama (cadangan bila model Quaternius tidak ada). */
function boneka(bahan) {
  const root = new THREE.Group(), J = {};
  const sendi = (n, p, x, y, z) => { const g = new THREE.Group(); g.name = n; g.position.set(x, y, z); p.add(g); J[n] = g; return g; };
  const ruas = (p, r, dx, dy) => { // kapsul dari titik asal ke (dx, dy)
    const l = Math.hypot(dx, dy), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, l - r), 3, 8), bahan);
    m.position.set(dx / 2, dy / 2, 0); m.quaternion.setFromUnitVectors(UP, _a.set(dx, dy, 0).normalize()); p.add(m);
  };
  const pelvis = sendi('pelvis', root, 0, 0.95, 0), s1 = sendi('spine_01', pelvis, 0, 0.12, 0), s2 = sendi('spine_02', s1, 0, 0.13, 0), s3 = sendi('spine_03', s2, 0, 0.13, 0);
  ruas(pelvis, 0.13, 0, 0.1); ruas(s1, 0.12, 0, 0.12); ruas(s2, 0.14, 0, 0.13); ruas(s3, 0.15, 0, 0.1);
  const neck = sendi('neck_01', s3, 0, 0.17, 0), head = sendi('Head', neck, 0, 0.09, 0);
  ruas(neck, 0.055, 0, 0.09);
  const kepala = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), bahan); kepala.position.y = 0.1; head.add(kepala);
  for (const [x, s] of [['l', 1], ['r', -1]]) {
    const cl = sendi('clavicle_' + x, s3, 0.05 * s, 0.1, 0), U = sendi('upperarm_' + x, cl, 0.13 * s, 0, 0), L = sendi('lowerarm_' + x, U, 0.27 * s, 0, 0), H = sendi('hand_' + x, L, 0.25 * s, 0, 0);
    sendi('middle_01_' + x, H, 0.09 * s, 0, 0);
    ruas(U, 0.05, 0.27 * s, 0); ruas(L, 0.042, 0.25 * s, 0); ruas(H, 0.04, 0.12 * s, 0);
    const T = sendi('thigh_' + x, pelvis, 0.1 * s, -0.03, 0), C = sendi('calf_' + x, T, 0, -0.43, 0), F = sendi('foot_' + x, C, 0, -0.42, 0);
    ruas(T, 0.075, 0, -0.43); ruas(C, 0.058, 0, -0.42);
    const tapak = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.13, 3, 8), bahan); tapak.rotation.x = PI / 2; tapak.position.set(0, -0.04, 0.07); F.add(tapak);
    sendi('ball_' + x, F, 0, -0.05, 0.14);
  }
  return { model: root, tulang: J };
}

class ManusiaApi {
  constructor(P, gltf) {
    this.grp = new THREE.Group();
    this.bahan = bahanApi(P, { MANUSIA: '' }, [0.88, 0.62, 0.3]);
    this.bahan.uniforms.uGetar.value = 0.06;
    let model, B = {};
    if (gltf) {
      model = skeletonClone(gltf.scene);
      const mesh = [];
      model.traverse((o) => { if (o.isBone) B[o.name] = o; if (o.isMesh) mesh.push(o); });
      for (const o of mesh) { // badan api polos: mata & alis model tidak dipakai (wajahnya WajahApi)
        if ((o.material?.name || '').toLowerCase() === 'mata' || /brow/i.test(o.name)) o.visible = false;
        else { o.material = this.bahan; o.frustumCulled = false; }
      }
    } else ({ model, tulang: B } = boneka(this.bahan));
    this.model = model; this.tulang = B;
    this.grp.add(model);
    this.ikat = Object.entries(B).map(([, b]) => [b, b.quaternion.clone()]);
    this.grp.updateMatrixWorld(true);
    // Orientasi ikat kepala, telapak tangan, dan kaki (ruang model) sebagai acuan saat badan dibalik.
    this.qIkat = {};
    for (const n of ['Head', 'hand_l', 'hand_r', 'foot_l', 'foot_r']) this.qIkat[n] = B[n].getWorldQuaternion(new THREE.Quaternion());
    this.tPanggul = B.pelvis.getWorldPosition(new THREE.Vector3()).y;
    this.wajah = new WajahApi(P, 0.15);
    this.kepala = new THREE.Group(); this.kepala.add(this.wajah.mesh);
    this.grp.add(this.kepala);
    // Kobaran di telapak kaki (kini di atas), lutut, bahu, punggung, dan rok nyala yang menyelubungi pinggul.
    // [tulang, besar, geser x, y, z (ruang grp)]
    this.bahanKobar = bahanApi(P, { KOBARAN: '' }, [0.84, 0.55, 0.26]);
    const geo = geoKobaran(), rok = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2 + 0.2; rok.push(['pelvis', 0.92 + 0.22 * Math.sin(i * 2.4), Math.sin(a) * 0.135, -0.05 + 0.03 * Math.cos(i * 1.7), Math.cos(a) * 0.115]); }
    this.kobar = [['ball_l', 0.95, 0, 0, 0], ['ball_r', 1.05, 0, 0, 0], ['foot_l', 0.7, 0, 0, 0], ['foot_r', 0.7, 0, 0, 0], ['calf_l', 0.7, 0, 0, 0.03], ['calf_r', 0.7, 0, 0, 0.03],
      ['upperarm_l', 0.72, -0.07, 0, 0], ['upperarm_r', 0.72, 0.07, 0, 0], ['lowerarm_l', 0.6, -0.04, 0, -0.04], ['lowerarm_r', 0.6, 0.04, 0, -0.04],
      ['Head', 0.62, -0.1, 0.02, -0.02], ['Head', 0.62, 0.1, 0.02, -0.02], ['Head', 0.75, 0, 0.02, -0.1], ['spine_02', 0.8, 0.05, 0.02, -0.12], ['spine_03', 0.75, -0.06, 0.02, -0.13], ...rok].map(([n, s, x, y, z]) => {
      const m = new THREE.Mesh(geo, this.bahanKobar); m.frustumCulled = false; this.grp.add(m); return { m, b: B[n], s, x, y, z };
    });
    this.lidah = new LidahApi(P);
    this.grp.add(this.lidah.mesh);
    this.mulut = new THREE.Vector3();
  }

  /** Memutar tulang agar arah tulang → `ujung` menjadi `ke` (ruang grp; grp tegak). */
  _arah(n, ujung, ke) {
    const b = this.tulang[n], u = this.tulang[ujung];
    b.updateWorldMatrix(true, true);
    _a.setFromMatrixPosition(b.matrixWorld); _b.setFromMatrixPosition(u.matrixWorld).sub(_a).normalize();
    this._putar(b, _b, _c.copy(ke).normalize().transformDirection(this.grp.matrixWorld));
  }

  _putar(b, dari, ke) {
    _q.setFromUnitVectors(dari, ke).multiply(b.getWorldQuaternion(_q2));
    b.quaternion.copy(b.parent.getWorldQuaternion(_q2).invert().multiply(_q));
    b.updateMatrixWorld(true);
  }

  /** Orientasi dunia tulang = orientasi ikat yang diputar bersama badan terbalik (+ putaran tambahan `q` di ruang grp). */
  _hadap(n, q) {
    const b = this.tulang[n];
    this.grp.getWorldQuaternion(_q).multiply(q).multiply(this.qIkat[n]);
    b.quaternion.copy(b.parent.getWorldQuaternion(_q2).invert().multiply(_q));
    b.updateMatrixWorld(true);
  }

  /** IK dua tulang: pergelangan ke T (ruang grp), siku ke arah `kutub`. */
  _raih(x, T, kutub) {
    const U = this.tulang['upperarm_' + x], L = this.tulang['lowerarm_' + x], H = this.tulang['hand_' + x];
    U.updateWorldMatrix(true, true);
    const S = _d.setFromMatrixPosition(U.matrixWorld), E = _e.setFromMatrixPosition(L.matrixWorld), W = _f.setFromMatrixPosition(H.matrixWorld);
    const a = S.distanceTo(E), b = E.distanceTo(W), to = _a.copy(T).applyMatrix4(this.grp.matrixWorld).sub(S);
    const d = clamp(to.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3); to.normalize();
    const s = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - s * s));
    const p = _b.copy(kutub).transformDirection(this.grp.matrixWorld); p.addScaledVector(to, -p.dot(to)).normalize();
    const siku = p.multiplyScalar(h).addScaledVector(to, s);          // relatif bahu
    const tujuan = to.clone().multiplyScalar(d).add(S), eBaru = siku.clone().add(S);
    this._putar(U, E.clone().sub(S).normalize(), siku.normalize());
    L.updateWorldMatrix(true, true);
    const E2 = new THREE.Vector3().setFromMatrixPosition(L.matrixWorld), W2 = new THREE.Vector3().setFromMatrixPosition(H.matrixWorld);
    this._putar(L, W2.sub(E2).normalize(), tujuan.sub(eBaru).normalize());
  }

  /**
   * G (dari adegan Geni Sungsang): { wujud 0–1, jalan: fase langkah tangan (rad), langkah: panjang langkah (m), condong,
   * lidah 0–1, ujung: Vector3 dunia, kibas: ayunan samping, ayun: lengkung ke atas/bawah (−1..1), kilat }.
   */
  perbarui(t, G, root) {
    const w = clamp01(G.wujud), g = this.grp;
    g.visible = w > 0.02;
    if (!g.visible) return;
    const m = this.model, B = this.tulang, ph = G.jalan || 0, st = G.langkah ?? 0.3, sn = Math.sin(ph), cs = Math.cos(ph);
    for (const [b, q] of this.ikat) b.quaternion.copy(q);
    // Muncul: membesar dari gumpalan api.
    const k = halus(w);
    g.scale.set(0.25 + 0.75 * k, 0.05 + 0.95 * k, 0.25 + 0.75 * k);
    // Terbalik: diputar 180° pada sumbu depan (dada tetap menghadap lawan), panggul di atas, sedikit condong ke depan.
    const condong = (G.condong ?? 0) + 0.16, goyang = sn * 0.09;
    m.rotation.set(condong, 0, PI + goyang, 'XYZ');
    const tinggi = 1.0 + 0.03 * Math.abs(cs);
    _a.set(0, this.tPanggul, 0).applyEuler(m.rotation);
    m.position.set(-_a.x + sn * 0.05, tinggi - _a.y, -_a.z - 0.02);
    g.updateMatrixWorld(true);
    // Punggung melenting, kaki terayun bergantian di atas; telapak kaki menghadap langit.
    _q.setFromAxisAngle(_a.set(1, 0, 0), -0.12);
    for (const n of ['spine_01', 'spine_02', 'spine_03']) if (B[n]) { B[n].getWorldQuaternion(_q2); const q = _q.clone().multiply(_q2); B[n].quaternion.copy(B[n].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); B[n].updateMatrixWorld(true); }
    for (const [x, s] of [['l', 1], ['r', -1]]) {
      const o = -s; // badan terbalik: sisi kiri tubuh berada di −X
      this._arah('thigh_' + x, 'calf_' + x, _d.set(o * 0.42, 1, 0.2 * s * sn + 0.1));
      this._arah('calf_' + x, 'foot_' + x, _d.set(o * -0.12, 1, -0.55 + 0.35 * s * sn));
      this._hadap('foot_' + x, _q.setFromEuler(new THREE.Euler(-0.25 + 0.2 * s * sn, 0, PI)).clone());
      // Tangan melangkah bergantian: menapak lalu diangkat ke depan.
      const f = ph + (x === 'l' ? 0 : PI), z = Math.cos(f) * st * 0.5, naik = Math.max(0, Math.sin(f)) * 0.15 * Math.min(1, st / 0.3);
      this._raih(x, _d.set(o * 0.27, 0.075 + naik, 0.06 + z).clone(), new THREE.Vector3(o * 0.9, 0.1, -0.5));
      const H = B['hand_' + x], jari = B['middle_01_' + x];
      if (jari) { // telapak rata di tanah, jari ke depan-luar
        H.updateWorldMatrix(true, true);
        _a.setFromMatrixPosition(H.matrixWorld); _b.setFromMatrixPosition(jari.matrixWorld).sub(_a).normalize();
        this._putar(H, _b, _c.set(o * 0.45, -0.1 - naik * 1.5, 1).normalize().transformDirection(g.matrixWorld));
      }
    }
    // Kepala: wajah (terbalik) menatap lawan.
    this._hadap('Head', _q.setFromEuler(new THREE.Euler(-0.12 - 0.25 * (G.lidah || 0), 0.12 * sn, PI)).clone());
    const H = B.Head;
    H.getWorldPosition(_a); g.worldToLocal(_a);
    this.kepala.position.set(_a.x, _a.y - 0.1, _a.z + 0.012);
    this.kepala.rotation.set(-0.12 - 0.25 * (G.lidah || 0), 0.12 * sn, PI);
    this.kepala.scale.set(0.86, 1.02, 1);
    this.wajah.atur({ mata: 1.1, mulut: 0.25 + 0.75 * clamp01((G.lidah || 0) * 3), alis: 1, senyum: 0.8, lirik: 0 });
    for (const o of this.kobar) {
      if (!o.b) continue;
      o.b.getWorldPosition(_a); g.worldToLocal(_a);
      o.m.position.set(_a.x + o.x, _a.y + o.y, _a.z + o.z);
      const h = o.s * (0.85 + 0.25 * Math.sin(t * 11 + o.s * 17 + o.x * 30));
      o.m.scale.set(o.s * 0.9, h, o.s * 0.9);
    }
    // Lidah api: dari mulut ke ujung (dunia → ruang grp), meliuk dan mengibas.
    const M = this.mulut.set(0, -0.06, 0.125).applyEuler(this.kepala.rotation).add(this.kepala.position);
    if (G.lidah > 0.03 && G.ujung) {
      const U = g.worldToLocal(_f.copy(G.ujung)).clone(), jarak = Math.max(0.3, Math.hypot(U.x - M.x, U.z - M.z)), kb = G.kibas || 0, ay = G.ayun || 0;
      const P1 = new THREE.Vector3(M.x - kb * 0.35, Math.max(0.12, M.y + 0.05 - ay * 0.35), M.z + jarak * 0.35), P2 = new THREE.Vector3(U.x + kb * 0.7, Math.max(0.15, U.y - 0.3 + ay * 1.0), U.z - jarak * 0.3);
      this.lidah.perbarui((s, out) => {
        const a = 1 - s, liuk = Math.sin(s * 9 - t * 15) * 0.08 * s;
        out.set(0, 0, 0).addScaledVector(M, a * a * a).addScaledVector(P1, 3 * a * a * s).addScaledVector(P2, 3 * a * s * s).addScaledVector(U, s * s * s);
        out.x += liuk; out.y += Math.cos(s * 9 - t * 14) * 0.07 * s;
      }, clamp01(G.lidah), t, 1.1 + (G.kilat || 0) * 0.7);
    } else this.lidah.mesh.visible = false;
    for (const b of [this.bahan, this.bahanKobar, this.lidah.bahan]) { b.uniforms.uWaktu.value = t; b.uniforms.uKilat.value = Math.max(G.kilat || 0, (1 - w) * 0.9); }
  }

  dispose() {
    for (const b of [this.bahan, this.bahanKobar, this.lidah.bahan, this.wajah.bahan]) b.dispose();
    this.lidah.geo.dispose(); this.wajah.geo.dispose(); this.kobar[0].m.geometry.dispose();
  }
}

// ---------- rig ----------
const DIAM = { x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1, lidah: 1, mulut: 0.08, mata: 1, alis: 1, senyum: 0.6, lirik: 0, redup: 0, angguk: 0, toleh: 0, miring: 0, laju: 14 };

export class ApiRig {
  /** opts.gltf = model dasar `pria` untuk wujud manusia api (boleh kosong: boneka sederhana). */
  constructor(def, palette, opts = {}) {
    this.def = def; this.palette = palette;
    this.weapon = weaponOf(def);
    this.isApi = true;
    this.materials = [];
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    this.time = Math.random() * 10; this.flashT = 0;
    this.gltf = opts.gltf || null;
    // Bola + wajah dalam satu kelompok yang digerakkan pose.
    this.kepala = new THREE.Group(); this.body.add(this.kepala);
    this.api = new BolaApi(palette);
    this.wajah = new WajahApi(palette, JARI * 1.03);
    this.kepala.add(this.api.mesh, this.wajah.mesh);
    this.tinggi = def.melayang?.tinggi ?? 1.05;
    this.ayun = def.melayang?.ayun ?? 0.06;
    // Penanda yang dipakai kode bersama: "tangan" = sisi bola, jejak pukulan = pusat bola, mulut = titik lepas api.
    const titik = (n, x, y, z) => { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); this.kepala.add(o); return o; };
    this.j = { handR: titik('sisiKanan', -JARI * 0.8, 0, 0.05), handL: titik('sisiKiri', JARI * 0.8, 0, 0.05), chest: this.kepala };
    this.weaponBase = this.weaponBaseL = titik('weaponBase', 0, -JARI * 0.62, 0);
    this.weaponTip = this.weaponTipL = titik('weaponTip', 0, JARI * 0.8, 0);
    this.throwHand = titik('mulut', 0, -JARI * 0.4, JARI);
    this.headAnchor = this.kepala;
    this.weaponGroup = this.weaponGroupL = null; this.weaponMaterials = []; this.weaponTris = 0;
    this.footTip = this.footBase = null;
    this._cahaya();
    this.P = { ...DIAM, y: this.tinggi };
    this.tiup = new THREE.Vector3(0, 1, 0);
    this.lalu = null; this.lajuDunia = new THREE.Vector3();
    this._letak();
  }

  /** Bayangan cakram kecil, genangan cahaya di tanah, dan pendar di sekeliling bola (semua anak `blob`). */
  _cahaya() {
    const g = this.blob = new THREE.Group(), P = this.palette;
    this.bayang = new THREE.Mesh(new THREE.CircleGeometry(0.3, 18), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false, fog: false }));
    this.bayang.rotation.x = -PI / 2; this.bayang.position.y = 0.02; this.bayang.renderOrder = 1; g.add(this.bayang);
    this.genang = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: P.glow, map: teksturPendar(), transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.genang.rotation.x = -PI / 2; this.genang.position.y = 0.025; this.genang.renderOrder = 1; g.add(this.genang);
    this.halo = spritePendar(P.primary, 0.5); this.halo.renderOrder = 2; g.add(this.halo);
    this.root.add(g);
  }

  setWeapon() { /* makhluk tidak memakai senjata */ }
  flash(s = 1) { this.flashT = Math.max(this.flashT, s); }
  worldPos(obj, target) { return obj.getWorldPosition(target); }

  /** Sasaran pose menurut keadaan petarung. x = kanan, y = tinggi pusat bola di atas kaki, z = depan (m). */
  _sasaran(f, fr) {
    const T = { ...DIAM }, t = this.time, H = this.tinggi;
    T.y = H + Math.sin(t * 2.7) * this.ayun; T.x = Math.sin(t * 1.3) * 0.03;
    T.lidah = 1 + 0.08 * Math.sin(t * 3.3);
    if (Math.sin(t * 0.83) > 0.985) T.mata = 0.1; // berkedip
    const g = (v) => { T.sx *= v; T.sy *= v; T.sz *= v; };
    switch (f.state) {
      case 'walk': T.angguk = 0.12; break;
      case 'run': T.angguk = 0.3; T.sz = 1.14; T.sx = T.sy = 0.96; T.lidah = 1.25; T.mata = 0.85; break;
      case 'lesat': T.y = H - 0.04; T.sz = 1.65; T.sx = T.sy = 0.76; T.lidah = 1.9; T.mata = 0.6; T.laju = 40; T.toleh = this._lihatArah(f); break;
      case 'attack': this._serang(f, fr, T, g); break;
      case 'block': g(0.88); T.y = H - 0.05; T.mata = 0.14; T.mulut = 0; T.lidah = 0.55; T.redup = 0.12; T.z = -0.08; T.angguk = 0.25; T.laju = 26; break;
      case 'blockstun': g(0.84); T.y = H - 0.05; T.mata = 0.08; T.mulut = 0; T.lidah = 0.4; T.redup = 0.2; T.z = -0.14; T.x = Math.sin(t * 60) * 0.03; T.laju = 40; break;
      case 'stagger': case 'knockback': case 'parried': {
        const k = f.stunTotal ? clamp01(f.stun / f.stunTotal) : 0.5;
        T.mata = 0.12; T.alis = -0.6; T.senyum = -0.7; T.mulut = 0.45 * k; T.redup = 0.28 * k; T.lidah = 0.6; T.angguk = -0.45 * k; T.miring = Math.sin(t * 26) * 0.14 * k;
        T.sz = 1 - 0.22 * k; T.sx = 1 + 0.12 * k; T.y = H - 0.08 * k; T.laju = 34; break;
      }
      case 'launch': case 'koAir': T.y = Math.max(0.45, H - 0.5); g(0.82); T.redup = 0.35; T.lidah = 0.7; T.mata = 0.08; T.alis = -0.8; T.senyum = -0.8; T.mulut = 0.5; T.angguk = -t * 9 % (PI * 2); T.laju = 22; T.putarBebas = true; break;
      case 'knockdown': T.y = 0.24; g(0.62); T.sy *= 0.82; T.redup = 0.62; T.lidah = 0.4 + 0.1 * Math.sin(t * 9); T.mata = 0.06; T.alis = -0.7; T.senyum = -0.6; T.mulut = 0; T.laju = 16; break;
      case 'getup': { const k = clamp01(fr / Math.max(1, f.bangunFrame)); T.y = lerp(0.24, H, halus(k)); g(lerp(0.62, k > 0.7 ? 1.12 : 1, halus(k))); T.redup = 0.62 * (1 - k); T.lidah = 0.5 + 1.1 * k; T.mata = k; T.laju = 24; break; }
      case 'ko': T.y = 0.16; g(0.36); T.redup = 0.9; T.lidah = 0.3; T.mata = 0.05; T.alis = -1; T.senyum = -0.8; T.mulut = 0; T.laju = 5; break;
      case 'defeat': T.y = 0.62; g(0.8); T.redup = 0.45; T.lidah = 0.5; T.alis = -1; T.senyum = -1; T.mata = 0.5; T.angguk = 0.35; break;
      case 'victory': T.y = H + 0.3 + Math.sin(t * 5) * 0.08; g(1.08); T.lidah = 1.55; T.mulut = 0.55 + 0.35 * Math.sin(t * 11); T.mata = 0.8; T.senyum = 1; T.angguk = -0.2; T.miring = Math.sin(t * 5) * 0.16; break;
      case 'held': g(0.9); T.sx *= 0.9; T.y = H - (f.heldTurun || 0); T.mata = 0.1; T.alis = -0.8; T.senyum = -0.8; T.mulut = 0.7; T.lidah = 0.7; T.x = Math.sin(t * 40) * 0.02; T.angguk = -(f.heldTilt || 0) * 0.5; T.laju = 40; break;
      case 'ultimate': T.lidah = 1.5; T.senyum = 1; T.mulut = 0.3; T.mata = 1.15; break;
      default: break;
    }
    return T;
  }

  /** Wajah menghadap arah Lesat (dibatasi ±75° dari arah hadap). */
  _lihatArah(f) {
    if (!f.lesat) return 0;
    const a = Math.atan2(f.lesat.x, f.lesat.z) - f.yaw;
    return clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.3, 1.3);
  }

  /** Serangan: bola bergerak menurut fase (ancang-ancang, aktif, pemulihan); letaknya mengikuti hitbox di data. */
  _serang(f, fr, T, g) {
    if (!f.ph) return;
    const { st, ac, rc } = f.ph, H = this.tinggi, a = clamp01((fr + 1) / st), b = clamp01((fr - st) / Math.max(1, ac - 1)), c = clamp01((fr - st - ac) / Math.max(1, rc));
    const aktif = fr >= st, pulih = fr >= st + ac, balik = pulih ? 1 - halus(c) : 1, d = f.move?.hitbox?.offset?.[2] ?? 0.9;
    T.laju = 46; T.mata = 0.9;
    const susun = (dari, ke, akhir) => { // ancang (0 → dari), aktif (ke → akhir), pulih (akhir → 0)
      if (!aktif) { const k = halus(a); for (const p of ['x', 'y', 'z']) T[p] += (dari[p] || 0) * k; } else for (const p of ['x', 'y', 'z']) T[p] += lerp(ke[p] || 0, akhir[p] || 0, b) * balik;
    };
    switch (f.moveId) {
      case 'light1': case 'light2': {
        const s = f.moveId === 'light1' ? 1 : -1;
        susun({ x: 0.42 * s, y: 0.06 * s, z: -0.24 }, { x: 0.34 * s, y: -0.02 * s, z: d * 0.86 }, { x: -0.36 * s, y: 0.06 * (s - 1), z: d });
        T.toleh = (aktif ? lerp(-0.5, 0.7, b) * balik : -0.4 * a) * s; T.miring = 0.5 * s * (aktif ? balik * (1 - 2 * b) : a);
        if (aktif && !pulih) { T.sx = 1.3; T.sz = 0.94; T.sy = 0.9; }
        T.mulut = aktif ? 0.35 * balik : 0.1; T.lidah = 1.35;
        break;
      }
      case 'light3':
        susun({ y: 0.34, z: -0.3 }, { y: 0.02, z: d }, { y: -0.08, z: d + 0.06 });
        T.mulut = aktif ? (pulih ? 0.05 : 1 - b * 0.95) : 0.2 + 0.8 * a; g(aktif ? 1 + 0.3 * balik : 1 + 0.12 * a); T.angguk = aktif ? 0.25 * balik : -0.3 * a; T.lidah = 1.5;
        break;
      case 'heavy':
        susun({ y: 0.05, z: -0.5 }, { z: d * 0.8 }, { z: d });
        if (!aktif) { g(1 - 0.24 * a); T.lidah = 1 - 0.55 * a; T.mata = 1 - 0.55 * a; T.mulut = 0; T.x += Math.sin(this.time * 70) * 0.012 * a; } else { T.sz = 1 + 0.78 * balik; T.sx = T.sy = 1 - 0.16 * balik; T.lidah = 1 + balik; T.mulut = 0.85 * balik; }
        break;
      case 'air':
        susun({ z: -0.12 }, { z: d * 0.8 }, { z: d });
        T.sz = 1.5; T.sx = T.sy = 0.88; T.miring = aktif ? PI * 2 * halus(b) : 0; T.lidah = 1.8; T.mulut = 0.6 * balik; if (aktif) T.putarBebas = true;
        break;
      case 'ranged':
        susun({ y: 0.06, z: -0.22 }, { z: 0.2 }, { z: 0.24 });
        if (!aktif) { T.sx = 1 + 0.2 * a; T.sy = 1 + 0.1 * a; T.mulut = 0.04; T.mata = 0.7; } else T.mulut = 0.95 * balik;
        T.angguk = aktif ? 0.1 : -0.15 * a;
        break;
      case 'jurus': // Semburan: berputar sekali sambil menghimpun api, lalu menyemburkannya
        susun({ y: 0.22, z: -0.1 }, { y: 0.16, z: 0.1 }, { y: 0.14, z: 0.05 });
        T.toleh = aktif ? 0 : PI * 2 * halus(a); T.putarBebas = !aktif; g(aktif ? 1 + 0.08 * balik : 1 + 0.16 * a); T.lidah = 1.8; T.mulut = aktif ? balik : 0.15; T.mata = 1.15;
        break;
      default: break;
    }
    T.y = Math.max(0.3, T.y);
  }

  updateFromFighter(dt, f) {
    this.time += dt;
    if (f.stateFrame !== this._fr || f.state !== this._st) { this._sub = 0; this._fr = f.stateFrame; this._st = f.state; } else this._sub += dt;
    const T = this._sasaran(f, f.stateFrame + Math.min(0.999, this._sub * 60)), P = this.P;
    // Saat bertarung wajah menoleh ke kamera agar terbaca dari samping (saat menyerang lebih sedikit: menatap sasaran).
    const cam = f.game?.mode === 'fight' && !f.game.ultimate ? f.game.camera?.cam : null;
    if (cam && !T.putarBebas) {
      const kn = (cam.position.x - f.pos.x) * -Math.cos(f.yaw) + (cam.position.z - f.pos.z) * Math.sin(f.yaw);
      T.toleh += (['attack', 'lesat'].includes(f.state) ? 0.4 : 0.72) * clamp(kn / 3, -1, 1);
    }
    for (const k of Object.keys(DIAM)) {
      if (k === 'laju') continue;
      if (T.putarBebas && (k === 'toleh' || k === 'miring' || k === 'angguk')) P[k] = T[k];
      else P[k] = dekati(P[k], T[k], dt, T.laju);
    }
    if (!T.putarBebas) for (const k of ['toleh', 'miring', 'angguk']) if (Math.abs(P[k]) > PI) P[k] -= Math.sign(P[k]) * PI * 2;
    const G = this.geni;
    if (G) { P.y = this.tinggi + (G.bolaNaik || 0); }
    this._letak(G);
    this.root.updateMatrixWorld(true);
    // Arah tiupan lidah api: ke atas, terseret berlawanan dengan gerak bola di dunia.
    const p = this.kepala.getWorldPosition(_a);
    if (!this.lalu) this.lalu = p.clone();
    if (dt > 1e-5) {
      _b.subVectors(p, this.lalu).divideScalar(dt);
      if (_b.lengthSq() > 20 * 20) _b.setLength(_b.lengthSq() > 60 * 60 ? 0.001 : 20); // pindah tempat (awal ronde): tanpa seretan
      this.lajuDunia.lerp(_b, 1 - Math.exp(-dt * 18));
      this.lalu.copy(p);
    }
    _c.set(-this.lajuDunia.x * 0.15, 1 - clamp(this.lajuDunia.y * 0.1, -1, 0.6), -this.lajuDunia.z * 0.15).normalize();
    this.tiup.lerp(_c, 1 - Math.exp(-dt * 14)).normalize();
    this.kepala.getWorldQuaternion(_q).invert();
    this.api.mesh.quaternion.setFromUnitVectors(UP, _b.copy(this.tiup).applyQuaternion(_q).normalize());
    this.api.perbarui(this.time, P.lidah * (G?.lidahBola ?? 1));
    this.wajah.atur(P);
    if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt * 6);
    const U = this.api.bahan.uniforms;
    U.uWaktu.value = this.time; U.uRedup.value = P.redup; U.uKilat.value = Math.max(this.flashT * 0.85, G?.kilatBola || 0);
    if (G && G.wujud > 0 && this.manusia?.grp.parent !== this.body) this.body.add(this.siapkan());
    else if (!G) this.manusia?.grp.removeFromParent();
    if (G) this.manusia?.perbarui(this.time, G, this.root);
    const bola = G ? G.bola ?? 1 : 1;
    // Cahaya: genangan di tanah & pendar mengikuti terang api; bayangan tetap di tanah.
    const naik = this.root.position.y, terang = (1 - P.redup * 0.8) * (0.92 + 0.08 * Math.sin(this.time * 17)), k = G ? Math.max(bola, G.wujud * 1.35) : 1;
    this.bayang.position.y = 0.02 - naik; this.genang.position.y = 0.025 - naik;
    this.bayang.position.x = this.genang.position.x = this.halo.position.x = this.kepala.position.x;
    this.bayang.position.z = this.genang.position.z = this.halo.position.z = this.kepala.position.z;
    const jauh = 1 / (1 + Math.max(0, naik + P.y - this.tinggi) * 0.6);
    this.bayang.scale.setScalar(jauh * k); this.genang.scale.setScalar(k * jauh); this.genang.material.opacity = 0.55 * terang * jauh;
    this.halo.position.y = G && G.wujud > 0.5 ? 0.95 : this.kepala.position.y; this.halo.scale.setScalar(1.75 * k * Math.max(P.sx, P.sz)); this.halo.material.opacity = 0.42 * terang;
    if (this.ekstra) this.ekstra(f);
  }

  /** Wujud manusia api (dibuat sekali, dipasang di badan hanya selama Pamungkas). Dipanggil di awal laga oleh siapkanMakhluk. */
  siapkan() { return (this.manusia ??= new ManusiaApi(this.palette, this.gltf)).grp; }

  _letak(G = null) {
    const P = this.P, K = this.kepala, b = G ? Math.max(0.0001, G.bola ?? 1) : 1;
    K.position.set(-P.x, P.y, P.z); // kanan makhluk = −X
    K.rotation.set(P.angguk, -P.toleh, -P.miring, 'YXZ');
    K.scale.set(P.sx * b, P.sy * b, P.sz * b);
    K.visible = b > 0.02;
  }

  /** Dipanggil saat rig dilepas dari arena. */
  dispose() {
    this.api.geo.dispose(); this.api.bahan.dispose(); this.wajah.geo.dispose(); this.wajah.bahan.dispose();
    this.manusia?.dispose();
  }
}

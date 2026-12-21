// Bagian tubuh & perlengkapan makhluk cerita rakyat (CLAUDE.md §6 & §8), dipasang lewat daftar `pakaian` di
// characters.json seperti pakaian pendekar (pakaian.js): perut, wajahButo, mataMelotot, taring, rambutGimbal, lumut,
// gelangAkar, ikatAkar. Bentuknya rancangan sendiri dari bahan hutan (akar, lumut, kulit kayu); wajahnya bukan salinan
// ragam hias kala, topeng, wayang, atau tokoh dari karya mana pun.
import * as THREE from 'three';
import { TAU, V, UP, FWD, LEFT, clamp01, lerp, smooth, TORSO, Piece, ellipsoid, cone, headFrame, headReach, pathTube } from './bentukBadan.js';

/** Bilangan acak tetap 0–1 dari n (bentuk sama di setiap perangkat). */
const acak = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const putar = (axis, a) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const arahkan = (d) => new THREE.Quaternion().setFromUnitVectors(UP, V().copy(d).normalize());

/** Titik acuan wajah: tinggi dari sendi Head (m, ruang ikat). */
const MATA = 0.1, ALIS = 0.137, HIDUNG = 0.057, MULUT = 0.02, DAGU = -0.018;

/** Perut besar: elips di depan perut yang mengikuti pinggul (bawah) sampai dada (atas), dengan pusar. */
function perut(S, it, L) {
  const J = S.J, I = S.idx, kulit = new Piece(L), pusar = new Piece({ ...L, warna: it.warnaPusar || 'rambut', tanpaGaris: true });
  const k = it.ukuran ?? 1, y0 = J.pelvis.y, y1 = J.spine_02.y;
  const c = V(0, lerp(y0, y1, 0.62), 0.012);
  const w = (p) => {
    const t = clamp01((p.y - y0) / (y1 - y0)); // 0 = pinggul, 1 = dada bawah
    return t < 0.5 ? [[I.pelvis, 1 - t * 2], [I.spine_01, t * 2]] : [[I.spine_01, 2 - t * 2], [I.spine_02, t * 2 - 1]];
  };
  ellipsoid(kulit, c, 0.178 * k, 0.19 * k, 0.168 * k, w, 18, 12);
  ellipsoid(pusar, V(0, c.y - 0.035 * k, c.z + 0.163 * k), 0.011, 0.014, 0.006, w, 8, 5);
  return [kulit, pusar];
}

/** Wajah: alis menonjol, hidung pesek lebar, tulang pipi, bibir atas, dan rahang bawah yang maju dengan mulut menganga. */
function wajahButo(S, it, L) {
  const b = S.idx.Head, y = S.J.Head.y, kulit = new Piece(L), gelap = new Piece({ ...L, warna: it.warnaMulut || 'rambut', tanpaGaris: true });
  for (const sx of [1, -1]) {
    ellipsoid(kulit, V(sx * 0.044, y + ALIS, 0.074), 0.05, 0.015, 0.03, b, 10, 6, putar(FWD, sx * 0.3));
    ellipsoid(kulit, V(sx * 0.066, y + 0.05, 0.044), 0.027, 0.03, 0.038, b, 10, 7);
    ellipsoid(kulit, V(sx * 0.026, y + HIDUNG - 0.005, 0.104), 0.018, 0.015, 0.02, b, 8, 6);
    ellipsoid(gelap, V(sx * 0.016, y + HIDUNG - 0.014, 0.124), 0.007, 0.005, 0.006, b, 6, 4);
  }
  ellipsoid(kulit, V(0, y + 0.1, 0.092), 0.014, 0.036, 0.016, b, 8, 6);
  ellipsoid(kulit, V(0, y + HIDUNG, 0.116), 0.028, 0.02, 0.024, b, 10, 7);
  ellipsoid(kulit, V(0, y + 0.036, 0.074), 0.062, 0.012, 0.042, b, 12, 6);
  ellipsoid(kulit, V(0, y + DAGU, 0.058), 0.08, 0.034, 0.064, b, 14, 8);
  ellipsoid(gelap, V(0, y + MULUT, 0.07), 0.064, 0.019, 0.05, b, 12, 6);
  return [kulit, gelap];
}

/** Mata melotot: bola mata besar menonjol, iris berwarna cahaya ilmu, biji mata kecil menatap lurus ke depan. */
function mataMelotot(S, it, L) {
  const b = S.idx.Head, y = S.J.Head.y + MATA, r = it.ukuran ?? 0.03;
  const bola = new Piece(L), iris = new Piece({ ...L, warna: it.warnaIris || 'ilmu', tanpaGaris: true }), biji = new Piece({ ...L, warna: it.warnaBiji || 'rambut', tanpaGaris: true });
  for (const sx of [1, -1]) {
    const c = V(sx * (it.jarak ?? 0.041), y, 0.074), d = V(sx * 0.05, -0.05, 1).normalize(), q = arahkan(d);
    ellipsoid(bola, c, r, r, r, b, 14, 10);
    ellipsoid(iris, V().copy(c).addScaledVector(d, r * 0.72), r * 0.5, r * 0.34, r * 0.5, b, 10, 6, q);
    ellipsoid(biji, V().copy(c).addScaledVector(d, r * 0.95), r * 0.2, r * 0.14, r * 0.2, b, 8, 5, q);
  }
  return [bola, iris, biji];
}

/** Taring: sepasang besar melengkung ke atas dari rahang bawah, sepasang di bibir atas, dan gigi kecil di antaranya. */
function taring(S, it, L) {
  const pc = new Piece(L), b = S.idx.Head, y = S.J.Head.y, len = it.panjang ?? 0.08, w = () => [[b, 1]];
  const gading = (p0, arah, n, r, lengkung) => {
    const a = V(...arah).normalize(), pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V(...p0).addScaledVector(a, n * t).add(V(...lengkung).multiplyScalar(t * t))); }
    pathTube(pc, pts, (t) => r * (0.12 + 0.88 * Math.pow(1 - t, 0.75)), 7, w);
  };
  for (const sx of [1, -1]) {
    gading([sx * 0.05, y - 0.004, 0.092], [sx * 0.42, 1, 0.34], len, 0.0155, [-sx * 0.02, 0.004, -0.012]);
    gading([sx * 0.03, y + 0.036, 0.1], [sx * 0.05, -1, 0.1], 0.026, 0.008, [0, 0, -0.004]);
    cone(pc, V(sx * 0.01, y + 0.004, 0.11), V(0, 1, 0), 0.015, 0.0075, b, 5);
    cone(pc, V(sx * 0.03, y + 0.004, 0.103), V(0, 1, 0), 0.018, 0.0085, b, 5);
  }
  return [pc];
}

/**
 * Rambut gimbal: helai tebal menggumpal dari kulit kepala, menjuntai di samping & belakang sampai bahu dan punggung
 * (tidak menutup wajah). Pangkal kaku pada Head, ujung ikut dada (spine_03); dijaga di luar leher & bahu.
 */
function rambutGimbal(S, it, L) {
  const pc = new Piece(L), J = S.J, I = S.idx, hf = headFrame(S);
  const n = it.jumlah ?? 20, len = it.panjang ?? 0.34, r0 = it.tebal ?? 0.019, K = 24;
  const badan = S.set(['Head', 'neck_01', 'spine_03', 'spine_02', 'clavicle_l', 'clavicle_r']);
  const c = V(0, hf.c.y - 0.01, hf.c.z), cache = new Map();
  /** Jarak terluar badan dari poros tegak pada tinggi y ke arah azimut a (0 = depan). */
  const luar = (y, a) => {
    const j = Math.round(y / 0.03);
    if (!cache.has(j)) cache.set(j, S.section(V(0, j * 0.03, c.z), UP, FWD, LEFT, -0.03, 0.03, K, badan, 0.03));
    const R = cache.get(j), f = ((a / TAU) % 1 + 1) % 1 * K, k = Math.floor(f);
    return lerp(R[k % K], R[(k + 1) % K], f - k);
  };
  for (let i = 0; i < n; i++) {
    const baris = i % 3, u = (i + 0.5) / n;
    const a = (u * 2 - 1) * Math.PI * 0.67 + Math.PI + (acak(i) - 0.5) * 0.16;       // azimut: belakang ±120°
    const el = [0.95, 0.5, 0.15][baris] + (acak(i + 40) - 0.5) * 0.14;               // tiga baris: ubun-ubun → atas telinga
    const d = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
    const p0 = V().copy(c).addScaledVector(d, headReach(S, hf, c, d, 0.25) - 0.012);
    const L0 = len * (0.72 + 0.5 * acak(i + 80)) + Math.max(0, p0.y - c.y) * 0.9;
    const r = r0 * (0.8 + 0.45 * acak(i + 120)), h0 = Math.hypot(p0.x, p0.z - c.z), mekar = 0.035 + 0.06 * acak(i + 160);
    const pts = [], M = 9;
    for (let j = 0; j <= M; j++) {
      const t = j / M, y = p0.y + 0.03 * Math.sin(Math.PI * Math.min(1, t * 2.4)) * (baris === 0 ? 1.4 : 0.7) - L0 * Math.pow(t, 1.3);
      const h = Math.max(h0 + mekar * (1 - (1 - t) * (1 - t)) + Math.sin(t * 9 + i) * 0.006, j < 2 ? 0 : luar(y, a) + r + 0.004);
      const aa = a + Math.sin(t * 5 + i * 2.1) * 0.06 * t;
      pts.push(V(Math.sin(aa) * h, y, c.z + Math.cos(aa) * h));
    }
    pathTube(pc, pts, (t) => r * (1 + 0.2 * Math.sin(t * 26 + i * 1.7)) * (t < 0.7 ? 1 : lerp(1, 0.35, (t - 0.7) / 0.3)), 6, (p, j) => {
      const t = smooth(0.25, 1, j / M) * 0.7;
      return [[I.Head, 1 - t], [I.spine_03, t]];
    });
  }
  return [pc];
}

/** Lumut: gumpalan pipih di bahu & punggung atas (menempel di kulit, bobot kulit di bawahnya) dengan beberapa pucuk. */
function lumut(S, it, L) {
  const pc = new Piece(L), J = S.J, cand = [];
  const set = S.set(['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'spine_03', 'spine_02']);
  for (let i = 0; i < S.hairStart; i++) {
    if (!set.has(S.B[i])) continue;
    const x = Math.abs(S.P[i * 3]), y = S.P[i * 3 + 1], z = S.P[i * 3 + 2], ny = S.N[i * 3 + 1], nz = S.N[i * 3 + 2];
    if (y < J.spine_02.y || x > J.upperarm_l.x + 0.14 || (x < 0.07 && y > J.neck_01.y - 0.02)) continue;
    if (nz > 0.35) continue; // dada tetap polos
    if (ny > 0.6 || (nz < -0.45 && z < -0.08 && ny > -0.1)) cand.push(i);
  }
  if (!cand.length) return [];
  const n = Math.min(it.jumlah ?? 16, cand.length), pick = [cand[0]], dm = new Float32Array(cand.length).fill(Infinity);
  while (pick.length < n) { // titik terjauh berikutnya → sebaran merata
    const q = pick[pick.length - 1];
    let bi = 0, bd = -1;
    cand.forEach((i, k) => {
      const d = (S.P[i * 3] - S.P[q * 3]) ** 2 + (S.P[i * 3 + 1] - S.P[q * 3 + 1]) ** 2 + (S.P[i * 3 + 2] - S.P[q * 3 + 2]) ** 2;
      if (d < dm[k]) dm[k] = d;
      if (dm[k] > bd) { bd = dm[k]; bi = k; }
    });
    pick.push(cand[bi]);
  }
  const u = it.ukuran ?? 0.05;
  pick.forEach((i, k) => {
    const p = V(S.P[i * 3], S.P[i * 3 + 1], S.P[i * 3 + 2]), nr = V(S.N[i * 3], S.N[i * 3 + 1], S.N[i * 3 + 2]).normalize();
    const w = S.weightsAt(p, set), q = arahkan(nr), r = u * (0.65 + 0.7 * acak(k + 7));
    ellipsoid(pc, V().copy(p).addScaledVector(nr, -0.004), r, r * 0.34, r * (0.8 + 0.4 * acak(k + 19)), w, 9, 5, q);
    for (let j = 0; j < 3; j++) { // pucuk pakis kecil
      const a = TAU * (j / 3 + acak(k * 3 + j)), t = V(Math.cos(a), 1.6, Math.sin(a)).normalize().applyQuaternion(q);
      cone(pc, V().copy(p).addScaledVector(nr, r * 0.2), t, r * (0.7 + 0.5 * acak(k * 5 + j)), r * 0.2, w, 4);
    }
  });
  return [pc];
}

/** Titik-titik lilitan akar mengelilingi ruas tulang a0→a1 (t0→t1 bagian ruas), `putaran` kali, di luar kulit. */
function lilitan(S, set, a0, a1, t0, t1, putaran, fase, jarak, N = 26) {
  const ax = V().subVectors(a1, a0), Lr = ax.length(); ax.normalize();
  const r = Math.abs(ax.y) < 0.9 ? V().crossVectors(ax, UP).normalize() : V().crossVectors(ax, FWD).normalize(), b = V().crossVectors(ax, r);
  const K = 16, pts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, t = lerp(t0, t1, u) * Lr, th = fase + u * putaran * TAU, o = V().copy(a0).addScaledVector(ax, t);
    const R = S.section(o, ax, r, b, -0.022, 0.022, K, set, 0.03), f = ((th / TAU) % 1 + 1) % 1 * K, k = Math.floor(f);
    const d = V().copy(r).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th));
    pts.push(o.addScaledVector(d, lerp(R[k % K], R[(k + 1) % K], f - k) + jarak + Math.sin(u * 17 + fase * 3) * 0.003));
  }
  return { pts, ax };
}

/** Gelang akar: beberapa helai akar saling melilit di lengan bawah (atau betis: letak "betis") dengan serabut mencuat. */
function gelangAkar(S, it, L) {
  const pc = new Piece(L), J = S.J;
  const [atas, bawah] = it.letak === 'betis' ? ['calf_', 'foot_'] : ['lowerarm_', 'hand_'];
  const [t0, t1] = it.rentang || [0.34, 0.92], r0 = it.tebal ?? 0.0125, helai = it.helai ?? 4;
  for (const s of it.sisi === 'kiri' ? ['l'] : it.sisi === 'kanan' ? ['r'] : ['l', 'r']) {
    const bone = S.idx[atas + s], set = S.set([atas + s]), w = () => [[bone, 1]];
    for (let h = 0; h < helai; h++) {
      const arah = h % 2 ? -1 : 1, f = (h / helai) * TAU + (s === 'l' ? 0 : 0.9);
      const { pts, ax } = lilitan(S, set, J[atas + s], J[bawah + s], t0 + 0.05 * acak(h + 3), t1 - 0.06 * acak(h + 11), arah * (1.15 + 0.5 * acak(h + 5)), f, r0 * 0.55 + (h % 2) * r0 * 0.7);
      pathTube(pc, pts, (t) => r0 * (0.72 + 0.4 * acak(h + 23)) * (1 + 0.14 * Math.sin(t * 30 + h)) * (0.45 + 0.55 * Math.sin(Math.PI * clamp01(0.12 + t * 0.76))), 6, w);
      for (const u of [0.08, 0.5, 0.94]) { // serabut akar mencuat
        const p = pts[Math.round(u * (pts.length - 1))], o = V().copy(J[atas + s]).addScaledVector(ax, V().subVectors(p, J[atas + s]).dot(ax));
        const d = V().subVectors(p, o).normalize().addScaledVector(ax, u < 0.3 ? -0.9 : 0.9);
        cone(pc, p, d, 0.028 + 0.026 * acak(h * 7 + u * 10), r0 * 0.5, bone, 4);
      }
    }
  }
  return [pc];
}

/** Ikat pinggang akar: dua helai akar dipilin melingkari pinggang, ujungnya menjuntai di depan. */
function ikatAkar(S, it, L) {
  const pc = new Piece(L), J = S.J, I = S.idx, K = 28, N = 44, r0 = it.tebal ?? 0.017;
  const y = lerp(J.pelvis.y, J.spine_01.y, 0.62) + (it.atas ?? 0), zc = (J.pelvis.z + J.spine_01.z) / 2;
  const set = S.set(['pelvis', 'spine_01', 'spine_02', 'thigh_l', 'thigh_r']);
  const R = S.section(V(0, y, zc), UP, FWD, LEFT, -0.05, 0.05, K, set);
  const jarak = it.longgar ?? 0.034, w = () => [[I.pelvis, 0.75], [I.spine_01, 0.25]];
  const at = (th, m) => { const f = ((th / TAU) % 1 + 1) % 1 * K, k = Math.floor(f); return lerp(R[k % K], R[(k + 1) % K], f - k) + jarak + m; };
  // Bagian depan mengikuti tonjolan perut (bila ada): jari-jari depan diperlebar.
  const depan = (th) => (it.perut ?? 0) * Math.pow(Math.max(0, Math.cos(th)), 1.5);
  for (const h of [0, 1]) {
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const th = TAU * i / N + 0.2, pil = th * 7 + h * Math.PI;
      const rr = at(th, Math.cos(pil) * r0 * 0.6) + depan(th);
      pts.push(V(Math.sin(th) * rr, y + Math.sin(pil) * r0 * 0.75 - depan(th) * 0.35, zc + Math.cos(th) * rr));
    }
    pathTube(pc, pts, () => r0 * 0.72, 6, w, { tutup: false });
  }
  const p0 = V(Math.sin(0.2) * (at(0.2, 0) + depan(0.2)), y - depan(0.2) * 0.35, zc + Math.cos(0.2) * (at(0.2, 0) + depan(0.2)));
  for (const [dx, n] of [[-0.018, 0.17], [0.02, 0.12], [0.045, 0.2]]) {
    const pts = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V().copy(p0).add(V(dx * (1 + t), -n * t, 0.012 + Math.sin(t * 6 + dx * 90) * 0.008))); }
    pathTube(pc, pts, (t) => r0 * 0.6 * (1 - 0.75 * t), 5, () => [[I.pelvis, 1]]);
  }
  return [pc];
}

/** Jenis → pembuat potongan (rig model), disatukan ke BUILD di pakaian.js. */
export const BAGIAN_MAKHLUK = { perut, wajahButo, mataMelotot, taring, rambutGimbal, lumut, gelangAkar, ikatAkar };

/** Versi sederhana untuk rig placeholder; true bila jenisnya dikenal. */
export function placeholderMakhluk(rig, P, it, col) {
  const j = rig.j, H = rig.headAnchor, bulk = rig.def.build?.bulk ?? 1, PI = Math.PI, c = col(it.warna);
  switch (it.jenis) {
    case 'perut':
      rig.part(new THREE.SphereGeometry(0.19 * (it.ukuran ?? 1), 14, 10), c, j.spine, [0, 0.08, 0.06]);
      return true;
    case 'wajahButo':
      rig.part(new THREE.SphereGeometry(0.085, 12, 8), c, H, [0, 0.0, 0.07], [0, 0, 0], 0.7).scale.set(1.15, 0.6, 1);
      rig.part(new THREE.SphereGeometry(0.03, 8, 6), c, H, [0, 0.07, 0.15], [0, 0, 0], 0.6);
      rig.part(new THREE.BoxGeometry(0.17, 0.03, 0.05), c, H, [0, 0.145, 0.125], [0, 0, 0], 0.7);
      return true;
    case 'mataMelotot':
      for (const sx of [1, -1]) {
        rig.part(new THREE.SphereGeometry(0.034, 10, 8), c, H, [sx * 0.05, 0.1, 0.125], [0, 0, 0], 0.6);
        rig.part(new THREE.SphereGeometry(0.014, 8, 6), col(it.warnaBiji || 'rambut'), H, [sx * 0.052, 0.098, 0.153], [0, 0, 0], 0);
      }
      return true;
    case 'taring':
      for (const sx of [1, -1]) rig.part(new THREE.ConeGeometry(0.016, it.panjang ?? 0.08, 6), c, H, [sx * 0.055, 0.045, 0.135], [0.2, 0, -sx * 0.3], 0.6);
      return true;
    case 'rambutGimbal':
      for (let i = 0; i < 11; i++) {
        const a = PI + ((i + 0.5) / 11 * 2 - 1) * PI * 0.68, n = (it.panjang ?? 0.34) * (0.8 + 0.4 * acak(i));
        rig.part(new THREE.CylinderGeometry(0.02, 0.011, n, 6), c, H, [Math.sin(a) * 0.165, 0.13 - n / 2, Math.cos(a) * 0.165 - 0.01], [Math.cos(a) * -0.12, 0, Math.sin(a) * 0.12], 0.6);
      }
      return true;
    case 'lumut':
      for (const [q, x] of [[j.uArmL, 0.02], [j.uArmR, -0.02]]) rig.part(new THREE.SphereGeometry(0.1, 10, 6, 0, TAU, 0, PI * 0.5), c, q, [x, 0.0, 0]).scale.set(1.1, 0.7, 1.1);
      rig.part(new THREE.SphereGeometry(0.13, 10, 6), c, j.chest, [0, 0.1, -0.12]).scale.set(1.2, 0.8, 0.5);
      return true;
    case 'gelangAkar':
      for (const s of it.sisi === 'kiri' ? ['L'] : it.sisi === 'kanan' ? ['R'] : ['L', 'R']) {
        const q = j[(it.letak === 'betis' ? 'shin' : 'lArm') + s];
        for (let i = 0; i < 3; i++) rig.part(new THREE.TorusGeometry(0.066 * bulk, 0.016, 5, 12), c, q, [0, -0.1 - i * 0.055, 0], [PI / 2 + (i % 2 ? 0.3 : -0.3), 0.2 * i, 0], 0.7);
      }
      return true;
    case 'ikatAkar':
      rig.part(new THREE.TorusGeometry(0.19 * bulk, 0.03, 6, 18), c, j.spine, [0, 0, 0.01], [PI / 2, 0, 0]);
      return true;
    default: return false;
  }
}

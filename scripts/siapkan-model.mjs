#!/usr/bin/env node
// Menyiapkan model & animasi Quaternius (CC0) untuk game — jalankan: npm run model
//
// Masukan : sumber-aset/quaternius/ (tidak di-commit; unduh lewat scripts/unduh-quaternius.sh)
// Keluaran: assets/characters/<modelDasar>.glb (pria, wanita), assets/characters/rambut.glb, assets/animations/*.glb
//           sesuai assets/models.config.json
//
// Yang dilakukan:
//  - Badan (model dasar): buang tekstur kulit/pakaian dalam & atribut yang tidak dipakai, beri setiap verteks
//    "wilayah tubuh" (kepala, badan, lengan, ... — lihat 'wilayah' di config) sebagai koordinat UV.
//    Saat dimuat, wilayah itu diwarnai dari palet karakter (CLAUDE.md §2) lewat tekstur palet kecil.
//    Satu badan dipakai beberapa karakter; perbedaan tampilan (skala tulang, rambut, pakaian) dibuat oleh kode.
//  - Rambut: tiap mesh rambut (di-rig ke tulang Head) diubah ke ruang lokal tulang Head dan disimpan sebagai
//    node bernama kunci 'rambut.sumber' di satu berkas; saat dimuat dipasang sebagai anak tulang Head.
//  - Animasi: hanya klip yang dirujuk config; jejak skala dibuang, translasi hanya untuk pelvis
//    (agar proporsi tiap badan tetap), kunci berlebih dibuang (resample).
//  - Kompresi: meshopt (EXT_meshopt_compression) + kuantisasi atribut selain POSITION
//    (POSITION tetap float agar tebal garis tepi inverted hull tetap dalam meter).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, resample, reorder, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(process.argv[2] || path.join(ROOT, 'sumber-aset/quaternius'));
const ASSETS = path.join(ROOT, 'assets');
const CFG = JSON.parse(fs.readFileSync(path.join(ASSETS, 'models.config.json'), 'utf8'));
const WILAYAH = CFG.wilayah;
const N_PALET = 16; // lebar tekstur palet (≥ jumlah wilayah)

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

/** Membaca .gltf; gambar yang hilang di sumber diganti 1×1 (nanti dibuang). */
async function readGltf(file) {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = path.dirname(file);
  const resources = {};
  for (const b of json.buffers || []) if (b.uri) resources[b.uri] = new Uint8Array(fs.readFileSync(path.join(dir, decodeURIComponent(b.uri))));
  for (const im of json.images || []) {
    if (!im.uri) continue;
    const p = path.join(dir, decodeURIComponent(im.uri));
    resources[im.uri] = fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : new Uint8Array(PNG_1x1);
  }
  return io.readJSON({ json, resources });
}

// ---------- matriks kecil (kolom-mayor, seperti glTF) ----------
function invert(m) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ];
}
const mulPoint = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
const mulDir = (m, x, y, z) => { const v = [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/** Posisi pose-ikat (dunia) tiap sendi dari inverseBindMatrices. */
function jointBindPositions(skin) {
  const ibm = skin.getInverseBindMatrices();
  const out = {};
  skin.listJoints().forEach((j, i) => {
    const m = invert(Array.from(ibm.getElement(i, new Array(16))));
    out[j.getName()] = [m[12], m[13], m[14]];
  });
  return out;
}

/** Wilayah tubuh untuk satu verteks: sendi dominan + pita ketinggian (sabuk, rok, kerah, gelang). */
function regionOf(joint, p, J, up) {
  const y = p[up];
  const sabukY = J.spine_01[up];
  const W = (n) => WILAYAH.indexOf(n);
  if (/^(Head|neck_01)$/.test(joint)) return W('kepala');
  if (/^(spine_0[123]|clavicle_[lr])$/.test(joint)) {
    if (y > J.neck_01[up] - 0.045) return W('kerah');
    if (Math.abs(y - sabukY) < 0.035) return W('sabuk');
    return W('badan');
  }
  if (joint === 'pelvis') return Math.abs(y - sabukY) < 0.035 || y > sabukY ? W('sabuk') : W('panggul');
  if (/^upperarm_/.test(joint)) return W('lengan');
  if (/^lowerarm_/.test(joint)) {
    const h = J['hand' + joint.slice(-2)];
    return Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]) < 0.075 ? W('gelang') : W('lenganBawah');
  }
  if (/^(hand_|thumb|index|middle|ring|pinky)/.test(joint)) return W('tangan');
  if (/^thigh_/.test(joint)) return y > J[joint][up] - 0.2 ? W('rok') : W('paha');
  if (/^calf_/.test(joint)) return W('betis');
  if (/^(foot_|ball_)/.test(joint)) return W('kaki');
  return W('badan');
}

const uvFor = (r) => [(r + 0.5) / N_PALET, 0.5];

function setRegionUV(doc, prim, regions) {
  const uv = new Float32Array(regions.length * 2);
  regions.forEach((r, i) => { const [u, v] = uvFor(r); uv[i * 2] = u; uv[i * 2 + 1] = v; });
  const acc = doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(doc.getRoot().listBuffers()[0]);
  prim.setAttribute('TEXCOORD_0', acc);
}

function stripAttributes(prim, keep) {
  for (const sem of prim.listSemantics()) if (!keep.includes(sem)) prim.setAttribute(sem, null);
}

async function buildBody(id, c) {
  const doc = await readGltf(path.join(SRC, c.sumber));
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const skin = root.listSkins()[0];
  const J = jointBindPositions(skin);
  const joints = skin.listJoints().map((j) => j.getName());
  // Sumbu atas ruang ikat (Y untuk ekspor Godot/UE, Z bila masih Blender).
  const up = (J.Head[1] - J.pelvis[1]) > (J.Head[2] - J.pelvis[2]) ? 1 : 2;
  console.log(`${id}: sumbu atas ${'XYZ'[up]}, pelvis ${J.pelvis.map((v) => v.toFixed(3))}, Head ${J.Head.map((v) => v.toFixed(3))}`);

  const palet = doc.createMaterial('palet').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  const counts = {};
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      const name = (mat?.getName() || '').toLowerCase();
      if (name.includes('eye')) {
        // Mata: tetap memakai tekstur iris asli, tanpa peta normal.
        mat.setName('mata').setNormalTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(1).setMetallicFactor(0);
        stripAttributes(prim, ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']);
        continue;
      }
      const pos = prim.getAttribute('POSITION'), jt = prim.getAttribute('JOINTS_0'), wt = prim.getAttribute('WEIGHTS_0');
      const n = pos.getCount(), regions = new Array(n);
      const isBrow = name.includes('hair') || mesh.getName().toLowerCase().includes('brow');
      const p = [], ji = [], wi = [];
      for (let i = 0; i < n; i++) {
        if (isBrow) { regions[i] = WILAYAH.indexOf('alis'); continue; }
        pos.getElement(i, p); jt.getElement(i, ji); wt.getElement(i, wi);
        let best = 0; for (let k = 1; k < 4; k++) if (wi[k] > wi[best]) best = k;
        regions[i] = regionOf(joints[ji[best]], p, J, up);
      }
      for (const r of regions) counts[WILAYAH[r]] = (counts[WILAYAH[r]] || 0) + 1;
      stripAttributes(prim, ['POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0']);
      setRegionUV(doc, prim, regions);
      prim.setMaterial(palet);
    }
  }

  // Bersihkan tekstur yang tidak dipakai lagi, lalu kompres.
  for (const m of root.listMaterials()) if (m !== palet && m.getName() !== 'mata') m.dispose();
  // keepAttributes: UV wilayah tidak dirujuk tekstur di berkas, tetapi dipakai tekstur palet saat dimuat.
  await doc.transform(prune({ keepAttributes: true }), dedup());
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0|JOINTS_0|WEIGHTS_0)$/, quantizeNormal: 10, quantizeTexcoord: 12 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = path.join(ASSETS, c.url);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
  console.log(`✓ ${c.url} (${kb(fs.statSync(out).size)}) — wilayah: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}`);
}

/** Rambut: tiap mesh rambut → ruang lokal tulang Head (dari inverseBindMatrix Head), satu node per kunci. */
async function buildHairs(r) {
  const { Document } = await import('@gltf-transform/core');
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('rambut');
  doc.getRoot().setDefaultScene(scene);
  const palet = doc.createMaterial('palet').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  for (const [key, file] of Object.entries(r.sumber)) {
    const hdoc = await readGltf(path.join(SRC, file));
    const hskin = hdoc.getRoot().listSkins()[0];
    const headIdx = hskin.listJoints().findIndex((j) => j.getName() === 'Head');
    const ibm = Array.from(hskin.getInverseBindMatrices().getElement(headIdx, new Array(16)));
    const hp = hdoc.getRoot().listMeshes()[0].listPrimitives()[0];
    const P = hp.getAttribute('POSITION'), N = hp.getAttribute('NORMAL'), IDX = hp.getIndices();
    const jt = hp.getAttribute('JOINTS_0'), wt = hp.getAttribute('WEIGHTS_0');
    const n = P.getCount(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let onHead = 0; const a = [], b = [], ji = [], wi = [];
    for (let i = 0; i < n; i++) {
      P.getElement(i, a); N.getElement(i, b); jt.getElement(i, ji); wt.getElement(i, wi);
      let best = 0; for (let k = 1; k < 4; k++) if (wi[k] > wi[best]) best = k;
      if (ji[best] === headIdx) onHead++;
      pos.set(mulPoint(ibm, a[0], a[1], a[2]), i * 3);
      nor.set(mulDir(ibm, b[0], b[1], b[2]), i * 3);
    }
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nor).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(IDX.getArray())).setBuffer(buffer))
      .setMaterial(palet);
    setRegionUV(doc, prim, new Array(n).fill(WILAYAH.indexOf('rambut')));
    scene.addChild(doc.createNode(key).setMesh(doc.createMesh(key).addPrimitive(prim)));
    console.log(`  rambut ${key} ← ${path.basename(file)}: ${n} verteks, ${IDX.getCount() / 3} segitiga, ${(100 * onHead / n).toFixed(0)}% ke tulang Head`);
  }
  await doc.transform(prune({ keepAttributes: true }), dedup());
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ pattern: /^(NORMAL|TEXCOORD_0)$/, quantizeNormal: 10, quantizeTexcoord: 12 }),
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = path.join(ASSETS, r.url);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await io.write(out, doc);
  console.log(`✓ ${r.url} (${kb(fs.statSync(out).size)}) — ${Object.keys(r.sumber).join(', ')}`);
}

/** Nama klip yang dirujuk config → waktu akhir terjauh yang dipakai (Infinity = klip utuh/berulang). */
function clipEnds() {
  const ends = new Map();
  const add = (name, end) => ends.set(name, Math.max(ends.get(name) ?? 0, end));
  const visit = (v) => {
    if (!v) return;
    if (typeof v === 'string') add(v, Infinity);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (typeof v === 'object') { if (v.klip) add(v.klip, v.akhir != null ? v.akhir + 0.05 : Infinity); else Object.values(v).forEach(visit); }
  };
  for (const c of Object.values(CFG.characters)) visit(c.klip);
  if (CFG.klipUmum) visit(Object.fromEntries(Object.entries(CFG.klipUmum).filter(([k]) => k !== '_catatan'))); // klip bersama
  for (const k of Object.values(CFG.kelasSenjata || {})) visit(k.klip); // klip per kelas senjata
  return ends;
}

/** Memotong kunci sesudah tEnd (satu kunci sesudahnya tetap disimpan agar interpolasi utuh). */
function trimSampler(doc, s, tEnd) {
  const t = s.getInput().getArray();
  const k = t.findIndex((x) => x > tEnd);
  if (k < 0 || k + 1 >= t.length) return;
  const out = s.getOutput(), n = out.getElementSize(), buf = doc.getRoot().listBuffers()[0];
  s.setInput(doc.createAccessor().setType('SCALAR').setArray(t.slice(0, k + 1)).setBuffer(buf));
  s.setOutput(doc.createAccessor().setType(out.getType()).setArray(out.getArray().slice(0, (k + 1) * n)).setBuffer(buf));
}

async function buildAnimations() {
  const ends = clipEnds();
  const found = new Set();
  for (const a of CFG.animasi) {
    const doc = await io.read(path.join(SRC, a.sumber));
    const root = doc.getRoot();
    let dropped = 0;
    for (const anim of root.listAnimations()) {
      if (!ends.has(anim.getName())) {
        for (const ch of anim.listChannels()) ch.dispose();
        for (const sm of anim.listSamplers()) sm.dispose();
        anim.dispose();
        continue;
      }
      found.add(anim.getName());
      const tEnd = ends.get(anim.getName());
      for (const ch of anim.listChannels()) {
        const node = ch.getTargetNode(), p = ch.getTargetPath();
        const keep = p === 'rotation' ? node.getName() !== 'root' : p === 'translation' && node.getName() === 'pelvis';
        if (!keep) { ch.getSampler().dispose(); ch.dispose(); dropped++; } else if (tEnd < Infinity) trimSampler(doc, ch.getSampler(), tEnd);
      }
    }
    // Hanya kerangka yang tersisa (target animasi); mesh, skin, material dibuang.
    for (const node of root.listNodes()) { node.setMesh(null); node.setSkin(null); }
    for (const m of root.listMeshes()) m.dispose();
    for (const s of root.listSkins()) s.dispose();
    await doc.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), dedup());
    await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }), prune({ keepLeaves: true }));
    const out = path.join(ASSETS, a.url);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await io.write(out, doc);
    const kept = root.listAnimations().map((x) => x.getName());
    console.log(`✓ ${a.url} (${kb(fs.statSync(out).size)}) — ${kept.length} klip: ${kept.map((n) => `${n}${ends.get(n) < Infinity ? `[0–${ends.get(n).toFixed(2)}s]` : ''}`).join(', ')} (jejak dibuang: ${dropped})`);
  }
  const missing = [...ends.keys()].filter((n) => !found.has(n));
  if (missing.length) { console.error(`✗ Klip tidak ditemukan di sumber: ${missing.join(', ')}`); process.exitCode = 1; }
}

if (!fs.existsSync(SRC)) {
  console.error(`Sumber aset tidak ada: ${SRC}\nUnduh dulu: bash scripts/unduh-quaternius.sh`);
  process.exit(1);
}
for (const [id, c] of Object.entries(CFG.modelDasar || {})) if (c.url && c.sumber) await buildBody(id, c);
if (CFG.rambut?.url) await buildHairs(CFG.rambut);
await buildAnimations();

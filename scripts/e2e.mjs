// Uji e2e: bangun → sajikan dist/ → buka di Chrome (puppeteer-core, $CHROME_PATH).
// Dibagi menjadi bagian-bagian yang berdiri sendiri. `npm run test:e2e` membangun sekali lalu menjalankan semua bagian di
// proses terpisah (PARALEL bersamaan, bawaan 4) agar cepat; BAGIAN=makhluk,roster npm run test:e2e menjalankan sebagian saja.
//   layar     layar judul & gaya
//   model     model karakter Quaternius, klip, tiap senjata di tangan; cadangan placeholder bila berkas model tidak ada
//   senjata   keseimbangan senjata (tidak ada yang unggul di semua statistik; tabel dicetak) & layar Pilih Senjata
//   roster    ?roster=siluet: siluet tiap pasangan karakter harus cukup berbeda; palet = tabel CLAUDE.md §2
//   mekanik   rasa pukulan (hit-stop, reaksi, buffer, cancel) & properti tiap senjata
//   pendekar  jurus, ilmu, Pamungkas tiap petarung; mekanik khas tiap pendekar; tabel statistik dicetak
//   makhluk   aturan makhluk (CLAUDE.md §8): tab Makhluk, teks info, super armor, cengkeraman, Hentak Bumi, Lesat, wujud api,
//             sapuan ekor & lilitan Naga Tirta, terkaman, hujan kerikil & perubahan ukuran Genderuwo
//   tantangan mode Jalur Tantangan: kunci makhluk, ?buka=semua, lima duel berurutan makin sulit, kemajuan di localStorage
//   panel     Panel Setel & Salin Nilai
//   laga      satu ronde CPU vs CPU (senjata acak) sampai selesai
// Setiap bagian gagal bila ada galat konsol. Uji menunggu kejadian sebenarnya (__tunggu, __gambar), bukan lama waktu tetap;
// LAMBAT=600 menahan tiap gambar 600 md untuk meniru mesin lambat (server GitHub bisa selambat itu saat shader dirakit).
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const SHOTS = process.env.SHOTS === '1';
const OUT = 'test-output';
// Daftar senjata dari data (id, kelas, tulang, varian, jumlah serangan ringan kelasnya).
const WEAPONS = JSON.parse(readFileSync('src/combat/data/weapons.json', 'utf8'));
const WLIST = WEAPONS.senjata.flatMap((w) => (w.model?.varian?.length ? w.model.varian : [{ id: null }]).map((v) => ({
  id: w.id, k: v.id, nama: w.nama, info: w.info, tulang: w.tulang,
  bilah: +(w.jangkauan - (w.model?.pangkal ?? 0)).toFixed(3), // panjang bilah/tabung bila tidak ada kapsul hitbox (sumpit)
  lights: Object.keys(WEAPONS.kelas[w.kelas].serangan).filter((x) => /^light\d+$/.test(x)).length,
  proj: Object.values(WEAPONS.kelas[w.kelas].serangan).filter((x) => x.type === 'projectile').length,
})));
// Roster dari data (CLAUDE.md §5). Siluet dua karakter dianggap terlalu mirip bila tumpang-tindihnya (IoU) ≥ batas ini.
const KOMBO = JSON.parse(readFileSync('src/combat/data/common.json', 'utf8')).combo; // peredaman kerusakan kombo
const CHARS = JSON.parse(readFileSync('src/combat/data/characters.json', 'utf8')).karakter;
const SILUET_MAKS = 0.7;

if (!process.env.SKIP_BUILD) execSync('npx vite build', { stdio: 'inherit', env: { ...process.env, VITE_BASE: './' } });

const SEMUA = ['layar', 'model', 'senjata', 'roster', 'mekanik', 'pendekar', 'makhluk', 'tantangan', 'panel', 'laga'];
const BAGIAN = (process.env.BAGIAN || '').split(',').filter(Boolean);
if (BAGIAN.some((b) => !SEMUA.includes(b))) { console.error(`BAGIAN tidak dikenal; pilih dari: ${SEMUA.join(', ')}`); process.exit(2); }
if (!BAGIAN.length) {
  // Tiap bagian di proses (dan Chrome) sendiri; yang paling lama lebih dulu. Keluaran dicetak utuh per bagian.
  const antre = ['tantangan', 'layar', 'model', 'senjata', 'makhluk', 'laga', 'pendekar', 'panel', 'mekanik', 'roster'], hasil = {}, t0 = Date.now();
  const pekerja = async () => {
    for (let b; (b = antre.shift());) {
      const t = Date.now();
      await new Promise((selesai) => {
        const p = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, BAGIAN: b, SKIP_BUILD: '1' } });
        let teks = ''; p.stdout.on('data', (d) => { teks += d; }); p.stderr.on('data', (d) => { teks += d; });
        p.on('close', (kode) => { hasil[b] = kode === 0; console.log(`\n── ${b} (${Math.round((Date.now() - t) / 1000)} dtk) ${kode === 0 ? 'lulus' : 'GAGAL'}\n${teks.trimEnd()}`); selesai(); });
      });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, parseInt(process.env.PARALEL || String(Math.min(4, cpus().length)), 10)) }, pekerja));
  const gagal = SEMUA.filter((b) => !hasil[b]);
  console.log(`\n${gagal.length ? `✗ gagal: ${gagal.join(', ')}` : `✓ semua ${SEMUA.length} bagian lulus`} (${Math.round((Date.now() - t0) / 1000)} dtk)`);
  process.exit(gagal.length ? 1 : 0);
}
const ada = (b) => BAGIAN.includes(b);
// Server statis kecil untuk dist/ (tanpa proses tambahan).
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join('dist', p);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join('dist', 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, r)); // port bebas: bagian-bagian uji berjalan bersamaan
const PORT = server.address().port;

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
const errors = [];
const fail = (m) => { console.error('✗', m); failed = true; };
const expect = (cond, msg) => { if (cond) console.log('✓', msg); else fail(msg); };
const ok = expect;

// Keseimbangan senjata: salinan rumus weaponStats (src/combat/weapons.js) — 3 bar layar Pilih Senjata.
if (ada('senjata')) {
  const stat = (w) => {
    const cls = WEAPONS.kelas[w.kelas].serangan;
    const lights = Object.keys(cls).filter((k) => /^light\d+$/.test(k));
    const fr = (n) => Math.max(1, Math.round(n / w.kecepatan));
    const total = (m) => fr(m.startup) + fr(m.active) + fr(m.recovery);
    const dmg = (k) => Math.max(1, Math.round(cls[k].damage * w.kerusakan));
    return {
      id: w.id, jangkauan: w.jangkauan, kombo: lights.length,
      kecepatan: 60 / (lights.reduce((a, k) => a + total(cls[k]), 0) / lights.length),
      kekuatan: [...lights, 'heavy'].reduce((a, k) => a + dmg(k), 0) / (lights.length + 1),
    };
  };
  const S = WEAPONS.senjata.map(stat);
  console.log('  statistik senjata: jangkauan (m) · serangan ringan/dtk · kekuatan (rata-rata kerusakan ringan & berat) · kombo');
  for (const x of S) console.log(`    ${x.id.padEnd(14)} ${x.jangkauan.toFixed(2)}  ${x.kecepatan.toFixed(2)}  ${x.kekuatan.toFixed(1).padStart(5)}  ${x.kombo}`);
  const unggul = [];
  for (const a of S) for (const b of S) {
    if (a !== b && a.jangkauan >= b.jangkauan && a.kecepatan >= b.kecepatan && a.kekuatan >= b.kekuatan) unggul.push(`${a.id} ≥ ${b.id}`);
  }
  if (unggul.length) fail(`ada senjata yang unggul di semua statistik: ${unggul.join(', ')}`);
  else console.log(`✓ keseimbangan: tidak ada senjata yang unggul di semua statistik (${S.length} senjata)`);
}

/** Halaman kosong dengan alat tunggu: __tunggu(cek) = sampai cek() benar (hasil: benar/tidak), __gambar(n) = n gambar berikutnya. */
async function halaman() {
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });
  await page.evaluateOnNewDocument(() => {
    window.__tunggu = async (cek, batas = 15000) => {
      for (const t = performance.now(); !cek();) { if (performance.now() - t > batas) return false; await new Promise((r) => setTimeout(r, 20)); }
      return true;
    };
    window.__gambar = (n = 3) => new Promise((r) => { const lagi = () => (n-- > 0 ? requestAnimationFrame(lagi) : r()); lagi(); });
  });
  if (process.env.LAMBAT) await page.evaluateOnNewDocument((ms) => {
    const raf = window.requestAnimationFrame.bind(window), batal = new Set(); let n = 0;
    window.requestAnimationFrame = (f) => { const id = ++n; setTimeout(() => raf((t) => { if (!batal.delete(id)) f(t); }), ms); return id; };
    window.cancelAnimationFrame = (id) => { batal.add(id); };
  }, +process.env.LAMBAT);
  return page;
}

async function openPage(query) {
  const page = await halaman();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(`http://localhost:${PORT}/${query}`, { waitUntil: 'load' });
  return page;
}

try {
  if (SHOTS) mkdirSync(OUT, { recursive: true });
  if (ada('layar')) {
  // Layar judul
  const p1 = await openPage('');
  await p1.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  await new Promise((r) => setTimeout(r, 1500));
  if (SHOTS) await p1.screenshot({ path: `${OUT}/title.png` });
  console.log('✓ layar judul termuat');
  // Uji gaya: ganti varian lewat tombol
  for (let i = 0; i < 3; i++) {
    await p1.click('.toolbar .tbtn');
    await new Promise((r) => setTimeout(r, 300));
    if (SHOTS) await p1.screenshot({ path: `${OUT}/style-${i}.png` });
  }
  const labels = await p1.evaluate(() => document.querySelector('.toolbar .tbtn').textContent);
  console.log('✓ tombol gaya berfungsi', labels);
  await p1.close();
  // ?gaya=N memilih gaya lewat URL
  for (const n of ['1', '2', '3']) {
    const pg = await openPage(`?gaya=${n}`);
    await pg.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
    const lbl = await pg.evaluate(() => document.querySelector('.toolbar .tbtn').textContent);
    if (lbl !== `Gaya ${n}`) fail(`?gaya=${n} menghasilkan "${lbl}"`);
    await pg.close();
  }
  console.log('✓ parameter URL ?gaya=1|2|3');
  }

  // Model karakter Quaternius: termuat, klip lengkap, senjata di tulang tangan, hitbox dari tulang.
  if (ada('model')) {
    const pq = await openPage('');
    await pq.waitForFunction(() => window.__game && window.__modelInfo && document.querySelector('.title-logo'), { timeout: 30000 });
    const r = await pq.evaluate(() => {
      const g = window.__game, info = window.__modelInfo;
      g.startMatch({ p1: 'raka', p2: 'sekar', mode: 'training', diff: 'mudah' });
      const boneOf = (o) => { while (o && !o.isBone) o = o.parent; return o?.name; };
      const rig = g.f1.rig, rig2 = g.f2.rig;
      // keadaan 'defeat' (kalah waktu habis) memakai klip kalah
      g.f2.setState('defeat'); for (let i = 0; i < 5; i++) rig2.updateFromFighter(1 / 60, g.f2);
      return {
        karakter: info.karakter, klip: info.klip.length, kurang: info.kurang,
        model: [!!rig.isModel, !!rig2.isModel], tongkat: boneOf(rig.weaponTip), busur: boneOf(rig2.weaponTip),
        hitbox: Object.keys(rig.hitboxTable || {}), hitbox2: Object.keys(rig2.hitboxTable || {}), kalah: rig2.spec?.klip,
      };
    });
    console.log('  model:', JSON.stringify(r));
    // Makhluk yang tidak berbentuk manusia (Banaspati, Naga Tirta) memakai rig prosedural sendiri, bukan rig Quaternius (CLAUDE.md §6, §8).
    const prosedural = (c) => (c.bentuk || 'humanoid') !== 'humanoid', wujud = (c, humanoid) => (prosedural(c) ? 'prosedural' : humanoid);
    ok(CHARS.every((c) => r.karakter[c.id] === wujud(c, 'model')) && r.model[0] && r.model[1], `model semua karakter (Quaternius) termuat: ${CHARS.map((c) => `${c.id}${prosedural(c) ? ' (prosedural)' : ''}`).join(', ')}`);
    ok(r.kurang.length === 0 && r.klip >= 20, `semua klip yang dipetakan tersedia (${r.klip} klip)`);
    ok(r.tongkat === 'hand_r' && r.busur === 'hand_l', 'tongkat di tulang hand_r, busur di tulang hand_l');
    ok(['light1', 'light2', 'light3', 'light4', 'heavy', 'air'].every((k) => r.hitbox.includes(k) && r.hitbox2.includes(k)), 'hitbox serangan jarak dekat dari posisi tulang');
    ok(r.kalah === 'Fixing_Kneeling', 'keadaan kalah memakai klip kalah');
    // Tiap senjata (dan tiap varian keris): di tulang tangan, ≤ 1.500 segitiga, kapsul hitbox sepanjang bilah dari tulang.
    const wr = await pq.evaluate((wl) => {
      const g = window.__game;
      const boneOf = (o) => { while (o && !o.isBone) o = o.parent; return o?.name; };
      return wl.map(({ id, k }) => {
        g.startMatch({ p1: 'raka', p2: 'sekar', mode: 'training', diff: 'mudah', s1: id, k1: k });
        const r = g.f1.rig, m = g.f1.moves, V = r.root.position.constructor;
        const attacks = Object.keys(m).filter((x) => /^(light\d+|heavy|air)$/.test(x));
        // serangan jarak dekat berkapsul tulang (anak sumpit = proyektil tanpa hitbox; Ayunan Putar = bola di sekeliling badan)
        const melee = attacks.filter((x) => m[x].hitbox && !m[x].putaran);
        const L = r.weaponTip.getWorldPosition(new V()).distanceTo(r.weaponBase.getWorldPosition(new V()));
        return {
          id, k, senjata: g.f1.weaponId, varian: g.f1.weaponVariant, bone: boneOf(r.weaponTip), tris: r.weaponTris,
          // baris kapsul senjata = 6 angka; tendangan (busur) = bola 3 angka di ujung kaki
          lights: attacks.filter((x) => x.startsWith('light')).length, hb: melee.filter((x) => (r.hitboxTable?.[x] || []).length === 3 && [3, 6].includes(r.hitboxTable[x][0].length)).length,
          melee: melee.length, L: +L.toFixed(3), panjang: melee.map((x) => m[x].hitbox.panjang).find((v) => v > 0) ?? null,
          proj: attacks.filter((x) => m[x].type === 'projectile' && m[x].projectile?.kind).length,
        };
      });
    }, WLIST);
    console.log('  senjata (model):', JSON.stringify(wr));
    for (const [i, w] of WLIST.entries()) {
      const x = wr[i];
      ok(x.senjata === w.id && (w.k == null || x.varian === w.k) && x.bone === w.tulang && x.tris <= 1500 && x.lights === w.lights && x.hb === x.melee && x.proj === w.proj
        && Math.abs(x.L - (x.panjang ?? w.bilah)) < 0.03,
        `${w.nama}${w.k ? ` (${w.k})` : ''}: di tulang ${x.bone}, ${x.tris} segitiga, ${x.lights} serangan ringan${x.proj ? ` (${x.proj} anak sumpit)` : ''}, ${x.panjang ? `kapsul hitbox ${+x.panjang.toFixed(3)} m dari tulang` : `tabung/bilah ${x.L} m tanpa kapsul`}`);
    }
    await pq.close();

    // Cadangan: bila berkas .glb tidak ada, karakter placeholder prosedural dipakai.
    const pf = await halaman();
    const fbErrors = [];
    pf.on('pageerror', (e) => fbErrors.push(e.message));
    await pf.setRequestInterception(true);
    pf.on('request', (req) => (/\.glb(\?|$)/.test(req.url()) ? req.respond({ status: 404, body: '' }) : req.continue()));
    await pf.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
    await pf.waitForFunction(() => window.__game && window.__modelInfo && document.querySelector('.title-logo'), { timeout: 30000 });
    const fb = await pf.evaluate(async () => {
      const g = window.__game;
      g.startMatch({ p1: 'raka', p2: 'sekar', mode: 'vs', diff: 'mudah' });
      await new Promise((res) => setTimeout(res, 1500));
      return { karakter: window.__modelInfo.karakter, model: [!!g.f1.rig.isModel, !!g.f2.rig.isModel], tip: !!g.f1.rig.weaponTip, mode: g.mode };
    });
    ok(CHARS.every((c) => fb.karakter[c.id] === wujud(c, 'placeholder')) && !fb.model[0] && !fb.model[1] && fb.tip && fb.mode === 'fight' && !fbErrors.length,
      `tanpa berkas model → karakter placeholder tetap jalan ${fbErrors.length ? JSON.stringify(fbErrors) : ''}`);
    const fbAll = await pf.evaluate(async (ids) => {
      const g = window.__game, out = [];
      for (const [i, id] of ids.entries()) {
        g.startMatch({ p1: id, p2: ids[(i + 1) % ids.length], mode: 'training', diff: 'mudah' });
        for (let k = 0; k < 30; k++) g.step();
        await window.__gambar();
        out.push({ id, model: !!g.f1.rig.isModel, tip: !!g.f1.rig.weaponTip, w: g.f1.weaponId });
      }
      return out;
    }, CHARS.map((c) => c.id));
    ok(fbAll.every((x, i) => !x.model && x.tip && x.w === (CHARS[i].senjataBawaan ?? null)) && !fbErrors.length,
      `placeholder tiap karakter dengan senjata bawaannya: ${fbAll.map((x) => `${x.id} → ${x.w ?? 'tanpa senjata'}`).join(', ')}`);
    const pw = await pf.evaluate((wl) => {
      const g = window.__game;
      return wl.map(({ id, k }) => {
        g.startMatch({ p1: 'raka', p2: 'sekar', mode: 'training', diff: 'mudah', s1: id, k1: k });
        const r = g.f1.rig; let o = r.weaponTip, hand = null;
        for (; o; o = o.parent) { if (o === r.j.handR) hand = 'hand_r'; else if (o === r.j.handL) hand = 'hand_l'; }
        return { id, hand, tris: r.weaponTris };
      });
    }, WLIST);
    ok(pw.every((x, i) => x.hand === WLIST[i].tulang && x.tris <= 1500), `senjata di tangan karakter placeholder: ${pw.map((x) => `${x.id}→${x.hand}`).join(', ')}`);
    await pf.close();
  }

  // Layar Pilih Senjata: judul → pilih karakter → pilih senjata (pratinjau 3D berputar) → arena → laga. CPU memilih acak.
  if (ada('senjata')) {
    const ps = await openPage('');
    await ps.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
    const click = (txt) => ps.evaluate((txt) => {
      const b = [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === txt);
      if (b) b.click();
      return !!b;
    }, txt);
    const nav = [await click('Lawan CPU'), await click('Lanjut'), await click('Pilih Senjata')];
    await ps.waitForFunction(() => document.querySelector('.screen.wsel') && window.__weaponPreview?.frames > 3, { timeout: 15000 });
    const ui = [];
    for (const w of WLIST.filter((x) => !x.k || x.k === 'lurus')) {
      const r = await ps.evaluate(async (id) => {
        document.querySelector(`.wcard[data-id="${id}"]`).click();
        const f0 = window.__weaponPreview.frames;
        const spin = await window.__tunggu(() => window.__weaponPreview.id === id && window.__weaponPreview.frames > f0 + 1); // dua gambar baru
        const q = (sel) => document.querySelector(`.screen.wsel ${sel}`);
        return {
          id: window.__weaponPreview.id, nama: q('h3').textContent, asal: q('.asal').textContent, info: q('.txt').textContent,
          bars: [...document.querySelectorAll('.wbar')].map((b) => [b.children[0].textContent, parseFloat(b.querySelector('i').style.width)]),
          varian: [...document.querySelectorAll('.wvar button')].map((b) => b.dataset.v), tris: window.__weaponPreview.tris, spin,
        };
      }, w.id);
      ui.push(r);
      if (SHOTS) await ps.screenshot({ path: `${OUT}/senjata-${w.id}.png` });
    }
    console.log('  pilih senjata:', JSON.stringify(ui.map(({ info, ...x }) => x)));
    ok(nav.every(Boolean), 'alur: Lawan CPU → Lanjut → Pilih Senjata');
    ok(ui.every((u, i) => { const w = WLIST.filter((x) => !x.k || x.k === 'lurus')[i]; return u.id === w.id && u.nama === w.nama && u.info === w.info && u.asal.length > 3; }), 'tiap senjata: nama, asal, dan teks info dari weapons.json');
    ok(ui.every((u) => u.bars.map((b) => b[0]).join() === 'Jangkauan,Kecepatan,Kekuatan' && u.bars.every((b) => b[1] > 0 && b[1] <= 100)), '3 bar statistik: jangkauan, kecepatan, kekuatan');
    ok(ui.every((u) => u.spin && u.tris > 0 && u.tris <= 1500), 'pratinjau 3D berputar untuk tiap senjata (≤ 1.500 segitiga)');
    ok(ui.find((u) => u.id === 'keris')?.varian.join() === 'lurus,luk5,luk7', 'keris: varian lurus, luk 5, luk 7');
    // pilih keris luk 7 → arena → mulai: P1 memakai keris luk 7, CPU memakai senjata acak yang sah
    const fight = await ps.evaluate(async () => {
      document.querySelector('.wcard[data-id="keris"]').click();
      document.querySelector('.wvar button[data-v="luk7"]').click();
      await window.__tunggu(() => window.__weaponPreview.variant === 'luk7');
      const prev = window.__weaponPreview.variant;
      [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === 'Pilih Arena').click();
      [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === 'Mulai!').click();
      await window.__gambar();
      const g = window.__game;
      return { prev, mode: g.mode, w1: g.f1.weaponId, k1: g.f1.weaponVariant, w2: g.f2.weaponId, hud: document.querySelector('.pbar .wpn')?.textContent, freed: window.__weaponPreview === null };
    });
    console.log('  laga:', JSON.stringify(fight));
    ok(fight.prev === 'luk7' && fight.mode === 'fight' && fight.w1 === 'keris' && fight.k1 === 'luk7' && WLIST.some((w) => w.id === fight.w2) && fight.freed,
      `laga dimulai dengan keris luk 7 (CPU: ${fight.w2}); pratinjau dilepas`);
    // CPU memilih acak: beberapa kali melewati layar pilih karakter
    const cpu = await ps.evaluate(async () => {
      const g = window.__game, seen = [];
      const btn = (t) => [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === t);
      for (let i = 0; i < 12; i++) { g.showSelect('vs'); btn('Lanjut').click(); btn('Pilih Senjata').click(); seen.push(g.matchCfg.s2); }
      g.showTitle();
      return seen;
    });
    ok(new Set(cpu).size >= 2 && cpu.every((id) => WLIST.some((w) => w.id === id)), `CPU memilih senjata secara acak (${[...new Set(cpu)].join(', ')})`);
    await ps.close();
  }

  // Mode uji ?roster=siluet: semua karakter berjajar sebagai siluet; tiap karakter harus bisa dikenali dari siluetnya.
  // window.__roster.ukur() menggambar tiap karakter sendiri (pose diam, tampak depan & samping) dan menghitung
  // tumpang-tindih (IoU) siluet tiap pasangan; pasangan dengan IoU ≥ SILUET_MAKS di salah satu tampak = terlalu mirip.
  if (ada('roster')) {
    const pr = await openPage('?roster=siluet');
    await pr.waitForFunction(() => window.__roster?.items?.length, { timeout: 30000 });
    await new Promise((r) => setTimeout(r, 800));
    if (SHOTS) await pr.screenshot({ path: `${OUT}/roster-siluet.png` });
    const R = await pr.evaluate(() => {
      const v = window.__roster;
      return { ids: v.items.map((it) => it.def.id), model: v.items.map((it) => !!(it.rig.isModel || it.rig.isApi || it.rig.isUlar)), ...v.ukur() };
    });
    console.log('  siluet (tinggi × lebar, m)      depan        samping');
    for (const id of R.ids) {
      const k = R.karakter[id], f = (x) => `${x.tinggi.toFixed(2)} × ${x.lebar.toFixed(2)}`;
      console.log(`    ${id.padEnd(28)} ${f(k.depan)}  ${f(k.samping)}`);
    }
    console.log('  tumpang-tindih siluet (IoU)    depan  samping   (makin kecil makin mudah dibedakan)');
    for (const p of R.pasangan) console.log(`    ${`${p.a} – ${p.b}`.padEnd(28)} ${p.depan.toFixed(3)}  ${p.samping.toFixed(3)}`);
    ok(R.ids.join() === CHARS.map((c) => c.id).join() && R.model.every(Boolean), `?roster=siluet: ${R.ids.length} karakter berjajar (${R.ids.join(', ')})`);
    const mirip = R.pasangan.filter((p) => p.depan >= SILUET_MAKS || p.samping >= SILUET_MAKS);
    const maks = Math.max(...R.pasangan.flatMap((p) => [p.depan, p.samping]));
    ok(R.pasangan.length === (R.ids.length * (R.ids.length - 1)) / 2 && !mirip.length,
      `siluet tiap pasangan karakter cukup berbeda (IoU < ${SILUET_MAKS}, tertinggi ${maks.toFixed(3)})${mirip.length ? `; terlalu mirip: ${mirip.map((p) => `${p.a}–${p.b}`).join(', ')}` : ''}`);
    await pr.close();
    // Palet di characters.json harus sama dengan tabel CLAUDE.md §2 (sumber kebenaran warna).
    const tabel = Object.fromEntries([...readFileSync('CLAUDE.md', 'utf8').matchAll(/^\| ([^|(]+?) \([^|]*\) \|(.+)\|$/gm)].map((m) => [m[1], m[2].split('|').map((x) => x.match(/#[0-9A-Fa-f]{6}/)?.[0].toUpperCase())]));
    const beda = CHARS.filter((c) => ['utama', 'kedua', 'aksen', 'kulit', 'rambut', 'senjata', 'ilmu'].some((k, i) => c.palet[k].toUpperCase() !== tabel[c.nama]?.[i])).map((c) => c.nama);
    ok(!beda.length, `palet ${CHARS.length} karakter sama dengan tabel CLAUDE.md §2${beda.length ? `; berbeda: ${beda.join(', ')}` : ''}`);
  }

  if (ada('mekanik')) {
  // Mekanik pertarungan (deterministik, langkah logika dipanggil langsung)
  const pm = await openPage('');
  await pm.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  const mech = await pm.evaluate(() => {
    const g = window.__game;
    const R = {};
    const setup = (p1 = 'raka', p2 = 'sekar', s1 = null, s2 = null) => {
      g.startMatch({ p1, p2, mode: 'training', diff: 'sedang', s1, s2 });
      g.f1.reset(-0.7, 0, Math.PI / 2); g.f2.reset(0.7, 0, -Math.PI / 2);
      g.f1.meter = 300; g.hitstopMs = 0; g.slow = null;
      g.cpu2 = null;
    };
    // Langkah logika langsung (hit-stop berjalan di waktu nyata di frame(), bukan di step()).
    const steps = (n) => { let k = 0, guard = 0; while (k < n && guard++ < 1000) { const u = g.ultimate; g.step(); if (!u) k++; } };
    const press = (a) => g.input.pressAction(a);
    const release = (a) => g.input.releaseAction(a);
    // Penggeser Panel Setel (lewat DOM, seperti di HP).
    const slider = (path, v) => {
      const el = document.querySelector(`.tune input[data-path="${path}"]`);
      el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const resetTune = () => document.querySelector('.tune [data-act="reset"]').click();
    const hits = [];
    g.on('hit', (e) => hits.push({ kelas: e.kelas, reaction: e.reaction, ms: e.hitstopMs, bunyi: e.bunyi, counter: e.counter, trip: e.trip, dmg: e.dmg, sisi: e.sisi, balas: e.balas, att: e.att === g.f1 ? 1 : 2,
      tarik: e.tarik, dekat: e.dekat, lambat: e.lambat, proj: e.isProjectile }));
    let guardBreaks = 0; g.on('guardBreak', () => guardBreaks++);
    let anticip = 0; g.on('anticipate', () => anticip++);
    // a) rantai ringan 4 pukulan: semuanya terhuyung, hit-stop 50 ms
    setup();
    for (let i = 0; i < 4; i++) { press('light'); release('light'); steps(14); }
    steps(40);
    R.chain = hits.map((h) => h.reaction); R.chainMs = hits.map((h) => h.ms); R.lightAnticip = anticip;
    // b) berat → ancang-ancang lalu terpental, hit-stop 90 ms
    setup(); hits.length = 0; anticip = 0;
    press('heavy'); release('heavy'); steps(30);
    R.heavy = { ...hits[0], state: g.f2.state, anticip };
    // c) input buffer: tekan Serang 5 frame sebelum jendela rantai terbuka
    const bufferTry = () => {
      setup();
      press('light'); release('light');
      const m = g.f1.moves.light1; steps(m.startup + m.active - 1 - 5 + 1);
      press('light'); release('light'); steps(8);
      return g.f1.moveId;
    };
    R.bufferedChain = bufferTry();
    slider('bufferFrame', 0); R.noBufferChain = bufferTry();
    slider('bufferFrame', 6); R.bufferBack = bufferTry();
    // c2) kecepatan serangan 1,5× memendekkan ancang-ancang
    slider('kecepatanSerangan', 1.5);
    setup(); press('heavy'); release('heavy'); steps(1);
    R.speed = { st: g.f1.ph?.st, base: g.f1.moves.heavy.startup, k: g.f1.moves.heavy.kecepatan || 1 }; // k = kecepatan senjata × tempo karakter
    resetTune();
    setup(); press('heavy'); release('heavy'); steps(1);
    R.speedBack = g.f1.ph?.st;
    // d) cancel ringan → jurus saat kena
    setup(); g.stats.cancels = 0;
    press('light'); release('light'); steps(g.f1.moves.light1.startup + 2);
    press('jurus'); release('jurus'); steps(3);
    R.cancel = { moveId: g.f1.moveId, cancels: g.stats.cancels };
    // e) tepis: P2 menekan Tangkis 3 frame sebelum pukulan kena → P1 terhuyung
    setup();
    let blockNow = false; const tap = { v: false };
    g.cpu2 = { think: () => { const o = { wx: 0, wz: 0, mag: 0, pressed: tap.v ? ['block'] : [], blockHeld: blockNow }; tap.v = false; return o; } };
    press('light'); release('light');
    steps(g.f1.moves.light1.startup - 3);
    blockNow = true; tap.v = true; steps(6);
    R.parry = { p1: g.f1.state, parries: g.stats.parries };
    // f) tangkis biasa (ditahan lama) → blockstun, tanpa tepis
    setup(); g.cpu2 = { think: () => { const o = { wx: 0, wz: 0, mag: 0, pressed: tap.v ? ['block'] : [], blockHeld: blockNow }; tap.v = false; return o; } };
    blockNow = true; tap.v = true; steps(30);
    g.stats.parries = 0;
    press('light'); release('light'); steps(12);
    R.block = { p2: g.f2.state, parries: g.stats.parries };
    blockNow = false;
    // g) Pamungkas: adegan sinematik lalu lawan terlempar → rebah → bangun
    setup(); g.f1.meter = 300; hits.length = 0;
    press('ultimate'); release('ultimate'); for (let i = 0; i < 4 && !g.ultimate; i++) g.step();
    R.ultStarted = !!g.ultimate;
    let frames = 0; while (g.ultimate && frames < 600) { g.step(); frames++; }
    R.ultFrames = frames; R.ultDefState = g.f2.state; R.ultDmg = g.f2.maxHp - g.f2.hp;
    R.ultLast = hits[hits.length - 1];
    const seq = [g.f2.state];
    for (let i = 0; i < 240; i++) { g.step(); if (seq[seq.length - 1] !== g.f2.state) seq.push(g.f2.state); }
    R.ultAfter = seq;
    // i) hit-stop nyata di frame(): 50 / 90 / 150 ms membekukan logika ±3 / 6 / 9 frame 60 Hz
    const frozen = (ms) => {
      setup(); g.acc = 0; g.addHitstop(ms);
      let n = 0;
      for (let i = 0; i < 30; i++) { const b = g.f1.buffer.frame; g.frame(1 / 60); if (g.f1.buffer.frame !== b) break; n++; }
      return n;
    };
    R.frozen = [frozen(50), frozen(90), frozen(150)];
    // j) pukulan penentu (KO lawan latihan) → gerak lambat, kamera mendekat
    setup(); g.f2.hp = 1; hits.length = 0;
    press('light'); release('light'); steps(g.f1.moves.light1.startup + 2);
    R.slow = { scale: g.slow?.scale, focus: g.camera.focus?.f === g.f2, ko: g.f2.state };
    let logic = 0; g.hitstopMs = 0;
    for (let i = 0; i < 90; i++) { const b = g.f1.buffer.frame; g.frame(1 / 60); logic += g.f1.buffer.frame - b; }
    R.slow.logicSteps = logic; R.slow.done = g.slow === null && g.camera.focus === null;
    // k) Senjata: rantai ringan penuh, bunyi per jenis senjata, dan properti khusus
    const chain = (s1, last) => {
      setup('raka', 'sekar', s1); hits.length = 0;
      const seen = [];
      for (let i = 0; i < 130; i++) {
        if (i % 3 === 0 && g.f1.moveId !== last) { press('light'); release('light'); }
        steps(1);
        if (g.f1.state === 'attack' && seen[seen.length - 1] !== g.f1.moveId) seen.push(g.f1.moveId);
      }
      return { seen: seen.join(','), hits: hits.length, bunyi: [...new Set(hits.map((h) => h.bunyi))].join() };
    };
    R.keris = chain('keris', 'light4');
    R.golok = chain('golok', 'light3');
    R.kujang = chain('kujang', 'light4');
    R.kerambit = chain('kerambit', 'light5');
    R.mandau = chain('mandau', 'light4');
    R.rencong = chain('rencong', 'light4');
    R.badik = chain('badik', 'light3');
    R.celurit = chain('celurit', 'light4');
    R.tombak = chain('tombak', 'light3');
    R.sumpit = chain('sumpit', 'light2');
    // keris: tusukan yang mengenai lawan saat lawan sedang menyerang → serang balik (+30%)
    setup('raka', 'sekar', 'keris'); hits.length = 0;
    press('light'); release('light'); steps(1);
    g.f2.startMove('light1', g.f1); steps(g.f1.ph.st + 1);
    R.counter = hits.length ? { counter: hits[0].counter, dmg: hits[0].dmg, base: g.f1.moves.light1.damage } : null;
    // kujang: serangan berat = kaitan yang menjatuhkan lawan
    setup('raka', 'sekar', 'kujang'); hits.length = 0;
    press('heavy'); release('heavy');
    const trip = [];
    for (let i = 0; i < 120; i++) { steps(1); if (trip[trip.length - 1] !== g.f2.state) trip.push(g.f2.state); }
    R.trip = { hit: hits[0]?.trip, states: trip.join('>') };
    // golok: serangan berat memecah tangkisan
    setup('raka', 'sekar', 'golok'); guardBreaks = 0;
    g.cpu2 = { think: () => ({ wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: true }) };
    g.f2.setState('block'); steps(20);
    press('heavy'); release('heavy');
    let gb = null; for (let i = 0; i < 60 && !gb; i++) { steps(1); if (g.f2.state === 'parried') gb = g.f2.stun; }
    R.guardBreak = { events: guardBreaks, stun: gb };
    g.cpu2 = null;
    // mandau: Tebasan Lebar — jarak kena terjauh serangan ringan pertama, dibanding jari-jari asal (dibagi lebar)
    const reach = (narrow) => {
      let best = 0;
      for (let d = 1.0; d <= 2.6; d += 0.05) {
        setup('raka', 'sekar', 'mandau'); hits.length = 0;
        g.f1.reset(0, 0, Math.PI / 2); g.f2.reset(d, 0, -Math.PI / 2);
        const m = g.f1.moves.light1;
        if (narrow) m.hitbox.radius /= m.lebar;
        press('light'); release('light'); steps(m.startup + m.active + 4);
        if (hits.length) best = d;
      }
      return +best.toFixed(2);
    };
    setup('raka', 'sekar', 'mandau');
    R.lebar = { radius: g.f1.moves.light1.hitbox.radius, lebar: g.f1.moves.light1.lebar, jauh: reach(false), jauhAsal: reach(true) };
    // rencong: lawan (terhuyung, tidak berbalik) menghadap ke belakang / samping / depan
    const side = (yaw) => {
      setup('raka', 'sekar', 'rencong'); hits.length = 0;
      g.f2.yaw = yaw; g.f2.stun = 60; g.f2.setState('stagger');
      press('light'); release('light'); steps(g.f1.moves.light1.startup + g.f1.moves.light1.active + 2);
      return { sisi: hits[0]?.sisi, dmg: hits[0]?.dmg, base: g.f1.moves.light1.damage };
    };
    R.sisi = { belakang: side(Math.PI / 2), samping: side(0), depan: side(-Math.PI / 2) };
    // badik: Tepis serangan lawan lalu balas → +100% untuk pukulan pertama dalam jendela; keris tanpa bonus
    const balas = (s1, wait = 0) => {
      setup('raka', 'sekar', s1); hits.length = 0;
      g.f2.startMove('light1', g.f1);
      steps(g.f2.ph.st - 3);
      press('block'); steps(6); release('block');
      const parried = g.f2.state;
      steps(1 + wait);
      press('light'); release('light');
      for (let i = 0; i < 40 && !hits.some((h) => h.att === 1); i++) steps(1);
      press('light'); release('light');
      for (let i = 0; i < 40 && hits.filter((h) => h.att === 1).length < 2; i++) steps(1);
      const [h1, h2] = hits.filter((h) => h.att === 1);
      return { parried, base: g.f1.moves.light1.damage, h1: h1 && { balas: h1.balas, dmg: h1.dmg }, h2: h2 && { balas: h2.balas, dmg: h2.dmg } };
    };
    R.balas = { badik: balas('badik'), lambat: balas('badik', 50), keris: balas('keris') };
    const dist = () => Math.hypot(g.f2.pos.x - g.f1.pos.x, g.f2.pos.z - g.f1.pos.z);
    // Uji properti senjata: tempo serangan karakter (characters.json) dinetralkan agar hasilnya hanya bergantung pada senjata.
    setup('raka', 'sekar'); const rakaStats = g.f1.def.stats, tempoRaka = rakaStats.tempo;
    const at = (s1, d) => { rakaStats.tempo = 1; setup('raka', 'sekar', s1); g.f1.reset(0, 0, Math.PI / 2); g.f2.reset(d, 0, -Math.PI / 2); hits.length = 0; };
    // celurit: Kait Tarik — serangan berat pembuka menarik lawan sampai ±jarak tarikan; di tengah kombo tidak menarik
    at('celurit', 1.9);
    press('heavy'); release('heavy');
    for (let i = 0; i < 80; i++) steps(1);
    R.tarik = { hit: hits[0] && { tarik: hits[0].tarik, reaction: hits[0].reaction }, akhir: +dist().toFixed(2) };
    at('celurit', 1.3);
    for (let i = 0; i < 60 && hits.length < 2; i++) { if (i % 3 === 0 && g.f1.moveId !== 'light2') { press('light'); release('light'); } steps(1); }
    steps(4); press('heavy'); release('heavy');
    for (let i = 0; i < 60 && hits.length < 3; i++) steps(1);
    R.tarik.kombo = hits[2] && { tarik: hits[2].tarik, reaction: hits[2].reaction };
    // tombak: Ujung Tombak — tusukan pertama dari jarak sangat dekat vs jarak menengah
    const tusuk = (d) => { at('tombak', d); press('light'); release('light'); steps(g.f1.moves.light1.startup + g.f1.moves.light1.active + 4); return hits[0] && { dmg: hits[0].dmg, dekat: hits[0].dekat }; };
    R.ujung = { dekat: tusuk(0.95), jauh: tusuk(1.7) };
    // sumpit: anak sumpit dari jauh (penuh + lambat), dari dekat (lemah), ditangkis (tanpa lambat); laju jalan saat lambat
    const tiup = (d, block) => {
      at('sumpit', d);
      if (block) { g.cpu2 = { think: () => ({ wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: true }) }; steps(3); }
      press('light'); release('light');
      for (let i = 0; i < 50 && !hits.length; i++) steps(1);
      const h = hits[0], r = h && { dmg: h.dmg, proj: h.proj, dekat: h.dekat, lambat: h.lambat, bunyi: h.bunyi, sisa: g.f2.lambat, kali: g.f2.lambatKali };
      g.cpu2 = null;
      return r || { kena: false, sisa: g.f2.lambat };
    };
    R.anakSumpit = { jauh: tiup(5), dekat: tiup(1.4), tangkis: tiup(5, true) };
    const jalan = (lambat) => {
      at(null, 4);
      if (lambat) g.f1.slowDown(90, 0.55);
      g.input.touchMove = { x: 1, y: 0, active: true };
      const x0 = g.f1.pos.x, z0 = g.f1.pos.z; steps(40);
      g.input.touchMove = { x: 0, y: 0, active: false };
      return Math.hypot(g.f1.pos.x - x0, g.f1.pos.z - z0);
    };
    R.anakSumpit.laju = +(jalan(true) / jalan(false)).toFixed(2);
    rakaStats.tempo = tempoRaka;
    // h) Sekar: Panah Rasi menembakkan 3 panah
    setup('sekar', 'raka'); g.f1.reset(-5, 0, Math.PI / 2); g.f2.reset(5, 0, -Math.PI / 2); g.f1.meter = 100;
    press('jurus'); release('jurus'); steps(g.f1.moves.jurus.startup + 2);
    R.arrows = g.projectiles.list.length;
    g.showTitle();
    return R;
  });
  console.log('  mekanik:', JSON.stringify(mech));
  expect(mech.chain.length === 4 && mech.chain.every((r) => r === 'stagger'), 'rantai ringan 4 pukulan: lawan terhuyung');
  expect(mech.chainMs.every((ms) => ms === 50) && mech.lightAnticip === 0, 'hit-stop ringan 50 ms, tanpa ancang-ancang');
  expect(mech.heavy.reaction === 'knockback' && mech.heavy.ms === 90 && mech.heavy.anticip === 1, 'serangan berat: ancang-ancang, hit-stop 90 ms, terpental');
  expect(mech.bufferedChain === 'light2', 'input buffer 6 frame meneruskan rantai');
  expect(mech.noBufferChain !== 'light2' && mech.bufferBack === 'light2', 'penggeser buffer 0 frame memutus rantai, 6 frame memulihkan');
  expect(mech.speed.st === Math.round(mech.speed.base / (1.5 * mech.speed.k)) && mech.speedBack === Math.round(mech.speed.base / mech.speed.k), 'penggeser kecepatan serangan 1,5× memendekkan ancang-ancang; Bawaan memulihkan');
  expect(mech.cancel.moveId === 'jurus' && mech.cancel.cancels === 1, 'cancel dari serangan ringan ke jurus');
  expect(mech.parry.p1 === 'parried' && mech.parry.parries === 1, 'tepis membuat penyerang terhuyung');
  expect(mech.block.p2 === 'blockstun' && mech.block.parries === 0, 'tangkis biasa tanpa tepis');
  expect(mech.ultStarted && mech.ultFrames >= 180 && mech.ultFrames <= 300 && ['launch', 'koAir'].includes(mech.ultDefState) && mech.ultDmg > 200, 'pamungkas sinematik 3–5 dtk lalu lawan terlempar');
  expect(mech.ultLast?.kelas === 'pamungkas' && mech.ultLast?.ms === 150, 'pukulan akhir pamungkas: hit-stop 150 ms');
  expect(mech.ultAfter.join('>') === 'launch>knockdown>getup>idle', `lawan terlempar → rebah → bangun (${mech.ultAfter.join(' → ')})`);
  expect(Math.abs(mech.frozen[0] - 3) <= 1 && Math.abs(mech.frozen[1] - 6) <= 1 && Math.abs(mech.frozen[2] - 9) <= 1, `hit-stop nyata 50/90/150 ms ≈ ${mech.frozen.join('/')} frame`);
  expect(mech.slow.scale === 0.3 && mech.slow.focus && mech.slow.logicSteps > 20 && mech.slow.logicSteps < 60 && mech.slow.done, `pukulan penentu: gerak lambat (${mech.slow.logicSteps} langkah dalam 90 frame) lalu normal`);
  expect(mech.arrows === 3, 'Panah Rasi menembakkan 3 panah');
  expect(mech.keris.seen === 'light1,light2,light3,light4' && mech.keris.hits === 4 && mech.keris.bunyi === 'tusuk', `keris: kombo 4 tusukan, bunyi tusuk (${JSON.stringify(mech.keris)})`);
  expect(mech.kujang.seen === 'light1,light2,light3,light4' && mech.kujang.hits === 4 && mech.kujang.bunyi === 'sabet', `kujang: kombo 4 sabetan, bunyi sabet (${JSON.stringify(mech.kujang)})`);
  expect(mech.golok.seen === 'light1,light2,light3' && mech.golok.hits === 3 && mech.golok.bunyi === 'bacok', `golok: kombo 3 bacokan, bunyi bacok (${JSON.stringify(mech.golok)})`);
  expect(mech.counter?.counter === true && mech.counter.dmg === Math.round(mech.counter.base * 1.3), `keris: serang balik saat lawan menyerang (+30%: ${JSON.stringify(mech.counter)})`);
  expect(mech.trip.hit === true && /launch>knockdown/.test(mech.trip.states), `kujang: kaitan menjatuhkan lawan (${mech.trip.states})`);
  expect(mech.guardBreak.events === 1 && mech.guardBreak.stun >= 40, `golok: serangan berat memecah tangkisan (${JSON.stringify(mech.guardBreak)})`);
  expect(mech.kerambit.seen === 'light1,light2,light3,light4,light5' && mech.kerambit.hits === 5 && mech.kerambit.bunyi === 'cakar', `kerambit: kombo 5 sayatan, bunyi cakar (${JSON.stringify(mech.kerambit)})`);
  expect(mech.mandau.seen === 'light1,light2,light3,light4' && mech.mandau.hits === 4 && mech.mandau.bunyi === 'tebas', `mandau: kombo 4 tebasan, bunyi tebas (${JSON.stringify(mech.mandau)})`);
  expect(mech.rencong.seen === 'light1,light2,light3,light4' && mech.rencong.hits === 4 && mech.rencong.bunyi === 'tusuk', `rencong: kombo 4 tusukan, bunyi tusuk (${JSON.stringify(mech.rencong)})`);
  expect(mech.badik.seen === 'light1,light2,light3' && mech.badik.hits === 3 && mech.badik.bunyi === 'tusuk', `badik: kombo 3 tusukan, bunyi tusuk (${JSON.stringify(mech.badik)})`);
  expect(mech.celurit.seen === 'light1,light2,light3,light4' && mech.celurit.hits === 4 && mech.celurit.bunyi === 'sabit', `celurit: kombo 4 sabetan, bunyi sabit (${JSON.stringify(mech.celurit)})`);
  expect(mech.tombak.seen === 'light1,light2,light3' && mech.tombak.hits === 3 && mech.tombak.bunyi === 'tusuk', `tombak: kombo 3 serangan, bunyi tusuk (${JSON.stringify(mech.tombak)})`);
  expect(mech.sumpit.seen === 'light1,light2' && mech.sumpit.hits === 2 && mech.sumpit.bunyi === 'tiup', `sumpit: 2 tiupan beruntun, bunyi tiup (${JSON.stringify(mech.sumpit)})`);
  {
    const mandau = WEAPONS.senjata.find((w) => w.id === 'mandau');
    const r0 = WEAPONS.kelas[mandau.kelas].serangan.light1.hitbox.radius;
    expect(mech.lebar.lebar === mandau.khusus.lebar && mech.lebar.radius === Math.round(r0 * mandau.khusus.lebar * 1000) / 1000 && mech.lebar.jauh - mech.lebar.jauhAsal >= 0.1,
      `mandau: Tebasan Lebar — jari-jari ×${mandau.khusus.lebar}, kena sampai ${mech.lebar.jauh} m (tanpa: ${mech.lebar.jauhAsal} m)`);
    const rencong = WEAPONS.senjata.find((w) => w.id === 'rencong');
    const k = 1 + rencong.khusus.bonus, S2 = mech.sisi;
    expect(S2.belakang.sisi === 'belakang' && S2.belakang.dmg === Math.round(S2.belakang.base * k) && S2.samping.sisi === 'samping' && S2.samping.dmg === Math.round(S2.samping.base * k)
      && S2.depan.sisi == null && S2.depan.dmg === S2.depan.base, `rencong: +${rencong.khusus.bonus * 100}% dari samping/belakang, tanpa bonus dari depan (${JSON.stringify(S2)})`);
    const badik = WEAPONS.senjata.find((w) => w.id === 'badik'), B = mech.balas;
    expect(B.badik.parried === 'parried' && B.badik.h1?.balas === true && B.badik.h1.dmg === Math.round(B.badik.base * (1 + badik.khusus.bonus)) && B.badik.h2?.balas === false
      && B.lambat.h1?.balas === false && B.keris.h1?.balas === false && B.keris.h1.dmg === B.keris.base,
      `badik: Balas Tepis +${badik.khusus.bonus * 100}% untuk pukulan pertama ≤ ${badik.khusus.jendela} frame sesudah Tepis (${JSON.stringify(B)})`);
    const celurit = WEAPONS.senjata.find((w) => w.id === 'celurit'), T = mech.tarik;
    expect(T.hit?.tarik === true && T.hit.reaction === 'stagger' && T.akhir <= celurit.khusus.jarak + 0.1 && T.kombo?.tarik === false,
      `celurit: Kait Tarik menarik lawan dari 1,9 m ke ${T.akhir} m; tidak menarik di tengah kombo (${JSON.stringify(T)})`);
    const tombak = WEAPONS.senjata.find((w) => w.id === 'tombak'), U = mech.ujung;
    expect(U.dekat?.dekat === true && U.jauh?.dekat === false && Math.abs(U.dekat.dmg - Math.round(U.jauh.dmg * tombak.khusus.kali)) <= 1,
      `tombak: Ujung Tombak — dari jarak sangat dekat kerusakan ×${tombak.khusus.kali} (${U.dekat?.dmg} vs ${U.jauh?.dmg})`);
    const sumpit = WEAPONS.senjata.find((w) => w.id === 'sumpit'), A = mech.anakSumpit;
    expect(A.jauh.proj === true && A.jauh.lambat === true && A.jauh.dekat === false && A.jauh.bunyi === 'tiup' && A.jauh.sisa >= sumpit.khusus.frame - 2 && A.jauh.kali === sumpit.khusus.lambat
      && A.dekat.dekat === true && Math.abs(A.dekat.dmg - Math.round(A.jauh.dmg * sumpit.khusus.kali)) <= 1 && A.tangkis.kena === false && A.tangkis.sisa === 0 && Math.abs(A.laju - sumpit.khusus.lambat) < 0.06,
      `sumpit: anak sumpit dari 5 m memperlambat lawan ${sumpit.khusus.frame} frame (laju ×${A.laju}), dari dekat kerusakan ×${sumpit.khusus.kali}, ditangkis tanpa lambat (${JSON.stringify(A)})`);
  }
  await pm.close();
  }

  // Tiap petarung dengan senjata bawaannya: jurus, ilmu (jarak jauh), Pamungkas; mekanik khas tiap karakter.
  if (ada('pendekar')) {
    const pc = await openPage('');
    await pc.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
    const C = await pc.evaluate((ids) => {
      const g = window.__game, R = { jurus: {}, ilmu: {}, ult: {} }, ev = [];
      const setup = (p1, d = 1.4, s1 = null) => {
        g.startMatch({ p1, p2: 'raka', mode: 'training', diff: 'sedang', s1 });
        g.f1.reset(-d / 2, 0, Math.PI / 2); g.f2.reset(d / 2, 0, -Math.PI / 2);
        g.f1.meter = 300; g.hitstopMs = 0; g.slow = null; g.cpu2 = null; ev.length = 0;
      };
      const steps = (n, until = null) => { let k = 0, guard = 0; while (k < n && guard++ < 3000) { const u = g.ultimate; g.step(); if (!u) k++; if (until?.()) break; } };
      const press = (a) => { g.input.pressAction(a); g.input.releaseAction(a); };
      const who = (f) => (f === g.f1 ? 1 : 2);
      const dist = () => +Math.hypot(g.f1.pos.x - g.f2.pos.x, g.f1.pos.z - g.f2.pos.z).toFixed(2);
      g.on('hit', (e) => ev.push({ k: 'hit', p: who(e.att), dmg: e.dmg, proj: !!e.isProjectile }));
      g.on('block', (e) => ev.push({ k: 'block', p: who(e.att), chip: e.chip, lentur: e.lentur, dmg: e.h?.damage }));
      g.on('larut', (e) => ev.push({ k: 'larut', p: who(e.f), fr: e.f.stateFrame, larut: e.f.larut, kebal: e.f.invulnerable }));
      g.on('muncul', (e) => ev.push({ k: 'muncul', p: who(e.f), fr: e.f.stateFrame, larut: e.f.larut, d: dist() }));
      g.on('jump', (e) => ev.push({ k: 'jump', p: who(e.f), ganda: !!e.ganda }));
      const kena = () => ev.filter((e) => e.k === 'hit' && e.p === 1);
      const JARAK = { projectile: 5, teleport: 5, sapuan: 2.3, luncur: 4, dorong: 3.6, hentak: 3 };
      for (const id of ids) {
        setup(id);
        const J = g.f1.moves.jurus, d = JARAK[J.type] ?? 1.4;
        setup(id, d); press('jurus'); steps(120);
        R.jurus[id] = { nama: J.name, type: J.type, d, kena: kena().length, dmg: kena().reduce((a, h) => a + h.dmg, 0) };
        // Tenaga kosong: tombol Jurus melepas ilmu jarak jauh.
        setup(id, 5); g.f1.meter = 0; press('jurus'); steps(90, () => kena().length > 0);
        R.ilmu[id] = { nama: g.f1.moves.ranged.name, proj: !!kena()[0]?.proj, dmg: kena()[0]?.dmg ?? 0, lambat: g.f2.lambat, kali: g.f2.slowMul };
        setup(id); const hp0 = g.f2.hp;
        press('ultimate'); for (let i = 0; i < 4 && !g.ultimate; i++) g.step();
        const started = !!g.ultimate; let fr = 0;
        while (g.ultimate && fr < 600) { g.step(); fr++; }
        R.ult[id] = { nama: g.f1.moves.ultimate.name, started, fr, kena: kena().length, dmg: Math.round(hp0 - g.f2.hp), def: g.f2.state, larut: g.f1.larut };
      }
      // Bara Geni: Ayunan Putar (serangan berat rantai) kena lawan di belakang badan; senjata biasa (golok) tidak.
      const putar = (s1) => {
        setup('bara', 1.4, s1); press('heavy'); steps(1);
        const fx = Math.sin(g.f1.yaw), fz = Math.cos(g.f1.yaw);
        g.f2.pos.set(g.f1.pos.x - fx * 1.25, 0, g.f1.pos.z - fz * 1.25);
        steps(90);
        return kena().length;
      };
      R.putaran = { rantai: putar(null), golok: putar('golok') };
      // Nyi Kabut: selendang besi melilit tangkisan (sebagian kerusakan tetap masuk); keris memakai chip biasa.
      const tembus = (s1) => {
        setup('kabut', 1.4, s1);
        g.cpu2 = { think: () => ({ wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: true }) };
        steps(20); const hp = g.f2.hp; ev.length = 0;
        press('light'); steps(40);
        return { ...ev.find((e) => e.k === 'block' && e.p === 1), hilang: Math.round(hp - g.f2.hp), kena: kena().length };
      };
      R.lentur = { selendang: tembus(null), keris: tembus('keris') };
      // Langkah Kabut dari 5 m: larut (tak terlihat & kebal) → muncul di samping lawan → memukul.
      setup('kabut', 5); press('jurus'); steps(80);
      R.teleport = { larut: ev.find((e) => e.k === 'larut'), muncul: ev.find((e) => e.k === 'muncul'), kena: kena().length, dmg: kena()[0]?.dmg, akhir: g.f1.larut };
      // Ilmu peringan tubuh (Damar Seta): lompatan kedua di udara, melayang saat Lompat ditahan; pendekar lain tidak.
      const udara = (fn) => {
        let maxY = 0, fr = 0, layangVy = 0, layang = 0;
        for (let i = 0; i < 240; i++) {
          fn?.(i); g.step(); fr++; maxY = Math.max(maxY, g.f1.pos.y);
          if (g.f1.melayang) { layang++; layangVy = Math.min(layangVy, g.f1.vel.y); }
          if (i > 3 && g.f1.pos.y <= 1e-4 && g.f1.state !== 'jump') break;
        }
        return { maxY: +maxY.toFixed(2), fr, layang, layangVy: +layangVy.toFixed(2), lompat: ev.filter((e) => e.k === 'jump' && e.p === 1).map((e) => e.ganda) };
      };
      const ganda = (id) => { setup(id, 4); press('jump'); let n = false; return udara((i) => { if (!n && i > 3 && g.f1.vel.y < 1) { press('jump'); n = true; } }); };
      setup('damar', 4); press('jump'); const biasa = udara();
      setup('damar', 4); g.input.pressAction('jump'); const tahan = udara(); g.input.releaseAction('jump');
      R.peringan = { biasa, ganda: ganda('damar'), tahan, raka: ganda('raka') };
      // Tapak Daun Jatuh dari puncak lompatan (jurus udara).
      setup('damar', 4.5); press('jump'); steps(40, () => g.f1.vel.y < 0.5);
      const y0 = +g.f1.pos.y.toFixed(2); press('jurus'); steps(90);
      R.luncurUdara = { y0, kena: kena().length, dmg: kena()[0]?.dmg, tenaga: g.f1.meter };
      // Tapak Dorong (Ratri Kencana): gelombang kena lawan dari jarak menengah & mendorongnya; terlalu jauh meleset.
      const dorong = (d) => { setup('ratri', d); const x0 = g.f2.pos.x; press('jurus'); steps(80); return { d, kena: kena().length, geser: +(g.f2.pos.x - x0).toFixed(2) }; };
      R.dorong = [dorong(4.3), dorong(5.2)];
      // Tangan Kosong: Tumbuk Kiri dikalibrasi dari penanda tangan kiri (kapsul di sisi kiri Tumbuk Kanan).
      setup('ratri', 1.2);
      const T = g.f1.rig.hitboxTable || {}, sisi = (k) => T[k] ? +(T[k].reduce((a, r) => a + (r[0] + r[3]) / 2, 0) / T[k].length).toFixed(3) : null;
      R.tangan = { kiri: g.f1.moves.light1.tangan, x1: sisi('light1'), x2: sisi('light2'), senjata: g.f1.weaponId, model: !!g.f1.rig.isModel, kiriL: !!g.f1.rig.weaponTipL };
      g.showTitle();
      return R;
    }, CHARS.map((c) => c.id));
    console.log('  pendekar:', JSON.stringify(C));
    for (const c of CHARS) {
      const j = C.jurus[c.id], i = C.ilmu[c.id], u = C.ult[c.id];
      ok(j.kena >= 1 && j.dmg > 0, `${c.nama}: jurus ${j.nama} (${j.type ?? 'jarak dekat'}) kena dari ${j.d} m (${j.dmg})`);
      ok(i.proj && i.dmg > 0, `${c.nama}: ilmu ${i.nama} kena dari 5 m (${i.dmg})`);
      ok(u.started && u.fr >= 180 && u.fr <= 300 && u.dmg > 200 && ['launch', 'koAir'].includes(u.def) && !u.larut,
        `${c.nama}: Pamungkas ${u.nama} — ${u.fr} frame, ${u.kena} pukulan, ${u.dmg} kerusakan, lawan terlempar`);
    }
    ok(C.putaran.rantai >= 1 && C.putaran.golok === 0, `Bara Geni: Ayunan Putar (berat rantai) kena lawan di belakang badan (golok: ${C.putaran.golok ? 'kena' : 'tidak'})`);
    const kab = CHARS.find((c) => c.id === 'kabut'), chipK = WEAPONS.senjata.find((w) => w.id === 'selendang-besi').khusus.chip, L = C.lentur;
    ok(L.selendang.lentur && L.selendang.chip === Math.round(L.selendang.dmg * chipK) && L.selendang.hilang === L.selendang.chip && !L.selendang.kena
      && !L.keris.lentur && L.keris.chip < L.selendang.chip,
      `Nyi Kabut: selendang besi menembus tangkisan ${Math.round(chipK * 100)}% (${L.selendang.chip} dari ${L.selendang.dmg}; keris: ${L.keris.chip} dari ${L.keris.dmg})`);
    const T = C.teleport, Tj = kab.jurus.teleport;
    ok(T.larut?.larut && T.larut.kebal && T.muncul && !T.muncul.larut && Math.abs(T.muncul.d - Tj.jarak) < 0.2 && T.kena === 1 && !T.akhir,
      `Nyi Kabut: Langkah Kabut — larut & kebal di frame ${T.larut?.fr}, muncul ${T.muncul?.d} m di samping lawan di frame ${T.muncul?.fr}, kena ${T.dmg}`);
    const dam = CHARS.find((c) => c.id === 'damar'), Pr = dam.ilmu.peringan, Pe = C.peringan;
    ok(Pe.ganda.lompat.join() === 'false,true' && Pe.ganda.maxY > Pe.biasa.maxY + 0.6 && Pe.ganda.fr > Pe.biasa.fr + 15
      && Pe.tahan.layang >= Pr.layangFrame - 2 && Pe.tahan.layangVy >= -Pr.layangJatuh - 0.01 && Pe.tahan.fr > Pe.biasa.fr + 15
      && Pe.raka.lompat.join() === 'false' && Pe.raka.fr < Pe.biasa.fr + 5,
      `Damar Seta: lompat ganda (puncak ${Pe.biasa.maxY} → ${Pe.ganda.maxY} m, ${Pe.biasa.fr} → ${Pe.ganda.fr} frame), melayang ${Pe.tahan.layang} frame (jatuh ≤ ${Pr.layangJatuh} m/dtk); Raka tidak`);
    const LU = C.luncurUdara;
    ok(LU.y0 > 1 && LU.kena === 1 && LU.dmg > 0 && LU.tenaga === 200, `Damar Seta: Tapak Daun Jatuh dari udara (${LU.y0} m) meluncur & kena (${LU.dmg})`);
    const rat = CHARS.find((c) => c.id === 'ratri'), [D1, D2] = C.dorong;
    ok(D1.kena === 1 && D1.geser > 2.5 && D2.kena === 0, `Ratri Kencana: Tapak Dorong kena dari ${D1.d} m & mendorong lawan ${D1.geser} m; dari ${D2.d} m meleset (jangkauan ${rat.jurus.dorong.jari} m)`);
    const TK = C.tangan;
    ok(TK.senjata === 'tangan-kosong' && TK.model && TK.kiriL && TK.kiri === 'kiri' && TK.x1 != null && TK.x2 != null && TK.x1 < TK.x2 - 0.05,
      `Tangan Kosong: Tumbuk Kiri dari penanda tangan kiri (kapsul x ${TK.x1} m, Tumbuk Kanan ${TK.x2} m)`);
    const pk = kab.ilmu.jarakJauh.projectile.perlambat, ik = C.ilmu.kabut;
    ok(ik.lambat > 0 && ik.kali === pk.kali && CHARS.filter((c) => c.id !== 'kabut').every((c) => C.ilmu[c.id].kali === 1),
      `Nyi Kabut: Kabut Merayap memperlambat lawan (laju ×${ik.kali}, sisa ${ik.lambat} frame); ilmu lain tidak`);
    // Tabel statistik karakter (data characters.json + kerusakan terukur di atas).
    console.log('  statistik petarung: nyawa · jalan/lari (m/dtk) · lompat · berat · tempo · senjata bawaan · jurus · ilmu · Pamungkas (kerusakan terukur)');
    for (const c of CHARS) {
      const s = c.statistik, j = C.jurus[c.id], i = C.ilmu[c.id], u = C.ult[c.id];
      console.log(`    ${c.nama.padEnd(15)} ${String(s.nyawa).padStart(5)}  ${s.jalan.toFixed(1)}/${s.lari.toFixed(1)}  ${s.lompat.toFixed(1)}  ${s.berat.toFixed(2)}  ${s.tempo.toFixed(2)}  ${(c.senjataBawaan ?? 'tanpa senjata').padEnd(17)} ${`${j.nama} ${j.dmg}`.padEnd(22)} ${`${i.nama} ${i.dmg}`.padEnd(20)} ${u.nama} ${u.dmg}`);
    }
    await pc.close();
  }

  // Makhluk cerita rakyat (CLAUDE.md §8).
  if (ada('makhluk')) {
    const MK = CHARS.filter((c) => c.jenis === 'makhluk'), PD = CHARS.filter((c) => c.jenis === 'pendekar'), cari = (id) => CHARS.find((c) => c.id === id);
    const buto = cari('buto'), bana = cari('banaspati'), naga = cari('naga'), usil = cari('genderuwo');
    // Teks info disepakati bersama pengguna: gambaran umum cerita rakyat saja, tanpa klaim gaib/ritual.
    ok(buto.info === 'Terinspirasi buto, raksasa dalam cerita rakyat Jawa seperti Buto Ijo dalam kisah Timun Mas.'
      && bana.info === 'Terinspirasi banaspati, makhluk halus berwujud api dalam cerita rakyat Jawa, yang dikisahkan muncul sebagai bola api atau manusia api.'
      && naga.info === 'Terinspirasi naga Jawa, ular raksasa bermahkota yang kerap dipahat di gerbang dan tangga sebagai penjaga.'
      && usil.info === 'Terinspirasi genderuwo, makhluk halus dalam cerita rakyat Jawa yang digambarkan tinggi besar dan berbulu lebat.', 'teks info keempat makhluk sesuai naskah');
    ok(MK.every((c) => !c.senjataBawaan && c.serangan?.light1 && c.serangan.heavy && c.info), `makhluk tanpa senjata, serangan bawaan sendiri: ${MK.map((c) => c.nama).join(', ')}`);
    const badan = (c) => c.statistik.badan ?? { jari: 0.42, tinggi: 1.5 };
    ok(PD.every((c) => badan(buto).jari > badan(c).jari && badan(buto).tinggi > badan(c).tinggi && badan(bana).jari < badan(c).jari && bana.statistik.nyawa < c.statistik.nyawa),
      `hurtbox Buto Alas (${badan(buto).jari} × ${badan(buto).tinggi} m) lebih besar, Banaspati (${badan(bana).jari} × ${(badan(bana).tinggi - badan(bana).bawah).toFixed(2)} m) lebih kecil & nyawanya (${bana.statistik.nyawa}) terendah`);

    // Tab Makhluk (semua terbuka lewat ?buka=semua): Lawan CPU → tab Makhluk → pilih makhluk → lawan → arena (tanpa Pilih
    // Senjata) → laga. Makhluk melayang dipilih terakhir: tombol Lompat-nya menjadi Lesat.
    const urut = [...MK.filter((c) => !c.melayang), ...MK.filter((c) => c.melayang)];
    const pu = await openPage('?buka=semua');
    await pu.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
    const alur = await pu.evaluate(async (namaMk) => {
      const btn = (t) => [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === t);
      const kartu = () => [...document.querySelectorAll('.cards .card')], out = [];
      btn('Lawan CPU').click();
      const pendekar = kartu().map((k) => k.querySelector('.nm').textContent);
      for (const nama of namaMk) {
        document.querySelector('.tabs [data-tab="makhluk"]').click();
        const daftar = kartu().map((k) => k.querySelector('.nm').textContent);
        kartu().find((k) => k.querySelector('.nm').textContent === nama).click();
        out.push({ nama, daftar, info: document.querySelector('.info .asal-info')?.textContent, muat: kartu().every((k) => { const r = k.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }) });
      }
      btn('Lanjut').click(); const tombol = !!btn('Pilih Arena') && !btn('Pilih Senjata');
      btn('Pilih Arena').click(); btn('Mulai!').click();
      await window.__gambar();
      const g = window.__game;
      return { pendekar, out, tombol, mode: g.mode, id: g.f1.def.id, w: g.f1.weaponId, lompat: document.querySelector('.touch [data-a="jump"], .touch .jump')?.textContent ?? [...document.querySelectorAll('.touch *')].map((x) => x.textContent.trim()).find((x) => x === 'Lesat') };
    }, urut.map((c) => c.nama));
    console.log('  alur:', JSON.stringify(alur));
    ok(alur.pendekar.join() === PD.map((c) => c.nama).join() && alur.out.every((x, i) => x.daftar.join() === MK.map((c) => c.nama).join() && x.info === urut[i].info && x.muat), 'tab Pendekar & Makhluk: isi kartu dan teks info benar, semua kartu muat di layar mendatar');
    ok(alur.tombol && alur.mode === 'fight' && alur.id === urut.at(-1).id && alur.w === null && /Lesat/.test(alur.lompat || ''), `${urut.at(-1).nama} langsung ke arena tanpa Pilih Senjata; tombol Lompat menjadi Lesat`);
    await pu.close();

    const pk = await openPage('');
    await pk.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
    const K = await pk.evaluate(async () => {
      const g = window.__game, R = {}, ev = [], V = g.camera.cam.position.constructor;
      g.frame = () => {}; // langkah logika & gambar dipanggil langsung
      const kosong = () => ({ wx: 0, wz: 0, mag: 0, pressed: [], blockHeld: false, jumpHeld: false });
      for (const k of ['hit', 'block', 'parry', 'grab', 'banting', 'lontar', 'jump', 'bolaLepas']) g.on(k, (e) => ev.push({ k, p: (e.att || e.f) === g.f1 ? 1 : 2, r: e.reaction, dmg: e.dmg, tumbang: !!e.tumbang, id: (e.att || e.f)?.moveId }));
      const mulai = (p1, p2) => { g.startMatch({ p1, p2, mode: 'training', diff: 'mudah' }); g.cpu1 = null; g.cpu2 = null; };
      const susun = (d, tunggu = 20) => {
        if (g.ultimate) g.ultimate = null;
        g.f1.reset(-d / 2, 0, Math.PI / 2); g.f2.reset(d / 2, 0, -Math.PI / 2); g.projectiles.clear(); g.slow = null; g.hitstopMs = 0; g.f1.meter = g.f2.meter = 300;
        g._playerInput = kosong; g.cpu2 = null; for (let i = 0; i < tunggu; i++) g.step(); ev.length = 0;
      };
      const jalan = (n, in1, in2, tiap) => {
        const st = [new Set(), new Set()]; let i = 0;
        g._playerInput = () => ({ ...kosong(), ...(in1?.(i) || {}) }); g.cpu2 = { think: () => ({ ...kosong(), ...(in2?.(i) || {}) }) };
        for (; i < n; i++) { g.step(); st[0].add(g.f1.state); st[1].add(g.f2.state); tiap?.(i); }
        return st.map((s) => [...s].join('/'));
      };
      const kena = (p) => ev.filter((e) => e.k === 'hit' && e.p === p), sekali = (a, f = 0) => (i) => ({ pressed: i === f ? [a] : [] });
      const gambar = () => { for (const f of [g.f1, g.f2]) { f.rig.root.position.copy(f.pos); f.rig.root.rotation.y = f.yaw; f.rig.updateFromFighter(1 / 60, f); } g.fx.update(1 / 60); g.projectiles.render(1 / 60); };

      // --- Buto Alas: super armor, tumbang, pemulihan ---
      mulai('raka', 'buto');
      susun(1.6); let st = jalan(60, (i) => ({ pressed: i % 6 === 0 && i < 50 ? ['light'] : [] }));
      R.armor = { reaksi: kena(1).map((h) => h.r), dmg: kena(1).map((h) => h.dmg), st: st[1] };
      susun(1.6); st = jalan(70, sekali('heavy')); R.berat = { reaksi: kena(1).map((h) => h.r), st: st[1] };
      susun(1.6); jalan(60, sekali('light', 6), sekali('light')); R.ayunan = { raka: kena(1).map((h) => h.r), buto: kena(2).length };
      R.pulih = { buto: g.f2.rebahFrame + g.f2.bangunFrame, raka: g.f1.rebahFrame + g.f1.bangunFrame };
      mulai('ratri', 'buto'); susun(1.4, 5);
      let kedua = false;
      st = jalan(160, (i) => ({ wx: 1, mag: i > 5 ? 1 : 0, run: true, pressed: i === 0 ? ['heavy'] : (!kedua && kena(1).length === 1 && g.f1.actionable && g.f1.pos.distanceTo(g.f2.pos) < 1.9) ? (kedua = true, ['heavy']) : [] }));
      R.tumbang = { hit: kena(1).map((h) => `${h.r}${h.tumbang ? '!' : ''}`), st: st[1] };
      // --- cengkeraman: berdiri, menangkis, Tepis, melompat ---
      mulai('buto', 'raka');
      const S = g.f1.moves.heavy.startup, cengkeram = (in2) => { susun(1.7); const s = jalan(130, sekali('heavy'), in2); return { banting: ev.some((e) => e.k === 'banting'), tepis: ev.some((e) => e.k === 'parry'), dmg: kena(1).reduce((a, h) => a + h.dmg, 0), st: s[1] }; };
      R.cengkeram = {
        berdiri: cengkeram(), tangkis: cengkeram(() => ({ blockHeld: true })),
        tepis: cengkeram((i) => ({ pressed: i === S - 1 ? ['block'] : [], blockHeld: i >= S - 1 && i < 40 })),
        lompat: cengkeram((i) => ({ pressed: i === 12 ? ['jump'] : [], wx: 1, mag: i > 10 ? 1 : 0 })),
      };
      // --- Hentak Bumi: gelombang tanah; dilompati atau dihindari dengan Lesat; bola api yang diam tetap kena ---
      const hentak = (d, in2) => { susun(d); jalan(110, sekali('jurus'), in2); return kena(1).length; };
      R.hentak = { dekat: hentak(3), jauh: hentak(6.5), lompat: hentak(3, (i) => ({ pressed: i === 27 ? ['jump'] : [] })) };
      mulai('buto', 'banaspati'); R.hentak.api = hentak(3); R.hentak.lesat = hentak(3, (i) => ({ pressed: i === 29 ? ['jump'] : [], wz: 1, mag: i >= 29 ? 1 : 0 }));
      // --- cincin kejut dipakai ulang: bekas cincin tegak harus kembali rebah di tanah (gelombang Hentak Bumi) ---
      const cincin = (opsi) => { g.fx.ring({ x: 0, y: 1, z: 0 }, 0xffffff, { life: 0.1, ...opsi }); const m = g.fx.rings.at(-1).m; return { m, y: +Math.abs(new V(0, 0, 1).applyQuaternion(m.quaternion).y).toFixed(3) }; };
      const tegak = cincin({ flat: false, hadap: { x: 1, y: 0.4, z: 0.3 } }); g.fx.update(1);
      const rebah = cincin({}); g.fx.update(1);
      R.cincin = { sama: tegak.m === rebah.m, tegak: tegak.y, rebah: rebah.y };
      // --- kamera menjauh bila ada makhluk besar ---
      const jarakKamera = (a, b) => { mulai(a, b); susun(2.4, 5); for (let i = 0; i < 400; i++) g.camera.update(1 / 60, g.f1, g.f2); return +g.camera.cam.position.distanceTo(new V((g.f1.pos.x + g.f2.pos.x) / 2, 1, (g.f1.pos.z + g.f2.pos.z) / 2)).toFixed(2); };
      R.kamera = { biasa: jarakKamera('raka', 'sekar'), buto: jarakKamera('raka', 'buto') };
      // --- Banaspati: melayang tanpa melompat, Lesat, Sambar Lesat ---
      mulai('banaspati', 'raka'); susun(8);
      let y = 0; const x0 = g.f1.pos.x; st = jalan(40, (i) => ({ pressed: i === 0 ? ['jump'] : [], wx: 1, mag: i < 14 ? 1 : 0 }), null, () => { y = Math.max(y, g.f1.pos.y); });
      R.lesat = { st: st[0], y, maju: +(g.f1.pos.x - x0).toFixed(2) };
      susun(3.4); const gerak = new Set(); jalan(50, (i) => ({ pressed: i === 0 ? ['jump'] : i === 8 ? ['light'] : [], wx: 1, mag: 1 }), null, () => { if (g.f1.state === 'attack') gerak.add(g.f1.moveId); });
      R.sambar = { gerak: [...gerak].join(), kena: kena(1).length };
      // --- Semburan Banaspati: empat bola api mengejar lawan yang berjalan ke samping ---
      const semburan = (belok) => {
        const pd = g.f1.moves.jurus.projectile, asli = pd.belok; pd.belok = belok ?? asli;
        susun(6); jalan(150, sekali('jurus'), (i) => ({ wz: 1, mag: i > 16 ? 0.6 : 0 }));
        pd.belok = asli; return { lepas: 1 + ev.filter((e) => e.k === 'bolaLepas').length, // bola pertama lepas tanpa jeda
          kena: kena(1).length };
      };
      R.semburan = { kejar: semburan(), lurus: semburan(0) };
      // --- Naga Tirta: Sapuan Ekor rendah (dilompati, ditangkis), Lilitan Naga (melilit → meremas → melontarkan) ---
      mulai('naga', 'raka');
      const jumlah = () => kena(1).reduce((a, h) => a + h.dmg, 0);
      const ekor = (in2) => { susun(1.9); const s = jalan(90, sekali('heavy'), in2); return { kena: kena(1).length, st: s[1] }; };
      R.ekor = { berdiri: ekor(), lompat: ekor((i) => ({ pressed: i === 13 ? ['jump'] : [] })), tangkis: ekor(() => ({ blockHeld: true })) };
      const SJ = g.f1.moves.jurus.startup, lilit = (in2) => { susun(1.8); const s = jalan(170, sekali('jurus'), in2); return { lontar: ev.some((e) => e.k === 'lontar'), tepis: ev.some((e) => e.k === 'parry'), kena: kena(1).length, dmg: jumlah(), st: s[1] }; };
      R.lilit = {
        berdiri: lilit(), tangkis: lilit(() => ({ blockHeld: true })),
        tepis: lilit((i) => ({ pressed: i === SJ - 1 ? ['block'] : [], blockHeld: i >= SJ - 1 && i < 40 })),
        lompat: lilit((i) => ({ pressed: i === 10 ? ['jump'] : [], wx: 1, mag: i > 8 ? 1 : 0 })),
      };
      // --- Genderuwo: super armor, Terkaman dari jauh (disisihi), hujan kerikil (dihindari dengan berpindah tempat) ---
      mulai('raka', 'genderuwo'); susun(1.6); jalan(60, (i) => ({ pressed: i % 6 === 0 && i < 50 ? ['light'] : [] })); R.bulu = kena(1).map((h) => h.r);
      mulai('genderuwo', 'raka');
      const terkam = (in2) => { susun(4.6); const x = g.f1.pos.x; let y1 = 0; jalan(110, sekali('heavy'), in2, () => { y1 = Math.max(y1, g.f1.pos.y); }); return { kena: kena(1).length, maju: +(g.f1.pos.x - x).toFixed(2), naik: +y1.toFixed(2) }; };
      R.terkam = { diam: terkam(), jalan: terkam((i) => ({ wz: 1, mag: i > 8 ? 0.6 : 0 })), lari: terkam((i) => ({ wz: 1, mag: i > 8 ? 1 : 0, run: true })) };
      const kerikil = (in2) => { susun(7); jalan(170, sekali('jurus'), in2); return { kena: kena(1).length, dmg: jumlah() }; };
      R.kerikil = { diam: kerikil(), jalan: kerikil((i) => ({ wz: 1, mag: i > 24 ? 0.6 : 0 })), tangkis: kerikil(() => ({ blockHeld: true })) };
      // --- adegan Pamungkas: manusia api terbalik; batang pohon; bersih kembali, juga bila laga diulang di tengah adegan ---
      const anak = () => { let n = 0; g.scene.traverse(() => n++); return n; };
      const adegan = (p1, sampai) => {
        mulai(p1, 'raka'); susun(5); for (let i = 0; i < 5; i++) gambar();
        const A = { sebelum: anak() }, P = new V(), Q = new V(); g.startUltimate(g.f1, g.f2);
        let f = 0; while (g.ultimate && f < (sampai ?? 600)) {
          g.step(); gambar(); f++;
          const m = g.f1.rig.manusia, G = g.f1.rig.geni;
          if (m && G?.wujud === 1) {
            const T = m.tulang, yy = (n) => T[n].getWorldPosition(P).y;
            if (!A.manusia) A.manusia = { kaki: +Math.min(yy('foot_l'), yy('foot_r')).toFixed(2), kepala: +yy('Head').toFixed(2), tangan: +Math.max(yy('hand_l'), yy('hand_r')).toFixed(2), bola: g.f1.rig.kepala.visible, dariModel: !!g.f1.rig.gltf };
            if (Math.floor(G.jalan / Math.PI) > (A.langkah || 0)) A.langkah = Math.floor(G.jalan / Math.PI);
            if (m.lidah.mesh.visible && G.lidah > 0.95) { g.f2.pos.clone(); A.lidah = +Q.copy(G.ujung).setY(0).distanceTo(P.copy(g.f2.pos).setY(0)).toFixed(2); }
          }
          if (g.ultimate?.batang) A.batang = true;
          const sk = g.f1.rig.root.scale.x; A.skala = [Math.min(A.skala?.[0] ?? 1, sk), Math.max(A.skala?.[1] ?? 1, sk)].map((x) => +x.toFixed(2));
          if (g.f1.rig.lintasan) A.lintasan = true; // badan ular dipimpin adegan
        }
        if (sampai) { g.startMatch({ p1, p2: 'raka', mode: 'training', diff: 'mudah' }); g.cpu2 = null; susun(5); }
        for (let i = 0; i < 90; i++) { g.step(); gambar(); }
        const r = g.f1.rig;
        Object.assign(A, { frame: f, kena: kena(1).length, sesudah: anak(), bersih: !g.ultimate && !r.geni && !r.ekstra && !r.lintasan && r.root.visible && r.root.scale.x === 1 && g.f1.pos.y === 0 && (!r.isApi || (r.kepala.visible && !r.manusia?.grp.parent)) });
        return A;
      };
      R.geni = adegan('banaspati'); R.geniPutus = adegan('banaspati', 130); R.amuk = adegan('buto'); R.amukPutus = adegan('buto', 120);
      R.gerbang = adegan('naga'); R.gerbangPutus = adegan('naga', 170); R.tumbuh = adegan('genderuwo'); R.tumbuhPutus = adegan('genderuwo', 172);
      return R;
    });
    console.log('  makhluk:', JSON.stringify(K));
    ok(K.armor.reaksi.length === 4 && K.armor.reaksi.every((r) => r === 'tahan') && K.armor.dmg.every((d) => d > 0) && !/stagger|knockback/.test(K.armor.st) && K.ayunan.raka[0] === 'tahan' && K.ayunan.buto >= 1,
      `Buto Alas: super armor — 4 serangan ringan (${K.armor.dmg.join(', ')}) tidak menyentaknya; ayunannya tetap mengenai lawan`);
    ok(K.berat.reaksi.join() === 'knockback' && /knockback/.test(K.berat.st), 'Buto Alas: serangan berat tetap mementalkannya');
    ok(K.tumbang.hit.join() === 'knockback,launch!' && /knockdown/.test(K.tumbang.st), `Buto Alas: dua serangan berat beruntun merebahkannya (${K.tumbang.hit.join(' → ')})`);
    ok(K.pulih.buto > K.pulih.raka * 1.2, `Buto Alas: rebah & bangun lebih lama (${K.pulih.buto} frame; pendekar ${K.pulih.raka})`);
    const Ck = K.cengkeram;
    ok(Ck.berdiri.banting && Ck.berdiri.dmg > 60 && /held/.test(Ck.berdiri.st) && /knockdown/.test(Ck.berdiri.st) && Ck.tangkis.banting && !Ck.tepis.banting && Ck.tepis.tepis && !Ck.lompat.banting,
      `Buto Alas: Cengkeram Banting (${Ck.berdiri.dmg}) menembus tangkisan; digagalkan oleh Tepis dan lompatan`);
    ok(K.hentak.dekat === 1 && K.hentak.jauh === 0 && K.hentak.lompat === 0 && K.hentak.api === 1 && K.hentak.lesat === 0, 'Hentak Bumi: gelombang kena dari 3 m, meleset dari 6,5 m, bisa dilompati; Banaspati menghindarinya dengan Lesat');
    ok(K.cincin.sama && K.cincin.tegak < 0.6 && K.cincin.rebah === 1, 'cincin kejut yang dipakai ulang kembali rebah di tanah');
    ok(K.kamera.buto > K.kamera.biasa + 1, `kamera menjauh bila ada makhluk besar (${K.kamera.biasa} → ${K.kamera.buto} m)`);
    ok(/lesat/.test(K.lesat.st) && !/jump|air|landing/.test(K.lesat.st) && K.lesat.y === 0 && K.lesat.maju > 2, `Banaspati: melayang tanpa melompat; tombol Lompat = Lesat (${K.lesat.maju} m)`);
    ok(K.sambar.gerak.split(',')[0] === 'air' && K.sambar.kena >= 1, 'Banaspati: Serang selagi Lesat = Sambar Lesat, kena');
    ok(K.semburan.kejar.lepas === bana.jurus.projectile.count && K.semburan.kejar.kena > K.semburan.lurus.kena, `Semburan Banaspati: ${K.semburan.kejar.lepas} bola api mengejar lawan yang bergerak (${K.semburan.kejar.kena} kena; tanpa kejaran ${K.semburan.lurus.kena})`);
    const M = K.geni.manusia;
    ok(M && M.dariModel && M.kaki > M.kepala + 0.8 && M.tangan < 0.4 && !M.bola && K.geni.langkah >= 3 && K.geni.lidah < 0.4,
      `Geni Sungsang: manusia api terbalik (kaki ${M?.kaki} m, kepala ${M?.kepala} m, tangan ${M?.tangan} m) melangkah ${K.geni.langkah}× dengan tangan, lidah api mencapai lawan`);
    ok(K.ekor.berdiri.kena === 1 && /launch|knockdown/.test(K.ekor.berdiri.st) && K.ekor.lompat.kena === 0 && K.ekor.tangkis.kena === 0, 'Naga Tirta: Sapuan Ekor menjatuhkan lawan; bisa dilompati dan ditangkis');
    const Lt = K.lilit, C = naga.jurus.cengkeram, utuh = [...Array(C.remas.kali).fill(C.remas.damage), C.damage].reduce((a, d, i) => a + Math.round(d * Math.max(KOMBO.minScale, 1 - i * KOMBO.scalingPerHit)), 0);
    ok(Lt.berdiri.lontar && Lt.berdiri.kena === C.remas.kali + 1 && Lt.berdiri.dmg === utuh && /held/.test(Lt.berdiri.st) && Lt.tangkis.lontar && !Lt.tepis.lontar && Lt.tepis.tepis && !Lt.lompat.lontar,
      `Lilitan Naga: ${C.remas.kali} remasan + lontaran (${Lt.berdiri.dmg}) menembus tangkisan; digagalkan oleh Tepis dan lompatan`);
    ok(K.bulu.length >= 3 && K.bulu.every((r) => r === 'tahan'), `Genderuwo: super armor (${K.bulu.length} serangan ringan tidak menyentaknya)`);
    ok(K.terkam.diam.kena === 1 && K.terkam.diam.maju > 2 && K.terkam.diam.naik > 0.4 && K.terkam.jalan.kena === 1 && K.terkam.lari.kena === 0, `Terkaman: melompat ${K.terkam.diam.maju} m (setinggi ${K.terkam.diam.naik} m) dan kena; lolos dengan berlari ke samping, tidak dengan berjalan`);
    const Kr = K.kerikil, nk = usil.jurus.projectile.count;
    ok(Kr.diam.kena >= 4 && Kr.jalan.kena <= 2 && Kr.tangkis.kena === 0, `Lempar Kerikil: ${Kr.diam.kena} dari ${nk} kerikil kena lawan yang diam (${Kr.diam.dmg}); ${Kr.jalan.kena} bila ia berpindah tempat; bisa ditangkis`);
    ok(K.gerbang.lintasan && K.gerbang.kena === naga.pamungkas.waves + 1, `Penjaga Gerbang: badan ular melingkar lalu menukik, ${K.gerbang.kena} pukulan`);
    ok(K.tumbuh.skala[0] < 0.6 && K.tumbuh.skala[1] > 1.5 && K.tumbuh.kena === usil.pamungkas.pokes + 2, `Tumbuh Sekejap: ukuran badan ×${K.tumbuh.skala[0]} lalu ×${K.tumbuh.skala[1]}, kembali ke semula; ${K.tumbuh.kena} pukulan`);
    const adegan = [K.geni, K.geniPutus, K.amuk, K.amukPutus, K.gerbang, K.gerbangPutus, K.tumbuh, K.tumbuhPutus];
    ok(adegan.every((a) => a.bersih && a.sesudah <= a.sebelum + 40) && K.amuk.batang && K.geni.kena === 5, `adegan makhluk bersih setelah selesai & bila laga diulang di tengah adegan (Amuk Alas: batang pohon muncul lalu hilang)`);
    await pk.close();
  }

  // Mode Jalur Tantangan: makhluk terkunci sampai dikalahkan, lima duel berurutan yang makin sulit, kemajuan tersimpan.
  if (ada('tantangan')) {
    const MK = CHARS.filter((c) => c.jenis === 'makhluk').map((c) => c.id), DUEL = JSON.parse(readFileSync('src/combat/data/tantangan.json', 'utf8')).duel;
    ok(DUEL.map((d) => d.jenis).join() === 'pendekar,pendekar,makhluk,pendekar,makhluk' && DUEL.at(-1).peran === 'Bos' && DUEL.every((d, i) => i === 0 || d.tingkat > DUEL[i - 1].tingkat),
      `susunan: 3 pendekar, makhluk di duel ke-3, bos makhluk di duel ke-5; tingkat CPU naik terus (${DUEL.map((d) => d.tingkat).join(' → ')})`);
    // Alat di halaman: tekan tombol, baca tab Makhluk, baca kartu jalur, selesaikan duel (nyawa salah satu dihabiskan).
    const siap = async (page) => {
      await page.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
      await page.evaluate(() => {
        const g = window.__game, semua = (sel) => [...document.querySelectorAll(sel)];
        const T = window.__T = {
          btn: (t) => semua('.screen .btn').find((x) => x.textContent.trim() === t),
          tekan: (...t) => t.every((x) => { const b = T.btn(x); b?.click(); return !!b; }),
          simpan: () => JSON.parse(localStorage.getItem('gp.tantangan')),
          tab: () => { g.showSelect('vs'); document.querySelector('.tabs [data-tab="makhluk"]').click(); return semua('.cards .card').map((k) => [k.dataset.id, k.classList.contains('locked')]); },
          jalur: () => semua('.jcard').map((k) => ({ id: k.dataset.id, st: k.className.match(/menang|kini|nanti/)[0], tingkat: k.querySelectorAll('.tingkat .on').length })),
          judul: () => document.querySelector('.screen h2')?.textContent,
          muat: () => semua('.screen > *, .screen .btn, .screen .card').map((e) => e.getBoundingClientRect()).every((r) => !r.width || (r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1)),
          akhiri: (menang) => { g.wins[menang ? 0 : 1] = 1; (menang ? g.f2 : g.f1).hp = 0; g.roundState = 'fight'; g.koPending = true; for (let i = 0; i < 2000 && !g.result; i++) g.step(); },
          duel: () => ({ mode: g.mode, p1: g.f1.def.id, w1: g.f1.weaponId, p2: g.f2.def.id, w2: g.f2.weaponId, cpu: g.cpu2.p, ronde: g.roundsToWin, spanduk: document.querySelector('.banner').textContent }),
        };
      });
    };
    const buka = async (query) => { const page = await openPage(query); await page.setViewport({ width: 800, height: 360 }); await siap(page); return page; };
    const pj = await buka('');
    const A = await pj.evaluate(async () => {
      const T = window.__T, R = { judulMuat: T.muat() };
      // tab Makhluk: semuanya terkunci; kartu terkunci hanya menampilkan keterangan, pilihan tidak berubah
      R.tab = T.tab(); const k = document.querySelector('.card[data-id="genderuwo"]'); k.click();
      R.intip = { info: document.querySelector('.info').textContent, sel: !!document.querySelector('.card.sel') }; T.tekan('Lanjut', 'Pilih Senjata'); R.senjata = T.judul();
      // Jalur Tantangan → petarung → senjata → jalur
      window.__game.showTitle(); R.alur = T.tekan('Jalur Tantangan'); R.pilihMuat = T.muat();
      R.tanpaLawan = T.tekan('Pilih Senjata'); document.querySelector('.wcard[data-id="golok"]').click(); R.lihat = T.tekan('Lihat Jalur');
      R.jalur = T.jalur(); R.jalurMuat = T.muat(); R.simpan = T.simpan();
      return R;
    });
    console.log('  jalur:', JSON.stringify(A.jalur), JSON.stringify(A.simpan));
    ok(A.judulMuat && A.pilihMuat && A.jalurMuat, 'layar judul, pilih petarung, dan jalur muat di HP mendatar 800×360');
    ok(A.tab.map((x) => x[0]).join() === MK.join() && A.tab.every((x) => x[1]) && /Terkunci/.test(A.intip.info) && /Jalur Tantangan/.test(A.intip.info) && !A.intip.sel && /Raka Wisesa/.test(A.senjata),
      `tab Makhluk: ${A.tab.length} makhluk terkunci; mengetuknya hanya menampilkan cara membukanya`);
    const sah = (j, aku) => j.length === 5 && new Set([aku, ...j.map((x) => x.id)]).size === 6 && j.every((x, i) => CHARS.find((c) => c.id === x.id).jenis === DUEL[i].jenis && x.tingkat === i + 1);
    ok(A.alur && A.tanpaLawan && A.lihat && sah(A.jalur, 'raka') && A.jalur.map((x) => x.st).join() === 'kini,nanti,nanti,nanti,nanti', 'Jalur Tantangan → Pilih Senjata → Lihat Jalur: lima lawan berbeda sesuai susunan');
    ok(A.simpan.jalur.id === 'raka' && A.simpan.jalur.s === 'golok' && A.simpan.jalur.duel === 0 && A.simpan.jalur.lawan.map((l) => l.id).join() === A.jalur.map((x) => x.id).join() && !A.simpan.terbuka.length, 'jalur tersimpan di localStorage');
    const B = await pj.evaluate(async () => {
      const T = window.__T, g = window.__game, R = { duel: [] };
      // duel 1 dimainkan sungguhan (CPU lawan CPU) sampai selesai, apa pun hasilnya; lalu kalah, lalu menang sampai duel 3
      T.tekan('Mulai Duel 1'); R.duel.push(T.duel()); g.cpu1 = new g.cpu2.constructor('sulit', 0.31);
      for (let i = 0; i < 60 * 400 && !g.result; i++) g.step();
      R.nyata = { hasil: g.result, judul: T.judul(), duel: T.simpan().jalur.duel };
      if (R.nyata.duel === 0) { T.tekan('Ulangi Duel 1'); T.akhiri(true); }
      T.tekan('Mulai Duel 2'); R.duel.push(T.duel()); T.akhiri(false);
      R.kalah = { judul: T.judul(), duel: T.simpan().jalur.duel, jalur: T.jalur(), ulang: !!T.btn('Ulangi Duel 2') };
      T.tekan('Ulangi Duel 2'); R.ulang = T.duel(); T.akhiri(true); R.belum = T.simpan().terbuka;
      T.tekan('Mulai Duel 3'); R.duel.push(T.duel()); T.akhiri(true);
      R.tiga = { judul: T.judul(), baru: document.querySelector('.jbaru')?.textContent, simpan: T.simpan(), jalur: T.jalur(), muat: T.muat() };
      return R;
    });
    console.log('  duel:', JSON.stringify(B));
    ok(B.nyata.hasil && B.nyata.hasil.wins.includes(2) && B.nyata.duel === (B.nyata.hasil.winner === 0 ? 1 : 0), `duel dimainkan sampai selesai (${B.nyata.hasil?.wins.join(' – ')}) dan hasilnya dicatat`);
    ok(B.duel[0].mode === 'fight' && B.duel[0].p1 === 'raka' && B.duel[0].w1 === 'golok' && B.duel.every((d, i) => d.p2 === A.jalur[i].id && d.w2 === A.simpan.jalur.lawan[i].s && d.ronde === 2) && /Duel 1/.test(B.duel[0].spanduk), 'tiap duel memakai lawan, senjata, dan nomor duel dari jalur');
    ok(B.kalah.judul === 'Kalah' && B.kalah.duel === 1 && B.kalah.ulang && B.ulang.p2 === B.duel[1].p2 && B.ulang.w2 === B.duel[1].w2, 'kalah: duel yang sama bisa diulang, kemajuan tidak hilang');
    ok(!B.belum.length && B.tiga.simpan.terbuka.join() === A.jalur[2].id && /Makhluk terbuka/.test(B.tiga.baru) && B.tiga.simpan.jalur.duel === 3 && B.tiga.muat && B.tiga.jalur.map((x) => x.st).join() === 'menang,menang,menang,kini,nanti',
      `makhluk duel ke-3 (${A.jalur[2].id}) terbuka setelah dikalahkan`);
    // halaman dimuat ulang: kemajuan tetap ada
    await pj.reload({ waitUntil: 'load' }); await siap(pj);
    const C = await pj.evaluate(async () => {
      const T = window.__T, R = {}; R.tab = T.tab().filter((x) => !x[1]).map((x) => x[0]);
      window.__game.showTitle(); T.tekan('Jalur Tantangan'); R.lanjut = !!T.btn('Mulai Duel 4'); R.jalur = T.jalur(); R.duel = [];
      for (const n of [4, 5]) { T.tekan(`Mulai Duel ${n}`); R.duel.push(T.duel()); T.akhiri(true); }
      R.tamat = { judul: T.judul(), simpan: T.simpan(), jalur: T.jalur() };
      // jalur kedua dengan makhluk yang sudah terbuka: tanpa Pilih Senjata, lawan makhluknya yang masih terkunci
      T.tekan('Jalur Baru'); document.querySelector('.tabs [data-tab="makhluk"]').click(); document.querySelector(`.card[data-id="${R.tab[0]}"]`).click(); T.tekan('Lihat Jalur'); R.kedua = T.jalur();
      for (let n = 1; n <= 5; n++) { T.tekan(`Mulai Duel ${n}`); T.akhiri(true); }
      R.akhir = T.simpan(); R.semua = T.tab();
      // jalur baru berkali-kali: lawan benar-benar diacak
      R.acak = []; for (let i = 0; i < 40; i++) { window.__game.showSelect('tantangan'); document.querySelector('.tabs [data-tab="pendekar"]').click(); document.querySelector('.card[data-id="sekar"]').click(); T.tekan('Pilih Senjata', 'Lihat Jalur'); R.acak.push(T.jalur().map((x) => x.id)); }
      return R;
    });
    console.log('  lanjutan:', JSON.stringify({ ...C, acak: C.acak.slice(0, 3), duel: C.duel.map((d) => d.cpu) }));
    ok(C.tab.join() === A.jalur[2].id && C.lanjut && C.jalur.map((x) => x.id).join() === A.jalur.map((x) => x.id).join(), 'setelah halaman dimuat ulang: makhluk tetap terbuka, jalur dilanjutkan dari duel 4');
    const cpu = [...B.duel, ...C.duel].map((d) => d.cpu), naik = (k, arah = 1) => cpu.every((p, i) => i === 0 || (p[k] - cpu[i - 1][k]) * arah >= 0) && (cpu[4][k] - cpu[0][k]) * arah > 0;
    ok(['block', 'parry', 'aggression', 'comboLen', 'cancel', 'ranged', 'ult', 'whiffPunish'].every((k) => naik(k)) && naik('reaction', -1) && new Set(cpu.map((p) => p.reaction)).size === 5,
      `CPU makin sulit tiap duel: waktu reaksi ${cpu.map((p) => p.reaction).join(' → ')} frame, menangkis ${cpu.map((p) => Math.round(p.block * 100)).join(' → ')}%`);
    ok(/Selesai/.test(C.tamat.judul) && C.tamat.simpan.tamat === 1 && C.tamat.simpan.jalur === null && C.tamat.simpan.terbuka.join() === [A.jalur[2].id, A.jalur[4].id].join() && C.tamat.jalur.every((x) => x.st === 'menang'), 'jalur selesai setelah bos dikalahkan: dua makhluk terbuka');
    const sisa = MK.filter((id) => !C.tamat.simpan.terbuka.includes(id));
    ok(sah(C.kedua, C.tab[0]) && sisa.every((id) => C.kedua.some((x) => x.id === id)) && C.akhir.tamat === 2 && C.akhir.terbuka.length === MK.length && C.semua.every((x) => !x[1]), 'jalur berikutnya mendahulukan makhluk yang masih terkunci; setelah dua jalur semuanya terbuka');
    const nyawa = (id) => CHARS.find((c) => c.id === id).statistik.nyawa;
    ok(C.acak.every((j) => new Set(['sekar', ...j]).size === 6 && nyawa(j[4]) > nyawa(j[2])) && new Set(C.acak.flat()).size === CHARS.length - 1 && new Set(C.acak.map((j) => j.join())).size > 20, 'lawan diacak: semua petarung lain muncul, tidak ada yang berulang, bos selalu makhluk bernyawa lebih besar');
    await pj.close();

    // ?buka=semua: semua makhluk terbuka untuk uji, tanpa menulis kemajuan.
    const ps = await buka('?buka=semua');
    const D = await ps.evaluate(() => { localStorage.removeItem('gp.tantangan'); const t = window.__T.tab(); document.querySelector('.card[data-id="naga"]').click(); return { t, sel: document.querySelector('.card.sel')?.dataset.id, simpan: localStorage.getItem('gp.tantangan') }; });
    ok(D.t.every((x) => !x[1]) && D.sel === 'naga' && D.simpan === null, '?buka=semua membuka semua makhluk tanpa mengubah kemajuan');
    // Tab Pendekar / Makhluk harus selalu bisa ditekan: tidak tertutup bilah alat di pojok kanan atas.
    const tutup = [];
    for (const [width, height] of [[640, 360], [800, 360]]) {
      await ps.setViewport({ width, height });
      tutup.push(...await ps.evaluate((nama) => {
        const T = window.__T, x = [], kotak = (sel) => [...document.querySelectorAll(sel)].map((e) => ({ t: e.textContent.trim(), r: e.getBoundingClientRect() }));
        const tumpuk = (a, b) => Math.min(a.right - b.left, b.right - a.left, a.bottom - b.top, b.bottom - a.top) > 1; // kedua kotak berpotongan lebih dari 1 px
        const periksa = (l) => {
          for (const b of kotak('.tabs button')) for (const a of kotak('.toolbar button')) if (tumpuk(a.r, b.r)) x.push(`${nama} ${l}: ${b.t} tertutup ${a.t}`);
          if (!T.muat()) x.push(`${nama} ${l}: tidak muat`);
        };
        // Huruf tiap perangkat berbeda lebar: diuji juga dengan huruf yang lebar.
        for (const huruf of ['', "'DejaVu Sans', Verdana, sans-serif"]) {
          document.documentElement.style.setProperty('--font', huruf);
          const h = huruf ? ' (huruf lebar)' : '';
          window.__game.showSelect('vs'); periksa(`petarung${h}`); T.tekan('Lanjut'); periksa(`lawan${h}`); window.__game.showSelect('tantangan'); periksa(`jalur${h}`);
        }
        document.documentElement.style.removeProperty('--font');
        return x;
      }, `${width}×${height}`));
    }
    ok(!tutup.length, `tab Pendekar & Makhluk tidak tertutup bilah alat di 640×360 dan 800×360 ${tutup.join(', ')}`);
    await ps.close();

    // Penyimpanan rusak atau diblokir: mode tetap jalan.
    const rusak = async (isi, tolak) => {
      const page = await halaman();
      page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
      await page.evaluateOnNewDocument((isi, tolak) => {
        try { if (isi !== null) localStorage.setItem('gp.tantangan', isi); else localStorage.removeItem('gp.tantangan'); } catch { /* halaman kosong */ }
        if (!tolak) return;
        for (const k of ['getItem', 'setItem']) { const asli = Storage.prototype[k]; Storage.prototype[k] = function (n, ...x) { if (n === 'gp.tantangan') throw new DOMException('penyimpanan ditolak', 'QuotaExceededError'); return asli.call(this, n, ...x); }; }
      }, isi, tolak);
      await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' }); await siap(page);
      const r = await page.evaluate(() => {
        const T = window.__T, R = { awal: T.tab().filter((x) => !x[1]).map((x) => x[0]) };
        window.__game.showTitle(); T.tekan('Jalur Tantangan'); R.pilih = !!T.btn('Pilih Senjata'); T.tekan('Pilih Senjata', 'Lihat Jalur');
        for (let n = 1; n <= 3; n++) { T.tekan(`Mulai Duel ${n}`); T.akhiri(true); }
        R.ket = document.querySelector('.hint')?.textContent; R.lanjut = !!T.btn('Mulai Duel 4'); R.akhir = T.tab().filter((x) => !x[1]).length;
        return R;
      });
      await page.close(); return r;
    };
    const E = { tolak: await rusak(null, true), teks: await rusak('{rusak', false), isi: await rusak('{"v":1,"terbuka":["buto","raka","xx"],"tamat":"x","jalur":{"id":"raka","lawan":[{"id":"xx"}],"duel":9}}', false) };
    console.log('  penyimpanan:', JSON.stringify(E));
    ok(E.tolak.lanjut && E.tolak.akhir === 1 && /menolak penyimpanan/.test(E.tolak.ket) && !E.tolak.awal.length, 'localStorage ditolak: mode tetap jalan, kemajuan berlaku selama halaman terbuka, pemain diberi tahu');
    ok(E.teks.pilih && !E.teks.awal.length && E.teks.lanjut && E.isi.pilih && E.isi.awal.join() === 'buto' && E.isi.lanjut, 'isi simpanan yang rusak diabaikan, bagian yang sah tetap dipakai');
  }

  if (ada('panel')) {
  // Panel Setel: tombol kecil membuka panel, laga berhenti selama panel terbuka, Salin Nilai.
  const pt = await openPage('');
  await pt.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  await pt.evaluate(() => window.__game.startMatch({ p1: 'raka', p2: 'sekar', mode: 'vs', diff: 'mudah' }));
  await new Promise((r) => setTimeout(r, 1500));
  const tuneBtn = await pt.evaluateHandle(() => [...document.querySelectorAll('.toolbar .tbtn')].find((b) => b.textContent === 'Setel'));
  await tuneBtn.click();
  await new Promise((r) => setTimeout(r, 200));
  const t1 = await pt.evaluate(() => ({
    open: !!document.querySelector('.tune.open'), sliders: document.querySelectorAll('.tune input[data-path]').length, st: window.__game.stateT,
    wsel: document.querySelector('.tune-wsel')?.value, w1: window.__game.f1.weaponId, wsliders: [...document.querySelectorAll('.tune input[data-senjata]')].map((i) => i.dataset.senjata),
  }));
  await new Promise((r) => setTimeout(r, 600));
  if (SHOTS) await pt.screenshot({ path: `${OUT}/panel-setel.png` });
  const t2 = await pt.evaluate(async () => {
    const g = window.__game;
    const st = g.stateT;
    const el = document.querySelector('.tune input[data-path="hitstopMs.berat"]');
    el.value = '120'; el.dispatchEvent(new Event('input', { bubbles: true }));
    const out = el.closest('.tune-row').querySelector('output').textContent;
    // senjata P1: kerusakan 1,2× → serangan P1 ikut berubah
    const base = g.f1.moves.light1.damage;
    const ew = document.querySelector('.tune input[data-senjata="kerusakan"]');
    ew.value = '1.2'; ew.dispatchEvent(new Event('input', { bubbles: true }));
    const wdmg = [base, g.f1.moves.light1.damage];
    document.querySelector('.tune [data-act="copy"]').click();
    await window.__tunggu(() => document.querySelector('.tune textarea').value && document.querySelector('.tune-msg').textContent);
    const text = document.querySelector('.tune textarea').value;
    const copyMsg = document.querySelector('.tune-msg').textContent;
    const saved = localStorage.getItem('gp.setel');
    const wsaved = localStorage.getItem('gp.setel.senjata');
    document.querySelector('.tune [data-act="reset"]').click();
    return {
      st, out, text, saved: !!saved && !!wsaved, cleared: localStorage.getItem('gp.setel') === null && localStorage.getItem('gp.setel.senjata') === null,
      msg: copyMsg, wdmg, wback: g.f1.moves.light1.damage,
    };
  });
  await pt.evaluate(() => document.querySelector('.tune [data-act="close"]').click());
  await pt.evaluate((st) => window.__tunggu(() => window.__game.stateT !== st), t2.st);
  const t3 = await pt.evaluate(() => ({ open: !!document.querySelector('.tune.open'), st: window.__game.stateT }));
  let json = null, wjson = null;
  try { json = JSON.parse(t2.text.split('JSON rasa-pukulan: ')[1].split('\n')[0]); } catch { /* diperiksa di bawah */ }
  try { wjson = JSON.parse(t2.text.split('JSON senjata: ')[1]); } catch { /* diperiksa di bawah */ }
  console.log('  panel:', JSON.stringify({ t1, out: t2.out, msg: t2.msg, json }));
  expect(t1.open && t1.sliders === 6, 'tombol Setel membuka Panel Setel berisi 6 penggeser rasa pukulan');
  expect(t1.wsel === t1.w1 && ['kecepatan', 'kerusakan', 'jangkauan'].every((k) => t1.wsliders.includes(k)), `Panel Setel: bagian senjata P1 (${t1.wsel}: ${t1.wsliders.join(', ')})`);
  expect(Math.abs(t2.wdmg[1] - t2.wdmg[0] * 1.2) <= 1 && t2.wback === t2.wdmg[0], `penggeser kerusakan senjata mengubah serangan (${t2.wdmg.join(' → ')}), Bawaan memulihkan (${t2.wback})`);
  expect(wjson && wjson[t1.w1]?.kerusakan === 1.2 && /Senjata \(weapons\.json\):/.test(t2.text), 'Salin Nilai menyertakan statistik senjata + JSON senjata');
  expect(t2.st === t1.st, 'laga Lawan CPU berhenti selama Panel Setel terbuka');
  // stateT kembali ke 0 saat intro berganti laga (frame 75), jadi cukup diperiksa berubah, bukan bertambah.
  expect(t3.st !== t2.st && !t3.open, 'laga berlanjut setelah panel ditutup');
  expect(/120 ms/.test(t2.out) && t2.saved && t2.cleared, 'penggeser mengubah nilai & tersimpan; Bawaan menghapusnya');
  expect(json && json.hitstopMs.berat === 120 && json.hitstopMs.ringan === 50 && json.getaran.kekuatan === 1 && json.bufferFrame === 6 && /Hit-stop berat: 120 ms \(bawaan 90 ms\)/.test(t2.text), 'Salin Nilai menghasilkan teks + JSON semua nilai');
  await pt.close();
  }

  if (ada('laga')) {
  // Satu ronde CPU vs CPU (dipercepat)
  const p2 = await openPage(`?autotest=1&speed=${process.env.SPEED || 6}&rounds=1`);
  await p2.waitForFunction(() => window.__game && window.__game.mode === 'fight', { timeout: 30000 });
  const t0 = Date.now();
  let shot = 0;
  while (true) {
    const st = await p2.evaluate(() => {
      const g = window.__game;
      return { result: g.result, round: g.roundState, hp1: Math.round(g.f1.hp), hp2: Math.round(g.f2.hp), t: Math.round(g.timeLeft), ult: !!g.ultimate, s1: g.f1.state, s2: g.f2.state, m1: Math.round(g.f1.meter), m2: Math.round(g.f2.meter) };
    });
    if (SHOTS && (Date.now() - t0) > shot * 4000 && shot < 8) { await p2.screenshot({ path: `${OUT}/fight-${shot}.png` }); shot++; }
    if (st.result) {
      console.log('✓ ronde selesai:', JSON.stringify(st.result));
      const fin = await p2.evaluate(() => ({ stats: window.__game.stats, t: window.__game.timeLeft }));
      console.log('  statistik:', JSON.stringify(fin.stats));
      expect(fin.stats.decisive >= 1 || fin.t <= 0, 'pukulan penentu memicu gerak lambat');
      break;
    }
    if (Date.now() - t0 > 240000) { fail(`ronde tidak selesai: ${JSON.stringify(st)}`); break; }
    if ((Date.now() - t0) % 10000 < 600) console.log('  …', JSON.stringify(st));
    await new Promise((r) => setTimeout(r, 500));
  }
  if (SHOTS) await p2.screenshot({ path: `${OUT}/result.png` });
  await p2.close();
  }
} catch (e) {
  fail(e.stack || e.message);
} finally {
  const real = errors.filter((e) => !/AudioContext|autoplay/i.test(e));
  if (real.length) { fail(`error konsol:\n  ${real.join('\n  ')}`); }
  else console.log('✓ tanpa error konsol');
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
}

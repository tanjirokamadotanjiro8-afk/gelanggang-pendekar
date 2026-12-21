// Uji e2e: bangun → sajikan dist/ → buka di Chrome (puppeteer-core, $CHROME_PATH).
// 1) Layar judul & gaya; model karakter & cadangan placeholder; tiap senjata di tangan; layar Pilih Senjata.
// 0) Keseimbangan senjata: tidak ada senjata yang unggul di semua statistik (tabel statistik dicetak).
// 2) Mekanik + rasa pukulan (hit-stop, reaksi, buffer, cancel, properti senjata, Panel Setel).
// 3) Satu ronde CPU vs CPU (senjata acak) berjalan sampai selesai, tanpa error konsol.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PORT = 4173 + Math.floor(Math.random() * 500);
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

if (!process.env.SKIP_BUILD) execSync('npx vite build', { stdio: 'inherit', env: { ...process.env, VITE_BASE: './' } });
// Server statis kecil untuk dist/ (tanpa proses tambahan).
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join('dist', p);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join('dist', 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT);

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
let failed = false;
const errors = [];
const fail = (m) => { console.error('✗', m); failed = true; };

// 0) Keseimbangan: salinan rumus weaponStats (src/combat/weapons.js) — 3 bar layar Pilih Senjata.
{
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

async function openPage(query) {
  const page = await browser.newPage();
  await page.setViewport({ width: 960, height: 540 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(`http://localhost:${PORT}/${query}`, { waitUntil: 'load' });
  return page;
}

try {
  if (SHOTS) mkdirSync(OUT, { recursive: true });
  // 1) Layar judul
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

  // 1b) Model karakter Quaternius: termuat, klip lengkap, senjata di tulang tangan, hitbox dari tulang.
  {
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
    const ok = (c, m) => { if (c) console.log('✓', m); else fail(m); };
    ok(r.karakter.raka === 'model' && r.karakter.sekar === 'model' && r.model[0] && r.model[1], 'model Raka & Sekar (Quaternius) termuat');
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
        const melee = attacks.filter((x) => m[x].hitbox); // serangan jarak dekat (anak sumpit = proyektil, tanpa hitbox)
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
    const pf = await browser.newPage();
    await pf.setViewport({ width: 960, height: 540 });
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
    ok(fb.karakter.raka === 'placeholder' && fb.karakter.sekar === 'placeholder' && !fb.model[0] && !fb.model[1] && fb.tip && fb.mode === 'fight' && !fbErrors.length,
      `tanpa berkas model → karakter placeholder tetap jalan ${fbErrors.length ? JSON.stringify(fbErrors) : ''}`);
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

  // 1b2) Mode uji bentuk kujang (?kujang=uji): siluet 2D hasil telusuran di samping model 3D, latar polos.
  {
    const kj = WEAPONS.senjata.find((w) => w.id === 'kujang'), S = kj.model.siluet;
    const pk = await openPage('?kujang=uji');
    await pk.waitForFunction(() => window.__kujangUji?.siap && window.__kujangUji.bingkai > 3, { timeout: 30000 });
    const ku = await pk.evaluate(() => {
      const c2 = document.querySelector('.kujang-uji .ku-2d'), c3 = document.querySelector('.kujang-uji .ku-3d');
      const px = c2.getContext('2d').getImageData(0, 0, c2.width, c2.height).data;
      let ink = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) ink++;
      const bg = getComputedStyle(document.querySelector('.kujang-uji')).backgroundColor;
      const btn = document.querySelector('.kujang-uji button[data-k="cermin"]');
      btn.click();
      return { ...window.__kujangUji, ink: ink / (c2.width * c2.height), w3: c3.width, h3: c3.height, view: getComputedStyle(document.getElementById('view')).display, bg, cermin: btn.getAttribute('aria-pressed') };
    });
    const ok = (c, m) => { if (c) console.log('✓', m); else fail(m); };
    const Lb = kj.jangkauan - kj.model.pangkal, [ut, vt] = S.bilah[S.ujung];
    ok(S.bilah.length >= 40 && ku.titik === S.bilah.length && ku.mata === S.mata.length && S.mata.length >= 1 && Math.abs(Math.hypot(ut, vt) - 1) < 0.002,
      `kujang: siluet ${S.bilah.length} titik telusuran (≥ 40), ${S.mata.length} lubang mata, ujung papatuk berjarak 1 tali busur dari pangkal`);
    ok(ku.tris <= 1500 && Math.abs(ku.taliBusur - Lb) < 1e-6, `?kujang=uji: model 3D ${ku.tris} segitiga, tali busur ${ku.taliBusur.toFixed(3)} m = panjang bilah/kapsul hitbox`);
    ok(ku.ink > 0.02 && ku.w3 > 100 && ku.h3 > 100 && ku.view === 'none' && ku.bg !== 'rgb(0, 0, 0)' && ku.cermin === 'true',
      `?kujang=uji: siluet 2D tergambar (${(ku.ink * 100).toFixed(1)}% kanvas) di samping kanvas 3D, latar polos ${ku.bg}, tombol Cermin`);
    if (SHOTS) await pk.screenshot({ path: `${OUT}/kujang-uji.png` });
    await pk.close();
  }

  // 1c) Layar Pilih Senjata: judul → pilih karakter → pilih senjata (pratinjau 3D berputar) → arena → laga. CPU memilih acak.
  {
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
        await new Promise((res) => setTimeout(res, 400));
        const q = (sel) => document.querySelector(`.screen.wsel ${sel}`);
        return {
          id: window.__weaponPreview.id, nama: q('h3').textContent, asal: q('.asal').textContent, info: q('.txt').textContent,
          bars: [...document.querySelectorAll('.wbar')].map((b) => [b.children[0].textContent, parseFloat(b.querySelector('i').style.width)]),
          varian: [...document.querySelectorAll('.wvar button')].map((b) => b.dataset.v), tris: window.__weaponPreview.tris, spin: window.__weaponPreview.frames > f0,
        };
      }, w.id);
      ui.push(r);
      if (SHOTS) await ps.screenshot({ path: `${OUT}/senjata-${w.id}.png` });
    }
    console.log('  pilih senjata:', JSON.stringify(ui.map(({ info, ...x }) => x)));
    const ok = (c, m) => { if (c) console.log('✓', m); else fail(m); };
    ok(nav.every(Boolean), 'alur: Lawan CPU → Lanjut → Pilih Senjata');
    ok(ui.every((u, i) => { const w = WLIST.filter((x) => !x.k || x.k === 'lurus')[i]; return u.id === w.id && u.nama === w.nama && u.info === w.info && u.asal.length > 3; }), 'tiap senjata: nama, asal, dan teks info dari weapons.json');
    ok(ui.every((u) => u.bars.map((b) => b[0]).join() === 'Jangkauan,Kecepatan,Kekuatan' && u.bars.every((b) => b[1] > 0 && b[1] <= 100)), '3 bar statistik: jangkauan, kecepatan, kekuatan');
    ok(ui.every((u) => u.spin && u.tris > 0 && u.tris <= 1500), 'pratinjau 3D berputar untuk tiap senjata (≤ 1.500 segitiga)');
    ok(ui.find((u) => u.id === 'keris')?.varian.join() === 'lurus,luk5,luk7', 'keris: varian lurus, luk 5, luk 7');
    // pilih keris luk 7 → arena → mulai: P1 memakai keris luk 7, CPU memakai senjata acak yang sah
    const fight = await ps.evaluate(async () => {
      document.querySelector('.wcard[data-id="keris"]').click();
      document.querySelector('.wvar button[data-v="luk7"]').click();
      await new Promise((res) => setTimeout(res, 300));
      const prev = window.__weaponPreview.variant;
      [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === 'Pilih Arena').click();
      [...document.querySelectorAll('.screen .btn')].find((x) => x.textContent.trim() === 'Mulai!').click();
      await new Promise((res) => setTimeout(res, 500));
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

  // 2) Mekanik pertarungan (deterministik, langkah logika dipanggil langsung)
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
    R.speed = { st: g.f1.ph?.st, base: g.f1.moves.heavy.startup };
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
    const at = (s1, d) => { setup('raka', 'sekar', s1); g.f1.reset(0, 0, Math.PI / 2); g.f2.reset(d, 0, -Math.PI / 2); hits.length = 0; };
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
    // h) Sekar: Panah Rasi menembakkan 3 panah
    setup('sekar', 'raka'); g.f1.reset(-5, 0, Math.PI / 2); g.f2.reset(5, 0, -Math.PI / 2); g.f1.meter = 100;
    press('jurus'); release('jurus'); steps(g.f1.moves.jurus.startup + 2);
    R.arrows = g.projectiles.list.length;
    g.showTitle();
    return R;
  });
  console.log('  mekanik:', JSON.stringify(mech));
  const expect = (cond, msg) => { if (cond) console.log('✓', msg); else fail(msg); };
  expect(mech.chain.length === 4 && mech.chain.every((r) => r === 'stagger'), 'rantai ringan 4 pukulan: lawan terhuyung');
  expect(mech.chainMs.every((ms) => ms === 50) && mech.lightAnticip === 0, 'hit-stop ringan 50 ms, tanpa ancang-ancang');
  expect(mech.heavy.reaction === 'knockback' && mech.heavy.ms === 90 && mech.heavy.anticip === 1, 'serangan berat: ancang-ancang, hit-stop 90 ms, terpental');
  expect(mech.bufferedChain === 'light2', 'input buffer 6 frame meneruskan rantai');
  expect(mech.noBufferChain !== 'light2' && mech.bufferBack === 'light2', 'penggeser buffer 0 frame memutus rantai, 6 frame memulihkan');
  expect(mech.speed.st === Math.round(mech.speed.base / 1.5) && mech.speedBack === mech.speed.base, 'penggeser kecepatan serangan 1,5× memendekkan ancang-ancang; Bawaan memulihkan');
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

  // 2b) Panel Setel: tombol kecil membuka panel, laga berhenti selama panel terbuka, Salin Nilai.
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
    await new Promise((r) => setTimeout(r, 300));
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
  await new Promise((r) => setTimeout(r, 600));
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

  // 3) Satu ronde CPU vs CPU (dipercepat)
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

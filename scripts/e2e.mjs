// Uji e2e: bangun → sajikan dist/ → buka di Chrome (puppeteer-core, $CHROME_PATH).
// 1) Layar judul & gaya; model karakter & cadangan placeholder. 2) Mekanik + rasa pukulan (hit-stop, reaksi, buffer, cancel, Panel Setel).
// 3) Satu ronde CPU vs CPU berjalan sampai selesai, tanpa error konsol.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PORT = 4173 + Math.floor(Math.random() * 500);
const SHOTS = process.env.SHOTS === '1';
const OUT = 'test-output';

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
    await pf.close();
  }

  // 2) Mekanik pertarungan (deterministik, langkah logika dipanggil langsung)
  const pm = await openPage('');
  await pm.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  const mech = await pm.evaluate(() => {
    const g = window.__game;
    const R = {};
    const setup = (p1 = 'raka', p2 = 'sekar') => {
      g.startMatch({ p1, p2, mode: 'training', diff: 'sedang' });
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
    g.on('hit', (e) => hits.push({ kelas: e.kelas, reaction: e.reaction, ms: e.hitstopMs }));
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
  await pm.close();

  // 2b) Panel Setel: tombol kecil membuka panel, laga berhenti selama panel terbuka, Salin Nilai.
  const pt = await openPage('');
  await pt.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  await pt.evaluate(() => window.__game.startMatch({ p1: 'raka', p2: 'sekar', mode: 'vs', diff: 'mudah' }));
  await new Promise((r) => setTimeout(r, 1500));
  const tuneBtn = await pt.evaluateHandle(() => [...document.querySelectorAll('.toolbar .tbtn')].find((b) => b.textContent === 'Setel'));
  await tuneBtn.click();
  await new Promise((r) => setTimeout(r, 200));
  const t1 = await pt.evaluate(() => ({ open: !!document.querySelector('.tune.open'), sliders: document.querySelectorAll('.tune input[type=range]').length, st: window.__game.stateT }));
  await new Promise((r) => setTimeout(r, 600));
  if (SHOTS) await pt.screenshot({ path: `${OUT}/panel-setel.png` });
  const t2 = await pt.evaluate(async () => {
    const g = window.__game;
    const st = g.stateT;
    const el = document.querySelector('.tune input[data-path="hitstopMs.berat"]');
    el.value = '120'; el.dispatchEvent(new Event('input', { bubbles: true }));
    const out = el.closest('.tune-row').querySelector('output').textContent;
    document.querySelector('.tune [data-act="copy"]').click();
    await new Promise((r) => setTimeout(r, 300));
    const text = document.querySelector('.tune textarea').value;
    const copyMsg = document.querySelector('.tune-msg').textContent;
    const saved = localStorage.getItem('gp.setel');
    document.querySelector('.tune [data-act="reset"]').click();
    return { st, out, text, saved: !!saved, cleared: localStorage.getItem('gp.setel') === null, msg: copyMsg };
  });
  await pt.evaluate(() => document.querySelector('.tune [data-act="close"]').click());
  await new Promise((r) => setTimeout(r, 600));
  const t3 = await pt.evaluate(() => ({ open: !!document.querySelector('.tune.open'), st: window.__game.stateT }));
  let json = null;
  try { json = JSON.parse(t2.text.split('JSON rasa-pukulan: ')[1]); } catch { /* diperiksa di bawah */ }
  console.log('  panel:', JSON.stringify({ t1, out: t2.out, msg: t2.msg, json }));
  expect(t1.open && t1.sliders === 6, 'tombol Setel membuka Panel Setel berisi 6 penggeser');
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

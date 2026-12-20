// Uji e2e: bangun → sajikan dist/ → buka di Chrome (puppeteer-core, $CHROME_PATH).
// 1) Layar judul termuat tanpa error konsol. 2) Satu ronde CPU vs CPU berjalan sampai selesai.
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

  // 2) Mekanik pertarungan (deterministik, langkah logika dipanggil langsung)
  const pm = await openPage('');
  await pm.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 30000 });
  const mech = await pm.evaluate(() => {
    const g = window.__game;
    const R = {};
    const setup = (p1 = 'raka', p2 = 'sekar') => {
      g.startMatch({ p1, p2, mode: 'training', diff: 'sedang' });
      g.f1.reset(-0.7, 0, Math.PI / 2); g.f2.reset(0.7, 0, -Math.PI / 2);
      g.f1.meter = 300; g.hitstop = 0;
      g.cpu2 = null;
    };
    // langkah logika (hit-stop tidak dihitung)
    const steps = (n) => { let k = 0, guard = 0; while (k < n && guard++ < 1000) { const hs = g.hitstop > 0 || g.ultimate; g.step(); if (!hs) k++; } };
    const press = (a) => g.input.pressAction(a);
    const release = (a) => g.input.releaseAction(a);
    // a) rantai ringan 4 pukulan + reaksi berbeda
    setup();
    const reactions = [];
    g.on('hit', (e) => reactions.push(e.reaction));
    for (let i = 0; i < 4; i++) { press('light'); release('light'); steps(14); }
    steps(40);
    R.chain = reactions.slice();
    // b) berat → terpental
    setup(); reactions.length = 0;
    press('heavy'); release('heavy'); steps(30);
    R.heavyReaction = reactions[0]; R.heavyState = g.f2.state;
    // c) input buffer: tekan Serang 5 frame sebelum jendela rantai terbuka
    setup(); reactions.length = 0;
    press('light'); release('light');
    const m = g.f1.moves.light1; steps(m.startup + m.active - 1 - 5 + 1);
    press('light'); release('light'); steps(8);
    R.bufferedChain = g.f1.moveId;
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
    // g) Pamungkas: adegan sinematik lalu lawan terlempar
    setup(); g.f1.meter = 300;
    press('ultimate'); release('ultimate'); for (let i = 0; i < 4 && !g.ultimate; i++) g.step();
    R.ultStarted = !!g.ultimate;
    let frames = 0; while (g.ultimate && frames < 600) { g.step(); frames++; }
    R.ultFrames = frames; R.ultDefState = g.f2.state; R.ultDmg = g.f2.maxHp - g.f2.hp;
    // h) Sekar: Panah Rasi menembakkan 3 panah
    setup('sekar', 'raka'); g.f1.reset(-5, 0, Math.PI / 2); g.f2.reset(5, 0, -Math.PI / 2); g.f1.meter = 100;
    press('jurus'); release('jurus'); steps(g.f1.moves.jurus.startup + 2);
    R.arrows = g.projectiles.list.length;
    g.showTitle();
    return R;
  });
  console.log('  mekanik:', JSON.stringify(mech));
  const expect = (cond, msg) => { if (cond) console.log('✓', msg); else fail(msg); };
  expect(mech.chain.length === 4 && mech.chain.slice(0, 3).every((r) => r === 'stagger') && mech.chain[3] === 'knockback', 'rantai ringan 4 pukulan: terhuyung ×3 lalu terpental');
  expect(mech.heavyReaction === 'knockback', 'serangan berat membuat terpental');
  expect(mech.bufferedChain === 'light2', 'input buffer ±6 frame meneruskan rantai');
  expect(mech.cancel.moveId === 'jurus' && mech.cancel.cancels === 1, 'cancel dari serangan ringan ke jurus');
  expect(mech.parry.p1 === 'parried' && mech.parry.parries === 1, 'tepis membuat penyerang terhuyung');
  expect(mech.block.p2 === 'blockstun' && mech.block.parries === 0, 'tangkis biasa tanpa tepis');
  expect(mech.ultStarted && mech.ultFrames >= 180 && mech.ultFrames <= 300 && ['launch', 'koAir'].includes(mech.ultDefState) && mech.ultDmg > 200, 'pamungkas sinematik 3–5 dtk lalu lawan terlempar');
  expect(mech.arrows === 3, 'Panah Rasi menembakkan 3 panah');
  await pm.close();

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
    if (st.result) { console.log('✓ ronde selesai:', JSON.stringify(st.result)); break; }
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

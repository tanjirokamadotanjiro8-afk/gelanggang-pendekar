// Uji keseimbangan petarung (pendekar & makhluk): CPU vs CPU untuk tiap pasangan (kedua sisi), senjata bawaan, langkah
// logika dipanggil langsung (cepat, tanpa menunggu waktu nyata). Mencetak persentase menang tiap petarung per tingkat CPU,
// matriks pertarungan, dan rata-rata kerusakan per ronde.
//   npm run imbang                       — 60 laga per pasangan per sisi, CPU sulit & sedang
//   N=100 TINGKAT=sulit npm run imbang   — jumlah laga & tingkat lain; SKIP_BUILD=1 memakai dist/ yang ada
//   PARALEL=3                            — jumlah tab yang bertanding bersamaan (bawaan: jumlah inti CPU − 1, maks. 4)
// Benih CPU di game tetap (laga Tonton selalu sama); di uji ini tiap laga memakai benih acak.
// Laga dijalankan per pasangan (satu panggilan halaman per pasangan & tingkat) agar tidak melewati batas waktu protokol.
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import { cpus } from 'node:os';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const N = parseInt(process.env.N || '60', 10);
const TINGKAT = (process.env.TINGKAT || 'sulit,sedang').split(',');
const PARALEL = Math.max(1, parseInt(process.env.PARALEL || String(Math.min(4, cpus().length - 1)), 10) || 1);
const CHARS = JSON.parse(readFileSync('src/combat/data/characters.json', 'utf8')).karakter;

if (!process.env.SKIP_BUILD) execSync('npx vite build', { stdio: 'inherit', env: { ...process.env, VITE_BASE: './' } });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const PORT = 5200 + Math.floor(Math.random() * 500);
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = join('dist', p);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join('dist', 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT);
// Satu peramban per tab: tab latar belakang tidak menjalankan requestAnimationFrame dan diperlambat peramban.
const browsers = [];
const errors = [];
const bukaTab = async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, protocolTimeout: 15 * 60 * 1000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  browsers.push(browser);
  const page = (await browser.pages())[0] || await browser.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 60000 });
  return page;
};
const tabs = await Promise.all(Array.from({ length: PARALEL }, bukaTab));

// N laga untuk satu pasangan (a = sisi kiri, b = sisi kanan) di satu tingkat CPU.
const tanding = (page, a, b, diff) => page.evaluate((a, b, N, diff) => {
  const g = window.__game, hasil = { menangA: 0, menangB: 0, rusakA: 0, rusakB: 0 };
  // Logika saja, tanpa gambar dan tulisan HUD: ribuan laga tanpa jeda menumpuk memori GPU dan elemen halaman (uji jadi lambat).
  g.gambarSekali = () => {};
  Object.assign(g.hud, { damageNumber() {}, flash() {}, showBanner() {} });
  for (let r = 0; r < N; r++) {
    g.startMatch({ p1: a, p2: b, mode: 'watch', diff, rounds: 1, s1: null, s2: null });
    g.cpu1.rnd = Math.random; g.cpu2.rnd = Math.random;
    let guard = 0;
    while (g.roundState !== 'ko' && guard++ < 60 * 130) g.step();
    g.fx.update(9); // bagian gambar tidak jalan di sini: habiskan efek (cincin) laga ini agar tidak menumpuk
    hasil.rusakA += g.f2.maxHp - g.f2.hp; hasil.rusakB += g.f1.maxHp - g.f1.hp;
    if (g.roundWinner === 0) hasil.menangA++; else if (g.roundWinner === 1) hasil.menangB++;
  }
  g.showTitle();
  return hasil;
}, a, b, N, diff);

const pct = (a, b) => `${Math.round((100 * a) / Math.max(1, b))}%`.padStart(4);
const ids = CHARS.map((c) => c.id), nama = Object.fromEntries(CHARS.map((c) => [c.id, c.nama]));
const rata = Object.fromEntries(ids.map((id) => [id, []]));
for (const diff of TINGKAT) {
  const per = {}, lawan = {};
  for (const a of ids) { per[a] = { menang: 0, ronde: 0, kerusakan: 0 }; lawan[a] = {}; for (const b of ids) lawan[a][b] = [0, 0]; }
  const antre = [];
  for (const a of ids) for (const b of ids) if (a !== b) antre.push([a, b]);
  const total = antre.length;
  let selesai = 0;
  await Promise.all(tabs.map(async (page) => {
    for (let job = antre.shift(); job; job = antre.shift()) {
      const [a, b] = job, h = await tanding(page, a, b, diff);
      per[a].ronde += N; per[b].ronde += N;
      per[a].kerusakan += h.rusakA; per[b].kerusakan += h.rusakB;
      per[a].menang += h.menangA; per[b].menang += h.menangB;
      lawan[a][b][0] += h.menangA; lawan[a][b][1] += N;
      lawan[b][a][0] += h.menangB; lawan[b][a][1] += N;
      if (++selesai % 6 === 0 || selesai === total) process.stderr.write(`  [${diff}] ${selesai}/${total} pasangan\n`);
    }
  }));
  console.log(`\nCPU ${diff} vs CPU ${diff} — ${N} laga per pasangan per sisi, senjata bawaan`);
  console.log(`  ${'petarung'.padEnd(16)} menang  kerusakan/ronde   vs ${ids.map((b) => b.padStart(10)).join('')}`);
  for (const a of ids) {
    const P = per[a];
    rata[a].push(P.menang / P.ronde);
    const row = ids.map((b) => (a === b ? '–' : pct(...lawan[a][b])).padStart(10)).join('');
    console.log(`  ${nama[a].padEnd(16)} ${pct(P.menang, P.ronde)}   ${String(Math.round(P.kerusakan / P.ronde)).padStart(6)}           ${row}`);
  }
}
if (TINGKAT.length > 1) {
  console.log(`\nRata-rata (${TINGKAT.join(' & ')}):`);
  for (const a of ids) console.log(`  ${nama[a].padEnd(16)} ${pct(rata[a].reduce((x, y) => x + y, 0), rata[a].length)}`);
}
if (errors.length) console.log('\nerror halaman:\n  ' + errors.join('\n  '));
await Promise.all(browsers.map((b) => b.close()));
server.close();
process.exit(errors.length ? 1 : 0);

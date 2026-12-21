// Uji keseimbangan pendekar: CPU vs CPU untuk tiap pasangan karakter (kedua sisi), senjata bawaan, langkah logika
// dipanggil langsung (cepat, tanpa menunggu waktu nyata). Mencetak persentase menang tiap pendekar per tingkat CPU,
// matriks pertarungan, dan rata-rata kerusakan per ronde.
//   npm run imbang                       — 60 laga per pasangan per sisi, CPU sulit & sedang
//   N=100 TINGKAT=sulit npm run imbang   — jumlah laga & tingkat lain; SKIP_BUILD=1 memakai dist/ yang ada
// Benih CPU di game tetap (laga Tonton selalu sama); di uji ini tiap laga memakai benih acak.
import { execSync } from 'node:child_process';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, extname } from 'node:path';
import puppeteer from 'puppeteer-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const N = parseInt(process.env.N || '60', 10);
const TINGKAT = (process.env.TINGKAT || 'sulit,sedang').split(',');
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
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game && document.querySelector('.title-logo'), { timeout: 60000 });

const pct = (a, b) => `${Math.round((100 * a) / Math.max(1, b))}%`.padStart(4);
const ids = CHARS.map((c) => c.id), nama = Object.fromEntries(CHARS.map((c) => [c.id, c.nama]));
const rata = Object.fromEntries(ids.map((id) => [id, []]));
for (const diff of TINGKAT) {
  const R = await page.evaluate((ids, N, diff) => {
    const g = window.__game, per = {}, lawan = {};
    for (const a of ids) { per[a] = { menang: 0, ronde: 0, kerusakan: 0 }; lawan[a] = {}; for (const b of ids) lawan[a][b] = [0, 0]; }
    for (const a of ids) for (const b of ids) {
      if (a === b) continue;
      for (let r = 0; r < N; r++) {
        g.startMatch({ p1: a, p2: b, mode: 'watch', diff, rounds: 1, s1: null, s2: null });
        g.cpu1.rnd = Math.random; g.cpu2.rnd = Math.random;
        let guard = 0;
        while (g.roundState !== 'ko' && guard++ < 60 * 130) g.step();
        const w = g.roundWinner;
        per[a].ronde++; per[b].ronde++;
        per[a].kerusakan += g.f2.maxHp - g.f2.hp; per[b].kerusakan += g.f1.maxHp - g.f1.hp;
        lawan[a][b][1]++; lawan[b][a][1]++;
        if (w === 0) { per[a].menang++; lawan[a][b][0]++; } else if (w === 1) { per[b].menang++; lawan[b][a][0]++; }
      }
    }
    g.showTitle();
    return { per, lawan };
  }, ids, N, diff);
  console.log(`\nCPU ${diff} vs CPU ${diff} — ${N} laga per pasangan per sisi, senjata bawaan`);
  console.log(`  ${'pendekar'.padEnd(16)} menang  kerusakan/ronde   vs ${ids.map((b) => b.padStart(6)).join('')}`);
  for (const a of ids) {
    const P = R.per[a];
    rata[a].push(P.menang / P.ronde);
    const row = ids.map((b) => (a === b ? '     –' : pct(...R.lawan[a][b]).padStart(6))).join('');
    console.log(`  ${nama[a].padEnd(16)} ${pct(P.menang, P.ronde)}   ${String(Math.round(P.kerusakan / P.ronde)).padStart(6)}           ${row}`);
  }
}
if (TINGKAT.length > 1) {
  console.log(`\nRata-rata (${TINGKAT.join(' & ')}):`);
  for (const a of ids) console.log(`  ${nama[a].padEnd(16)} ${pct(rata[a].reduce((x, y) => x + y, 0), rata[a].length)}`);
}
if (errors.length) console.log('\nerror halaman:\n  ' + errors.join('\n  '));
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);

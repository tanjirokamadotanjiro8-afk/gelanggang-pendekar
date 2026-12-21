// Mode uji bentuk kujang (?kujang=uji): siluet 2D hasil telusuran foto di samping model 3D game, latar polos,
// skala & posisi sama, untuk dibandingkan dengan foto referensi di HP. Data: weapons.json → kujang → model.siluet.
import * as THREE from 'three';
import { getWeapon, bladeLength } from '../combat/weapons.js';
import { createWeaponModel } from '../characters/weaponModels.js';
import { initStyle, getStyle } from '../core/style.js';

const NAMA = { papatuk: 'papatuk', beuteung: 'beuteung', tonggong: 'tonggong', tadah: 'tadah', siih: 'siih', mata: 'mata', selut: 'selut', gagang: 'gagang' };
const fmt = (x, d = 2) => x.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

export function mulaiUjiKujang(view, ui) {
  initStyle();
  view.style.display = 'none';
  const w = getWeapon('kujang'), M = w.model, S = M.siluet, Lb = bladeLength(w), P0 = M.pangkal;
  ui.innerHTML = `
    <div class="kujang-uji">
      <header>
        <b>Uji bentuk kujang — ragam ${M.ragam || 'ciung'}</b>
        <span class="ku-info"></span>
        <span class="ku-tombol">
          <button type="button" data-k="titik" aria-pressed="true">Titik</button>
          <button type="button" data-k="nama" aria-pressed="true">Nama bagian</button>
          <button type="button" data-k="cermin" aria-pressed="false">Cermin</button>
          <button type="button" data-k="putar" aria-pressed="false">Putar 3D</button>
          <a href="./">Ke game</a>
        </span>
      </header>
      <div class="ku-panel"><canvas class="ku-2d"></canvas><div class="ku-cap">Siluet 2D hasil telusuran (${S.bilah.length} titik)</div></div>
      <div class="ku-panel"><canvas class="ku-3d"></canvas><div class="ku-cap">Model 3D di game (toon + garis tepi)</div></div>
      <footer></footer>
    </div>`;
  const root = ui.querySelector('.kujang-uji');
  const cv2 = root.querySelector('.ku-2d'), cv3 = root.querySelector('.ku-3d');
  root.querySelector('footer').textContent = `Referensi: ${S.sumber}`;
  const opt = { titik: true, nama: true, cermin: false, putar: false };

  // ---- batas gambar (satuan tali busur): bilah + selut + gagang
  const all = [...S.bilah.map(([u, v]) => [u, v]), ...[...S.selut, ...S.gagang].flatMap(([u, v, r]) => [[u - r, v], [u + r, v]])];
  const ext = all.reduce((b, [u, v]) => [Math.min(b[0], u), Math.max(b[1], u), Math.min(b[2], v), Math.max(b[3], v)], [Infinity, -Infinity, Infinity, -Infinity]);
  const span = [ext[1] - ext[0], ext[3] - ext[2]], mid = [(ext[0] + ext[1]) / 2, (ext[2] + ext[3]) / 2];

  // ---- 3D: renderer transparan di atas latar polos panel, kamera ortografis tegak lurus sisi pipih
  const renderer = new THREE.WebGLRenderer({ canvas: cv3, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xffffff, 0);
  const scene = new THREE.Scene(), st = getStyle();
  scene.add(new THREE.HemisphereLight(st.ambient.sky, st.ambient.ground, st.ambient.intensity));
  const sun = new THREE.DirectionalLight(st.light.color, st.light.intensity);
  sun.position.set(...st.light.direction).multiplyScalar(10);
  scene.add(sun);
  const built = createWeaponModel(w, {});
  // Kerangka senjata (bilah −Y, perut +Z, tebal X) → dunia: bilah ke atas (+Y), perut ke kanan (+X), sisi pipih ke kamera.
  const spin = new THREE.Group(), holder = new THREE.Group();
  holder.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 0, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  holder.add(built.group);
  // Pusat putaran = tengah gambar; titik pangkal bilah = dunia (0, P0) = siluet (0, 0).
  const cx = mid[0] * Lb, cy = P0 + mid[1] * Lb;
  holder.position.set(-cx, -cy, 0);
  spin.add(holder);
  scene.add(spin);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -5, 5);
  cam.position.set(0, 0, 2);
  cam.lookAt(0, 0, 0);

  const info = root.querySelector('.ku-info');
  info.textContent = `${S.bilah.length} titik siluet · ${S.mata.length} mata · ${built.tris.toLocaleString('id-ID')} segitiga · tali busur bilah ${fmt(Lb)} m (= kapsul hitbox)`;
  window.__kujangUji = { titik: S.bilah.length, mata: S.mata.length, tris: built.tris, taliBusur: Lb, siap: false, bingkai: 0 };

  // ---- skala bersama: px per satuan tali busur, sama untuk kedua panel
  let k = 1, W = 1, H = 1, dpr = 1;
  const fit = () => {
    const r = cv2.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(50, r.width); H = Math.max(50, r.height);
    k = Math.min((W * 0.8) / span[0], ((H - TOP) * 0.9) / span[1]);
    cv2.width = Math.round(W * dpr); cv2.height = Math.round(H * dpr);
    renderer.setSize(W, H, false);
    // 1 satuan tali busur = k px ⇒ 1 m = k / Lb px (skala 3D = skala 2D)
    const m = k / Lb;
    cam.left = -W / 2 / m; cam.right = W / 2 / m; cam.top = (H / 2 + TOP / 2) / m; cam.bottom = -(H / 2 - TOP / 2) / m;
    cam.updateProjectionMatrix();
  };
  const TOP = 22; // ruang judul panel
  const X = (u) => W / 2 + (opt.cermin ? -1 : 1) * (u - mid[0]) * k;
  const Y = (v) => TOP / 2 + H / 2 - (v - mid[1]) * k;

  const draw2d = () => {
    const g = cv2.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round';
    const C = M.warna, ink = '#2A1E18';
    // gagang & selut: poligon dari irisan [u tengah, v, setengah lebar]
    const band = (rows, fill) => {
      g.beginPath();
      rows.forEach(([u, v, r], i) => (i ? g.lineTo(X(u - r), Y(v)) : g.moveTo(X(u - r), Y(v))));
      [...rows].reverse().forEach(([u, v, r]) => g.lineTo(X(u + r), Y(v)));
      g.closePath();
      g.fillStyle = fill; g.fill();
      g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
    };
    band(S.gagang, C.gagang);
    band(S.selut, C.selut);
    // bilah + lubang mata (evenodd)
    g.beginPath();
    S.bilah.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
    g.closePath();
    for (const [u, v, r] of S.mata) { g.moveTo(X(u) + r * k, Y(v)); g.arc(X(u), Y(v), r * k, 0, Math.PI * 2, true); }
    g.fillStyle = C.bilah; g.fill('evenodd');
    g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
    for (const [u, v, r] of S.mata) {
      g.beginPath(); g.arc(X(u), Y(v), r * k, 0, Math.PI * 2);
      g.fillStyle = C.emas; g.fill();
      g.strokeStyle = ink; g.lineWidth = 1; g.stroke();
    }
    // tali busur pangkal → ujung = panjang kapsul hitbox
    const [ut, vt] = S.bilah[S.ujung];
    g.setLineDash([6, 5]); g.strokeStyle = '#3B6EA5'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(ut), Y(vt)); g.stroke(); g.setLineDash([]);
    if (opt.titik) {
      g.font = '10px sans-serif'; g.textAlign = 'center';
      const n = S.bilah.length;
      S.bilah.forEach(([u, v], i) => {
        g.beginPath(); g.arc(X(u), Y(v), i === S.ujung || i === 0 ? 3.2 : 2.2, 0, Math.PI * 2);
        g.fillStyle = i === S.ujung ? '#C0392B' : '#1F6FB2'; g.fill();
        if (i % 5 === 0) {
          // nomor titik di luar siluet, searah normal garis tepi (titik berlawanan jarum jam → normal = kanan arah jalan)
          const [ua, va] = S.bilah[(i - 1 + n) % n], [ub, vb] = S.bilah[(i + 1) % n];
          let nx = X(ub) - X(ua), ny = Y(vb) - Y(va);
          const l = Math.hypot(nx, ny) || 1;
          [nx, ny] = opt.cermin ? [ny / l, -nx / l] : [-ny / l, nx / l];
          g.fillStyle = '#1F3A5A'; g.fillText(String(i), X(u) + nx * 11, Y(v) + ny * 11 + 3);
        }
      });
    }
    if (opt.nama) {
      const L = { ...(S.label || {}) };
      const tag = (txt, u, v, du) => {
        const x = X(u), y = Y(v), dx = (opt.cermin ? -1 : 1) * du * k;
        g.strokeStyle = '#5A4A3A'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y); g.stroke();
        g.font = 'bold 12px sans-serif'; g.textAlign = dx >= 0 ? 'left' : 'right';
        g.fillStyle = '#3A2A1A'; g.fillText(txt, x + dx + (dx >= 0 ? 3 : -3), y + 4);
      };
      const side = (u) => (u >= mid[0] ? 1 : -1);
      const at = (i, name) => { const [u, v] = S.bilah[i]; tag(name, u, v, side(u) * (0.12 + Math.abs(u - mid[0]))); };
      at(S.ujung, NAMA.papatuk);
      for (const [name, idx] of Object.entries(L)) for (const i of [].concat(idx).slice(0, 1)) if (NAMA[name] && S.bilah[i]) at(i, NAMA[name]);
      if (S.mata.length) { const [u, v] = S.mata[0]; tag(`${NAMA.mata} (${S.mata.length})`, u, v, side(u) * 0.2); }
      const sl = S.selut[Math.floor(S.selut.length / 2)], gg = S.gagang[Math.floor(S.gagang.length / 2)];
      tag(NAMA.selut, sl[0] + sl[2], sl[1], 0.1);
      tag(NAMA.gagang, gg[0] + gg[2], gg[1], 0.1);
    }
  };

  let last = performance.now(), ang = 0;
  const loop = (t) => {
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (opt.putar) ang += dt * 0.9; else ang = 0;
    spin.rotation.y = ang;
    spin.scale.x = opt.cermin ? -1 : 1;
    renderer.render(scene, cam);
    window.__kujangUji.bingkai++;
    window.__kujangUji.siap = true;
    requestAnimationFrame(loop);
  };
  const redraw = () => { fit(); draw2d(); };
  root.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.k;
    opt[key] = !opt[key];
    b.setAttribute('aria-pressed', String(opt[key]));
    draw2d();
  }));
  window.addEventListener('resize', redraw);
  redraw();
  requestAnimationFrame(loop);
}

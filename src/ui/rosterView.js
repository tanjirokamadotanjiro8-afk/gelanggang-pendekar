// Mode uji roster: ?roster=siluet (semua karakter berjajar sebagai siluet gelap) atau ?roster=warna (warna asli).
// Tiap karakter harus bisa dikenali dari siluetnya saja. Tampilan uji, bukan bagian permainan: latar polos tanpa
// gelanggang, tombol sudut pandang (depan / ¾ / samping), nama, dan pengukuran tumpang-tindih siluet
// (window.__roster.ukur(), dipakai e2e). Tambahan: &fokus=<id karakter> (dekat), &sudut=depan|samping|34.
import * as THREE from 'three';
import { ROSTER } from '../characters/roster.js';
import { PALETTES } from '../characters/palette.js';
import { createRig } from '../characters/modelLoader.js';
import { Fighter } from '../combat/fighter.js';

// Warna tampilan uji (bukan gaya permainan): kertas terang & tinta siluet (bukan #000000, CLAUDE.md §2).
const KERTAS = 0xe9e3d5, TINTA = 0x1d1916, LATAR_WARNA = 0x8f9aa6;
const JARAK = 1.55; // ruang tiap karakter (m); makhluk besar: dikali ukurannya
const TINGGI = 2.25; // tinggi bingkai (m) untuk pendekar; makhluk besar: 1,95 m × ukurannya
const BINGKAI = 3.6; // sisi bingkai pengukuran siluet (m): x ±1,8, y −0,1 … 3,5
const SUDUT = { depan: 0, '¾': -Math.PI / 4, samping: -Math.PI / 2 };

export class RosterView {
  constructor(game, kind = 'siluet') {
    this.game = game;
    this.kind = kind === 'warna' ? 'warna' : 'siluet';
    const q = new URLSearchParams(location.search);
    this.view = { samping: 'samping', 34: '¾' }[q.get('sudut')] || 'depan';
    this.fokus = q.get('fokus') || null;
    this.showNames = true;
    this.t = 0;
    const g = game;
    g.mode = 'roster';
    g.hud.show(false); g.touch.show(false);
    g.toolbar?.classList.add('menu'); g.perf?.setMenu?.(true);
    g.screens.clear?.();
    // Hanya cahaya gelanggang yang dipakai: langit, tanah, bambu, lentera disembunyikan.
    for (const o of g.arena.group.children) o.visible = o === g.arena.hemi || o === g.arena.sun;
    g.arena.leafEnabled = false;
    this.fog = g.scene.fog; g.scene.fog = null;
    this.ink = new THREE.MeshBasicMaterial({ color: TINTA, fog: false });
    // Karakter berjajar menghadap kamera (+Z), senjata bawaan.
    const ruang = ROSTER.map((d) => JARAK * Math.max(1, d.ukuran * 0.95));
    this.lebar = ruang.reduce((a, b) => a + b, 0);
    let kiri = -this.lebar / 2;
    this.items = ROSTER.map((def, i) => {
      const f = new Fighter(g, i % 2, def, PALETTES[def.paletteKey], {});
      const rig = createRig(def, f.palette, { weapon: f.weapon, variant: f.weaponVariant });
      f.rig = rig;
      const x = kiri + ruang[i] / 2;
      kiri += ruang[i];
      f.reset(x, 0, 0);
      rig.root.position.copy(f.pos);
      g.scene.add(rig.root);
      return { def, f, rig, x, ruang: ruang[i], tinggi: Math.max(TINGGI, 1.95 * def.ukuran) };
    });
    this.cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
    this._ui();
    this._apply();
    g.rosterView = this;
    if (typeof window !== 'undefined') window.__roster = this;
  }

  _ui() {
    const el = document.createElement('div');
    el.className = 'roster-ui';
    el.innerHTML = `
      <div class="roster-bar">
        <button data-k="jenis"></button>
        <button data-k="sudut"></button>
        <button data-k="nama">Nama</button>
        <a class="roster-out" href="${location.pathname}">Keluar</a>
      </div>
      <div class="roster-names"></div>`;
    this.game.uiRoot.appendChild(el);
    this.el = el;
    this.names = el.querySelector('.roster-names');
    this.names.innerHTML = this.items.map((it) => `<div class="roster-name">${it.def.name}<small>${it.def.school}</small></div>`).join('');
    el.querySelector('[data-k=jenis]').onclick = () => { this.kind = this.kind === 'siluet' ? 'warna' : 'siluet'; this._apply(); };
    el.querySelector('[data-k=sudut]').onclick = () => {
      const keys = Object.keys(SUDUT);
      this.view = keys[(keys.indexOf(this.view) + 1) % keys.length]; this._apply();
    };
    el.querySelector('[data-k=nama]').onclick = () => { this.showNames = !this.showNames; this._apply(); };
  }

  _apply() {
    const sil = this.kind === 'siluet';
    this.game.scene.background = new THREE.Color(sil ? KERTAS : LATAR_WARNA);
    this.game.scene.overrideMaterial = sil ? this.ink : null;
    for (const it of this.items) {
      it.rig.blob.visible = !sil;
      it.f.yaw = SUDUT[this.view];
    }
    this.el.querySelector('[data-k=jenis]').textContent = sil ? 'Siluet' : 'Warna';
    this.el.querySelector('[data-k=sudut]').textContent = `Sudut: ${this.view}`;
    this.names.style.display = this.showNames ? '' : 'none';
  }

  /** Kamera memuat seluruh jajaran (ukuran layar apa pun). */
  _frameCamera() {
    const c = this.cam, w = innerWidth, h = innerHeight;
    c.aspect = w / h;
    const focus = this.items.find((it) => it.def.id === this.fokus);
    const span = focus ? focus.ruang : this.lebar + 0.4, tall = focus ? focus.tinggi : Math.max(...this.items.map((it) => it.tinggi)), cx = focus ? focus.x : 0;
    const vf = THREE.MathUtils.degToRad(c.fov);
    const dist = Math.max(tall / 2 / Math.tan(vf / 2), span / 2 / (Math.tan(vf / 2) * c.aspect)) + (focus ? 0.6 : 2);
    c.position.set(cx, tall * 0.444, dist);
    c.lookAt(cx, tall * 0.422, 0);
    c.updateProjectionMatrix();
    // Nama di bawah kaki tiap karakter.
    if (this.showNames) {
      const v = new THREE.Vector3();
      this.names.querySelectorAll('.roster-name').forEach((n, i) => {
        v.set(this.items[i].x, -0.08, 0).project(c);
        n.style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
        n.style.top = `${(-v.y * 0.5 + 0.5) * 100}%`;
      });
    }
  }

  /** Dipanggil Game.frame() menggantikan logika pertandingan. */
  frame(dt) {
    this.t += dt;
    for (const it of this.items) {
      it.f.stateFrame++;
      it.rig.root.position.copy(it.f.pos);
      it.rig.root.rotation.y = it.f.yaw;
      it.rig.updateFromFighter(dt, it.f);
    }
    this._frameCamera();
    return this.cam;
  }

  /**
   * Ukur siluet: tiap karakter digambar sendiri (pose diam, tampak depan & samping) ke target kecil, lalu dihitung
   * tinggi/lebar (m) dan tumpang-tindih (IoU) siluet tiap pasangan — makin kecil makin mudah dibedakan.
   */
  ukur(size = 240) {
    const g = this.game, r = g.renderer;
    const rt = new THREE.WebGLRenderTarget(size, size);
    const buf = new Uint8Array(size * size * 4);
    const cam = new THREE.OrthographicCamera(-BINGKAI / 2, BINGKAI / 2, BINGKAI - 0.1, -0.1, 0.1, 50);
    const prev = { bg: g.scene.background, ov: g.scene.overrideMaterial };
    g.scene.background = new THREE.Color(0xffffff);
    g.scene.overrideMaterial = this.ink;
    const masks = {};
    const out = { karakter: {}, pasangan: [] };
    for (const o of this.items) o.rig.blob.visible = false;
    for (const view of ['depan', 'samping']) {
      for (const it of this.items) {
        for (const o of this.items) o.rig.root.visible = o === it;
        it.rig.root.position.set(0, 0, 0);
        it.rig.root.rotation.y = SUDUT[view];
        it.rig.root.updateMatrixWorld(true);
        cam.position.set(0, 0, 10); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); // bingkai y −0,1…3,5 m
        r.setRenderTarget(rt);
        r.render(g.scene, cam);
        r.readRenderTargetPixels(rt, 0, 0, size, size, buf);
        const m = new Uint8Array(size * size);
        let minX = size, maxX = -1, minY = size, maxY = -1;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          if (buf[(y * size + x) * 4] < 128) {
            m[y * size + x] = 1;
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
        masks[`${it.def.id}|${view}`] = m;
        const px = BINGKAI / size;
        const k = (out.karakter[it.def.id] ||= {});
        k[view] = { tinggi: +((maxY - minY + 1) * px).toFixed(2), lebar: +((maxX - minX + 1) * px).toFixed(2), luas: m.reduce((a, b) => a + b, 0) };
      }
    }
    r.setRenderTarget(null);
    rt.dispose();
    for (const o of this.items) { o.rig.root.visible = true; o.rig.root.position.copy(o.f.pos); }
    g.scene.background = prev.bg; g.scene.overrideMaterial = prev.ov;
    this._apply();
    for (let i = 0; i < this.items.length; i++) for (let j = i + 1; j < this.items.length; j++) {
      const a = this.items[i].def.id, b = this.items[j].def.id, iou = {};
      for (const view of ['depan', 'samping']) {
        const A = masks[`${a}|${view}`], B = masks[`${b}|${view}`];
        let n = 0, u = 0;
        for (let p = 0; p < A.length; p++) { n += A[p] & B[p]; u += A[p] | B[p]; }
        iou[view] = +(n / Math.max(1, u)).toFixed(3);
      }
      out.pasangan.push({ a, b, ...iou });
    }
    return out;
  }
}

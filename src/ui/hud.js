// HUD pertarungan: bar nyawa, Tenaga 3 segmen, timer, kombo, spanduk, nama Pamungkas, angka kerusakan.
import * as THREE from 'three';
import { weaponLabel } from '../combat/weapons.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const _v = new THREE.Vector3();

export class Hud {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-top">
        <div class="pbar left"><div class="name"><span class="n1"></span><span class="wpn w1"></span><span class="pips p1"></span></div><div class="hp h1"><div class="lag"></div><div class="fill"></div></div></div>
        <div class="timer">99</div>
        <div class="pbar right"><div class="name"><span class="pips p2"></span><span class="wpn w2"></span><span class="n2"></span></div><div class="hp h2"><div class="lag"></div><div class="fill"></div></div></div>
      </div>
      <div class="meters">
        <div class="meter left m1"><span class="lbl">TENAGA</span></div>
        <div class="meter right m2"><span class="lbl">TENAGA</span></div>
      </div>
      <div class="combo left c1"></div><div class="combo right c2"></div>
      <div class="vignette"></div>
      <div class="flash"></div>
      <div class="ultname"></div>
      <div class="banner"></div>
      <div class="training" style="display:none"></div>
      <div class="dmglayer"></div>`;
    root.appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.timer = q('.timer');
    this.banner = q('.banner');
    this.ult = q('.ultname');
    this.vig = q('.vignette');
    this.flashEl = q('.flash');
    this.trainingEl = q('.training');
    this.dmgLayer = q('.dmglayer');
    this.side = [
      { name: q('.n1'), weapon: q('.w1'), pips: q('.p1'), hp: q('.h1'), meter: q('.m1'), combo: q('.c1') },
      { name: q('.n2'), weapon: q('.w2'), pips: q('.p2'), hp: q('.h2'), meter: q('.m2'), combo: q('.c2') },
    ];
    for (const s of this.side) {
      s.segs = [];
      for (let i = 0; i < 3; i++) {
        const d = document.createElement('div'); d.className = 'seg3'; d.innerHTML = '<i></i>';
        s.meter.appendChild(d); s.segs.push(d);
      }
      s.fill = s.hp.querySelector('.fill'); s.lag = s.hp.querySelector('.lag');
      s.last = {};
    }
    this.bannerTimer = 0;
  }

  setup(f1, f2, roundsToWin, showTimer) {
    [f1, f2].forEach((f, i) => {
      const s = this.side[i];
      s.name.textContent = f.def.name;
      s.name.style.color = hex(f.palette.glow);
      s.weapon.textContent = weaponLabel(f.weaponId, f.weaponVariant); // senjata yang dipakai
      s.pips.innerHTML = Array.from({ length: roundsToWin }, () => '<span class="pip"></span>').join('');
      s.last = {};
    });
    this.timer.style.visibility = showTimer ? 'visible' : 'hidden';
  }

  setWins(w1, w2) {
    [w1, w2].forEach((w, i) => this.side[i].pips.querySelectorAll('.pip').forEach((p, k) => p.classList.toggle('on', k < w)));
  }

  update(f1, f2, timeLeft) {
    [f1, f2].forEach((f, i) => {
      const s = this.side[i];
      const hp = Math.max(0, f.hp / f.maxHp);
      if (s.last.hp !== hp) {
        s.fill.style.width = `${hp * 100}%`; s.lag.style.width = `${hp * 100}%`;
        s.hp.classList.toggle('low', hp < 0.3);
        s.last.hp = hp;
      }
      const m = Math.round(f.meter);
      if (s.last.m !== m) {
        s.segs.forEach((seg, k) => {
          const v = Math.max(0, Math.min(1, (f.meter - k * 100) / 100));
          seg.firstChild.style.width = `${v * 100}%`;
          seg.classList.toggle('full', v >= 1);
        });
        s.last.m = m;
      }
      const opp = i === 0 ? f2 : f1;
      const c = opp.comboCount;
      if (c >= 2) { s.combo.innerHTML = `${c} PUKULAN<small>${opp.comboDamage} kerusakan</small>`; s.combo.classList.add('show'); s.comboHold = 50; }
      else if (s.comboHold > 0 && --s.comboHold === 0) s.combo.classList.remove('show');
    });
    if (timeLeft !== undefined) {
      const t = Math.ceil(timeLeft);
      if (this._t !== t) { this.timer.textContent = t; this._t = t; }
    }
    if (this.bannerTimer > 0 && --this.bannerTimer === 0) this.banner.classList.remove('show');
  }

  showBanner(text, frames = 70) {
    this.banner.textContent = text;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
    this.bannerTimer = frames;
  }

  showUltimate(name, who, on) {
    if (on) { this.ult.innerHTML = `${name.toUpperCase()}<small>PAMUNGKAS · ${who}</small>`; }
    this.ult.classList.toggle('show', on);
    this.vig.classList.toggle('show', on);
  }

  /** Kilat layar singkat (antisipasi Pamungkas). */
  flash(opacity = 0.8) {
    const el = this.flashEl;
    el.style.transition = 'none';
    el.style.opacity = String(opacity);
    void el.offsetWidth;
    el.style.transition = 'opacity .35s ease-out';
    el.style.opacity = '0';
  }

  /** Angka/teks melayang di titik benturan. lift = naik (meter) agar teks khusus tidak menumpuk angka kerusakan. */
  damageNumber(pos, camera, text, cls = '', lift = 0) {
    _v.copy(pos); _v.y += lift; _v.project(camera);
    if (_v.z > 1) return;
    const d = document.createElement('div');
    d.className = `dmgnum ${cls}`;
    d.textContent = text;
    d.style.left = `${(_v.x * 0.5 + 0.5) * window.innerWidth + (Math.random() - 0.5) * 30}px`;
    d.style.top = `${(-_v.y * 0.5 + 0.5) * window.innerHeight}px`;
    this.dmgLayer.appendChild(d);
    setTimeout(() => d.remove(), 800);
  }

  training(text) {
    this.trainingEl.style.display = text ? '' : 'none';
    if (text) this.trainingEl.innerHTML = text;
  }

  show(v) { this.el.style.display = v ? '' : 'none'; }
}

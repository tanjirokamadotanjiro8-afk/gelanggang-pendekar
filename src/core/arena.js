// Arena: Hutan Bambu Senja (Nusa Candra). Rintangan dipakai untuk tabrakan petarung, proyektil, dan kamera.
import * as THREE from 'three';
import { toonMesh, toonInstanced } from '../fx/toon.js';
import { getStyle, onStyleChange } from './style.js';

const SKY_VERT = 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }';
const SKY_FRAG = /* glsl */`
uniform vec3 uTop, uMid, uHorizon, uBottom, uSun, uSunDir;
uniform float uDim, uSat, uStars, uMistK;
uniform vec3 uMist;
varying vec3 vDir;
float gpHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  float h = vDir.y;
  vec3 c = h > 0.0 ? mix(uHorizon, uMid, smoothstep(0.0, 0.18, h)) : mix(uHorizon, uBottom, smoothstep(0.0, -0.12, h));
  c = h > 0.18 ? mix(uMid, uTop, smoothstep(0.18, 0.7, h)) : c;
  // Pita warna bertingkat agar senada dengan cel-shading.
  c = floor(c * 14.0 + 0.5) / 14.0;
  float s = dot(normalize(vDir), normalize(uSunDir));
  c = mix(c, uSun, step(0.9965, s));
  c += uSun * smoothstep(0.96, 0.995, s) * 0.25;
  // Bintang (gaya malam)
  if (uStars > 0.0 && h > 0.05) {
    vec3 cell = floor(vDir * 160.0);
    float r = gpHash(cell);
    c += vec3(0.9, 0.95, 1.0) * step(1.0 - 0.012 * uStars, r) * smoothstep(0.05, 0.3, h);
  }
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = max(mix(vec3(l), c, uSat), 0.0);
  // Kabut Pamungkas (mis. Kabut Pekat): langit ikut tertutup warna kabut.
  gl_FragColor = vec4(mix(c * uDim, uMist, uMistK), 1.0);
}`;

export const ARENAS = [
  { id: 'hutan', name: 'Hutan Bambu Senja', desc: 'Lingkar tanah lapang di tengah rumpun bambu, saat matahari tenggelam.', locked: false },
  { id: 'dermaga', name: 'Dermaga Malam', desc: 'Segera hadir.', locked: true },
];

export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.radius = 13;
    this.colliders = [];     // {x,z,r,h}: petarung, proyektil, kamera
    this.darken = 0; this.darkenTarget = 0;
    this.leafEnabled = true;
    this._build();
    this.applyStyle(getStyle());
    this._unsub = onStyleChange((s) => this.applyStyle(s));
  }

  _build() {
    const g = this.group;
    // Langit
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
        uBottom: { value: new THREE.Color() }, uSun: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(-0.55, 0.16, 0.45).normalize() }, uDim: { value: 1 }, uSat: { value: 1 }, uStars: { value: 0 },
        uMist: { value: new THREE.Color() }, uMistK: { value: 0 },
      },
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 12), this.skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    g.add(sky);

    // Cahaya utama + hemisfer; warna, kekuatan, dan arah diisi applyStyle() dari src/config/gaya.json.
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    g.add(this.hemi, this.sun);

    // Tanah
    const ground = toonMesh(new THREE.CircleGeometry(60, 48), 0x6f7a3a, { outline: 0 });
    ground.rotation.x = -Math.PI / 2;
    g.add(ground);
    const ring = toonMesh(new THREE.CircleGeometry(this.radius + 0.8, 48), 0xb98b57, { outline: 0 });
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
    g.add(ring);
    const inner = toonMesh(new THREE.RingGeometry(4.6, 5.0, 48), 0xa07448, { outline: 0 });
    inner.rotation.x = -Math.PI / 2; inner.position.y = 0.015;
    g.add(inner);
    // Batu pembatas gelanggang
    const stoneGeo = new THREE.DodecahedronGeometry(0.4, 0);
    const stones = toonInstanced(stoneGeo, 0x8d8a80, 36, { outline: 1.6 });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      p.set(Math.cos(a) * (this.radius + 0.9), 0.1, Math.sin(a) * (this.radius + 0.9));
      q.setFromEuler(new THREE.Euler(Math.random(), Math.random() * 6, Math.random()));
      const sc = 0.7 + Math.random() * 0.5; s.set(sc, sc * 0.7, sc);
      m.compose(p, q, s); stones.setMatrixAt(i, m);
    }
    stones.commit();
    g.add(stones.group);

    // Bambu: batang instanced (badan + ruas) mengelilingi gelanggang.
    const stalks = [];
    const ringR = this.radius + 2.6;
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * Math.PI * 2 + Math.random() * 0.05;
      const r = ringR + Math.random() * 9 + (i % 3) * 1.2;
      stalks.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, h: 9 + Math.random() * 7, r: 0.12 + Math.random() * 0.07, lean: (Math.random() - 0.5) * 0.12 });
    }
    // Rumpun di dalam gelanggang (rintangan) dan lentera batu.
    const clumps = [[-6.5, -4.5], [7.0, 3.5], [1.5, 8.0], [-3.0, 7.5]];
    for (const [cx, cz] of clumps) {
      for (let i = 0; i < 4; i++) {
        stalks.push({ x: cx + (Math.random() - 0.5) * 0.9, z: cz + (Math.random() - 0.5) * 0.9, h: 8 + Math.random() * 5, r: 0.13, lean: (Math.random() - 0.5) * 0.15, inner: true });
      }
      this.colliders.push({ x: cx, z: cz, r: 0.75, h: 12, solid: true });
    }
    const stalkGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
    stalkGeo.translate(0, 0.5, 0);
    const greens = [0x6e9f3a, 0x4e7a2a];
    for (let k = 0; k < 2; k++) {
      const list = stalks.filter((_, i) => i % 2 === k);
      const inst = toonInstanced(stalkGeo, greens[k], list.length, { outline: 1.6 });
      list.forEach((st, i) => {
        p.set(st.x, 0, st.z);
        q.setFromEuler(new THREE.Euler(st.lean, 0, st.lean * 0.7));
        s.set(st.r, st.h, st.r);
        m.compose(p, q, s); inst.setMatrixAt(i, m);
      });
      inst.commit();
      g.add(inst.group);
    }
    // Ruas bambu (cincin tipis)
    const nodeGeo = new THREE.CylinderGeometry(1, 1, 1, 7);
    const nodesPer = 5;
    const nodes = toonInstanced(nodeGeo, 0x3f6322, stalks.length * nodesPer, { outline: 0 });
    let ni = 0;
    for (const st of stalks) for (let k = 1; k <= nodesPer; k++) {
      const y = (st.h / (nodesPer + 1)) * k;
      p.set(st.x + Math.sin(st.lean * 0.7) * -y * 0, y, st.z);
      const e = new THREE.Euler(st.lean, 0, st.lean * 0.7);
      q.setFromEuler(e);
      const off = new THREE.Vector3(0, y, 0).applyQuaternion(q);
      p.set(st.x + off.x, off.y, st.z + off.z);
      s.set(st.r * 1.15, 0.06, st.r * 1.15);
      m.compose(p, q, s); nodes.setMatrixAt(ni++, m);
    }
    nodes.commit();
    g.add(nodes.group);
    // Daun: gumpalan hijau di atas (siluet), murah.
    const leafGeo = new THREE.IcosahedronGeometry(1, 0);
    const leafList = stalks.filter((_, i) => i % 2 === 0);
    const leaves = toonInstanced(leafGeo, 0x5f8f34, leafList.length, { outline: 1.2 });
    leafList.forEach((st, i) => {
      p.set(st.x + Math.sin(st.lean) * 2, st.h * 0.92, st.z + Math.sin(st.lean) * 2);
      q.setFromEuler(new THREE.Euler(Math.random(), Math.random() * 6, 0));
      const sc = 1.3 + Math.random() * 1.2; s.set(sc * 1.4, sc * 0.6, sc * 1.4);
      m.compose(p, q, s); leaves.setMatrixAt(i, m);
    });
    leaves.commit();
    g.add(leaves.group);

    for (const st of stalks) if (!st.inner) this.colliders.push({ x: st.x, z: st.z, r: st.r + 0.05, h: st.h });

    // Lentera batu (rintangan) dengan cahaya hangat.
    for (const [lx, lz] of [[5.5, -6.0], [-8.5, 3.0]]) {
      const lg = new THREE.Group();
      lg.position.set(lx, 0, lz);
      const put = (geo, color, y, ry = 0) => { const m = toonMesh(geo, color, { outline: 1.6 }); m.position.y = y; m.rotation.y = ry; lg.add(m); return m; };
      put(new THREE.CylinderGeometry(0.35, 0.45, 0.3, 8), 0x8d8a80, 0.15);
      put(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 8), 0x8d8a80, 0.75);
      put(new THREE.BoxGeometry(0.6, 0.45, 0.6), 0x9a968a, 1.4);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.3), new THREE.MeshBasicMaterial({ color: 0xffc060 }));
      glow.position.set(0, 1.4, 0);
      lg.add(glow);
      put(new THREE.ConeGeometry(0.6, 0.4, 4), 0x7a766c, 1.82, Math.PI / 4);
      g.add(lg);
      this.colliders.push({ x: lx, z: lz, r: 0.55, h: 2.1, solid: true });
    }
    // Batu besar
    const rock = toonMesh(new THREE.DodecahedronGeometry(1.0, 0), 0x8d8a80, { outline: 1.6 });
    rock.position.set(-1.5, 0.45, -8.8); rock.scale.set(1.3, 0.9, 1.1);
    g.add(rock);
    this.colliders.push({ x: -1.5, z: -8.8, r: 1.2, h: 1.3, solid: true });

    this.solid = this.colliders.filter((c) => c.solid);

    // Daun berguguran (instanced sederhana)
    const fl = new THREE.PlaneGeometry(0.16, 0.08);
    this.fallLeaves = new THREE.InstancedMesh(fl, new THREE.MeshBasicMaterial({ color: 0xd8b04a, side: THREE.DoubleSide }), 40);
    this.leafData = Array.from({ length: 40 }, () => this._newLeaf(true));
    this.fallLeaves.frustumCulled = false;
    g.add(this.fallLeaves);
    this._lm = new THREE.Matrix4(); this._lq = new THREE.Quaternion(); this._ls = new THREE.Vector3(1, 1, 1); this._lp = new THREE.Vector3();
  }

  _newLeaf(randomY) {
    const a = Math.random() * Math.PI * 2, r = Math.random() * 16;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: randomY ? Math.random() * 9 : 9 + Math.random() * 3, rot: Math.random() * 6, sp: 0.5 + Math.random() * 0.6, ph: Math.random() * 6 };
  }

  /** Menerapkan gaya dari src/config/gaya.json (lewat core/style.js). */
  applyStyle(st) {
    const u = this.skyMat.uniforms;
    u.uTop.value.set(st.sky.top); u.uMid.value.set(st.sky.mid); u.uHorizon.value.set(st.sky.horizon);
    u.uBottom.value.set(st.sky.bottom); u.uSun.value.set(st.sky.sun);
    u.uSat.value = st.saturation; u.uStars.value = st.sky.stars || 0;
    // Cakram matahari/bulan di langit searah cahaya utama, pada ketinggian sky.sunElevation.
    const d = new THREE.Vector3(...st.light.direction).normalize();
    u.uSunDir.value.set(d.x, 0, d.z).normalize().setY(st.sky.sunElevation).normalize();
    this.sun.position.copy(d).multiplyScalar(30);
    this.sun.color.set(st.light.color);
    this.baseSun = st.light.intensity;
    this.hemi.color.set(st.ambient.sky); this.hemi.groundColor.set(st.ambient.ground);
    this.baseHemi = st.ambient.intensity;
    this.fogColor = new THREE.Color(st.fog.color);
    this.fogNear = st.fog.near; this.fogFar = st.fog.far;
    if (!this.scene.fog) this.scene.fog = new THREE.Fog(st.fog.color, st.fog.near, st.fog.far);
    this._applyDarken();
  }

  /**
   * Latar menggelap saat Pamungkas (v = 0–1). opts (pilihan, mis. Kabut Pekat): warna = warna kabut sasaran
   * (bawaan malam ungu tua), dekat/jauh = bagian jarak kabut yang dipangkas, redup = peredupan langit, langit = bagian
   * langit yang tertutup warna kabut. Pilihan tetap dipakai sampai latar kembali terang.
   */
  setDarken(v, opts = null) {
    this.darkenTarget = v;
    if (v > 0) {
      this.darkenOpts = opts;
      this._darkTint = new THREE.Color(opts?.warna ?? 0x120a1e);
    }
  }

  _applyDarken() {
    const d = this.darken, o = this.darkenOpts;
    this.scene.fog.color.copy(this.fogColor).lerp(this._darkTint || (this._darkTint = new THREE.Color(0x120a1e)), d);
    this.scene.fog.near = this.fogNear * (1 - d * (o?.dekat ?? 0.86));
    this.scene.fog.far = this.fogFar * (1 - d * (o?.jauh ?? 0.74));
    this.sun.intensity = this.baseSun;
    const u = this.skyMat.uniforms;
    u.uDim.value = 1 - d * (o?.redup ?? 0.85);
    u.uMist.value.copy(this.scene.fog.color);
    u.uMistK.value = d * (o?.langit ?? 0);
    this.hemi.intensity = this.baseHemi * (1 - d * 0.25);
  }

  update(dt) {
    if (this.darken !== this.darkenTarget) {
      const sp = dt * 4;
      this.darken += Math.sign(this.darkenTarget - this.darken) * Math.min(sp, Math.abs(this.darkenTarget - this.darken));
      this._applyDarken();
    }
    this.fallLeaves.visible = this.leafEnabled;
    if (!this.leafEnabled) return;
    for (let i = 0; i < this.leafData.length; i++) {
      const l = this.leafData[i];
      l.y -= l.sp * dt; l.ph += dt * 2; l.rot += dt * 1.5;
      l.x += Math.sin(l.ph) * dt * 0.6;
      if (l.y < 0.05) this.leafData[i] = this._newLeaf(false);
      this._lp.set(l.x, l.y, l.z);
      this._lq.setFromEuler(new THREE.Euler(l.rot, l.ph, l.rot * 0.5));
      this._lm.compose(this._lp, this._lq, this._ls);
      this.fallLeaves.setMatrixAt(i, this._lm);
    }
    this.fallLeaves.instanceMatrix.needsUpdate = true;
  }

  dispose() { this._unsub(); this.scene.remove(this.group); }
}

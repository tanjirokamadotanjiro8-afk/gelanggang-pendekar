// Jejak senjata: pita dari posisi ujung & pangkal senjata selama fase serangan.
import * as THREE from 'three';

const N = 14;

export class WeaponTrail {
  constructor(scene, color) {
    this.pts = []; // {tip, base, age}
    const geo = new THREE.BufferGeometry();
    this.posArr = new Float32Array(N * 2 * 3);
    this.alphaArr = new Float32Array(N * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.posArr, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alphaArr, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.geo = geo;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 1 } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uI; varying float vA; void main(){ gl_FragColor = vec4(mix(uColor, vec3(1.0), vA*0.5*uI), vA*0.85*uI); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
    this.enabled = true;
  }

  /** Kecerahan jejak (dari rasa-pukulan.json → jejak.<kelas>.terang). */
  setIntensity(v) { this.mat.uniforms.uI.value = v; }

  /** Dipanggil tiap frame render. active = sedang mengayun. */
  update(tip, base, active) {
    if (active && this.enabled) this.pts.unshift({ tip: tip.clone(), base: base.clone() });
    else if (this.pts.length) this.pts.pop();
    if (this.pts.length > N) this.pts.length = N;
    const n = this.pts.length;
    this.mesh.visible = n >= 2;
    if (n < 2) return;
    for (let i = 0; i < N; i++) {
      const p = this.pts[Math.min(i, n - 1)];
      const a = i < n ? (1 - i / (n - 1 || 1)) : 0;
      this.posArr.set([p.tip.x, p.tip.y, p.tip.z], i * 6);
      this.posArr.set([p.base.x, p.base.y, p.base.z], i * 6 + 3);
      this.alphaArr[i * 2] = a; this.alphaArr[i * 2 + 1] = a * 0.15;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
  }
}

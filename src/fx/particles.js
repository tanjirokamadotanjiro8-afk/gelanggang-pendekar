// Partikel instanced berbasis billboard di shader — satu draw call per sistem.
import * as THREE from 'three';

const VERT = /* glsl */`
attribute vec3 iPos;
attribute vec4 iColor;
attribute float iSize;
varying vec4 vColor;
varying vec2 vUv;
void main() {
  vColor = iColor;
  vUv = uv;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  mv.xy += position.xy * iSize;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uSoft;
varying vec4 vColor;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = uSoft > 0.5 ? smoothstep(1.0, 0.0, d) : step(d, 1.0);
  if (a <= 0.01) discard;
  gl_FragColor = vec4(vColor.rgb, vColor.a * a);
}`;

export class ParticleSystem {
  constructor(scene, max = 600, { additive = true, soft = true } = {}) {
    this.max = max;
    this.limit = max;      // dapat diturunkan oleh pengatur kualitas
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('uv', quad.getAttribute('uv'));
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', this.aPos);
    geo.setAttribute('iColor', this.aCol);
    geo.setAttribute('iSize', this.aSize);
    geo.instanceCount = 0;
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uSoft: { value: soft ? 1 : 0 } },
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.p = [];
    this._c = new THREE.Color();
  }

  /** opts: pos, vel, life, size, endSize, color, alpha, gravity, drag */
  emit(o) {
    if (this.p.length >= this.limit) return;
    this.p.push({
      x: o.pos.x, y: o.pos.y, z: o.pos.z,
      vx: o.vel?.x || 0, vy: o.vel?.y || 0, vz: o.vel?.z || 0,
      life: o.life ?? 0.5, t: 0,
      s0: o.size ?? 0.2, s1: o.endSize ?? 0,
      color: new THREE.Color(o.color ?? 0xffffff), a: o.alpha ?? 1,
      g: o.gravity ?? 0, drag: o.drag ?? 0,
    });
  }

  burst(pos, n, { speed = 5, spread = 1, up = 0, color = 0xffffff, life = 0.4, size = 0.18, endSize = 0, gravity = 0, drag = 2, alpha = 1, jitter = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      const sp = speed * (0.4 + Math.random() * 0.6);
      this.emit({
        pos: { x: pos.x + (Math.random() - 0.5) * jitter, y: pos.y + (Math.random() - 0.5) * jitter, z: pos.z + (Math.random() - 0.5) * jitter },
        vel: { x: Math.sin(ph) * Math.cos(th) * sp * spread, y: Math.cos(ph) * sp + up, z: Math.sin(ph) * Math.sin(th) * sp * spread },
        life: life * (0.6 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), endSize, color, gravity, drag, alpha,
      });
    }
  }

  update(dt) {
    const p = this.p;
    let n = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      q.t += dt;
      if (q.t >= q.life) continue;
      q.vy -= q.g * dt;
      const d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vy *= d; q.vz *= d;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.y < 0.02 && q.g > 0) { q.y = 0.02; q.vy *= -0.3; q.vx *= 0.6; q.vz *= 0.6; }
      p[n++] = q;
    }
    p.length = n;
    const count = Math.min(n, this.max);
    for (let i = 0; i < count; i++) {
      const q = p[i];
      const k = q.t / q.life;
      this.aPos.array[i * 3] = q.x; this.aPos.array[i * 3 + 1] = q.y; this.aPos.array[i * 3 + 2] = q.z;
      this.aCol.array[i * 4] = q.color.r; this.aCol.array[i * 4 + 1] = q.color.g; this.aCol.array[i * 4 + 2] = q.color.b;
      this.aCol.array[i * 4 + 3] = q.a * (1 - k * k);
      this.aSize.array[i] = q.s0 + (q.s1 - q.s0) * k;
    }
    this.geo.instanceCount = count;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSize.needsUpdate = true;
  }

  clear() { this.p.length = 0; }
}

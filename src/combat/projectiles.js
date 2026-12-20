// Proyektil: serpih batu, panah, panah rasi. Logika 60 Hz, visual mengikuti.
import * as THREE from 'three';
import { sphereCapsule, segmentVsCylinders } from '../core/collision.js';
import { gradientMap } from '../fx/toon.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const DT = 1 / 60;

export class ProjectileManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pool = { rock: [], arrow: [], starArrow: [] };
    this.geos = {
      rock: new THREE.DodecahedronGeometry(0.22, 0),
      shaft: new THREE.CylinderGeometry(0.02, 0.02, 0.8, 5),
      head: new THREE.ConeGeometry(0.05, 0.16, 6),
    };
  }

  _mesh(kind, owner) {
    const pool = this.pool[kind];
    let m = pool.pop();
    if (!m) {
      m = new THREE.Group();
      if (kind === 'rock') {
        for (let i = 0; i < 3; i++) {
          const r = new THREE.Mesh(this.geos.rock, new THREE.MeshToonMaterial({ color: 0x9c9a8e, gradientMap, fog: false }));
          r.position.set((i - 1) * 0.16, (i % 2) * 0.1, -i * 0.12);
          r.scale.setScalar(1 - i * 0.2);
          m.add(r);
        }
      } else {
        const glow = kind === 'starArrow' ? 0xeaf2ff : 0xc8d0da;
        const shaft = new THREE.Mesh(this.geos.shaft, new THREE.MeshBasicMaterial({ color: glow, fog: false }));
        shaft.rotation.x = Math.PI / 2;
        const head = new THREE.Mesh(this.geos.head, new THREE.MeshBasicMaterial({ color: 0x9fd8ff, fog: false }));
        head.rotation.x = Math.PI / 2; head.position.z = 0.45;
        m.add(shaft, head);
      }
      m.userData.kind = kind;
    }
    this.game.scene.add(m);
    return m;
  }

  spawn(owner, pd) {
    const n = pd.count || 1;
    const opp = owner === this.game.f1 ? this.game.f2 : this.game.f1;
    // Bidik ke arah lawan bila cukup dekat dengan arah hadap.
    let yaw = owner.yaw;
    const toYaw = Math.atan2(opp.pos.x - owner.pos.x, opp.pos.z - owner.pos.z);
    let d = Math.atan2(Math.sin(toYaw - yaw), Math.cos(toYaw - yaw));
    if (Math.abs(d) < 0.6) yaw += d;
    for (let i = 0; i < n; i++) {
      const off = n > 1 ? THREE.MathUtils.degToRad(pd.spread) * (i - (n - 1) / 2) : 0;
      const y = yaw + off;
      const dir = { x: Math.sin(y), z: Math.cos(y) };
      const start = owner.localToWorld([0, pd.height, 0.7], new THREE.Vector3());
      const p = {
        owner, data: pd, kind: pd.kind,
        pos: start, dir, life: pd.life, mesh: this._mesh(pd.kind, owner), spin: Math.random() * 6,
      };
      p.mesh.position.copy(start);
      p.mesh.rotation.set(0, y, 0);
      this.list.push(p);
    }
    this.game.emit('projectile', { owner, kind: pd.kind });
  }

  tick() {
    const g = this.game;
    for (const p of this.list) {
      if (p.dead) continue;
      const step = p.data.speed * DT;
      const prev = _c.copy(p.pos);
      p.pos.x += p.dir.x * step; p.pos.z += p.dir.z * step;
      if (p.kind === 'rock') p.pos.y = Math.max(0.3, p.pos.y - 0.004 * (p.data.life - p.life));
      p.life--;
      const target = p.owner === g.f1 ? g.f2 : g.f1;
      // Rintangan (batang bambu, batu)
      if (segmentVsCylinders(prev, p.pos, g.arena.colliders, 0) < 1) { this._kill(p, 'wall'); continue; }
      if (Math.hypot(p.pos.x, p.pos.z) > g.arena.radius + 4) { this._kill(p, 'fade'); continue; }
      if (!target.invulnerable) {
        const r = target.hurtbox(_a, _b);
        if (sphereCapsule(p.pos, p.data.radius, _a, _b, r)) {
          if (target.armorFrames > 0) { g.emit('shieldBlock', { pos: p.pos.clone(), def: target }); this._kill(p, 'shield'); continue; }
          g.combat.resolve(p.owner, target, p.data, p.pos, true, p.dir);
          this._kill(p, 'hit');
          continue;
        }
      }
      if (p.life <= 0) this._kill(p, 'fade');
    }
    // Proyektil berlawanan saling meniadakan.
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j];
      if (a.dead || b.dead || a.owner === b.owner) continue;
      if (a.pos.distanceTo(b.pos) < a.data.radius + b.data.radius) { this._kill(a, 'clash'); this._kill(b, 'clash'); g.emit('clash', { pos: a.pos.clone() }); }
    }
    this.list = this.list.filter((p) => !p.dead);
  }

  _kill(p, why) {
    p.dead = true;
    this.game.scene.remove(p.mesh);
    this.pool[p.kind].push(p.mesh);
    if (why !== 'hit' && why !== 'clear') this.game.emit('projectileEnd', { pos: p.pos.clone(), kind: p.kind, why });
  }

  /** Visual tiap frame render. */
  render(dt) {
    const fx = this.game.fx;
    for (const p of this.list) {
      p.mesh.position.copy(p.pos);
      if (p.kind === 'rock') { p.spin += dt * 14; p.mesh.rotation.x = p.spin; }
      else if (fx) {
        const glow = p.kind === 'starArrow' ? 0x9fd8ff : 0xc8d0da;
        fx.add.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5), y: (Math.random() - 0.5), z: (Math.random() - 0.5) }, life: 0.25, size: p.kind === 'starArrow' ? 0.28 : 0.14, color: glow });
      }
    }
  }

  clear() { for (const p of this.list) this._kill(p, 'clear'); this.list = []; }
}

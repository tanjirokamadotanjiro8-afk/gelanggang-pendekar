// Sekar Lintang — Perguruan Rasi Perak (ilmu cahaya bintang), senjata busur.
import * as THREE from 'three';
import data from '../combat/data/sekar.json';

const PI = Math.PI;

const idle = {
  y: -0.03, twist: -0.35,
  spine: [0.05, 0.1, 0], chest: [0, 0.15, 0], head: [0, 0.2, 0],
  uArmL: [-0.9, 0, 0.25], lArmL: [-0.5, 0, 0], handL: [0, 0, 0],
  uArmR: [-0.5, 0, -0.3], lArmR: [-1.5, 0, 0], handR: [0, 0, 0],
  thighL: [-0.3, 0, 0.12], shinL: [0.3, 0, 0], footL: [0, 0, 0],
  thighR: [0.2, 0, -0.12], shinR: [0.35, 0, 0], footR: [-0.2, 0, 0],
};

const aimStrike = { ...idle, twist: -0.9, chest: [0, 0.9, 0], head: [0, -0.9, 0],
  uArmL: [-1.57, 0.9, 0], lArmL: [0, 0, 0], handL: [0, 0, 0],
  uArmR: [-1.4, 0.9, -0.2], lArmR: [-0.3, 0, 0], thighL: [-0.4, 0, 0.15], thighR: [0.3, 0, -0.15] };
const aimDraw = { ...aimStrike, uArmR: [-1.6, 0.9, 0.3], lArmR: [-2.4, 0, 0] };

const poses = {
  idle,
  block: { ...idle, y: -0.1, twist: 0, spine: [0.15, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
    uArmL: [-1.4, 0, 0.3], lArmL: [-1.0, 0, 0], handL: [0, 0, 0],
    uArmR: [-1.3, 0, -0.4], lArmR: [-1.4, 0, 0] },
  jump: { ...idle, y: 0.08, thighL: [-1.2, 0, 0.1], shinL: [1.6, 0, 0], thighR: [-0.5, 0, -0.1], shinR: [1.2, 0, 0], uArmR: [-0.2, 0, -1.0] },
  stagger: { ...idle, lean: -0.25, spine: [-0.25, 0.2, 0], head: [-0.35, 0, 0], uArmL: [-0.2, 0, 0.8], uArmR: [-0.2, 0, -0.8] },
  knockback: { ...idle, lean: -0.5, y: -0.08, spine: [-0.4, 0, 0], head: [-0.5, 0, 0], uArmL: [0.2, 0, 1.3], uArmR: [0.2, 0, -1.3], thighL: [-0.8, 0, 0.1], shinL: [0.3, 0, 0] },
  launch: { y: 0.4, lean: -1.1, spine: [-0.3, 0, 0], head: [-0.4, 0, 0], uArmL: [-2.6, 0, 0.5], uArmR: [-2.6, 0, -0.5], thighL: [-0.7, 0, 0], shinL: [0.9, 0, 0], thighR: [-0.2, 0, 0], shinR: [0.4, 0, 0] },
  down: { y: 0.16, z: -0.85, lean: -PI / 2, uArmL: [-0.2, 0, 1.3], uArmR: [-0.2, 0, -1.2], thighL: [-0.2, 0, 0.15], shinL: [0.5, 0, 0], thighR: [-0.05, 0, -0.15] },
  getup: { ...idle, y: -0.42, spine: [0.5, 0, 0], thighL: [-1.4, 0, 0.1], shinL: [2.0, 0, 0], thighR: [-0.3, 0, -0.1], shinR: [1.9, 0, 0] },
  parried: { ...idle, lean: -0.3, uArmL: [-2.4, 0, 0.6], lArmL: [-0.3, 0, 0], uArmR: [-1.8, 0, -0.6], head: [-0.4, 0, 0] },
  victory: { y: 0, twist: 0, uArmL: [-2.8, 0, 0.3], lArmL: [-0.2, 0, 0], uArmR: [0.1, 0, -0.3], lArmR: [-1.6, 0, 0], thighL: [-0.1, 0, 0.1], thighR: [0.15, 0, -0.1], shinR: [0.4, 0, 0], head: [-0.2, 0, 0] },
};

const anims = {
  light1: {
    windup: { ...idle, twist: 0.6, uArmL: [-0.5, 0, 1.3], lArmL: [-0.3, 0, 0] },
    strike: { ...idle, twist: -0.8, uArmL: [-1.5, 0, -0.5], lArmL: [-0.1, 0, 0], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
  },
  light2: {
    windup: { ...idle, lean: -0.15, twist: -0.3, thighR: [0.4, 0, -0.1], shinR: [1.5, 0, 0], uArmL: [-0.4, 0, 0.6] },
    strike: { ...idle, lean: -0.3, twist: -0.5, thighR: [-1.6, 0, -0.1], shinR: [0.05, 0, 0], footR: [0.4, 0, 0], uArmL: [-0.2, 0, 1.0], uArmR: [0.2, 0, -0.9] },
  },
  light3: {
    windup: { ...idle, twist: -1.0, uArmL: [-1.4, 0, -0.6], lArmL: [-0.2, 0, 0] },
    strike: { ...idle, twist: 0.7, uArmL: [-1.2, 0, 1.4], lArmL: [-0.1, 0, 0], thighR: [-0.5, 0, -0.1], shinR: [0.4, 0, 0] },
  },
  light4: {
    windup: { ...idle, y: -0.15, twist: 1.0, uArmL: [-0.4, 0, 1.5], lArmL: [-0.1, 0, 0], uArmR: [-0.4, 0, -1.4] },
    strike: { ...idle, y: -0.2, twist: -2.4, uArmL: [-1.3, 0, -0.3], lArmL: [0, 0, 0], uArmR: [-0.3, 0, -1.4], thighL: [-0.8, 0, 0.4], shinL: [0.7, 0, 0] },
  },
  heavy: {
    windup: { ...idle, y: 0.05, lean: -0.3, twist: 0.4, thighR: [0.6, 0, -0.1], shinR: [1.9, 0, 0], thighL: [-0.4, 0, 0.1], shinL: [0.5, 0, 0], uArmL: [-0.2, 0, 1.1], uArmR: [-0.2, 0, -1.1] },
    strike: { ...idle, y: 0.15, lean: -0.55, twist: -0.4, thighR: [-1.8, 0, 0], shinR: [0, 0, 0], footR: [0.5, 0, 0], thighL: [0.3, 0, 0.1], shinL: [1.2, 0, 0], uArmL: [0.4, 0, 1.3], uArmR: [0.4, 0, -1.3] },
  },
  air: {
    windup: { ...poses.jump, thighR: [0.2, 0, 0], shinR: [2.0, 0, 0] },
    strike: { ...poses.jump, lean: 0.45, thighR: [-1.3, 0, 0], shinR: [0.1, 0, 0], footR: [0.4, 0, 0], uArmL: [-0.2, 0, 1.2] },
  },
  jurus: { windup: aimDraw, strike: { ...aimStrike, twist: -0.8 } },
  ranged: { windup: aimDraw, strike: aimStrike },
  ultimate: {
    windup: { ...aimDraw, lean: -0.6, uArmL: [-2.6, 0.9, 0], uArmR: [-2.7, 0.9, 0.3], head: [-0.8, -0.6, 0] },
    strike: { ...aimStrike, lean: -0.7, uArmL: [-2.8, 0.9, 0], uArmR: [-2.5, 0.9, -0.2], head: [-0.9, -0.6, 0] },
  },
};

function buildExtras(rig, P) {
  const head = rig.headAnchor;
  rig.part(new THREE.SphereGeometry(0.152, 14, 10, 0, PI * 2, 0, PI * 0.6), P.hair, head, [0, 0.11, -0.012]);
  // Kuncir panjang beruas — bergoyang mengikuti gerak.
  const tail = new THREE.Group();
  tail.position.set(0, 0.2, -0.13);
  head.add(tail);
  rig.tail = [];
  let parent = tail;
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0 : -0.1, i === 0 ? 0 : -0.02);
    parent.add(seg);
    rig.part(new THREE.SphereGeometry(0.06 - i * 0.009, 10, 8), P.hair, seg, [0, -0.05, 0]);
    rig.tail.push(seg);
    parent = seg;
  }
  // Hiasan rambut bintang perak.
  rig.part(new THREE.OctahedronGeometry(0.045), P.accent, head, [0.1, 0.2, -0.08], [0, 0, 0], 0.6);
  // Pelindung bahu perak & selendang pendek.
  rig.part(new THREE.SphereGeometry(0.095, 10, 8, 0, PI * 2, 0, PI * 0.5), P.secondary, rig.j.uArmL, [0, 0.03, 0]);
  rig.part(new THREE.SphereGeometry(0.095, 10, 8, 0, PI * 2, 0, PI * 0.5), P.secondary, rig.j.uArmR, [0, 0.03, 0]);
  rig.part(new THREE.TorusGeometry(0.2, 0.028, 6, 18), P.secondary, rig.j.chest, [0, 0.16, 0], [PI / 2 - 0.25, 0, 0]);
  // Rok pendek berlapis biru.
  rig.part(new THREE.CylinderGeometry(0.2, 0.27, 0.22, 12, 1, true), P.primary, rig.j.hips, [0, -0.12, 0]);
}

function buildWeapon(rig, P) {
  const hand = rig.j.handL;
  const r = 0.62, A = 2.2;
  const G = new THREE.Group();
  G.position.set(0, -0.04, 0);
  hand.add(G);
  const W = new THREE.Group();
  W.position.set(0, r, 0);
  W.rotation.y = PI / 2;
  G.add(W);
  rig.part(new THREE.TorusGeometry(r, 0.026, 6, 24, A), P.weapon, W, [0, 0, 0], [0, 0, -PI / 2 - A / 2]);
  const sy = r - r * Math.cos(A / 2), sz = r * Math.sin(A / 2);
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, sz * 2, 4), new THREE.MeshBasicMaterial({ color: P.accent, fog: false }));
  str.rotation.x = PI / 2; str.position.set(0, sy, 0); G.add(str);
  rig.part(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), P.secondary, G, [0, 0, 0], [PI / 2, 0, 0], 0.6);
  rig.part(new THREE.OctahedronGeometry(0.05), P.glow, G, [0, sy, sz], [0, 0, 0], 0.5);
  rig.weaponTip = new THREE.Object3D(); rig.weaponTip.position.set(0, sy, sz); G.add(rig.weaponTip);
  rig.weaponBase = new THREE.Object3D(); rig.weaponBase.position.set(0, 0, 0.05); G.add(rig.weaponBase);
  // Untuk tendangan, jejak mengikuti kaki kanan.
  rig.footTip = new THREE.Object3D(); rig.footTip.position.set(0, -0.05, 0.12); rig.j.footR.add(rig.footTip);
  rig.footBase = new THREE.Object3D(); rig.footBase.position.set(0, 0.2, 0); rig.j.shinR.add(rig.footBase);
  rig.throwHand = rig.j.handR;
}

export default {
  id: 'sekar',
  name: 'Sekar Lintang',
  school: 'Perguruan Rasi Perak',
  element: 'Ilmu Cahaya Bintang',
  weapon: 'Busur Perak',
  blurb: 'Lincah dan tajam dari kejauhan. Menahan lawan dengan panah, menutup dengan tendangan.',
  paletteKey: 'sekar',
  data,
  build: { bulk: 0.92, footColor: 0xc8d0da },
  poses,
  anims,
  kickTrail: { light2: true, heavy: true, air: true },
  buildExtras,
  buildWeapon,
  locked: false,
};

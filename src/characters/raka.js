// Raka Wisesa — Perguruan Watu Ruas (ilmu batu), senjata tongkat bambu.
import * as THREE from 'three';
import data from '../combat/data/raka.json';

const PI = Math.PI;

const idle = {
  y: -0.05, twist: 0.25,
  hips: [0, 0, 0], spine: [0.08, -0.1, 0], chest: [0.05, -0.15, 0], head: [-0.05, -0.05, 0],
  uArmR: [-0.75, 0, -0.25], lArmR: [-0.95, 0, 0], handR: [-0.35, 0, 0],
  uArmL: [-0.55, 0, 0.35], lArmL: [-1.3, 0, 0], handL: [0, 0, 0],
  thighL: [-0.4, 0, 0.1], shinL: [0.45, 0, 0], footL: [-0.05, 0, 0],
  thighR: [0.25, 0, -0.1], shinR: [0.4, 0, 0], footR: [-0.3, 0, 0],
};

const poses = {
  idle,
  block: { ...idle, y: -0.12, twist: 0, spine: [0.15, 0, 0], chest: [0.05, 0, 0],
    uArmR: [-1.25, 0, -0.55], lArmR: [-0.6, 0, 0], handR: [0, 0, 1.4],
    uArmL: [-1.25, 0, 0.55], lArmL: [-0.6, 0, 0] },
  jump: { ...idle, y: 0.05, thighL: [-1.0, 0, 0.1], shinL: [1.3, 0, 0], thighR: [-0.3, 0, -0.1], shinR: [1.0, 0, 0], uArmL: [-0.3, 0, 0.9] },
  stagger: { ...idle, lean: -0.22, spine: [-0.2, 0.2, 0], head: [-0.3, 0, 0], uArmL: [-0.1, 0, 0.7], uArmR: [-0.3, 0, -0.7], lArmR: [-0.4, 0, 0] },
  knockback: { ...idle, lean: -0.45, y: -0.1, spine: [-0.35, 0, 0], head: [-0.5, 0, 0], uArmL: [0.2, 0, 1.2], uArmR: [0.2, 0, -1.2], lArmR: [-0.2, 0, 0], thighL: [-0.7, 0, 0.1], shinL: [0.3, 0, 0] },
  launch: { y: 0.4, lean: -1.0, spine: [-0.3, 0, 0], head: [-0.4, 0, 0], uArmL: [-2.6, 0, 0.4], uArmR: [-2.6, 0, -0.4], thighL: [-0.6, 0, 0], shinL: [0.8, 0, 0], thighR: [-0.2, 0, 0], shinR: [0.4, 0, 0] },
  down: { y: 0.18, z: -0.9, lean: -PI / 2, uArmL: [-0.2, 0, 1.2], uArmR: [-0.2, 0, -1.3], thighL: [-0.1, 0, 0.15], thighR: [-0.3, 0, -0.15], shinR: [0.6, 0, 0] },
  getup: { ...idle, y: -0.4, spine: [0.5, 0, 0], thighL: [-1.4, 0, 0.1], shinL: [2.0, 0, 0], thighR: [-0.3, 0, -0.1], shinR: [1.9, 0, 0] },
  parried: { ...idle, lean: -0.3, uArmR: [-2.4, 0, -0.6], lArmR: [-0.3, 0, 0], uArmL: [-1.8, 0, 0.6], head: [-0.4, 0, 0] },
  victory: { y: 0, uArmR: [-2.9, 0, -0.1], lArmR: [-0.2, 0, 0], handR: [0, 0, 0], uArmL: [0, 0, 0.3], lArmL: [-1.9, 0, 0], thighL: [-0.1, 0, 0.12], thighR: [0.05, 0, -0.12], head: [-0.15, 0, 0] },
};

// Antisipasi (windup) dan pukulan (strike) per serangan.
const anims = {
  light1: {
    windup: { ...idle, twist: 0.9, chest: [0, 0.3, 0], uArmR: [-0.2, 0, -1.35], lArmR: [-0.4, 0, 0], handR: [0, 0, 0.6] },
    strike: { ...idle, twist: -0.6, chest: [0.1, -0.3, 0], uArmR: [-1.5, 0, 0.5], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.9], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
  },
  light2: {
    windup: { ...idle, twist: 0.5, uArmR: [-0.3, 0, -0.3], lArmR: [-1.7, 0, 0], handR: [-0.2, 0, 0], lean: -0.08 },
    strike: { ...idle, twist: -0.2, lean: 0.15, uArmR: [-1.55, 0, 0], lArmR: [-0.05, 0, 0], handR: [-1.5, 0, 0], uArmL: [-1.3, 0, 0.2], lArmL: [-0.3, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.4, 0, -0.1] },
  },
  light3: {
    windup: { ...idle, twist: -0.8, uArmR: [-1.4, 0, 0.6], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.8] },
    strike: { ...idle, twist: 1.6, y: -0.15, uArmR: [-0.6, 0, -1.5], lArmR: [-0.1, 0, 0], handR: [0, 0, 1.0], thighL: [-0.7, 0, 0.3], shinL: [0.8, 0, 0] },
  },
  light4: {
    windup: { ...idle, y: 0.05, lean: -0.25, uArmR: [-3.0, 0, -0.2], lArmR: [-0.6, 0, 0], handR: [-0.5, 0, 0], uArmL: [-2.8, 0, 0.2], lArmL: [-0.6, 0, 0] },
    strike: { ...idle, y: -0.25, lean: 0.4, uArmR: [-1.3, 0, -0.1], lArmR: [-0.1, 0, 0], handR: [-0.6, 0, 0], uArmL: [-1.2, 0, 0.2], lArmL: [-0.2, 0, 0], thighL: [-1.0, 0, 0.1], shinL: [0.9, 0, 0], thighR: [0.5, 0, -0.1] },
  },
  heavy: {
    windup: { ...idle, y: 0.0, twist: 0.7, lean: -0.35, chest: [-0.2, 0.4, 0], uArmR: [-2.9, 0, -0.6], lArmR: [-0.9, 0, 0], handR: [-0.6, 0, 0], uArmL: [-2.6, 0, 0.5], lArmL: [-0.8, 0, 0], thighR: [0.4, 0, -0.1] },
    strike: { ...idle, y: -0.32, twist: -0.3, lean: 0.55, uArmR: [-1.2, 0, 0.1], lArmR: [0, 0, 0], handR: [-0.7, 0, 0], uArmL: [-1.1, 0, 0.1], lArmL: [-0.1, 0, 0], thighL: [-1.2, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.7, 0, -0.1], shinR: [0.2, 0, 0] },
  },
  air: {
    windup: { ...poses.jump, uArmR: [-2.8, 0, -0.2], lArmR: [-0.5, 0, 0] },
    strike: { ...poses.jump, lean: 0.5, uArmR: [-1.0, 0, 0], lArmR: [0, 0, 0], handR: [-0.8, 0, 0], thighR: [-1.2, 0, 0], shinR: [0.2, 0, 0] },
  },
  jurus: {
    windup: { ...idle, y: -0.2, twist: 0, spine: [0.4, 0, 0], uArmL: [-0.4, 0, 1.4], lArmL: [-0.5, 0, 0], uArmR: [-0.4, 0, -1.4], lArmR: [-0.5, 0, 0] },
    strike: { ...idle, y: -0.35, twist: 0, spine: [-0.1, 0, 0], uArmL: [-1.0, 0, 0.3], lArmL: [-1.4, 0, 0], uArmR: [-2.9, 0, 0], lArmR: [0, 0, 0], handR: [0, 0, 0], thighL: [-0.6, 0, 0.45], shinL: [0.8, 0, 0], thighR: [-0.6, 0, -0.45], shinR: [0.8, 0, 0] },
  },
  ranged: {
    windup: { ...idle, twist: 0.8, lean: -0.1, uArmL: [0.4, 0, 0.6], lArmL: [-1.4, 0, 0], handL: [0, 0, 0] },
    strike: { ...idle, twist: -0.6, lean: 0.12, uArmL: [-1.6, 0, 0.1], lArmL: [0, 0, 0], thighL: [-0.7, 0, 0.1] },
  },
  ultimate: {
    windup: { ...idle, y: -0.3, twist: 0, spine: [0.3, 0, 0], uArmR: [-2.9, 0, -0.2], lArmR: [0, 0, 0], handR: [0, 0, 0], uArmL: [-0.6, 0, 1.2], lArmL: [-0.9, 0, 0], thighL: [-0.5, 0, 0.4], shinL: [0.9, 0, 0], thighR: [-0.5, 0, -0.4], shinR: [0.9, 0, 0] },
    strike: { ...idle, y: -0.55, twist: 0, lean: 0.4, spine: [0.3, 0, 0], uArmR: [-1.1, 0, 0], lArmR: [0, 0, 0], handR: [-1.4, 0, 0], uArmL: [-1.0, 0, 0.2], lArmL: [-0.4, 0, 0], thighL: [-1.2, 0, 0.3], shinL: [1.4, 0, 0], thighR: [0.4, 0, -0.3], shinR: [1.2, 0, 0] },
  },
};

function buildExtras(rig, P) {
  const head = rig.headAnchor;
  // Rambut pendek dengan sanggul kecil di atas — siluet khas Raka.
  rig.part(new THREE.SphereGeometry(0.15, 14, 10, 0, PI * 2, 0, PI * 0.55), P.hair, head, [0, 0.12, -0.01]);
  rig.part(new THREE.SphereGeometry(0.065, 10, 8), P.hair, head, [0, 0.29, -0.04]);
  // Liontin batu amber di dada.
  rig.part(new THREE.OctahedronGeometry(0.05), P.glow, rig.j.chest, [0, 0.06, 0.19], [0, 0, 0], 0.6);
  // Selempang kain hijau menyilang.
  rig.part(new THREE.TorusGeometry(0.2, 0.03, 6, 18), P.secondary, rig.j.chest, [0, 0.05, 0], [PI / 2, 0.6, 0]);
  // Pelindung bahu batu.
  rig.part(new THREE.DodecahedronGeometry(0.09), P.accent, rig.j.uArmL, [0.03, 0.04, 0]);
}

function buildWeapon(rig, P) {
  // Tongkat bambu: digenggam di sepertiga, ujung panjang searah lengan bawah (-Y tangan).
  const hand = rig.j.handR;
  const staff = new THREE.Group();
  staff.position.set(0, -0.03, 0);
  hand.add(staff);
  rig.part(new THREE.CylinderGeometry(0.032, 0.032, 1.85, 8), P.weapon, staff, [0, -0.55, 0]);
  for (const y of [-1.38, -0.9, -0.3, 0.25]) rig.part(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 8), P.primary, staff, [0, y, 0], [0, 0, 0], 0.5);
  rig.part(new THREE.CylinderGeometry(0.042, 0.042, 0.12, 8), P.accent, staff, [0, -1.4, 0], [0, 0, 0], 0.6);
  rig.weaponTip = new THREE.Object3D(); rig.weaponTip.position.set(0, -1.45, 0); staff.add(rig.weaponTip);
  rig.weaponBase = new THREE.Object3D(); rig.weaponBase.position.set(0, -0.45, 0); staff.add(rig.weaponBase);
  rig.throwHand = rig.j.handL;
}

export default {
  id: 'raka',
  name: 'Raka Wisesa',
  school: 'Perguruan Watu Ruas',
  element: 'Ilmu Batu',
  weapon: 'Tongkat Bambu',
  blurb: 'Tenang seperti bukit, keras seperti cadas. Unggul dalam pertahanan dan pukulan berat.',
  paletteKey: 'raka',
  data,
  build: { bulk: 1.1 },
  poses,
  anims,
  buildExtras,
  buildWeapon,
  locked: false,
};

// Menghitung pose target dari keadaan petarung (untuk rig prosedural).
import { lerpPose, ease } from './rig.js';

export function computePose(f, def, time) {
  const P = def.poses;
  const s = f.state;
  const fr = f.stateFrame;
  let pose = P.idle;
  let sharp = 14;

  if (s === 'attack' || s === 'ultimate') {
    const m = f.move;
    const a = def.anims[m.anim] || def.anims.light1;
    const base = f.grounded ? P.idle : P.jump;
    const st = m.startup, ac = m.active, rc = m.recovery;
    if (s === 'ultimate' && f.ultPose) {
      pose = f.ultPose === 'strike' ? a.strike : a.windup;
      sharp = f.ultPose === 'strike' ? 30 : 10;
    } else if (fr < st) {
      // Antisipasi: tarik ke belakang dengan perlambatan di akhir (terasa "mengumpulkan tenaga").
      pose = lerpPose(base, a.windup, ease.out(Math.min(1, (fr + 1) / st)));
      sharp = 26;
    } else if (fr < st + ac) {
      pose = a.strike; sharp = 55;
    } else {
      const t = Math.min(1, (fr - st - ac) / Math.max(1, rc));
      pose = lerpPose(a.strike, base, ease.inOut(t));
      sharp = 18;
    }
  } else if (s === 'idle') {
    const b = Math.sin(time * 2.4) * 0.02;
    pose = { ...P.idle, y: (P.idle.y ?? 0) + b, chest: add(P.idle.chest, [b * 2, 0, 0]) };
  } else if (s === 'walk' || s === 'run') {
    const run = s === 'run';
    const amp = run ? 0.95 : 0.5;
    const ph = f.walkPhase;
    const sw = Math.sin(ph) * amp;
    const base = run ? { ...P.idle, lean: 0.28, twist: 0 } : P.idle;
    // Arah gerak relatif hadap: maju/mundur memakai ayunan kaki, menyamping memakai langkah silang.
    const side = f.localMove ? f.localMove.x : 0;
    pose = {
      ...base,
      y: (base.y ?? 0) + Math.abs(Math.cos(ph)) * (run ? 0.07 : 0.03) - (run ? 0.06 : 0),
      roll: -side * 0.1,
      thighL: [(base.thighL?.[0] ?? 0) * 0.3 - sw, 0, 0.1 + side * 0.25 * Math.sin(ph)],
      thighR: [(base.thighR?.[0] ?? 0) * 0.3 + sw, 0, -0.1 - side * 0.25 * Math.sin(ph)],
      shinL: [0.25 + Math.max(0, Math.sin(ph + 1.2)) * amp * 1.2, 0, 0],
      shinR: [0.25 + Math.max(0, Math.sin(ph + 1.2 + Math.PI)) * amp * 1.2, 0, 0],
    };
    if (run) {
      pose.uArmL = [sw * 0.9 - 0.2, 0, 0.25];
      pose.lArmL = [-1.4, 0, 0];
      pose.uArmR = [-sw * 0.9 - 0.4, 0, -0.25];
      pose.lArmR = [-1.2, 0, 0];
    }
    sharp = 16;
  } else if (s === 'air') {
    pose = P.jump; sharp = 12;
  } else if (s === 'block' || s === 'blockstun') {
    pose = P.block; sharp = s === 'blockstun' ? 40 : 28;
  } else if (s === 'stagger') {
    pose = P.stagger; sharp = fr < 3 ? 60 : 12;
  } else if (s === 'knockback') {
    pose = P.knockback; sharp = fr < 3 ? 60 : 10;
  } else if (s === 'parried') {
    pose = P.parried; sharp = 30;
  } else if (s === 'launch' || s === 'koAir') {
    pose = P.launch; sharp = 18;
  } else if (s === 'knockdown' || s === 'ko') {
    pose = P.down; sharp = 14;
  } else if (s === 'getup') {
    pose = fr < 10 ? P.getup : P.idle; sharp = 14;
  } else if (s === 'landing') {
    pose = { ...P.idle, y: (P.idle.y ?? 0) - 0.15 }; sharp = 40;
  } else if (s === 'victory') {
    pose = P.victory; sharp = 6;
  }
  return { pose, sharp };
}

function add(a = [0, 0, 0], b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

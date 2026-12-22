// Menghitung pose target dari keadaan petarung (untuk rig prosedural).
import { lerpPose, ease } from './rig.js';
import { feel } from '../combat/tuning.js';

/**
 * Salto lompatan kedua (ilmu peringan tubuh): sudut putar ke depan (rad) di sekitar panggul, 0 bila tidak bersalto.
 * sub = pecahan frame logika (0–1) untuk gerak halus di antara langkah 60 Hz.
 */
export function saltoAngle(f, sub = 0) {
  if (!(f?.saltoSisa > 0)) return 0;
  const T = f.saltoTotal || 26;
  return Math.PI * 2 * ease.inOut(Math.min(1, (T - f.saltoSisa + sub) / T));
}

/** Pusat putar salto: tinggi panggul (m) dikali tinggi badan. */
export const SALTO_PUSAT = 0.9;

/**
 * Putaran seluruh badan di sekitar panggul (sumbu melintang, rad; positif = ke depan) dan turunnya badan (m):
 * salto lompatan kedua, atau telentang saat dicengkeram dan dibanting makhluk besar (Fighter.heldTilt, heldTurun).
 */
export function putarBadan(f, sub = 0) {
  if (f?.state === 'held' && f.heldLilit) return { sudut: -(f.heldTilt || 0) * 0.5, turun: 0 };
  if (f?.state === 'held') return { sudut: -(f.heldTilt || 0), turun: f.heldTurun || 0 };
  return { sudut: saltoAngle(f, sub), turun: 0 };
}

/** def = set pose { poses, anims } (weaponPoses.js → buildPoseSet: karakter + kelas senjata). */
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
    const { st, ac, rc } = f.ph || { st: m.startup, ac: m.active, rc: m.recovery };
    if (s === 'ultimate' && f.ultPose) {
      // 'penutup' = pukulan penutup Pamungkas (mis. tebasan turun Seribu Langkah Angin); cadangan: pukulan biasa.
      // Bagian lain (mis. 'cabut', 'ayunA' Amuk Alas) memakai pose bernama sama bila ada.
      pose = a[f.ultPose] || (f.ultPose === 'penutup' ? a.strike : a.windup);
      sharp = f.ultPose === 'windup' ? 10 : 30;
    } else if ((f.grab || f.sudahBanting) && a.angkat) {
      // Cengkeraman makhluk besar: lawan diangkat, ditahan, dibanting; lalu pulih.
      const G = f.grab;
      if (G) pose = G.fase === 'banting' ? lerpPose(a.angkat, a.banting, G.p) : lerpPose(a.strike, a.angkat, G.fase === 'tahan' ? 1 : ease.inOut(G.p));
      else pose = lerpPose(a.banting, base, ease.inOut(Math.min(1, Math.max(0, (fr - st - ac) / Math.max(1, rc)))));
      sharp = 34;
    } else if (fr < st) {
      // Antisipasi: tarik ke belakang dengan perlambatan di akhir (terasa "mengumpulkan tenaga").
      // Serangan berat mencapai ancang-ancang lebih awal lalu MENAHANNYA beberapa frame (tegang, bergetar).
      const hold = f.holdFrames || 0;
      const reach = Math.max(1, st - hold);
      pose = lerpPose(base, a.windup, ease.out(Math.min(1, (fr + 1) / reach)));
      if (hold && fr >= reach) {
        const k = (fr - reach + 1) / hold;
        pose = { ...pose, lean: (pose.lean ?? 0) - 0.07 * k, y: (pose.y ?? 0) - 0.04 * k };
      }
      sharp = hold ? 32 : 26;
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
  } else if (s === 'lesat') {
    pose = { ...P.idle, lean: 0.45 }; sharp = 24;
  } else if (s === 'held' && f.heldLilit) {
    // Terlilit: berdiri, lengan terjepit di sisi badan, meronta; melenting saat diremas.
    const w = Math.sin(fr * 0.42) * 0.12, k = f.heldTilt * 1.6;
    pose = { ...P.stagger, y: 0, lean: -0.1 - k * 0.6, roll: w, twist: 0, uArmL: [0.05, 0, 0.06], uArmR: [0.05, 0, -0.06], lArmL: [-0.15, 0, 0], lArmR: [-0.15, 0, 0], thighL: [0, 0, 0.03], thighR: [0, 0, -0.03], shinL: [0.08, 0, 0], shinR: [0.08, 0, 0], head: [-0.25 - k, 0, -w] };
    sharp = 24;
  } else if (s === 'held') {
    // Dicengkeram makhluk besar: meronta; badan diputar rig (putarBadan).
    const w = Math.sin(fr * 0.8) * 0.35;
    pose = { ...P.launch, y: 0, lean: 0, uArmL: [-2.0 + w, 0, 0.8], uArmR: [-2.0 - w, 0, -0.8], thighL: [-0.5 - w, 0, 0.1], thighR: [-0.3 + w, 0, -0.1] };
    sharp = 24;
  } else if (s === 'block' || s === 'blockstun') {
    pose = P.block; sharp = s === 'blockstun' ? 40 : 28;
  } else if (s === 'stagger') {
    // TERHUYUNG: kepala tersentak, badan bergoyang mereda, lalu kembali berdiri.
    const T = Math.max(1, f.stunTotal || 18);
    const t = Math.min(1, fr / T);
    const w = Math.sin(fr * 0.55) * feel.terhuyung.goyang * (1 - t);
    pose = { ...P.stagger, twist: (P.stagger.twist ?? 0) + w, roll: w * 0.6, head: add(P.stagger.head, [w, w * 0.5, 0]) };
    if (t > 0.7) pose = lerpPose(pose, P.idle, (t - 0.7) / 0.3);
    sharp = fr < 3 ? 60 : 16;
  } else if (s === 'knockback') {
    // TERPENTAL: tubuh terangkat sesaat dan melengkung ke belakang, terseret, lalu terhuyung pulih.
    const L = feel.terpental;
    const lift = fr < L.angkatFrame ? Math.sin(Math.PI * fr / L.angkatFrame) * L.angkat : 0;
    const t = Math.min(1, fr / Math.max(1, f.stunTotal || 30));
    pose = { ...P.knockback, y: (P.knockback.y ?? 0) + lift, lean: (P.knockback.lean ?? 0) - lift * 0.7 };
    if (t > 0.65) pose = lerpPose(pose, P.idle, (t - 0.65) / 0.35);
    sharp = fr < 3 ? 60 : 16;
  } else if (s === 'parried') {
    pose = P.parried; sharp = 30;
  } else if (s === 'launch' || s === 'koAir') {
    // TERLEMPAR: melayang sambil berputar ke belakang.
    pose = { ...P.launch, lean: (P.launch.lean ?? 0) - Math.min(fr * feel.terlempar.putar, 0.8) }; sharp = 18;
  } else if (s === 'knockdown' || s === 'ko') {
    // Jatuh: memantul sekali (visual saja), lalu rebah.
    const B = 10;
    const bounce = fr < B ? Math.sin(Math.PI * fr / B) * feel.terlempar.pantulVisual : 0;
    pose = { ...P.down, y: (P.down.y ?? 0) + bounce }; sharp = fr < B ? 30 : 14;
  } else if (s === 'getup') {
    // BANGUN: rebah → berlutut → berdiri.
    const t = Math.min(1, fr / Math.max(1, f.bangunFrame ?? feel.terlempar.bangunFrame));
    pose = t < 0.45 ? lerpPose(P.down, P.getup, ease.out(t / 0.45)) : lerpPose(P.getup, P.idle, ease.inOut((t - 0.45) / 0.55));
    sharp = 28;
  } else if (s === 'landing') {
    pose = { ...P.idle, y: (P.idle.y ?? 0) - 0.15 }; sharp = 40;
  } else if (s === 'victory') {
    pose = P.victory; sharp = 6;
  } else if (s === 'defeat') {
    pose = { ...P.getup, head: [0.45, 0, 0], uArmL: [-0.3, 0, 0.2], uArmR: [-0.3, 0, -0.2] }; sharp = 6;
  }
  return { pose, sharp };
}

function add(a = [0, 0, 0], b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

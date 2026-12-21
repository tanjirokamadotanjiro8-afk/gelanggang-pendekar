// Pendar bulat lembut (cahaya di sekeliling api): satu tekstur kecil buatan kode, dipakai bersama oleh rig api dan proyektil api.
import * as THREE from 'three';

let _tex = null;
/** Tekstur pendar: putih, alfa memudar dari pusat ke tepi. */
export function teksturPendar() {
  if (_tex) return _tex;
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.min(1, Math.hypot(x - N / 2 + 0.5, y - N / 2 + 0.5) / (N / 2));
    d.set([255, 255, 255, Math.round(Math.pow(1 - r, 1.7) * 255)], (y * N + x) * 4);
  }
  _tex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  _tex.magFilter = _tex.minFilter = THREE.LinearFilter;
  _tex.needsUpdate = true;
  return _tex;
}

/** Sprite pendar aditif yang selalu menghadap kamera. */
export function spritePendar(color, opacity = 0.5) {
  return new THREE.Sprite(new THREE.SpriteMaterial({ color, map: teksturPendar(), transparent: true, opacity, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
}

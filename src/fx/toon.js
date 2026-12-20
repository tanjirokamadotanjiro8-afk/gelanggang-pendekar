// Cel-shading: MeshToonMaterial bergradien toon (2–3 tingkat) + cahaya pinggir + saturasi, dan garis tepi inverted hull.
// Nilai diatur dari src/config/gaya.json melalui src/core/style.js — jangan menulis angka gaya di sini.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const gradientMap = new THREE.DataTexture(new Uint8Array([107, 184, 255]), 3, 1, THREE.RedFormat);
gradientMap.minFilter = THREE.NearestFilter;
gradientMap.magFilter = THREE.NearestFilter;
gradientMap.generateMipmaps = false;
gradientMap.needsUpdate = true;

/** levels: 2 atau 3 nilai 0–1 (gelap → terang). Jumlah tingkat = jumlah nilai. */
export function setToonLevels(levels) {
  const data = new Uint8Array(levels.map((v) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255)));
  if (data.length !== gradientMap.image.width) gradientMap.dispose(); // ukuran berubah → unggah ulang
  gradientMap.image = { data, width: data.length, height: 1 };
  gradientMap.needsUpdate = true;
}

/** Uniform bersama semua material toon: cahaya pinggir & saturasi. */
export const styleUniforms = {
  uRimColor: { value: new THREE.Color(0xffffff) },
  uRimStrength: { value: 0 },
  uRimWidth: { value: 0.25 },
  uSaturation: { value: 1 },
};

/** Semua material toon di game dibuat lewat fungsi ini. rim=true hanya untuk petarung. */
export function makeToon(params = {}, { rim = false } = {}) {
  const m = new THREE.MeshToonMaterial({ gradientMap, ...params });
  if (rim) m.defines = { ...(m.defines || {}), GP_RIM: '' };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, styleUniforms);
    shader.fragmentShader = 'uniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uRimWidth;\nuniform float uSaturation;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        #ifdef GP_RIM
        float gpRim = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
        outgoingLight += uRimColor * uRimStrength * step(1.0 - uRimWidth, gpRim);
        #endif
        float gpLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
        outgoingLight = max(mix(vec3(gpLum), outgoingLight, uSaturation), 0.0);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (rim ? 'gp-toon-rim' : 'gp-toon');
  return m;
}

export const outlineUniforms = {
  uThick: { value: 0.022 },
  uOutlineColor: { value: new THREE.Color(0x14110f) },
};

const toonCache = new Map();
/** Material toon bersama per warna. fog=false untuk petarung (tetap terang saat Pamungkas). */
export function toonMat(color, { fog = true, emissive = 0x000000, transparent = false, opacity = 1 } = {}) {
  const key = `${color}|${fog}|${emissive}|${transparent}|${opacity}`;
  let m = toonCache.get(key);
  if (!m) {
    m = makeToon({ color, fog, emissive, transparent, opacity });
    toonCache.set(key, m);
  }
  return m;
}

const outlineCache = new Map();
/** Material garis tepi. scale mengalikan ketebalan (lingkungan memakai 1.6). */
export function outlineMat(scale = 1, fog = true) {
  const key = `${scale}|${fog}`;
  let m = outlineCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: 0x14110f, side: THREE.BackSide, fog });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uThick = outlineUniforms.uThick;
      shader.uniforms.uOutlineColor = outlineUniforms.uOutlineColor;
      shader.uniforms.uScale = { value: scale };
      shader.vertexShader = 'uniform float uThick;\nuniform float uScale;\n' +
        shader.vertexShader.replace('#include <begin_vertex>',
          'vec3 transformed = vec3( position ) + normalize( normal ) * uThick * uScale;');
      shader.fragmentShader = 'uniform vec3 uOutlineColor;\n' +
        shader.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
          'vec4 diffuseColor = vec4( uOutlineColor, opacity );');
    };
    m.customProgramCacheKey = () => `outline-${scale}-${fog}`;
    outlineCache.set(key, m);
  }
  return m;
}

const smoothCache = new WeakMap();
/** Geometri dengan normal dihaluskan agar garis tepi tidak pecah di sudut. */
export function smoothNormalGeometry(geo) {
  let g = smoothCache.get(geo);
  if (!g) {
    g = geo.clone();
    const keep = ['position', 'skinIndex', 'skinWeight'];
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    g = mergeVertices(g, 1e-3);
    g.computeVertexNormals();
    smoothCache.set(geo, g);
  }
  return g;
}

/** Mesh toon + anak garis tepi. */
export function toonMesh(geo, color, { outline = 1, fog = true, emissive } = {}) {
  const mesh = new THREE.Mesh(geo, toonMat(color, { fog, emissive }));
  if (outline > 0) {
    const ol = new THREE.Mesh(smoothNormalGeometry(geo), outlineMat(outline, fog));
    ol.name = 'outline';
    ol.raycast = () => {};
    mesh.add(ol);
  }
  return mesh;
}

/** InstancedMesh toon + garis tepi instanced. */
export function toonInstanced(geo, color, count, { outline = 1.6, fog = true } = {}) {
  const group = new THREE.Group();
  const body = new THREE.InstancedMesh(geo, toonMat(color, { fog }), count);
  group.add(body);
  let ol = null;
  if (outline > 0) {
    ol = new THREE.InstancedMesh(smoothNormalGeometry(geo), outlineMat(outline, fog), count);
    group.add(ol);
  }
  return {
    group, body, outline: ol,
    setMatrixAt(i, m) { body.setMatrixAt(i, m); if (ol) ol.setMatrixAt(i, m); },
    commit() { body.instanceMatrix.needsUpdate = true; if (ol) ol.instanceMatrix.needsUpdate = true; },
    set count(n) { body.count = n; if (ol) ol.count = n; },
  };
}

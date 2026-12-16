import * as THREE from 'three';

/**
 * Procedural 2K Epoxy Garage Floor Coating Texture (Inno Coatings Garagevloer Coating 2K,
 * zijdemat RAL 7040 Venstergrijs / middengrijs with subtle fine polypropylene antislip grain).
 *
 * Designed for the attached Berging (~18.4 m²) in Bouwnummer 55:
 * - Seamless periodic 2.00 × 2.00 m world-space tile (zero repeat seams, no grout lines)
 * - Clean neutral-cool mid-grey RAL 7040 albedo (~#9fa5aa) calibrated for shaded interior lighting
 * - Very subtle hand-rolled coating tonal veil + restrained micro-antislip speckling
 * - Tactile satin-matte micro-relief (`normalMap` + `roughnessMap`) so grazing sunlight reads
 *   as a rolled zijdemat 2K epoxy finish rather than flat plastic or raw concrete.
 *
 * Uses THREE.DataTexture so it runs identically in both the browser and Node.js.
 */
export const BERGING_COATING_REPEAT_M = 2.0;
export const BERGING_COATING_ORIGIN_X = -3.19;
export const BERGING_COATING_ORIGIN_Z = -13.64;

const TEX_SIZE = 512;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Deterministic integer hash in [0, 1). */
function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Strictly periodic 2D value noise over [0, 1)² so textures tile with zero seam. */
function periodicValueNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix0 = Math.floor(x);
  const iy0 = Math.floor(y);
  const fx = x - ix0;
  const fy = y - iy0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const wx0 = ((ix0 % period) + period) % period;
  const wy0 = ((iy0 % period) + period) % period;
  const wx1 = (wx0 + 1) % period;
  const wy1 = (wy0 + 1) % period;

  const a = hash2D(wx0, wy0, seed);
  const b = hash2D(wx1, wy0, seed);
  const c = hash2D(wx0, wy1, seed);
  const d = hash2D(wx1, wy1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** Multi-octave periodic fractional Brownian motion over [0, 1)². */
function periodicFbm2D(
  u: number,
  v: number,
  basePeriod: number,
  octaves: number,
  seed: number
): number {
  let value = 0;
  let amplitude = 0.5;
  let period = basePeriod;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * periodicValueNoise2D(u, v, period, seed + i * 41);
    norm += amplitude;
    period *= 2;
    amplitude *= 0.5;
  }

  return value / norm;
}

export interface BergingCoatingTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

let cachedCoatingTextures: BergingCoatingTextureSet | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  colorSpace: THREE.ColorSpace
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates (and caches) a seamless procedural 512×512 2K epoxy garage floor coating
 * texture set (RAL 7040 Venstergrijs / middengrijs zijdemat + fine antislip grain).
 */
export function getBergingCoatingTextures(): BergingCoatingTextureSet {
  if (cachedCoatingTextures) return cachedCoatingTextures;

  const albedoData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const normalData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const roughnessData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);

  // Base RAL 7040 Venstergrijs lifted slightly for clean legibility inside shaded berging
  const BASE_R = 159;
  const BASE_G = 165;
  const BASE_B = 170;

  for (let py = 0; py < TEX_SIZE; py++) {
    const vNorm = (py + 0.5) / TEX_SIZE;

    for (let px = 0; px < TEX_SIZE; px++) {
      const uNorm = (px + 0.5) / TEX_SIZE;

      // 1. Subtle hand-rolled coating tonal veil (broad, smooth, low-contrast)
      const rollerBroad = periodicFbm2D(uNorm, vNorm, 3, 3, 17);
      const rollerPass = periodicValueNoise2D(uNorm, vNorm, 8, 53);
      const subtleScuff = periodicFbm2D(uNorm, vNorm, 12, 2, 97);

      // 2. Fine antislip / underlying screed micro-texture (very low-contrast in albedo)
      const fineGrain = hash2D(px, py, 131);
      const microFleckRoll = hash2D(px, py, 193);

      let tonalShift =
        (rollerBroad - 0.5) * 6.5 +
        (rollerPass - 0.5) * 3.0 +
        (subtleScuff - 0.5) * 2.5 +
        (fineGrain - 0.5) * 3.2;

      // Whisper-subtle antislip mineral/flake micro-specks (~2.5% coverage)
      let fleckBump = 0;
      if (microFleckRoll > 0.986) {
        tonalShift += 12.0; // Tiny pale-grey mineral speck
        fleckBump = 0.22;
      } else if (microFleckRoll < 0.012) {
        tonalShift -= 11.0; // Tiny deeper slate speck
        fleckBump = 0.16;
      }

      const r = Math.round(clamp(BASE_R + tonalShift, 0, 255));
      const g = Math.round(clamp(BASE_G + tonalShift * 0.99, 0, 255));
      const b = Math.round(clamp(BASE_B + tonalShift * 0.97, 0, 255));

      const pIdx = py * TEX_SIZE + px;
      const idx = pIdx * 4;
      albedoData[idx] = r;
      albedoData[idx + 1] = g;
      albedoData[idx + 2] = b;
      albedoData[idx + 3] = 255;

      // 3. Tactile rolled 2K epoxy orange-peel + fine antislip heightfield
      const orangePeel = periodicFbm2D(uNorm, vNorm, 24, 3, 223);
      const antislipStipple = periodicValueNoise2D(uNorm, vNorm, 96, 271);
      const h = clamp(
        0.5 +
          (rollerBroad - 0.5) * 0.16 +
          (orangePeel - 0.5) * 0.34 +
          (antislipStipple - 0.5) * 0.28 +
          (fineGrain - 0.5) * 0.14 +
          fleckBump,
        0,
        1
      );
      heightField[pIdx] = h;

      // 4. Satin-matte roughness modulation (multiplied by material.roughness = 0.76 -> 0.61..0.72)
      const roughVal = Math.round(clamp(lerp(240, 206, h), 0, 255));
      roughnessData[idx] = roughVal;
      roughnessData[idx + 1] = roughVal;
      roughnessData[idx + 2] = roughVal;
      roughnessData[idx + 3] = 255;
    }
  }

  // Convert periodic heightField into tangent-space normalMap
  const normalStrength = 1.45;
  for (let py = 0; py < TEX_SIZE; py++) {
    const pyUp = (py - 1 + TEX_SIZE) % TEX_SIZE;
    const pyDown = (py + 1) % TEX_SIZE;

    for (let px = 0; px < TEX_SIZE; px++) {
      const pxLeft = (px - 1 + TEX_SIZE) % TEX_SIZE;
      const pxRight = (px + 1) % TEX_SIZE;

      const hL = heightField[py * TEX_SIZE + pxLeft];
      const hR = heightField[py * TEX_SIZE + pxRight];
      const hU = heightField[pyUp * TEX_SIZE + px];
      const hD = heightField[pyDown * TEX_SIZE + px];

      const dx = (hL - hR) * normalStrength;
      const dy = (hU - hD) * normalStrength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);

      const idx = (py * TEX_SIZE + px) * 4;
      normalData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  cachedCoatingTextures = {
    map: createDataTexture(albedoData, THREE.SRGBColorSpace),
    normalMap: createDataTexture(normalData, THREE.NoColorSpace),
    roughnessMap: createDataTexture(roughnessData, THREE.NoColorSpace),
  };
  return cachedCoatingTextures;
}

/**
 * Recomputes planar world-space UVs for horizontal berging floor slabs so the 2K epoxy
 * coating aligns seamlessly across the main berging slab and rear widening strip.
 */
export function applyWorldBergingCoatingUVs(
  geometry: THREE.BufferGeometry,
  worldOffsetX = 0,
  worldOffsetY = 0,
  worldOffsetZ = 0
): void {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const uvAttr = geometry.getAttribute('uv');
  if (!posAttr || !normAttr || !uvAttr) return;

  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i) + worldOffsetX;
    const wy = posAttr.getY(i) + worldOffsetY;
    const wz = posAttr.getZ(i) + worldOffsetZ;

    const nx = Math.abs(normAttr.getX(i));
    const ny = Math.abs(normAttr.getY(i));

    let u: number;
    let v: number;
    if (ny > 0.75) {
      u = (wx - BERGING_COATING_ORIGIN_X) / BERGING_COATING_REPEAT_M;
      v = (wz - BERGING_COATING_ORIGIN_Z) / BERGING_COATING_REPEAT_M;
    } else if (nx >= 0.5) {
      u = (wz - BERGING_COATING_ORIGIN_Z) / BERGING_COATING_REPEAT_M;
      v = wy / BERGING_COATING_REPEAT_M;
    } else {
      u = (wx - BERGING_COATING_ORIGIN_X) / BERGING_COATING_REPEAT_M;
      v = wy / BERGING_COATING_REPEAT_M;
    }

    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
}

/**
 * Scales local BoxGeometry UVs into real-metre repeat units (2.00 × 2.00 m)
 * for small interior threshold strips inside exterior garage door assemblies.
 */
export function applyScaledLocalBergingCoatingUVs(
  geometry: THREE.BufferGeometry,
  sizeX: number,
  sizeY: number,
  sizeZ: number
): void {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const uvAttr = geometry.getAttribute('uv');
  if (!posAttr || !normAttr || !uvAttr) return;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i) + sizeX * 0.5;
    const y = posAttr.getY(i) + sizeY * 0.5;
    const z = posAttr.getZ(i) + sizeZ * 0.5;
    const ny = Math.abs(normAttr.getY(i));
    const nx = Math.abs(normAttr.getX(i));

    if (ny > 0.75) {
      uvAttr.setXY(i, x / BERGING_COATING_REPEAT_M, z / BERGING_COATING_REPEAT_M);
    } else if (nx >= 0.5) {
      uvAttr.setXY(i, z / BERGING_COATING_REPEAT_M, y / BERGING_COATING_REPEAT_M);
    } else {
      uvAttr.setXY(i, x / BERGING_COATING_REPEAT_M, y / BERGING_COATING_REPEAT_M);
    }
  }
  uvAttr.needsUpdate = true;
}

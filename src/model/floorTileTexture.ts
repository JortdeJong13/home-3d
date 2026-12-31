import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

// Sichenia Ardennes Creme mat. Long edges run front-to-back in a third bond.
export const GROUND_TILE_WIDTH_M = 0.60;
export const GROUND_TILE_LENGTH_M = 1.20;
export const GROUND_TILE_COLS = 6;
export const GROUND_TILE_ROWS = 3;
export const GROUND_TILE_REPEAT_W_M = GROUND_TILE_WIDTH_M * GROUND_TILE_COLS;
export const GROUND_TILE_REPEAT_H_M = GROUND_TILE_LENGTH_M * GROUND_TILE_ROWS;

// Start flush on the left. Balance front and rear cuts across the three offsets.
export const GROUND_TILE_ORIGIN_X = 0.40;
export const GROUND_TILE_ORIGIN_Z = -0.23;

// Snap the repeat to whole texels per tile and per 40 cm stagger at both resolutions.
const TEX_SIZE = Math.ceil(surfaceTextureSize / 18) * 18;
const TEXEL_M = GROUND_TILE_REPEAT_W_M / TEX_SIZE;
const JOINT_HALF_M = 0.001; // assumed 2 mm rectified joint

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic integer hash in [0, 1). */
function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0, 1]. */
function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** Multi-octave fractional Brownian motion. */
function fbm2D(x: number, y: number, octaves: number, seed: number): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2D(x * frequency, y * frequency, seed + i * 37);
    norm += amplitude;
    frequency *= 2.05;
    amplitude *= 0.5;
  }

  return value / norm;
}

export interface GroundFloorTileTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

let cachedTileTextures: GroundFloorTileTextureSet | null = null;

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

export function getGroundFloorTileTextures(): GroundFloorTileTextureSet {
  if (cachedTileTextures) return cachedTileTextures;

  const albedoData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const normalData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const roughnessData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);

  for (let py = 0; py < TEX_SIZE; py++) {
    const vNorm = (py + 0.5) / TEX_SIZE;

    for (let px = 0; px < TEX_SIZE; px++) {
      const uNorm = (px + 0.5) / TEX_SIZE;

      const colFloat = uNorm * GROUND_TILE_COLS;
      const col = Math.floor(colFloat) % GROUND_TILE_COLS;
      const colFrac = colFloat - Math.floor(colFloat);

      // 1/3 staggered running bond along Z (0.00 m, 0.40 m, 0.80 m step per column)
      const stagger = (col % 3) / 3;
      const rowFloat = vNorm * GROUND_TILE_ROWS + stagger;
      const row = ((Math.floor(rowFloat) % GROUND_TILE_ROWS) + GROUND_TILE_ROWS) % GROUND_TILE_ROWS;
      const rowFrac = rowFloat - Math.floor(rowFloat);

      // Integrate the narrow joint over a texel so it stays visible on mobile
      // without widening it. Each boundary lies between two texel centres.
      const edgeX = Math.min(colFrac, 1 - colFrac) * GROUND_TILE_WIDTH_M;
      const edgeZ = Math.min(rowFrac, 1 - rowFrac) * GROUND_TILE_LENGTH_M;
      const coverageX = clamp(0.5 + (JOINT_HALF_M - edgeX) / TEXEL_M, 0, 1);
      const coverageZ = clamp(0.5 + (JOINT_HALF_M - edgeZ) / TEXEL_M, 0, 1);
      const grout = 1 - (1 - coverageX) * (1 - coverageZ);

      // Sample each face independently, including tiles split by the repeat.
      const x = colFrac * GROUND_TILE_WIDTH_M + hash2D(col, row, 13) * 47;
      const z = rowFrac * GROUND_TILE_LENGTH_M + hash2D(col, row, 29) * 47;
      const tone = hash2D(col, row, 41) - 0.5;
      const cloud = fbm2D(x * 3, z * 2, 4, 101) - 0.5;
      const grain = valueNoise2D(x * 112, z * 94, 103) - 0.5;
      const sand = hash2D(px, py, 107) - 0.5;
      const drift = fbm2D(x * 14, z * 9, 3, 109) - 0.5;
      const strata = fbm2D(x * 51 + drift * 2, z * 19 + x * 7, 3, 113) - 0.5;

      // Broken calcite threads and occasional darker mineral traces.
      const vein = x + z * (tone + 0.18) + cloud * 0.17 + drift * 0.055 + grain * 0.009;
      const distance = Math.abs(vein - Math.round(vein));
      const thread = (1 - smoothstep(0, TEXEL_M * 1.3, distance))
        * smoothstep(0.38, 0.72, valueNoise2D(x * 6, z * 5, 127));
      const fleck = smoothstep(0.29, 0.49, -grain) * smoothstep(0, 0.3, drift);
      const light = tone * 9 + cloud * 25 + strata * 24 + grain * 17 + sand * 16
        + thread * (tone > -0.16 ? 26 : -17) - fleck * 14;

      const pIdx = py * TEX_SIZE + px;
      const idx = pIdx * 4;
      albedoData[idx] = Math.min(255, Math.round(lerp(224 + light, 163, grout)));
      albedoData[idx + 1] = Math.min(255, Math.round(lerp(211 + light, 152, grout)));
      albedoData[idx + 2] = Math.min(255, Math.round(lerp(193 + light - cloud * 7, 137, grout)));
      albedoData[idx + 3] = 255;

      // Physical heights in metres. Only the fine grain affects the glaze relief.
      const relief = grain * 0.00022 + sand * 0.00012 + strata * 0.00016 - fleck * 0.00008;
      heightField[pIdx] = lerp(relief, -0.00065, grout);
      const roughVal = Math.round(lerp(241 - grain * 14 - strata * 12, 255, grout));
      roughnessData[idx] = roughVal;
      roughnessData[idx + 1] = roughVal;
      roughnessData[idx + 2] = roughVal;
      roughnessData[idx + 3] = 255;
    }
  }

  // Convert periodic heightField into a crisp tangent-space normalMap
  const normalStrength = 1 / (2 * TEXEL_M);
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

  cachedTileTextures = {
    map: createDataTexture(albedoData, THREE.SRGBColorSpace),
    normalMap: createDataTexture(normalData, THREE.NoColorSpace),
    roughnessMap: createDataTexture(roughnessData, THREE.NoColorSpace),
  };
  return cachedTileTextures;
}

/**
 * Recomputes planar world-space UVs for horizontal floor slabs so 60×120 cm tiles
 * align seamlessly across every room boundary and doorway threshold on the ground floor.
 */
export function applyWorldFloorTileUVs(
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
      u = (wx - GROUND_TILE_ORIGIN_X) / GROUND_TILE_REPEAT_W_M;
      v = (wz - GROUND_TILE_ORIGIN_Z) / GROUND_TILE_REPEAT_H_M;
    } else if (nx >= 0.5) {
      u = (wz - GROUND_TILE_ORIGIN_Z) / GROUND_TILE_REPEAT_W_M;
      v = wy / GROUND_TILE_REPEAT_H_M;
    } else {
      u = (wx - GROUND_TILE_ORIGIN_X) / GROUND_TILE_REPEAT_W_M;
      v = wy / GROUND_TILE_REPEAT_H_M;
    }

    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
}

/**
 * Scales local BoxGeometry UVs into real-metre tile repeat units (3.60 × 3.60 m)
 * for small local-space threshold strips inside rotated exterior door assemblies.
 */
export function applyScaledLocalTileUVs(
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
      uvAttr.setXY(i, x / GROUND_TILE_REPEAT_W_M, z / GROUND_TILE_REPEAT_H_M);
    } else if (nx >= 0.5) {
      uvAttr.setXY(i, z / GROUND_TILE_REPEAT_W_M, y / GROUND_TILE_REPEAT_H_M);
    } else {
      uvAttr.setXY(i, x / GROUND_TILE_REPEAT_W_M, y / GROUND_TILE_REPEAT_H_M);
    }
  }
  uvAttr.needsUpdate = true;
}

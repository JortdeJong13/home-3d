import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

/**
 * Procedural Light-Brown Oak Click-PVC Plank Floor Texture
 * Modeled after GAMMA "Click PVC Primo lichtbruin eiken" (B369911):
 * - Plank dimensions : 1220 × 180 mm (1.22 m × 0.18 m)
 * - Layout           : Lengthwise front-to-back (Z axis) with natural ≥34 cm staggered end joints
 * - Edge detail      : Subtle 4-sided micro V-groove ("micro V-groef aan alle 4 zijden")
 * - Surface          : Smooth matte oak with low-contrast printed grain
 *
 * Periodic world repeat:
 * - 12 columns × 0.18 m = 2.16 m (X)
 * -  2 rows    × 1.22 m = 2.44 m (Z)
 * Yields 24 unique oak planks per repeat tile (~2.1 × 2.4 mm/px texel density at 1024×1024).
 */
export const UPPER_OAK_PLANK_WIDTH_M = 0.18;
export const UPPER_OAK_PLANK_LENGTH_M = 1.22;
export const UPPER_OAK_COLS = 12;
export const UPPER_OAK_ROWS = 2;
export const UPPER_OAK_REPEAT_W_M = UPPER_OAK_PLANK_WIDTH_M * UPPER_OAK_COLS;   // 2.16 m
export const UPPER_OAK_REPEAT_H_M = UPPER_OAK_PLANK_LENGTH_M * UPPER_OAK_ROWS; // 2.44 m

// Align left plank edge flush with main house interior left wall (X = 0.40 m)
// and front wall inner face (Z = -0.40 m). At X = 5.57 m (5.17 m interior width),
// the last plank is a clean 13.0 cm wide (28.72 planks) with no skinny sliver cut.
export const UPPER_OAK_ORIGIN_X = 0.40;
export const UPPER_OAK_ORIGIN_Z = -0.40;

const TEX_SIZE = surfaceTextureSize;

// Hairline 4-sided micro V-groove half-width (~0.75 mm per side -> ~1.5 mm subtle bevel seam)
const GROOVE_HALF_M = 0.00075;

// Soft tone-on-tone warm oak shadow inside the micro V-groove
const GROOVE_R = 180;
const GROOVE_G = 154;
const GROOVE_B = 120;

// Natural staggered end-joint phases per column (all adjacent & wrap-around pairs ≥ 0.28 plank = 34 cm)
const COLUMN_STAGGERS = [
  0.00, 0.36, 0.72, 0.18, 0.55, 0.89,
  0.28, 0.66, 0.09, 0.45, 0.81, 0.31,
];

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

export interface UpperFloorOakTextureSet {
  map: THREE.DataTexture;
}

let cachedOakTextures: UpperFloorOakTextureSet | null = null;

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
 * Generates (and caches) a seamless procedural light-brown oak click-PVC
 * color map using THREE.DataTexture in both the browser and Node.js.
 */
export function getUpperFloorOakTextures(): UpperFloorOakTextureSet {
  if (cachedOakTextures) return cachedOakTextures;

  const albedoData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  // Micro V-groove mask extents in plank-local fractions
  const grooveU = GROOVE_HALF_M / UPPER_OAK_PLANK_WIDTH_M;
  const grooveV = GROOVE_HALF_M / UPPER_OAK_PLANK_LENGTH_M;
  const featherU = (0.75 / TEX_SIZE) * UPPER_OAK_COLS;
  const featherV = (0.75 / TEX_SIZE) * UPPER_OAK_ROWS;

  // Precompute per-plank characteristics for all 12 × 2 planks
  interface PlankProfile {
    seedX: number;
    seedY: number;
    tone: number;
  }

  const planks: PlankProfile[] = [];
  for (let col = 0; col < UPPER_OAK_COLS; col++) {
    for (let row = 0; row < UPPER_OAK_ROWS; row++) {
      const idx = col * UPPER_OAK_ROWS + row;
      planks[idx] = {
        seedX: hash2D(col, row, 17) * 73.0 + 5.0,
        seedY: hash2D(col, row, 31) * 73.0 + 11.0,
        tone: (hash2D(col, row, 53) - 0.5) * 5,
      };
    }
  }

  for (let py = 0; py < TEX_SIZE; py++) {
    const vNorm = (py + 0.5) / TEX_SIZE;

    for (let px = 0; px < TEX_SIZE; px++) {
      const uNorm = (px + 0.5) / TEX_SIZE;

      const colFloat = uNorm * UPPER_OAK_COLS;
      const col = Math.floor(colFloat) % UPPER_OAK_COLS;
      const colFrac = colFloat - Math.floor(colFloat);

      const stagger = COLUMN_STAGGERS[col];
      const rowFloat = vNorm * UPPER_OAK_ROWS + stagger;
      const row = ((Math.floor(rowFloat) % UPPER_OAK_ROWS) + UPPER_OAK_ROWS) % UPPER_OAK_ROWS;
      const rowFrac = rowFloat - Math.floor(rowFloat);

      const plank = planks[col * UPPER_OAK_ROWS + row];

      // 4-sided micro V-groove mask (0 at groove floor, 1 on flat plank face)
      const maskU =
        smoothstep(grooveU * 0.45, grooveU + featherU, colFrac) *
        smoothstep(grooveU * 0.45, grooveU + featherU, 1.0 - colFrac);
      const maskV =
        smoothstep(grooveV * 0.45, grooveV + featherV, rowFrac) *
        smoothstep(grooveV * 0.45, grooveV + featherV, 1.0 - rowFrac);
      const plankMask = maskU * maskV;

      // Slowly bend the grain along each plank without periodic growth rings.
      const bend = valueNoise2D(plank.seedX, rowFrac * 3, 97) - 0.5;
      const grain = valueNoise2D(
        plank.seedX + colFrac * 5 + bend * 0.65,
        plank.seedY + rowFrac * 2,
        113,
      );
      // Limit combined plank and grain variation to 14 RGB levels.
      const tone = plank.tone + (grain - 0.5) * 9;
      const plankR = 216 + tone;
      const plankG = 188 + tone;
      const plankB = 151 + tone;

      const pIdx = py * TEX_SIZE + px;
      const idx = pIdx * 4;
      albedoData[idx] = Math.round(lerp(GROOVE_R, plankR, plankMask));
      albedoData[idx + 1] = Math.round(lerp(GROOVE_G, plankG, plankMask));
      albedoData[idx + 2] = Math.round(lerp(GROOVE_B, plankB, plankMask));
      albedoData[idx + 3] = 255;
    }
  }

  cachedOakTextures = {
    map: createDataTexture(albedoData, THREE.SRGBColorSpace),
  };
  return cachedOakTextures;
}

/**
 * Recomputes planar world-space UVs for horizontal floor slabs (including ExtrudeGeometry
 * stairwell-cutout Overloop slabs) so 1220×180 mm oak planks align seamlessly across every
 * room boundary and doorway threshold on the 1st and 2nd floors.
 */
export function applyWorldUpperOakUVs(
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
      u = (wx - UPPER_OAK_ORIGIN_X) / UPPER_OAK_REPEAT_W_M;
      v = (wz - UPPER_OAK_ORIGIN_Z) / UPPER_OAK_REPEAT_H_M;
    } else if (nx >= 0.5) {
      u = (wz - UPPER_OAK_ORIGIN_Z) / UPPER_OAK_REPEAT_W_M;
      v = wy / UPPER_OAK_REPEAT_H_M;
    } else {
      u = (wx - UPPER_OAK_ORIGIN_X) / UPPER_OAK_REPEAT_W_M;
      v = wy / UPPER_OAK_REPEAT_H_M;
    }

    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
}

/**
 * Scales local BoxGeometry UVs into real-metre plank repeat units (2.16 × 2.44 m)
 * for small local-space interior threshold strips inside rotated exterior door/balcony assemblies.
 */
export function applyScaledLocalUpperOakUVs(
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
      uvAttr.setXY(i, x / UPPER_OAK_REPEAT_W_M, z / UPPER_OAK_REPEAT_H_M);
    } else if (nx >= 0.5) {
      uvAttr.setXY(i, z / UPPER_OAK_REPEAT_W_M, y / UPPER_OAK_REPEAT_H_M);
    } else {
      uvAttr.setXY(i, x / UPPER_OAK_REPEAT_W_M, y / UPPER_OAK_REPEAT_H_M);
    }
  }
  uvAttr.needsUpdate = true;
}

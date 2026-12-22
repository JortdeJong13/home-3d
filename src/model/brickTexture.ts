import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

// Approximate Dutch waalformaat including joints. An even course count
// keeps the half-brick stagger continuous across repeats.
const TEX_SIZE = surfaceTextureSize;
const BRICK_COLS = 16;
const BRICK_ROWS = 48;
const PITCH_X = 0.22;
const PITCH_Y = 0.065;
export const BRICK_TILE_WIDTH_M = BRICK_COLS * PITCH_X;
export const BRICK_TILE_HEIGHT_M = BRICK_ROWS * PITCH_Y;

interface BrickTone {
  r: number;
  g: number;
  b: number;
  weight: number;
}

// Pale straw and honey with a smaller share of clay-coloured faces.
const BRICK_TONES: BrickTone[] = [
  { r: 229, g: 207, b: 170, weight: 18 },
  { r: 222, g: 198, b: 155, weight: 28 },
  { r: 218, g: 190, b: 146, weight: 25 },
  { r: 211, g: 181, b: 143, weight: 15 },
  { r: 206, g: 166, b: 131, weight: 10 },
  { r: 198, g: 154, b: 123, weight: 4 },
];

const TOTAL_WEIGHT = BRICK_TONES.reduce((sum, t) => sum + t.weight, 0);
const MORTAR_R = 186;
const MORTAR_G = 163;
const MORTAR_B = 137;

/** Deterministic integer hash in [0, 1) for seamless brick-grid variation. */
function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function pickBrickTone(col: number, row: number): BrickTone {
  const h = hash2D(col, row, 17) * TOTAL_WEIGHT;
  let acc = 0;
  for (const tone of BRICK_TONES) {
    acc += tone.weight;
    if (h <= acc) return tone;
  }
  return BRICK_TONES[0];
}

// Interpolated clay mottling. Wrap the lattice so even the staggered
// bricks straddling a texture boundary have continuous colour.
function clayNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = (x0 + 1) % cells;
  const y1 = (y0 + 1) % cells;
  const tx = smoothstep(0, 1, x - x0);
  const ty = smoothstep(0, 1, y - y0);
  const a = hash2D(x0, y0, seed) * (1 - tx) + hash2D(x1, y0, seed) * tx;
  const b = hash2D(x0, y1, seed) * (1 - tx) + hash2D(x1, y1, seed) * tx;
  return a + (b - a) * ty;
}

function repeatingMap(data: Uint8Array<ArrayBuffer>, size: number, bump = false): THREE.DataTexture {
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = bump ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}

let accentMap: THREE.DataTexture | undefined;

// A small neutral wash multiplied by the individual red brick vertex colours.
export function getAccentBrickMap(): THREE.DataTexture {
  if (accentMap) return accentMap;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const u = (i % size + 0.5) / size;
    const v = (Math.floor(i / size) + 0.5) / size;
    const wash = 16 * clayNoise(u, v, 12, 51) + 10 * clayNoise(u, v, 36, 27);
    data.fill(Math.round(255 - wash), i * 4, i * 4 + 3);
    data[i * 4 + 3] = 255;
  }
  accentMap = repeatingMap(data, size);
  return accentMap;
}

let cachedTextures: { map: THREE.DataTexture; bumpMap: THREE.DataTexture } | null = null;

/**
 * Generates (and caches) a seamless procedural running-bond brick
 * albedo map + subtle mortar-recess bump map. Uses THREE.DataTexture so it
 * runs identically in both the browser and Node.js verification scripts.
 */
export function getExteriorBrickTextures(): {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  if (cachedTextures) return cachedTextures;

  const albedoData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bumpData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  // 9 mm joints, with a soft transition that stays sampled on mobile.
  const feather = Math.max(0.003, BRICK_TILE_WIDTH_M / TEX_SIZE * 0.75);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = (py + 0.5) / TEX_SIZE;
    const row = Math.floor(v * BRICK_ROWS);
    const dy = (0.5 - Math.abs(v * BRICK_ROWS - row - 0.5)) * PITCH_Y;
    const stagger = (row & 1) * 0.5;

    for (let px = 0; px < TEX_SIZE; px++) {
      const u = (px + 0.5) / TEX_SIZE;
      const x = u * BRICK_COLS + stagger;
      const col = Math.floor(x) % BRICK_COLS;
      const dx = (0.5 - Math.abs(x - Math.floor(x) - 0.5)) * PITCH_X;
      const fine = clayNoise(u, v, 192, 73) - 0.5;
      const edge = Math.min(dx, dy) + fine * 0.002;
      const brickMask = smoothstep(0.0045 - feather, 0.0045 + feather, edge);
      const tone = pickBrickTone(col, row);

      // Broken rust blushes like the gable in Woning.jpg. Vary their
      // strength per brick so patches stop at the mortar joints.
      const cloud = clayNoise(u, v, 64, 18);
      const fired = smoothstep(0.69, 0.95, hash2D(col, row, 91));
      const blush = fired * smoothstep(0.28, 0.85, cloud + fine * 0.42);
      const shade = (cloud - 0.5) * 9 + fine * 10;
      const brR = tone.r + shade - blush * 26;
      const brG = tone.g + shade - blush * 48;
      const brB = tone.b + shade - blush * 37;

      const idx = (py * TEX_SIZE + px) * 4;
      albedoData[idx] = Math.round(MORTAR_R + (brR - MORTAR_R) * brickMask);
      albedoData[idx + 1] = Math.round(MORTAR_G + (brG - MORTAR_G) * brickMask);
      albedoData[idx + 2] = Math.round(MORTAR_B + (brB - MORTAR_B) * brickMask);
      albedoData[idx + 3] = 255;

      // Soft, clean bump: gentle rounded mortar recess with zero harsh noise
      const brickBump = 228 + hash2D(col, row, 53) * 8;
      const mortarBump = 155;
      const bumpVal = Math.round(mortarBump + (brickBump - mortarBump) * brickMask);
      bumpData[idx] = bumpVal;
      bumpData[idx + 1] = bumpVal;
      bumpData[idx + 2] = bumpVal;
      bumpData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    map: repeatingMap(albedoData, TEX_SIZE),
    bumpMap: repeatingMap(bumpData, TEX_SIZE, true),
  };
  return cachedTextures;
}

/**
 * Recomputes planar UVs in world-metre brick tile units so brick courses
 * remain horizontally level and seamlessly aligned across all floors, gables,
 * window reveals, and Berging/extension fascia boxes.
 */
export function applyWorldBrickUVs(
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
    const x = posAttr.getX(i) + worldOffsetX;
    const y = posAttr.getY(i) + worldOffsetY;
    const z = posAttr.getZ(i) + worldOffsetZ;

    const nx = Math.abs(normAttr.getX(i));
    const ny = Math.abs(normAttr.getY(i));
    const nz = Math.abs(normAttr.getZ(i));

    let u: number;
    let v: number;
    if (ny > 0.75) {
      // Top / bottom faces (parapet tops, horizontal sills)
      u = x;
      v = z;
    } else if (nz >= nx) {
      // Main wall face (ExtrudeGeometry front/back or Z-facing BoxGeometry face)
      u = x;
      v = y;
    } else {
      // Side / end-cap / vertical reveal faces
      u = z;
      v = y;
    }

    uvAttr.setXY(i, u / BRICK_TILE_WIDTH_M, v / BRICK_TILE_HEIGHT_M);
  }
  uvAttr.needsUpdate = true;
}

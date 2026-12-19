import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

/**
 * Procedural Light-Brown Oak Click-PVC Plank Floor Texture
 * Modeled after GAMMA "Click PVC Primo lichtbruin eiken" (B369911):
 * - Plank dimensions : 1220 × 180 mm (1.22 m × 0.18 m)
 * - Layout           : Lengthwise front-to-back (Z axis) with natural ≥34 cm staggered end joints
 * - Edge detail      : Subtle 4-sided micro V-groove ("micro V-groef aan alle 4 zijden")
 * - Surface          : Warm natural light-brown oak with calm flowing grain, subtle pores,
 *                      tactile embossed wood relief (normalMap), and soft powdery-matte sheen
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

/** Multi-octave fractional Brownian motion. */
function fbm2D(x: number, y: number, octaves: number, seed: number): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * valueNoise2D(x * frequency, y * frequency, seed + i * 37);
    norm += amplitude;
    frequency *= 2.04;
    amplitude *= 0.5;
  }

  return value / norm;
}

export interface UpperFloorOakTextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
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
 * plank texture set (`map`, `normalMap`, `roughnessMap`) using THREE.DataTexture
 * so it runs identically in both the browser and Node.js.
 */
export function getUpperFloorOakTextures(): UpperFloorOakTextureSet {
  if (cachedOakTextures) return cachedOakTextures;

  const albedoData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const normalData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const roughnessData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const heightField = new Float32Array(TEX_SIZE * TEX_SIZE);

  // Micro V-groove mask extents in plank-local fractions
  const grooveU = GROOVE_HALF_M / UPPER_OAK_PLANK_WIDTH_M;
  const grooveV = GROOVE_HALF_M / UPPER_OAK_PLANK_LENGTH_M;
  const featherU = (0.75 / TEX_SIZE) * UPPER_OAK_COLS;
  const featherV = (0.75 / TEX_SIZE) * UPPER_OAK_ROWS;

  // Precompute per-plank characteristics for all 12 × 2 planks
  interface PlankProfile {
    seedX: number;
    seedY: number;
    brightness: number;
    warmth: number;
    ringFreq: number;
    ringCenterX: number;
    ringPhase: number;
    hasKnot: boolean;
    knotX: number;
    knotY: number;
    knotRx: number;
    knotRy: number;
  }

  const planks: PlankProfile[] = [];
  for (let col = 0; col < UPPER_OAK_COLS; col++) {
    for (let row = 0; row < UPPER_OAK_ROWS; row++) {
      const idx = col * UPPER_OAK_ROWS + row;
      planks[idx] = {
        seedX: hash2D(col, row, 17) * 73.0 + 5.0,
        seedY: hash2D(col, row, 31) * 73.0 + 11.0,
        // Gentle sorted-oak variation between adjacent planks (±3.5% brightness, subtle warmth shift)
        brightness: 0.965 + hash2D(col, row, 53) * 0.07,
        warmth: (hash2D(col, row, 79) - 0.5) * 5.0,
        // Calm flowing growth-ring spacing
        ringFreq: 20.0 + hash2D(col, row, 97) * 12.0,
        ringCenterX: (hash2D(col, row, 113) - 0.5) * 0.22,
        ringPhase: hash2D(col, row, 127) * Math.PI * 2,
        // Calm sorted oak: only ~35% of planks carry a small, soft natural knot
        hasKnot: hash2D(col, row, 149) > 0.65,
        knotX: 0.035 + hash2D(col, row, 163) * (UPPER_OAK_PLANK_WIDTH_M - 0.07),
        knotY: 0.18 + hash2D(col, row, 181) * (UPPER_OAK_PLANK_LENGTH_M - 0.36),
        knotRx: 0.009 + hash2D(col, row, 197) * 0.006,
        knotRy: 0.022 + hash2D(col, row, 211) * 0.014,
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

      // Tight micro-bevel slope mask so normalMap keeps seams crisp and slender
      const bevelU =
        smoothstep(0, grooveU * 1.45 + featherU, colFrac) *
        smoothstep(0, grooveU * 1.45 + featherU, 1.0 - colFrac);
      const bevelV =
        smoothstep(0, grooveV * 1.45 + featherV, rowFrac) *
        smoothstep(0, grooveV * 1.45 + featherV, 1.0 - rowFrac);
      const bevelMask = bevelU * bevelV;

      // Plank-local coordinates in metres
      const lx = colFrac * UPPER_OAK_PLANK_WIDTH_M;
      const ly = rowFrac * UPPER_OAK_PLANK_LENGTH_M;

      // Soft knot deflection & subtle warm-brown shading (if present on this plank)
      let knotShade = 0;
      let knotWarp = 0;
      if (plank.hasKnot) {
        const dx = (lx - plank.knotX) / plank.knotRx;
        const dy = (ly - plank.knotY) / plank.knotRy;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < 9.0) {
          const dist = Math.sqrt(dist2);
          knotWarp = Math.exp(-dist2 * 0.42) * 0.016 * (dx >= 0 ? 1 : -1);
          knotShade = (1.0 - smoothstep(0.35, 1.35, dist)) * 0.09;
        }
      }

      // Organic flowing oak grain & cathedral arches stretched along the plank length (Z)
      const macroFlow = fbm2D(
        (lx + plank.seedX) * 6.5,
        (ly + plank.seedY) * 0.85,
        3,
        251
      );
      const fineFlow = fbm2D(
        (lx + plank.seedX) * 18.0,
        (ly + plank.seedY) * 2.4,
        3,
        307
      );

      const warpedX =
        lx -
        UPPER_OAK_PLANK_WIDTH_M * 0.5 -
        plank.ringCenterX +
        (macroFlow - 0.5) * 0.048 +
        (fineFlow - 0.5) * 0.012 +
        knotWarp;
      const ringCurve = Math.abs(warpedX) + Math.sin(ly * 1.9 + plank.ringPhase) * 0.016;
      const ringWave = 0.5 + 0.5 * Math.sin(ringCurve * plank.ringFreq * Math.PI * 2 + macroFlow * 3.2);
      // Soften the sine crests so wood rings read naturally like matte oak rather than zebra stripes
      const softRing = Math.pow(ringWave, 0.78);

      // Smooth longitudinal oak fibers & whisper-fine pores
      const fiberStreak = fbm2D(
        (lx + plank.seedX) * 34.0,
        (ly + plank.seedY) * 2.8,
        2,
        409
      );
      const oakPore = valueNoise2D(
        (lx + plank.seedX) * 78.0,
        (ly + plank.seedY) * 7.5,
        521
      );
      const poreIndent = smoothstep(0.80, 0.96, oakPore);

      // Gentle length-wise tonal sweep along each plank
      const plankSweep = fbm2D(
        (lx + plank.seedX) * 2.0,
        (ly + plank.seedY) * 0.85,
        2,
        617
      );

      const grainVal = clamp(
        0.5 +
          (softRing - 0.5) * 0.24 +
          (fiberStreak - 0.5) * 0.18 +
          (plankSweep - 0.5) * 0.14 -
          poreIndent * 0.04 -
          knotShade,
        0,
        1
      );

      // Smooth warm light-brown oak ("lichtbruin eiken") calibrated for interior shaded lighting:
      // Deep oak grain #caad89 -> Mid light-brown oak #d8bc97 -> Warm light oak highlight #e4caa6
      let baseR: number;
      let baseG: number;
      let baseB: number;
      if (grainVal < 0.5) {
        const k = grainVal * 2.0;
        baseR = lerp(202, 216, k);
        baseG = lerp(173, 188, k);
        baseB = lerp(137, 151, k);
      } else {
        const k = (grainVal - 0.5) * 2.0;
        baseR = lerp(216, 228, k);
        baseG = lerp(188, 202, k);
        baseB = lerp(151, 166, k);
      }

      const plankR = clamp(baseR * plank.brightness + plank.warmth, 0, 255);
      const plankG = clamp(baseG * plank.brightness + plank.warmth * 0.35, 0, 255);
      const plankB = clamp(baseB * plank.brightness - plank.warmth * 0.55, 0, 255);

      const pIdx = py * TEX_SIZE + px;
      const idx = pIdx * 4;
      albedoData[idx] = Math.round(lerp(GROOVE_R, plankR, plankMask));
      albedoData[idx + 1] = Math.round(lerp(GROOVE_G, plankG, plankMask));
      albedoData[idx + 2] = Math.round(lerp(GROOVE_B, plankB, plankMask));
      albedoData[idx + 3] = 255;

      // Very smooth, subtle embossed wood relief + slender 4-sided micro V-groove
      const plankHeight = clamp(
        0.74 +
          (softRing - 0.5) * 0.04 +
          (fiberStreak - 0.5) * 0.05 -
          poreIndent * 0.04 -
          knotShade * 0.05,
        0.55,
        0.92
      );
      const groovedHeight = lerp(0.42, plankHeight, 0.40 * plankMask + 0.60 * bevelMask);
      heightField[pIdx] = groovedHeight;

      // Uniform soft powdery-matte PVC finish (roughness ~0.85..0.91)
      const plankRough = lerp(232, 218, clamp(plankHeight, 0, 1));
      const grooveRough = 238;
      const roughVal = Math.round(clamp(lerp(grooveRough, plankRough, plankMask), 0, 255));
      roughnessData[idx] = roughVal;
      roughnessData[idx + 1] = roughVal;
      roughnessData[idx + 2] = roughVal;
      roughnessData[idx + 3] = 255;
    }
  }

  // Convert periodic heightField into a gentle tangent-space normalMap
  const normalStrength = 0.85;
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

  cachedOakTextures = {
    map: createDataTexture(albedoData, THREE.SRGBColorSpace),
    normalMap: createDataTexture(normalData, THREE.NoColorSpace),
    roughnessMap: createDataTexture(roughnessData, THREE.NoColorSpace),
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

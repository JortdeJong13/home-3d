import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

// Matte sand limestone from the reference photos, straight lay along Z.
export const GROUND_TILE_WIDTH_M = 0.60;
export const GROUND_TILE_LENGTH_M = 1.20;
export const GROUND_TILE_COLS = 6;
export const GROUND_TILE_ROWS = 3;
export const GROUND_TILE_REPEAT_W_M = GROUND_TILE_WIDTH_M * GROUND_TILE_COLS;
export const GROUND_TILE_REPEAT_H_M = GROUND_TILE_LENGTH_M * GROUND_TILE_ROWS;

// Centre the grid in the 5.17 × 12.06 m interior: 485 mm side cuts,
// 630 mm at both ends. Keep the same world origin through every doorway.
export const GROUND_TILE_ORIGIN_X = 0.40 + 0.485;
export const GROUND_TILE_ORIGIN_Z = -0.40 - 0.630;

// Whole texels per tile at both resolutions.
// Finer pores need about 2.3 mm per texel at desktop viewing distance.
// Keep the mobile maps within the original texture budget.
const targetSize = surfaceTextureSize >= 1024 ? 1536 : surfaceTextureSize;
const TEX_SIZE = Math.ceil(targetSize / GROUND_TILE_COLS) * GROUND_TILE_COLS;
const TEXEL_M = GROUND_TILE_REPEAT_W_M / TEX_SIZE;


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

      const rowFloat = vNorm * GROUND_TILE_ROWS;
      const row = Math.floor(rowFloat);
      const rowFrac = rowFloat - row;

      // Mineral bedding bends the finer texture, so the relief and colour
      // follow the same stone features from room distance down to close-up.
      const x = colFrac * GROUND_TILE_WIDTH_M + hash2D(col, row, 13) * 47;
      const z = rowFrac * GROUND_TILE_LENGTH_M + hash2D(col, row, 29) * 47;
      const tone = hash2D(col, row, 41) - 0.5;
      const wash = fbm2D(x * 4, z * 3, 3, 101) - 0.5;
      const bed = fbm2D(x * 16 + wash, z * 13 - wash, 4, 109) - 0.5;
      const grain = fbm2D(x * 74 + bed, z * 83 - bed, 2, 113) - 0.5;
      const grit = hash2D(px, py, 197) - 0.5;
      const hollow = smoothstep(0.12, 0.36, -bed - grain * 0.5);
      const pit = smoothstep(0.26, 0.48, -grain - grit * 0.32);

      // Keep variation on the warm, shaded side of the base colour.
      // Highlights come from light grazing the relief.
      const shade = Math.min(0, wash * 14 + bed * 8 + grain * 8 + grit * 10);
      const tint = tone * 5 + shade - hollow * 2 - pit * 10;
      const pIdx = py * TEX_SIZE + px;
      const idx = pIdx * 4;
      // Stone runs right up to the adjoining tile. Only the geometry
      // casts a line at the contact, never a painted strip of grout.
      albedoData[idx] = Math.round(219 + tint);
      albedoData[idx + 1] = Math.round(201 + tint);
      albedoData[idx + 2] = Math.round(181 + tint);
      albedoData[idx + 3] = 255;

      // Broad, worn mineral layers with gently rolled shoulders. The grain
      // is finer on the high areas and more pronounced in the low ones.
      const layer = fbm2D((x + z * 0.32) * 9 + wash, (z - x * 0.32) * 5 + bed * 0.4, 3, 83);
      const shelf = smoothstep(0.26, 0.73, layer + bed * 0.18);
      const fine = grain * 0.00094 + grit * 0.00043;
      heightField[pIdx] = (shelf - 0.5) * 0.0015 + bed * 0.0011
        + fine * (1.18 - shelf * 0.52) - pit * 0.00018;
      // Irregular fracture facets smaller than the spacing of the mesh.
      const edgeX = Math.min(colFrac, 1 - colFrac) * GROUND_TILE_WIDTH_M;
      const edgeZ = Math.min(rowFrac, 1 - rowFrac) * GROUND_TILE_LENGTH_M;
      const rim = Math.min(edgeX, edgeZ);
      if (rim < CHIP_LIMIT_M) {
        const along = edgeX < edgeZ ? z : x;
        const fracture = valueNoise2D(along * 68, 0, 359) + grain * 0.3;
        const depth = smoothstep(0.54, 0.89, fracture) * 0.00125;
        heightField[pIdx] -= depth * (1 - smoothstep(BEVEL_M, CHIP_LIMIT_M, rim));
      }
      const roughVal = Math.round(230 - bed * 18 + hollow * 10 + pit * 6);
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

// Two bevels meet at one shared low point. Sample the broader undulations
// on a world grid so a tile crossing two room meshes keeps its profile.
export const GROUND_TILE_RELIEF_M = 0.005;
const BEVEL_M = 0.0019;
const CHIP_LIMIT_M = 0.006;
function tileAxis(start: number, span: number, origin: number, pitch: number) {
  const end = start + span;
  const samples = [start];
  const divisions = Math.round(pitch / (surfaceTextureSize >= 1024 ? 0.0375 : 0.06));
  for (let i = Math.floor((start - origin) / pitch); origin + i * pitch < end; i++) {
    const edge = origin + i * pitch;
    const points = [edge, edge + BEVEL_M, edge + CHIP_LIMIT_M];
    for (let j = 1; j < divisions; j++) points.push(edge + pitch * j / divisions);
    points.push(edge + pitch - CHIP_LIMIT_M, edge + pitch - BEVEL_M);
    for (const point of points) {
      if (point > start + 1e-6 && point < end - 1e-6) samples.push(point);
    }
  }
  samples.push(end);
  return samples;
}

function edgeDistance(value: number, origin: number, pitch: number) {
  const offset = value - origin;
  return Math.abs(offset - Math.round(offset / pitch) * pitch);
}

// Two oblique, gently bent layers create long slopes and rounded crests.
// Use world coordinates so cuts through the same tile share a profile.
function tileFaceDrop(x: number, z: number) {
  const edge = Math.min(edgeDistance(x, GROUND_TILE_ORIGIN_X, GROUND_TILE_WIDTH_M),
    edgeDistance(z, GROUND_TILE_ORIGIN_Z, GROUND_TILE_LENGTH_M));
  const bend = valueNoise2D(x * 3, z * 3, 53) - 0.5;
  const u = x + 0.38 * z + 0.085 * bend;
  const v = z - 0.38 * x - 0.06 * bend;
  const broad = valueNoise2D(u * 3.6, v * 2.8, 89);
  const fold = valueNoise2D(v * 5.2, u * 3.8, 173);
  const profile = smoothstep(0.24, 0.78, broad * 0.62 + fold * 0.38);
  return GROUND_TILE_RELIEF_M * profile * smoothstep(CHIP_LIMIT_M, 0.115, edge);
}

export function groundTileGeometry(width: number, height: number, depth: number, cx: number, cz: number) {
  const xs = tileAxis(cx - width / 2, width, GROUND_TILE_ORIGIN_X, GROUND_TILE_WIDTH_M);
  const zs = tileAxis(cz - depth / 2, depth, GROUND_TILE_ORIGIN_Z, GROUND_TILE_LENGTH_M);
  const box = new THREE.BoxGeometry(width, height, depth, xs.length - 1, 1, zs.length - 1);
  const pos = box.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = xs[Math.round((pos.getX(i) / width + 0.5) * (xs.length - 1))];
    const z = zs[Math.round((pos.getZ(i) / depth + 0.5) * (zs.length - 1))];
    const edge = Math.min(edgeDistance(x, GROUND_TILE_ORIGIN_X, GROUND_TILE_WIDTH_M),
      edgeDistance(z, GROUND_TILE_ORIGIN_Z, GROUND_TILE_LENGTH_M));
    let drop = edge <= CHIP_LIMIT_M ? 0 : tileFaceDrop(x, z);
    if (edge <= CHIP_LIMIT_M + 1e-8) {
      // Neighbouring lips sit at slightly different levels. Both descend
      // to the same contact line, leaving no gap or strip of mortar.
      const col = Math.floor((x - GROUND_TILE_ORIGIN_X) / GROUND_TILE_WIDTH_M);
      const row = Math.floor((z - GROUND_TILE_ORIGIN_Z) / GROUND_TILE_LENGTH_M);
      const lip = hash2D(col, row, 317) * 0.00065;
      const seam = 0.00165 + 0.0004 * valueNoise2D(x * 13, z * 13, 331);
      // Occasional missing flakes extend the bevel onto one face only.
      const flake = hash2D(Math.round(x * 1000), Math.round(z * 1000), 347);
      const chip = 0.00095 * smoothstep(0.82, 0.99, flake);
      const shoulder = lip + chip * (1 - smoothstep(BEVEL_M, CHIP_LIMIT_M, edge));
      drop += lerp(seam, shoulder, Math.min(1, edge / BEVEL_M));
    }
    pos.setXYZ(i, x - cx, pos.getY(i) > 0 ? height / 2 - drop : -height / 2, z - cz);
  }
  // Project the whole top before steep bevels can be mistaken for side faces.
  applyWorldFloorTileUVs(box, cx, 0, cz);
  const geometry = box.toNonIndexed();
  geometry.computeVertexNormals();
  // Sample the continuous profile across room cuts. Emphasise only the
  // broad slopes under diffuse light, keeping the chipped rims faceted.
  const normals = geometry.getAttribute('normal');
  const positions = geometry.getAttribute('position');
  const step = 0.012;
  const gain = 3.5 / (2 * step);
  const n = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    if (normals.getY(i) <= 0) continue;
    const x = cx + positions.getX(i);
    const z = cz + positions.getZ(i);
    if (edgeDistance(x, GROUND_TILE_ORIGIN_X, GROUND_TILE_WIDTH_M) < CHIP_LIMIT_M + 1e-6 ||
        edgeDistance(z, GROUND_TILE_ORIGIN_Z, GROUND_TILE_LENGTH_M) < CHIP_LIMIT_M + 1e-6) continue;
    const dx = tileFaceDrop(x + step, z) - tileFaceDrop(x - step, z);
    const dz = tileFaceDrop(x, z + step) - tileFaceDrop(x, z - step);
    n.set(dx * gain, 1, dz * gain).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  return geometry;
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

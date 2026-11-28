import * as THREE from 'three';

/**
 * Procedural Floor Tile Texture: T11b Terra Maestricht 300 × 300 mm Mat Lichtbeige (266v)
 * (and matching 150 × 150 mm shower floor variant per Technische omschrijving §16.1)
 *
 * Visually calibrated to the showroom sample photo ("MAT LICHTBEIGE 300x300"):
 * - Warm sandy greige porcelain stoneware base (~#cec2af)
 * - Fine organic Mosa Terra Maestricht mineral speckling (subtle light quartz & dark stone grains)
 * - Straight grid layout ("recht geplaatst") with crisp ~2.2 mm medium-grey grout ("grijs gevoegd")
 *
 * Periodic world repeat:
 * - Standard 30×30 cm tiles: 2 × 2 tiles = 0.60 × 0.60 m
 * - Shower   15×15 cm tiles: 4 × 4 tiles = 0.60 × 0.60 m
 */
export const BATH_FLOOR_REPEAT_M = 0.60;

const TEX_SIZE = 512;
const JOINT_HALF_M = 0.0011; // Crisp ~2.2 mm grey grout line

// Warm medium-grey floor grout ("grijs gevoegd") calibrated for interior shaded lighting
const GROUT_R = 174;
const GROUT_G = 162;
const GROUT_B = 146;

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
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export interface BathroomFloorTileTextureSet {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

let cached300Textures: BathroomFloorTileTextureSet | null = null;
let cached150Textures: BathroomFloorTileTextureSet | null = null;

function createTileDataTexture(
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

function buildTerraMaestrichtTextures(tileSizeM: number): BathroomFloorTileTextureSet {
  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bump = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let py = 0; py < TEX_SIZE; py++) {
    const vM = (py / TEX_SIZE) * BATH_FLOOR_REPEAT_M;
    const row = Math.floor(vM / tileSizeM);
    const localV = vM - row * tileSizeM;
    const distEdgeV = Math.min(localV, tileSizeM - localV);

    for (let px = 0; px < TEX_SIZE; px++) {
      const uM = (px / TEX_SIZE) * BATH_FLOOR_REPEAT_M;
      const col = Math.floor(uM / tileSizeM);
      const localU = uM - col * tileSizeM;
      const distEdgeU = Math.min(localU, tileSizeM - localU);

      const distEdge = Math.min(distEdgeU, distEdgeV);
      const tileMask = smoothstep(JOINT_HALF_M * 0.75, JOINT_HALF_M * 1.45, distEdge);

      // Subtle per-tile stoneware tonal shift (±1.6%)
      const tileTone = 0.984 + hash2D(col, row, 23) * 0.032;

      // Soft cloudy mineral variation across each tile face
      const cloud = (valueNoise2D(px * 0.045 + col * 11, py * 0.045 + row * 17, 41) - 0.5) * 9.0;

      // Fine Terra Maestricht speckled stoneware grain (light quartz + warm dark mineral flecks)
      const speckRaw = hash2D(px, py, 73);
      let speck = (hash2D(px, py, 109) - 0.5) * 10.5;
      if (speckRaw > 0.86) {
        speck += 13.0; // Fine light quartz fleck
      } else if (speckRaw < 0.13) {
        speck -= 15.0; // Fine warm darker mineral grain
      }

      // Base Mat Lichtbeige warm sandy-beige calibrated for shaded interior lighting (#ecd6b8 -> 236, 214, 184)
      // Renders at ~rgb(194, 182, 160) under bathroom hemisphere + shadow lighting, matching the real showroom tile
      const faceR = Math.min(255, Math.max(0, Math.round(236 * tileTone + cloud + speck)));
      const faceG = Math.min(255, Math.max(0, Math.round(214 * tileTone + cloud * 0.94 + speck * 0.92)));
      const faceB = Math.min(255, Math.max(0, Math.round(184 * tileTone + cloud * 0.86 + speck * 0.84)));

      const r = Math.round(GROUT_R + (faceR - GROUT_R) * tileMask);
      const g = Math.round(GROUT_G + (faceG - GROUT_G) * tileMask);
      const b = Math.round(GROUT_B + (faceB - GROUT_B) * tileMask);

      const grainBump = (hash2D(px, py, 151) - 0.5) * 14;
      const bumpVal = Math.min(255, Math.max(0, Math.round(115 + (135 + grainBump) * tileMask)));

      const idx = (py * TEX_SIZE + px) * 4;
      albedo[idx] = r;
      albedo[idx + 1] = g;
      albedo[idx + 2] = b;
      albedo[idx + 3] = 255;

      bump[idx] = bumpVal;
      bump[idx + 1] = bumpVal;
      bump[idx + 2] = bumpVal;
      bump[idx + 3] = 255;
    }
  }

  return {
    map: createTileDataTexture(albedo, THREE.SRGBColorSpace),
    bumpMap: createTileDataTexture(bump, THREE.NoColorSpace),
  };
}

/** 30 × 30 cm Terra Maestricht Mat Lichtbeige floor tiles (Badkamer & Toiletruimte). */
export function getBathroomFloorTileTextures(): BathroomFloorTileTextureSet {
  if (!cached300Textures) {
    cached300Textures = buildTerraMaestrichtTextures(0.30);
  }
  return cached300Textures;
}

/** 15 × 15 cm Terra Maestricht Mat Lichtbeige shower floor tiles (Douchehoek op afschot). */
export function getShowerFloorTileTextures(): BathroomFloorTileTextureSet {
  if (!cached150Textures) {
    cached150Textures = buildTerraMaestrichtTextures(0.15);
  }
  return cached150Textures;
}

/**
 * Applies exact real-world 30 × 30 cm (or 15 × 15 cm via matching 0.60 m repeat) floor tile UVs
 * to a horizontal floor BoxGeometry based on world (X, Z) coordinates.
 */
export function applyWorldBathroomFloorTileUVs(
  geo: THREE.BufferGeometry,
  centerX: number,
  centerZ: number,
  originX = 0.414,
  originZ = -7.286
): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  if (!pos || !uv) return;

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + centerX;
    const wz = pos.getZ(i) + centerZ;
    uv.setXY(i, (wx - originX) / BATH_FLOOR_REPEAT_M, (wz - originZ) / BATH_FLOOR_REPEAT_M);
  }
  uv.needsUpdate = true;
}

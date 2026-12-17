import * as THREE from 'three';

const TEX_SIZE = 256;
const CLOUD_CELLS = 8;
const GRAIN_CELLS = 32;

export interface DrivewayPaverTextureSet {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

let cachedTextures: DrivewayPaverTextureSet | null = null;

/** Deterministic wrapped hash in [0, 1), for seamless procedural noise. */
function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x: number, y: number, cells: number, seed: number): number {
  const px = x * cells;
  const py = y * cells;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const wrap = (v: number) => ((v % cells) + cells) % cells;
  const a = hash2D(wrap(ix), wrap(iy), seed);
  const b = hash2D(wrap(ix + 1), wrap(iy), seed);
  const c = hash2D(wrap(ix), wrap(iy + 1), seed);
  const d = hash2D(wrap(ix + 1), wrap(iy + 1), seed);
  const top = a + (b - a) * ux;
  const bottom = c + (d - c) * ux;
  return top + (bottom - top) * uy;
}

function makeTexture(data: Uint8Array<ArrayBuffer>, colorSpace: THREE.ColorSpace): THREE.DataTexture {
  const texture = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Very low-contrast, seamless mineral grain for the large concrete driveway
 * pavers. The albedo is neutral greyscale so the material palette keeps control
 * of the visible color in day, night, and seasonal modes.
 */
export function getDrivewayPaverTextures(): DrivewayPaverTextureSet {
  if (cachedTextures) return cachedTextures;

  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bump = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = (x + 0.5) / TEX_SIZE;
      const v = (y + 0.5) / TEX_SIZE;
      const cloud = smoothNoise(u, v, CLOUD_CELLS, 11) - 0.5;
      const grain = smoothNoise(u, v, GRAIN_CELLS, 23) - 0.5;
      const micro = hash2D(x, y, 37) - 0.5;

      // About 2% total albedo variation, keeping the existing paver color intact.
      const shade = Math.max(249, Math.min(255, Math.round(252 + cloud * 3.2 + grain * 1.8 + micro * 1.2)));
      // Near-flat surface relief, just enough for soft grazing-light detail.
      const relief = Math.max(249, Math.min(255, Math.round(252 + cloud * 3.0 + grain * 2.2 + micro * 1.4)));
      const i = (y * TEX_SIZE + x) * 4;
      albedo[i] = shade;
      albedo[i + 1] = shade;
      albedo[i + 2] = shade;
      albedo[i + 3] = 255;
      bump[i] = relief;
      bump[i + 1] = relief;
      bump[i + 2] = relief;
      bump[i + 3] = 255;
    }
  }

  cachedTextures = {
    map: makeTexture(albedo, THREE.SRGBColorSpace),
    bumpMap: makeTexture(bump, THREE.NoColorSpace),
  };
  return cachedTextures;
}

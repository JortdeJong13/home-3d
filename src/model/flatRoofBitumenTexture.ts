import * as THREE from 'three';

const TEX_SIZE = 512;

export interface FlatRoofBitumenTextureSet {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

let cachedTextures: FlatRoofBitumenTextureSet | null = null;

function hash2D(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth periodic value noise, so the membrane texture repeats without visible seams. */
function periodicNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (value: number) => ((value % cells) + cells) % cells;
  const x0 = wrap(ix);
  const x1 = wrap(ix + 1);
  const y0 = wrap(iy);
  const y1 = wrap(iy + 1);
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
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
 * Subtle charcoal mineral-granule texture for the bitumen membrane on the flat
 * roofs. Neutral greyscale keeps the day/night palette in control of its color.
 */
export function getFlatRoofBitumenTextures(): FlatRoofBitumenTextureSet {
  if (cachedTextures) return cachedTextures;

  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bump = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = (x + 0.5) / TEX_SIZE;
      const v = (y + 0.5) / TEX_SIZE;
      const cloud = periodicNoise(u, v, 6, 13) - 0.5;
      const mineral = periodicNoise(u, v, 28, 29) - 0.5;
      const granule = periodicNoise(u, v, 128, 47) - 0.5;

      // Charcoal-on-charcoal variation, kept quiet enough to read as one black roof.
      const tone = Math.max(237, Math.min(255, Math.round(248 + cloud * 10 + mineral * 8 + granule * 4)));
      // Fine mineral grain gives the matte membrane a little surface relief.
      const relief = Math.max(214, Math.min(255, Math.round(244 + cloud * 6 + mineral * 16 + granule * 30)));
      const i = (y * TEX_SIZE + x) * 4;
      albedo[i] = tone;
      albedo[i + 1] = tone;
      albedo[i + 2] = tone;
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

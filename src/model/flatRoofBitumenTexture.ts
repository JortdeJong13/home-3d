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
  // The texel centres are in [0, 1), so only the next cell can wrap.
  const x0 = ix, y0 = iy;
  const x1 = ix + 1 === cells ? 0 : ix + 1;
  const y1 = iy + 1 === cells ? 0 : iy + 1;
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

let cachedGravel: { map: THREE.DataTexture; bumpMap: THREE.DataTexture } | undefined;

/** One square metre of rounded ballast. The 16–32 mm grading and warm mix are illustrative. */
export function getRoofGravelTextures() {
  if (cachedGravel) return cachedGravel;
  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const relief = new Uint8Array(albedo.length);
  const tones = [
    [182, 180, 174], [195, 191, 181], [169, 169, 165],
    [202, 189, 169], [183, 166, 146], [159, 141, 125],
  ];
  for (let i = 0; i < albedo.length; i += 4) {
    albedo[i] = 126;
    albedo[i + 1] = 118;
    albedo[i + 2] = 108;
    albedo[i + 3] = 255;
    relief[i + 3] = 255;
  }

  // Overlapping ellipsoids share a height buffer so each exposed pebble has a rounded crown.
  const cells = 56;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const random = (seed: number) => hash2D(col, row, seed);
      const cx = (col + (row % 2) * 0.5 + random(1) * 0.85) * TEX_SIZE / cells;
      const cy = (row + random(2) * 0.85) * TEX_SIZE / cells;
      const rx = (0.008 + random(3) * 0.008) * TEX_SIZE;
      const ry = rx * (0.65 + random(4) * 0.35);
      const angle = random(5) * Math.PI;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const tone = tones[Math.floor(random(6) * tones.length)];
      const peak = 150 + 100 * random(7);
      for (let y = Math.floor(cy - rx); y <= cy + rx; y++) {
        for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
          const u = ((x - cx) * cos + (y - cy) * sin) / rx;
          const v = ((y - cy) * cos - (x - cx) * sin) / ry;
          const r2 = u * u + v * v;
          if (r2 >= 1) continue;
          const i = 4 * (((y + TEX_SIZE) % TEX_SIZE) * TEX_SIZE + (x + TEX_SIZE) % TEX_SIZE);
          const crown = Math.sqrt(1 - r2);
          const height = Math.round(peak * crown);
          if (height <= relief[i]) continue;
          for (let c = 0; c < 3; c++) {
            relief[i + c] = height;
            albedo[i + c] = Math.round(tone[c] * (0.79 + 0.21 * crown));
          }
        }
      }
    }
  }
  cachedGravel = {
    map: makeTexture(albedo, THREE.SRGBColorSpace),
    bumpMap: makeTexture(relief, THREE.NoColorSpace),
  };
  return cachedGravel;
}

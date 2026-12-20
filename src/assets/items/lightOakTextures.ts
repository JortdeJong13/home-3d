import * as THREE from 'three';

const TEX_SIZE = 256;

function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function periodicNoise2D(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = ((ix % px) + px) % px;
  const x1 = (x0 + 1) % px;
  const y0 = ((iy % py) + py) % py;
  const y1 = (y0 + 1) % py;

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

interface LightOakTextureSet {
  oakHorizMap: THREE.DataTexture;
  oakVertMap: THREE.DataTexture;
}

let cachedTextures: LightOakTextureSet | null = null;

function createOakDataTexture(
  data: Uint8Array<ArrayBuffer>,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates silky-smooth, ultra-low-contrast warm light-oak DataTextures matching
 * the Calicosy MALAGA light wood finish and the project's soft powdery matte diorama style
 * (tight ~11–14 RGB tonal spread, broad low-frequency grain waves, zero knots/pores/bump maps).
 */
export function getLightOakTextures(): LightOakTextureSet {
  if (cachedTextures) return cachedTextures;

  // 1. Horizontal light oak grain (runs along U / X for top lid, bottom plate, and shelf)
  const horizData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 2, v * 4, 2, 4, 41);
      const fineFlow = periodicNoise2D(u * 3, v * 10, 3, 10, 79);
      const grainWave = Math.sin((v * 4.5 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.58 + fineFlow * 0.42;

      // Warm pale light oak (#e0c8a5 -> #d5bb97, 11–14 RGB total spread)
      const idx = (py * TEX_SIZE + px) * 4;
      horizData[idx] = Math.round(lerp(224, 213, t));
      horizData[idx + 1] = Math.round(lerp(200, 187, t));
      horizData[idx + 2] = Math.round(lerp(165, 151, t));
      horizData[idx + 3] = 255;
    }
  }

  // 2. Vertical light oak grain (runs along V / Y for doors, vertical slats, and inner walls)
  const vertData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 4, v * 2, 4, 2, 113);
      const fineFlow = periodicNoise2D(u * 10, v * 3, 10, 3, 157);
      const grainWave = Math.sin((u * 4.5 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.58 + fineFlow * 0.42;

      const idx = (py * TEX_SIZE + px) * 4;
      vertData[idx] = Math.round(lerp(224, 213, t));
      vertData[idx + 1] = Math.round(lerp(200, 187, t));
      vertData[idx + 2] = Math.round(lerp(165, 151, t));
      vertData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    oakHorizMap: createOakDataTexture(horizData, 1, 1),
    oakVertMap: createOakDataTexture(vertData, 1, 1),
  };
  return cachedTextures;
}

// Broad, uneven growth rings for the natural oak sideboard. Both maps follow
// the same curved grain so the finish changes subtly in grazing light.
export function createNaturalOakFinish() {
  const colour = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const finish = new Uint8Array(colour.length);
  const tau = 2 * Math.PI;
  for (let y = 0; y < TEX_SIZE; y++) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x++) {
      const u = x / TEX_SIZE;
      const drift = periodicNoise2D(u * 3, v * 5, 3, 5, 83) - 0.5;
      const bend = Math.sin(tau * (u + 0.19 * Math.sin(tau * v)));
      const flow = v + 0.051 * drift + 0.022 * bend * Math.cos(tau * 2 * v);
      const wash = periodicNoise2D(u * 3, flow * 12, 3, 12, 51) - 0.5;
      const ring = Math.cos(tau * (13 * flow + 0.33 * wash));
      const tone = Math.max(-7, Math.min(7, 10 * wash + 3 * ring - 1.5 * (2 * ring * ring - 1)));
      const k = (y * TEX_SIZE + x) * 4;
      const shade = Math.round(tone);
      colour.set([161 + shade, 139 + shade, 110 + shade, 255], k);
      finish[k + 1] = Math.round(228 - tone * 1.6); // Three.js reads roughness from green.
      finish[k + 3] = 255;
    }
  }
  const roughnessMap = createOakDataTexture(finish);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  return { map: createOakDataTexture(colour), roughnessMap };
}

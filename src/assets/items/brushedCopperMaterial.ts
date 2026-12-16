import * as THREE from 'three';

/**
 * Shared PVD Brushed Warm Bronze ("Geborsteld Brons / Koper") Material System
 *
 * Calibrated directly to the user's Fortifura Calvi brushed warm-bronze faucet
 * reference photo so all bathroom metallic hardware — Fortifura Calvi Slim 32 cm
 * vanity faucets & Always Open drains, Fortifura Calvi shower set (SW970036 +
 * SW1239442), Saqu Modulo walk-in glass profiles & stabilizer bar (MDW120HGBK),
 * and Saqu Nemo towel hook — renders as one cohesive, silky PVD brushed bronze
 * finish (warm golden-brown / champagne highlights & deep espresso-bronze
 * reflection bands, without a reddish terracotta-copper cast).
 *
 * Because the diorama scene intentionally omits a global dark cubemap, these
 * metallic materials attach a dedicated procedural warm-neutral studio
 * equirectangular `envMap` (auto-prefiltered via Three.js WebGLCubeUVMaps) so
 * curved cylinders and machined profiles exhibit smooth longitudinal satin
 * bronze highlights and dark metallic contrast bands from every camera orbit
 * angle without affecting non-metallic diorama surfaces.
 */

const TEX_SIZE = 256;
const ENV_WIDTH = 128;
const ENV_HEIGHT = 64;

function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function periodicDist(a: number, b: number): number {
  let d = a - b;
  if (d > 0.5) d -= 1.0;
  if (d < -0.5) d += 1.0;
  return d;
}

interface BrushedCopperTextureSet {
  map: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
  envMap: THREE.DataTexture;
}

let cachedTextures: BrushedCopperTextureSet | null = null;

function createBrushedBronzeStudioEnvMap(): THREE.DataTexture {
  const data = new Uint8Array(ENV_WIDTH * ENV_HEIGHT * 4);

  // Three asymmetrical studio softbox strips & adjacent negative-fill reflection
  // bands around 360° azimuth so vertical/horizontal bronze cylinders display
  // broad champagne highlights next to deep espresso-bronze contrast stripes
  // from every orbit angle.
  const softboxes: ReadonlyArray<{ u: number; sigma: number; boost: number }> = [
    { u: 0.14, sigma: 0.074, boost: 0.38 },
    { u: 0.49, sigma: 0.070, boost: 0.35 },
    { u: 0.81, sigma: 0.076, boost: 0.37 },
  ];
  const darkBands: ReadonlyArray<{ u: number; sigma: number; dip: number }> = [
    { u: 0.30, sigma: 0.044, dip: 0.54 },
    { u: 0.65, sigma: 0.046, dip: 0.52 },
    { u: 0.96, sigma: 0.042, dip: 0.50 },
  ];

  for (let py = 0; py < ENV_HEIGHT; py++) {
    // DataTexture flipY = false: py=0 is bottom (-Y floor), py=ENV_HEIGHT-1 is top (+Y ceiling)
    const v = (py + 0.5) / ENV_HEIGHT;
    const elev = (v - 0.5) * Math.PI; // -pi/2 (floor) .. +pi/2 (ceiling)
    const horizonEnv = Math.pow(Math.max(0, Math.cos(elev)), 0.72);

    // Smooth vertical studio room gradient: grounded warm floor -> mid studio wall -> bright overhead softbox
    const baseVertical =
      0.42 + 0.24 * Math.min(1, v * 1.8) + 0.24 * Math.pow(Math.max(0, (v - 0.42) / 0.58), 1.35);

    for (let px = 0; px < ENV_WIDTH; px++) {
      const u = (px + 0.5) / ENV_WIDTH;

      let azimDelta = 0;
      for (const sb of softboxes) {
        const d = periodicDist(u, sb.u) / sb.sigma;
        azimDelta += sb.boost * Math.exp(-0.5 * d * d);
      }
      for (const db of darkBands) {
        const d = periodicDist(u, db.u) / db.sigma;
        azimDelta -= db.dip * Math.exp(-0.5 * d * d);
      }

      const lum = Math.min(1.0, Math.max(0.11, baseVertical + azimDelta * horizonEnv));

      // Clean neutral studio light so reflections preserve true warm bronze without adding a gold/yellow cast
      const r = Math.min(255, Math.max(0, Math.round(lum * 255)));
      const g = Math.min(255, Math.max(0, Math.round(lum * 253)));
      const b = Math.min(255, Math.max(0, Math.round(lum * 251)));

      const idx = (py * ENV_WIDTH + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const envTex = new THREE.DataTexture(data, ENV_WIDTH, ENV_HEIGHT, THREE.RGBAFormat);
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  envTex.colorSpace = THREE.SRGBColorSpace;
  envTex.wrapS = THREE.RepeatWrapping;
  envTex.wrapT = THREE.ClampToEdgeWrapping;
  envTex.minFilter = THREE.LinearFilter;
  envTex.magFilter = THREE.LinearFilter;
  envTex.generateMipmaps = false;
  envTex.needsUpdate = true;
  return envTex;
}

function getBrushedCopperTextures(): BrushedCopperTextureSet {
  if (cachedTextures) return cachedTextures;

  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const rough = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bump = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let py = 0; py < TEX_SIZE; py++) {
    // Ultra-fine silky horizontal/circumferential lathe-brushed hairline streaks along U
    const rowStreak = (hash2D(0, py, 31) - 0.5) * 9.5;
    const rowFine = (hash2D(1, py, 59) - 0.5) * 4.5;
    const rowBand = Math.sin((py / TEX_SIZE) * Math.PI * 18) * 2.4;
    const roughRow = (hash2D(2, py, 89) - 0.5) * 22;

    for (let px = 0; px < TEX_SIZE; px++) {
      const along = (hash2D(px >> 4, py, 67) - 0.5) * 4.2;
      const micro = (hash2D(px, py, 113) - 0.5) * 1.8;
      const delta = rowStreak + rowFine + rowBand + along + micro;

      // Subtle neutral tintable grain (~242 ± 9) so material.color + studio envMap drive exact warm bronze
      const v = Math.min(255, Math.max(226, Math.round(242 + delta)));
      // Smooth brushed satin roughness variation (0.78..1.00 -> 199..255) for creamy PVD specular roll-off
      const rVal = Math.min(
        255,
        Math.max(198, Math.round(228 + roughRow - delta * 1.35))
      );
      const bVal = Math.min(255, Math.max(0, Math.round(128 + delta * 2.6)));

      const idx = (py * TEX_SIZE + px) * 4;
      albedo[idx] = v;
      albedo[idx + 1] = v;
      albedo[idx + 2] = v;
      albedo[idx + 3] = 255;

      rough[idx] = rVal;
      rough[idx + 1] = rVal;
      rough[idx + 2] = rVal;
      rough[idx + 3] = 255;

      bump[idx] = bVal;
      bump[idx + 1] = bVal;
      bump[idx + 2] = bVal;
      bump[idx + 3] = 255;
    }
  }

  const makeTex = (data: Uint8Array<ArrayBuffer>, colorSpace: THREE.ColorSpace) => {
    const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
    tex.colorSpace = colorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  cachedTextures = {
    map: makeTex(albedo, THREE.SRGBColorSpace),
    roughnessMap: makeTex(rough, THREE.NoColorSpace),
    bumpMap: makeTex(bump, THREE.NoColorSpace),
    envMap: createBrushedBronzeStudioEnvMap(),
  };
  return cachedTextures;
}

export interface BrushedCopperMaterialSet {
  /** Primary PVD brushed warm bronze for machined brass/aluminium bodies, rails, profiles & clamps */
  primary: THREE.MeshStandardMaterial;
  /** Slightly deeper satin bronze for base escutcheons, smooth PVC hose, hex union nuts & collars */
  accent: THREE.MeshStandardMaterial;
  /** Dark recessed espresso-bronze for hairline knob seam grooves, aerators & screw recesses */
  seam: THREE.MeshStandardMaterial;
}

export function createBrushedCopperMaterials(): BrushedCopperMaterialSet {
  const textures = getBrushedCopperTextures();

  const primary = new THREE.MeshStandardMaterial({
    color: '#c99274',
    map: textures.map,
    roughnessMap: textures.roughnessMap,
    bumpMap: textures.bumpMap,
    bumpScale: 0.00035,
    envMap: textures.envMap,
    envMapIntensity: 1.25,
    roughness: 0.30,
    metalness: 0.76,
  });

  const accent = new THREE.MeshStandardMaterial({
    color: '#b88366',
    map: textures.map,
    roughnessMap: textures.roughnessMap,
    bumpMap: textures.bumpMap,
    bumpScale: 0.00022,
    envMap: textures.envMap,
    envMapIntensity: 1.10,
    roughness: 0.36,
    metalness: 0.66,
  });

  const seam = new THREE.MeshStandardMaterial({
    color: '#6d4a37',
    envMap: textures.envMap,
    envMapIntensity: 0.75,
    roughness: 0.52,
    metalness: 0.36,
  });

  return { primary, accent, seam };
}

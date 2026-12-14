import * as THREE from 'three';

/**
 * Shared PVD Brushed Copper ("Geborsteld Koper") Material System
 *
 * Calibrated to match both the Fortifura Calvi PVD brushed copper shower set
 * (SW970036 + SW1239442) and the Saqu Modulo brushed copper walk-in shower
 * profiles & stabilizer bar (MDW120HGBK) so all bathroom copper hardware reads
 * as one cohesive warm satin-brushed copper finish in both Day and Night modes.
 *
 * Note on diorama lighting: the scene uses soft Hemisphere + Ambient + Sun/Rim
 * + interior PointLights without a dark environment cubemap, so metalness is
 * kept in the 0.40–0.48 satin range to avoid harsh black metallic shadows.
 */

const TEX_SIZE = 256;

function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

interface BrushedCopperTextureSet {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
}

let cachedTextures: BrushedCopperTextureSet | null = null;

function getBrushedCopperTextures(): BrushedCopperTextureSet {
  if (cachedTextures) return cachedTextures;

  const albedo = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bump = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let py = 0; py < TEX_SIZE; py++) {
    // Fine horizontal brushed-metal hairline streaks along U
    const rowStreak = (hash2D(0, py, 31) - 0.5) * 14;
    const rowBand = Math.sin((py / TEX_SIZE) * Math.PI * 14) * 3.5;

    for (let px = 0; px < TEX_SIZE; px++) {
      const along = (hash2D(px >> 3, py, 67) - 0.5) * 6;
      const micro = (hash2D(px, py, 113) - 0.5) * 3;
      const delta = rowStreak + rowBand + along + micro;

      // Neutral warm-white tintable grain (~244 ± 12) so material.color drives exact copper hue
      const v = Math.min(255, Math.max(218, Math.round(244 + delta)));
      const b = Math.min(255, Math.max(0, Math.round(128 + delta * 3.2)));

      const idx = (py * TEX_SIZE + px) * 4;
      albedo[idx] = v;
      albedo[idx + 1] = v;
      albedo[idx + 2] = v;
      albedo[idx + 3] = 255;

      bump[idx] = b;
      bump[idx + 1] = b;
      bump[idx + 2] = b;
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
    bumpMap: makeTex(bump, THREE.NoColorSpace),
  };
  return cachedTextures;
}

export interface BrushedCopperMaterialSet {
  /** Primary PVD brushed copper for machined brass/aluminium bodies, rails, profiles & clamps */
  primary: THREE.MeshStandardMaterial;
  /** Slightly deeper satin copper for smooth PVC hose, hex union nuts & threaded collars */
  accent: THREE.MeshStandardMaterial;
  /** Dark recessed bronze-copper for hairline knob seam grooves & screw recesses */
  seam: THREE.MeshStandardMaterial;
}

export function createBrushedCopperMaterials(): BrushedCopperMaterialSet {
  const textures = getBrushedCopperTextures();

  const primary = new THREE.MeshStandardMaterial({
    color: '#c9825d',
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: 0.0005,
    roughness: 0.34,
    metalness: 0.48,
  });

  const accent = new THREE.MeshStandardMaterial({
    color: '#b4704f',
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: 0.0003,
    roughness: 0.40,
    metalness: 0.40,
  });

  const seam = new THREE.MeshStandardMaterial({
    color: '#6e432e',
    roughness: 0.56,
    metalness: 0.24,
  });

  return { primary, accent, seam };
}

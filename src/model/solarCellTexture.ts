import { surfaceTextureSize } from './renderProfile';
import * as THREE from 'three';

const TEX_W = surfaceTextureSize / 2;
const TEX_H = surfaceTextureSize;

// AIKO Neostar 3S+ 475 Wp (54-cell / 108 half-cut N-Type ABC matrix):
// 6 cell rows along U (panel height 1.134 m) × 18 half-cell columns along V (panel width 1.762 m).
const CELL_ROWS_U = 6;
const CELL_COLS_V = 18;

let cachedTexture: THREE.DataTexture | null = null;

function hash2D(ix: number, iy: number, seed = 42): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates (and caches) a seamless procedural DataTexture representing the
 * pure deep-black All-Back-Contact (ABC) cell surface of AIKO Neostar 3S+ Full Black panels.
 *
 * Modulates `roof_solar_panel` (`#1c1e22`) cleanly in grayscale (no blue cast,
 * no silver busbar lines, no white backsheet diamonds — only ultra-subtle
 * wafer tone variation and dark near-black cell-to-cell micro-seams).
 * Uses THREE.DataTexture so it runs identically in browsers and Node.js.
 */
export function getSolarCellTexture(): THREE.DataTexture {
  if (cachedTexture) return cachedTexture;

  const data = new Uint8Array(TEX_W * TEX_H * 4);

  // Subtle dark border margin inside the anodized frame (black encapsulant edge)
  const borderU = 0.012;
  const borderV = 0.008;

  // Soft hairline cell seam width (~1.5 px)
  const seamHalfU = (1.1 / TEX_W) * CELL_ROWS_U;
  const seamHalfV = (1.1 / TEX_H) * CELL_COLS_V;

  for (let py = 0; py < TEX_H; py++) {
    const vNorm = py / TEX_H;
    const inBorderV = vNorm < borderV || vNorm > 1 - borderV;
    const vInner = (vNorm - borderV) / (1 - 2 * borderV);
    const colFloat = vInner * CELL_COLS_V;
    const col = Math.max(0, Math.min(CELL_COLS_V - 1, Math.floor(colFloat)));
    const colFrac = colFloat - Math.floor(colFloat);

    // Distance inside cell along V (0 at seam, 1 in cell interior)
    const vEdge0 = smoothstep(0.0, seamHalfV, colFrac);
    const vEdge1 = smoothstep(1.0, 1.0 - seamHalfV, colFrac);
    const maskV = inBorderV ? 0 : vEdge0 * vEdge1;

    // Slight wider dark split between the two 9-cell sub-strings at center V
    const centerSplitDist = Math.abs(vInner - 0.5);
    const centerSplitMask = smoothstep(0.001, 0.004, centerSplitDist);

    for (let px = 0; px < TEX_W; px++) {
      const uNorm = px / TEX_W;
      const inBorderU = uNorm < borderU || uNorm > 1 - borderU;
      const uInner = (uNorm - borderU) / (1 - 2 * borderU);
      const rowFloat = uInner * CELL_ROWS_U;
      const row = Math.max(0, Math.min(CELL_ROWS_U - 1, Math.floor(rowFloat)));
      const rowFrac = rowFloat - Math.floor(rowFloat);

      const uEdge0 = smoothstep(0.0, seamHalfU, rowFrac);
      const uEdge1 = smoothstep(1.0, 1.0 - seamHalfU, rowFrac);
      const maskU = inBorderU ? 0 : uEdge0 * uEdge1;

      const cellMask = maskU * maskV * centerSplitMask;

      // Ultra-subtle wafer-to-wafer tonal variation (strictly neutral grayscale)
      const waferHash = hash2D(row, col, 97);
      const waferVal = 236 + waferHash * 18; // [236..254]
      const seamVal = inBorderU || inBorderV ? 172 : 146; // subtle darker obsidian micro-seam

      const lum = Math.round(seamVal + (waferVal - seamVal) * cellMask);
      const idx = (py * TEX_W + px) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  cachedTexture = tex;
  return tex;
}

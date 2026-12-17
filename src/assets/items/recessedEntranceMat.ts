import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 256;
let cachedMatTexture: THREE.DataTexture | null = null;

function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Generates a Node-safe procedural DataTexture for a woven warm-charcoal/greige
 * ribbed entrance dry-walk mat ("schoonloopmat") matching the soft powdery matte
 * diorama palette of Bouwnummer 55.
 */
function getEntranceMatTexture(): THREE.DataTexture {
  if (cachedMatTexture) return cachedMatTexture;

  const data = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const ribCount = 26;

  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    // Fine ribbed cord pattern running parallel to the doorway
    const ribWave = Math.sin(v * ribCount * Math.PI * 2);
    const ribShade = 0.91 + 0.09 * (0.5 + 0.5 * ribWave);

    for (let px = 0; px < TEX_SIZE; px++) {
      // Subtle melange tuft speckle (kept very soft & low-contrast for powdery matte look)
      const tuft = (hash2(px, py, 37) - 0.5) * 10;
      const weave = ((px + py * 2) % 4 === 0 ? -3 : 1.5);

      // Warm charcoal-taupe dry-walk pile (#5e5953) harmonizing with warm greige floor tiles
      const r = Math.max(0, Math.min(255, Math.round(96 * ribShade + tuft + weave)));
      const g = Math.max(0, Math.min(255, Math.round(91 * ribShade + tuft + weave)));
      const b = Math.max(0, Math.min(255, Math.round(85 * ribShade + tuft + weave)));

      const idx = (py * TEX_SIZE + px) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedMatTexture = tex;
  return tex;
}

/**
 * Recessed Entrance Dry-Walk Mat & Galvanized Steel Mat Frame
 * ("Verzonken Schoonloopmat met Verzinkte Stalen Matrand" over Kruipluik bij Voordeur)
 *
 * Designed per Verkooptekening VK-06, Tekening woonwensen 55.1, and
 * Technische omschrijving §15.1 ("Ter plaatse van het kruipluik wordt een verzinkte
 * stalen matrand aangebracht. Het kruipluik bevindt zich bij de voordeur"):
 * - Flush 1.4 cm brushed galvanized-steel / aluminum perimeter L-frame (`matrand`)
 * - Hairline recessed shadow reveal between metal frame and textile insert
 * - Soft matte ribbed warm-taupe/charcoal dry-walk mat (`schoonloopmat`) seated
 *   slightly lower than the metal rim to read authentically as a recessed mat pit
 * - Ultra-slim 4.5 mm flush profile above the floor tile so the inward-swinging
 *   front entrance door glides cleanly over it with zero visual clipping.
 *
 * Local coordinate convention (exact bounding box, Y = 0 flush on floor tile):
 * - X spans [-width / 2, +width / 2]   (80 cm along doorway width)
 * - Y spans [0, height]                (0.45 cm flush recessed profile)
 * - Z spans [-depth / 2, +depth / 2]   (60 cm extending inward into Hal)
 */
export const recessedEntranceMatPrefab: AssetPrefabDefinition = {
  prefabId: 'recessed_entrance_mat',
  defaultLabel: 'Verzonken Schoonloopmat met Stalen Matrand (Kruipluik Hal · 80 × 60 cm)',
  defaultDimensions: {
    width: cm(
      80,
      'verified_drawing',
      'VK-06, 55.1 (1:50 nagemeten: 79.9 cm) & Ooms HomeDNA-foto: standaard Nederlands kruipluik / stalen matrand (80 cm breed)'
    ),
    depth: cm(
      60,
      'verified_drawing',
      'VK-06, 55.1 (1:50 nagemeten: 60.2 cm) & Ooms HomeDNA-foto: standaard Nederlands kruipluik / stalen matrand (60 cm diep)'
    ),
    height: cm(
      0.45,
      'calculated',
      'Vlak verzonken stalen matrand + schoonloopmat op vloertegelniveau (4.5 mm profiel)'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#c4c9ce', // Brushed galvanized steel / aluminum matrand (§15.1)
      roughness: 0.44,
      metalness: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });

    const grooveMat = new THREE.MeshStandardMaterial({
      color: '#2d2b29', // Crisp hairline recessed shadow groove inside metal rim
      roughness: 0.94,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const matPileMat = new THREE.MeshStandardMaterial({
      map: getEntranceMatTexture(),
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });

    const rimW = 0.014; // 1.4 cm crisp galvanized steel border strip
    const grooveGap = 0.004; // 4 mm dark shadow reveal inside steel rim
    const innerW = width - rimW * 2;
    const innerD = depth - rimW * 2;

    // 1. Galvanized steel perimeter matrand (4 crisp flush strips reaching exact ±width/2, ±depth/2, 0..height)
    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(width, height, rimW), frameMat);
    frontRim.position.set(0, height / 2, depth / 2 - rimW / 2);
    frontRim.name = 'entrance_mat_rim_front';
    group.add(frontRim);

    const backRim = new THREE.Mesh(new THREE.BoxGeometry(width, height, rimW), frameMat);
    backRim.position.set(0, height / 2, -depth / 2 + rimW / 2);
    backRim.name = 'entrance_mat_rim_back';
    group.add(backRim);

    const leftRim = new THREE.Mesh(new THREE.BoxGeometry(rimW, height, innerD), frameMat);
    leftRim.position.set(-width / 2 + rimW / 2, height / 2, 0);
    leftRim.name = 'entrance_mat_rim_left';
    group.add(leftRim);

    const rightRim = new THREE.Mesh(new THREE.BoxGeometry(rimW, height, innerD), frameMat);
    rightRim.position.set(width / 2 - rimW / 2, height / 2, 0);
    rightRim.name = 'entrance_mat_rim_right';
    group.add(rightRim);

    // 2. Dark recessed mat-pit shadow well spanning inner frame (slightly lower than rim)
    const wellH = height * 0.45;
    const shadowWell = new THREE.Mesh(new THREE.BoxGeometry(innerW, wellH, innerD), grooveMat);
    shadowWell.position.set(0, wellH / 2, 0);
    shadowWell.name = 'entrance_mat_shadow_well';
    group.add(shadowWell);

    // 3. Woven ribbed dry-walk entrance mat inset cleanly inside the shadow groove (top ~0.6 mm below steel rim)
    const pileW = innerW - grooveGap * 2;
    const pileD = innerD - grooveGap * 2;
    const pileH = height * 0.86;
    const matBody = new THREE.Mesh(new THREE.BoxGeometry(pileW, pileH, pileD), matPileMat);
    matBody.position.set(0, pileH / 2, 0);
    matBody.name = 'entrance_mat_pile';
    group.add(matBody);

    return group;
  },
};

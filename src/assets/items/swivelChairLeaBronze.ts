import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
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

interface LeaTextureSet {
  bronzeBoucleMap: THREE.DataTexture;
  bronzeBoucleBumpMap: THREE.DataTexture;
}

let cachedTextures: LeaTextureSet | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  isColor: boolean,
  repeat = 2.6
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates soft, powdery matte procedural chunky melange bouclé textures
 * for the DÉJA Living Draaifauteuil Léa in warm bronze ("bronz").
 * Uses THREE.DataTexture so it works identically in Node verification and browser.
 */
function getLeaBronzeTextures(): LeaTextureSet {
  if (cachedTextures) return cachedTextures;

  const colorData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bumpData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;

      // Chunky looped bouclé nubs (characteristic melange weave of the Léa upholstery)
      const broadMottle = periodicNoise2D(u * 8, v * 8, 8, 8, 11);
      const coarseLoop = periodicNoise2D(u * 30, v * 30, 30, 30, 29);
      const fineNub = periodicNoise2D(u * 62, v * 58, 62, 58, 67);
      const weaveU = Math.sin(u * Math.PI * 2 * 52) * 0.5 + 0.5;
      const weaveV = Math.sin(v * Math.PI * 2 * 52) * 0.5 + 0.5;
      const basket = ((Math.floor(u * 52) + Math.floor(v * 52)) & 1) === 0 ? weaveU : weaveV;
      const micro = hash2(px, py, 97);

      // Combine into soft, tactile bouclé height & melange weight
      const nub = smoothstep(0.28, 0.78, coarseLoop * 0.55 + fineNub * 0.45);
      const t = broadMottle * 0.16 + nub * 0.48 + basket * 0.18 + micro * 0.18;

      // Rich warm antique bronze bouclé palette (softened for matte diorama look):
      // Deep warm bronze-umber base (#6c4c2e) -> burnished warm bronze (#926940) -> warm champagne-bronze nubs (#bd976a)
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.55) {
        const k = t / 0.55;
        r = lerp(108, 146, k);
        g = lerp(76, 105, k);
        b = lerp(46, 64, k);
      } else {
        const k = (t - 0.55) / 0.45;
        r = lerp(146, 189, k);
        g = lerp(105, 151, k);
        b = lerp(64, 106, k);
      }

      const idx = (py * TEX_SIZE + px) * 4;
      colorData[idx] = Math.round(r);
      colorData[idx + 1] = Math.round(g);
      colorData[idx + 2] = Math.round(b);
      colorData[idx + 3] = 255;

      const bumpVal = Math.round(lerp(96, 232, nub * 0.7 + micro * 0.3));
      bumpData[idx] = bumpVal;
      bumpData[idx + 1] = bumpVal;
      bumpData[idx + 2] = bumpVal;
      bumpData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    bronzeBoucleMap: createDataTexture(colorData, TEX_SIZE, true, 2.8),
    bronzeBoucleBumpMap: createDataTexture(bumpData, TEX_SIZE, false, 2.8),
  };
  return cachedTextures;
}

/**
 * Creates a pole-free quad-sphere geometry (subdivided cube projected onto the unit sphere)
 * with clean distortion-free UVs across all 6 faces, ideal for plush bouclé upholstery.
 */
function createQuadSphere(segsX = 28, segsY = 24, segsZ = 28): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(2, 2, 2, segsX, segsY, segsZ);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Analytic spherified-cube mapping gives even more uniform spacing than plain normalize()
    const x2 = x * x;
    const y2 = y * y;
    const z2 = z * z;
    const sx = x * Math.sqrt(Math.max(0, 1 - y2 * 0.5 - z2 * 0.5 + (y2 * z2) / 3));
    const sy = y * Math.sqrt(Math.max(0, 1 - z2 * 0.5 - x2 * 0.5 + (z2 * x2) / 3));
    const sz = z * Math.sqrt(Math.max(0, 1 - x2 * 0.5 - y2 * 0.5 + (x2 * y2) / 3));
    const len = Math.hypot(sx, sy, sz) || 1;
    pos.setXYZ(i, sx / len, sy / len, sz / len);
  }
  return geo;
}

/**
 * Sculpts the plump, organic pebble-like armless seat body of the DÉJA Living Léa:
 * - Full width (85 cm), bulbous rounded lower cheeks overhanging the recessed swivel plinth
 * - Generous rounded waterfall front nose reaching +depth/2
 * - Gently crowned seat surface peaking at 41 cm seat height and sloping softly back into the backrest crease
 */
function createLeaSeatGeometry(
  width: number,
  depth: number,
  seatHeight: number,
  plinthTopY: number
): THREE.BufferGeometry {
  const geo = createQuadSphere(30, 24, 30);
  const pos = geo.getAttribute('position');

  const halfW = width / 2;
  const frontZ = depth / 2;
  const rearZ = -depth * 0.36; // Tucks smoothly into the lower backrest volume
  const centerZ = (frontZ + rearZ) / 2;
  const halfD = (frontZ - rearZ) / 2;

  const yBot = plinthTopY;
  const yTop = seatHeight;
  const yMid = (yBot + yTop) / 2;
  const halfH = (yTop - yBot) / 2;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Horizontal unit direction in XZ plane
    const rHoriz = Math.hypot(ux, uz);
    const dirX = rHoriz > 1e-6 ? ux / rHoriz : 0;
    const dirZ = rHoriz > 1e-6 ? uz / rHoriz : 0;

    // Squircle/pebble planform (soft generous corner rounding like Léa front & top profile)
    const sqX = Math.sign(dirX) * Math.pow(Math.abs(dirX), 0.78);
    const sqZ = Math.sign(dirZ) * Math.pow(Math.abs(dirZ), 0.80);
    const sqLen = Math.hypot(sqX, sqZ) || 1;
    // Blend between circle and rounded squircle for organic fullness without boxy corners
    const planX = lerp(dirX, sqX / sqLen * Math.max(Math.abs(dirX), Math.abs(dirZ)) * 1.16, 0.52);
    const planZ = lerp(dirZ, sqZ / sqLen * Math.max(Math.abs(dirX), Math.abs(dirZ)) * 1.16, 0.45);

    // Latitude bulge profile:
    // Widest slightly below geometric mid-height, rounding smoothly over top and tucking sharply underneath above plinth
    const latRaw = Math.sqrt(Math.max(0, 1 - uy * uy));
    let latScale: number;
    if (uy >= 0) {
      // Plush broad top plateau with big waterfall edge radius
      latScale = Math.pow(latRaw, 0.44);
    } else {
      // Bulbous pebble underside tucking gracefully inward toward the recessed cylindrical plinth
      const under = -uy;
      latScale = Math.pow(latRaw, 0.56) * (1 - 0.14 * Math.pow(under, 2.2));
    }

    // Subtle narrowing toward rear where seat integrates into the backrest haunches
    const rearFactor = Math.max(0, -planZ * latScale);
    const rearWidthTaper = 1 - 0.055 * rearFactor * rearFactor;

    const x = planX * latScale * halfW * rearWidthTaper;
    const z = centerZ + planZ * latScale * halfD;

    // Vertical Y shaping: flat-ish underside over plinth, gently crowned & slightly rear-sloped sitting top
    const absY = Math.abs(uy);
    const yShape = uy >= 0 ? Math.pow(absY, 0.52) : -Math.pow(absY, 0.54);
    let y = yMid + yShape * halfH;

    if (uy > 0) {
      // Gentle ergonomic seat slope back toward backrest crease (-2.8 cm toward rear)
      const zNorm = (z - centerZ) / halfD; // -1 at rear, +1 at front
      const backSlope = smoothstep(0.35, -0.95, zNorm) * 0.028 * Math.pow(uy, 0.8);
      // Soft plush crown at center of seat cushion (+0.6 cm)
      const xNorm = x / halfW;
      const crown = (1 - Math.min(1, xNorm * xNorm)) * (1 - Math.min(1, (zNorm - 0.25) ** 2)) * 0.006 * uy;
      y = y - backSlope + crown;
    }

    pos.setXYZ(i, x, y, z);
  }

  // Exact normalization of seat X width (85 cm), front +Z nose (+depth/2), and 41 cm seat crown
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const scaleX = width / (bb.max.x - bb.min.x);
  const shiftZFront = frontZ - bb.max.z;
  const seatPeakScaleY = (seatHeight - yBot) / (bb.max.y - yBot);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scaleX;
    const y = yBot + (pos.getY(i) - yBot) * seatPeakScaleY;
    const z = pos.getZ(i) + shiftZFront;
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Sculpts the plump, gently reclined armless backrest of the DÉJA Living Léa:
 * - Rises seamlessly from the rear plinth height (7 cm) to exact total height (71 cm)
 * - Broad lower haunches (~81 cm) blending continuously with the seat sides, tapering subtly to a softly arched top crest
 * - Smoothly reclined teardrop side profile reaching exact rear -depth/2 (-47.5 cm) and meeting the seat in a plush recessed crease (~58 cm usable seat depth)
 */
function createLeaBackrestGeometry(
  width: number,
  depth: number,
  height: number,
  plinthTopY: number
): THREE.BufferGeometry {
  const geo = createQuadSphere(30, 28, 24);
  const pos = geo.getAttribute('position');

  const yBot = plinthTopY;
  const yTop = height;
  const spanY = yTop - yBot;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Map vertical unit coordinate to smooth normalized height h in [0, 1]
    // Slightly fuller near upper shoulders and bottom belly for the plump rounded arch silhouette
    const yShaped = uy >= 0 ? Math.pow(uy, 0.64) : -Math.pow(-uy, 0.56);
    const h = (yShaped + 1) * 0.5;
    const y = yBot + h * spanY;

    // Horizontal cross-section direction (ux = left/right, uz = +front / -rear)
    const rHoriz = Math.hypot(ux, uz);
    const dirX = rHoriz > 1e-6 ? ux / rHoriz : 0;
    const dirZ = rHoriz > 1e-6 ? uz / rHoriz : 0;

    // Soft squircle cross-section (flat-ish plush lumbar & back faces with big rounded side cheeks)
    const sqX = Math.sign(dirX) * Math.pow(Math.abs(dirX), 0.72);
    const sqZ = Math.sign(dirZ) * Math.pow(Math.abs(dirZ), 0.76);
    const sqLen = Math.hypot(sqX, sqZ) || 1;
    const crossX = lerp(dirX, (sqX / sqLen) * Math.max(Math.abs(dirX), Math.abs(dirZ)) * 1.15, 0.48);
    const crossZ = lerp(dirZ, (sqZ / sqLen) * Math.max(Math.abs(dirX), Math.abs(dirZ)) * 1.15, 0.42);

    // Latitude envelope (smooth cap rounding at bottom plinth and top arch)
    const latRaw = Math.sqrt(Math.max(0, 1 - uy * uy));
    const latTopSoft = uy >= 0 ? Math.pow(latRaw, 0.46) : Math.pow(latRaw, 0.54);

    // Width profile along height (from front & back studio photos):
    // Full lower haunches (~95% of chair width) tapering gently upward to ~82% at upper shoulders
    const halfWidthAlongH =
      width * 0.5 * (0.955 - 0.145 * smoothstep(0.18, 0.92, h));

    // Reclining spine centerline Z(h):
    // Sits over rear plinth at bottom (-0.175 m), reclines backward smoothly (~17°) to top crest (-0.345 m)
    const spineZ =
      -depth * (0.195 + 0.165 * smoothstep(0.05, 0.96, h) + 0.015 * Math.sin(h * Math.PI));

    // Front-to-back thickness profile (teardrop/bean side view from Leen Bakker side photo):
    // Thick, plump lower base (~37 cm) tapering smoothly to a rounded ~22 cm upper crest
    // Leaves exact ~58 cm usable seat depth in front of the lumbar crease
    const halfDepthFront = depth * (0.192 - 0.084 * smoothstep(0.20, 0.94, h));
    const halfDepthRear = depth * (0.195 - 0.070 * smoothstep(0.45, 0.96, h));
    const halfDepthLocal = crossZ >= 0 ? halfDepthFront : halfDepthRear;

    // Gentle forward-wrapping ergonomic concavity across lumbar front face
    const xVal = crossX * latTopSoft * halfWidthAlongH;
    const xNorm = xVal / (width * 0.5);
    const lumbarWrap =
      crossZ > 0 ? (0.014 * xNorm * xNorm) * smoothstep(0.25, 0.75, h) * latTopSoft : 0;

    // Subtle arched crown across the very top edge so top-center peaks at exact height
    const topCrownDip = uy > 0.35 ? 0.014 * xNorm * xNorm * smoothstep(0.35, 1.0, uy) : 0;

    const zVal = spineZ + crossZ * latTopSoft * halfDepthLocal + lumbarWrap;
    const yFinal = y - topCrownDip;

    pos.setXYZ(i, xVal, yFinal, zVal);
  }

  // Exact alignment of backrest width (~94% of chair width, matching Léa front photo),
  // rear face to -depth/2 (-47.5 cm), and top crest to exact height (71.0 cm)
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const targetBackWidth = width * 0.945;
  const scaleXBack = targetBackWidth / (bb.max.x - bb.min.x);
  const shiftZRear = -depth / 2 - bb.min.z;
  const scaleYTop = (height - yBot) / (bb.max.y - yBot);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scaleXBack;
    const y = yBot + (pos.getY(i) - yBot) * scaleYTop;
    const z = pos.getZ(i) + shiftZRear;
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * DÉJA Living Draaifauteuil Léa — Warm Bronze ("Bronz") Edition
 * Reference: Leen Bakker SKU 1000218873 (85 × 95 × 71 cm, seat height 41 cm, seat depth 58 cm)
 * - Armless, low-slung, organic pebble/bean swivel lounge chair
 * - Recessed cylindrical upholstered swivel plinth base
 * - Chunky warm bronze melange bouclé upholstery matching the project's soft matte diorama palette
 */
export const swivelChairLeaBronzePrefab: AssetPrefabDefinition = {
  prefabId: 'swivel_chair_lea_bronze',
  defaultLabel: 'Draaifauteuil Léa Brons (DÉJA Living · 85 × 95 × 71 cm)',
  defaultDimensions: {
    width: cm(85, 'user_supplied', 'DÉJA Living Draaifauteuil Léa breedte / zitbreedte 85 cm (Leen Bakker)'),
    depth: cm(95, 'user_supplied', 'DÉJA Living Draaifauteuil Léa diepte 95 cm (zitdiepte 58 cm, Leen Bakker)'),
    height: cm(71, 'user_supplied', 'DÉJA Living Draaifauteuil Léa hoogte 71 cm (zithoogte 41 cm, Leen Bakker)'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const { bronzeBoucleMap, bronzeBoucleBumpMap } = getLeaBronzeTextures();

    // Primary warm bronze bouclé material (soft powdery matte diorama aesthetic)
    const bronzeBoucleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: bronzeBoucleMap,
      bumpMap: bronzeBoucleBumpMap,
      bumpScale: 0.0045,
      roughness: 0.91,
      metalness: 0.03,
    });

    // Slightly deeper shaded bronze bouclé for the recessed swivel plinth under the bulbous overhang
    const bronzePlinthMat = new THREE.MeshStandardMaterial({
      color: '#ddd3c7',
      map: bronzeBoucleMap,
      bumpMap: bronzeBoucleBumpMap,
      bumpScale: 0.0035,
      roughness: 0.93,
      metalness: 0.02,
    });

    // Thin dark matte floor glide / swivel ring flush on Y = 0
    const glideRingMat = new THREE.MeshStandardMaterial({
      color: '#342a22',
      roughness: 0.88,
      metalness: 0.06,
    });

    // Proportional internal heights faithful to Léa specs (41 cm seat height, ~6.8 cm visible plinth)
    const seatHeight = height * (41 / 71);
    const plinthVisibleH = height * (6.8 / 71);
    const plinthCenterZ = -depth * 0.035; // Slight rear bias so front seat nose overhangs ~20 cm
    const plinthRadius = Math.min(width, depth) * 0.365; // ~62 cm diameter (73% of 85 cm width)

    // 1. Recessed swivel glide ring sitting flush at Y = 0.000..0.004 m
    const glideH = 0.004;
    const glideGeo = new THREE.CylinderGeometry(plinthRadius * 0.92, plinthRadius * 0.92, glideH, 48);
    const glideMesh = new THREE.Mesh(glideGeo, glideRingMat);
    glideMesh.position.set(0, glideH / 2, plinthCenterZ);
    group.add(glideMesh);

    // 2. Upholstered cylindrical swivel plinth drum (LatheGeometry with soft bottom bevel & tucked top collar)
    const plinthProfile: THREE.Vector2[] = [
      new THREE.Vector2(plinthRadius * 0.90, glideH),
      new THREE.Vector2(plinthRadius * 0.985, glideH + 0.004),
      new THREE.Vector2(plinthRadius, glideH + 0.011),
      new THREE.Vector2(plinthRadius * 0.996, plinthVisibleH * 0.78),
      new THREE.Vector2(plinthRadius * 0.982, plinthVisibleH * 0.96),
      new THREE.Vector2(plinthRadius * 0.955, plinthVisibleH + 0.018),
      new THREE.Vector2(0.001, plinthVisibleH + 0.018),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthProfile, 56);
    const plinthMesh = new THREE.Mesh(plinthGeo, bronzePlinthMat);
    plinthMesh.position.set(0, 0, plinthCenterZ);
    group.add(plinthMesh);

    // 3. Plump bulbous seat volume (full 85 cm width, waterfall front nose at +depth/2, 41 cm seat crown)
    const seatGeo = createLeaSeatGeometry(width, depth, seatHeight, plinthVisibleH);
    const seatMesh = new THREE.Mesh(seatGeo, bronzeBoucleMat);
    group.add(seatMesh);

    // 4. Sculpted reclined armless backrest (rises smoothly from plinth height to 71 cm, rear at -depth/2)
    const backGeo = createLeaBackrestGeometry(width, depth, height, plinthVisibleH);
    const backMesh = new THREE.Mesh(backGeo, bronzeBoucleMat);
    group.add(backMesh);

    return group;
  },
};

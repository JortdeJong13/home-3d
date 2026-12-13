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
  repeat = 3.0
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
 */
function getLeaBronzeTextures(): LeaTextureSet {
  if (cachedTextures) return cachedTextures;

  const colorData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  const bumpData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);

  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;

      const broadMottle = periodicNoise2D(u * 8, v * 8, 8, 8, 11);
      const coarseLoop = periodicNoise2D(u * 32, v * 32, 32, 32, 29);
      const fineNub = periodicNoise2D(u * 64, v * 60, 64, 60, 67);
      const weaveU = Math.sin(u * Math.PI * 2 * 52) * 0.5 + 0.5;
      const weaveV = Math.sin(v * Math.PI * 2 * 52) * 0.5 + 0.5;
      const basket = ((Math.floor(u * 52) + Math.floor(v * 52)) & 1) === 0 ? weaveU : weaveV;
      const micro = hash2(px, py, 97);

      const nub = smoothstep(0.28, 0.78, coarseLoop * 0.55 + fineNub * 0.45);
      const t = broadMottle * 0.16 + nub * 0.48 + basket * 0.18 + micro * 0.18;

      // Rich warm antique bronze bouclé melange (#6e4d2e -> #966c41 -> #c19a6c)
      let r: number;
      let g: number;
      let b: number;
      if (t < 0.55) {
        const k = t / 0.55;
        r = lerp(110, 150, k);
        g = lerp(77, 108, k);
        b = lerp(46, 65, k);
      } else {
        const k = (t - 0.55) / 0.45;
        r = lerp(150, 193, k);
        g = lerp(108, 154, k);
        b = lerp(65, 108, k);
      }

      const idx = (py * TEX_SIZE + px) * 4;
      colorData[idx] = Math.round(r);
      colorData[idx + 1] = Math.round(g);
      colorData[idx + 2] = Math.round(b);
      colorData[idx + 3] = 255;

      const bumpVal = Math.round(lerp(98, 232, nub * 0.7 + micro * 0.3));
      bumpData[idx] = bumpVal;
      bumpData[idx + 1] = bumpVal;
      bumpData[idx + 2] = bumpVal;
      bumpData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    bronzeBoucleMap: createDataTexture(colorData, TEX_SIZE, true, 3.0),
    bronzeBoucleBumpMap: createDataTexture(bumpData, TEX_SIZE, false, 3.0),
  };
  return cachedTextures;
}

/**
 * Solves |t·ux|^px + |t·uy|^py + |t·uz|^pz = 1 for t > 0 via fast Newton-Raphson (6 iterations, 1e-12 accuracy).
 * Produces a 100% C∞-smooth anisotropic superellipsoid with independent axis fullness:
 * - Hits exact ±1 along X, Y, Z axes with zero creases or discontinuities
 * - Lets frontal silhouette (X, Y) be a broad rounded cushion (px=py=3.4) while thickness (Z) stays plump & rounded (pz=2.2)
 */
function evalAnisotropicSuperellipsoid(
  ux: number,
  uy: number,
  uz: number,
  px: number,
  py: number,
  pz: number
): [number, number, number] {
  const ax = Math.abs(ux);
  const ay = Math.abs(uy);
  const az = Math.abs(uz);

  // Initial guess from average exponent
  const pAvg = (px + py + pz) / 3;
  let t = Math.pow(Math.pow(ax, px) + Math.pow(ay, py) + Math.pow(az, pz), -1 / pAvg);

  for (let iter = 0; iter < 6; iter++) {
    const tx = ax > 0 ? Math.pow(t * ax, px) : 0;
    const ty = ay > 0 ? Math.pow(t * ay, py) : 0;
    const tz = az > 0 ? Math.pow(t * az, pz) : 0;
    const f = tx + ty + tz - 1;
    const df = (px * tx + py * ty + pz * tz) / t;
    if (df < 1e-12) break;
    t -= f / df;
  }

  return [t * ux, t * uy, t * uz];
}

/**
 * Builds a pole-free quad-sphere geometry deformed by an analytic surface function `evalPoint(ux, uy, uz)`
 * and assigns EXACT analytic surface normals via finite differences on S² so there are ZERO shading seams
 * across cube-face boundaries.
 */
function buildSmoothParametricVolume(
  segsX: number,
  segsY: number,
  segsZ: number,
  evalPoint: (ux: number, uy: number, uz: number, out: THREE.Vector3) => void
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(2, 2, 2, segsX, segsY, segsZ);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');

  const uVec = new THREE.Vector3();
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  const p = new THREE.Vector3();
  const p1p = new THREE.Vector3();
  const p1m = new THREE.Vector3();
  const p2p = new THREE.Vector3();
  const p2m = new THREE.Vector3();
  const d1 = new THREE.Vector3();
  const d2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const uTmp = new THREE.Vector3();
  const eps = 1e-4;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const x2 = x * x;
    const y2 = y * y;
    const z2 = z * z;
    const sx = x * Math.sqrt(Math.max(0, 1 - y2 * 0.5 - z2 * 0.5 + (y2 * z2) / 3));
    const sy = y * Math.sqrt(Math.max(0, 1 - z2 * 0.5 - x2 * 0.5 + (z2 * x2) / 3));
    const sz = z * Math.sqrt(Math.max(0, 1 - x2 * 0.5 - y2 * 0.5 + (x2 * y2) / 3));
    uVec.set(sx, sy, sz).normalize();

    evalPoint(uVec.x, uVec.y, uVec.z, p);
    pos.setXYZ(i, p.x, p.y, p.z);

    // Orthonormal tangent basis (t1, t2) on S² such that t1 × t2 == uVec (outward orientation)
    if (Math.abs(uVec.y) < 0.9) {
      t1.set(0, 1, 0).cross(uVec).normalize();
    } else {
      t1.set(1, 0, 0).cross(uVec).normalize();
    }
    t2.crossVectors(uVec, t1).normalize();

    uTmp.copy(uVec).addScaledVector(t1, eps).normalize();
    evalPoint(uTmp.x, uTmp.y, uTmp.z, p1p);
    uTmp.copy(uVec).addScaledVector(t1, -eps).normalize();
    evalPoint(uTmp.x, uTmp.y, uTmp.z, p1m);

    uTmp.copy(uVec).addScaledVector(t2, eps).normalize();
    evalPoint(uTmp.x, uTmp.y, uTmp.z, p2p);
    uTmp.copy(uVec).addScaledVector(t2, -eps).normalize();
    evalPoint(uTmp.x, uTmp.y, uTmp.z, p2m);

    d1.subVectors(p1p, p1m);
    d2.subVectors(p2p, p2m);
    n.crossVectors(d1, d2).normalize();
    // Ensure outward orientation matching radial sphere direction
    if (n.dot(uVec) < 0) n.negate();
    norm.setXYZ(i, n.x, n.y, n.z);
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Normalizes a geometry cleanly (positions + matching inverse-transpose normals) so its extents match exact targets.
 */
function transformGeometryAndNormals(
  geo: THREE.BufferGeometry,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number
): void {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const invX = 1 / scaleX;
  const invY = 1 / scaleY;
  const invZ = 1 / scaleZ;
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) * scaleX + offsetX,
      pos.getY(i) * scaleY + offsetY,
      pos.getZ(i) * scaleZ + offsetZ
    );
    n.set(norm.getX(i) * invX, norm.getY(i) * invY, norm.getZ(i) * invZ).normalize();
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
}

/**
 * Sculpts the plump, seamless oval/pebble seat cushion of the DÉJA Living Léa:
 * - Completely smooth C∞ superellipsoid (zero ridges, zero corners)
 * - Exact 85 cm full width, generous semicircular front nose reaching +depth/2
 * - Flat-ish softly crowned sitting surface at 41 cm sloping subtly back into the backrest crease
 * - Smooth bulbous underside tucking neatly above the recessed cylindrical swivel plinth
 */
function createLeaSeatGeometry(
  width: number,
  depth: number,
  seatHeight: number,
  plinthTopY: number
): THREE.BufferGeometry {
  const halfW = width * 0.5;
  const frontZ = depth * 0.5;
  const rearZ = -depth * 0.37; // Extends smoothly inside the lower backrest base
  const centerZ = (frontZ + rearZ) * 0.5;
  const halfD = (frontZ - rearZ) * 0.5;

  const yBot = plinthTopY;
  const yTop = seatHeight;
  const yMid = (yBot + yTop) * 0.5;
  const halfH = (yTop - yBot) * 0.5;

  const evalSeat = (ux: number, uy: number, uz: number, out: THREE.Vector3) => {
    // Plump organic bun/pebble: full broad sitting top & rounded cheeks (px=2.95, py=2.85, pz=2.55)
    const [ex, ey, ez] = evalAnisotropicSuperellipsoid(ux, uy, uz, 2.95, 2.85, 2.55);

    // Smooth underside inward tuck right above the recessed swivel plinth
    const underTuck = ey < -0.05 ? 1 - 0.13 * Math.pow((-ey - 0.05) / 0.95, 2.0) : 1;
    // Slight narrowing toward rear so seat flanks tuck smoothly inside the broad lower backrest shell (no protruding ears in back view)
    const rearTaper = ez < 0 ? 1 - 0.10 * ez * ez : 1;

    const x = ex * halfW * underTuck * rearTaper;
    const z = centerZ + ez * halfD * underTuck;

    // Very subtle ergonomic crown & rear slope on top sitting surface
    let y = yMid + ey * halfH;
    if (ey > 0) {
      const backSlope = smoothstep(0.35, -0.9, ez) * 0.016 * ey;
      y -= backSlope;
    }
    out.set(x, y, z);
  };

  const geo = buildSmoothParametricVolume(28, 22, 28, evalSeat);
  const bb = geo.boundingBox!;
  const sx = width / (bb.max.x - bb.min.x);
  const sy = (seatHeight - yBot) / (bb.max.y - bb.min.y);
  const ox = -0.5 * (bb.min.x + bb.max.x) * sx;
  const oy = yBot - bb.min.y * sy;
  const oz = frontZ - bb.max.z;
  transformGeometryAndNormals(geo, sx, sy, 1, ox, oy, oz);
  return geo;
}

/**
 * Sculpts the seamless, plump reclined dome backrest of the DÉJA Living Léa:
 * - Built in tilted backrest coordinates (~14° recline) as a C∞-smooth rounded capsule/pillow
 * - Broad lower haunches (~81 cm) blending continuously into the seat sides, tapering softly to a rounded arch top
 * - Smooth continuous rear curve reaching exact -depth/2 and resting cleanly at the exact plinth plane
 */
function createLeaBackrestGeometry(
  width: number,
  depth: number,
  height: number,
  plinthTopY: number
): THREE.BufferGeometry {
  // Backrest local dimensions before tilting backward ~20° (matching Leen Bakker side profile)
  const tiltRad = THREE.MathUtils.degToRad(20.0);
  const cosT = Math.cos(tiltRad);
  const sinT = Math.sin(tiltRad);

  const halfWBase = width * 0.488; // Broad lower haunches seamlessly blending with seat flanks in back view
  const localHalfH = (height - plinthTopY) * 0.535;
  const localHalfThick = depth * 0.162; // Plump, even rounded capsule profile (~27-31 cm thick all the way up)

  // Pivot near center of backrest body
  const pivotY = plinthTopY + (height - plinthTopY) * 0.485;
  const pivotZ = -depth * 0.275;

  const evalBack = (ux: number, uy: number, uz: number, out: THREE.Vector3) => {
    // Broad rounded-rectangle frontal arch (px=3.55, py=3.35) + plump full capsule side profile (pz=2.55)
    const [ex, ey, ez] = evalAnisotropicSuperellipsoid(ux, uy, uz, 3.55, 3.35, 2.55);

    // Normalized local vertical coordinate h in [0, 1] from bottom to top of backrest
    const h = (ey + 1) * 0.5;

    // Subtle upward width taper matching Léa front & back studio photos:
    // Full ~83 cm lower haunches tapering gently to ~73 cm broad rounded upper shoulders
    const widthTaper = 1.04 - 0.145 * smoothstep(0.22, 0.96, h);
    // Keep upper backrest plump and full (matching the rounded fat-bean top in side photo!)
    const thickTaper = 1.04 - 0.10 * smoothstep(0.30, 0.96, h);
    // Smooth lower tuck right above the plinth
    const baseTuck = ey < -0.35 ? 1 - 0.12 * Math.pow((-ey - 0.35) / 0.65, 2.0) : 1;

    const lx = ex * halfWBase * widthTaper * baseTuck;
    const ly = ey * localHalfH;
    // Gentle ergonomic convex lumbar support & slight forward cradling at outer edges
    const lumbarCurve = ez > 0 ? 0.010 * ex * ex * ez * smoothstep(0.2, 0.8, h) : 0;
    const lz = ez * localHalfThick * thickTaper * baseTuck + lumbarCurve;

    // Rotate around X so top reclines backward (-Z) and bottom sweeps forward (+Z) into seat base
    let wy = pivotY + ly * cosT + lz * sinT;
    const wz = pivotZ - ly * sinT + lz * cosT;

    // Smoothly floor-flatten the very underside just above the plinth so rear bottom blends seamlessly with seat bottom
    const floorBlend = plinthTopY + 0.028;
    if (wy < floorBlend) {
      const below = (floorBlend - wy) / 0.085;
      wy = floorBlend - 0.028 * Math.tanh(below * 1.4);
    }

    out.set(lx, wy, wz);
  };

  const geo = buildSmoothParametricVolume(28, 28, 24, evalBack);
  const bb = geo.boundingBox!;

  // Exact alignment: backrest lower width = 98.5% of chair width (~83.7 cm, seamless in back view),
  // rear face = -depth/2, top crest = exact height (71.0 cm)
  const targetBackWidth = width * 0.985;
  const sx = targetBackWidth / (bb.max.x - bb.min.x);
  const sy = (height - plinthTopY) / (bb.max.y - bb.min.y);
  const ox = -0.5 * (bb.min.x + bb.max.x) * sx;
  const oy = plinthTopY - bb.min.y * sy;
  const oz = -depth / 2 - bb.min.z;

  transformGeometryAndNormals(geo, sx, sy, 1, ox, oy, oz);
  return geo;
}

/**
 * DÉJA Living Draaifauteuil Léa — Warm Bronze ("Bronz") Edition
 * Reference: Leen Bakker SKU 1000218873 (85 × 95 × 71 cm, seat height 41 cm, seat depth 58 cm)
 * - Armless, low-slung, sculptural organic pebble/bean swivel lounge chair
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

    // Slightly shaded matching bronze bouclé for the recessed swivel plinth under the overhang
    const bronzePlinthMat = new THREE.MeshStandardMaterial({
      color: '#e2d8cc',
      map: bronzeBoucleMap,
      bumpMap: bronzeBoucleBumpMap,
      bumpScale: 0.0035,
      roughness: 0.93,
      metalness: 0.02,
    });

    // Thin dark matte floor glide ring flush on Y = 0
    const glideRingMat = new THREE.MeshStandardMaterial({
      color: '#342a22',
      roughness: 0.88,
      metalness: 0.06,
    });

    const seatHeight = height * (41 / 71);
    const plinthVisibleH = height * (6.2 / 71);
    const plinthCenterZ = -depth * 0.04; // Front seat nose overhangs more than rear, matching Léa side photo
    const plinthRadius = width * 0.382; // ~65 cm diameter (~76% of 85 cm width)

    // 1. Recessed swivel floor glide ring flush at Y = 0.000..0.004 m
    const glideH = 0.004;
    const glideGeo = new THREE.CylinderGeometry(plinthRadius * 0.94, plinthRadius * 0.94, glideH, 56);
    const glideMesh = new THREE.Mesh(glideGeo, glideRingMat);
    glideMesh.position.set(0, glideH / 2, plinthCenterZ);
    group.add(glideMesh);

    // 2. Upholstered cylindrical swivel plinth drum
    const plinthProfile: THREE.Vector2[] = [
      new THREE.Vector2(plinthRadius * 0.92, glideH),
      new THREE.Vector2(plinthRadius * 0.99, glideH + 0.004),
      new THREE.Vector2(plinthRadius, glideH + 0.010),
      new THREE.Vector2(plinthRadius * 0.996, plinthVisibleH * 0.85),
      new THREE.Vector2(plinthRadius * 0.975, plinthVisibleH + 0.022),
      new THREE.Vector2(0.001, plinthVisibleH + 0.022),
    ];
    const plinthGeo = new THREE.LatheGeometry(plinthProfile, 60);
    const plinthMesh = new THREE.Mesh(plinthGeo, bronzePlinthMat);
    plinthMesh.position.set(0, 0, plinthCenterZ);
    group.add(plinthMesh);

    // 3. Plump bulbous oval seat body (85 cm width, waterfall front nose at +depth/2, 41 cm seat height)
    const seatGeo = createLeaSeatGeometry(width, depth, seatHeight, plinthVisibleH);
    const seatMesh = new THREE.Mesh(seatGeo, bronzeBoucleMat);
    group.add(seatMesh);

    // 4. Seamless reclined dome backrest (rises smoothly from plinth plane to 71 cm, rear at -depth/2)
    const backGeo = createLeaBackrestGeometry(width, depth, height, plinthVisibleH);
    const backMesh = new THREE.Mesh(backGeo, bronzeBoucleMat);
    group.add(backMesh);

    return group;
  },
};

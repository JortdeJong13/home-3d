import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 256;

function fract(x: number): number {
  return x - Math.floor(x);
}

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

interface NightstandTextureSet {
  boucleMap: THREE.DataTexture;
  oakTopMap: THREE.DataTexture;
  oakLegMap: THREE.DataTexture;
}

let cachedTextures: NightstandTextureSet | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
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
 * Generates soft, low-contrast procedural textures matching the powdery matte diorama style
 * of the house (aligned with diningTableOak.ts and bedLivsonNo6.ts):
 * - Rivale Shell 196 warm cream-oatmeal bouclé-chenille upholstery
 * - Very soft, low-contrast natural oak grain for the recessed top plate (horizontal grain)
 * - Very soft, low-contrast natural oak grain for the sculpted sled legs (vertical grain)
 */
function getNightstandTextures(): NightstandTextureSet {
  if (cachedTextures) return cachedTextures;

  // 1. Rivale Shell 196 warm cream-oatmeal bouclé-chenille (identical palette to bedLivsonNo6.ts)
  const boucleData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const coarseLoop = periodicNoise2D(u * 28, v * 28, 28, 28, 17);
      const medSlub = periodicNoise2D(u * 56, v * 48, 56, 48, 43);
      const weaveU = Math.sin(u * Math.PI * 2 * 64) * 0.5 + 0.5;
      const weaveV = Math.sin(v * Math.PI * 2 * 64) * 0.5 + 0.5;
      const fineWeave = ((Math.floor(u * 64) + Math.floor(v * 64)) & 1) === 0 ? weaveU : weaveV;
      const micro = hash2(px, py, 71);
      const t = coarseLoop * 0.38 + medSlub * 0.30 + fineWeave * 0.16 + micro * 0.16;

      const idx = (py * TEX_SIZE + px) * 4;
      boucleData[idx] = Math.round(lerp(214, 238, t));
      boucleData[idx + 1] = Math.round(lerp(207, 232, t));
      boucleData[idx + 2] = Math.round(lerp(195, 221, t));
      boucleData[idx + 3] = 255;
    }
  }

  // 2. Silky smooth, ultra-low-contrast pale natural oak (matches Swiss Sense LIVSON product photos)
  const oakTopData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 2, v * 4, 2, 4, 71);
      const fineStreak = periodicNoise2D(u * 3, v * 14, 3, 14, 97);
      const grainWave = Math.sin((v * 5.0 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.55 + fineStreak * 0.45;

      // Ultra-soft pale satin oak (#e2cca9 -> #dbc39f — only ~6 RGB points range, silky smooth!)
      const idx = (py * TEX_SIZE + px) * 4;
      oakTopData[idx] = Math.round(lerp(226, 220, t));
      oakTopData[idx + 1] = Math.round(lerp(204, 196, t));
      oakTopData[idx + 2] = Math.round(lerp(170, 160, t));
      oakTopData[idx + 3] = 255;
    }
  }

  // 3. Silky smooth, ultra-low-contrast pale natural oak for legs (fine vertical grain along V)
  const oakLegData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 4, v * 2, 4, 2, 107);
      const fineStreak = periodicNoise2D(u * 14, v * 3, 14, 3, 149);
      const grainWave = Math.sin((u * 5.0 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.55 + fineStreak * 0.45;

      const idx = (py * TEX_SIZE + px) * 4;
      oakLegData[idx] = Math.round(lerp(226, 220, t));
      oakLegData[idx + 1] = Math.round(lerp(204, 196, t));
      oakLegData[idx + 2] = Math.round(lerp(170, 160, t));
      oakLegData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    boucleMap: createDataTexture(boucleData, TEX_SIZE, 1.8, 1.8),
    oakTopMap: createDataTexture(oakTopData, TEX_SIZE, 1.0, 1.0),
    oakLegMap: createDataTexture(oakLegData, TEX_SIZE, 1.0, 1.0),
  };
  return cachedTextures;
}

// Exact shared squircle & vertical-barrel constants so body, thin top rim, oak plate,
// curved shadow-gap backing, and both curved drawer fronts match to 0.000 mm!
const P_FRONT = 3.4; // Plump bowed squircle on front half (nz >= 0)
const P_BACK = 3.05; // Plush rounded squircle on rear half (nz < 0)
const BARREL_SWELL_X = 0.014; // +1.4% convex vertical barrel swell on sides
const BARREL_SWELL_Z = 0.010; // +1.0% convex vertical barrel swell on front/back
const BOT_CURVE_ZONE = 0.21; // Lush sweeping lower curve (~8.5 cm)

/**
 * Evaluates a point on the C1-continuous squircle cross-section for normalized box coords (nx, nz) in [-1, +1]^2.
 */
function evalSquircleXZ(nx: number, nz: number): [number, number] {
  const ax = Math.abs(nx);
  const az = Math.abs(nz);
  if (ax < 1e-6 && az < 1e-6) return [0, 0];
  const p = nz >= 0 ? P_FRONT : P_BACK;
  const maxNorm = Math.max(ax, az);
  const lpNorm = Math.pow(Math.pow(ax, p) + Math.pow(az, p), 1 / p);
  const radialScale = maxNorm / lpNorm;
  return [nx * radialScale, nz * radialScale];
}

/**
 * Shared analytical vertical profile scales (X, Z) for tY in [0, 1] along the main body height:
 * - At tY = 0..BOT_CURVE_ZONE: lush sweeping bottom curve
 * - At tY = BOT_CURVE_ZONE..1: subtle vertical convex barrel swell easing cleanly to 1.0 at top rim join (tY = 1)
 */
function evalVerticalProfile(tY: number): [number, number] {
  const clamped = Math.max(0, Math.min(1, tY));
  if (clamped < BOT_CURVE_ZONE) {
    const u = clamped / BOT_CURVE_ZONE;
    const arc = Math.sin(u * Math.PI * 0.5);
    return [
      0.79 + 0.21 * Math.pow(arc, 0.78),
      0.86 + 0.14 * Math.pow(arc, 0.78),
    ];
  }
  const midU = (clamped - BOT_CURVE_ZONE) / (1.0 - BOT_CURVE_ZONE);
  const swell = Math.sin(midU * Math.PI);
  return [1.0 + BARREL_SWELL_X * swell, 1.0 + BARREL_SWELL_Z * swell];
}

/**
 * Computes the EXACT analytical Z coordinate of the nightstand's curved outer front face
 * at any (x, yLocal) where yLocal in [0, bodyH].
 */
function evalOuterFrontZ(
  x: number,
  yLocal: number,
  bodyH: number,
  baseHW: number,
  baseHD: number
): number {
  const [scaleX, scaleZ] = evalVerticalProfile(yLocal / bodyH);
  const rx = baseHW * scaleX;
  const rz = baseHD * scaleZ;
  const u = Math.min(0.999, Math.abs(x) / rx);
  return rz * Math.pow(Math.max(0, 1.0 - Math.pow(u, P_FRONT)), 1.0 / P_FRONT);
}

/**
 * Generates a closed 2D THREE.Shape matching the exact C1-continuous squircle contour
 * with half-width `rx` and half-depth `rz` (mapped so shape +Y corresponds to world -Z after rotateX(-PI/2)).
 */
function createSquircleContourPath(rx: number, rz: number, steps = 80): THREE.Path {
  const path = new THREE.Path();
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const cx = Math.cos(theta);
    const cy = Math.sin(theta);
    // After geo.rotateX(-PI/2), shape (x, y) -> world (x, z = -y).
    // So shape y <= 0 maps to world z >= 0 (front half -> P_FRONT), shape y > 0 maps to world z < 0 (rear -> P_BACK)!
    const p = cy <= 0 ? P_FRONT : P_BACK;
    const denom = Math.pow(Math.pow(Math.abs(cx), p) + Math.pow(Math.abs(cy), p), 1 / p);
    const x = (cx / denom) * rx;
    const y = (cy / denom) * rz;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

/**
 * Builds the continuous plump squircle-barrel upholstered body (Y: 0..bodyH):
 * - Analytical exact outer bounds: mid-height barrel reaches exact (±w/2, ±d/2),
 *   top edge reaches exact (±baseHW, ±baseHD) flush with the thin raised upholstered top rim!
 * - Built-in smoothly carved front drawer pocket indented 1.4 cm parallel to the curved front face.
 */
function createContinuousSquircleBodyGeometry(
  baseHW: number,
  bodyH: number,
  baseHD: number,
  cavityW: number,
  cavityYMin: number,
  cavityYMax: number
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, 34, 26, 26);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const halfCavW = cavityW / 2;
  const drawerPocketDepth = 0.015;
  const fullW = baseHW * 2 * (1 + BARREL_SWELL_X);
  const fullD = baseHD * 2 * (1 + BARREL_SWELL_Z);

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) * 2; // [-1, +1]
    const ny = pos.getY(i) * 2; // [-1, +1]
    const nz = pos.getZ(i) * 2; // [-1, +1]

    const [sx, sz] = evalSquircleXZ(nx, nz);
    const tY = (ny + 1) * 0.5; // [0, 1]
    const y = tY * bodyH;
    const [scaleX, scaleZ] = evalVerticalProfile(tY);

    const x = sx * baseHW * scaleX;
    let z = sz * baseHD * scaleZ;

    // Carve built-in recessed drawer pocket directly into the curved front face
    if (nz > 0.94 && z > 0) {
      const edgeSoft = 0.007;
      const inX = 1.0 - smoothstep(halfCavW - edgeSoft, halfCavW + edgeSoft * 0.5, Math.abs(x));
      const inYLow = smoothstep(cavityYMin - edgeSoft * 0.5, cavityYMin + edgeSoft, y);
      const inYHigh = 1.0 - smoothstep(cavityYMax - edgeSoft, cavityYMax + edgeSoft * 0.5, y);
      const pocketMask = inX * inYLow * inYHigh;
      z -= pocketMask * drawerPocketDepth;
    }

    pos.setXYZ(i, x, y, z);

    const absNx = Math.abs(nx);
    const absNy = Math.abs(ny);
    const absNz = Math.abs(nz);
    if (absNy >= absNx && absNy >= absNz) {
      uv.setXY(i, (x / fullW + 0.5) * 1.4, (z / fullD + 0.5) * 1.4);
    } else if (absNz >= absNx) {
      uv.setXY(i, (x / fullW + 0.5) * 1.4, (y / bodyH) * 1.4);
    } else {
      uv.setXY(i, (z / fullD + 0.5) * 1.2, (y / bodyH) * 1.4);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the sleek, thin raised upholstered top rim wall (wall thickness ~1.25 cm) rising cleanly
 * above the recessed oak top plate, seamlessly flush with the outer squircle body contour.
 * Local Y spans [0, rimTotalH].
 */
function createThinSquircleTopRimGeometry(
  outerRX: number,
  outerRZ: number,
  rimThickness: number,
  rimTotalH: number
): THREE.BufferGeometry {
  const bevel = Math.min(0.0036, rimThickness * 0.28, rimTotalH * 0.25);

  const outerShape = new THREE.Shape(
    createSquircleContourPath(outerRX - bevel, outerRZ - bevel, 84).getPoints()
  );
  const innerHole = createSquircleContourPath(
    outerRX - rimThickness + bevel,
    outerRZ - rimThickness + bevel,
    84
  );
  outerShape.holes.push(innerHole);

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: Math.max(0.004, rimTotalH - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);

  // Align cleanly to Y in [0, rimTotalH] without distorting exact outer (outerRX, outerRZ)
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, 0);
  const actualH = bb.max.y - bb.min.y;
  if (actualH > 0) {
    geo.scale(1, rimTotalH / actualH, 1);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the recessed natural oak protective top plate following the exact inner squircle contour
 * of the thin upholstered rim. Local Y spans [0, plateH].
 */
function createSquircleOakTopGeometry(
  plateRX: number,
  plateRZ: number,
  plateH: number
): THREE.BufferGeometry {
  const bevel = 0.002;
  const shape = new THREE.Shape(
    createSquircleContourPath(plateRX - bevel, plateRZ - bevel, 84).getPoints()
  );

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, plateH - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, 0);
  const actualH = bb.max.y - bb.min.y;
  if (actualH > 0) {
    geo.scale(1, plateH / actualH, 1);
  }

  // Clean planar top UVs in [0, 1] so soft horizontal oak grain flows smoothly left-to-right
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (plateRX * 2) + 0.5, pos.getZ(i) / (plateRZ * 2) + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a curved front panel (used for BOTH the dark shadow-gap backing and the 2 push-to-open
 * upholstered drawer fronts) whose front & back surfaces conform 100% mathematically parallel
 * to the nightstand's curved outer front face `evalOuterFrontZ(x, y)`.
 *
 * Vertices are positioned directly in the nightstand body's local coordinate system (Y relative to body bottom).
 */
function createCurvedFrontPanelGeometry(
  panelW: number,
  yMinLocal: number,
  yMaxLocal: number,
  frontInsetFromOuter: number,
  thickness: number,
  edgeBevel: number,
  bodyH: number,
  baseHW: number,
  baseHD: number,
  segX = 18,
  segY = 6
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, segX, segY, 1);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const hw = panelW / 2;
  const hh = (yMaxLocal - yMinLocal) / 2;
  const yMid = (yMinLocal + yMaxLocal) / 2;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) * 2; // [-1, +1]
    const ny = pos.getY(i) * 2; // [-1, +1]
    const nz = pos.getZ(i) * 2; // [-1, +1] (+1 = front face, -1 = back face)

    // Soft pillowed bevel on the front outer edges of each upholstered drawer front
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const edgePullX = smoothstep(0.84, 1.0, ax);
    const edgePullY = smoothstep(0.80, 1.0, ay);
    const edgeRound = Math.max(edgePullX, edgePullY);

    const x = nx * hw;
    const y = yMid + ny * hh;

    // Exact outer curved front surface at this (x, y)
    const zOuter = evalOuterFrontZ(x, y, bodyH, baseHW, baseHD);

    // Front face sits cleanly recessed by `frontInsetFromOuter`, with gentle soft edge beveling
    const frontZ = zOuter - frontInsetFromOuter - edgeRound * edgeBevel;
    const backZ = zOuter - frontInsetFromOuter - thickness;
    const tZ = (nz + 1) * 0.5; // 0 = back, 1 = front
    const z = lerp(backZ, frontZ, tZ);

    pos.setXYZ(i, x, y, z);
    uv.setXY(i, (x / (baseHW * 2) + 0.5) * 1.4, (y / bodyH) * 1.4);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper for small rounded oak runner bars.
 */
function createRoundedRunnerBar(
  w: number,
  h: number,
  d: number,
  rXZ: number,
  bevel: number
): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.22, h * 0.35, d * 0.22);
  const hw = Math.max(0.005, (w - 2 * b) / 2);
  const hd = Math.max(0.005, (d - 2 * b) / 2);
  const r = Math.max(0.002, Math.min(rXZ - b, hw * 0.45, hd * 0.45));

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.absarc(hw - r, -hd + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hd - r);
  shape.absarc(hw - r, hd - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-hw + r, hd);
  shape.absarc(-hw + r, hd - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hd + r);
  shape.absarc(-hw + r, -hd + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, h - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(w / (bb.max.x - bb.min.x), h / (bb.max.y - bb.min.y), d / (bb.max.z - bb.min.z));
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one sculpted continuous natural oak sled/leg assembly positioned UNDERNEATH the
 * curved lower belly of the Nachtkast LIVSON No. 6 (inset inside the bowed outer sides,
 * with the domed front corner fin cradling the lower front-left/right corner just outside the drawers).
 */
function createNightstandOakSledGroup(
  side: -1 | 1,
  halfW: number,
  halfD: number,
  clearanceY: number,
  frontFinH: number,
  rearFinH: number,
  oakMat: THREE.Material
): THREE.Group {
  const sledGroup = new THREE.Group();
  sledGroup.name = `livson_nightstand_oak_sled_${side < 0 ? 'left' : 'right'}`;

  const rFoot = 0.0145;
  const rMid = 0.0130;
  const rTop = 0.0095;

  const makeFinMesh = (finH: number, name: string): THREE.Mesh => {
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(rFoot * 0.78, 0.0),
      new THREE.Vector2(rFoot * 0.96, 0.003),
      new THREE.Vector2(rFoot, 0.010),
      new THREE.Vector2(rMid, clearanceY + (finH - clearanceY) * 0.35),
      new THREE.Vector2(rTop, finH - rTop * 1.1),
    ];
    const domeSteps = 7;
    for (let i = 1; i <= domeSteps; i++) {
      const phi = (i / domeSteps) * (Math.PI / 2);
      pts.push(
        new THREE.Vector2(
          Math.max(0, Math.cos(phi) * rTop),
          finH - rTop * 1.1 + Math.sin(phi) * rTop * 1.1
        )
      );
    }
    const geo = new THREE.LatheGeometry(pts, 18);
    const mesh = new THREE.Mesh(geo, oakMat);
    mesh.name = name;
    return mesh;
  };

  // Tucked cleanly UNDERNEATH the curved lower belly (~5.6 cm inward from the bowed outer sides,
  // right outside the drawer corners, matching the official Swiss Sense studio & front close-up photos!)
  const finX = side * (halfW * 0.775); // ±20.5 cm (bowed outer side is ±26.5 cm)
  const runnerX = side * (halfW * 0.745); // ±19.7 cm — directly underneath the flat/curved bottom
  const frontZ = halfD * 0.825; // +17.3 cm — hugs the curved lower front corner flush
  const rearZ = -(halfD * 0.80); // -16.8 cm — tucked cleanly under the rear lower curve

  // Front vertical domed oak corner fin nestled into the curved lower front corner
  const frontFin = makeFinMesh(frontFinH, `${sledGroup.name}_front_fin`);
  frontFin.position.set(finX, 0, frontZ);
  sledGroup.add(frontFin);

  // Rear vertical domed oak corner fin tucked cleanly under rear corner
  const rearFin = makeFinMesh(rearFinH, `${sledGroup.name}_rear_fin`);
  rearFin.position.set(finX - side * 0.004, 0, rearZ);
  sledGroup.add(rearFin);

  // Continuous front-to-back sculpted oak sled runner directly UNDERNEATH the nightstand body
  const runnerLen = frontZ - rearZ + rFoot * 0.6;
  const runnerH = clearanceY + 0.005;
  const runnerW = rFoot * 1.9;
  const runnerGeo = createRoundedRunnerBar(runnerW, runnerH, runnerLen, 0.010, 0.005);
  const runnerMesh = new THREE.Mesh(runnerGeo, oakMat);
  runnerMesh.name = `${sledGroup.name}_runner`;
  runnerMesh.position.set(runnerX, runnerH / 2 + 0.0005, (frontZ + rearZ) / 2);
  sledGroup.add(runnerMesh);

  // Subtle inward-sweeping oak cradle feet directly underneath the front & rear lower curves
  const cradleW = 0.060;
  const cradleH = clearanceY + 0.006;
  const cradleD = 0.022;
  const cradleGeo = createRoundedRunnerBar(cradleW, cradleH, cradleD, 0.010, 0.005);

  const frontCradle = new THREE.Mesh(cradleGeo, oakMat);
  frontCradle.name = `${sledGroup.name}_front_cradle`;
  frontCradle.position.set(finX - side * 0.024, cradleH / 2 + 0.0005, frontZ - 0.006);
  sledGroup.add(frontCradle);

  const rearCradle = new THREE.Mesh(cradleGeo, oakMat);
  rearCradle.name = `${sledGroup.name}_rear_cradle`;
  rearCradle.position.set(finX - side * 0.024, cradleH / 2 + 0.0005, rearZ + 0.006);
  sledGroup.add(rearCradle);

  return sledGroup;
}

/**
 * Builds the lightweight wooden interior box of a sliding drawer (bottom, left, right & back walls)
 * sized strictly inside the nightstand cavity so it reveals cleanly when sliding open.
 */
function createDrawerInteriorBoxGroup(
  innerW: number,
  yMin: number,
  yMax: number,
  zFront: number,
  boxDepth: number,
  woodMat: THREE.Material,
  namePrefix: string
): THREE.Group {
  const boxGroup = new THREE.Group();
  boxGroup.name = `${namePrefix}_box`;

  const wallT = 0.010;
  const floorT = 0.008;
  const sideH = Math.max(0.03, (yMax - yMin) - 0.018);
  const yBottom = yMin + 0.006;
  const zCenter = zFront - boxDepth / 2;

  // Drawer bottom
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(innerW, floorT, boxDepth),
    woodMat
  );
  floorMesh.name = `${namePrefix}_bottom`;
  floorMesh.position.set(0, yBottom + floorT / 2, zCenter);
  boxGroup.add(floorMesh);

  // Left & right side walls
  const sideGeo = new THREE.BoxGeometry(wallT, sideH, boxDepth);
  for (const side of [-1, 1] as const) {
    const wall = new THREE.Mesh(sideGeo, woodMat);
    wall.name = `${namePrefix}_side_${side < 0 ? 'left' : 'right'}`;
    wall.position.set(side * (innerW / 2 - wallT / 2), yBottom + sideH / 2, zCenter);
    boxGroup.add(wall);
  }

  // Rear wall
  const backMesh = new THREE.Mesh(
    new THREE.BoxGeometry(innerW - 2 * wallT, sideH, wallT),
    woodMat
  );
  backMesh.name = `${namePrefix}_back`;
  backMesh.position.set(0, yBottom + sideH / 2, zFront - boxDepth + wallT / 2);
  boxGroup.add(backMesh);

  return boxGroup;
}

/**
 * Swiss Sense Nachtkast LIVSON No. 6 — 53 × 42 × 44.5 cm (Rivale Shell 196 / Natural Oak)
 *
 * Dimensionally accurate to the official Swiss Sense Nachtkast LIVSON No. 6 specifications & photos:
 * - Overall dimensions: 53 cm (W) × 42 cm (D) × 44.5 cm (H)
 * - Continuous plump upholstered squircle-barrel body (bowed convex sides, lush sweeping bottom curve,
 *   generously rounded corners)
 * - Slim raised upholstered top tray rim (~1.3 cm thin wall) rising ~9 mm clearly above the large
 *   recessed low-contrast natural oak protective top plate
 * - Curved push-to-open upholstered drawers (38% upper / 62% lower) and curved dark shadow-gap backing
 *   conforming 100% mathematically parallel to the curved front face
 * - Sculpted natural oak front-to-back sled runners with domed vertical corner fins
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-width/2, +width/2] (53.0 cm wide)
 * - Y spans [0, height] (44.5 cm tall; oak sleds flush on Y = 0)
 * - Z spans [-depth/2, +depth/2] (42.0 cm deep; drawers face +Z)
 */
export const nightstandLivsonNo6Prefab: AssetPrefabDefinition = {
  prefabId: 'nightstand_livson_no6',
  defaultLabel: 'Nachtkast Swiss Sense LIVSON No. 6 (53 × 42 × 44.5 cm)',
  defaultDimensions: {
    width: cm(53, 'user_supplied', 'Swiss Sense Nachtkast LIVSON No. 6 breedte 53 cm'),
    depth: cm(42, 'user_supplied', 'Swiss Sense Nachtkast LIVSON No. 6 diepte 42 cm'),
    height: cm(44.5, 'user_supplied', 'Swiss Sense Nachtkast LIVSON No. 6 hoogte 44.5 cm'),
  },
  build3D: ({ width, depth, height, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const { boucleMap, oakTopMap, oakLegMap } = getNightstandTextures();

    const boucleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: boucleMap,
      roughness: 0.93,
      metalness: 0.0,
    });
    const oakTopMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakTopMap,
      roughness: 0.80,
      metalness: 0.0,
    });
    const oakLegMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakLegMap,
      roughness: 0.80,
      metalness: 0.0,
    });
    const drawerInteriorMat = new THREE.MeshStandardMaterial({
      color: '#dfd3be',
      roughness: 0.88,
      metalness: 0.0,
    });
    const shadowGapMat = new THREE.MeshStandardMaterial({
      color: '#524d46',
      roughness: 0.96,
      metalness: 0.0,
    });
    const triggerMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    const sx = width / 0.53;
    const sz = depth / 0.42;
    const sy = height / 0.445;

    const clearanceY = 0.025 * sy; // ~2.5 cm floor clearance
    const rimRiseAboveOak = 0.009 * sy; // Thin fabric rim rises 9 mm clearly above wooden top plate!
    const rimWallThick = 0.013 * Math.min(sx, sz); // Slim 1.3 cm fabric rim thickness
    // End body cap 2.5 mm below the oak top surface (Y = 0.4335 m vs oak top Y = 0.436 m) so zero z-fighting!
    const bodyH = height - clearanceY - rimRiseAboveOak - 0.0025 * sy;

    // Analytical base half-extents so mid-height barrel reaches exact (±width/2, ±depth/2)
    // and top of body meets the thin raised upholstered rim seamlessly with zero step!
    const baseHW = (width / 2) / (1.0 + BARREL_SWELL_X);
    const baseHD = (depth / 2) / (1.0 + BARREL_SWELL_Z);

    // Drawer pocket strictly inside the curved front face
    const cavityW = width * 0.72; // ~38.2 cm drawer opening width
    const cavityYMinLocal = 0.056 * sy; // above plush sweeping bottom curve
    const cavityYMaxLocal = bodyH - 0.042 * sy; // clean upholstered top rail below rim
    const cavityH = cavityYMaxLocal - cavityYMinLocal;

    // 1. Continuous Plump Squircle-Barrel Upholstered Body (Y: 0.025..0.4335 m)
    const bodyGeo = createContinuousSquircleBodyGeometry(
      baseHW,
      bodyH,
      baseHD,
      cavityW,
      cavityYMinLocal,
      cavityYMaxLocal
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, boucleMat);
    bodyMesh.name = 'livson_nightstand_body';
    bodyMesh.position.set(0, clearanceY, 0);
    group.add(bodyMesh);

    // 2. Slim Raised Upholstered Top Rim (~1.3 cm thin wall) rising 9 mm above the oak top plate
    const rimOverlapBelow = 0.014 * sy;
    const rimTotalH = rimRiseAboveOak + rimOverlapBelow;
    const rimGeo = createThinSquircleTopRimGeometry(baseHW, baseHD, rimWallThick, rimTotalH);
    const rimMesh = new THREE.Mesh(rimGeo, boucleMat);
    rimMesh.name = 'livson_nightstand_top_rim';
    rimMesh.position.set(0, height - rimTotalH, 0);
    group.add(rimMesh);

    // 3. Recessed Low-Contrast Natural Oak Top Plate nestled 9 mm below the thin upholstered rim
    const plateH = 0.010 * sy;
    const plateRX = baseHW - rimWallThick + 0.0012;
    const plateRZ = baseHD - rimWallThick + 0.0012;
    const plateGeo = createSquircleOakTopGeometry(plateRX, plateRZ, plateH);
    const plateMesh = new THREE.Mesh(plateGeo, oakTopMat);
    plateMesh.name = 'livson_nightstand_oak_top';
    plateMesh.position.set(0, height - rimRiseAboveOak - plateH, 0);
    group.add(plateMesh);

    // 4. Curved Shadow-Gap Backing + 2 Interactive Sliding Push-to-Open Drawers (hover to open, click to pin)
    const gap = 0.005 * Math.min(sx, sy);

    const backingGeo = createCurvedFrontPanelGeometry(
      cavityW - 0.002,
      cavityYMinLocal + 0.001,
      cavityYMaxLocal - 0.001,
      0.0115 * sz,
      0.003 * sz,
      0.0,
      bodyH,
      baseHW,
      baseHD,
      18,
      6
    );
    const backingMesh = new THREE.Mesh(backingGeo, shadowGapMat);
    backingMesh.name = 'livson_nightstand_drawer_cavity';
    backingMesh.position.set(0, clearanceY, 0);
    group.add(backingMesh);

    const drawerW = cavityW - 2.2 * gap;
    const availH = cavityH - 3 * gap;
    const upperH = availH * 0.38;
    const lowerH = availH * 0.62;
    const drawerInset = 0.0032 * sz; // Uniform 3.2 mm recess parallel to curved outer front face!
    const drawerThick = 0.0082 * sz;
    const drawerBevel = 0.0032 * sz;
    const drawerSlideDist = 0.165 * sz; // Smooth 16.5 cm pull-out distance
    const drawerBoxDepth = 0.21 * sz;
    const drawerBoxInnerW = drawerW - 0.022 * sx;
    const drawerBoxFrontZ = evalOuterFrontZ(drawerBoxInnerW / 2, cavityYMinLocal + lowerH, bodyH, baseHW, baseHD) - 0.012 * sz;

    const lowerYMin = cavityYMinLocal + gap;
    const lowerYMax = lowerYMin + lowerH;
    const upperYMin = lowerYMax + gap;
    const upperYMax = upperYMin + upperH;

    const buildInteractiveDrawer = (
      subId: string,
      yMinLocal: number,
      yMaxLocal: number,
      segY: number
    ) => {
      const slideGroup = new THREE.Group();
      slideGroup.name = `livson_nightstand_${subId}_group`;
      slideGroup.position.set(0, clearanceY, 0);

      const frontGeo = createCurvedFrontPanelGeometry(
        drawerW,
        yMinLocal,
        yMaxLocal,
        drawerInset,
        drawerThick,
        drawerBevel,
        bodyH,
        baseHW,
        baseHD,
        18,
        segY
      );
      const frontMesh = new THREE.Mesh(frontGeo, boucleMat);
      frontMesh.name = `livson_nightstand_${subId}`;
      slideGroup.add(frontMesh);

      const innerBox = createDrawerInteriorBoxGroup(
        drawerBoxInnerW,
        yMinLocal,
        yMaxLocal,
        drawerBoxFrontZ,
        drawerBoxDepth,
        drawerInteriorMat,
        `livson_nightstand_${subId}`
      );
      slideGroup.add(innerBox);
      group.add(slideGroup);

      // Stationary invisible trigger zone over the closed drawer opening (excluded from shadows/inspector)
      const triggerH = yMaxLocal - yMinLocal;
      const triggerMesh = new THREE.Mesh(
        new THREE.BoxGeometry(drawerW, triggerH, 0.014 * sz),
        triggerMat
      );
      triggerMesh.name = `livson_nightstand_${subId}_trigger`;
      triggerMesh.userData.isInteractiveTrigger = true;
      triggerMesh.position.set(
        0,
        clearanceY + (yMinLocal + yMaxLocal) / 2,
        baseHD - 0.012 * sz
      );
      group.add(triggerMesh);

      registerInteractiveDoor?.({
        subId,
        pivots: [
          {
            group: slideGroup,
            closedAngle: 0,
            openAngle: 1,
            currentAngle: 0,
            onUpdate: (_angle, t) => {
              slideGroup.position.z = t * drawerSlideDist;
            },
          },
        ],
        triggerMeshes: [triggerMesh, frontMesh],
      });
    };

    buildInteractiveDrawer('drawer_upper', upperYMin, upperYMax, 5);
    buildInteractiveDrawer('drawer_lower', lowerYMin, lowerYMax, 6);

    // 5. Left & Right Sculpted Natural Oak Sled Runners tucked directly UNDERNEATH the lower curve
    const frontFinH = 0.114 * sy;
    const rearFinH = 0.095 * sy;
    for (const side of [-1, 1] as const) {
      const sled = createNightstandOakSledGroup(
        side,
        width / 2,
        depth / 2,
        clearanceY,
        frontFinH,
        rearFinH,
        oakLegMat
      );
      group.add(sled);
    }

    // 6. Exact ground-flush check (Y: 0.000..height)
    group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(group);
    if (Math.abs(bb.min.y) > 1e-4) {
      group.position.y -= bb.min.y;
    }

    return group;
  },
};

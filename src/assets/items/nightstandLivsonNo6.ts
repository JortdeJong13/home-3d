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

  // 2. Ultra-soft, low-contrast diorama oak grain for top plate (horizontal flowing ribbons along U)
  const oakTopData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const warp1 = periodicNoise2D(u * 3, v * 6, 3, 6, 71);
      const warp2 = periodicNoise2D(u * 6, v * 12, 6, 12, 97);
      const ringCoord = v * 7.5 + warp1 * 1.8 + warp2 * 0.4 + Math.sin(u * Math.PI * 2) * 0.2;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.16, 0.72, ringBand);

      // Very close light/dark shades (#dec8a8 -> #d5bc98, zero harsh pores — matches diningTableOak.ts)
      const idx = (py * TEX_SIZE + px) * 4;
      oakTopData[idx] = Math.round(lerp(222, 213, latewood));
      oakTopData[idx + 1] = Math.round(lerp(200, 188, latewood));
      oakTopData[idx + 2] = Math.round(lerp(168, 152, latewood));
      oakTopData[idx + 3] = 255;
    }
  }

  // 3. Ultra-soft, low-contrast diorama oak grain for legs (vertical along V)
  const oakLegData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const warp1 = periodicNoise2D(u * 4, v * 2, 4, 2, 107);
      const warp2 = periodicNoise2D(u * 8, v * 4, 8, 4, 149);
      const ringCoord = u * 7.5 + warp1 * 1.6 + warp2 * 0.35 + Math.sin(v * Math.PI * 2) * 0.15;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.16, 0.72, ringBand);

      const idx = (py * TEX_SIZE + px) * 4;
      oakLegData[idx] = Math.round(lerp(222, 213, latewood));
      oakLegData[idx + 1] = Math.round(lerp(199, 188, latewood));
      oakLegData[idx + 2] = Math.round(lerp(166, 152, latewood));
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

/**
 * Evaluates a point on the plump squircle cross-section (bowed convex sides + generous rounded corners)
 * for normalized box coords (nx, nz) in [-1, +1]^2.
 * Returns normalized (sx, sz) in [-1, +1]^2 where:
 * - Left/right sides gently bow outward (NOT flat planes!)
 * - All four vertical corners sweep generously like the real Swiss Sense Nachtkast LIVSON No. 6
 */
function evalSquircleXZ(nx: number, nz: number): [number, number] {
  const ax = Math.abs(nx);
  const az = Math.abs(nz);
  if (ax < 1e-6 && az < 1e-6) return [0, 0];

  // Radial projection from square [-1, 1]^2 onto a plump superellipse (|x|^p + |z|^p = 1)
  // Using p = 3.1 gives genuinely bowed convex sides and plush, continuous rounded corners!
  // Slightly fuller front-center flatness (p = 3.5 for nz > 0) so the recessed drawers nestle cleanly.
  const p = nz > 0 ? lerp(3.1, 3.5, smoothstep(0.0, 0.85, nz)) : 3.05;
  const maxNorm = Math.max(ax, az);
  const lpNorm = Math.pow(Math.pow(ax, p) + Math.pow(az, p), 1 / p);
  const radialScale = maxNorm / lpNorm;

  return [nx * radialScale, nz * radialScale];
}

/**
 * Builds ONE single, continuous, plump upholstered squircle-barrel body for the Nachtkast LIVSON No. 6:
 * - Genuinely convex bowed sides & generously rounded corners (no flat side slabs, no separate bezel wings!)
 * - Plush sweeping bottom curve rising smoothly from the oak sleds into the sides & front
 * - Soft pillowed top lip with a built-in recessed top tray pocket for the oak plate
 * - Built-in smoothly recessed front drawer pocket carved directly into the front face
 * Exact bounding box: X in [-w/2, +w/2], Y in [0, h], Z in [-d/2, +d/2].
 */
function createContinuousSquircleBodyGeometry(
  w: number,
  h: number,
  d: number,
  cavityW: number,
  cavityYMin: number,
  cavityYMax: number,
  topRimInset: number
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, 56, 44, 44);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const hw = w / 2;
  const hd = d / 2;
  const halfCavW = cavityW / 2;
  const topTrayDepth = 0.009;
  const drawerPocketDepth = 0.014;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) * 2; // [-1, +1]
    const ny = pos.getY(i) * 2; // [-1, +1]
    const nz = pos.getZ(i) * 2; // [-1, +1]

    // 1. Plump bowed-side squircle plan-view shape
    const [sx, sz] = evalSquircleXZ(nx, nz);

    // 2. Vertical profile (0 = bottom, 1 = top):
    //    - Lush ~7.2 cm sweeping bottom curve (matches rounded bottom in product hero photo!)
    //    - Subtle ~1.6% vertical convex barrel swell so sides are softly pillowed vertically too
    //    - Soft ~2.2 cm pillowed top shoulder framing the recessed oak plate
    const tY = (ny + 1) * 0.5; // [0, 1]
    let y = tY * h;

    const botZone = 0.21; // ~8.8 cm bottom sweep
    const topZone = 0.085; // ~3.5 cm top shoulder
    let profileScaleX = 1.0;
    let profileScaleZ = 1.0;

    if (tY < botZone) {
      const u = tY / botZone; // 0 at bottom, 1 at full girth
      const arc = Math.sin(u * Math.PI * 0.5);
      // Generous bottom tuck on sides (X) & clean softer bottom tuck on front/rear (Z)
      profileScaleX = 0.78 + 0.22 * Math.pow(arc, 0.78);
      profileScaleZ = 0.85 + 0.15 * Math.pow(arc, 0.78);
    } else if (tY > 1.0 - topZone) {
      const u = (1.0 - tY) / topZone; // 0 at top edge, 1 at shoulder base
      const arc = Math.sin(u * Math.PI * 0.5);
      profileScaleX = 0.935 + 0.065 * Math.pow(arc, 0.75);
      profileScaleZ = 0.935 + 0.065 * Math.pow(arc, 0.75);
    } else {
      // Subtle vertical barrel pillowing along the main height (sides never look ruler-flat)
      const midU = (tY - botZone) / (1.0 - botZone - topZone);
      const swell = Math.sin(midU * Math.PI);
      profileScaleX = 1.0 + 0.015 * swell;
      profileScaleZ = 1.0 + 0.010 * swell;
    }

    let x = sx * hw * profileScaleX;
    let z = sz * hd * profileScaleZ;

    // 3. Carve built-in recessed top tray pocket on the top face (ny near +1) inside the upholstered rim
    if (ny > 0.96) {
      const radialSquircle = Math.pow(
        Math.pow(Math.abs(sx), 3.1) + Math.pow(Math.abs(sz), 3.1),
        1 / 3.1
      );
      const rimStart = 1.0 - topRimInset / Math.min(hw, hd);
      const trayMask = 1.0 - smoothstep(rimStart - 0.07, rimStart + 0.02, radialSquircle);
      y -= trayMask * topTrayDepth;
    }

    // 4. Carve built-in recessed drawer pocket cleanly into the front face (nz near +1)
    if (nz > 0.92 && z > 0) {
      const edgeSoft = 0.008;
      const inX = 1.0 - smoothstep(halfCavW - edgeSoft, halfCavW + edgeSoft * 0.5, Math.abs(x));
      const inYLow = smoothstep(cavityYMin - edgeSoft * 0.5, cavityYMin + edgeSoft, y);
      const inYHigh = 1.0 - smoothstep(cavityYMax - edgeSoft, cavityYMax + edgeSoft * 0.5, y);
      const pocketMask = inX * inYLow * inYHigh;
      z -= pocketMask * drawerPocketDepth;
    }

    pos.setXYZ(i, x, y, z);

    // Clean wrap-around UVs so bouclé texture has uniform scale across front, bowed sides & top
    const absNx = Math.abs(nx);
    const absNy = Math.abs(ny);
    const absNz = Math.abs(nz);
    if (absNy >= absNx && absNy >= absNz) {
      uv.setXY(i, (x / w + 0.5) * 1.4, (z / d + 0.5) * 1.4);
    } else if (absNz >= absNx) {
      uv.setXY(i, (x / w + 0.5) * 1.4, (y / h) * 1.4);
    } else {
      uv.setXY(i, (z / d + 0.5) * 1.2, (y / h) * 1.4);
    }
  }

  // Exact outer normalization: X in [-w/2, +w/2], Y in [0, h], Z in [-d/2, +d/2]
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(w / (bb.max.x - bb.min.x), h / (bb.max.y - bb.min.y), d / (bb.max.z - bb.min.z));
  geo.computeBoundingBox();
  const bb2 = geo.boundingBox!;
  geo.translate(-(bb2.min.x + bb2.max.x) / 2, -bb2.min.y, -(bb2.min.z + bb2.max.z) / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the recessed natural oak top plate following the EXACT same squircle contour as the
 * upholstered top rim so it nests seamlessly inside the raised rim with zero corner mismatch.
 */
function createSquircleOakTopGeometry(
  plateW: number,
  plateH: number,
  plateD: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = 64;
  const hw = plateW / 2;
  const hd = plateD / 2;

  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const cx = Math.cos(theta);
    const cz = Math.sin(theta);
    // Superellipse matching evalSquircleXZ (p = 3.15)
    const p = 3.15;
    const denom = Math.pow(Math.pow(Math.abs(cx), p) + Math.pow(Math.abs(cz), p), 1 / p);
    const x = (cx / denom) * hw;
    const y = (cz / denom) * hd;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const bevel = 0.0025;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, plateH - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(
    plateW / (bb.max.x - bb.min.x),
    plateH / (bb.max.y - bb.min.y),
    plateD / (bb.max.z - bb.min.z)
  );
  geo.center();

  // Clean planar top UVs in [0, 1] so horizontal oak grain flows cleanly left-to-right
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / plateW + 0.5, pos.getZ(i) / plateD + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a softly pillowed upholstered push-to-open drawer front panel with rounded corners.
 */
function createDrawerFrontGeometry(
  w: number,
  h: number,
  d: number,
  rTop: number,
  rBot: number
): THREE.BufferGeometry {
  const b = Math.min(0.0045, d * 0.28);
  const iw = Math.max(0.01, w - 2 * b);
  const ih = Math.max(0.01, h - 2 * b);
  const hw = iw / 2;
  const hh = ih / 2;
  const rt = Math.max(0.002, Math.min(rTop - b, hw * 0.4, hh * 0.4));
  const rb = Math.max(0.002, Math.min(rBot - b, hw * 0.4, hh * 0.4));

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rb, -hh);
  shape.lineTo(hw - rb, -hh);
  shape.absarc(hw - rb, -hh + rb, rb, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hh - rt);
  shape.absarc(hw - rt, hh - rt, rt, 0, Math.PI / 2, false);
  shape.lineTo(-hw + rt, hh);
  shape.absarc(-hw + rt, hh - rt, rt, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hh + rb);
  shape.absarc(-hw + rb, -hh + rb, rb, Math.PI, Math.PI * 1.5, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, d - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(w / (bb.max.x - bb.min.x), h / (bb.max.y - bb.min.y), d / (bb.max.z - bb.min.z));
  geo.center();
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
 * Builds one sculpted continuous natural oak sled/leg assembly tucked snugly into the lower
 * squircle curve of either the left (-1) or right (+1) side of the Nachtkast LIVSON No. 6.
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

  const rFoot = 0.016;
  const rMid = 0.014;
  const rTop = 0.010;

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

  // Position corner legs along the exact squircle corner curve so they hug the rounded belly seamlessly
  const [sqX, sqZ] = evalSquircleXZ(0.84, 0.84);
  const legX = side * (halfW * sqX - 0.004);
  const frontZ = halfD * sqZ + 0.004;
  const rearZ = -(halfD * sqZ - 0.002);

  // Front vertical domed oak corner fin wrapping smoothly into the lower rounded front corner
  const frontFin = makeFinMesh(frontFinH, `${sledGroup.name}_front_fin`);
  frontFin.position.set(legX, 0, frontZ);
  sledGroup.add(frontFin);

  // Rear vertical domed oak corner fin
  const rearFin = makeFinMesh(rearFinH, `${sledGroup.name}_rear_fin`);
  rearFin.position.set(legX, 0, rearZ);
  sledGroup.add(rearFin);

  // Continuous front-to-back sculpted oak sled runner connecting front & rear legs under the side curve
  const runnerLen = frontZ - rearZ + rFoot * 0.7;
  const runnerH = clearanceY + 0.006;
  const runnerW = rFoot * 1.7;
  const runnerGeo = createRoundedRunnerBar(runnerW, runnerH, runnerLen, 0.010, 0.005);
  const runnerMesh = new THREE.Mesh(runnerGeo, oakMat);
  runnerMesh.name = `${sledGroup.name}_runner`;
  runnerMesh.position.set(legX - side * 0.005, runnerH / 2 + 0.001, (frontZ + rearZ) / 2);
  sledGroup.add(runnerMesh);

  // Subtle inward-sweeping oak cradle feet following the plush lower curve of the front & rear corners
  const cradleW = 0.056;
  const cradleH = clearanceY + 0.007;
  const cradleD = 0.022;
  const cradleGeo = createRoundedRunnerBar(cradleW, cradleH, cradleD, 0.010, 0.005);

  const frontCradle = new THREE.Mesh(cradleGeo, oakMat);
  frontCradle.name = `${sledGroup.name}_front_cradle`;
  frontCradle.position.set(legX - side * 0.022, cradleH / 2 + 0.001, frontZ - 0.005);
  sledGroup.add(frontCradle);

  const rearCradle = new THREE.Mesh(cradleGeo, oakMat);
  rearCradle.name = `${sledGroup.name}_rear_cradle`;
  rearCradle.position.set(legX - side * 0.022, cradleH / 2 + 0.001, rearZ + 0.005);
  sledGroup.add(rearCradle);

  return sledGroup;
}

/**
 * Swiss Sense Nachtkast LIVSON No. 6 — 53 × 42 × 44.5 cm (Rivale Shell 196 / Natural Oak)
 *
 * Dimensionally accurate to the official Swiss Sense Nachtkast LIVSON No. 6 specifications & photos:
 * - Overall dimensions: 53 cm (W) × 42 cm (D) × 44.5 cm (H)
 * - Continuous plump upholstered squircle-barrel body (genuinely bowed convex sides, lush sweeping
 *   bottom curve, generously rounded vertical corners — zero flat side slabs or protruding corner seams)
 * - Recessed low-contrast natural oak protective top plate matching the exact squircle top rim contour
 * - Built-in recessed front drawer pocket with 2 handleless push-to-open upholstered drawers
 *   (shallower upper drawer ~38%, taller lower drawer ~62%) & crisp shadow gaps
 * - Sculpted natural oak front-to-back sled runners with domed vertical corner fins tucked into the curve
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
  build3D: ({ width, depth, height }) => {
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
      roughness: 0.87,
      metalness: 0.0,
    });
    const oakLegMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakLegMap,
      roughness: 0.87,
      metalness: 0.0,
    });
    const shadowGapMat = new THREE.MeshStandardMaterial({
      color: '#524d46',
      roughness: 0.96,
      metalness: 0.0,
    });

    const sx = width / 0.53;
    const sz = depth / 0.42;
    const sy = height / 0.445;

    const clearanceY = 0.025 * sy; // ~2.5 cm floor clearance
    const bodyH = height - clearanceY; // 42.0 cm upholstered squircle body
    const topRimInset = 0.024 * Math.min(sx, sz);

    // Drawer pocket strictly inside the flat central front region, well inside the bowed rounded corners!
    const cavityW = width * 0.715; // ~37.9 cm (7.55 cm plush curved upholstered cheeks on each side)
    const cavityYMinLocal = 0.056 * sy; // above plush sweeping bottom curve
    const cavityYMaxLocal = bodyH - 0.052 * sy; // below pillowed top shoulder
    const cavityH = cavityYMaxLocal - cavityYMinLocal; // ~31.2 cm
    const cavityCenterY = clearanceY + (cavityYMinLocal + cavityYMaxLocal) / 2;

    // 1. Single Continuous Plump Squircle-Barrel Upholstered Body (Y: 0.025..0.445 m)
    const bodyGeo = createContinuousSquircleBodyGeometry(
      width,
      bodyH,
      depth,
      cavityW,
      cavityYMinLocal,
      cavityYMaxLocal,
      topRimInset
    );
    const bodyMesh = new THREE.Mesh(bodyGeo, boucleMat);
    bodyMesh.name = 'livson_nightstand_body';
    bodyMesh.position.set(0, clearanceY, 0);
    group.add(bodyMesh);

    // 2. Recessed Natural Oak Protective Top Plate matching the exact squircle top rim contour
    const plateW = width * 0.935 - 2 * topRimInset;
    const plateD = depth * 0.935 - 2 * topRimInset;
    const plateH = 0.010 * sy;
    const plateGeo = createSquircleOakTopGeometry(plateW, plateH, plateD);
    const plateMesh = new THREE.Mesh(plateGeo, oakTopMat);
    plateMesh.name = 'livson_nightstand_oak_top';
    plateMesh.position.set(0, height - 0.0042 * sy - plateH / 2, 0);
    group.add(plateMesh);

    // 3. Recessed Shadow-Gap Backing + 2 Push-to-Open Upholstered Drawers inside the carved front pocket
    const gap = 0.005 * Math.min(sx, sy);

    const backingGeo = new THREE.BoxGeometry(cavityW - 0.004, cavityH - 0.004, 0.003);
    const backingMesh = new THREE.Mesh(backingGeo, shadowGapMat);
    backingMesh.name = 'livson_nightstand_drawer_cavity';
    backingMesh.position.set(0, cavityCenterY, depth / 2 - 0.0125 * sz);
    group.add(backingMesh);

    const drawerW = cavityW - 2.2 * gap;
    const availH = cavityH - 3 * gap;
    const upperH = availH * 0.38;
    const lowerH = availH * 0.62;
    const drawerThick = 0.009 * sz;
    const drawerZ = depth / 2 - drawerThick / 2 - 0.0032 * sz;

    const lowerCenterY = cavityCenterY - cavityH / 2 + gap + lowerH / 2;
    const upperCenterY = cavityCenterY + cavityH / 2 - gap - upperH / 2;

    const upperGeo = createDrawerFrontGeometry(drawerW, upperH, drawerThick, 0.006 * sx, 0.004 * sx);
    const upperMesh = new THREE.Mesh(upperGeo, boucleMat);
    upperMesh.name = 'livson_nightstand_drawer_upper';
    upperMesh.position.set(0, upperCenterY, drawerZ);
    group.add(upperMesh);

    const lowerGeo = createDrawerFrontGeometry(drawerW, lowerH, drawerThick, 0.004 * sx, 0.012 * sx);
    const lowerMesh = new THREE.Mesh(lowerGeo, boucleMat);
    lowerMesh.name = 'livson_nightstand_drawer_lower';
    lowerMesh.position.set(0, lowerCenterY, drawerZ);
    group.add(lowerMesh);

    // 4. Left & Right Sculpted Natural Oak Sled Runners tucked into the curved lower corners
    const frontFinH = 0.122 * sy;
    const rearFinH = 0.104 * sy;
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

    // 5. Exact ground-flush check (Y: 0.000..height)
    group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(group);
    if (Math.abs(bb.min.y) > 1e-4) {
      group.position.y -= bb.min.y;
    }

    return group;
  },
};

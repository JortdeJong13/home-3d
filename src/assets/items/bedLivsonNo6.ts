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

interface LivsonTextureSet {
  boucleMap: THREE.DataTexture;
  oakMap: THREE.DataTexture;
  topperTopMap: THREE.DataTexture;
  topperSideMap: THREE.DataTexture;
  duvetMap: THREE.DataTexture;
  throwMap: THREE.DataTexture;
  badgeMap: THREE.DataTexture;
}

let cachedTextures: LivsonTextureSet | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  width: number,
  height: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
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
 * Generates soft, low-contrast procedural textures faithful to the Swiss Sense LIVSON No. 6:
 * - Rivale Shell 196 warm cream-oatmeal bouclé-chenille upholstery
 * - Natural light oak grain for the sculpted corner legs
 * - Crisp white diamond-quilted topper surface & vertically fluted side border
 * - Warm stone-greige matte cotton duvet & chunky oatmeal knit throw
 * - Cognac leather "livson | no6" brand badge
 */
function getLivsonTextures(): LivsonTextureSet {
  if (cachedTextures) return cachedTextures;

  // 1. Rivale Shell 196 warm cream-oatmeal bouclé-chenille upholstery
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

      // Soft warm shell-cream (#dad3c7 -> #efeae0)
      const idx = (py * TEX_SIZE + px) * 4;
      boucleData[idx] = Math.round(lerp(214, 238, t));
      boucleData[idx + 1] = Math.round(lerp(207, 232, t));
      boucleData[idx + 2] = Math.round(lerp(195, 221, t));
      boucleData[idx + 3] = 255;
    }
  }

  // 2. Natural light oak wood grain (vertical along V)
  const oakData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const warpA = periodicNoise2D(u * 6, v * 3, 6, 3, 107);
      const warpB = periodicNoise2D(u * 14, v * 6, 14, 6, 149);
      const ringCoord = u * 10.0 + warpA * 1.45 + warpB * 0.35 + Math.sin(v * Math.PI * 2) * 0.18;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.18, 0.72, ringBand);
      const pore = hash2(px, py, 191) * 0.08;
      const t = Math.min(1, latewood * 0.92 + pore);

      // Warm natural European oak (#dec8a4 -> #bfa37a)
      const idx = (py * TEX_SIZE + px) * 4;
      oakData[idx] = Math.round(lerp(222, 191, t));
      oakData[idx + 1] = Math.round(lerp(200, 163, t));
      oakData[idx + 2] = Math.round(lerp(164, 122, t));
      oakData[idx + 3] = 255;
    }
  }

  // 3. Rivale Shell matched diamond-quilted topper top surface (same warm cream-oatmeal tone as mattress & headboard)
  const topperTopData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const d1 = Math.abs(fract((u + v) * 8.0) - 0.5) * 2.0;
      const d2 = Math.abs(fract((u - v + 4.0) * 8.0) - 0.5) * 2.0;
      const seam = 1.0 - smoothstep(0.0, 0.12, Math.min(d1, d2));
      const puff = Math.sin(d1 * Math.PI * 0.5) * Math.sin(d2 * Math.PI * 0.5);
      const weave = periodicNoise2D(u * 32, v * 32, 32, 32, 83) * 0.04;
      const shade = 0.94 + puff * 0.05 + weave - seam * 0.05;

      // Exact Rivale Shell warm cream-oatmeal palette matching boucleMap (~226, 220, 208)
      const idx = (py * TEX_SIZE + px) * 4;
      topperTopData[idx] = Math.round(Math.min(255, 236 * shade));
      topperTopData[idx + 1] = Math.round(Math.min(255, 230 * shade));
      topperTopData[idx + 2] = Math.round(Math.min(255, 217 * shade));
      topperTopData[idx + 3] = 255;
    }
  }

  // 4. Rivale Shell matched softly fluted topper side border (unified color with mattress & box)
  const topperSideData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const flute = Math.sin(u * Math.PI * 2 * 32) * 0.5 + 0.5;
      const weave = periodicNoise2D(u * 28, v * 28, 28, 28, 97) * 0.05;
      const edgeDark = v < 0.08 || v > 0.92 ? 0.96 : 1.0;
      const shade = (0.93 + flute * 0.05 + weave) * edgeDark;

      const idx = (py * TEX_SIZE + px) * 4;
      topperSideData[idx] = Math.round(Math.min(255, 236 * shade));
      topperSideData[idx + 1] = Math.round(Math.min(255, 230 * shade));
      topperSideData[idx + 2] = Math.round(Math.min(255, 217 * shade));
      topperSideData[idx + 3] = 255;
    }
  }

  // 5. Soft warm stone-greige matte cotton duvet (matching Livson No. 6 hero styling)
  const duvetData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const softFold = periodicNoise2D(u * 4, v * 4, 4, 4, 211);
      const fineWeave = periodicNoise2D(u * 48, v * 48, 48, 48, 239);
      const t = softFold * 0.55 + fineWeave * 0.45;

      // Soft warm greige-taupe (#c9c1b6 -> #dbd4ca)
      const idx = (py * TEX_SIZE + px) * 4;
      duvetData[idx] = Math.round(lerp(202, 220, t));
      duvetData[idx + 1] = Math.round(lerp(195, 213, t));
      duvetData[idx + 2] = Math.round(lerp(185, 203, t));
      duvetData[idx + 3] = 255;
    }
  }

  // 6. Chunky oatmeal-cream ribbed knit throw blanket
  const throwData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const rib = Math.sin(u * Math.PI * 2 * 24) * 0.5 + 0.5;
      const knitStitch = Math.sin(v * Math.PI * 2 * 40 + (Math.floor(u * 48) % 2) * Math.PI) * 0.5 + 0.5;
      const softVar = periodicNoise2D(u * 10, v * 10, 10, 10, 277);
      const t = rib * 0.48 + knitStitch * 0.24 + softVar * 0.28;

      // Warm cream-oatmeal (#dcd4c6 -> #f0eae0)
      const idx = (py * TEX_SIZE + px) * 4;
      throwData[idx] = Math.round(lerp(218, 240, t));
      throwData[idx + 1] = Math.round(lerp(211, 234, t));
      throwData[idx + 2] = Math.round(lerp(198, 224, t));
      throwData[idx + 3] = 255;
    }
  }

  // 7. Cognac leather "livson | no6" stitched brand tag (128 × 48)
  const bw = 128;
  const bh = 48;
  const badgeData = new Uint8Array(bw * bh * 4);
  for (let py = 0; py < bh; py++) {
    const v = py / bh;
    for (let px = 0; px < bw; px++) {
      const u = px / bw;
      const grain = hash2(px, py, 313) * 0.14;
      // Subtle stitched border and dark debossed logo bar cues
      const nearBorder =
        (px >= 4 && px <= bw - 5 && (py === 4 || py === bh - 5) && (px % 4 < 2)) ||
        (py >= 4 && py <= bh - 5 && (px === 4 || px === bw - 5) && (py % 4 < 2));
      const dividerBar = px >= 92 && px <= 94 && py >= 12 && py <= bh - 12;
      const wordCue = py >= 18 && py <= 30 && px >= 16 && px <= 82 && ((px - 16) % 11 < 6);
      const numCue = py >= 17 && py <= 31 && px >= 100 && px <= 116 && ((py - 17) % 5 < 3);

      let darken = grain;
      if (nearBorder) darken += 0.18;
      if (dividerBar || wordCue || numCue) darken += 0.30;

      const idx = (py * bw + px) * 4;
      const scale = Math.max(0.45, 1.0 - darken);
      badgeData[idx] = Math.round(148 * scale);
      badgeData[idx + 1] = Math.round(92 * scale);
      badgeData[idx + 2] = Math.round(52 * scale);
      badgeData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    boucleMap: createDataTexture(boucleData, TEX_SIZE, TEX_SIZE, 2.5, 2.5),
    oakMap: createDataTexture(oakData, TEX_SIZE, TEX_SIZE, 1, 1),
    topperTopMap: createDataTexture(topperTopData, TEX_SIZE, TEX_SIZE, 2.2, 3.0),
    topperSideMap: createDataTexture(topperSideData, TEX_SIZE, TEX_SIZE, 4.0, 1.0),
    duvetMap: createDataTexture(duvetData, TEX_SIZE, TEX_SIZE, 2.0, 2.0),
    throwMap: createDataTexture(throwData, TEX_SIZE, TEX_SIZE, 2.2, 1.4),
    badgeMap: createDataTexture(badgeData, bw, bh, 1, 1),
  };
  return cachedTextures;
}

/**
 * Creates a rounded horizontal box (rounded vertical corners in XZ + soft top/bottom bevel)
 * normalized to exact outer dimensions (w × h × d), centered at (0, 0, 0).
 */
function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadiusXZ: number,
  bevelRadius: number,
  bevelSegments = 4
): THREE.BufferGeometry {
  const b = Math.min(bevelRadius, w * 0.2, h * 0.35, d * 0.2);
  const iw = Math.max(0.01, w - 2 * b);
  const ih = Math.max(0.01, h - 2 * b);
  const id = Math.max(0.01, d - 2 * b);
  const r = Math.min(Math.max(0.004, cornerRadiusXZ - b), iw * 0.45, id * 0.45);
  const hw = iw / 2;
  const hd = id / 2;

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
    depth: ih,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();

  // Normalize to exact (w, h, d) and clean planar/box-projected UVs in metres
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const sx = w / (bb.max.x - bb.min.x);
  const sy = h / (bb.max.y - bb.min.y);
  const sz = d / (bb.max.z - bb.min.z);
  geo.scale(sx, sy, sz);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the signature Swiss Sense LIVSON No. 6 slim sculpted headboard:
 * - Sleek thickness (~10.5 cm)
 * - Generously rounded top-left & top-right corners in the front (X-Y) plane
 * - Full-depth softly rounded bullnose/cushion profile in the depth (Z) dimension across
 *   both the top edge (Y-Z) and left/right side edges (X-Z), with a deeper cushion curve
 *   on the front face and a cleaner, flatter back against the wall.
 * Exact bounding box: X in [-w/2, +w/2], Y in [0, h], Z in [-d/2, +d/2].
 */
function createLivsonHeadboardGeometry(
  w: number,
  h: number,
  d: number,
  topCornerRadius: number,
  bottomCornerRadius: number
): THREE.BufferGeometry {
  // Full-thickness smooth rounding across the depth dimension (bevel ≈ 46% of depth -> continuous pillowed curve)
  const bZ = d * 0.46;
  const bXY = Math.min(d * 0.44, w * 0.08, h * 0.08);
  const iw = w - 2 * bXY;
  const ih = h - 2 * bXY;
  const id = Math.max(0.006, d - 2 * bZ);
  const hw = iw / 2;
  const hh = ih / 2;
  const rTop = Math.min(Math.max(0.02, topCornerRadius - bXY), hw * 0.45, ih * 0.45);
  const rBot = Math.min(Math.max(0.006, bottomCornerRadius - bXY), hw * 0.2, ih * 0.15);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rBot, -hh);
  shape.lineTo(hw - rBot, -hh);
  shape.absarc(hw - rBot, -hh + rBot, rBot, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hh - rTop);
  shape.absarc(hw - rTop, hh - rTop, rTop, 0, Math.PI / 2, false);
  shape.lineTo(-hw + rTop, hh);
  shape.absarc(-hw + rTop, hh - rTop, rTop, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hh + rBot);
  shape.absarc(-hw + rBot, -hh + rBot, rBot, Math.PI, Math.PI * 1.5, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: id,
    bevelEnabled: true,
    bevelThickness: bZ,
    bevelSize: bXY,
    bevelSegments: 12,
    curveSegments: 16,
  });
  geo.center();

  // Exact normalization to X: [-w/2, +w/2], Y: [0, h], Z: [-d/2, +d/2]
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(w / (bb.max.x - bb.min.x), h / (bb.max.y - bb.min.y), d / (bb.max.z - bb.min.z));
  geo.computeBoundingBox();
  const bb2 = geo.boundingBox!;
  geo.translate(-(bb2.min.x + bb2.max.x) / 2, -bb2.min.y, -(bb2.min.z + bb2.max.z) / 2);

  // Sculpt asymmetric pillow depth: cleaner wall-facing back (-Z), deeper smooth cushion curve on front (+Z)
  const pos = geo.getAttribute('position');
  const halfD = d / 2;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, (z + halfD) / d)); // 0 = back wall, 1 = front face
    const uCurved = Math.pow(u, 1.32); // shifts outer seam toward back -> deeper, softer front bullnose
    pos.setZ(i, -halfD + uCurved * d);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth inset welt/piping trim tube tracing the rounded-top-corner contour
 * on the front face of the LIVSON No. 6 headboard.
 */
function createHeadboardPipingGeometry(
  w: number,
  h: number,
  topCornerRadius: number,
  inset: number,
  tubeRadius: number,
  yOffset: number,
  zPos: number
): THREE.BufferGeometry {
  const hw = w / 2 - inset;
  const rTop = Math.max(0.02, topCornerRadius - inset);
  const yBot = yOffset + inset;
  const yTop = yOffset + h - inset;

  const path = new THREE.CurvePath<THREE.Vector3>();
  // Left vertical
  path.add(new THREE.LineCurve3(new THREE.Vector3(-hw, yBot, zPos), new THREE.Vector3(-hw, yTop - rTop, zPos)));

  // Top-left quarter arc
  const arcSteps = 10;
  let prev = new THREE.Vector3(-hw, yTop - rTop, zPos);
  for (let i = 1; i <= arcSteps; i++) {
    const a = Math.PI - (i / arcSteps) * (Math.PI / 2);
    const next = new THREE.Vector3(-hw + rTop + Math.cos(a) * rTop, yTop - rTop + Math.sin(a) * rTop, zPos);
    path.add(new THREE.LineCurve3(prev, next));
    prev = next;
  }

  // Top horizontal
  const topRightStart = new THREE.Vector3(hw - rTop, yTop, zPos);
  path.add(new THREE.LineCurve3(prev, topRightStart));
  prev = topRightStart;

  // Top-right quarter arc
  for (let i = 1; i <= arcSteps; i++) {
    const a = Math.PI / 2 - (i / arcSteps) * (Math.PI / 2);
    const next = new THREE.Vector3(hw - rTop + Math.cos(a) * rTop, yTop - rTop + Math.sin(a) * rTop, zPos);
    path.add(new THREE.LineCurve3(prev, next));
    prev = next;
  }

  // Right vertical
  path.add(new THREE.LineCurve3(prev, new THREE.Vector3(hw, yBot, zPos)));

  return new THREE.TubeGeometry(path, 72, tubeRadius, 8, false);
}

/**
 * Creates a closed horizontal perimeter piping ring around a rounded-corner rectangle in XZ
 * using exact straight segments + circular corner arcs (zero Catmull-Rom overshoot).
 */
function createPerimeterPipingGeometry(
  w: number,
  d: number,
  cornerRadius: number,
  tubeRadius: number,
  yPos: number,
  zCenter: number
): THREE.BufferGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(cornerRadius, hw * 0.4, hd * 0.4);
  const pts: THREE.Vector3[] = [];
  const arcSteps = 8;

  const corners: Array<[number, number, number, number]> = [
    [hw - r, -hd + r, -Math.PI / 2, 0],
    [hw - r, hd - r, 0, Math.PI / 2],
    [-hw + r, hd - r, Math.PI / 2, Math.PI],
    [-hw + r, -hd + r, Math.PI, Math.PI * 1.5],
  ];

  for (const [cx, cz, a0, a1] of corners) {
    for (let i = 0; i <= arcSteps; i++) {
      const a = lerp(a0, a1, i / arcSteps);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, yPos, zCenter + cz + Math.sin(a) * r));
    }
  }

  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i];
    const p1 = pts[(i + 1) % pts.length];
    if (p0.distanceToSquared(p1) > 1e-8) {
      path.add(new THREE.LineCurve3(p0, p1));
    }
  }
  return new THREE.TubeGeometry(path, 96, tubeRadius, 8, true);
}

/**
 * Builds the iconic Swiss Sense LIVSON No. 6 solid natural oak corner leg (17 cm tall):
 * - Rests flush at Y = 0.00 m
 * - Softly tapered rounded wooden post with a domed top cap reaching Y = legH (0.17 m)
 * - Wraps cleanly around the exterior rounded corner of the 11 cm base box rim,
 *   plus a sculpted inner wooden corner cradle beneath the box floor clearance (0.06 m).
 */
function createLivsonOakLegGroup(
  legH: number,
  clearanceY: number,
  woodMat: THREE.Material,
  inwardDirX: number,
  inwardDirZ: number,
  name: string
): THREE.Group {
  const legGroup = new THREE.Group();
  legGroup.name = name;

  const rFoot = 0.0235;
  const rMid = 0.0205;
  const rTop = 0.0155;

  // Lathe profile for the vertical tapered domed oak post (Y: 0.00 -> legH)
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(rFoot * 0.80, 0.0),
    new THREE.Vector2(rFoot * 0.96, 0.004),
    new THREE.Vector2(rFoot, 0.014),
    new THREE.Vector2(lerp(rFoot, rMid, 0.55), clearanceY),
    new THREE.Vector2(rMid, clearanceY + (legH - clearanceY) * 0.35),
    new THREE.Vector2(rTop, legH - rTop * 1.05),
  ];
  // Smooth hemispherical domed top cap ending at exact Y = legH
  const domeSteps = 7;
  for (let i = 1; i <= domeSteps; i++) {
    const phi = (i / domeSteps) * (Math.PI / 2);
    const rx = Math.cos(phi) * rTop;
    const ry = legH - rTop * 1.05 + Math.sin(phi) * rTop * 1.05;
    lathePts.push(new THREE.Vector2(Math.max(0, rx), ry));
  }

  const postGeo = new THREE.LatheGeometry(lathePts, 20);
  const postMesh = new THREE.Mesh(postGeo, woodMat);
  postMesh.name = `${name}_post`;
  legGroup.add(postMesh);

  // Subtle sculpted wooden cradle/foot flare tucked under the box corner (Y: 0.012..clearanceY + 0.008)
  const cradleH = clearanceY - 0.008;
  const cradleW = 0.048;
  const cradleGeo = createRoundedBoxGeometry(cradleW, cradleH, 0.028, 0.012, 0.006, 2);
  const cradleX = new THREE.Mesh(cradleGeo, woodMat);
  cradleX.name = `${name}_cradle_x`;
  cradleX.position.set(inwardDirX * 0.020, 0.012 + cradleH / 2, inwardDirZ * 0.004);
  legGroup.add(cradleX);

  const cradleZGeo = createRoundedBoxGeometry(0.028, cradleH, cradleW, 0.012, 0.006, 2);
  const cradleZ = new THREE.Mesh(cradleZGeo, woodMat);
  cradleZ.name = `${name}_cradle_z`;
  cradleZ.position.set(inwardDirX * 0.004, 0.012 + cradleH / 2, inwardDirZ * 0.020);
  legGroup.add(cradleZ);

  return legGroup;
}

/**
 * Creates a plush, softly draped duvet geometry covering the lower portion of the topper,
 * gently curving down over the left, right, and foot edges with subtle organic folds
 * while staying strictly within the target footprint so the base rim, badge, and legs stay clear.
 */
function createDrapedDuvetGeometry(
  bedWidth: number,
  zStart: number,
  zEnd: number,
  topperTopY: number,
  drapeDrop: number,
  sideOverhang: number,
  thickness: number
): THREE.BufferGeometry {
  const segX = 44;
  const segZ = 36;
  const geo = new THREE.BoxGeometry(1, 1, 1, segX, 4, segZ);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const halfBedW = bedWidth / 2;
  const totalHalfW = halfBedW + sideOverhang;
  const zSpan = zEnd - zStart;
  const zMid = (zStart + zEnd) / 2;

  for (let i = 0; i < pos.count; i++) {
    // Normalized box coordinates in [-0.5, +0.5]
    const nx = pos.getX(i) * 2; // [-1, +1]
    const ny = pos.getY(i) * 2; // [-1, +1]
    const nz = pos.getZ(i) * 2; // [-1, +1]

    const absX = Math.abs(nx);
    const sideStart = 0.78;
    const footStart = 0.84;

    // Horizontal extent: flat across mattress, gently hugging down over sides
    let sideT = smoothstep(sideStart, 1.0, absX);
    let footT = smoothstep(footStart, 1.0, nz);

    // Subtle organic wave along the hanging hem
    const hemWave =
      Math.sin(nz * Math.PI * 2.5 + 0.4) * 0.009 * sideT +
      Math.sin(nx * Math.PI * 3.0 - 0.3) * 0.008 * footT;

    const x =
      Math.sign(nx) *
      (absX <= sideStart
        ? (absX / sideStart) * (halfBedW - 0.02)
        : lerp(halfBedW - 0.02, totalHalfW, Math.pow(sideT, 0.72))) +
      Math.sign(nx) * hemWave * 0.45;

    const z =
      nz <= footStart
        ? zStart + ((nz + 1) / (footStart + 1)) * (zSpan - 0.03)
        : lerp(zEnd - 0.03, zEnd, Math.pow(footT, 0.75));

    // Vertical drape curve: pillowy on top, smoothly waterfalling over side & foot edges
    const drapeFactor = Math.max(sideT, footT);
    const cornerDip = sideT * footT * 0.025;
    const baseSurfaceY = topperTopY + 0.006 - Math.pow(drapeFactor, 1.35) * drapeDrop - cornerDip + hemWave;

    // Gentle quilted loft & soft natural duvet folds across the top surface
    const innerMask = (1.0 - sideT) * (1.0 - footT) * smoothstep(-1.0, -0.78, nz);
    const foldWave =
      (Math.sin(nx * Math.PI * 2.2 + nz * 1.4) * 0.007 +
        Math.cos(nz * Math.PI * 3.0 - nx * 0.9) * 0.005 +
        (1.0 - nx * nx * 0.6) * 0.014) *
      innerMask;

    // Edge-rounded thickness (thicker plush loft on top, softer rounded hem)
    const edgeTaper = 1.0 - 0.45 * Math.max(smoothstep(0.92, 1.0, absX), smoothstep(0.92, 1.0, Math.abs(nz)));
    const localHalfThick = (thickness * 0.5) * edgeTaper;
    const y = baseSurfaceY + (ny >= 0 ? Math.pow(ny, 0.65) : -Math.pow(-ny, 0.65)) * localHalfThick + (ny > 0 ? foldWave : foldWave * 0.35);

    pos.setXYZ(i, x, y, z);
    uv.setXY(i, (x / (totalHalfW * 2) + 0.5) * 1.4, ((z - zMid) / zSpan + 0.5) * 1.4);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a plump, softly pinched sleeping or decorative cushion pillow.
 */
function createPlumpPillowGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 32, 20);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    // Superellipsoid rectangular pillow profile with soft pinched corners
    const sx = Math.sign(ux) * Math.pow(Math.abs(ux), 0.72);
    const sy = Math.sign(uy) * Math.pow(Math.abs(uy), 0.74);
    const edgePinch = 1.0 - 0.42 * Math.max(sx * sx, sy * sy);
    const sz = Math.sign(uz) * Math.pow(Math.abs(uz), 0.65) * (0.45 + 0.55 * edgePinch);

    // Subtle organic center dimple/puff
    const centerLoft = (1.0 - sx * sx) * (1.0 - sy * sy) * 0.012 * Math.sign(uz);

    pos.setXYZ(i, sx * hw, sy * hh, sz * hd + centerLoft);
    uv.setXY(i, (sx + 1) * 0.5, (sy + 1) * 0.5);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Swiss Sense Boxspring LIVSON No. 6 — 160 × 220 cm (Rivale Shell 196 / Natural Oak)
 *
 * Dimensionally accurate to the official Swiss Sense LIVSON No. 6 specifications & styling:
 * - Sleeping surface / mattress & box size: 160 cm (W) × 220 cm (L)
 * - Slim rounded headboard: 197 cm wide (+18.5 cm per side) × 10.5 cm deep × 100 cm high,
 *   rounded both at top corners (X-Y) and deeply bullnose-rounded across its depth (X-Z & Y-Z)
 * - Overall outer footprint: 197 cm (W) × 230.5 cm (D) × 100 cm (H)
 * - Base box (11 cm), seamless upholstered mattress (22.5 cm), and topper (9 cm) unified in the
 *   same Rivale Shell warm cream-oatmeal tone (~48.5 cm sleeping height; 6 cm floor clearance)
 * - Sculpted natural oak corner legs (17 cm tall; 4 on box + 2 on headboard), cognac leather
 *   "livson | no6" badge, and soft layered bedding leaving the upholstered mattress & box clearly visible.
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-width/2, +width/2] (1.97 m overall headboard width; mattress centered at 1.60 m)
 * - Y spans [0, height] (1.00 m total height; oak legs flush on Y = 0)
 * - Z spans [-depth/2, +depth/2] (2.305 m overall length; headboard at -Z, foot of bed at +Z)
 */
export const bedLivsonNo6Prefab: AssetPrefabDefinition = {
  prefabId: 'bed_livson_no6_160x220',
  defaultLabel: 'Boxspring Swiss Sense LIVSON No. 6 (160 × 220 cm)',
  defaultDimensions: {
    width: cm(197, 'user_supplied', 'Swiss Sense LIVSON No. 6 (160×220): 160 cm bed + 2×18.5 cm hoofdbord = 197 cm'),
    depth: cm(230.5, 'user_supplied', 'Swiss Sense LIVSON No. 6 (160×220): 220 cm bedlengte + 10.5 cm slank afgerond hoofdbord = 230.5 cm'),
    height: cm(100, 'user_supplied', 'Swiss Sense LIVSON No. 6 hoofdbord hoogte 100 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const {
      boucleMap,
      oakMap,
      topperTopMap,
      topperSideMap,
      duvetMap,
      throwMap,
      badgeMap,
    } = getLivsonTextures();

    // Soft matte diorama materials
    const boucleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: boucleMap,
      roughness: 0.93,
      metalness: 0.0,
    });
    const pipingMat = new THREE.MeshStandardMaterial({
      color: '#d4cdc0',
      roughness: 0.94,
      metalness: 0.0,
    });
    const oakMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakMap,
      roughness: 0.84,
      metalness: 0.0,
    });
    const topperTopMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topperTopMap,
      roughness: 0.91,
      metalness: 0.0,
    });
    const topperSideMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: topperSideMap,
      roughness: 0.90,
      metalness: 0.0,
    });
    const topperPipingMat = new THREE.MeshStandardMaterial({
      color: '#ddd6c9',
      roughness: 0.91,
      metalness: 0.0,
    });
    const badgeMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: badgeMap,
      roughness: 0.78,
      metalness: 0.0,
    });
    const duvetMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: duvetMap,
      roughness: 0.93,
      metalness: 0.0,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: '#dcd6cc',
      roughness: 0.93,
      metalness: 0.0,
    });
    const throwMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: throwMap,
      roughness: 0.95,
      metalness: 0.0,
    });
    const pillowCreamMat = new THREE.MeshStandardMaterial({
      color: '#f1ece3',
      roughness: 0.93,
      metalness: 0.0,
    });
    const pillowCharcoalMat = new THREE.MeshStandardMaterial({
      color: '#6b6966',
      roughness: 0.92,
      metalness: 0.0,
    });

    // Proportional dimensions (canonical 160×220 -> 1.97 × 2.305 × 1.00 m)
    const sx = width / 1.97;
    const sz = depth / 2.305;
    const sy = height / 1.00;

    const hbDepth = 0.105 * sz; // Slim 10.5 cm sculpted headboard
    const bedWidth = 1.60 * sx;
    const bedLength = depth - hbDepth; // 2.20 m
    const zBack = -depth / 2;
    const zHbFront = zBack + hbDepth;
    const zBedCenter = zHbFront + bedLength / 2;

    const clearanceY = 0.06 * sy; // 6 cm floor clearance
    const boxRimH = 0.11 * sy; // 11 cm visible base rim
    const legH = clearanceY + boxRimH; // 17 cm total oak corner leg height
    const mattressH = 0.225 * sy; // 22.5 cm Core Connect Dual upholstered mattress
    const topperH = 0.090 * sy; // 9 cm quilted topper (matched Rivale Shell tone)

    const yBoxTop = legH; // 0.170 m
    const yMattressTop = yBoxTop + mattressH; // 0.395 m
    const yTopperTop = yMattressTop + topperH; // 0.485 m

    // 1. Signature Slim Rounded Headboard (197 × 10.5 × 94 cm sitting at Y: 0.06..1.00 m)
    // Rounded at top corners in X-Y AND smoothly bullnose-rounded across its full depth in X-Z & Y-Z
    const hbHeight = height - clearanceY;
    const hbTopCornerR = 0.165 * Math.min(sx, sy);
    const hbGeo = createLivsonHeadboardGeometry(width, hbHeight, hbDepth, hbTopCornerR, 0.052);
    const hbMesh = new THREE.Mesh(hbGeo, boucleMat);
    hbMesh.name = 'livson_headboard';
    hbMesh.position.set(0, clearanceY, zBack + hbDepth / 2);
    group.add(hbMesh);

    // Ultra-subtle inset seam piping nestled along the rounded front shoulder of the headboard
    const hbPipingGeo = createHeadboardPipingGeometry(
      width,
      hbHeight,
      hbTopCornerR,
      0.048 * sx,
      0.0028,
      clearanceY,
      zHbFront - 0.0012
    );
    const hbPipingMesh = new THREE.Mesh(hbPipingGeo, pipingMat);
    hbPipingMesh.name = 'livson_headboard_piping';
    group.add(hbPipingMesh);

    // Two matching sculpted natural oak corner legs on bottom outer corners of the slim headboard
    for (const side of [-1, 1] as const) {
      const hbLeg = createLivsonOakLegGroup(
        legH - 0.006 * sy,
        clearanceY,
        oakMat,
        -side,
        -1,
        `livson_headboard_leg_${side < 0 ? 'left' : 'right'}`
      );
      hbLeg.position.set(side * (width / 2 - 0.025), 0, zBack + hbDepth * 0.56);
      group.add(hbLeg);
    }

    // 2. Wrap-Around Upholstered Lower Base Box Rim (160 × 220 × 11 cm at Y: 0.06..0.17 m)
    // Inset front face by 3 mm so the cognac brand badge sits flush inside exact depth/2
    const boxVisualLen = bedLength - 0.003;
    const boxVisualCenterZ = zHbFront + boxVisualLen / 2;
    const boxCornerR = 0.064 * Math.min(sx, sz);

    const boxGeo = createRoundedBoxGeometry(bedWidth, boxRimH, boxVisualLen, boxCornerR, 0.014, 4);
    const boxMesh = new THREE.Mesh(boxGeo, boucleMat);
    boxMesh.name = 'livson_base_box';
    boxMesh.position.set(0, clearanceY + boxRimH / 2, boxVisualCenterZ);
    group.add(boxMesh);

    // Subtle horizontal piping seam separating the 11 cm base rim from the 22.5 cm upholstered mattress
    const boxSeamGeo = createPerimeterPipingGeometry(
      bedWidth - 0.008,
      boxVisualLen - 0.008,
      boxCornerR,
      0.0042,
      yBoxTop,
      boxVisualCenterZ
    );
    const boxSeamMesh = new THREE.Mesh(boxSeamGeo, pipingMat);
    boxSeamMesh.name = 'livson_box_seam_piping';
    group.add(boxSeamMesh);

    // 3. Four Signature Sculpted Natural Oak Corner Legs (17 cm tall, flush at Y = 0)
    const legInsetX = bedWidth / 2 - 0.024;
    const legZFront = zHbFront + boxVisualLen - 0.024;
    const legZRear = zHbFront + 0.036;
    const cornerLegConfigs: Array<[string, number, number, number, number]> = [
      ['livson_leg_front_left', -legInsetX, legZFront, 1, -1],
      ['livson_leg_front_right', legInsetX, legZFront, -1, -1],
      ['livson_leg_rear_left', -legInsetX, legZRear, 1, 1],
      ['livson_leg_rear_right', legInsetX, legZRear, -1, 1],
    ];
    for (const [legName, lx, lz, dirX, dirZ] of cornerLegConfigs) {
      const leg = createLivsonOakLegGroup(legH, clearanceY, oakMat, dirX, dirZ, legName);
      leg.position.set(lx, 0, lz);
      group.add(leg);
    }

    // 4. Cognac Leather "livson | no6" Brand Tag on front-right lower base box rim
    const badgeW = 0.096 * sx;
    const badgeH = 0.032 * sy;
    const badgeThick = 0.004;
    const badgeGeo = new THREE.BoxGeometry(badgeW, badgeH, badgeThick);
    const badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
    badgeMesh.name = 'livson_brand_badge';
    badgeMesh.position.set(
      bedWidth / 2 - 0.135 * sx,
      clearanceY + boxRimH * 0.52,
      zHbFront + boxVisualLen + badgeThick * 0.35
    );
    group.add(badgeMesh);

    // 5. Seamless Upholstered Mattress Block ("Grote cover", 160 × 220 × 22.5 cm at Y: 0.17..0.395 m)
    const mattressGeo = createRoundedBoxGeometry(bedWidth, mattressH, boxVisualLen, boxCornerR, 0.016, 4);
    const mattressMesh = new THREE.Mesh(mattressGeo, boucleMat);
    mattressMesh.name = 'livson_mattress';
    mattressMesh.position.set(0, yBoxTop + mattressH / 2, boxVisualCenterZ);
    group.add(mattressMesh);

    // 6. Quilted Topper in Matching Rivale Shell Tone (160 × 220 × 9 cm at Y: 0.395..0.485 m)
    const topperW = bedWidth - 0.008;
    const topperLen = boxVisualLen - 0.008;
    const topperGeo = createRoundedBoxGeometry(topperW, topperH, topperLen, boxCornerR * 0.92, 0.012, 3);
    const topperSideMesh = new THREE.Mesh(topperGeo, topperSideMat);
    topperSideMesh.name = 'livson_topper_body';
    topperSideMesh.position.set(0, yMattressTop + topperH / 2, zBedCenter);
    group.add(topperSideMesh);

    // Diamond-quilted top surface in the same Rivale Shell tone
    const topperCapGeo = createRoundedBoxGeometry(topperW - 0.016, 0.010, topperLen - 0.016, boxCornerR * 0.85, 0.004, 2);
    const topperCapMesh = new THREE.Mesh(topperCapGeo, topperTopMat);
    topperCapMesh.name = 'livson_topper_quilt_top';
    topperCapMesh.position.set(0, yTopperTop - 0.003, zBedCenter);
    group.add(topperCapMesh);

    // Double tone-on-tone piping rings along topper top & bottom edges
    for (const [idx, py] of [
      ['bottom', yMattressTop + 0.008],
      ['top', yTopperTop - 0.006],
    ] as const) {
      const pGeo = createPerimeterPipingGeometry(topperW - 0.004, topperLen - 0.004, boxCornerR * 0.9, 0.0035, py, zBedCenter);
      const pMesh = new THREE.Mesh(pGeo, topperPipingMat);
      pMesh.name = `livson_topper_piping_${idx}`;
      group.add(pMesh);
    }

    // 7. Styled Bedding (Warm Stone-Greige Duvet, Soft Turned-Back Cuff, Oatmeal Knit Throw & Layered Pillows)
    // Soft tone-matched turned-back top cuff peeking out above the duvet
    const cuffGeo = createDrapedDuvetGeometry(
      bedWidth,
      zHbFront + 0.36 * sz,
      zHbFront + 0.62 * sz,
      yTopperTop + 0.006,
      0.065 * sy,
      0.026 * sx,
      0.022 * sy
    );
    const cuffMesh = new THREE.Mesh(cuffGeo, cuffMat);
    cuffMesh.name = 'livson_duvet_cuff';
    group.add(cuffMesh);

    // Main plush draped stone-greige duvet (drapes gently over topper edge so the entire 22.5 cm Rivale Shell
    // upholstered mattress, horizontal seam, 11 cm base rim, cognac badge & oak legs stay fully visible!)
    const duvetStartZ = zHbFront + 0.50 * sz;
    const duvetEndZ = depth / 2 - 0.004;
    const duvetGeo = createDrapedDuvetGeometry(
      bedWidth,
      duvetStartZ,
      duvetEndZ,
      yTopperTop + 0.016,
      0.095 * sy,
      0.044 * sx,
      0.052 * sy
    );
    const duvetMesh = new THREE.Mesh(duvetGeo, duvetMat);
    duvetMesh.name = 'livson_duvet';
    group.add(duvetMesh);

    // Folded chunky oatmeal-cream knit throw across the foot third of the bed (matching hero photo)
    const throwStartZ = depth / 2 - 0.72 * sz;
    const throwEndZ = depth / 2 - 0.16 * sz;
    const throwGeo = createDrapedDuvetGeometry(
      bedWidth + 0.018 * sx,
      throwStartZ,
      throwEndZ,
      yTopperTop + 0.050,
      0.115 * sy,
      0.042 * sx,
      0.020 * sy
    );
    const throwMesh = new THREE.Mesh(throwGeo, throwMat);
    throwMesh.name = 'livson_knit_throw';
    group.add(throwMesh);

    // Four layered pillows leaning softly against the rounded Rivale Shell headboard
    const backPillowGeo = createPlumpPillowGeometry(0.64 * sx, 0.38 * sy, 0.15 * sz);
    const frontPillowGeo = createPlumpPillowGeometry(0.54 * sx, 0.30 * sy, 0.13 * sz);

    for (const side of [-1, 1] as const) {
      const sideLabel = side < 0 ? 'left' : 'right';

      // Warm cream-white rear pillow
      const backPillow = new THREE.Mesh(backPillowGeo, pillowCreamMat);
      backPillow.name = `livson_pillow_back_${sideLabel}`;
      backPillow.rotation.order = 'YXZ';
      backPillow.rotation.set(-0.28, side * -0.05, side * -0.02);
      backPillow.position.set(
        side * 0.36 * sx,
        yTopperTop + 0.165 * sy,
        zHbFront + 0.145 * sz
      );
      group.add(backPillow);

      // Soft charcoal-taupe front pillow (matching hero photo)
      const frontPillow = new THREE.Mesh(frontPillowGeo, pillowCharcoalMat);
      frontPillow.name = `livson_pillow_front_${sideLabel}`;
      frontPillow.rotation.order = 'YXZ';
      frontPillow.rotation.set(-0.42, side * 0.06, side * 0.03);
      frontPillow.position.set(
        side * 0.34 * sx,
        yTopperTop + 0.125 * sy,
        zHbFront + 0.285 * sz
      );
      group.add(frontPillow);
    }

    // 8. Final precision bounding-box check: keep Y flush at 0.000 m and exact height/XZ center
    group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(group);
    if (Math.abs(bb.min.y) > 1e-4) {
      group.position.y -= bb.min.y;
    }

    return group;
  },
};

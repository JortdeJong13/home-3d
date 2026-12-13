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
  hoeslakenMap: THREE.DataTexture;
  duvetMap: THREE.DataTexture;
  throwMap: THREE.DataTexture;
  pillowLightMap: THREE.DataTexture;
  pillowDarkMap: THREE.DataTexture;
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

  // 2. Soft, low-contrast diorama natural oak grain matching the rest of the house (vertical along V)
  const oakData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const warpA = periodicNoise2D(u * 4, v * 2, 4, 2, 107);
      const warpB = periodicNoise2D(u * 8, v * 4, 8, 4, 149);
      const ringCoord = u * 7.5 + warpA * 1.6 + warpB * 0.35 + Math.sin(v * Math.PI * 2) * 0.15;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.16, 0.72, ringBand);

      // Powdery matte low-contrast natural oak (#dec7a6 -> #d5bc98, matching diningTableOak.ts)
      const idx = (py * TEX_SIZE + px) * 4;
      oakData[idx] = Math.round(lerp(222, 213, latewood));
      oakData[idx + 1] = Math.round(lerp(199, 188, latewood));
      oakData[idx + 2] = Math.round(lerp(166, 152, latewood));
      oakData[idx + 3] = 255;
    }
  }

  // 3. Smooth taut cotton fitted sheet (hoeslaken) in the exact same Rivale Shell cream-beige tone
  // No diamond quilting or mattress fluting — just fine matte percale cotton with gentle fabric softness
  const hoeslakenData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const broadSoft = periodicNoise2D(u * 3, v * 3, 3, 3, 83);
      const fineCotton = periodicNoise2D(u * 40, v * 40, 40, 40, 97);
      const micro = hash2(px, py, 109);
      const t = broadSoft * 0.50 + fineCotton * 0.35 + micro * 0.15;

      // Exact Rivale Shell warm cream-beige (#dcd5c9 -> #eae4d9, avg ~227, 221, 209 matching boucleMap)
      const idx = (py * TEX_SIZE + px) * 4;
      hoeslakenData[idx] = Math.round(lerp(220, 234, t));
      hoeslakenData[idx + 1] = Math.round(lerp(214, 228, t));
      hoeslakenData[idx + 2] = Math.round(lerp(202, 217, t));
      hoeslakenData[idx + 3] = 255;
    }
  }

  // 4. Soft warm ivory-cream woven cotton pillowcase texture (back sleeping pillows)
  const pillowLightData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const fold = periodicNoise2D(u * 5, v * 5, 5, 5, 163);
      const weave = periodicNoise2D(u * 44, v * 44, 44, 44, 179);
      const t = fold * 0.55 + weave * 0.45;

      const idx = (py * TEX_SIZE + px) * 4;
      pillowLightData[idx] = Math.round(lerp(233, 244, t));
      pillowLightData[idx + 1] = Math.round(lerp(228, 240, t));
      pillowLightData[idx + 2] = Math.round(lerp(219, 232, t));
      pillowLightData[idx + 3] = 255;
    }
  }

  // 5. Soft charcoal-taupe matte cotton pillowcase texture (front pillows, matching hero photo)
  const pillowDarkData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const fold = periodicNoise2D(u * 5, v * 5, 5, 5, 197);
      const weave = periodicNoise2D(u * 44, v * 44, 44, 44, 223);
      const t = fold * 0.55 + weave * 0.45;

      const idx = (py * TEX_SIZE + px) * 4;
      pillowDarkData[idx] = Math.round(lerp(103, 118, t));
      pillowDarkData[idx + 1] = Math.round(lerp(100, 114, t));
      pillowDarkData[idx + 2] = Math.round(lerp(97, 111, t));
      pillowDarkData[idx + 3] = 255;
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
    hoeslakenMap: createDataTexture(hoeslakenData, TEX_SIZE, TEX_SIZE, 2.0, 2.5),
    duvetMap: createDataTexture(duvetData, TEX_SIZE, TEX_SIZE, 2.0, 2.0),
    throwMap: createDataTexture(throwData, TEX_SIZE, TEX_SIZE, 2.2, 1.4),
    pillowLightMap: createDataTexture(pillowLightData, TEX_SIZE, TEX_SIZE, 1.5, 1.2),
    pillowDarkMap: createDataTexture(pillowDarkData, TEX_SIZE, TEX_SIZE, 1.5, 1.2),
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
 * Builds a realistic soft bed pillow from a subdivided rectangular grid:
 * - Crisp pinched stitched pillowcase perimeter seam (~10 mm thin around all 4 edges)
 * - Plump stuffed dome center tapering smoothly down to the knife-edge seam
 * - Classic subtle mid-edge waist pull & gently flared pillow corners ("oortjes")
 * - Soft gravity belly near the bottom, relaxed top-center curve, and subtle natural fabric creases
 */
function createRealisticPillowGeometry(
  w: number,
  h: number,
  d: number,
  seedPhase = 0
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(1, 1, 1, 28, 22, 4);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');

  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) * 2; // [-1, +1]
    const ny = pos.getY(i) * 2; // [-1, +1]
    const nz = pos.getZ(i) * 2; // [-1, +1]

    const ax = Math.abs(nx);
    const ay = Math.abs(ny);

    // Classic stuffed pillowcase outline: subtle inward cinch at edge centers, gently pointed corner ears
    const cornerMask = Math.pow(ax, 2.2) * Math.pow(ay, 2.2);
    const flareX = 1.0 - 0.048 * (1.0 - ay * ay) + 0.068 * cornerMask;
    const flareY = 1.0 - 0.048 * (1.0 - ax * ax) + 0.068 * cornerMask;

    // Slight natural gravity settling: slightly fuller/wider near the resting bottom edge
    const bottomSpread = 1.0 + 0.035 * Math.max(0, -ny) * (1.0 - 0.35 * ax);

    // Subtle relaxed hotel-pillow dip along the top center edge
    const topRelaxDip = ny > 0.25 ? -0.014 * (1.0 - ax * ax) * Math.pow((ny - 0.25) / 0.75, 1.5) : 0;

    const x = nx * hw * flareX * bottomSpread;
    const y = ny * hh * flareY + topRelaxDip;

    // Smooth plump filling loft dropping cleanly to a crisp thin stitched perimeter seam
    const edgeFalloffX = Math.cos(Math.min(1, ax) * Math.PI * 0.5);
    const edgeFalloffY = Math.cos(Math.min(1, ay) * Math.PI * 0.5);
    const loft = Math.pow(Math.max(0, edgeFalloffX * edgeFalloffY), 0.54);

    // Heavier gravity filling belly slightly below center (ny ≈ -0.22)
    const gravityBelly = 1.0 + 0.16 * Math.exp(-Math.pow((ny + 0.22) / 0.55, 2));

    // Gentle organic fabric creases radiating softly from corners & center
    const crease =
      (Math.sin(nx * 5.2 + ny * 3.1 + seedPhase) * 0.0042 +
        Math.cos(ny * 5.8 - nx * 3.8 + seedPhase * 1.4) * 0.0032) *
      (0.25 + 0.75 * loft);

    const seamHalfThick = 0.0045; // Crisp ~9 mm pinched stitched perimeter seam
    const localHalfZ = seamHalfThick + Math.max(0, hd * gravityBelly - seamHalfThick) * loft + crease;

    // Gentle natural slouch curve in Z so the pillow leans & nestles organically instead of standing stiff
    const slouchZ = -0.018 * (ny * ny - 0.35) + 0.008 * Math.sin(nx * Math.PI + seedPhase) * (1.0 - ax * ax);
    const z = Math.sign(nz) * Math.pow(Math.abs(nz), 0.72) * localHalfZ + slouchZ;

    pos.setXYZ(i, x, y, z);
    uv.setXY(i, (nx + 1) * 0.5, (ny + 1) * 0.5);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Swiss Sense Boxspring LIVSON No. 6 — 160 × 220 cm (Rivale Shell 196 / Natural Oak)
 *
 * Dimensionally accurate to the official Swiss Sense LIVSON No. 6 specifications & styling:
 * - Sleeping surface / mattress & box size: 160 cm (W) × 220 cm (L)
 * - Slim rounded headboard: 178.5 cm wide (+9.25 cm per side / +18.5 cm total) × 10.5 cm deep × 100 cm high,
 *   rounded both at top corners (X-Y) and deeply bullnose-rounded across its depth (X-Z & Y-Z)
 * - Overall outer footprint: 178.5 cm (W) × 230.5 cm (D) × 100 cm (H)
 * - Base box (11 cm), seamless upholstered mattress (22.5 cm), and topper (9 cm) unified in the
 *   same Rivale Shell warm cream-oatmeal tone (~48.5 cm sleeping height; 6 cm floor clearance)
 * - Sculpted natural oak corner legs (17 cm tall; 4 on box + 2 on headboard), cognac leather
 *   "livson | no6" badge, and soft layered bedding leaving the upholstered mattress & box clearly visible.
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-width/2, +width/2] (1.785 m overall headboard width; mattress centered at 1.60 m)
 * - Y spans [0, height] (1.00 m total height; oak legs flush on Y = 0)
 * - Z spans [-depth/2, +depth/2] (2.305 m overall length; headboard at -Z, foot of bed at +Z)
 */
export const bedLivsonNo6Prefab: AssetPrefabDefinition = {
  prefabId: 'bed_livson_no6_160x220',
  defaultLabel: 'Boxspring Swiss Sense LIVSON No. 6 (160 × 220 cm)',
  defaultDimensions: {
    width: cm(178.5, 'user_supplied', 'Swiss Sense LIVSON No. 6 (160×220): 160 cm bed + 18.5 cm totaal overstek (9.25 cm per zijde) = 178.5 cm'),
    depth: cm(230.5, 'user_supplied', 'Swiss Sense LIVSON No. 6 (160×220): 220 cm bedlengte + 10.5 cm slank afgerond hoofdbord = 230.5 cm'),
    height: cm(100, 'user_supplied', 'Swiss Sense LIVSON No. 6 hoofdbord hoogte 100 cm'),
  },
  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const {
      boucleMap,
      oakMap,
      hoeslakenMap,
      duvetMap,
      throwMap,
      pillowLightMap,
      pillowDarkMap,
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
      roughness: 0.87,
      metalness: 0.0,
    });
    const hoeslakenMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: hoeslakenMap,
      roughness: 0.93,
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
    const duvetFoldMat = new THREE.MeshStandardMaterial({
      color: '#e8e2d8',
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
      color: '#ffffff',
      map: pillowLightMap,
      roughness: 0.94,
      metalness: 0.0,
    });
    const pillowCharcoalMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: pillowDarkMap,
      roughness: 0.93,
      metalness: 0.0,
    });

    // Proportional dimensions (canonical 160×220 -> 1.785 × 2.305 × 1.00 m)
    const sx = width / 1.785;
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

    // 6. Topper Wrapped Cleanly in a Smooth Taut Fitted Sheet (Hoeslaken · 160 × 220 × 9 cm at Y: 0.395..0.485 m)
    // Single seamless matte cotton volume in the same Rivale Shell tone — zero exposed mattress quilting or piping!
    const topperW = bedWidth - 0.004;
    const topperLen = boxVisualLen - 0.004;
    const hoeslakenGeo = createRoundedBoxGeometry(topperW, topperH, topperLen, boxCornerR * 0.95, 0.022, 6);
    const hoeslakenMesh = new THREE.Mesh(hoeslakenGeo, hoeslakenMat);
    hoeslakenMesh.name = 'livson_topper_hoeslaken';
    hoeslakenMesh.position.set(0, yMattressTop + topperH / 2, zBedCenter);
    group.add(hoeslakenMesh);

    // Subtle tucked-in fitted sheet crease where the hoeslaken tucks cleanly between topper & upholstered mattress
    const tuckSeamGeo = createPerimeterPipingGeometry(
      topperW - 0.010,
      topperLen - 0.010,
      boxCornerR * 0.92,
      0.0032,
      yMattressTop + 0.002,
      zBedCenter
    );
    const tuckSeamMesh = new THREE.Mesh(tuckSeamGeo, pipingMat);
    tuckSeamMesh.name = 'livson_hoeslaken_tuck_seam';
    group.add(tuckSeamMesh);

    // 7. Styled Bedding (Plush Stone-Greige Duvet with Folded Top Edge, Oatmeal Knit Throw & Realistic Pillows)
    // Main plush draped stone-greige duvet pulled up neatly right behind the front pillows (matching hero photo)
    const duvetStartZ = zHbFront + 0.31 * sz;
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

    // Soft neatly turned-back duvet top fold resting cleanly on the front edge of the duvet
    const foldGeo = createDrapedDuvetGeometry(
      bedWidth,
      duvetStartZ - 0.015 * sz,
      duvetStartZ + 0.22 * sz,
      yTopperTop + 0.040,
      0.090 * sy,
      0.046 * sx,
      0.020 * sy
    );
    const foldMesh = new THREE.Mesh(foldGeo, duvetFoldMat);
    foldMesh.name = 'livson_duvet_fold';
    group.add(foldMesh);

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

    // Four realistic soft pillows with pinched stitched seams & flared corners leaning naturally against the headboard
    const placePillow = (
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
      name: string,
      x: number,
      z: number,
      baseY: number,
      rotX: number,
      rotY: number,
      rotZ: number,
      seedPhase: number
    ) => {
      const pGeo = createRealisticPillowGeometry(w, h, d, seedPhase);
      const pMesh = new THREE.Mesh(pGeo, mat);
      pMesh.name = name;
      pMesh.rotation.order = 'YXZ';
      pMesh.rotation.set(rotX, rotY, rotZ);
      // Position bottom of rotated pillow flush onto baseY (with tiny 4 mm natural nesting sink)
      pMesh.updateMatrixWorld(true);
      const pBox = new THREE.Box3().setFromObject(pMesh);
      pMesh.position.set(x, baseY - pBox.min.y - 0.004, z);
      group.add(pMesh);
    };

    for (const side of [-1, 1] as const) {
      const sideLabel = side < 0 ? 'left' : 'right';
      const asym = side < 0 ? 0.0 : 1.7;

      // Tall warm ivory-cream sleeping pillow leaning snugly against the headboard
      placePillow(
        0.68 * sx,
        0.44 * sy,
        0.165 * sz,
        pillowCreamMat,
        `livson_pillow_back_${sideLabel}`,
        side * 0.37 * sx,
        zHbFront + 0.105 * sz,
        yTopperTop,
        -0.32 + (side < 0 ? 0.02 : -0.015),
        side * -0.05,
        side * -0.015,
        asym
      );

      // Soft charcoal-taupe front decorative pillow nestled comfortably against the back pillow (matching hero photo)
      placePillow(
        0.60 * sx,
        0.37 * sy,
        0.145 * sz,
        pillowCharcoalMat,
        `livson_pillow_front_${sideLabel}`,
        side * 0.35 * sx,
        zHbFront + 0.255 * sz,
        yTopperTop + 0.014,
        -0.52 + (side < 0 ? -0.02 : 0.025),
        side * 0.065,
        side * 0.025,
        asym + 3.1
      );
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

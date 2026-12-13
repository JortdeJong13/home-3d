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
 * Generates matching procedural textures for the Swiss Sense Nachtkast LIVSON No. 6:
 * - Rivale Shell 196 warm cream-oatmeal bouclé-chenille upholstery (exact match with Boxspring LIVSON No. 6)
 * - Natural light European oak grain for the recessed protective top plate (horizontal grain)
 * - Natural light European oak grain for the sculpted corner legs & sled runners (vertical grain)
 */
function getNightstandTextures(): NightstandTextureSet {
  if (cachedTextures) return cachedTextures;

  // 1. Rivale Shell 196 warm cream-oatmeal bouclé-chenille (identical RGB palette to bedLivsonNo6.ts)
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

  // 2. Natural oak wood grain for recessed top plate (grain runs horizontally along U)
  const oakTopData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const warpA = periodicNoise2D(u * 3, v * 7, 3, 7, 107);
      const warpB = periodicNoise2D(u * 6, v * 15, 6, 15, 149);
      const ringCoord = v * 11.0 + warpA * 1.4 + warpB * 0.32 + Math.sin(u * Math.PI * 2) * 0.16;
      const ringPhase = fract(ringCoord);
      const ringBand = Math.sin(ringPhase * Math.PI);
      const latewood = 1.0 - smoothstep(0.18, 0.72, ringBand);
      const pore = hash2(px, py, 191) * 0.07;
      const t = Math.min(1, latewood * 0.90 + pore);

      // Warm natural oak (#dfc9a6 -> #c0a47b)
      const idx = (py * TEX_SIZE + px) * 4;
      oakTopData[idx] = Math.round(lerp(223, 192, t));
      oakTopData[idx + 1] = Math.round(lerp(201, 164, t));
      oakTopData[idx + 2] = Math.round(lerp(166, 123, t));
      oakTopData[idx + 3] = 255;
    }
  }

  // 3. Natural oak wood grain for legs (vertical grain along V)
  const oakLegData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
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

      const idx = (py * TEX_SIZE + px) * 4;
      oakLegData[idx] = Math.round(lerp(222, 191, t));
      oakLegData[idx + 1] = Math.round(lerp(200, 163, t));
      oakLegData[idx + 2] = Math.round(lerp(164, 122, t));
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
 * Helper: builds a 2D rounded rectangle Path/Shape centered at (0, 0).
 */
function createRoundedRectShape(
  w: number,
  h: number,
  rTopLeft: number,
  rTopRight = rTopLeft,
  rBotRight = rTopLeft,
  rBotLeft = rTopLeft
): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const clampR = (r: number) => Math.max(0.002, Math.min(r, hw * 0.48, hh * 0.48));
  const rtl = clampR(rTopLeft);
  const rtr = clampR(rTopRight);
  const rbr = clampR(rBotRight);
  const rbl = clampR(rBotLeft);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + rbl, -hh);
  shape.lineTo(hw - rbr, -hh);
  shape.absarc(hw - rbr, -hh + rbr, rbr, -Math.PI / 2, 0, false);
  shape.lineTo(hw, hh - rtr);
  shape.absarc(hw - rtr, hh - rtr, rtr, 0, Math.PI / 2, false);
  shape.lineTo(-hw + rtl, hh);
  shape.absarc(-hw + rtl, hh - rtl, rtl, Math.PI / 2, Math.PI, false);
  shape.lineTo(-hw, -hh + rbl);
  shape.absarc(-hw + rbl, -hh + rbl, rbl, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

/**
 * Creates a rounded horizontal plate/box normalized to exact (w × h × d), centered at (0, 0, 0).
 */
function createRoundedPlateGeometry(
  w: number,
  h: number,
  d: number,
  cornerRadiusXZ: number,
  bevelRadius: number,
  bevelSegments = 4
): THREE.BufferGeometry {
  const b = Math.min(bevelRadius, w * 0.2, h * 0.35, d * 0.2);
  const iw = Math.max(0.01, w - 2 * b);
  const ih = Math.max(0.004, h - 2 * b);
  const id = Math.max(0.01, d - 2 * b);
  const r = Math.max(0.004, cornerRadiusXZ - b);

  const shape = createRoundedRectShape(iw, id, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: ih,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments,
    curveSegments: 12,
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
 * Builds the softly pillowed upholstered main carcass of the Nachtkast LIVSON No. 6:
 * - Rounded vertical corners in XZ (~5.6 cm radius)
 * - Softly rounded underside transition curving upward into the front, rear, and side walls (~4.2 cm)
 * - Clean tailored upper rim lip (~1.4 cm bevel) framing the recessed oak top tray
 * Exact bounds: X in [-w/2, +w/2], Y in [0, h], Z in [-d/2, +d/2].
 */
function createNightstandCarcassGeometry(
  w: number,
  h: number,
  d: number,
  cornerR: number
): THREE.BufferGeometry {
  const bTop = 0.014;
  const bBot = 0.040;
  // Build extruded rounded block with larger bottom radius feel via vertical profile sculpting
  const bXZ = 0.016;
  const iw = w - 2 * bXZ;
  const id = d - 2 * bXZ;
  const ih = Math.max(0.02, h - bTop - bBot);
  const shape = createRoundedRectShape(iw, id, Math.max(0.008, cornerR - bXZ));

  // Build vertical profile rings from Y = 0..h with generous bottom pillow curve & crisp top lip
  const profilePoints: Array<{ y: number; inset: number }> = [];
  const botSteps = 7;
  for (let i = 0; i <= botSteps; i++) {
    const a = (i / botSteps) * (Math.PI / 2);
    profilePoints.push({
      y: bBot * (1 - Math.cos(a)),
      inset: bBot * (1 - Math.sin(a)),
    });
  }
  profilePoints.push({ y: h - bTop, inset: 0 });
  const topSteps = 5;
  for (let i = 1; i <= topSteps; i++) {
    const a = (i / topSteps) * (Math.PI / 2);
    profilePoints.push({
      y: h - bTop + bTop * Math.sin(a),
      inset: bTop * (1 - Math.cos(a)),
    });
  }

  // Sample closed 2D outer contour cleanly (64 points)
  const contourPts = shape.getSpacedPoints(64);
  // Remove duplicate closing point if present
  if (contourPts.length > 1 && contourPts[0].distanceToSquared(contourPts[contourPts.length - 1]) < 1e-10) {
    contourPts.pop();
  }
  const ringLen = contourPts.length;
  const numRings = profilePoints.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Precompute outward unit normals along the 2D rounded-rect contour
  const contourNormals: THREE.Vector2[] = [];
  for (let j = 0; j < ringLen; j++) {
    const prev = contourPts[(j - 1 + ringLen) % ringLen];
    const next = contourPts[(j + 1) % ringLen];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Shape is CCW in 2D (x, y) -> outward normal is (+ty, -tx)
    contourNormals.push(new THREE.Vector2(ty / len, -tx / len));
  }

  for (let r = 0; r < numRings; r++) {
    const { y, inset } = profilePoints[r];
    const vCoord = y / h;
    for (let j = 0; j < ringLen; j++) {
      const p = contourPts[j];
      const n = contourNormals[j];
      // Expand by bXZ at full girth, pull inward by inset on bottom/top curves
      const offset = bXZ - inset;
      const px = p.x + n.x * offset;
      // Map shape Y -> world -Z so contour stays outward-oriented
      const pz = -(p.y + n.y * offset);
      positions.push(px, y, pz);
      uvs.push((j / ringLen) * 3.0, vCoord);
    }
  }

  for (let r = 0; r < numRings - 1; r++) {
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      const a = r * ringLen + j;
      const b = r * ringLen + jNext;
      const c = (r + 1) * ringLen + jNext;
      const dIdx = (r + 1) * ringLen + j;
      indices.push(a, dIdx, b);
      indices.push(b, dIdx, c);
    }
  }

  // Bottom cap (Y = 0)
  const botCenterIdx = positions.length / 3;
  positions.push(0, 0, 0);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    indices.push(botCenterIdx, j, jNext);
  }

  // Top recessed cap (sits slightly below top rim at h - 0.008 so oak plate nests cleanly inside the raised lip!)
  const topRingStart = (numRings - 1) * ringLen;
  const topCenterIdx = positions.length / 3;
  positions.push(0, h - 0.008, 0);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    indices.push(topCenterIdx, topRingStart + jNext, topRingStart + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  // Normalize exact (w, h, d) with Y in [0, h]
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
 * Creates the raised upholstered perimeter rim lip around the top of the nightstand,
 * framing the recessed natural oak protective plate cleanly like a shallow tray.
 */
function createTopTrayRimGeometry(
  outerW: number,
  outerD: number,
  rimThickness: number,
  rimHeight: number,
  outerCornerR: number
): THREE.BufferGeometry {
  const outer = createRoundedRectShape(outerW, outerD, outerCornerR);
  const innerW = outerW - 2 * rimThickness;
  const innerD = outerD - 2 * rimThickness;
  const innerR = Math.max(0.012, outerCornerR - rimThickness * 0.85);
  const innerPath = createRoundedRectShape(innerW, innerD, innerR);
  outer.holes.push(innerPath);

  const bevel = Math.min(0.005, rimThickness * 0.25, rimHeight * 0.3);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.004, rimHeight - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();

  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(
    outerW / (bb.max.x - bb.min.x),
    rimHeight / (bb.max.y - bb.min.y),
    outerD / (bb.max.z - bb.min.z)
  );
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sculpted upholstered front bezel frame with a true recessed cutout hole for the 2 drawers,
 * matching the rounded lower corners and crisp upper edges of the Nachtkast LIVSON No. 6.
 */
function createFrontSurroundFrameGeometry(
  outerW: number,
  outerH: number,
  frameDepth: number,
  holeW: number,
  holeH: number,
  holeCenterOffsetY: number,
  outerCornerRTop: number,
  outerCornerRBot: number,
  holeCornerRTop: number,
  holeCornerRBot: number
): THREE.BufferGeometry {
  const b = Math.min(0.005, frameDepth * 0.35);
  const outer = createRoundedRectShape(
    outerW - 2 * b,
    outerH - 2 * b,
    Math.max(0.006, outerCornerRTop - b),
    Math.max(0.006, outerCornerRTop - b),
    Math.max(0.008, outerCornerRBot - b),
    Math.max(0.008, outerCornerRBot - b)
  );

  // Inner drawer opening hole (offset vertically to match cavityCenterY)
  const hw = holeW / 2 + b;
  const hh = holeH / 2 + b;
  const rt = Math.max(0.003, holeCornerRTop);
  const rb = Math.max(0.003, holeCornerRBot);
  const cy = holeCenterOffsetY;

  const hole = new THREE.Path();
  hole.moveTo(-hw + rb, cy - hh);
  hole.lineTo(hw - rb, cy - hh);
  hole.absarc(hw - rb, cy - hh + rb, rb, -Math.PI / 2, 0, false);
  hole.lineTo(hw, cy + hh - rt);
  hole.absarc(hw - rt, cy + hh - rt, rt, 0, Math.PI / 2, false);
  hole.lineTo(-hw + rt, cy + hh);
  hole.absarc(-hw + rt, cy + hh - rt, rt, Math.PI / 2, Math.PI, false);
  hole.lineTo(-hw, cy - hh + rb);
  hole.absarc(-hw + rb, cy - hh + rb, rb, Math.PI, Math.PI * 1.5, false);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.004, frameDepth - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 3,
    curveSegments: 12,
  });
  geo.center();
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.scale(
    outerW / (bb.max.x - bb.min.x),
    outerH / (bb.max.y - bb.min.y),
    frameDepth / (bb.max.z - bb.min.z)
  );
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a rounded rectangular front panel (used for the inset push-to-open drawer fronts).
 */
function createDrawerFrontGeometry(
  w: number,
  h: number,
  d: number,
  rTop: number,
  rBot: number
): THREE.BufferGeometry {
  const b = Math.min(0.005, d * 0.25);
  const shape = createRoundedRectShape(
    Math.max(0.01, w - 2 * b),
    Math.max(0.01, h - 2 * b),
    Math.max(0.002, rTop - b),
    Math.max(0.002, rTop - b),
    Math.max(0.002, rBot - b),
    Math.max(0.002, rBot - b)
  );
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
 * Builds one sculpted continuous natural oak sled/leg assembly for either the left (-1) or right (+1)
 * side of the Nachtkast LIVSON No. 6:
 * - Front & rear tapered domed vertical oak corner fins wrapping smoothly up the lower curved corners
 * - Continuous horizontal rounded oak sled runner running front-to-back beneath the body
 * - Subtle inward curved foot flares cradling the rounded bottom corners (no front crossbar)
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

  const rFoot = 0.0165;
  const rMid = 0.0145;
  const rTop = 0.0105;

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

  const legX = side * (halfW - rFoot - 0.002);
  const frontZ = halfD - rFoot - 0.003;
  const rearZ = -(halfD - rFoot - 0.003);

  // Front vertical domed oak corner fin (wraps smoothly up the front lower corner)
  const frontFin = makeFinMesh(frontFinH, `${sledGroup.name}_front_fin`);
  frontFin.position.set(legX, 0, frontZ);
  sledGroup.add(frontFin);

  // Rear vertical domed oak corner fin
  const rearFin = makeFinMesh(rearFinH, `${sledGroup.name}_rear_fin`);
  rearFin.position.set(legX, 0, rearZ);
  sledGroup.add(rearFin);

  // Continuous front-to-back sculpted oak sled runner connecting front & rear legs under the side edge
  const runnerLen = frontZ - rearZ + rFoot * 0.8;
  const runnerH = clearanceY + 0.004;
  const runnerW = rFoot * 1.75;
  const runnerGeo = createRoundedPlateGeometry(runnerW, runnerH, runnerLen, 0.011, 0.005, 3);
  const runnerMesh = new THREE.Mesh(runnerGeo, oakMat);
  runnerMesh.name = `${sledGroup.name}_runner`;
  runnerMesh.position.set(legX - side * 0.004, runnerH / 2 + 0.001, (frontZ + rearZ) / 2);
  sledGroup.add(runnerMesh);

  // Subtle inward-sweeping oak corner cradles at front & rear corners (visible in hero & nightstand close-up)
  const cradleW = 0.052;
  const cradleH = clearanceY + 0.004;
  const cradleD = 0.024;
  const cradleGeo = createRoundedPlateGeometry(cradleW, cradleH, cradleD, 0.010, 0.005, 2);

  const frontCradle = new THREE.Mesh(cradleGeo, oakMat);
  frontCradle.name = `${sledGroup.name}_front_cradle`;
  frontCradle.position.set(legX - side * 0.020, cradleH / 2 + 0.001, frontZ - 0.004);
  sledGroup.add(frontCradle);

  const rearCradle = new THREE.Mesh(cradleGeo, oakMat);
  rearCradle.name = `${sledGroup.name}_rear_cradle`;
  rearCradle.position.set(legX - side * 0.020, cradleH / 2 + 0.001, rearZ + 0.004);
  sledGroup.add(rearCradle);

  return sledGroup;
}

/**
 * Swiss Sense Nachtkast LIVSON No. 6 — 53 × 42 × 44.5 cm (Rivale Shell 196 / Natural Oak)
 *
 * Dimensionally accurate to the official Swiss Sense Nachtkast LIVSON No. 6 specifications & photos:
 * - Overall dimensions: 53 cm (W) × 42 cm (D) × 44.5 cm (H)
 * - Softly rounded upholstered outer shell in Rivale Shell 196 warm cream-oatmeal bouclé
 * - Recessed natural oak protective top plate framed by a continuous raised upholstered tray rim
 * - 2 handleless push-to-open recessed upholstered drawers (shallower upper drawer ~38%, taller lower drawer ~62%)
 *   framed by crisp dark shadow gaps
 * - Pair of sculpted natural oak front-to-back sled runners with domed vertical corner fins wrapping up the lower corners
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-width/2, +width/2] (53.0 cm wide)
 * - Y spans [0, height] (44.5 cm tall; oak feet flush on Y = 0)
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
      roughness: 0.82,
      metalness: 0.0,
    });
    const oakLegMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakLegMap,
      roughness: 0.84,
      metalness: 0.0,
    });
    const shadowGapMat = new THREE.MeshStandardMaterial({
      color: '#4e4942',
      roughness: 0.96,
      metalness: 0.0,
    });

    const sx = width / 0.53;
    const sz = depth / 0.42;
    const sy = height / 0.445;

    const clearanceY = 0.025 * sy; // ~2.5 cm floor clearance beneath upholstered carcass
    const bodyH = height - clearanceY; // 42.0 cm upholstered body height
    const cornerR = 0.056 * Math.min(sx, sz);

    // 1. Softly Rounded Upholstered Outer Carcass (Y: 0.025..0.445 m)
    // Recessed 1.2 cm at the front so the true recessed drawer bezel + shadow cavity reach exact +depth/2
    const bezelDepth = 0.014 * sz;
    const carcassD = depth - bezelDepth + 0.004;
    const carcassCenterZ = -depth / 2 + carcassD / 2;
    const carcassGeo = createNightstandCarcassGeometry(width, bodyH, carcassD, cornerR);
    const carcassMesh = new THREE.Mesh(carcassGeo, boucleMat);
    carcassMesh.name = 'livson_nightstand_carcass';
    carcassMesh.position.set(0, clearanceY, carcassCenterZ);
    group.add(carcassMesh);

    // 2. Raised Upholstered Top Tray Rim & Recessed Natural Oak Protective Top Plate
    const rimThick = 0.021 * Math.min(sx, sz);
    const rimH = 0.015 * sy;
    const rimGeo = createTopTrayRimGeometry(
      width - 0.008 * sx,
      depth - 0.008 * sz,
      rimThick,
      rimH,
      cornerR * 0.92
    );
    const rimMesh = new THREE.Mesh(rimGeo, boucleMat);
    rimMesh.name = 'livson_nightstand_top_rim';
    rimMesh.position.set(0, height - rimH / 2, 0);
    group.add(rimMesh);

    // Recessed natural oak top plate sitting ~5.5 mm below the upholstered lip
    const plateW = width - 0.008 * sx - 2 * rimThick - 0.002;
    const plateD = depth - 0.008 * sz - 2 * rimThick - 0.002;
    const plateH = 0.012 * sy;
    const plateGeo = createRoundedPlateGeometry(
      plateW,
      plateH,
      plateD,
      Math.max(0.014, cornerR * 0.92 - rimThick * 0.85),
      0.003,
      2
    );
    const plateMesh = new THREE.Mesh(plateGeo, oakTopMat);
    plateMesh.name = 'livson_nightstand_oak_top';
    plateMesh.position.set(0, height - 0.0055 * sy - plateH / 2, 0);
    group.add(plateMesh);

    // 3. True Recessed Front Drawer Bezel + Dark Shadow-Gap Cavity + 2 Push-to-Open Upholstered Drawers
    const cavityW = width - 0.106 * sx; // ~42.4 cm drawer opening width
    const cavityH = bodyH - 0.094 * sy; // ~32.6 cm drawer stack height
    const cavityCenterY = clearanceY + 0.044 * sy + cavityH / 2;
    const carcassCenterY = clearanceY + bodyH / 2;
    const gap = 0.0055 * Math.min(sx, sy);

    // Sculpted upholstered front surround bezel with cutout opening, flush at Z = +depth/2
    const bezelW = width - 0.016 * sx;
    const bezelH = bodyH - 0.014 * sy;
    const bezelGeo = createFrontSurroundFrameGeometry(
      bezelW,
      bezelH,
      bezelDepth,
      cavityW,
      cavityH,
      cavityCenterY - carcassCenterY,
      0.022 * sx,
      0.040 * sx,
      0.008 * sx,
      0.016 * sx
    );
    const bezelMesh = new THREE.Mesh(bezelGeo, boucleMat);
    bezelMesh.name = 'livson_nightstand_front_bezel';
    bezelMesh.position.set(0, carcassCenterY, depth / 2 - bezelDepth / 2);
    group.add(bezelMesh);

    // Dark recessed shadow-gap backing plate behind the 2 drawer fronts
    const backingGeo = new THREE.BoxGeometry(cavityW + 0.012, cavityH + 0.012, 0.004);
    const backingMesh = new THREE.Mesh(backingGeo, shadowGapMat);
    backingMesh.name = 'livson_nightstand_drawer_cavity';
    backingMesh.position.set(0, cavityCenterY, depth / 2 - bezelDepth + 0.003);
    group.add(backingMesh);

    // Asymmetric 2 push-to-open upholstered drawer fronts: 38% upper drawer / 62% lower drawer
    const drawerW = cavityW - 2 * gap;
    const availH = cavityH - 3 * gap;
    const upperH = availH * 0.38;
    const lowerH = availH * 0.62;
    const drawerThick = 0.009 * sz;
    const drawerZ = depth / 2 - drawerThick / 2 - 0.0028; // Recessed 2.8 mm inside the bezel rim

    const lowerCenterY = cavityCenterY - cavityH / 2 + gap + lowerH / 2;
    const upperCenterY = cavityCenterY + cavityH / 2 - gap - upperH / 2;

    // Upper push-to-open drawer front (shallower)
    const upperGeo = createDrawerFrontGeometry(drawerW, upperH, drawerThick, 0.006 * sx, 0.004 * sx);
    const upperMesh = new THREE.Mesh(upperGeo, boucleMat);
    upperMesh.name = 'livson_nightstand_drawer_upper';
    upperMesh.position.set(0, upperCenterY, drawerZ);
    group.add(upperMesh);

    // Lower push-to-open drawer front (taller, gently rounded lower corners echoing outer shell)
    const lowerGeo = createDrawerFrontGeometry(drawerW, lowerH, drawerThick, 0.004 * sx, 0.014 * sx);
    const lowerMesh = new THREE.Mesh(lowerGeo, boucleMat);
    lowerMesh.name = 'livson_nightstand_drawer_lower';
    lowerMesh.position.set(0, lowerCenterY, drawerZ);
    group.add(lowerMesh);

    // 4. Left & Right Sculpted Natural Oak Sled Runners with Vertical Domed Corner Fins
    const frontFinH = 0.122 * sy; // ~12.2 cm vertical oak corner fin rising smoothly up front lower corners
    const rearFinH = 0.105 * sy;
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

    // 5. Final precision bounding-box ground-flush check (Y: 0.000..height, centered in XZ)
    group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(group);
    if (Math.abs(bb.min.y) > 1e-4) {
      group.position.y -= bb.min.y;
    }

    return group;
  },
};

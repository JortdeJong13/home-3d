import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const TEX_SIZE = 512;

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

interface LeaTextureSet {
  bronzeBoucleMap: THREE.DataTexture;
  bronzeBoucleBumpMap: THREE.DataTexture;
}

let cachedTextures: LeaTextureSet | null = null;

function createDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  isColor: boolean
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1); // UVs are scaled directly in real-world metres
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates an authentic, uniform, blotch-free chunky salt-and-pepper melange bouclé texture
 * matching the exact looped fabric of the DÉJA Living Draaifauteuil Léa, recolored to warm bronze ("bronz").
 * Draws thousands of seamless wrapping micro yarn loops/curls onto a 512×512 tile (~24 cm real-world repeat)
 * so there are ZERO low-frequency camouflage clouds and crisp, even bouclé grain at every distance.
 */
function getLeaBronzeTextures(): LeaTextureSet {
  if (cachedTextures) return cachedTextures;

  const totalPx = TEX_SIZE * TEX_SIZE;
  const rBuf = new Float32Array(totalPx);
  const gBuf = new Float32Array(totalPx);
  const bBuf = new Float32Array(totalPx);
  const hBuf = new Float32Array(totalPx);

  // 1. Tight woven warm-bronze base ground (fine orthogonal basket weave, zero macro blotches)
  for (let py = 0; py < TEX_SIZE; py++) {
    for (let px = 0; px < TEX_SIZE; px++) {
      const idx = py * TEX_SIZE + px;
      const warp = Math.sin((px / TEX_SIZE) * Math.PI * 2 * 128) * 0.5 + 0.5;
      const weft = Math.sin((py / TEX_SIZE) * Math.PI * 2 * 128) * 0.5 + 0.5;
      const weave = (((px >> 1) + (py >> 1)) & 1) === 0 ? warp : weft;
      const micro = hash2(px, py, 13);
      const t = weave * 0.55 + micro * 0.45;
      // Deep warm bronze ground thread (#5e452b -> #7d5e3b)
      rBuf[idx] = lerp(94, 125, t);
      gBuf[idx] = lerp(69, 94, t);
      bBuf[idx] = lerp(43, 59, t);
      hBuf[idx] = lerp(85, 128, t);
    }
  }

  // Helper to stamp a soft, seamless periodic curved bouclé yarn loop / nub onto the 512×512 tile
  const stampLoop = (
    cx: number,
    cy: number,
    angle: number,
    arcLen: number,
    radius: number,
    thickness: number,
    col: [number, number, number],
    heightVal: number,
    alpha: number
  ) => {
    const steps = Math.max(4, Math.ceil(arcLen * 1.4));
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const radCeil = Math.ceil(thickness + 1);

    for (let s = 0; s <= steps; s++) {
      const f = s / steps - 0.5; // -0.5 .. +0.5
      // Gently curved short yarn curl
      const lx = f * arcLen;
      const ly = Math.sin(f * Math.PI) * radius;
      const sx = cx + lx * cosA - ly * sinA;
      const sy = cy + lx * sinA + ly * cosA;
      // Soft taper at ends of each yarn loop
      const endFade = 1 - 0.35 * (2 * f) * (2 * f);
      const rEff = thickness * endFade;

      const x0 = Math.floor(sx - radCeil);
      const x1 = Math.ceil(sx + radCeil);
      const y0 = Math.floor(sy - radCeil);
      const y1 = Math.ceil(sy + radCeil);

      for (let yy = y0; yy <= y1; yy++) {
        const wy = ((yy % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const dy = yy - sy;
        for (let xx = x0; xx <= x1; xx++) {
          const dist = Math.hypot(xx - sx, dy);
          if (dist >= rEff) continue;
          const wx = ((xx % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
          const profile = 1 - dist / rEff;
          const w = smoothstep(0, 1, profile) * alpha;
          const idx = wy * TEX_SIZE + wx;
          // Subtle shading across yarn cross-section for plump 3D thread look
          const crownShade = lerp(0.88, 1.06, profile);
          rBuf[idx] = lerp(rBuf[idx], col[0] * crownShade, w);
          gBuf[idx] = lerp(gBuf[idx], col[1] * crownShade, w);
          bBuf[idx] = lerp(bBuf[idx], col[2] * crownShade, w);
          hBuf[idx] = lerp(hBuf[idx], heightVal * lerp(0.85, 1.0, profile), w);
        }
      }
    }
  };

  // 2. Stratified uniform grid of plump, interlocking bouclé yarn knots & curls (zero blotching!)
  // Pass A: Deep espresso-bronze shadow crevices & rich antique-bronze base curls (72×72 = 5,184 plump loops)
  const gridA = 72;
  const cellA = TEX_SIZE / gridA;
  for (let gy = 0; gy < gridA; gy++) {
    for (let gx = 0; gx < gridA; gx++) {
      const cx = (gx + hash2(gx, gy, 101)) * cellA;
      const cy = (gy + hash2(gx, gy, 103)) * cellA;
      const ang = hash2(gx, gy, 107) * Math.PI * 2;
      const pick = hash2(gx, gy, 109);

      let col: [number, number, number];
      let hVal: number;
      if (pick < 0.34) {
        // Deep warm bronze-umber shadow yarn (#5a4129)
        col = [90, 65, 41];
        hVal = 148;
      } else if (pick < 0.72) {
        // Rich warm antique bronze mid yarn (#906c43)
        col = [144, 108, 67];
        hVal = 186;
      } else {
        // Burnished golden-bronze loop (#b6905c)
        col = [182, 144, 92];
        hVal = 212;
      }
      const arcLen = lerp(2.4, 4.4, hash2(gx, gy, 113));
      const curveR = lerp(1.2, 2.4, hash2(gx, gy, 127)) * (hash2(gx, gy, 131) > 0.5 ? 1 : -1);
      const thick = lerp(2.3, 3.4, hash2(gx, gy, 137));
      stampLoop(cx, cy, ang, arcLen, curveR, thick, col, hVal, 0.88);
    }
  }

  // Pass B: Dense, plump interlocking warm champagne-bronze bouclé curls (matching Léa's woven melange)
  const gridB = 56;
  const cellB = TEX_SIZE / gridB;
  for (let gy = 0; gy < gridB; gy++) {
    for (let gx = 0; gx < gridB; gx++) {
      const density = hash2(gx, gy, 211);
      if (density > 0.70) continue;

      const cx = (gx + hash2(gx, gy, 223)) * cellB;
      const cy = (gy + hash2(gx, gy, 227)) * cellB;
      const ang = hash2(gx, gy, 229) * Math.PI * 2;
      const tone = hash2(gx, gy, 233);
      // Soft warm champagne-bronze to oatmeal-cream nubs (#c4ac86 -> #d8c6a7)
      const col: [number, number, number] = [
        lerp(194, 216, tone),
        lerp(170, 198, tone),
        lerp(132, 166, tone),
      ];
      const arcLen = lerp(2.0, 3.6, hash2(gx, gy, 239));
      const curveR = lerp(1.0, 2.1, hash2(gx, gy, 241)) * (hash2(gx, gy, 251) > 0.5 ? 1 : -1);
      const thick = lerp(2.0, 2.9, hash2(gx, gy, 257));
      stampLoop(cx, cy, ang, arcLen, curveR, thick, col, 236, 0.76);
    }
  }

  const colorData = new Uint8Array(totalPx * 4);
  const bumpData = new Uint8Array(totalPx * 4);
  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    colorData[idx] = Math.max(0, Math.min(255, Math.round(rBuf[i])));
    colorData[idx + 1] = Math.max(0, Math.min(255, Math.round(gBuf[i])));
    colorData[idx + 2] = Math.max(0, Math.min(255, Math.round(bBuf[i])));
    colorData[idx + 3] = 255;

    const bv = Math.max(0, Math.min(255, Math.round(hBuf[i])));
    bumpData[idx] = bv;
    bumpData[idx + 1] = bv;
    bumpData[idx + 2] = bv;
    bumpData[idx + 3] = 255;
  }

  cachedTextures = {
    bronzeBoucleMap: createDataTexture(colorData, TEX_SIZE, true),
    bronzeBoucleBumpMap: createDataTexture(bumpData, TEX_SIZE, false),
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
 * Reprojects face-consistent real-world metric UVs onto a BoxGeometry-derived volume
 * so bouclé loop scale (~26 cm per 512×512 tile) is 100% uniform on top, front, back, and sides
 * with zero stretching. Each of the 6 BoxGeometry groups gets its dominant orthogonal plane projection.
 */
function applyUniformMetricBoxUVs(geo: THREE.BufferGeometry, tileMetres = 0.26): void {
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const idx = geo.getIndex();
  if (!idx) return;

  // BoxGeometry creates 6 contiguous material groups:
  // 0: +X (right), 1: -X (left), 2: +Y (top), 3: -Y (bottom), 4: +Z (front), 5: -Z (back)
  const groups = geo.groups;
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const g = groups[gIdx];
    for (let k = g.start; k < g.start + g.count; k++) {
      const vi = idx.getX(k);
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      let u = 0;
      let v = 0;
      if (gIdx === 0 || gIdx === 1) {
        // Left / Right faces -> project onto (Z, Y)
        u = z / tileMetres;
        v = y / tileMetres;
      } else if (gIdx === 2 || gIdx === 3) {
        // Top / Bottom faces -> project onto (X, Z)
        u = x / tileMetres;
        v = z / tileMetres;
      } else {
        // Front / Back faces -> project onto (X, Y)
        u = x / tileMetres;
        v = y / tileMetres;
      }
      uv.setXY(vi, u, v);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Applies uniform real-world metric cylindrical UVs to a LatheGeometry plinth
 * so bouclé loops have identical scale around the drum circumference and height (zero stretching!).
 */
function applyUniformLatheUVs(
  geo: THREE.BufferGeometry,
  profile: THREE.Vector2[],
  radialSegs: number,
  tileMetres = 0.26
): void {
  const uv = geo.getAttribute('uv');
  // Compute cumulative arc length along the lathe profile
  const arcLen: number[] = [0];
  for (let j = 1; j < profile.length; j++) {
    arcLen.push(arcLen[j - 1] + profile[j].distanceTo(profile[j - 1]));
  }
  // Use average outer radius for clean horizontal circumference scaling
  const outerR = profile[2]?.x ?? 0.32;
  const circumference = Math.PI * 2 * outerR;
  const uScale = circumference / tileMetres;

  const stride = profile.length;
  for (let i = 0; i <= radialSegs; i++) {
    const u = (i / radialSegs) * uScale;
    for (let j = 0; j < stride; j++) {
      const vi = i * stride + j;
      if (vi < uv.count) {
        uv.setXY(vi, u, arcLen[j] / tileMetres);
      }
    }
  }
  uv.needsUpdate = true;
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
  applyUniformMetricBoxUVs(geo, 0.26);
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
  applyUniformMetricBoxUVs(geo, 0.26);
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
      bumpScale: 0.0024,
      roughness: 0.92,
      metalness: 0.03,
    });

    // Slightly shaded matching bronze bouclé for the recessed swivel plinth under the overhang
    const bronzePlinthMat = new THREE.MeshStandardMaterial({
      color: '#e5ddd3',
      map: bronzeBoucleMap,
      bumpMap: bronzeBoucleBumpMap,
      bumpScale: 0.0020,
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
    const plinthRadialSegs = 60;
    const plinthGeo = new THREE.LatheGeometry(plinthProfile, plinthRadialSegs);
    applyUniformLatheUVs(plinthGeo, plinthProfile, plinthRadialSegs, 0.26);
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

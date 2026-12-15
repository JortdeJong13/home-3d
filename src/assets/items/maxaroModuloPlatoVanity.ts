import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';
import { createBrushedCopperMaterials } from './brushedCopperMaterial';

const OAK_TEX_SIZE = 512;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash2D(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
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

  const a = hash2D(x0, y0, seed);
  const b = hash2D(x1, y0, seed);
  const c = hash2D(x0, y1, seed);
  const d = hash2D(x1, y1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

let cachedLightOakTexture: THREE.DataTexture | null = null;

/**
 * Generates (and caches) a realistic, low-contrast 512×512 "Lichtbruin eiken" oak veneer texture
 * calibrated directly to the Maxaro Modulo Plato close-up reference:
 * - Warm muted natural oak hue (#bf9f82 -> #c7a88a -> #cfb092, ~13 RGB typical spread)
 * - Fine, straight, silky horizontal European oak fibers + whisper-soft cathedral grain flow
 * - Compact, naturally textured low-contrast pin-knots with gentle local grain wrap
 * - Smooth powdery-matte diorama surface (no bump map, no harsh dark stripes or speckles)
 *
 * Designed for a 2:1 physical UV aspect (~0.88 m wide × 0.44 m tall per repeat tile).
 */
export function getModuloLightOakTexture(): THREE.DataTexture {
  if (cachedLightOakTexture) return cachedLightOakTexture;

  const albedo = new Uint8Array(OAK_TEX_SIZE * OAK_TEX_SIZE * 4);

  // Compact organic oak knots sized in physical tile units (2:1 U:V aspect) matching Maxaro close-up
  const knots: Array<{
    u: number;
    v: number;
    rx: number;
    ry: number;
    angle: number;
    strength: number;
  }> = [
    { u: 0.13, v: 0.24, rx: 0.025, ry: 0.032, angle: 0.22, strength: 0.72 },
    { u: 0.37, v: 0.68, rx: 0.020, ry: 0.026, angle: -0.28, strength: 0.58 },
    { u: 0.63, v: 0.42, rx: 0.028, ry: 0.038, angle: 0.48, strength: 0.78 },
    { u: 0.84, v: 0.78, rx: 0.020, ry: 0.025, angle: -0.18, strength: 0.60 },
    { u: 0.49, v: 0.16, rx: 0.011, ry: 0.016, angle: 0.12, strength: 0.48 },
    { u: 0.78, v: 0.20, rx: 0.012, ry: 0.017, angle: -0.22, strength: 0.50 },
    { u: 0.22, v: 0.86, rx: 0.013, ry: 0.018, angle: 0.25, strength: 0.52 },
    { u: 0.92, v: 0.50, rx: 0.010, ry: 0.014, angle: -0.14, strength: 0.44 },
  ];

  for (let py = 0; py < OAK_TEX_SIZE; py++) {
    const v = (py + 0.5) / OAK_TEX_SIZE;
    for (let px = 0; px < OAK_TEX_SIZE; px++) {
      const u = (px + 0.5) / OAK_TEX_SIZE;

      // Multi-scale organic turbulence for crisp-yet-soft oak texture
      const warpNoise = periodicNoise2D(u * 2, v * 4, 2, 4, 19);
      const medTurb = periodicNoise2D(u * 8, v * 18, 8, 18, 131);
      const fineTurb = periodicNoise2D(u * 22, v * 48, 22, 48, 197);

      // 1. Compact natural oak knots with faint surrounding growth-ring whorl & gentle grain deflection
      let knotCore = 0;
      let knotWhorl = 0;
      let knotWarpV = 0;
      for (const k of knots) {
        let du = u - k.u;
        if (du > 0.5) du -= 1;
        if (du < -0.5) du += 1;
        let dv = v - k.v;
        if (dv > 0.5) dv -= 1;
        if (dv < -0.5) dv += 1;

        // Work in physical proportions (2:1 tile aspect -> physical X = du * 2, Y = dv)
        const pxDiff = du * 2.0;
        const pyDiff = dv;
        const ca = Math.cos(k.angle);
        const sa = Math.sin(k.angle);
        const ru = pxDiff * ca + pyDiff * sa;
        const rv = -pxDiff * sa + pyDiff * ca;

        const rPhysX = k.rx * 2.0;
        const rPhysY = k.ry;
        const nx = ru / rPhysX;
        const ny = rv / rPhysY;
        const dist2 = nx * nx + ny * ny;
        if (dist2 < 18.0) {
          const dist = Math.sqrt(dist2);
          // Organic textured knot edge (slightly irregular like real timber knots)
          const organicDist = dist * (0.76 + medTurb * 0.30 + fineTurb * 0.18);
          // Warm nutty-brown knot center fading softly outward
          const heart = Math.exp(-organicDist * organicDist * 2.4) * k.strength * 0.72;
          const halo = Math.exp(-organicDist * organicDist * 0.42) * k.strength * 0.36;
          // Soft concentric growth-ring crease hugging the knot
          const whorlRing =
            Math.exp(-Math.pow((organicDist - 1.28) / 0.52, 2)) *
            (0.5 + 0.5 * Math.sin(organicDist * 5.6)) *
            k.strength *
            0.30;
          knotCore += heart + halo;
          knotWhorl += whorlRing;
          knotWarpV += Math.exp(-dist2 * 0.22) * 0.025 * (dv >= 0 ? 1 : -1) * k.strength;
        }
      }

      // 2. Calm, straight-flowing European oak veneer grain + subtle broad cathedral arches
      const vWarped = v + (warpNoise - 0.5) * 0.036 + knotWarpV;

      // Broad, soft flat-sawn oak cathedral band (very low contrast, elongated along U)
      const cathedralField =
        vWarped * 3.4 +
        Math.sin(u * Math.PI * 2 + 0.7) * 0.30 +
        (warpNoise - 0.5) * 0.85 +
        (medTurb - 0.5) * 0.16;
      const cathedralWave = 0.5 + 0.5 * Math.sin(cathedralField * Math.PI * 2);
      const softCathedral = Math.pow(cathedralWave, 0.85);

      // Gentle horizontal veneer plank-zone warmth variation
      const plankBand = periodicNoise2D(u * 2, vWarped * 5, 2, 5, 47);
      const subBand = periodicNoise2D(u * 4, vWarped * 14, 4, 14, 73);

      // Crisp-yet-delicate fine horizontal oak fibers & subtle linear oak vessels
      const oakFiber = periodicNoise2D(u * 6, vWarped * 52, 6, 52, 109);
      const fineFiber = periodicNoise2D(u * 14, vWarped * 144, 14, 144, 163);
      const microVessel = periodicNoise2D(u * 26, vWarped * 256, 26, 256, 251);
      const vesselHairline = Math.max(0, microVessel - 0.62) * 1.85;

      // Preserve exact ~13 RGB natural oak spread (matching p10..p90 of the Maxaro close-up!)
      const baseTone = clamp(
        0.50 +
          (plankBand - 0.5) * 0.54 +
          (subBand - 0.5) * 0.34 +
          (softCathedral - 0.5) * 0.36 +
          (oakFiber - 0.5) * 0.40 +
          (fineFiber - 0.5) * 0.28 -
          vesselHairline * 0.20 -
          knotWhorl * 0.52,
        0,
        1
      );

      // Exact natural warm light-brown oak calibrated to Maxaro close-up:
      // Typical p10..p90: ~#bf9e81 (191,158,129) -> #cca98c (204,172,142), mean ~#c6a688 (198,166,136)
      // Soft natural knots dip smoothly toward #a78468 (167,132,104 -> p01 ~178,146,118)
      let r = lerp(183, 213, baseTone);
      let g = lerp(150, 181, baseTone);
      let b = lerp(122, 151, baseTone);

      const kFactor = clamp(knotCore, 0, 0.90);
      r = lerp(r, 165, kFactor);
      g = lerp(g, 132, kFactor);
      b = lerp(b, 105, kFactor);

      const idx = (py * OAK_TEX_SIZE + px) * 4;
      albedo[idx] = Math.round(clamp(r, 0, 255));
      albedo[idx + 1] = Math.round(clamp(g, 0, 255));
      albedo[idx + 2] = Math.round(clamp(b, 0, 255));
      albedo[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(albedo, OAK_TEX_SIZE, OAK_TEX_SIZE, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedLightOakTexture = tex;
  return tex;
}

/**
 * Applies clean planar UVs to a box or extruded cabinet panel.
 * - `verticalGrain = false` (default): oak grain runs horizontally along X/Z faces (drawer fronts).
 * - `verticalGrain = true`: oak grain runs vertically along Y (12 mm outer side panels, matching photo).
 */
function applyOakPanelUVs(
  geometry: THREE.BufferGeometry,
  uOffset: number,
  vOffset: number,
  verticalGrain = false
): void {
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  if (!pos || !norm || !uv) return;

  const scaleU = 1.12; // ~0.89 m per horizontal grain repeat (matches 80 cm drawer front width)
  const scaleV = 2.15; // ~0.46 m per cross-grain repeat (fine straight oak veneer proportions)

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));

    let u: number;
    let v: number;
    if (verticalGrain) {
      if (nx >= 0.5) {
        u = y * scaleU + uOffset;
        v = z * scaleV + vOffset;
      } else if (ny >= 0.5) {
        u = z * scaleU + uOffset;
        v = x * scaleV + vOffset;
      } else {
        u = y * scaleU + uOffset;
        v = x * scaleV + vOffset;
      }
    } else {
      if (nx >= 0.5) {
        u = z * scaleU + uOffset;
        v = y * scaleV + vOffset;
      } else if (ny >= 0.5) {
        u = x * scaleU + uOffset;
        v = z * scaleV + vOffset;
      } else {
        u = x * scaleU + uOffset;
        v = y * scaleV + vOffset;
      }
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Builds an extruded handleless (FP50 greeploos) drawer front with a crisp 42° recessed
 * top finger-pull bevel groove along its upper edge, centered in X, spanning:
 * - X: [-frontW/2, +frontW/2]
 * - Y: [0, frontH]
 * - Z: [0, frontThick] (back at Z = 0, flat front face at Z = +frontThick)
 */
function createHandlelessDrawerFrontGeo(
  frontW: number,
  frontH: number,
  frontThick: number,
  uOffset: number,
  vOffset: number
): THREE.BufferGeometry {
  const bevelH = 0.018; // 1.8 cm crisp angled finger-pull chamfer along top edge
  const topLipT = 0.005; // 5 mm flat back lip at top of bevel

  // 2D profile in (X_shape = -Z_local, Y_shape = Y_local), extruded along +Z_shape -> rotated +90° around Y!
  // Let's trace directly in (x = zLocal, y = yLocal) and rotateY(-Math.PI / 2):
  // After rotateY(-PI/2): (x, y, z) -> (-z, y, x). So x -> +Z_local, -z -> X_local!
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(frontThick, 0);
  shape.lineTo(frontThick, frontH - bevelH);
  shape.lineTo(topLipT, frontH);
  shape.lineTo(0, frontH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: frontW,
    bevelEnabled: false,
    steps: 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(frontW / 2, 0, 0);
  geo.computeVertexNormals();
  applyOakPanelUVs(geo, uOffset, vOffset, false);
  return geo;
}

/**
 * Builds the 1.2 cm Solid Surface countertop with a subtle architectural micro-bevel on
 * the top perimeter, normalized to exact `width × thick × depth` centered in XZ, Y in [0, thick].
 */
function createSolidSurfaceTopGeo(
  width: number,
  thick: number,
  depth: number
): THREE.BufferGeometry {
  const bevel = 0.0014;
  const hw = width / 2 - bevel;
  const hd = depth / 2 - bevel;
  const r = 0.002; // crisp 2 mm architectural corner ease

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, thick - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);

  // Normalize to exact target dimensions (0.0 mm error)
  geo.computeBoundingBox();
  const bb2 = geo.boundingBox!;
  geo.scale(
    width / (bb2.max.x - bb2.min.x),
    thick / (bb2.max.y - bb2.min.y),
    depth / (bb2.max.z - bb2.min.z)
  );
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the Maxaro Clasico round thin-walled ceramic vessel bowl (`K120-0280MW`):
 * - Outer diameter: exact Ø 35.5 cm (R = 0.1775 m)
 * - Height: exact 12.0 cm (Y: 0.000 .. 0.120 m)
 * - Vertical upper walls transitioning smoothly via a soft bottom curve to the countertop base,
 *   thin ~8 mm rounded upper rim, and gently sloped concave inner basin floor.
 */
function createClasicoVesselBowlGeo(): THREE.BufferGeometry {
  const outerR = 0.1775; // Exact Ø 35.5 cm
  const wallT = 0.008;   // Crisp 8 mm thin-walled ceramic
  const innerR = outerR - wallT; // 0.1695 m
  const h = 0.120;       // Exact 12.0 cm height
  const baseR = 0.136;   // Slightly tapered seated base per Maxaro photo
  const curveH = 0.038;  // Smooth lower curve height

  const pts: THREE.Vector2[] = [];
  // Center bottom (closed solid base resting flush on countertop Y = 0)
  pts.push(new THREE.Vector2(0.0005, 0.0));
  pts.push(new THREE.Vector2(baseR, 0.0));

  // Smooth lower exterior transition curve (quarter-ellipse from baseR -> outerR)
  const lowerSegs = 10;
  for (let i = 1; i <= lowerSegs; i++) {
    const a = (i / lowerSegs) * (Math.PI / 2);
    const r = baseR + (outerR - baseR) * Math.sin(a);
    const y = curveH * (1 - Math.cos(a));
    pts.push(new THREE.Vector2(r, y));
  }

  // Straight vertical upper exterior wall
  pts.push(new THREE.Vector2(outerR, h - 0.004));

  // Smoothly rounded 8 mm ceramic top lip peaking at exact Y = 0.120 m
  const rimR = wallT / 2;
  const rimMidR = outerR - rimR;
  const rimMidY = h - rimR;
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    const r = rimMidR + rimR * Math.cos(a);
    const y = rimMidY + rimR * Math.sin(a);
    pts.push(new THREE.Vector2(r, y));
  }

  // Straight vertical inner basin wall
  pts.push(new THREE.Vector2(innerR, 0.046));

  // Smooth inner concave bowl floor curving gently into central drain recess
  const innerCurvePts: Array<[number, number]> = [
    [0.166, 0.036],
    [0.156, 0.027],
    [0.138, 0.021],
    [0.110, 0.0175],
    [0.072, 0.0155],
    [0.036, 0.014],
    [0.033, 0.0115],
    [0.0005, 0.0115],
  ];
  for (const [r, y] of innerCurvePts) {
    pts.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(pts, 48);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one Fortifura Calvi Slim 32 cm PVD Brushed Copper Opbouw Basin Faucet (`SW970030`):
 * - Total height: exact 32.0 cm (Y: 0.000 .. 0.320 m)
 * - Slim straight vertical cylindrical body (Ø 3.5 cm) with flat base escutcheon (Ø 4.8 cm)
 * - Slim horizontal tubular spout (16.8 cm reach, Ø 1.96 cm) exiting at Y = 25.8 cm with a crisp
 *   tight 90° downward bend at the tip, machined aerator seam ring, and recessed aerator at Y = 20.0 cm
 * - Slim cylindrical top mixer cap with thin straight round pin lever parallel above the spout
 */
function buildFortifuraCalviSlimFaucetGroup(
  copperMat: THREE.MeshStandardMaterial,
  copperAccentMat: THREE.MeshStandardMaterial,
  copperSeamMat: THREE.MeshStandardMaterial,
  namePrefix: string
): THREE.Group {
  const faucet = new THREE.Group();
  faucet.name = namePrefix;

  const totalH = 0.320; // Exact 32.0 cm total height (SW970030)
  const bodyR = 0.0175; // Ø 3.5 cm slim cylindrical column
  const baseR = 0.024;  // Ø 4.8 cm flat base escutcheon
  const baseH = 0.005;  // Crisp 5 mm thin flat escutcheon ring

  // 1. Subtle flat base escutcheon collar resting flush on countertop (Y = 0)
  const basePts: THREE.Vector2[] = [
    new THREE.Vector2(0.0005, 0.0),
    new THREE.Vector2(baseR, 0.0),
    new THREE.Vector2(baseR, 0.0028),
    new THREE.Vector2(baseR - 0.0018, 0.0044),
    new THREE.Vector2(bodyR + 0.001, baseH),
    new THREE.Vector2(bodyR, baseH),
    new THREE.Vector2(0.0005, baseH),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, 28);
  baseGeo.computeVertexNormals();
  const baseCollar = new THREE.Mesh(baseGeo, copperAccentMat);
  baseCollar.name = `${namePrefix}_base_escutcheon`;
  faucet.add(baseCollar);

  // 2. Slim straight vertical cylindrical column up to top mixer cartridge seam
  const seamY = 0.285;
  const seamH = 0.0015;
  const lowerBodyH = seamY - baseH;
  const lowerBody = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR, bodyR, lowerBodyH, 28),
    copperMat
  );
  lowerBody.name = `${namePrefix}_body`;
  lowerBody.position.y = baseH + lowerBodyH / 2;
  faucet.add(lowerBody);

  // Hairline dark bronze seam ring below upper mixer cap
  const seamRing = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR * 0.96, bodyR * 0.96, seamH, 24),
    copperSeamMat
  );
  seamRing.name = `${namePrefix}_seam`;
  seamRing.position.y = seamY + seamH / 2;
  faucet.add(seamRing);

  // Slim cylindrical upper mixer cap reaching exact Y = 0.320 m
  const capBottomY = seamY + seamH;
  const capH = totalH - capBottomY;
  const topCap = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR, bodyR, capH, 28),
    copperMat
  );
  topCap.name = `${namePrefix}_top_cap`;
  topCap.position.y = capBottomY + capH / 2;
  faucet.add(topCap);

  // 3. Minimalist thin round pin lever pointing forward along +Z above spout (matching photo & CAD)
  const leverY = 0.304;
  const leverPinR = 0.0036; // Ø 7.2 mm slender uniform pin lever
  const leverPinLen = 0.056;
  const leverPinGeo = new THREE.CylinderGeometry(leverPinR * 0.94, leverPinR, leverPinLen, 16);
  leverPinGeo.rotateX(Math.PI / 2);
  const leverPin = new THREE.Mesh(leverPinGeo, copperMat);
  leverPin.name = `${namePrefix}_lever_pin`;
  leverPin.position.set(0, leverY, bodyR - 0.002 + leverPinLen / 2);
  faucet.add(leverPin);

  // Clean small rounded tip on pin lever
  const leverTip = new THREE.Mesh(new THREE.SphereGeometry(leverPinR * 0.94, 12, 10), copperMat);
  leverTip.name = `${namePrefix}_lever_tip`;
  leverTip.position.set(0, leverY, bodyR - 0.002 + leverPinLen);
  faucet.add(leverTip);

  // 4. Slim horizontal tubular spout (16.8 cm reach) with crisp tight 90° downward bend
  // Exits at Y = 0.258 m, straight horizontal to Z = 0.134 m, tight quarter-circle bend (R = 0.034 m)
  // down to straight vertical nozzle section ending at exact aerator tip (0, 0.200, 0.168)
  const spoutR = 0.0098; // Ø 1.96 cm crisp tubular spout per Calvi Slim CAD
  const spoutExitY = 0.258;
  const spoutReachZ = 0.168;
  const bendR = 0.034;
  const bendStartZ = spoutReachZ - bendR; // 0.134 m
  const bendEndY = spoutExitY - bendR;    // 0.224 m
  const nozzleBottomY = 0.200;

  const spoutPath = new THREE.CurvePath<THREE.Vector3>();
  spoutPath.add(
    new THREE.LineCurve3(
      new THREE.Vector3(0, spoutExitY, bodyR - 0.004),
      new THREE.Vector3(0, spoutExitY, bendStartZ)
    )
  );
  // Crisp circular-arc cubic Bézier quarter-bend (kappa = 0.55228475 * R)
  const k = 0.55228475 * bendR;
  spoutPath.add(
    new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, spoutExitY, bendStartZ),
      new THREE.Vector3(0, spoutExitY, bendStartZ + k),
      new THREE.Vector3(0, bendEndY + k, spoutReachZ),
      new THREE.Vector3(0, bendEndY, spoutReachZ)
    )
  );
  spoutPath.add(
    new THREE.LineCurve3(
      new THREE.Vector3(0, bendEndY, spoutReachZ),
      new THREE.Vector3(0, nozzleBottomY, spoutReachZ)
    )
  );

  const spoutMesh = new THREE.Mesh(
    new THREE.TubeGeometry(spoutPath, 36, spoutR, 20, false),
    copperMat
  );
  spoutMesh.name = `${namePrefix}_spout`;
  faucet.add(spoutMesh);

  // Crisp machined aerator housing seam ring ~1.4 cm above tip (visible in CAD doc_3)
  const aeratorSeam = new THREE.Mesh(
    new THREE.CylinderGeometry(spoutR * 1.01, spoutR * 1.01, 0.0014, 20),
    copperSeamMat
  );
  aeratorSeam.name = `${namePrefix}_aerator_seam`;
  aeratorSeam.position.set(0, nozzleBottomY + 0.014, spoutReachZ);
  faucet.add(aeratorSeam);

  // Recessed aerator outlet insert flush inside spout tip at Y = 0.200 m, Z = 0.168 m
  const aeratorInsert = new THREE.Mesh(
    new THREE.CylinderGeometry(spoutR * 0.84, spoutR * 0.84, 0.002, 18),
    copperSeamMat
  );
  aeratorInsert.name = `${namePrefix}_aerator`;
  aeratorInsert.position.set(0, nozzleBottomY + 0.001, spoutReachZ);
  faucet.add(aeratorInsert);

  return faucet;
}

/**
 * Maxaro Modulo Plato 160 cm Floating Double Vanity + Solid Surface Top + 2× Clasico Bowls
 * + 2× Fortifura Calvi Slim 32 cm Copper Faucets (`SW970030`) + 2× Fortifura Calvi Always Open Drains (`SW799405`)
 *
 * Exact verified product composition (finalized bathroom configuration):
 * - Cabinet (`BMK18-02563`): 2× `C17-0800` modules + 4× `FP50-0800` handleless oak fronts + 12 mm side panels
 *   - Overall size: 160.4 × 46.0 × 63.0 cm (Lichtbruin eiken), wall-hung at +13.8 cm above bathroom floor
 *   - All 4 drawers (`drawer_tl`, `drawer_bl`, `drawer_tr`, `drawer_br`) smoothly slide open 35.0 cm on hover
 *     and toggle-pin open on click, with matte metal interior boxes and open-rear U-shaped siphon cutouts on upper drawers.
 * - Countertop (`T16-1600-19500`): 160.4 × 46.0 × 1.2 cm matte white Solid Surface (Y = +76.8..+78.0 cm)
 * - 2× Maxaro Clasico round ceramic vessel bowls (`K120-0280MW`): Ø 35.5 × 12.0 cm (Y = +78.0..+90.0 cm)
 *   centered at X = ±40.0 cm, Z = +2.5 cm, each with Fortifura Calvi Always Open PVD brushed-copper drain
 *   (`SW799405`, Ø 7.2 cm domed mushroom cap hovering ~1 cm above a Ø 6.25 cm collar).
 * - 2× Fortifura Calvi Slim 32 cm PVD brushed-copper opbouw faucets (`SW970030`): 32.0 cm tall (Y = +78.0..+110.0 cm),
 *   16.8 cm spout reach, tight 90° downward bend, mounted symmetrically at 10 o'clock / 2 o'clock (`Schuin`).
 *
 * Local coordinate system (160.4 × 46.0 × 96.2 cm, placed at elevationOffsetY = 0.138 m):
 * - X spans [-0.802, +0.802 m] (exact 160.4 cm)
 * - Y spans [0.000, +0.962 m] (0.000 = cabinet bottom -> 0.630 = cabinet top -> 0.642 = countertop -> 0.762 = bowl rim -> 0.962 = faucet top)
 * - Z spans [-0.230, +0.230 m] (back panel flush on tiled wall at -0.230 m, closed drawer fronts & top flush at +0.230 m)
 */
export const maxaroModuloPlatoVanityPrefab: AssetPrefabDefinition = {
  prefabId: 'maxaro_modulo_plato_vanity_160',
  defaultLabel:
    'Maxaro Modulo Plato 160 cm Badkamermeubel (Lichtbruin Eiken · Clasico · Fortifura Calvi Slim 32 cm Koper)',
  defaultDimensions: {
    width: cm(
      160.4,
      'user_supplied',
      'Maxaro Modulo Plato BMK18-02563 (2× C17-0800 + 12 mm zijpanelen) + Solid Surface top T16-1600-19500: 160.4 cm'
    ),
    depth: cm(
      46.0,
      'user_supplied',
      'Maxaro Modulo Plato 160 cm onderkast & Solid Surface top diepte: 46.0 cm'
    ),
    height: cm(
      96.2,
      'calculated',
      '63.0 cm kast + 1.2 cm Solid Surface top + 32.0 cm Fortifura Calvi Slim koperen kraan (SW970030) = 96.2 cm (gemonteerd op +13.8 cm -> +110.0 cm)'
    ),
  },
  build3D: ({ width, depth, height, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const oakMap = getModuloLightOakTexture();
    const { primary: copperMat, accent: copperAccentMat, seam: copperSeamMat } =
      createBrushedCopperMaterials();

    // --- Materials (soft matte architectural diorama calibration) ---
    const oakFrontMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakMap,
      roughness: 0.87,
      metalness: 0.0,
    });
    const oakGripShadowMat = new THREE.MeshStandardMaterial({
      color: '#ae8d71',
      roughness: 0.89,
      metalness: 0.0,
    });
    const carcassMat = new THREE.MeshStandardMaterial({
      color: '#eae7e1',
      roughness: 0.89,
      metalness: 0.0,
    });
    const drawerMetalSideMat = new THREE.MeshStandardMaterial({
      color: '#d4d6d9',
      roughness: 0.58,
      metalness: 0.14,
    });
    const drawerFloorMat = new THREE.MeshStandardMaterial({
      color: '#e6e4df',
      roughness: 0.86,
      metalness: 0.0,
    });
    const runnerSteelMat = new THREE.MeshStandardMaterial({
      color: '#b5bac0',
      roughness: 0.42,
      metalness: 0.36,
    });
    const siphonMat = new THREE.MeshStandardMaterial({
      color: '#cfd2d6',
      roughness: 0.52,
      metalness: 0.22,
    });
    const solidSurfaceMat = new THREE.MeshStandardMaterial({
      color: '#f5f4f0',
      roughness: 0.86,
      metalness: 0.0,
    });
    const ceramicBowlMat = new THREE.MeshStandardMaterial({
      color: '#f7f6f3',
      roughness: 0.82,
      metalness: 0.0,
    });
    const drainRecessMat = new THREE.MeshStandardMaterial({
      color: '#524942',
      roughness: 0.76,
      metalness: 0.12,
    });
    const triggerMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // --- Canonical Sub-Assembly Coordinates ---
    const halfW = width / 2;       // 0.802 m
    const halfD = depth / 2;       // 0.230 m
    const cabinetH = 0.630;        // 63.0 cm cabinet body
    const topThick = 0.012;        // 1.2 cm Solid Surface countertop
    const topSurfaceY = cabinetH + topThick; // 0.642 m (+78.0 cm above bathroom floor)
    const sidePanelT = 0.012;      // 12 mm outer light-oak side panels
    const frontThick = 0.022;      // 2.2 cm FP50-0800 drawer fronts
    const frontBackZ = halfD - frontThick; // +0.208 m

    // =========================================================================
    // 1. CABINET CARCASS + 12 MM LIGHT-OAK SIDE PANELS (Y: 0.000 .. 0.630 m)
    // =========================================================================
    const sidePanelDepth = depth - frontThick; // 0.438 m (from back wall -0.230 to +0.208)
    for (const side of [-1, 1] as const) {
      const sideGeo = new THREE.BoxGeometry(sidePanelT, cabinetH, sidePanelDepth);
      applyOakPanelUVs(sideGeo, side < 0 ? 0.14 : 0.62, side < 0 ? 0.21 : 0.48, true);
      const sidePanel = new THREE.Mesh(sideGeo, oakFrontMat);
      sidePanel.name = side < 0 ? 'vanity_side_panel_left' : 'vanity_side_panel_right';
      sidePanel.position.set(
        side * (halfW - sidePanelT / 2),
        cabinetH / 2,
        -halfD + sidePanelDepth / 2
      );
      group.add(sidePanel);
    }

    const innerSpanW = width - 2 * sidePanelT; // 1.580 m between oak side panels
    const backT = 0.016;
    const carcassBack = new THREE.Mesh(
      new THREE.BoxGeometry(innerSpanW, cabinetH, backT),
      carcassMat
    );
    carcassBack.name = 'vanity_carcass_back';
    carcassBack.position.set(0, cabinetH / 2, -halfD + backT / 2);
    group.add(carcassBack);

    const botT = 0.016;
    const carcassInteriorDepth = sidePanelDepth - backT - 0.002; // stops 2 mm behind drawer fronts
    const carcassInteriorCenterZ = -halfD + backT + carcassInteriorDepth / 2;
    const carcassBottom = new THREE.Mesh(
      new THREE.BoxGeometry(innerSpanW, botT, carcassInteriorDepth),
      carcassMat
    );
    carcassBottom.name = 'vanity_carcass_bottom';
    carcassBottom.position.set(0, botT / 2, carcassInteriorCenterZ);
    group.add(carcassBottom);

    // Inner carcass melamine side liners (1.4 cm inside the 12 mm oak exterior cheeks)
    const innerSideT = 0.014;
    for (const side of [-1, 1] as const) {
      const liner = new THREE.Mesh(
        new THREE.BoxGeometry(innerSideT, cabinetH - botT, carcassInteriorDepth),
        carcassMat
      );
      liner.name = side < 0 ? 'vanity_inner_wall_left' : 'vanity_inner_wall_right';
      liner.position.set(
        side * (halfW - sidePanelT - innerSideT / 2),
        botT + (cabinetH - botT) / 2,
        carcassInteriorCenterZ
      );
      group.add(liner);
    }

    // Central structural divider wall between the two C17-0800 80 cm cabinet modules
    const centerDivT = 0.018;
    const centerDivider = new THREE.Mesh(
      new THREE.BoxGeometry(centerDivT, cabinetH - botT, carcassInteriorDepth),
      carcassMat
    );
    centerDivider.name = 'vanity_center_divider';
    centerDivider.position.set(0, botT + (cabinetH - botT) / 2, carcassInteriorCenterZ);
    group.add(centerDivider);

    // Top rear structural rail & recessed warm-oak finger-pull shadow rails behind bevel grooves
    const topRearRail = new THREE.Mesh(
      new THREE.BoxGeometry(innerSpanW - 2 * innerSideT, 0.018, 0.065),
      carcassMat
    );
    topRearRail.name = 'vanity_top_rear_rail';
    topRearRail.position.set(0, cabinetH - 0.009, -halfD + backT + 0.0325);
    group.add(topRearRail);

    // Subtle recessed warm-oak grip-channel rails tucked behind the upper & lower bevel grooves
    for (const [tag, railY, railH] of [
      ['upper', cabinetH - 0.010, 0.018],
      ['lower', 0.312, 0.016],
    ] as const) {
      const gripBacking = new THREE.Mesh(
        new THREE.BoxGeometry(innerSpanW - 2 * innerSideT, railH, 0.016),
        oakGripShadowMat
      );
      gripBacking.name = `vanity_grip_channel_${tag}`;
      gripBacking.position.set(0, railY, frontBackZ - 0.010);
      group.add(gripBacking);
    }

    // Horizontal steel soft-close drawer runner rails inside both bays
    const bayOuterInnerX = halfW - sidePanelT - innerSideT; // 0.776 m
    const bayCenterInnerX = centerDivT / 2;                 // 0.009 m
    const runnerLen = 0.375;
    const runnerGeo = new THREE.BoxGeometry(0.008, 0.016, runnerLen);
    for (const side of [-1, 1] as const) {
      for (const runnerY of [0.044, 0.360]) {
        const outerRunner = new THREE.Mesh(runnerGeo, runnerSteelMat);
        outerRunner.position.set(side * (bayOuterInnerX - 0.004), runnerY, frontBackZ - runnerLen / 2 - 0.006);
        group.add(outerRunner);

        const innerRunner = new THREE.Mesh(runnerGeo, runnerSteelMat);
        innerRunner.position.set(side * (bayCenterInnerX + 0.004), runnerY, frontBackZ - runnerLen / 2 - 0.006);
        group.add(innerRunner);
      }
    }

    // Compact space-saving flat siphon traps inside the top rear of each bay (aligned cleanly inside
    // the upper drawers' open-rear U-cutouts — zero collision when drawers slide forward 35 cm!)
    const bowlCentersX = [-0.400, 0.400] as const;
    const bowlCenterZ = 0.025;
    for (const bx of bowlCentersX) {
      const tag = bx < 0 ? 'left' : 'right';
      const downPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.020, 0.020, 0.105, 16),
        siphonMat
      );
      downPipe.name = `vanity_siphon_down_${tag}`;
      downPipe.position.set(bx, cabinetH - 0.0525, bowlCenterZ);
      group.add(downPipe);

      const elbow = new THREE.Mesh(
        new THREE.SphereGeometry(0.023, 14, 12),
        siphonMat
      );
      elbow.position.set(bx, cabinetH - 0.105, bowlCenterZ);
      group.add(elbow);

      const wallLen = bowlCenterZ - (-halfD + backT);
      const wallPipeGeo = new THREE.CylinderGeometry(0.019, 0.019, wallLen, 16);
      wallPipeGeo.rotateX(Math.PI / 2);
      const wallPipe = new THREE.Mesh(wallPipeGeo, siphonMat);
      wallPipe.name = `vanity_siphon_wall_${tag}`;
      wallPipe.position.set(bx, cabinetH - 0.105, bowlCenterZ - wallLen / 2);
      group.add(wallPipe);
    }

    // =========================================================================
    // 2. FOUR INDEPENDENT INTERACTIVE SLIDING DRAWERS (35.0 cm smooth travel)
    //    `drawer_tl`, `drawer_bl`, `drawer_tr`, `drawer_br`
    // =========================================================================
    const centerReveal = 0.004;  // 4 mm crisp center vertical seam matching Maxaro close-up
    const outerInset = 0.0005;   // 0.5 mm flush outer alignment within 160.4 cm
    const drawerFrontW = halfW - centerReveal / 2 - outerInset; // 0.7995 m (~80.0 cm)
    const rowGap = 0.005;        // 5 mm crisp horizontal finger-pull shadow gap between upper & lower rows
    const topReveal = 0.001;     // 1 mm crisp shadow hairline beneath Solid Surface top
    const drawerFrontH = (cabinetH - rowGap - topReveal) / 2; // 0.312 m (31.2 cm)
    const drawerSlideDist = 0.350; // Exact 35.0 cm smooth slide-out travel along local +Z

    // Interior metal drawer box dimensions (Blum-style thin matte-grey double walls)
    const bayCenterOffset = (bayCenterInnerX + bayOuterInnerX) / 2; // 0.3925 m
    const boxOuterW = 0.736;  // 1.55 cm runner clearance per side inside 76.7 cm bay
    const boxDepth = 0.386;   // Z: -0.178 .. +0.208 m (3.6 cm rear clearance inside carcass)
    const boxWallT = 0.012;   // 1.2 cm sleek matte-grey drawer side/back walls
    const boxFloorT = 0.012;  // 1.2 cm drawer floor plate
    const boxRearZ = frontBackZ - boxDepth; // -0.178 m

    const drawerSpecs: Array<{
      subId: 'drawer_tl' | 'drawer_bl' | 'drawer_tr' | 'drawer_br';
      colSign: -1 | 1;
      isUpper: boolean;
      frontBottomY: number;
      uOffset: number;
      vOffset: number;
    }> = [
      { subId: 'drawer_tl', colSign: -1, isUpper: true, frontBottomY: drawerFrontH + rowGap, uOffset: 0.03, vOffset: 0.14 },
      { subId: 'drawer_bl', colSign: -1, isUpper: false, frontBottomY: 0.0, uOffset: 0.27, vOffset: 0.52 },
      { subId: 'drawer_tr', colSign: 1, isUpper: true, frontBottomY: drawerFrontH + rowGap, uOffset: 0.61, vOffset: 0.28 },
      { subId: 'drawer_br', colSign: 1, isUpper: false, frontBottomY: 0.0, uOffset: 0.44, vOffset: 0.71 },
    ];

    for (const ds of drawerSpecs) {
      const frontCenterX = ds.colSign * (centerReveal / 2 + drawerFrontW / 2);
      const bayCenterX = ds.colSign * bayCenterOffset;
      const bowlX = ds.colSign * 0.400;

      // Sliding root group moves strictly along local +Z from 0.000 -> +0.350 m
      const slideGroup = new THREE.Group();
      slideGroup.name = `slide_${ds.subId}`;
      group.add(slideGroup);

      // 2a. Handleless beveled light-oak drawer front (FP50-0800)
      const frontGeo = createHandlelessDrawerFrontGeo(
        drawerFrontW,
        drawerFrontH,
        frontThick,
        ds.uOffset,
        ds.vOffset
      );
      const frontMesh = new THREE.Mesh(frontGeo, oakFrontMat);
      frontMesh.name = `vanity_${ds.subId}_front`;
      frontMesh.position.set(frontCenterX, ds.frontBottomY, frontBackZ);
      slideGroup.add(frontMesh);

      // 2b. Interior Drawer Box (matte light-grey metal sides + light floor; upper drawers with U siphon cutout!)
      const boxFloorY = ds.isUpper ? ds.frontBottomY + 0.022 : 0.024;
      const boxSideH = ds.isUpper ? 0.135 : 0.165;
      const boxMidY = boxFloorY + boxSideH / 2;
      const boxMidZ = boxRearZ + boxDepth / 2;
      const innerFrontLinerT = 0.006;

      const drawerInteractiveMeshes: THREE.Object3D[] = [frontMesh];

      // Left & right sleek metal drawer sides
      for (const s of [-1, 1] as const) {
        const sideMesh = new THREE.Mesh(
          new THREE.BoxGeometry(boxWallT, boxSideH, boxDepth),
          drawerMetalSideMat
        );
        sideMesh.name = `vanity_${ds.subId}_side_${s < 0 ? 'l' : 'r'}`;
        sideMesh.position.set(bayCenterX + s * (boxOuterW / 2 - boxWallT / 2), boxMidY, boxMidZ);
        slideGroup.add(sideMesh);
        drawerInteractiveMeshes.push(sideMesh);
      }

      // Inner metal front panel tucked directly behind the oak front
      const innerFront = new THREE.Mesh(
        new THREE.BoxGeometry(boxOuterW - 2 * boxWallT, boxSideH, innerFrontLinerT),
        drawerMetalSideMat
      );
      innerFront.position.set(bayCenterX, boxMidY, frontBackZ - innerFrontLinerT / 2);
      slideGroup.add(innerFront);

      if (!ds.isUpper) {
        // Full uninterrupted rectangular lower drawer box
        const floorPlate = new THREE.Mesh(
          new THREE.BoxGeometry(boxOuterW - 2 * boxWallT, boxFloorT, boxDepth - innerFrontLinerT - boxWallT),
          drawerFloorMat
        );
        floorPlate.name = `vanity_${ds.subId}_floor`;
        floorPlate.position.set(
          bayCenterX,
          boxFloorY + boxFloorT / 2,
          boxRearZ + boxWallT + (boxDepth - innerFrontLinerT - boxWallT) / 2
        );
        slideGroup.add(floorPlate);
        drawerInteractiveMeshes.push(floorPlate);

        const rearWall = new THREE.Mesh(
          new THREE.BoxGeometry(boxOuterW - 2 * boxWallT, boxSideH, boxWallT),
          drawerMetalSideMat
        );
        rearWall.name = `vanity_${ds.subId}_rear`;
        rearWall.position.set(bayCenterX, boxMidY, boxRearZ + boxWallT / 2);
        slideGroup.add(rearWall);
      } else {
        // Upper drawer with authentic open-rear U-shaped siphon cutout centered on bowl drain (X = ±0.400 m)
        const cutoutW = 0.170; // 17.0 cm wide around Ø 4.6 cm siphon trap
        const cutoutFrontZ = 0.095; // 7.0 cm clear in front of siphon center (Z = +0.025 m)
        const cutMinX = bowlX - cutoutW / 2;
        const cutMaxX = bowlX + cutoutW / 2;
        const boxMinX = bayCenterX - boxOuterW / 2 + boxWallT;
        const boxMaxX = bayCenterX + boxOuterW / 2 - boxWallT;

        // Front floor strip (Z: cutoutFrontZ .. frontBackZ - innerFrontLinerT)
        const frontFloorD = frontBackZ - innerFrontLinerT - cutoutFrontZ;
        const frontFloor = new THREE.Mesh(
          new THREE.BoxGeometry(boxOuterW - 2 * boxWallT, boxFloorT, frontFloorD),
          drawerFloorMat
        );
        frontFloor.name = `vanity_${ds.subId}_floor_front`;
        frontFloor.position.set(bayCenterX, boxFloorY + boxFloorT / 2, cutoutFrontZ + frontFloorD / 2);
        slideGroup.add(frontFloor);
        drawerInteractiveMeshes.push(frontFloor);

        // Left & right floor wings beside the U-cutout (Z: boxRearZ + boxWallT .. cutoutFrontZ)
        const wingD = cutoutFrontZ - (boxRearZ + boxWallT);
        const wingCenterZ = boxRearZ + boxWallT + wingD / 2;
        const leftWingW = cutMinX - boxMinX;
        const rightWingW = boxMaxX - cutMaxX;

        const leftFloor = new THREE.Mesh(
          new THREE.BoxGeometry(leftWingW, boxFloorT, wingD),
          drawerFloorMat
        );
        leftFloor.position.set(boxMinX + leftWingW / 2, boxFloorY + boxFloorT / 2, wingCenterZ);
        slideGroup.add(leftFloor);
        drawerInteractiveMeshes.push(leftFloor);

        const rightFloor = new THREE.Mesh(
          new THREE.BoxGeometry(rightWingW, boxFloorT, wingD),
          drawerFloorMat
        );
        rightFloor.position.set(cutMaxX + rightWingW / 2, boxFloorY + boxFloorT / 2, wingCenterZ);
        slideGroup.add(rightFloor);
        drawerInteractiveMeshes.push(rightFloor);

        // Split left & right rear drawer walls flanking the open U-cutout
        const leftRear = new THREE.Mesh(
          new THREE.BoxGeometry(leftWingW, boxSideH, boxWallT),
          drawerMetalSideMat
        );
        leftRear.position.set(boxMinX + leftWingW / 2, boxMidY, boxRearZ + boxWallT / 2);
        slideGroup.add(leftRear);

        const rightRear = new THREE.Mesh(
          new THREE.BoxGeometry(rightWingW, boxSideH, boxWallT),
          drawerMetalSideMat
        );
        rightRear.position.set(cutMaxX + rightWingW / 2, boxMidY, boxRearZ + boxWallT / 2);
        slideGroup.add(rightRear);

        // 3-sided matte-grey U-collar framing the siphon cutout (left side, right side, front bridge)
        const uWallT = 0.010;
        const uSideLen = cutoutFrontZ - boxRearZ;
        const uLeftWall = new THREE.Mesh(
          new THREE.BoxGeometry(uWallT, boxSideH, uSideLen),
          drawerMetalSideMat
        );
        uLeftWall.name = `vanity_${ds.subId}_siphon_wall_l`;
        uLeftWall.position.set(cutMinX - uWallT / 2, boxMidY, boxRearZ + uSideLen / 2);
        slideGroup.add(uLeftWall);

        const uRightWall = new THREE.Mesh(
          new THREE.BoxGeometry(uWallT, boxSideH, uSideLen),
          drawerMetalSideMat
        );
        uRightWall.name = `vanity_${ds.subId}_siphon_wall_r`;
        uRightWall.position.set(cutMaxX + uWallT / 2, boxMidY, boxRearZ + uSideLen / 2);
        slideGroup.add(uRightWall);

        const uFrontWall = new THREE.Mesh(
          new THREE.BoxGeometry(cutoutW + 2 * uWallT, boxSideH, uWallT),
          drawerMetalSideMat
        );
        uFrontWall.name = `vanity_${ds.subId}_siphon_wall_front`;
        uFrontWall.position.set(bowlX, boxMidY, cutoutFrontZ + uWallT / 2);
        slideGroup.add(uFrontWall);
      }

      // 2c. Stationary invisible doorway/drawer opening trigger (excluded from shadows & inspector)
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(drawerFrontW, drawerFrontH, frontThick + 0.036),
        triggerMat
      );
      trigger.name = `trigger_${ds.subId}`;
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(frontCenterX, ds.frontBottomY + drawerFrontH / 2, frontBackZ + frontThick / 2 + 0.012);
      group.add(trigger);

      registerInteractiveDoor?.({
        subId: ds.subId,
        pivots: [],
        slides: [
          {
            group: slideGroup,
            axis: 'z',
            closedPos: 0,
            openPos: drawerSlideDist,
            currentPos: 0,
          },
        ],
        triggerMeshes: [trigger, ...drawerInteractiveMeshes],
      });
    }

    // =========================================================================
    // 3. SOLID SURFACE COUNTERTOP (`T16-1600-19500`, 160.4 × 46.0 × 1.2 cm)
    // =========================================================================
    const countertop = new THREE.Mesh(
      createSolidSurfaceTopGeo(width, topThick, depth),
      solidSurfaceMat
    );
    countertop.name = 'vanity_solid_surface_top';
    countertop.position.set(0, cabinetH, 0);
    group.add(countertop);

    // =========================================================================
    // 4. 2× MAXARO CLASICO ROUND VESSEL BOWLS (`K120-0280MW`, Ø 35.5 × 12.0 cm)
    //    + 2× FORTIFURA CALVI ALWAYS OPEN COPPER DRAINS (`SW799405`, Ø 7.2 cm)
    // =========================================================================
    const bowlGeo = createClasicoVesselBowlGeo();
    const drainWellGeo = new THREE.CylinderGeometry(0.0315, 0.0315, 0.0025, 28);
    // Lower brushed-copper seat collar (Ø 6.25 cm outer flange per SW799405 CAD)
    const drainCollarPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0135, 0.000),
      new THREE.Vector2(0.03125, 0.000),
      new THREE.Vector2(0.03125, 0.0022),
      new THREE.Vector2(0.0285, 0.0032),
      new THREE.Vector2(0.0220, 0.0030),
      new THREE.Vector2(0.0205, 0.0014),
      new THREE.Vector2(0.0135, 0.0014),
    ];
    const drainCollarGeo = new THREE.LatheGeometry(drainCollarPts, 32);
    drainCollarGeo.computeVertexNormals();

    // Fortifura Calvi Always Open (`SW799405`): central riser stem + raised ~1 cm
    // smoothly domed thin-edged brushed-copper mushroom cap (exact Ø 7.2 cm)
    const drainCapPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0005, 0.000),
      new THREE.Vector2(0.0135, 0.000),
      new THREE.Vector2(0.0135, 0.0085),
      new THREE.Vector2(0.0210, 0.0096),
      new THREE.Vector2(0.0345, 0.0102),
      new THREE.Vector2(0.0360, 0.0112), // Exact Ø 7.2 cm outer mushroom lip
      new THREE.Vector2(0.0355, 0.0124),
      new THREE.Vector2(0.0290, 0.0144),
      new THREE.Vector2(0.0185, 0.0160),
      new THREE.Vector2(0.0085, 0.0169),
      new THREE.Vector2(0.0005, 0.0172),
    ];
    const drainPlugGeo = new THREE.LatheGeometry(drainCapPts, 36);
    drainPlugGeo.computeVertexNormals();

    for (const bx of bowlCentersX) {
      const tag = bx < 0 ? 'left' : 'right';
      const bowl = new THREE.Mesh(bowlGeo, ceramicBowlMat);
      bowl.name = `vanity_clasico_bowl_${tag}`;
      bowl.position.set(bx, topSurfaceY, bowlCenterZ);
      group.add(bowl);

      const drainWell = new THREE.Mesh(drainWellGeo, drainRecessMat);
      drainWell.name = `vanity_drain_well_${tag}`;
      drainWell.position.set(bx, topSurfaceY + 0.0124, bowlCenterZ);
      group.add(drainWell);

      const drainCollar = new THREE.Mesh(drainCollarGeo, copperAccentMat);
      drainCollar.name = `vanity_calvi_drain_collar_${tag}`;
      drainCollar.position.set(bx, topSurfaceY + 0.0125, bowlCenterZ);
      group.add(drainCollar);

      const drainPlug = new THREE.Mesh(drainPlugGeo, copperMat);
      drainPlug.name = `vanity_calvi_always_open_drain_${tag}`;
      drainPlug.position.set(bx, topSurfaceY + 0.0138, bowlCenterZ);
      group.add(drainPlug);
    }

    // =========================================================================
    // 5. 2× FORTIFURA CALVI SLIM COPPER FAUCETS (`SW970030`, 32.0 cm tall)
    //    Symmetrical 10 o'clock (left) & 2 o'clock (right) "Schuin" layout
    // =========================================================================
    // Faucet mount centers at (±0.590 m, -0.115 m):
    // - 23.6 cm from bowl center (3.45 cm clean gap from Ø 35.5 cm bowl rim to Ø 4.8 cm faucet base)
    // - 9.1 cm behind base escutcheon to countertop rear edge (-0.230 m)
    // - 16.8 cm spout reach projects 10.15 cm cleanly inside the Ø 33.9 cm inner basin!
    const faucetOffsetX = 0.590;
    const faucetZ = -0.115;

    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'left' : 'right';
      const fx = side * faucetOffsetX;
      const targetBowlX = side * 0.400;
      const yaw = Math.atan2(targetBowlX - fx, bowlCenterZ - faucetZ);

      const faucet = buildFortifuraCalviSlimFaucetGroup(
        copperMat,
        copperAccentMat,
        copperSeamMat,
        `vanity_calvi_slim_faucet_${tag}`
      );
      faucet.position.set(fx, topSurfaceY, faucetZ);
      faucet.rotation.y = yaw;
      group.add(faucet);
    }

    // Sanity check: top of faucet sits at topSurfaceY (0.642) + 0.320 = 0.962 m (matches `height`)
    void height;
    return group;
  },
};

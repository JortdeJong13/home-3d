import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const FABRIC_TEX_SIZE = 512;

function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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

interface AllanTextureSet {
  melangeMap: THREE.DataTexture;
  melangeBumpMap: THREE.DataTexture;
}

let cachedAllanTextures: AllanTextureSet | null = null;

function createSeamlessTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  isColor: boolean
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft, seamless heathered/mottled grey felt-linen melange fabric texture
 * matching the Lampgigant Allan Q51932 lampshade (`_01_e82f.webp` close-up):
 * - Multi-tone light ash (#d2d1cd) to soft mid-grey (#aba9a5) felt/woven melange
 * - Fine organic mottled fibers & subtle linen weave, keeping powdery matte diorama harmony
 */
function getAllanMelangeTextures(): AllanTextureSet {
  if (cachedAllanTextures) return cachedAllanTextures;

  const totalPx = FABRIC_TEX_SIZE * FABRIC_TEX_SIZE;
  const colorData = new Uint8Array(totalPx * 4);
  const bumpData = new Uint8Array(totalPx * 4);

  for (let py = 0; py < FABRIC_TEX_SIZE; py++) {
    const v = py / FABRIC_TEX_SIZE;
    for (let px = 0; px < FABRIC_TEX_SIZE; px++) {
      const u = px / FABRIC_TEX_SIZE;

      // Multi-scale soft felt mottling (matching the marbled light/mid-grey felted cloth look)
      const nBroad = periodicNoise2D(u * 10, v * 10, 10, 10, 17);
      const nMid = periodicNoise2D(u * 26, v * 26, 26, 26, 43);
      const nFine = periodicNoise2D(u * 64, v * 64, 64, 64, 89);

      // Subtle cross-weave warp/weft threads
      const warp = Math.sin(u * Math.PI * 2 * 96) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 2 * 96) * 0.5 + 0.5;
      const weave = ((px + py) & 1) === 0 ? warp : weft;

      // Micro-fiber fleck
      const fleck = hash2(px, py, 131);

      const mottle = nBroad * 0.36 + nMid * 0.36 + nFine * 0.18 + weave * 0.06 + fleck * 0.04;

      // Soft warm-neutral light-to-medium grey melange (#d3d2ce -> #a2a09c)
      const r = Math.round(lerp(211, 162, mottle));
      const g = Math.round(lerp(210, 160, mottle));
      const b = Math.round(lerp(206, 156, mottle));

      const idx = (py * FABRIC_TEX_SIZE + px) * 4;
      colorData[idx] = r;
      colorData[idx + 1] = g;
      colorData[idx + 2] = b;
      colorData[idx + 3] = 255;

      const bumpVal = Math.round(lerp(110, 155, nFine * 0.55 + weave * 0.30 + fleck * 0.15));
      bumpData[idx] = bumpVal;
      bumpData[idx + 1] = bumpVal;
      bumpData[idx + 2] = bumpVal;
      bumpData[idx + 3] = 255;
    }
  }

  cachedAllanTextures = {
    melangeMap: createSeamlessTexture(colorData, FABRIC_TEX_SIZE, true),
    melangeBumpMap: createSeamlessTexture(bumpData, FABRIC_TEX_SIZE, false),
  };
  return cachedAllanTextures;
}

/**
 * Builds a clean, smooth, sealed curved tubular mesh along a sampled 3D centerline path
 * with flat circular end caps and zero kinks at bends.
 */
function buildSmoothTubeWithCaps(
  points: THREE.Vector3[],
  radius: number,
  radialSegments = 20
): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.1);
  // Sample analytically along polyline segments so straight sections stay perfectly straight
  const totalSamples = points.length;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Compute tangents directly from polyline (with smooth average at interior bend points)
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i < totalSamples; i++) {
    const t = new THREE.Vector3();
    if (i === 0) {
      t.subVectors(points[1], points[0]).normalize();
    } else if (i === totalSamples - 1) {
      t.subVectors(points[i], points[i - 1]).normalize();
    } else {
      const tPrev = new THREE.Vector3().subVectors(points[i], points[i - 1]).normalize();
      const tNext = new THREE.Vector3().subVectors(points[i + 1], points[i]).normalize();
      t.addVectors(tPrev, tNext).normalize();
    }
    tangents.push(t);
  }

  // Because our lamp tube lies cleanly in the YZ plane (X = 0), local +X is always a consistent normal!
  // For general 3D paths (e.g. floor cord), parallel-transport a reference normal along the curve.
  const frameN: THREE.Vector3[] = [];
  const frameB: THREE.Vector3[] = [];

  const firstT = tangents[0];
  const initRef = Math.abs(firstT.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const n0 = new THREE.Vector3().crossVectors(firstT, initRef).normalize();
  const b0 = new THREE.Vector3().crossVectors(firstT, n0).normalize();
  frameN.push(n0);
  frameB.push(b0);

  for (let i = 1; i < totalSamples; i++) {
    const prevT = tangents[i - 1];
    const currT = tangents[i];
    const prevN = frameN[i - 1].clone();
    const axis = new THREE.Vector3().crossVectors(prevT, currT);
    const axisLen = axis.length();
    if (axisLen > 1e-6) {
      axis.divideScalar(axisLen);
      const angle = Math.acos(THREE.MathUtils.clamp(prevT.dot(currT), -1, 1));
      prevN.applyAxisAngle(axis, angle);
    }
    // Re-orthogonalize
    prevN.addScaledVector(currT, -prevN.dot(currT)).normalize();
    const currB = new THREE.Vector3().crossVectors(currT, prevN).normalize();
    frameN.push(prevN);
    frameB.push(currB);
  }

  // Build ring vertices
  let accumLen = 0;
  const ringStride = radialSegments + 1;
  for (let i = 0; i < totalSamples; i++) {
    if (i > 0) accumLen += points[i].distanceTo(points[i - 1]);
    const p = points[i];
    const n = frameN[i];
    const b = frameB[i];
    for (let j = 0; j <= radialSegments; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const nx = n.x * cosP + b.x * sinP;
      const ny = n.y * cosP + b.y * sinP;
      const nz = n.z * cosP + b.z * sinP;
      positions.push(p.x + nx * radius, p.y + ny * radius, p.z + nz * radius);
      normals.push(nx, ny, nz);
      uvs.push(j / radialSegments, accumLen);
    }
  }

  for (let i = 0; i < totalSamples - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Flat end cap at the tip (last point)
  const tipIdx = totalSamples - 1;
  const tipP = points[tipIdx];
  const tipT = tangents[tipIdx];
  const tipN = frameN[tipIdx];
  const tipB = frameB[tipIdx];
  const capCenterIdx = positions.length / 3;
  positions.push(tipP.x, tipP.y, tipP.z);
  normals.push(tipT.x, tipT.y, tipT.z);
  uvs.push(0.5, 0.5);

  const capRingStart = positions.length / 3;
  for (let j = 0; j <= radialSegments; j++) {
    const phi = (j / radialSegments) * Math.PI * 2;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    const rx = tipN.x * cosP + tipB.x * sinP;
    const ry = tipN.y * cosP + tipB.y * sinP;
    const rz = tipN.z * cosP + tipB.z * sinP;
    positions.push(tipP.x + rx * radius, tipP.y + ry * radius, tipP.z + rz * radius);
    normals.push(tipT.x, tipT.y, tipT.z);
    uvs.push(0.5 + 0.5 * cosP, 0.5 + 0.5 * sinP);
  }
  for (let j = 0; j < radialSegments; j++) {
    indices.push(capCenterIdx, capRingStart + j, capRingStart + j + 1);
  }

  void path;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Lampgigant Grijze Vloerlamp Stof Allan met Schakelaar (SKU Q51932)
 * Reference: https://lampgigant.nl/grijze-vloerlamp-stof-allan-met-schakelaar-q51932
 *
 * Official product dimensions & visual proportions:
 * - Total height: 170.0 cm (floor Y = 0 to flat-capped peak of upward-angled cantilevered arm)
 * - Total depth / overhang length ("Lengte"): 50.5 cm (rear edge of base to front rim of shade)
 * - Circular matte-black steel base: Ø 30.0 cm × 2.4 cm tall
 * - Tapered grey melange fabric lampshade ("Breedte"): Ø 21.0 cm bottom, Ø 15.6 cm top, 28.5 cm tall
 * - Slender matte-black tubular pole (Ø 1.7 cm), rear-offset on base, leaning ~4.5° forward,
 *   curving smoothly through a tight ~73° top bend into a short ~12° upward-angled cantilevered arm
 * - Black conical cord grommet + vertical black cord dropping ~6.4 cm into a 3-spoke wire spider frame
 *   & E27 socket with warm frosted LED globe bulb (glows softly in Night mode)
 * - Neat rear floor power cord & matte-black inline on/off rocker switch ("schakelaar op snoer")
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-0.150, +0.150] (30.0 cm circular base diameter)
 * - Y spans [0.000, 1.700] (170.0 cm total height; base rests flush at Y = 0)
 * - Z spans [-0.2525, +0.2525] (50.5 cm front-to-back; cantilevered shade overhangs toward +Z)
 */
export const floorLampAllanGreyPrefab: AssetPrefabDefinition = {
  prefabId: 'floor_lamp_allan_grey',
  defaultLabel: 'Vloerlamp Allan Grijs Stof met Schakelaar (30 × 50.5 × 170 cm)',
  defaultDimensions: {
    width: cm(30, 'user_supplied', 'Lampgigant Allan Q51932 ronde metalen voet Ø 30,0 cm (kapbreedte Ø 21 cm)'),
    depth: cm(50.5, 'user_supplied', 'Lampgigant Allan Q51932 totale lengte / overhang 50,5 cm'),
    height: cm(170, 'user_supplied', 'Lampgigant Allan Q51932 totale hoogte 170 cm'),
  },
  build3D: ({ width, depth, height, getMat, registerNightLight, registerNightShader }) => {
    const group = new THREE.Group();
    const { melangeMap, melangeBumpMap } = getAllanMelangeTextures();

    // --- Soft Architectural Diorama Materials ---
    const matteBlackMetalMat = new THREE.MeshStandardMaterial({
      color: '#232528',
      roughness: 0.78,
      metalness: 0.16,
    });

    const blackPlasticMat = new THREE.MeshStandardMaterial({
      color: '#1e2023',
      roughness: 0.84,
      metalness: 0.04,
    });

    const floorFeltPadMat = new THREE.MeshStandardMaterial({
      color: '#2b2c2e',
      roughness: 0.95,
      metalness: 0.0,
    });

    const shadeFabricMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: melangeMap,
      bumpMap: melangeBumpMap,
      bumpScale: 0.0012,
      roughness: 0.93,
      metalness: 0.0,
    });

    const shadeRimTrimMat = new THREE.MeshStandardMaterial({
      color: '#a3a29e',
      roughness: 0.90,
      metalness: 0.0,
    });

    const shadeInnerLinerMat = new THREE.MeshStandardMaterial({
      color: '#f2eee5',
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.BackSide,
    });

    const spiderWireMat = new THREE.MeshStandardMaterial({
      color: '#8f9195',
      roughness: 0.65,
      metalness: 0.35,
    });

    const bulbGlowMat = getMat('garden_lamp_glow');

    // --- Exact Parametric Layout ---
    const sy = height / 1.70;
    const baseRadius = width / 2; // 0.150 m (Ø 30.0 cm)
    const baseCenterZ = -depth / 2 + baseRadius; // -0.1025 m
    const baseH = 0.024 * sy;

    const shadeBotR = Math.min(0.105, width * 0.35); // 0.105 m (Ø 21.0 cm)
    const shadeTopR = shadeBotR * (15.6 / 21.0); // 0.078 m (Ø 15.6 cm)
    const shadeH = 0.285 * sy; // 28.5 cm
    const shadeCenterZ = depth / 2 - shadeBotR; // +0.1475 m (front rim hits exact +depth/2)

    const tubeR = 0.0085; // Ø 1.7 cm slender powder-coated tube
    const armTiltRad = THREE.MathUtils.degToRad(12.0);
    const cosArm = Math.cos(armTiltRad);
    const sinArm = Math.sin(armTiltRad);
    const tanArm = Math.tan(armTiltRad);

    // =========================================================================
    // 1. CIRCULAR FLAT MATTE-BLACK METAL BASE (Ø 30.0 × 2.4 cm, flush on Y = 0)
    // =========================================================================
    const padH = 0.002;
    const padMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(baseRadius - 0.004, baseRadius - 0.004, padH, 56),
      floorFeltPadMat
    );
    padMesh.name = 'allan_base_felt_pad';
    padMesh.position.set(0, padH / 2, baseCenterZ);
    group.add(padMesh);

    const baseProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, padH),
      new THREE.Vector2(baseRadius - 0.0015, padH),
      new THREE.Vector2(baseRadius, padH + 0.0015),
      new THREE.Vector2(baseRadius, baseH - 0.0028),
      new THREE.Vector2(baseRadius - 0.0012, baseH - 0.0010),
      new THREE.Vector2(baseRadius - 0.0032, baseH),
      new THREE.Vector2(0.001, baseH),
    ];
    const baseGeo = new THREE.LatheGeometry(baseProfile, 64);
    baseGeo.computeVertexNormals();
    const baseMesh = new THREE.Mesh(baseGeo, matteBlackMetalMat);
    baseMesh.name = 'allan_base_disc';
    baseMesh.position.set(0, 0, baseCenterZ);
    group.add(baseMesh);

    // =========================================================================
    // 2. FORWARD-LEANING POLE, SMOOTH TOP BEND & UPWARD-ANGLED CANTILEVERED ARM
    // =========================================================================
    // Pole enters circular base 5.0 cm behind base center (counterweight balance, matching photo)
    const poleBaseZ = baseCenterZ - baseRadius * 0.333; // -0.1525 m
    const poleBaseY = baseH;

    // Small machined mounting collar on top of base around pole entry
    const collarH = 0.009;
    const collarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(tubeR + 0.0045, tubeR + 0.006, collarH, 24),
      matteBlackMetalMat
    );
    collarMesh.name = 'allan_pole_base_collar';
    collarMesh.position.set(0, poleBaseY + collarH / 2 - 0.001, poleBaseZ);
    group.add(collarMesh);

    // Exact peak calculation: highest vertex on flat-capped cylindrical arm tip hits exact `height` (1.700 m)
    const tipOverhangPastCord = 0.024;
    const tipCenterZ = Math.min(depth / 2 - tubeR * sinArm - 0.005, shadeCenterZ + tipOverhangPastCord);
    const tipCenterY = height - tubeR * cosArm;

    // Corner intersection of straight pole & straight upward-angled upper arm
    const cornerZ = baseCenterZ + baseRadius * 0.52; // -0.0245 m
    const cornerY = tipCenterY + (cornerZ - tipCenterZ) * tanArm;

    const pBase = new THREE.Vector3(0, poleBaseY - 0.004, poleBaseZ);
    const pCorner = new THREE.Vector3(0, cornerY, cornerZ);
    const pTip = new THREE.Vector3(0, tipCenterY, tipCenterZ);

    const uPole = new THREE.Vector3().subVectors(pCorner, pBase).normalize();
    const uArm = new THREE.Vector3().subVectors(pTip, pCorner).normalize();

    const bendR = 0.044 * Math.min(1, sy);
    const turnAngle = Math.acos(THREE.MathUtils.clamp(uPole.dot(uArm), -1, 1));
    const tanDist = bendR * Math.tan(turnAngle / 2);

    const pArcStart = pCorner.clone().addScaledVector(uPole, -tanDist);
    const pArcEnd = pCorner.clone().addScaledVector(uArm, tanDist);

    // Arc center lies perpendicular to uPole toward the inside of the bend (toward +Z / -Y)
    const perpPole = new THREE.Vector3(0, -uPole.z, uPole.y); // points toward +Z, slightly -Y
    if (perpPole.dot(uArm) < 0) perpPole.negate();
    const arcCenter = pArcStart.clone().addScaledVector(perpPole, bendR);

    const vStart = new THREE.Vector3().subVectors(pArcStart, arcCenter);
    const vEnd = new THREE.Vector3().subVectors(pArcEnd, arcCenter);
    const startAng = Math.atan2(vStart.y, vStart.z);
    const endAng = Math.atan2(vEnd.y, vEnd.z);

    // Sample straight pole + circular bend arc + straight cantilevered upper arm
    const polePoints: THREE.Vector3[] = [];
    const straightPoleSegs = 8;
    for (let i = 0; i <= straightPoleSegs; i++) {
      polePoints.push(pBase.clone().lerp(pArcStart, i / straightPoleSegs));
    }
    const arcSegs = 16;
    for (let i = 1; i < arcSegs; i++) {
      const f = i / arcSegs;
      const ang = lerp(startAng, endAng, f);
      polePoints.push(
        new THREE.Vector3(
          0,
          arcCenter.y + Math.sin(ang) * bendR,
          arcCenter.z + Math.cos(ang) * bendR
        )
      );
    }
    const straightArmSegs = 4;
    for (let i = 0; i <= straightArmSegs; i++) {
      polePoints.push(pArcEnd.clone().lerp(pTip, i / straightArmSegs));
    }

    const poleGeo = buildSmoothTubeWithCaps(polePoints, tubeR, 24);
    const poleMesh = new THREE.Mesh(poleGeo, matteBlackMetalMat);
    poleMesh.name = 'allan_pole_and_arm';
    group.add(poleMesh);

    // Subtle mid-pole threaded assembly seam collar (~50% height, matching studio shot)
    const midPoint = pBase.clone().lerp(pArcStart, 0.52);
    const seamSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(tubeR + 0.0009, tubeR + 0.0009, 0.006, 20),
      matteBlackMetalMat
    );
    seamSleeve.name = 'allan_pole_mid_joint';
    seamSleeve.position.copy(midPoint);
    seamSleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), uPole);
    group.add(seamSleeve);

    // =========================================================================
    // 3. CORD GROMMET, VERTICAL SUSPENSION CORD, SPIDER FRAME, SOCKET & BULB
    // =========================================================================
    const armCenterAtCordY = tipCenterY + (shadeCenterZ - tipCenterZ) * tanArm;
    const armUndersideAtCordY = armCenterAtCordY - tubeR / cosArm;

    // Small black conical strain-relief grommet underneath the cantilevered arm
    const grommetH = 0.013;
    const grommetBotY = armUndersideAtCordY - grommetH + 0.002;
    const grommetMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0078, 0.0052, grommetH, 20),
      blackPlasticMat
    );
    grommetMesh.name = 'allan_arm_cord_grommet';
    grommetMesh.position.set(0, grommetBotY + grommetH / 2, shadeCenterZ);
    group.add(grommetMesh);

    // Tapered grey melange shade vertical placement (~6.4 cm visible cord drop below grommet)
    const cordDropH = 0.064 * sy;
    const shadeTopY = grommetBotY - cordDropH;
    const shadeBotY = shadeTopY - shadeH;
    const shadeMidY = (shadeTopY + shadeBotY) / 2;

    // Straight vertical black power cord from arm grommet into E27 socket
    const socketTopY = shadeTopY - 0.014;
    const cordLen = grommetBotY - socketTopY + 0.004;
    const cordMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, cordLen, 12),
      blackPlasticMat
    );
    cordMesh.name = 'allan_suspension_cord';
    cordMesh.position.set(0, socketTopY + cordLen / 2 - 0.002, shadeCenterZ);
    group.add(cordMesh);

    // 3-spoke wire spider frame inside top opening of lampshade (~1.6 cm below top rim)
    const spiderY = shadeTopY - 0.016;
    const spiderOuterR = lerp(shadeTopR, shadeBotR, 0.016 / shadeH) - 0.003;
    const spiderInnerR = 0.021;
    const spiderRing = new THREE.Mesh(
      new THREE.TorusGeometry(spiderOuterR, 0.0014, 8, 36),
      spiderWireMat
    );
    spiderRing.name = 'allan_spider_outer_ring';
    spiderRing.rotation.x = Math.PI / 2;
    spiderRing.position.set(0, spiderY, shadeCenterZ);
    group.add(spiderRing);

    const spiderHub = new THREE.Mesh(
      new THREE.TorusGeometry(spiderInnerR, 0.0018, 8, 24),
      spiderWireMat
    );
    spiderHub.name = 'allan_spider_hub_ring';
    spiderHub.rotation.x = Math.PI / 2;
    spiderHub.position.set(0, spiderY, shadeCenterZ);
    group.add(spiderHub);

    const spokeLen = spiderOuterR - spiderInnerR;
    const spokeGeo = new THREE.CylinderGeometry(0.0012, 0.0012, spokeLen, 8);
    spokeGeo.rotateZ(Math.PI / 2);
    for (let s = 0; s < 3; s++) {
      const ang = (s * Math.PI * 2) / 3 + Math.PI / 6;
      const spoke = new THREE.Mesh(spokeGeo, spiderWireMat);
      spoke.name = `allan_spider_spoke_${s + 1}`;
      const rMid = (spiderInnerR + spiderOuterR) / 2;
      spoke.position.set(Math.cos(ang) * rMid, spiderY, shadeCenterZ + Math.sin(ang) * rMid);
      spoke.rotation.y = -ang;
      group.add(spoke);
    }

    // Matte-black E27 lamp holder socket + threaded shade collar
    const socketH = 0.052;
    const socketMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.020, socketH, 20),
      blackPlasticMat
    );
    socketMesh.name = 'allan_e27_socket';
    socketMesh.position.set(0, socketTopY - socketH / 2, shadeCenterZ);
    group.add(socketMesh);

    const socketCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 0.007, 20),
      blackPlasticMat
    );
    socketCollar.name = 'allan_e27_retainer_ring';
    socketCollar.position.set(0, spiderY - 0.002, shadeCenterZ);
    group.add(socketCollar);

    // Subtle frosted A60 LED bulb mounted in E27 socket (glows softly warm in Night mode)
    const bulbCenterY = socketTopY - socketH - 0.036;
    const bulbProfile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, -0.030),
      new THREE.Vector2(0.014, -0.028),
      new THREE.Vector2(0.025, -0.018),
      new THREE.Vector2(0.029, -0.003),
      new THREE.Vector2(0.027, 0.014),
      new THREE.Vector2(0.018, 0.030),
      new THREE.Vector2(0.013, 0.042),
    ];
    const bulbGeo = new THREE.LatheGeometry(bulbProfile, 24);
    bulbGeo.computeVertexNormals();
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbGlowMat);
    bulbMesh.name = 'allan_led_bulb';
    bulbMesh.position.set(0, bulbCenterY, shadeCenterZ);
    group.add(bulbMesh);

    // =========================================================================
    // 4. TAPERED GREY MELANGE FABRIC LAMPSHADE + ROLLED TOP/BOTTOM RIM TRIMS
    // =========================================================================
    const trimH = 0.0085; // ~8.5 mm rolled medium-grey ribbon trim at top & bottom rims
    const wallT = 0.0026;

    // Outer conical grey melange fabric shell
    const outerShadeGeo = new THREE.CylinderGeometry(
      shadeTopR,
      shadeBotR,
      shadeH - trimH * 1.4,
      56,
      1,
      true
    );
    const outerShadeMesh = new THREE.Mesh(outerShadeGeo, shadeFabricMat);
    outerShadeMesh.name = 'allan_shade_fabric_outer';
    outerShadeMesh.position.set(0, shadeMidY, shadeCenterZ);
    group.add(outerShadeMesh);

    // Inner off-white diffuser lining
    const innerShadeGeo = new THREE.CylinderGeometry(
      shadeTopR - wallT,
      shadeBotR - wallT,
      shadeH - 0.004,
      56,
      1,
      true
    );
    const innerShadeMesh = new THREE.Mesh(innerShadeGeo, shadeInnerLinerMat);
    innerShadeMesh.name = 'allan_shade_inner_liner';
    innerShadeMesh.position.set(0, shadeMidY, shadeCenterZ);
    group.add(innerShadeMesh);

    // Top rolled medium-grey fabric ribbon rim (clean thick profile visible from above)
    const slopeDrPerDy = (shadeBotR - shadeTopR) / shadeH;
    const topRimLowerR = shadeTopR + slopeDrPerDy * trimH;
    const topRimProfile: THREE.Vector2[] = [
      new THREE.Vector2(shadeTopR - wallT - 0.0005, shadeTopY - trimH * 0.7),
      new THREE.Vector2(shadeTopR - wallT - 0.0008, shadeTopY - 0.0012),
      new THREE.Vector2(shadeTopR - wallT * 0.45, shadeTopY),
      new THREE.Vector2(shadeTopR + 0.0004, shadeTopY - 0.0010),
      new THREE.Vector2(topRimLowerR + 0.0004, shadeTopY - trimH),
    ];
    const topRimGeo = new THREE.LatheGeometry(topRimProfile, 56);
    topRimGeo.computeVertexNormals();
    const topRimMesh = new THREE.Mesh(topRimGeo, shadeRimTrimMat);
    topRimMesh.name = 'allan_shade_top_trim';
    topRimMesh.position.set(0, 0, shadeCenterZ);
    group.add(topRimMesh);

    // Bottom rolled medium-grey fabric ribbon rim (exact Ø 21.0 cm bottom outer rim!)
    const botRimUpperR = shadeBotR - slopeDrPerDy * trimH;
    const botRimProfile: THREE.Vector2[] = [
      new THREE.Vector2(botRimUpperR + 0.0002, shadeBotY + trimH),
      new THREE.Vector2(shadeBotR, shadeBotY + 0.0012),
      new THREE.Vector2(shadeBotR - wallT * 0.45, shadeBotY),
      new THREE.Vector2(shadeBotR - wallT - 0.0008, shadeBotY + 0.0012),
      new THREE.Vector2(shadeBotR - wallT - 0.0005, shadeBotY + trimH * 0.7),
    ];
    const botRimGeo = new THREE.LatheGeometry(botRimProfile, 56);
    botRimGeo.computeVertexNormals();
    const botRimMesh = new THREE.Mesh(botRimGeo, shadeRimTrimMat);
    botRimMesh.name = 'allan_shade_bottom_trim';
    botRimMesh.position.set(0, 0, shadeCenterZ);
    group.add(botRimMesh);

    // =========================================================================
    // 5. REAR FLOOR POWER CORD & INLINE ON/OFF SWITCH ("met schakelaar op snoer")
    //    Tucked neatly in the rear-left quadrant outside the Ø 30 cm base while
    //    staying 100% inside the exact 30.0 × 50.5 cm bounding box!
    // =========================================================================
    const cordR = 0.0024;
    const exitAngle = THREE.MathUtils.degToRad(165); // rear-left rim of circular base
    const exitX = -Math.sin(exitAngle) * (baseRadius - 0.002); // ~ -0.0383 m
    const exitZ = baseCenterZ + Math.cos(exitAngle) * (baseRadius - 0.002); // ~ -0.2455 m

    // Tiny black cord exit bushing at the base rim
    const exitBushing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0044, 0.0050, 0.009, 12),
      blackPlasticMat
    );
    exitBushing.name = 'allan_base_cord_bushing';
    exitBushing.rotation.x = Math.PI / 2;
    exitBushing.rotation.z = Math.atan2(exitX, exitZ - baseCenterZ);
    exitBushing.position.set(exitX, 0.0065, exitZ);
    group.add(exitBushing);

    // Inline on/off cord switch resting cleanly on floor tangent to rear-left arc of base
    const swLen = 0.050; // 5.0 cm long inline switch housing
    const swWid = 0.018; // 1.8 cm wide
    const swH = 0.013; // 1.3 cm tall
    const swCenterX = -(baseRadius - 0.026); // -0.124 m (corners stay >= -0.148 m)
    const swCenterZ = baseCenterZ - baseRadius + 0.0285; // -0.224 m (corners stay >= -0.248 m)
    const swRotY = THREE.MathUtils.degToRad(-45); // tangent to circular base (+1.46 cm clear!)

    const switchGroup = new THREE.Group();
    switchGroup.name = 'allan_inline_cord_switch';
    switchGroup.position.set(swCenterX, 0, swCenterZ);
    switchGroup.rotation.y = swRotY;
    group.add(switchGroup);

    // Matte-black switch body flush at Y = 0
    const swBody = new THREE.Mesh(new THREE.BoxGeometry(swWid, swH, swLen), blackPlasticMat);
    swBody.name = 'allan_switch_housing';
    swBody.position.set(0, swH / 2, 0);
    switchGroup.add(swBody);

    // Tactile recessed rocker toggle button on top of the inline switch
    const rockerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(swWid * 0.56, 0.004, swLen * 0.38),
      matteBlackMetalMat
    );
    rockerMesh.name = 'allan_switch_rocker';
    rockerMesh.position.set(0, swH + 0.0012, 0.001);
    rockerMesh.rotation.x = THREE.MathUtils.degToRad(-9);
    switchGroup.add(rockerMesh);

    // Smooth curved floor cord from base exit bushing into inline switch and neatly around rear corner
    const swEntryLocal = new THREE.Vector3(0, cordR, -swLen / 2); // rear-right end of tangent switch
    const swExitLocal = new THREE.Vector3(0, cordR, swLen / 2); // front-left end of tangent switch
    const swEntryWorld = swEntryLocal
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), swRotY)
      .add(new THREE.Vector3(swCenterX, 0, swCenterZ));
    const swExitWorld = swExitLocal
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), swRotY)
      .add(new THREE.Vector3(swCenterX, 0, swCenterZ));

    const floorCordCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(exitX, 0.0055, exitZ),
      new THREE.Vector3(exitX - 0.022, cordR, exitZ - 0.002),
      new THREE.Vector3(swEntryWorld.x + 0.014, cordR, swEntryWorld.z - 0.005),
      swEntryWorld,
    ]);
    const cordMesh1 = new THREE.Mesh(
      buildSmoothTubeWithCaps(floorCordCurve1.getPoints(14), cordR, 10),
      blackPlasticMat
    );
    cordMesh1.name = 'allan_floor_cord_to_switch';
    group.add(cordMesh1);

    const floorCordCurve2 = new THREE.CatmullRomCurve3([
      swExitWorld,
      new THREE.Vector3(swExitWorld.x - 0.004, cordR, swExitWorld.z + 0.016),
      new THREE.Vector3(-(baseRadius - 0.006), cordR, baseCenterZ - 0.075),
    ]);
    const cordMesh2 = new THREE.Mesh(
      buildSmoothTubeWithCaps(floorCordCurve2.getPoints(10), cordR, 10),
      blackPlasticMat
    );
    cordMesh2.name = 'allan_floor_cord_tail';
    group.add(cordMesh2);

    // =========================================================================
    // 6. COZY NIGHT-MODE WARM FABRIC GLOW & DOWNWARD READING SPOTLIGHT
    //    Only mounted inside main house scene (`isLightBeam = true` keeps bbox exact!)
    // =========================================================================
    if (registerNightShader) {
      const glowShadeGeo = new THREE.CylinderGeometry(
        shadeTopR + 0.0014,
        shadeBotR + 0.0014,
        shadeH - 0.006,
        48,
        1,
        true
      );
      const glowShadeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color('#ffcf86') },
          uNightStrength: { value: 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uNightStrength;
          varying vec2 vUv;
          void main() {
            if (uNightStrength < 0.005) discard;
            // Warmest luminous band around the E27 bulb height (~45%-70% up from bottom), softening toward rims
            float core = exp(-pow((vUv.y - 0.56) / 0.38, 2.0));
            float rimFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
            float alpha = uNightStrength * (0.14 + 0.24 * core) * rimFade;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
      });
      const glowShadeMesh = new THREE.Mesh(glowShadeGeo, glowShadeMat);
      glowShadeMesh.name = 'allan_shade_night_glow';
      glowShadeMesh.position.set(0, shadeMidY, shadeCenterZ);
      glowShadeMesh.renderOrder = 3;
      glowShadeMesh.userData.isLightBeam = true;
      group.add(glowShadeMesh);
      registerNightShader(glowShadeMat);
    }

    if (registerNightLight) {
      const readingSpot = new THREE.SpotLight('#ffd699', 0, 2.8, Math.PI / 2.7, 0.78, 1.6);
      readingSpot.position.set(0, shadeMidY - 0.04, shadeCenterZ);
      readingSpot.castShadow = false;
      readingSpot.userData = { maxNightIntensity: 2.4 };
      readingSpot.target.position.set(0, 0, shadeCenterZ);
      group.add(readingSpot);
      group.add(readingSpot.target);
      registerNightLight(readingSpot);
    }

    return group;
  },
};

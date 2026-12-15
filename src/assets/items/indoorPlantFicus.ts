import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function normalizeGeoForMerge(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'color') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

/**
 * Builds a smooth, organically tapered closed tube along a 3D Catmull-Rom curve.
 * Used for the main woody rubber-plant stems and individual curved petioles so
 * every leaf connects cleanly to its branch with zero floating gaps.
 */
function buildTaperedCurveTube(
  curve: THREE.CatmullRomCurve3,
  radiusStart: number,
  radiusEnd: number,
  tubularSegs: number,
  radialSegs: number,
  colorStart: THREE.Color,
  colorEnd: THREE.Color
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const points = curve.getSpacedPoints(tubularSegs);
  const ringStride = radialSegs + 1;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tmpColor = new THREE.Color();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const u = i / tubularSegs;
    const p = points[i];
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Slight organic swelling right at base, smooth linear-curved taper to apex
    const r = radiusStart + (radiusEnd - radiusStart) * Math.pow(u, 0.85);
    tmpColor.copy(colorStart).lerp(colorEnd, u);

    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      v.copy(p)
        .addScaledVector(N, cosT * r)
        .addScaledVector(B, sinT * r);
      positions.push(v.x, v.y, v.z);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // Cap the distal tip cleanly
  const tipCenterIdx = positions.length / 3;
  const tipPt = points[tubularSegs];
  positions.push(tipPt.x, tipPt.y, tipPt.z);
  colors.push(colorEnd.r, colorEnd.g, colorEnd.b);
  const lastRingStart = tubularSegs * ringStride;
  for (let j = 0; j < radialSegs; j++) {
    indices.push(lastRingStart + j, lastRingStart + j + 1, tipCenterIdx);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return normalizeGeoForMerge(geo);
}

/**
 * Builds a single sculpted, watertight 3D Ficus Elastica (Rubber Plant) leaf blade:
 * - Local origin `(0, 0, 0)` at the petiole junction; leaf extends along `+Z` (length `L`),
 *   width along `X` (`±W/2`), thickness & upward arch along `Y`.
 * - Authentic broad oblong-elliptic rubber-plant silhouette with rounded base and soft drip tip.
 * - Real sculptural thickness (~5 mm central midrib tapering smoothly to rounded edges) so the
 *   leaf reads tactile and matte-architectural from every angle (never razor-thin single planes).
 * - Gentle transverse V-cupping + subtle paler central midrib & softer matte sage underside
 *   baked cleanly into smooth vertex colors (zero noisy textures).
 */
function buildRubberLeafGeometry(params: {
  length: number;
  width: number;
  archAmp: number;
  droopAmp: number;
  cupAmp: number;
  twistRad: number;
  topColor: THREE.Color;
  midribColor: THREE.Color;
  undersideColor: THREE.Color;
}): THREE.BufferGeometry {
  const {
    length: L,
    width: W,
    archAmp,
    droopAmp,
    cupAmp,
    twistRad,
    topColor,
    midribColor,
    undersideColor,
  } = params;

  const segS = 10; // lengthwise segments
  const segT = 8;  // widthwise segments (must be even so t = 0 lands squarely on the midrib!)
  const stride = segT + 1;
  const baseThick = Math.max(0.0038, L * 0.028); // ~4.5–5.8 mm plump sculptural midrib

  const gridCount = (segS + 1) * stride;
  const positions = new Float32Array(gridCount * 2 * 3);
  const colors = new Float32Array(gridCount * 2 * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i <= segS; i++) {
    const s = i / segS; // 0 (base) -> 1 (tip)
    // Plump oval-elliptic Ficus Elastica outline with rounded base & blunt acuminate tip
    const sinArg = Math.pow(s, 0.86) * Math.PI;
    const baseOval = Math.pow(Math.max(0, Math.sin(sinArg)), 0.70);
    const tipPinch = 1.0 - 0.16 * smoothstep(0.72, 1.0, s);
    const wProfile = s <= 0.0001 || s >= 0.9999 ? 0 : baseOval * tipPinch;

    const spineZ = s * L;
    const spineY = L * (archAmp * Math.sin(s * Math.PI) - droopAmp * s * s);
    const twist = twistRad * s;
    const cosTw = Math.cos(twist);
    const sinTw = Math.sin(twist);

    for (let j = 0; j <= segT; j++) {
      const t = (j / segT) * 2 - 1; // -1 .. +1
      const absT = Math.abs(t);
      const localX = t * (W * 0.5) * wProfile;

      // Gentle upward V-cupping across the blade with subtle midrib crease
      const cupOffset = W * cupAmp * (Math.pow(absT, 1.40) - 0.10 * Math.exp(-t * t * 18)) * wProfile;
      // Smooth rounded leaf thickness tapering toward margins and tip
      const edgeTaper = Math.sqrt(Math.max(0, 1 - t * t));
      const lenTaper = 1.0 - 0.58 * s;
      const halfThick =
        s <= 0.0001 || s >= 0.9999 ? 0 : baseThick * 0.5 * (0.28 + 0.72 * edgeTaper) * lenTaper;
      // Subtle raised central midrib ridge on both faces (stronger on underside)
      const midribBump = Math.exp(-t * t * 55) * baseThick * 0.22 * (1 - 0.75 * s) * Math.min(1, wProfile * 2.5);

      const topLocalY = cupOffset + halfThick + midribBump * 0.45;
      const botLocalY = cupOffset - halfThick - midribBump * 0.95;

      // Apply gentle organic axial twist around spine
      const topX = localX * cosTw - topLocalY * sinTw;
      const topY = spineY + localX * sinTw + topLocalY * cosTw;
      const botX = localX * cosTw - botLocalY * sinTw;
      const botY = spineY + localX * sinTw + botLocalY * cosTw;

      const idxTop = i * stride + j;
      const idxBot = gridCount + idxTop;

      positions[idxTop * 3] = topX;
      positions[idxTop * 3 + 1] = topY;
      positions[idxTop * 3 + 2] = spineZ;

      positions[idxBot * 3] = botX;
      positions[idxBot * 3 + 1] = botY;
      positions[idxBot * 3 + 2] = spineZ;

      // Smooth matte leaf coloration: subtle paler central midrib + gentle tip brightening
      const midribWeight = Math.exp(-t * t * 72) * (1 - 0.45 * s) * 0.52;
      const tipWarmth = smoothstep(0.55, 1.0, s) * 0.10;
      cTmp.copy(topColor).lerp(midribColor, Math.min(1, midribWeight + tipWarmth));
      colors[idxTop * 3] = cTmp.r;
      colors[idxTop * 3 + 1] = cTmp.g;
      colors[idxTop * 3 + 2] = cTmp.b;

      // Underside is slightly softer/paler matte sage with a crisp lighter midrib
      cTmp.copy(undersideColor).lerp(midribColor, Math.min(1, midribWeight * 1.15));
      colors[idxBot * 3] = cTmp.r;
      colors[idxBot * 3 + 1] = cTmp.g;
      colors[idxBot * 3 + 2] = cTmp.b;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < segS; i++) {
    for (let j = 0; j < segT; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);

      // Top face (+Y normal: (b-a) is +Z, (d-a) is +X -> +Z × +X = +Y)
      indices.push(a, b, c);
      indices.push(a, c, d);

      // Bottom face (-Y normal: reversed winding)
      const ab = gridCount + a;
      const bb = gridCount + b;
      const cb = gridCount + c;
      const db = gridCount + d;
      indices.push(ab, cb, bb);
      indices.push(ab, db, cb);
    }
  }

  // Stitch the left & right rounded leaf margins cleanly so the 3D leaf is 100% watertight
  for (let i = 0; i < segS; i++) {
    // Left margin (j = 0, outward -X normal)
    const lt0 = i * stride;
    const lt1 = (i + 1) * stride;
    const lb0 = gridCount + lt0;
    const lb1 = gridCount + lt1;
    indices.push(lt0, lb0, lb1);
    indices.push(lt0, lb1, lt1);

    // Right margin (j = segT, outward +X normal)
    const rt0 = i * stride + segT;
    const rt1 = (i + 1) * stride + segT;
    const rb0 = gridCount + rt0;
    const rb1 = gridCount + rt1;
    indices.push(rt0, rb1, rb0);
    indices.push(rt0, rt1, rb1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return normalizeGeoForMerge(geo);
}

/**
 * Builds a pointed terminal growth sheath ("stipule" / young furled leaf bud)
 * characteristic of Ficus Elastica stem tips.
 */
function buildApicalBudGeometry(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  length: number,
  radius: number
): THREE.BufferGeometry {
  const segs = 10;
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0005, 0),
    new THREE.Vector2(radius * 0.85, length * 0.14),
    new THREE.Vector2(radius, length * 0.34),
    new THREE.Vector2(radius * 0.72, length * 0.64),
    new THREE.Vector2(radius * 0.30, length * 0.88),
    new THREE.Vector2(0.0005, length),
  ];
  const geo = new THREE.LatheGeometry(profile, segs);
  const pos = geo.getAttribute('position');
  const colArr = new Float32Array(pos.count * 3);
  const baseCol = new THREE.Color('#5a463b');
  const tipCol = new THREE.Color('#6b4d46'); // signature muted Ficus Elastica warm burgundy-olive sheath
  const cTmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, Math.min(1, pos.getY(i) / length));
    cTmp.copy(baseCol).lerp(tipCol, h);
    colArr[i * 3] = cTmp.r;
    colArr[i * 3 + 1] = cTmp.g;
    colArr[i * 3 + 2] = cTmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));

  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
  const m = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  geo.computeVertexNormals();
  return normalizeGeoForMerge(geo);
}

/**
 * Potted Ficus Elastica 'Robusta' (Rubber Plant) in Warm Matte Cream Ceramic Planter
 *
 * Designed specifically to bridge the house's soft architectural diorama aesthetic
 * with richer indoor botanical sculpture ("slightly less abstract" than exterior bushes):
 * - Smooth tulip/egg-rounded cream ceramic planter (Ø 34 × H 34 cm) with thick rolled rim & recessed dark soil
 * - 4 organically curved tapered woody stems with individual petioles & terminal growth sheaths
 * - 37 individually sculpted watertight 3D oval rubber leaves with gentle V-cupping, natural droop,
 *   and harmonized velvety matte botanical greens + subtle pale-sage central midribs
 */
export const indoorPlantFicusPrefab: AssetPrefabDefinition = {
  prefabId: 'indoor_plant_ficus_elastica',
  defaultLabel: 'Kamerplant Ficus Elastica in Keramische Pot (104 × 95 × 134 cm)',
  defaultDimensions: {
    width: cm(103.6, 'user_supplied', 'Lush indoor Ficus Elastica foliage spread (74 cm × 1.40 = 103.6 cm wide)'),
    depth: cm(95.2, 'user_supplied', 'Lush indoor Ficus Elastica foliage depth (68 cm × 1.40 = 95.2 cm deep)'),
    height: cm(134.4, 'user_supplied', 'Floor-standing potted Ficus Elastica height (96 cm × 1.40 = 134.4 cm)'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const scaleFactor = height / 0.96;

    // =========================================================================
    // 1. SCULPTURAL WARM-CREAM CERAMIC PLANTER POT (circular!)
    //    Egg/tulip curved silhouette matching the user reference photo, with
    //    a crisp thick rounded rim and recessed shaded inner wall down to soil.
    // =========================================================================
    const potH = height * (34 / 96); // 0.476 m at default 134.4 cm height
    const potRMax = Math.min(width, depth) * 0.253; // ~0.241 m radius (48.2 cm diameter)
    const rimInnerR = potRMax - potRMax * (0.017 / 0.172); // proportional thick ceramic wall (~2.4 cm)
    const soilSurfaceY = potH - potH * (0.046 / 0.34); // recessed cleanly below pot rim

    const potProfile: THREE.Vector2[] = [
      // Flat resting foot flush at Y = 0.000 m
      new THREE.Vector2(0.0005, 0.000),
      new THREE.Vector2(potRMax * 0.62, 0.000),
      new THREE.Vector2(potRMax * 0.67, 0.004),
      // Smooth curved egg-tulip lower belly
      new THREE.Vector2(potRMax * 0.77, potH * 0.065),
      new THREE.Vector2(potRMax * 0.87, potH * 0.165),
      new THREE.Vector2(potRMax * 0.945, potH * 0.305),
      new THREE.Vector2(potRMax * 0.985, potH * 0.475),
      new THREE.Vector2(potRMax * 1.000, potH * 0.675),
      new THREE.Vector2(potRMax * 0.996, potH * 0.865),
      new THREE.Vector2(potRMax * 0.988, potH * 0.975),
      // Thick softly rounded ceramic top rim
      new THREE.Vector2(potRMax * 0.972, potH * 0.996),
      new THREE.Vector2((potRMax * 0.972 + rimInnerR) * 0.5, potH),
      new THREE.Vector2(rimInnerR + 0.003, potH * 0.995),
      new THREE.Vector2(rimInnerR, potH * 0.976),
      // Recessed interior pot wall extending cleanly beneath soil surface
      new THREE.Vector2(rimInnerR * 0.985, soilSurfaceY - 0.025 * scaleFactor),
      new THREE.Vector2(0.0005, soilSurfaceY - 0.025 * scaleFactor),
    ];

    const potRadialSegs = 48;
    const potGeo = new THREE.LatheGeometry(potProfile, potRadialSegs);
    // Apply subtle stoneware tonal gradation (softly shaded base + cool recessed inner wall)
    const potPos = potGeo.getAttribute('position');
    const potCol = new Float32Array(potPos.count * 3);
    const colBase = new THREE.Color('#ddd4c6');
    const colBody = new THREE.Color('#ebe4d8');
    const colRim = new THREE.Color('#f0eae0');
    const colInner = new THREE.Color('#c7bfb3');
    const cTmp = new THREE.Color();

    const stride = potProfile.length;
    for (let i = 0; i <= potRadialSegs; i++) {
      for (let j = 0; j < stride; j++) {
        const vi = i * stride + j;
        if (vi >= potPos.count) continue;
        if (j >= 13) {
          // Recessed interior cavity wall
          const innerT = (j - 13) / (stride - 1 - 13);
          cTmp.copy(colRim).lerp(colInner, smoothstep(0.0, 0.55, innerT));
        } else if (j >= 10) {
          cTmp.copy(colRim);
        } else {
          const yNorm = Math.max(0, Math.min(1, potPos.getY(vi) / potH));
          cTmp.copy(colBase).lerp(colBody, smoothstep(0.0, 0.42, yNorm));
        }
        potCol[vi * 3] = cTmp.r;
        potCol[vi * 3 + 1] = cTmp.g;
        potCol[vi * 3 + 2] = cTmp.b;
      }
    }
    potGeo.setAttribute('color', new THREE.BufferAttribute(potCol, 3));
    potGeo.computeVertexNormals();

    const potMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
    });
    const potMesh = new THREE.Mesh(potGeo, potMat);
    potMesh.name = 'ficus_ceramic_pot';
    group.add(potMesh);

    // =========================================================================
    // 2. RECESSED ORGANIC POTTING SOIL MOUND
    // =========================================================================
    const soilR = rimInnerR + 0.002 * scaleFactor;
    const soilGeo = new THREE.CylinderGeometry(soilR, soilR * 0.96, 0.024 * scaleFactor, 32, 4);
    const sPos = soilGeo.getAttribute('position');
    const sCol = new Float32Array(sPos.count * 3);
    const soilDark = new THREE.Color('#30251d');
    const soilWarm = new THREE.Color('#44352a');
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const y = sPos.getY(i);
      const z = sPos.getZ(i);
      const rNorm = Math.min(1, Math.hypot(x, z) / soilR);
      if (y > 0) {
        // Gentle mound toward the center stems + subtle organic clod undulation
        const mound = (1 - rNorm * rNorm) * 0.015 * scaleFactor;
        const wave = 0.0035 * scaleFactor * Math.sin((x / scaleFactor) * 38 + (z / scaleFactor) * 29) * Math.cos((z / scaleFactor) * 43 - (x / scaleFactor) * 21);
        sPos.setY(i, y + mound + wave);
      }
      cTmp.copy(soilDark).lerp(soilWarm, (1 - rNorm) * 0.55 + 0.2 * (0.5 + 0.5 * Math.sin((x / scaleFactor) * 52 + (z / scaleFactor) * 41)));
      sCol[i * 3] = cTmp.r;
      sCol[i * 3 + 1] = cTmp.g;
      sCol[i * 3 + 2] = cTmp.b;
    }
    soilGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    soilGeo.translate(0, soilSurfaceY - 0.008 * scaleFactor, 0);
    soilGeo.computeVertexNormals();

    const soilMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    });
    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.name = 'ficus_potting_soil';
    group.add(soilMesh);

    // =========================================================================
    // 3. MULTI-STEM WOODY STRUCTURE, PETIOLES & 37 SCULPTED 3D RUBBER LEAVES
    //    Faithfully captures the photo's asymmetrical twin-crown + lush collar
    //    silhouette while staying balanced and sculptural from all 360° angles.
    // =========================================================================
    const stemGeos: THREE.BufferGeometry[] = [];
    const leafGeos: THREE.BufferGeometry[] = [];

    const stemBaseCol = new THREE.Color('#524232');
    const stemMidCol = new THREE.Color('#5d503c');
    const stemTipCol = new THREE.Color('#4f5c41');
    const petioleCol = new THREE.Color('#535f42');

    // Harmonized matte botanical greens (warm soft diorama palette, inspired by photo)
    const leafDeepCol = new THREE.Color('#243c2e');
    const leafMidCol = new THREE.Color('#2d4a39');
    const leafCrownCol = new THREE.Color('#3b5c46');
    const leafMidribCol = new THREE.Color('#597962');
    const leafUnderCol = new THREE.Color('#3c5945');

    // Deterministic PRNG for slight natural organic leaf variation (100% repeatable)
    let seed = 42071;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    interface StemLeafSpec {
      /** Position along stem curve t in [0.18, 0.98] */
      u: number;
      /** World azimuth angle in degrees (0 = +Z front, 90 = +X right, -90 = -X left, 180 = -Z rear) */
      azDeg: number;
      /** Pitch upward from horizontal in degrees (+ = upward, - = drooping down) */
      pitchDeg: number;
      /** Roll around leaf spine in degrees */
      rollDeg?: number;
      /** Leaf blade length in metres */
      len: number;
      /** Leaf width/length ratio */
      aspect?: number;
      /** Petiole length in metres */
      petiole?: number;
      /** Droop curvature factor */
      droop?: number;
      /** Canopy light tier 0 (deep lower) -> 1 (fresh upper crown) */
      tier: number;
    }

    interface StemSpec {
      points: Array<[number, number, number]>;
      rStart: number;
      rEnd: number;
      hasBud?: boolean;
      budLen?: number;
      leaves: StemLeafSpec[];
    }

    const anchorY = soilSurfaceY - 0.025 * scaleFactor;
    const stems: StemSpec[] = [
      // STEM A: Tall Left-Rear Hero Crown (matches the tall left crown in the reference photo!)
      {
        points: [
          [-0.032, anchorY, -0.012],
          [-0.068, soilSurfaceY + 0.145, -0.026],
          [-0.118, soilSurfaceY + 0.305, -0.032],
          [-0.146, soilSurfaceY + 0.445, -0.025],
        ],
        rStart: 0.0108,
        rEnd: 0.0052,
        hasBud: true,
        budLen: 0.088,
        leaves: [
          // Lower whorl clearing ceramic rim cleanly, then arching gently outward left & front-left
          { u: 0.30, azDeg: -56, pitchDeg: 4, len: 0.175, aspect: 0.56, petiole: 0.044, droop: 0.15, tier: 0.10 },
          { u: 0.38, azDeg: -125, pitchDeg: 6, len: 0.190, aspect: 0.56, petiole: 0.048, droop: 0.14, tier: 0.18 },
          { u: 0.45, azDeg: -16, pitchDeg: 14, len: 0.185, aspect: 0.55, petiole: 0.046, droop: 0.14, tier: 0.28 },
          // Mid whorl fanning wide to left and rear-left
          { u: 0.53, azDeg: -88, pitchDeg: 14, len: 0.210, aspect: 0.55, petiole: 0.050, droop: 0.14, tier: 0.42 },
          { u: 0.61, azDeg: -165, pitchDeg: 18, len: 0.200, aspect: 0.54, petiole: 0.048, droop: 0.13, tier: 0.52 },
          { u: 0.70, azDeg: -38, pitchDeg: 26, len: 0.205, aspect: 0.55, petiole: 0.048, droop: 0.12, tier: 0.62 },
          { u: 0.78, azDeg: 28, pitchDeg: 32, len: 0.195, aspect: 0.54, petiole: 0.044, droop: 0.11, tier: 0.70 },
          // Upper crown leaves opening up toward the light
          { u: 0.85, azDeg: -102, pitchDeg: 38, len: 0.195, aspect: 0.54, petiole: 0.042, droop: 0.09, tier: 0.82 },
          { u: 0.91, azDeg: -148, pitchDeg: 46, len: 0.182, aspect: 0.53, petiole: 0.038, droop: 0.08, tier: 0.88 },
          { u: 0.95, azDeg: 8, pitchDeg: 52, len: 0.178, aspect: 0.52, petiole: 0.034, droop: 0.06, tier: 0.94 },
          // Signature upright hero top leaf crowning the left stem (just like photo!)
          { u: 0.985, azDeg: -68, pitchDeg: 70, len: 0.186, aspect: 0.52, petiole: 0.028, droop: 0.04, tier: 1.00 },
        ],
      },

      // STEM B: Lush Right-Front Hero Crown (matches the broad full right crown in the reference photo!)
      {
        points: [
          [0.038, anchorY, 0.018],
          [0.078, soilSurfaceY + 0.145, 0.038],
          [0.122, soilSurfaceY + 0.285, 0.056],
          [0.148, soilSurfaceY + 0.395, 0.064],
        ],
        rStart: 0.0102,
        rEnd: 0.0050,
        hasBud: true,
        budLen: 0.076,
        leaves: [
          // Lower right & front leaves clearing pot rim before draping softly outside
          { u: 0.30, azDeg: 42, pitchDeg: 2, len: 0.168, aspect: 0.56, petiole: 0.044, droop: 0.16, tier: 0.08 },
          { u: 0.37, azDeg: 112, pitchDeg: 2, len: 0.188, aspect: 0.56, petiole: 0.046, droop: 0.15, tier: 0.20 },
          { u: 0.44, azDeg: 168, pitchDeg: 10, len: 0.184, aspect: 0.55, petiole: 0.044, droop: 0.14, tier: 0.32 },
          // Mid broad rubber leaves fanning strongly outward right & forward
          { u: 0.52, azDeg: 76, pitchDeg: 10, len: 0.212, aspect: 0.55, petiole: 0.050, droop: 0.15, tier: 0.46 },
          { u: 0.60, azDeg: 14, pitchDeg: 18, len: 0.198, aspect: 0.55, petiole: 0.046, droop: 0.13, tier: 0.55 },
          { u: 0.69, azDeg: 128, pitchDeg: 22, len: 0.202, aspect: 0.54, petiole: 0.046, droop: 0.12, tier: 0.65 },
          { u: 0.77, azDeg: -46, pitchDeg: 28, len: 0.186, aspect: 0.54, petiole: 0.040, droop: 0.11, tier: 0.72 },
          // Upper rosette fanning upward and outward right
          { u: 0.84, azDeg: 88, pitchDeg: 34, len: 0.196, aspect: 0.54, petiole: 0.040, droop: 0.10, tier: 0.82 },
          { u: 0.90, azDeg: 32, pitchDeg: 44, len: 0.182, aspect: 0.53, petiole: 0.036, droop: 0.08, tier: 0.90 },
          { u: 0.95, azDeg: 152, pitchDeg: 52, len: 0.172, aspect: 0.52, petiole: 0.032, droop: 0.06, tier: 0.95 },
          { u: 0.985, azDeg: 64, pitchDeg: 64, len: 0.174, aspect: 0.52, petiole: 0.026, droop: 0.05, tier: 1.00 },
        ],
      },

      // STEM C: Center-Rear Fill Crown (creates lush 3D volume from rear & oblique views)
      {
        points: [
          [0.008, anchorY, -0.042],
          [0.022, soilSurfaceY + 0.130, -0.080],
          [0.036, soilSurfaceY + 0.260, -0.112],
          [0.042, soilSurfaceY + 0.360, -0.126],
        ],
        rStart: 0.0088,
        rEnd: 0.0046,
        hasBud: false,
        leaves: [
          { u: 0.33, azDeg: 155, pitchDeg: 4, len: 0.176, aspect: 0.56, petiole: 0.044, droop: 0.15, tier: 0.15 },
          { u: 0.43, azDeg: -145, pitchDeg: 10, len: 0.188, aspect: 0.55, petiole: 0.046, droop: 0.14, tier: 0.30 },
          { u: 0.54, azDeg: 112, pitchDeg: 16, len: 0.192, aspect: 0.55, petiole: 0.046, droop: 0.13, tier: 0.45 },
          { u: 0.65, azDeg: -176, pitchDeg: 22, len: 0.196, aspect: 0.54, petiole: 0.046, droop: 0.12, tier: 0.58 },
          { u: 0.76, azDeg: 145, pitchDeg: 32, len: 0.186, aspect: 0.54, petiole: 0.042, droop: 0.10, tier: 0.72 },
          { u: 0.86, azDeg: -118, pitchDeg: 40, len: 0.176, aspect: 0.53, petiole: 0.038, droop: 0.08, tier: 0.82 },
          { u: 0.94, azDeg: 178, pitchDeg: 54, len: 0.168, aspect: 0.52, petiole: 0.032, droop: 0.06, tier: 0.90 },
          { u: 0.985, azDeg: 62, pitchDeg: 60, len: 0.158, aspect: 0.52, petiole: 0.028, droop: 0.05, tier: 0.95 },
        ],
      },

      // STEM D: Low Front-Left Collar Shoot (rises cleanly past ceramic rim, then drapes gracefully in front!)
      {
        points: [
          [-0.034, anchorY, 0.042],
          [-0.056, soilSurfaceY + 0.105, 0.088],
          [-0.072, soilSurfaceY + 0.205, 0.124],
        ],
        rStart: 0.0076,
        rEnd: 0.0044,
        hasBud: false,
        leaves: [
          { u: 0.44, azDeg: 20, pitchDeg: 2, len: 0.150, aspect: 0.57, petiole: 0.038, droop: 0.18, tier: 0.06 },
          { u: 0.56, azDeg: -44, pitchDeg: 4, len: 0.164, aspect: 0.56, petiole: 0.040, droop: 0.16, tier: 0.18 },
          { u: 0.68, azDeg: 54, pitchDeg: 10, len: 0.168, aspect: 0.55, petiole: 0.040, droop: 0.14, tier: 0.30 },
          { u: 0.79, azDeg: -10, pitchDeg: 18, len: 0.172, aspect: 0.55, petiole: 0.038, droop: 0.12, tier: 0.44 },
          { u: 0.89, azDeg: -68, pitchDeg: 28, len: 0.164, aspect: 0.54, petiole: 0.034, droop: 0.10, tier: 0.56 },
          { u: 0.96, azDeg: 14, pitchDeg: 38, len: 0.152, aspect: 0.54, petiole: 0.030, droop: 0.08, tier: 0.68 },
          { u: 0.99, azDeg: -34, pitchDeg: 50, len: 0.144, aspect: 0.53, petiole: 0.026, droop: 0.06, tier: 0.76 },
        ],
      },
    ];

    const worldUp = new THREE.Vector3(0, 1, 0);

    for (const stem of stems) {
      const curvePts = stem.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(curvePts);

      // Main woody stem
      stemGeos.push(
        buildTaperedCurveTube(curve, stem.rStart, stem.rEnd, 14, 8, stemBaseCol, stemTipCol)
      );

      // Optional terminal growth sheath at apex
      if (stem.hasBud) {
        const apexPt = curve.getPointAt(1.0);
        const apexTan = curve.getTangentAt(1.0).add(new THREE.Vector3(0, 0.35, 0)).normalize();
        stemGeos.push(buildApicalBudGeometry(apexPt, apexTan, stem.budLen ?? 0.08, stem.rEnd * 1.15));
      }

      // Build curved petioles + sculpted 3D rubber leaves along stem
      for (const lf of stem.leaves) {
        const nodePt = curve.getPointAt(lf.u);
        const azRad = THREE.MathUtils.degToRad(lf.azDeg);
        const pitchRad = THREE.MathUtils.degToRad(lf.pitchDeg);

        // Direction vector pointing outward & at leaf pitch (az=0 -> +Z, az=90 -> +X)
        const dirXZ = new THREE.Vector3(Math.sin(azRad), 0, Math.cos(azRad));
        const petioleLen = lf.petiole ?? 0.042;
        const petiolePitchRad = Math.min(Math.PI * 0.44, pitchRad + 0.24);
        const petioleEnd = nodePt
          .clone()
          .addScaledVector(dirXZ, Math.cos(petiolePitchRad) * petioleLen)
          .addScaledVector(worldUp, Math.sin(petiolePitchRad) * petioleLen);

        // Gentle upward bow in the petiole stalk
        const petioleMid = nodePt
          .clone()
          .lerp(petioleEnd, 0.52)
          .addScaledVector(worldUp, petioleLen * 0.16);

        const petioleCurve = new THREE.CatmullRomCurve3([nodePt, petioleMid, petioleEnd]);
        stemGeos.push(
          buildTaperedCurveTube(petioleCurve, 0.0036, 0.0024, 5, 6, stemMidCol, petioleCol)
        );

        // Subtle organic tonal tint per leaf based on tier + soft repeatable jitter
        const jitter = (rand() - 0.5) * 0.10;
        const tColor = Math.max(0, Math.min(1, lf.tier + jitter));
        const topColor = new THREE.Color();
        if (tColor < 0.5) {
          topColor.copy(leafDeepCol).lerp(leafMidCol, tColor * 2);
        } else {
          topColor.copy(leafMidCol).lerp(leafCrownCol, (tColor - 0.5) * 2);
        }
        const undersideColor = leafUnderCol.clone().lerp(topColor, 0.22);

        const leafW = lf.len * (lf.aspect ?? 0.55);
        const leafGeo = buildRubberLeafGeometry({
          length: lf.len,
          width: leafW,
          archAmp: 0.075 + (rand() - 0.5) * 0.02,
          droopAmp: (lf.droop ?? 0.12) + (rand() - 0.5) * 0.02,
          cupAmp: 0.125 + (rand() - 0.5) * 0.02,
          twistRad: (rand() - 0.5) * 0.14,
          topColor,
          midribColor: leafMidribCol,
          undersideColor,
        });

        // Orient leaf: +Z along leaf forward direction, +Y generally upward with gentle roll
        const forward = new THREE.Vector3(
          Math.sin(azRad) * Math.cos(pitchRad),
          Math.sin(pitchRad),
          Math.cos(azRad) * Math.cos(pitchRad)
        ).normalize();
        const right = new THREE.Vector3().crossVectors(worldUp, forward);
        if (right.lengthSq() < 1e-6) {
          right.set(1, 0, 0);
        } else {
          right.normalize();
        }
        const up = new THREE.Vector3().crossVectors(forward, right).normalize();

        // Slight natural roll for lifelike light catch across neighboring leaves
        const rollRad = THREE.MathUtils.degToRad((lf.rollDeg ?? 0) + (rand() - 0.5) * 14);
        const rotMat = new THREE.Matrix4().makeBasis(right, up, forward);
        if (Math.abs(rollRad) > 1e-4) {
          rotMat.multiply(new THREE.Matrix4().makeRotationZ(rollRad));
        }
        // Overlap leaf base 3 mm onto petiole tip so the junction is 100% seamless
        const leafOrigin = petioleEnd.clone().addScaledVector(forward, -0.003);
        const leafMatrix = new THREE.Matrix4().makeTranslation(leafOrigin.x, leafOrigin.y, leafOrigin.z).multiply(rotMat);
        leafGeo.applyMatrix4(leafMatrix);
        leafGeos.push(leafGeo);
      }
    }

    // Merge all woody stems/petioles & all 37 sculpted leaves into 2 clean meshes
    const mergedStems = mergeGeometries(stemGeos, false);
    for (const g of stemGeos) g.dispose();
    const mergedLeaves = mergeGeometries(leafGeos, false);
    for (const g of leafGeos) g.dispose();

    // =========================================================================
    // 4. PRECISION CALIBRATION TO EXACT TARGET BOUNDING BOX (W × D × H)
    //    Keeps the ceramic pot 100% circular & centered at (0, 0, 0) flush on Y=0,
    //    while scaling & centering the foliage canopy smoothly around the soil core
    //    so total extents hit exact width × depth × height centered at (0, 0).
    // =========================================================================
    mergedStems.computeBoundingBox();
    mergedLeaves.computeBoundingBox();
    const canopyBox = new THREE.Box3()
      .copy(mergedStems.boundingBox!)
      .union(mergedLeaves.boundingBox!);

    const rawW = canopyBox.max.x - canopyBox.min.x;
    const rawD = canopyBox.max.z - canopyBox.min.z;
    const rawCanopyH = canopyBox.max.y - anchorY;
    const targetCanopyH = height - anchorY;

    const sx = width / rawW;
    const sz = depth / rawD;
    const sy = targetCanopyH / rawCanopyH;

    // Center canopy extents cleanly at X = 0, Z = 0 after scaling
    const scaledCenterX = ((canopyBox.min.x + canopyBox.max.x) * 0.5) * sx;
    const scaledCenterZ = ((canopyBox.min.z + canopyBox.max.z) * 0.5) * sz;

    const calibrateCanopyGeo = (geo: THREE.BufferGeometry) => {
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      const invX = 1 / sx;
      const invY = 1 / sy;
      const invZ = 1 / sz;
      const n = new THREE.Vector3();

      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        // Keep stem roots anchored cleanly inside the soil center; blend XZ centering smoothly above soil
        const rootBlend = smoothstep(
          soilSurfaceY - 0.02 * scaleFactor,
          soilSurfaceY + 0.08 * scaleFactor,
          y
        );
        const nx = pos.getX(i) * sx - scaledCenterX * rootBlend;
        const ny = anchorY + (y - anchorY) * sy;
        const nz = pos.getZ(i) * sz - scaledCenterZ * rootBlend;
        pos.setXYZ(i, nx, ny, nz);

        n.set(norm.getX(i) * invX, norm.getY(i) * invY, norm.getZ(i) * invZ).normalize();
        norm.setXYZ(i, n.x, n.y, n.z);
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    };

    calibrateCanopyGeo(mergedStems);
    calibrateCanopyGeo(mergedLeaves);

    const stemMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.0,
    });
    const stemsMesh = new THREE.Mesh(mergedStems, stemMat);
    stemsMesh.name = 'ficus_woody_stems';
    group.add(stemsMesh);

    const leafMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.78, // Soft velvety matte rubber-leaf sheen — cohesive with architectural diorama
      metalness: 0.0,
    });
    const leavesMesh = new THREE.Mesh(mergedLeaves, leafMat);
    leavesMesh.name = 'ficus_rubber_leaves';
    group.add(leavesMesh);

    return group;
  },
};

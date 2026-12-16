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

interface MalagaTextureSet {
  oakHorizMap: THREE.DataTexture;
  oakVertMap: THREE.DataTexture;
}

let cachedTextures: MalagaTextureSet | null = null;

function createOakDataTexture(
  data: Uint8Array<ArrayBuffer>,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, TEX_SIZE, TEX_SIZE, THREE.RGBAFormat);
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
 * Generates silky-smooth, ultra-low-contrast warm light-oak DataTextures matching
 * the Calicosy MALAGA light wood finish and the project's soft powdery matte diorama style
 * (tight ~11–14 RGB tonal spread, broad low-frequency grain waves, zero knots/pores/bump maps).
 */
function getMalagaTextures(): MalagaTextureSet {
  if (cachedTextures) return cachedTextures;

  // 1. Horizontal light oak grain (runs along U / X for top lid, bottom plate, and shelf)
  const horizData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 2, v * 4, 2, 4, 41);
      const fineFlow = periodicNoise2D(u * 3, v * 10, 3, 10, 79);
      const grainWave = Math.sin((v * 4.5 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.58 + fineFlow * 0.42;

      // Warm pale light oak (#e0c8a5 -> #d5bb97, 11–14 RGB total spread)
      const idx = (py * TEX_SIZE + px) * 4;
      horizData[idx] = Math.round(lerp(224, 213, t));
      horizData[idx + 1] = Math.round(lerp(200, 187, t));
      horizData[idx + 2] = Math.round(lerp(165, 151, t));
      horizData[idx + 3] = 255;
    }
  }

  // 2. Vertical light oak grain (runs along V / Y for doors, vertical slats, and inner walls)
  const vertData = new Uint8Array(TEX_SIZE * TEX_SIZE * 4);
  for (let py = 0; py < TEX_SIZE; py++) {
    const v = py / TEX_SIZE;
    for (let px = 0; px < TEX_SIZE; px++) {
      const u = px / TEX_SIZE;
      const gentleDrift = periodicNoise2D(u * 4, v * 2, 4, 2, 113);
      const fineFlow = periodicNoise2D(u * 10, v * 3, 10, 3, 157);
      const grainWave = Math.sin((u * 4.5 + gentleDrift * 0.55) * Math.PI * 2) * 0.5 + 0.5;
      const t = grainWave * 0.58 + fineFlow * 0.42;

      const idx = (py * TEX_SIZE + px) * 4;
      vertData[idx] = Math.round(lerp(224, 213, t));
      vertData[idx + 1] = Math.round(lerp(200, 187, t));
      vertData[idx + 2] = Math.round(lerp(165, 151, t));
      vertData[idx + 3] = 255;
    }
  }

  cachedTextures = {
    oakHorizMap: createOakDataTexture(horizData, 1, 1),
    oakVertMap: createOakDataTexture(vertData, 1, 1),
  };
  return cachedTextures;
}

/**
 * Builds a closed 2D stadium / pill shape centered at (0, 0) with exact width `w` and depth `d`
 * (semicircular ends of radius `d / 2` centered at `x = ±(w - d) / 2`).
 */
function createStadiumShape(w: number, d: number, curveSegments = 36): THREE.Shape {
  const r = Math.min(d / 2, w / 2);
  const straightHalf = Math.max(0.001, w / 2 - r);
  const shape = new THREE.Shape();

  // Start at top-right tangent, sweep right semicircle, bottom edge, left semicircle, top edge
  shape.moveTo(straightHalf, r);
  shape.absarc(straightHalf, 0, r, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-straightHalf, -r);
  shape.absarc(-straightHalf, 0, r, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(straightHalf, r);
  shape.closePath();

  // Re-sample smoothly via getPoints so ExtrudeGeometry has uniform arc resolution
  return new THREE.Shape(shape.getPoints(curveSegments));
}

/**
 * Extrudes a pill/stadium slab in XZ with exact bounding box X: [-w/2, +w/2], Y: [0, h], Z: [-d/2, +d/2],
 * subtle micro-beveled edges, and clean planar horizontal UVs so oak grain flows left-to-right.
 */
function createStadiumSlabGeometry(
  w: number,
  h: number,
  d: number,
  bevel = 0.0014
): THREE.BufferGeometry {
  const b = Math.min(bevel, h * 0.25, w * 0.05, d * 0.05);
  const shape = createStadiumShape(w - 2 * b, d - 2 * b, 40);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, h - 2 * b),
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;

  // Normalize strictly to exact target dimensions and Y in [0, h]
  const sx = w / (bb.max.x - bb.min.x);
  const sy = h / (bb.max.y - bb.min.y);
  const sz = d / (bb.max.z - bb.min.z);
  geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.scale(sx, sy, sz);

  // Clean planar UVs across XZ (top/bottom) and perimeter
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, x / w + 0.5, z / d + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single beveled rectangular cabinet door panel centered at (0, 0, 0)
 * with vertical oak grain UVs and subtle UV offset so left/right doors look naturally varied.
 */
function createBeveledDoorGeometry(
  w: number,
  h: number,
  thick: number,
  uOffset: number
): THREE.BufferGeometry {
  const bevel = 0.0014;
  const hw = w / 2 - bevel;
  const hh = h / 2 - bevel;

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.004, thick - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(
    -(bb.min.x + bb.max.x) / 2,
    -(bb.min.y + bb.max.y) / 2,
    -(bb.min.z + bb.max.z) / 2
  );
  geo.scale(
    w / (bb.max.x - bb.min.x),
    h / (bb.max.y - bb.min.y),
    thick / (bb.max.z - bb.min.z)
  );

  // Planar vertical wood-grain UVs across the front/back face
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, (x / w + 0.5) * 0.85 + uOffset, y / h + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a solid semicircular curved shell spanning a 180° rounded end
 * centered at X = side * straightHalfW, Z = 0, between inner radius `rInner` and outer radius `rOuter`,
 * spanning Y in [0, h]. Used for the recessed shadowed backing core behind the vertical slats.
 */
function createSemicircularShellGeometry(
  side: -1 | 1,
  straightHalfW: number,
  rInner: number,
  rOuter: number,
  h: number,
  segments = 40
): THREE.BufferGeometry {
  // Build in 2D shape coordinates (x, y) where after rotateX(-PI/2): (x, y, z_ext) -> (x, z_ext, -y)
  // So shape y = -worldZ!
  // Front (+Z = +r) corresponds to shape y = -r; Rear (-Z = -r) corresponds to shape y = +r.
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const alpha = (i / segments) * Math.PI; // 0 (front) -> PI (rear)
    const wx = side * (straightHalfW + rOuter * Math.sin(alpha));
    const wz = rOuter * Math.cos(alpha);
    const sy = -wz;
    if (i === 0) shape.moveTo(wx, sy);
    else shape.lineTo(wx, sy);
  }
  for (let i = segments; i >= 0; i--) {
    const alpha = (i / segments) * Math.PI;
    const wx = side * (straightHalfW + rInner * Math.sin(alpha));
    const wz = rInner * Math.cos(alpha);
    const sy = -wz;
    shape.lineTo(wx, sy);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single vertical curved-end wood slat (`lamel`) spanning angular sector `[a0, a1]`
 * around `(side * straightHalfW, 0)` from `rBack` to `rOuter`, height `h`, with crisp chamfered
 * front-side shoulders so each vertical slat catches soft architectural light cleanly.
 */
function createVerticalSlatGeometry(
  side: -1 | 1,
  straightHalfW: number,
  rBack: number,
  rOuter: number,
  a0: number,
  a1: number,
  h: number,
  slatIndex: number
): THREE.BufferGeometry {
  const chamferAng = (a1 - a0) * 0.085;
  const rChamfer = rOuter - 0.0012;

  const pt = (r: number, alpha: number): [number, number] => {
    const wx = side * (straightHalfW + r * Math.sin(alpha));
    const wz = r * Math.cos(alpha);
    return [wx, -wz]; // shape y = -worldZ for rotateX(-PI/2)
  };

  // Ordered polygon around the slat cross-section (CW/CCW handled automatically by ExtrudeGeometry)
  const outline: Array<[number, number]> = [
    pt(rBack, a0),
    pt(rChamfer, a0),
    pt(rOuter, a0 + chamferAng),
    pt(rOuter, (a0 + a1) * 0.5),
    pt(rOuter, a1 - chamferAng),
    pt(rChamfer, a1),
    pt(rBack, a1),
  ];

  const shape = new THREE.Shape();
  shape.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) {
    shape.lineTo(outline[i][0], outline[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);

  // Assign vertical wood grain UVs with gentle per-slat U offset
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const uShift = (slatIndex * 0.137) % 1;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(Math.abs(x) - straightHalfW, z);
    uv.setXY(i, ((ang / Math.PI) * 3.0 + uShift) % 1, y / h);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Calicosy MALAGA Dressoir — Licht hout (120 × 40 × 72 cm)
 * Reference: Leen Bakker / Calicosy MALAGA (EAN 3456850148831)
 *
 * Dimensionally accurate to the official product specifications & studio photos:
 * - Overall dimensions: 120 cm (W) × 40 cm (D) × 72 cm (H)
 *   - Cabinet body height: 58.0 cm (Y: 14.0..72.0 cm)
 *   - Straight matte-black metal legs: 14.0 cm tall (Y: 0.0..14.0 cm), inset under straight section
 * - Stadium / pill silhouette (80 cm straight center + two R = 20 cm semicircular rounded ends)
 * - Signature "dubbel blad" detail: flush pill-shaped light oak top lid above a continuous
 *   recessed matte-black shadow band (~1.6 cm tall) wrapping around all sides
 * - Vertically slatted rounded left & right ends (20 crisp 3D vertical slats per semicircle over
 *   a recessed shadow backing core)
 * - Two smooth, flush, handleless push-to-open front doors (hover to open, click to pin!)
 *   revealing the 77 cm interior compartment, 1 full-width shelf (35 cm deep), twin push-latch,
 *   and concealed metal cup hinges
 * - Authentic recessed MDF rear panel with horizontal oak reinforcing brace & top wall brackets
 *
 * Local convention (rotationDeg = 0):
 * - X spans [-width/2, +width/2] (120.0 cm wide)
 * - Y spans [0, height] (72.0 cm tall; legs flush on Y = 0)
 * - Z spans [-depth/2, +depth/2] (40.0 cm deep; front doors face +Z)
 */
export const dresserMalagaOakPrefab: AssetPrefabDefinition = {
  prefabId: 'dresser_malaga_oak',
  defaultLabel: 'Dressoir Calicosy MALAGA Licht Hout (120 × 40 × 72 cm)',
  defaultDimensions: {
    width: cm(120, 'user_supplied', 'Calicosy MALAGA dressoir breedte 120 cm (Leen Bakker)'),
    depth: cm(40, 'user_supplied', 'Calicosy MALAGA dressoir diepte 40 cm (Leen Bakker)'),
    height: cm(72, 'user_supplied', 'Calicosy MALAGA dressoir hoogte 72 cm: 58 cm kast + 14 cm poten (Leen Bakker)'),
  },
  build3D: ({ width, depth, height, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const { oakHorizMap, oakVertMap } = getMalagaTextures();

    // --- Soft Powdery Matte Diorama Materials ---
    const oakHorizMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakHorizMap,
      roughness: 0.85,
      metalness: 0.0,
    });

    const oakVertMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: oakVertMap,
      roughness: 0.85,
      metalness: 0.0,
    });

    // Subtle tonal partner for alternating slats (still ultra-low-contrast smooth oak!)
    const oakSlatAltMat = new THREE.MeshStandardMaterial({
      color: '#f9f5ee',
      map: oakVertMap,
      roughness: 0.86,
      metalness: 0.0,
    });

    // Recessed groove backing core behind the vertical slats (natural warm shadow wood tone)
    const slatGrooveCoreMat = new THREE.MeshStandardMaterial({
      color: '#a38968',
      roughness: 0.92,
      metalness: 0.0,
    });

    // Interior cabinet panels (slightly softer/darker light oak inside cavity for depth)
    const oakInteriorMat = new THREE.MeshStandardMaterial({
      color: '#f2ece2',
      map: oakHorizMap,
      roughness: 0.87,
      metalness: 0.0,
    });
    const oakInteriorWallMat = new THREE.MeshStandardMaterial({
      color: '#ede6db',
      map: oakVertMap,
      roughness: 0.88,
      metalness: 0.0,
    });

    // Matte-black metal legs & recessed "dubbel blad" shadow band
    const matteBlackMetalMat = new THREE.MeshStandardMaterial({
      color: '#242220',
      roughness: 0.76,
      metalness: 0.14,
    });
    const shadowBandMat = new THREE.MeshStandardMaterial({
      color: '#252321',
      roughness: 0.82,
      metalness: 0.05,
    });

    // Recessed kraft-brown MDF rear panel (matches studio rear photo)
    const rearMdfMat = new THREE.MeshStandardMaterial({
      color: '#b89673',
      roughness: 0.92,
      metalness: 0.0,
    });

    // Concealed metal cup hinges, strike plates & wall-anchor brackets
    const hardwareSteelMat = new THREE.MeshStandardMaterial({
      color: '#c4c7cb',
      roughness: 0.45,
      metalness: 0.42,
    });

    // Push-to-open twin latch housing (matte warm off-white)
    const pushLatchMat = new THREE.MeshStandardMaterial({
      color: '#e5e0d7',
      roughness: 0.86,
      metalness: 0.0,
    });

    const triggerMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // --- Exact Parametric Layout ---
    const halfW = width / 2; // 0.600 m
    const halfD = depth / 2; // 0.200 m
    const endRadius = Math.min(halfD, halfW * 0.45); // 0.200 m exact semicircle
    const straightHalfW = Math.max(0.05, halfW - endRadius); // 0.400 m (80 cm straight center)

    const sy = height / 0.72;
    const legH = 0.140 * sy; // 14.0 cm legs (from dimension drawing)
    const bottomPlateH = 0.015 * sy; // 1.5 cm bottom pill plate (Y: 0.140..0.155 m)
    const topPlateH = 0.016 * sy; // 1.6 cm top pill lid (Y: 0.704..0.720 m)
    const shadowBandH = 0.016 * sy; // 1.6 cm recessed black "dubbel blad" band (Y: 0.688..0.704 m)

    const bodyBottomY = legH + bottomPlateH; // 0.155 m
    const bodyTopY = height - topPlateH - shadowBandH; // 0.688 m
    const bodyZoneH = bodyTopY - bodyBottomY; // 0.533 m

    // =========================================================================
    // 1. FOUR STRAIGHT CYLINDRICAL MATTE-BLACK METAL LEGS (Y: 0.000..0.140 m)
    // =========================================================================
    const legRadius = 0.0105; // 2.1 cm diameter slender steel legs
    const glideH = 0.003;
    const legShaftH = Math.max(0.02, legH - glideH);
    const legX = straightHalfW * 0.99; // ±0.396 m (aligned cleanly under outer door seams)
    const legZ = halfD * 0.72; // ±0.144 m (inset ~5.6 cm from front & rear edges)

    const glideGeo = new THREE.CylinderGeometry(legRadius * 1.03, legRadius * 0.98, glideH, 20);
    const legShaftGeo = new THREE.CylinderGeometry(legRadius, legRadius, legShaftH, 20);
    const flangeGeo = new THREE.BoxGeometry(0.044, 0.004, 0.044);

    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        const lx = sx * legX;
        const lz = sz * legZ;

        const glide = new THREE.Mesh(glideGeo, matteBlackMetalMat);
        glide.name = `malaga_leg_glide_${sx < 0 ? 'L' : 'R'}_${sz < 0 ? 'B' : 'F'}`;
        glide.position.set(lx, glideH / 2, lz);
        group.add(glide);

        const shaft = new THREE.Mesh(legShaftGeo, matteBlackMetalMat);
        shaft.name = `malaga_leg_${sx < 0 ? 'L' : 'R'}_${sz < 0 ? 'B' : 'F'}`;
        shaft.position.set(lx, glideH + legShaftH / 2, lz);
        group.add(shaft);

        const flange = new THREE.Mesh(flangeGeo, matteBlackMetalMat);
        flange.name = `malaga_leg_flange_${sx < 0 ? 'L' : 'R'}_${sz < 0 ? 'B' : 'F'}`;
        flange.position.set(lx, legH - 0.002, lz);
        group.add(flange);
      }
    }

    // =========================================================================
    // 2. BOTTOM PILL PLATE, RECESSED BLACK "DUBBEL BLAD" BAND & TOP OAK LID
    // =========================================================================
    const bottomPlateGeo = createStadiumSlabGeometry(width, bottomPlateH, depth, 0.0014);
    const bottomPlateMesh = new THREE.Mesh(bottomPlateGeo, oakHorizMat);
    bottomPlateMesh.name = 'malaga_bottom_plate';
    bottomPlateMesh.position.set(0, legH, 0);
    group.add(bottomPlateMesh);

    // Recessed matte-black "dubbel blad" shadow band inset 6 mm around full stadium perimeter
    const bandInset = 0.006;
    const shadowBandGeo = createStadiumSlabGeometry(
      width - 2 * bandInset,
      shadowBandH + 0.002, // tiny 1 mm overlap top/bottom eliminates any hairline crack
      depth - 2 * bandInset,
      0.0006
    );
    const shadowBandMesh = new THREE.Mesh(shadowBandGeo, shadowBandMat);
    shadowBandMesh.name = 'malaga_double_top_black_band';
    shadowBandMesh.position.set(0, bodyTopY - 0.001, 0);
    group.add(shadowBandMesh);

    // Flush pill-shaped top light oak lid (Y: 0.704..0.720 m)
    const topPlateGeo = createStadiumSlabGeometry(width, topPlateH, depth, 0.0016);
    const topPlateMesh = new THREE.Mesh(topPlateGeo, oakHorizMat);
    topPlateMesh.name = 'malaga_top_lid';
    topPlateMesh.position.set(0, height - topPlateH, 0);
    group.add(topPlateMesh);

    // =========================================================================
    // 3. VERTICALLY SLATTED SEMICIRCULAR LEFT & RIGHT ENDS (20 SLATS EACH)
    // =========================================================================
    const slatCount = 20;
    const slatGrooveDepth = 0.0055; // 5.5 mm crisp vertical groove depth
    const coreOuterR = endRadius - slatGrooveDepth; // 0.1945 m
    const coreInnerR = endRadius - 0.022; // 0.178 m — seamlessly meets interior side walls & rear panel
    const slatBackR = coreOuterR - 0.0012; // overlaps core by 1.2 mm -> zero gaps

    for (const side of [-1, 1] as const) {
      const sideTag = side < 0 ? 'left' : 'right';

      // Recessed continuous shadow core behind the vertical slats
      const coreGeo = createSemicircularShellGeometry(
        side,
        straightHalfW,
        coreInnerR,
        coreOuterR,
        bodyZoneH,
        40
      );
      const coreMesh = new THREE.Mesh(coreGeo, slatGrooveCoreMat);
      coreMesh.name = `malaga_slat_core_${sideTag}`;
      coreMesh.position.set(0, bodyBottomY, 0);
      group.add(coreMesh);

      // 20 crisp vertical wooden slats wrapping smoothly from front door seam to rear panel
      const dAlpha = Math.PI / slatCount;
      const gapHalfAng = dAlpha * 0.068; // ~3.8 mm shadow groove between ~2.76 cm wood slats
      for (let i = 0; i < slatCount; i++) {
        const a0 = i * dAlpha + (i === 0 ? dAlpha * 0.03 : gapHalfAng);
        const a1 = (i + 1) * dAlpha - (i === slatCount - 1 ? dAlpha * 0.03 : gapHalfAng);
        const slatGeo = createVerticalSlatGeometry(
          side,
          straightHalfW,
          slatBackR,
          endRadius,
          a0,
          a1,
          bodyZoneH - 0.0004,
          i + (side < 0 ? 0 : 11)
        );
        const slatMesh = new THREE.Mesh(slatGeo, i % 3 === 1 ? oakSlatAltMat : oakVertMat);
        slatMesh.name = `malaga_slat_${sideTag}_${i + 1}`;
        slatMesh.position.set(0, bodyBottomY + 0.0002, 0);
        group.add(slatMesh);
      }
    }

    // =========================================================================
    // 4. INTERIOR STORAGE CARCASS (77 cm WIDE) + 1 SHELF + REAR PANEL + LATCH
    // =========================================================================
    const sideWallT = 0.015; // 1.5 cm internal side walls -> 80 - 3 = 77.0 cm clear width!
    const innerHalfW = straightHalfW - sideWallT; // 0.385 m (77.0 cm interior width)
    const innerW = innerHalfW * 2;
    const doorThick = 0.016;
    const doorFrontZ = halfD - 0.0005; // +0.1995 m (flush with pill perimeter!)
    const doorBackZ = doorFrontZ - doorThick; // +0.1835 m
    const carcassFrontZ = doorBackZ - 0.0025; // +0.181 m (2.5 mm bumper clearance behind doors)
    const rearPanelBackZ = -halfD + 0.012; // -0.188 m (recessed 1.2 cm like Photo 9)
    const rearPanelThick = 0.004;
    const interiorBackZ = rearPanelBackZ + rearPanelThick; // -0.184 m
    const sideWallDepth = carcassFrontZ - interiorBackZ; // 0.365 m
    const sideWallCenterZ = (carcassFrontZ + interiorBackZ) / 2;

    // Left & right flat internal cabinet walls boxing off the semicircular slatted ends
    const sideWallGeo = new THREE.BoxGeometry(sideWallT, bodyZoneH, sideWallDepth);
    for (const side of [-1, 1] as const) {
      const wall = new THREE.Mesh(sideWallGeo, oakInteriorWallMat);
      wall.name = `malaga_inner_side_${side < 0 ? 'left' : 'right'}`;
      wall.position.set(
        side * (innerHalfW + sideWallT / 2),
        bodyBottomY + bodyZoneH / 2,
        sideWallCenterZ
      );
      group.add(wall);
    }

    // Light oak interior floor & ceiling liners so open cavity looks clean and finished
    const linerT = 0.003;
    const linerGeo = new THREE.BoxGeometry(innerW, linerT, sideWallDepth);
    const floorLiner = new THREE.Mesh(linerGeo, oakInteriorMat);
    floorLiner.name = 'malaga_inner_floor';
    floorLiner.position.set(0, bodyBottomY + linerT / 2, sideWallCenterZ);
    group.add(floorLiner);

    const ceilLiner = new THREE.Mesh(linerGeo, oakInteriorMat);
    ceilLiner.name = 'malaga_inner_ceiling';
    ceilLiner.position.set(0, bodyTopY - linerT / 2, sideWallCenterZ);
    group.add(ceilLiner);

    // 1 Full-Width Horizontal Interior Shelf (77.0 × 35.0 × 1.5 cm, recessed ~1.7 cm behind doors)
    const shelfT = 0.015 * sy;
    const shelfDepth = Math.min(0.350, sideWallDepth - 0.015);
    const lowerCompartmentH = bodyZoneH * (26 / 54); // matches 26 cm lower / 28 cm upper ratio
    const shelfCenterY = bodyBottomY + lowerCompartmentH;
    const shelfCenterZ = interiorBackZ + shelfDepth / 2;

    const shelfMesh = new THREE.Mesh(
      new THREE.BoxGeometry(innerW - 0.001, shelfT, shelfDepth),
      oakInteriorMat
    );
    shelfMesh.name = 'malaga_interior_shelf';
    shelfMesh.position.set(0, shelfCenterY, shelfCenterZ);
    group.add(shelfMesh);

    // Twin push-to-open latch block mounted centered under interior ceiling (Photo 8)
    const latchBody = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.013, 0.038), pushLatchMat);
    latchBody.name = 'malaga_push_latch_housing';
    latchBody.position.set(0, bodyTopY - linerT - 0.0065, carcassFrontZ - 0.022);
    group.add(latchBody);

    const plungerGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.010, 12);
    plungerGeo.rotateX(Math.PI / 2);
    for (const sx of [-1, 1] as const) {
      const plunger = new THREE.Mesh(plungerGeo, pushLatchMat);
      plunger.name = `malaga_push_latch_plunger_${sx < 0 ? 'L' : 'R'}`;
      plunger.position.set(sx * 0.012, bodyTopY - linerT - 0.0065, carcassFrontZ + 0.001);
      group.add(plunger);
    }

    // Recessed Rear Panel (warm light oak inside, kraft-brown MDF outside + horizontal oak brace — Photo 9!)
    const rearPanelW = straightHalfW * 2 - 0.004;
    const rearInnerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(innerW, bodyZoneH - 0.004, 0.002),
      oakInteriorMat
    );
    rearInnerMesh.name = 'malaga_rear_panel_inner';
    rearInnerMesh.position.set(0, bodyBottomY + bodyZoneH / 2, interiorBackZ + 0.001);
    group.add(rearInnerMesh);

    const rearOuterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(rearPanelW, bodyZoneH - 0.002, rearPanelThick),
      rearMdfMat
    );
    rearOuterMesh.name = 'malaga_rear_panel_mdf';
    rearOuterMesh.position.set(0, bodyBottomY + bodyZoneH / 2, rearPanelBackZ + rearPanelThick / 2);
    group.add(rearOuterMesh);

    // Horizontal light-oak rear reinforcing brace across middle (matching Photo 9)
    const rearBraceH = 0.092 * sy;
    const rearBraceT = 0.009;
    const rearBraceMesh = new THREE.Mesh(
      new THREE.BoxGeometry(rearPanelW - 0.004, rearBraceH, rearBraceT),
      oakHorizMat
    );
    rearBraceMesh.name = 'malaga_rear_oak_brace';
    rearBraceMesh.position.set(0, shelfCenterY + 0.006, rearPanelBackZ - rearBraceT / 2);
    group.add(rearBraceMesh);

    // Two small metal wall-anchoring brackets tucked under top rear rim (Photo 9)
    const bracketGeo = new THREE.BoxGeometry(0.016, 0.024, 0.006);
    for (const sx of [-1, 1] as const) {
      const bracket = new THREE.Mesh(bracketGeo, hardwareSteelMat);
      bracket.name = `malaga_rear_bracket_${sx < 0 ? 'L' : 'R'}`;
      bracket.position.set(sx * (innerHalfW - 0.075), bodyTopY - 0.014, rearPanelBackZ - 0.003);
      group.add(bracket);
    }

    // =========================================================================
    // 5. TWO INTERACTIVE PUSH-TO-OPEN FRONT DOORS (Hover to open, click to pin)
    // =========================================================================
    const centerGap = 0.003; // 3 mm crisp center vertical seam
    const outerGap = 0.002; // 2 mm outer vertical reveal beside slats
    const vertGap = 0.002; // 2 mm top & bottom reveal
    const doorW = straightHalfW - outerGap - centerGap / 2; // 39.65 cm per door
    const doorH = bodyZoneH - 2 * vertGap; // 52.9 cm tall
    const doorCenterY = bodyBottomY + bodyZoneH / 2;

    const hingeCupGeo = new THREE.BoxGeometry(0.028, 0.044, 0.012);
    const strikePlateGeo = new THREE.BoxGeometry(0.028, 0.012, 0.002);

    const buildInteractiveDoor = (side: 'left' | 'right', uOffset: number) => {
      const isLeft = side === 'left';
      const hingeX = isLeft ? -(straightHalfW - outerGap) : straightHalfW - outerGap;
      const doorCenterLocalX = isLeft ? doorW / 2 : -doorW / 2;

      // Pivot at outer front corner (like a concealed Euro hinge) so opening never clips the slats!
      const pivot = new THREE.Group();
      pivot.name = `malaga_door_pivot_${side}`;
      pivot.position.set(hingeX, doorCenterY, doorFrontZ);
      group.add(pivot);

      const doorGeo = createBeveledDoorGeometry(doorW, doorH, doorThick, uOffset);
      const doorMesh = new THREE.Mesh(doorGeo, oakVertMat);
      doorMesh.name = `malaga_door_${side}`;
      doorMesh.position.set(doorCenterLocalX, 0, -doorThick / 2);
      pivot.add(doorMesh);

      // 2 concealed metal European cup hinges on inner face of door (Photo 8)
      for (const yFrac of [-0.31, 0.31]) {
        const cup = new THREE.Mesh(hingeCupGeo, hardwareSteelMat);
        cup.name = `malaga_door_${side}_hinge_${yFrac < 0 ? 'low' : 'high'}`;
        cup.position.set(
          isLeft ? 0.022 : -0.022,
          doorH * yFrac,
          -doorThick - 0.005
        );
        pivot.add(cup);
      }

      // Metal push-latch strike plate near top inner corner of door (Photo 8)
      const strike = new THREE.Mesh(strikePlateGeo, hardwareSteelMat);
      strike.name = `malaga_door_${side}_strike_plate`;
      strike.position.set(
        isLeft ? doorW - 0.022 : -(doorW - 0.022),
        doorH / 2 - 0.016,
        -doorThick - 0.001
      );
      pivot.add(strike);

      // Stationary invisible doorway trigger for smooth hover-to-open & click-to-pin
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(doorW, doorH, doorThick + 0.045),
        triggerMat
      );
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(hingeX + doorCenterLocalX, doorCenterY, doorFrontZ - doorThick / 2 + 0.01);
      group.add(trigger);

      const openAngle = isLeft ? -Math.PI * 0.54 : Math.PI * 0.54;
      registerInteractiveDoor?.({
        subId: `malaga_door_${side}`,
        pivots: [{ group: pivot, openAngle, closedAngle: 0, currentAngle: 0 }],
        triggerMeshes: [trigger, doorMesh],
      });
    };

    buildInteractiveDoor('left', 0.08);
    buildInteractiveDoor('right', 0.49);

    return group;
  },
};

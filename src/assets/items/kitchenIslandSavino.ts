import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const makeRoundedRect = (w: number, d: number, r: number): THREE.Shape => {
  const hw = w / 2;
  const hd = d / 2;
  const rr = Math.min(r, hw * 0.45, hd * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd);
  s.absarc(hw - rr, -hd + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(hw, hd - rr);
  s.absarc(hw - rr, hd - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(-hw + rr, hd);
  s.absarc(-hw + rr, hd - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(-hw, -hd + rr);
  s.absarc(-hw + rr, -hd + rr, rr, Math.PI, (3 * Math.PI) / 2, false);
  s.closePath();
  return s;
};

const TEX_WIDTH = 1190;
const TEX_DEPTH = 518;
const EDGE_MARGIN = 0.03;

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

function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);

  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

let cachedMarbleTexture: THREE.DataTexture | null = null;

// One continuous slab, including a strip for the exposed edge on each side.
function getCountertopMarbleTexture(): THREE.DataTexture {
  if (cachedMarbleTexture) return cachedMarbleTexture;

  const data = new Uint8Array(TEX_WIDTH * TEX_DEPTH * 4);
  for (let py = 0; py < TEX_DEPTH; py++) {
    const z = py / TEX_DEPTH;
    for (let px = 0; px < TEX_WIDTH; px++) {
      const x = px / TEX_WIDTH;
      // Stretch the cloudy layers lengthwise and break up the finer mineral seams.
      const drift = noise(x * 4, z * 3, 17) - 0.5;
      const fleck = noise(x * 180, z * 95, 31) - 0.5;
      const y = z + x * 0.32 + drift * 0.12
        + 0.024 * noise(x * 18, z * 12, 43) + 0.006 * fleck;
      const cloud = 13 * (noise(x * 7, y * 10, 79) - 0.5)
        + 9 * (noise(x * 21, y * 27, 21) - 0.5)
        + 6 * (noise(x * 66, y * 58, 29) - 0.5) + 4 * fleck;
      const distance = Math.abs(y - 0.19 - Math.round((y - 0.19) / 0.27) * 0.27);
      const strength = smoothstep(0.24, 0.81, noise(x * 9, z * 7, 37));
      const vein = strength * (19 * (1 - smoothstep(0, 0.005, distance))
        + 12 * (1 - smoothstep(0, 0.026, distance)));

      const idx = (py * TEX_WIDTH + px) * 4;
      data[idx] = Math.round(239 + cloud - vein * 0.76);
      data[idx + 1] = Math.round(232 + cloud - vein);
      data[idx + 2] = Math.round(223 + cloud - vein * 1.18);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, TEX_WIDTH, TEX_DEPTH, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedMarbleTexture = tex;
  return tex;
}

/**
 * Creates a 2D plan shape for the Savino Chabrier island with rounded corners on ALL 4 sides:
 * - X spans [-halfW, +halfW]
 * - Y spans [-halfD, +halfD], which after rotateX(-PI/2) maps:
 *     +halfD -> -Z (dining/showcase side, generous rounded corners rDining = 14 cm)
 *     -halfD -> +Z (working/cooking side, rounded corners rWork = 6 cm matching 60 mm cheeks)
 */
function createIslandPlanShape(
  halfW: number,
  halfD: number,
  rDining: number,
  rWork: number
): THREE.Shape {
  const rd = Math.min(rDining, halfW * 0.45, halfD * 0.45);
  const rw = Math.min(rWork, halfW * 0.45, halfD * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-halfW + rw, -halfD);
  s.lineTo(halfW - rw, -halfD);
  s.absarc(halfW - rw, -halfD + rw, rw, -Math.PI / 2, 0, false);
  s.lineTo(halfW, halfD - rd);
  s.absarc(halfW - rd, halfD - rd, rd, 0, Math.PI / 2, false);
  s.lineTo(-halfW + rd, halfD);
  s.absarc(-halfW + rd, halfD - rd, rd, Math.PI / 2, Math.PI, false);
  s.lineTo(-halfW, -halfD + rw);
  s.absarc(-halfW + rw, -halfD + rw, rw, Math.PI, (3 * Math.PI) / 2, false);
  s.closePath();
  return s;
}

/**
 * Extrudes a vertical 2D plan shape cleanly to Y: [yBottom, yBottom + height].
 */
function extrudePlanY(
  shape: THREE.Shape,
  height: number,
  yBottom: number,
  widthForUV: number,
  depthForUV: number,
  edgeRadius = 0
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 16,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, yBottom, 0);

  // Unfold the vertical edge along the rounded outline, keeping the top seam continuous.
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dx = x - THREE.MathUtils.clamp(x, -widthForUV / 2 + edgeRadius, widthForUV / 2 - edgeRadius);
    const dz = z - THREE.MathUtils.clamp(z, -depthForUV / 2 + edgeRadius, depthForUV / 2 - edgeRadius);
    const scale = edgeRadius ? (yBottom + height - pos.getY(i)) / edgeRadius : 0;
    uv.setXY(i, 0.5 + (x + dx * scale) / (widthForUV + 2 * EDGE_MARGIN),
      0.5 + (z + dz * scale) / (depthForUV + 2 * EDGE_MARGIN));
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Superkeukens Savino Chabrier — Kitchen Island (Kook- & Spoeleiland)
 *
 * Dimensions: 252 cm (L) × 108 cm (W) × 97 cm (H countertop)
 * - Soft matte sand-greige (zandgrijs) fronts & signature rounded organic corners on the dining (-Z) side
 * - Creamy off-white marble-look countertop (3 cm thick) with recessed bronze/copper undermount sink
 * - Mirrored working (+Z) layout per Leidingschema 47359_1_1:
 *     Left  (90 cm): Induction cooktop with downdraft extractor + 2 sliding drawers
 *     Mid   (60 cm): Built-in dishwasher (drop-down door, simple low-poly tub)
 *     Right (90 cm): Bronze/copper undermount sink & matching bronze tap + 2 hinged doors
 * - Dining/showcase (-Z) side: 4 sleek full-height vertical cabinet doors between rounded end cheeks
 */
export const kitchenIslandSavinoPrefab: AssetPrefabDefinition = {
  prefabId: 'kitchen_island_savino',
  defaultLabel: 'Keukeneiland Savino Chabrier (252 × 108 × 97 cm)',
  defaultDimensions: {
    width: cm(252, 'user_supplied', 'User spec & Leidingschema 47359_1_1: 60 + 900 + 600 + 900 + 60 = 2520 mm'),
    depth: cm(108, 'user_supplied', 'User specification: Kitchen island width 108 cm'),
    height: cm(97, 'user_supplied', 'User specification: Kitchen island countertop height 97 cm'),
  },
  build3D: ({ width, depth, height, registerInteractiveDoor }) => {
    const group = new THREE.Group();
    const marbleMap = getCountertopMarbleTexture();

    // --- Materials (matched to Keuken rose groot.webp & diorama style) ---
    const greigeFrontMat = new THREE.MeshStandardMaterial({
      color: '#d6cec3', // Soft light warm sand-greige (zandgrijs)
      roughness: 0.84,
      metalness: 0.0,
    });
    const greigePlinthMat = new THREE.MeshStandardMaterial({
      color: '#c5bdb2',
      roughness: 0.88,
      metalness: 0.0,
    });
    // Light brushed rose-copper greeplijst (working / faucet side only, matches kastenwand)
    const copperGripMat = new THREE.MeshStandardMaterial({
      color: '#d49c7e',
      roughness: 0.38,
      metalness: 0.40,
    });
    const countertopMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: marbleMap,
      roughness: 0.84,
      metalness: 0.01,
    });
    const interiorWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2efe9',
      roughness: 0.90,
      metalness: 0.0,
    });
    const stainlessTubMat = new THREE.MeshStandardMaterial({
      color: '#c8ccd0',
      roughness: 0.42,
      metalness: 0.48,
    });
    const rackGreyMat = new THREE.MeshStandardMaterial({
      color: '#8e949c',
      roughness: 0.58,
      metalness: 0.25,
    });

    // Lighter warm brushed rose-copper sink & Quooker faucet (matches uploaded close-up photo)
    const bronzeSinkMat = new THREE.MeshStandardMaterial({
      color: '#cc9477',
      roughness: 0.34,
      metalness: 0.44,
    });
    const bronzeTapMat = new THREE.MeshStandardMaterial({
      color: '#dfb096',
      roughness: 0.28,
      metalness: 0.45,
    });
    const tapRedRingMat = new THREE.MeshStandardMaterial({
      color: '#d63b3b',
      emissive: '#a82222',
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.0,
    });

    // Matte-black SaphirMatt-style induction cooktop + recessed horizontal intake vent
    const cooktopGlassMat = new THREE.MeshStandardMaterial({
      color: '#232529',
      roughness: 0.44,
      metalness: 0.08,
    });
    const cooktopGrilleMat = new THREE.MeshStandardMaterial({
      color: '#17191c',
      roughness: 0.62,
      metalness: 0.14,
    });
    const cooktopVentWellMat = new THREE.MeshStandardMaterial({
      color: '#0f1012',
      roughness: 0.85,
      metalness: 0.05,
    });

    const triggerMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    // --- Parametric Dimensions ---
    const halfW = width / 2; // 1.26 m
    const halfD = depth / 2; // 0.54 m
    const cornerR = 0.14; // Matching 14 cm organic rounded corners on ALL 4 sides
    const plinthH = 0.100; // 10 cm toe-kick
    const topThick = 0.030; // 3 cm marble-look countertop
    const topBottomY = height - topThick; // 0.940 m
    const gripGrooveH = 0.032; // 3.2 cm recessed copper greeplijst under countertop on working (+Z) side
    const workDoorTopY = topBottomY - gripGrooveH; // 0.908 m
    const workDoorH = workDoorTopY - plinthH; // 0.808 m
    const diningDoorH = topBottomY - plinthH; // 0.840 m

    const endCheekW = cornerR; // 14 cm rounded end cheeks on both ends -> 2.24 m clear straight cabinet span on both sides
    const clearSpanW = width - 2 * endCheekW; // 2.24 m
    const cookColW = clearSpanW * (90 / 240); // 0.84 m
    const dwColW = clearSpanW * (60 / 240); // 0.56 m
    const sinkColW = clearSpanW * (90 / 240); // 0.84 m
    const doorThick = 0.020;
    const doorGap = 0.006; // 6 mm crisp reveal so individual doors & drawers read clearly

    // Sink & cooktop center coordinates (mirrored: cooktop on LEFT -X, sink on RIGHT +X when facing +Z)
    const cookColCenterX = -clearSpanW / 2 + cookColW / 2; // -0.70 m
    const dwColCenterX = 0.0; // 0.00 m
    const sinkColCenterX = clearSpanW / 2 - sinkColW / 2; // +0.70 m
    const cookZ = 0.21; // 7 cm marble margin from front working edge (+0.54 m)
    const sinkZ = 0.255; // 7 cm marble margin from front edge -> basin Z: +0.055..+0.455 m (8 cm clear of center spine!)

    const sinkInnerW = 0.54;
    const sinkInnerD = 0.40;
    const sinkDepthY = 0.18;

    // 1. Recessed Toe-Kick Plinth (Y: 0.00..0.10 m, matching rounded corners on all 4 sides)
    const plinthInset = 0.055;
    const plinthR = Math.max(0.04, cornerR - plinthInset * 0.7);
    const plinthShape = createIslandPlanShape(
      halfW - plinthInset,
      halfD - plinthInset,
      plinthR,
      plinthR
    );
    const plinthMesh = new THREE.Mesh(
      extrudePlanY(plinthShape, plinthH, 0, width, depth),
      greigePlinthMat
    );
    plinthMesh.name = 'island_plinth';
    group.add(plinthMesh);

    // 2. Countertop with Matching Rounded Corners on ALL 4 Sides & Real Recessed Sink Cutout (Y: 0.94..0.97 m)
    const topShape = createIslandPlanShape(halfW, halfD, cornerR, cornerR);
    // Punch sink opening hole 10 mm wider than basin walls (covered by the 24 mm bronze rim) -> ZERO marble/bronze coplanar clipping!
    const holeMargin = 0.010;
    const holeX0 = sinkColCenterX - sinkInnerW / 2 - holeMargin;
    const holeX1 = sinkColCenterX + sinkInnerW / 2 + holeMargin;
    const holeY0 = -(sinkZ + sinkInnerD / 2 + holeMargin);
    const holeY1 = -(sinkZ - sinkInnerD / 2 - holeMargin);
    const sinkHole = new THREE.Path();
    sinkHole.moveTo(holeX0, holeY0);
    sinkHole.lineTo(holeX0, holeY1);
    sinkHole.lineTo(holeX1, holeY1);
    sinkHole.lineTo(holeX1, holeY0);
    sinkHole.closePath();
    topShape.holes.push(sinkHole);

    const countertopMesh = new THREE.Mesh(
      extrudePlanY(topShape, topThick, topBottomY, width, depth, cornerR),
      countertopMat
    );
    countertopMesh.name = 'island_countertop_marble';
    group.add(countertopMesh);

    // 3. Symmetric Rounded Sand-Greige End Caps / Cheeks (matching 14 cm radius on BOTH +Z and -Z corners!)
    const buildEndCheek = (side: -1 | 1) => {
      const r = cornerR;
      const xOuter = side * halfW;
      const xInner = side * (halfW - r); // ±1.12 m (exact tangent of both front & back 14 cm curves)
      const yWork = -halfD; // maps to +Z
      const yDining = halfD; // maps to -Z

      const s = new THREE.Shape();
      if (side === -1) {
        s.moveTo(xInner, yWork);
        s.lineTo(xInner, yDining);
        s.absarc(xInner, yDining - r, r, Math.PI / 2, Math.PI, false);
        s.lineTo(xOuter, yWork + r);
        s.absarc(xInner, yWork + r, r, Math.PI, (3 * Math.PI) / 2, false);
        s.closePath();
      } else {
        s.moveTo(xInner, yWork);
        s.absarc(xInner, yWork + r, r, -Math.PI / 2, 0, false);
        s.lineTo(xOuter, yDining - r);
        s.absarc(xInner, yDining - r, r, 0, Math.PI / 2, false);
        s.lineTo(xInner, yWork);
        s.closePath();
      }

      const mesh = new THREE.Mesh(
        extrudePlanY(s, diningDoorH, plinthH, width, depth),
        greigeFrontMat
      );
      mesh.name = side < 0 ? 'island_end_cheek_left' : 'island_end_cheek_right';
      group.add(mesh);
    };
    buildEndCheek(-1);
    buildEndCheek(1);

    // 4. Simple Low-Poly Central Carcass Core (separates working +Z side from dining -Z side)
    const coreW = clearSpanW; // 2.24 m
    const coreDivider = new THREE.Mesh(
      new THREE.BoxGeometry(coreW, diningDoorH, 0.024),
      interiorWhiteMat
    );
    coreDivider.name = 'island_center_spine';
    coreDivider.position.set(0, plinthH + diningDoorH / 2, -0.04);
    group.add(coreDivider);

    // Simple bottom floor deck inside the island (Y: 0.10..0.118 m)
    const floorDeck = new THREE.Mesh(
      new THREE.BoxGeometry(clearSpanW, 0.018, depth - 2 * doorThick - 0.01),
      interiorWhiteMat
    );
    floorDeck.position.set(0, plinthH + 0.009, 0);
    group.add(floorDeck);

    // Continuous recessed rose-copper greeplijst along the working/faucet (+Z) side ONLY
    // Extruded C-channel directly beneath the marble countertop (Y: workDoorTopY..topBottomY)
    {
      const gripBackZ = halfD - 0.036;
      const gripFrontZ = halfD - 0.004;
      const gripDepth = gripFrontZ - gripBackZ;
      const gripBackT = 0.006;
      const gripLipT = 0.004;
      const gripProfile = new THREE.Shape();
      gripProfile.moveTo(0, 0);
      gripProfile.lineTo(gripDepth, 0);
      gripProfile.lineTo(gripDepth, gripLipT);
      gripProfile.lineTo(gripBackT, gripLipT);
      gripProfile.lineTo(gripBackT, gripGrooveH - gripLipT);
      gripProfile.lineTo(gripDepth, gripGrooveH - gripLipT);
      gripProfile.lineTo(gripDepth, gripGrooveH);
      gripProfile.lineTo(0, gripGrooveH);
      gripProfile.closePath();

      const gripGeo = new THREE.ExtrudeGeometry(gripProfile, {
        depth: coreW,
        bevelEnabled: false,
        steps: 1,
      });
      gripGeo.rotateY(-Math.PI / 2);
      gripGeo.translate(coreW / 2, workDoorTopY, gripBackZ);
      gripGeo.computeVertexNormals();

      const gripRail = new THREE.Mesh(gripGeo, copperGripMat);
      gripRail.name = 'island_working_copper_greeplijst';
      group.add(gripRail);
    }

    // Two simple vertical dividers on the working (+Z) side separating cooktop | dishwasher | sink zones
    const workZoneDepth = halfD - doorThick - (-0.028); // from center spine to behind doors
    const workZoneCenterZ = (-0.028 + (halfD - doorThick)) / 2;
    for (const divX of [-dwColW / 2, dwColW / 2]) {
      const wDiv = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, workDoorH, workZoneDepth),
        interiorWhiteMat
      );
      wDiv.position.set(divX, plinthH + workDoorH / 2, workZoneCenterZ);
      group.add(wDiv);
    }

    // 5. WORKING SIDE (+Z) INTERACTIVE FRONTS (Low-poly interiors!)
    const workFrontZ = halfD; // +0.54 m
    const workDoorCenterZ = workFrontZ - doorThick / 2;

    // 5a. LEFT (cooktop): Two horizontal sliding drawers (simple low-poly box interior)
    const drawerW = cookColW - doorGap;
    const drawerH = (workDoorH - doorGap) / 2;
    const drawerSpecs = [
      { id: 'drawer_cook_lower', bottomY: plinthH, h: drawerH },
      { id: 'drawer_cook_upper', bottomY: plinthH + drawerH + doorGap, h: drawerH },
    ];
    for (const ds of drawerSpecs) {
      const slideGroup = new THREE.Group();
      slideGroup.name = `pivot_${ds.id}`;
      slideGroup.position.set(cookColCenterX, ds.bottomY + ds.h / 2, workDoorCenterZ);
      group.add(slideGroup);

      const frontMesh = new THREE.Mesh(
        new THREE.BoxGeometry(drawerW, ds.h, doorThick),
        greigeFrontMat
      );
      frontMesh.name = ds.id;
      slideGroup.add(frontMesh);

      // Minimal low-poly drawer tray box (single box behind front)
      const boxD = 0.42;
      const boxH = ds.h * 0.62;
      const drawerBox = new THREE.Mesh(
        new THREE.BoxGeometry(drawerW - 0.04, boxH, boxD),
        interiorWhiteMat
      );
      drawerBox.position.set(0, -ds.h * 0.14, -doorThick / 2 - boxD / 2);
      slideGroup.add(drawerBox);

      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(drawerW, ds.h, doorThick + 0.04),
        triggerMat
      );
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(cookColCenterX, ds.bottomY + ds.h / 2, workDoorCenterZ + 0.01);
      group.add(trigger);

      registerInteractiveDoor?.({
        subId: ds.id,
        pivots: [
          {
            group: slideGroup,
            openAngle: 0.34, // 34 cm slide-out distance along +Z
            closedAngle: 0,
            currentAngle: 0,
            onUpdate: (dist) => {
              slideGroup.position.z = workDoorCenterZ + dist;
            },
          },
        ],
        triggerMeshes: [trigger, frontMesh],
      });
    }

    // 5b. MIDDLE: Built-in Dishwasher (bottom-hinged drop-down door, simple low-poly tub)
    const dwW = dwColW - doorGap;
    const dwPivot = new THREE.Group();
    dwPivot.name = 'pivot_island_dishwasher';
    dwPivot.position.set(dwColCenterX, plinthH, workFrontZ - doorThick / 2);
    group.add(dwPivot);

    const dwDoor = new THREE.Mesh(
      new THREE.BoxGeometry(dwW, workDoorH, doorThick),
      greigeFrontMat
    );
    dwDoor.name = 'island_dishwasher_door';
    dwDoor.position.set(0, workDoorH / 2, 0);
    dwPivot.add(dwDoor);

    // Simple low-poly stainless inner door panel + minimal tub & 2 flat rack planes
    const dwInnerDoor = new THREE.Mesh(
      new THREE.BoxGeometry(dwW - 0.03, workDoorH - 0.04, 0.006),
      stainlessTubMat
    );
    dwInnerDoor.position.set(0, workDoorH / 2, -doorThick / 2 - 0.003);
    dwPivot.add(dwInnerDoor);

    // Simple low-poly stainless tub back & two flat rack shelves inside
    const dwTubBack = new THREE.Mesh(
      new THREE.BoxGeometry(dwW - 0.03, workDoorH - 0.04, 0.012),
      stainlessTubMat
    );
    dwTubBack.position.set(dwColCenterX, plinthH + workDoorH / 2, -0.018);
    group.add(dwTubBack);

    for (const rackRelY of [0.28, 0.66]) {
      const rackPlane = new THREE.Mesh(
        new THREE.BoxGeometry(dwW - 0.08, 0.014, 0.40),
        rackGreyMat
      );
      rackPlane.position.set(dwColCenterX, plinthH + workDoorH * rackRelY, 0.24);
      group.add(rackPlane);
    }

    const dwTrigger = new THREE.Mesh(
      new THREE.BoxGeometry(dwW, workDoorH, doorThick + 0.04),
      triggerMat
    );
    dwTrigger.userData.isInteractiveTrigger = true;
    dwTrigger.position.set(dwColCenterX, plinthH + workDoorH / 2, workDoorCenterZ + 0.01);
    group.add(dwTrigger);

    registerInteractiveDoor?.({
      subId: 'island_dishwasher',
      pivots: [
        {
          group: dwPivot,
          openAngle: Math.PI * 0.36, // ~65° tilt-down outward
          closedAngle: 0,
          currentAngle: 0,
          onUpdate: (angle) => {
            dwPivot.rotation.x = angle;
          },
        },
      ],
      triggerMeshes: [dwTrigger, dwDoor],
    });

    // 5c. RIGHT (sink cabinet): Two hinged doors (simple low-poly interior)
    const sinkDoorW = sinkColW / 2 - doorGap;
    const sinkDoorConfigs: Array<{ id: string; xCenter: number; hinge: 'left' | 'right' }> = [
      { id: 'island_sink_door_left', xCenter: sinkColCenterX - sinkColW / 4, hinge: 'left' },
      { id: 'island_sink_door_right', xCenter: sinkColCenterX + sinkColW / 4, hinge: 'right' },
    ];
    for (const sc of sinkDoorConfigs) {
      const hingeX = sc.hinge === 'left' ? sc.xCenter - sinkDoorW / 2 : sc.xCenter + sinkDoorW / 2;
      const pivot = new THREE.Group();
      pivot.name = `pivot_${sc.id}`;
      pivot.position.set(hingeX, plinthH + workDoorH / 2, workFrontZ);
      group.add(pivot);

      const dMesh = new THREE.Mesh(
        new THREE.BoxGeometry(sinkDoorW, workDoorH, doorThick),
        greigeFrontMat
      );
      dMesh.name = sc.id;
      dMesh.position.set(sc.hinge === 'left' ? sinkDoorW / 2 : -sinkDoorW / 2, 0, -doorThick / 2);
      pivot.add(dMesh);

      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(sinkDoorW, workDoorH, doorThick + 0.04),
        triggerMat
      );
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(sc.xCenter, plinthH + workDoorH / 2, workDoorCenterZ + 0.01);
      group.add(trigger);

      registerInteractiveDoor?.({
        subId: sc.id,
        pivots: [
          {
            group: pivot,
            openAngle: sc.hinge === 'left' ? -Math.PI * 0.42 : Math.PI * 0.42,
            closedAngle: 0,
            currentAngle: 0,
          },
        ],
        triggerMeshes: [trigger, dMesh],
      });
    }

    // 6. DINING / SHOWCASE SIDE (-Z): 4 Sleek Full-Height Sand-Greige Vertical Doors
    // Spans between the two 14 cm rounded end cheeks: X in [-1.12, +1.12] (2.24 m / 4 = 56 cm each)
    const diningSpanW = clearSpanW; // 2.24 m
    const diningDoorCount = 4;
    const diningColW = diningSpanW / diningDoorCount; // 0.56 m
    const diningDoorW = diningColW - doorGap;
    const diningFrontZ = -halfD; // -0.54 m
    const diningHingeSides: Array<'left' | 'right'> = ['left', 'right', 'left', 'right'];

    // Simple low-poly single shelf + 3 clean white interior dividers on the dining (-Z) side
    const diningZoneDepth = Math.abs(diningFrontZ + doorThick - -0.052);
    const diningZoneCenterZ = (-0.052 + (diningFrontZ + doorThick)) / 2;
    const diningShelf = new THREE.Mesh(
      new THREE.BoxGeometry(diningSpanW - 0.02, 0.016, diningZoneDepth - 0.04),
      interiorWhiteMat
    );
    diningShelf.position.set(0, plinthH + diningDoorH * 0.5, diningZoneCenterZ);
    group.add(diningShelf);

    for (let d = 1; d < diningDoorCount; d++) {
      const divX = -diningSpanW / 2 + d * diningColW;
      const diningDiv = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, diningDoorH - 0.018, diningZoneDepth),
        interiorWhiteMat
      );
      diningDiv.name = `island_dining_divider_${d}`;
      diningDiv.position.set(divX, plinthH + 0.018 + (diningDoorH - 0.018) / 2, diningZoneCenterZ);
      group.add(diningDiv);
    }

    for (let i = 0; i < diningDoorCount; i++) {
      const colLeftX = -diningSpanW / 2 + i * diningColW + doorGap / 2;
      const colRightX = colLeftX + diningDoorW;
      const side = diningHingeSides[i];
      const hingeX = side === 'left' ? colLeftX : colRightX;

      // Facing -Z: pivot at front outer edge (diningFrontZ = -halfD), door extends in +Z into cabinet
      const pivot = new THREE.Group();
      pivot.name = `pivot_island_dining_door_${i + 1}`;
      pivot.position.set(hingeX, plinthH + diningDoorH / 2, diningFrontZ);
      group.add(pivot);

      const dMesh = new THREE.Mesh(
        new THREE.BoxGeometry(diningDoorW, diningDoorH, doorThick),
        greigeFrontMat
      );
      dMesh.name = `island_dining_door_${i + 1}`;
      dMesh.position.set(side === 'left' ? diningDoorW / 2 : -diningDoorW / 2, 0, doorThick / 2);
      pivot.add(dMesh);

      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(diningDoorW, diningDoorH, doorThick + 0.04),
        triggerMat
      );
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.set(
        (colLeftX + colRightX) / 2,
        plinthH + diningDoorH / 2,
        diningFrontZ + doorThick / 2 - 0.01
      );
      group.add(trigger);

      // Facing -Z: left-hinged door (+X span) swings outward toward -Z with +angle; right-hinged (-X span) with -angle
      const openAngle = side === 'left' ? Math.PI * 0.42 : -Math.PI * 0.42;
      registerInteractiveDoor?.({
        subId: `island_dining_door_${i + 1}`,
        pivots: [{ group: pivot, openAngle, closedAngle: 0, currentAngle: 0 }],
        triggerMeshes: [trigger, dMesh],
      });
    }

    // 7. MATTE-BLACK INDUCTION COOKTOP WITH CENTRAL FRONT-TO-BACK ROUNDED INTAKE VENT (LEFT, -X side)
    {
      const cookW = 0.80;
      const cookD = 0.52;
      const cookThick = 0.004;
      const cookR = 0.005;
      const ventW = 0.074; // rotated 90°: runs front-to-back along Z in the center of the cooktop
      const ventD = 0.34;
      const ventR = 0.011; // slightly rounded corners on intake vent

      const makeRoundedHole = (w: number, d: number, r: number): THREE.Path => {
        const hw = w / 2;
        const hd = d / 2;
        const rr = Math.min(r, hw * 0.45, hd * 0.45);
        const p = new THREE.Path();
        p.moveTo(-hw + rr, -hd);
        p.lineTo(hw - rr, -hd);
        p.absarc(hw - rr, -hd + rr, rr, -Math.PI / 2, 0, false);
        p.lineTo(hw, hd - rr);
        p.absarc(hw - rr, hd - rr, rr, 0, Math.PI / 2, false);
        p.lineTo(-hw + rr, hd);
        p.absarc(-hw + rr, hd - rr, rr, Math.PI / 2, Math.PI, false);
        p.lineTo(-hw, -hd + rr);
        p.absarc(-hw + rr, -hd + rr, rr, Math.PI, (3 * Math.PI) / 2, false);
        p.closePath();
        return p;
      };

      // Sleek matte-black ceramic glass plate with punched horizontal rounded vent opening
      const cookShape = makeRoundedRect(cookW, cookD, cookR);
      cookShape.holes.push(makeRoundedHole(ventW, ventD, ventR));
      const cookGeo = new THREE.ExtrudeGeometry(cookShape, {
        depth: cookThick,
        bevelEnabled: true,
        bevelThickness: 0.0008,
        bevelSize: 0.0008,
        bevelSegments: 2,
        curveSegments: 10,
      });
      cookGeo.rotateX(-Math.PI / 2);
      const cooktopMesh = new THREE.Mesh(cookGeo, cooktopGlassMat);
      cooktopMesh.name = 'island_induction_cooktop';
      cooktopMesh.position.set(cookColCenterX, height, cookZ);
      group.add(cooktopMesh);

      // Dark recessed intake well floor right beneath the vent opening
      const wellGeo = new THREE.ExtrudeGeometry(makeRoundedRect(ventW + 0.004, ventD + 0.004, ventR), {
        depth: 0.0015,
        bevelEnabled: false,
        curveSegments: 10,
      });
      wellGeo.rotateX(-Math.PI / 2);
      const wellMesh = new THREE.Mesh(wellGeo, cooktopVentWellMat);
      wellMesh.name = 'island_cooktop_vent_well';
      wellMesh.position.set(cookColCenterX, height + 0.0002, cookZ);
      group.add(wellMesh);

      // Slim matte-black intake grille trim frame with rounded corners + 2 subtle recessed louver slats
      const trimShape = makeRoundedRect(ventW + 0.006, ventD + 0.006, ventR + 0.001);
      trimShape.holes.push(makeRoundedHole(ventW - 0.012, ventD - 0.012, Math.max(0.004, ventR - 0.004)));
      const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
        depth: 0.0022,
        bevelEnabled: false,
        curveSegments: 10,
      });
      trimGeo.rotateX(-Math.PI / 2);
      const trimMesh = new THREE.Mesh(trimGeo, cooktopGrilleMat);
      trimMesh.name = 'island_cooktop_extractor_rim';
      trimMesh.position.set(cookColCenterX, height + 0.0024, cookZ);
      group.add(trimMesh);

      // Subtle recessed front-to-back intake louver slats inside the well
      for (const lx of [-0.016, 0.0, 0.016]) {
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(0.005, 0.0015, ventD - 0.020),
          cooktopGrilleMat
        );
        slat.position.set(cookColCenterX + lx, height + 0.0024, cookZ);
        group.add(slat);
      }
    }

    // 8. ROSE-COPPER FLUSH-RIM SINK WITH FLAT LEDGE & MATCHING QUOOKER FAUCET (RIGHT, +X side)
    const sinkWallT = 0.008;
    const sinkRimW = 0.024; // 2.4 cm flat brushed-copper perimeter ledge resting on countertop
    const sinkRimT = 0.003; // 3 mm slim flat flange
    const sinkRimR = 0.010; // soft 1 cm rounded outer rim corners
    const sinkTopY = height + 0.001; // meets underside of rim cleanly inside enlarged countertop cutout
    const sinkBotY = height - sinkDepthY;
    const sinkWallH = sinkTopY - sinkBotY;
    const sinkCenterY = (sinkTopY + sinkBotY) / 2;

    // Flat brushed-copper outer rim/ledge (lifted 0.5 mm above marble top -> zero Z-fighting!)
    {
      const rw = sinkInnerW / 2 + sinkRimW;
      const rd = sinkInnerD / 2 + sinkRimW;
      const rr = sinkRimR;
      const rimShape = new THREE.Shape();
      rimShape.moveTo(-rw + rr, -rd);
      rimShape.lineTo(rw - rr, -rd);
      rimShape.absarc(rw - rr, -rd + rr, rr, -Math.PI / 2, 0, false);
      rimShape.lineTo(rw, rd - rr);
      rimShape.absarc(rw - rr, rd - rr, rr, 0, Math.PI / 2, false);
      rimShape.lineTo(-rw + rr, rd);
      rimShape.absarc(-rw + rr, rd - rr, rr, Math.PI / 2, Math.PI, false);
      rimShape.lineTo(-rw, -rd + rr);
      rimShape.absarc(-rw + rr, -rd + rr, rr, Math.PI, (3 * Math.PI) / 2, false);
      rimShape.closePath();

      const iw = sinkInnerW / 2;
      const id = sinkInnerD / 2;
      const innerHole = new THREE.Path();
      innerHole.moveTo(-iw, -id);
      innerHole.lineTo(-iw, id);
      innerHole.lineTo(iw, id);
      innerHole.lineTo(iw, -id);
      innerHole.closePath();
      rimShape.holes.push(innerHole);

      const rimGeo = new THREE.ExtrudeGeometry(rimShape, {
        depth: sinkRimT,
        bevelEnabled: false,
        curveSegments: 10,
      });
      rimGeo.rotateX(-Math.PI / 2);
      const rimMesh = new THREE.Mesh(rimGeo, bronzeSinkMat);
      rimMesh.name = 'island_bronze_sink_rim';
      rimMesh.position.set(sinkColCenterX, height + 0.0005, sinkZ);
      group.add(rimMesh);
    }

    // 4 basin walls + bottom (positioned strictly inside enlarged cutout & well clear of center spine!)
    const sinkBot = new THREE.Mesh(
      new THREE.BoxGeometry(sinkInnerW + 2 * sinkWallT, sinkWallT, sinkInnerD + 2 * sinkWallT),
      bronzeSinkMat
    );
    sinkBot.name = 'island_bronze_sink_bottom';
    sinkBot.position.set(sinkColCenterX, sinkBotY + sinkWallT / 2, sinkZ);
    group.add(sinkBot);

    for (const s of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        new THREE.BoxGeometry(sinkWallT, sinkWallH, sinkInnerD + 2 * sinkWallT),
        bronzeSinkMat
      );
      sideWall.position.set(
        sinkColCenterX + s * (sinkInnerW / 2 + sinkWallT / 2),
        sinkCenterY,
        sinkZ
      );
      group.add(sideWall);

      const fbWall = new THREE.Mesh(
        new THREE.BoxGeometry(sinkInnerW, sinkWallH, sinkWallT),
        bronzeSinkMat
      );
      fbWall.position.set(
        sinkColCenterX,
        sinkCenterY,
        sinkZ + s * (sinkInnerD / 2 + sinkWallT / 2)
      );
      group.add(fbWall);
    }

    // Subtle overflow slot on the back inner wall of the basin (below faucet)
    const overflowSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.012, 0.002),
      cooktopGrilleMat
    );
    overflowSlot.position.set(sinkColCenterX, sinkTopY - 0.055, sinkZ - sinkInnerD / 2 + 0.001);
    group.add(overflowSlot);

    // Circular brushed-copper drain strainer assembly in basin floor
    const drainOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.003, 24),
      bronzeTapMat
    );
    drainOuter.position.set(sinkColCenterX, sinkBotY + sinkWallT + 0.0015, sinkZ);
    group.add(drainOuter);

    const drainInner = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.005, 24),
      cooktopGrilleMat
    );
    drainInner.position.set(sinkColCenterX, sinkBotY + sinkWallT + 0.0025, sinkZ);
    group.add(drainInner);

    const drainCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.007, 16),
      bronzeTapMat
    );
    drainCap.position.set(sinkColCenterX, sinkBotY + sinkWallT + 0.0035, sinkZ);
    group.add(drainCap);

    // Matching Brushed Rose-Copper Quooker Fusion Square Faucet behind sink
    const tapX = sinkColCenterX;
    const tapZ = sinkZ - sinkInnerD / 2 - sinkRimW - 0.042; // 4.2 cm behind sink rim ledge
    const tapGroup = new THREE.Group();
    tapGroup.name = 'island_bronze_tap';
    tapGroup.position.set(tapX, height, tapZ);
    group.add(tapGroup);

    // 1. Thick cylindrical faucet body (Ø 4.4 cm, height 13.2 cm)
    const bodyR = 0.022;
    const bodyH = 0.132;
    const bodyMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyR, bodyR, bodyH, 24),
      bronzeTapMat
    );
    bodyMesh.position.y = bodyH / 2;
    tapGroup.add(bodyMesh);

    // 2. Signature Quooker red indicator ring + knurled boiling-water collar
    const redRingH = 0.0035;
    const redRing = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyR + 0.0005, bodyR + 0.0005, redRingH, 24),
      tapRedRingMat
    );
    redRing.position.y = bodyH + redRingH / 2;
    tapGroup.add(redRing);

    const collarH = 0.022;
    const collarY = bodyH + redRingH;
    const collarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyR + 0.001, bodyR + 0.001, collarH, 24),
      bronzeTapMat
    );
    collarMesh.position.y = collarY + collarH / 2;
    tapGroup.add(collarMesh);

    // 3. Side mixer handle on the right (+X) side matching the showroom photo
    const leverHubY = 0.086;
    const leverHubLen = 0.044;
    const leverHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, leverHubLen, 18),
      bronzeTapMat
    );
    leverHub.rotation.z = Math.PI / 2;
    leverHub.position.set(bodyR + leverHubLen / 2 - 0.004, leverHubY, 0);
    tapGroup.add(leverHub);

    const leverPinH = 0.092;
    const leverPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0042, 0.0048, leverPinH, 12),
      bronzeTapMat
    );
    leverPin.position.set(bodyR + leverHubLen - 0.014, leverHubY + leverPinH / 2 + 0.008, 0);
    tapGroup.add(leverPin);

    // 4. Crisp Quooker Square-Arch Spout (straight segments + exact 90° circular bends)
    const spoutR = 0.0115; // Ø 2.3 cm
    const bendR = 0.028; // tight 2.8 cm architectural 90° bend radius
    const spoutStartY = collarY + collarH - 0.002; // 0.155 m
    const archTopY = 0.335; // 33.5 cm total faucet height
    const reachZ = 0.185; // 18.5 cm forward reach over the sink
    const tipDropLen = 0.040; // 4.0 cm vertical nozzle drop

    const spoutPath = new THREE.CurvePath<THREE.Vector3>();
    // Vertical straight riser
    spoutPath.add(
      new THREE.LineCurve3(
        new THREE.Vector3(0, spoutStartY, 0),
        new THREE.Vector3(0, archTopY - bendR, 0)
      )
    );
    // First crisp 90° elbow (vertical -> horizontal +Z)
    spoutPath.add(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, archTopY - bendR, 0),
        new THREE.Vector3(0, archTopY, 0),
        new THREE.Vector3(0, archTopY, bendR)
      )
    );
    // Horizontal straight arm
    spoutPath.add(
      new THREE.LineCurve3(
        new THREE.Vector3(0, archTopY, bendR),
        new THREE.Vector3(0, archTopY, reachZ - bendR)
      )
    );
    // Second crisp 90° elbow (horizontal +Z -> downward -Y)
    spoutPath.add(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, archTopY, reachZ - bendR),
        new THREE.Vector3(0, archTopY, reachZ),
        new THREE.Vector3(0, archTopY - bendR, reachZ)
      )
    );
    // Short vertical straight spout nozzle
    spoutPath.add(
      new THREE.LineCurve3(
        new THREE.Vector3(0, archTopY - bendR, reachZ),
        new THREE.Vector3(0, archTopY - bendR - tipDropLen, reachZ)
      )
    );

    const spoutMesh = new THREE.Mesh(
      new THREE.TubeGeometry(spoutPath, 40, spoutR, 18, false),
      bronzeTapMat
    );
    tapGroup.add(spoutMesh);

    // Flat aerator cap closing the spout tip cleanly
    const tipCap = new THREE.Mesh(
      new THREE.CylinderGeometry(spoutR * 0.96, spoutR * 0.96, 0.004, 18),
      bronzeTapMat
    );
    tipCap.position.set(0, archTopY - bendR - tipDropLen, reachZ);
    tapGroup.add(tipCap);

    // =========================================================================
    // 8. INTEGRATED ISLAND DOUBLE SOCKET — Bachmann DUE (RVS-look, 150 × 62 mm)
    // Mounted flush on the cooktop-end cheek (X = -halfW, facing rear garden)
    // per Superkeukens order pos. 2 (321503) & Leidingschema #14.
    // =========================================================================
    // Order envelope 150 × 62 × 10 mm. Cover crown, travel and visible
    // recess depth are estimates. Local +Z points out of the side panel.
    const dueGroup = new THREE.Group();
    dueGroup.name = 'island_bachmann_due_socket';
    dueGroup.position.set(-halfW, topBottomY - 0.075, -0.26);
    dueGroup.rotation.y = -Math.PI / 2;

    const housing = new THREE.MeshStandardMaterial({ color: '#383839', roughness: 0.88 });
    const insert = new THREE.MeshStandardMaterial({ color: '#232324', roughness: 0.92 });
    const steel = new THREE.MeshStandardMaterial({ color: '#bcbdbb', roughness: 0.69, metalness: 0.18 });
    const frame = makeRoundedRect(0.148, 0.060, 0.003);
    const cup = new THREE.Shape();
    cup.absarc(0, 0, 0.0195, 0, Math.PI * 2, false);
    const bore = (x: number, radius: number) => {
      const hole = new THREE.Path();
      hole.absarc(x, 0, radius, 0, Math.PI * 2, true);
      return hole;
    };
    cup.holes.push(bore(-0.0095, 0.0025), bore(0.0095, 0.0025));
    const cupGeo = new THREE.ExtrudeGeometry(cup, {
      depth: 0.0012, bevelEnabled: false, curveSegments: 16,
    });
    const contactGeo = new THREE.BoxGeometry(0.0045, 0.002, 0.0038);
    // Extrude the curved side profile along the slide axis. The face
    // rises 1.2 mm in the middle, including a 0.3 mm softened edge.
    const profile = new THREE.Shape();
    profile.moveTo(0.0011, -0.0307);
    profile.lineTo(-0.0011, -0.0307);
    profile.quadraticCurveTo(-0.0035, 0, -0.0011, 0.0307);
    profile.lineTo(0.0011, 0.0307);
    profile.closePath();
    const coverGeo = new THREE.ExtrudeGeometry(profile, {
      depth: 0.074, curveSegments: 12, bevelSegments: 3,
      bevelSize: 0.0003, bevelThickness: 0.0003,
    });
    coverGeo.translate(0, 0, -0.037);
    coverGeo.rotateY(Math.PI / 2);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.058, 0.0006), cooktopVentWellMat);
    backing.position.z = 0.0003;
    dueGroup.add(backing);
    for (const side of [-1, 1]) {
      const center = side * 0.0377;
      frame.holes.push(bore(center, 0.0195));
      const base = new THREE.Mesh(cupGeo, insert);
      base.position.set(center, 0, 0.0006);
      dueGroup.add(base);
      for (const y of [-0.0184, 0.0184]) {
        const earth = new THREE.Mesh(contactGeo, stainlessTubMat);
        earth.position.set(center, y, 0.0037);
        dueGroup.add(earth);
      }

      const cover = new THREE.Mesh(coverGeo, steel);
      cover.position.set(center, 0, 0.0074);
      const target = new THREE.Mesh(new THREE.BoxGeometry(0.0746, 0.062, 0.006), triggerMat);
      target.userData.isInteractiveTrigger = true;
      target.position.set(center, 0, 0.003);
      dueGroup.add(cover, target);
      registerInteractiveDoor?.({
        subId: side < 0 ? 'due_left' : 'due_right',
        clickOnly: true,
        slides: [{
          group: cover, axis: 'x', closedPos: center, currentPos: center,
          openPos: center + side * 0.059, speed: 0.18,
        }],
        triggerMeshes: [target, cover],
      });
    }
    const bezel = new THREE.Mesh(new THREE.ExtrudeGeometry(frame, {
      depth: 0.0048, bevelEnabled: true, bevelSize: 0.00035, bevelThickness: 0.00035,
      bevelSegments: 2, curveSegments: 16,
    }), housing);
    bezel.position.z = 0.0006;
    dueGroup.add(bezel);
    group.add(dueGroup);

    return group;
  },
};

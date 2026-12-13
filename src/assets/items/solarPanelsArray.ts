import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetPrefabDefinition } from '../assetTypes';
import { m } from '../../model/units';
import { HOUSE_DIMENSIONS } from '../../model/houseData';
import { getSolarCellTexture } from '../../model/solarCellTexture';

/**
 * Canonical slope & layout constants for the 10× AIKO Neostar 3S+ 475 Wp Full Black
 * installation on the main left roof slope of Bouwnummer 55 (Landscape 5×2).
 *
 * Slope coordinate frame (s, h, z):
 * - s: metres up the left roof pitch from outer eaves line (X=0.00 m, Y=6.23 m)
 *      toward ridge (X=2.985 m, Y=10.90 m), total slope length 5.5425 m at ~57.41°.
 * - h: perpendicular height outward above the outer roof tile plane (h = 0.000 m).
 * - z: world Z coordinate along the roof length (rear gable -10.46 m -> front gable 0.00 m).
 */
const ROOF_LEFT_OUTER_X = 0.0;
const ROOF_RIDGE_X =
  HOUSE_DIMENSIONS.exteriorWallThickness.metres + HOUSE_DIMENSIONS.mainInteriorWidth.metres / 2; // 2.985 m
const ROOF_EAVES_TOP_Y = HOUSE_DIMENSIONS.eavesGutterHeight.metres + 0.1; // 6.230 m
const ROOF_RIDGE_Y = HOUSE_DIMENSIONS.roofRidgeHeight.metres; // 10.900 m
const ROOF_REAR_Z = -HOUSE_DIMENSIONS.upperFloorExteriorLength.metres; // -10.460 m

const SLOPE_RUN_X = ROOF_RIDGE_X - ROOF_LEFT_OUTER_X; // 2.985 m
const SLOPE_RISE_Y = ROOF_RIDGE_Y - ROOF_EAVES_TOP_Y; // 4.670 m
const SLOPE_LENGTH = Math.hypot(SLOPE_RUN_X, SLOPE_RISE_Y); // 5.54248 m
const SLOPE_ANGLE = Math.atan2(SLOPE_RISE_Y, SLOPE_RUN_X); // ~57.411 deg
const COS_T = SLOPE_RUN_X / SLOPE_LENGTH;
const SIN_T = SLOPE_RISE_Y / SLOPE_LENGTH;

// AIKO Neostar 3S+ 475 Wp Full Black single-panel dimensions in Landscape orientation
const PANEL_WIDTH_Z = 1.762;
const PANEL_HEIGHT_S = 1.134;
const PANEL_THICKNESS = 0.030;
const PANEL_GAP = 0.020;
const PANEL_COLS = 5;

// Layout positions on left roof slope
const REAR_MARGIN_U = 0.90;
const S_ROW2_START = 2.966; // Leaves lower 2.966 m clear for rear & front Velux skylights + roof vent
const S_ROW2_END = S_ROW2_START + PANEL_HEIGHT_S; // 4.100 m
const S_ROW1_START = S_ROW2_END + PANEL_GAP; // 4.120 m
const S_ROW1_END = S_ROW1_START + PANEL_HEIGHT_S; // 5.254 m (~0.29 m margin below ridge)

const Z_ARRAY_MIN = ROOF_REAR_Z + REAR_MARGIN_U; // -9.560 m
const Z_ARRAY_MAX =
  Z_ARRAY_MIN + PANEL_COLS * PANEL_WIDTH_Z + (PANEL_COLS - 1) * PANEL_GAP; // -0.670 m

// Perpendicular mounting hardware & panel layer heights (metres off roof tile surface h = 0)
const H_HOOK_BASE_BOT = -0.004; // Embedded 4 mm into tile course seam so zero floating gap
const H_RAIL1_BOT = 0.024;
const H_RAIL1_TOP = 0.058; // 34 mm black horizontal rail (Layer 1 along Z)
const H_RAIL2_BOT = H_RAIL1_TOP;
const H_RAIL2_TOP = 0.090; // 32 mm black vertical cross-rail (Layer 2 along s)
const H_PANEL_BOT = H_RAIL2_TOP; // 90 mm perpendicular mounting clearance
const H_PANEL_TOP = H_PANEL_BOT + PANEL_THICKNESS; // 120 mm
const H_CLAMP_TOP = H_PANEL_TOP + 0.003; // 123 mm (0.5 mm clearance above panel frame)

// Layer 2 vertical cross-rails extend 8 mm past panel edges to seat end-clamps cleanly without overlap
const S_RAIL2_START = S_ROW2_START - 0.008; // 2.958 m
const S_RAIL2_END = S_ROW1_END + 0.008; // 5.262 m
const Z_RAIL1_MIN = Z_ARRAY_MIN + 0.14; // -9.420 m (tucked 14 cm behind outer array Z edge)
const Z_RAIL1_MAX = Z_ARRAY_MAX - 0.14; // -0.810 m

const toWorldX = (s: number, h: number) => s * COS_T - h * SIN_T;
const toWorldY = (s: number, h: number) => ROOF_EAVES_TOP_Y + s * SIN_T + h * COS_T;

// Single-panel prefab bounding box (tilted to 57.41° left slope)
const SINGLE_MIN_X = -PANEL_THICKNESS * SIN_T;
const SINGLE_MAX_X = PANEL_HEIGHT_S * COS_T;
const SINGLE_CENTER_X = (SINGLE_MIN_X + SINGLE_MAX_X) / 2;
const SINGLE_WIDTH_X = SINGLE_MAX_X - SINGLE_MIN_X;
const SINGLE_DEPTH_Z = PANEL_WIDTH_Z;
const SINGLE_HEIGHT_Y = PANEL_HEIGHT_S * SIN_T + PANEL_THICKNESS * COS_T;

// Mounting-rack prefab bounding box in world coordinates
const RACK_END_CLAMP_S_MIN = S_ROW2_START - 0.007; // 2.959 m (0.5 mm clear of panel frame)
const RACK_END_CLAMP_S_MAX = S_ROW1_END + 0.007; // 5.261 m
const RACK_MIN_WORLD_X = toWorldX(RACK_END_CLAMP_S_MIN, H_CLAMP_TOP);
const RACK_MAX_WORLD_X = toWorldX(S_RAIL2_END, H_RAIL2_BOT);
const RACK_MIN_WORLD_Y = toWorldY(S_RAIL2_START, H_RAIL2_BOT);
const RACK_MAX_WORLD_Y = toWorldY(RACK_END_CLAMP_S_MAX, H_CLAMP_TOP);
const RACK_CENTER_WORLD_X = (RACK_MIN_WORLD_X + RACK_MAX_WORLD_X) / 2;
const RACK_CENTER_WORLD_Z = (Z_RAIL1_MIN + Z_RAIL1_MAX) / 2;
const RACK_WIDTH_X = RACK_MAX_WORLD_X - RACK_MIN_WORLD_X;
const RACK_DEPTH_Z = Z_RAIL1_MAX - Z_RAIL1_MIN; // 8.610 m
const RACK_HEIGHT_Y = RACK_MAX_WORLD_Y - RACK_MIN_WORLD_Y;

export interface SolarPanelPlacementMeta {
  id: string;
  row: 1 | 2;
  col: number;
  label: string;
  sStart: number;
  sEnd: number;
  zMin: number;
  zMax: number;
  centerWorldX: number;
  centerWorldZ: number;
  elevationOffsetFromRidgeY: number;
}

const SOLAR_PANEL_PLACEMENTS: SolarPanelPlacementMeta[] = [];
const ROW_DEFS: Array<{ row: 1 | 2; label: string; sStart: number; sEnd: number }> = [
  { row: 1, label: 'Rij 1 Boven', sStart: S_ROW1_START, sEnd: S_ROW1_END },
  { row: 2, label: 'Rij 2 Onder', sStart: S_ROW2_START, sEnd: S_ROW2_END },
];

for (const rowDef of ROW_DEFS) {
  for (let col = 1; col <= PANEL_COLS; col++) {
    const zMin = Z_ARRAY_MIN + (col - 1) * (PANEL_WIDTH_Z + PANEL_GAP);
    const zMax = zMin + PANEL_WIDTH_Z;
    const minWorldX = toWorldX(rowDef.sStart, H_PANEL_TOP);
    const maxWorldX = toWorldX(rowDef.sEnd, H_PANEL_BOT);
    const minWorldY = toWorldY(rowDef.sStart, H_PANEL_BOT);

    SOLAR_PANEL_PLACEMENTS.push({
      id: `roof_solar_panel_r${rowDef.row}_c${col}`,
      row: rowDef.row,
      col,
      label: `Zonnepaneel ${rowDef.label} #${col} · AIKO Neostar 3S+ 475 Wp Full Black`,
      sStart: rowDef.sStart,
      sEnd: rowDef.sEnd,
      zMin,
      zMax,
      centerWorldX: (minWorldX + maxWorldX) / 2,
      centerWorldZ: (zMin + zMax) / 2,
      elevationOffsetFromRidgeY: minWorldY - ROOF_RIDGE_Y,
    });
  }
}

export const SOLAR_ARRAY_SPEC = {
  panelCount: SOLAR_PANEL_PLACEMENTS.length,
  panelWp: 475,
  totalKwp: 4.75,
  panelWidthZ: PANEL_WIDTH_Z,
  panelHeightS: PANEL_HEIGHT_S,
  panelThickness: PANEL_THICKNESS,
  panelGap: PANEL_GAP,
  slopeAngleRad: SLOPE_ANGLE,
  slopeLength: SLOPE_LENGTH,
  sRow2Start: S_ROW2_START,
  sRow2End: S_ROW2_END,
  sRow1Start: S_ROW1_START,
  sRow1End: S_ROW1_END,
  zMin: Z_ARRAY_MIN,
  zMax: Z_ARRAY_MAX,
  hPanelBot: H_PANEL_BOT,
  hPanelTop: H_PANEL_TOP,
  singlePanelBbox: {
    widthX: SINGLE_WIDTH_X,
    depthZ: SINGLE_DEPTH_Z,
    heightY: SINGLE_HEIGHT_Y,
  },
  rackPlacement: {
    centerWorldX: RACK_CENTER_WORLD_X,
    centerWorldZ: RACK_CENTER_WORLD_Z,
    elevationOffsetFromRidgeY: RACK_MIN_WORLD_Y - ROOF_RIDGE_Y,
    widthX: RACK_WIDTH_X,
    depthZ: RACK_DEPTH_Z,
    heightY: RACK_HEIGHT_Y,
  },
  panels: SOLAR_PANEL_PLACEMENTS,
} as const;

function pushSlopedBox(
  target: THREE.BufferGeometry[],
  sizeS: number,
  sizeH: number,
  sizeZ: number,
  centerS: number,
  centerH: number,
  centerZ: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number
) {
  const geo = new THREE.BoxGeometry(sizeS, sizeH, sizeZ);
  geo.translate(centerS, centerH, centerZ);
  geo.rotateZ(SLOPE_ANGLE);
  geo.translate(offsetX, offsetY, offsetZ);
  target.push(geo);
}

function mergeAndCreateMesh(
  geos: THREE.BufferGeometry[],
  material: THREE.Material,
  parent: THREE.Group,
  name: string
) {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  const mesh = new THREE.Mesh(merged, material);
  mesh.name = name;
  parent.add(mesh);
}

/**
 * Single 1× AIKO Neostar 3S+ 475 Wp Full Black (1.762 × 1.134 × 0.030 m)
 * pre-pitched to the 57.41° main left roof slope of Bouwnummer 55.
 *
 * Placed 10× individually in `PLACED_ASSETS` (`floor: 'roof'`) so each panel
 * drops in one-by-one in a staggered cascade onto the black cross-rail substructure.
 */
export const solarPanelAikoPrefab: AssetPrefabDefinition = {
  prefabId: 'solar_panel_aiko_475',
  defaultLabel: 'Zonnepaneel · AIKO Neostar 3S+ 475 Wp Full Black',
  defaultDimensions: {
    width: m(
      SINGLE_WIDTH_X,
      'calculated',
      'Projected world X span of 1.134 × 0.030 m panel tilted at 57.41°'
    ),
    depth: m(
      SINGLE_DEPTH_Z,
      'user_supplied',
      'AIKO Neostar 3S+ 475 Wp Landscape width along roof Z (1.762 m)'
    ),
    height: m(
      SINGLE_HEIGHT_Y,
      'calculated',
      'Projected world Y span of 1.134 × 0.030 m panel tilted at 57.41°'
    ),
  },

  build3D: ({ width, depth, height, getMat }) => {
    const rootGroup = new THREE.Group();

    const cellMat = getMat('roof_solar_panel');
    if (!cellMat.map) {
      cellMat.map = getSolarCellTexture();
      cellMat.needsUpdate = true;
    }

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#14161a',
      roughness: 0.72,
      metalness: 0.10,
      name: 'aiko_black_frame',
    });

    const backsheetMat = new THREE.MeshStandardMaterial({
      color: '#111317',
      roughness: 0.86,
      metalness: 0.02,
      name: 'aiko_black_backsheet',
    });

    const cellGeos: THREE.BufferGeometry[] = [];
    const frameGeos: THREE.BufferGeometry[] = [];
    const backsheetGeos: THREE.BufferGeometry[] = [];

    const frameRim = 0.022;
    const innerS = PANEL_HEIGHT_S - frameRim * 2;
    const innerZ = PANEL_WIDTH_Z - frameRim * 2;
    const sMid = PANEL_HEIGHT_S / 2;
    const frameCenterH = PANEL_THICKNESS / 2;

    const addBox = (
      target: THREE.BufferGeometry[],
      sizeS: number,
      sizeH: number,
      sizeZ: number,
      centerS: number,
      centerH: number,
      centerZ: number
    ) => pushSlopedBox(target, sizeS, sizeH, sizeZ, centerS, centerH, centerZ, -SINGLE_CENTER_X, 0, 0);

    // 1. Matte-black anodized aluminum perimeter frame (30 mm thick × 22 mm rim)
    addBox(frameGeos, frameRim, PANEL_THICKNESS, PANEL_WIDTH_Z, frameRim / 2, frameCenterH, 0);
    addBox(frameGeos, frameRim, PANEL_THICKNESS, PANEL_WIDTH_Z, PANEL_HEIGHT_S - frameRim / 2, frameCenterH, 0);
    addBox(frameGeos, innerS, PANEL_THICKNESS, frameRim, sMid, frameCenterH, -PANEL_WIDTH_Z / 2 + frameRim / 2);
    addBox(frameGeos, innerS, PANEL_THICKNESS, frameRim, sMid, frameCenterH, PANEL_WIDTH_Z / 2 - frameRim / 2);

    // 2. Deep-black All-Back-Contact (ABC) cell laminate (1.5 mm recessed shadow reveal inside frame)
    const cellSlabH = 0.0065;
    const cellTopH = PANEL_THICKNESS - 0.0015;
    addBox(cellGeos, innerS, cellSlabH, innerZ, sMid, cellTopH - cellSlabH / 2, 0);

    // 3. Matte black rear backsheet + recessed junction box pod inside frame cavity (h >= 0.001)
    const backsheetH = 0.012;
    addBox(backsheetGeos, innerS, backsheetH, innerZ, sMid, cellTopH - cellSlabH - backsheetH / 2, 0);
    addBox(backsheetGeos, 0.095, 0.009, 0.110, sMid + 0.14, 0.0055, 0);

    mergeAndCreateMesh(cellGeos, cellMat, rootGroup, 'solar_aiko_abc_cells');
    mergeAndCreateMesh(frameGeos, frameMat, rootGroup, 'solar_aiko_black_frame');
    mergeAndCreateMesh(backsheetGeos, backsheetMat, rootGroup, 'solar_aiko_black_backsheet');

    if (
      Math.abs(width - SINGLE_WIDTH_X) > 1e-4 ||
      Math.abs(height - SINGLE_HEIGHT_Y) > 1e-4 ||
      Math.abs(depth - SINGLE_DEPTH_Z) > 1e-4
    ) {
      rootGroup.scale.set(width / SINGLE_WIDTH_X, height / SINGLE_HEIGHT_Y, depth / SINGLE_DEPTH_Z);
    }

    return rootGroup;
  },
};

/**
 * 2-Layer Black Anodized Solar Mounting Substructure (5×2 Landscape).
 *
 * Includes 4 horizontal base rails, 32 black roof-tile hooks anchored cleanly into the
 * anthracite roof tiles, 10 vertical cross-rails, 40 cross-rail couplers, 10 mid-clamps,
 * and 20 end-clamps. Placed with `partOfFloor: true` on `floor: 'roof'` so it arrives
 * with the pitched roof structure before the 10 individual panels drop onto it one by one.
 */
export const solarMountingRackPrefab: AssetPrefabDefinition = {
  prefabId: 'solar_mounting_rack_5x2',
  defaultLabel: 'Montagesysteem Zonnepanelen (Zwarte Kruisrails & Dakhaken · 5×2)',
  defaultDimensions: {
    width: m(
      RACK_WIDTH_X,
      'calculated',
      'Projected world X span of tilted 2-layer cross-rail rack & clamps'
    ),
    depth: m(
      RACK_DEPTH_Z,
      'calculated',
      'Layer 1 horizontal rail span tucked 14 cm inside 8.89 m panel array (8.61 m)'
    ),
    height: m(
      RACK_HEIGHT_Y,
      'calculated',
      'Projected world Y span of tilted 2-layer cross-rail rack & clamps'
    ),
  },

  build3D: ({ width, depth, height }) => {
    const rootGroup = new THREE.Group();

    const railMat = new THREE.MeshStandardMaterial({
      color: '#181a1f',
      roughness: 0.78,
      metalness: 0.08,
      name: 'black_anodized_mounting',
    });

    const clampMat = new THREE.MeshStandardMaterial({
      color: '#14161a',
      roughness: 0.72,
      metalness: 0.10,
      name: 'black_panel_clamps',
    });

    const railGeos: THREE.BufferGeometry[] = [];
    const clampGeos: THREE.BufferGeometry[] = [];

    const offX = -RACK_CENTER_WORLD_X;
    const offY = ROOF_EAVES_TOP_Y - RACK_MIN_WORLD_Y;
    const offZ = -RACK_CENTER_WORLD_Z;

    const addBox = (
      target: THREE.BufferGeometry[],
      sizeS: number,
      sizeH: number,
      sizeZ: number,
      centerS: number,
      centerH: number,
      centerZ: number
    ) => pushSlopedBox(target, sizeS, sizeH, sizeZ, centerS, centerH, centerZ, offX, offY, offZ);

    // 1. Layer 1 Horizontal Mounting Rails (4 rails along Z) & 32 Roof-Tile Hooks
    const rail1SOffsets = [
      S_ROW2_START + 0.25 * PANEL_HEIGHT_S, // 3.2495 m
      S_ROW2_START + 0.75 * PANEL_HEIGHT_S, // 3.8165 m
      S_ROW1_START + 0.25 * PANEL_HEIGHT_S, // 4.4035 m
      S_ROW1_START + 0.75 * PANEL_HEIGHT_S, // 4.9705 m
    ];
    const rail1LenZ = Z_RAIL1_MAX - Z_RAIL1_MIN;
    const rail1MidZ = (Z_RAIL1_MIN + Z_RAIL1_MAX) / 2;
    const rail1H = H_RAIL1_TOP - H_RAIL1_BOT;
    const rail1CenterH = (H_RAIL1_BOT + H_RAIL1_TOP) / 2;

    const hookCountPerRail = 8;
    const hookMarginZ = 0.22;

    for (const railS of rail1SOffsets) {
      addBox(railGeos, 0.032, rail1H, rail1LenZ, railS, rail1CenterH, rail1MidZ);

      for (let hi = 0; hi < hookCountPerRail; hi++) {
        const t = hi / (hookCountPerRail - 1);
        const hookZ = THREE.MathUtils.lerp(Z_RAIL1_MIN + hookMarginZ, Z_RAIL1_MAX - hookMarginZ, t);

        const baseH = 0.008;
        addBox(railGeos, 0.072, baseH, 0.032, railS + 0.014, H_HOOK_BASE_BOT + baseH / 2, hookZ);

        const neckH = H_RAIL1_TOP - 0.012;
        addBox(railGeos, 0.012, neckH, 0.032, railS - 0.018, neckH / 2, hookZ);

        addBox(railGeos, 0.028, 0.008, 0.032, railS - 0.004, H_RAIL1_BOT - 0.002, hookZ);
      }
    }

    // 2. Layer 2 Vertical Cross-Rails (10 rails up slope s) + Cross-Couplers + Mid/End-Clamps
    const rail2LenS = S_RAIL2_END - S_RAIL2_START;
    const rail2MidS = (S_RAIL2_START + S_RAIL2_END) / 2;
    const rail2H = H_RAIL2_TOP - H_RAIL2_BOT;
    const rail2CenterH = (H_RAIL2_BOT + H_RAIL2_TOP) / 2;
    const sMidGapCenter = (S_ROW2_END + S_ROW1_START) / 2; // 4.110 m

    for (let col = 0; col < PANEL_COLS; col++) {
      const colZ0 = Z_ARRAY_MIN + col * (PANEL_WIDTH_Z + PANEL_GAP);
      const rail2ZPositions = [
        colZ0 + 0.23 * PANEL_WIDTH_Z,
        colZ0 + 0.77 * PANEL_WIDTH_Z,
      ];

      for (const railZ of rail2ZPositions) {
        addBox(railGeos, rail2LenS, rail2H, 0.032, rail2MidS, rail2CenterH, railZ);

        for (const railS of rail1SOffsets) {
          addBox(railGeos, 0.044, 0.018, 0.044, railS, H_RAIL1_TOP + 0.001, railZ);
        }

        // Mid-clamp in 20 mm gap (0.5 mm clear of adjacent panel frames so zero Z-fighting)
        addBox(clampGeos, 0.017, 0.0325, 0.042, sMidGapCenter, 0.088 + 0.0325 / 2, railZ);
        addBox(
          clampGeos,
          0.034,
          0.0025,
          0.042,
          sMidGapCenter,
          H_PANEL_TOP + 0.00175,
          railZ
        );

        // Bottom end-clamp (hugs S_ROW2_START = 2.966 m with 0.5 mm clearance from panel walls)
        addBox(clampGeos, 0.023, 0.0035, 0.044, RACK_END_CLAMP_S_MIN + 0.0115, 0.08775, railZ);
        addBox(clampGeos, 0.0065, 0.0345, 0.044, RACK_END_CLAMP_S_MIN + 0.00325, 0.10325, railZ);
        addBox(clampGeos, 0.017, 0.0025, 0.044, RACK_END_CLAMP_S_MIN + 0.0085, H_PANEL_TOP + 0.00175, railZ);

        // Top end-clamp (mirrored cleanly at S_ROW1_END = 5.254 m)
        addBox(clampGeos, 0.023, 0.0035, 0.044, RACK_END_CLAMP_S_MAX - 0.0115, 0.08775, railZ);
        addBox(clampGeos, 0.0065, 0.0345, 0.044, RACK_END_CLAMP_S_MAX - 0.00325, 0.10325, railZ);
        addBox(clampGeos, 0.017, 0.0025, 0.044, RACK_END_CLAMP_S_MAX - 0.0085, H_PANEL_TOP + 0.00175, railZ);
      }
    }

    mergeAndCreateMesh(railGeos, railMat, rootGroup, 'solar_black_crossrails_and_hooks');
    mergeAndCreateMesh(clampGeos, clampMat, rootGroup, 'solar_black_clamps');

    if (
      Math.abs(width - RACK_WIDTH_X) > 1e-4 ||
      Math.abs(height - RACK_HEIGHT_Y) > 1e-4 ||
      Math.abs(depth - RACK_DEPTH_Z) > 1e-4
    ) {
      rootGroup.scale.set(width / RACK_WIDTH_X, height / RACK_HEIGHT_Y, depth / RACK_DEPTH_Z);
    }

    return rootGroup;
  },
};

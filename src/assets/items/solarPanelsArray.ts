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

// AIKO Neostar 3S+ 475 Wp Full Black panel dimensions in Landscape orientation
const PANEL_WIDTH_Z = 1.762;
const PANEL_HEIGHT_S = 1.134;
const PANEL_THICKNESS = 0.030;
const PANEL_GAP = 0.020;
const PANEL_COLS = 5;
const PANEL_ROWS = 2;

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

const S_RAIL2_START = S_ROW2_START + 0.010; // 2.976 m (tucked 10 mm inside outer frame edge)
const S_RAIL2_END = S_ROW1_END - 0.010; // 5.244 m

const toWorldX = (s: number, h: number) => s * COS_T - h * SIN_T;
const toWorldY = (s: number, h: number) => ROOF_EAVES_TOP_Y + s * SIN_T + h * COS_T;

// Exact world-space axis-aligned bounding box of the tilted 5×2 installation
const MIN_WORLD_X = toWorldX(S_ROW2_START, H_PANEL_TOP);
const MAX_WORLD_X = toWorldX(S_RAIL2_END, H_RAIL2_BOT);
const MIN_WORLD_Y = toWorldY(S_RAIL2_START, H_RAIL2_BOT);
const MAX_WORLD_Y = toWorldY(S_ROW1_END, H_PANEL_TOP);

const BBOX_WIDTH_X = MAX_WORLD_X - MIN_WORLD_X;
const BBOX_DEPTH_Z = Z_ARRAY_MAX - Z_ARRAY_MIN; // Exact 8.890 m
const BBOX_HEIGHT_Y = MAX_WORLD_Y - MIN_WORLD_Y;

const CENTER_WORLD_X = (MIN_WORLD_X + MAX_WORLD_X) / 2;
const CENTER_WORLD_Z = (Z_ARRAY_MIN + Z_ARRAY_MAX) / 2;

export const SOLAR_ARRAY_SPEC = {
  panelCount: PANEL_COLS * PANEL_ROWS,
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
  minWorldX: MIN_WORLD_X,
  maxWorldX: MAX_WORLD_X,
  minWorldY: MIN_WORLD_Y,
  maxWorldY: MAX_WORLD_Y,
  centerWorldX: CENTER_WORLD_X,
  centerWorldZ: CENTER_WORLD_Z,
  elevationOffsetFromRidgeY: MIN_WORLD_Y - ROOF_RIDGE_Y,
  bboxWidthX: BBOX_WIDTH_X,
  bboxDepthZ: BBOX_DEPTH_Z,
  bboxHeightY: BBOX_HEIGHT_Y,
} as const;

function pushBox(
  target: THREE.BufferGeometry[],
  sizeS: number,
  sizeH: number,
  sizeZ: number,
  centerS: number,
  centerH: number,
  centerZ: number
) {
  const geo = new THREE.BoxGeometry(sizeS, sizeH, sizeZ);
  geo.translate(centerS, centerH, centerZ);
  geo.rotateZ(SLOPE_ANGLE);
  geo.translate(-CENTER_WORLD_X, ROOF_EAVES_TOP_Y - MIN_WORLD_Y, -CENTER_WORLD_Z);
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
 * 10× AIKO Neostar 3S+ 475 Wp Full Black (Landscape 5×2, 4.75 kWp) Solar Array.
 *
 * Pre-pitched to the exact 57.41° main left roof slope of Bouwnummer 55, complete with:
 * - 10 deep obsidian-black All-Back-Contact (ABC) glass-glass panels (zero blue tint / zero silver busbars)
 * - Slim 30 mm matte black anodized aluminum perimeter frames (#14161a)
 * - 2-layer black anodized cross-rails (#181a1f) tucked neatly behind the 5×2 perimeter
 * - 32 black roof-tile hook brackets anchoring onto the anthracite roof tiles with zero gap
 * - Black mid-clamps in the 20 mm row gap & flush black end-clamps along top/bottom edges
 */
export const solarPanelsArrayPrefab: AssetPrefabDefinition = {
  prefabId: 'solar_panels_aiko_5x2',
  defaultLabel: 'Zonnepanelen · 10× AIKO Neostar 3S+ 475 Wp Full Black (4,75 kWp)',
  defaultDimensions: {
    width: m(
      BBOX_WIDTH_X,
      'calculated',
      'Projected world X span of 5×2 array on 57.41° left roof slope'
    ),
    depth: m(
      BBOX_DEPTH_Z,
      'user_supplied',
      '5 columns × 1.762 m + 4 × 0.020 m gaps = 8.890 m along roof Z'
    ),
    height: m(
      BBOX_HEIGHT_Y,
      'calculated',
      'Projected world Y span of 5×2 array on 57.41° left roof slope'
    ),
  },

  build3D: ({ width, depth, height, getMat }) => {
    const rootGroup = new THREE.Group();

    // Shared solar cell material (deep matte obsidian + subtle 6×18 ABC wafer DataTexture)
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

    const railMat = new THREE.MeshStandardMaterial({
      color: '#181a1f',
      roughness: 0.78,
      metalness: 0.08,
      name: 'black_anodized_mounting',
    });

    const backsheetMat = new THREE.MeshStandardMaterial({
      color: '#111317',
      roughness: 0.86,
      metalness: 0.02,
      name: 'aiko_black_backsheet',
    });

    const cellGeos: THREE.BufferGeometry[] = [];
    const frameGeos: THREE.BufferGeometry[] = [];
    const railGeos: THREE.BufferGeometry[] = [];
    const backsheetGeos: THREE.BufferGeometry[] = [];

    // -------------------------------------------------------------------------
    // 1. Layer 1 Horizontal Mounting Rails (4 rails along Z) & 32 Roof Hooks
    // -------------------------------------------------------------------------
    const rail1SOffsets = [
      S_ROW2_START + 0.25 * PANEL_HEIGHT_S, // 3.2495 m
      S_ROW2_START + 0.75 * PANEL_HEIGHT_S, // 3.8165 m
      S_ROW1_START + 0.25 * PANEL_HEIGHT_S, // 4.4035 m
      S_ROW1_START + 0.75 * PANEL_HEIGHT_S, // 4.9705 m
    ];
    const rail1ZStart = Z_ARRAY_MIN + 0.14; // Tucked 14 cm inside outer panel edges
    const rail1ZEnd = Z_ARRAY_MAX - 0.14;
    const rail1LenZ = rail1ZEnd - rail1ZStart;
    const rail1MidZ = (rail1ZStart + rail1ZEnd) / 2;
    const rail1H = H_RAIL1_TOP - H_RAIL1_BOT;
    const rail1CenterH = (H_RAIL1_BOT + H_RAIL1_TOP) / 2;
    const rail1WidthS = 0.032;

    const hookCountPerRail = 8;
    const hookMarginZ = 0.22;

    for (const railS of rail1SOffsets) {
      // Continuous horizontal rail along Z
      pushBox(railGeos, rail1WidthS, rail1H, rail1LenZ, railS, rail1CenterH, rail1MidZ);

      // 8 black roof-tile hook brackets along rafters anchoring cleanly to roof tiles (h = 0)
      for (let hi = 0; hi < hookCountPerRail; hi++) {
        const t = hi / (hookCountPerRail - 1);
        const hookZ = THREE.MathUtils.lerp(rail1ZStart + hookMarginZ, rail1ZEnd - hookMarginZ, t);

        // Tile-course base plate embedded 4 mm into tile seam -> zero floating gap
        const baseH = 0.008;
        pushBox(
          railGeos,
          0.072,
          baseH,
          0.032,
          railS + 0.014,
          H_HOOK_BASE_BOT + baseH / 2,
          hookZ
        );

        // Upright bracket neck rising from roof surface up to Layer 1 rail side
        const neckH = H_RAIL1_TOP - 0.012;
        pushBox(railGeos, 0.012, neckH, 0.032, railS - 0.018, neckH / 2, hookZ);

        // Top L-flange bolting underneath/against Layer 1 rail
        pushBox(railGeos, 0.028, 0.008, 0.032, railS - 0.004, H_RAIL1_BOT - 0.002, hookZ);
      }
    }

    // -------------------------------------------------------------------------
    // 2. Layer 2 Vertical Cross-Rails (10 rails up slope s) + Cross-Couplers + Clamps
    // -------------------------------------------------------------------------
    const rail2LenS = S_RAIL2_END - S_RAIL2_START;
    const rail2MidS = (S_RAIL2_START + S_RAIL2_END) / 2;
    const rail2H = H_RAIL2_TOP - H_RAIL2_BOT;
    const rail2CenterH = (H_RAIL2_BOT + H_RAIL2_TOP) / 2;
    const rail2WidthZ = 0.032;

    const sMidGapCenter = (S_ROW2_END + S_ROW1_START) / 2; // 4.110 m

    for (let col = 0; col < PANEL_COLS; col++) {
      const colZ0 = Z_ARRAY_MIN + col * (PANEL_WIDTH_Z + PANEL_GAP);
      const rail2ZPositions = [
        colZ0 + 0.23 * PANEL_WIDTH_Z,
        colZ0 + 0.77 * PANEL_WIDTH_Z,
      ];

      for (const railZ of rail2ZPositions) {
        // Continuous up-slope cross-rail
        pushBox(railGeos, rail2LenS, rail2H, rail2WidthZ, rail2MidS, rail2CenterH, railZ);

        // Cross-couplers (kruisverbinders) at each Layer 1 × Layer 2 intersection
        for (const railS of rail1SOffsets) {
          pushBox(railGeos, 0.044, 0.018, 0.044, railS, H_RAIL1_TOP + 0.001, railZ);
        }

        // Subtle black mid-clamp in the 20 mm gap between Row 2 and Row 1
        pushBox(
          frameGeos,
          0.018,
          PANEL_THICKNESS,
          0.042,
          sMidGapCenter,
          H_PANEL_BOT + PANEL_THICKNESS / 2,
          railZ
        );
        // Low-profile top clamping T-bar bridging slightly over adjacent panel edges
        pushBox(frameGeos, 0.034, 0.0025, 0.042, sMidGapCenter, H_PANEL_TOP + 0.00125, railZ);

        // Sleek flush black end-clamps at bottom edge of Row 2 and top edge of Row 1
        pushBox(
          frameGeos,
          0.024,
          0.034,
          0.044,
          S_ROW2_START + 0.012,
          H_PANEL_BOT + 0.013,
          railZ
        );
        pushBox(
          frameGeos,
          0.024,
          0.034,
          0.044,
          S_ROW1_END - 0.012,
          H_PANEL_BOT + 0.013,
          railZ
        );
      }
    }

    // -------------------------------------------------------------------------
    // 3. 10× AIKO Neostar 3S+ 475 Wp Full Black Panels (5×2 Landscape Grid)
    // -------------------------------------------------------------------------
    const frameRim = 0.022;
    const innerS = PANEL_HEIGHT_S - frameRim * 2;
    const innerZ = PANEL_WIDTH_Z - frameRim * 2;
    const cellSlabH = 0.0065;
    const cellTopH = H_PANEL_TOP - 0.0015; // Crisp 1.5 mm shadow reveal inside black frame lip
    const cellCenterH = cellTopH - cellSlabH / 2;
    const backsheetH = 0.014;
    const backsheetCenterH = cellTopH - cellSlabH - backsheetH / 2;

    const rowStartsS = [S_ROW2_START, S_ROW1_START];

    for (let row = 0; row < PANEL_ROWS; row++) {
      const s0 = rowStartsS[row];
      const s1 = s0 + PANEL_HEIGHT_S;
      const sMid = (s0 + s1) / 2;

      for (let col = 0; col < PANEL_COLS; col++) {
        const z0 = Z_ARRAY_MIN + col * (PANEL_WIDTH_Z + PANEL_GAP);
        const z1 = z0 + PANEL_WIDTH_Z;
        const zMid = (z0 + z1) / 2;
        const frameCenterH = H_PANEL_BOT + PANEL_THICKNESS / 2;

        // Four perimeter matte-black anodized aluminum frame rails (30 mm thick)
        pushBox(frameGeos, frameRim, PANEL_THICKNESS, PANEL_WIDTH_Z, s0 + frameRim / 2, frameCenterH, zMid);
        pushBox(frameGeos, frameRim, PANEL_THICKNESS, PANEL_WIDTH_Z, s1 - frameRim / 2, frameCenterH, zMid);
        pushBox(frameGeos, innerS, PANEL_THICKNESS, frameRim, sMid, frameCenterH, z0 + frameRim / 2);
        pushBox(frameGeos, innerS, PANEL_THICKNESS, frameRim, sMid, frameCenterH, z1 - frameRim / 2);

        // Pure deep-black All-Back-Contact cell laminate (UVs mapped cleanly [0..1] per panel)
        pushBox(cellGeos, innerS, cellSlabH, innerZ, sMid, cellCenterH, zMid);

        // Black rear backsheet / glass backing & central junction box pod
        pushBox(backsheetGeos, innerS, backsheetH, innerZ, sMid, backsheetCenterH, zMid);
        pushBox(
          backsheetGeos,
          0.095,
          0.016,
          0.110,
          sMid + 0.14,
          cellTopH - cellSlabH - backsheetH - 0.008,
          zMid
        );
      }
    }

    // Merge into 4 clean meshes for minimal draw calls (all vertices already world-slope aligned)
    mergeAndCreateMesh(cellGeos, cellMat, rootGroup, 'solar_aiko_abc_cells');
    mergeAndCreateMesh(frameGeos, frameMat, rootGroup, 'solar_black_frames_and_clamps');
    mergeAndCreateMesh(railGeos, railMat, rootGroup, 'solar_black_crossrails_and_hooks');
    mergeAndCreateMesh(backsheetGeos, backsheetMat, rootGroup, 'solar_black_backsheets');

    if (
      Math.abs(width - BBOX_WIDTH_X) > 1e-4 ||
      Math.abs(height - BBOX_HEIGHT_Y) > 1e-4 ||
      Math.abs(depth - BBOX_DEPTH_Z) > 1e-4
    ) {
      rootGroup.scale.set(width / BBOX_WIDTH_X, height / BBOX_HEIGHT_Y, depth / BBOX_DEPTH_Z);
    }

    return rootGroup;
  },
};

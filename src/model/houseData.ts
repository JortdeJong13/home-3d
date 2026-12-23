import { m, cm, Dimension, ProvenanceType } from './units';
import { MaterialId } from './materials';
import { OpeningPrefabId, OpeningBrickTrimStyle } from '../geometry/componentCatalog';

export type { ProvenanceType };

/**
 * SOURCE OF TRUTH: Bouwnummer 55 — Wonen aan de Hulk, Scharwoude
 * Type D, Es | Twee-onder-één-kapwoning (with Meerwerk B11a 2.40m extension, B13 garden doors)
 *
 * Coordinate System (Canonical Metres):
 * - X axis (West -> East / Left -> Right when viewed from the front street):
 *     X =  0.00 m  : Left outer face of the main house exterior wall (Linkerzijgevel)
 *     X = +0.40 m  : Left inner face of main house (40 cm outer wall)
 *     X = +5.57 m  : Right inner face of main house (0.40 + 5.17 m interior width)
 *     X = +5.87 m  : Right outer face of shared party wall with neighbour (30 cm thick)
 *     X = -3.19 m  : Left inner face of attached Berging (3.19 m interior width)
 *     X = -3.27 m  : Left outer face of attached Berging (8 cm outer wall; total building width = 3.27 + 5.87 = 9.14 m!)
 *     X = -4.28 m  : Rear-Left Plot Corner at Z = -20.63 m (1015 cm rear plot width from X = +5.87 m)
 *     X = -5.00 m  : Front-Left Plot Corner at Z = +5.00 m (1087 cm front plot width from X = +5.87 m)
 *
 * - Y axis (Vertical elevation above Peil = 0.00 m):
 *     Y =  0.00 m  : Ground floor finished floor level (Begane Grond peil)
 *     Y = +2.60 m  : Ground floor ceiling level (260 cm height)
 *     Y = +2.85 m  : First floor finished floor level (1e Verdieping, 2.60 m + 0.25 m slab) & Berging/Extension roof top
 *     Y = +5.45 m  : First floor ceiling level (260 cm height)
 *     Y = +5.70 m  : Second floor finished floor level (2e Verdieping / Zolder, 2.85 + 2.60 + 0.25 m slab)
 *     Y = +6.13 m  : Eaves / gutter height (Goothoogte)
 *     Y = +10.90 m : Roof ridge height (Nokhoogte, 5.20 m above Zolder floor)
 *
 * - Z axis (North/Rear -> South/Front):
 *     Z = +5.00 m  : Front Plot Boundary (500 cm front garden in front of Z = 0.00 m house facade)
 *     Z =  0.00 m  : Front exterior face of main house (Voorgevel)
 *     Z = -0.40 m  : Front interior face of main house (40 cm outer wall)
 *     Z = -3.84 m  : Front face of 12 cm stair-front wall (-0.40 - 3.44 m front room depth)
 *     Z = -3.96 m  : Rear face of 12 cm stair-front wall (-3.84 - 0.12 m)
 *     Z = -10.06 m : Rear interior face of Base House (-0.40 - 9.66 m interior length = -10.06 m!)
 *     Z = -10.46 m : Rear exterior face of 1st & 2nd floor (-10.06 - 0.40 m outer wall = -10.46 m)
 *     Z = -12.46 m : Rear interior face of extended ground floor (-0.40 - 12.06 m = -12.46 m; 966 + 240 = 1206 cm!)
 *     Z = -12.86 m : Rear exterior face of extended ground floor (-12.46 - 0.40 m outer wall = -12.86 m)
 *     Z = -13.72 m : Rear exterior face of Berging (protrudes 0.86 m behind extended house; 6.27 m total length)
 *     Z = -20.63 m : Rear Plot Boundary (777 cm back garden behind Z = -12.86 m extended house; total right boundary = 25.63 m)
 */

export const HOUSE_DIMENSIONS = {
  // 1. Core Wall Thicknesses & Building Widths (X)
  mainInteriorWidth: m(5.17, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Ground/1st Floor (5,17 m)'),
  exteriorWallThickness: cm(40, 'user_supplied', 'User specification: Outer wall of the house is 40 cm thick'),
  partyWallThickness: cm(30, 'user_supplied', 'User specification: Shared wall with the neighbours is 30 cm thick'),
  stairFrontWallThickness: cm(12, 'user_supplied', 'User specification: Load-bearing wall in front of staircase is 12 cm thick (Ground & 1st floor)'),
  interiorWallThickness: cm(7, 'verified_drawing', 'Verified across Ground & 1st Floor on VK-06: Standard inner walls are 7 cm thick'),
  atticWallThickness: cm(12.5, 'user_supplied', 'User specification: Inner walls around the attic stair hall (Overloop) are 12.5 cm thick'),
  bergingFrontWallThickness: cm(20, 'user_supplied', 'User specification: Wall with the garage door is 20 cm thick'),
  bergingOtherWallThickness: cm(8, 'user_supplied', 'User specification: Other berging walls are 8 cm thick'),
  bergingRearInteriorWidth: m(3.44, 'verified_drawing', 'VK-06 berging achterin, tussen binnenvlakken'),
  bergingExteriorWidth: m(3.60, 'calculated', '3.44 m + 2 × 8 cm achterin'),
  bergingInteriorWidth: m(3.19, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Ground Floor (3.19 m)'),
  totalBuildingWidth: m(9.14, 'calculated', 'Exact chain: 0.08m (berging left) + 3.19m (berging) + 0.40m (left outer) + 5.17m (house) + 0.30m (shared wall) = 9.14 m'),

  // 2. Ground Floor Dimensions (Begane Grond — 7 cm standard inner walls, 12 cm stair-front wall)
  // Exact front-to-back interior chain: 344 + 12 + 242 + 7 + 92 + 7 + 262 (base) + 240 (extension) = 1206 cm (12.06 m)!
  groundBaseInteriorLength: m(9.66, 'calculated', 'Exact chain: 344 + 12 + 242 + 7 + 92 + 7 + 262 = 966 cm (matches 1st & 2nd floor 966 cm!)'),
  groundInteriorLengthExtended: m(12.06, 'calculated', 'Exact chain: 966 cm base + 240 cm (B11a extension) = 1206 cm (12.06 m)'),
  groundExteriorLengthExtended: m(12.86, 'calculated', '0.40m (front wall) + 12.06m (interior) + 0.40m (rear wall) = 12.86 m'),
  groundExteriorLengthWithBerging: m(13.72, 'calculated', '12.86m (extended house) + 0.86m (berging protrusion) = 13.72 m'),
  rearExtensionDepth: m(2.40, 'verified_drawing', 'Tekening woonwensen 55.1 Option B11a (Uitbreiding 2,4m)'),
  frontLivingDepth: m(3.44, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Ground Floor front living zone (3.44 m)'),
  hallTotalBlockDepth: m(3.60, 'calculated', 'Exact chain: 0.12m (stair wall) + 2.42m (hal) + 0.07m (wall) + 0.92m (toilet) + 0.07m (wall) = 3.60 m'),
  hallInteriorDepth: m(2.42, 'verified_drawing', 'Verkooptekening VK-06 Hal interior depth (2,42 m)'),
  hallInteriorWidth: m(2.54, 'verified_drawing', 'Verkooptekening VK-06 Hal interior width (2,54 m; 254 + 7 + 256 = 517 cm!)'),
  hallBlockWidth: m(2.61, 'calculated', 'Exact chain: 2.54m (hal inner width) + 0.07m (right hall wall) = 2.61 m'),
  livingPassageWidth: m(2.56, 'verified_drawing', 'Verkooptekening VK-06 living room width alongside hall (2,56 m; 254 + 7 + 256 = 517 cm!)'),
  stairWidth: m(2.54, 'verified_drawing', 'Matches Hal interior width 2.54 m on VK-06'),
  stairDepth: cm(95, 'verified_drawing', 'Verkooptekening VK-06 ground floor quarter-turn stair run depth (95 cm)'),
  toiletInteriorWidth: m(1.50, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Ground Floor toilet width (1.50 m)'),
  toiletInteriorDepth: cm(92, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Ground Floor toilet depth (0.92 m)'),
  hallNicheLeftWidth: cm(97, 'calculated', 'Exact chain: 254 cm (Hal width) - 150 cm (Toilet) - 7 cm (wall) = 97 cm'),
  hallNicheLeftDepth: cm(99, 'calculated', 'Exact chain: 7 cm (toilet front wall) + 92 cm (toilet depth) = 99 cm'),
  kitchenBaseDepth: m(2.62, 'verified_drawing', 'Verkooptekening VK-06 base kitchen depth before extension (2,62 m)'),
  kitchenDiningDepthExtended: m(5.02, 'calculated', 'Exact chain: 2.62 m (VK-06 base kitchen) + 2.40 m (B11a extension) = 5.02 m (502 cm)'),
  kitchenTallCabinetNicheWidth: m(1.60, 'verified_drawing', 'Tekening woonwensen 55.1 ID55.1 kitchen cabinet wall (1600 mm)'),
  bathroomWindowCenterX: m(1.48, 'assumed', 'VK-06 schaalmeting achtergevel en plattegrond, ca. 108 cm vanaf de binnenzijde'),
  bergingInteriorLength: m(5.99, 'verified_drawing', 'VK-06 berging, tussen binnenvlakken'),
  bergingExteriorLength: m(6.27, 'calculated', '20 cm + 5.99 m + 8 cm'),
  bergingOverlapWithHouse: m(5.41, 'calculated', '6.27 m Berging length - 0.86 m rear protrusion = 5.41 m overlap along house'),
  bergingRearProtrusion: cm(86, 'user_supplied', 'HomeByMe Ground Floor Berging protrusion past extended rear wall (0.86 m)'),

  // 3. First Floor Dimensions (1e Verdieping — 7 cm standard inner walls, 12 cm stair-front wall)
  // Exact front-to-back interior chain: 344 + 12 + 227 + 7 + 376 = 966 cm (9.66 m)!
  upperFloorInteriorLength: m(9.66, 'verified_drawing', 'Verkooptekening VK-06 1st/2nd floor interior length (344 + 12 + 227 + 7 + 376 = 966 cm!)'),
  upperFloorExteriorLength: m(10.46, 'calculated', 'Exact chain: 0.40m (front wall) + 9.66m (interior) + 0.40m (rear wall) = 10.46 m'),
  bedroom2FrontDepth: m(3.44, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor front master bedroom depth (3.44 m)'),
  bedroom2FrontWidth: m(5.17, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor front master bedroom width (5.17 m)'),
  overloop1stDepth: m(2.27, 'verified_drawing', 'Verkooptekening VK-06 & User specification: 1st Floor Overloop & Kast depth is 227 cm (2.27 m)'),
  overloop1stWidth: m(3.60, 'verified_drawing', 'Verkooptekening VK-06 & User specification: 1st Floor Overloop width is 360 cm (3.60 m; 360 + 7 + 150 = 517 cm)'),
  walkInClosetWidth: m(1.50, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor Kast width (1.50 m)'),
  walkInClosetDepth: m(2.32, 'verified_drawing', 'Optietekening VK-24 & Tekening 55.2 (Optie B33): Inloopkast depth is 232 cm (227 cm + 5 cm wall thickness step; 344 + 7 + 232 + 7 + 376 = 966 cm)'),
  bathroomWidth: m(2.01, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor Badkamer width (2.01 m)'),
  bathroomDepth: m(3.76, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor Badkamer depth (3.76 m)'),
  bathroomShaftDepth: cm(91, 'user_supplied', 'HomeByMe 1st Floor Badkamer pipe chase / toilet back wall depth (0.91 m)'),
  bathroomWidthAtToilet: m(1.71, 'calculated', 'Exact chain: 2.01 m (Badkamer) - 0.23 m (cavity) - 0.07 m (wall) = 1.71 m'),
  bedroom1RearWidth: m(3.09, 'verified_drawing', 'Verkooptekening VK-06 & User specification: Kantoor / Slaapkamer 1 width is 309 cm (201 + 7 + 309 = 517 cm)'),
  bedroom1RearDepth: m(3.76, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe 1st Floor Kantoor / Slaapkamer 1 depth (3.76 m)'),

  // 4. Second Floor Dimensions (2e Verdieping / Zolder)
  // Exact front-to-back interior chain: 346 + 12.5 + 225 + 12.5 + 370 = 966 cm (9.66 m)!
  zolderFrontZoneDepth: m(3.46, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Zolder front zone depth (3.46 m)'),
  zolderOverloopDepth: m(2.25, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Zolder Overloop depth (2.25 m)'),
  zolderRearZoneDepth: m(3.70, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Zolder rear zone depth (3.70 m; 3.46 + 0.125 + 2.25 + 0.125 + 3.70 = 9.66 m!)'),
  zolderOverloopWidth150: m(1.78, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Zolder Overloop inner width from 1.50m line (1.78 m)'),
  zolderRightClearWidth: m(2.53, 'verified_drawing', 'Verkooptekening VK-06 Zolder width right of Overloop (2.53 m)'),
  zolderWidthBetween150Lines: m(3.64, 'verified_drawing', 'Verkooptekening VK-06 & HomeByMe Zolder width between 1.50m roof lines (3.64 m)'),
  zolderWidthFromLeft150ToParty: m(4.43, 'verified_drawing', 'Verkooptekening VK-06 Zolder width from left 1.50m knieschot to shared party wall (4.43 m)'),
  zolderPartyWall150Length: m(6.51, 'verified_drawing', 'Verkooptekening VK-06 Zolder length along party wall between neighbour roof slopes (6.51 m)'),
  zolderCornerKnieschotDepth: m(1.575, 'calculated', 'Exact chain: (9.66 m interior length - 6.51 m party wall span) / 2 = 1.575 m corner knieschot depth'),

  // 5. Vertical Heights (Y) — 260 cm Level Ceiling Height per User Specification
  groundFloorCeilingHeight: m(2.60, 'user_supplied', 'User specification: Level ceiling height is 260 cm (2.60 m)'),
  floorSlabThickness: cm(25, 'verified_drawing', 'Verkooptekening VK-06 Doorsnede AA structural floor slab + screed (25 cm)'),
  firstFloorElevation: m(2.85, 'calculated', 'Ground ceiling 2.60 m + 0.25 m slab = +2.85 m'),
  firstFloorCeilingHeight: m(2.60, 'user_supplied', 'User specification: Level ceiling height is 260 cm (2.60 m)'),
  secondFloorElevation: m(5.70, 'calculated', '1st floor +2.85 m + 2.60 m ceiling + 0.25 m slab = +5.70 m'),
  bergingRoofHeight: m(2.85, 'calculated', 'Berging & Extension flat roof flush with 1st floor slab (+2.85 m)'),
  eavesGutterHeight: m(6.13, 'verified_drawing', 'Verkooptekening VK-06 Doorsnede AA eaves height (+6.13 m above peil)'),
  roofRidgeHeight: m(10.90, 'verified_drawing', 'Verkooptekening VK-06 Doorsnede AA ridge height (+10.90 m above peil; 5.20 m above Zolder)'),
  zolderKneeWallHeight: m(1.50, 'verified_drawing', 'Verkooptekening VK-06 & 55.3 explicit line H = 1.500 mm + vloer'),
  zolderMidSlopeHeight: m(2.60, 'verified_drawing', 'Verkooptekening VK-06 & 55.3 explicit line H = 2.600 mm + vloer'),

  // 6. Plot, Garden & Context Surroundings (Trapezoidal Plot — User Supplied)
  plotRearWidth: cm(1015, 'user_supplied', 'User plot plan: Back garden width at top is 1015 cm (10.15 m)'),
  plotFrontWidth: cm(1087, 'user_supplied', 'User plot plan: Front garden width at bottom is 1087 cm (10.87 m)'),
  rearGardenDepth: cm(777, 'user_supplied', 'User plot plan: Back garden depth behind extended house is 777 cm (7.77 m)'),
  frontGardenDepth: cm(500, 'user_supplied', 'User plot plan: Front garden depth in front of house is 500 cm (5.00 m)'),
  plotRightBoundaryLength: m(25.63, 'calculated', 'Exact chain: 5.00 m (front garden) + 12.86 m (extended house) + 7.77 m (back garden) = 25.63 m'),
  beechHedgeHeight: m(1.50, 'user_supplied', 'Garden layout.png "Beech hedge · 1.5 m"'),
  sideAccessPathWidth: cm(96, 'user_supplied', 'Garden layout.png "Access around berging" & Garden gate width'),
  surroundingContextMargin: m(1.85, 'assumed', 'Project requirement: 1–2 m surrounding environment margin on all sides with soft fade'),
  neighbourFrontStepBack: cm(22, 'verified_drawing', 'Verkooptekening VK-06 bnr. 56 front/rear facade recession (3.44 m - 3.22 m = 22 cm)'),
  neighbourRearExtensionDepth: m(3.60, 'user_supplied', 'Bnr. 56: optie B11b, achtergevel begane grond 3,60 m naar achter'),
} as const;

const neighbourWallThickness = HOUSE_DIMENSIONS.exteriorWallThickness.metres;
const neighbourBaseRearZ = -10.24;
const neighbourExtendedRearZ = neighbourBaseRearZ - HOUSE_DIMENSIONS.neighbourRearExtensionDepth.metres;
const neighbourMaxX = 5.87 + HOUSE_DIMENSIONS.mainInteriorWidth.metres + neighbourWallThickness;
const neighbourBergingRearZ = -HOUSE_DIMENSIONS.groundExteriorLengthWithBerging.metres;

export const NEIGHBOUR_CONTEXT = {
  minX: 5.87,
  maxX: neighbourMaxX,
  partyWallGardenX: 5.87 - HOUSE_DIMENSIONS.partyWallThickness.metres,
  frontZ: -HOUSE_DIMENSIONS.neighbourFrontStepBack.metres,
  baseRearZ: neighbourBaseRearZ,
  extendedRearZ: neighbourExtendedRearZ,
  extendedRearInnerZ: neighbourExtendedRearZ + neighbourWallThickness,
  bergingMaxX: neighbourMaxX + HOUSE_DIMENSIONS.bergingInteriorWidth.metres + HOUSE_DIMENSIONS.bergingOtherWallThickness.metres,
  bergingFrontZ: neighbourBergingRearZ + HOUSE_DIMENSIONS.bergingExteriorLength.metres,
  bergingRearZ: neighbourBergingRearZ,
} as const;

export type FloorLayerId = 'plot' | 'ground' | 'first' | 'second' | 'roof';

/**
 * Wall opening placement referencing a canonical prefab from `componentCatalog.ts`.
 * Optional overrides allow customizing sillHeight or width only when needed.
 */
export interface WallOpeningPlacement {
  id: string;
  prefabId: OpeningPrefabId;
  label?: string;
  /** Offset along the wall from the wall's start point (in metres, measured to opening center) */
  offsetAlongWall: number;
  widthOverride?: number;
  heightOverride?: number;
  sillHeightOverride?: number;
  /** Whether to add an exterior ceramic sill (defaults to true for raised windows). */
  hasExteriorSill?: boolean;
  /** Which jamb carries the hinge along the wall's start -> end axis (default: 'start') */
  hingeSide?: 'start' | 'end';
  /** Which local normal side the door swings toward when opened (default: '+z', or '-z' for inward exterior doors) */
  swingSide?: '+z' | '-z';
  /** Optional override for exterior brick trim (e.g. 'top_rollaag' on rear facade instead of full 4-sided surround) */
  brickTrimOverride?: OpeningBrickTrimStyle;
}

export interface WallSpec {
  id: string;
  label: string;
  floor: FloorLayerId;
  /** Start point (x, z) in metres along wall centerline */
  start: [number, number];
  /** End point (x, z) in metres along wall centerline */
  end: [number, number];
  thickness: number;
  baseY: number;
  height: number;
  /** Optional gable peak [offsetAlongWall, peakHeightAboveBase] for triangular/trapezoidal gable walls */
  gablePeak?: {
    offsetAlongWall: number;
    peakHeight: number;
  };
  /** Optional roof slope clip at top of interior attic walls */
  clipToRoof?: boolean;
  exteriorMaterial: MaterialId;
  interiorMaterial: MaterialId;
  /** Optional trim (in metres) at wall start/end for the interior plaster lining to avoid overlapping perpendicular walls */
  interiorStartTrim?: number;
  interiorEndTrim?: number;
  isExterior?: boolean;
  isNeighbour?: boolean;
  openings?: WallOpeningPlacement[];
  provenance: ProvenanceType;
  source: string;
}

export interface RoomFloorSpec {
  id: string;
  label: string;
  floor: FloorLayerId;
  /** Axis-aligned bounding box [minX, minZ, maxX, maxZ] in metres */
  bounds: [number, number, number, number];
  /** Optional exact 2D footprint polygon [[x, z], ...] in metres for seamless non-rectangular rooms */
  polygon?: Array<[number, number]>;
  elevationY: number;
  thickness: number;
  topMaterial: MaterialId;
  edgeMaterial: MaterialId;
  isNeighbour?: boolean;
  areaSqm: number;
  dimensionsLabel: string;
  provenance: ProvenanceType;
  source: string;
}

export const ATTIC_GABLE = { eaves: 0.42, peak: 5.08, rightRun: 2.885 } as const;

/**
 * Complete Architectural Wall Definitions for Bouwnummer 55 (+ Attached Neighbour 56 Context)
 *
 * Exact Mathematical Alignment Across All 3 Floors:
 * - Outer walls of main house: 40 cm (0.40 m)
 * - Shared neighbour wall: 30 cm (0.30 m)
 * - Front Berging wall with garage door: 20 cm (0.20 m)
 * - Other Berging walls: 8 cm (0.08 m)
 * - Stair-front load-bearing wall (Ground & 1st floor): 12 cm (0.12 m)
 * - Standard inner walls (Ground & 1st floor): 7 cm (0.07 m)
 *     • Ground Floor Depth: 344 + 12 + 242 + 7 + 92 + 7 + 262 = 966 cm (+ 240 cm extension = 1206 cm!)
 *     • Ground Floor Width: 254 (Hal) + 7 (wall) + 256 (Woonkamer) = 517 cm!
 *     • 1st Floor Depth   : 344 + 12 + 227 + 7 + 376 = 966 cm!
 *     • 1st Floor Widths  : 360 + 7 + 150 = 517 cm (Middle), 201 + 7 + 309 = 517 cm (Rear)!
 * - Attic stair-hall (Overloop) inner walls: 12.5 cm (0.125 m)
 *     • Attic Depth       : 346 + 12.5 + 225 + 12.5 + 370 = 966 cm!
 */
export function getHouseWalls(): WallSpec[] {
  const H0 = HOUSE_DIMENSIONS.groundFloorCeilingHeight.metres; // 2.60 m
  const Y1 = HOUSE_DIMENSIONS.firstFloorElevation.metres;      // 2.85 m
  const H1 = HOUSE_DIMENSIONS.firstFloorCeilingHeight.metres;  // 2.60 m
  const Y2 = HOUSE_DIMENSIONS.secondFloorElevation.metres;     // 5.70 m
  const H_GABLE = HOUSE_DIMENSIONS.roofRidgeHeight.metres - Y2; // 5.20 m

  const nb = NEIGHBOUR_CONTEXT;
  const nbFrontCenterZ = nb.frontZ - neighbourWallThickness / 2;
  const nbRearCenterZ = nb.baseRearZ + neighbourWallThickness / 2;

  const walls: WallSpec[] = [
    // =========================================================================
    // GROUND FLOOR (BEGANE GROND) — BaseY = 0.00 m, Ceiling Height = 2.60 m
    // Z-chain (966 cm base + 240 cm extension = 1206 cm interior, 1286 cm exterior):
    //   0.00..-0.40   : Front exterior wall (40 cm)
    //  -0.40..-3.84   : Woonkamer voorzijde (344 cm)
    //  -3.84..-3.96   : Trapwand (12 cm)
    //  -3.96..-6.38   : Hal (242 cm)
    //  -6.38..-6.45   : Voorwand toilet (7 cm)
    //  -6.45..-7.37   : Toilet (92 cm)
    //  -7.37..-7.44   : Achterwand toilet (7 cm)
    //  -7.44..-12.46  : Eetkamer / Keuken (262 + 240 = 502 cm) -> Total interior = 1206 cm!
    // -12.46..-12.86  : Rear exterior wall (40 cm)
    // =========================================================================

    // 1. Front Exterior Wall (Voorgevel, thickness = 0.40 m, Z: 0.00..-0.40 m, centerline Z = -0.20 m, X: 0.00 -> 5.87 m)
    {
      id: 'gf_wall_front',
      label: 'Voorgevel (Begane Grond — 40 cm dik)',
      floor: 'ground',
      start: [0.00, -0.20],
      end: [5.87, -0.20],
      thickness: 0.40,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.40,
      interiorEndTrim: 0.30,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 (5.17 m interior)',
      openings: [
        {
          id: 'gf_win_front_living',
          prefabId: 'window_living_front',
          offsetAlongWall: 2.61, // Left edge at X = 0.40 + 0.91 = 1.31 m -> center = 1.31 + 1.30 = 2.61 m (91 cm from inside left wall)
        },
      ],
    },

    // 2. Left Exterior Wall (Linkerzijgevel, thickness = 0.40 m, X: 0.00..+0.40 m, centerline X = +0.20 m, Z: -12.46 -> -0.40 m)
    // Oriented counter-clockwise (Rear -> Front) so local +Z is OUTSIDE (X = 0.00 m) and local -Z is INSIDE (X = +0.40 m)!
    {
      id: 'gf_wall_left',
      label: 'Linkerzijgevel (Begane Grond — 40 cm dik)',
      floor: 'ground',
      start: [0.20, -12.46],
      end: [0.20, -0.40],
      thickness: 0.40,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + 12.06 m interior depth',
      openings: [
        {
          id: 'gf_door_entrance',
          prefabId: 'door_entrance_front',
          offsetAlongWall: 6.58, // Z = -12.46 + 6.58 = -5.88 m; front edge at -5.39 m = 143 cm inside Hal from 12 cm wall (-3.96 m)
          hingeSide: 'end', // VK-06: hinged on front/south (stair) jamb, swinging inward (-z) into Hal
          swingSide: '-z',
        },
        {
          id: 'gf_win_side_living',
          prefabId: 'window_living_side',
          offsetAlongWall: 10.50, // Z = -12.46 + 10.50 = -1.96 m; front edge at -1.26 m = 86 cm from inside front wall (-0.40 m)
        },
      ],
    },

    // 3. Rear Exterior Wall (Achtergevel Uitbouw B11a, thickness = 0.40 m, Z: -12.46..-12.86 m, centerline Z = -12.66 m, X: 0.00 -> 5.87 m)
    {
      id: 'gf_wall_rear',
      label: 'Achtergevel Uitbouw B11a (Begane Grond — 40 cm dik)',
      floor: 'ground',
      start: [5.87, -12.66],
      end: [0.00, -12.66],
      thickness: 0.40,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.30,
      interiorEndTrim: 0.40,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + Tekening 55.1 (B11a + B13)',
      openings: [
        {
          id: 'gf_door_rear_garden',
          prefabId: 'door_garden_double_b13',
          offsetAlongWall: 2.93,
        },
      ],
    },

    // 4. Shared Party Wall with Neighbour bnr. 56 (thickness = 0.30 m, X: 5.57..5.87 m, centerline X = 5.72 m)
    // Both extensions share this wall up to the inside of the rear façade of bnr. 55.
    {
      id: 'gf_wall_party',
      label: 'Woningscheidende Wand met Buren (Begane Grond — 30 cm dik)',
      floor: 'ground',
      start: [5.72, -12.46],
      end: [5.72, -0.40],
      thickness: 0.30,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      isExterior: false,
      provenance: 'user_supplied',
      source: 'User specification: Shared wall with the neighbours is 30 cm thick',
    },

    // 5. Interior Ground Floor Walls (7 cm standard, 12 cm stair-front wall):
    // 5a. Exception: Wall behind the staircase (facing front living room) = 12 cm thick!
    // Z: -3.84 to -3.96 m (centerline Z = -3.90 m), X: 0.40 to 3.01 m (width = 2.61 m = 254 cm Hal + 7 cm wall)
    {
      id: 'gf_int_hall_front',
      label: 'Dragende Trapwand naar Woonkamer (2.61 m breed — 12 cm dik)',
      floor: 'ground',
      start: [0.40, -3.90],
      end: [3.01, -3.90],
      thickness: 0.12,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Wall behind the staircase (facing front) is 12 cm thick',
    },
    // 5b. Right wall of Hall/Toilet separating Hal (254 cm) from Woonkamer (256 cm) = 7 cm thick!
    // X: 2.94 to 3.01 m (centerline X = 2.975 m), Z: -3.84 to -7.44 m (total span = 3.60 m: 12 + 242 + 7 + 92 + 7 = 360 cm)
    {
      id: 'gf_int_hall_right',
      label: 'Tussenwand Hal & Toilet / Woonkamer (3.60 m — 7 cm dik)',
      floor: 'ground',
      start: [2.975, -3.84],
      end: [2.975, -7.44],
      thickness: 0.07,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'VK-06 & User specification: 254 cm (Hal) + 7 cm (wall) + 256 cm (Woonkamer) = 517 cm',
      openings: [
        {
          id: 'gf_door_hall_to_living',
          prefabId: 'door_inner_living_glass_b72',
          offsetAlongWall: 1.98,
        },
      ],
    },
    // 5c. Rear wall of Toilet/Hall backing the Kitchen tall cabinets = 7 cm thick!
    // Z: -7.37 to -7.44 m (centerline Z = -7.405 m), X: 0.40 to 3.01 m (width = 2.61 m)
    {
      id: 'gf_int_toilet_rear',
      label: 'Achterwand Toilet / Keukennis (2.61 m — 7 cm dik)',
      floor: 'ground',
      start: [0.40, -7.405],
      end: [3.01, -7.405],
      thickness: 0.07,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'VK-06 & User specification (7 cm inner wall): 344 + 12 + 242 + 7 + 92 + 7 + 262 = 966 cm',
    },
    // 5c-bis. Built-in Kitchen Cabinet Niche ("Nis" / Koof) framing the centered 240 × 60 × 224 cm kastenwand
    // Centered on the 2.61 m wall (X: 0.40..3.01 m -> center X = 1.705 m, cabinet X: 0.505..2.905 m, Z: -7.444..-8.044 m).
    // 4 mm architectural shadow-gap clearance prevents any depth-buffer bleed or clipping into the cabinets.
    {
      id: 'gf_int_kitchen_nis_left',
      label: 'Keukennis Zijwand Links (10.1 × 60.4 cm)',
      floor: 'ground',
      start: [0.4505, -7.44],
      end: [0.4505, -8.044],
      thickness: 0.101,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Built-in kitchen nis flanking centered 240 cm kastenwand on 261 cm wall',
    },
    {
      id: 'gf_int_kitchen_nis_right',
      label: 'Keukennis Zijwand Rechts (10.1 × 60.4 cm)',
      floor: 'ground',
      start: [2.9595, -7.44],
      end: [2.9595, -8.044],
      thickness: 0.101,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Built-in kitchen nis flush with hall right wall (X = 3.01 m)',
    },
    {
      id: 'gf_int_kitchen_nis_top',
      label: 'Keukennis Koof Boven Kastenwand (240 × 60.4 × 35.6 cm)',
      floor: 'ground',
      start: [0.501, -7.742],
      end: [2.909, -7.742],
      thickness: 0.604,
      baseY: 2.244,
      height: H0 - 2.244,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Built-in bulkhead above 224 cm kastenwand up to 260 cm ceiling (36 cm)',
    },
    // 5d. Front wall of Toilet (separating Toilet 1.50×0.92m from Hal 2.42m) = 7 cm thick!
    // Z: -6.38 to -6.45 m (centerline Z = -6.415 m), X: 1.37 to 3.01 m
    {
      id: 'gf_int_toilet_front',
      label: 'Voorwand Toilet met Deur (1.64 m — 7 cm dik)',
      floor: 'ground',
      start: [1.37, -6.415],
      end: [3.01, -6.415],
      thickness: 0.07,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'VK-06 & User specification (7 cm inner wall, Toilet 1.50 × 0.92 m)',
      openings: [
        {
          id: 'gf_door_toilet',
          prefabId: 'door_inner_standard_b77b',
          label: 'Toiletdeur B77b (98 × ca. 245 cm)',
          offsetAlongWall: 0.85,
          hingeSide: 'end', // VK-06: hinged on east/living-room jamb, swinging outward (+z) into Hal
          swingSide: '+z',
        },
      ],
    },
    // 5e. Left wall of Toilet (separating Toilet 1.50m from 0.97m Hal niche, length = 0.99 m) = 7 cm thick!
    // X: 1.37 to 1.44 m (centerline X = 1.405 m), Z: -6.38 to -7.44 m
    {
      id: 'gf_int_toilet_left',
      label: 'Zijwand Toilet / Meterkast (0.99 m — 7 cm dik)',
      floor: 'ground',
      start: [1.405, -6.38],
      end: [1.405, -7.44],
      thickness: 0.07,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'VK-06 & User specification (97 cm niche + 7 cm wall + 150 cm toilet = 254 cm Hal)',
    },
    // 5f. Meterkast Pipe Chase ("stl" Standleidingkoker) & Rear Service Chase in 97 × 99 cm Hal Niche
    // Verified on VK-06 & Tekening 55.1: 16 cm wide stl koker along X = 0.40..0.56 m, plus 37 cm deep
    // enclosed rear chase (Z = -7.37..-7.00 m) behind the 81 × 45 cm NEN 2768 meterkast.
    {
      id: 'gf_int_meterkast_stl_koker',
      label: 'Standleidingkoker Meterkast (stl — 16 × 82 cm)',
      floor: 'ground',
      start: [0.48, -7.37],
      end: [0.48, -6.55],
      thickness: 0.16,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & Tekening 55.1 (stl standleidingkoker links naast meterkast)',
    },
    {
      id: 'gf_int_meterkast_rear_chase',
      label: 'Leidingschacht Achter Meterkast (81 × 37 cm)',
      floor: 'ground',
      start: [0.56, -7.185],
      end: [1.37, -7.185],
      thickness: 0.37,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & Tekening 55.1 (afgesloten schacht achter meterkast)',
    },

    // 6. Attached Berging (Garage) Walls:
    // - Front wall with garage door: 20 cm (0.20 m) thick!
    // - Other berging walls (left, rear, right 0.86m protrusion): 8 cm (0.08 m) thick!
    // Interior width = 3.19 m (X: -3.19 to 0.00 m), Left 8cm wall X: -3.27 to -3.19 m (centerline X = -3.23 m).
    // Length = 6.27 m (Z: -7.45 to -13.72 m, protruding 0.86 m behind -12.86 m).
    {
      id: 'gf_berging_front',
      label: 'Voorgevel Berging met Garagedeur (3.27 m — 20 cm dik)',
      floor: 'ground',
      start: [-3.27, -7.55],
      end: [0.00, -7.55],
      thickness: 0.20,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'floor_berging_concrete',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification: Wall with the garage door is 20 cm thick (3.19 m interior)',
      openings: [
        {
          id: 'gf_door_berging_front',
          prefabId: 'door_berging_garage_double',
          offsetAlongWall: 1.635,
        },
      ],
    },
    {
      id: 'gf_berging_left',
      label: 'Linkerzijgevel Berging (5.99 m — 8 cm dik)',
      floor: 'ground',
      start: [-3.23, -13.64],
      end: [-3.23, -7.65],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'floor_berging_concrete',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification: Other berging walls are 8 cm thick; length 5.99 m',
    },
    {
      id: 'gf_berging_rear',
      label: 'Achtergevel Berging met Tuindeur (3.60 m — 8 cm dik)',
      floor: 'ground',
      start: [0.33, -13.68],
      end: [-3.27, -13.68],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'floor_berging_concrete',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification: Other berging walls are 8 cm thick',
      openings: [
        {
          id: 'gf_door_berging_rear',
          prefabId: 'door_berging_garden_rear',
          offsetAlongWall: 1.17,
        },
      ],
    },
    {
      id: 'gf_berging_right_protrusion',
      label: 'Rechtermuur Berging voorbij Uitbouw (0.86 m — 8 cm dik)',
      floor: 'ground',
      start: [0.29, -12.86],
      end: [0.29, -13.64],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'floor_berging_concrete',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (8 cm berging wall) + HomeByMe (0.86 m protrusion)',
    },
    {
      id: 'gf_berging_pilaster_rear_left',
      label: 'Gemetselde Penant Berging Linksachter (8 × 8 cm)',
      floor: 'ground',
      start: [-3.15, -13.64],
      end: [-3.15, -13.56],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'exterior_brick_main',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 Berging plattegrond (gemetselde penant linksachter 8 × 8 cm)',
    },
    {
      id: 'gf_berging_pilaster_rear_right',
      label: 'Gemetselde Penant Berging Rechtsachter (8 × 8 cm)',
      floor: 'ground',
      start: [0.21, -13.64],
      end: [0.21, -13.56],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'exterior_brick_main',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 Berging plattegrond (gemetselde penant rechtsachter 8 × 8 cm)',
    },
    {
      id: 'gf_berging_pilaster_mid_left',
      label: 'Gemetselde Penant Linkerzijwand Berging Midden (8 × 16 cm)',
      floor: 'ground',
      start: [-3.15, -10.725],
      end: [-3.15, -10.565],
      thickness: 0.08,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'exterior_brick_main',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 Berging plattegrond (dubbelbrede gemetselde penant zijwand midden 8 × 16 cm)',
    },

    // =========================================================================
    // FIRST FLOOR (1e VERDIEPING) — BaseY = +2.85 m, Ceiling Height = 2.60 m
    // Exact Z-chain (966 cm interior, 1046 cm exterior):
    //   0.00..-0.40   : Front exterior wall (40 cm)
    //  -0.40..-3.84   : Slaapkamer voorzijde (344 cm)
    //  -3.84..-3.96   : Trapwand (12 cm)
    //  -3.96..-6.23   : Overloop & Kast (227 cm)
    //  -6.23..-6.30   : Tussenwand Overloop / Badkamer & Kantoor (7 cm)
    //  -6.30..-10.06  : Badkamer & Kantoor (376 cm) -> 344 + 12 + 227 + 7 + 376 = 966 cm!
    // -10.06..-10.46  : Rear exterior wall (40 cm)
    // =========================================================================

    // 1. Front Exterior Wall (1e Verdieping — 40 cm dik, Z = -0.20 m, X: 0.00 -> 5.87 m)
    {
      id: 'ff_wall_front',
      label: 'Voorgevel (1e Verdieping — 40 cm dik)',
      floor: 'first',
      start: [0.00, -0.20],
      end: [5.87, -0.20],
      thickness: 0.40,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.40,
      interiorEndTrim: 0.30,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 (5.17 m interior)',
      openings: [
        {
          id: 'ff_win_front_french',
          prefabId: 'window_french_balcony_1st',
          label: 'Frans Balkon Slaapkamer Voorzijde (140 × 230 cm)',
          offsetAlongWall: 4.23, // Right edge at X = 5.57 - 0.64 = 4.93 m -> center = 4.93 - 0.70 = 4.23 m (64 cm from shared wall)
        },
      ],
    },

    // 2. Left Exterior Wall (1e Verdieping — 40 cm dik, X = +0.20 m, Z: -10.06 -> -0.40 m)
    // Oriented counter-clockwise (Rear -> Front) so local +Z is OUTSIDE (X = 0.00 m) and local -Z is INSIDE (X = +0.40 m)!
    {
      id: 'ff_wall_left',
      label: 'Linkerzijgevel (1e Verdieping — 40 cm dik)',
      floor: 'first',
      start: [0.20, -10.06],
      end: [0.20, -0.40],
      thickness: 0.40,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 (9.66 m interior, 10.46 m exterior)',
      openings: [
        {
          id: 'ff_win_side_overloop',
          prefabId: 'window_slim_1st',
          label: 'Smal Zijraam Overloop (35 × 160 cm)',
          offsetAlongWall: 4.225, // Z = -10.06 + 4.225 = -5.835 m (170 cm from 12 cm stair wall -3.96 m, 22 cm from Badkamer wall -6.23 m)
        },
        {
          id: 'ff_win_side_bedroom2',
          prefabId: 'window_bedroom_side',
          offsetAlongWall: 8.10, // Z = -10.06 + 8.10 = -1.96 m; front edge at -1.26 m = 86 cm from inside front wall (-0.40 m)
        },
      ],
    },

    // 3. Rear Exterior Wall (1e Verdieping — 40 cm dik, Z: -10.06..-10.46 m, centerline Z = -10.26 m, X: 0.00 -> 5.87 m)
    {
      id: 'ff_wall_rear',
      label: 'Achtergevel (1e Verdieping — 40 cm dik)',
      floor: 'first',
      start: [5.87, -10.26],
      end: [0.00, -10.26],
      thickness: 0.40,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.30,
      interiorEndTrim: 0.40,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 achtergevel',
      openings: [
        {
          id: 'ff_win_rear_kantoor',
          prefabId: 'window_french_balcony_1st',
          label: 'Frans Balkon Kantoor Achterzijde (140 × 230 cm)',
          offsetAlongWall: 2.05,
          brickTrimOverride: 'top_rollaag',
        },
        {
          id: 'ff_win_rear_badkamer',
          prefabId: 'window_slim_1st',
          label: 'Badkamerraam Achtergevel (35 × 160 cm)',
          offsetAlongWall: 5.87 - HOUSE_DIMENSIONS.bathroomWindowCenterX.metres,
          hasExteriorSill: false, // VK-06 shows the rear rollaag above this window, without a red sill below
          brickTrimOverride: 'top_rollaag',
        },
      ],
    },

    // 4. Shared Party Wall with Neighbour (1e Verdieping — 30 cm dik, X = 5.72 m, Z: -10.06 -> -0.40 m)
    // Spans strictly between the inner faces of the 40 cm front and rear walls so the ends never clip through the facades!
    {
      id: 'ff_wall_party',
      label: 'Woningscheidende Wand met Buren (1e Verdieping — 30 cm dik)',
      floor: 'first',
      start: [5.72, -10.06],
      end: [5.72, -0.40],
      thickness: 0.30,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Shared wall with the neighbours is 30 cm thick',
    },

    // 5. Interior Walls on 1st Floor (7 cm thick, except 12 cm stair-front wall):
    // 5a. Exception: Load-bearing wall behind the stairs (facing front bedroom Slaapkamer) = 12 cm thick!
    // Per Tekening 55.2 & Optietekening VK-24, the 12 cm stair wall ends flush with the stairwell right balustrade
    // (X = 3.005 m, Z = -3.96..-3.84 m) so the balustrade muurstijl mounts solidly onto its rear face (-3.96 m).
    {
      id: 'ff_int_bedroom2_overloop',
      label: 'Dragende Trapwand Slaapkamer / Trapgat (2.605 m — 12 cm dik)',
      floor: 'first',
      start: [0.40, -3.90],
      end: [3.005, -3.90],
      thickness: 0.12,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'Tekening 55.2, Optietekening VK-24 & User specification: 12 cm load-bearing stair wall (X = 0.40..3.005 m, Z = -3.96..-3.84 m)',
    },
    // 5b. Continuous 7 cm partition wall from balustrade right face (X = 3.005 m) across bedroom door & Inloopkast to party wall (X = 5.57 m).
    // Aligned FLUSH with the 12 cm stair wall on the Slaapkamer 2 side (Z = -3.84 m) so Slaapkamer 2 is completely flat across all 5.17 m;
    // the 5 cm thickness step (12 cm -> 7 cm) sits on the Overloop/Inloopkast side (Z = -3.91 m, giving 2.32 m depth per VK-24).
    {
      id: 'ff_int_kast_front',
      label: 'Wand Slaapkamer / Overloop & Inloopkast (2.565 m — 7 cm dik)',
      floor: 'first',
      start: [3.005, -3.875],
      end: [5.57, -3.875],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'Tekening 55.2 & Optietekening VK-24 (Optie B33): 7 cm partition wall flush on Slaapkamer 2 side (Z = -3.84 m; Overloop/Kast side Z = -3.91 m -> 2.32 m depth)',
      openings: [
        {
          id: 'ff_door_bedroom2',
          prefabId: 'door_inner_standard_b77b',
          label: 'Deur Slaapkamer Voorzijde B77b (98 × ca. 245 cm)',
          offsetAlongWall: 0.495, // Center X = 3.005 + 0.495 = 3.50 m (frame X = 3.01..3.99 m), cleanly between stairwell balustrade (X = 3.005 m) & Kast wall (X = 4.00 m)
          hingeSide: 'start', // 55.2: hinged on west/stair jamb, swinging inward (+z) into Slaapkamer 2
          swingSide: '+z',
        },
      ],
    },
    // 5c. Wall between Overloop (360 cm) and Kast (150 cm), depth 232 cm (Z = -6.23..-3.91 m) = 7 cm thick!
    {
      id: 'ff_int_overloop_kast',
      label: 'Tussenwand Overloop / Kast (2.32 m — 7 cm dik)',
      floor: 'first',
      start: [4.035, -3.91],
      end: [4.035, -6.23],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'verified_drawing',
      source: 'Tekening 55.2 & Optietekening VK-24: 360 cm (Overloop) + 7 cm (wall) + 150 cm (Kast) = 517 cm; depth 232 cm (Z = -6.23..-3.91 m)',
      openings: [
        {
          id: 'ff_door_kast',
          prefabId: 'door_inner_standard_b77b',
          label: 'Deur Inloopkast B77b (98 × ca. 245 cm)',
          offsetAlongWall: 1.17, // Center Z = -3.91 - 1.17 = -5.08 m
          hingeSide: 'start', // 55.2: hinged on front/south jamb, swinging outward (-z) into Overloop
          swingSide: '-z',
        },
      ],
    },
    // 5d. Wall separating Overloop + Kast (depth 227 cm) from Badkamer + Kantoor (depth 376 cm) = 7 cm thick!
    {
      id: 'ff_int_rear_rooms_front',
      label: 'Wand Overloop / Badkamer & Kantoor (5.17 m — 7 cm dik)',
      floor: 'first',
      start: [0.40, -6.265],
      end: [5.57, -6.265],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (7 cm inner wall): 344 + 12 + 227 + 7 + 376 = 966 cm',
      openings: [
        {
          id: 'ff_door_badkamer',
          prefabId: 'door_inner_standard_b77b',
          label: 'Badkamerdeur B77b (98 × ca. 245 cm)',
          offsetAlongWall: 1.45,
          hingeSide: 'start', // VK-06 & 55.2: hinged on west/left jamb, swinging outward (+z) into Overloop
          swingSide: '+z',
        },
        {
          id: 'ff_door_kantoor',
          prefabId: 'door_inner_standard_b77b',
          label: 'Deur Kantoor B77b (98 × ca. 245 cm)',
          offsetAlongWall: 2.95,
          hingeSide: 'start', // 55.2: hinged on west/bathroom-wall jamb, swinging inward (-z) into Kantoor
          swingSide: '-z',
        },
      ],
    },
    // 5e. Wall between Badkamer (201 cm wide) and Kantoor (309 cm wide), depth 376 cm = 7 cm thick!
    {
      id: 'ff_int_badkamer_kantoor',
      label: 'Tussenwand Badkamer / Kantoor (3.76 m — 7 cm dik)',
      floor: 'first',
      start: [2.445, -6.265],
      end: [2.445, -10.06],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification & VK-06: 201 cm (Badkamer) + 7 cm (wall) + 309 cm (Kantoor) = 517 cm',
    },
    // 5f. Toilet back wall (pipe chase) & shower divider wall in front-left corner of Badkamer (7 cm walls)
    // HomeByMe 1st Floor exact chain: 23 cm cavity + 7 cm vertical wall (91 cm deep) + 60 cm wing = 90 cm shower divider wall!
    {
      id: 'ff_int_badkamer_shaft_right',
      label: 'Leidingkoker / Achterwand Toilet Badkamer (0.91 m — 7 cm dik)',
      floor: 'first',
      start: [0.665, -6.30],
      end: [0.665, -7.21],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'HomeByMe 1st Floor Badkamer (91 cm deep, 23 cm cavity + 7 cm wall = 30 cm from left wall) + VK-06 / 55.2 stl',
    },
    {
      id: 'ff_int_badkamer_shaft_rear',
      label: 'Tussenwand Douche / Toilet Badkamer (0.90 m — 7 cm dik)',
      floor: 'first',
      start: [0.40, -7.245],
      end: [1.30, -7.245],
      thickness: 0.07,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'HomeByMe 1st Floor Badkamer (23 cm + 7 cm + 60 cm = 90 cm shower divider wall) + Tekening 55.2',
    },

    // =========================================================================
    // SECOND FLOOR (2e VERDIEPING / ZOLDER) — BaseY = +5.70 m, Gable Peak = +10.90 m
    // Inner walls around the stair hall (Overloop) are all 12.5 cm (0.125 m) thick!
    // Exact Z-chain (966 cm interior, 1046 cm exterior):
    //   0.00..-0.40     : Front exterior gable wall (40 cm)
    //  -0.40..-3.86     : Zolder voorzijde (346 cm)
    //  -3.86..-3.985    : Voorwand Overloop (12.5 cm)
    //  -3.985..-6.235   : Overloop (225 cm)
    //  -6.235..-6.36    : Achterwand Overloop (12.5 cm)
    //  -6.36..-10.06    : Zolder achterzijde (370 cm) -> 346 + 12.5 + 225 + 12.5 + 370 = 966 cm!
    // -10.06..-10.46    : Rear exterior gable wall (40 cm)
    // =========================================================================

    // 1. Front Gable Wall (Voorgevel Tuitgevel Zolder — 40 cm dik, Z = -0.20 m, X: 0.00 -> 5.87 m)
    {
      id: 'sf_wall_front_gable',
      label: 'Voorgevel Tuitgevel (Zolder — 40 cm dik)',
      floor: 'second',
      start: [0.00, -0.20],
      end: [5.87, -0.20],
      thickness: 0.40,
      baseY: Y2,
      height: ATTIC_GABLE.eaves,
      gablePeak: {
        offsetAlongWall: 2.985,
        peakHeight: ATTIC_GABLE.peak, // Outer brick leaf rises cleanly to 10.78 m (2 cm under the 10 cm roof tile shell)
      },
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.02,
      interiorEndTrim: 0.02,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 voorgevel',
      openings: [
        {
          id: 'sf_win_front_slot',
          prefabId: 'window_gable_slot',
          label: 'Topgevelraam Voorzijde Zolder (35 × 145 cm)',
          offsetAlongWall: 2.985,
        },
      ],
    },

    // 2. Rear Gable Wall (Achtergevel Tuitgevel Zolder — 40 cm dik, Z = -10.26 m, X: 0.00 -> 5.87 m)
    {
      id: 'sf_wall_rear_gable',
      label: 'Achtergevel Tuitgevel (Zolder — 40 cm dik)',
      floor: 'second',
      start: [5.87, -10.26],
      end: [0.00, -10.26],
      thickness: 0.40,
      baseY: Y2,
      height: ATTIC_GABLE.eaves,
      gablePeak: {
        offsetAlongWall: ATTIC_GABLE.rightRun,
        peakHeight: ATTIC_GABLE.peak, // Outer brick leaf rises cleanly to 10.78 m (2 cm under the 10 cm roof tile shell)
      },
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      interiorStartTrim: 0.02,
      interiorEndTrim: 0.02,
      isExterior: true,
      provenance: 'user_supplied',
      source: 'User specification (40 cm outer wall) + VK-06 achtergevel',
      openings: [
        {
          id: 'sf_win_rear_slot',
          prefabId: 'window_gable_slot',
          label: 'Topgevelraam Achterzijde Zolder (35 × 145 cm)',
          offsetAlongWall: ATTIC_GABLE.rightRun,
          hasExteriorSill: false, // VK-06 shows the rear rollaag above this window, without a red sill below
          brickTrimOverride: 'top_rollaag',
        },
      ],
    },

    // 3. Left Exterior Eaves Wall on Zolder (40 cm dik, X = 0.20 m, Z: -10.06 -> -0.40 m)
    // Extends 25 cm downward (Y: +5.45 -> +5.70 m) to cover the 2nd-floor slab & stairwell gap on the exterior,
    // and rises to the underside of the roof tiles at goothoogte (+6.12 m).
    {
      id: 'sf_wall_left_outer',
      label: 'Linkerzijgevel Borstwering (Zolder — 40 cm dik)',
      floor: 'second',
      start: [0.20, -10.06],
      end: [0.20, -0.40],
      thickness: 0.40,
      baseY: Y2,
      height: 0.42,
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      isExterior: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 Doorsnede AA & Linkerzijgevel (borstwering tot goothoogte +6.13 m)',
    },

    // 3a. Left Inner Knee Wall (1.00 m high Knieschot at inner face X = 0.837 m, split around the Zolder stairwell Z: -3.86..-4.81 m)
    {
      id: 'sf_wall_left_eaves',
      label: 'Linker Borstwering / Knieschot Voor (1.00 m hoog onder dakvoet)',
      floor: 'second',
      start: [0.802, -0.40],
      end: [0.802, -3.86],
      thickness: 0.07,
      baseY: Y2,
      height: 1.00,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (1.00 m high left knieschot, opened at stairwell to match stairs below) + Doorsnede AA',
    },
    {
      id: 'sf_wall_left_eaves_rear',
      label: 'Linker Borstwering / Knieschot Achter (1.00 m hoog onder dakvoet)',
      floor: 'second',
      start: [0.802, -4.81],
      end: [0.802, -10.06],
      thickness: 0.07,
      baseY: Y2,
      height: 1.00,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (1.00 m high left knieschot, behind stairwell Z: -4.81..-10.06 m) + Doorsnede AA',
    },
    {
      id: 'sf_wall_left_eaves_stair_cheek',
      label: 'Kopwand Linker Knieschot bij Trapgat (1.00 m hoog onder dakvoet)',
      floor: 'second',
      start: [0.40, -4.845],
      end: [0.767, -4.845],
      thickness: 0.07,
      baseY: Y2,
      height: 1.00,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'calculated',
      source: 'Closes eaves storage cavity (X: 0.40..0.767 m) cleanly behind the Zolder stairwell opening at Z = -4.81 m',
    },

    // 3b. Front-Right Corner Knieschotten (1.50 m high, room-side face aligned to exact 1.50 m roof/gable contour: X = 4.780 m, Z = -1.975 m)
    {
      id: 'sf_knieschot_front_right_x',
      label: 'Rechter Knieschot Voorhoek (1.50 m hoog — uitgelijnd met 1.50 m gevelsnijlijn)',
      floor: 'second',
      start: [4.815, -0.40],
      end: [4.815, -1.905],
      thickness: 0.07,
      baseY: Y2,
      height: 1.50,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m intersection with front exterior gable & Dwarskap ceiling (room face X = 4.780 m, slanted under roof)',
    },
    {
      id: 'sf_knieschot_front_right_z',
      label: 'Rechter Knieschot Voorhoek Dwars (1.50 m hoog — tot woningscheidende wand)',
      floor: 'second',
      start: [4.780, -1.940],
      end: [5.57, -1.940],
      thickness: 0.07,
      baseY: Y2,
      height: 1.50,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m Langskap & Kielkeper contour (room face Z = -1.975 m, slanted under roof)',
    },

    // 3c. Rear-Right Corner Knieschotten (1.50 m high, room-side face aligned to exact 1.50 m roof/gable contour: X = 4.780 m, Z = -8.485 m)
    {
      id: 'sf_knieschot_rear_right_x',
      label: 'Rechter Knieschot Achterhoek (1.50 m hoog — uitgelijnd met 1.50 m gevelsnijlijn)',
      floor: 'second',
      start: [4.815, -8.555],
      end: [4.815, -10.06],
      thickness: 0.07,
      baseY: Y2,
      height: 1.50,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m intersection with rear exterior gable & Dwarskap ceiling (room face X = 4.780 m, slanted under roof)',
    },
    {
      id: 'sf_knieschot_rear_right_z',
      label: 'Rechter Knieschot Achterhoek Dwars (1.50 m hoog — tot woningscheidende wand)',
      floor: 'second',
      start: [4.780, -8.520],
      end: [5.57, -8.520],
      thickness: 0.07,
      baseY: Y2,
      height: 1.50,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m Langskap & Kielkeper contour (room face Z = -8.485 m, slanted under roof)',
    },

    // 4. Right Shared Party Wall on Zolder (30 cm dik, X = 5.72 m, Z: -10.06 -> -0.40 m, length = 9.66 m)
    // The sloping gable ends continue across the party wall until they meet the Langskap underside.
    {
      id: 'sf_wall_party_zolder',
      label: 'Woningscheidende Wand met Buren (Zolder — 30 cm dik, Puntgevel onder Kap)',
      floor: 'second',
      start: [5.72, -10.06],
      end: [5.72, -0.40],
      thickness: 0.30,
      baseY: Y2,
      height: ATTIC_GABLE.eaves,
      gablePeak: {
        offsetAlongWall: 4.83,
        peakHeight: 4.54, // Matches getZolderRoofUndersideY(5.72, -5.23) - Y2 = 10.24 - 5.70 = 4.54 m
      },
      exteriorMaterial: 'exterior_brick_main',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification: Shared wall with neighbours (30 cm thick) with pointy gable shape following the roof',
    },

    // 5. Attic Stair Hall (Overloop) Inner Walls — All 12.5 cm (0.125 m) thick, clipped directly to roof underside!
    {
      id: 'sf_int_overloop_front',
      label: 'Voorwand Overloop Zolder (2.54 m incl. dakvoet — 12.5 cm dik)',
      floor: 'second',
      start: [0.40, -3.9225],
      end: [2.94, -3.9225],
      thickness: 0.125,
      baseY: Y2,
      height: 4.95,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (12.5 cm inner walls, aligned to 2.54 m stairwell) + VK-06 Doorsnede AA',
    },
    {
      id: 'sf_int_overloop_rear',
      label: 'Achterwand Overloop Zolder (2.103 m — 12.5 cm dik)',
      floor: 'second',
      start: [0.837, -6.2975],
      end: [2.94, -6.2975],
      thickness: 0.125,
      baseY: Y2,
      height: 4.95,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (12.5 cm inner walls) + VK-06 Doorsnede AA (doorlopend tot onderzijde kap)',
    },
    {
      id: 'sf_int_overloop_right',
      label: 'Rechterwand Overloop Zolder met Deur (2.50 m — 12.5 cm dik)',
      floor: 'second',
      start: [3.0025, -3.86],
      end: [3.0025, -6.36],
      thickness: 0.125,
      baseY: Y2,
      height: 4.95,
      clipToRoof: true,
      exteriorMaterial: 'interior_wall_plaster',
      interiorMaterial: 'interior_wall_plaster',
      provenance: 'user_supplied',
      source: 'User specification (12.5 cm inner walls, inner face at X = 2.94 m matching Ground Hal) + VK-06 Doorsnede AA',
      openings: [
        {
          id: 'sf_door_overloop_to_zolder',
          prefabId: 'door_inner_standard_b77b',
          heightOverride: 2.20, // Retain the separately reviewed attic opening.
          label: 'Deur Overloop naar Zolder B77b (98 × 220 cm — 3.5 cm kozijn / 10.0 cm dagmaat van achterwand)',
          offsetAlongWall: 1.850, // Center Z = -5.710 m; outer frame Z = [-6.200, -5.220] (3.5 cm from inner rear wall -6.235 m, 6.0 cm clear past stairwell exit -5.160 m; exact VK-06 10.0 cm clear doorway offset!)
          hingeSide: 'end', // VK-06 & 55.3: hinged on rear/north jamb, swinging (+z) into Zolder
          swingSide: '+z',
        },
      ],
    },

    // =========================================================================
    // ATTACHED NEIGHBOUR CONTEXT (Bouwnummer 56 — Full exterior in neutral grey)
    // =========================================================================
    {
      id: 'nb_gf_front',
      label: 'Buurwoning bnr. 56 Voorgevel (Begane Grond — 22 cm terugliggend)',
      floor: 'ground',
      start: [nb.minX, nbFrontCenterZ],
      end: [nb.maxX, nbFrontCenterZ],
      thickness: 0.40,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 bnr. 56 (0.22 m facade setback)',
      openings: [
        {
          id: 'nb_gf_win_front',
          prefabId: 'neighbour_window_ground',
          offsetAlongWall: 2.10, // Left edge 80 cm from shared wall (X = 5.87 + 0.80 = 6.67 m) -> center = 6.67 + 1.30 = 7.97 m
        },
      ],
    },
    {
      id: 'nb_gf_rear',
      label: 'Buurwoning bnr. 56 Achtergevel Uitbouw B11b (Begane Grond)',
      floor: 'ground',
      start: [NEIGHBOUR_CONTEXT.maxX, NEIGHBOUR_CONTEXT.extendedRearZ + neighbourWallThickness / 2],
      end: [nb.partyWallGardenX, nb.extendedRearZ + neighbourWallThickness / 2],
      thickness: neighbourWallThickness,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'calculated',
      source: 'Verkooptekening VK-06 bnr. 56, achtergevel 3,60 m verplaatst volgens opgegeven optie B11b',
      openings: [
        {
          id: 'nb_gf_door_rear_garden',
          prefabId: 'neighbour_door_garden_double',
          // VK-24: de dichtstbijzijnde kozijnrand ligt ca. 75 cm uit het binnenvlak van de woningscheidende wand.
          // Afstand gemeten vanaf het binnenvlak aan de kant van bnr. 56.
          offsetAlongWall: nb.maxX - nb.minX - (0.75 + 3.40 / 2),
        },
      ],
    },
    {
      id: 'nb_gf_extension_side',
      label: 'Doorlopende woningscheidende muur (uitbouw B11b)',
      floor: 'ground',
      start: [(nb.minX + nb.partyWallGardenX) / 2, NEIGHBOUR_CONTEXT.extendedRearInnerZ],
      end: [(nb.minX + nb.partyWallGardenX) / 2, -HOUSE_DIMENSIONS.groundExteriorLengthExtended.metres],
      thickness: HOUSE_DIMENSIONS.partyWallThickness.metres,
      baseY: 0.00,
      height: H0,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'user_supplied',
      source: 'B11b: bestaande woningscheidende muur van 30 cm doorgetrokken tot de nieuwe achtergevel',
    },
    {
      id: 'nb_ff_front',
      label: 'Buurwoning bnr. 56 Voorgevel (1e Verdieping)',
      floor: 'first',
      start: [nb.minX, nbFrontCenterZ],
      end: [nb.maxX, nbFrontCenterZ],
      thickness: 0.40,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 voorgevel bnr. 56',
      openings: [
        {
          id: 'nb_ff_win_front',
          prefabId: 'neighbour_french_balcony',
          offsetAlongWall: 1.50, // Left-aligned with nb_gf_win_front (X = 6.67 m) -> center = 6.67 + 0.70 = 7.37 m
        },
      ],
    },
    {
      id: 'nb_ff_rear',
      label: 'Buurwoning bnr. 56 Achtergevel (1e Verdieping)',
      floor: 'first',
      start: [nb.maxX, nbRearCenterZ],
      end: [nb.minX, nbRearCenterZ],
      thickness: 0.40,
      baseY: Y1,
      height: H1,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 achtergevel bnr. 56',
      openings: [
        {
          id: 'nb_ff_win_rear',
          prefabId: 'neighbour_french_balcony',
          offsetAlongWall: nb.maxX - 7.62,
        },
        {
          id: 'nb_ff_win_bathroom',
          prefabId: 'neighbour_window_side',
          offsetAlongWall: nb.maxX - 9.95,
          widthOverride: 0.35,
          heightOverride: 1.60,
          sillHeightOverride: 0.70,
        },
      ],
    },
    {
      id: 'nb_sf_front',
      label: 'Buurwoning bnr. 56 Voorgevel (Zolder)',
      floor: 'second',
      start: [nb.minX, nbFrontCenterZ],
      end: [nb.maxX - neighbourWallThickness, nbFrontCenterZ],
      thickness: 0.40,
      baseY: Y2,
      height: HOUSE_DIMENSIONS.eavesGutterHeight.metres - Y2,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 bnr. 56 voorgevel borstwering zolder',
    },
    {
      id: 'nb_sf_rear',
      label: 'Buurwoning bnr. 56 Achtergevel (Zolder)',
      floor: 'second',
      start: [nb.maxX - neighbourWallThickness, nbRearCenterZ],
      end: [nb.minX, nbRearCenterZ],
      thickness: 0.40,
      baseY: Y2,
      height: HOUSE_DIMENSIONS.eavesGutterHeight.metres - Y2,
      exteriorMaterial: 'neighbour_wall_grey',
      interiorMaterial: 'neighbour_wall_grey',
      isExterior: true,
      isNeighbour: true,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 bnr. 56 achtergevel borstwering zolder',
    },
    ...getNeighbourSideAndBergingWalls(H0, H1, Y1, Y2),
  ];

  return walls;
}

function getNeighbourSideAndBergingWalls(H0: number, H1: number, Y1: number, Y2: number): WallSpec[] {
  const { maxX, frontZ, baseRearZ, extendedRearInnerZ, bergingMaxX, bergingFrontZ, bergingRearZ } = NEIGHBOUR_CONTEXT;
  const thickness = neighbourWallThickness;
  const sideX = maxX - thickness / 2;
  const sideFrontZ = frontZ - thickness;
  const sideRearZ = baseRearZ + thickness;
  const gableRun = (frontZ - baseRearZ) / 2;
  const bergingWall = HOUSE_DIMENSIONS.bergingOtherWallThickness.metres;
  const bergingFrontWall = HOUSE_DIMENSIONS.bergingFrontWallThickness.metres;
  const bergingDoorCenter = (bergingMaxX - maxX) / 2;
  const specs: Omit<WallSpec, 'isExterior' | 'isNeighbour' | 'exteriorMaterial' | 'interiorMaterial'>[] = [
    {
      id: 'nb_gf_side', label: 'Vrije zijgevel bnr. 56 (begane grond)', floor: 'ground',
      start: [sideX, sideFrontZ], end: [sideX, extendedRearInnerZ],
      thickness, baseY: 0, height: H0,
      provenance: 'verified_drawing', source: 'VK-06 zijgevel bnr. 56, verlengd met optie B11b',
      openings: [
        { id: 'nb_gf_win_side', prefabId: 'neighbour_window_side', offsetAlongWall: sideFrontZ + 2.18 },
        { id: 'nb_gf_door_side', prefabId: 'neighbour_entrance_door', offsetAlongWall: sideFrontZ + 5.88 },
      ],
    },
    {
      id: 'nb_ff_side', label: 'Vrije zijgevel bnr. 56 (eerste verdieping)', floor: 'first',
      start: [sideX, sideFrontZ], end: [sideX, sideRearZ],
      thickness, baseY: Y1, height: H1,
      provenance: 'verified_drawing', source: 'Verkooptekening VK-06 zijgevel bnr. 56',
      openings: [
        { id: 'nb_ff_win_side', prefabId: 'neighbour_window_side', offsetAlongWall: sideFrontZ + 2.12,
          sillHeightOverride: 0.65 },
        { id: 'nb_ff_win_landing', prefabId: 'neighbour_window_side', offsetAlongWall: sideFrontZ + 5.82,
          widthOverride: 0.35, heightOverride: 1.40, sillHeightOverride: 1.00 },
      ],
    },
    {
      id: 'nb_sf_gable', label: 'Kopgevel bnr. 56 met zolderraam', floor: 'second',
      start: [sideX, frontZ], end: [sideX, baseRearZ],
      thickness, baseY: Y2, height: HOUSE_DIMENSIONS.eavesGutterHeight.metres - Y2,
      gablePeak: { offsetAlongWall: gableRun, peakHeight: HOUSE_DIMENSIONS.roofRidgeHeight.metres - 0.10 - Y2 },
      provenance: 'verified_drawing', source: 'Verkooptekening VK-06 zijgevel en doorsnede AA bnr. 56',
      openings: [{ id: 'nb_sf_win_gable', prefabId: 'neighbour_window_side', offsetAlongWall: gableRun,
        widthOverride: 0.35, heightOverride: 1.50, sillHeightOverride: 0.80 }],
    },
    {
      id: 'nb_berging_front', label: 'Voorgevel berging bnr. 56 met garagedeur', floor: 'ground',
      start: [maxX, bergingFrontZ - bergingFrontWall / 2], end: [bergingMaxX, bergingFrontZ - bergingFrontWall / 2],
      thickness: bergingFrontWall, baseY: 0, height: H0,
      provenance: 'assumed', source: 'VK-06 voorgevel bnr. 56, maten gemodelleerd zoals de standaardberging van bnr. 55',
      openings: [{ id: 'nb_berging_garage_door', prefabId: 'neighbour_garage_door', offsetAlongWall: bergingDoorCenter }],
    },
    {
      id: 'nb_berging_rear', label: 'Achtergevel berging bnr. 56 met loopdeur', floor: 'ground',
      start: [bergingMaxX, bergingRearZ + bergingWall / 2], end: [maxX, bergingRearZ + bergingWall / 2],
      thickness: bergingWall, baseY: 0, height: H0,
      provenance: 'assumed', source: 'VK-06 achtergevel bnr. 56, ligging gemodelleerd zoals de standaardberging van bnr. 55',
      openings: [{ id: 'nb_berging_garden_door', prefabId: 'neighbour_window_side',
        label: 'Loopdeur berging bnr. 56', offsetAlongWall: bergingDoorCenter + 0.30,
        widthOverride: 1.00, heightOverride: 2.35, sillHeightOverride: 0, brickTrimOverride: 'top_rollaag' }],
    },
    {
      id: 'nb_berging_side', label: 'Vrije zijgevel berging bnr. 56', floor: 'ground',
      start: [bergingMaxX - bergingWall / 2, bergingFrontZ - bergingFrontWall],
      end: [bergingMaxX - bergingWall / 2, bergingRearZ + bergingWall],
      thickness: bergingWall, baseY: 0, height: H0,
      provenance: 'assumed', source: 'Verkooptekening VK-06 zijgevel en plattegrond bnr. 56',
    },
  ];
  return specs.map(wall => ({
    ...wall,
    isExterior: true,
    isNeighbour: true,
    exteriorMaterial: 'neighbour_wall_grey',
    interiorMaterial: 'neighbour_wall_grey',
  }));
}

export function getRoomFloors(): RoomFloorSpec[] {
  const Y1 = HOUSE_DIMENSIONS.firstFloorElevation.metres;  // 2.85 m
  const Y2 = HOUSE_DIMENSIONS.secondFloorElevation.metres; // 5.70 m
  const nb = NEIGHBOUR_CONTEXT;
  const neighbourFrontInnerZ = nb.frontZ - neighbourWallThickness;
  const neighbourRearInnerZ = nb.baseRearZ + neighbourWallThickness;
  const neutralSlabs: RoomFloorSpec[] = ([
    ['first', Y1], ['second', Y2],
  ] as const).map(([floor, elevationY]) => ({
    id: `room_nb_${floor}`,
    label: `Buurwoning bnr. 56 ${floor === 'first' ? 'Eerste Verdieping' : 'Zolder'}`,
    floor,
    bounds: [nb.minX, neighbourRearInnerZ, nb.maxX - neighbourWallThickness, neighbourFrontInnerZ],
    elevationY,
    thickness: 0.25,
    topMaterial: 'neighbour_wall_grey',
    edgeMaterial: 'neighbour_wall_grey',
    isNeighbour: true,
    areaSqm: HOUSE_DIMENSIONS.mainInteriorWidth.metres * (neighbourFrontInnerZ - neighbourRearInnerZ),
    dimensionsLabel: 'Neutrale vloerplaat',
    provenance: 'assumed',
    source: 'Verkooptekening VK-06. Vloerplaat zonder binnenindeling voor de maquette.',
  }));
  const bergingWall = HOUSE_DIMENSIONS.bergingOtherWallThickness.metres;

  return [
    ...neutralSlabs,
    {
      id: 'room_nb_gf',
      label: 'Buurwoning bnr. 56 Begane Grond met Uitbouw B11b',
      floor: 'ground',
      bounds: [NEIGHBOUR_CONTEXT.minX, NEIGHBOUR_CONTEXT.extendedRearInnerZ,
        NEIGHBOUR_CONTEXT.maxX - neighbourWallThickness, NEIGHBOUR_CONTEXT.frontZ - neighbourWallThickness],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'neighbour_wall_grey',
      edgeMaterial: 'neighbour_wall_grey',
      isNeighbour: true,
      areaSqm: HOUSE_DIMENSIONS.mainInteriorWidth.metres *
        (NEIGHBOUR_CONTEXT.frontZ - neighbourWallThickness - NEIGHBOUR_CONTEXT.extendedRearInnerZ),
      dimensionsLabel: 'Begane grond met uitbouw',
      provenance: 'assumed',
      source: 'Neutrale vloer voor de maquette van bnr. 56, inclusief B11b',
    },
    {
      id: 'room_nb_berging',
      label: 'Vloer berging bnr. 56',
      floor: 'ground',
      bounds: [nb.maxX, nb.bergingRearZ + bergingWall,
        nb.bergingMaxX - bergingWall, nb.bergingFrontZ - HOUSE_DIMENSIONS.bergingFrontWallThickness.metres],
      elevationY: 0,
      thickness: 0.25,
      topMaterial: 'neighbour_wall_grey',
      edgeMaterial: 'neighbour_wall_grey',
      isNeighbour: true,
      areaSqm: HOUSE_DIMENSIONS.bergingInteriorWidth.metres * HOUSE_DIMENSIONS.bergingInteriorLength.metres,
      dimensionsLabel: 'Neutrale bergingvloer',
      provenance: 'assumed',
      source: 'Verkooptekening VK-06. Vloer gemodelleerd zoals de standaardberging van bnr. 55.',
    },
    // =========================================================================
    // GROUND FLOOR ROOMS (Y = 0.00 m)
    // Exact chains:
    //   Depth : 344 (Woonkamer) + 12 + 242 (Hal) + 7 + 92 (Toilet) + 7 + 502 (Keuken 262+240) = 1206 cm
    //   Width : 254 (Hal) + 7 (wall) + 256 (Woonkamer passage) = 517 cm
    //   Toilet: 97 (Niche) + 7 (wall) + 150 (Toilet) = 254 cm
    // =========================================================================
    {
      id: 'room_gf_woonkamer_front',
      label: 'Woonkamer (Voorzijde)',
      floor: 'ground',
      bounds: [0.40, -3.84, 5.57, -0.40],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_ground_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((5.17 * 3.44).toFixed(2)),
      dimensionsLabel: '5.17 × 3.44 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & HomeByMe Ground Floor (150×75 cm keramische vloertegels)',
    },
    {
      id: 'room_gf_woonkamer_passage',
      label: 'Woonkamer (Doorkijk naast Hal)',
      floor: 'ground',
      bounds: [3.01, -7.44, 5.57, -3.84],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_ground_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((2.56 * 3.60).toFixed(2)),
      dimensionsLabel: '2.56 × 3.60 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 (254 + 7 + 256 = 517 cm; depth 360 cm; 150×75 cm vloertegels)',
    },
    {
      id: 'room_gf_keuken_eetkamer',
      label: 'Woonkeuken & Eetkamer (2.62 m + 2.40 m Uitbouw = 5.02 m)',
      floor: 'ground',
      bounds: [0.40, -12.46, 5.57, -7.44],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_ground_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((5.17 * 5.02).toFixed(2)),
      dimensionsLabel: '5.17 × 5.02 m (totale diepte 12.06 m)',
      provenance: 'verified_drawing',
      source: 'VK-06 (2.62 m keuken) + Tekening 55.1 (2.40 m B11a) = 5.02 m (150×75 cm vloertegels)',
    },
    {
      id: 'room_gf_hal',
      label: 'Entree / Hal',
      floor: 'ground',
      bounds: [0.40, -6.38, 2.94, -3.96],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_ground_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((2.54 * 2.42).toFixed(2)),
      dimensionsLabel: '2.54 × 2.42 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 (2.54 m breed × 2.42 m diep; 150×75 cm vloertegels)',
    },
    {
      id: 'room_gf_hal_niche',
      label: 'Garderobe / Meterkast Nis',
      floor: 'ground',
      bounds: [0.40, -7.37, 1.37, -6.38],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_ground_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((0.97 * 0.99).toFixed(2)),
      dimensionsLabel: '0.97 × 0.99 m',
      provenance: 'calculated',
      source: 'Derived from 254 cm Hal - 150 cm Toilet - 7 cm wall = 97 cm (150×75 cm vloertegels)',
    },
    {
      id: 'room_gf_toilet',
      label: 'Toiletruimte (Terra Maestricht 300×300)',
      floor: 'ground',
      bounds: [1.44, -7.37, 2.94, -6.45],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_bathroom_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((1.50 * 0.92).toFixed(2)),
      dimensionsLabel: '1.50 × 0.92 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & Technische omschrijving §16.1 (30×30 cm Terra Maestricht Mat Lichtbeige, recht geplaatst, grijs gevoegd)',
    },
    {
      id: 'room_gf_berging',
      label: 'Aangebouwde Berging / Garage (2K Epoxy Coating RAL 7042)',
      floor: 'ground',
      bounds: [-3.19, -13.64, 0.25, -7.65],
      // Single continuous L-shaped polygon (main 3.19 × 5.99 m + 0.25 × 0.78 m rear widening)
      // so the coated berging floor renders as one seamless slab with zero internal join line.
      polygon: [
        [-3.19, -7.65],
        [0.00, -7.65],
        [0.00, -12.86],
        [0.25, -12.86],
        [0.25, -13.64],
        [-3.19, -13.64],
      ],
      elevationY: 0.00,
      thickness: 0.25,
      topMaterial: 'floor_berging_coating',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((3.19 * 5.99 + 0.25 * 0.78).toFixed(2)),
      dimensionsLabel: '3.19–3.44 × 5.99 m (buiten maximaal 3.60 × 6.27 m)',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & Technische omschrijving §12 (cementgebonden afwerkvloer) + simpele 2K epoxy vloercoating (RAL 7042 Verkeersgrijs A)',
    },

    // =========================================================================
    // FIRST FLOOR ROOMS (Y = +2.85 m)
    // =========================================================================
    {
      id: 'room_ff_slaapkamer2',
      label: 'Slaapkamer 2 (Master Bedroom Voorzijde)',
      floor: 'first',
      bounds: [0.40, -3.84, 5.57, -0.40],
      elevationY: Y1,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((5.17 * 3.44).toFixed(2)),
      dimensionsLabel: '5.17 × 3.44 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & HomeByMe 1st Floor (Click PVC lichtbruin eiken 1220×180 mm)',
    },
    {
      id: 'room_ff_overloop',
      label: 'Overloop (1e Verdieping)',
      floor: 'first',
      bounds: [0.40, -6.23, 4.00, -3.91],
      elevationY: Y1,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((3.60 * 2.27 + 0.995 * 0.05).toFixed(2)),
      dimensionsLabel: '3.60 × 2.27–2.32 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & Optietekening VK-24 (227 cm bij trap, 232 cm in gang naast trap; Click PVC lichtbruin eiken 1220×180 mm)',
    },
    {
      id: 'room_ff_kast',
      label: 'Inloopkast / Kast',
      floor: 'first',
      bounds: [4.07, -6.23, 5.57, -3.91],
      elevationY: Y1,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((1.50 * 2.32).toFixed(2)),
      dimensionsLabel: '1.50 × 2.32 m',
      provenance: 'verified_drawing',
      source: 'Optietekening VK-24 & Tekening 55.2 (150 × 232 cm; Click PVC lichtbruin eiken 1220×180 mm)',
    },
    {
      id: 'room_ff_badkamer',
      label: 'Badkamer (Terra Maestricht 300×300)',
      floor: 'first',
      bounds: [0.40, -10.06, 2.41, -6.30],
      elevationY: Y1,
      thickness: 0.25,
      topMaterial: 'floor_bathroom_tile',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((2.01 * 3.76).toFixed(2)),
      dimensionsLabel: '2.01 × 3.76 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06, Tekening 55.2 (T11b Terra Maestricht 300×300 Mat Lichtbeige) & Technische omschrijving §16.1',
    },
    {
      id: 'room_ff_kantoor',
      label: 'Kantoor / Slaapkamer 1 (Achterzijde)',
      floor: 'first',
      bounds: [2.48, -10.06, 5.57, -6.30],
      elevationY: Y1,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((3.09 * 3.76).toFixed(2)),
      dimensionsLabel: '3.09 × 3.76 m',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & User specification (309 × 376 cm; Click PVC lichtbruin eiken 1220×180 mm)',
    },

    // =========================================================================
    // SECOND FLOOR ROOMS (2e VERDIEPING / ZOLDER, Y = +5.70 m)
    // Per Technische Omschrijving §15.1: "Bij het toepassen van knieschotten wordt achter het knieschot geen afwerkvloer aangebracht."
    // Built as ONE continuous extruded polygon so there are zero internal floor seams or night-mode light leaks.
    // =========================================================================
    {
      id: 'room_sf_zolder',
      label: 'Zolder (Hoofdruimte)',
      floor: 'second',
      bounds: [0.802, -10.06, 5.57, -0.40],
      polygon: [
        [0.802, -0.40],
        [4.815, -0.40],
        [4.815, -1.940],
        [5.57, -1.940],
        [5.57, -8.520],
        [4.815, -8.520],
        [4.815, -10.06],
        [0.802, -10.06],
        [0.802, -6.36],
        [3.065, -6.36],
        [3.065, -3.86],
        [0.802, -3.86],
      ],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((4.733 * 9.66 - 2 * 0.755 * 1.54 - 2.263 * 2.50).toFixed(2)),
      dimensionsLabel: '4.733 × 9.66 m (tussen knieschotten & overloop)',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 Zolder (Click PVC lichtbruin eiken 1220×180 mm)',
    },
    {
      id: 'room_sf_overloop',
      label: 'Overloop (2e Verdieping — 12.5 cm wanden)',
      floor: 'second',
      bounds: [0.802, -6.235, 2.94, -3.985],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'floor_upper_oak',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((2.103 * 2.25).toFixed(2)),
      dimensionsLabel: '2.103 × 2.25 m (trapgat 2.54 m)',
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 & HomeByMe Zolder (Click PVC lichtbruin eiken 1220×180 mm)',
    },
    {
      id: 'room_sf_eaves_storage',
      label: 'Bergruimte achter Linker Knieschot Voor (< 1.00 m — geen afwerkvloer)',
      floor: 'second',
      bounds: [0.40, -3.86, 0.802, -0.40],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'slab_structural_edge',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((0.437 * 3.46).toFixed(2)),
      dimensionsLabel: '0.437 × 3.46 m',
      provenance: 'calculated',
      source: 'Ruimte achter 1.00 m knieschot voorzijde (Technische Omschrijving §15.1)',
    },
    {
      id: 'room_sf_eaves_storage_rear',
      label: 'Bergruimte achter Linker Knieschot Achter (< 1.00 m — geen afwerkvloer)',
      floor: 'second',
      bounds: [0.40, -10.06, 0.802, -4.81],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'slab_structural_edge',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((0.437 * 5.25).toFixed(2)),
      dimensionsLabel: '0.437 × 5.25 m',
      provenance: 'calculated',
      source: 'Ruimte achter 1.00 m knieschot achter trapgat (Technische Omschrijving §15.1)',
    },
    {
      id: 'room_sf_eaves_storage_front_right',
      label: 'Bergruimte achter Rechter Knieschot Voorhoek (< 1.50 m — geen afwerkvloer)',
      floor: 'second',
      bounds: [4.815, -1.940, 5.57, -0.40],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'slab_structural_edge',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((0.755 * 1.540).toFixed(2)),
      dimensionsLabel: '0.755 × 1.54 m',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m roof/gable intersection (Technische Omschrijving §15.1)',
    },
    {
      id: 'room_sf_eaves_storage_rear_right',
      label: 'Bergruimte achter Rechter Knieschot Achterhoek (< 1.50 m — geen afwerkvloer)',
      floor: 'second',
      bounds: [4.815, -10.06, 5.57, -8.520],
      elevationY: Y2,
      thickness: 0.25,
      topMaterial: 'slab_structural_edge',
      edgeMaterial: 'slab_structural_edge',
      areaSqm: Number((0.755 * 1.540).toFixed(2)),
      dimensionsLabel: '0.755 × 1.54 m',
      provenance: 'calculated',
      source: 'Aligned to exact 1.50 m roof/gable intersection (Technische Omschrijving §15.1)',
    },
  ];
}

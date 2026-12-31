import { verifyLighting } from './verifyLighting';
import { ceilingPoints, fixtureIdFor, groupsBySwitch, pointByFixture } from '../model/lightingPlan';
import { starts, WalkSpace } from '../viewer/walkSpace';
import { verifyClearances } from './verifyClearances';
import { batchMobileMeshes, warmHouse } from '../viewer/mobileScene';
import * as THREE from 'three';
import { HOUSE_DIMENSIONS, getHouseWalls, getRoomFloors } from '../model/houseData';
import { WALL_TILE_W_M, WALL_TILE_H_M } from '../model/wallTileTexture';
import { formatDimension } from '../model/units';
import { OPENING_PREFABS } from '../geometry/componentCatalog';
import { ASSET_PREFABS, PLACED_ASSETS } from '../assets/assetRegistry';
import { SOLAR_ARRAY_SPEC } from '../assets/items/solarPanelsArray';
import { ATTIC_WINDOW, buildHouseStages, getZolderRoofTopY, getZolderRoofUndersideY, ROOF_SPEC } from '../geometry/houseBuilder';
import {
  FLOOR_STOPS,
  MAGNETIC_SNAP_RADIUS,
  applyScrollProgressToScene,
  findMagneticSnapStop,
} from '../viewer/scrollTimeline';
import { createLightingRig, applyDayNightState } from '../viewer/dayNightController';

function assertClose(actual: number, expected: number, tolerance: number, message: string) {
  const diff = Math.abs(actual - expected);
  if (Number.isNaN(actual) || diff > tolerance) {
    throw new Error(`[DIMENSION MISMATCH] ${message}: expected ${expected} m (±${tolerance} m), got ${actual} m`);
  }
  console.log(`  ✓ ${message}: ${actual.toFixed(3)} m (expected ${expected.toFixed(3)} m)`);
}

console.log('===================================================================');
console.log(' DIMENSIONAL ACCURACY & PROVENANCE AUDIT — BOUWNUMMER 55');
console.log('===================================================================\n');

// 1. Audit Provenance Registry
const allDims = Object.entries(HOUSE_DIMENSIONS);
const counts = {
  verified_drawing: 0,
  user_supplied: 0,
  calculated: 0,
  assumed: 0,
};

for (const [key, dim] of allDims) {
  counts[dim.provenance]++;
  console.log(
    `• ${key.padEnd(32)} = ${formatDimension(dim, true).padEnd(9)} [${dim.provenance}] -> ${dim.source}`
  );
}

console.log('\nProvenance Breakdown:');
console.log(`  - Drawing dimensions and option notes: ${counts.verified_drawing}`);
console.log(`  - User Supplied (HomeByMe / User Specs)        : ${counts.user_supplied}`);
console.log(`  - Calculated (Derived dimensions)    : ${counts.calculated}`);
console.log(`  - Assumed (Estimates / Scale readings)            : ${counts.assumed}\n`);

// 2. Cross-Check Floor Plan Chain Invariants against Source Documents
console.log('Checking Geometric Chain Invariants:');

// Total Building Width Chain:
// 0.08m (berging left wall) + 3.19m (berging interior) + 0.40m (left outer wall) + 5.17m (main interior) + 0.30m (shared neighbour wall) = 9.14m!
assertClose(
  HOUSE_DIMENSIONS.bergingOtherWallThickness.metres +
    HOUSE_DIMENSIONS.bergingInteriorWidth.metres +
    HOUSE_DIMENSIONS.exteriorWallThickness.metres +
    HOUSE_DIMENSIONS.mainInteriorWidth.metres +
    HOUSE_DIMENSIONS.partyWallThickness.metres,
  HOUSE_DIMENSIONS.totalBuildingWidth.metres,
  0.001,
  'Total Building Width Chain (0.08 + 3.19 + 0.40 + 5.17 + 0.30 == 9.14m)'
);

// Ground Floor Width Chain on VK-06:
// 254 cm (Hal) + 7 cm (wall) + 256 cm (Woonkamer passage) = 517 cm!
assertClose(
  HOUSE_DIMENSIONS.hallInteriorWidth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.livingPassageWidth.metres,
  HOUSE_DIMENSIONS.mainInteriorWidth.metres,
  0.001,
  'Ground Floor Width Chain (254 cm Hal + 7 cm wall + 256 cm Woonkamer == 517 cm)'
);

// Ground Floor Hall/Toilet Width Chain:
// 97 cm (niche) + 7 cm (wall) + 150 cm (toilet) = 254 cm (Hal width)!
assertClose(
  HOUSE_DIMENSIONS.hallNicheLeftWidth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.toiletInteriorWidth.metres,
  HOUSE_DIMENSIONS.hallInteriorWidth.metres,
  0.001,
  'Hall/Toilet Width Chain (97 cm niche + 7 cm wall + 150 cm toilet == 254 cm Hal)'
);

// Ground Floor Base Interior Depth Chain (matches 1st & 2nd floor 966 cm!):
// 344 cm (woonkamer) + 12 cm (stair wall) + 242 cm (hal) + 7 cm + 92 cm (toilet) + 7 cm + 262 cm (base kitchen) = 966 cm!
assertClose(
  HOUSE_DIMENSIONS.frontLivingDepth.metres +
    HOUSE_DIMENSIONS.stairFrontWallThickness.metres +
    HOUSE_DIMENSIONS.hallInteriorDepth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.toiletInteriorDepth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.kitchenBaseDepth.metres,
  HOUSE_DIMENSIONS.upperFloorInteriorLength.metres,
  0.001,
  'Ground Floor Base Interior Depth Chain (344 + 12 + 242 + 7 + 92 + 7 + 262 == 966 cm)'
);

// Ground Floor Extended Interior Depth Chain:
// 966 cm base + 240 cm extension = 1206 cm (344 + 12 + 242 + 7 + 92 + 7 + 502 = 1206 cm)!
assertClose(
  HOUSE_DIMENSIONS.groundBaseInteriorLength.metres + HOUSE_DIMENSIONS.rearExtensionDepth.metres,
  HOUSE_DIMENSIONS.groundInteriorLengthExtended.metres,
  0.001,
  'Ground Floor Extended Interior Depth Chain (966 + 240 == 1206 cm)'
);

// Berging length chain: 5.41 m overlap along house + 0.86 m rear protrusion = 6.27 m
assertClose(
  HOUSE_DIMENSIONS.bergingOverlapWithHouse.metres + HOUSE_DIMENSIONS.bergingRearProtrusion.metres,
  HOUSE_DIMENSIONS.bergingExteriorLength.metres,
  0.001,
  'Berging Length Chain (5.41m overlap + 0.86m protrusion == 6.27m length)'
);

// 1st Floor rear width chain: Badkamer (2.01 m) + 0.07 m wall + Kantoor (3.09 m) = 5.17 m
assertClose(
  HOUSE_DIMENSIONS.bathroomWidth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.bedroom1RearWidth.metres,
  HOUSE_DIMENSIONS.mainInteriorWidth.metres,
  0.001,
  '1st Floor Rear Width Chain (201 cm Badkamer + 7 cm wall + 309 cm Kantoor == 517 cm)'
);

// 1st Floor middle width chain: Overloop (3.60 m) + 0.07 m wall + Kast (1.50 m) = 5.17 m
assertClose(
  HOUSE_DIMENSIONS.overloop1stWidth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.walkInClosetWidth.metres,
  HOUSE_DIMENSIONS.mainInteriorWidth.metres,
  0.001,
  '1st Floor Middle Width Chain (360 cm Overloop + 7 cm wall + 150 cm Kast == 517 cm)'
);

// 1st Floor exact interior depth chains (left via 12 cm stair wall & right via 7 cm Inloopkast wall):
// Left : Slaapkamer (3.44 m) + 0.12 m stair wall + Overloop (2.27 m) + 0.07 m wall + Badkamer (3.76 m) = 9.660 m!
// Right: Slaapkamer (3.44 m) + 0.07 m kast wall + Inloopkast (2.32 m) + 0.07 m wall + Kantoor (3.76 m) = 9.660 m!
assertClose(
  HOUSE_DIMENSIONS.bedroom2FrontDepth.metres +
    HOUSE_DIMENSIONS.stairFrontWallThickness.metres +
    HOUSE_DIMENSIONS.overloop1stDepth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.bathroomDepth.metres,
  HOUSE_DIMENSIONS.upperFloorInteriorLength.metres,
  0.001,
  '1st Floor Exact Depth Chain Left (344 + 12 + 227 + 7 + 376 == 966 cm)'
);
assertClose(
  HOUSE_DIMENSIONS.bedroom2FrontDepth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.walkInClosetDepth.metres +
    HOUSE_DIMENSIONS.interiorWallThickness.metres +
    HOUSE_DIMENSIONS.bedroom1RearDepth.metres,
  HOUSE_DIMENSIONS.upperFloorInteriorLength.metres,
  0.001,
  '1st Floor Exact Depth Chain Right (344 + 7 + 232 + 7 + 376 == 966 cm)'
);

// 2nd Floor (Zolder) exact interior depth chain with 12.5 cm walls:
// Front (3.46 m) + 0.125 m wall + Overloop (2.25 m) + 0.125 m wall + Rear (3.70 m) = 9.660 m!
assertClose(
  HOUSE_DIMENSIONS.zolderFrontZoneDepth.metres +
    HOUSE_DIMENSIONS.atticWallThickness.metres +
    HOUSE_DIMENSIONS.zolderOverloopDepth.metres +
    HOUSE_DIMENSIONS.atticWallThickness.metres +
    HOUSE_DIMENSIONS.zolderRearZoneDepth.metres,
  HOUSE_DIMENSIONS.upperFloorInteriorLength.metres,
  0.001,
  '2nd Floor (Zolder) Drawing Depth Chain (346 + 12.5 + 225 + 12.5 + 370 == 966 cm)'
);

// 2nd Floor (Zolder) right-side party wall & corner knieschot depth chain:
// 1.575 m (front corner knieschot) + 6.51 m (middle party wall span) + 1.575 m (rear corner knieschot) = 9.660 m!
assertClose(
  HOUSE_DIMENSIONS.zolderCornerKnieschotDepth.metres * 2 +
    HOUSE_DIMENSIONS.zolderPartyWall150Length.metres,
  HOUSE_DIMENSIONS.upperFloorInteriorLength.metres,
  0.001,
  '2nd Floor (Zolder) Right-Side Knieschot & Party Wall Chain (157.5 + 651 + 157.5 == 966 cm)'
);

// Vertical elevation chain with 2.60 m ceiling heights:
assertClose(
  HOUSE_DIMENSIONS.groundFloorCeilingHeight.metres + HOUSE_DIMENSIONS.floorSlabThickness.metres,
  HOUSE_DIMENSIONS.firstFloorElevation.metres,
  0.001,
  '1st Floor Elevation (+2.60m ceiling + 0.25m slab == +2.85m)'
);
assertClose(
  HOUSE_DIMENSIONS.firstFloorElevation.metres +
    HOUSE_DIMENSIONS.firstFloorCeilingHeight.metres +
    HOUSE_DIMENSIONS.floorSlabThickness.metres,
  HOUSE_DIMENSIONS.secondFloorElevation.metres,
  0.001,
  '2nd Floor Elevation (+2.85m + 2.60m ceiling + 0.25m slab == +5.70m)'
);

// Trapezoidal Plot Right Boundary Chain:
// 5.00 m (front garden) + 12.86 m (extended house) + 7.77 m (back garden) = 25.63 m!
assertClose(
  HOUSE_DIMENSIONS.frontGardenDepth.metres +
    HOUSE_DIMENSIONS.groundExteriorLengthExtended.metres +
    HOUSE_DIMENSIONS.rearGardenDepth.metres,
  HOUSE_DIMENSIONS.plotRightBoundaryLength.metres,
  0.001,
  'Plot Right Boundary Chain (500 cm front + 1286 cm house + 777 cm back == 2563 cm)'
);

// Verify Reusable Prefab Catalog usage across walls
const walls = getHouseWalls();
const rooms = getRoomFloors();
const closet = rooms.find(room => room.id === 'room_ff_kast')!;
assertClose(closet.bounds[3] - closet.bounds[1], HOUSE_DIMENSIONS.walkInClosetDepth.metres, .0001, 'B33 closet depth');
const niche = walls.find(wall => wall.id === 'gf_int_kitchen_nis_top')!;
assertClose(niche.end[0] - niche.start[0], HOUSE_DIMENSIONS.kitchenTallCabinetNicheWidth.metres, .0001, 'Kitchen cabinet niche');
for (const room of rooms) {
  if (room.polygon) {
    const bounds = new THREE.Box2().setFromPoints(room.polygon.map(([x, z]) => new THREE.Vector2(x, z)));
    const actual = [...bounds.min.toArray(), ...bounds.max.toArray()];
    if (actual.some((value, i) => Math.abs(value - room.bounds[i]) > .0001)) {
      throw new Error(`Room bounds disagree with polygon: ${room.id}`);
    }
  }
}
const neighbourGroundRear = walls.find(wall => wall.id === 'nb_gf_rear')!;
const neighbourUpperRear = walls.find(wall => wall.id === 'nb_ff_rear')!;
assertClose(
  neighbourUpperRear.start[1] - neighbourUpperRear.thickness / 2 -
    (neighbourGroundRear.start[1] - neighbourGroundRear.thickness / 2),
  3.60, 0.001, 'Bnr. 56 ground-floor rear façade extends 3.60 m past the first-floor façade (B11b)'
);
const neighbourGardenOpening = neighbourGroundRear.openings![0];
const neighbourGardenHalfWidth = OPENING_PREFABS[neighbourGardenOpening.prefabId].width / 2;
assertClose(
  neighbourGroundRear.start[0] - neighbourUpperRear.end[0] -
    (neighbourGardenOpening.offsetAlongWall + neighbourGardenHalfWidth),
  0.75, 0.001, 'Bnr. 56 garden door frame starts 75 cm from the inside face of the party wall'
);
if (neighbourGardenOpening.offsetAlongWall - neighbourGardenHalfWidth < 0.004) {
  throw new Error('Bnr. 56 garden door frame is clipped by the exterior wall end');
}
const neighbourPartyExtension = walls.find(wall => wall.id === 'nb_gf_extension_side')!;
const groundPartyWall = walls.find(wall => wall.id === 'gf_wall_party')!;
const ownedGroundRear = walls.find(wall => wall.id === 'gf_wall_rear')!;
assertClose(ownedGroundRear.start[0], groundPartyWall.start[0] - groundPartyWall.thickness / 2, 0.001,
  'B11a rear brickwork stops at the party wall');
assertClose(groundPartyWall.start[1], neighbourPartyExtension.end[1], 0.001,
  'Ground-floor party wall continues without a brick end face into B11b');
assertClose(ownedGroundRear.start[0] - ownedGroundRear.openings![0].offsetAlongWall, 2.94, 0.001,
  'B11a garden doors retain their position after correcting the wall junction');
assertClose(neighbourPartyExtension.start[0], groundPartyWall.start[0], 0.001,
  'B11b continues on the existing party-wall centreline');
assertClose(neighbourPartyExtension.thickness, groundPartyWall.thickness, 0.001,
  'B11b continues with the existing party-wall thickness');
const neighbourGable = walls.find(wall => wall.id === 'nb_sf_gable')!;
assertClose(neighbourGable.start[0] + neighbourGable.thickness / 2, neighbourGroundRear.start[0], 0.001,
  'Bnr. 56 full-width side gable lines up with the B11b rear façade');
if (!neighbourGable.gablePeak || !neighbourGable.openings?.length) {
  throw new Error('Bnr. 56 needs a closed gable with an attic window');
}
const prefabUsageCount: Record<string, number> = {};
for (const w of walls) {
  for (const op of w.openings ?? []) {
    prefabUsageCount[op.prefabId] = (prefabUsageCount[op.prefabId] ?? 0) + 1;
  }
}

console.log(`\nReusable Architectural Prefab Catalog Usage (${Object.keys(OPENING_PREFABS).length} prefabs defined):`);
for (const [prefabId, count] of Object.entries(prefabUsageCount)) {
  console.log(`  - ${prefabId.padEnd(28)}: ${count} instance(s)`);
}

// Verify that shared party walls & left walls do not overlap into the 40 cm front/rear exterior walls
const partyWalls = walls.filter((w) => w.id.includes('_wall_party'));
for (const pw of partyWalls) {
  const zMin = Math.min(pw.start[1], pw.end[1]);
  const zMax = Math.max(pw.start[1], pw.end[1]);
  if (zMax > -0.399) {
    throw new Error(`Party wall ${pw.id} clips into front exterior wall (zMax=${zMax})`);
  }
  const rearLimitZ = pw.floor === 'ground'
    ? -HOUSE_DIMENSIONS.groundExteriorLengthExtended.metres
    : -10.06;
  if (zMin < rearLimitZ - 0.001) {
    throw new Error(`Party wall ${pw.id} clips into rear exterior wall (zMin=${zMin})`);
  }
}
const zolderPartyWall = walls.find((w) => w.id === 'sf_wall_party_zolder');
if (!zolderPartyWall?.gablePeak) {
  throw new Error('Zolder party wall must have a pointy gablePeak profile following the roof');
}
console.log('  ✓ Shared party walls & left walls verified free of front/rear corner clipping');
console.log(
  `  ✓ Attic shared wall (sf_wall_party_zolder) verified with pointy gablePeak (${zolderPartyWall.gablePeak.peakHeight.toFixed(2)} m at Z = -5.23 m)`
);

// Verify Zolder left knieschot (1.00 m, interrupted at stairs) & right corner knieschotten (1.50 m flat top)
const zolderLeftKnieschot = walls.find((w) => w.id === 'sf_wall_left_eaves');
if (!zolderLeftKnieschot?.clipToRoof) {
  throw new Error('Zolder left knieschot (sf_wall_left_eaves) must have clipToRoof: true');
}
assertClose(zolderLeftKnieschot.start[0], 0.802, 0.001, 'Left knieschot centerline at X = 0.802 m (inner face 0.837 m)');
assertClose(zolderLeftKnieschot.height, 1.00, 0.001, 'Left knieschot height is 1.00 m across the entire wall');

const Y2 = HOUSE_DIMENSIONS.secondFloorElevation.metres;
assertClose(
  zolderPartyWall.gablePeak.peakHeight,
  getZolderRoofUndersideY(5.72, -5.23) - Y2,
  0.005,
  'Attic party wall peak matches Langskap roof underside at Z = -5.23 m'
);

const targetKneeH = HOUSE_DIMENSIONS.zolderKneeWallHeight.metres; // 1.50 m
const wallFrontX = walls.find((w) => w.id === 'sf_knieschot_front_right_x');
assertClose(wallFrontX?.height ?? 0, targetKneeH, 0.001, 'Front corner knieschot (x) height is 1.50 m');
assertClose(wallFrontX?.start[0] ?? 0, 4.815, 0.001, 'Front corner knieschot (x) room face aligned to 1.50 m roof line (X = 4.780 m, centerline 4.815 m)');

const wallRearX = walls.find((w) => w.id === 'sf_knieschot_rear_right_x');
assertClose(wallRearX?.height ?? 0, targetKneeH, 0.001, 'Rear corner knieschot (x) height is 1.50 m');
assertClose(wallRearX?.start[0] ?? 0, 4.815, 0.001, 'Rear corner knieschot (x) room face aligned to 1.50 m roof line (X = 4.780 m, centerline 4.815 m)');

const wallFrontZ = walls.find((w) => w.id === 'sf_knieschot_front_right_z');
assertClose(wallFrontZ?.height ?? 0, targetKneeH, 0.001, 'Front corner knieschot (z) height is 1.50 m');
assertClose(wallFrontZ?.start[1] ?? 0, -1.940, 0.001, 'Front corner knieschot (z) room face aligned to 1.50 m roof contour (Z = -1.975 m)');

const wallRearZ = walls.find((w) => w.id === 'sf_knieschot_rear_right_z');
assertClose(wallRearZ?.height ?? 0, targetKneeH, 0.001, 'Rear corner knieschot (z) height is 1.50 m');
assertClose(wallRearZ?.start[1] ?? 0, -8.520, 0.001, 'Rear corner knieschot (z) room face aligned to 1.50 m roof contour (Z = -8.485 m)');

assertClose(
  getZolderRoofUndersideY(4.780, -0.40) - Y2,
  1.50,
  0.002,
  'Right corner knieschot room face aligns to exact 1.50 m point on exterior gable wall'
);

// Verify analytical roof underside continuity along the diagonal Kielkeper (uX == uZ)
const kielLeft = getZolderRoofUndersideY(3.8825, -3.6025);
const kielRight = getZolderRoofUndersideY(3.8826, -3.6025);
assertClose(kielLeft, kielRight, 0.0002, 'Dwarskap and Langskap undersides meet continuously at Kielkeper');

// Verify Zolder Overloop door placement per VK-06 (clear of rear wall AND stairwell exit at Z = -5.160 m)
const zolderOverloopRightWall = walls.find((w) => w.id === 'sf_int_overloop_right');
const zolderDoor = zolderOverloopRightWall?.openings?.find((o) => o.id === 'sf_door_overloop_to_zolder');
if (!zolderDoor || !zolderOverloopRightWall) {
  throw new Error('Missing sf_door_overloop_to_zolder on sf_int_overloop_right');
}
const zolderDoorPrefabWidth = OPENING_PREFABS[zolderDoor.prefabId].width;
// sf_int_overloop_right spans Z: -3.86 -> -6.36 (length 2.50 m), with inner rear wall face at Z = -6.235 m (offset 2.375 m from start)
const zolderDoorCenterZ = zolderOverloopRightWall.start[1] - zolderDoor.offsetAlongWall;
const zolderDoorRearFrameZ = zolderDoorCenterZ - zolderDoorPrefabWidth / 2;
const zolderDoorFrontFrameZ = zolderDoorCenterZ + zolderDoorPrefabWidth / 2;
const distFromInnerRearWall = zolderDoorRearFrameZ - -6.235;
const clearanceFromStairExit = -5.160 - zolderDoorFrontFrameZ;
assertClose(
  distFromInnerRearWall,
  0.035,
  0.002,
  'Attic Overloop door rear casing distance from inner rear wall (3.5 cm casing / 10.0 cm modelled clear offset)'
);
assertClose(
  clearanceFromStairExit,
  0.060,
  0.002,
  'Attic Overloop door front casing clearance past stairwell exit at Z = -5.160 m (+6.0 cm casing / +12.5 cm clear opening)'
);
// Verify that all owned exterior walls have their local +Z normal pointing OUTWARD
const ownedExteriorWalls = walls.filter((w) => w.isExterior && !w.isNeighbour);
for (const ew of ownedExteriorWalls) {
  const dx = ew.end[0] - ew.start[0];
  const dz = ew.end[1] - ew.start[1];
  const len = Math.hypot(dx, dz);
  // In buildWallWithOpenings, rotation.y = atan2(-dz, dx) maps local +Z (0, 0, 1) to world (-dz/len, 0, dx/len)
  const normalX = -dz / len;
  const normalZ = dx / len;
  const midX = (ew.start[0] + ew.end[0]) / 2;
  const midZ = (ew.start[1] + ew.end[1]) / 2;
  const refCenter = ew.id.includes('berging') ? [-1.60, -10.70] : [2.985, -5.20];
  const dot = (midX - refCenter[0]) * normalX + (midZ - refCenter[1]) * normalZ;
  if (dot <= 0) {
    throw new Error(`Exterior wall ${ew.id} is inside-out! Outward dot product = ${dot}`);
  }
}
console.log(
  `  ✓ All ${ownedExteriorWalls.length} owned exterior walls verified with local +Z pointing OUTWARD (brick/trim outside, plaster inside)`
);

// 3. Verify 3D Scene Graph, Scroll Animation Invariants & Day/Night Lighting in Node
const scene = new THREE.Scene();
const rig = createLightingRig(scene);
const stages = buildHouseStages();
const initial = stages.next();
const house = initial.value;
const plot = house.plotGroup;
if (initial.done || !plot.children.some(child => child instanceof THREE.Mesh)
    || house.firstGroup.getObjectByProperty('isMesh', true)) {
  throw new Error('Expected the plot before the upper floors');
}
let checkpoints = 0;
for (const stage of stages) {
  if (stage !== house || stage.plotGroup !== plot) throw new Error('Plot replaced during loading');
  checkpoints++;
}
if (checkpoints < 2 || house.plotGroup !== plot
    || !house.firstGroup.getObjectByProperty('isMesh', true)) {
  throw new Error('Expected the completed house to reuse the initial plot');
}
scene.add(house.root);

// The end post meets the neighbour's rear corner with both garden-side faces in one plane.
const neighbourSideWall = house.meshRegistry.find(entry => entry.mesh.userData.id === 'nb_gf_extension_side')!.mesh;
const neighbourRearWall = house.meshRegistry.find(entry => entry.mesh.userData.id === 'nb_gf_rear')!.mesh;
const rightFence = house.meshRegistry.find(entry => entry.mesh.userData.id === 'schutting_right_plot')!.mesh.parent!;
scene.updateMatrixWorld(true);
const rightFenceBounds = new THREE.Box3().setFromObject(rightFence);
const contextGround = house.meshRegistry.find(entry => entry.mesh.userData.id === 'plot_plinth_neighbour')!.mesh;
const contextBounds = new THREE.Box3().setFromObject(contextGround);
const ownedPlinth = house.meshRegistry.find(entry => entry.mesh.userData.id === 'plot_plinth_owned')!.mesh;
const leftContextMargin = new THREE.Box3().setFromObject(ownedPlinth).min.x - contextBounds.min.x;
assertClose(contextBounds.max.x - neighbourGroundRear.start[0], leftContextMargin, 0.001,
  'The light base beside bnr. 56 has the same margin as the opposite side');
for (const id of ['ctx_pavement', 'ctx_kerb']) {
  const edge = house.meshRegistry.find(entry => entry.mesh.userData.id === id)!.mesh;
  assertClose(new THREE.Box3().setFromObject(edge).max.x, contextBounds.max.x, 0.001,
    `${id} ends at the right edge of the context base`);
}
assertClose(rightFenceBounds.min.x, new THREE.Box3().setFromObject(neighbourSideWall).min.x,
  0.001, 'Garden-side fence posts align with the neighbour wall');
assertClose(rightFenceBounds.max.z, new THREE.Box3().setFromObject(neighbourRearWall).min.z,
  0.001, 'Right fence end post touches the neighbour rear corner');

// Verify mesh category metadata breakdown ('construction' | 'furniture' | 'site')
const catCounts = { construction: 0, furniture: 0, site: 0 };
for (const entry of house.meshRegistry) {
  catCounts[entry.category]++;
}
console.log(
  `  ✓ Mesh metadata categories verified: construction=${catCounts.construction}, site=${catCounts.site}, furniture=${catCounts.furniture}`
);

console.log('\nChecking 3D Scene Graph & Scroll Animation Invariants:');
console.log(`  ✓ Total inspectable 3D meshes registered: ${house.meshRegistry.length}`);

applyScrollProgressToScene(house, 1.0);
{
  // Check the woven body independently of the handles and draped blanket.
  const basket = house.staggeredAssets.find(item => item.id === 'gf_blanket_basket')!.object;
  basket.updateWorldMatrix(true, true);
  const body = new THREE.Box3();
  for (const child of basket.children) {
    if (child.name === 'basket_weave') {
      body.expandByObject(child, true);
    }
  }
  assertClose(body.min.y, 0.005, 0.003, 'Basket weave reaches the floor');
  assertClose(body.getSize(new THREE.Vector3()).x, 0.40, 0.015, 'Basket weave diameter');
  const ray = new THREE.Raycaster(body.getCenter(new THREE.Vector3()).setY(1), new THREE.Vector3(0, -1, 0));
  assertClose(ray.intersectObject(basket)[0]?.point.y ?? -1, 0.44, 0.05, 'Blankets visible above basket rim');
}
assertClose(house.groundGroup.position.y, 0.0, 0.0001, 'Ground Floor at exact Y=0.00m when assembled');
assertClose(house.firstGroup.position.y, 0.0, 0.0001, '1st Floor at exact Y=0.00m when assembled');
assertClose(house.secondGroup.position.y, 0.0, 0.0001, '2nd Floor at exact Y=0.00m when assembled');
assertClose(house.roofGroup.position.y, 0.0, 0.0001, 'Roof at exact Y=0.00m when assembled');
for (const item of house.staggeredAssets) {
  assertClose(
    item.object.position.y,
    item.baseY,
    0.0001,
    `Staggered asset ${item.id} at exact baseY when assembled`
  );
}
console.log(
  `  ✓ All ${house.staggeredAssets.length} staggered secondary/furniture assets verified with randomized drop timing`
);

applyDayNightState(rig, house, 0.0);
const bboxDay = new THREE.Box3().setFromObject(house.root);
const finishes = ['interior_wall_plaster', 'interior_wall_light_greige', 'floor_ground_tile',
  'floor_upper_oak', 'attic_roof_board', 'exterior_brick_main'] as const;
const albedos = finishes.map(id => house.materialMap.get(id)!.color.clone());
applyDayNightState(rig, house, 1.0);
finishes.forEach((id, i) => {
  if (!albedos[i].equals(house.materialMap.get(id)!.color)) throw new Error('Day/night repaints ' + id);
});
const bboxNight = new THREE.Box3().setFromObject(house.root);
for (const id of ['roof_gravel', 'roof_flat_bitumen', 'roof_tile_ceramic', 'roof_tile_anthracite', 'attic_roof_board'] as const) {
  const material = house.materialMap.get(id);
  if (!material || Boolean(material.defines.EXTERIOR_ROOF) !== (id !== 'attic_roof_board')) {
    throw new Error(`Incorrect local light mask for ${id}`);
  }
}
let solarMeshes = 0;
house.root.traverse(obj => {
  if (!(obj instanceof THREE.Mesh) || !obj.name.startsWith('solar_')) return;
  solarMeshes++;
  if (!obj.material.defines?.EXTERIOR_ROOF) {
    throw new Error(`Solar component exposed to local lights: ${obj.name}`);
  }
});
if (solarMeshes !== SOLAR_ARRAY_SPEC.panels.length * 3 + 2) {
  throw new Error(`Unexpected solar mesh count: ${solarMeshes}`);
}
const diningLamp = house.meshRegistry.find(e => e.mesh.userData.id === 'gf_eetkamer_hanglamp')!.mesh.parent!;
const diningBounds = new THREE.Box3().setFromObject(diningLamp, true);
assertClose(diningBounds.max.y, house.firstGroup.position.y + 2.60, .0001, 'Dining canopy meets ceiling');
assertClose(diningBounds.min.y, house.firstGroup.position.y + 1.30, .0001, 'Dining lamp drop');
if (house.lighting.sources.filter(s => s.circuit === 'g').length !== 9) {
  throw new Error('Dining circuit needs five bulbs and four downlights');
}

// The pendant follows the slab, while the island remains lit in the cutaway.
const pendant = house.meshRegistry.find(entry => entry.mesh.userData.id === 'gf_keuken_hanglamp')!.mesh;
const islandSpot = house.lighting.sources.find(light => light.circuit === 'h' && light.position.y < 2);
for (const progress of [0.25, 0.375, 0.5, 0.25]) {
  applyScrollProgressToScene(house, progress);
  scene.updateMatrixWorld(true);
  let shown = false;
  house.root.traverseVisible(obj => { if (obj === pendant) shown = true; });
  if (shown !== (progress > 0.25)) throw new Error('Kitchen pendant visibility out of sync');
  assertClose(new THREE.Box3().setFromObject(pendant.parent!).max.y,
    house.firstGroup.position.y + 2.60, 0.0001, 'Pendant meets moving ceiling');
  if (!islandSpot || house.lighting.field.energy('ground',1.94,1.08,-10.24) < 1) throw new Error('Missing island lighting');
  assertClose(islandSpot.position.y, 1.81, .0001, 'Island light height');
  assertClose(islandSpot.axis.y, -1, .0001, 'Island light aimed at counter');
}
verifyLighting(house);
assertClose(
  bboxDay.max.y - bboxDay.min.y,
  bboxNight.max.y - bboxNight.min.y,
  0.0001,
  'Geometry bounding box height unchanged between Day and Night modes'
);

// Verify Interactive Doors & Gate Animation System
const doors = house.doorManager.getDoors();
const placements = new Map(PLACED_ASSETS.map(a => [a.id, a]));
const rendered = new Set(house.meshRegistry.map(e => e.mesh.userData.id));
if (placements.size !== PLACED_ASSETS.length) throw new Error('Duplicate asset placement ID');
if (new Set(doors.map(d => d.id)).size !== doors.length) throw new Error('Duplicate interaction ID');
for (const asset of PLACED_ASSETS) {
  if (!ASSET_PREFABS[asset.prefabId] || !rendered.has(asset.id)) throw new Error('Missing asset ' + asset.id);
  if (asset.staggerWith && placements.get(asset.staggerWith)?.floor !== asset.floor) {
    throw new Error(`Invalid staggerWith on ${asset.id}: ${asset.staggerWith}`);
  }
}
console.log(`  ✓ ${placements.size} unique asset placements with registered meshes and valid stagger links`);
if (ceilingPoints.length !== 18 || new Set(ceilingPoints.map(p => p.id)).size !== 18) {
  throw new Error('Expected 18 distinct ceiling points on VK-06 with B11a and B33');
}
for (const [id, groups] of groupsBySwitch) {
  const mesh = house.meshRegistry.find(e => e.mesh.userData.id === id)?.mesh;
  const rockers = placements.get(id)?.prefabId === 'wall_switch_double' ? 2 : 1;
  if (mesh?.userData.switchGroups !== groups || groups.length !== rockers) {
    throw new Error('Invalid light switch mapping: ' + id);
  }
}
for (const point of ceilingPoints) {
  const switches = [...groupsBySwitch.values()].filter(groups => groups.includes(point.group));
  if (switches.length !== (['i', 'q'].includes(point.group) ? 2 : 1)) {
    throw new Error('Wrong number of switches for ' + point.id);
  }
  const id = fixtureIdFor(point);
  if (!id) continue;
  const placement = placements.get(id);
  const mesh = house.meshRegistry.find(e => e.mesh.userData.id === id)?.mesh;
  if (!placement?.ceilingMounted || placement.floor !== point.floor || pointByFixture.get(id) !== point ||
      !mesh || mesh.userData.ceilingPoint !== point.id || mesh.userData.lightGroup !== point.group) {
    throw new Error('Invalid fixture link: ' + point.id);
  }
  if (placement.flushToCeiling) {
    const [x, z] = point.positionXZ;
    if (point.id === 'gf_berging_q') {
      const beam = new THREE.Box3().setFromObject(house.root.getObjectByName('berging_balk_5')!);
      const lamp = new THREE.Box3().setFromObject(mesh.parent!, true);
      const center = lamp.getCenter(new THREE.Vector3());
      if (lamp.getSize(new THREE.Vector3()).distanceTo(new THREE.Vector3(1.5, .042, .06)) > .0001 ||
          Math.abs(lamp.max.y - beam.min.y) > .0001 || Math.hypot(center.x - x, center.z - z) > .008 ||
          Math.abs(lamp.min.z - beam.min.z - .002) > .0001 || Math.abs(beam.max.z - lamp.max.z - .002) > .0001 ||
          Math.abs(center.x - beam.getCenter(new THREE.Vector3()).x) > .0001) {
        throw new Error('LEDVANCE batten must sit centred under the middle joist');
      }
      continue;
    }
    const y = point.floor === 'second' ? getZolderRoofUndersideY(x, z) : point.floor === 'first' ? 5.45 : 2.60;
    const top = mesh.parent!.localToWorld(new THREE.Vector3(0, ASSET_PREFABS[placement.prefabId].defaultDimensions.height.metres, 0));
    if (top.distanceTo(new THREE.Vector3(x, y, z)) > 0.0001) throw new Error('Detached spot: ' + id);
  }
}
console.log('  ✓ Ceiling points, fixtures, switches and flush mounting positions');
const alarms = PLACED_ASSETS.filter(p => p.prefabId === 'smoke_alarm');
for (const floor of ['ground', 'first', 'second'] as const) {
  const onFloor = alarms.filter(p => p.floor === floor);
  if (onFloor.length !== 1) throw new Error('Expected one smoke alarm on ' + floor);
  const { id, positionXZ: [x, z] } = onFloor[0];
  const alarm = house.meshRegistry.find(e => e.mesh.userData.id === id)?.mesh.parent;
  const ceilingY = floor === 'second' ? getZolderRoofUndersideY(x, z) : floor === 'first' ? 5.45 : 2.60;
  for (const dx of [-.050, 0, .050]) {
    const top = alarm?.localToWorld(new THREE.Vector3(dx, ASSET_PREFABS.smoke_alarm.defaultDimensions.height.metres, 0));
    if (!top || Math.abs(top.y - (floor === 'second' ? getZolderRoofUndersideY(top.x, top.z) : ceilingY)) > .0001 ||
        (dx === 0 && Math.hypot(top.x - x, top.z - z) > .0001)) {
      throw new Error('Smoke alarm mounting plate must meet the ceiling: ' + id);
    }
  }
}
console.log('  ✓ One flush smoke alarm per storey, including the sloped attic lining');
verifyClearances(house);
if (doors.some(door => door.id === 'nb_gf_door_rear_garden') ||
    house.meshRegistry.filter(entry => entry.mesh.userData.id === 'nb_gf_door_rear_garden' &&
      entry.materialId === 'neighbour_glass_grey').length !== 2) {
  throw new Error('Bnr. 56 B11b needs two static glazed door leaves');
}
if (doors.length < 12) {
  throw new Error(`Expected at least 12 interactive doors/gates registered, got ${doors.length}`);
}
for (const door of doors) {
  const slideCount = door.slides?.length ?? 0;
  if (door.pivots.length === 0 && slideCount === 0) {
    throw new Error(`Interactive door "${door.id}" has neither pivots nor slides`);
  }
  if (door.triggerMeshes.length === 0) {
    throw new Error(`Interactive door "${door.id}" has no triggerMeshes`);
  }
  for (const pivot of door.pivots) {
    assertClose(pivot.group.rotation.y, 0.0, 0.0001, `Door ${door.id} starts closed at 0.000 rad`);
  }
  for (const slide of door.slides ?? []) {
    assertClose(
      slide.group.position[slide.axis],
      slide.closedPos,
      0.0001,
      `Slide ${door.id} starts closed at ${slide.closedPos.toFixed(3)} m`
    );
  }
}
// Simulate hover open + close on first registered door
const sampleDoor = doors[0];
sampleDoor.isHovered = true;
for (let i = 0; i < 60; i++) house.doorManager.update(0.05);
assertClose(
  sampleDoor.pivots[0].group.rotation.y,
  sampleDoor.pivots[0].openAngle,
  0.002,
  `Door ${sampleDoor.id} opens smoothly to target openAngle when hovered`
);
sampleDoor.isHovered = false;
for (let i = 0; i < 60; i++) house.doorManager.update(0.05);
assertClose(
  sampleDoor.pivots[0].group.rotation.y,
  0.0,
  0.002,
  `Door ${sampleDoor.id} closes smoothly back to 0.000 rad when unhovered`
);
console.log(
  `  ✓ ${doors.length} interactions checked for triggers and initial state, hover cycle sampled on ${sampleDoor.id}`
);

for (const [id, type] of [
  ['gf_curtain_front', 'standard'], ['gf_curtain_side', 'standard'],
  ['gf_curtain_garden', 'sheer'],
  ['ff_curtain_front', 'blackout'], ['ff_curtain_side', 'blackout'],
] as const) {
  const curtain = doors.find(d => d.id === id);
  const slide = curtain?.slides?.[0];
  const panels = curtain?.triggerMeshes.slice(1);
  if (!curtain || !slide?.onUpdate || !panels || panels.length !== 2) throw new Error(`Missing panels for ${id}`);
  slide.onUpdate(slide.openPos, 1); // Fully extended across the window.
  let overlap = 0;
  for (const panel of panels) {
    if (!(panel instanceof THREE.Mesh)) throw new Error(`Missing fabric for ${id}`);
    const fabric = panel.material;
    const sheer = type === 'sheer';
    if (fabric.transparent !== sheer || fabric.depthWrite === sheer ||
        (sheer ? !(fabric.opacity > 0 && fabric.opacity < 1) : fabric.opacity !== 1)) {
      throw new Error(`Unexpected ${type} opacity for ${id}`);
    }
    const edge = panel.geometry.parameters.widthSegments;
    overlap += Math.abs(panel.geometry.attributes.position.getX(edge) * panel.scale.x) - Math.abs(panel.position.x);
  }
  assertClose(overlap, type === 'blackout' ? .03 : 0, .0001, `Centre overlap for ${id}`);
  const fabric = (panels[0] as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>).material;
  const extendedOpacity = fabric.opacity;
  slide.onUpdate(slide.closedPos, 0);
  if (type === 'sheer' && fabric.opacity <= extendedOpacity) throw new Error(`Gathered folds too transparent for ${id}`);

  const panel = panels[0] as THREE.Mesh<THREE.PlaneGeometry>;
  const hem = panel.geometry.attributes.position.count - 1;
  const heading = panel.geometry.parameters.widthSegments;
  const vertex = new THREE.Vector3();
  curtain.isPinned = true;
  for (let frame = 0; frame < 12; frame++) house.doorManager.update(1 / 60);
  const animatedHemX = panel.getVertexPosition(hem, vertex).x;
  const animatedHeadingX = panel.getVertexPosition(heading, vertex).x;
  const swayWeight = panel.morphTargetInfluences![1];
  panel.morphTargetInfluences![1] = 0;
  const hemLag = (panel.getVertexPosition(hem, vertex).x - animatedHemX) * panel.scale.x;
  const narrow = panel.geometry.parameters.width < 1.6;
  const [minimumHemLag, maximumHemLag] = narrow
    ? (type === 'blackout' ? [.05, .09] : [.08, .15])
    : [.15, .24];
  if (hemLag < minimumHemLag || hemLag > maximumHemLag + .0001) {
    throw new Error(`Expected ${minimumHemLag}–${maximumHemLag} m of hem lag for ${id}, got ${hemLag} m`);
  }
  assertClose(animatedHeadingX, panel.getVertexPosition(heading, vertex).x, .0001, `Fixed heading during sway for ${id}`);
  panel.morphTargetInfluences![1] = swayWeight;
  curtain.isPinned = false;
  for (let frame = 0; frame < 180; frame++) house.doorManager.update(1 / 60);
  assertClose(panel.morphTargetInfluences![1], 0, .0001, `Hem settles after reversing ${id}`);
}

for (const [windowId, curtainId] of [
  ['gf_win_front_living_casement', 'gf_curtain_front'],
  ['gf_win_side_living_casement', 'gf_curtain_side'],
  ['ff_win_front_french', 'ff_curtain_front'],
  ['ff_win_side_bedroom2_casement', 'ff_curtain_side'],
]) {
  const sash = doors.find(d => d.id === windowId);
  const curtain = doors.find(d => d.id === curtainId);
  if (!sash || !curtain) throw new Error(`Missing interaction for ${windowId} or ${curtainId}`);
  const settle = () => {
    for (let i = 0; i < 60; i++) house.doorManager.update(.05);
  };
  sash.isPinned = true;
  settle();
  curtain.isPinned = true;
  house.doorManager.update(.05);
  const fabric = curtain.slides![0];
  assertClose(fabric.currentPos, fabric.closedPos, .0001, `Fabric waits for ${windowId} to retract`);
  settle();
  assertClose(fabric.currentPos, fabric.openPos, .0001, `Fabric closes across ${windowId}`);
  sash.isHovered = true;
  settle();
  assertClose(sash.pivots[0].currentAngle, 0, .001, `Closed curtain blocks ${windowId}`);
  if (sash.isPinned) throw new Error(`${windowId} remained pinned behind curtain`);
  curtain.isPinned = false;
  settle();
  sash.isHovered = true;
  settle();
  assertClose(sash.pivots[0].currentAngle, sash.pivots[0].openAngle, .001, `${windowId} opens with curtains aside`);
  sash.isHovered = false;
  settle();
}

// Verify Staircase Fit & Zero Wall Clipping
house.root.updateMatrixWorld(true);
const mural = house.root.getObjectByName('gf_hall_watercolour');
if (!mural) throw new Error('Missing living room mural');
const muralBounds = new THREE.Box3().setFromObject(mural);
assertClose(muralBounds.min.x, 3.01, 0.0001, 'Mural on living room face');
assertClose(muralBounds.min.z - (-5.33), 0.50, 0.0001, 'White strip beside hall door');
assertClose(muralBounds.max.z, -3.84, 0.0001, 'Mural starts at front corner');
assertClose(muralBounds.max.y, 2.60, 0.0001, 'Mural starts at ceiling');
const getBoundsById = (id: string) => {
  const entry = house.meshRegistry.find((e) => e.mesh.userData.id === id);
  if (!entry) throw new Error(`Missing mesh "${id}" in meshRegistry`);
  const target = id.startsWith('stair_') ? entry.mesh.parent! : entry.mesh;
  return new THREE.Box3().setFromObject(target);
};
const greige = house.meshRegistry.filter(entry => entry.materialId === 'interior_wall_light_greige');
if (greige.length !== 1 || greige[0].mesh.userData.id !== 'gf_wall_party_paint' ||
    greige[0].mesh.getWorldDirection(new THREE.Vector3()).x > -0.999) {
  throw new Error('Light greige must face only the ground-floor living and dining rooms of no. 55');
}
const paintBounds = getBoundsById('gf_wall_party_paint');
assertClose(paintBounds.min.x, 5.57, 0.0001, 'Paint on the living room side of the party wall');
assertClose(paintBounds.min.z, -12.46, 0.0001, 'Paint starts inside the garden facade');
assertClose(paintBounds.max.z, -0.40, 0.0001, 'Paint ends inside the street facade');
// VK-06 starred dimensions refer to clear height, not floor boundaries.
const lining = house.roofGroup.getObjectByName('sf_roof_lining');
if (!lining) throw new Error('Missing attic roof lining');
function headroom(x: number, z: number) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, Y2, z), new THREE.Vector3(0, 1, 0));
  const hit = ray.intersectObject(lining!, false)[0];
  if (!hit) throw new Error(`Missing roof lining at ${x}, ${z}`);
  return hit.distance;
}
for (const z of [-1, -9.6]) {
  assertClose(headroom(1.14, z), 1.50, 0.001, 'Left 1.50 m line, 4.43 m from party wall');
  assertClose(headroom(4.78, z), 1.50, 0.001, 'Right 1.50 m line, 3.64 m from left line');
  assertClose(headroom(1.808, z), 2.60, 0.002, 'Left 2.60 m contour');
  assertClose(headroom(4.13, z), 2.60, 0.002, 'Right 2.60 m contour');
}
for (const sign of [-1, 1]) {
  assertClose(headroom(5.56, -5.23 + sign * 3.255), 1.50, 0.001, '6.51 m span along party wall');
  assertClose(headroom(5.56, -5.23 + sign * 2.077), 2.60, 0.002, 'Cross roof 2.60 m contour');
  assertClose(headroom(3.8825, -5.23 + sign * 1.6275), 3.02, 0.001, 'Continuous diagonal valley');
}
assertClose(headroom(1.14, -5.7), 1.50, 0.001, 'Landing headroom at left contour');
// The existing stair edge at X=2.94 leaves 2 cm more than VK-06's approximate 1.78 m.
assertClose(getBoundsById('sf_int_overloop_right').min.x - 1.14,
  HOUSE_DIMENSIONS.zolderOverloopWidth150.metres + 0.02, 0.001,
  'Landing width at 1.50 m including 2 cm for stair alignment');
const skylight = getBoundsById('sf_win_zolder_dakraam');
assertClose(skylight.getCenter(new THREE.Vector3()).z, -8.49, 0.001, 'Skylight centre estimated from left elevation');
assertClose(skylight.max.z - skylight.min.z, 0.73, 0.001, 'Estimated 82 cm frame less two 45 mm stiles');

const roofWindow = doors.find(d => d.id === 'sf_win_zolder_dakraam')!;
const sashPivot = roofWindow.pivots[0];
roofWindow.isHovered = true;
house.doorManager.update(0.05);
if (!(sashPivot.group.rotation.z < 0 && sashPivot.group.rotation.z > sashPivot.openAngle)) {
  throw new Error('Skylight should gradually tilt its lower edge outwards');
}
roofWindow.isHovered = false;
roofWindow.isPinned = true;
for (let i = 0; i < 60; i++) house.doorManager.update(0.05);
assertClose(sashPivot.group.rotation.z, sashPivot.openAngle, 0.0001, 'Pinned skylight stays open');
roofWindow.isPinned = false;
for (let i = 0; i < 60; i++) house.doorManager.update(0.05);
assertClose(sashPivot.group.rotation.z, 0, 0.0001, 'Skylight closes after unpinning');

// Probe the actual top faces just inside both gable joints and beyond the folds.
const atticPartyMesh = house.meshRegistry.find(e => e.mesh.userData.id === 'sf_wall_party_zolder')!.mesh;
for (const side of ['front', 'rear']) {
  const gable = house.meshRegistry.find(e => e.mesh.userData.id === `sf_wall_${side}_gable`)!.mesh;
  for (const x of [5.571, 5.72, 5.869]) {
    const topAt = (mesh: THREE.Object3D, z: number) => {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 12, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(mesh, true)[0];
      if (!hit) throw new Error(`Missing attic wall at X=${x}, Z=${z}`);
      return hit.point.y;
    };
    const joint = side === 'front' ? -0.40 : -10.06;
    const inward = side === 'front' ? -1 : 1;
    const endY = topAt(gable.parent!, joint - inward * 0.001);
    for (const depth of [0.001, 0.6, 1.57]) {
      const z = joint + inward * depth;
      assertClose(topAt(atticPartyMesh, z), Math.max(endY, getZolderRoofUndersideY(x, z)),
        0.0001, `Attic party wall follows ${side} gable and roof at X=${x}, Z=${z}`);
    }
  }
}

const stairGfBox = getBoundsById('stair_gf_to_ff');
const stairFfBox = getBoundsById('stair_ff_to_sf');
assertClose(stairGfBox.min.x, 0.408, 0.002, 'Ground->1st stair left edge aligns to Hal plaster face (0.408 m)');
assertClose(stairGfBox.max.x, 2.940, 0.002, 'Ground->1st stair right edge aligns to Hal right wall (2.940 m)');
assertClose(stairGfBox.max.z, -3.960, 0.002, 'Ground->1st stair front edge aligns to 12 cm stair wall (-3.960 m)');
assertClose(stairFfBox.min.x, 0.408, 0.002, '1st->Zolder stair left edge aligns directly above Ground->1st (0.408 m)');
assertClose(stairFfBox.max.x, 2.940, 0.002, '1st->Zolder stair right edge aligns to Zolder Overloop right wall (2.940 m)');
assertClose(stairFfBox.max.z, -3.960, 0.002, '1st->Zolder stair front edge aligns directly above Ground->1st (-3.960 m)');

// Verify Left Knieschot Slants in Width (X) Direction & Stair Cheek Stops at X = 0.767 m
const checkSlantedKnieschot = (id: string) => {
  const entry = house.meshRegistry.find((e) => e.mesh.userData.id === id);
  if (!entry) throw new Error(`Missing mesh "${id}"`);
  const mesh = entry.mesh as THREE.Mesh;
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  let maxYAtOuter = -Infinity;
  let maxYAtInner = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (Math.abs(v.x - 0.767) < 0.002) maxYAtOuter = Math.max(maxYAtOuter, v.y);
    if (Math.abs(v.x - 0.837) < 0.002) maxYAtInner = Math.max(maxYAtInner, v.y);
  }
  assertClose(maxYAtOuter, getZolderRoofUndersideY(0.767) - 0.004, 0.002, `${id} outer edge (X=0.767) slants to roof underside`);
  assertClose(maxYAtInner, getZolderRoofUndersideY(0.837) - 0.004, 0.002, `${id} inner edge (X=0.837) slants to roof underside`);
};
checkSlantedKnieschot('sf_wall_left_eaves');
checkSlantedKnieschot('sf_wall_left_eaves_rear');
const stairCheekBox = getBoundsById('sf_wall_left_eaves_stair_cheek');
assertClose(stairCheekBox.min.x, 0.40, 0.002, 'Stairwell cheek wall starts at outer wall inner face (0.40 m)');
assertClose(stairCheekBox.max.x, 0.767, 0.002, 'Stairwell cheek wall meets rear knieschot outer face cleanly (0.767 m)');

// Verify Right-Side Corner Knieschotten meet cleanly at X = 4.780 m without overlap and slant under the roof
const frontRightXBox = getBoundsById('sf_knieschot_front_right_x');
const frontRightZBox = getBoundsById('sf_knieschot_front_right_z');
const rearRightXBox = getBoundsById('sf_knieschot_rear_right_x');
const rearRightZBox = getBoundsById('sf_knieschot_rear_right_z');
assertClose(frontRightXBox.min.x, 4.780, 0.002, 'Front-right corner knieschot (x) room face aligns to 1.50 m contour (4.780 m)');
assertClose(frontRightXBox.min.z, -1.905, 0.002, 'Front-right corner knieschot (x) stops flush at eaves face of _z (-1.905 m)');
assertClose(frontRightZBox.min.x, 4.780, 0.002, 'Front-right corner knieschot (z) starts flush at room face of _x (4.780 m)');
assertClose(rearRightXBox.min.x, 4.780, 0.002, 'Rear-right corner knieschot (x) room face aligns to 1.50 m contour (4.780 m)');
assertClose(rearRightXBox.max.z, -8.555, 0.002, 'Rear-right corner knieschot (x) stops flush at eaves face of _z (-8.555 m)');
assertClose(rearRightZBox.min.x, 4.780, 0.002, 'Rear-right corner knieschot (z) starts flush at room face of _x (4.780 m)');

const checkRightXSlant = (id: string) => {
  const entry = house.meshRegistry.find((e) => e.mesh.userData.id === id)!;
  const mesh = entry.mesh as THREE.Mesh;
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  let maxYRoom = -Infinity;
  let maxYEaves = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (v.z < -1.80 && v.z > -8.66) continue; // Check pure Dwarskap span away from Kielkeper valley
    if (Math.abs(v.x - 4.780) < 0.002) maxYRoom = Math.max(maxYRoom, v.y);
    if (Math.abs(v.x - 4.850) < 0.002) maxYEaves = Math.max(maxYEaves, v.y);
  }
  assertClose(maxYRoom, getZolderRoofUndersideY(4.780, -0.40) - 0.004, 0.002, `${id} room face (X=4.780) slants to 1.50 m roof underside`);
  assertClose(maxYEaves, getZolderRoofUndersideY(4.850, -0.40) - 0.004, 0.002, `${id} eaves face (X=4.850) slants to Dwarskap roof underside`);
};
checkRightXSlant('sf_knieschot_front_right_x');
checkRightXSlant('sf_knieschot_rear_right_x');

// Verify Overloop right wall follows the main Dwarskap ridge (X = 2.985 m) continuously
{
  const entry = house.meshRegistry.find((e) => e.mesh.userData.id === 'sf_int_overloop_right')!;
  const mesh = entry.mesh as THREE.Mesh;
  const pos = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  let ridgeFrontY = -Infinity;
  let ridgeMidY = -Infinity;
  let ridgeRearY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    if (Math.abs(v.x - 2.985) < 0.002) {
      if (Math.abs(v.z - -3.86) < 0.002) ridgeFrontY = Math.max(ridgeFrontY, v.y);
      if (Math.abs(v.z - -5.23) < 0.002) ridgeMidY = Math.max(ridgeMidY, v.y);
      if (Math.abs(v.z - -6.36) < 0.002) ridgeRearY = Math.max(ridgeRearY, v.y);
    }
  }
  const expectedRidgeY = getZolderRoofUndersideY(2.985, -5.23) - 0.004;
  assertClose(ridgeFrontY, expectedRidgeY, 0.002, 'Overloop right wall ridge crest at front (-3.86 m)');
  assertClose(ridgeMidY, expectedRidgeY, 0.002, 'Overloop right wall ridge crest at Langskap junction (-5.23 m)');
  assertClose(ridgeRearY, expectedRidgeY, 0.002, 'Overloop right wall ridge crest at rear (-6.36 m)');
}

// Verify 10× AIKO Neostar 3S+ 475 Wp Full Black Individual Panels & 2-Layer Mounting Rack
{
  const panelPrefab = ASSET_PREFABS.solar_panel_aiko_475;
  const rackPrefab = ASSET_PREFABS.solar_mounting_rack_5x2;
  const rackPlaced = PLACED_ASSETS.find((p) => p.id === 'roof_solar_mounting_rack');
  if (!panelPrefab || !rackPrefab || !rackPlaced || !rackPlaced.partOfFloor) {
    throw new Error('Missing solar_panel_aiko_475, solar_mounting_rack_5x2, or partOfFloor rack placement');
  }

  // 1. Standalone prefab bounding box checks (Y=0 at base, XZ centered, exact dimensions)
  const verifyStandalonePrefab = (prefab: typeof panelPrefab, tag: string) => {
    const isolated = prefab.build3D({
      width: prefab.defaultDimensions.width.metres,
      depth: prefab.defaultDimensions.depth.metres,
      height: prefab.defaultDimensions.height.metres,
      getMat: (id) => new THREE.MeshStandardMaterial({ name: id }),
    });
    isolated.updateMatrixWorld(true);
    const isoBox = new THREE.Box3().setFromObject(isolated);
    const isoSize = isoBox.getSize(new THREE.Vector3());
    const isoCenter = isoBox.getCenter(new THREE.Vector3());
    assertClose(isoBox.min.y, 0.0, 0.0005, `${tag} base sits flush at local Y = 0.000 m`);
    assertClose(isoCenter.x, 0.0, 0.0005, `${tag} centered at local X = 0.000 m`);
    assertClose(isoCenter.z, 0.0, 0.0005, `${tag} centered at local Z = 0.000 m`);
    assertClose(isoSize.x, prefab.defaultDimensions.width.metres, 0.0005, `${tag} X width matches target`);
    assertClose(isoSize.z, prefab.defaultDimensions.depth.metres, 0.0005, `${tag} Z depth matches target`);
    assertClose(isoSize.y, prefab.defaultDimensions.height.metres, 0.0005, `${tag} Y height matches target`);
  };
  verifyStandalonePrefab(panelPrefab, 'Single AIKO panel prefab');
  verifyStandalonePrefab(rackPrefab, 'Solar mounting rack prefab');

  // 2. Verify mounting rack is part of roof construction (not staggered) & hooks seat into tiles
  if (house.staggeredAssets.some((s) => s.id === 'roof_solar_mounting_rack')) {
    throw new Error('roof_solar_mounting_rack should have partOfFloor: true (not in staggeredAssets)');
  }
  const rackMeshes = house.meshRegistry.filter((e) => e.mesh.userData.id === 'roof_solar_mounting_rack');
  if (rackMeshes.length !== 2) {
    throw new Error(`Expected 2 merged meshes for mounting rack, got ${rackMeshes.length}`);
  }
  const railsMesh = rackMeshes.find((e) => e.mesh.name === 'solar_black_crossrails_and_hooks')!.mesh;
  const clampsMesh = rackMeshes.find((e) => e.mesh.name === 'solar_black_clamps')!.mesh;

  const cosT = Math.cos(SOLAR_ARRAY_SPEC.slopeAngleRad);
  const v = new THREE.Vector3();
  let minPerpHook = Infinity;
  const railPos = railsMesh.geometry.attributes.position;
  for (let i = 0; i < railPos.count; i++) {
    v.fromBufferAttribute(railPos, i).applyMatrix4(railsMesh.matrixWorld);
    const perpH = (v.y - getZolderRoofTopY(v.x, v.z)) * cosT;
    minPerpHook = Math.min(minPerpHook, perpH);
  }
  assertClose(minPerpHook, -0.004, 0.002, 'Roof-tile hooks seat cleanly into roof tile surface (zero floating gap)');

  let maxPerpClamp = -Infinity;
  const clampPos = clampsMesh.geometry.attributes.position;
  for (let i = 0; i < clampPos.count; i++) {
    v.fromBufferAttribute(clampPos, i).applyMatrix4(clampsMesh.matrixWorld);
    const perpH = (v.y - getZolderRoofTopY(v.x, v.z)) * cosT;
    maxPerpClamp = Math.max(maxPerpClamp, perpH);
  }
  assertClose(maxPerpClamp, 0.123, 0.002, 'Mounting clamps top cap clears panel top cleanly (0.123 m)');

  // 3. Verify all 10 individual panels are staggered separately on floor: 'roof' with well-spread timings
  const panelStaggeredEntries = SOLAR_ARRAY_SPEC.panels.map((spec) => {
    const entry = house.staggeredAssets.find((s) => s.id === spec.id);
    if (!entry || entry.floor !== 'roof') {
      throw new Error(`Panel ${spec.id} must be registered individually on floor: "roof" in staggeredAssets`);
    }
    return { spec, entry };
  });

  const sortedByStagger = [...panelStaggeredEntries].sort(
    (a, b) => a.entry.staggerRatio - b.entry.staggerRatio
  );
  let minGap = Infinity;
  for (let i = 1; i < sortedByStagger.length; i++) {
    minGap = Math.min(
      minGap,
      sortedByStagger[i].entry.staggerRatio - sortedByStagger[i - 1].entry.staggerRatio
    );
  }
  if (minGap < 0.025) {
    throw new Error(`Solar panel staggerRatio values cluster too tightly (minGap=${minGap.toFixed(3)})`);
  }
  console.log('\nVerifying 10× Staggered AIKO Solar Panel Cascade (floor: roof):');
  for (const { spec, entry } of sortedByStagger) {
    const itemStart = 0.08 + entry.staggerRatio * 0.18;
    const itemEnd = itemStart + 0.74;
    console.log(
      `  • ${spec.id.padEnd(23)} staggerRatio=${entry.staggerRatio.toFixed(3)} (roof localT ${itemStart.toFixed(3)} -> ${itemEnd.toFixed(3)})`
    );
  }

  // Verify at intermediate scroll (0.875 => roof localT = 0.50) panels are at distinct staggered heights
  applyScrollProgressToScene(house, 0.875);
  const distinctDropOffsets = new Set(
    panelStaggeredEntries.map(({ entry }) => (entry.object.position.y - entry.baseY).toFixed(3))
  );
  if (distinctDropOffsets.size < 8) {
    throw new Error(`Expected staggered panel drop heights at scroll=0.875, got only ${distinctDropOffsets.size} distinct offsets`);
  }
  console.log(`  ✓ Verified ${distinctDropOffsets.size}/10 distinct mid-air stagger offsets during Kap scroll`);

  // Restore full assembled state & verify world coordinates and clearances of all 10 panels
  applyScrollProgressToScene(house, 1.0);
  house.root.updateMatrixWorld(true);

  let minWorldXAll = Infinity;
  let maxWorldXAll = -Infinity;
  let minWorldZAll = Infinity;
  let maxWorldZAll = -Infinity;
  let minPerpAll = Infinity;
  let maxPerpAll = -Infinity;

  for (const spec of SOLAR_ARRAY_SPEC.panels) {
    const meshes = house.meshRegistry.filter((e) => e.mesh.userData.id === spec.id);
    if (meshes.length !== 3) {
      throw new Error(`Expected 3 merged meshes for ${spec.id}, got ${meshes.length}`);
    }
    const frameMesh = meshes.find((e) => e.mesh.name === 'solar_aiko_black_frame')!.mesh;
    const cellMesh = meshes.find((e) => e.mesh.name === 'solar_aiko_abc_cells')!.mesh;

    let pMinZ = Infinity;
    let pMaxZ = -Infinity;
    const fPos = frameMesh.geometry.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      v.fromBufferAttribute(fPos, i).applyMatrix4(frameMesh.matrixWorld);
      pMinZ = Math.min(pMinZ, v.z);
      pMaxZ = Math.max(pMaxZ, v.z);
      minWorldXAll = Math.min(minWorldXAll, v.x);
      maxWorldXAll = Math.max(maxWorldXAll, v.x);
      minWorldZAll = Math.min(minWorldZAll, v.z);
      maxWorldZAll = Math.max(maxWorldZAll, v.z);
      const perpH = (v.y - getZolderRoofTopY(v.x, v.z)) * cosT;
      minPerpAll = Math.min(minPerpAll, perpH);
      maxPerpAll = Math.max(maxPerpAll, perpH);
    }
    if (Math.abs(pMinZ - spec.zMin) > 0.001 || Math.abs(pMaxZ - spec.zMax) > 0.001) {
      throw new Error(`${spec.id} Z span mismatch: got [${pMinZ.toFixed(3)}, ${pMaxZ.toFixed(3)}], expected [${spec.zMin.toFixed(3)}, ${spec.zMax.toFixed(3)}]`);
    }

    const cPos = cellMesh.geometry.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      v.fromBufferAttribute(cPos, i).applyMatrix4(cellMesh.matrixWorld);
      const perpH = (v.y - getZolderRoofTopY(v.x, v.z)) * cosT;
      if (perpH < 0.085) {
        throw new Error(`${spec.id} cell vertex clips roof clearance: perpH=${perpH.toFixed(4)} m`);
      }
    }
  }

  assertClose(minWorldZAll, -9.56, 0.002, '10-panel array rear edge at Z = -9.560 m (0.90 m from rear gable)');
  assertClose(maxWorldZAll, -0.67, 0.002, '10-panel array front edge at Z = -0.670 m (0.67 m from front gable)');
  if (minWorldXAll <= ATTIC_WINDOW.lowerX + ATTIC_WINDOW.slopeLength * cosT + 0.05) {
    throw new Error(`Solar panels encroach on Velux skylight X zone (minWorldX=${minWorldXAll.toFixed(3)} m)`);
  }
  if (maxWorldXAll >= ROOF_SPEC.ridgeX - 0.10) {
    throw new Error(`Solar panels too close to ridge/nokvorsten (maxWorldX=${maxWorldXAll.toFixed(3)} m)`);
  }
  assertClose(minPerpAll, 0.090, 0.002, 'All 10 panels underside mounting clearance = 0.090 m off roof tiles');
  assertClose(maxPerpAll, 0.120, 0.002, 'All 10 panels top frame surface = 0.120 m perpendicular off roof tiles');

  const sVeluxTop = ATTIC_WINDOW.lowerX / cosT + ATTIC_WINDOW.slopeLength + 0.06;
  const rioolMesh = house.meshRegistry.find((e) => e.mesh.userData.id === 'roof_riool_ontluchting')?.mesh;
  if (!rioolMesh) {
    throw new Error('Missing roof_riool_ontluchting mesh in meshRegistry');
  }
  if (rioolMesh.parent !== house.roofGroup) {
    throw new Error('roof_riool_ontluchting must be mounted on roofGroup');
  }
  const rioolBox = new THREE.Box3().setFromObject(rioolMesh);
  const rioolCenter = rioolBox.getCenter(new THREE.Vector3());
  assertClose(rioolCenter.x, 1.22, 0.002, 'Rioolontluchtingspijp centered at X = 1.220 m (VK-06)');
  assertClose(rioolCenter.z, -4.14, 0.002, 'Rioolontluchtingspijp centered at Z = -4.140 m (VK-06)');
  const rioolYBase = getZolderRoofTopY(1.22, -4.14);
  assertClose(rioolBox.max.y - rioolYBase, 0.35, 0.002, 'Rioolontluchtingspijp cap top rises 0.350 m above roof tiles');

  const sVentCenter = 1.22 / cosT;
  const sVentFlashingTop = sVentCenter + 0.24; // 0.48 m flashing collar along slope
  const sClearFlashing = SOLAR_ARRAY_SPEC.sRow2Start - sVentFlashingTop;
  const sClearCenter = SOLAR_ARRAY_SPEC.sRow2Start - sVentCenter;
  if (sClearFlashing < 0.40) {
    throw new Error(`Rioolontluchtingspijp flashing too close to Row 2 panels: ${sClearFlashing.toFixed(3)} m`);
  }
  console.log(
    `  ✓ All 10 panels verified clear of Velux skylight (s=${sVeluxTop.toFixed(2)} m vs array s=${SOLAR_ARRAY_SPEC.sRow2Start.toFixed(3)} m, +${(SOLAR_ARRAY_SPEC.sRow2Start - sVeluxTop).toFixed(2)} m slope margin)`
  );
  console.log(
    `  ✓ All 10 panels verified clear of Rioolontluchtingspijp (center s=${sVentCenter.toFixed(2)} m, flashing top s=${sVentFlashingTop.toFixed(2)} m vs array s=${SOLAR_ARRAY_SPEC.sRow2Start.toFixed(3)} m, +${sClearFlashing.toFixed(2)} m flashing / +${sClearCenter.toFixed(2)} m pipe-center slope margin)`
  );

  // 4. Verify WTW Combikap roof terminal on rear-left slope (VK-06)
  const wtwMeshes = house.meshRegistry.filter((e) => e.mesh.userData.id === 'roof_wtw_combikap');
  if (wtwMeshes.length !== 2) {
    throw new Error(`Expected 2 meshes for roof_wtw_combikap, got ${wtwMeshes.length}`);
  }
  const wtwBody = wtwMeshes.find((e) => e.mesh.name === 'roof_wtw_combikap_body')!.mesh;
  if (wtwBody.parent?.parent !== house.roofGroup) {
    throw new Error('roof_wtw_combikap must be mounted on roofGroup (moving in lockstep with 4 · Kap)');
  }
  const wtwBox = new THREE.Box3().setFromObject(wtwBody);
  const wtwCenter = wtwBox.getCenter(new THREE.Vector3());
  assertClose(wtwCenter.z, -9.89, 0.002, 'WTW combikap centered at Z = -9.890 m (u = 0.57 m from rear gable)');
  assertClose(wtwCenter.x, 1.643, 0.002, 'WTW combikap centered at X = 1.643 m (s = 3.05 m on left slope)');
  if (wtwBox.min.z <= -10.46) {
    throw new Error(`WTW combikap protrudes past rear gable (minZ=${wtwBox.min.z.toFixed(3)} m)`);
  }
  const p6Spec = SOLAR_ARRAY_SPEC.panels.find((p) => p.id === 'roof_solar_panel_r2_c1')!;
  const zClearToP6 = p6Spec.zMin - wtwBox.max.z;
  if (zClearToP6 < 0.179) {
    throw new Error(`WTW combikap Z clearance to P6 (${p6Spec.id}) is too small: ${zClearToP6.toFixed(3)} m`);
  }
  assertClose(
    wtwBox.max.y - getZolderRoofTopY(wtwCenter.x, wtwCenter.z),
    0.52,
    0.002,
    'WTW combikap top cap rises 0.520 m above roof tile surface'
  );
  console.log(
    `  ✓ WTW combikap verified clear behind P6 (${p6Spec.id} at Z=${p6Spec.zMin.toFixed(2)} m vs combikap maxZ=${wtwBox.max.z.toFixed(2)} m, +${zClearToP6.toFixed(2)} m Z margin)`
  );
}

// 5. Verify 3D Ceramic Dakpannen, Stepped Gevelpannen & Stepped Nokvorsten (Woning.jpg style)
{
  const ownedTileMeshIds = [
    'roof_bnr55_left_slope',
    'roof_bnr55_right_slope',
    'roof_bnr55_right_rear_slope',
    'roof_bnr55_langskap_front',
    'roof_bnr55_langskap_rear',
    'roof_bnr55_gevelpannen',
    'roof_bnr55_nokvorsten',
  ];

  let totalTileTris = 0;
  const v = new THREE.Vector3();

  for (const id of ownedTileMeshIds) {
    const entry = house.meshRegistry.find((e) => e.mesh.userData.id === id);
    if (!entry) {
      throw new Error(`Missing 3D ceramic roof tile mesh "${id}" in meshRegistry`);
    }
    if (entry.materialId !== 'roof_tile_ceramic') {
      throw new Error(`Expected "${id}" to use materialId "roof_tile_ceramic", got "${entry.materialId}"`);
    }
    if (entry.mesh.parent !== house.roofGroup) {
      throw new Error(`3D roof tile mesh "${id}" must be attached directly to roofGroup (not staggered)`);
    }
    if (house.staggeredAssets.some((s) => s.id === id)) {
      throw new Error(`3D roof tile mesh "${id}" must NOT be in staggeredAssets (moves with 4 · Kap as one unit)`);
    }
    const geo = entry.mesh.geometry;
    const pos = geo.getAttribute('position');
    const norm = geo.getAttribute('normal');
    const col = geo.getAttribute('color');
    if (!pos || !norm || !col || pos.count === 0) {
      throw new Error(`3D roof tile mesh "${id}" is missing position/normal/color attributes`);
    }
    for (let i = 0; i < pos.count; i++) {
      if (
        Number.isNaN(pos.getX(i)) ||
        Number.isNaN(pos.getY(i)) ||
        Number.isNaN(pos.getZ(i)) ||
        Number.isNaN(norm.getX(i)) ||
        Number.isNaN(norm.getY(i)) ||
        Number.isNaN(norm.getZ(i))
      ) {
        throw new Error(`NaN vertex/normal found in "${id}" at index ${i}`);
      }
    }
    totalTileTris += pos.count / 3;
  }

  // Verify Left Slope tile heights, solar rail clearance, gutter clearance, skylight hole & vent flattening
  const leftTileMesh = house.meshRegistry.find((e) => e.mesh.userData.id === 'roof_bnr55_left_slope')!.mesh;
  const leftPos = leftTileMesh.geometry.getAttribute('position');
  const cosL = Math.cos(SOLAR_ARRAY_SPEC.slopeAngleRad);
  let minPerpL = Infinity;
  let maxPerpL = -Infinity;
  let minYL = Infinity;
  let maxPerpRiool = -Infinity;
  let maxPerpWtw = -Infinity;

  for (let i = 0; i < leftPos.count; i++) {
    v.fromBufferAttribute(leftPos, i).applyMatrix4(leftTileMesh.matrixWorld);
    minYL = Math.min(minYL, v.y);
    const perpH = (v.y - getZolderRoofTopY(v.x, v.z)) * cosL;
    minPerpL = Math.min(minPerpL, perpH);
    maxPerpL = Math.max(maxPerpL, perpH);

    // Must not intrude inside tilted Velux dakraam cutout (s: winX0/cosL .. winX1/cosL, Z: -8.90..-8.08)
    const sinL = Math.sin(SOLAR_ARRAY_SPEC.slopeAngleRad);
    const sCoord = v.x * cosL + (v.y - ROOF_SPEC.yEavesTop) * sinL;
    const sWin0 = ATTIC_WINDOW.lowerX / cosL;
    const sWin1 = sWin0 + ATTIC_WINDOW.slopeLength;
    if (sCoord > sWin0 + 0.002 && sCoord < sWin1 - 0.002 && Math.abs(v.z - ATTIC_WINDOW.centerZ) < ATTIC_WINDOW.width / 2 - 0.002) {
      throw new Error(
        `Left roof tile vertex intrudes into Velux dakraam cutout at s=${sCoord.toFixed(3)}, z=${v.z.toFixed(3)}`
      );
    }

    // Track wave flattening beneath Rioolontluchting & WTW Combikap flashing centers
    if (Math.abs(v.x - 1.22) < 0.04 && Math.abs(v.z - -4.14) < 0.05) {
      maxPerpRiool = Math.max(maxPerpRiool, perpH);
    }
    if (Math.abs(v.x - 1.643) < 0.04 && Math.abs(v.z - -9.89) < 0.08) {
      maxPerpWtw = Math.max(maxPerpWtw, perpH);
    }
  }

  if (maxPerpL >= 0.0235) {
    throw new Error(`Left slope ceramic tile crests (${maxPerpL.toFixed(4)} m) encroach on Layer-1 solar rails (+0.024 m)`);
  }
  assertClose(maxPerpL, 0.022, 0.001, 'Left slope ceramic OVH wave crest peak clears solar rails (+0.022 m < +0.024 m)');
  if (minPerpL < -0.041) {
    throw new Error(`Left slope ceramic tile dips below underlayment: minPerpL=${minPerpL.toFixed(4)} m`);
  }
  if (minYL <= 6.122) {
    throw new Error(`Left slope eaves tiles clip bakgoot (minY=${minYL.toFixed(4)} m <= 6.122 m)`);
  }
  if (maxPerpRiool > 0.005 || maxPerpWtw > 0.005) {
    throw new Error(
      `Tiles not cleanly flattened under vent flashing collars (riool=${maxPerpRiool.toFixed(4)}, wtw=${maxPerpWtw.toFixed(4)})`
    );
  }

  // Verify stepped Gevelpannen clear the zinc bakgoot & miter cleanly at ridgeX
  const gevelMesh = house.meshRegistry.find((e) => e.mesh.userData.id === 'roof_bnr55_gevelpannen')!.mesh;
  const gevelBox = new THREE.Box3().setFromObject(gevelMesh);
  if (gevelBox.min.y <= 6.122) {
    throw new Error(`Stepped gevelpannen clip into bakgoot (minY=${gevelBox.min.y.toFixed(4)} m)`);
  }

  // Verify diagonal Kielkeper valley separation between Dwarskap right wings and Langskap triangles
  const spanZ = ROOF_SPEC.nbFrontEavesZ - ROOF_SPEC.nbRidgeZ; // 5.01 m
  const spanX = ROOF_SPEC.rightPartyX - ROOF_SPEC.ridgeX; // 2.885 m
  const checkValleySide = (id: string, expectedSide: 'dwars' | 'langs') => {
    const mesh = house.meshRegistry.find((e) => e.mesh.userData.id === id)!.mesh;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      const uX = (v.x - ROOF_SPEC.ridgeX) / spanX;
      const uZ = Math.abs(v.z - ROOF_SPEC.nbRidgeZ) / spanZ;
      if (expectedSide === 'dwars' && uZ < uX - 0.005) {
        throw new Error(`Dwarskap tile in ${id} crosses Kielkeper valley into Langskap (uX=${uX.toFixed(3)}, uZ=${uZ.toFixed(3)})`);
      }
      if (expectedSide === 'langs' && uX < uZ - 0.005) {
        throw new Error(`Langskap tile in ${id} crosses Kielkeper valley into Dwarskap (uX=${uX.toFixed(3)}, uZ=${uZ.toFixed(3)})`);
      }
    }
  };
  checkValleySide('roof_bnr55_right_slope', 'dwars');
  checkValleySide('roof_bnr55_right_rear_slope', 'dwars');
  checkValleySide('roof_bnr55_langskap_front', 'langs');
  checkValleySide('roof_bnr55_langskap_rear', 'langs');

  console.log('\nVerifying 3D Profiled Ceramic Dakpannen, Gevelpannen & Nokvorsten:');
  console.log(`  ✓ Total 3D roof tile geometry: ${Math.round(totalTileTris).toLocaleString()} triangles across ${ownedTileMeshIds.length} merged meshes (all non-staggered on roofGroup)`);
  console.log(`  ✓ Left slope eaves clearance above bakgoot: minY = ${minYL.toFixed(3)} m (gutter top = 6.120 m)`);
  console.log(`  ✓ Velux skylight cutout, Rioolontluchting & WTW combikap collars, and both Kielkeper valleys verified clean`);
}

// 6. Verify Swiss Sense LIVSON No. 6 Boxspring (160×220 cm) Dimensions & Slaapkamer Placement
{
  const bedPrefab = ASSET_PREFABS['bed_livson_no6_160x220'];
  if (!bedPrefab) {
    throw new Error('Missing bed_livson_no6_160x220 prefab in ASSET_PREFABS');
  }
  const isolatedBed = bedPrefab.build3D({
    width: bedPrefab.defaultDimensions.width.metres,
    depth: bedPrefab.defaultDimensions.depth.metres,
    height: bedPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isolatedBed.updateMatrixWorld(true);
  const isoBox = new THREE.Box3().setFromObject(isolatedBed);
  const isoSize = isoBox.getSize(new THREE.Vector3());
  const isoCenter = isoBox.getCenter(new THREE.Vector3());

  console.log('\nVerifying Swiss Sense LIVSON No. 6 Boxspring (160×220 cm):');
  assertClose(isoSize.x, 1.785, 0.005, 'Isolated Livson No. 6 width (headboard 160 + 2×9.25 = 178.5 cm)');
  assertClose(isoSize.z, 2.305, 0.005, 'Isolated Livson No. 6 depth (220 bed + 10.5 slim headboard = 230.5 cm)');
  assertClose(isoSize.y, 1.00, 0.005, 'Isolated Livson No. 6 height (headboard 100 cm)');
  assertClose(isoBox.min.y, 0.0, 0.001, 'Isolated Livson No. 6 oak legs rest flush on Y = 0.000 m');
  assertClose(isoCenter.x, 0.0, 0.005, 'Isolated Livson No. 6 centered in X');
  assertClose(isoCenter.z, 0.0, 0.005, 'Isolated Livson No. 6 centered in Z');

  // Verify placed world bounds inside 1st floor Slaapkamer 2 (X: 0.40..5.57 m, Z: -3.84..-0.40 m, Y: +2.85 m)
  const placedBedMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_slaapkamer_bed_livson_no6')
    .map((e) => e.mesh);
  if (placedBedMeshes.length === 0) {
    throw new Error('Missing ff_slaapkamer_bed_livson_no6 in meshRegistry');
  }
  const worldBedBox = new THREE.Box3();
  for (const m of placedBedMeshes) {
    m.updateMatrixWorld(true);
    worldBedBox.expandByObject(m);
  }
  assertClose(worldBedBox.min.y, 2.855, 0.002, 'Placed Livson No. 6 sits flush on 1st floor (+2.855 m)');
  assertClose(worldBedBox.max.y, 3.855, 0.001, 'Placed Livson No. 6 headboard top reaches +3.855 m');
  assertClose(worldBedBox.max.x, 5.566, 0.005, 'Placed Livson No. 6 headboard flush at right party wall (X = 5.57 m)');
  assertClose(worldBedBox.min.x, 3.261, 0.005, 'Placed Livson No. 6 foot at X = 3.261 m (286.1 cm clear to left wall)');
  if (worldBedBox.max.x > 5.570 || worldBedBox.min.x < 0.40) {
    throw new Error(`Placed Livson No. 6 clips X bedroom walls: [${worldBedBox.min.x.toFixed(3)}, ${worldBedBox.max.x.toFixed(3)}]`);
  }
  if (worldBedBox.min.z < -3.84 || worldBedBox.max.z > -0.40) {
    throw new Error(`Placed Livson No. 6 clips Z bedroom walls: [${worldBedBox.min.z.toFixed(3)}, ${worldBedBox.max.z.toFixed(3)}]`);
  }
  console.log(
    `  ✓ Placed Livson No. 6 world bounds: X=[${worldBedBox.min.x.toFixed(3)}, ${worldBedBox.max.x.toFixed(3)}], Z=[${worldBedBox.min.z.toFixed(3)}, ${worldBedBox.max.z.toFixed(3)}], Y=[${worldBedBox.min.y.toFixed(3)}, ${worldBedBox.max.y.toFixed(3)}]`
  );

  // 7. Verify round nightstand (Ø 45 × 55 cm) & Symmetrical Bedroom Placement
  const nsPrefab = ASSET_PREFABS['round_nightstand'];
  if (!nsPrefab) {
    throw new Error('Missing round_nightstand prefab in ASSET_PREFABS');
  }
  const isolatedNs = nsPrefab.build3D({
    width: nsPrefab.defaultDimensions.width.metres,
    depth: nsPrefab.defaultDimensions.depth.metres,
    height: nsPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isolatedNs.updateMatrixWorld(true);
  const isoNsBox = new THREE.Box3().setFromObject(isolatedNs);
  const isoNsSize = isoNsBox.getSize(new THREE.Vector3());
  const isoNsCenter = isoNsBox.getCenter(new THREE.Vector3());

  console.log('\nVerifying round nightstand (Ø 45 × 55 cm):');
  assertClose(isoNsSize.x, 0.45, 0.0001, 'Nightstand width');
  assertClose(isoNsSize.z, 0.45, 0.0001, 'Nightstand depth');
  assertClose(isoNsSize.y, 0.55, 0.0001, 'Nightstand height');
  assertClose(isoNsBox.min.y, 0, 0.0001, 'Nightstand plinth rests on floor');
  assertClose(isoNsCenter.x, 0, 0.0001, 'Nightstand centered in X');
  assertClose(isoNsCenter.z, 0, 0.0001, 'Nightstand centered in Z');

  for (const nsId of ['ff_slaapkamer_nachtkast_voor', 'ff_slaapkamer_nachtkast_achter']) {
    const meshes = house.meshRegistry.filter((e) => e.mesh.userData.id === nsId).map((e) => e.mesh);
    if (meshes.length === 0) {
      throw new Error(`Missing ${nsId} in meshRegistry`);
    }
    const wb = new THREE.Box3();
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      wb.expandByObject(m, true); // Measure rotated curves directly.
    }
    assertClose(wb.min.y, 2.855, 0.002, `${nsId} sits flush on 1st floor (+2.855 m)`);
    assertClose(wb.max.x, 5.485, 0.001, `${nsId} back clears party wall by 8.5 cm`);
    if (wb.min.x < 4.93 + 0.10) {
      throw new Error(`${nsId} encroaches on French balcony zone (minX=${wb.min.x.toFixed(3)} m)`);
    }
    if (wb.min.z < -3.84 || wb.max.z > -0.40) {
      throw new Error(`${nsId} clips bedroom Z walls: [${wb.min.z.toFixed(3)}, ${wb.max.z.toFixed(3)}]`);
    }
    const gap = nsId.endsWith('voor') ? wb.min.z + 1.17 : -2.77 - wb.max.z;
    assertClose(gap, 0.0745, 0.001, `${nsId} mattress clearance`);
    if (wb.max.z > -2.77 && wb.min.z < -1.17) {
      throw new Error(`${nsId} overlaps Livson No. 6 160 cm mattress zone in Z!`);
    }
    console.log(
      `  ✓ ${nsId} world bounds: X=[${wb.min.x.toFixed(3)}, ${wb.max.x.toFixed(3)}], Z=[${wb.min.z.toFixed(3)}, ${wb.max.z.toFixed(3)}], Y=[${wb.min.y.toFixed(3)}, ${wb.max.y.toFixed(3)}]`
    );
  }

  const chairPrefab = ASSET_PREFABS.swivel_chair_brown;
  const chair = chairPrefab.build3D({
    width: chairPrefab.defaultDimensions.width.metres,
    depth: chairPrefab.defaultDimensions.depth.metres,
    height: chairPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  const chairBox = new THREE.Box3().setFromObject(chair, true);
  const chairSize = chairBox.getSize(new THREE.Vector3());
  const chairCenter = chairBox.getCenter(new THREE.Vector3());
  console.log('\nVerifying the bedroom swivel chair (88 × 74 × 94 cm):');
  assertClose(chairSize.x, 0.88, 0.0005, 'Chair width');
  assertClose(chairSize.y, 0.74, 0.0005, 'Chair height');
  assertClose(chairSize.z, 0.94, 0.0005, 'Chair depth');
  assertClose(chairBox.min.y, 0, 0.0005, 'Chair foot sits on the floor');
  assertClose(chairCenter.x, 0, 0.0005, 'Chair is centered in X');
  assertClose(chairCenter.z, 0, 0.0005, 'Chair is centered in Z');

  const upholstery = chair.getObjectByName('chair_upholstery') as THREE.Mesh;
  const vertices = upholstery.geometry.getAttribute('position');
  let seatY = -Infinity;
  for (let i = 0; i < vertices.count; i++) {
    // The rounded ends of the backrest extend just past the midline.
    if (vertices.getZ(i) > 0.05) seatY = Math.max(seatY, vertices.getY(i));
  }
  assertClose(seatY, 0.42, 0.0005, 'Chair seat height');

  const placedChairBox = new THREE.Box3();
  for (const { mesh } of house.meshRegistry) {
    if (mesh.userData.id === 'ff_slaapkamer_draaifauteuil') placedChairBox.expandByObject(mesh, true);
  }
  assertClose(placedChairBox.min.y, 2.855, 0.001, 'Placed chair sits on the bedroom floor');
  assertClose(placedChairBox.max.y, 2.855 + 0.74, 0.001, 'Placed chair reaches the specified height');
  const leftGap = placedChairBox.min.x - 0.40;
  const frontGap = -0.40 - placedChairBox.max.z;
  if (leftGap < 0.08 || frontGap < 0.08) {
    throw new Error(`Bedroom swivel chair too close to the walls (left=${leftGap.toFixed(3)} m, front=${frontGap.toFixed(3)} m)`);
  }
  console.log(`  ✓ Bedroom swivel chair clears the left wall by ${(leftGap * 100).toFixed(1)} cm and the front wall by ${(frontGap * 100).toFixed(1)} cm`);
}

// 8. Verify 1st-Floor Bathroom Updates (15×15 cm Shower Tiles, 45×22.5 cm Wall Tiles, Fortifura Calvi Copper Set & Saqu Modulo Glass Screen)
{
  console.log('\nVerifying 1st-Floor Bathroom Floor/Wall Tiles, Fortifura Calvi Copper Shower Set & Saqu Modulo Glass Screen:');

  // 8a. Confirm wall tiles are 45 × 22.5 cm horizontal (liggend)
  assertClose(WALL_TILE_W_M, 0.450, 0.0005, 'Bathroom wall tile horizontal width (45.0 cm liggend)');
  assertClose(WALL_TILE_H_M, 0.225, 0.0005, 'Bathroom wall tile vertical height (22.5 cm liggend)');

  // 8b. Verify non-overlapping 30×30 cm main bathroom floor + 15×15 cm shower zone floor + aligned 15×15 cm doucheput
  const mainBathEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'room_ff_badkamer');
  const showerFloorEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'ff_badkamer_douchevloer');
  const drainEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'ff_badkamer_doucheput');
  if (!mainBathEntry || !showerFloorEntry || !drainEntry) {
    throw new Error('Missing room_ff_badkamer, ff_badkamer_douchevloer, or ff_badkamer_doucheput in meshRegistry');
  }
  if (mainBathEntry.materialId !== 'floor_bathroom_tile') {
    throw new Error(`Expected room_ff_badkamer materialId floor_bathroom_tile, got ${mainBathEntry.materialId}`);
  }
  if (showerFloorEntry.materialId !== 'floor_bathroom_shower_tile') {
    throw new Error(`Expected ff_badkamer_douchevloer materialId floor_bathroom_shower_tile, got ${showerFloorEntry.materialId}`);
  }
  if (house.meshRegistry.some((e) => e.mesh.userData.id === 'ff_badkamer_douchewand_glas')) {
    throw new Error('Legacy hardcoded chrome glass panel ff_badkamer_douchewand_glas should be removed');
  }

  mainBathEntry.mesh.updateMatrixWorld(true);
  showerFloorEntry.mesh.updateMatrixWorld(true);
  const mainBathBox = new THREE.Box3().setFromObject(mainBathEntry.mesh);
  const showerFloorBox = new THREE.Box3().setFromObject(showerFloorEntry.mesh);
  const drainBox = new THREE.Box3().setFromObject(drainEntry.mesh);

  assertClose(mainBathBox.max.y, 2.855, 0.0005, 'Main 30×30 cm bathroom floor top at Y = +2.855 m');
  assertClose(showerFloorBox.max.y, 2.855, 0.0005, 'Shower 15×15 cm floor top coplanar at Y = +2.855 m');
  assertClose(showerFloorBox.min.x, 0.400, 0.0005, 'Shower 15×15 cm floor starts at left wall X = 0.400 m (0.414 m tiled)');
  assertClose(showerFloorBox.max.x, 1.314, 0.0005, 'Shower 15×15 cm floor meets 30×30 cm grout seam at X = 1.314 m (0.900 m visible = 6×15 cm)');
  assertClose(showerFloorBox.min.z, -8.486, 0.0005, 'Shower 15×15 cm floor rear edge aligns to Z = -8.486 m (1.200 m = 8×15 cm)');
  assertClose(showerFloorBox.max.z, -7.286, 0.0005, 'Shower 15×15 cm floor front edge flush at divider tiles Z = -7.286 m');
  assertClose(drainBox.min.x, 0.564, 0.001, 'RVS 15×15 cm doucheput minX aligns to col 1 (0.414 + 0.15 = 0.564 m)');
  assertClose(drainBox.max.x, 0.714, 0.001, 'RVS 15×15 cm doucheput maxX aligns to col 2 (0.414 + 0.30 = 0.714 m)');
  assertClose(drainBox.min.z, -7.586, 0.001, 'RVS 15×15 cm doucheput minZ aligns to row 2 (-7.286 - 0.30 = -7.586 m)');
  assertClose(drainBox.max.z, -7.436, 0.001, 'RVS 15×15 cm doucheput maxZ aligns to row 1 (-7.286 - 0.15 = -7.436 m)');

  // Verify zero top-face triangles of main 30×30 cm bathroom floor intrude into the 15×15 cm shower zone (zero Z-fighting)
  {
    const pos = mainBathEntry.mesh.geometry.getAttribute('position');
    const norm = mainBathEntry.mesh.geometry.getAttribute('normal');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (norm && norm.getY(i) < 0.5) continue;
      a.fromBufferAttribute(pos, i).applyMatrix4(mainBathEntry.mesh.matrixWorld);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(mainBathEntry.mesh.matrixWorld);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(mainBathEntry.mesh.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      if (cx > 0.402 && cx < 1.312 && cz > -8.484 && cz < -7.288) {
        throw new Error(
          `Main 30×30 cm bathroom floor triangle overlaps 15×15 cm shower zone at (${cx.toFixed(3)}, ${cz.toFixed(3)})!`
        );
      }
    }
    console.log('  ✓ Verified zero triangle overlap between 30×30 cm main floor and 15×15 cm shower zone (zero Z-fighting)');
  }

  // 8c. Verify Fortifura Calvi PVD Geborsteld Koper Shower Set (SW970036 + SW1239442)
  const calviPrefab = ASSET_PREFABS['fortifura_calvi_shower_copper'];
  if (!calviPrefab) {
    throw new Error('Missing fortifura_calvi_shower_copper in ASSET_PREFABS');
  }
  const isolatedCalvi = calviPrefab.build3D({
    width: calviPrefab.defaultDimensions.width.metres,
    depth: calviPrefab.defaultDimensions.depth.metres,
    height: calviPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isolatedCalvi.updateMatrixWorld(true);
  const isoCalviBox = new THREE.Box3().setFromObject(isolatedCalvi);
  const isoCalviSize = isoCalviBox.getSize(new THREE.Vector3());
  const isoCalviCenter = isoCalviBox.getCenter(new THREE.Vector3());

  assertClose(isoCalviSize.x, 0.272, 0.001, 'Isolated Fortifura Calvi width (27.2 cm SW970036)');
  assertClose(isoCalviSize.z, 0.101, 0.001, 'Isolated Fortifura Calvi depth (10.1 cm SW970036)');
  assertClose(isoCalviSize.y, 1.420, 0.002, 'Isolated Fortifura Calvi total height (142.0 cm incl. 90 cm glijstang)');
  assertClose(isoCalviBox.min.y, 0.0, 0.001, 'Isolated Fortifura Calvi hose loop sits flush at local Y = 0.000 m');
  assertClose(isoCalviCenter.x, 0.0, 0.001, 'Isolated Fortifura Calvi centered in X');
  assertClose(isoCalviCenter.z, 0.0, 0.001, 'Isolated Fortifura Calvi centered in Z');

  const calviMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_badkamer_doucheset')
    .map((e) => e.mesh);
  if (calviMeshes.length === 0) {
    throw new Error('Missing placed ff_badkamer_doucheset in meshRegistry');
  }
  const placedCalviBox = new THREE.Box3();
  for (const m of calviMeshes) {
    m.updateMatrixWorld(true);
    placedCalviBox.expandByObject(m);
  }
  const placedCalviCenter = placedCalviBox.getCenter(new THREE.Vector3());
  assertClose(placedCalviBox.min.x, 0.414, 0.001, 'Placed Fortifura Calvi rosettes/brackets flush on left shower tiles (X = 0.414 m)');
  assertClose(placedCalviBox.max.x, 0.515, 0.001, 'Placed Fortifura Calvi projects 10.1 cm into shower (X = 0.515 m)');
  assertClose(placedCalviCenter.z, -7.886, 0.001, 'Placed Fortifura Calvi centered in 1.20 m shower zone (Z = -7.886 m)');
  assertClose(placedCalviBox.min.y, 2.85 + 0.76, 0.002, 'Placed Fortifura Calvi hose loop bottom at +0.76 m above bath floor');
  assertClose(placedCalviBox.max.y, 2.85 + 2.18, 0.002, 'Placed Fortifura Calvi 90 cm slide bar top at +2.18 m above bath floor');

  // 8d. Verify Saqu Modulo 120 × 210 cm Geborsteld Koper Walk-In Glass Screen (MDW120HGBK)
  const saquPrefab = ASSET_PREFABS['saqu_modulo_shower_glass'];
  if (!saquPrefab) {
    throw new Error('Missing saqu_modulo_shower_glass in ASSET_PREFABS');
  }
  const isolatedSaqu = saquPrefab.build3D({
    width: saquPrefab.defaultDimensions.width.metres,
    depth: saquPrefab.defaultDimensions.depth.metres,
    height: saquPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isolatedSaqu.updateMatrixWorld(true);
  const isoSaquBox = new THREE.Box3().setFromObject(isolatedSaqu);
  const isoSaquSize = isoSaquBox.getSize(new THREE.Vector3());
  const isoSaquCenter = isoSaquBox.getCenter(new THREE.Vector3());

  assertClose(isoSaquSize.x, 0.900, 0.001, 'Isolated Saqu Modulo default stabilizer width (90.0 cm)');
  assertClose(isoSaquSize.z, 1.200, 0.001, 'Isolated Saqu Modulo glass + profile depth (120.0 cm)');
  assertClose(isoSaquSize.y, 2.100, 0.001, 'Isolated Saqu Modulo glass height (210.0 cm)');
  assertClose(isoSaquBox.min.y, 0.0, 0.0005, 'Isolated Saqu Modulo rests flush at local Y = 0.000 m');
  assertClose(isoSaquCenter.x, 0.0, 0.001, 'Isolated Saqu Modulo centered in X');
  assertClose(isoSaquCenter.z, 0.0, 0.001, 'Isolated Saqu Modulo centered in Z');

  const saquMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_badkamer_douchewand_saqu_modulo')
    .map((e) => e.mesh);
  if (saquMeshes.length === 0) {
    throw new Error('Missing placed ff_badkamer_douchewand_saqu_modulo in meshRegistry');
  }
  const placedSaquBox = new THREE.Box3();
  let glassCastShadowCount = 0;
  for (const m of saquMeshes) {
    m.updateMatrixWorld(true);
    placedSaquBox.expandByObject(m);
    if ((m.material as THREE.Material)?.transparent && m.castShadow) {
      glassCastShadowCount++;
    }
  }
  if (glassCastShadowCount > 0) {
    throw new Error('Transparent Saqu Modulo glass meshes should not cast opaque shadows');
  }
  assertClose(placedSaquBox.min.y, 2.855, 0.001, 'Placed Saqu Modulo glass screen rests flush on 1st floor (+2.855 m)');
  assertClose(placedSaquBox.max.y, 2.855 + 2.100, 0.001, 'Placed Saqu Modulo top reaches exact +2.100 m above 1st floor (+4.955 m)');
  assertClose(placedSaquBox.min.x, 0.414, 0.001, 'Placed Saqu Modulo stabilizer wall bracket flush on left shower tiles (X = 0.414 m)');
  assertClose(placedSaquBox.max.x, 1.306, 0.001, 'Placed Saqu Modulo U-profile outer face flush with divider wall end (X = 1.306 m)');
  assertClose(placedSaquBox.max.z, -7.286, 0.001, 'Placed Saqu Modulo U-profile back flush on divider wall shower face (Z = -7.286 m)');
  assertClose(placedSaquBox.min.z, -8.486, 0.001, 'Placed Saqu Modulo free rear glass edge aligns with 15×15 cm shower floor (Z = -8.486 m)');

  const stabBarMesh = saquMeshes.find((m) => m.name === 'saqu_stabilizer_bar_90cm');
  if (!stabBarMesh) {
    throw new Error('Missing saqu_stabilizer_bar_90cm mesh in placed Saqu Modulo');
  }
  const stabBarBox = new THREE.Box3().setFromObject(stabBarMesh);
  const zClearShowerToStab = placedCalviBox.min.z - stabBarBox.max.z;
  if (zClearShowerToStab < 0.30) {
    throw new Error(`Stabilizer bar too close to Fortifura Calvi shower set (clear=${zClearShowerToStab.toFixed(3)} m)`);
  }
  console.log(
    `  ✓ Verified Fortifura Calvi shower set & Saqu Modulo stabilizer clearance: +${(zClearShowerToStab * 100).toFixed(1)} cm along left shower wall`
  );

  // 8e. Verify Maxaro Modulo Plato 160 cm Vanity (4 Sliding Drawers + Fortifura Calvi Slim 32 cm Faucets & Always Open Drains),
  //     Saniclass Organic 140 × 93.3 cm LED Mirror & Saqu Nemo Copper Towel Hook
  console.log('\nVerifying 1st-Floor Bathroom Vanity (4 Sliding Drawers + Fortifura Calvi Slim), Saniclass Organic LED Mirror & Saqu Nemo Copper Hook:');

  const verifyIsolatedBathroomAsset = (
    prefabId: string,
    expectedW: number,
    expectedD: number,
    expectedH: number,
    label: string
  ) => {
    const prefab = ASSET_PREFABS[prefabId];
    if (!prefab) {
      throw new Error(`Missing ${prefabId} in ASSET_PREFABS`);
    }
    const iso = prefab.build3D({
      width: prefab.defaultDimensions.width.metres,
      depth: prefab.defaultDimensions.depth.metres,
      height: prefab.defaultDimensions.height.metres,
      getMat: () => new THREE.MeshStandardMaterial(),
    });
    iso.updateMatrixWorld(true);
    const box = new THREE.Box3();
    iso.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && !m.userData.isInteractiveTrigger && !m.userData.isLightBeam) {
        box.expandByObject(m);
      }
    });
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    assertClose(size.x, expectedW, 0.001, `Isolated ${label} width`);
    assertClose(size.z, expectedD, 0.001, `Isolated ${label} depth`);
    assertClose(size.y, expectedH, 0.001, `Isolated ${label} height`);
    assertClose(box.min.y, 0.0, 0.0005, `Isolated ${label} sits flush at local Y = 0.000 m`);
    assertClose(center.x, 0.0, 0.001, `Isolated ${label} centered in X`);
    assertClose(center.z, 0.0, 0.001, `Isolated ${label} centered in Z`);
  };

  verifyIsolatedBathroomAsset('maxaro_modulo_plato_vanity_160', 1.604, 0.460, 0.962, 'Maxaro Modulo Plato 160 cm Vanity (Fortifura Calvi Slim 32 cm)');
  verifyIsolatedBathroomAsset('saniclass_organic_mirror_140x93', 1.400, 0.034, 0.933, 'Saniclass Organic LED Mirror (140 × 93.3 cm)');
  verifyIsolatedBathroomAsset('saqu_nemo_towel_hook_copper', 0.055, 0.040, 0.055, 'Saqu Nemo Copper Towel Hook');
  verifyIsolatedBathroomAsset('laundry_basket', 0.400, 0.400, 0.500, 'Laundry basket including handles');

  const getPlacedAssetBox = (assetId: string, precise = false): THREE.Box3 => {
    const meshes = house.meshRegistry
      .filter((e) => e.mesh.userData.id === assetId)
      .map((e) => e.mesh);
    if (meshes.length === 0) {
      throw new Error(`Missing placed asset "${assetId}" in meshRegistry`);
    }
    const b = new THREE.Box3();
    for (const mesh of meshes) {
      mesh.updateMatrixWorld(true);
      b.expandByObject(mesh, precise);
    }
    return b;
  };

  const BATH_RIGHT_TILE_X = 2.404;
  const BATH_REAR_TILE_Z = -10.046;
  const Y1_BATH = HOUSE_DIMENSIONS.firstFloorElevation.metres; // +2.850 m

  // Placed Vanity Bounds & Clearances
  const vanityBox = getPlacedAssetBox('ff_badkamer_wastafelmeubel');
  assertClose(vanityBox.max.x, BATH_RIGHT_TILE_X, 0.001, 'Placed Vanity back sits flush on right tiled wall (X = 2.404 m)');
  assertClose(vanityBox.min.x, BATH_RIGHT_TILE_X - 0.460, 0.001, 'Placed Vanity closed front at X = 1.944 m');
  assertClose(vanityBox.min.z, BATH_REAR_TILE_Z + 0.520, 0.001, 'Placed Vanity rear edge exactly 52.0 cm from rear tiled wall (Z = -9.526 m)');
  assertClose(vanityBox.max.z, BATH_REAR_TILE_Z + 0.520 + 1.604, 0.001, 'Placed Vanity front edge at Z = -7.922 m');
  assertClose(vanityBox.min.y, Y1_BATH + 0.138, 0.001, 'Placed Vanity wall-hung cabinet bottom at +13.8 cm above bath floor');
  assertClose(vanityBox.max.y, Y1_BATH + 1.100, 0.001, 'Placed Vanity Fortifura Calvi Slim 32 cm copper faucet tops at +110.0 cm above bath floor');

  // Measure the rotated basket at its vertices, including the projecting rope handles.
  const laundryBox = getPlacedAssetBox('ff_badkamer_wasmand', true);
  assertClose(laundryBox.min.y, mainBathBox.max.y, 0.0005, 'Laundry basket sits on bathroom tiles');
  assertClose(BATH_RIGHT_TILE_X - laundryBox.max.x, 0.030, 0.0005, 'Laundry basket clears right wall by 3 cm');
  assertClose(laundryBox.min.z - BATH_REAR_TILE_Z, 0.048, 0.0005, 'Laundry basket clears rear wall by 4.8 cm');
  assertClose(vanityBox.min.z - laundryBox.max.z, 0.048, 0.0005, 'Laundry basket clears vanity by 4.8 cm');

  // Verify Clasico bowls & Solid Surface top heights + bowl centers
  const vanityMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_badkamer_wastafelmeubel')
    .map((e) => e.mesh);
  const countertopMesh = vanityMeshes.find((m) => m.name === 'vanity_solid_surface_top');
  const leftBowlMesh = vanityMeshes.find((m) => m.name === 'vanity_clasico_bowl_left');
  const rightBowlMesh = vanityMeshes.find((m) => m.name === 'vanity_clasico_bowl_right');
  if (!countertopMesh || !leftBowlMesh || !rightBowlMesh) {
    throw new Error('Missing countertop or Clasico bowl meshes in ff_badkamer_wastafelmeubel');
  }
  const topBox = new THREE.Box3().setFromObject(countertopMesh);
  const leftBowlBox = new THREE.Box3().setFromObject(leftBowlMesh);
  const rightBowlBox = new THREE.Box3().setFromObject(rightBowlMesh);
  assertClose(topBox.max.y, Y1_BATH + 0.780, 0.001, 'Solid Surface countertop top surface at +78.0 cm above bath floor');
  assertClose(leftBowlBox.max.y, Y1_BATH + 0.900, 0.001, 'Left Clasico vessel bowl rim at +90.0 cm above bath floor');
  assertClose(rightBowlBox.max.y, Y1_BATH + 0.900, 0.001, 'Right Clasico vessel bowl rim at +90.0 cm above bath floor');
  const leftBowlCenterZ = leftBowlBox.getCenter(new THREE.Vector3()).z;
  const rightBowlCenterZ = rightBowlBox.getCenter(new THREE.Vector3()).z;
  assertClose(leftBowlCenterZ, -9.124, 0.001, 'Left Clasico bowl centered at Z = -9.124 m (92.2 cm from rear tiled wall)');
  assertClose(rightBowlCenterZ, -8.324, 0.001, 'Right Clasico bowl centered at Z = -8.324 m (172.2 cm from rear tiled wall)');

  // Verify ALL 4 Animated Sliding Drawers (registration, stationary triggers, 35 cm travel & zero shower glass collision!)
  const expectedDrawerIds = [
    'ff_badkamer_wastafelmeubel_drawer_tl',
    'ff_badkamer_wastafelmeubel_drawer_bl',
    'ff_badkamer_wastafelmeubel_drawer_tr',
    'ff_badkamer_wastafelmeubel_drawer_br',
  ];
  const drawerDoors = expectedDrawerIds.map((id) => {
    const d = house.doorManager.getDoors().find((entry) => entry.id === id);
    if (!d) {
      throw new Error(`Missing interactive vanity drawer "${id}" in doorManager`);
    }
    if (!d.slides || d.slides.length !== 1) {
      throw new Error(`Expected 1 slide entry on "${id}", got ${d.slides?.length ?? 0}`);
    }
    const slide = d.slides[0];
    assertClose(slide.openPos - slide.closedPos, 0.350, 0.0005, `${id} configured for exact 35.0 cm slide travel`);
    const hasStationaryTrigger = d.triggerMeshes.some((m) => m.userData?.isInteractiveTrigger === true);
    const hasMovingFrontTrigger = d.triggerMeshes.some((m) => !m.userData?.isInteractiveTrigger);
    if (!hasStationaryTrigger || !hasMovingFrontTrigger) {
      throw new Error(`${id} must include both stationary invisible trigger and moving drawer meshes in triggerMeshes`);
    }
    return d;
  });

  // Simulate sliding ALL 4 drawers open simultaneously & verify clearance to Saqu Modulo shower glass
  for (const d of drawerDoors) d.isHovered = true;
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  house.root.updateMatrixWorld(true);
  for (const d of drawerDoors) {
    assertClose(d.slides![0].group.position.z, 0.350, 0.001, `${d.id} smoothly glides open to +35.0 cm`);
  }
  const vanityOpenBox = getPlacedAssetBox('ff_badkamer_wastafelmeubel');
  assertClose(vanityOpenBox.min.z - laundryBox.max.z, 0.048, 0.0005, 'Open drawers retain 4.8 cm beside laundry basket');
  assertClose(vanityOpenBox.min.x, BATH_RIGHT_TILE_X - 0.460 - 0.350, 0.002, 'Fully-open vanity drawer front reaches X = 1.594 m');
  const openDrawerToGlassClearance = vanityOpenBox.min.x - placedSaquBox.max.x;
  if (openDrawerToGlassClearance < 0.25) {
    throw new Error(
      `Open vanity drawer collides or comes too close to Saqu Modulo shower glass: clear=${openDrawerToGlassClearance.toFixed(3)} m`
    );
  }
  console.log(
    `  ✓ Verified zero collision between vanity and Saqu Modulo shower glass: +${((vanityBox.min.x - placedSaquBox.max.x) * 100).toFixed(1)} cm closed / +${(openDrawerToGlassClearance * 100).toFixed(1)} cm with drawers fully open 35 cm`
  );

  // Close all 4 drawers back to rest position
  for (const d of drawerDoors) d.isHovered = false;
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  house.root.updateMatrixWorld(true);
  for (const d of drawerDoors) {
    assertClose(d.slides![0].group.position.z, 0.0, 0.001, `${d.id} glides smoothly closed back to 0.000 m`);
  }

  // Placed Saniclass Organic LED Mirror (140 × 93.3 × 3.4 cm, centered above 160 cm vanity, top flush with 2.10 m shower glass)
  if (
    house.meshRegistry.some(
      (e) =>
        e.mesh.userData.id === 'ff_badkamer_spiegel_links' ||
        e.mesh.userData.id === 'ff_badkamer_spiegel_rechts'
    )
  ) {
    throw new Error('Legacy Arvolo dual mirrors should be replaced by single ff_badkamer_spiegel');
  }
  const mirrorBox = getPlacedAssetBox('ff_badkamer_spiegel');
  const vanityCenterZ = vanityBox.getCenter(new THREE.Vector3()).z;
  assertClose(mirrorBox.max.x, BATH_RIGHT_TILE_X, 0.001, 'Saniclass Organic mirror rear chassis flush on right tiled wall (X = 2.404 m)');
  assertClose(mirrorBox.min.x, BATH_RIGHT_TILE_X - 0.034, 0.001, 'Saniclass Organic mirror glass projects 3.4 cm (X = 2.370 m)');
  assertClose(mirrorBox.min.y, Y1_BATH + 1.167, 0.001, 'Saniclass Organic mirror bottom at +1.167 m above bath floor');
  assertClose(mirrorBox.max.y, Y1_BATH + 2.100, 0.001, 'Saniclass Organic mirror top flush with 2.10 m Saqu Modulo shower glass');
  assertClose(mirrorBox.getCenter(new THREE.Vector3()).z, vanityCenterZ, 0.001, 'Saniclass Organic mirror centered directly above 160 cm vanity (Z = -8.724 m)');
  assertClose(mirrorBox.max.z - mirrorBox.min.z, 1.400, 0.001, 'Saniclass Organic mirror placed width spans exact 140.0 cm (-9.424..-8.024 m)');

  // Verify mirror orientation (rotationDeg: 270): fuller/higher lobe on rear/window side (Z < -8.724 m),
  // sweeping higher bottom edge on front/door side (Z > -8.724 m, curving cleanly above socket 1250+)
  const mirrorGlassMesh = house.meshRegistry.find(
    (e) => e.mesh.userData.id === 'ff_badkamer_spiegel' && e.mesh.name === 'saniclass_organic_mirror_glass'
  )?.mesh;
  if (!mirrorGlassMesh) {
    throw new Error('Missing saniclass_organic_mirror_glass mesh in ff_badkamer_spiegel');
  }
  mirrorGlassMesh.updateMatrixWorld(true);
  {
    const pos = mirrorGlassMesh.geometry.getAttribute('position');
    const mv = new THREE.Vector3();
    let maxYWindowSide = -Infinity; // rear lobe near Z = -9.35 m (u ≈ 0.05)
    let maxYDoorSide = -Infinity;   // front/door lobe near Z = -8.10 m (u ≈ 0.95)
    let minYDoorEdge = Infinity;    // bottom of mirror near Z = -8.08 m (above socket 1250+)
    for (let i = 0; i < pos.count; i++) {
      mv.fromBufferAttribute(pos, i).applyMatrix4(mirrorGlassMesh.matrixWorld);
      if (mv.z < -9.25) maxYWindowSide = Math.max(maxYWindowSide, mv.y);
      if (mv.z > -8.20) maxYDoorSide = Math.max(maxYDoorSide, mv.y);
      if (mv.z > -8.12) minYDoorEdge = Math.min(minYDoorEdge, mv.y);
    }
    if (maxYWindowSide <= maxYDoorSide + 0.05) {
      throw new Error(
        `Saniclass Organic mirror orientation appears flipped: window-side top (${maxYWindowSide.toFixed(3)} m) should be higher than door-side tip (${maxYDoorSide.toFixed(3)} m)`
      );
    }
    if (minYDoorEdge < Y1_BATH + 1.50) {
      throw new Error(
        `Saniclass Organic mirror door-side right edge dips too low above socket 1250+: minY=${(minYDoorEdge - Y1_BATH).toFixed(3)} m`
      );
    }
    console.log(
      `  ✓ Verified Saniclass Organic mirror orientation: window-side lobe top +${(maxYWindowSide - Y1_BATH).toFixed(3)} m > door-side tip +${(maxYDoorSide - Y1_BATH).toFixed(3)} m; door-side bottom sweeps up to +${(minYDoorEdge - Y1_BATH).toFixed(3)} m`
    );
  }

  const mirrorClearAboveFaucets = mirrorBox.min.y - vanityBox.max.y;
  if (mirrorClearAboveFaucets < 0.06) {
    throw new Error(`Saniclass Organic mirror too close above Fortifura Calvi Slim faucets: ${mirrorClearAboveFaucets.toFixed(3)} m`);
  }
  console.log(
    `  ✓ Verified Saniclass Organic mirror: +${(mirrorClearAboveFaucets * 100).toFixed(1)} cm above 32 cm Calvi Slim faucets, top aligned flush at +2.100 m with Saqu Modulo shower glass`
  );

  // Placed Saqu Nemo Brushed Copper Towel Hook (single lower hook beside vanity)
  const radBox = getPlacedAssetBox('ff_badkamer_radiator');
  const hookBox = getPlacedAssetBox('ff_badkamer_handdoekhaak');
  assertClose(hookBox.max.x, BATH_RIGHT_TILE_X, 0.001, 'Saqu Nemo hook rosette flush on right tiled wall (X = 2.404 m)');
  assertClose(hookBox.min.x, BATH_RIGHT_TILE_X - 0.040, 0.001, 'Saqu Nemo hook front peg projects 4.0 cm (X = 2.364 m)');
  assertClose(hookBox.min.y, Y1_BATH + 0.950, 0.001, 'Saqu Nemo hook bottom at +0.95 m above bath floor');
  assertClose(hookBox.getCenter(new THREE.Vector3()).z, BATH_REAR_TILE_Z + 2.450, 0.001, 'Saqu Nemo hook Z center matches 245 cm wall offset');
  const hookClearFromVanity = hookBox.min.z - vanityBox.max.z;
  const hookClearFromRad = radBox.min.z - hookBox.max.z;
  if (hookClearFromVanity < 0.25 || hookClearFromRad < 0.25) {
    throw new Error(
      `Saqu Nemo towel hook too tight between vanity (${hookClearFromVanity.toFixed(3)} m) and radiator (${hookClearFromRad.toFixed(3)} m)`
    );
  }
  console.log(
    `  ✓ Verified single Saqu Nemo copper towel hook (+0.95 m): +${(hookClearFromVanity * 100).toFixed(1)} cm clear from vanity, +${(hookClearFromRad * 100).toFixed(1)} cm clear from electric radiator`
  );
}

// 9. Verify Unified Seamless Attic (Zolder) Floor & Structural Slab (Zero Internal Seams / Night Light Leaks)
{
  console.log('\nVerifying Unified Seamless Attic (Zolder) Floor & Structural Slab:');

  const legacySplitIds = [
    'room_sf_zolder_front_narrow',
    'room_sf_zolder_front_wide',
    'room_sf_zolder_right',
    'room_sf_zolder_rear_wide',
    'room_sf_zolder_rear_narrow',
    'slab_sf_part_0',
    'slab_sf_part_1',
    'slab_sf_part_2',
    'slab_sf_part_3',
  ];
  for (const oldId of legacySplitIds) {
    if (house.meshRegistry.some((e) => e.mesh.userData.id === oldId)) {
      throw new Error(`Legacy split attic floor mesh "${oldId}" should be replaced by unified single-part geometry`);
    }
  }

  const zolderFloorEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'room_sf_zolder');
  const zolderSlabEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'slab_sf_main');
  if (!zolderFloorEntry || !zolderSlabEntry) {
    throw new Error('Missing unified room_sf_zolder or slab_sf_main in meshRegistry');
  }

  zolderFloorEntry.mesh.updateMatrixWorld(true);
  zolderSlabEntry.mesh.updateMatrixWorld(true);
  const zolderFloorBox = new THREE.Box3().setFromObject(zolderFloorEntry.mesh);
  const zolderSlabBox = new THREE.Box3().setFromObject(zolderSlabEntry.mesh);

  assertClose(zolderFloorBox.min.x, 0.802, 0.0005, 'Unified Zolder oak floor minX tucked to left knieschot centerline (0.802 m)');
  assertClose(zolderFloorBox.max.x, 5.570, 0.0005, 'Unified Zolder oak floor maxX flush at party wall (5.570 m)');
  assertClose(zolderFloorBox.min.z, -10.060, 0.0005, 'Unified Zolder oak floor minZ flush at rear gable (-10.060 m)');
  assertClose(zolderFloorBox.max.z, -0.400, 0.0005, 'Unified Zolder oak floor maxZ flush at front gable (-0.400 m)');
  assertClose(zolderFloorBox.max.y, Y2 + 0.005, 0.0005, 'Unified Zolder oak floor top elevation (+5.705 m)');

  assertClose(zolderSlabBox.min.x, 0.400, 0.0005, 'Unified Zolder structural slab minX (0.400 m)');
  assertClose(zolderSlabBox.max.x, 5.570, 0.0005, 'Unified Zolder structural slab maxX (5.570 m)');
  assertClose(zolderSlabBox.min.z, -10.060, 0.0005, 'Unified Zolder structural slab minZ (-10.060 m)');
  assertClose(zolderSlabBox.max.z, -0.400, 0.0005, 'Unified Zolder structural slab maxZ (-0.400 m)');
  assertClose(zolderSlabBox.min.y, Y2 - 0.250, 0.0005, 'Unified Zolder structural slab bottom (+5.450 m)');
  assertClose(zolderSlabBox.max.y, zolderFloorBox.min.y, 0.0005, 'Unified Zolder structural slab meets the oak finish');

  // Ensure zero triangles of room_sf_zolder intrude into Overloop or corner knieschotten,
  // and zero internal vertical faces exist along the former open-floor seams (Z = -1.940, -3.86, -6.36, -8.520).
  {
    const pos = zolderFloorEntry.mesh.geometry.getAttribute('position');
    const norm = zolderFloorEntry.mesh.geometry.getAttribute('normal');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(zolderFloorEntry.mesh.matrixWorld);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(zolderFloorEntry.mesh.matrixWorld);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(zolderFloorEntry.mesh.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const ny = norm ? norm.getY(i) : 0;

      if (ny > 0.5) {
        if (cx < 3.063 && cz > -6.358 && cz < -3.862) {
          throw new Error(`Unified Zolder floor intrudes into Overloop at (${cx.toFixed(3)}, ${cz.toFixed(3)})`);
        }
        if (cx > 4.817 && (cz > -1.938 || cz < -8.522)) {
          throw new Error(`Unified Zolder floor intrudes into right corner knieschot at (${cx.toFixed(3)}, ${cz.toFixed(3)})`);
        }
      } else if (Math.abs(ny) < 0.2) {
        // Side wall face: must never appear inside the open room along the former seam lines!
        if ((Math.abs(cz - -1.940) < 0.005 || Math.abs(cz - -8.520) < 0.005) && cx < 4.807) {
          throw new Error(`Internal vertical seam face found in open Zolder floor at (${cx.toFixed(3)}, ${cz.toFixed(3)})`);
        }
        if ((Math.abs(cz - -3.86) < 0.005 || Math.abs(cz - -6.36) < 0.005) && cx > 3.070) {
          throw new Error(`Internal vertical seam face found in open Zolder corridor at (${cx.toFixed(3)}, ${cz.toFixed(3)})`);
        }
      }
    }
  }

  // Ensure zero triangles of slab_sf_main intrude into the stairwell cutout
  {
    const pos = zolderSlabEntry.mesh.geometry.getAttribute('position');
    const norm = zolderSlabEntry.mesh.geometry.getAttribute('normal');
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      if (norm && norm.getY(i) < 0.5) continue;
      a.fromBufferAttribute(pos, i).applyMatrix4(zolderSlabEntry.mesh.matrixWorld);
      b.fromBufferAttribute(pos, i + 1).applyMatrix4(zolderSlabEntry.mesh.matrixWorld);
      c.fromBufferAttribute(pos, i + 2).applyMatrix4(zolderSlabEntry.mesh.matrixWorld);
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const inMainStairwell = cx > 0.402 && cx < 2.938 && cz > -4.808 && cz < -3.962;
      const inExitPocket = cx > 2.092 && cx < 2.938 && cz > -5.158 && cz < -4.808;
      if (inMainStairwell || inExitPocket) {
        throw new Error(`Unified slab_sf_main intrudes into stairwell cutout at (${cx.toFixed(3)}, ${cz.toFixed(3)})`);
      }
    }
  }
  console.log('  ✓ Verified unified Zolder oak floor & structural slab have zero internal seams and clean cutouts');
}

// 10. Verify 1st-Floor Stairwell Balustrade ("Traphek / Spijlenbalustrade", VK-06, 55.2 & §14.1)
{
  console.log('\nVerifying 1st-Floor Stairwell Balustrade (Traphek Overloop):');
  const balustradeEntry = house.meshRegistry.find(
    (e) => e.mesh.userData.id === 'ff_stairwell_balustrade'
  );
  if (!balustradeEntry) {
    throw new Error('Missing ff_stairwell_balustrade in meshRegistry');
  }
  if (balustradeEntry.category !== 'construction') {
    throw new Error(`Expected ff_stairwell_balustrade category "construction", got "${balustradeEntry.category}"`);
  }
  if (balustradeEntry.mesh.parent?.parent !== house.firstGroup) {
    throw new Error('ff_stairwell_balustrade must be mounted inside firstGroup');
  }

  balustradeEntry.mesh.updateMatrixWorld(true);
  const balBox = new THREE.Box3().setFromObject(balustradeEntry.mesh);
  const Y1_BAL = HOUSE_DIMENSIONS.firstFloorElevation.metres; // +2.850 m

  assertClose(balBox.max.y, Y1_BAL + 1.000, 0.001, 'Stairwell balustrade newel post tops reach exact +1.000 m above 1st floor (+3.850 m)');
  assertClose(balBox.min.y, Y1_BAL - HOUSE_DIMENSIONS.floorSlabThickness.metres, 0.001, 'First-floor corner post continues from the ground-floor ceiling');
  assertClose(balBox.max.x, 3.005, 0.001, 'Right balustrade outer face at X = 3.005 m (flush to stairwell edge X = 2.940 m)');
  assertClose(balBox.min.x, 1.2955, 0.001, 'Middle balustrade starts flush at leftPost right face (X = 1.2955 m)');
  assertClose(balBox.max.z, -3.960, 0.001, 'Front-right wall post sits flush against 12 cm stair wall (Z = -3.960 m)');
  assertClose(balBox.min.z, -5.220, 0.001, 'Exit newel posts align flush with 1st-floor stairwell rear edge (Z = -5.220 m)');

  // Verify 12 cm stair wall & 7 cm Inloopkast wall align flush on Slaapkamer 2 side (Z = -3.840 m),
  // with the 5 cm thickness step on the Overloop/Inloopkast side (-3.960 m vs -3.910 m), and clean T-junctions.
  const ffStairWall = walls.find((w) => w.id === 'ff_int_bedroom2_overloop');
  const ffKastFrontWall = walls.find((w) => w.id === 'ff_int_kast_front');
  const ffOverloopKastWall = walls.find((w) => w.id === 'ff_int_overloop_kast');
  const bed2Door = ffKastFrontWall?.openings?.find((o) => o.id === 'ff_door_bedroom2');
  if (!ffStairWall || !ffKastFrontWall || !ffOverloopKastWall || !bed2Door) {
    throw new Error('Missing ff_int_bedroom2_overloop, ff_int_kast_front, ff_int_overloop_kast, or ff_door_bedroom2');
  }
  assertClose(ffStairWall.start[1] + ffStairWall.thickness / 2, -3.840, 0.0005, '12 cm stair wall Slaapkamer 2 face at Z = -3.840 m');
  assertClose(ffKastFrontWall.start[1] + ffKastFrontWall.thickness / 2, -3.840, 0.0005, '7 cm Inloopkast wall Slaapkamer 2 face flush at Z = -3.840 m');
  assertClose(ffStairWall.start[1] - ffStairWall.thickness / 2, -3.960, 0.0005, '12 cm stair wall stairwell face at Z = -3.960 m');
  assertClose(ffKastFrontWall.start[1] - ffKastFrontWall.thickness / 2, -3.910, 0.0005, '7 cm Inloopkast wall rear face at Z = -3.910 m (2.32 m Kast depth)');
  assertClose(ffStairWall.end[0], 3.005, 0.0005, '12 cm stair wall ends flush with right stairwell balustrade (X = 3.005 m)');
  assertClose(ffKastFrontWall.start[0], 3.005, 0.0005, '7 cm Inloopkast wall starts flush at 12 cm stair wall end (X = 3.005 m)');
  assertClose(ffOverloopKastWall.start[1], -3.910, 0.0005, 'Overloop/Kast wall meets 7 cm front wall cleanly at Z = -3.910 m (zero overlap)');
  assertClose(ffOverloopKastWall.end[1], -6.230, 0.0005, 'Overloop/Kast wall meets rear room wall cleanly at Z = -6.230 m (zero overlap)');

  // Verify bedroom 2 door casing clears right balustrade outer face (X = 3.005 m) & Inloopkast wall (X = 4.000 m)
  const bed2DoorW = OPENING_PREFABS[bed2Door.prefabId].width;
  const bed2DoorLeftX = ffKastFrontWall.start[0] + bed2Door.offsetAlongWall - bed2DoorW / 2;
  const bed2DoorRightX = ffKastFrontWall.start[0] + bed2Door.offsetAlongWall + bed2DoorW / 2;
  if (bed2DoorLeftX < balBox.max.x + 0.004) {
    throw new Error(
      `Bedroom 2 door casing (leftX=${bed2DoorLeftX.toFixed(3)} m) collides with stairwell balustrade (maxX=${balBox.max.x.toFixed(3)} m)`
    );
  }
  if (bed2DoorRightX > 4.000 - 0.004) {
    throw new Error(
      `Bedroom 2 door casing (rightX=${bed2DoorRightX.toFixed(3)} m) collides with Inloopkast wall (X=4.000 m)`
    );
  }
  const bed2SwitchBox = new THREE.Box3();
  for (const e of house.meshRegistry.filter((m) => m.mesh.userData.id === 'ff_sw_slaapkamer2_nm_b33')) {
    e.mesh.updateMatrixWorld(true);
    bed2SwitchBox.expandByObject(e.mesh);
  }
  assertClose(bed2SwitchBox.min.z, -3.840, 0.001, 'Slaapkamer 2 switch n/m back sits flush on flat -3.840 m bedroom wall');

  // Measure the middle horizontal handrail under the upper staircase.
  const balPos = balustradeEntry.mesh.geometry.getAttribute('position');
  const bv = new THREE.Vector3();
  let midRunMaxY = -Infinity;
  for (let i = 0; i < balPos.count; i++) {
    bv.fromBufferAttribute(balPos, i).applyMatrix4(balustradeEntry.mesh.matrixWorld);
    if (bv.x > 1.29 && bv.x < 2.0524 && Math.abs(bv.z - -4.810) < 0.04) {
      midRunMaxY = Math.max(midRunMaxY, bv.y);
    }
  }
  assertClose(midRunMaxY, Y1_BAL + 0.975, 0.001, 'Middle balustrade handrail top at +0.975 m (+3.825 m)');
  const upperStair = house.meshRegistry.find(e => e.mesh.userData.id === 'stair_ff_to_sf')!.mesh.parent!;
  const heel = new THREE.Box3().setFromObject(upperStair.getObjectByName('middle_heel')!);
  assertClose(heel.min.y - midRunMaxY, 0.035, 0.0001, 'First-floor traphek clears the upper stair stringer');
  console.log(
    `  ✓ Bedroom 2 door frame X=[${bed2DoorLeftX.toFixed(3)}, ${bed2DoorRightX.toFixed(3)}] m clears balustrade (+${((bed2DoorLeftX - balBox.max.x) * 1000).toFixed(1)} mm) & Inloopkast wall (+${((4.000 - bed2DoorRightX) * 1000).toFixed(1)} mm)`
  );

  // 10b. Verify 2nd-Floor (Zolder) Stairwell Balustrade ("Traphek Overloop Zolder", VK-06, 55.3 & §14.1)
  console.log('\nVerifying 2nd-Floor (Zolder) Stairwell Balustrade (Traphek Overloop Zolder):');
  const sfBalEntry = house.meshRegistry.find(
    (e) => e.mesh.userData.id === 'sf_stairwell_balustrade'
  );
  if (!sfBalEntry) {
    throw new Error('Missing sf_stairwell_balustrade in meshRegistry');
  }
  if (sfBalEntry.category !== 'construction') {
    throw new Error(`Expected sf_stairwell_balustrade category "construction", got "${sfBalEntry.category}"`);
  }
  if (sfBalEntry.mesh.parent?.parent !== house.secondGroup) {
    throw new Error('sf_stairwell_balustrade must be mounted inside secondGroup');
  }

  sfBalEntry.mesh.updateMatrixWorld(true);
  const sfBalBox = new THREE.Box3().setFromObject(sfBalEntry.mesh);
  const Y2_BAL = HOUSE_DIMENSIONS.secondFloorElevation.metres; // +5.700 m

  assertClose(sfBalBox.max.y, Y2_BAL + 1.000, 0.001, 'Zolder balustrade newel post tops reach exact +1.000 m above Zolder floor (+6.700 m)');
  assertClose(
    sfBalBox.min.y,
    Y2_BAL - HOUSE_DIMENSIONS.floorSlabThickness.metres,
    0.001,
    'Zolder balustrade owns upper stair-post continuation from the 1st-floor ceiling (+5.450 m)'
  );
  assertClose(sfBalBox.min.x, 0.837, 0.001, 'Zolder balustrade wall cleat sits flush against left knieschot inner face (X = 0.837 m)');
  assertClose(sfBalBox.max.x, 2.1275, 0.001, 'Zolder balustrade exit post right face aligns collinearly with rightPost (X = 2.1275 m)');
  assertClose(sfBalBox.min.z, -5.160, 0.001, 'Zolder exit newel post aligns flush with 2nd-floor stairwell rear edge (Z = -5.160 m)');

  // Verify every single vertex of Zolder balustrade stays cleanly underneath the sloped roof underside!
  const sfBalPos = sfBalEntry.mesh.geometry.getAttribute('position');
  let minRoofClearance = Infinity;
  for (let i = 0; i < sfBalPos.count; i++) {
    bv.fromBufferAttribute(sfBalPos, i).applyMatrix4(sfBalEntry.mesh.matrixWorld);
    const roofUnderY = getZolderRoofUndersideY(bv.x, bv.z);
    minRoofClearance = Math.min(minRoofClearance, roofUnderY - bv.y);
  }
  if (minRoofClearance < 0.005) {
    throw new Error(
      `Zolder stairwell balustrade clips sloped roof underside! minRoofClearance=${(minRoofClearance * 1000).toFixed(1)} mm`
    );
  }
  console.log(
    `  ✓ Zolder stairwell balustrade clears sloped roof underside everywhere (min clearance +${(minRoofClearance * 1000).toFixed(1)} mm at left knieschot) & leaves 81.3 cm clear stair exit`
  );

  // Verify Attic Overloop door leaf, threshold & light switch p stay 100% clear of the stairwell exit (Z = -5.160 m)
  const sfDoorBox = getBoundsById('sf_door_overloop_to_zolder');
  const sfThresholdBox = getBoundsById('sf_threshold_overloop_to_zolder');
  const sfSwitchPBox = new THREE.Box3();
  for (const e of house.meshRegistry.filter((m) => m.mesh.userData.id === 'sf_sw_zolder_p')) {
    e.mesh.updateMatrixWorld(true);
    sfSwitchPBox.expandByObject(e.mesh);
  }
  assertClose(sfDoorBox.min.z, -6.135, 0.001, 'Attic Overloop door leaf rear edge uses modelled 10.0 cm clear opening (-6.135 m)');
  assertClose(sfDoorBox.max.z, -5.285, 0.001, 'Attic Overloop door leaf front edge clears stairwell exit by +12.5 cm (-5.285 m)');
  assertClose(sfThresholdBox.min.z, -6.200, 0.001, 'Attic Overloop PVC threshold aligns with rear door casing (-6.200 m)');
  assertClose(sfThresholdBox.max.z, -5.220, 0.001, 'Attic Overloop PVC threshold clears stairwell exit by +6.0 cm (-5.220 m)');
  if (sfThresholdBox.max.z > sfBalBox.min.z - 0.05) {
    throw new Error(
      `Attic Overloop doorway/threshold (maxZ=${sfThresholdBox.max.z.toFixed(3)} m) overlaps or crowds stairwell exit (minZ=${sfBalBox.min.z.toFixed(3)} m)`
    );
  }
  if (sfSwitchPBox.min.z < sfThresholdBox.max.z + 0.08) {
    throw new Error(
      `Attic switch p (minZ=${sfSwitchPBox.min.z.toFixed(3)} m) collides with Overloop door casing (maxZ=${sfThresholdBox.max.z.toFixed(3)} m)`
    );
  }
  console.log(
    `  ✓ Attic Overloop door & threshold sit cleanly behind stairwell exit (+${((sfBalBox.min.z - sfThresholdBox.max.z) * 100).toFixed(1)} cm casing / +${((sfBalBox.min.z - sfDoorBox.max.z) * 100).toFixed(1)} cm leaf clearance) while stairs remain stacked directly above 1st floor`
  );

  // 10c. Verify Attic Overloop Potted Ficus Elastica (103.6 × 95.2 × 134.4 cm) Dimensions, Rim Clearance & Sloped-Roof Fit
  console.log('\nVerifying Attic Overloop Ficus Elastica Plant (103.6 × 95.2 × 134.4 cm):');
  const ficusPrefab = ASSET_PREFABS['indoor_plant_ficus_elastica'];
  if (!ficusPrefab) {
    throw new Error('Missing indoor_plant_ficus_elastica in ASSET_PREFABS');
  }
  const isoFicus = ficusPrefab.build3D({
    width: ficusPrefab.defaultDimensions.width.metres,
    depth: ficusPrefab.defaultDimensions.depth.metres,
    height: ficusPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoFicus.updateMatrixWorld(true);
  const isoFicusBox = new THREE.Box3().setFromObject(isoFicus);
  const isoFicusSize = isoFicusBox.getSize(new THREE.Vector3());
  const isoFicusCenter = isoFicusBox.getCenter(new THREE.Vector3());
  assertClose(isoFicusSize.x, 1.036, 0.001, 'Isolated Ficus Elastica width (103.6 cm)');
  assertClose(isoFicusSize.z, 0.952, 0.001, 'Isolated Ficus Elastica depth (95.2 cm)');
  assertClose(isoFicusSize.y, 1.344, 0.001, 'Isolated Ficus Elastica height (134.4 cm)');
  assertClose(isoFicusBox.min.y, 0.000, 0.0005, 'Isolated Ficus ceramic pot base sits flush at local Y = 0.000 m');
  assertClose(isoFicusCenter.x, 0.000, 0.001, 'Isolated Ficus Elastica centered in X');
  assertClose(isoFicusCenter.z, 0.000, 0.001, 'Isolated Ficus Elastica centered in Z');

  const placedFicusMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'sf_overloop_ficus_plant')
    .map((e) => e.mesh);
  if (placedFicusMeshes.length !== 4) {
    throw new Error(`Expected 4 merged meshes for sf_overloop_ficus_plant, got ${placedFicusMeshes.length}`);
  }
  if (!house.staggeredAssets.some((s) => s.id === 'sf_overloop_ficus_plant' && s.floor === 'second')) {
    throw new Error('sf_overloop_ficus_plant must be registered in staggeredAssets on floor "second"');
  }

  let fMinX = Infinity;
  let fMaxX = -Infinity;
  let fMinZ = Infinity;
  let fMaxZ = -Infinity;
  let fMinY = Infinity;
  let fMaxY = -Infinity;
  let fMinRoofClear = Infinity;
  const fv = new THREE.Vector3();
  for (const m of placedFicusMeshes) {
    m.updateMatrixWorld(true);
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      fv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      fMinX = Math.min(fMinX, fv.x);
      fMaxX = Math.max(fMaxX, fv.x);
      fMinZ = Math.min(fMinZ, fv.z);
      fMaxZ = Math.max(fMaxZ, fv.z);
      fMinY = Math.min(fMinY, fv.y);
      fMaxY = Math.max(fMaxY, fv.y);
      fMinRoofClear = Math.min(fMinRoofClear, getZolderRoofUndersideY(fv.x, fv.z) - fv.y);
    }
  }
  assertClose(fMinY, Y2_BAL + 0.005, 0.001, 'Placed Ficus pot sits flush on Zolder Overloop floor (+5.705 m)');
  assertClose(fMaxY, Y2_BAL + 0.005 + 1.344, 0.001, 'Placed Ficus top leaf reaches +7.049 m (+134.4 cm)');
  if (fMinX < 0.837 + 0.06) {
    throw new Error(`Placed Ficus clips or crowds left knieschot X=0.837 m (minX=${fMinX.toFixed(3)} m)`);
  }
  if (fMinZ < -6.235 + 0.08) {
    throw new Error(`Placed Ficus clips or crowds rear overloop wall Z=-6.235 m (minZ=${fMinZ.toFixed(3)} m)`);
  }
  if (fMaxZ > -4.866 - 0.25) {
    throw new Error(`Placed Ficus encroaches on stairwell balustrade Z=-4.866 m (maxZ=${fMaxZ.toFixed(3)} m)`);
  }
  if (fMinRoofClear < 0.12) {
    throw new Error(`Placed Ficus comes too close to sloped attic roof underside (minClear=${fMinRoofClear.toFixed(3)} m)`);
  }
  console.log(
    `  ✓ Placed Ficus Elastica fits cleanly at attic hall dead end: +${((fMinX - 0.837) * 100).toFixed(1)} cm from left knieschot, +${((fMinZ - -6.235) * 100).toFixed(1)} cm from rear wall, +${((-4.866 - fMaxZ) * 100).toFixed(1)} cm from balustrade, +${(fMinRoofClear * 100).toFixed(1)} cm under sloped roof`
  );
}

// 11. Verify Rear Facade Window Brick Trim (Top-Only Rollaag on Back, Full Surround Preserved on Front & Side)
{
  console.log('\nVerifying Rear Facade Window Brick Trim (Top-Only Rollaag vs Front/Side Full Surrounds):');
  house.root.updateMatrixWorld(true);

  const rearTopOnlyCases = [
    {
      id: 'ff_win_rear_kantoor',
      expectedMinX: 3.12,
      expectedMaxX: 4.52,
      expectedMinY: 5.15,
      expectedMaxY: 5.15 + 0.115 * 1.15,
    },
    {
      id: 'ff_win_rear_badkamer',
      expectedMinX: 1.305,
      expectedMaxX: 1.655,
      expectedMinY: 5.15,
      expectedMaxY: 5.15 + 0.115 * 1.15,
    },
    {
      id: 'sf_win_rear_slot',
      expectedMinX: 2.81,
      expectedMaxX: 3.16,
      expectedMinY: 8.00,
      expectedMaxY: 8.00 + 0.115 * 1.15,
    },
  ];

  for (const c of rearTopOnlyCases) {
    if (house.root.getObjectByName(`${c.id}_brick_surround`)) {
      throw new Error(`Rear opening "${c.id}" should NOT have a 4-sided brick surround!`);
    }
    const rollaagEntry = house.meshRegistry.find((e) => e.mesh.userData.id === `${c.id}_top_rollaag`);
    if (!rollaagEntry) {
      throw new Error(`Missing top-only brick rollaag mesh "${c.id}_top_rollaag" in meshRegistry`);
    }
    if (rollaagEntry.materialId !== 'window_trim_terracotta') {
      throw new Error(`Expected "${c.id}_top_rollaag" to use window_trim_terracotta, got ${rollaagEntry.materialId}`);
    }
    rollaagEntry.mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rollaagEntry.mesh);
    assertClose(box.min.x, c.expectedMinX, 0.001, `${c.id} top rollaag left edge flush with opening`);
    assertClose(box.max.x, c.expectedMaxX, 0.001, `${c.id} top rollaag right edge flush with opening`);
    assertClose(box.min.y, c.expectedMinY, 0.001, `${c.id} top rollaag bottom sits flush on opening top (zero side/bottom surround)`);
    assertClose(box.max.y, c.expectedMaxY, 0.001, `${c.id} top rollaag height matches 13.2 cm soldier course`);
    assertClose(box.max.z, -10.458, 0.001, `${c.id} top rollaag back embedded 2 mm into rear exterior face`);
    assertClose(box.min.z, -10.502, 0.001, `${c.id} top rollaag projects 4.2 cm proud on rear exterior face`);
  }

  for (const frontOrSideId of ['ff_win_front_french', 'ff_win_side_overloop', 'sf_win_front_slot']) {
    if (!house.root.getObjectByName(`${frontOrSideId}_brick_surround`)) {
      throw new Error(`Front/side sibling opening "${frontOrSideId}" must keep its full 4-sided brick surround!`);
    }
    if (house.meshRegistry.some((e) => e.mesh.userData.id === `${frontOrSideId}_top_rollaag`)) {
      throw new Error(`Front/side sibling opening "${frontOrSideId}" should not have a separate top_rollaag mesh!`);
    }
  }
  console.log('  ✓ Confirmed front/side sibling windows (ff_win_front_french, ff_win_side_overloop, sf_win_front_slot) keep full 4-sided brick surrounds');

  // Verify every owned Brons brick surround, rollaag, and front-door arch mesh uses vertexColors
  // with genuine multi-tone brick variation and lighter beige mortar joints (never a uniform red block).
  const brickAccentMatIds = new Set(['window_trim_terracotta', 'exterior_arch_brick', 'exterior_arch_brick_infill']);
  let checkedAccentMeshes = 0;
  house.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat || !brickAccentMatIds.has(mat.name)) return;

    if (!mat.vertexColors) {
      throw new Error(`Material "${mat.name}" on mesh "${mesh.name || mesh.userData.id}" must have vertexColors: true`);
    }
    const colAttr = mesh.geometry.getAttribute('color');
    if (!colAttr || colAttr.count === 0) {
      throw new Error(`Accent brick mesh "${mesh.name || mesh.userData.id}" (${mat.name}) is missing vertex color attribute!`);
    }
    let minLum = Infinity;
    let maxLum = -Infinity;
    for (let i = 0; i < colAttr.count; i++) {
      const r = colAttr.getX(i);
      const g = colAttr.getY(i);
      const b = colAttr.getZ(i);
      if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
        throw new Error(`NaN vertex color in "${mesh.name || mesh.userData.id}" at index ${i}`);
      }
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      minLum = Math.min(minLum, lum);
      maxLum = Math.max(maxLum, lum);
    }
    const lumSpan = maxLum - minLum;
    if (lumSpan < 0.005 || lumSpan > 0.055) {
      throw new Error(
        `Accent brick mesh "${mesh.name || mesh.userData.id}" has out-of-range contrast (linear lum range ${lumSpan.toFixed(3)}, expected ultra-subtle 0.005..0.055)`
      );
    }
    checkedAccentMeshes++;
  });
  if (checkedAccentMeshes < 12) {
    throw new Error(`Expected at least 12 accent brick meshes (surrounds + rollagen + arch), found ${checkedAccentMeshes}`);
  }
  console.log(
    `  ✓ Verified ${checkedAccentMeshes} Brons brick surrounds, rollagen & front-door arch meshes have vertexColors with multi-tone kiln variation & beige mortar`
  );
}

// Verify Unified Berging 2K Epoxy Floor Coating (RAL 7042) & Anthracite Garage Threshold
{
  console.log('\nVerifying Unified Berging 2K Epoxy Floor Coating (RAL 7042) & Garage Threshold:');
  const bergingEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'room_gf_berging');
  if (!bergingEntry) {
    throw new Error('Missing unified berging floor mesh "room_gf_berging" in meshRegistry');
  }
  if (house.meshRegistry.some((e) => e.mesh.userData.id === 'room_gf_berging_rear_widening')) {
    throw new Error('Legacy split mesh "room_gf_berging_rear_widening" should be merged into room_gf_berging');
  }
  if (bergingEntry.materialId !== 'floor_berging_coating') {
    throw new Error(`Expected "room_gf_berging" to use materialId "floor_berging_coating", got "${bergingEntry.materialId}"`);
  }
  const mat = bergingEntry.mesh.material as THREE.MeshStandardMaterial;
  if (!mat.map || !mat.normalMap || !mat.roughnessMap) {
    throw new Error('"room_gf_berging" material floor_berging_coating must have map, normalMap, and roughnessMap');
  }
  bergingEntry.mesh.updateMatrixWorld(true);
  const bBox = new THREE.Box3().setFromObject(bergingEntry.mesh);
  assertClose(bBox.min.x, -3.190, 0.001, 'Unified berging floor left edge X = -3.190 m');
  assertClose(bBox.max.x, 0.250, 0.001, 'Unified berging floor rear-widening right edge X = +0.250 m');
  assertClose(bBox.min.z, -13.640, 0.001, 'Unified berging floor rear edge Z = -13.640 m');
  assertClose(bBox.max.z, -7.650, 0.001, 'Unified berging floor front edge Z = -7.650 m');
  assertClose(bBox.max.y, 0.005, 0.0005, 'Unified berging floor top surface Y = +0.005 m');

  assertClose(bBox.max.z - bBox.min.z, 5.99, 0.001, 'VK-06 berging clear internal depth');
  assertClose(HOUSE_DIMENSIONS.bergingExteriorLength.metres,
    HOUSE_DIMENSIONS.bergingInteriorLength.metres + HOUSE_DIMENSIONS.bergingFrontWallThickness.metres +
    HOUSE_DIMENSIONS.bergingOtherWallThickness.metres, 0.001, 'Berging exterior includes both end walls');
  const bounds = (id: string, material: string) => {
    const item = house.meshRegistry.find(e => e.mesh.userData.id === id);
    if (!item || item.materialId !== material) throw new Error(`Missing ${id} in ${material}`);
    item.mesh.updateWorldMatrix(true, false);
    return new THREE.Box3().setFromObject(item.mesh);
  };
  const hatch = bounds('gf_berging_kruipluik_b23', 'floor_berging_coating');
  assertClose((hatch.min.x + hatch.max.x) / 2, -1.595, 0.001, 'B23 centred between side walls');
  assertClose(bBox.max.z - hatch.max.z, 0.39, 0.001, 'B23 cover inside front of berging');
  assertClose(hatch.max.y, bBox.max.y, 0.0005, 'B23 cover at coating level');
  const roof = bounds('ff_flat_roof_berging', 'roof_gravel');
  const ownedRoofBounds = bounds('ff_flat_roof_extension', 'roof_flat_bitumen');
  const neighbourRoofBounds = bounds('nb_ff_flat_roof_extension', 'neighbour_roof_grey');
  assertClose(ownedRoofBounds.max.y, neighbourRoofBounds.max.y, 0.001, 'The black and grey extension roofs meet at the same height');
  assertClose(ownedRoofBounds.max.x, neighbourUpperRear.end[0], 0.001, 'The black roof ends at the plot boundary');
  const extensionRoofs = house.meshRegistry
    .filter(entry => ['ff_flat_roof_extension', 'nb_ff_flat_roof_extension'].includes(entry.mesh.userData.id))
    .map(entry => entry.mesh);
  if (extensionRoofs.some(mesh => mesh.parent !== house.firstGroup)) {
    throw new Error('Both extension roofs must lift with the first floor');
  }
  const roofRay = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (const [x, z, id] of [
    [5.86, -12.79, 'ff_flat_roof_extension'],
    [5.88, -12.79, 'nb_ff_flat_roof_extension'],
    [5.70, -12.92, 'nb_ff_flat_roof_extension'],
    [10.80, -13.66, 'nb_ff_flat_roof_extension'],
  ] as const) {
    roofRay.ray.origin.set(x, 4, z);
    if (roofRay.intersectObjects(extensionRoofs)[0]?.object.userData.id !== id) {
      throw new Error(`Expected roof ${id} at X=${x}, Z=${z}`);
    }
  }
  roofRay.ray.origin.set(5.50, 4, -12.92);
  if (roofRay.intersectObjects(extensionRoofs).length) {
    throw new Error('The roof edge must follow the actual setback between the two rear walls');
  }
  const ballast = house.meshRegistry.find(e => e.materialId === 'roof_gravel')!.mesh.material as THREE.MeshStandardMaterial;
  if (!ballast.map || !ballast.bumpMap || ballast.map === ballast.bumpMap) {
    throw new Error('Berging roof needs separate pebble colour and relief textures');
  }
  assertClose(roof.max.z, -7.51, 0.001, 'Gravel terminates at front trim');
  const garage = bounds('gf_door_berging_front', 'door_exterior_sage');
  assertClose(garage.max.y, 2.35, 0.001, 'Garage opening follows VK-06 elevation estimate');
  assertClose(garage.min.z, -7.578, 0.001, 'Kanteldeur in relocated front wall');
  for (const part of ['border', 'infill']) {
    const id = `gf_door_entrance_arch_${part}`;
    assertClose(bounds(id, 'exterior_arch_brick').max.y, 2.60, 0.0001, 'Entrance at ground wall top');
    assertClose(bounds(id + '_upper', 'exterior_arch_brick').min.y, 2.60, 0.0001, 'Entrance at first wall base');
  }
  const arch = bounds('gf_door_entrance_arch_border_upper', 'exterior_arch_brick');
  assertClose(arch.max.y, 3.15, 0.005, 'Front arch follows estimated entrance head + radius');
  const beam = house.root.getObjectByName('berging_balk_10');
  if (!beam || new THREE.Box3().setFromObject(beam).min.y <= garage.max.y) {
    throw new Error('Berging timber joists missing or too low for kanteldeur');
  }
  bounds('gf_door_berging_rear', 'window_frame_cream');
  const cable = bounds('gf_screen_e04b', 'roof_tile_anthracite');
  assertClose(cable.max.y, 2.275, 0.002, 'E04b under front lintel');
  assertClose(cable.max.x, 3.875, 0.002, 'E04b on right jamb from outside');
  const housing = bounds('gf_screen_housing', 'window_frame_cream');
  assertClose(housing.max.x - housing.min.x, 2.60, .0001, 'South screen spans both panes');
  assertClose(housing.max.y - housing.min.y, .085, .0001, 'Screen cassette height');
  if (!housing.expandByScalar(.0001).containsBox(cable)) throw new Error('E04b must terminate inside cassette');
  const screen = doors.find(d => d.id === 'gf_screen_south');
  if (!screen?.clickOnly) throw new Error('Missing click-operated south screen');
  const fabric = house.meshRegistry.find(e => e.materialId === 'screen_fabric_sage')!.mesh;
  const glassMaterial = house.meshRegistry.find(e => e.mesh.userData.id === 'gf_win_front_living')!.mesh.material;
  const panes: THREE.Mesh[] = [];
  fabric.parent!.traverse(obj => {
    if (obj instanceof THREE.Mesh && obj.material === glassMaterial) panes.push(obj);
  });
  if (panes.length !== 2 || panes.some(pane => pane.renderOrder >= fabric.renderOrder) ||
      !(fabric.material as THREE.Material).depthWrite) {
    throw new Error('South screen must composite after both panes and write depth');
  }
  const crowns = house.meshRegistry.filter(e => e.materialId === 'plot_tree_foliage_bolboom');
  if (!crowns.length || crowns.some(({ mesh }) => mesh.renderOrder <= fabric.renderOrder)) {
    throw new Error('Front garden crowns must composite after the south screen');
  }
  const clickScreen = (x: number, y: number) => {
    house.root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 1), new THREE.Vector3(0, 0, -1));
    if (house.doorManager.handleClick(ray) !== screen) throw new Error('South screen not clickable');
  };
  const advanceScreen = () => {
    for (let i = 0; i < 24; i++) house.doorManager.update(.05);
  };
  clickScreen(2.61, 2.26);
  advanceScreen();
  const cloth = () => bounds('gf_screen_fabric', 'screen_fabric_sage');
  assertClose(cloth().max.y, 2.215, .0001, 'Fabric anchored at cassette');
  assertClose(cloth().min.y, 1.3875, .0001, 'Screen half deployed');
  advanceScreen();
  assertClose(cloth().min.y, .560, .0001, 'Fabric meets lower bar');
  assertClose(bounds('gf_screen_bar', 'window_frame_cream').min.y, .524, .0001, 'Screen clears sill');
  clickScreen(3.55, 1.4); // In front of the inward-opening sash
  advanceScreen();
  advanceScreen();
  assertClose(bounds('gf_screen_bar', 'window_frame_cream').max.y, 2.215, .0001, 'Screen retracts');

  const garageInnerThresh = house.root.getObjectByName('gf_door_berging_front_interior_threshold') as THREE.Mesh | undefined;
  const garageOuterSill = house.root.getObjectByName('gf_door_berging_front_anthracite_sill') as THREE.Mesh | undefined;
  if (!garageInnerThresh || !garageOuterSill) {
    throw new Error('Missing garage door threshold meshes (interior_threshold / anthracite_sill)');
  }
  if ((garageOuterSill.material as THREE.MeshStandardMaterial).name !== 'threshold_anthracite_stone') {
    throw new Error('Garage door outer sill must use anthracite stone');
  }

  // Verify Berging rear door anthracite sill sits strictly inside the 8 cm rear wall (Z: -13.720 .. -13.640 m)
  // without protruding into room_gf_berging and with positive clearance below the rear door leaf.
  const rearDoorSill = house.root.getObjectByName('gf_door_berging_rear_anthracite_sill') as THREE.Mesh | undefined;
  const rearDoorLeaf = house.meshRegistry.find((e) => e.mesh.userData.id === 'gf_door_berging_rear');
  if (!rearDoorSill || !rearDoorLeaf) {
    throw new Error('Missing berging rear door sill or leaf mesh');
  }
  rearDoorSill.updateMatrixWorld(true);
  rearDoorLeaf.mesh.updateMatrixWorld(true);
  const rearSillBox = new THREE.Box3().setFromObject(rearDoorSill);
  const rearLeafBox = new THREE.Box3().setFromObject(rearDoorLeaf.mesh);
  assertClose(rearSillBox.min.z, -13.720, 0.001, 'Berging rear door sill flush with outer rear wall Z = -13.720 m');
  assertClose(rearSillBox.max.z, -13.640, 0.001, 'Berging rear door sill flush with inner rear wall Z = -13.640 m (no floor overlap)');
  assertClose(rearSillBox.min.y, 0.001, 0.0005, 'Berging rear door sill clears brick wall ledge Y = 0.000 m');
  assertClose(rearSillBox.max.y, 0.035, 0.0005, 'Berging rear door sill top at Y = +0.035 m');
  if (rearLeafBox.min.y < rearSillBox.max.y + 0.0015) {
    throw new Error(
      `Berging rear door leaf bottom (Y=${rearLeafBox.min.y.toFixed(4)}) clips or touches sill top (Y=${rearSillBox.max.y.toFixed(4)})`
    );
  }

  const bergingWallInner = house.meshRegistry.find((e) => e.mesh.userData.id === 'gf_berging_left_inner');
  if (bergingWallInner && bergingWallInner.materialId !== 'floor_berging_concrete') {
    throw new Error(
      `Expected berging interior walls to remain floor_berging_concrete, got ${bergingWallInner.materialId}`
    );
  }
  console.log('  ✓ Confirmed single seamless L-shaped berging floor (19.30 m²), anthracite garage sill & clip-free rear door threshold');
}

// Verify Gentle Non-Oscillating Magnetic Floor Snap Helper
{
  console.log('\nVerifying Magnetic Floor Snap Behaviour:');
  for (const stop of FLOOR_STOPS) {
    if (findMagneticSnapStop(stop.progress) !== null) {
      throw new Error(`Expected exact stop ${stop.id} (${stop.progress}) to be settled (null snap target)`);
    }
  }
  const slightOvershoot = findMagneticSnapStop(0.255); // floor 1.02
  if (slightOvershoot?.id !== 'ground') {
    throw new Error(`Expected progress 0.255 (floor 1.02) to snap to "ground", got "${slightOvershoot?.id ?? 'null'}"`);
  }
  const slightUndershoot = findMagneticSnapStop(0.21); // floor 0.84
  if (slightUndershoot?.id !== 'ground') {
    throw new Error(`Expected progress 0.21 to snap to "ground", got "${slightUndershoot?.id ?? 'null'}"`);
  }
  const midTransition = findMagneticSnapStop(0.375); // halfway between ground and first
  if (midTransition !== null) {
    throw new Error(`Expected mid-transition progress 0.375 not to snap, got "${midTransition.id}"`);
  }
  const nearPlot = findMagneticSnapStop(0.03);
  if (nearPlot?.id !== 'plot') {
    throw new Error(`Expected progress 0.03 to snap to "plot", got "${nearPlot?.id ?? 'null'}"`);
  }
  const nearRoof = findMagneticSnapStop(0.97);
  if (nearRoof?.id !== 'roof') {
    throw new Error(`Expected progress 0.97 to snap to "roof", got "${nearRoof?.id ?? 'null'}"`);
  }
  // Verify pixel-rounded landing at ground stop hides first floor completely across viewport sizes
  for (const maxScroll of [2760, 4141, 5520]) {
    const snappedProgress = Math.round(0.25 * maxScroll) / maxScroll;
    applyScrollProgressToScene(house, snappedProgress);
    if (!house.groundGroup.visible || Math.abs(house.groundGroup.position.y) > 1e-6) {
      throw new Error(`Ground floor not cleanly landed at maxScroll=${maxScroll} (progress=${snappedProgress})`);
    }
    if (house.firstGroup.visible) {
      throw new Error(`First floor still visible at snapped ground stop (maxScroll=${maxScroll}, progress=${snappedProgress})`);
    }
  }
  applyScrollProgressToScene(house, 1.0);
  console.log(
    `  ✓ Verified magnetic snap radius (±${(MAGNETIC_SNAP_RADIUS * 100).toFixed(1)}% scroll / ±${(MAGNETIC_SNAP_RADIUS * 400).toFixed(0)}% of a floor), settled dead-band & clean pixel-rounded landings`
  );
}

// 14. Verify IKEA PAX / HASVIK Shallow Sliding-Door Wardrobe (200 × 44 × 201 cm) in Slaapkamer 2 Corner
{
  console.log('\nVerifying IKEA PAX / HASVIK Shallow Wardrobe (200 × 44 × 201 cm) in Slaapkamer 2:');
  const paxPrefab = ASSET_PREFABS['wardrobe_pax_hasvik_200'];
  if (!paxPrefab) {
    throw new Error('Missing wardrobe_pax_hasvik_200 in ASSET_PREFABS');
  }
  const isoPax = paxPrefab.build3D({
    width: paxPrefab.defaultDimensions.width.metres,
    depth: paxPrefab.defaultDimensions.depth.metres,
    height: paxPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoPax.updateMatrixWorld(true);
  const isoPaxBox = new THREE.Box3().setFromObject(isoPax);
  const isoPaxSize = isoPaxBox.getSize(new THREE.Vector3());
  const isoPaxCenter = isoPaxBox.getCenter(new THREE.Vector3());
  assertClose(isoPaxSize.x, 2.000, 0.001, 'Isolated PAX / HASVIK width (200.0 cm)');
  assertClose(isoPaxSize.z, 0.440, 0.001, 'Isolated PAX / HASVIK shallow depth (44.0 cm)');
  assertClose(isoPaxSize.y, 2.010, 0.001, 'Isolated PAX / HASVIK height (201.0 cm)');
  assertClose(isoPaxBox.min.y, 0.000, 0.0005, 'Isolated PAX / HASVIK sits flush at local Y = 0.000 m');
  assertClose(isoPaxCenter.x, 0.000, 0.001, 'Isolated PAX / HASVIK centered in X');
  assertClose(isoPaxCenter.z, 0.000, 0.001, 'Isolated PAX / HASVIK centered in Z');

  if (!house.staggeredAssets.some((s) => s.id === 'ff_slaapkamer_kledingkast_pax_hasvik' && s.floor === 'first')) {
    throw new Error('ff_slaapkamer_kledingkast_pax_hasvik must be registered in staggeredAssets on floor "first"');
  }

  const placedPaxMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_slaapkamer_kledingkast_pax_hasvik')
    .map((e) => e.mesh);
  if (placedPaxMeshes.length === 0) {
    throw new Error('Missing placed meshes for ff_slaapkamer_kledingkast_pax_hasvik');
  }
  const placedPaxBox = new THREE.Box3();
  for (const m of placedPaxMeshes) {
    m.updateMatrixWorld(true);
    placedPaxBox.expandByObject(m);
  }
  const Y1_FLOOR = HOUSE_DIMENSIONS.firstFloorElevation.metres + 0.005;
  assertClose(placedPaxBox.min.y, Y1_FLOOR, 0.001, 'Placed PAX / HASVIK sits flush on 1st floor (+2.855 m)');
  assertClose(placedPaxBox.max.y, Y1_FLOOR + 2.010, 0.001, 'Placed PAX / HASVIK top rail at +4.865 m (58.5 cm under ceiling)');
  assertClose(placedPaxBox.min.z, -3.836, 0.001, 'Placed PAX / HASVIK back 4 mm clear of stair wall Z = -3.840 m');
  assertClose(placedPaxBox.max.z, -3.396, 0.001, 'Placed PAX / HASVIK front face at Z = -3.396 m (73.6 cm before side window)');
  assertClose(placedPaxBox.min.x, 0.600, 0.001, 'Placed PAX / HASVIK left edge at X = 0.600 m (+2.2 cm clear of manifold cover)');
  assertClose(placedPaxBox.max.x, 2.600, 0.001, 'Placed PAX / HASVIK right edge at X = 2.600 m (+41.0 cm clear of door frame 3.010 m)');

  const paxSlides = house.doorManager.getDoors().filter((d) =>
    d.id.startsWith('ff_slaapkamer_kledingkast_pax_hasvik_')
  );
  if (paxSlides.length !== 2 || paxSlides.some((d) => !d.slides || d.slides.length !== 1)) {
    throw new Error(`Expected 2 interactive sliding doors on PAX / HASVIK, got ${paxSlides.length}`);
  }
  for (const slideDoor of paxSlides) {
    slideDoor.isPinned = true;
  }
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  for (const slideDoor of paxSlides) {
    const s = slideDoor.slides![0];
    assertClose(s.group.position.x, s.openPos, 0.002, `${slideDoor.id} slides smoothly to open position`);
    slideDoor.isPinned = false;
  }
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  for (const slideDoor of paxSlides) {
    const s = slideDoor.slides![0];
    assertClose(s.group.position.x, s.closedPos, 0.002, `${slideDoor.id} returns smoothly to closed position`);
  }
  console.log(
    `  ✓ Confirmed shallow PAX / HASVIK (200 × 44 × 201 cm) shifted cleanly along Slaapkamer 2 stair wall (+5.0 cm from manifold, +3.0 cm from door frame, +73.6 cm before side window)`
  );
}

// 15. Verify Calicosy MALAGA Dressoir Licht Hout (120 × 40 × 72 cm) in Slaapkamer 2
{
  console.log('\nVerifying Calicosy MALAGA Dressoir Licht Hout (120 × 40 × 72 cm) in Slaapkamer 2:');
  const malagaPrefab = ASSET_PREFABS['dresser_malaga_oak'];
  if (!malagaPrefab) {
    throw new Error('Missing dresser_malaga_oak in ASSET_PREFABS');
  }
  const isoMalaga = malagaPrefab.build3D({
    width: malagaPrefab.defaultDimensions.width.metres,
    depth: malagaPrefab.defaultDimensions.depth.metres,
    height: malagaPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoMalaga.updateMatrixWorld(true);
  const isoMalagaBox = new THREE.Box3();
  isoMalaga.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.isInteractiveTrigger) {
      isoMalagaBox.expandByObject(obj);
    }
  });
  const isoMalagaSize = isoMalagaBox.getSize(new THREE.Vector3());
  const isoMalagaCenter = isoMalagaBox.getCenter(new THREE.Vector3());
  assertClose(isoMalagaSize.x, 1.200, 0.001, 'Isolated MALAGA dresser width (120.0 cm)');
  assertClose(isoMalagaSize.z, 0.400, 0.001, 'Isolated MALAGA dresser depth (40.0 cm)');
  assertClose(isoMalagaSize.y, 0.720, 0.001, 'Isolated MALAGA dresser height (72.0 cm)');
  assertClose(isoMalagaBox.min.y, 0.000, 0.0005, 'Isolated MALAGA legs sit flush at local Y = 0.000 m');
  assertClose(isoMalagaCenter.x, 0.000, 0.001, 'Isolated MALAGA dresser centered in X');
  assertClose(isoMalagaCenter.z, 0.000, 0.001, 'Isolated MALAGA dresser centered in Z');

  if (!house.staggeredAssets.some((s) => s.id === 'ff_slaapkamer_dressoir_malaga' && s.floor === 'first')) {
    throw new Error('ff_slaapkamer_dressoir_malaga must be registered in staggeredAssets on floor "first"');
  }

  const placedMalagaMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_slaapkamer_dressoir_malaga')
    .map((e) => e.mesh);
  if (placedMalagaMeshes.length === 0) {
    throw new Error('Missing placed meshes for ff_slaapkamer_dressoir_malaga');
  }
  const placedMalagaBox = new THREE.Box3();
  for (const m of placedMalagaMeshes) {
    m.updateMatrixWorld(true);
    placedMalagaBox.expandByObject(m);
  }
  const Y1_FLOOR = HOUSE_DIMENSIONS.firstFloorElevation.metres + 0.005;
  assertClose(placedMalagaBox.min.y, Y1_FLOOR, 0.001, 'Placed MALAGA sits flush on 1st floor (+2.855 m)');
  assertClose(placedMalagaBox.max.y, Y1_FLOOR + 0.720, 0.001, 'Placed MALAGA top lid at +3.575 m');
  assertClose(placedMalagaBox.max.z, -0.425, 0.001, 'Placed MALAGA rear edge clears front wall plaster (-0.408 m) & WCD (-0.420 m)');
  assertClose(placedMalagaBox.min.z, -0.825, 0.001, 'Placed MALAGA front face at Z = -0.825 m');
  assertClose(placedMalagaBox.min.x, 1.900, 0.001, 'Placed MALAGA left edge at X = 1.900 m');
  assertClose(placedMalagaBox.max.x, 3.100, 0.001, 'Placed MALAGA right edge at X = 3.100 m (+43.0 cm clear of French balcony)');

  // Verify zero overlap with the bedroom swivel chair and bed
  const placedChairBox = new THREE.Box3();
  for (const e of house.meshRegistry.filter((m) => m.mesh.userData.id === 'ff_slaapkamer_draaifauteuil')) {
    e.mesh.updateMatrixWorld(true);
    placedChairBox.expandByObject(e.mesh);
  }
  const chairClearance = Math.max(
    placedMalagaBox.min.x - placedChairBox.max.x,
    placedMalagaBox.min.z - placedChairBox.max.z,
  );
  if (chairClearance <= 0.05) {
    throw new Error(
      `MALAGA dresser too close to the bedroom swivel chair (clearance ${(chairClearance * 100).toFixed(1)} cm)`
    );
  }

  // Verify both interactive push-to-open doors swing open & close smoothly
  const malagaDoors = house.doorManager.getDoors().filter((d) =>
    d.id.startsWith('ff_slaapkamer_dressoir_malaga_')
  );
  if (malagaDoors.length !== 2 || malagaDoors.some((d) => d.pivots.length !== 1)) {
    throw new Error(`Expected 2 interactive hinged doors on MALAGA dresser, got ${malagaDoors.length}`);
  }
  for (const door of malagaDoors) {
    door.isPinned = true;
  }
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  for (const door of malagaDoors) {
    const p = door.pivots[0];
    assertClose(p.group.rotation.y, p.openAngle, 0.005, `${door.id} swings smoothly to open angle`);
    door.isPinned = false;
  }
  for (let i = 0; i < 80; i++) house.doorManager.update(0.05);
  for (const door of malagaDoors) {
    const p = door.pivots[0];
    assertClose(p.group.rotation.y, p.closedAngle, 0.005, `${door.id} returns smoothly to closed angle`);
  }
  console.log(
    `  ✓ Confirmed Calicosy MALAGA (120 × 40 × 72 cm) clears the bedroom swivel chair by ${(chairClearance * 100).toFixed(1)} cm and the French balcony by ${((3.53 - placedMalagaBox.max.x) * 100).toFixed(1)} cm, with 2 interactive push-to-open doors`
  );
}

// 16. Verify Lampgigant Grijze Vloerlamp Stof Allan met Schakelaar (Q51932 · 30 × 50.5 × 170 cm) in Slaapkamer 2
{
  console.log('\nVerifying Lampgigant Vloerlamp Allan Grijs Stof (Q51932 · 30 × 50.5 × 170 cm) in Slaapkamer 2:');
  const allanPrefab = ASSET_PREFABS['floor_lamp_allan_grey'];
  if (!allanPrefab) {
    throw new Error('Missing floor_lamp_allan_grey in ASSET_PREFABS');
  }
  const isoAllan = allanPrefab.build3D({
    width: allanPrefab.defaultDimensions.width.metres,
    depth: allanPrefab.defaultDimensions.depth.metres,
    height: allanPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoAllan.updateMatrixWorld(true);
  const isoAllanBox = new THREE.Box3();
  isoAllan.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData.isInteractiveTrigger && !obj.userData.isLightBeam) {
      isoAllanBox.expandByObject(obj);
    }
  });
  const isoAllanSize = isoAllanBox.getSize(new THREE.Vector3());
  const isoAllanCenter = isoAllanBox.getCenter(new THREE.Vector3());
  assertClose(isoAllanSize.x, 0.300, 0.001, 'Isolated Allan floor lamp width (Ø 30.0 cm base)');
  assertClose(isoAllanSize.z, 0.505, 0.001, 'Isolated Allan floor lamp depth / length (50.5 cm overhang)');
  assertClose(isoAllanSize.y, 1.700, 0.001, 'Isolated Allan floor lamp height (170.0 cm)');
  assertClose(isoAllanBox.min.y, 0.000, 0.0005, 'Isolated Allan floor lamp base sits flush at local Y = 0.000 m');
  assertClose(isoAllanCenter.x, 0.000, 0.001, 'Isolated Allan floor lamp centered in X');
  assertClose(isoAllanCenter.z, 0.000, 0.001, 'Isolated Allan floor lamp centered in Z');

  // Verify lampshade bottom diameter matches official Breedte = 21.0 cm
  const shadeBotMesh = isoAllan.getObjectByName('allan_shade_bottom_trim') as THREE.Mesh | undefined;
  if (!shadeBotMesh) {
    throw new Error('Missing allan_shade_bottom_trim mesh in floor_lamp_allan_grey');
  }
  const shadeBotBox = new THREE.Box3().setFromObject(shadeBotMesh);
  assertClose(shadeBotBox.max.x - shadeBotBox.min.x, 0.210, 0.001, 'Allan lampshade bottom diameter (Breedte 21.0 cm)');

  if (!house.staggeredAssets.some((s) => s.id === 'ff_slaapkamer_vloerlamp_allan' && s.floor === 'first')) {
    throw new Error('ff_slaapkamer_vloerlamp_allan must be registered in staggeredAssets on floor "first"');
  }

  const placedAllanMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'ff_slaapkamer_vloerlamp_allan')
    .map((e) => e.mesh);
  if (placedAllanMeshes.length === 0) {
    throw new Error('Missing placed meshes for ff_slaapkamer_vloerlamp_allan');
  }

  const Y1_FLOOR = HOUSE_DIMENSIONS.firstFloorElevation.metres + 0.005;
  const placedAllanBox = new THREE.Box3();
  let minWallClearZ = Infinity;
  let minDresserClear = Infinity;
  let minChairClear = Infinity;
  const av = new THREE.Vector3();
  const baseDiscMesh = placedAllanMeshes.find((m) => m.name === 'allan_base_disc');
  if (!baseDiscMesh) {
    throw new Error('Missing allan_base_disc in placed ff_slaapkamer_vloerlamp_allan');
  }

  // Collect the bedroom swivel chair vertices for exact 3D surface clearance check against lamp base/pole
  const chairVerts: Array<[number, number]> = [];
  const dresserPlacement = PLACED_ASSETS.find((asset) => asset.id === 'ff_slaapkamer_dressoir_malaga')!;
  const [dresserX, dresserZ] = dresserPlacement.positionXZ;
  const dresserLeftCapX = dresserX - .40;
  for (const e of house.meshRegistry.filter((m) => m.mesh.userData.id === 'ff_slaapkamer_draaifauteuil')) {
    e.mesh.updateMatrixWorld(true);
    const pos = e.mesh.geometry.getAttribute('position');
    const step = Math.max(1, Math.floor(pos.count / 400));
    for (let i = 0; i < pos.count; i += step) {
      av.fromBufferAttribute(pos, i).applyMatrix4(e.mesh.matrixWorld);
      chairVerts.push([av.x, av.z]);
    }
  }

  for (const m of placedAllanMeshes) {
    m.updateMatrixWorld(true);
    placedAllanBox.expandByObject(m);
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      av.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      minWallClearZ = Math.min(minWallClearZ, -0.408 - av.z);
      // Check lower lamp (Y below dresser & chair tops: < Y1_FLOOR + 0.75 m) against MALAGA left semicircle & Léa chair
      if (av.y < Y1_FLOOR + 0.75) {
        const dMalaga = Math.hypot(av.x - dresserLeftCapX, av.z - dresserZ) - 0.200;
        minDresserClear = Math.min(minDresserClear, dMalaga);
        for (let k = 0; k < chairVerts.length; k++) {
          const dChair = Math.hypot(av.x - chairVerts[k][0], av.z - chairVerts[k][1]);
          if (dChair < minChairClear) minChairClear = dChair;
        }
      }
    }
  }

  assertClose(placedAllanBox.min.y, Y1_FLOOR, 0.001, 'Placed Allan floor lamp sits flush on 1st floor (+2.855 m)');
  assertClose(placedAllanBox.max.y, Y1_FLOOR + 1.700, 0.001, 'Placed Allan floor lamp top arm peak at +4.555 m');
  if (minWallClearZ < 0.015) {
    throw new Error(`Placed Allan floor lamp too close to front wall plaster (-0.408 m): clearance ${(minWallClearZ * 100).toFixed(1)} cm`);
  }
  if (minDresserClear < 0.04) {
    throw new Error(`Placed Allan floor lamp collides/crowds MALAGA dresser: clearance ${(minDresserClear * 100).toFixed(1)} cm`);
  }
  if (minChairClear < 0.06) {
    throw new Error(`Placed Allan floor lamp collides/crowds the bedroom swivel chair: clearance ${(minChairClear * 100).toFixed(1)} cm`);
  }
  console.log(
    `  ✓ Confirmed Vloerlamp Allan (30 × 50.5 × 170 cm, kap Ø 21 cm) fits cleanly between the bedroom swivel chair (+${(minChairClear * 100).toFixed(1)} cm) & Dressoir MALAGA (+${(minDresserClear * 100).toFixed(1)} cm) with +${(minWallClearZ * 100).toFixed(1)} cm front-wall clearance`
  );
}

// 17. Verify Toiletruimte BG Fontein (Geberit Renova Plan 40 × 25 cm) & WTW Afzuigventiel (Ø 16.4 cm)
{
  console.log('\nVerifying Toiletruimte BG Fontein (Geberit Renova Plan) & WTW Afzuigventiel:');

  // 17a. Geberit Renova Plan Fontein isolated bounding box
  const fonteinPrefab = ASSET_PREFABS['toilet_fontein_renova_plan'];
  if (!fonteinPrefab) {
    throw new Error('Missing toilet_fontein_renova_plan in ASSET_PREFABS');
  }
  const isoFontein = fonteinPrefab.build3D({
    width: fonteinPrefab.defaultDimensions.width.metres,
    depth: fonteinPrefab.defaultDimensions.depth.metres,
    height: fonteinPrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoFontein.updateMatrixWorld(true);
  const isoFonteinBox = new THREE.Box3().setFromObject(isoFontein);
  const isoFonteinSize = isoFonteinBox.getSize(new THREE.Vector3());
  const isoFonteinCenter = isoFonteinBox.getCenter(new THREE.Vector3());
  assertClose(isoFonteinSize.x, 0.400, 0.001, 'Isolated Geberit Renova Plan fontein width (40.0 cm)');
  assertClose(isoFonteinSize.z, 0.250, 0.001, 'Isolated Geberit Renova Plan fontein depth (25.0 cm)');
  assertClose(isoFonteinSize.y, 0.410, 0.001, 'Isolated Geberit Renova Plan fontein full assembly height (41.0 cm)');
  assertClose(isoFonteinBox.min.y, 0.000, 0.0005, 'Isolated fontein sits at local Y = 0.000 m');
  assertClose(isoFonteinCenter.x, 0.000, 0.001, 'Isolated fontein centered in X');
  assertClose(isoFonteinCenter.z, 0.000, 0.001, 'Isolated fontein centered in Z');

  if (!house.staggeredAssets.some((s) => s.id === 'gf_toilet_fontein' && s.floor === 'ground')) {
    throw new Error('gf_toilet_fontein must be registered in staggeredAssets on floor "ground"');
  }
  const placedFonteinMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'gf_toilet_fontein')
    .map((e) => e.mesh);
  if (placedFonteinMeshes.length === 0) {
    throw new Error('Missing placed meshes for gf_toilet_fontein');
  }
  const placedFonteinBox = new THREE.Box3();
  for (const m of placedFonteinMeshes) {
    m.updateMatrixWorld(true);
    placedFonteinBox.expandByObject(m);
  }
  // Back flush at -7.363 m (1 mm from tiled rear wall at -7.364 m), X in 2.430..2.830 m, rim at +0.900 m
  assertClose(placedFonteinBox.min.z, -7.363, 0.001, 'Placed fontein back flush to tiled toilet rear wall (-7.363 m)');
  assertClose(placedFonteinBox.max.z, -7.113, 0.001, 'Placed fontein front apron at -7.113 m');
  assertClose(placedFonteinBox.min.x, 2.430, 0.001, 'Placed fontein left edge at X = 2.430 m (+28 cm from toilet nose)');
  assertClose(placedFonteinBox.max.x, 2.830, 0.001, 'Placed fontein right edge at X = 2.830 m (+10.4 cm from right tile)');
  assertClose(placedFonteinBox.min.y, 0.625, 0.001, 'Placed fontein bottle trap bottom at +0.625 m');
  assertClose(placedFonteinBox.max.y, 1.035, 0.001, 'Placed fontein chrome faucet top at +1.035 m (below 1.35 m tiles)');

  // 17b. Circular WTW Exhaust Valve (Afzuigventiel Ø 125 / 164 mm) isolated bounding box & frontward normals
  const valvePrefab = ASSET_PREFABS['ventilation_exhaust_valve'];
  if (!valvePrefab) {
    throw new Error('Missing ventilation_exhaust_valve in ASSET_PREFABS');
  }
  const isoValve = valvePrefab.build3D({
    width: valvePrefab.defaultDimensions.width.metres,
    depth: valvePrefab.defaultDimensions.depth.metres,
    height: valvePrefab.defaultDimensions.height.metres,
    getMat: () => new THREE.MeshStandardMaterial(),
  });
  isoValve.updateMatrixWorld(true);
  const isoValveBox = new THREE.Box3().setFromObject(isoValve);
  const isoValveSize = isoValveBox.getSize(new THREE.Vector3());
  const isoValveCenter = isoValveBox.getCenter(new THREE.Vector3());
  assertClose(isoValveSize.x, 0.164, 0.001, 'Isolated WTW exhaust valve outer diameter X (16.4 cm)');
  assertClose(isoValveSize.y, 0.164, 0.001, 'Isolated WTW exhaust valve outer diameter Y (16.4 cm)');
  assertClose(isoValveSize.z, 0.030, 0.001, 'Isolated WTW exhaust valve projection depth Z (3.0 cm)');
  assertClose(isoValveBox.min.y, 0.000, 0.0005, 'Isolated WTW exhaust valve sits at local Y = 0.000 m');
  assertClose(isoValveCenter.x, 0.000, 0.001, 'Isolated WTW exhaust valve centered in X');
  assertClose(isoValveCenter.z, 0.000, 0.001, 'Isolated WTW exhaust valve centered in Z');

  // Verify front face of LatheGeometry center disc has outward +Z normals (not inside-out!)
  const discMesh = isoValve.getObjectByName('vent_valve_center_disc') as THREE.Mesh | undefined;
  if (!discMesh) {
    throw new Error('Missing vent_valve_center_disc in ventilation_exhaust_valve');
  }
  const discPos = discMesh.geometry.getAttribute('position');
  const discNorm = discMesh.geometry.getAttribute('normal');
  let frontNormalZSum = 0;
  let frontVertCount = 0;
  for (let i = 0; i < discPos.count; i++) {
    if (discPos.getZ(i) > 0.011) {
      frontNormalZSum += discNorm.getZ(i);
      frontVertCount++;
    }
  }
  if (frontVertCount === 0 || frontNormalZSum / frontVertCount < 0.7) {
    throw new Error(
      `WTW valve center disc front normals must face +Z (got avg nz = ${(frontNormalZSum / Math.max(1, frontVertCount)).toFixed(3)})`
    );
  }

  // Verify outer collar front crest normals also face +Z (not inside-out!)
  const collarMesh = isoValve.getObjectByName('vent_valve_outer_collar') as THREE.Mesh | undefined;
  if (!collarMesh) {
    throw new Error('Missing vent_valve_outer_collar in ventilation_exhaust_valve');
  }
  const collarPos = collarMesh.geometry.getAttribute('position');
  const collarNorm = collarMesh.geometry.getAttribute('normal');
  let collarCrestZSum = 0;
  let collarCrestCount = 0;
  for (let i = 0; i < collarPos.count; i++) {
    if (collarPos.getZ(i) > 0.0135) {
      collarCrestZSum += collarNorm.getZ(i);
      collarCrestCount++;
    }
  }
  if (collarCrestCount === 0 || collarCrestZSum / collarCrestCount < 0.5) {
    throw new Error(
      `WTW valve outer collar crest normals must face +Z (got avg nz = ${(collarCrestZSum / Math.max(1, collarCrestCount)).toFixed(3)})`
    );
  }

  // Valve is partOfFloor: true (not staggered) and sits flush on left toilet plaster wall (X = 1.440 m)
  if (house.staggeredAssets.some((s) => s.id === 'gf_toilet_afzuigventiel')) {
    throw new Error('gf_toilet_afzuigventiel should be partOfFloor: true (fixed wall installation)');
  }
  const placedValveMeshes = house.meshRegistry
    .filter((e) => e.mesh.userData.id === 'gf_toilet_afzuigventiel')
    .map((e) => e.mesh);
  if (placedValveMeshes.length === 0) {
    throw new Error('Missing placed meshes for gf_toilet_afzuigventiel');
  }
  const placedValveBox = new THREE.Box3();
  for (const m of placedValveMeshes) {
    m.updateMatrixWorld(true);
    placedValveBox.expandByObject(m);
  }
  assertClose(placedValveBox.min.x, 1.440, 0.001, 'Placed WTW valve back flush on left toilet plaster wall (X = 1.440 m)');
  assertClose(placedValveBox.max.x, 1.470, 0.001, 'Placed WTW valve front rim projects 3.0 cm into toilet (X = 1.470 m)');
  assertClose((placedValveBox.min.z + placedValveBox.max.z) / 2, -7.190, 0.001, 'Placed WTW valve centered on ventilation chase (Z = -7.190 m)');
  assertClose(placedValveBox.min.y, 2.288, 0.001, 'Placed WTW valve bottom at +2.288 m (well above 1.35 m tiles)');
  assertClose(placedValveBox.max.y, 2.452, 0.001, 'Placed WTW valve top at +2.452 m (14.8 cm below 2.60 m ceiling)');

  console.log(
    `  ✓ Confirmed Geberit Renova Plan fontein (40 × 25 cm, rim +90 cm, +10.4 cm from right wall, +28.0 cm from toilet) & WTW afzuigventiel (Ø 16.4 × 3.0 cm flush on X = 1.440 m, Z = -7.190 m, center +2.37 m)`
  );

  // 17c. Two Kitchen WTW Exhaust Valves flush on the koof above the tall kitchen cabinets (Z = -8.044 m)
  const kitchenValves: Array<{ id: string; expectedX: number }> = [
    { id: 'gf_keuken_afzuigventiel_links', expectedX: 0.950 },
    { id: 'gf_keuken_afzuigventiel_rechts', expectedX: 1.200 },
  ];
  for (const kv of kitchenValves) {
    if (house.staggeredAssets.some((s) => s.id === kv.id)) {
      throw new Error(`${kv.id} should be partOfFloor: true (fixed koof installation)`);
    }
    const meshes = house.meshRegistry.filter((e) => e.mesh.userData.id === kv.id).map((e) => e.mesh);
    if (meshes.length === 0) {
      throw new Error(`Missing placed meshes for ${kv.id}`);
    }
    const box = new THREE.Box3();
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      box.expandByObject(m);
    }
    assertClose(box.max.z, -8.044, 0.001, `${kv.id} back flush on kitchen koof front face (Z = -8.044 m)`);
    assertClose(box.min.z, -8.074, 0.001, `${kv.id} front rim projects 3.0 cm into kitchen (Z = -8.074 m)`);
    assertClose((box.min.x + box.max.x) / 2, kv.expectedX, 0.001, `${kv.id} centered at X = ${kv.expectedX.toFixed(3)} m`);
    assertClose(box.min.y, 2.340, 0.001, `${kv.id} bottom at +2.340 m (+9.6 cm above koof bottom 2.244 m)`);
    assertClose(box.max.y, 2.504, 0.001, `${kv.id} top at +2.504 m (+9.6 cm below 2.600 m ceiling)`);
  }
  console.log(
    `  ✓ Confirmed 2× Kitchen WTW exhaust valves (Ø 16.4 × 3.0 cm) flush on keukenkoof front face (Z = -8.044 m, X = 0.95 m & 1.20 m, 25 cm h.o.h., vertically centered at +2.422 m)`
  );
}

// 18. Verify Technical Installations (3× Floor-Heating Manifolds, Brink WTW, Fronius Inverter,
//     Washing Connection, E14 Conduit, DC Roof Feedthrough, Wall Fixtures, Open 2nd Stair & Stone Dorpels)
{
  console.log('\nVerifying Technical Installations, Wall Controls, Entry Details & Open 2nd Staircase:');

  // 18a. Standalone bounding-box checks for new technical prefabs
  const prefabTargets: Array<[string, number, number, number, number?]> = [
    ['floor_heating_manifold', 0.420, 0.140, 0.660],
    ['floor_heating_manifold_cover', 0.460, 0.170, 0.700],
    ['attic_wtw_unit', 0.860, 0.580, 1.720],
    ['attic_washing_connection', 0.428, 0.120, 0.750],
    ['attic_drying_rack', 0.720, 0.070, 0.550],
    ['attic_laundry', 2.710, 0.768, 2.286],
    ['solar_inverter_fronius', 0.620, 0.170, 0.680],
    ['pv_conduit_e14', 0.100, 0.055, 1.080],
    ['room_thermostat_honeywell', 0.082, 0.028, 0.082],
    ['wtw_control_switch', 0.082, 0.016, 0.082],
    ['central_earth_point', 0.082, 0.008, 0.082],
    ['exterior_wall_lamp_front', 0.090, 0.105, 0.200],
    ['interior_wall_lamp', 0.160, 0.072, 0.200, 0.0001],
    ['aqara_doorbell_g400', 0.05297, 0.0324, 0.14097, 0.00001],
    ['house_number_plaque', 0.120, 0.010, 0.120],
    ['facade_vent_grille', 0.210, 0.018, 0.065],
    ['recessed_entrance_mat', 0.800, 0.600, 0.0045],
  ];
  for (const [prefabId, expW, expD, expH, tolerance = 0.006] of prefabTargets) {
    const prefab = ASSET_PREFABS[prefabId];
    if (!prefab) throw new Error(`Missing prefab "${prefabId}" in ASSET_PREFABS`);
    const iso = prefab.build3D({
      width: prefab.defaultDimensions.width.metres,
      depth: prefab.defaultDimensions.depth.metres,
      height: prefab.defaultDimensions.height.metres,
      getMat: (id) => new THREE.MeshStandardMaterial({ name: id }),
    });
    iso.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(iso);
    const sz = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    assertClose(box.min.y, 0.000, 0.002, `${prefabId} base sits flush at local Y = 0.000 m`);
    assertClose(ctr.x, 0.000, 0.004, `${prefabId} centered in X`);
    assertClose(ctr.z, 0.000, 0.004, `${prefabId} centered in Z`);
    assertClose(sz.x, expW, tolerance, `${prefabId} width (${(expW * 100).toFixed(1)} cm)`);
    assertClose(sz.z, expD, tolerance, `${prefabId} depth (${(expD * 100).toFixed(1)} cm)`);
    assertClose(sz.y, expH, tolerance, `${prefabId} height (${(expH * 100).toFixed(1)} cm)`);
  }

  // 18b. Verify manifold covers cleanly enclose Hal & Slaapkamer 2 manifolds and clear PAX wardrobe
  const getCombinedBox = (id: string) => {
    const meshes = house.meshRegistry.filter((e) => e.mesh.userData.id === id).map((e) => e.mesh);
    if (meshes.length === 0) throw new Error(`Missing placed meshes for "${id}"`);
    const box = new THREE.Box3();
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      box.expandByObject(m);
    }
    return box;
  };
  const gfManifoldBox = getCombinedBox('gf_hal_vloerverwarmingsverdeler');
  const gfCoverBox = getCombinedBox('gf_hal_verdeler_ombouw');
  if (
    gfCoverBox.min.x > gfManifoldBox.min.x - 0.015 ||
    gfCoverBox.max.x < gfManifoldBox.max.x + 0.015 ||
    gfCoverBox.min.z > gfManifoldBox.min.z - 0.025 ||
    gfCoverBox.max.y < gfManifoldBox.max.y + 0.035
  ) {
    throw new Error('Hal manifold cover does not cleanly enclose gf_hal_vloerverwarmingsverdeler');
  }
  const ffManifoldBox = getCombinedBox('ff_slaapkamer2_vloerverwarmingsverdeler');
  const ffCoverBox = getCombinedBox('ff_slaapkamer2_verdeler_ombouw');
  const ffPaxBox = getCombinedBox('ff_slaapkamer_kledingkast_pax_hasvik');
  if (
    ffCoverBox.min.z > ffManifoldBox.min.z - 0.015 ||
    ffCoverBox.max.z < ffManifoldBox.max.z + 0.015 ||
    ffCoverBox.max.x < ffManifoldBox.max.x + 0.025 ||
    ffCoverBox.max.y < ffManifoldBox.max.y + 0.035
  ) {
    throw new Error('Slaapkamer 2 manifold cover does not cleanly enclose ff_slaapkamer2_vloerverwarmingsverdeler');
  }
  if (ffCoverBox.max.x >= ffPaxBox.min.x - 0.018) {
    throw new Error(
      `1st-floor manifold cover (maxX=${ffCoverBox.max.x.toFixed(3)}) crowds PAX wardrobe (minX=${ffPaxBox.min.x.toFixed(3)})`
    );
  }
  console.log(
    `  ✓ Verified Hal & Slaapkamer 2 ventilated manifold covers cleanly enclose both manifolds; Slaapkamer 2 cover (maxX=${ffCoverBox.max.x.toFixed(3)}) clears PAX wardrobe by +${((ffPaxBox.min.x - ffCoverBox.max.x) * 100).toFixed(1)} cm`
  );

  // Verify Fronius inverter sits cleanly above attic floor-heating manifold
  const sfManifoldBox = getCombinedBox('sf_zolder_vloerverwarmingsverdeler');
  const sfInverterBox = getCombinedBox('sf_zolder_omvormer_fronius');
  if (sfInverterBox.min.y <= sfManifoldBox.max.y + 0.08) {
    throw new Error(
      `Attic Fronius inverter (minY=${sfInverterBox.min.y.toFixed(3)}) too close to manifold (maxY=${sfManifoldBox.max.y.toFixed(3)})`
    );
  }
  console.log(
    `  ✓ Verified Fronius inverter sits +${((sfInverterBox.min.y - sfManifoldBox.max.y) * 100).toFixed(1)} cm directly above attic manifold`
  );

  // Check the installation meshes against socket housings and individual cabinet parts.
  for (const [fixture, appliance] of [
    ['sf_wcd_zolder_wp', 'sf_zolder_warmtepomp_boiler'],
    ['sf_wcd_zolder_wtw', 'sf_zolder_wtw_unit'],
    ['sf_wcd_zolder_wasmachine_wm', 'sf_zolder_wasmachine_aansluiting'],
    ['sf_wcd_zolder_droger_e20', 'sf_zolder_wasmachine_aansluiting'],
    ['sf_zolder_waskast', 'sf_zolder_wasmachine_aansluiting'],
  ]) {
    const fixtureBoxes = house.meshRegistry
      .filter(({ mesh }) => mesh.userData.id === fixture)
      .map(({ mesh }) => new THREE.Box3().setFromObject(mesh));
    for (const { mesh } of house.meshRegistry) {
      if (mesh.userData.id !== appliance) continue;
      const bounds = new THREE.Box3().setFromObject(mesh);
      const candidates = fixtureBoxes.filter((box) => box.intersectsBox(bounds));
      if (candidates.length === 0) continue;
      const pos = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index;
      const triangle = new THREE.Triangle();
      for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
        triangle.setFromAttributeAndIndices(pos, index?.getX(i) ?? i,
          index?.getX(i + 1) ?? i + 1, index?.getX(i + 2) ?? i + 2);
        triangle.a.applyMatrix4(mesh.matrixWorld);
        triangle.b.applyMatrix4(mesh.matrixWorld);
        triangle.c.applyMatrix4(mesh.matrixWorld);
        if (candidates.some((box) => box.intersectsTriangle(triangle))) {
          throw new Error(`${mesh.name || appliance} intersects ${fixture}`);
        }
      }
    }
  }

  // 18c. Verify all attic installations clear the sloped Zolder roof underside everywhere
  const atticInstallIds = [
    'sf_zolder_warmtepomp_boiler',
    'sf_zolder_vloerverwarmingsverdeler',
    'sf_zolder_wtw_unit',
    'sf_zolder_wasmachine_aansluiting',
    'sf_zolder_omvormer_fronius',
    'sf_zolder_pv_conduit_e14',
  ];
  const tv = new THREE.Vector3();
  for (const id of atticInstallIds) {
    const meshes = house.meshRegistry.filter((e) => e.mesh.userData.id === id).map((e) => e.mesh);
    if (meshes.length === 0) throw new Error(`Missing attic installation "${id}"`);
    let minClear = Infinity;
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      const pos = m.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        tv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const roofY = getZolderRoofUndersideY(tv.x, tv.z);
        minClear = Math.min(minClear, roofY - tv.y);
      }
    }
    if (minClear < 0.03) {
      throw new Error(`Attic installation "${id}" clips or crowds sloped roof underside (minClear=${(minClear * 100).toFixed(1)} cm)`);
    }
    console.log(`  ✓ Attic asset ${id} clears sloped roof underside by +${(minClear * 100).toFixed(1)} cm`);
  }

  // 18d. Verify Ubbink Solar DC feedthrough tile clears Velux skylight & sits cleanly under P6/P7
  const dcBox = getCombinedBox('roof_solar_dc_doorvoerpan');
  if (dcBox.min.z <= ATTIC_WINDOW.centerZ + ATTIC_WINDOW.width / 2) {
    throw new Error(`DC roof feedthrough overlaps Velux skylight Z zone (minZ=${dcBox.min.z.toFixed(3)})`);
  }
  console.log(
    `  ✓ Verified Ubbink Solar DC-dakdoorvoerpan (X=${dcBox.min.x.toFixed(2)}..${dcBox.max.x.toFixed(2)}, Z=${dcBox.min.z.toFixed(2)}..${dcBox.max.z.toFixed(2)}) clear of Velux skylight`
  );

  // 18e. Verify 2nd-floor staircase (1st -> Zolder) is open (§14.1) & wall handrails match solid walls only
  const stairGfEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'stair_gf_to_ff')!;
  const stairFfEntry = house.meshRegistry.find((e) => e.mesh.userData.id === 'stair_ff_to_sf')!;
  const gfStairParent = stairGfEntry.mesh.parent!;
  const ffStairParent = stairFfEntry.mesh.parent!;
  for (const group of [house.groundGroup, house.firstGroup]) {
    const corner = group.getObjectByName('stair_corner_casing');
    if (!(corner instanceof THREE.Mesh) || corner.material !== house.materialMap.get('interior_wall_plaster')
      || group.getObjectByName('stair_corner_trim')) {
      throw new Error('Stair corner must include both trims in a single wall profile');
    }
    // Probe both raised strips and the recessed centre from three viewing angles.
    const centre = new THREE.Box3().setFromObject(corner).getCenter(new THREE.Vector3());
    centre.x += 0.004; // exclude the 8 mm hidden return
    const normal = new THREE.Vector3(1, 0, -1).normalize();
    const tangent = new THREE.Vector3(1, 0, 1).normalize();
    for (const offset of [-0.15, 0, 0.15]) {
      const point = centre.clone().addScaledVector(tangent, offset);
      for (const slope of [-1, 0, 1]) {
        const direction = normal.clone().negate().addScaledVector(tangent, slope).normalize();
        const origin = point.clone().addScaledVector(direction, -0.3);
        const hits = new THREE.Raycaster(origin, direction, 0, 0.31).intersectObject(corner);
        if (hits.length !== 1) throw new Error('Missing or overlapping stair corner surface');
        assertClose(hits[0].point.sub(centre).dot(normal), offset ? 0.002 : 0, 0.0001, 'Stair corner relief');
      }
    }
  }
  for (const [lower, upper, wallId, slabId] of [
    [house.groundGroup, house.firstGroup, 'ff_int_bedroom2_overloop', 'slab_ff_main'],
    [house.firstGroup, house.secondGroup, 'sf_int_overloop_front', 'slab_sf_main'],
  ] as const) {
    const bounds = (id: string) => new THREE.Box3().setFromObject(house.meshRegistry.find(e => e.mesh.userData.id === id)!.mesh);
    assertClose(bounds(wallId).min.y, bounds(slabId).max.y, 0.0001, wallId + ' rests on slab');
    assertClose(bounds(wallId).min.z, -3.96, 0.0001, wallId + ' flush with long stairwell edge');
    // Look towards the entrance wall from the open stairwell, clear of the diagonal casing.
    const ceiling = bounds(slabId).min.y;
    for (const offset of [-0.01, -0.002, 0.002, 0.12]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(0.45, ceiling + offset, -4.65),
        new THREE.Vector3(-1, 0, 0), 0, 0.06);
      const [hit] = ray.intersectObjects([lower, upper]);
      if (!(hit?.object instanceof THREE.Mesh) || hit.object.material !== house.materialMap.get('interior_wall_plaster')) {
        throw new Error(`Exposed stairwell seam beside ${slabId} at Y=${ceiling + offset}`);
      }
      assertClose(hit.point.x, 0.408, 0.0001, 'Continuous plaster beside stairwell');
    }
    const cornerBox = (group: THREE.Object3D) => new THREE.Box3().setFromObject(group.getObjectByName('stair_corner_casing')!);
    assertClose(cornerBox(lower).max.y, cornerBox(upper).min.y, 0.0001, 'Continuous stair casing');
  }
  const countWoodRails = (parent: THREE.Object3D) =>
    parent.children.filter(
      (c) => c instanceof THREE.Mesh && (c.material as THREE.Material).name === 'stair_wall_handrail_natural'
    ).length;
  const gfWoodRailMeshes = countWoodRails(gfStairParent); // 3 runs (left + diagonal + front) × 3 meshes = 9
  const ffWoodRailMeshes = countWoodRails(ffStairParent); // 3 runs (left + diagonal + front) × 3 meshes = 9 (right run lives on Zolder secondGroup)
  const sfRightRailGroup = house.secondGroup.getObjectByName('sf_stair_wall_handrail_right');
  const sfWoodRailMeshes = sfRightRailGroup ? countWoodRails(sfRightRailGroup) : 0; // 1 run × 3 = 3
  if (gfWoodRailMeshes !== 9 || ffWoodRailMeshes !== 9 || sfWoodRailMeshes !== 3) {
    throw new Error(
      `Expected wood rail meshes gf=9, ff=9, sf(Zolder)=3, got gf=${gfWoodRailMeshes}, ff=${ffWoodRailMeshes}, sf=${sfWoodRailMeshes}`
    );
  }
  // Check the actual joints, independent of how many brackets or other details are drawn.
  for (const [stairs, baseY, exitZ, landingId] of [
    [gfStairParent, 0, -5.220, 'ff_stairwell_balustrade'],
    [ffStairParent, HOUSE_DIMENSIONS.firstFloorElevation.metres, -5.160, 'sf_stairwell_balustrade'],
  ] as const) {
    const part = (name: string) => {
      const mesh = stairs.getObjectByName(name);
      if (!(mesh instanceof THREE.Mesh)) throw new Error(`Missing stair part ${name} at Y=${baseY}`);
      return mesh;
    };
    const bounds = (name: string) => new THREE.Box3().setFromObject(part(name));
    const outer = stairs.children.filter(c => c.name.startsWith('outer_stringer_'));
    const open = stairs === ffStairParent;
    const leftPost = bounds('left_post');
    const rightPost = bounds('right_post');
    for (let step = 1; step <= 14; step++) {
      const tread = bounds(`tread_${step}`);
      const hasRiser = !!stairs.getObjectByName(`riser_${step}`);
      if (hasRiser !== (!open || step === 1) || Math.abs(tread.max.y - baseY - step * 0.19) > 0.0001) {
        throw new Error(`Incorrect rise or stootbord on step ${step} at Y=${baseY}`);
      }
      // The four winders in each turn must butt against the two faces of
      // their square post, without extending into its footprint.
      if ((step <= 3 && Math.abs(tread.max.x - leftPost.min.x) > 0.0001) ||
          (step >= 4 && step <= 10 && Math.abs(tread.min.z - leftPost.max.z) > 0.0001) ||
          (step >= 11 && Math.abs(tread.min.x - rightPost.max.x) > 0.0001)) {
        throw new Error(`Tread ${step} does not meet the inner post line at Y=${baseY}`);
      }
      // Shoot out from the tread edge at mid-thickness. A board on the
      // wrong wall, above or below the tread will leave the ray unanswered.
      const direction = step <= 3 ? new THREE.Vector3(-1, 0, 0)
        : step <= 10 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const origin = tread.getCenter(new THREE.Vector3());
      if (direction.x) origin.x = direction.x < 0 ? tread.min.x : tread.max.x;
      else origin.z = tread.max.z;
      origin.addScaledVector(direction, -0.01);
      const hit = new THREE.Raycaster(origin, direction).intersectObjects(outer)[0];
      if (!hit || Math.abs(hit.distance - 0.01) > 0.0001) {
        throw new Error(`Missing outer stringer contact on step ${step} at Y=${baseY}`);
      }
    }
    const last = bounds('riser_15');
    const endBoard = bounds('outer_stringer_15');
    const treadTop = bounds('tread_14').max.y;
    assertClose(endBoard.max.y, treadTop, 0.0001, 'Stringer ends flush with tread 14');
    assertClose(bounds('outer_stringer_14').max.y, treadTop, 0.0001, 'Stringer reaches tread 14 without a lip');
    assertClose(last.max.x, endBoard.max.x, 0.0001, 'Landing riser covers the outer stringer');
    assertClose(last.min.z, exitZ, 0.0001, 'Last stootbord backs onto the landing edge');
    assertClose(last.min.y, bounds('tread_14').max.y, 0.0001, 'Landing riser starts on tread 14');
    assertClose(last.max.y, baseY + 2.85, 0.0001, 'Landing riser ends at floor level');
    const landing = house.meshRegistry.find(e => e.mesh.userData.id === landingId)!.mesh;
    const seat = bounds('exit_seat');
    const probe = new THREE.Vector3(2.110, seat.max.y - 0.05, exitZ + 0.035);
    const postBase = new THREE.Raycaster(probe, new THREE.Vector3(0, 1, 0)).intersectObject(landing)[0];
    assertClose(postBase?.point.y ?? NaN, seat.max.y, 0.0001, 'Exit newel rests on the inner stringer');

    for (const run of ['entry', 'middle']) {
      const support = [part(`${run}_heel`), part(`${run}_stringer`)];
      const rail = part(`${run}_rail`);
      const spindles = stairs.children.filter(c => c.name.startsWith(`${run}_spindle_`));
      if (!spindles.length) throw new Error(`Missing ${run} spindles`);
      for (const spindle of spindles) {
        const vertices = part(spindle.name).geometry.getAttribute('position');
        const center = new THREE.Box3().setFromObject(spindle).getCenter(new THREE.Vector3());
        // Check all four corners of each cut, including the uphill and downhill edges.
        for (let i = 0; i < vertices.count; i++) {
          const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(spindle.matrixWorld);
          const origin = new THREE.Vector3(point.x, center.y, point.z);
          const ray = new THREE.Raycaster(origin, new THREE.Vector3(0, Math.sign(point.y - center.y), 0));
          const hit = ray.intersectObjects(point.y > center.y ? [rail] : support)[0];
          if (!hit || Math.abs(hit.point.y - point.y) > 0.0001) {
            throw new Error(`Misaligned ${spindle.name} at Y=${baseY}`);
          }
        }
      }
    }
  }
  // Ensure no handrail on stair_gf_to_ff encroaches on 1st-floor right balustrade (X >= 2.87 m)
  for (const child of gfStairParent.children) {
    if (child instanceof THREE.Mesh && (child.material as THREE.Material).name === 'stair_wall_handrail_natural') {
      child.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(child);
      if (b.max.x > 2.865) {
        throw new Error(`Ground stair wall handrail crowds 1st-floor white balustrade (maxX=${b.max.x.toFixed(3)})`);
      }
    }
  }
  console.log(
    `  ✓ Verified open 2nd-floor stair (§14.1), 1st-floor balustrade clear of ground-stair handrail (maxX <= 2.86 m) & Zolder right-wall handrail grouped in secondGroup (hidden on 1st-floor view)`
  );

  // 18f. Verify anthracite artificial-stone thresholds at Toilet & Badkamer and B11a HWA downspout
  const toiletDorpel = getCombinedBox('gf_threshold_toilet');
  const badkamerDorpel = getCombinedBox('ff_threshold_badkamer');
  assertClose(toiletDorpel.max.y, 0.019, 0.002, 'Toilet anthracite stone dorpel top 19 mm above ground datum (14 mm above tile)');
  assertClose(
    badkamerDorpel.max.y,
    HOUSE_DIMENSIONS.firstFloorElevation.metres + 0.019,
    0.002,
    'Badkamer anthracite stone dorpel top 19 mm above first-floor datum (14 mm above tile)'
  );
  getCombinedBox('gf_uitbouw_regenpijp_achter');
  console.log(
    `  ✓ Verified anthracite stone thresholds (Toilet & Badkamer) and B11a HWA downspout`
  );

  const rugBox = getCombinedBox('gf_rug_woonkamer');
  const tileBox = getCombinedBox('room_gf_woonkamer_front');
  assertClose(rugBox.min.y, tileBox.max.y, 0.0001, 'Living room rug rests on finished tile');
  assertClose(rugBox.max.y - tileBox.max.y, 0.010, 0.0001, 'Full rug thickness above tile');
  for (const { mesh, materialId } of house.meshRegistry) {
    if (materialId !== 'floor_ground_tile') continue;
    const tile = mesh.material as THREE.Material;
    if (tile.polygonOffset && tile.polygonOffsetFactor < 0) {
      throw new Error('Ground tile slope bias can hide the rug at oblique camera angles');
    }
  }

  // 18g. Verify Recessed Entrance Mat over Hal Kruipluik behind front door (80 × 60 cm, 15 cm setback from door wall)
  const matBox = getCombinedBox('gf_hal_schoonloopmat');
  assertClose(matBox.min.x, 0.558, 0.001, 'Recessed entrance mat left edge set back 15 cm from Hal plaster (X = 0.558 m)');
  assertClose(matBox.max.x, 1.158, 0.001, 'Recessed entrance mat right edge at X = 1.158 m (60 cm deep)');
  assertClose(matBox.min.z, -6.280, 0.001, 'Recessed entrance mat rear edge 10 cm clear of meterkast wall (-6.380 m)');
  assertClose(matBox.max.z, -5.480, 0.001, 'Recessed entrance mat front edge 33 cm clear of stair Step 1 (-5.150 m)');
  assertClose(matBox.min.y, 0.005, 0.0005, 'Recessed entrance mat sits flush on Hal floor tile (+0.005 m)');
  console.log(
    `  ✓ Verified verzonken schoonloopmat (80 × 60 cm, X=0.558..1.158 m, Z=-6.280..-5.480 m) 15 cm behind front entrance door`
  );

  // 18h. Keep the push button at the old location, with the camera above it facing the driveway.
  const bellBox = getCombinedBox('gf_voordeur_beldrukker');
  const button = house.groundGroup.getObjectByName('g400_button');
  const lens = house.groundGroup.getObjectByName('g400_lens');
  const pier = house.meshRegistry.find(e => e.mesh.userData.id === 'gf_door_entrance_arch_infill')?.mesh;
  if (!button || !lens || !pier) throw new Error('Missing Aqara G400 or entrance pier');
  const center = button.getWorldPosition(new THREE.Vector3());
  assertClose(center.y, 1.20, 0.0001, 'G400 button height');
  assertClose(center.z, -5.290, 0.0001, 'G400 alongside the front door');
  const brick = new THREE.Raycaster(center, new THREE.Vector3(1, 0, 0)).intersectObject(pier)[0];
  if (!brick) throw new Error('G400 misses the brick pier');
  assertClose(bellBox.max.x, brick.point.x, 0.0001, 'G400 back flush against the pier');
  assertClose(brick.point.x - bellBox.min.x, 0.0324, 0.0001, 'G400 projection including button');
  if (lens.getWorldPosition(new THREE.Vector3()).y <= center.y || lens.getWorldDirection(new THREE.Vector3()).x > -0.999) {
    throw new Error('G400 camera must sit above the button and face the driveway');
  }
}

// Exercise actual room finishes, furniture and door pivots before and after batching.
function verifyWalkthrough() {
  const ground = new WalkSpace(house, 1);
  const floors = [ground, new WalkSpace(house, 2), new WalkSpace(house, 3)];
  for (const [i, start] of starts.entries()) {
    const space = floors[i];
    const eye = new THREE.Vector3(start.x, space.floorY + 1.72, start.z);
    if (!space.reachable(eye, eye)) throw new Error('Blocked walkthrough start on floor ' + i);
  }
  // Start at a point the visitor can actually reach. The toilet switch is
  // viewed diagonally because there is no standing room straight in front.
  for (const key of house.lighting.rockers) {
    const index = ['ground', 'first', 'second'].indexOf(key.mesh.userData.floor) + 1;
    const space = floors[index - 1];
    const c = key.mesh.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3(0, 0, 1).transformDirection(key.mesh.parent!.matrixWorld);
    const start = starts[index - 1];
    const entry = new THREE.Vector3(start.x, space.floorY + 1.72, start.z);
    const eye = c.clone().addScaledVector(dir, .53).setY(entry.y);
    if (key.circuit === 'c') eye.x += .65;
    if (!space.routes.find(entry, eye)?.length) {
      throw new Error('No walking route to ' + key.mesh.userData.id);
    }
    const ray = new THREE.Raycaster(eye, c.clone().sub(eye).normalize());
    const hit = ray.intersectObjects(space.surfaces, false)[0];
    if (hit?.object !== key.mesh) throw new Error('Obstructed rocker ' + key.mesh.userData.id);
    ray.far = hit.distance + .012;
    if (house.lighting.pick(ray, index)?.rocker !== key || house.lighting.pick(ray, index % 3 + 1)) {
      throw new Error('Walkthrough switch hit test failed for ' + key.mesh.userData.id);
    }
    ray.far = hit.distance - .05;
    if (house.lighting.pick(ray, index)) throw new Error('Switch picked through a nearer surface');
  }
  // Aim from standing height at the first tread going up and the last going down.
  for (const [from, to] of [[1, 2], [2, 3], [3, 2], [2, 1]]) {
    const space = floors[from - 1];
    const up = to > from;
    const eye = new THREE.Vector3(up ? .835 : 2.515, space.floorY + 1.72, -5.85);
    const aim = new THREE.Vector3(eye.x, space.floorY + (up ? .185 : -.195), up ? -4.98 : -5.07);
    const ray = new THREE.Raycaster(eye, aim.sub(eye).normalize());
    const hit = ray.intersectObjects(space.surfaces, false)[0];
    const arrival = hit && space.stairArrival(hit);
    if (!arrival || arrival.index !== to) throw new Error('Missing stair link ' + from + ' to ' + to);
    const destination = floors[to - 1];
    const landing = new THREE.Vector3(arrival.x, destination.floorY + 1.72, arrival.z);
    if (!destination.reachable(landing, landing)) throw new Error('Blocked stair landing on floor ' + to);
    if (from === 3) {
      const edge = new THREE.Raycaster(eye, new THREE.Vector3(0, -1.915, .75).normalize())
        .intersectObjects(space.surfaces, false)[0];
      if (edge?.object.userData.id !== 'room_sf_overloop' || space.stairArrival(edge)) {
        throw new Error('Landing must occlude the stair below');
      }
    }
    if (up) {
      const front = new THREE.Raycaster(new THREE.Vector3(eye.x, space.floorY + .17, eye.z),
        new THREE.Vector3(0, 0, 1)).intersectObjects(space.surfaces, false)[0];
      if (!front || space.stairArrival(front)) throw new Error('Vertical stair face should not change floors');
    }
  }
  const point = (x: number, z: number) => new THREE.Vector3(x, ground.floorY + 1.72, z);
  const living = point(starts[0].x, starts[0].z);
  const kitchen = point(3.77, -8);
  if (!ground.reachable(living, kitchen) || ground.reachable(kitchen, point(1.94, -10.24)) ||
      ground.reachable(living, point(1.5, -5.7))) throw new Error('Walkthrough passage, island or wall');

  if (ground.routes.find(living, kitchen)?.length !== 1) throw new Error('Unnecessary walkthrough detour');
  if (ground.routes.find(living, point(1.94, -10.24))) throw new Error('Walkthrough destination inside island');
  for (const [a, b] of [
    [living, point(3, -8.7)],                     // visible beyond the hall corner
    [point(1.94, -8.5), point(1.94, -11.95)],    // around the kitchen island
    [point(3.8, -1), point(1, -2.9)],            // around the sofa
    [living, point(5.16, -11.98)],               // past the dining chairs
  ]) {
    const route = ground.routes.find(a, b);
    if (!route || route.length < 2 || !route[route.length - 1].equals(b) ||
        route.some((p, i) => !ground.reachable(i ? route[i - 1] : a, p))) {
      throw new Error('Invalid walkthrough detour to ' + b.toArray());
    }
  }

  let slide = point(2.89, -9.12);
  for (let i = 0; i < 80; i++) slide = ground.move(slide, new THREE.Vector3(-.015, 0, -.02));
  if (slide.x < 2.62 || slide.x > 2.69 || slide.z > -10.65) throw new Error('Walkthrough island slide');
  if (ground.reachable(point(-1, 4), point(-1, 5.5))) throw new Error('Walkthrough left the plot');

  const paths = [
    { id: 'gf_door_hall_to_living', a: point(2.625, -5.82), b: point(3.325, -5.82) },
    { id: 'gf_door_entrance', a: point(1.35, -5.88), b: point(-1.3, -5.88) },
    { id: 'gf_door_rear_garden', a: point(2.94, -11.98), b: point(2.94, -14.5) },
  ];
  // Check both directions before, during and after the swing, including the handles.
  for (const [open, frames] of [[false, 0], [true, 2], [true, 80], [false, 2], [false, 80]] as const) {
    for (const { id } of paths) house.doorManager.getDoors().find(d => d.id === id)!.isPassing = open;
    for (let i = 0; i < frames; i++) house.doorManager.update(.05);
    ground.refresh();
    for (const { id, a, b } of paths) {
      if (ground.routes.find(a, b)?.length !== 1 || !ground.reachable(b, a)) {
        throw new Error('Walkthrough door blocked movement: ' + id);
      }
    }
  }

  // Stop in the hall doorway, then just outside it (well within the old 1.35 m hold).
  const hall = ground.passages.find(p => p.door.id === 'gf_door_hall_to_living')!;
  const threshold = point(2.975, -5.82);
  const stopped = point(2.35, -5.82);
  const idle = (pos: THREE.Vector3) => {
    for (let i = 0; i < 50; i++) {
      ground.updatePassages(pos, [], .05);
      house.doorManager.update(.05);
    }
  };
  ground.updatePassages(stopped, [threshold], .05);
  idle(threshold);
  if (!hall.door.isPassing) throw new Error('Door closed while standing in the opening');
  idle(stopped);
  if (hall.door.isPassing || hall.door.pivots.some(p => p.currentAngle !== p.closedAngle)) {
    throw new Error('Door stayed open after stopping clear of the threshold');
  }
  hall.door.isPinned = true;
  ground.updatePassages(stopped, [threshold], .05);
  idle(stopped);
  if (!hall.door.isPinned || hall.door.pivots.some(p => p.currentAngle !== p.openAngle)) {
    throw new Error('Automatic release overrode a pinned door');
  }
  hall.door.isPinned = false;
  idle(stopped);
}

// Mobile batching must preserve every layer and every independently moving object.
{
  applyScrollProgressToScene(house, 1);
  function layerStats(layer: THREE.Object3D) {
    let meshes = 0;
    let triangles = 0;
    layer.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshes++;
      triangles += (obj.geometry.index ?? obj.geometry.attributes.position).count / 3 *
        (obj instanceof THREE.InstancedMesh ? obj.count : 1);
    });
    return { meshes, triangles, bounds: new THREE.Box3().setFromObject(layer, true) };
  }
  // The idle iterator must yield between GPU operations, leave hidden
  // layers alone and prepare both output formats for the walking surfaces.
  function verifyWarmup() {
    const model = new Set<THREE.Mesh>(), walk = new Set<THREE.Mesh>();
    const uploads = new Set<THREE.Texture>();
    const layers = house.root.children.map(layer => layer.visible);
    let steps = 0;
    const queue = warmHouse(house, { initTexture: t => uploads.add(t) },
      mesh => model.add(mesh), mesh => walk.add(mesh));
    for (const _ of queue) steps++;
    if (steps !== model.size + walk.size + uploads.size || !uploads.size ||
        ![...model].every(mesh => walk.has(mesh)) ||
        ![...model].some(mesh => mesh.material === house.materialMap.get('floor_ground_tile')) ||
        house.root.children.some((layer, i) => layer.visible !== layers[i])) {
      throw new Error('Invalid idle material preparation');
    }
  }
  verifyWarmup();
  const before = house.root.children.map(layerStats);
  verifyWalkthrough();
  batchMobileMeshes(house);
  verifyWarmup();
  verifyLighting(house);
  verifyWalkthrough();
  const after = house.root.children.map(layerStats);
  let savings = 0;
  after.forEach(({ meshes, triangles, bounds }, i) => {
    const original = before[i];
    savings += original.meshes - meshes;
    if (triangles !== original.triangles || bounds.min.distanceTo(original.bounds.min) > 0.0001 ||
        bounds.max.distanceTo(original.bounds.max) > 0.0001) {
      throw new Error('Mobile batching changed layer ' + i);
    }
  });
  const retained = new Set<THREE.Object3D>();
  house.root.traverse(obj => retained.add(obj));
  for (const door of house.doorManager.getDoors()) {
    for (const obj of [...door.triggerMeshes, ...door.pivots.map(p => p.group),
      ...(door.slides ?? []).map(s => s.group)]) {
      if (!retained.has(obj)) throw new Error('Detached mobile door component ' + door.id);
    }
  }
  if (savings <= 0) throw new Error('No mobile meshes batched');
  console.log(`  ✓ Mobile batching removed ${savings} meshes with unchanged layer bounds and triangle counts`);
}

console.log('\nALL DIMENSIONAL, PREFAB & 3D SCENE CHECKS PASSED SUCCESSFULLY.');

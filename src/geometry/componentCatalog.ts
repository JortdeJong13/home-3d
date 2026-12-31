import { bindSurface, FIXED } from '../viewer/lightingSurfaces';
import { buildFrontScreen, SOUTH_GLASS_ORDER } from './frontScreen';
import { cupboardPullFactory } from './cupboardPull';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MaterialId } from '../model/materials';
import {
  ACCENT_BRICK_MORTAR_HEX,
  applyAccentBrickVertexColors,
  hashAccentBrickSeed,
  pickAccentBrickColor,
} from '../model/accentBrickPalette';
import { applyScaledLocalTileUVs } from '../model/floorTileTexture';
import { applyWorldUpperOakUVs } from '../model/upperFloorOakTexture';
import { applyScaledLocalBergingCoatingUVs } from '../model/bergingCoatingTexture';
import { FloorLayerId, GROUND_TILE_TOP, FLOOR_FINISH_TOP, FLOOR_FINISH_THICKNESS, HOUSE_DIMENSIONS, ProvenanceType } from '../model/houseData';
import { InspectableMetadata, ElementCategory, RegisterMeshFn } from './houseBuilder';
import { InteractiveDoor } from '../viewer/interactiveDoors';
import {
  ENTRANCE_HEIGHT,
  buildDecorativeBrickArchMeshes,
  splitArchMesh,
  buildDoorLeafWithVisionCutout,
  createBrushedSteelLeverHandle,
} from '../assets/items/frontDoorArch';

/**
 * Canonical Architectural Component Prefab IDs
 *
 * Updating a prefab definition or its 3D builder function here automatically
 * updates every instance of that door/window/stair type across the entire house.
 */
export type OpeningPrefabId =
  | 'door_inner_standard_b77b'   // Standard inner door across ground, 1st, and 2nd floor (B77b)
  | 'door_inner_living_glass_b72'// Special oak + 4-light glass door from Hal to Woonkamer (B72, Eetkamer 3.png)
  | 'window_french_balcony_1st'  // 1st floor front & back French balcony double casement windows
  | 'window_gable_slot'          // Narrow vertical slot window (2nd floor front/rear gables)
  | 'window_slim_1st'            // Shared 1st floor slim window (35 × 160 cm, Overloop & Badkamer)
  | 'window_bedroom_side'        // 1st floor side bedroom window
  | 'window_living_front'        // Ground floor wide front living room window
  | 'window_living_side'         // Ground floor side living room window
  | 'door_entrance_front'        // Arched sage-green main entrance door on left facade
  | 'door_garden_double_b13'     // Rear extension double garden doors with sidelights (B13)
  | 'door_berging_garage_double' // Berging front up-and-over door
  | 'door_berging_garden_rear'   // Berging rear single garden door
  | 'neighbour_window_ground'    // Neighbour bnr. 56 ground floor front window (grey context)
  | 'neighbour_window_side'
  | 'neighbour_entrance_door'
  | 'neighbour_door_garden_double' // Neighbour bnr. 56 rear garden doors (grey context)
  | 'neighbour_french_balcony';  // Neighbour bnr. 56 1st floor French balcony (grey context)

export type OpeningBrickTrimStyle = 'none' | 'surround' | 'top_rollaag';

export const EXTERIOR_PLASTER_INSET = 0.008;
export const OPENING_REVEAL_EDGE_INSET = 0.006;

export function getExteriorOpeningFrame(wallThickness: number) {
  // Thin berging walls center the frame instead of recessing it from the exterior face.
  if (wallThickness <= 0.11) {
    return { frameDepth: Math.max(0.04, wallThickness - 0.002), frameCenterZ: 0 };
  }
  return {
    frameDepth: 0.11,
    frameCenterZ: Math.max(-wallThickness / 2 + 0.055, wallThickness / 2 - 0.11),
  };
}

export interface OpeningPrefabSpec {
  prefabId: OpeningPrefabId;
  defaultLabel: string;
  width: number;
  height: number;
  sillHeight: number;
  frameMaterial: MaterialId;
  panelMaterial: MaterialId;
  hasArchTrim?: boolean;
  hasTerracottaSurround?: boolean;
  hingeSide?: 'start' | 'end';
  swingSide?: '+z' | '-z';
  provenance: ProvenanceType;
  source: string;
}

/**
 * Single Source of Truth for Reusable Door & Window Prefabs
 */
export const OPENING_PREFABS: Record<OpeningPrefabId, OpeningPrefabSpec> = {
  // 1. Standard Interior Door (B77b stompe deur — shared across Toilet, Slaapkamer, Kast, Badkamer, Kantoor, Zolder)
  door_inner_standard_b77b: {
    prefabId: 'door_inner_standard_b77b',
    defaultLabel: 'Standaard Binnendeur B77b (98 × ca. 245 cm)',
    width: 0.98,
    height: 2.45,
    sillHeight: 0.00,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'door_interior_white',
    provenance: 'assumed',
    source: 'Hoogte geschat uit VK-06. Technische omschrijving §13 stompe deuren, B77b afgerond RVS beslag',
  },

  // 2. Special Ground Floor Living Room Door (B72 — oak frame with 4 glass panels, as in Eetkamer 3.png)
  door_inner_living_glass_b72: {
    prefabId: 'door_inner_living_glass_b72',
    defaultLabel: 'Eigen glasdeur hal–woonkamer na B72 (98 × ca. 245 cm)',
    width: 0.98,
    height: 2.45,
    sillHeight: 0.00,
    frameMaterial: 'door_interior_white',
    panelMaterial: 'window_glass_day',
    provenance: 'assumed',
    source: 'Hoogte geschat uit VK-06. B72 laat deur en kozijn vervallen. Eigen invulling volgens Eetkamer 3.png',
  },

  // 3. First Floor French Balcony Windows (Shared on Front Slaapkamer & Rear Kantoor)
  window_french_balcony_1st: {
    prefabId: 'window_french_balcony_1st',
    defaultLabel: 'Frans Balkon Dubbel Draairaam (140 × 230 cm)',
    width: 1.40,
    height: 2.30,
    sillHeight: 0.00,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'User specification (140 × 230 cm: 2 × 70 cm doors, sill 0 cm, front 64 cm from shared wall)',
  },

  // 4. Narrow Vertical Slot Window (2nd Floor Front/Rear Gables)
  window_gable_slot: {
    prefabId: 'window_gable_slot',
    defaultLabel: 'Topgevelraam Zolder (35 × 145 cm)',
    width: 0.35,
    height: 1.45,
    sillHeight: 0.85,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'assumed',
    source: 'VK-06 voor- en achtergevel. Raammaat en borstwering geschat.',
  },

  // 5. Shared 1st Floor Slim Window (Overloop Side & Badkamer Rear)
  window_slim_1st: {
    prefabId: 'window_slim_1st',
    defaultLabel: 'Smal Raam 1e Verdieping (35 × 160 cm)',
    width: 0.35,
    height: 1.60,
    sillHeight: 0.70,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'User specification (35 × 160 cm, sill 70 cm — shared Overloop & Badkamer)',
  },

  // 6. First Floor Side Bedroom Window (matched to ground floor side living room window)
  window_bedroom_side: {
    prefabId: 'window_bedroom_side',
    defaultLabel: 'Zijraam Slaapkamer 1e Verdieping (140 × 180 cm)',
    width: 1.40,
    height: 1.80,
    sillHeight: 0.50,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'User specification (140 × 180 cm, sill 50 cm, 86 cm from inside front wall)',
  },

  // 7. Ground Floor Wide Front Living Room Window
  window_living_front: {
    prefabId: 'window_living_front',
    defaultLabel: 'Voorraam Woonkamer (260 × 180 cm)',
    width: 2.60,
    height: 1.80,
    sillHeight: 0.50,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'User specification (260 × 180 cm, sill 50 cm: 185 cm fixed + 75 cm casement, 91 cm from inside left wall)',
  },

  // 8. Ground Floor Side Living Room Window
  window_living_side: {
    prefabId: 'window_living_side',
    defaultLabel: 'Zijraam Woonkamer (140 × 180 cm)',
    width: 1.40,
    height: 1.80,
    sillHeight: 0.50,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'User specification (140 × 180 cm, sill 50 cm, 86 cm from inside front wall)',
  },

  // 9. Front Entrance Door with Exterior-Only Decorative Brick Arch
  door_entrance_front: {
    prefabId: 'door_entrance_front',
    defaultLabel: 'Voordeur / Entree Hal (98 × ca. 240 cm + Decoratieve Boog)',
    width: 0.98,
    height: ENTRANCE_HEIGHT,
    sillHeight: 0.00,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'door_exterior_sage',
    hasArchTrim: true,
    provenance: 'assumed',
    source: 'Hoogte geschat uit VK-06. Verkooptekening VK-06 linkerzijgevel & Woning.jpg',
  },

  // 10. Rear Double Garden Doors with Sidelights (Option B13)
  door_garden_double_b13: {
    prefabId: 'door_garden_double_b13',
    defaultLabel: 'Dubbele Tuindeuren met Zijlichten B13 (340 × 235 cm)',
    width: 3.40,
    height: 2.35,
    sillHeight: 0.00,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_glass_day',
    hasTerracottaSurround: false,
    provenance: 'user_supplied',
    source: 'User specification: 180 cm dubbele tuindeuren + 80 cm zijlichten weerszijden (340 × 235 cm)',
  },

  // 11. Berging Garage Kanteldeur (Up-and-Over Tilt Door)
  door_berging_garage_double: {
    prefabId: 'door_berging_garage_double',
    defaultLabel: 'Garagedeur Kanteldeur (235 × ca. 235 cm)',
    width: 2.35,
    height: 2.35,
    sillHeight: 0.00,
    frameMaterial: 'door_exterior_sage',
    panelMaterial: 'door_exterior_sage',
    hasTerracottaSurround: false, // Top red brick rollaag is built directly into the garage door asset
    provenance: 'assumed',
    source: 'Hoogte geschat uit VK-06. Verkooptekening VK-06 voorgevel & referentiefoto (sage-groene kanteldeur met verticale profilering en rollaag bovenzijde)',
  },

  // 12. Berging Rear Garden Door
  door_berging_garden_rear: {
    prefabId: 'door_berging_garden_rear',
    defaultLabel: 'Achterdeur Berging naar Tuin (100 × ca. 240 cm)',
    width: 1.00,
    height: 2.40,
    sillHeight: 0.00,
    frameMaterial: 'window_frame_cream',
    panelMaterial: 'window_frame_cream',
    hasTerracottaSurround: false, // Top red brick rollaag is built directly into the door asset
    provenance: 'assumed',
    source: 'Hoogte geschat uit VK-06. Verkooptekening VK-06 achtergevel & technische omschrijving §25, loopdeur wit RAL 9010',
  },

  // 13. Neighbour Context Ground Front Window
  neighbour_window_ground: {
    prefabId: 'neighbour_window_ground',
    defaultLabel: 'Buurwoning Voorraam (Begane Grond — 260 × 180 cm)',
    width: 2.60,
    height: 1.80,
    sillHeight: 0.50,
    frameMaterial: 'neighbour_window_grey',
    panelMaterial: 'neighbour_glass_grey',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'Verkooptekening VK-06 voorgevel bnr. 56 & user specification (260 × 180 cm, sill 50 cm)',
  },

  neighbour_window_side: {
    prefabId: 'neighbour_window_side',
    defaultLabel: 'Buurwoning Gevelraam',
    width: 1.40,
    height: 1.80,
    sillHeight: 0.50,
    frameMaterial: 'neighbour_window_grey',
    panelMaterial: 'neighbour_glass_grey',
    hasTerracottaSurround: true,
    provenance: 'assumed',
    source: 'Verkooptekening VK-06. Kozijnmaten en borstwering afgelezen uit gevelaanzicht.',
  },
  neighbour_entrance_door: {
    prefabId: 'neighbour_entrance_door',
    defaultLabel: 'Buurwoning Entree met gemetselde boog',
    width: 0.98,
    height: ENTRANCE_HEIGHT,
    sillHeight: 0,
    frameMaterial: 'neighbour_window_grey',
    panelMaterial: 'neighbour_roof_grey',
    hasArchTrim: true,
    provenance: 'assumed',
    source: 'Verkooptekening VK-06 zijgevel. Kozijnmaat aansluitend op bnr. 55.',
  },
  // Neighbour Context Garden Doors with Sidelights
  neighbour_door_garden_double: {
    prefabId: 'neighbour_door_garden_double',
    defaultLabel: 'Buurwoning Dubbele Tuindeuren met Zijlichten (B11b)',
    width: 3.40,
    height: 2.35,
    sillHeight: 0.00,
    frameMaterial: 'neighbour_window_grey',
    panelMaterial: 'neighbour_glass_grey',
    provenance: 'assumed',
    source: 'Optietekening VK-24: dubbele tuindeuren met zijlichten, ca. 75 cm uit de woningscheidende wand. Kozijnmaten overgenomen van B13 in bnr. 55.',
  },

  // 15. Neighbour Context 1st Floor French Balcony
  neighbour_french_balcony: {
    prefabId: 'neighbour_french_balcony',
    defaultLabel: 'Buurwoning Frans Balkon (1e Verdieping — 140 × 230 cm)',
    width: 1.40,
    height: 2.30,
    sillHeight: 0.00,
    frameMaterial: 'neighbour_window_grey',
    panelMaterial: 'neighbour_glass_grey',
    hasTerracottaSurround: true,
    provenance: 'user_supplied',
    source: 'Verkooptekening VK-06 voorgevel/achtergevel bnr. 56 & user specification (140 × 230 cm, sill 0 cm)',
  },
};

export const OPENING_FRAME_WIDTH = 0.065;

// §14.2 specifies raised stone thresholds only at the two sanitary rooms.
export function hasStoneThreshold(id: string): boolean {
  return id === 'gf_door_toilet' || id === 'ff_door_badkamer';
}

export interface ResolvedOpeningInstance {
  id: string;
  prefabId: OpeningPrefabId;
  label: string;
  offsetAlongWall: number;
  width: number;
  height: number;
  sillHeight: number;
  hasExteriorSill?: boolean;
  frameMaterial: MaterialId;
  panelMaterial: MaterialId;
  hasArchTrim?: boolean;
  hasTerracottaSurround?: boolean;
  brickTrim?: OpeningBrickTrimStyle;
  hingeSide?: 'start' | 'end';
  swingSide?: '+z' | '-z';
  provenance: ProvenanceType;
  source: string;
}

/**
 * Instantiate the 3D geometry for any opening from the centralized prefab catalog.
 *
 * Coordinate convention inside `wallContainer`:
 * - Local `+Z` (`+wallThickness / 2`) is ALWAYS the OUTSIDE (exterior facade) of the house.
 * - Local `-Z` (`-wallThickness / 2`) is ALWAYS the INSIDE (interior room side) of the house.
 *
 * Therefore, all decorative red-brown brick surrounds (`hasTerracottaSurround`) and the
 * decorative entrance arch (`hasArchTrim`) are applied EXCLUSIVELY onto the exterior surface
 * (`z = +wallThickness / 2`), leaving the wall itself and the interior room completely regular!
 */
/**
 * Build a red-brown facade brick soldier course ("rollaag") exclusively across the top
 * of an exterior opening, matching the front entrance arch's 4.4 cm relief depth.
 */
function buildTopBrickRollaag(
  group: THREE.Group,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn,
  opts: {
    id: string;
    label: string;
    lintelWidth: number;
    lintelHeight: number;
    openingHeight: number;
    wallThickness: number;
    reliefDepth?: number;
    brickPitchTarget?: number;
    materialId?: MaterialId;
    provenance: ProvenanceType;
    source: string;
    floor: FloorLayerId;
  }
) {
  const {
    id,
    label,
    lintelWidth,
    lintelHeight,
    openingHeight,
    wallThickness,
    reliefDepth = 0.044,
    brickPitchTarget = 0.068,
    materialId = 'window_trim_terracotta',
    provenance,
    source,
    floor,
  } = opts;
  const mortarRecess = 0.003; // Whisper-soft 3 mm micro-recess
  const mortarDepth = reliefDepth - mortarRecess;
  const baseZ = wallThickness / 2 - 0.002;
  const mortarZ = baseZ + mortarDepth / 2;
  const brickZ = baseZ + reliefDepth / 2;
  const centerY = openingHeight / 2 + lintelHeight / 2;
  const jointGap = 0.005; // Fine 5 mm subtle mortar joint

  const numBricks = Math.max(4, Math.round(lintelWidth / brickPitchTarget));
  const brickW = Math.max(0.024, (lintelWidth - (numBricks - 1) * jointGap) / numBricks);
  const brickGeos: THREE.BufferGeometry[] = [];
  const mortarColor = new THREE.Color(ACCENT_BRICK_MORTAR_HEX);
  const seed = hashAccentBrickSeed(id);

  // Recessed warm beige mortar backing inset 2 mm inside outer brick faces (zero z-fighting, brick edges stay masonry)
  const mortarBack = new THREE.BoxGeometry(
    Math.max(0.02, lintelWidth - 0.004),
    Math.max(0.02, lintelHeight - 0.004),
    mortarDepth
  );
  mortarBack.translate(0, centerY, mortarZ);
  applyAccentBrickVertexColors(mortarBack, mortarColor, true);
  brickGeos.push(mortarBack);

  let prevTier = -1;
  for (let b = 0; b < numBricks; b++) {
    const bx = -lintelWidth / 2 + brickW / 2 + b * (brickW + jointGap);
    const { color, tier } = pickAccentBrickColor(seed, b, prevTier);
    prevTier = tier;
    const brick = new THREE.BoxGeometry(brickW, lintelHeight, reliefDepth);
    brick.translate(bx, centerY, brickZ);
    applyAccentBrickVertexColors(brick, color, false);
    brickGeos.push(brick);
  }

  const mergedLintel = mergeGeometries(brickGeos, false);
  for (const g of brickGeos) g.dispose();
  const lintelMesh = new THREE.Mesh(mergedLintel, getMat(materialId));
  lintelMesh.name = id;
  registerMesh(lintelMesh, materialId, {
    id,
    label,
    dimensionsLabel: `${lintelWidth.toFixed(2)} × ${lintelHeight.toFixed(2)} m`,
    provenance,
    source,
    floor,
  });
  group.add(lintelMesh);
}

/**
 * Build a white/cream vertical downward-pointing window-style handle ("raamkruk")
 * with a compact rounded escutcheon plate.
 */
function createVerticalWindowHandle(
  leafThick: number,
  handleMat: THREE.Material,
  interiorOnly = false
): THREE.Group {
  const hGroup = new THREE.Group();
  const plateW = 0.026;
  const plateR = plateW / 2;
  const plateStraightH = 0.048;
  const plateShape = new THREE.Shape();
  plateShape.absarc(0, plateStraightH / 2, plateR, 0, Math.PI, false);
  plateShape.absarc(0, -plateStraightH / 2, plateR, Math.PI, Math.PI * 2, false);
  plateShape.closePath();

  const plateDepth = interiorOnly ? 0.01 : leafThick + 0.012;
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: plateDepth,
    bevelEnabled: false,
    curveSegments: 14,
  });
  plateGeo.translate(0, 0, interiorOnly ? -leafThick / 2 - plateDepth + 0.002 : -plateDepth / 2);
  hGroup.add(new THREE.Mesh(plateGeo, handleMat));

  const neckOffsetZ = leafThick / 2 + 0.028;
  const neckR = 0.0075;
  const neckLen = interiorOnly ? 0.032 : neckOffsetZ * 2;
  const neckGeo = new THREE.CylinderGeometry(neckR, neckR, neckLen, 14);
  neckGeo.rotateX(Math.PI / 2);
  const neck = new THREE.Mesh(neckGeo, handleMat);
  neck.position.set(0, 0.016, interiorOnly ? -(leafThick / 2 + 0.014) : 0);
  hGroup.add(neck);

  const gripLen = 0.105;
  const gripGeo = new THREE.CylinderGeometry(neckR, neckR, gripLen, 14);
  const jointGeo = new THREE.SphereGeometry(neckR, 12, 10);
  const zSides = interiorOnly ? [-1] : [1, -1];
  for (const zSide of zSides) {
    const zPos = zSide * neckOffsetZ;
    const elbow = new THREE.Mesh(jointGeo, handleMat);
    elbow.position.set(0, 0.016, zPos);
    hGroup.add(elbow);

    const grip = new THREE.Mesh(gripGeo, handleMat);
    grip.position.set(0, 0.016 - gripLen / 2, zPos);
    hGroup.add(grip);

    const tip = new THREE.Mesh(jointGeo, handleMat);
    tip.position.set(0, 0.016 - gripLen, zPos);
    hGroup.add(tip);
  }
  return hGroup;
}

/**
 * Build a smooth rounded brushed-metal interior door handle on a circular rosette,
 * with an optional edge latch forend plate & latch bolt.
 */
function createRoundedRosetteLeverHandle(params: {
  leafThickness: number;
  handleMat: THREE.Material;
  leverDirection?: 1 | -1;
  latchEdgeOffset?: number;
}): THREE.Group {
  const { leafThickness, handleMat, leverDirection = -1, latchEdgeOffset } = params;
  const group = new THREE.Group();

  const rosetteDepth = 0.008;
  const tubeRadius = 0.0095;
  const zBase = leafThickness / 2 + 0.002;
  const zBendStart = leafThickness / 2 + 0.026;
  const zGrip = leafThickness / 2 + 0.056;
  const bendRadius = 0.030;
  const gripEndX = leverDirection * 0.125;

  const tipGeo = new THREE.SphereGeometry(tubeRadius, 14, 10);

  for (const side of [1, -1] as const) {
    // Chamfered round rosette
    const rosetteGeo = new THREE.CylinderGeometry(0.024, 0.027, rosetteDepth, 24);
    rosetteGeo.rotateX((side * Math.PI) / 2);
    const rosette = new THREE.Mesh(rosetteGeo, handleMat);
    rosette.position.set(0, 0, side * (leafThickness / 2 + rosetteDepth / 2 - 0.001));
    group.add(rosette);

    // Continuous smooth curved tubular lever
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(
      new THREE.LineCurve3(
        new THREE.Vector3(0, 0, side * zBase),
        new THREE.Vector3(0, 0, side * zBendStart)
      )
    );
    path.add(
      new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, side * zBendStart),
        new THREE.Vector3(0, 0, side * zGrip),
        new THREE.Vector3(leverDirection * bendRadius, 0, side * zGrip)
      )
    );
    path.add(
      new THREE.LineCurve3(
        new THREE.Vector3(leverDirection * bendRadius, 0, side * zGrip),
        new THREE.Vector3(gripEndX, 0, side * zGrip)
      )
    );

    const leverGeo = new THREE.TubeGeometry(path, 24, tubeRadius, 16, false);
    group.add(new THREE.Mesh(leverGeo, handleMat));

    const tip = new THREE.Mesh(tipGeo, handleMat);
    tip.position.set(gripEndX, 0, side * zGrip);
    group.add(tip);
  }

  // Brushed-metal latch forend plate & latch bolt on the latch edge
  if (latchEdgeOffset !== undefined) {
    const forendW = 0.020;
    const forendStraightH = 0.145;
    const forendBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.002, forendStraightH, forendW),
      handleMat
    );
    forendBody.position.set(latchEdgeOffset, 0, 0);
    group.add(forendBody);

    const capGeo = new THREE.CylinderGeometry(forendW / 2, forendW / 2, 0.002, 12);
    capGeo.rotateZ(Math.PI / 2);
    for (const endY of [forendStraightH / 2, -forendStraightH / 2]) {
      const cap = new THREE.Mesh(capGeo, handleMat);
      cap.position.set(latchEdgeOffset, endY, 0);
      group.add(cap);
    }

    const latchBolt = new THREE.Mesh(
      new THREE.BoxGeometry(0.010, 0.026, 0.012),
      handleMat
    );
    latchBolt.position.set(latchEdgeOffset + Math.sign(latchEdgeOffset) * 0.004, 0, 0);
    group.add(latchBolt);
  }

  return group;
}

/**
 * Build a vertical matte-white pull handle on an elongated pill-shaped backplate
 * for the oak 4-light glass living-room door (B72).
 */
function createVerticalWhitePullHandle(
  leafThickness: number,
  handleMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  const plateW = 0.032;
  const plateR = plateW / 2;
  const plateStraightH = 0.24;
  const plateDepth = 0.006;

  const plateShape = new THREE.Shape();
  plateShape.absarc(0, plateStraightH / 2, plateR, 0, Math.PI, false);
  plateShape.absarc(0, -plateStraightH / 2, plateR, Math.PI, Math.PI * 2, false);
  plateShape.closePath();

  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: plateDepth,
    bevelEnabled: false,
    curveSegments: 14,
  });

  const gripOffsetY = 0.072;
  const standoffDepth = 0.028;
  const barThickness = 0.016;
  const gripHeight = gripOffsetY * 2 + barThickness;

  for (const side of [1, -1] as const) {
    const zFace = side * (leafThickness / 2);

    const plate = new THREE.Mesh(plateGeo, handleMat);
    plate.position.set(0, 0, side === 1 ? zFace : zFace - plateDepth);
    group.add(plate);

    const zStandoff = side * (leafThickness / 2 + plateDepth + standoffDepth / 2);
    for (const sy of [gripOffsetY, -gripOffsetY]) {
      const standoff = new THREE.Mesh(
        new THREE.BoxGeometry(barThickness, barThickness, standoffDepth),
        handleMat
      );
      standoff.position.set(0, sy, zStandoff);
      group.add(standoff);
    }

    const gripBar = new THREE.Mesh(
      new THREE.BoxGeometry(barThickness, gripHeight, barThickness),
      handleMat
    );
    gripBar.position.set(
      0,
      0,
      side * (leafThickness / 2 + plateDepth + standoffDepth + barThickness / 2)
    );
    group.add(gripBar);
  }

  return group;
}

/**
 * Shared configuration for asymmetrical fixed + inward-opening casement windows
 * (`window_living_front`, `window_living_side`, `window_bedroom_side`).
 */
interface AsymmetricCasementConfig {
  casementSide: 'left' | 'right';
  mullionOffsetRatio: number;
}

const ASYMMETRIC_CASEMENT_WINDOWS: Partial<Record<OpeningPrefabId, AsymmetricCasementConfig>> = {
  window_living_front: { casementSide: 'right', mullionOffsetRatio: 0.55 / 2.60 }, // 185 cm fixed left + 75 cm casement right
  window_living_side: { casementSide: 'left', mullionOffsetRatio: 0 },
  window_bedroom_side: { casementSide: 'left', mullionOffsetRatio: 0 },
};

/**
 * Shared builder for asymmetrical fixed + inward-opening casement windows ("draairaam")
 * with a white downward-pointing window handle.
 */
function buildAsymmetricCasementWindow(params: {
  group: THREE.Group;
  op: ResolvedOpeningInstance;
  config: AsymmetricCasementConfig;
  innerW: number;
  innerH: number;
  frameDepth: number;
  frameCenterZ: number;
  wallThickness: number;
  floor: FloorLayerId;
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial;
  registerMesh: RegisterMeshFn;
  onRegisterDoor?: (door: InteractiveDoor) => void;
}) {
  const {
    group,
    op,
    config,
    innerW,
    innerH,
    frameDepth,
    frameCenterZ,
    wallThickness,
    floor,
    getMat,
    registerMesh,
    onRegisterDoor,
  } = params;

  const isLeft = config.casementSide === 'left';
  const mullionW = 0.055;
  const mullionX = op.width * config.mullionOffsetRatio;

  const mullion = new THREE.Mesh(
    new THREE.BoxGeometry(mullionW, innerH, frameDepth * 0.9),
    getMat(op.frameMaterial)
  );
  mullion.position.set(mullionX, 0, frameCenterZ);
  group.add(mullion);

  const fixedW = isLeft
    ? (innerW / 2 - (mullionX + mullionW / 2))
    : ((mullionX - mullionW / 2) - (-innerW / 2));
  const fixedCenterX = isLeft
    ? (mullionX + mullionW / 2 + fixedW / 2)
    : (-innerW / 2 + fixedW / 2);

  const fixedGlass = new THREE.Mesh(
    new THREE.BoxGeometry(fixedW, innerH, 0.022),
    getMat(op.panelMaterial)
  );
  fixedGlass.position.set(fixedCenterX, 0, frameCenterZ);
  registerMesh(
    fixedGlass,
    op.panelMaterial,
    {
      id: op.id,
      label: op.label,
      dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
      provenance: op.provenance,
      source: op.source,
      floor,
    },
    false,
    false
  );
  group.add(fixedGlass);

  const casementW = isLeft
    ? ((mullionX - mullionW / 2) - (-innerW / 2))
    : (innerW / 2 - (mullionX + mullionW / 2));
  const hingeX = isLeft ? -innerW / 2 : innerW / 2;
  const dir = isLeft ? 1 : -1;

  const sashPivot = new THREE.Group();
  sashPivot.position.set(hingeX, 0, frameCenterZ);

  const sashThick = 0.05;
  const sashBarW = 0.056;
  const sashGlassW = Math.max(0.10, casementW - sashBarW * 2);
  const sashGlassH = Math.max(0.20, innerH - sashBarW * 2);
  const sashCenterX = dir * (casementW / 2);

  const sashGeos: THREE.BufferGeometry[] = [];
  const addSashBar = (w: number, h: number, d: number, x: number, y: number) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, 0);
    sashGeos.push(g);
  };
  addSashBar(sashBarW, innerH, sashThick, dir * (sashBarW / 2), 0);
  addSashBar(sashBarW, innerH, sashThick, dir * (casementW - sashBarW / 2), 0);
  addSashBar(sashGlassW, sashBarW, sashThick, sashCenterX, innerH / 2 - sashBarW / 2);
  addSashBar(sashGlassW, sashBarW, sashThick, sashCenterX, -innerH / 2 + sashBarW / 2);

  const mergedSash = mergeGeometries(sashGeos, false);
  for (const g of sashGeos) g.dispose();
  const sashFrameMesh = new THREE.Mesh(mergedSash, getMat(op.frameMaterial));
  sashFrameMesh.castShadow = true;
  sashFrameMesh.receiveShadow = true;
  sashPivot.add(sashFrameMesh);

  const casementGlass = new THREE.Mesh(
    new THREE.BoxGeometry(sashGlassW + 0.008, sashGlassH + 0.008, 0.014),
    getMat(op.panelMaterial)
  );
  casementGlass.position.set(sashCenterX, 0, 0);
  sashPivot.add(casementGlass);

  const casementHandle = createVerticalWindowHandle(sashThick, getMat(op.frameMaterial), true);
  casementHandle.position.set(dir * (casementW - sashBarW / 2), -0.05, 0);
  sashPivot.add(casementHandle);

  group.add(sashPivot);

  if (op.id === 'gf_win_front_living') {
    fixedGlass.renderOrder = casementGlass.renderOrder = SOUTH_GLASS_ORDER;
  }

  // Keep the outside face of the hit area behind the south screen.
  const triggerDepth = op.id === 'gf_win_front_living' ? frameDepth : Math.max(0.40, wallThickness + 0.18);
  const casementTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(casementW + 0.08, innerH, triggerDepth),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  casementTrigger.userData.isInteractiveTrigger = true;
  casementTrigger.position.set(hingeX + sashCenterX, 0, frameCenterZ);
  group.add(casementTrigger);

  if (onRegisterDoor) {
    onRegisterDoor({
      id: `${op.id}_casement`,
      label: `${op.label} (Draairaam)`,
      floor,
      pivots: [
        {
          group: sashPivot,
          openAngle: isLeft ? Math.PI * 0.42 : -Math.PI * 0.42, // swings inward (-Z)
          closedAngle: 0,
          currentAngle: 0,
        },
      ],
      triggerMeshes: [casementTrigger, sashFrameMesh, casementGlass],
      isHovered: false,
      isPinned: false,
    });
  }
}

export function instantiateOpeningPrefab3D(
  wallContainer: THREE.Group,
  op: ResolvedOpeningInstance,
  wallThickness: number,
  floor: FloorLayerId,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: (
    mesh: THREE.Mesh,
    matId: MaterialId,
    meta: Omit<InspectableMetadata, 'materialId' | 'category'> & { category?: ElementCategory },
    cast?: boolean,
    receive?: boolean
  ) => THREE.Mesh,
  onRegisterDoor?: (door: InteractiveDoor) => void,
  upperArch?: { group: THREE.Group; height: number }
) {
  const group = new THREE.Group();
  group.position.set(op.offsetAlongWall, op.sillHeight + op.height / 2, 0);

  const isInteriorDoor =
    op.prefabId === 'door_inner_standard_b77b' || op.prefabId === 'door_inner_living_glass_b72';

  // Exterior windows/doors have an 11 cm realistic frame recessed ~5.5 cm from the outer brick face;
  // thin exterior walls (e.g. 8 cm halfsteens Berging rear wall) center their frame cleanly inside the wall
  // so the frame and threshold never protrude into the interior floor!
  const isThinExteriorWall = !isInteriorDoor && wallThickness <= 0.11;
  const { frameDepth, frameCenterZ } = isInteriorDoor
    ? { frameDepth: wallThickness + 0.025, frameCenterZ: 0 }
    : getExteriorOpeningFrame(wallThickness);
  const frameThick = OPENING_FRAME_WIDTH;
  const rearDoorSillTopY = op.prefabId === 'door_berging_garden_rear' ? 0.035 : 0.0;

  // 1. Standard Window / Door Casing Frame (omitted for the frameless kanteldeur garage door)
  if (op.prefabId !== 'door_berging_garage_double') {
    // The casing is part of the opening. It must receive the same sunlight
    // and shadows as the wall and door leaf, including in the cutaway view.
    const addCasing = (bar: THREE.Mesh) => {
      bar.name = 'opening_casing';
      bar.castShadow = bar.receiveShadow = true;
      if (!op.prefabId.startsWith('neighbour_')) bindSurface(bar);
      group.add(bar);
    };
    const casingW = isThinExteriorWall ? op.width - 0.002 : op.width;
    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(casingW, frameThick, frameDepth),
      getMat(op.frameMaterial)
    );
    topBar.position.set(0, op.height / 2 - frameThick / 2, frameCenterZ);
    addCasing(topBar);

    // End the jambs beneath the header instead of overlapping its end faces.
    const jambH = op.height - frameThick - rearDoorSillTopY;
    const jambCenterY = (rearDoorSillTopY - frameThick) / 2;
    const jambX = casingW / 2 - frameThick / 2;

    const leftBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameThick, jambH, frameDepth),
      getMat(op.frameMaterial)
    );
    leftBar.position.set(-jambX, jambCenterY, frameCenterZ);
    addCasing(leftBar);

    const rightBar = new THREE.Mesh(
      new THREE.BoxGeometry(frameThick, jambH, frameDepth),
      getMat(op.frameMaterial)
    );
    rightBar.position.set(jambX, jambCenterY, frameCenterZ);
    addCasing(rightBar);

    if (op.sillHeight > 0.05) {
      const sillBar = new THREE.Mesh(
        new THREE.BoxGeometry(op.width, frameThick, frameDepth + 0.02),
        getMat(op.frameMaterial)
      );
      sillBar.position.set(0, -op.height / 2 + frameThick / 2, frameCenterZ + 0.01);
      addCasing(sillBar);

      // Architectural window sills for owned exterior windows (§10.1, §14.2, §25):
      // - Exterior: Orange-red ceramic glazed sill tiles ("keramisch geglazuurde raamdorpelstenen")
      // - Interior: Bianco C composite stone windowsill ("vensterbank", ~20 cm deep; omitted in bathroom where wall tiles wrap)
      const isOwnedWindow = !op.prefabId.startsWith('neighbour_') && !isInteriorDoor;
      if (isOwnedWindow) {
        // 1. Exterior glazed ceramic raamdorpelstenen (sloped gently outward with drip overhang)
        if (op.hasExteriorSill !== false) {
          const extStartZ = frameCenterZ + frameDepth / 2 - 0.008;
          const extEndZ = wallThickness / 2 + 0.036;
          const extDepth = extEndZ - extStartZ;
          if (extDepth > 0.02) {
            const ceramicSillMat = new THREE.MeshStandardMaterial({
              color: '#b85032', // Keramisch geglazuurd oranje/rood (§25)
              roughness: 0.34,
              metalness: 0.04,
              name: 'window_raamdorpelsteen_ceramic',
            });
            const ceramicSill = new THREE.Mesh(
              new THREE.BoxGeometry(op.width + 0.016, 0.024, extDepth),
              ceramicSillMat
            );
            ceramicSill.position.set(
              0,
              -op.height / 2 + 0.004,
              (extStartZ + extEndZ) / 2
            );
            ceramicSill.rotation.x = 0.14; // Authentic outward rainwater drip pitch
            ceramicSill.castShadow = true;
            ceramicSill.receiveShadow = true;
            group.add(ceramicSill);
          }
        }

        // 2. Interior Bianco C composite stone vensterbank (§14.2 & §25; ~20 cm wide, 2.4 cm thick)
        if (op.id !== 'ff_win_rear_badkamer') {
          const intStartZ = -wallThickness / 2 - 0.028; // 2.8 cm proud into room
          const intEndZ = frameCenterZ - frameDepth / 2 + 0.008;
          const intDepth = intEndZ - intStartZ;
          if (intDepth > 0.04) {
            const biancoCMat = new THREE.MeshStandardMaterial({
              color: '#f0ede6', // Composietsteen Bianco C (§25)
              roughness: 0.42,
              metalness: 0.02,
              name: 'window_vensterbank_bianco_c',
            });
            const sillW = op.width + 0.056; // 2.8 cm side ears past reveal
            const vensterbank = new THREE.Mesh(
              new THREE.BoxGeometry(sillW, 0.024, intDepth),
              biancoCMat
            );
            vensterbank.position.set(
              0,
              -op.height / 2 + 0.010,
              (intStartZ + intEndZ) / 2
            );
            vensterbank.castShadow = true;
            vensterbank.receiveShadow = true;
            group.add(vensterbank);
          }
        }
      }
    }
  }

  if (op.id === 'gf_win_front_living') {
    buildFrontScreen(group, op.width, op.height, frameCenterZ + frameDepth / 2, getMat, registerMesh, onRegisterDoor);
  }

  // 2. Decorative Red-Brown Brick Surround OR Top-Only Soldier Course ("rollaag")
  //    (ONLY on the exterior facade surface, z = +wallThickness / 2!)
  //    - 'surround' (front/side): vertical soldier bricks top & bottom, horizontal brick courses on jambs.
  //    - 'top_rollaag' (rear facade per VK-06 achtergevel): vertical soldier bricks across top only, flush with opening width.
  const brickTrim: OpeningBrickTrimStyle =
    op.brickTrim ?? (op.hasTerracottaSurround ? 'surround' : 'none');
  if (brickTrim === 'surround') {
    const bandWidth = 0.115; // 11.5 cm brick border width around window opening
    const reliefDepth = 0.044; // 4.4 cm relief matching front door brick arch
    const mortarRecess = 0.003; // Whisper-soft 3 mm micro-recess
    const mortarDepth = reliefDepth - mortarRecess;
    const baseZ = wallThickness / 2 - 0.002;
    const mortarZ = baseZ + mortarDepth / 2;
    const brickZ = baseZ + reliefDepth / 2;
    const jointGap = 0.005; // Fine 5 mm subtle mortar joints

    const topH = bandWidth * 1.15;
    const hasBottomBand =
      op.sillHeight > 0.05 ||
      op.prefabId === 'window_french_balcony_1st' ||
      op.prefabId === 'neighbour_french_balcony';
    const bottomH = hasBottomBand ? bandWidth * 1.05 : 0;
    const fullW = op.width + bandWidth * 2;

    const mortarColor = new THREE.Color(ACCENT_BRICK_MORTAR_HEX);
    const openingSeed = hashAccentBrickSeed(op.id);

    const surroundGeos: THREE.BufferGeometry[] = [];
    const addColoredBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      color: THREE.Color,
      isMortar: boolean
    ) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      applyAccentBrickVertexColors(g, color, isMortar);
      surroundGeos.push(g);
    };

    // Top horizontal lintel: recessed beige mortar backing + flush-ended vertical soldier bricks
    const topCenterY = op.height / 2 + topH / 2;
    addColoredBox(fullW - 0.004, topH - 0.004, mortarDepth, 0, topCenterY, mortarZ, mortarColor, true);
    const numTopBricks = Math.max(6, Math.round(fullW / 0.058));
    const topBrickW = Math.max(0.024, (fullW - (numTopBricks - 1) * jointGap) / numTopBricks);
    let prevTopTier = -1;
    for (let i = 0; i < numTopBricks; i++) {
      const bx = -fullW / 2 + topBrickW / 2 + i * (topBrickW + jointGap);
      const { color, tier } = pickAccentBrickColor(openingSeed + 101, i, prevTopTier);
      prevTopTier = tier;
      addColoredBox(topBrickW, topH, reliefDepth, bx, topCenterY, brickZ, color, false);
    }

    // Bottom horizontal sill: recessed beige mortar backing + flush-ended vertical soldier bricks
    if (hasBottomBand) {
      const botCenterY = -op.height / 2 - bottomH / 2;
      addColoredBox(fullW - 0.004, bottomH - 0.004, mortarDepth, 0, botCenterY, mortarZ, mortarColor, true);
      let prevBotTier = -1;
      for (let i = 0; i < numTopBricks; i++) {
        const bx = -fullW / 2 + topBrickW / 2 + i * (topBrickW + jointGap);
        const { color, tier } = pickAccentBrickColor(openingSeed + 211, i, prevBotTier);
        prevBotTier = tier;
        addColoredBox(topBrickW, bottomH, reliefDepth, bx, botCenterY, brickZ, color, false);
      }
    }

    // Left & right vertical jambs: continuous recessed mortar + horizontal brick courses with clean bed joints at top & bottom
    const jambBottomY = -op.height / 2 + (hasBottomBand ? jointGap : 0);
    const jambTopY = op.height / 2 - jointGap;
    const jambBrickSpan = Math.max(0.10, jambTopY - jambBottomY);
    const numSideRows = Math.max(4, Math.round(jambBrickSpan / 0.062));
    const sideBrickH = Math.max(0.028, (jambBrickSpan - (numSideRows - 1) * jointGap) / numSideRows);
    for (const side of [-1, 1]) {
      const sx = side * (op.width / 2 + bandWidth / 2);
      const sideSeed = openingSeed + (side < 0 ? 307 : 409);
      // Mortar spans full jamb height (including the horizontal bed joints meeting the top lintel & bottom sill)
      addColoredBox(bandWidth - 0.004, op.height + 0.004, mortarDepth, sx, 0, mortarZ, mortarColor, true);
      let prevSideTier = -1;
      for (let r = 0; r < numSideRows; r++) {
        const ry = jambBottomY + sideBrickH / 2 + r * (sideBrickH + jointGap);
        const { color, tier } = pickAccentBrickColor(sideSeed, r, prevSideTier);
        prevSideTier = tier;
        addColoredBox(bandWidth, sideBrickH, reliefDepth, sx, ry, brickZ, color, false);
      }
    }

    const mergedSurround = mergeGeometries(surroundGeos, false);
    for (const g of surroundGeos) g.dispose();
    const surroundMatId: MaterialId = op.prefabId.startsWith('neighbour_')
      ? 'neighbour_trim_grey'
      : 'window_trim_terracotta';
    const surroundMesh = new THREE.Mesh(mergedSurround, getMat(surroundMatId));
    surroundMesh.name = `${op.id}_brick_surround`;
    surroundMesh.castShadow = true;
    surroundMesh.receiveShadow = true;
    group.add(surroundMesh);
  } else if (brickTrim === 'top_rollaag') {
    const topH = 0.115 * 1.15; // 13.2 cm soldier course matching VK-06 achtergevel & front/side lintels
    const trimMatId: MaterialId = op.prefabId.startsWith('neighbour_')
      ? 'neighbour_trim_grey'
      : 'window_trim_terracotta';
    buildTopBrickRollaag(group, getMat, registerMesh, {
      id: `${op.id}_top_rollaag`,
      label: `Gemetselde Rollaag boven ${op.label}`,
      lintelWidth: op.width,
      lintelHeight: topH,
      openingHeight: op.height,
      wallThickness,
      brickPitchTarget: 0.058,
      materialId: trimMatId,
      provenance: 'verified_drawing',
      source: 'Verkooptekening VK-06 achtergevel (gemetselde rollaag uitsluitend boven kozijn)',
      floor,
    });
  }

  // 3. Decorative Red-Brown Brick Portal & Arch around Front Entrance Door (ONLY on the exterior facade surface!)
  if (op.hasArchTrim) {
    // Door opening (0.98 m) sits asymmetrically on the left of the 1.50 m portal:
    // Portal center is +13.0 cm to the right of the door center.
    const isNeighbourEntrance = op.prefabId === 'neighbour_entrance_door';
    const archMatId = isNeighbourEntrance ? 'neighbour_trim_grey' : 'exterior_arch_brick';
    const getArchMat = isNeighbourEntrance ? () => getMat(archMatId) : getMat;
    const archResult = buildDecorativeBrickArchMeshes(getArchMat, 0.076, 0.044);
    if (isNeighbourEntrance) archResult.group.scale.x = -1;
    const archCenterX = isNeighbourEntrance ? -0.13 : 0.13;
    archResult.group.position.set(archCenterX, -op.height / 2, wallThickness / 2 - 0.002);

    const upper = wallContainer.clone(false);
    upper.translateX(group.position.x + archResult.group.position.x);
    upper.translateY(op.sillHeight);
    upper.translateZ(archResult.group.position.z);
    if (upperArch) {
      upper.scale.x = archResult.group.scale.x;
      upperArch.group.add(upper);
    }

    for (const [mesh, part, label, dimensionsLabel] of [
      [archResult.outerBorderMesh, 'border', 'Decoratieve Gemetselde Boog (Rollaag)', '1.50 × 3.15 m (Asymmetrisch Portaal)'],
      [archResult.recessedInfillMesh, 'infill', 'Gemetseld Boogveld & Rechter Penant', 'Verdiept metselwerk (1.6 cm terugliggend)'],
    ] as const) {
      const id = `${op.id}_arch_${part}`;
      const meta = { label, dimensionsLabel, provenance: op.provenance, source: op.source };
      if (upperArch) {
        const top = splitArchMesh(mesh, upperArch.height);
        upper.add(top);
        registerMesh(top, archMatId, { ...meta, id: `${id}_upper`, floor: 'first' });
      }
      registerMesh(mesh, archMatId, { ...meta, id, floor });
    }
    group.add(archResult.group);
  }

  const innerW = Math.max(0.1, op.width - frameThick * 2);
  // Model allowances above the storey datum. Finish +5 mm, rug +15 mm,
  // stone threshold +19 mm. Keep the lintel and rough opening unchanged.
  const raisedWindow = op.sillHeight > 0.05;
  const leafBottom = raisedWindow || rearDoorSillTopY > 0 ? 0
    : hasStoneThreshold(op.id) ? 0.022
    : isInteriorDoor ? 0.018 : 0.013;
  const innerH = Math.max(0.1, op.height - frameThick * (raisedWindow ? 2 : 1) - leafBottom);
  const innerCenterY = raisedWindow ? 0 : (leafBottom - frameThick) / 2;

  const createTrigger = (depth = Math.max(0.40, wallThickness + 0.18)) => {
    const trigger = new THREE.Mesh(
      new THREE.BoxGeometry(op.width, op.height, depth),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    trigger.userData.isInteractiveTrigger = true;
    trigger.position.set(0, 0, frameCenterZ);
    group.add(trigger);
    return trigger;
  };

  /**
   * Fill the doorway threshold across the full exterior wall thickness so the wall's
   * cut brick bottom is never visible under floor-level exterior doors.
   */
  const addExteriorDoorThreshold = (
    interiorFloorMat: MaterialId,
    outerSillMat: MaterialId = 'threshold_anthracite_stone'
  ) => {
    const top = interiorFloorMat === 'floor_ground_tile' ? GROUND_TILE_TOP : FLOOR_FINISH_TOP;
    const floorHeight = FLOOR_FINISH_THICKNESS + (top - FLOOR_FINISH_TOP);
    const centerY = -op.height / 2 + top - floorHeight / 2;
    const zInnerStart = -wallThickness / 2;
    const zFrameInner = frameCenterZ - frameDepth / 2;
    const zOuterEnd = wallThickness / 2 + 0.002;

    const interiorDepth = zFrameInner - zInnerStart;
    if (interiorDepth > 0.005) {
      const interiorCenterZ = (zInnerStart + zFrameInner) / 2;
      const interiorStripGeo = new THREE.BoxGeometry(op.width, floorHeight, interiorDepth);
      if (interiorFloorMat === 'floor_ground_tile') {
        applyScaledLocalTileUVs(interiorStripGeo, op.width, floorHeight, interiorDepth);
      } else if (interiorFloorMat === 'floor_upper_oak') {
        // Match the room floor in house coordinates, including rear-wall rotation.
        const wallAngle = wallContainer.rotation.y;
        const center = new THREE.Vector3(op.offsetAlongWall, group.position.y + centerY, interiorCenterZ)
          .applyEuler(wallContainer.rotation)
          .add(wallContainer.position);
        interiorStripGeo.rotateY(wallAngle);
        applyWorldUpperOakUVs(interiorStripGeo, center.x, center.y, center.z);
        interiorStripGeo.rotateY(-wallAngle);
      } else if (interiorFloorMat === 'floor_berging_coating') {
        applyScaledLocalBergingCoatingUVs(interiorStripGeo, op.width, floorHeight, interiorDepth);
      }
      const interiorStrip = new THREE.Mesh(
        interiorStripGeo,
        getMat(interiorFloorMat)
      );
      interiorStrip.position.set(0, centerY, interiorCenterZ);
      interiorStrip.receiveShadow = true;
      group.add(interiorStrip);
    }

    const sillDepth = zOuterEnd - zFrameInner;
    if (sillDepth > 0.005) {
      const outerSill = new THREE.Mesh(
        new THREE.BoxGeometry(op.width, floorHeight, sillDepth),
        getMat(outerSillMat)
      );
      outerSill.name = op.id + '_exterior_sill';
      outerSill.position.set(0, centerY, (zFrameInner + zOuterEnd) / 2);
      outerSill.receiveShadow = true;
      group.add(outerSill);
    }
  };

  const buildSingleSwingingDoor = (
    leafThickness: number,
    openAngleMag: number,
    hasVisionGlass = false,
    defaultSwingSide: '+z' | '-z' = '+z'
  ) => {
    const hingeSide: 'start' | 'end' = op.hingeSide ?? 'start';
    const swingSide: '+z' | '-z' = op.swingSide ?? defaultSwingSide;
    const dir = hingeSide === 'start' ? 1 : -1;
    // Rotation around +Y: (dir*r, 0, 0) rotates to z' = -dir * r * sin(theta)
    // To swing toward +z (z' > 0): sign = -dir; toward -z (z' < 0): sign = +dir
    const openAngle = (swingSide === '+z' ? -dir : dir) * Math.abs(openAngleMag);

    const pivot = new THREE.Group();
    pivot.position.set(hingeSide === 'start' ? -innerW / 2 : innerW / 2, innerCenterY, frameCenterZ);

    let leaf: THREE.Mesh;
    if (hasVisionGlass) {
      const handleMat = new THREE.MeshStandardMaterial({
        color: '#a8aeb5',
        roughness: 0.35,
        metalness: 0.75,
        name: 'door_handle_steel',
      });
      const built = buildDoorLeafWithVisionCutout({
        innerW,
        innerH,
        leafThickness,
        doorMat: getMat(op.panelMaterial),
        frameMat: getMat(op.frameMaterial),
        glassMat: getMat('window_glass_day'),
        handleMat,
        hingeSide,
      });
      leaf = built.leafMesh;
      pivot.add(built.leafPivotContent);
    } else {
      leaf = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, innerH, leafThickness),
        getMat(op.panelMaterial)
      );
      leaf.position.set(dir * (innerW / 2), 0, 0);
      pivot.add(leaf);

      const handleMat = new THREE.MeshStandardMaterial({
        color: '#c2c7ce',
        roughness: 0.30,
        metalness: 0.72,
        name: 'door_handle_steel',
      });
      const latchBackset = 0.065;
      const handle = createRoundedRosetteLeverHandle({
        leafThickness,
        handleMat,
        leverDirection: dir === 1 ? -1 : 1,
        latchEdgeOffset: dir * latchBackset,
      });
      handle.position.set(dir * (innerW - latchBackset), 0.98 - leafBottom - innerH / 2, 0);
      pivot.add(handle);

      // Privacy thumbturn lock rosette ("vrij-/bezetslot") on toilet & bathroom doors (§13)
      if (hasStoneThreshold(op.id)) {
        const lockY = 0.98 - leafBottom - innerH / 2 - 0.105;
        const lockX = dir * (innerW - latchBackset);
        const lockRosetteGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.008, 20);
        lockRosetteGeo.rotateX(Math.PI / 2);
        for (const side of [1, -1] as const) {
          const rMesh = new THREE.Mesh(lockRosetteGeo, handleMat);
          rMesh.position.set(lockX, lockY, side * (leafThickness / 2 + 0.003));
          pivot.add(rMesh);
        }
        // Interior privacy thumbturn bar (inside room is -z on both toilet & badkamer doors)
        const thumbBar = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.026, 0.014), handleMat);
        thumbBar.position.set(lockX, lockY, -(leafThickness / 2 + 0.012));
        pivot.add(thumbBar);
      }
    }

    registerMesh(leaf, op.panelMaterial, {
      id: op.id,
      label: op.label,
      dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
      provenance: op.provenance,
      source: op.source,
      floor,
    });
    group.add(pivot);

    const trigger = createTrigger();
    if (onRegisterDoor) {
      onRegisterDoor({
        id: op.id,
        label: op.label,
        floor,
        pivots: [{ group: pivot, openAngle, closedAngle: 0, currentAngle: 0 }],
        triggerMeshes: [trigger, leaf],
        isHovered: false,
        isPinned: false,
      });
    }
  };

  // 4. Prefab-Specific 3D Inner Assembly
  switch (op.prefabId) {
    case 'door_inner_standard_b77b': {
      buildSingleSwingingDoor(0.042, Math.PI * 0.44, false, '+z');
      break;
    }

    case 'door_inner_living_glass_b72': {
      const stileW = 0.075;
      const railH = 0.055;
      const leafThick = 0.045;
      const pivot = new THREE.Group();
      pivot.position.set(-innerW / 2, innerCenterY, frameCenterZ);

      const leftStile = new THREE.Mesh(
        new THREE.BoxGeometry(stileW, innerH, leafThick),
        getMat('door_interior_wood')
      );
      leftStile.position.set(stileW / 2, 0, 0);
      pivot.add(leftStile);

      const rightStile = new THREE.Mesh(
        new THREE.BoxGeometry(stileW, innerH, leafThick),
        getMat('door_interior_wood')
      );
      rightStile.position.set(innerW - stileW / 2, 0, 0);
      pivot.add(rightStile);

      // 4 equal glass panes separated by 5 evenly spaced horizontal rails
      const paneW = innerW - stileW * 2;
      const paneH = (innerH - 5 * railH) / 4;

      for (let i = 0; i < 5; i++) {
        const ry = -innerH / 2 + railH / 2 + i * (paneH + railH);
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(paneW, railH, leafThick),
          getMat('door_interior_wood')
        );
        rail.position.set(innerW / 2, ry, 0);
        pivot.add(rail);
      }

      const paneGeos: THREE.BufferGeometry[] = [];
      for (let j = 0; j < 4; j++) {
        const py = -innerH / 2 + railH + paneH / 2 + j * (paneH + railH);
        const pGeo = new THREE.BoxGeometry(paneW, paneH, 0.016);
        pGeo.translate(innerW / 2, py, 0);
        paneGeos.push(pGeo);
      }
      const mergedPaneGeo = mergeGeometries(paneGeos, false);
      const glassPane = new THREE.Mesh(mergedPaneGeo, getMat('window_glass_day'));
      registerMesh(
        glassPane,
        'window_glass_day',
        {
          id: op.id,
          label: op.label,
          dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
          provenance: op.provenance,
          source: op.source,
          floor,
        },
        false,
        false
      );
      pivot.add(glassPane);

      const whiteHandleMat = new THREE.MeshStandardMaterial({
        color: '#f4f4f2',
        roughness: 0.82,
        metalness: 0.0,
        name: 'door_handle_matte_white',
      });
      const handle = createVerticalWhitePullHandle(leafThick, whiteHandleMat);
      handle.position.set(innerW - stileW / 2, 0, 0);
      pivot.add(handle);
      group.add(pivot);

      const trigger = createTrigger();
      if (onRegisterDoor) {
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: pivot,
              openAngle: -Math.PI * 0.45,
              closedAngle: 0,
              currentAngle: 0,
            },
          ],
          triggerMeshes: [trigger, glassPane, leftStile, rightStile],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    case 'window_french_balcony_1st':
    case 'neighbour_french_balcony': {
      if (op.prefabId === 'window_french_balcony_1st') {
        addExteriorDoorThreshold('floor_upper_oak');
      } else {
        addExteriorDoorThreshold('neighbour_wall_grey', 'neighbour_window_grey');
      }
      const railMat = op.prefabId === 'neighbour_french_balcony' ? 'neighbour_window_grey' : 'door_exterior_sage';
      const railZ = wallThickness / 2 - 0.015;
      const topRailY = -0.05;
      const botRailY = -op.height / 2 + 0.10;

      const topRail = new THREE.Mesh(
        new THREE.BoxGeometry(op.width - 0.04, 0.032, 0.032),
        getMat(railMat)
      );
      topRail.position.set(0, topRailY, railZ);
      group.add(topRail);

      const botRail = new THREE.Mesh(
        new THREE.BoxGeometry(op.width - 0.04, 0.028, 0.028),
        getMat(railMat)
      );
      botRail.position.set(0, botRailY, railZ);
      group.add(botRail);

      const barCount = 9;
      const barH = topRailY - botRailY;
      for (let i = 0; i < barCount; i++) {
        const bx = -innerW * 0.44 + (i / (barCount - 1)) * (innerW * 0.88);
        const baluster = new THREE.Mesh(
          new THREE.BoxGeometry(0.015, barH, 0.015),
          getMat(railMat)
        );
        baluster.position.set(bx, (topRailY + botRailY) / 2, railZ);
        group.add(baluster);
      }

      if (op.prefabId === 'neighbour_french_balcony') {
        const centerMullion = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, innerH, frameDepth * 0.9),
          getMat(op.frameMaterial)
        );
        centerMullion.position.set(0, innerCenterY, frameCenterZ);
        group.add(centerMullion);

        const glass = new THREE.Mesh(
          new THREE.BoxGeometry(innerW, innerH, 0.025),
          getMat(op.panelMaterial)
        );
        glass.position.set(0, innerCenterY, frameCenterZ);
        registerMesh(
          glass,
          op.panelMaterial,
          {
            id: op.id,
            label: op.label,
            dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
            provenance: op.provenance,
            source: op.source,
            floor,
          },
          false,
          false
        );
        group.add(glass);
        break;
      }

      // Bouwnummer 55 French balcony double patio doors: two equal inward-opening leaves
      const leafW = innerW / 2 - 0.002;
      const leafThick = 0.05;
      const stileW = 0.056;
      const topRailH = 0.056;
      const bottomRailH = 0.08;
      const glassW = Math.max(0.10, leafW - stileW * 2);
      const glassH = Math.max(0.20, innerH - topRailH - bottomRailH);
      const glassCenterY = (bottomRailH - topRailH) / 2;

      const buildBalconyLeaf = (side: -1 | 1) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * (innerW / 2), innerCenterY, frameCenterZ);

        const dir = -side; // +1 for left leaf, -1 for right leaf
        const leafCenterX = dir * (leafW / 2);

        const frameGeos: THREE.BufferGeometry[] = [];
        const addBar = (w: number, h: number, d: number, x: number, y: number) => {
          const g = new THREE.BoxGeometry(w, h, d);
          g.translate(x, y, 0);
          frameGeos.push(g);
        };

        addBar(stileW, innerH, leafThick, dir * (stileW / 2), 0);
        addBar(stileW, innerH, leafThick, dir * (leafW - stileW / 2), 0);
        addBar(glassW, topRailH, leafThick, leafCenterX, innerH / 2 - topRailH / 2);
        addBar(glassW, bottomRailH, leafThick, leafCenterX, -innerH / 2 + bottomRailH / 2);

        const mergedFrame = mergeGeometries(frameGeos, false);
        for (const g of frameGeos) g.dispose();
        const frameMesh = new THREE.Mesh(mergedFrame, getMat(op.frameMaterial));
        frameMesh.castShadow = true;
        frameMesh.receiveShadow = true;
        pivot.add(frameMesh);

        const glassMesh = new THREE.Mesh(
          new THREE.BoxGeometry(glassW + 0.008, glassH + 0.008, 0.014),
          getMat(op.panelMaterial)
        );
        glassMesh.position.set(leafCenterX, glassCenterY, 0);
        pivot.add(glassMesh);

        const handleGroup = createVerticalWindowHandle(leafThick, getMat(op.frameMaterial), true);
        handleGroup.position.set(dir * (leafW - stileW / 2), -0.02, 0);
        pivot.add(handleGroup);

        group.add(pivot);
        return { pivot, frameMesh, glassMesh };
      };

      const leftLeaf = buildBalconyLeaf(-1);
      const rightLeaf = buildBalconyLeaf(1);

      const meta = {
        id: op.id,
        label: op.label,
        dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
        provenance: op.provenance,
        source: op.source,
        floor,
      };
      registerMesh(leftLeaf.glassMesh, op.panelMaterial, meta, false, false);
      registerMesh(rightLeaf.glassMesh, op.panelMaterial, meta, false, false);

      const trigger = createTrigger();
      if (onRegisterDoor) {
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: leftLeaf.pivot,
              openAngle: Math.PI * 0.45, // swings inward (-Z)
              closedAngle: 0,
              currentAngle: 0,
            },
            {
              group: rightLeaf.pivot,
              openAngle: -Math.PI * 0.45, // swings inward (-Z)
              closedAngle: 0,
              currentAngle: 0,
            },
          ],
          triggerMeshes: [trigger, leftLeaf.frameMesh, rightLeaf.frameMesh, leftLeaf.glassMesh, rightLeaf.glassMesh],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    case 'door_garden_double_b13':
    case 'neighbour_door_garden_double': {
      const floorMat = op.prefabId === 'neighbour_door_garden_double'
        ? 'neighbour_wall_grey'
        : 'floor_ground_tile';
      addExteriorDoorThreshold(floorMat, op.prefabId === 'neighbour_door_garden_double' ? op.frameMaterial : undefined);
      // 1.80 m center double doors (2 x 0.90 m leaves) flanked by 0.80 m sidelights on each side (3.40 m total)
      const doorOpeningHalfW = 0.90; // 1.80 m clear double-door opening
      const mullionW = 0.055;
      const mullionCenterX = doorOpeningHalfW + mullionW / 2; // 0.9275 m
      const sidelightInnerX = mullionCenterX + mullionW / 2; // 0.955 m
      const sidelightOuterX = innerW / 2; // 1.635 m
      const sidelightGlassW = Math.max(0.20, sidelightOuterX - sidelightInnerX);
      const sidelightCenterX = (sidelightInnerX + sidelightOuterX) / 2;
      const sidelightSillH = 0.045;

      // Fixed sidelights + bottom sill bars on outer edges
      for (const side of [-1, 1]) {
        const sidelight = new THREE.Mesh(
          new THREE.BoxGeometry(sidelightGlassW, innerH - sidelightSillH, 0.022),
          getMat(op.panelMaterial)
        );
        sidelight.position.set(side * sidelightCenterX, innerCenterY + sidelightSillH / 2, frameCenterZ);
        group.add(sidelight);

        const bottomSill = new THREE.Mesh(
          new THREE.BoxGeometry(sidelightGlassW, sidelightSillH, frameDepth * 0.9),
          getMat(op.frameMaterial)
        );
        bottomSill.position.set(side * sidelightCenterX, innerCenterY - innerH / 2 + sidelightSillH / 2, frameCenterZ);
        group.add(bottomSill);

        // Mullion bar separating sidelight from center French doors
        const mBar = new THREE.Mesh(
          new THREE.BoxGeometry(mullionW, innerH, frameDepth * 0.9),
          getMat(op.frameMaterial)
        );
        mBar.position.set(side * mullionCenterX, innerCenterY, frameCenterZ);
        group.add(mBar);
      }

      // Center French double doors (each leaf 0.90 m wide, slim white/cream frame with vertical white window-style handles)
      const doorW = doorOpeningHalfW; // 0.90 m
      const leafThick = 0.052;
      const stileW = 0.062;
      const topRailH = 0.062;
      const bottomRailH = 0.075;
      const glassW = doorW - stileW * 2;
      const glassH = innerH - topRailH - bottomRailH;
      const glassCenterY = (bottomRailH - topRailH) / 2;

      const whiteHandleMat = getMat(op.frameMaterial);

      const buildFrenchDoorLeaf = (side: -1 | 1) => {
        // side = -1: left leaf hinged at -doorOpeningHalfW, extends +X to 0
        // side = +1: right leaf hinged at +doorOpeningHalfW, extends -X to 0
        const pivot = new THREE.Group();
        pivot.position.set(side * doorOpeningHalfW, innerCenterY, frameCenterZ);

        const dir = -side; // +1 for left leaf, -1 for right leaf
        const leafCenterX = dir * (doorW / 2);

        const frameGeos: THREE.BufferGeometry[] = [];
        const addBar = (w: number, h: number, d: number, x: number, y: number) => {
          const g = new THREE.BoxGeometry(w, h, d);
          g.translate(x, y, 0);
          frameGeos.push(g);
        };

        // Hinge stile, meeting stile, top rail, bottom rail
        addBar(stileW, innerH, leafThick, dir * (stileW / 2), 0);
        addBar(stileW, innerH, leafThick, dir * (doorW - stileW / 2), 0);
        addBar(glassW, topRailH, leafThick, leafCenterX, innerH / 2 - topRailH / 2);
        addBar(glassW, bottomRailH, leafThick, leafCenterX, -innerH / 2 + bottomRailH / 2);

        const mergedFrame = mergeGeometries(frameGeos, false);
        for (const g of frameGeos) g.dispose();
        const frameMesh = new THREE.Mesh(mergedFrame, getMat(op.frameMaterial));
        frameMesh.castShadow = true;
        frameMesh.receiveShadow = true;
        pivot.add(frameMesh);

        // Full-height transparent glass pane (inset cleanly inside the white door frame)
        const glassMesh = new THREE.Mesh(
          new THREE.BoxGeometry(glassW + 0.008, glassH + 0.008, 0.014),
          getMat(op.panelMaterial)
        );
        glassMesh.position.set(leafCenterX, glassCenterY, 0);
        pivot.add(glassMesh);

        // White vertical window-style handle pointing down on the meeting stile
        const handleGroup = createVerticalWindowHandle(leafThick, whiteHandleMat);
        handleGroup.position.set(dir * (doorW - stileW / 2), -0.02, 0);
        pivot.add(handleGroup);

        group.add(pivot);
        return { pivot, frameMesh, glassMesh };
      };

      const leftLeaf = buildFrenchDoorLeaf(-1);
      const rightLeaf = buildFrenchDoorLeaf(1);

      const meta = {
        id: op.id,
        label: op.label,
        dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
        provenance: op.provenance,
        source: op.source,
        floor,
      };
      registerMesh(leftLeaf.glassMesh, op.panelMaterial, meta, false, false);
      registerMesh(rightLeaf.glassMesh, op.panelMaterial, meta, false, false);

      if (op.prefabId === 'door_garden_double_b13' && onRegisterDoor) {
        const trigger = createTrigger();
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: leftLeaf.pivot,
              openAngle: -Math.PI * 0.45, // swings outward (+Z) to garden
              closedAngle: 0,
              currentAngle: 0,
            },
            {
              group: rightLeaf.pivot,
              openAngle: Math.PI * 0.45, // swings outward (+Z) to garden
              closedAngle: 0,
              currentAngle: 0,
            },
          ],
          triggerMeshes: [trigger, leftLeaf.frameMesh, rightLeaf.frameMesh, leftLeaf.glassMesh, rightLeaf.glassMesh],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    case 'door_berging_garage_double': {
      // Garage threshold across the 20 cm front wall:
      // - Inside up to the closed kanteldeur bottom seal (z = -0.100 .. -0.010 m): coated berging floor
      // - Outer reveal under/in front of the steel door (z = -0.010 .. +0.102 m): dark anthracite concrete/stone sill
      //   (matching Technische omschrijving §25 anthracite onderdorpels & rear berging door sill — never white!)
      {
        const floorHeight = FLOOR_FINISH_THICKNESS;
        const centerY = -op.height / 2 + FLOOR_FINISH_TOP - floorHeight / 2; // Top surface at Y = +0.005 m, flush with berging floor
        const zInnerStart = -wallThickness / 2;
        const zSplit = frameCenterZ;
        const zOuterEnd = wallThickness / 2 + 0.002;

        const interiorDepth = zSplit - zInnerStart;
        if (interiorDepth > 0.005) {
          const interiorStripGeo = new THREE.BoxGeometry(op.width, floorHeight, interiorDepth);
          applyScaledLocalBergingCoatingUVs(interiorStripGeo, op.width, floorHeight, interiorDepth);
          const interiorStrip = new THREE.Mesh(interiorStripGeo, getMat('floor_berging_coating'));
          interiorStrip.name = `${op.id}_interior_threshold`;
          interiorStrip.position.set(0, centerY, (zInnerStart + zSplit) / 2);
          interiorStrip.receiveShadow = true;
          group.add(interiorStrip);
        }

        const sillDepth = zOuterEnd - zSplit;
        if (sillDepth > 0.005) {
          const outerSill = new THREE.Mesh(
            new THREE.BoxGeometry(op.width, floorHeight, sillDepth),
            getMat('threshold_anthracite_stone')
          );
          outerSill.name = `${op.id}_anthracite_sill`;
          outerSill.position.set(0, centerY, (zSplit + zOuterEnd) / 2);
          outerSill.receiveShadow = true;
          group.add(outerSill);
        }
      }
      // 1. Red-brown facade brick soldier course (rollaag) ONLY across the top, matching front door arch relief (0.044 m)
      buildTopBrickRollaag(group, getMat, registerMesh, {
        id: `${op.id}_top_rollaag`,
        label: 'Gemetselde Rollaag boven Garagedeur',
        lintelWidth: op.width + 0.06,
        lintelHeight: 0.19,
        openingHeight: op.height,
        wallThickness,
        provenance: op.provenance,
        source: op.source,
        floor,
      });

      // 2. Frameless single-piece sage-green kanteldeur (up-and-over tilt door) with crisp vertical ribs
      const doorW = op.width;
      const doorH = op.height - leafBottom;
      const doorPivot = new THREE.Group();
      doorPivot.position.set(0, leafBottom / 2, frameCenterZ);

      const doorGeos: THREE.BufferGeometry[] = [];
      const plateDepth = 0.036;
      const backingPlate = new THREE.BoxGeometry(doorW, doorH, plateDepth);
      doorGeos.push(backingPlate);

      const numSlats = 25;
      const slatPitch = doorW / numSlats;
      const slatW = slatPitch - 0.012; // 1.2 cm vertical shadow groove between slats
      const slatDepth = 0.016;
      for (let i = 0; i < numSlats; i++) {
        const sx = -doorW / 2 + (i + 0.5) * slatPitch;
        const slat = new THREE.BoxGeometry(slatW, doorH - 0.01, slatDepth);
        slat.translate(sx, 0, plateDepth / 2 + slatDepth / 2);
        doorGeos.push(slat);
      }

      const mergedDoorGeo = mergeGeometries(doorGeos, false);
      for (const g of doorGeos) g.dispose();
      const doorPanel = new THREE.Mesh(mergedDoorGeo, getMat(op.panelMaterial));
      doorPivot.add(doorPanel);

      // Centered simple horizontal brushed-steel grab handle (matching front door steel color)
      const garageHandleMat = new THREE.MeshStandardMaterial({
        color: '#a8aeb5',
        roughness: 0.35,
        metalness: 0.75,
        name: 'door_handle_steel',
      });
      const garageHandleGroup = new THREE.Group();
      const handleBaseZ = plateDepth / 2 + slatDepth;
      garageHandleGroup.position.set(0, -doorH / 2 + 0.72, handleBaseZ);

      const grabLen = 0.15;
      const barRadius = 0.0085;
      const barOffsetZ = 0.028;

      const grabGeo = new THREE.CylinderGeometry(barRadius, barRadius, grabLen, 14);
      grabGeo.rotateZ(Math.PI / 2);
      const grabMesh = new THREE.Mesh(grabGeo, garageHandleMat);
      grabMesh.position.set(0, 0, barOffsetZ);
      garageHandleGroup.add(grabMesh);

      const postGeo = new THREE.CylinderGeometry(barRadius * 0.85, barRadius * 0.85, barOffsetZ + 0.004, 12);
      postGeo.rotateX(Math.PI / 2);
      const capGeo = new THREE.SphereGeometry(barRadius, 12, 10);
      for (const side of [-1, 1]) {
        const px = side * (grabLen / 2 - 0.015);
        const post = new THREE.Mesh(postGeo, garageHandleMat);
        post.position.set(px, 0, barOffsetZ / 2);
        garageHandleGroup.add(post);

        const cap = new THREE.Mesh(capGeo, garageHandleMat);
        cap.position.set(side * (grabLen / 2), 0, barOffsetZ);
        garageHandleGroup.add(cap);
      }

      doorPivot.add(garageHandleGroup);

      group.add(doorPivot);

      const meta = {
        id: op.id,
        label: op.label,
        dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
        provenance: op.provenance,
        source: op.source,
        floor,
      };
      registerMesh(doorPanel, op.panelMaterial, meta);

      const trigger = createTrigger();
      if (onRegisterDoor) {
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: doorPivot,
              openAngle: -Math.PI * 0.48, // tilts top inward (-Z) and bottom outward (+Z)
              closedAngle: 0,
              currentAngle: 0,
              onUpdate: (angle, t) => {
                doorPivot.rotation.x = angle;
                // Keep top edge gliding cleanly below the lintel while retracting ~65% into the garage
                doorPivot.position.y = leafBottom / 2 + (doorH / 2) * (1 - Math.cos(angle)) - 0.03 * t;
                doorPivot.position.z = frameCenterZ - (doorH * 0.35) * Math.sin(-angle);
              },
            },
          ],
          triggerMeshes: [trigger, doorPanel],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    case 'door_entrance_front': {
      addExteriorDoorThreshold('floor_ground_tile');
      // Sage-green front entrance door with vertical glass vision panel, swings inward (-Z) into Hal
      buildSingleSwingingDoor(0.055, Math.PI * 0.45, true, '-z');
      break;
    }

    case 'door_berging_garden_rear': {
      // 1. Red-brown facade brick soldier course (rollaag) ONLY across the top, flush with opening width
      buildTopBrickRollaag(group, getMat, registerMesh, {
        id: `${op.id}_top_rollaag`,
        label: 'Gemetselde Rollaag boven Achterdeur Berging',
        lintelWidth: op.width,
        lintelHeight: 0.19,
        openingHeight: op.height,
        wallThickness,
        provenance: op.provenance,
        source: op.source,
        floor,
      });

      // Dark anthracite bottom threshold (onderdorpel):
      // Strictly flush inside the 8 cm brick opening (z = -0.040 .. +0.040 m) and spanning Y = +0.001 .. +0.035 m
      // so it never protrudes into the Berging floor, never clips the brick sill at Y = 0, never Z-fights the
      // white casing jambs (which start at Y = +0.035 m), and clears the rear garden gravel cleanly.
      const sillBottomY = 0.001;
      const sillTopY = rearDoorSillTopY; // 0.035 m
      const sillH = sillTopY - sillBottomY;
      const sill = new THREE.Mesh(
        new THREE.BoxGeometry(op.width - 0.002, sillH, wallThickness),
        getMat('threshold_anthracite_stone')
      );
      sill.name = `${op.id}_anthracite_sill`;
      sill.position.set(0, -op.height / 2 + sillBottomY + sillH / 2, 0);
      sill.receiveShadow = true;
      group.add(sill);

      // 2. White rear berging door leaf: upper glass (~60%), lower horizontal-grooved panel (~40%)
      // Hinged on the right (+X) in exterior view, swinging outward (+Z) into the garden.
      // Lifted 2 mm above the anthracite sill (Y = +0.037 .. +2.335 m) so the door bottom never clips the threshold.
      const sillGap = 0.002;
      const leafH = Math.max(0.4, innerH - sillTopY - sillGap);
      const doorPivot = new THREE.Group();
      doorPivot.position.set(innerW / 2, (-frameThick + sillTopY + sillGap) / 2, frameCenterZ);

      const leafThick = 0.054;
      const stileW = 0.115;
      const topRailH = 0.115;
      const bottomRailH = 0.11;
      const midRailH = 0.075;
      const lowerZoneH = leafH * 0.38; // lower horizontal-slat panel + bottom rail
      const glassW = Math.max(0.10, innerW - stileW * 2);
      const glassH = Math.max(0.20, leafH - topRailH - lowerZoneH - midRailH);
      const glassCenterY = leafH / 2 - topRailH - glassH / 2;
      const midRailCenterY = glassCenterY - glassH / 2 - midRailH / 2;
      const slatAreaH = Math.max(0.10, lowerZoneH - bottomRailH);
      const slatAreaBottomY = -leafH / 2 + bottomRailH;

      const leafGeos: THREE.BufferGeometry[] = [];
      const addPart = (w: number, h: number, d: number, x: number, y: number, z = 0) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, z);
        leafGeos.push(g);
      };

      // Left & right stiles, top, middle, and bottom rails (centered at x = -innerW / 2)
      addPart(stileW, leafH, leafThick, -innerW + stileW / 2, 0);
      addPart(stileW, leafH, leafThick, -stileW / 2, 0);
      addPart(glassW, topRailH, leafThick, -innerW / 2, leafH / 2 - topRailH / 2);
      addPart(glassW, midRailH, leafThick, -innerW / 2, midRailCenterY);
      addPart(glassW, bottomRailH, leafThick, -innerW / 2, -leafH / 2 + bottomRailH / 2);

      // Recessed backing behind the lower horizontal slats
      const backingD = 0.028;
      addPart(glassW, slatAreaH, backingD, -innerW / 2, slatAreaBottomY + slatAreaH / 2);

      // 6 horizontal tongue-and-groove slats with crisp shadow grooves on exterior & interior faces
      const numSlats = 6;
      const slatPitch = slatAreaH / numSlats;
      const slatH = slatPitch - 0.008;
      const slatRelief = 0.011;
      for (let s = 0; s < numSlats; s++) {
        const sy = slatAreaBottomY + (s + 0.5) * slatPitch;
        addPart(glassW, slatH, slatRelief, -innerW / 2, sy, backingD / 2 + slatRelief / 2);
        addPart(glassW, slatH, slatRelief, -innerW / 2, sy, -backingD / 2 - slatRelief / 2);
      }

      const mergedLeaf = mergeGeometries(leafGeos, false);
      for (const g of leafGeos) g.dispose();
      const leafMesh = new THREE.Mesh(mergedLeaf, getMat(op.panelMaterial));
      doorPivot.add(leafMesh);

      // Upper glass pane (unlit at night since the Berging is unlit)
      const glassPane = new THREE.Mesh(
        new THREE.BoxGeometry(glassW, glassH, 0.014),
        getMat('window_glass_unlit')
      );
      glassPane.position.set(-innerW / 2, glassCenterY, 0);
      doorPivot.add(glassPane);

      // Rounded brushed-steel door handle on left stile (matching front door)
      const rearHandleMat = new THREE.MeshStandardMaterial({
        color: '#a8aeb5',
        roughness: 0.35,
        metalness: 0.75,
        name: 'door_handle_steel',
      });
      const rearHandle = createBrushedSteelLeverHandle({
        leafThickness: leafThick,
        handleMat: rearHandleMat,
        leverDirection: 1,
      });
      rearHandle.position.set(-innerW + stileW / 2, 1.05 - sillTopY - sillGap - leafH / 2, 0);
      doorPivot.add(rearHandle);

      group.add(doorPivot);

      registerMesh(leafMesh, op.panelMaterial, {
        id: op.id,
        label: op.label,
        dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
        provenance: op.provenance,
        source: op.source,
        floor,
      });

      const trigger = createTrigger();
      if (onRegisterDoor) {
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: doorPivot,
              openAngle: Math.PI * 0.45, // swings outward (+Z) into the garden
              closedAngle: 0,
              currentAngle: 0,
            },
          ],
          triggerMeshes: [trigger, leafMesh, glassPane],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    case 'window_living_front':
    case 'window_living_side':
    case 'window_bedroom_side': {
      const config = ASYMMETRIC_CASEMENT_WINDOWS[op.prefabId]!;
      buildAsymmetricCasementWindow({
        group,
        op,
        config,
        innerW,
        innerH,
        frameDepth,
        frameCenterZ,
        wallThickness,
        floor,
        getMat,
        registerMesh,
        onRegisterDoor,
      });
      break;
    }

    case 'window_slim_1st':
    case 'window_gable_slot': {
      // Single-sash inward-opening casement window ("draairaam")
      const sashPivot = new THREE.Group();
      sashPivot.position.set(-innerW / 2, 0, frameCenterZ);

      const sashThick = 0.05;
      const sashBarW = 0.048;
      const sashGlassW = Math.max(0.08, innerW - sashBarW * 2);
      const sashGlassH = Math.max(0.20, innerH - sashBarW * 2);
      const sashCenterX = innerW / 2;

      const sashGeos: THREE.BufferGeometry[] = [];
      const addSashBar = (w: number, h: number, d: number, x: number, y: number) => {
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(x, y, 0);
        sashGeos.push(g);
      };
      addSashBar(sashBarW, innerH, sashThick, sashBarW / 2, 0);
      addSashBar(sashBarW, innerH, sashThick, innerW - sashBarW / 2, 0);
      addSashBar(sashGlassW, sashBarW, sashThick, sashCenterX, innerH / 2 - sashBarW / 2);
      addSashBar(sashGlassW, sashBarW, sashThick, sashCenterX, -innerH / 2 + sashBarW / 2);

      const mergedSash = mergeGeometries(sashGeos, false);
      for (const g of sashGeos) g.dispose();
      const sashFrameMesh = new THREE.Mesh(mergedSash, getMat(op.frameMaterial));
      sashFrameMesh.castShadow = true;
      sashFrameMesh.receiveShadow = true;
      sashPivot.add(sashFrameMesh);

      const casementGlass = new THREE.Mesh(
        new THREE.BoxGeometry(sashGlassW + 0.008, sashGlassH + 0.008, 0.014),
        getMat(op.panelMaterial)
      );
      casementGlass.position.set(sashCenterX, 0, 0);
      registerMesh(
        casementGlass,
        op.panelMaterial,
        {
          id: op.id,
          label: op.label,
          dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
          provenance: op.provenance,
          source: op.source,
          floor,
        },
        false,
        false
      );
      sashPivot.add(casementGlass);

      const casementHandle = createVerticalWindowHandle(sashThick, getMat(op.frameMaterial), true);
      casementHandle.position.set(innerW - sashBarW / 2, -0.05, 0);
      sashPivot.add(casementHandle);

      group.add(sashPivot);

      const trigger = createTrigger();
      if (onRegisterDoor) {
        onRegisterDoor({
          id: op.id,
          label: op.label,
          floor,
          pivots: [
            {
              group: sashPivot,
              openAngle: Math.PI * 0.42, // swings inward (-Z)
              closedAngle: 0,
              currentAngle: 0,
            },
          ],
          triggerMeshes: [trigger, sashFrameMesh, casementGlass],
          isHovered: false,
          isPinned: false,
        });
      }
      break;
    }

    default: {
      // Exterior Windows & Exterior Single Doors
      const isGlassWindow = op.panelMaterial.includes('glass');
      if (isGlassWindow && op.width >= 1.2) {
        // Asymmetrical vertical mullion (185+75 for neighbour front)
        const mullionRatio = op.prefabId === 'neighbour_window_ground' ? 0.55 / 2.60 : 0.14;
        const mullion = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, innerH, frameDepth * 0.9),
          getMat(op.frameMaterial)
        );
        mullion.position.set(op.width * mullionRatio, 0, frameCenterZ);
        group.add(mullion);
      }

      const thickness = isGlassWindow ? 0.025 : 0.055;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(innerW, innerH, thickness),
        getMat(op.panelMaterial)
      );
      panel.position.z = frameCenterZ;
      registerMesh(
        panel,
        op.panelMaterial,
        {
          id: op.id,
          label: op.label,
          dimensionsLabel: `${op.width.toFixed(2)} × ${op.height.toFixed(2)} m`,
          provenance: op.provenance,
          source: op.source,
          floor,
        },
        !isGlassWindow,
        !isGlassWindow
      );
      group.add(panel);

      if (op.prefabId === 'neighbour_entrance_door') {
        const glazing = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, 1.36, 0.025),
          getMat('neighbour_glass_grey')
        );
        glazing.position.set(0.09, 0.19, frameCenterZ + thickness / 2);
        group.add(glazing);
      }

      break;
    }
  }

  wallContainer.add(group);
}

/**
 * White Dutch double-quarter-turn stair. Four winders at each post connect
 * one entry tread, three middle treads and two exit treads. The landing is
 * the fifteenth rise. All stringers fit inside the original stairwell.
 */
export function instantiateWhiteDoubleTurnStaircase3D(
  targetGroup: THREE.Group,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn,
  id: string,
  label: string,
  floor: FloorLayerId,
  minX: number,
  frontZ: number,
  baseY: number,
  topY: number,
  maxX = minX + 2.47,
  runWidth = 0.88,
  exitStepDepth = 0.205,
  riserMode: 'closed' | 'open_first_last' = 'closed',
  upperLandingAssetGroup?: THREE.Group,
  registerCupboardDoor?: (door: InteractiveDoor) => void,
  attic?: { group: THREE.Group; roofY: (x: number, z: number) => number }
): THREE.Group {
  const stairGroup = new THREE.Group();
  const totalRise = topY - baseY; // 2.85 m
  const totalSteps = 14;
  const stepRise = totalRise / (totalSteps + 1); // 15 risers (~19 cm each)
  const treadThickness = 0.04;

  const totalWidth = maxX - minX;
  const lx = minX + runWidth;
  const rx = maxX - runWidth;
  const pivotZ = frontZ - runWidth;
  const entryZ = pivotZ - 0.34;
  const exitEndZ = pivotZ - 2 * exitStepDepth;
  // Stand on the level floor just beyond the first or last tread.
  stairGroup.userData.stairEntry = { x: minX + runWidth / 2, z: entryZ - .46 };
  stairGroup.userData.stairExit = { x: maxX - runWidth / 2, z: exitEndZ - .46 };
  const totalDepth = frontZ - Math.min(entryZ, exitEndZ);

  const whiteTreadMat = getMat('window_frame_cream');
  const whiteRiserMat = getMat('interior_wall_plaster');

  // Each cross section runs from a post or inner stringer to the inside of the
  // wall stringer. Consecutive sections bound one tread, including the winders.
  type XZ = [number, number];
  const postW = 0.075;
  const h = postW / 2;
  const guardWidth = 0.055;
  const guardOffset = h - guardWidth / 2; // align the tread-side faces of posts and stringers
  const boardW = 0.040;
  const lip = 0.025;
  const boardH = stepRise + treadThickness + 2 * lip;
  const left = minX + boardW;
  const right = maxX - boardW;
  const front = frontZ - boardW;
  const mid = (rx - lx) / 3;
  const y = (step: number) => baseY + step * stepRise;
  const lerp = THREE.MathUtils.lerp;
  const towards = (a: XZ, b: XZ, distance: number): XZ => {
    const t = distance / Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  };

  // VK-06: one clipped left corner (lepe hoek), square right corner.
  // Break the diagonal at the common edge of treads 3 and 4.
  const cut = 0.22;
  const bevelStart: XZ = [left, front - cut];
  const bevelEnd: XZ = [left + cut, front];
  const sections: { inner: XZ; outer: XZ }[] = [
    { inner: [lx - h, entryZ], outer: [left, entryZ] },
    { inner: [lx - h, pivotZ], outer: [left, pivotZ] },
    { inner: [lx - h, pivotZ + h / 2], outer: [left, pivotZ + (front - pivotZ) * 0.42] },
    { inner: [lx - h, pivotZ + h], outer: [left + cut / 2, front - cut / 2] },
    { inner: [lx - h / 2, pivotZ + h], outer: [lx - (lx - left) * 0.42, front] },
    { inner: [lx, pivotZ + h], outer: [lx, front] },
    { inner: [lx + mid, pivotZ + h], outer: [lx + mid, front] },
    { inner: [rx - mid, pivotZ + h], outer: [rx - mid, front] },
    { inner: [rx, pivotZ + h], outer: [rx, front] },
    { inner: [rx + h / 2, pivotZ + h], outer: [rx + (right - rx) * 0.42, front] },
    { inner: [rx + h, pivotZ + h], outer: [right, front] },
    { inner: [rx + h, pivotZ + h / 2], outer: [right, pivotZ + (front - pivotZ) * 0.42] },
    { inner: [rx + h, pivotZ], outer: [right, pivotZ] },
    { inner: [rx + h, pivotZ - exitStepDepth], outer: [right, pivotZ - exitStepDepth] },
    { inner: [rx + h, exitEndZ], outer: [right, exitEndZ] },
  ];

  const addPart = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material = whiteTreadMat) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    stairGroup.add(mesh);
    return mesh;
  };

  const plate = (name: string, footprint: XZ[], bottom: number, top: number, mat: THREE.Material) => {
    const shape = new THREE.Shape(footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = addPart(name, geo, mat);
    mesh.position.y = bottom;
    return mesh;
  };

  const riserThickness = 0.012;
  for (let step = 1; step <= totalSteps; step++) {
    const a = sections[step - 1];
    const b = sections[step];
    const corner = step === 3 ? bevelStart : step === 4 ? bevelEnd : undefined;
    const footprint = [a.inner, a.outer, ...(corner ? [corner] : []), b.outer, b.inner];
    const underside = y(step) - treadThickness;
    const tread = plate(`tread_${step}`, footprint, underside, y(step), whiteTreadMat);
    if (step === 7) {
      registerMesh(tread, 'window_frame_cream', {
        id,
        label,
        dimensionsLabel: `${totalWidth.toFixed(2)} × ${totalDepth.toFixed(2)} m (H=${totalRise.toFixed(2)} m · Dubbele kwartslag)`,
        provenance: 'verified_drawing',
        source: riserMode === 'closed'
          ? 'Verkooptekening VK-06 & Tekening woonwensen 55.1 (B61.1)'
          : 'Verkooptekening VK-06, Tekening woonwensen 55.2 & Technische omschrijving §14.1',
        floor,
      });
    }

    tread.userData.isStairTread = true;

    if (riserMode === 'closed' || step === 1) {
      // Follow both sides of the actual tread so even a narrow winder ends
      // against the post. The lower edge covers the preceding tread's back.
      plate(`riser_${step}`, [
        a.inner, a.outer, towards(a.outer, corner ?? b.outer, riserThickness),
        towards(a.inner, b.inner, riserThickness),
      ], Math.max(baseY, y(step - 1) - treadThickness), underside, whiteRiserMat);
    }
  }

  // The fifteenth rise is the landing face. Keep the gap between the last
  // two free treads open on the attic stair (§14.1, first and last risers).
  const exit = sections[totalSteps];
  // Cap the level stringer with one full-width landing riser.
  plate('riser_15', [
    exit.inner, [maxX, exitEndZ], [maxX, exitEndZ + riserThickness], [rx + h, exitEndZ + riserThickness],
  ], y(totalSteps), topY, whiteRiserMat);

  // A board is a box with two plumb end cuts. Moving the four corners at
  // each end also handles mitres and the sloped ends of vertical spindles.
  type End = { a: XZ; b: XZ; bottom: number; top: number };
  const board = (name: string, start: End, end: End) => {
    const geo = new THREE.BoxGeometry();
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const face = pos.getX(i) < 0 ? start : end;
      const [x, z] = pos.getZ(i) < 0 ? face.a : face.b;
      pos.setXYZ(i, x, pos.getY(i) < 0 ? face.bottom : face.top, z);
    }
    geo.computeVertexNormals();
    return addPart(name, geo);
  };

  // Outside stringers share the tread edges. The 45° return and square
  // corner have common end faces, with no overlapping or exposed box ends.
  const outerEnd = (a: XZ, b: XZ, step: number): End => {
    const top = Math.min(topY, y(step) + lip);
    return { a, b, top, bottom: Math.max(baseY, top - boardH) };
  };
  const mitre = boardW * (Math.SQRT2 - 1);
  // HomeDNA reference: white casing with narrow raised edge strips.
  // Follow the back face of the mitred stringer, leaving 2 mm for the trim.
  const relief = 0.002;
  const cornerLeg = cut + boardW - mitre - relief * Math.SQRT2;
  const cornerA: XZ = [minX, frontZ - cornerLeg];
  const cornerB: XZ = [minX + cornerLeg, frontZ];
  // The casing follows the walls. The next storey fills the slab depth inside the stairwell.
  const slab = HOUSE_DIMENSIONS.floorSlabThickness.metres;
  const cornerBottom = floor === 'ground' ? baseY : baseY - slab;
  const cornerTop = topY - slab;
  // Extrude the two 38 mm strips with the casing so there are no hidden
  // coplanar faces. A short bevel softens the reveal at grazing angles.
  const diagonalNormal = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
  const edgeProfile = (start: XZ, end: XZ): XZ[] => {
    const raised = (distance: number): XZ => {
      const [x, z] = towards(start, end, distance);
      return [x + relief * diagonalNormal.x, z + relief * diagonalNormal.z];
    };
    const inner = relief + 0.038;
    return [start, raised(relief), raised(inner), towards(start, end, inner + 0.004)];
  };
  // Bridge the 8 mm stringer clearance behind the visible bevel.
  const profile: XZ[] = [
    [0.40, frontZ], [0.40, cornerA[1]], ...edgeProfile(cornerA, cornerB), ...edgeProfile(cornerB, cornerA).reverse(),
  ];
  const casing = (bottom: number, top: number) => {
    const mesh = plate('stair_corner_casing', profile, bottom, top, getMat('interior_wall_plaster'));
    bindSurface(mesh, FIXED, []);
    return mesh;
  };
  targetGroup.add(casing(cornerBottom, cornerTop));
  if (attic) {
    // The entire profile lies under one planar roof slope.
    const cap = casing(cornerTop, topY);
    const pos = cap.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > slab / 2) {
        pos.setY(i, attic.roofY(pos.getX(i), pos.getZ(i)) - cornerTop);
      }
    }
    cap.geometry.computeVertexNormals();
    attic.group.add(cap);
  }
  const outerEnds = sections.map(({ outer }, i) => {
    const [x, z] = outer;
    const wallX = x === left ? minX : x === right ? maxX : x;
    // Finish flush with tread 14 at both landings, without a second
    // sloping edge against the exposed slab edge.
    if (i >= totalSteps - 1) {
      const top = y(totalSteps);
      return { a: outer, b: [wallX, z], top, bottom: top - boardH } satisfies End;
    }
    return outerEnd(outer, [wallX, z === front ? frontZ : z], i + 1);
  });
  // Treads 3 and 4 each wrap around half the return. The stringer crosses
  // their common edge at the same pitch on both sides of the diagonal.
  outerEnds.splice(3, 1,
    outerEnd(bevelStart, [minX, front - cut + mitre], 3.6),
    outerEnd(bevelEnd, [left + cut - mitre, frontZ], 4.4)
  );
  for (let i = 1; i < outerEnds.length; i++) {
    board(`outer_stringer_${i}`, outerEnds[i - 1], outerEnds[i]);
  }

  const post = (name: string, x: number, z: number, height: number) => {
    const mesh = addPart(name, new THREE.BoxGeometry(postW, height, postW));
    mesh.position.set(x, baseY + height / 2, z);
  };
  const railHeight = 0.855;
  post('entry_post', lx, entryZ, stepRise + railHeight + 0.06);
  post('left_post', lx, pivotZ, 6 * stepRise + railHeight + 0.09);
  post('right_post', rx, pivotZ, floor === 'ground'
    ? HOUSE_DIMENSIONS.groundFloorCeilingHeight.metres
    : HOUSE_DIMENSIONS.firstFloorCeilingHeight.metres);

  // Both rails and every spindle use the same pitch as the supporting
  // inner stringer. Stop at the post faces, not at their centre lines.
  const addGuard = (name: string, start: XZ, end: XZ, first: number, last: number, count: number) => {
    const span = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const dx = (end[0] - start[0]) / span;
    const dz = (end[1] - start[1]) / span;
    const section = (s: number, w: number, low: number, high: number): End => {
      const x = start[0] + s * dx;
      const z = start[1] + s * dz;
      const pitchY = y(lerp(first, last, (s + h) / (span + postW)));
      return {
        a: [x + dz * w / 2, z - dx * w / 2],
        b: [x - dz * w / 2, z + dx * w / 2],
        bottom: pitchY + low, top: pitchY + high,
      };
    };
    const railBottom = railHeight - 0.045;
    const foot = (s: number) => {
      const face = section(s, guardWidth, lip - boardH, lip);
      // A horizontal heel cut leaves the first-floor traphek clear below.
      face.bottom = Math.max(face.bottom, first === 1 ? baseY : baseY + 1.01);
      return face;
    };
    const rail = (s: number) => section(s, guardWidth, railBottom, railHeight);
    const heel = foot(0);
    const toe = foot(span);
    const slope = (toe.top - heel.top) / span;
    const cutLength = (heel.bottom + boardH - heel.top) / slope;
    if (cutLength > 0) board(`${name}_heel`, heel, foot(cutLength));
    board(`${name}_stringer`, foot(cutLength), toe);
    board(`${name}_rail`, rail(0), rail(span));
    const spindle = (s: number) => section(s, 0.022, lip, railBottom);
    for (let i = 1; i <= count; i++) {
      const s = span * i / (count + 1);
      board(`${name}_spindle_${i}`, spindle(s - 0.011), spindle(s + 0.011));
    }
  };
  addGuard('entry', [lx - guardOffset, entryZ + h], [lx - guardOffset, pivotZ - h], 1, 2, 2);
  addGuard('middle', [lx + h, pivotZ + guardOffset], [rx - h, pivotZ + guardOffset], 6, 9, 7);

  // Keep the exit cheek wholly inside the stairwell. Its level end carries
  // the landing post beside tread 14, without poking through the floor.
  const cheek = (z: number, top: number): End => ({
    a: [rx, z], b: [rx + h, z], bottom: top - boardH, top,
  });
  const seat = cheek(pivotZ - exitStepDepth, y(14));
  const topRunStringer = board(`${id}_top_stringer`, cheek(pivotZ - h, y(13) + lip), seat);
  board('exit_seat', seat, cheek(exitEndZ, y(14)));
  if (floor === 'ground' && riserMode === 'closed') {
    // The last two treads project into the hall beyond the full-height post.
    const thickness = 0.020;
    const z = pivotZ - 0.015;
    const makePull = cupboardPullFactory(whiteTreadMat);

    const door = (name: string, label: string, x0: number, x1: number,
      headAt: (x: number) => number, topLeft: number, topRight: number, hingeRight: boolean) => {
      const jamb = (x: number, bottom: number, top: number): End => ({
        a: [x, z], b: [x, z + thickness], bottom, top,
      });
      const header = (x: number, top: number) => jamb(x, headAt(x), top);
      // The short level heel needs a tapered filler above the straight sloping cut.
      const heelEnd = lx + mid * ((1.01 + boardH - lip) / stepRise - 6);
      if (topLeft < topRight && heelEnd > x0 && heelEnd < x1) {
        board(name + '_heel', header(x0, topLeft), header(heelEnd, topLeft));
        board(name + '_header', header(heelEnd, topLeft), header(x1, topRight));
      } else {
        board(name + '_header', header(x0, topLeft), header(x1, topRight));
      }
      // Leave space for the pull beside the hall wall when fully open.
      const leftEdge = x0 + 0.004;
      const rightEdge = x1 - (hingeRight ? 0.075 : 0.004);
      if (hingeRight) board(name + '_jamb', jamb(rightEdge + 0.004, baseY, headAt(rightEdge + 0.004)), jamb(x1, baseY, headAt(x1)));
      const width = rightEdge - leftEdge;
      const height = headAt(leftEdge) - baseY - 0.014;
      const rightHeight = headAt(rightEdge) - baseY - 0.014;
      const profile = new THREE.Shape();
      profile.moveTo(-width / 2, 0);
      profile.lineTo(width / 2, 0);
      profile.lineTo(width / 2, rightHeight);
      profile.lineTo(-width / 2, height);
      profile.closePath();
      const geometry = new THREE.ExtrudeGeometry(profile, { depth: thickness, bevelEnabled: false });
      const heightLabel = height === rightHeight ? Math.round(height * 1000)
        : `${Math.round(height * 1000)}–${Math.round(rightHeight * 1000)}`;
      const sign = hingeRight ? -1 : 1;
      const pivot = new THREE.Group();
      pivot.position.set(hingeRight ? rightEdge : leftEdge, baseY + 0.010, z);
      stairGroup.add(pivot);
      const leaf = new THREE.Mesh(geometry, whiteTreadMat);
      leaf.name = name;
      leaf.position.x = sign * width / 2;
      leaf.castShadow = leaf.receiveShadow = true;
      pivot.add(leaf);
      registerMesh(leaf, 'window_frame_cream', {
        id: name, label, floor, provenance: 'assumed', source: 'Ontwerp trapkast',
        dimensionsLabel: `${Math.round(width * 1000)} × ${heightLabel} mm`,
      });
      const pull = makePull();
      pull.position.set(sign * (width - 0.055), 1, -0.027);
      pivot.add(pull);
      const trigger = new THREE.Mesh(leaf.geometry, new THREE.MeshBasicMaterial({ visible: false }));
      trigger.userData.isInteractiveTrigger = true;
      trigger.position.copy(pivot.position).add(leaf.position);
      stairGroup.add(trigger);
      registerCupboardDoor?.({
        id: name, label, floor, triggerMeshes: [trigger, leaf, pull],
        pivots: [{ group: pivot, closedAngle: 0, currentAngle: 0, openAngle: THREE.MathUtils.degToRad(hingeRight ? -90 : 84) }],
        isHovered: false, isPinned: false,
      });
    };
    const middleBottom = (x: number) =>
      Math.max(baseY + 1.01, y(6 + (x - lx) / mid) + lip - boardH);
    door('gf_trapkast_links', 'Trapkast links', lx + h, rx - h,
      x => y(6 + (x - lx) / mid) + lip - boardH - 0.020, middleBottom(lx + h), middleBottom(rx - h), false);
    const rightTop = y(12) - treadThickness;
    door('gf_trapkast_rechts', 'Trapkast rechts', rx + h, maxX,
      () => baseY + 2.13, rightTop, rightTop, true);
  }

  registerMesh(topRunStringer, 'window_frame_cream', {
    id: topRunStringer.name,
    label: 'Binnenboom bovenste trapdeel',
    dimensionsLabel: `${(2 * exitStepDepth - h).toFixed(3)} m diep · ${(boardH * 100).toFixed(1)} cm hoog`,
    provenance: 'assumed',
    source: 'Verkooptekening VK-06 (trapvorm), maatvoering trapboom geschat',
    floor,
  });

  // Natural-Lacquered Wooden Wall Handrail ("Muurleuning op leuninghouders", §14.1 & §18)
  //    Stays strictly inside [minX, maxX] and Z <= frontZ so staircase bounds never shift.
  const naturalWoodRailMat = new THREE.MeshStandardMaterial({
    color: '#cda373', // Naturel grondlak vuren/beuken muurleuning (§18)
    roughness: 0.68,
    metalness: 0.0,
    name: 'stair_wall_handrail_natural',
  });
  const bracketMetalMat = new THREE.MeshStandardMaterial({
    color: '#aeb4bc',
    roughness: 0.42,
    metalness: 0.50,
    name: 'stair_handrail_bracket',
  });
  const railR = 0.019; // Ø 3.8 cm round wooden handrail
  const wallStandOff = 0.055; // 5.5 cm from wall face to rail centerline
  const railHeightAboveTread = 0.85;

  const addWallRailSegment = (
    pStart: THREE.Vector3,
    pEnd: THREE.Vector3,
    wallNormal: THREE.Vector3,
    parentGroup: THREE.Group = stairGroup
  ) => {
    const dir = new THREE.Vector3().subVectors(pEnd, pStart);
    const len = dir.length();
    if (len < 0.05) return;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(railR, railR, len, 14),
      naturalWoodRailMat
    );
    cyl.position.copy(pStart).addScaledVector(dir, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    cyl.castShadow = true;
    parentGroup.add(cyl);

    // End caps
    for (const pt of [pStart, pEnd]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(railR, 12, 8), naturalWoodRailMat);
      cap.position.copy(pt);
      parentGroup.add(cap);
    }

    // Wall mounting brackets (leuninghouders) at 20% and 80% along each run
    const bracketFracs = len > 1.4 ? [0.16, 0.50, 0.84] : [0.22, 0.78];
    for (const f of bracketFracs) {
      const bp = new THREE.Vector3().lerpVectors(pStart, pEnd, f);
      const wallPt = bp.clone().addScaledVector(wallNormal, -wallStandOff);
      // Short downward drop under rail + horizontal stem into wall
      const dropPt = bp.clone().add(new THREE.Vector3(0, -0.042, 0));
      const wallDropPt = wallPt.clone().add(new THREE.Vector3(0, -0.042, 0));

      const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.042, 8), bracketMetalMat);
      vert.position.copy(bp).add(new THREE.Vector3(0, -0.021, 0));
      parentGroup.add(vert);

      const horizDir = new THREE.Vector3().subVectors(dropPt, wallDropPt);
      const horiz = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, horizDir.length(), 8),
        bracketMetalMat
      );
      horiz.position.copy(wallDropPt).addScaledVector(horizDir, 0.5);
      horiz.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), horizDir.clone().normalize());
      parentGroup.add(horiz);

      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 20), bracketMetalMat);
      plate.position.copy(wallDropPt).addScaledVector(wallNormal, 0.003);
      plate.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wallNormal);
      parentGroup.add(plate);
    }
  };

  // Leave the rounded ends clear of each other at both changes of direction.
  const cornerRailEnd = (a: XZ, b: XZ, step: number) => {
    const [x, z] = towards(a, b, 0.06);
    return new THREE.Vector3(x, y(step) + railHeightAboveTread, z)
      .addScaledVector(diagonalNormal, wallStandOff);
  };
  addWallRailSegment(
    new THREE.Vector3(minX + wallStandOff, y(1) + railHeightAboveTread, entryZ + 0.04),
    new THREE.Vector3(minX + wallStandOff, y(3) + railHeightAboveTread, cornerA[1] - 0.035),
    new THREE.Vector3(1, 0, 0)
  );
  addWallRailSegment(
    cornerRailEnd(cornerA, cornerB, 3.2),
    cornerRailEnd(cornerB, cornerA, 3.8),
    diagonalNormal
  );
  // On Ground -> 1st floor, stop 10 cm short of maxX (2.94 m) so the rail ends cleanly clear of
  // the open 1st-floor white spindle balustrade wall post ("muurstijl").
  // On 1st -> 2nd floor (Zolder), meet the solid right Overloop wall (sf_int_overloop_right at X = 2.94 m).
  const frontRailEndX = floor === 'ground' ? maxX - 0.100 : maxX - wallStandOff;
  addWallRailSegment(
    new THREE.Vector3(cornerB[0] + 0.035, y(4) + railHeightAboveTread, frontZ - wallStandOff),
    new THREE.Vector3(frontRailEndX, baseY + stepRise * 11.2 + railHeightAboveTread, frontZ - wallStandOff),
    new THREE.Vector3(0, 0, -1)
  );
  // Right wall rail: ONLY on 1st -> 2nd floor (Zolder), where the top turn (Y = 5.83..6.40 m) runs
  // along the solid 12.5 cm right Overloop wall (sf_int_overloop_right, X = 2.940 m) and stops 10 cm
  // before the Zolder Overloop door casing (Z = -5.220 m).
  // Mounted into the Zolder secondary-asset group so it stays hidden on the 1st-floor view and
  // drops in just after the Zolder floor settles.
  if (floor === 'first') {
    const zolderRailGroup = new THREE.Group();
    zolderRailGroup.name = 'sf_stair_wall_handrail_right';
    addWallRailSegment(
      new THREE.Vector3(maxX - wallStandOff, baseY + stepRise * 11.2 + railHeightAboveTread, frontZ - wallStandOff),
      new THREE.Vector3(maxX - wallStandOff, baseY + stepRise * 14.2 + railHeightAboveTread, exitEndZ + 0.04),
      new THREE.Vector3(-1, 0, 0),
      zolderRailGroup
    );
    (upperLandingAssetGroup ?? stairGroup).add(zolderRailGroup);
  }

  targetGroup.add(stairGroup);
  return stairGroup;
}

/**
 * Shared Geometry Builder Helpers for White Dutch Wooden Spindle Stairwell Balustrades
 * ("Traphek / Spijlenhekwerk" per Verkooptekening VK-06, 55.2/55.3 & Technische omschrijving §14.1 / §18).
 */
function createBalustradeGeometryBuilder(baseY: number) {
  const geos: THREE.BufferGeometry[] = [];
  const pushGeo = (raw: THREE.BufferGeometry) => {
    const g = raw.index ? raw.toNonIndexed() : raw;
    g.computeVertexNormals();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    geos.push(g);
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number
  ) => {
    if (w <= 0.0005 || h <= 0.0005 || d <= 0.0005) return;
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(cx, cy, cz);
    pushGeo(g);
  };

  const addNewelPost = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    bottomY: number,
    topY: number,
    withCap = true
  ) => {
    const capH = withCap ? 0.014 : 0;
    const neckH = withCap ? 0.008 : 0;
    const headH = withCap ? 0.024 : 0;

    if (withCap) {
      const shaftTopY = topY - capH - headH - neckH;
      const shaftH = shaftTopY - bottomY;
      addBox(w, shaftH, d, cx, bottomY + shaftH / 2, cz);

      // Subtle recessed decorative neck groove ("siergroef") below post head
      addBox(w - 0.006, neckH, d - 0.006, cx, shaftTopY + neckH / 2, cz);

      // Post head block
      addBox(w, headH, d, cx, shaftTopY + neckH + headH / 2, cz);

      // Chamfered pyramidal Dutch newel cap ("spilkop") flush with w × d shaft
      const capGeo = new THREE.CylinderGeometry(0.32, 0.5, capH, 4);
      capGeo.rotateY(Math.PI / 4);
      capGeo.scale(w * Math.SQRT2, 1, d * Math.SQRT2);
      capGeo.translate(cx, topY - capH / 2, cz);
      pushGeo(capGeo);
    } else {
      const h = topY - bottomY;
      addBox(w, h, d, cx, bottomY + h / 2, cz);
    }
  };

  const postTopY = baseY + 1.000;      // exact 1.00 m balustrade height per §14.1
  const handrailTopY = baseY + 0.975;  // +0.975 m handrail top
  const handrailMainH = 0.036;
  const handrailCapH = 0.008;
  const handrailBotY = handrailTopY - handrailMainH - handrailCapH;
  const bottomRailBotY = baseY + 0.050; // 4.5 cm shadow gap above oak floor
  const bottomRailTopY = baseY + 0.090;
  const bottomRailH = bottomRailTopY - bottomRailBotY;
  const spindleH = handrailBotY - bottomRailTopY;
  const spindleCenterY = (bottomRailTopY + handrailBotY) / 2;
  const spindleSize = 0.022; // matches instantiateWhiteDoubleTurnStaircase3D balusters

  const railW = 0.056;
  const railCapW = 0.044;
  const bottomRailW = 0.044;

  const addHorizontalRun = (
    axis: 'x' | 'z',
    fixedCoord: number,
    startCoord: number,
    endCoord: number,
    spindleCount: number
  ) => {
    const minC = Math.min(startCoord, endCoord);
    const maxC = Math.max(startCoord, endCoord);
    const span = maxC - minC;
    const midC = (minC + maxC) / 2;

    const mainY = handrailBotY + handrailMainH / 2;
    const capY = handrailTopY - handrailCapH / 2;
    const botY = bottomRailBotY + bottomRailH / 2;

    if (axis === 'z') {
      addBox(railW, handrailMainH, span, fixedCoord, mainY, midC);
      addBox(railCapW, handrailCapH, span, fixedCoord, capY, midC);
      addBox(bottomRailW, bottomRailH, span, fixedCoord, botY, midC);
    } else {
      addBox(span, handrailMainH, railW, midC, mainY, fixedCoord);
      addBox(span, handrailCapH, railCapW, midC, capY, fixedCoord);
      addBox(span, bottomRailH, bottomRailW, midC, botY, fixedCoord);
    }

    for (let i = 1; i <= spindleCount; i++) {
      const t = i / (spindleCount + 1);
      const c = THREE.MathUtils.lerp(minC, maxC, t);
      if (axis === 'z') {
        addBox(spindleSize, spindleH, spindleSize, fixedCoord, spindleCenterY, c);
      } else {
        addBox(spindleSize, spindleH, spindleSize, c, spindleCenterY, fixedCoord);
      }
    }
  };

  const buildMerged = (): THREE.BufferGeometry => {
    const mergedGeo = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    return mergedGeo;
  };

  return {
    postTopY,
    handrailTopY,
    addNewelPost,
    addHorizontalRun,
    buildMerged,
  };
}

/**
 * Reusable Prefab: White Dutch Wooden Spindle Stairwell Balustrade ("Traphek / Spijlenhekwerk")
 * for the open sides of the 1st-floor stairwell (Overloop, Y = +2.85 m).
 *
 * Matches Verkooptekening VK-06, Tekening woonwensen 55.2, and Technische omschrijving §14.1 & §18:
 * - White primed wooden spindle balustrade (~1.00 m high, `window_frame_cream`) matching the staircase.
 * - Encloses all three open fall edges around the 1st-floor stairwell cutout (`trapgat`):
 *   1. Right hallway edge along X = 2.940..3.005 m (Z = -3.960..-5.220 m, 1.26 m span) from front 12 cm stair wall to top step exit.
 *   2. Middle rear gap along Z = -4.810 m (X = 1.2955..2.0525 m, 0.76 m clear span) between the staircase's left & right corner newel posts.
 *   3. Exit pocket cheek along X = 2.090 m (Z = -4.8475..-5.220 m) from the right corner newel post to the exit end post.
 */
export function instantiateFirstFloorStairwellBalustrade3D(
  targetGroup: THREE.Group,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn,
  baseY: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ff_stairwell_balustrade_group';

  const { postTopY, addNewelPost, addHorizontalRun, buildMerged } =
    createBalustradeGeometryBuilder(baseY);

  // ---------------------------------------------------------------------------
  // 1. RIGHT HALLWAY BALUSTRADE (X = 2.940..3.005 m, Z = -3.960..-5.220 m)
  //    Flush with stairwell cutout edge (X = 2.940 m), sitting solidly on Overloop oak floor,
  //    clearing bedroom 2 door casing (X = 3.010 m) by 5 mm.
  // ---------------------------------------------------------------------------
  const rightPostW = 0.065;
  const rightCenterX = 2.940 + rightPostW / 2; // 2.9725 m -> spans X = 2.940..3.005 m
  const wallPostDepth = 0.038;

  // Front-right wall post ("muurstijl") flush against 12 cm stair wall (Z = -3.960 m)
  addNewelPost(
    rightCenterX,
    -3.960 - wallPostDepth / 2,
    rightPostW,
    wallPostDepth,
    baseY,
    postTopY,
    true
  );

  // Rear-right end newel post ("eindspil rechts") flush at stairwell exit edge (Z = -5.220 m)
  addNewelPost(
    rightCenterX,
    -5.220 + rightPostW / 2,
    rightPostW,
    rightPostW,
    baseY,
    postTopY,
    true
  );

  // Main 1.157 m clear span with 10 evenly spaced vertical spindles (8.3 cm clear gap < 10 cm)
  addHorizontalRun('z', rightCenterX, -3.960 - wallPostDepth, -5.220 + rightPostW, 10);

  // ---------------------------------------------------------------------------
  // 2. MIDDLE REAR STAIRWELL BALUSTRADE (Z = -4.810 m, X = 1.2955..2.0525 m)
  //    Closes the open drop under the 1st->2nd floor stairs cleanly between the staircase's
  //    existing leftPost (X = 1.258 m) and rightPost (X = 2.090 m).
  // ---------------------------------------------------------------------------
  const stairPostHalf = 0.075 / 2; // 0.0375 m

  // The stair above already supplies the full post from floor level.
  // Bridge only the slab thickness so there are no coincident post faces.
  addNewelPost(2.090, -4.810, 0.075, 0.075,
    baseY - HOUSE_DIMENSIONS.floorSlabThickness.metres, baseY, false);

  addHorizontalRun('x', -4.810, 1.258 + stairPostHalf, 2.090 - stairPostHalf, 7);

  // ---------------------------------------------------------------------------
  // 3. EXIT POCKET CHEEK BALUSTRADE (X = 2.090 m, Z = -4.8475..-5.220 m)
  //    Collinear with rightPost (X = 2.090 m) to rear-middle exit post flush at Z = -5.220 m.
  //    Post base sits on the level end of the inner stringer beside step 14.
  // ---------------------------------------------------------------------------
  const exitPostSize = 0.075; // matches rightPost at (2.090, -4.810)
  const step14TopY = baseY - baseY / 15; // 2.85 - 0.19 = 2.660 m
  addNewelPost(
    2.090,
    -5.220 + exitPostSize / 2,
    exitPostSize,
    exitPostSize,
    step14TopY,
    postTopY,
    true
  );

  // Short 0.2975 m clear span with 3 evenly spaced vertical spindles (5.2 cm clear gap < 10 cm)
  addHorizontalRun('z', 2.090, -4.810 - stairPostHalf, -5.220 + exitPostSize, 3);

  const mesh = new THREE.Mesh(buildMerged(), getMat('window_frame_cream'));
  mesh.name = 'ff_stairwell_balustrade_mesh';
  registerMesh(
    mesh,
    'window_frame_cream',
    {
      id: 'ff_stairwell_balustrade',
      label: 'Traphek / Spijlenbalustrade Overloop (1e Verdieping)',
      dimensionsLabel: '1.26 m rechts · 0.83 m midden · 0.41 m uitloop (H = 1.00 m)',
      provenance: 'verified_drawing',
      source:
        'Verkooptekening VK-06, Tekening woonwensen 55.2 & Technische omschrijving §14.1 / §18 (wit gegrond houten spijlen traphek langs open zijden trapgat, H = 1.00 m)',
      floor: 'first',
      category: 'construction',
    },
    true,
    true
  );

  group.add(mesh);
  targetGroup.add(group);
  return group;
}

/**
 * Reusable Prefab: White Dutch Wooden Spindle Stairwell Balustrade ("Traphek / Spijlenhekwerk")
 * for the open sides of the 2nd-floor stairwell (Zolder Overloop, Y = +5.70 m).
 *
 * Matches Verkooptekening VK-06, Tekening woonwensen 55.3, and Technische omschrijving §14.1 & §18:
 * - Right side of the Zolder stairwell is enclosed by the 12.5 cm Overloop wall (`sf_int_overloop_right`).
 * - Encloses both open fall edges on the Zolder Overloop:
 *   1. Rear stairwell span from left 1.00 m knieschot (X = 0.837 m) across to corner post (X = 2.090 m),
 *      flush on the Overloop oak floor (Z = -4.810..-4.870 m) and clear below the sloped roof underside.
 *   2. Exit pocket cheek along X = 2.090 m from the corner post to the top-step exit edge (Z = -5.160 m).
 */
export function instantiateSecondFloorStairwellBalustrade3D(
  targetGroup: THREE.Group,
  getMat: (id: MaterialId) => THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn,
  baseY: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'sf_stairwell_balustrade_group';

  const { postTopY, addNewelPost, addHorizontalRun, buildMerged } =
    createBalustradeGeometryBuilder(baseY);

  const stairPostSize = 0.075;
  const stairPostHalf = stairPostSize / 2; // 0.0375 m
  const rearCenterZ = -4.838; // front face of 5.6 cm handrail sits flush at stairwell edge Z = -4.810 m

  // ---------------------------------------------------------------------------
  // 1. REAR STAIRWELL BALUSTRADE (Z = -4.838 m, X = 0.837..2.090 m)
  //    Left wall cleat sits flush against left knieschot (X = 0.837 m, top +0.990 m clear under roof +1.001 m)
  //    and 100% on top of the Overloop oak floor (Z = -4.870..-4.810 m).
  // ---------------------------------------------------------------------------
  const wallCleatW = 0.038;
  const wallCleatD = 0.060;
  addNewelPost(
    0.837 + wallCleatW / 2,
    -4.810 - wallCleatD / 2,
    wallCleatW,
    wallCleatD,
    baseY,
    baseY + 0.990, // +6.690 m: aligns with 1.00 m knieschot & clears sloped roof underside (+6.701 m)
    false
  );

  // Above the slab widen the post towards the landing to receive the
  // offset rear handrail. Both rails terminate at its faces.
  const rearPostZ = rearCenterZ - stairPostHalf;
  const frontPostZ = -4.810 + stairPostHalf;
  addNewelPost(2.090, -4.810, stairPostSize, stairPostSize,
    baseY - HOUSE_DIMENSIONS.floorSlabThickness.metres, baseY, false);
  addNewelPost(2.090, (frontPostZ + rearPostZ) / 2, stairPostSize, frontPostZ - rearPostZ,
    baseY, postTopY, true);
  addHorizontalRun('x', rearCenterZ, 0.837 + wallCleatW, 2.090 - stairPostHalf, 12);

  // ---------------------------------------------------------------------------
  // 2. EXIT POCKET CHEEK BALUSTRADE (X = 2.090 m, Z = -4.838..-5.160 m)
  //    Collinear with rightPost (X = 2.090 m) to exit post flush at Zolder stairwell rear edge (Z = -5.160 m).
  //    Post base rests on the inner stringer beside step 14 (Y = 5.510 m).
  // ---------------------------------------------------------------------------
  const step14TopY = baseY - 2.85 / 15; // 5.70 - 0.19 = 5.510 m
  addNewelPost(
    2.090,
    -5.160 + stairPostHalf,
    stairPostSize,
    stairPostSize,
    step14TopY,
    postTopY,
    true
  );

  addHorizontalRun('z', 2.090, rearPostZ, -5.160 + stairPostSize, 2);

  const mesh = new THREE.Mesh(buildMerged(), getMat('window_frame_cream'));
  mesh.name = 'sf_stairwell_balustrade_mesh';
  registerMesh(
    mesh,
    'window_frame_cream',
    {
      id: 'sf_stairwell_balustrade',
      label: 'Traphek / Spijlenbalustrade Overloop (2e Verdieping / Zolder)',
      dimensionsLabel: '1.37 m achterzijde · 0.35 m uitloop (H = 1.00 m)',
      provenance: 'verified_drawing',
      source:
        'Verkooptekening VK-06, Tekening woonwensen 55.3 & Technische omschrijving §14.1 / §18 (wit gegrond houten spijlen traphek langs open zijden trapgat zolder, H = 1.00 m)',
      floor: 'second',
      category: 'construction',
    },
    true,
    true
  );

  group.add(mesh);
  targetGroup.add(group);
  return group;
}


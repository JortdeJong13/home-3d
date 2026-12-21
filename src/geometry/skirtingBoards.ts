import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ASSET_PREFABS, PLACED_ASSETS } from '../assets/assetRegistry';
import { HOUSE_DIMENSIONS, type WallSpec } from '../model/houseData';
import { OPENING_PREFABS } from './componentCatalog';
import type { RegisterMeshFn } from './houseBuilder';

type Point = [x: number, z: number];
type Span = [start: number, end: number];
type Storey = 'ground' | 'first' | 'second';
type Path = { points: Point[]; closed?: boolean };

const HEIGHT = 0.035;
const DEPTH = 0.009;
const FLOOR_FINISH_TOP = 0.005;
const TOLERANCE = 0.0001;
const MATERIAL = 'interior_skirting_white';

// Trace the finished wall faces with the room on the left of each run.
// Open ends stop at the kitchen niche, meter cupboard or stair trim.
const paths: Record<Storey, Path[]> = {
  ground: [
    { // Living room, dining room and kitchen
      points: [
        [0.501, -8.044], [0.408, -8.044], [0.408, -12.452], [5.562, -12.452],
        [5.562, -10.24], [5.57, -10.24], [5.57, -0.408], [0.408, -0.408],
        [0.408, -3.84], [3.01, -3.84], [3.01, -8.044], [2.909, -8.044],
      ],
    },
    { points: [[0.408, -5.15], [0.408, -6.55], [0.56, -6.55]] },
    { points: [[1.37, -6.55], [1.37, -6.38], [2.94, -6.38], [2.94, -4.825]] },
  ],
  first: [
    { // Bedroom
      points: [[0.408, -0.408], [0.408, -3.84], [5.57, -3.84], [5.57, -0.408]],
      closed: true,
    },
    { // Landing, clear of the stair opening and stringers
      points: [[0.408, -5.15], [0.408, -6.23], [4, -6.23], [4, -3.91], [3.005, -3.91]],
    },
    { points: [[4.07, -3.91], [4.07, -6.23], [5.57, -6.23], [5.57, -3.91]], closed: true },
    { points: [[2.48, -6.30], [2.48, -10.052], [5.57, -10.052], [5.57, -6.30]], closed: true },
  ],
  second: [
    { // Attic, on the room side of the knee walls
      points: [
        [0.837, -0.408], [0.837, -3.86], [3.065, -3.86], [3.065, -6.36],
        [0.837, -6.36], [0.837, -10.052], [4.78, -10.052], [4.78, -8.485],
        [5.57, -8.485], [5.57, -1.975], [4.78, -1.975], [4.78, -0.408],
      ],
      closed: true,
    },
    { points: [[0.837, -4.81], [0.837, -6.235], [2.94, -6.235], [2.94, -5.16]] },
  ],
};

const fittedPrefabs = new Set(['wardrobe_pax_hasvik_200', 'floor_heating_manifold_cover', 'attic_laundry']);

export function buildSkirtingBoards(
  floor: Storey,
  walls: WallSpec[],
  targetGroup: THREE.Group,
  material: THREE.MeshStandardMaterial,
  registerMesh: RegisterMeshFn,
) {
  const floorWalls = walls.filter(wall => wall.floor === floor && !wall.isNeighbour);
  const floorY = {
    ground: 0,
    first: HOUSE_DIMENSIONS.firstFloorElevation.metres,
    second: HOUSE_DIMENSIONS.secondFloorElevation.metres,
  }[floor] + FLOOR_FINISH_TOP;

  const fittings = PLACED_ASSETS
    .filter(asset => asset.floor === floor && fittedPrefabs.has(asset.prefabId) &&
      (asset.elevationOffsetY ?? 0) < HEIGHT + FLOOR_FINISH_TOP)
    .map(asset => {
      const { width, depth } = ASSET_PREFABS[asset.prefabId].defaultDimensions;
      const w = (asset.dimensionsOverride?.width ?? width).metres;
      const d = (asset.dimensionsOverride?.depth ?? depth).metres;
      const angle = THREE.MathUtils.degToRad(asset.rotationDeg ?? 0);
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      return { center: asset.positionXZ, halfSize: [(cos * w + sin * d) / 2, (sin * w + cos * d) / 2] };
    });

  const boards: THREE.BufferGeometry[] = [];
  for (const { points, closed } of paths[floor]) {
    const vertices = points.map(([x, z]) => new THREE.Vector2(x, z));
    const segments = vertices.slice(0, closed ? vertices.length : -1).map((start, index) => {
      const end = vertices[(index + 1) % vertices.length];
      const delta = end.clone().sub(start);
      const length = delta.length();
      const along = delta.divideScalar(length);
      const inward = new THREE.Vector2(-along.y, along.x);
      return { start, length, along, inward };
    });

    segments.forEach(({ start, length, along, inward }, index) => {
      const axis = along.x === 0 ? 1 : 0;
      const cross = 1 - axis;
      const wallEdge = start.getComponent(cross);
      const project = (coordinate: number) => (coordinate - start.getComponent(axis)) * along.getComponent(axis);
      const gaps: Span[] = [];

      for (const wall of floorWalls) {
        const wallSpan = wall.end[axis] - wall.start[axis];
        if (wallSpan === 0 || wall.start[cross] !== wall.end[cross]) continue;
        // The interior plaster lining of an exterior wall sits 8 mm into the room.
        const faceOffset = wall.thickness / 2 + (wall.isExterior ? 0.008 : 0);
        const face = wall.start[cross] + inward.getComponent(cross) * faceOffset;
        if (Math.abs(wallEdge - face) > TOLERANCE) continue;

        for (const opening of wall.openings ?? []) {
          const prefab = OPENING_PREFABS[opening.prefabId];
          if ((opening.sillHeightOverride ?? prefab.sillHeight) > FLOOR_FINISH_TOP + HEIGHT) continue;
          const center = wall.start[axis] + Math.sign(wallSpan) * opening.offsetAlongWall;
          const halfWidth = (opening.widthOverride ?? prefab.width) / 2;
          gaps.push([project(center) - halfWidth, project(center) + halfWidth]);
        }
      }

      for (const { center, halfSize } of fittings) {
        const distance = (center[cross] - wallEdge) * inward.getComponent(cross);
        if (distance + halfSize[cross] < 0 || distance - halfSize[cross] >= DEPTH) continue;
        gaps.push([project(center[axis]) - halfSize[axis], project(center[axis]) + halfSize[axis]]);
      }

      const previous = segments[index - 1] ?? (closed ? segments.at(-1) : undefined);
      const next = segments[index + 1] ?? (closed ? segments[0] : undefined);
      const addBoard = (from: number, to: number) => {
        // Square cuts at openings and mitres where two runs meet.
        const a = start.clone().addScaledVector(along, from);
        const b = start.clone().addScaledVector(along, to);
        const innerA = a.clone().addScaledVector(inward, DEPTH);
        const innerB = b.clone().addScaledVector(inward, DEPTH);
        if (from === 0 && previous && previous.along.dot(along) === 0) innerA.addScaledVector(previous.inward, DEPTH);
        if (to === length && next && next.along.dot(along) === 0) innerB.addScaledVector(next.inward, DEPTH);
        if (innerB.clone().sub(innerA).dot(along) <= TOLERANCE) return;

        const shape = new THREE.Shape([a, b, innerB, innerA].map(p => new THREE.Vector2(p.x, -p.y)));
        const board = new THREE.ExtrudeGeometry(shape, { depth: HEIGHT, bevelEnabled: false });
        board.rotateX(-Math.PI / 2);
        boards.push(board);
      };

      let startOfBoard = 0;
      for (const [gapStart, gapEnd] of gaps.sort(([a], [b]) => a - b)) {
        if (gapEnd <= startOfBoard || gapStart >= length) continue;
        if (gapStart - startOfBoard >= DEPTH) addBoard(startOfBoard, gapStart);
        startOfBoard = Math.min(length, gapEnd);
      }
      if (startOfBoard === 0 || length - startOfBoard >= DEPTH) {
        addBoard(startOfBoard, length);
      }
    });
  }

  const geometry = mergeGeometries(boards, false);
  boards.forEach(board => board.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = floorY;
  targetGroup.add(registerMesh(mesh, MATERIAL, {
    id: `${floor}_skirting_boards`,
    label: 'Gladde witte muurplinten',
    dimensionsLabel: `${HEIGHT * 1000} × ${DEPTH * 1000} mm (hoogte × dikte)`,
    provenance: 'assumed',
    source: 'Afwerkingskeuze: rechte, matwitte plinten',
    floor,
  }, false, true));
}

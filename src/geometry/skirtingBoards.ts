import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ASSET_PREFABS, PLACED_ASSETS } from '../assets/assetRegistry';
import { GROUND_TILE_RELIEF_M } from '../model/floorTileTexture';
import { FLOOR_FINISH_TOP, GROUND_TILE_TOP, HOUSE_DIMENSIONS, type WallSpec } from '../model/houseData';
import {
  EXTERIOR_PLASTER_INSET,
  OPENING_PREFABS,
  OPENING_REVEAL_EDGE_INSET,
  getExteriorOpeningFrame,
} from './componentCatalog';
import { bindSurface } from '../viewer/lightingSurfaces';
import type { RegisterMeshFn } from './houseBuilder';

type Point = [x: number, z: number];
type Gap = { start: number; end: number; revealDepth?: number };
type Storey = 'ground' | 'first' | 'second';
type Path = { points: Point[]; closed?: boolean };

const HEIGHT = 0.035;
const TOLERANCE = 0.0001;
const MATERIAL = 'interior_skirting_white';

// Trace the finished wall faces with the room on the left of each run.
// Open ends stop at the kitchen niche, meter cupboard or stair trim.
const paths: Record<Storey, Path[]> = {
  ground: [
    { // Living room, dining room and kitchen
      points: [
        [0.501, -8.044], [0.408, -8.044], [0.408, -12.452], [5.57, -12.452],
        [5.57, -0.408], [0.408, -0.408],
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
  const depth = floor === 'ground' ? 0.009 : 0.012;
  const floorWalls = walls.filter(wall => wall.floor === floor && !wall.isNeighbour);
  // Keep the top straight and extend the foot down to the deepest tile valleys.
  const finishTop = floor === 'ground' ? GROUND_TILE_TOP : FLOOR_FINISH_TOP;
  const relief = floor === 'ground' ? GROUND_TILE_RELIEF_M : 0;
  const floorY = {
    ground: 0,
    first: HOUSE_DIMENSIONS.firstFloorElevation.metres,
    second: HOUSE_DIMENSIONS.secondFloorElevation.metres,
  }[floor] + finishTop;

  const fittings = PLACED_ASSETS
    .filter(asset => asset.floor === floor && fittedPrefabs.has(asset.prefabId) &&
      (asset.elevationOffsetY ?? 0) < HEIGHT + finishTop)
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
  const addBoardGeometry = (points: THREE.Vector2[]) => {
    const shape = new THREE.Shape(points.map(p => new THREE.Vector2(p.x, -p.y)));
    const board = new THREE.ExtrudeGeometry(shape, { depth: HEIGHT + relief, bevelEnabled: false });
    board.rotateX(-Math.PI / 2);
    // Contact shade across the narrow top ledge. The first two points
    // follow the wall, including on mitred returns. Keep the face white.
    const { position, normal } = board.attributes;
    const color = new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3);
    const [a, b] = points;
    const along = b.clone().sub(a).normalize();
    for (let i = 0; i < position.count; i++) {
      if (normal.getY(i) < .99) continue;
      const distance = Math.abs((position.getZ(i) - a.y) * along.x - (position.getX(i) - a.x) * along.y);
      const shade = THREE.MathUtils.lerp(.58, 1, Math.min(1, distance / depth));
      color.setXYZ(i, shade, shade, shade);
    }
    board.setAttribute('color', color);
    boards.push(board);
  };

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
      const gaps: Gap[] = [];

      for (const wall of floorWalls) {
        const wallSpan = wall.end[axis] - wall.start[axis];
        if (wallSpan === 0 || wall.start[cross] !== wall.end[cross]) continue;
        const faceOffset = wall.thickness / 2 + (wall.isExterior ? EXTERIOR_PLASTER_INSET : 0);
        const face = wall.start[cross] + inward.getComponent(cross) * faceOffset;
        if (Math.abs(wallEdge - face) > TOLERANCE) continue;

        for (const opening of wall.openings ?? []) {
          const prefab = OPENING_PREFABS[opening.prefabId];
          if ((opening.sillHeightOverride ?? prefab.sillHeight) > finishTop + HEIGHT) continue;
          const center = wall.start[axis] + Math.sign(wallSpan) * opening.offsetAlongWall;
          const withReturns = wall.isExterior && (
            opening.prefabId === 'window_french_balcony_1st' || opening.prefabId === 'door_garden_double_b13'
          );
          const halfWidth = (opening.widthOverride ?? prefab.width) / 2 -
            (withReturns ? OPENING_REVEAL_EDGE_INSET : 0);
          const gap: Gap = { start: project(center) - halfWidth, end: project(center) + halfWidth };
          if (withReturns) {
            const { frameDepth, frameCenterZ } = getExteriorOpeningFrame(wall.thickness);
            gap.revealDepth = faceOffset + frameCenterZ - frameDepth / 2;
          }
          gaps.push(gap);
        }
      }

      for (const { center, halfSize } of fittings) {
        const distance = (center[cross] - wallEdge) * inward.getComponent(cross);
        if (distance + halfSize[cross] < 0 || distance - halfSize[cross] >= depth) continue;
        const alongCenter = project(center[axis]);
        gaps.push({ start: alongCenter - halfSize[axis], end: alongCenter + halfSize[axis] });
      }

      const previous = segments[index - 1] ?? (closed ? segments.at(-1) : undefined);
      const next = segments[index + 1] ?? (closed ? segments[0] : undefined);
      const addBoard = (from: number, to: number, startReveal = 0, endReveal = 0) => {
        const a = start.clone().addScaledVector(along, from);
        const b = start.clone().addScaledVector(along, to);
        const innerA = a.clone().addScaledVector(inward, depth);
        const innerB = b.clone().addScaledVector(inward, depth);
        if (from === 0 && previous && previous.along.dot(along) === 0) innerA.addScaledVector(previous.inward, depth);
        if (to === length && next && next.along.dot(along) === 0) innerB.addScaledVector(next.inward, depth);
        if (innerB.clone().sub(innerA).dot(along) <= TOLERANCE) return;

        // Mitre around the reveal corner and end square against the frame.
        if (startReveal > 0) {
          innerA.addScaledVector(along, -depth);
          const frame = a.clone().addScaledVector(inward, -startReveal);
          addBoardGeometry([frame, a, innerA, frame.clone().addScaledVector(along, -depth)]);
        }
        if (endReveal > 0) {
          innerB.addScaledVector(along, depth);
          const frame = b.clone().addScaledVector(inward, -endReveal);
          addBoardGeometry([b, frame, frame.clone().addScaledVector(along, depth), innerB]);
        }
        addBoardGeometry([a, b, innerB, innerA]);
      };

      let startOfBoard = 0;
      let startReveal: number | undefined;
      for (const { start: gapStart, end: gapEnd, revealDepth } of gaps.sort((a, b) => a.start - b.start)) {
        if (gapEnd <= startOfBoard || gapStart >= length) continue;
        if (gapStart - startOfBoard >= depth) addBoard(startOfBoard, gapStart, startReveal, revealDepth);
        startOfBoard = Math.min(length, gapEnd);
        startReveal = revealDepth;
      }
      if (startOfBoard === 0 || length - startOfBoard >= depth) {
        addBoard(startOfBoard, length, startReveal);
      }
    });
  }

  const geometry = mergeGeometries(boards, false);
  boards.forEach(board => board.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = floorY - relief;
  bindSurface(mesh);
  targetGroup.add(registerMesh(mesh, MATERIAL, {
    id: `${floor}_skirting_boards`,
    label: 'Gladde witte muurplinten',
    dimensionsLabel: `${HEIGHT * 1000} × ${depth * 1000} mm (hoogte × dikte)`,
    provenance: 'assumed',
    source: 'Afwerkingskeuze: rechte, matwitte plinten',
    floor,
  }, false, true));
}

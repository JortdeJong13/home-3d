import * as THREE from 'three';
import type { FloorLayerId } from '../model/houseData';
import type { HouseSceneGroups } from '../geometry/houseBuilder';

export interface FloorStop {
  id: FloorLayerId;
  index: number;
  progress: number; // 0.00, 0.25, 0.50, 0.75, 1.00
}

const layers: FloorLayerId[] = ['plot', 'ground', 'first', 'second', 'roof'];
export const FLOOR_STOPS: FloorStop[] = layers.map((id, index) => ({
  id, index, progress: index / (layers.length - 1),
}));

const DROP_HEIGHT_METRES = 24.0;
const STAGGER_DROP_HEIGHT_METRES = 6.5;

function computeFloorVerticalOffset(
  globalProgress: number,
  segmentStart: number,
  segmentEnd: number
): { offsetY: number; visible: boolean; localT: number } {
  if (globalProgress <= segmentStart + 0.0005) {
    return { offsetY: DROP_HEIGHT_METRES, visible: false, localT: 0 };
  }
  if (globalProgress >= segmentEnd - 0.0005) {
    return { offsetY: 0.0, visible: true, localT: 1 };
  }
  const rawT = (globalProgress - segmentStart) / (segmentEnd - segmentStart);
  const clampedT = Math.max(0, Math.min(1, rawT));

  // Main floor & walls settle over [0.0 -> 0.82] of the floor's scroll segment
  const constrT = Math.min(1, clampedT / 0.82);
  const easedConstrT = 1 - Math.pow(1 - constrT, 2.6);
  const offsetY = (1 - easedConstrT) * DROP_HEIGHT_METRES;

  return {
    offsetY,
    visible: true,
    localT: clampedT,
  };
}

/**
 * Apply the scroll progress (0.0 to 1.0) deterministically to the 4 building layers
 * and their staggered secondary/furniture assets (Oprit tiles, Tuinpoort, WP/WTW, and placed furniture).
 * - Plot and surrounding environment (plotGroup) NEVER move (always at Y = 0.000 m).
 * - Floors move strictly along the vertical Y axis without scaling or distorting geometry.
 * - Staggered assets drop in a randomized cascade as their floor descends.
 */
export function applyScrollProgressToScene(groups: HouseSceneGroups, progress: number): FloorStop {
  const p = Math.max(0, Math.min(1, progress));

  // Plot group is stationary at all times
  groups.plotGroup.position.set(0, 0, 0);

  const floorLocalT: Record<FloorLayerId, number> = { plot: 1, ground: 0, first: 0, second: 0, roof: 0 };
  for (const stop of FLOOR_STOPS) {
    if (stop.id === 'plot') continue;
    const group = groups[`${stop.id}Group`];
    const state = computeFloorVerticalOffset(p, FLOOR_STOPS[stop.index - 1].progress, stop.progress);
    group.position.set(0, state.offsetY, 0);
    group.visible = state.visible;
    floorLocalT[stop.id] = state.localT;
  }

  groups.lighting.lift.set(groups.groundGroup.position.y, groups.firstGroup.position.y, groups.secondGroup.position.y);
  // The actual slabs and roof cast sunlight shadows. Diffuse sky returns
  // smoothly as each ceiling rises, independent of the camera or zoom.
  const exposed = (floor: THREE.Group, above: THREE.Group) => floor.visible
    ? THREE.MathUtils.smoothstep(above.position.y - floor.position.y, 0, 2.6) : 0;
  groups.lighting.openSky.set(
    exposed(groups.groundGroup, groups.firstGroup),
    exposed(groups.firstGroup, groups.secondGroup),
    exposed(groups.secondGroup, groups.roofGroup),
  );
  const dirtyInstancedMeshes = new Set<THREE.InstancedMesh>();

  for (const item of groups.staggeredAssets) {
    if (item.floor === 'plot') {
      item.object.position.y = item.baseY;
      item.object.visible = true;
    } else {
      const localT = floorLocalT[item.floor];
      // Each item follows closely behind the floor (starting between 8% and 26% of the floor's segment)
      const itemStart = 0.08 + item.staggerRatio * 0.18;
      const itemDuration = 0.74;

      if (localT <= itemStart + 0.001) {
        item.object.visible = false;
        item.object.position.y = item.baseY + STAGGER_DROP_HEIGHT_METRES;
      } else if (localT >= itemStart + itemDuration - 0.001) {
        item.object.visible = true;
        item.object.position.y = item.baseY;
      } else {
        const itemT = (localT - itemStart) / itemDuration;
        const easedItemT = 1 - Math.pow(1 - itemT, 2.5);
        item.object.visible = true;
        item.object.position.y = item.baseY + (1 - easedItemT) * STAGGER_DROP_HEIGHT_METRES;
      }
    }

    if (item.instancedMesh !== undefined && item.instanceIndex !== undefined) {
      item.object.scale.setScalar(item.object.visible ? 1 : 0);
      item.object.updateMatrix();
      item.instancedMesh.setMatrixAt(item.instanceIndex, item.object.matrix);
      dirtyInstancedMeshes.add(item.instancedMesh);
    }
  }

  for (const mesh of dirtyInstancedMeshes) {
    mesh.instanceMatrix.needsUpdate = true;
  }

  groups.lighting.moving.update();
  return nearestStop(p);
}

function nearestStop(p: number): FloorStop {
  let closestStop = FLOOR_STOPS[0];
  let minDiff = Infinity;
  for (const stop of FLOOR_STOPS) {
    const diff = Math.abs(p - stop.progress);
    if (diff < minDiff) {
      minDiff = diff;
      closestStop = stop;
    }
  }
  return closestStop;
}

/**
 * Maximum scroll-progress distance from a floor stop (0.00, 0.25, 0.50, 0.75, 1.00)
 * within which a resting scroll position gently snaps onto that stop.
 * 0.0875 = 35% of one floor interval (e.g. 0.65..1.35 around floor 1).
 */
export const MAGNETIC_SNAP_RADIUS = 0.0875;

/**
 * Returns the nearest FloorStop if `progress` is within `radius` of it and not already
 * settled on it (within `settledEpsilon`), otherwise `null`.
 */
export function findMagneticSnapStop(
  progress: number,
  radius = MAGNETIC_SNAP_RADIUS,
  settledEpsilon = 0.0004
): FloorStop | null {
  const p = Math.max(0, Math.min(1, progress));
  const closestStop = nearestStop(p);
  const minDiff = Math.abs(p - closestStop.progress);
  if (minDiff <= settledEpsilon || minDiff > radius) {
    return null;
  }

  return closestStop;
}

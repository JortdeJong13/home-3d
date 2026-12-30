import { WalkRoute } from './walkRoute';
import type { InteractiveDoor } from './interactiveDoors';
import * as THREE from 'three';
import { getZolderRoofUndersideY, type HouseSceneGroups } from '../geometry/houseBuilder';
import { FLOOR_FINISH_TOP, HOUSE_DIMENSIONS } from '../model/houseData';

export interface StairArrival {
  index: number;
  x: number;
  z: number;
  yaw: number;
}

export const starts = [
  { x: 3.92, z: -2.95, yaw: .09, elevation: 0 },
  { x: 3.46, z: -5.58, yaw: Math.PI, elevation: HOUSE_DIMENSIONS.firstFloorElevation.metres },
  { x: 3.63, z: -5.65, yaw: .16, elevation: HOUSE_DIMENSIONS.secondFloorElevation.metres },
];

const radius = .15;
type Section = { box: THREE.Box3; edges: Barrier[] };
type Barrier = { x: number; z: number; dx: number; dz: number; lengthSq: number };

function distanceSq(p: THREE.Vector3, b: Barrier, normal?: THREE.Vector3) {
  const x = p.x - b.x, z = p.z - b.z;
  const t = b.lengthSq ? THREE.MathUtils.clamp((x * b.dx + z * b.dz) / b.lengthSq, 0, 1) : 0;
  normal?.set(x - b.dx * t, 0, z - b.dz * t);
  return (x - b.dx * t) ** 2 + (z - b.dz * t) ** 2;
}

// Horizontal cross sections preserve doorways, rotated leaves and gaps in mobile batches.
function slice(mesh: THREE.Mesh, heights: Float64Array, y: number, out: Barrier[]) {
  const { index, attributes: { position } } = mesh.geometry;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const read = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
  const cut = (v: THREE.Vector3, w: THREE.Vector3) => v.lerp(w, (y - v.y) / (w.y - v.y));
  for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
    const ia = index ? index.getX(i) : i;
    const ib = index ? index.getX(i + 1) : i + 1;
    const ic = index ? index.getX(i + 2) : i + 2;
    const below = heights[ia] < y;
    if (below === (heights[ib] < y) && below === (heights[ic] < y)) continue;
    read(a, ia); read(b, ib); read(c, ic);
    if ((a.y < y) === (b.y < y)) {
      cut(a, c); cut(b, c);
    } else if ((a.y < y) === (c.y < y)) {
      cut(a, b); cut(c, b); b.copy(c);
    } else {
      cut(b, a); cut(c, a); a.copy(c);
    }
    const dx = b.x - a.x, dz = b.z - a.z;
    out.push({ x: a.x, z: a.z, dx, dz, lengthSq: dx * dx + dz * dz });
  }
}

export class WalkSpace {
  readonly surfaces: THREE.Mesh[] = [];
  readonly floorY: number;
  private floors: THREE.Mesh[] = [];
  // Bucket the existing sections in half-metre cells so a grid probe only
  // inspects the few meshes close enough to obstruct it.
  private fixed = new Map<number, Section[]>();
  private moving = new Map<number, Section[]>();

  private bucket(section: Section, cells: Map<number, Section[]>) {
    const { min, max } = section.box;
    for (let x = Math.floor((min.x - radius) * 2); x <= (max.x + radius) * 2; x++) {
      for (let z = Math.floor((min.z - radius) * 2); z <= (max.z + radius) * 2; z++) {
        const key = x + z * 65536;
        const cell = cells.get(key);
        if (cell) cell.push(section);
        else cells.set(key, [section]);
      }
    }
  }

  readonly passages: { door: InteractiveDoor; bounds: THREE.Box3; hold: number }[] = [];
  readonly routes = new WalkRoute((a, b) => this.reachable(a, b));
  private dynamic = new Map<THREE.Mesh, { matrix: THREE.Matrix4; section?: Section }>();
  private down = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, .12);

  constructor(house: HouseSceneGroups, private index: number) {
    this.floorY = starts[index - 1].elevation + FLOOR_FINISH_TOP;
    const group = [house.groundGroup, house.firstGroup, house.secondGroup][index - 1];
    const moving = new Map<THREE.Object3D, InteractiveDoor>();
    for (const door of house.doorManager.getDoors()) {
      for (const part of [...door.pivots, ...door.slides ?? []]) part.group.traverse(o => moving.set(o, door));
    }
    const passages = house.doorManager.getDoors().filter(d =>
      d.floor === ['ground', 'first', 'second'][index - 1] &&
      (/^(gf|ff|sf)_door_/.test(d.id) || d.id === 'garden_gate'));
    const visit = (mesh: THREE.Object3D) => {
      if (!(mesh instanceof THREE.Mesh) || (mesh instanceof THREE.InstancedMesh && mesh.userData.id !== 'driveway_pavers') ||
        !mesh.material.visible || mesh.material.opacity === 0) return;
      this.surfaces.push(mesh);
      const id = mesh.userData.id ?? '';
      // The lawn spans the owned plot, including the gaps under paving and exterior sills.
      if (index === 1 ? id === 'garden_trapezoidal_lawn' : id.startsWith('room_') || id.includes('_threshold_')) {
        this.floors.push(mesh);
      }
      if (mesh instanceof THREE.InstancedMesh) return;
      // Passage leaves remain pickable, but never block walking or route planning.
      const door = moving.get(mesh);
      if (door && passages.includes(door)) return;
      const section = this.collect(mesh);
      if (door) this.dynamic.set(mesh, { matrix: mesh.matrixWorld.clone(), section });
      else if (section) this.bucket(section, this.fixed);
    };
    for (const layer of index === 1 ? [group, house.plotGroup] : [group]) {
      layer.updateWorldMatrix(true, true);
      layer.traverseVisible(visit);
    }
    // Look down the stairwell too. Include rails and risers for occlusion only.
    const below = house.staggeredAssets.find(a => a.floor === ['ground', 'first'][index - 2] && a.object.userData.stairExit);
    if (below) {
      below.object.updateWorldMatrix(true, true);
      below.object.traverseVisible(mesh => {
        if (mesh instanceof THREE.Mesh && mesh.material.visible && mesh.material.opacity > 0) this.surfaces.push(mesh);
      });
    }
    this.indexMoving();
    this.passages = passages.map(door => ({ door, bounds: new THREE.Box3().setFromObject(door.triggerMeshes[0]), hold: 0 }));
  }

  // Keep the doorway clear while crossing. Expire the automatic hold even if
  // the visitor stops walking or cancels the route just beyond the threshold.
  updatePassages(pos: THREE.Vector3, ahead: readonly THREE.Vector3[], dt: number, lookAhead = 1.75) {
    if (!ahead.length && !this.passages.some(p => p.door.isPassing)) return;
    const ray = new THREE.Ray();
    const hit = new THREE.Vector3();
    for (const passage of this.passages) {
      const { door, bounds } = passage;
      if (!ahead.length && !door.isPassing) continue;
      let needed = bounds.distanceToPoint(pos) <= radius;
      let start = pos;
      let left = lookAhead;
      for (const end of ahead) {
        if (needed || left <= 0) break;
        ray.origin.copy(start);
        const length = ray.direction.subVectors(end, start).length();
        ray.direction.normalize();
        needed = !!ray.intersectBox(bounds, hit) && start.distanceTo(hit) <= Math.min(length, left);
        left -= length;
        start = end;
      }
      passage.hold = needed ? .35 : Math.max(0, passage.hold - dt);
      door.isPassing = passage.hold > 0;
    }
  }

  stairArrival(hit: THREE.Intersection): StairArrival | undefined {
    if (!hit.object.userData.isStairTread || !hit.face ||
        hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y < .99) return;
    const up = hit.point.y > this.floorY;
    const index = this.index + (up ? 1 : -1);
    const landing = hit.object.parent?.userData[up ? 'stairExit' : 'stairEntry'];
    if (!landing || index < 1 || index > starts.length) return;
    // Face along the hall, towards the attic door on the top floor.
    return { index, x: landing.x, z: landing.z, yaw: up && index === 2 ? Math.PI / 2 : -Math.PI / 2 };
  }

  private heights = new Float64Array(0);

  private collect(mesh: THREE.Mesh): Section | undefined {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    if (box.max.y < this.floorY + .15 || box.min.y > this.floorY + 1.8) return;
    // Reuse world heights across all slices. Transform a whole triangle
    // only when it actually intersects a walking cross section.
    const pos = geo.attributes.position;
    if (this.heights.length < pos.count) this.heights = new Float64Array(pos.count);
    const m = mesh.matrixWorld.elements;
    for (let i = 0; i < pos.count; i++) {
      this.heights[i] = m[1] * pos.getX(i) + m[5] * pos.getY(i) + m[9] * pos.getZ(i) + m[13];
    }
    // Include thin tabletops and seats even when between the main slices.
    const edges: Barrier[] = [];
    for (const h of [.31, .73, 1.05, 1.69]) {
      const y = this.floorY + h;
      if (box.min.y < y && box.max.y > y) slice(mesh, this.heights, y, edges);
    }
    if (!edges.length) slice(mesh, this.heights, (box.min.y + box.max.y) / 2, edges);
    return { box, edges };
  }

  private indexMoving() {
    this.routes.invalidate();
    this.moving.clear();
    for (const { section } of this.dynamic.values()) {
      if (!section) continue;
      this.bucket(section, this.moving);
    }
  }

  refresh() {
    let changed = false;
    for (const [mesh, part] of this.dynamic) {
      mesh.updateWorldMatrix(true, false);
      if (part.matrix.equals(mesh.matrixWorld)) continue;
      changed = true;
      part.matrix.copy(mesh.matrixWorld);
      part.section = this.collect(mesh);
    }
    if (changed) this.indexMoving();
  }

  // Remove only the component into the obstruction, keeping tangential movement.
  move(from: THREE.Vector3, delta: THREE.Vector3) {
    const next = from.clone().add(delta);
    const normal = new THREE.Vector3();
    if (this.reachable(from, next, normal)) return next;
    normal.normalize();
    const inward = delta.dot(normal);
    if (inward >= 0) return from;
    next.addScaledVector(normal, -inward);
    if (next.distanceToSquared(from) < 1e-10 || !this.reachable(from, next)) return from;
    return next;
  }

  reachable(from: THREE.Vector3, to: THREE.Vector3, normal?: THREE.Vector3) {
    const p = new THREE.Vector3();
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / .06));
    for (let i = 1; i <= steps; i++) {
      p.lerpVectors(from, to, i / steps);
      if (this.index === 3 && getZolderRoofUndersideY(p.x, p.z) < this.floorY + 1.84) return false;
      this.down.ray.origin.set(p.x, this.floorY + .06, p.z);
      if (!this.down.intersectObjects(this.floors, false).length) return false;
      let closest = radius ** 2;
      const key = Math.floor(p.x * 2) + Math.floor(p.z * 2) * 65536;
      for (const cell of [this.fixed.get(key), this.moving.get(key)]) {
        if (!cell) continue;
        for (const section of cell) {
          const { min, max } = section.box;
          if (min.x > p.x + radius || max.x < p.x - radius ||
              min.z > p.z + radius || max.z < p.z - radius) continue;
          for (const b of section.edges) {
            const d = distanceSq(p, b);
            // Let the visitor back away if a moving object entered their clearance.
            if (d < closest - 1e-10 && d < distanceSq(from, b) + 1e-12) {
              if (!normal) return false;
              closest = d;
              distanceSq(p, b, normal);
            }
          }
        }
      }
      if (closest < radius ** 2) return false;
    }
    return true;
  }
}

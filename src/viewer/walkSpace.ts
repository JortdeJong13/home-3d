import { WalkRoute } from './walkRoute';
import type { InteractiveDoor } from './interactiveDoors';
import * as THREE from 'three';
import { getZolderRoofUndersideY, type HouseSceneGroups } from '../geometry/houseBuilder';
import { FLOOR_FINISH_TOP, HOUSE_DIMENSIONS } from '../model/houseData';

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
function slice(mesh: THREE.Mesh, y: number, out: Barrier[]) {
  const { index, attributes: { position } } = mesh.geometry;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const read = (v: THREE.Vector3, i: number) =>
    v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  const cut = (v: THREE.Vector3, w: THREE.Vector3) => v.lerp(w, (y - v.y) / (w.y - v.y));
  for (let i = 0, n = index?.count ?? position.count; i < n; i += 3) {
    read(a, i); read(b, i + 1); read(c, i + 2);
    if ((a.y < y) === (b.y < y)) {
      if ((a.y < y) === (c.y < y)) continue;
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
  private openable = new Set<Section>();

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

  readonly passages: { door: InteractiveDoor; bounds: THREE.Box3 }[] = [];
  readonly routes = new WalkRoute((a, b) => this.reachable(a, b, undefined, true));
  private dynamic = new Map<THREE.Mesh, { matrix: THREE.Matrix4; section?: Section; passage?: InteractiveDoor }>();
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
      const section = this.collect(mesh);
      const door = moving.get(mesh);
      if (door) this.dynamic.set(mesh, { matrix: mesh.matrixWorld.clone(), section,
        passage: passages.includes(door) ? door : undefined });
      else if (section) this.bucket(section, this.fixed);
    };
    for (const layer of index === 1 ? [group, house.plotGroup] : [group]) {
      layer.updateWorldMatrix(true, true);
      layer.traverseVisible(visit);
    }
    this.indexMoving();
    this.passages = passages.map(door => ({ door, bounds: new THREE.Box3().setFromObject(door.triggerMeshes[0]) }));
  }

  private collect(mesh: THREE.Mesh): Section | undefined {
    const geo = mesh.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const box = geo.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
    if (box.max.y < this.floorY + .15 || box.min.y > this.floorY + 1.8) return;
    // Include thin tabletops and seats even when between the main slices.
    const edges: Barrier[] = [];
    for (const h of [.31, .73, 1.05, 1.69]) {
      const y = this.floorY + h;
      if (box.min.y < y && box.max.y > y) slice(mesh, y, edges);
    }
    if (!edges.length) slice(mesh, (box.min.y + box.max.y) / 2, edges);
    return { box, edges };
  }

  private indexMoving() {
    this.routes.invalidate();
    this.moving.clear();
    this.openable.clear();
    for (const { section, passage } of this.dynamic.values()) {
      if (!section) continue;
      this.bucket(section, this.moving);
      if (passage?.pivots.some(p => Math.abs(p.openAngle - p.currentAngle) > .01)) this.openable.add(section);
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

  reachable(from: THREE.Vector3, to: THREE.Vector3, normal?: THREE.Vector3, planning = false) {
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
          // The planner may request a door to open. Movement always checks its actual position.
          if (planning && this.openable.has(section)) continue;
          const { min, max } = section.box;
          if (min.x > p.x + radius || max.x < p.x - radius ||
              min.z > p.z + radius || max.z < p.z - radius) continue;
          for (const b of section.edges) {
            const d = distanceSq(p, b);
            // Let the visitor back away if a door swung into their clearance.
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

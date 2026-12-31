import * as THREE from 'three';
import type { WallSpec } from '../model/houseData';

// Coordinates in the completed building stay attached to the surface during
// assembly. Wall tops are sections through the model, not illuminated shelves.
export const SECTION = -1;
export const FIXED = 1;
export const REVEAL = 2;

interface OpeningRect { u0: number; u1: number; v0: number }
const receivers = new WeakMap<THREE.Mesh, { mode: number; openings?: OpeningRect[] }>();

// Bind fixed finishes (including trim, tiles and their narrow returns) so
// all faces sample the room side of nearby walls, independent of orientation.
// Moving parts must keep sampling from their live world position.
export function bindSurface(mesh: THREE.Mesh, mode = FIXED, openings?: OpeningRect[]) {
  receivers.set(mesh, { mode, openings });
}

// Use triangle winding, including sloping attic sections. Do not mark the
// horizontal faces under windows or door thresholds as cut surfaces.
function markSections(geometry: THREE.BufferGeometry, data: THREE.BufferAttribute, openings: OpeningRect[]) {
  const pos = geometry.attributes.position;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  if (geometry.index) throw new Error('Wall sections need independent triangle vertices');
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const u = (a.x + b.x + c.x) / 3;
    const v = (a.y + b.y + c.y) / 3;
    if (v <= .05 || b.sub(a).cross(c.sub(a)).normalize().y < .1) continue;
    if (openings.some(r => Math.abs(v - r.v0) < .02 && u >= r.u0 - .02 && u <= r.u1 + .02)) continue;
    for (let j = i; j < i + 3; j++) data.setW(j, SECTION);
  }
}

// Only architectural receivers need an attribute. Other meshes sharing those
// materials get a zero flag so their lighting continues to follow their pose.
export function bindLightingSurfaces(root: THREE.Group, walls: WallSpec[]) {
  const wallIds = new Set(walls.filter(w => !w.isNeighbour).map(w => w.id));
  const materials = new Set<THREE.Material>();
  const point = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return;
    const id = obj.userData.id ?? '';
    const binding = receivers.get(obj);
    const sill = obj.material.name === 'window_vensterbank_bianco_c';
    if (!binding && !sill && !wallIds.has(id) && !id.startsWith('room_') &&
        !id.startsWith('slab_') && obj.name !== 'sf_roof_lining') return;
    const g = obj.geometry;
    const pos = g.attributes.position;
    const data = new THREE.BufferAttribute(new Float32Array(pos.count * 4), 4);
    const mode = sill ? REVEAL : binding?.mode ?? FIXED;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      data.setXYZW(i, point.x, point.y, point.z, mode);
    }
    if (binding?.openings) markSections(g, data, binding.openings);
    g.setAttribute('houseSurface', data);
    materials.add(obj.material);
  });
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || !materials.has(obj.material)) return;
    obj.material.defines.HOUSE_SURFACE = 1;
    const g = obj.geometry;
    if (!g.hasAttribute('houseSurface')) {
      g.setAttribute('houseSurface', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4));
    }
  });
}

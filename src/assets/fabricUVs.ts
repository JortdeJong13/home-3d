import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Project each triangle onto its broadest plane to keep thread spacing
// consistent on the front, top and curved sides. Retain the smooth normals.
export function projectFabricUVs(geo: THREE.BufferGeometry, tileMetres: number) {
  const flat = geo.toNonIndexed();
  const pos = flat.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    const normal = b.cross(c);
    const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
    for (let j = i; j < i + 3; j++) {
      uv[j * 2] = (x > y && x > z ? pos.getZ(j) : pos.getX(j)) / tileMetres;
      uv[j * 2 + 1] = (y >= x && y > z ? pos.getZ(j) : pos.getY(j)) / tileMetres;
    }
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return mergeVertices(flat, 1e-6);
}

import * as THREE from 'three';

// Each source vertex has at most three projections. Reuse its original index
// within each plane instead of expanding and welding the entire fabric mesh.
export function projectFabricUVs(geo: THREE.BufferGeometry, tileMetres: number) {
  const pos = geo.attributes.position;
  const count = geo.index?.count ?? pos.count;
  const indices = new Array<number>(count);
  const projected = new Int32Array(pos.count * 3).fill(-1);
  const sources: number[] = [];
  const uv: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const vertex = (i: number) => geo.index ? geo.index.getX(i) : i;
  for (let i = 0; i < count; i += 3) {
    a.fromBufferAttribute(pos, vertex(i));
    b.fromBufferAttribute(pos, vertex(i + 1)).sub(a);
    c.fromBufferAttribute(pos, vertex(i + 2)).sub(a);
    const normal = b.cross(c);
    const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
    const plane = x > y && x > z ? 0 : y >= x && y > z ? 1 : 2;
    for (let j = i; j < i + 3; j++) {
      const src = vertex(j);
      const key = src * 3 + plane;
      if (projected[key] === -1) {
        projected[key] = sources.length;
        sources.push(src);
        uv.push((plane === 0 ? pos.getZ(src) : pos.getX(src)) / tileMetres,
          (plane === 1 ? pos.getZ(src) : pos.getY(src)) / tileMetres);
      }
      indices[j] = projected[key];
    }
  }
  const result = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    if (name === 'uv') continue;
    const out = new THREE.BufferAttribute(new Float32Array(sources.length * attr.itemSize), attr.itemSize);
    for (let i = 0; i < sources.length; i++) {
      for (let j = 0; j < attr.itemSize; j++) out.setComponent(i, j, attr.getComponent(sources[i], j));
    }
    result.setAttribute(name, out);
  }
  result.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  result.setIndex(indices);
  return result;
}

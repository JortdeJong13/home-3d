import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'VEVOR 010729373752 · 3050 × 1830 × 7 mm · vevor.nl';

// Enlarge only the top embossing so it survives mipmapping in the floor view.
// A 256 mm repeat gives 16 mm ribs with cross ridges every 10.7 mm.
// Short staggered ribs above, circular grips with recessed centres below.
function grip(width: number, depth: number, underside: boolean) {
  const repeatMetres = underside ? .064 : .256;
  const size = 256;
  const relief = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const normals = new Uint8Array(color.length);
  const index = (x: number, y: number) => ((y + size) % size) * size + (x + size) % size;
  const tau = 2 * Math.PI;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      if (underside) {
        const row = v * 8;
        const col = u * 8 + .5 * (Math.floor(row) % 2);
        const r = Math.hypot(col % 1 - .5, row % 1 - .5);
        relief[index(x, y)] = Math.exp(-(((r - .29) / .12) ** 2));
      } else {
        const rib = tau * 16 * u + .36 * Math.sin(tau * (8 * v + 2 * u));
        const cross = tau * (24 * v + 8 * u) + .25 * Math.sin(tau * 3 * u);
        relief[index(x, y)] = (.5 + .5 * Math.cos(rib)) * (.68 + .32 * Math.cos(cross));
      }
    }
  }

  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = index(x, y);
      const shade = Math.round(underside ? 29 + 34 * relief[i] : 27 + 59 * relief[i]);
      color.set([shade, shade + 1, shade + 3, 255], i * 4);
      n.set(relief[index(x - 1, y)] - relief[index(x + 1, y)],
        relief[index(x, y - 1)] - relief[index(x, y + 1)], 1).normalize();
      normals.set([128 + 127 * n.x, 128 + 127 * n.y, 128 + 127 * n.z, 255], i * 4);
    }
  }
  const map = new THREE.DataTexture(color, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.DataTexture(normals, size, size);
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(width / repeatMetres, depth / repeatMetres);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({ map, normalMap, roughness: .84 });
}

export const vevorMatPrefab: AssetPrefabDefinition = {
  prefabId: 'vevor_mat',
  defaultLabel: 'VEVOR · zwarte PVC-fitnessmat',
  defaultDimensions: {
    width: cm(305, 'user_supplied', source),
    depth: cm(183, 'user_supplied', source),
    height: cm(.7, 'user_supplied', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const edge = new THREE.MeshStandardMaterial({ color: '#1e1e20', roughness: .92 });
    const geometry = new RoundedBoxGeometry(width, height, depth, 1, .001);
    const mat = new THREE.Mesh(geometry, [edge, edge, grip(width, depth, false), grip(width, depth, true), edge, edge]);
    mat.position.y = height / 2;
    group.add(mat);
    return group;
  },
};

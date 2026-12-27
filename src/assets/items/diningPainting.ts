import * as THREE from 'three';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

export const diningPaintingPrefab: AssetPrefabDefinition = {
  prefabId: 'dining_painting',
  defaultLabel: 'Abstract schilderij in eiken baklijst (135 × 90 cm)',
  defaultDimensions: {
    width: cm(135, 'user_supplied', '90 cm × 1.5'),
    height: cm(90, 'user_supplied', '60 cm × 1.5'),
    depth: cm(4, 'assumed', 'Diepte baklijst'),
  },
  build3D({ width, height, depth }) {
    const group = new THREE.Group();
    const oak = new THREE.MeshStandardMaterial({ color: 0xcbb293, roughness: 0.9 });
    const recess = new THREE.MeshStandardMaterial({ color: 0x574339, roughness: 0.94 });
    const rim = 0.018;
    const inset = rim + 0.005;
    function box(w: number, h: number, d: number, x: number, y: number, material = oak) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, (d - depth) / 2);
      group.add(mesh);
    }
    for (const sign of [-1, 1]) {
      box(width, rim, depth, 0, height / 2 + sign * (height - rim) / 2);
      box(rim, height - 2 * rim, depth, sign * (width - rim) / 2, height / 2);
    }
    box(width - 2 * rim, height - 2 * rim, depth - 0.009, 0, height / 2, recess);

    // Sample just inside the photographed frame, clockwise from portrait to landscape.
    const canvas = new THREE.PlaneGeometry(width - 2 * inset, height - 2 * inset);
    const corners = [[185, 934], [181, 27], [777, 932], [775, 26]];
    corners.forEach(([x, y], i) => canvas.attributes.uv.setXY(i, x / 960, 1 - y / 960));
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    if (typeof document !== 'undefined') {
      paint.map = new THREE.TextureLoader().load(new URL('./diningPainting.jpg', import.meta.url).href);
      paint.map.colorSpace = THREE.SRGBColorSpace;
      paint.map.anisotropy = 4;
    }
    const face = new THREE.Mesh(canvas, paint);
    face.position.set(0, height / 2, depth / 2 - 0.004);
    group.add(face);
    return group;
  },
};

import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const design = 'Keukenwand naar boogreferentie, maatvoering geschat';

export const kitchenArches: AssetPrefabDefinition = {
  prefabId: 'kitchen_arches',
  defaultLabel: 'Geschilderde keukenbogen',
  defaultDimensions: {
    width: cm(134, 'assumed', design),
    height: cm(220, 'assumed', design),
    depth: cm(0, 'calculated', 'Vlakke verflaag'),
  },
  build3D({ width, height }) {
    const group = new THREE.Group();
    function paint(shape: THREE.Shape, color: number) {
      const geometry = new THREE.ShapeGeometry(shape, 48);
      geometry.translate(-0.67, 0, 0);
      geometry.scale(width / 1.34, height / 2.2, 1);
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.94 });
      group.add(new THREE.Mesh(geometry, material));
    }

    // All three silhouettes share one plane. Cut around the next arch with
    // its radius enlarged by 4 cm so the white plaster shows through.
    const gap = 0.04;
    const halfPi = Math.PI / 2;
    const back = new THREE.Shape();
    back.moveTo(1.34, 0);
    back.lineTo(1.34, 1.56);
    back.absarc(0.7, 1.56, 0.64, 0, Math.PI, false);
    const leftAngle = Math.acos((0.06 - 0.45) / (0.45 + gap));
    back.absarc(0.45, 1.21, 0.45 + gap, leftAngle, 0, true);
    back.absarc(0.94, 0.85, 0.32 + gap, halfPi, 0, true);
    back.lineTo(1.30, 0);
    paint(back, 0xd69c86);

    const middle = new THREE.Shape();
    middle.moveTo(0, 0);
    middle.lineTo(0, 1.21);
    middle.absarc(0.45, 1.21, 0.45, Math.PI, 0, true);
    const rightAngle = Math.acos((0.90 - 0.94) / (0.32 + gap));
    middle.absarc(0.94, 0.85, 0.32 + gap, rightAngle, Math.PI, false);
    middle.lineTo(0.58, 0);
    paint(middle, 0xddc4a4);

    const front = new THREE.Shape();
    front.moveTo(0.62, 0);
    front.lineTo(0.62, 0.85);
    front.absarc(0.94, 0.85, 0.32, Math.PI, 0, true);
    front.lineTo(1.26, 0);
    paint(front, 0xeadaca);
    return group;
  },
};

const academy = 'Saniclear Academy SK36457, geborsteld koper, 60 × 7 × 2 cm';
export const kitchenTowelRail: AssetPrefabDefinition = {
  prefabId: 'kitchen_towel_rail',
  defaultLabel: 'Saniclear Academy handdoekhouder',
  defaultDimensions: {
    width: cm(60, 'user_supplied', academy),
    depth: cm(7, 'user_supplied', academy),
    height: cm(2, 'user_supplied', academy),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const copper = new THREE.MeshStandardMaterial({ color: 0xc08364, roughness: 0.84, metalness: 0.08 });
    const radius = height / 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 32), copper);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, radius, depth / 2 - radius);
    group.add(bar);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth - radius, 32), copper);
      post.rotation.x = Math.PI / 2;
      post.position.set(side * (width / 2 - 0.04), radius, -radius / 2);
      group.add(post);
    }
    return group;
  },
};

import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const diameter = cm(30, 'assumed', 'Ronde opbouwlamp berging');
export const bergingPlafondlamp: AssetPrefabDefinition = {
  prefabId: 'berging_plafondlamp',
  defaultLabel: 'Witte opbouwlamp berging',
  defaultDimensions: {
    width: diameter, depth: diameter, height: cm(6, 'assumed', 'Inclusief opale kap'),
  },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const ring = (profile: number[][], material: THREE.Material) => {
      const points = profile.map(([r, y]) => new THREE.Vector2(r * width / 2, y * height));
      group.add(new THREE.Mesh(new THREE.LatheGeometry(points, 64), material));
    };
    ring([[0, .56], [.98, .56], [1, .61], [1, .94], [.98, 1], [0, 1]],
      new THREE.MeshStandardMaterial({ color: '#f6f5f0', roughness: .88 }));
    ring([[0, 0], [.65, .025], [.83, .08], [.91, .18], [.95, .34], [.96, .56]],
      getMat('garden_lamp_glow'));
    registerEmitter?.({ anchor: group, lumens: 2400, halfAngle: 68, reach: 6, kelvin: 3000 });
    return group;
  },
};

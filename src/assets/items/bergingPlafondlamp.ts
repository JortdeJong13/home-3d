import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'https://dimay.com/nl/led-plafondlamp-48w-4-800-lm-3000-4000-6000k-lichtkleur-instelbaar-ip54-o500-mm.html';
const diameter = cm(50, 'user_supplied', source);
export const bergingPlafondlamp: AssetPrefabDefinition = {
  prefabId: 'berging_plafondlamp',
  defaultLabel: 'Dimay DM100089 · Ø 50 cm · 48 W · IP54',
  defaultDimensions: {
    width: diameter, depth: diameter, height: cm(2.6, 'user_supplied', source),
  },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const ring = (profile: number[][], material: THREE.Material) => {
      const points = profile.map(([r, y]) => new THREE.Vector2(r * width / 2, y * height));
      group.add(new THREE.Mesh(new THREE.LatheGeometry(points, 64), material));
    };
    // Surface mount without suspension. Rim and inset back proportions from the product photo.
    ring([[.90, .035], [.91, 0], [.98, 0], [.995, .06], [1, .17], [1, .48],
      [.994, .58], [.965, .64], [.83, .91], [.79, .93], [.79, 1], [0, 1]],
      new THREE.MeshStandardMaterial({ color: '#f9f8f5', roughness: .88 }));
    ring([[0, .035], [.90, .035]], getMat('garden_lamp_glow'));
    registerEmitter?.({ anchor: group, lumens: 4800, halfAngle: 60, reach: 6, kelvin: 4000 });
    return group;
  },
};

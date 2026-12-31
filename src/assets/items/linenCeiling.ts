import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Productfoto’s en maten eigenaar · beige plafondlamp 921 lm';
const diameter = cm(35, 'user_supplied', source);

export const linenCeiling: AssetPrefabDefinition = {
  prefabId: 'linenCeiling',
  defaultLabel: 'Beige plafondlamp Ø 35 cm · 921 lm',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(7, 'user_supplied', source) },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const r = width / 2;
    const linen = new THREE.MeshStandardMaterial({ color: 0xdecdb8, roughness: .94 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f3ef, roughness: .88 });
    const glow = getMat('garden_lamp_glow');
    const revolve = (material: THREE.Material, profile: number[][]) => {
      const curve = profile.map(([x, y]) => new THREE.Vector2(x, y));
      group.add(new THREE.Mesh(new THREE.LatheGeometry(curve, 96), material));
    };

    // Narrow rolled hems, flared white lining and recessed opal lens.
    revolve(linen, [[r-.004,.003], [r-.004,.001], [r-.003,0], [r-.001,0],
      [r,.001], [r,height-.01], [r-.001,height-.009], [r-.004,height-.009], [r-.004,.003]]);
    revolve(white, [[r-.023,.029], [r-.019,.028], [r-.013,.024],
      [r-.008,.016], [r-.005,.006], [r-.004,.002]]);
    revolve(glow, [[0,.026], [r-.055,.027], [r-.023,.029]]);
    revolve(white, [[r-.023,.029], [r-.023,height-.012], [r-.004,height-.012]]);
    revolve(glow, [[r-.004,height-.009], [r-.035,height-.009], [r-.035,height-.003]]);
    revolve(white, [[r-.035,height-.003], [r-.035,height], [0,height]]);

    registerEmitter?.({ anchor: group, offset: [0,.025,0], lumens: 830, halfAngle: 60, reach: 5, kelvin: 2700 });
    registerEmitter?.({ anchor: group, offset: [0,height-.009,0], axis: [0,1,0],
      lumens: 91, halfAngle: 75, reach: 1.2, kelvin: 2700 });
    return group;
  },
};

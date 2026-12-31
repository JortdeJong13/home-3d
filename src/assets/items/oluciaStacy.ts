import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Olucia STACY https://www.olucia.com/nl-nl/products/stacy-8719933599797';
const diameter = cm(30, 'assumed', source);

export const oluciaStacy: AssetPrefabDefinition = {
  prefabId: 'olucia_stacy',
  defaultLabel: 'Olucia STACY · amber / zwart',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(45, 'assumed', source) },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.88 });
    const amber = new THREE.MeshStandardMaterial({
      color: 0xe9aa56, transparent: true, opacity: 0.28, depthWrite: false,
      side: THREE.DoubleSide, roughness: 0.24,
    });
    const plateBottom = height - 0.025;
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2, 0.025, 64), black);
    plate.position.y = height - 0.0125;
    group.add(plate);

    const globe = new THREE.SphereGeometry(0.06, 40, 28);
    const bulb = new THREE.CapsuleGeometry(0.007, 0.026, 4, 12);
    // Estimated spiral and intermediate drops from the product photo.
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Group();
      const angle = 0.7 - i * 2 * Math.PI / 5;
      const y = 0.06 + (4 - i) * (plateBottom - 0.12) / 4;
      arm.position.set(0.09 * Math.cos(angle), y, 0.09 * Math.sin(angle));
      const cylinder = (radius: number, bottom: number, top: number) => {
        const part = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, top - bottom, 20), black);
        part.position.y = (bottom + top) / 2;
        arm.add(part);
      };
      if (i > 0) {
        cylinder(0.003, 0.06, plateBottom - y);
        cylinder(0.007, plateBottom - y - 0.006, plateBottom - y);
      }
      cylinder(0.017, 0.051, 0.06);
      cylinder(0.011, 0.018, 0.051);
      arm.add(new THREE.Mesh(globe, amber), new THREE.Mesh(bulb, getMat('garden_lamp_glow')));
      group.add(arm);
      registerEmitter?.({ anchor: arm, lumens: 550 * .75, reach: 4.1, kelvin: 2250 });
    }
    return group;
  },
};

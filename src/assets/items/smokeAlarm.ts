import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Technische omschrijving §22.6, generieke behuizing, diameter naar Alecto SA-230, hoogte geschat';
const diameter = cm(11, 'assumed', source);

export const smokeAlarm: AssetPrefabDefinition = {
  prefabId: 'smoke_alarm',
  defaultLabel: 'Optische rookmelder',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(3.5, 'assumed', source) },
  build3D: () => {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: .9 });
    const recess = new THREE.MeshStandardMaterial({ color: 0xaaa9a4, roughness: .94 });
    const disc = (bottom: number, top: number, y: number, h: number, material = white) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 48), material);
      mesh.position.y = y + h / 2;
      group.add(mesh);
      return mesh;
    };
    disc(.051, .051, .030, .005);
    disc(.055, .055, .022, .008);
    disc(.048, .048, .016, .006, recess);
    const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(.005, .006, .006), white, 40);
    for (let i = 0; i < ribs.count; i++) {
      const angle = i * Math.PI * 2 / ribs.count;
      ribs.setMatrixAt(i, new THREE.Matrix4().makeRotationY(angle)
        .setPosition(.050 * Math.sin(angle), .019, .050 * Math.cos(angle)));
    }
    group.add(ribs);
    disc(.050, .055, .006, .010);
    disc(.042, .050, .002, .004);
    disc(.014, .014, .001, .001, recess);
    disc(.013, .013, 0, .001);
    disc(.0012, .0012, .001, .001, new THREE.MeshStandardMaterial({ color: 0x963c32, roughness: .85 })).position.x = .030;
    return group;
  },
};

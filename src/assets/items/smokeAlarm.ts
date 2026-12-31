import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Technische omschrijving §22.6, generieke behuizing, maten geschat';
const diameter = cm(12, 'assumed', source);

export const smokeAlarm: AssetPrefabDefinition = {
  prefabId: 'smoke_alarm',
  defaultLabel: 'Optische rookmelder',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(4, 'assumed', source) },
  build3D: () => {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: .9 });
    const recess = new THREE.MeshStandardMaterial({ color: 0x686865, roughness: .94 });
    const disc = (bottom: number, top: number, y: number, h: number, material = white) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, h, 48), material);
      mesh.position.y = y + h / 2;
      group.add(mesh);
      return mesh;
    };
    disc(.056, .056, .034, .006);
    disc(.060, .060, .025, .009);
    disc(.052, .052, .015, .010, recess);
    const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(.004, .010, .008), white, 36);
    for (let i = 0; i < ribs.count; i++) {
      const angle = i * Math.PI * 2 / ribs.count;
      ribs.setMatrixAt(i, new THREE.Matrix4().makeRotationY(angle)
        .setPosition(.055 * Math.sin(angle), .020, .055 * Math.cos(angle)));
    }
    group.add(ribs);
    disc(.052, .060, .003, .012);
    disc(.018, .018, .002, .001, recess);
    disc(.016, .017, 0, .002);
    disc(.002, .002, .002, .001, new THREE.MeshStandardMaterial({ color: 0x963c32, roughness: .85 })).position.x = .035;
    return group;
  },
};

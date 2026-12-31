import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const side = cm(24, 'verified_drawing', 'TRIO Marley 802430401, 24 × 24 × 15 cm with upright heads');
// Aim across both work areas. The local downward axis follows the left slope,
// about 59° off vertical. Joint spacing and adjustment range are estimates.
const pivotDrop = .062;
const length = .15 - pivotDrop;
const radius = .03;
const aims = [-1, 1].flatMap(x => [-1, 1].map(z => {
  const axis = new THREE.Vector3(x * .1, -1, z * .22).normalize()
    .applyAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(-59));
  return { x, z, axis };
}));
const drop = pivotDrop + Math.max(...aims.map(({axis}) =>
  -axis.y * length + radius * Math.sqrt(1 - axis.y ** 2)));

export const atticMarley: AssetPrefabDefinition = {
  prefabId: 'attic_marley',
  defaultLabel: 'TRIO Marley wit · 4 × GU10',
  defaultDimensions: {
    width: side, depth: side, height: cm(drop * 100, 'calculated', 'Uitval met gekantelde spots'),
  },
  build3D: ({ width, depth, height, registerEmitter, getMat }) => {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xfaf9f6, roughness: .88 });
    const joint = new THREE.MeshStandardMaterial({ color: 0xb5b3af, roughness: .65, metalness: .15 });
    const plate = new THREE.Mesh(new RoundedBoxGeometry(width, .024, depth, 2, .002), white);
    plate.position.y = height - .012;
    group.add(plate);
    const shell = new THREE.LatheGeometry([
      [0, -length + .006], [.025, -length + .006], [.026, -length], [radius, -length],
      [radius, -.006], [.028, -.004], [0, -.004],
    ].map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const stem = new THREE.CylinderGeometry(.006, .006, pivotDrop - .024, 20);
    const swivel = new THREE.SphereGeometry(.009, 20, 12);
    const lens = new THREE.CircleGeometry(.025, 40);
    for (const { x, z, axis } of aims) {
      const mount = new THREE.Group();
      mount.position.set(x * .074, height - pivotDrop, z * .074);
      const pin = new THREE.Mesh(stem, joint);
      pin.position.y = (pivotDrop - .024) / 2;
      const head = new THREE.Group();
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), axis);
      const bulb = new THREE.Mesh(lens, getMat('garden_lamp_glow'));
      bulb.rotation.x = Math.PI / 2;
      bulb.position.y = -length + .0059;
      head.add(new THREE.Mesh(shell, white), bulb);
      mount.add(pin, new THREE.Mesh(swivel, joint), head);
      group.add(mount);
      registerEmitter?.({ anchor: head, offset: [0, -length, 0], lumens: 1040, kelvin: 3000, halfAngle: 60, reach: 8 });
    }
    return group;
  },
};

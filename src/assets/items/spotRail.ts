import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const spot = cm(12.5, 'user_supplied', 'Van railonderzijde tot spotrand in verticale stand').metres;
const r = cm(6.5, 'user_supplied', 'Spotdiameter').metres / 2;
const pivot = spot - .038;
// Fan the beams along the wall while retaining the same sideways reach.
const aims = [[-.73, -.68], [-.16, .12], [.73, .54]].map(([x, along]) => ({
  x,
  yaw: Math.atan2(-along, 1.025),
  tilt: Math.atan2(Math.hypot(along, 1.025), 2.539),
}));
const drop = Math.max(...aims.map(({ tilt }) => pivot * Math.cos(tilt) + r * Math.sin(tilt)));

export const spotRail: AssetPrefabDefinition = {
  prefabId: 'spot_rail',
  defaultLabel: 'Witte plafondrail met drie richtspots',
  defaultDimensions: {
    width: cm(200, 'assumed', 'Rail met middenvoeding'),
    depth: cm(9.5, 'assumed', 'Diameter ronde afdekplaat'),
    height: cm(100 * (drop + .038 + .018), 'calculated', 'Gekantelde spot inclusief rail'),
  },
  build3D: ({ width, height, depth, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xfaf9f6, roughness: .9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x68696a, roughness: .9 });
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat = white) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      part.position.set(x, y, z);
      group.add(part);
    };
    box(width, .016, .034, 0, height - .008, 0);
    box(width - .012, .001, .01, 0, height - .0165, 0, dark);
    for (const side of [-1, 1]) {
      box(width, .002, .012, 0, height - .017, side * .011);
    }
    // The track continues below the thin cover, with the feed inside the profile.
    const cover = new THREE.Mesh(new THREE.CylinderGeometry(depth / 2, depth / 2, .002, 48), white);
    cover.position.y = height - .001;
    group.add(cover);

    const shell = new THREE.LatheGeometry([
      [0, -.076], [.019, -.076], [.022, -.078], [.027, -pivot + .001],
      [.028, -pivot], [r - .001, -pivot], [r, -pivot + .001],
      [r, -.012], [r - .002, -.01], [0, -.01],
    ].map(([x, y]) => new THREE.Vector2(x, y)), 40);
    const lens = new THREE.CircleGeometry(.019, 32);
    // Keep the middle adapter clear of the junction box cover.
    for (const { x, yaw, tilt } of aims) {
      box(.046, .025, .032, x, drop + .0255, 0);
      const joint = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .028, 24), white);
      joint.position.set(x, drop + .001, 0);
      group.add(joint);
      const head = new THREE.Group();
      head.position.set(x, drop, 0);
      head.rotation.set(tilt, yaw, 0, 'YXZ');
      const light = new THREE.Mesh(lens, getMat('garden_lamp_glow'));
      light.rotation.x = Math.PI / 2;
      light.position.y = -.0761;
      head.add(new THREE.Mesh(shell, white), light);
      group.add(head);
      registerEmitter?.({ anchor: head, offset: [0, -pivot, 0], power: 1.8, halfAngle: 30, reach: 5, kelvin: 2700 });
    }
    return group;
  },
};

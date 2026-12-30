import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

// Visible trim only. No holes or assumptions about usable box depth.
const diameter = cm(8, 'assumed', 'Voorlopig gelijk aan de buitendiameter van JB-80-W');
export const ceilingSpot: AssetPrefabDefinition = {
  prefabId: 'ceiling_spot',
  defaultLabel: 'Voorlopige witte plafondspot',
  defaultDimensions: {
    width: diameter, depth: diameter,
    height: cm(0.5, 'assumed', 'Geschatte zichtbare rand onder het plafond'),
  },
  build3D: ({ width, height, getMat, floor, registerEmitter }) => {
    const group = new THREE.Group();
    const radius = width / 2;
    const rim = new THREE.Mesh(
      new THREE.LatheGeometry([
        [0, height], [radius, height], [radius, 0.001], [radius - 0.001, 0],
        [radius * 0.73, 0], [radius * 0.68, 0.002],
      ].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 32),
      new THREE.MeshStandardMaterial({ color: '#faf9f5', roughness: 0.9 }),
    );
    const lens = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.69, 32), getMat('garden_lamp_glow'));
    lens.rotation.x = Math.PI / 2;
    lens.position.y = 0.002;
    group.add(rim, lens);
    // Assumed 70° beam. Use a stronger version under the high pitched roof.
    const high = floor === 'second';
    registerEmitter?.({ anchor: group, power: high ? 8 : 5.2, halfAngle: 35, reach: high ? 7 : 5.4 });
    return group;
  },
};

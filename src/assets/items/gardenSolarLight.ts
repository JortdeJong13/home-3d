import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

export const gardenSolarLightPrefab: AssetPrefabDefinition = {
  prefabId: 'garden_solar_light',
  defaultLabel: 'Solar Priklamp',
  defaultDimensions: {
    width: cm(8, 'assumed', 'Width of the square solar lamp cap'),
    depth: cm(8, 'assumed', 'Depth of the square solar lamp cap'),
    height: cm(25, 'assumed', 'Visible height of the solar stake light'),
  },
  build3D: ({ width, depth, height, getMat }) => {
    const group = new THREE.Group();
    const housing = new THREE.MeshStandardMaterial({ color: '#303236', roughness: 0.9 });
    const cell = new THREE.MeshStandardMaterial({ color: '#273341', roughness: 0.84 });

    const capHeight = height * 0.06;
    const panelHeight = height * 0.008;
    const diffuserHeight = height * 0.16;
    const capBase = height - capHeight - panelHeight;
    const diffuserBase = capBase - diffuserHeight;
    const collarHeight = height * 0.025;
    const stemHeight = diffuserBase - collarHeight;
    const stemRadius = Math.min(width, depth) * 0.105;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(stemRadius, stemRadius, stemHeight, 12), housing);
    stem.position.y = stemHeight / 2;
    group.add(stem);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, collarHeight, depth * 0.68), housing);
    collar.position.y = stemHeight + collarHeight / 2;
    group.add(collar);

    const diffuser = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.64, diffuserHeight, depth * 0.64),
      getMat('garden_lamp_glow'),
    );
    diffuser.position.y = diffuserBase + diffuserHeight / 2;
    group.add(diffuser);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(width, capHeight, depth), housing);
    cap.position.y = capBase + capHeight / 2;
    group.add(cap);

    // Two rows of cells leave a narrow frame around the panel on the cap.
    const cellGeometry = new THREE.BoxGeometry(width * 0.76, panelHeight, depth * 0.37);
    for (const z of [-depth * 0.195, depth * 0.195]) {
      const solarCell = new THREE.Mesh(cellGeometry, cell);
      solarCell.position.set(0, height - panelHeight / 2, z);
      group.add(solarCell);
    }

    return group;
  },
};

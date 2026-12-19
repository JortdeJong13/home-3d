import * as THREE from 'three';
import type { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const source = 'https://www.goossenswonen.nl/p/300917855/loungebank-ava-beige-stof/';

export const avaSofa: AssetPrefabDefinition = {
  prefabId: 'ava_sofa_right',
  defaultLabel: 'Goossens Ava – 2,5-zits met chaise longue rechts, naturel',
  defaultDimensions: {
    width: cm(300, 'verified_drawing', source),
    depth: cm(175, 'verified_drawing', source),
    height: cm(83, 'verified_drawing', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    group.scale.set(width / 3, height / 0.83, depth / 1.75);
    const fabric = new THREE.MeshStandardMaterial({ color: 0xe0d8cc, roughness: 0.93 });
    const feet = new THREE.MeshStandardMaterial({ color: 0x38322f, roughness: 0.87 });

    // Superellipsoids give the upholstery broad faces and softly bulging edges.
    // Local +Z faces the viewer. Module proportions estimated from the front photo.
    function cushion(w: number, h: number, d: number, x: number, y: number, z: number,
      power: number, tilt = 0, lean = 0) {
      const geo = new THREE.SphereGeometry(1, 48, 32);
      const points = geo.attributes.position;
      const curve = (v: number) => Math.abs(v) < 1e-7 ? 0 : Math.sign(v) * Math.abs(v) ** power;
      for (let i = 0; i < points.count; i++) {
        points.setXYZ(i, curve(points.getX(i)) * w / 2, curve(points.getY(i)) * h / 2,
          curve(points.getZ(i)) * d / 2);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, fabric);
      mesh.position.set(x, y, z);
      mesh.rotation.set(tilt, 0, lean);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Seat top 44 cm, regular seat front 58 cm beyond the back cushion face.
    cushion(1.70, .40, 1.03, -.50, .24, -.36, .34);
    cushion(1.07, .40, 1.75, .88, .24, 0, .39);
    cushion(2.78, .43, .20, 0, .50, -.775, .38);
    for (const x of [-.72, 0, .72]) {
      cushion(.726, .42, .25, x, .62, -.55, .35);
    }
    for (const side of [-1, 1]) {
      cushion(.24, .65, .99, side * 1.38, .375, -.38, .61);
      cushion(.22, .39, .58, side * 1.207, .587, -.40, .46, 0, -side * .39);
      cushion(.37, .37, .155, side * 1.015, .603, -.241, .43, -.23, -side * .28);
    }
    for (const [x, z] of [[-1.24, -.74], [-1.24, .03], [.23, .03], [.23, -.74],
      [.51, .68], [1.24, .68], [1.24, -.74]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.032, .025, .065, 12), feet);
      foot.position.set(x, .0325, z);
      group.add(foot);
    }
    return group;
  },
};

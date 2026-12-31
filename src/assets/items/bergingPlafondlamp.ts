import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'LEDVANCE 4058075601659 · https://ledvance.com/00_Free_To_Use/asset-13254118_dp_slim_eco_ip65gy.pdf';
export const bergingPlafondlamp: AssetPrefabDefinition = {
  prefabId: 'berging_plafondlamp',
  defaultLabel: 'LEDVANCE Damp Proof Slim Eco 1500 · 48 W · IP65',
  defaultDimensions: {
    width: cm(150, 'verified_drawing', source),
    depth: cm(6, 'verified_drawing', source),
    height: cm(4.2, 'verified_drawing', source + ' · 35 mm armatuur met montageclips'),
  },
  build3D: ({ width, height, depth, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const grey = new THREE.MeshStandardMaterial({ color: 0xd6d6d5, roughness: .88 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xeeeeec, roughness: .86 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xaaa9a4, roughness: .62, metalness: .22 });
    const r = depth / 2;
    const end = .078;
    const span = width - 2 * end;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number,
      radius: number, mat: THREE.Material) => {
      const part = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat);
      part.position.set(x, y, z);
      group.add(part);
    };
    // Shallow opal lens along X. End sleeve proportions follow the reference photo.
    const section = new THREE.Shape();
    section.moveTo(-r, .023);
    section.lineTo(-r, .018);
    section.bezierCurveTo(-r, .006, -.021, 0, 0, 0);
    section.bezierCurveTo(.021, 0, r, .006, r, .018);
    section.lineTo(r, .023);
    section.closePath();
    const lens = new THREE.ExtrudeGeometry(section, { depth: span, bevelEnabled: false, curveSegments: 12 });
    lens.translate(0, 0, -span / 2).rotateY(Math.PI / 2);
    group.add(new THREE.Mesh(lens, getMat('garden_lamp_glow')));
    box(span, .012, depth, 0, .029, 0, .002, grey);
    for (const sign of [-1, 1]) {
      const inset = sign < 0 ? .012 : 0;
      box(end - inset, .035, depth, sign * (span + end - inset) / 2, .0175, 0, .009, grey);
      box(.005, .035, depth, sign * span / 2, .0175, 0, .002, trim);
    }
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .012, 12), trim);
    gland.rotation.z = Math.PI / 2;
    gland.position.set(-width / 2 + .006, .0175, 0);
    group.add(gland);
    // Outer clip spacing 1100 mm. Centre support as pictured.
    for (const x of [-.55, 0, .55]) {
      box(.035, .002, .046, x, height - .001, 0, .0006, steel);
      for (const side of [-1, 1]) {
        box(.035, .006, .002, x, .038, side * .022, .0005, steel);
      }
    }
    // Five equal samples of the same continuous light on circuit q.
    for (let i = -2; i <= 2; i++) {
      registerEmitter?.({ anchor: group, offset: [i * span / 5, 0, 0],
        lumens: 5520 / 5, halfAngle: 55, reach: 6, kelvin: 4000 });
    }
    return group;
  },
};

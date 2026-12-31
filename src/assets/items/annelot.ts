import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Annelot bruin · productfoto en maten van eigenaar, exclusief E27-lichtbron';
const diameter = cm(40, 'user_supplied', source);

export const annelot: AssetPrefabDefinition = {
  prefabId: 'annelot',
  defaultLabel: 'Japandi plafondlamp Annelot · bruin · 1 × E27',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(14.5, 'user_supplied', source) },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x221f1c, roughness: .88 });
    const brown = new THREE.MeshStandardMaterial({ color: 0x93603c, roughness: .92 });
    const cylinder = (radius: number, bottom: number, top: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, top - bottom, 32), mat);
      mesh.position.y = (bottom + top) / 2;
      group.add(mesh);
    };
    cylinder(.046, height - .024, height, black);
    cylinder(.024, .077, height - .023, black);
    cylinder(.026, .075, .081, black);

    // The strands fan out from a tight collar. Increase the folds towards the bound edge.
    const tau = Math.PI * 2;
    const point = (angle: number, t: number) => {
      const a = angle + .32 * t;
      const r = THREE.MathUtils.lerp(.027, width / 2 - .002, t);
      const y = .121 - .077 * t + .032 * t * t * Math.sin(6 * angle);
      return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
    };
    const strands: THREE.TubeGeometry[] = [];
    for (let i = 0; i < 144; i++) {
      const path = Array.from({ length: 7 }, (_, j) => point(tau * i / 144, j / 6));
      strands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 10, .00115, 5));
    }
    for (const t of [0, .04, .97, 1]) {
      const ring = Array.from({ length: 144 }, (_, i) => point(tau * i / 144, t));
      strands.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 144, .002, 6, true));
    }
    group.add(new THREE.Mesh(mergeGeometries(strands), brown));

    // Optional clear filament bulb, shown within the nominal fixture envelope.
    const glass = new THREE.MeshStandardMaterial({
      color: 0xffdba6, transparent: true, opacity: .22, depthWrite: false, roughness: .18,
    });
    const profile = [[0, 0], [.011, .002], [.021, .008], [.028, .018], [.03, .03],
      [.028, .041], [.023, .05], [.015, .062], [.013, .076]];
    group.add(new THREE.Mesh(new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)), 32), glass));
    cylinder(.003, .026, .075, glass);
    const glow = getMat('garden_lamp_glow');
    for (let i = 0; i < 4; i++) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(.0012, .0012, .029, 6), glow);
      wire.position.set(.009 * Math.cos(i * tau / 4), .036, .009 * Math.sin(i * tau / 4));
      wire.rotation.z = i % 2 ? .18 : -.18;
      group.add(wire);
    }
    registerEmitter?.({ anchor: group, offset: [0, .036, 0], lumens: 1500, reach: 5, kelvin: 2700 });
    return group;
  },
};

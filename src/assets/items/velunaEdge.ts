import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'https://nl.paulmann.com/p/varifit-led-inbouwpaneel-veluna-edge-ip44-rond-200mm-17w-1500lm-3000k-wit-dimbaar/79946';
const diameter = cm(20, 'user_supplied', source);

export const velunaEdge: AssetPrefabDefinition = {
  prefabId: 'veluna_edge_79946',
  defaultLabel: 'Paulmann Veluna Edge 79946 · 17 W · IP44',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(.9, 'user_supplied', source) },
  build3D: ({ width, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    // Visible frameless diffuser only. The spring clips and ceiling cavity are unverified.
    const r = width / 2;
    const profile = [
      [0, 0], [r - .0015, 0], [r - .0004, .0004], [r, .0015], [r, height], [0, height],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    group.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 64), getMat('garden_lamp_glow')));
    // Full luminaire output on a regular switch. Assume a diffuse Lambertian panel.
    registerEmitter?.({ anchor: group, lumens: 1500, kelvin: 3000, halfAngle: 60, reach: 7 });
    return group;
  },
};

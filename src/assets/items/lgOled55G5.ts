import * as THREE from 'three';
import { m } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'LG OLED55G55LW zonder voet · https://www.lg.com/nl/televisies-soundbars/oled-evo/oled55g55lw/';

export const lgOled55G5: AssetPrefabDefinition = {
  prefabId: 'lg_oled55g5',
  defaultLabel: 'LG OLED55G55LW · 55″ OLED evo G5',
  defaultDimensions: {
    width: m(1.222, 'verified_drawing', source),
    height: m(0.703, 'verified_drawing', source),
    depth: m(0.0272, 'verified_drawing', source),
  },
  build3D({ width, height, depth }) {
    const group = new THREE.Group();
    function layer(name: string, w: number, h: number, thickness: number, back: number, color: number) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, thickness),
        new THREE.MeshStandardMaterial({ color, roughness: 0.86 }),
      );
      mesh.name = name;
      mesh.position.set(0, height / 2, back + thickness / 2 - depth / 2);
      group.add(mesh);
    }

    // Flush mount recessed into the stepped rear housing. Screen faces +Z.
    layer('Slim Fit', 0.42, 0.22, 0.002, 0, 0x39393c);
    layer('Achterzijde', width - 0.034, height - 0.034, depth - 0.015, 0.002, 0x37373b);
    layer('Zilveren rand', width, height, 0.012, depth - 0.013, 0xbcbcbf);
    layer('Zwarte omlijsting', width - 0.003, height - 0.003, 0.0005, depth - 0.001, 0x101014);
    layer('OLED', width - 0.012, height - 0.012, 0.0005, depth - 0.0005, 0x191b21);
    return group;
  },
};

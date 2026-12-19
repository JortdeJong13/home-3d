import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

// Small repeat of alternating warp and weft, filtered to avoid shimmer at house scale.
function linenWeave() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const warp = x % 4 !== 0;
      const weft = y % 4 !== 0;
      const over = ((x >> 2) + (y >> 2)) % 2;
      const tone = 239 + Math.round(9 * Math.sin(over ? x * 3 : y * 5));
      pixels.set([tone, tone, tone, warp && weft ? 255 : warp || weft ? 235 : 165], (y * 32 + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, 32, 32);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function ellisTaupe(open: boolean): AssetPrefabDefinition {
  return {
    prefabId: open ? 'ellis_taupe_open' : 'ellis_taupe',
    defaultLabel: 'Kwantum Ellis Taupe · wavegordijn',
    defaultDimensions: {
      width: cm(open ? 390 : 300, 'assumed', 'Rail inclusief ruimte naast het kozijn'),
      height: cm(259, 'calculated', 'Plafondhoogte min 1 cm vloerspeling'),
      depth: cm(18, 'assumed', '11 cm wandafstand plus 7 cm halve waveplooi'),
    },
    build3D({ width, height, depth, getMat }) {
      const group = new THREE.Group();
      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, .016, .024), getMat('door_interior_white'));
      // Local +Z faces the wall. Centre the complete assembly including brackets.
      const wallZ = depth / 2;
      const railZ = wallZ - .11;
      rail.position.set(0, height - .008, railZ);
      group.add(rail);
      const intervals = Math.ceil((width - .20) / .70);
      const plateGeometry = new THREE.BoxGeometry(.04, .065, .006);
      const armGeometry = new THREE.BoxGeometry(.025, .012, .092);
      for (let i = 0; i <= intervals; i++) {
        const x = (width - .20) * (i / intervals - .5);
        const plate = new THREE.Mesh(plateGeometry, rail.material);
        plate.position.set(x, height - .0325, wallZ - .003);
        const arm = new THREE.Mesh(armGeometry, rail.material);
        arm.position.set(x, rail.position.y, wallZ - .052);
        group.add(plate, arm);
      }
      const fabric = new THREE.MeshStandardMaterial({
        color: 0xb5a393, roughness: .92, map: linenWeave(),
        transparent: true, opacity: .94, depthWrite: false, side: THREE.DoubleSide,
      });
      const span = open ? .72 : width / 2;
      const waves = Math.round(width / 2 / .24);
      const drop = height - .016;
      for (const side of [-1, 1]) {
        const cloth = new THREE.PlaneGeometry(span, drop, waves * 24, 16);
        const { position, uv } = cloth.attributes;
        for (let i = 0; i < position.count; i++) {
          const u = uv.getX(i), v = uv.getY(i);
          const phase = u * waves * Math.PI * 2;
          const fold = Math.sin(phase + .16 * (1 - v) * Math.sin(phase / 2));
          position.setXYZ(i, side * (width / 2 - span * u), v * drop, railZ + fold * .07);
          uv.setXY(i, u * width / 2 / .016, v * drop / .016);
        }
        cloth.computeVertexNormals();
        const panel = new THREE.Mesh(cloth, fabric);
        panel.receiveShadow = true;
        group.add(panel);
      }
      return group;
    },
  };
}

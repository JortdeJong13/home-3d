import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

function surfaceMap(fabric: boolean) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  let seed = 8040;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = tau * x / size, v = tau * y / size;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const weave = Math.cos(64 * u + Math.sin(3 * v)) + Math.cos(56 * v + Math.sin(5 * u));
      const grain = 4 * Math.sin(8 * v + Math.sin(u)) + 2 * Math.sin(15 * v + 2 * Math.sin(u));
      const tone = fabric ? 7 * weave + 30 * (seed / 4294967296 - .5) : grain;
      const i = (y * size + x) * 4;
      pixels[i] = (fabric ? 220 : 213) + tone;
      pixels[i + 1] = (fabric ? 212 : 177) + tone;
      pixels[i + 2] = (fabric ? 201 : 136) + tone;
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const roundCoffeeTable: AssetPrefabDefinition = {
  prefabId: 'round_coffee_table',
  defaultLabel: 'Ronde salontafel met beige bekleding en houten dienblad',
  defaultDimensions: {
    width: cm(80, 'user_supplied', 'Productafmetingen salontafel'),
    depth: cm(80, 'user_supplied', 'Productafmetingen salontafel'),
    height: cm(40, 'user_supplied', 'Productafmetingen salontafel'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    group.scale.set(width / .8, height / .4, depth / .8);

    function turn(profile: [number, number][], fabric: boolean) {
      const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 96);
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        if (fabric) {
          uv.setXY(i, uv.getX(i) * 12, y / .21);
        } else if (i % profile.length >= profile.length - 2) {
          // Straight grain across the inset tray floor.
          uv.setXY(i, position.getX(i) + .5, position.getZ(i) + .5);
        } else {
          uv.setXY(i, uv.getX(i) * 3, y / .18);
        }
      }
      const material = new THREE.MeshStandardMaterial({ map: surfaceMap(fabric), roughness: fabric ? .94 : .86 });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Radius and elevation in metres, estimated from the product photo.
    turn([
      [0, 0], [.364, 0], [.377, .002], [.387, .008], [.393, .018],
      [.396, .034], [.399, .11], [.400, .23], [.399, .316], [.397, .341],
      [.393, .353], [.386, .360], [.375, .363], [0, .363],
    ], true);
    // Duplicate the inner corner to separate the rim and floor UVs and normals.
    turn([
      [0, .363], [.374, .363], [.376, .364], [.377, .366], [.377, .398],
      [.3765, .3995], [.375, .400], [.371, .400], [.3695, .3995], [.369, .398],
      [.369, .378], [.368, .376], [.366, .375], [.366, .375], [0, .375],
    ], false);
    return group;
  },
};

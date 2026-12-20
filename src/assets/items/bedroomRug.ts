import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

function braidedWool() {
  const size = 1024;
  const pixels = new Uint8Array(size * size * 4);
  const tau = 2 * Math.PI;
  let seed = 55;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + .5 - size / 2;
      const dy = y + .5 - size / 2;
      const radius = Math.sqrt(dx * dx + dy * dy);
      // Each 12 mm coil has two opposing strands. Round the stitch count
      // per turn so the chevrons meet seamlessly across the angular seam.
      const row = radius * 75 / (size / 2);
      const coil = Math.floor(row);
      const across = Math.abs(row - coil - .5);
      const stitches = Math.round(tau * (coil + .5) * 1.5);
      const twist = Math.atan2(dy, dx) * stitches - tau * across;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const tone = Math.round(9 * Math.cos(twist) + 7 * Math.cos(tau * across)
        + 18 * (seed / 4294967296 - .5));
      const i = (y * size + x) * 4;
      pixels[i] = 231 + tone;
      pixels[i + 1] = 215 + tone;
      pixels[i + 2] = 201 + tone;
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const diameter = cm(180, 'user_supplied', 'Diameter wollen vloerkleed');
export const bedroomRug: AssetPrefabDefinition = {
  prefabId: 'bedroom_wool_rug',
  defaultLabel: 'Rond wollen vloerkleed · crème · Ø 180 cm',
  defaultDimensions: {
    width: diameter, depth: diameter,
    height: cm(1, 'assumed', 'Geschatte dikte gevlochten wol'),
  },
  build3D({ width, height }) {
    const group = new THREE.Group();
    const r = width / 2;
    const edge = height / 2;
    const profile = [new THREE.Vector2(0, 0)];
    for (let i = 0; i <= 8; i++) {
      const angle = Math.PI * (i / 8 - .5);
      profile.push(new THREE.Vector2(r - edge + edge * Math.cos(angle), edge * (1 + Math.sin(angle))));
    }
    profile.push(new THREE.Vector2(0, height));
    const geometry = new THREE.LatheGeometry(profile, 160);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, .5 + position.getX(i) / width, .5 + position.getZ(i) / width);
    }
    group.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      map: braidedWool(), roughness: .94,
    })));
    return group;
  },
};

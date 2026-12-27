import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'https://www.nordlux.com/product/261290/2612904009';

function linenMap() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const x = i % size, y = Math.floor(i / size);
    const tone = Math.round(242 + 4 * Math.cos(Math.PI * x) + 5 * Math.cos(Math.PI * y)
      + 4 * Math.sin(17 * y + x * .2));
    pixels.set([tone, tone, tone, 255], i * 4);
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const izara60: AssetPrefabDefinition = {
  prefabId: 'nordlux_izara_60',
  defaultLabel: 'Nordlux Izara 60 · beige linnen',
  defaultDimensions: {
    width: cm(25, 'verified_drawing', source),
    depth: cm(25, 'verified_drawing', source),
    height: cm(60, 'verified_drawing', source),
  },
  build3D({ width, depth, height, registerNightShader }) {
    const lamp = new THREE.Group();
    lamp.scale.set(width / .25, height / .60, depth / .25);
    const linen = new THREE.MeshStandardMaterial({
      color: '#d8c6b0', roughness: .93, map: linenMap(), side: THREE.DoubleSide,
    });
    const trim = new THREE.MeshStandardMaterial({ color: '#beab96', roughness: .9 });
    // Shade the fabric once, before tone mapping. A second coincident glow
    // surface competes for depth and adds unclamped brightness to the linen.
    const uNightStrength = { value: 0 };
    registerNightShader?.({ uniforms: { uNightStrength } });
    linen.customProgramCacheKey = () => 'izara-linen-v1';
    linen.onBeforeCompile = shader => {
      shader.uniforms.uNightStrength = uNightStrength;
      shader.fragmentShader = 'uniform float uNightStrength;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
          float offsetY = vMapUv.y - 0.43;
          float glow = 0.18 + 0.82 * exp(-13.0 * offsetY * offsetY);
          vec3 warmLinen = diffuseColor.rgb * vec3(1.38, 0.79, 0.35);
          outgoingLight = mix(outgoingLight, outgoingLight * 0.24 + warmLinen * glow, uNightStrength);
          #include <opaque_fragment>
        `,
      );
    };
    // Foot diameter and seam height estimated from the owner's front view.
    for (const [radius, bottom, h] of [[.0875, 0, .28], [.125, .28, .32]]) {
      const wall = new THREE.CylinderGeometry(radius, radius, h, 64, 1, true);
      const shell = new THREE.Mesh(wall, linen);
      shell.position.y = bottom + h / 2;
      shell.castShadow = shell.receiveShadow = true;
      lamp.add(shell);
      for (const y of [bottom + .001, bottom + h - .001]) {
        const seam = new THREE.Mesh(new THREE.TorusGeometry(radius - .001, .001, 8, 64), trim);
        seam.rotation.x = Math.PI / 2;
        seam.position.y = y;
        lamp.add(seam);
      }
    }
    // Keep the lid softly lit like the upper rim, without a third hotspot.
    const lid = new THREE.CircleGeometry(.124, 64);
    const uv = lid.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, .90 + .10 * uv.getY(i));
    const diffuser = new THREE.Mesh(lid, linen);
    diffuser.rotation.x = -Math.PI / 2;
    diffuser.position.y = .597;
    lamp.add(diffuser);
    return lamp;
  },
};

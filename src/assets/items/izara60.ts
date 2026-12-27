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
    // The two diffusers have separate centres of light, visible through the weave.
    const glow = new THREE.ShaderMaterial({
      uniforms: { uNightStrength: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        varying float vHeight;
        void main() {
          vHeight = uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        uniform float uNightStrength;
        varying float vHeight;
        void main() {
          float d = vHeight - .43;
          float strength = .32 + .68 * exp(-12. * d * d);
          gl_FragColor = vec4(1., .73, .43, strength * uNightStrength);
          #include <colorspace_fragment>
        }`,
    });
    registerNightShader?.(glow);
    // Foot diameter and seam height estimated from the owner's front view.
    for (const [radius, bottom, h] of [[.0875, 0, .28], [.125, .28, .32]]) {
      const wall = new THREE.CylinderGeometry(radius, radius, h, 64, 1, true);
      const shell = new THREE.Mesh(wall, linen);
      shell.position.y = bottom + h / 2;
      shell.castShadow = shell.receiveShadow = true;
      const light = new THREE.Mesh(wall, glow);
      light.position.copy(shell.position);
      lamp.add(shell, light);
      for (const y of [bottom + .001, bottom + h - .001]) {
        const seam = new THREE.Mesh(new THREE.TorusGeometry(radius - .001, .001, 8, 64), trim);
        seam.rotation.x = Math.PI / 2;
        seam.position.y = y;
        lamp.add(seam);
      }
    }
    const diffuser = new THREE.Mesh(new THREE.CircleGeometry(.124, 64), linen);
    diffuser.rotation.x = -Math.PI / 2;
    diffuser.position.y = .597;
    lamp.add(diffuser);
    const topGlow = new THREE.Mesh(diffuser.geometry, glow);
    topGlow.rotation.copy(diffuser.rotation);
    topGlow.position.copy(diffuser.position);
    lamp.add(topGlow);
    return lamp;
  },
};

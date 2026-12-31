import * as THREE from 'three';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

// Stretch a circular frustum between two semicircular end caps.
function linearProfile(span: number, bottom: number, top: number, height: number) {
  const shape = new THREE.Shape();
  const half = span / 2;
  shape.absarc(half, 0, bottom, -Math.PI / 2, Math.PI / 2, false);
  shape.absarc(-half, 0, bottom, Math.PI / 2, 1.5 * Math.PI, false);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < height / 2) continue;
    const x = p.getX(i);
    const center = Math.sign(x) * half;
    p.setX(i, center + (x - center) * top / bottom);
    p.setZ(i, p.getZ(i) * top / bottom);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export const muutoLinearPrefab: AssetPrefabDefinition = {
  prefabId: 'muuto_linear_white',
  defaultLabel: 'Muuto Linear L169 · matwit',
  defaultDimensions: {
    width: cm(169.2, 'verified_drawing', 'Muuto Linear Pendant Lamp L169'),
    depth: cm(10.7, 'verified_drawing', 'Muuto Linear Pendant Lamp L169'),
    height: cm(78, 'calculated', '260 cm plafond − 97 cm blad − 85 cm vrije ruimte'),
  },
  build3D: ({ width, depth, height, getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: '#faf9f5', roughness: 0.88 });
    const radius = depth / 2;
    const span = width - depth;
    const shell = new THREE.Mesh(linearProfile(span, radius, radius - 0.013, 0.051), white);
    shell.position.y = 0.003;
    const diffuser = new THREE.Mesh(
      linearProfile(span, radius - 0.005, radius - 0.004, 0.003),
      getMat('garden_lamp_glow'),
    );
    group.add(shell, diffuser);
    // Five samples along the diffuser spread the light across the island.
    for (let i = -2; i <= 2; i++) {
      registerEmitter?.({ anchor: diffuser, offset: [i * width / 5, -.01, 0],
        lumens: 1880 / 5, halfAngle: 52, reach: 2.8, kelvin: 3000 });
    }

    for (const side of [-1, 1]) {
      const x = side * span / 2;
      const capHeight = side === 1 ? 0.056 : 0.015;
      const capRadius = side === 1 ? 0.045 : 0.009;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(capRadius, capRadius, capHeight, 32), white);
      cap.position.set(x, height - capHeight / 2, 0);
      const length = height - capHeight - 0.054;
      const r = side === 1 ? 0.003 : 0.0015;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 12), white);
      cord.position.set(x, 0.054 + length / 2, 0);
      group.add(cap, cord);
    }

    return group;
  },
};

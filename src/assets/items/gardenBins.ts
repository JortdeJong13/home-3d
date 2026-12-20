import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { m } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Ontwerpmaat voor twee kliko’s van circa 240 liter';

export const gardenBins: AssetPrefabDefinition = {
  prefabId: 'garden_bins',
  defaultLabel: 'Twee kliko’s bij de tuinpoort',
  defaultDimensions: {
    width: m(1.261, 'assumed', source),
    depth: m(0.7125, 'assumed', source),
    height: m(1.056, 'assumed', source),
  },
  build3D() {
    const root = new THREE.Group();
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const graphite = matte('#4f5556');
    const rubber = matte('#323738');
    const sage = matte('#607e60');
    const box = (mat: THREE.Material, w: number, h: number, d: number,
      x: number, y: number, z: number, radius = 0) => {
      const geo = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      root.add(mesh);
      return mesh;
    };

    for (const side of [-1, 1]) {
      const x = side * 0.3375;
      // Tapered moulded body with the pull bar facing the lawn.
      const body = box(graphite, 0.55, 0.935, 0.59, x, 0.5075, -0.04425, 0.035);
      const vertices = body.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const scale = 1 + (vertices.getY(i) - 0.4675) * 0.14;
        vertices.setX(i, vertices.getX(i) * scale);
        vertices.setZ(i, vertices.getZ(i) * scale);
      }
      body.geometry.computeVertexNormals();
      box(graphite, 0.58, 0.043, 0.68, x, 0.972, -0.01625, 0.012);
      const lid = side < 0 ? sage : graphite;
      box(lid, 0.585, 0.049, 0.68, x, 1.017, -0.01625, 0.018);
      box(graphite, 0.54, 0.035, 0.035, x, 0.986, 0.33875, 0.017);
      for (const sign of [-1, 1]) {
        box(lid, 0.045, 0.024, 0.49, x + sign * 0.18, 1.044, -0.01825, 0.011);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.052, 24), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x + sign * 0.267, 0.1, 0.22975);
        root.add(wheel);
      }
    }
    return root;
  },
};

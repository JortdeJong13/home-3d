import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { m } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Ontwerpmaat voor twee kliko’s van circa 240 liter';

export const gardenBins: AssetPrefabDefinition = {
  prefabId: 'garden_bins',
  defaultLabel: 'Dubbele kliko-ombouw bij de tuinpoort',
  defaultDimensions: {
    width: m(1.44, 'assumed', source),
    depth: m(0.88, 'assumed', source),
    height: m(1.12, 'assumed', source),
  },
  build3D({ getMat, registerInteractiveDoor }) {
    const root = new THREE.Group();
    const timber = getMat('plot_gate_timber');
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const graphite = matte('#4f5556');
    const rubber = matte('#323738');
    const sage = matte('#607e60');
    const box = (parent: THREE.Group, mat: THREE.Material, w: number, h: number, d: number,
      x: number, y: number, z: number, radius = 0) => {
      const geo = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // Open top for lid access, with a threshold-free opening for each bin.
    for (const x of [-0.675, 0, 0.675]) {
      for (const z of [-0.395, 0.354]) box(root, timber, 0.05, 1.12, 0.05, x, 0.56, z);
    }
    for (let i = 0; i < 10; i++) {
      box(root, timber, 1.4, 0.094, 0.02, 0, 0.079 + i * 0.11, -0.43);
    }
    for (const side of [-1, 1]) {
      const x = side * 0.3375;
      for (let i = 0; i < 10; i++) {
        box(root, timber, 0.02, 0.094, 0.82, side * 0.71, 0.079 + i * 0.11, -0.03);
      }
      box(root, timber, 0.07, 0.02, 0.82, side * 0.685, 1.11, -0.03);

      const door = new THREE.Group();
      door.position.set(side * 0.697, 0, 0.395);
      root.add(door);
      for (const offset of [0.045, 0.648]) {
        box(door, timber, 0.04, 1.084, 0.016, -side * offset, 0.569, -0.007);
      }
      for (let i = 0; i < 10; i++) {
        box(door, timber, 0.69, 0.094, 0.02, -side * 0.345, 0.079 + i * 0.11, 0.011);
      }
      box(door, rubber, 0.113, 0.022, 0.024, -side * 0.588, 0.959, 0.033, 0.005);
      const trigger = box(root, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
        0.69, 1.08, 0.02, side * 0.352, 0.57, 0.427);
      trigger.userData.isInteractiveTrigger = true;
      registerInteractiveDoor?.({
        subId: side < 0 ? 'left' : 'right',
        pivots: [{ group: door, closedAngle: 0, currentAngle: 0, openAngle: side * Math.PI / 2 }],
        triggerMeshes: [trigger],
      });

      // Tapered moulded body with the wheel axle and pull bar facing the door.
      const body = box(root, graphite, 0.55, 0.935, 0.59, x, 0.5075, -0.05, 0.035);
      const vertices = body.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const scale = 1 + (vertices.getY(i) - 0.4675) * 0.14;
        vertices.setX(i, vertices.getX(i) * scale);
        vertices.setZ(i, vertices.getZ(i) * scale);
      }
      body.geometry.computeVertexNormals();
      box(root, graphite, 0.58, 0.043, 0.68, x, 0.972, -0.022, 0.012);
      const lid = side < 0 ? sage : graphite;
      box(root, lid, 0.585, 0.049, 0.68, x, 1.017, -0.022, 0.018);
      box(root, graphite, 0.54, 0.035, 0.035, x, 0.986, 0.333, 0.017);
      for (const sign of [-1, 1]) {
        box(root, lid, 0.045, 0.024, 0.49, x + sign * 0.18, 1.044, -0.024, 0.011);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.052, 24), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x + sign * 0.267, 0.1, 0.224);
        root.add(wheel);
      }
    }
    return root;
  },
};

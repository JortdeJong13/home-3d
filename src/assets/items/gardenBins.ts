import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { m } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Ontwerpmaat voor de houten ombouw met twee kliko’s van circa 240 liter';

export const gardenBins: AssetPrefabDefinition = {
  prefabId: 'garden_bins',
  defaultLabel: 'Houten kliko-ombouw langs de oprit',
  defaultDimensions: {
    width: m(1.36, 'assumed', source),
    depth: m(0.84, 'assumed', source),
    height: m(1.11, 'assumed', source),
  },
  build3D({ getMat, registerInteractiveDoor }) {
    const wood = getMat('plot_gate_timber');
    const root = new THREE.Group();
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const graphite = matte('#4f5556');
    const rubber = matte('#323738');
    const sage = matte('#607e60');
    const box = (mat: THREE.Material, w: number, h: number, d: number,
      x: number, y: number, z: number, radius = 0, parent = root) => {
      const geo = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const trigger = (x: number, y: number, z: number, height: number, depth: number) => {
      const hit = box(invisible, 0.665, height, depth, x, y, z);
      hit.userData.isInteractiveTrigger = true;
      return hit;
    };

    // Slim corner posts, a solid back and matching horizontal slats on the ends and doors.
    box(wood, 1.30, 1.025, 0.018, 0, 0.5625, -0.399);
    for (const side of [-1, 1]) {
      const x = side * 0.33;
      for (const z of [-0.373, 0.35]) box(wood, 0.034, 1.075, 0.034, side * 0.649, 0.5375, z);
      const door = new THREE.Group();
      door.position.set(side * 0.668, 0, 0.39);
      root.add(door);
      for (const offset of [0.048, 0.618]) {
        box(wood, 0.035, 1.042, 0.016, -side * offset, 0.548, -0.012, 0, door);
      }
      for (let i = 0; i < 13; i++) {
        const y = 0.063 + i * 0.081;
        box(wood, 0.014, 0.074, 0.78, side * 0.673, y, -0.02);
        box(wood, 0.664, 0.074, 0.018, -side * 0.332, y, 0.005, 0, door);
      }
      box(rubber, 0.108, 0.018, 0.016, -side * 0.575, 0.954, 0.022, 0.004, door);
      registerInteractiveDoor?.({
        subId: 'door_' + side,
        pivots: [{ group: door, closedAngle: 0, currentAngle: 0, openAngle: side * Math.PI / 2 }],
        triggerMeshes: [trigger(x, 0.55, 0.41, 1.05, 0.02)],
      });

      // The top panels lift independently, hinged along the hedge.
      const cover = new THREE.Group();
      cover.position.set(side * 0.342, 1.095, -0.42);
      root.add(cover);
      box(wood, 0.676, 0.03, 0.84, 0, 0, 0.42, 0.004, cover);
      registerInteractiveDoor?.({
        subId: 'cover_' + side,
        pivots: [{ group: cover, closedAngle: 0, currentAngle: 0, openAngle: -Math.PI * 0.46,
          onUpdate: angle => { cover.rotation.x = angle; } }],
        triggerMeshes: [trigger(side * 0.342, 1.105, 0, 0.01, 0.83)],
      });

      // Tapered moulded body with the pull bar facing the driveway.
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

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

    const gap = 0.01;
    const pitch = 0.081;
    for (let i = 0; i < 13; i++) {
      box(wood, 1.332, pitch - gap, 0.018, 0, 0.063 + i * pitch, -0.399);
    }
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
        const y = 0.063 + i * pitch;
        box(wood, 0.014, pitch - gap, 0.78, side * 0.673, y, -0.02);
        if (i !== 11) {
          box(wood, 0.664, pitch - gap, 0.018, -side * 0.332, y, 0.005, 0, door);
          continue;
        }
        // Cut a 110 × 30 mm finger slot clear of the vertical brace behind the slat.
        const slat = new THREE.Shape();
        const halfH = (pitch - gap) / 2;
        slat.moveTo(-0.332, -halfH);
        slat.lineTo(-0.332, halfH);
        slat.lineTo(0.332, halfH);
        slat.lineTo(0.332, -halfH);
        slat.closePath();
        const slot = new THREE.Path();
        const cx = -side * (0.53 - 0.332);
        slot.absarc(cx + 0.04, 0, 0.015, -Math.PI / 2, Math.PI / 2, false);
        slot.absarc(cx - 0.04, 0, 0.015, Math.PI / 2, 3 * Math.PI / 2, false);
        slot.closePath();
        slat.holes.push(slot);
        const grip = new THREE.Mesh(new THREE.ExtrudeGeometry(slat, {
          depth: 0.018, bevelEnabled: false, curveSegments: 8,
        }), wood);
        grip.position.set(-side * 0.332, y, -0.004);
        door.add(grip);
      }
      registerInteractiveDoor?.({
        subId: 'door_' + side,
        pivots: [{ group: door, closedAngle: 0, currentAngle: 0, openAngle: side * Math.PI / 2 }],
        triggerMeshes: [trigger(x, 0.55, 0.41, 1.05, 0.02)],
      });

      // Each pair rotates about its own two hinge lines on the hedge side.
      const cover = new THREE.Group();
      cover.position.set(side * 0.342, 1.095, -0.42);
      root.add(cover);
      const plankDepth = (0.84 - 9 * gap) / 10;
      for (let i = 0; i < 10; i++) {
        box(wood, 0.674, 0.03, plankDepth, 0, 0, plankDepth / 2 + i * (plankDepth + gap), 0.002, cover);
      }
      for (const sign of [-1, 1]) {
        box(wood, 0.03, 0.018, 0.77, sign * 0.26, -0.024, 0.42, 0, cover);
      }
      const lid = new THREE.Group();
      lid.position.set(x, 1.017, -0.33875);
      root.add(lid);
      const plastic = side < 0 ? sage : graphite;
      box(plastic, 0.585, 0.049, 0.68, 0, 0, 0.355, 0.018, lid);
      for (const sign of [-1, 1]) {
        box(plastic, 0.045, 0.024, 0.49, sign * 0.18, 0.027, 0.357, 0.011, lid);
        box(plastic, 0.06, 0.04, 0.06, sign * 0.21, 0, 0.016, 0.009, lid);
      }

      // A flexible pull strap spans the changing distance between the two panels.
      const strap = new THREE.Group();
      root.add(strap);
      box(rubber, 0.024, 1, 0.005, 0, 0, 0, 0, strap);
      const upper = new THREE.Vector3();
      const lower = new THREE.Vector3();
      const lift = (angle: number) => {
        cover.rotation.x = lid.rotation.x = angle;
        upper.set(x - cover.position.x, -0.015, 0.7175).applyQuaternion(cover.quaternion).add(cover.position);
        lower.set(0, 0.0245, 0.63625).applyQuaternion(lid.quaternion).add(lid.position);
        strap.position.lerpVectors(lower, upper, 0.5);
        strap.scale.y = upper.distanceTo(lower);
        strap.rotation.x = Math.atan2(upper.z - lower.z, upper.y - lower.y);
      };
      lift(0);
      registerInteractiveDoor?.({
        subId: 'cover_' + side,
        pivots: [{ group: cover, closedAngle: 0, currentAngle: 0, openAngle: -Math.PI * 0.46, onUpdate: lift }],
        triggerMeshes: [trigger(side * 0.342, 1.105, 0, 0.01, 0.83)],
      });

      // The wheels and pull bar face the hedge. Leave the tub open under its moving lid.
      const shell = graphite.clone();
      shell.side = THREE.DoubleSide;
      const body = box(shell, 0.55, 0.935, 0.59, x, 0.5075, 0.04425, 0.035);
      // RoundedBoxGeometry has six equal, non-indexed face groups. Omit the +Y cap.
      const top = body.geometry.groups.find(group => group.materialIndex === 2)!;
      const indices = [];
      for (let i = 0; i < body.geometry.attributes.position.count; i++) {
        if (i < top.start || i >= top.start + top.count) indices.push(i);
      }
      body.geometry.clearGroups();
      body.geometry.setIndex(indices);
      const vertices = body.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i++) {
        const scale = 1 + (vertices.getY(i) - 0.4675) * 0.14;
        vertices.setX(i, vertices.getX(i) * scale);
        vertices.setZ(i, vertices.getZ(i) * scale);
      }
      body.geometry.computeVertexNormals();
      box(graphite, 0.54, 0.035, 0.035, x, 0.986, -0.33875, 0.017);
      for (const sign of [-1, 1]) {
        box(graphite, 0.056, 0.043, 0.68, x + sign * 0.262, 0.972, 0.01625, 0.009);
        box(graphite, 0.47, 0.043, 0.084, x, 0.972, 0.01625 + sign * 0.298, 0.009);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.052, 24), rubber);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x + sign * 0.267, 0.1, -0.22975);
        root.add(wheel);
      }
    }
    return root;
  },
};

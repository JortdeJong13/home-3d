import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Aangeleverde maattekening kantoorkast met zes greeploze fronten';
const insideWidth = cm(56, 'user_supplied', source).metres;
const insideDepth = cm(36, 'user_supplied', source).metres;

export const officeCabinet: AssetPrefabDefinition = {
  prefabId: 'office_cabinet',
  defaultLabel: 'Kantoorkast wit met matbeige deuren (120 × 42 × 193 cm)',
  defaultDimensions: {
    width: cm(120, 'user_supplied', source),
    depth: cm(42, 'user_supplied', source),
    height: cm(193, 'user_supplied', source),
  },
  build3D({ width, depth, height, registerInteractiveDoor }) {
    const body = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: .88 });
    const beige = new THREE.MeshStandardMaterial({ color: 0xcfc3b4, roughness: .91 });
    const recessed = new THREE.MeshStandardMaterial({ color: 0xdedbd4, roughness: .92 });
    const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    // Two white frames with a recessed base. Estimate the reveals and board
    // thicknesses from the photos, keeping the clear shelf dimensions fixed.
    const bay = width / 2;
    const side = (bay - insideWidth) / 2;
    const base = .01;
    const row = (height - base) / 3;
    const front = depth / 2;
    const doorThickness = .018;
    const caseDepth = depth - doorThickness - .002;
    const caseZ = (caseDepth - depth) / 2;
    const shelfZ = caseZ + (caseDepth - insideDepth) / 2;
    const gap = .003;
    const doorWidth = bay - gap;
    const doorHeight = row - gap;
    const doorGeo = new RoundedBoxGeometry(doorWidth, doorHeight, doorThickness, 1, .0012);
    const triggerGeo = new THREE.BoxGeometry(doorWidth, doorHeight, doorThickness);

    function board(w: number, h: number, d: number, x: number, y: number, z: number, mat = white) {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, .0008), mat);
      mesh.position.set(x, y, z);
      body.add(mesh);
    }

    for (const sign of [-1, 1]) {
      const x = sign * bay / 2;
      const mid = (height + base) / 2;
      const clearHeight = height - base - 2 * side;
      board(bay - .05, base, caseDepth - .05, x, base / 2, caseZ, recessed);
      for (const y of [base + side / 2, height - side / 2]) {
        board(bay, side, caseDepth, x, y, caseZ);
      }
      for (const edge of [-1, 1]) {
        board(side, clearHeight, caseDepth, x + edge * (bay - side) / 2, mid, caseZ);
      }
      board(insideWidth, clearHeight, .004, x, mid, shelfZ - insideDepth / 2 - .002, recessed);
      // One intermediate shelf behind each door and one at each horizontal seam.
      for (let i = 1; i < 6; i++) {
        board(insideWidth, .018, insideDepth, x, base + i * row / 2, shelfZ);
      }

      for (let i = 0; i < 3; i++) {
        const y = base + (i + .5) * row;
        const pivot = new THREE.Group();
        pivot.position.set(x + sign * doorWidth / 2, y, front);
        const face = new THREE.Mesh(doorGeo, beige);
        face.position.set(-sign * doorWidth / 2, 0, -doorThickness / 2);
        pivot.add(face);
        body.add(pivot);

        const trigger = new THREE.Mesh(triggerGeo, invisible);
        trigger.position.set(x, y, front - doorThickness / 2);
        trigger.userData.isInteractiveTrigger = true;
        body.add(trigger);
        registerInteractiveDoor?.({
          subId: `door_${sign < 0 ? 'left' : 'right'}_${i}`,
          pivots: [{ group: pivot, openAngle: sign * Math.PI / 2, closedAngle: 0, currentAngle: 0 }],
          triggerMeshes: [trigger, face],
        });
      }
    }
    return body;
  },
};

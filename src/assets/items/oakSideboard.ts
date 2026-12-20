import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';
import { getLightOakTextures } from './lightOakTextures';

const source = 'Aangeleverde maattekening vierdeurs dressoir';

export const oakSideboard: AssetPrefabDefinition = {
  prefabId: 'oak_sideboard',
  defaultLabel: 'Dressoir naturel eiken · 4 deuren (220,5 × 41,5 × 87,9 cm)',
  defaultDimensions: {
    width: cm(220.5, 'user_supplied', source),
    depth: cm(41.5, 'user_supplied', source),
    height: cm(87.9, 'user_supplied', source),
  },
  build3D({ width, depth, height, registerInteractiveDoor }) {
    const body = new THREE.Group();
    const { oakHorizMap, oakVertMap } = getLightOakTextures();
    // Match the median front colour in the reference crop to the shared oak map's midpoint.
    const tint = 0xbcb8b3; // #dac29e → #a18b6e before scene lighting
    const oak = (map: THREE.Texture, color = tint) =>
      new THREE.MeshStandardMaterial({ map, color, roughness: 0.9 });
    const horizontal = oak(oakHorizMap);
    const upright = oak(oakVertMap);
    const recess = oak(oakHorizMap, 0x897864);
    const steel = new THREE.MeshStandardMaterial({ color: 0xa39e94, roughness: 0.85 });
    const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    function panel(parent: THREE.Group, mat: THREE.Material, w: number, h: number, d: number,
                   x: number, y: number, z: number) {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 1, 0.0012), mat);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }

    const base = 0.116;
    const bay = 0.532;
    const stile = (width - 4 * bay) / 5;
    const board = (height - base - 0.369 - 0.349) / 3;
    const bottom = base + board;
    const top = height - board;
    const shelfY = bottom + 0.369 + board / 2;
    const front = depth / 2;
    const back = 0.004;
    const inside = 0.394;
    const doorZ = -front + back + inside;
    const thickness = front - doorZ - 0.001;

    // Inset slab feet and longitudinal stretcher visible under the case.
    const footX = width / 2 - 0.112;
    for (const sign of [-1, 1]) {
      panel(body, upright, stile, base, depth - 0.032, sign * footX, base / 2, 0);
    }
    panel(body, horizontal, 2 * footX - stile, base - 0.006, stile, 0, base / 2 + 0.003, -0.024);
    for (const y of [base + board / 2, height - board / 2]) {
      panel(body, horizontal, width, board, depth, 0, y, 0);
    }
    for (let i = 0; i <= 4; i++) {
      const x = -width / 2 + stile / 2 + i * (bay + stile);
      panel(body, upright, stile, top - bottom, depth, x, (top + bottom) / 2, 0);
    }

    const reveal = 0.002;
    const doorW = bay - 2 * reveal;
    const doorH = top - bottom - 2 * reveal;
    const mid = (top + bottom) / 2;
    const grip = 0.018;
    const faceH = (doorH - grip) / 2;
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * (bay + stile);
      panel(body, horizontal, bay, top - bottom, back, x, mid, -front + back / 2);
      // Leave room for the joining strip on the back of each split front.
      const shelfD = inside - 0.012;
      panel(body, horizontal, bay, board, shelfD, x, shelfY, -front + back + shelfD / 2);

      const direction = i < 2 ? 1 : -1;
      const offset = direction * doorW / 2;
      const pivot = new THREE.Group();
      pivot.position.set(x - offset, mid, doorZ + thickness);
      body.add(pivot);
      const faces = [];
      for (const sign of [-1, 1]) {
        const face = panel(pivot, horizontal, doorW, faceH, thickness,
          offset, sign * (faceH + grip) / 2, -thickness / 2);
        // Sample a different part of the shared grain on every front.
        const uv = face.geometry.getAttribute('uv');
        for (let v = 0; v < uv.count; v++) {
          uv.setXY(v, uv.getX(v) + i * 0.27, uv.getY(v) + sign * 0.16 + i * 0.31);
        }
        faces.push(face);
        panel(pivot, steel, 0.025, 0.044, 0.009,
          direction * 0.018, sign * (doorH / 2 - 0.061), -thickness - 0.0045);
      }
      panel(pivot, recess, doorW - 0.016, 0.09, 0.008, offset, 0, -thickness - 0.004);
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, thickness), invisible);
      trigger.position.set(x, mid, doorZ + thickness / 2);
      trigger.userData.isInteractiveTrigger = true;
      body.add(trigger);
      registerInteractiveDoor?.({
        subId: 'door_' + i,
        pivots: [{ group: pivot, openAngle: -direction * Math.PI / 2, closedAngle: 0, currentAngle: 0 }],
        triggerMeshes: [trigger, ...faces],
      });
    }
    return body;
  },
};

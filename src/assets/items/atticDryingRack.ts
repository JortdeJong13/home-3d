import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

export const atticDryingRackPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_drying_rack',
  defaultLabel: 'Opklapbaar wanddroogrek • 8 stangen',
  defaultDimensions: {
    width: cm(72, 'assumed', 'Wandrek met acht droogstangen'),
    height: cm(55, 'assumed', 'Ingeklapt van 60 tot 115 cm boven de vloer'),
    depth: cm(7, 'assumed', 'Ingeklapt inclusief scharnierhuizen'),
  },
  build3D({ registerInteractiveDoor }) {
    const rack = new THREE.Group();
    const frame = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: '#f6f4ee', roughness: 0.88 });
    const alloy = new THREE.MeshStandardMaterial({ color: '#c4c6c5', roughness: 0.85, metalness: 0.05 });
    const inset = new THREE.MeshStandardMaterial({ color: '#898e8f', roughness: 0.9 });
    const moving: THREE.Mesh[] = [];
    function part(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material,
      x: number, y: number, z: number) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      if (parent === frame) moving.push(mesh);
      return mesh;
    }
    function bar(parent: THREE.Group, x: number, z: number, length: number, radius: number,
      material: THREE.Material) {
      part(parent, new THREE.CylinderGeometry(radius, radius, length, 20), material, x, 0, z)
        .rotation.z = Math.PI / 2;
    }

    // Local +Z points into the room. The free edge hangs down when folded.
    const closedAngle = Math.PI / 2;
    frame.position.set(0, 0.5, 0.005);
    frame.rotation.x = closedAngle;
    rack.add(frame);
    for (const sign of [-1, 1]) {
      const x = sign * 0.33;
      part(rack, new RoundedBoxGeometry(0.06, 0.15, 0.017, 2, 0.005), white, x, 0.475, -0.0265);
      for (const y of [0.42, 0.537]) {
        part(rack, new THREE.CylinderGeometry(0.004, 0.004, 0.002, 12), alloy, x, y, -0.017)
          .rotation.x = Math.PI / 2;
      }
      // Fixed hinge cheeks straddle the moving rail.
      for (const side of [-1, 1]) {
        const cheek = part(rack, new THREE.CylinderGeometry(0.03, 0.03, 0.014, 32),
          white, x + side * 0.020, 0.5, 0.005);
        cheek.rotation.z = Math.PI / 2;
      }
      const pin = part(rack, new THREE.CylinderGeometry(0.011, 0.011, 0.058, 24),
        alloy, x, 0.5, 0.005);
      pin.rotation.z = Math.PI / 2;
      part(frame, new RoundedBoxGeometry(0.024, 0.028, 0.504, 2, 0.006),
        white, x, 0, 0.238);
      part(frame, new RoundedBoxGeometry(0.018, 0.002, 0.045, 2, 0.001),
        inset, x, 0.014, 0.038);
    }
    for (let i = 0; i < 8; i++) bar(frame, 0, 0.052 + i * 0.056, 0.636, 0.006, white);
    part(frame, new RoundedBoxGeometry(0.684, 0.028, 0.022, 2, 0.006), white, 0, 0, 0.489);

    // Keep the folded footprint selectable even between the rods and during rotation.
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.684, 0.5, 0.028),
      new THREE.MeshBasicMaterial({ visible: false }));
    trigger.position.set(0, 0.25, 0.005);
    trigger.userData.isInteractiveTrigger = true;
    rack.add(trigger);
    // Cover the gaps between rods at every opening angle as well.
    const movingTrigger = trigger.clone();
    movingTrigger.rotation.x = Math.PI / 2;
    movingTrigger.position.set(0, 0, 0.25);
    frame.add(movingTrigger);
    registerInteractiveDoor?.({
      triggerMeshes: [trigger, movingTrigger, ...moving],
      pivots: [{ group: frame, closedAngle, currentAngle: closedAngle, openAngle: 0,
        onUpdate: angle => { frame.rotation.x = angle; } }],
    });
    return rack;
  },
};

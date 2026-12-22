import * as THREE from 'three';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

// VK-06 locates wm left of the rear window. The actual penetrations are unmeasured.
export const atticWashingConnectionCenter: [number, number] = [2.410, -9.992];

export const atticWashingConnectionPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_washing_connection',
  defaultLabel: 'Wasmachine · muurkraan en sifon achter de machine',
  defaultDimensions: {
    width: cm(42.8, 'assumed', 'Muurkraan en standpijp achter de wasmachine'),
    depth: cm(12, 'assumed', 'Uitsteek kraan en beluchter vanaf wand'),
    height: cm(75, 'assumed', 'Kraan en afvoer onder het werkblad'),
  },

  build3D: ({ width, depth, height }) => {
    const group = new THREE.Group();
    const backZ = -depth / 2;
    const frontZ = depth / 2;
    const fromLeft = (offset: number) => -width / 2 + offset;
    const elbowedPipe = (
      name: string, coordinates: [number, number, number][], radius: number,
      bend: number, material: THREE.MeshStandardMaterial,
    ) => {
      const points = coordinates.map(([x, y, z]) => new THREE.Vector3(fromLeft(x), y, backZ + z));
      const path = new THREE.CurvePath<THREE.Vector3>();
      let previous = points[0];
      for (let i = 1; i < points.length - 1; i++) {
        const corner = points[i];
        const before = corner.clone().addScaledVector(points[i - 1].clone().sub(corner).normalize(), bend);
        const after = corner.clone().addScaledVector(points[i + 1].clone().sub(corner).normalize(), bend);
        path.add(new THREE.LineCurve3(previous, before));
        path.add(new THREE.QuadraticBezierCurve3(before, corner, after));
        previous = after;
      }
      path.add(new THREE.LineCurve3(previous, points[points.length - 1]));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 144, radius, 12, false), material);
      mesh.name = name;
      group.add(mesh);
    };

    const copperMat = new THREE.MeshStandardMaterial({
      color: '#b87654', // Soft matte architectural copper
      roughness: 0.56,
      metalness: 0.35,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#cfd4d9',
      roughness: 0.36,
      metalness: 0.55,
    });
    const pvcWhiteMat = new THREE.MeshStandardMaterial({
      color: '#f2f0ea',
      roughness: 0.84,
      metalness: 0.0,
    });
    const pvcCollarMat = new THREE.MeshStandardMaterial({
      color: '#dcd8cf',
      roughness: 0.88,
      metalness: 0.0,
    });
    const knobBlueDarkMat = new THREE.MeshStandardMaterial({
      color: '#2d3b4d', // Dark blue-charcoal tap handwheel matching HomeDNA photo
      roughness: 0.72,
      metalness: 0.05,
    });

    // Keep the assumed floor inlet at X 2.28 and offset the riser clear of the wm socket.
    const tapOffset = 0.024;
    const pipeX = fromLeft(tapOffset);
    const tapY = 0.70;
    elbowedPipe('Koudwater · vloerdoorvoer naar muurplaat', [
      [0.084, 0, 0.018], [0.084, 0.10, 0.018],
      [tapOffset, 0.16, 0.018], [tapOffset, tapY, 0.018],
    ], 0.0075, 0.025, copperMat);

    // Wall plate elbow (muurplaat) flush on wall
    const wallPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.022, 0.012, 16),
      chromeMat
    );
    wallPlate.rotation.x = Math.PI / 2;
    wallPlate.position.set(pipeX, tapY, backZ + 0.006);
    group.add(wallPlate);

    // Chrome horizontal tap body protruding forward
    const bodyLen = 0.092;
    const tapBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, bodyLen, 14),
      chromeMat
    );
    tapBody.rotation.x = Math.PI / 2;
    tapBody.position.set(pipeX, tapY, backZ + 0.010 + bodyLen / 2);
    group.add(tapBody);

    // Downward threaded hose spout + integrated check-valve aerator (beluchter)
    const spoutZ = frontZ - 0.024;
    const spout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.010, 0.012, 0.044, 14),
      chromeMat
    );
    spout.position.set(pipeX, tapY - 0.024, spoutZ);
    group.add(spout);

    // Top stem + dark blue-charcoal handwheel (reaches exact `height` and `frontZ`)
    const knobStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.026, 12),
      chromeMat
    );
    knobStem.position.set(pipeX, tapY + 0.018, frontZ - 0.024);
    group.add(knobStem);

    const wheelY = tapY + 0.038;
    const handwheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.020, 0.024, 12), // Compact lobed wheel
      knobBlueDarkMat
    );
    handwheel.position.set(pipeX, wheelY, frontZ - 0.024);
    group.add(handwheel);

    // A compact trap connects the standpipe to the original floor stub at X 2.44.
    const drainZ = 0.039;
    const standpipe = width - 0.024;
    elbowedPipe('PVC · standpijp en sifon naar vloerdoorvoer', [
      [0.244, 0, drainZ], [0.244, 0.30, drainZ],
      [0.324, 0.30, drainZ], [0.324, 0.166, drainZ],
      [standpipe, 0.166, drainZ], [standpipe, height, drainZ],
    ], 0.020, 0.039, pvcWhiteMat);
    const drainCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.022, 0.022, 16, 1, true), pvcCollarMat,
    );
    drainCollar.position.set(fromLeft(standpipe), height - 0.011, backZ + drainZ);
    group.add(drainCollar);

    return group;
  },
};

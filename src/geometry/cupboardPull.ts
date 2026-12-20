import * as THREE from 'three';

export function cupboardPullFactory(whiteTreadMat: THREE.Material) {
  // Reference drawing in mm: 116 × 21 face, 27 projection, 96 centres.
  const outline = new THREE.Shape();
  outline.absarc(0, -47.5, 9.5, Math.PI, 2 * Math.PI, false);
  outline.absarc(0, 47.5, 9.5, 0, Math.PI, false);
  outline.closePath();
  const pullGeometry = new THREE.ExtrudeGeometry(outline, {
    depth: 5.5, bevelThickness: 1, bevelSize: 1, bevelSegments: 4, curveSegments: 12,
  });
  pullGeometry.translate(0, 0, 1).scale(0.001, 0.001, 0.001);
  const mountGeometry = new THREE.CylinderGeometry(0.006, 0.006, 0.0195, 20);

  return () => {
    const pull = new THREE.Mesh(pullGeometry, whiteTreadMat);
    pull.castShadow = pull.receiveShadow = true;
    for (const offset of [-0.048, 0.048]) {
      const mount = new THREE.Mesh(mountGeometry, whiteTreadMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.set(0, offset, 0.027 - 0.0195 / 2);
      mount.castShadow = true;
      pull.add(mount);
    }
    return pull;
  };
}

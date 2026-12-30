import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HouseSceneGroups } from '../geometry/houseBuilder';

// Bake only leaf transforms within the same parent. Moving the parent (floor,
// furniture, hinge or drawer) still moves the batch in its own local space.
export function batchMobileMeshes(house: HouseSceneGroups) {
  const independent = new Set(house.staggeredAssets.map(item => item.object));
  for (const door of house.doorManager.getDoors()) {
    for (const trigger of door.triggerMeshes) independent.add(trigger);
    for (const pivot of door.pivots) independent.add(pivot.group);
    for (const slide of door.slides ?? []) independent.add(slide.group);
  }

  for (const rocker of house.lighting.rockers) independent.add(rocker.mesh);
  for (const lamp of house.lighting.clickableLamps) independent.add(lamp);
  const batches = new Map<string, THREE.Mesh[]>();
  house.root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.InstancedMesh ||
        !mesh.visible || mesh.children.length || independent.has(mesh) ||
        !(mesh.material instanceof THREE.MeshStandardMaterial) || mesh.material.transparent ||
        mesh.userData.skipEdgeBlurDepth || mesh.geometry.drawRange.count !== Infinity) return;
    mesh.updateMatrix();
    if (mesh.matrix.determinant() <= 0) return;
    const key = [mesh.parent!.id, mesh.material.id, mesh.userData.id, mesh.castShadow,
      mesh.receiveShadow, mesh.renderOrder, mesh.layers.mask, mesh.userData.isStairTread, !!mesh.geometry.index,
      ...Object.keys(mesh.geometry.attributes).sort()].join('|');
    const siblings = batches.get(key);
    if (siblings) siblings.push(mesh);
    else batches.set(key, [mesh]);
  });

  const removed = new Set<THREE.Mesh>();
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const geometry = mergeGeometries(meshes.map(m => m.geometry.clone().applyMatrix4(m.matrix)));
    if (!geometry) continue;
    const [first, ...rest] = meshes;
    first.geometry = geometry;
    first.position.setScalar(0);
    first.quaternion.identity();
    first.scale.setScalar(1);
    first.updateMatrix();
    for (const mesh of rest) {
      mesh.removeFromParent();
      removed.add(mesh);
    }
  }
  house.meshRegistry = house.meshRegistry.filter(entry => !removed.has(entry.mesh));
}

// Prepare hidden floors in assembly order. Yield between uploads and compiles
// so the animation loop can suspend this work as soon as the user interacts.
export function* warmMobileFloors(house: HouseSceneGroups, renderer: THREE.WebGLRenderer,
  compile: (mesh: THREE.Mesh) => void) {
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  for (const floor of [house.groundGroup, house.firstGroup, house.secondGroup, house.roofGroup]) {
    const meshes: THREE.Mesh[] = [];
    floor.traverse(obj => {
      if (obj instanceof THREE.Mesh && !obj.children.length && !Array.isArray(obj.material) &&
          !materials.has(obj.material)) {
        materials.add(obj.material);
        meshes.push(obj);
      }
    });
    for (const mesh of meshes) {
      compile(mesh);
      yield;
      for (const value of Object.values(mesh.material)) {
        if (value instanceof THREE.DataTexture && !textures.has(value)) {
          textures.add(value);
          renderer.initTexture(value);
          yield;
        }
      }
    }
  }
}

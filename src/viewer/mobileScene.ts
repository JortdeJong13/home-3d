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

// The maquette draws into a linear render target. Binnenkijken draws to
// the screen, which needs a second set of tone-mapped shader programs.
// Prepare both in small steps and upload shared textures only once.
export function* warmHouse(house: HouseSceneGroups, renderer: Pick<THREE.WebGLRenderer, 'initTexture'>,
  compileModel: (mesh: THREE.Mesh) => void, compileWalk: (mesh: THREE.Mesh) => void) {
  const ordinary = new Set<THREE.Material>(), instanced = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  for (const floor of [house.groundGroup, house.firstGroup, house.secondGroup, house.roofGroup, house.plotGroup]) {
    const meshes: THREE.Mesh[] = [];
    floor.traverse(obj => {
      if (!(obj instanceof THREE.Mesh) || obj.children.length || Array.isArray(obj.material) || !obj.material.visible) return;
      const seen = obj instanceof THREE.InstancedMesh ? instanced : ordinary;
      if (seen.has(obj.material)) return;
      seen.add(obj.material);
      meshes.push(obj);
    });
    for (const mesh of meshes) {
      compileWalk(mesh);
      yield;
      if (floor !== house.plotGroup) {
        compileModel(mesh);
        yield;
      }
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

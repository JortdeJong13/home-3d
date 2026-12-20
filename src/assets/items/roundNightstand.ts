import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';
import { createLivsonBoucle, getLivsonTextures } from './bedLivsonNo6';

// Rounded ends and a rolled upper lip on the continuous upholstered back.
function upholsteredBack(radius: number, height: number) {
  const bevel = 0.01;
  const mid = radius - 0.013;
  const half = 0.013 - bevel;
  const start = -Math.PI / 8;
  const end = Math.PI - start;
  const outline = new THREE.Shape();
  outline.absarc(0, 0, mid + half, start, end, false);
  outline.absarc(mid * Math.cos(end), mid * Math.sin(end), half, end, end + Math.PI, false);
  outline.absarc(0, 0, mid - half, end, start, true);
  outline.absarc(mid * Math.cos(start), mid * Math.sin(start), half, start + Math.PI, start + 2 * Math.PI, false);
  const bottom = 0.032;
  const shell = new THREE.ExtrudeGeometry(outline, {
    depth: height - bottom - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 6, curveSegments: 36,
  });
  shell.rotateX(-Math.PI / 2).translate(0, bottom + bevel, 0);
  shell.deleteAttribute('normal');
  shell.deleteAttribute('uv');
  const smooth = mergeVertices(shell);
  smooth.computeVertexNormals();
  const pos = smooth.getAttribute('position');
  const uv = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    uv.push(mid * Math.atan2(x, -z), pos.getY(i) + Math.hypot(x, z));
  }
  smooth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return smooth;
}

const diameter = cm(45, 'user_supplied', 'Diameter nachtkastje');
export const roundNightstandPrefab: AssetPrefabDefinition = {
  prefabId: 'round_nightstand',
  defaultLabel: 'Rond nachtkastje (Ø 45 × 55 cm)',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(55, 'user_supplied', 'Hoogte nachtkastje') },
  build3D({ width, height }) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(upholsteredBack(width / 2, height), createLivsonBoucle()));
    const wood = new THREE.MeshStandardMaterial({
      map: getLivsonTextures().oakMap, color: '#887f78', roughness: 0.88,
    });
    const black = new THREE.MeshStandardMaterial({ color: '#27252a', roughness: 0.92 });

    // Offset the discs toward the opening so the front edge reaches the full diameter.
    const radius = width / 2 - 0.0125;
    function disc(y: number, thickness: number, material: THREE.Material) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 80), material);
      mesh.position.set(0, y + thickness / 2, 0.0125);
      group.add(mesh);
    }
    // Shelf heights, plinth and reveal estimated from the reference photograph.
    disc(0, 0.050, black);
    disc(0.050, 0.008, black);
    disc(0.274, 0.019, wood);
    disc(height - 0.043, 0.019, wood);
    return group;
  },
};

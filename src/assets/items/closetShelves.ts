import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';
import { getLightOakTextures } from './lightOakTextures';

const source = 'Ontwerp inloopkast B33 met zes zwevende legplanken per zijwand';
const thickness = 0.03;
const count = 6;

export const closetShelves: AssetPrefabDefinition = {
  prefabId: 'closet_shelves',
  defaultLabel: 'Inloopkast · zes legplanken in licht eiken',
  defaultDimensions: {
    width: cm(149, 'assumed', source),
    depth: cm(40, 'user_supplied', 'Door gebruiker gekozen plankdiepte'),
    height: cm(183, 'assumed', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const board = new RoundedBoxGeometry(width, thickness, depth, 2, 0.003);
    const oak = new THREE.MeshStandardMaterial({
      map: getLightOakTextures().oakHorizMap,
      roughness: 0.9,
    });
    const pitch = (height - thickness) / (count - 1);
    for (let i = 0; i < count; i++) {
      const shelf = new THREE.Mesh(board, oak);
      shelf.position.y = thickness / 2 + i * pitch;
      group.add(shelf);
    }
    return group;
  },
};

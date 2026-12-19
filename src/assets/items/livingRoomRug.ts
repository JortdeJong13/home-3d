import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

// Trace the colour fields in the reference photo's original pixel coordinates.
function createRugMap() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 1450;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / 744, canvas.height / 1068);
  ctx.translate(-25, -56);
  ctx.fillStyle = '#f1dfc5';
  ctx.fillRect(24, 55, 746, 1070);

  const rightEdge = 'M434 55 C475 132 516 254 538 357 Q559 428 559 483';
  const arc = 'C593 757 476 987 274 1125';
  const band = 'M24 485 C290 494 480 502 538 357';
  function field(path: string, colour: string) {
    const shape = new Path2D(path + ' Z');
    ctx.fillStyle = colour;
    ctx.fill(shape);
    ctx.strokeStyle = 'rgba(107,73,43,0.18)';
    ctx.lineWidth = 1.4;
    ctx.stroke(shape);
  }

  field(rightEdge + ' ' + arc + ' H770 V55', '#d2b7a5');
  field(rightEdge + ' Q665 468 770 477 V55', '#9d918b');
  field('M434 55 H511 Q610 222 538 357 C516 254 475 132 434 55', '#ebd4bf');
  field(band + ' C516 254 475 132 434 55 H24', '#f5e7d9');
  field(band + ' Q559 428 559 483 C410 495 145 679 24 895', '#dab887');

  // Fine, deterministic pile with a soft tonal change along the length.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let seed = 55;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const variation = 32 * (seed / 4294967296 - .5) - 12 * i / pixels.data.length;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += variation;
  }
  ctx.putImageData(pixels, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export const livingRoomRug: AssetPrefabDefinition = {
  prefabId: 'living_room_rug',
  defaultLabel: 'Vloerkleed woonkamer – 200 × 290 cm',
  defaultDimensions: {
    width: cm(200, 'user_supplied', 'Breedte vloerkleed'),
    depth: cm(290, 'user_supplied', 'Lengte vloerkleed'),
    height: cm(1, 'assumed', 'Geschatte dikte inclusief pool'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const geometry = new RoundedBoxGeometry(width, height, depth, 2, .004);
    // Project the same weave across the rounded edges without repeating the motif.
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, .5 + position.getX(i) / width, .5 - position.getZ(i) / depth);
    }
    const rug = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      map: createRugMap(), roughness: .94,
    }));
    rug.position.y = height / 2;
    group.add(rug);
    return group;
  },
};

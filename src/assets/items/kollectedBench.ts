import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Kollected 000000001000462765, gelakt massief acaciahout. Detailmaten geschat uit de productfoto’s.';

function acacia() {
  // A continuous lengthwise grain across the rounded edges, with subtle differences between boards.
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let j = 0; j < 256; j++) {
    for (let i = 0; i < 256; i++) {
      const u = i / 256 * Math.PI * 2;
      const v = j / 256 * Math.PI * 2;
      const wave = v + .045 * Math.sin(u + 2 * v) + .018 * Math.sin(2 * u - 3 * v);
      const shade = Math.round(3 * Math.sin(9 * wave) + 2 * Math.sin(17 * wave + u)
        + [1, -2, 2, -1][Math.floor(j / 64)]);
      pixels.set([194 + shade, 142 + shade, 98 + shade, 255], (j * 256 + i) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, 256, 256);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: .84 });
}

export const kollectedBench: AssetPrefabDefinition = {
  prefabId: 'kollected_bench',
  defaultLabel: 'Kollected zitbank van bruin acaciahout',
  defaultDimensions: {
    width: cm(175, 'user_supplied', source),
    depth: cm(40, 'user_supplied', source),
    height: cm(45, 'user_supplied', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const wood = acacia();
    const dark = new THREE.MeshStandardMaterial({ color: 0x392b24, roughness: .91 });
    function add(geometry: THREE.BufferGeometry, x: number, y: number, z: number, material = wood) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Gently crowned ends, a slight belly along each long edge and a bevel underneath.
    const outline = new THREE.Shape();
    outline.moveTo(0, .198);
    for (const s of [1, -1]) {
      outline.bezierCurveTo(.36*s, .198*s, .68*s, .185*s, .804*s, .164*s);
      outline.bezierCurveTo(.845*s, .157*s, .873*s, .139*s, .873*s, 0);
      outline.bezierCurveTo(.873*s, -.139*s, .845*s, -.157*s, .804*s, -.164*s);
      outline.bezierCurveTo(.68*s, -.185*s, .36*s, -.198*s, 0, -.198*s);
    }
    const slab = new THREE.ExtrudeGeometry(outline, {
      depth: .024, bevelSize: .002, bevelThickness: .002, bevelSegments: 3, curveSegments: 16,
    }).rotateX(-Math.PI / 2);
    const p = slab.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const inset = Math.max(0, -p.getY(i)) / .002;
      const x = p.getX(i) * (1 - .009 * inset / .875);
      const z = p.getZ(i) * (1 - .009 * inset / .2);
      const y = p.getY(i) - .004 * inset;
      p.setXYZ(i, x, y, z);
      slab.attributes.uv.setXY(i, .5 + x / 1.76, .5 + (z + y * .2) / .42);
    }
    slab.computeVertexNormals();
    add(slab, 0, .424, 0);

    const pad = new THREE.CylinderGeometry(.013, .012, .006, 20);
    const plate = new RoundedBoxGeometry(.134, .014, .31, 3, .005);
    const bolt = new THREE.CylinderGeometry(.007, .006, .003, 12);
    for (const side of [-1, 1]) {
      const x = side * .56;
      add(plate, x, .425, 0);
      // Bow the two panels outwards and soften their narrow ends.
      const profile = new THREE.Shape();
      profile.moveTo(-.027, -.138);
      profile.quadraticCurveTo(.027, 0, -.027, .138);
      profile.bezierCurveTo(-.033, .152, -.004, .152, .001, .138);
      profile.quadraticCurveTo(.067, 0, .001, -.138);
      profile.bezierCurveTo(-.004, -.152, -.033, -.152, -.027, -.138);
      const leg = new THREE.ExtrudeGeometry(profile, {
        depth: .408, bevelSize: .002, bevelThickness: .002, bevelSegments: 3, curveSegments: 20,
      }).rotateX(-Math.PI / 2);
      if (side < 0) leg.rotateY(Math.PI);
      const vertices = leg.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        leg.attributes.uv.setXY(i, .27 + vertices.getY(i) / .9 + side * .18, .5 + vertices.getZ(i) / .32);
      }
      add(leg, x, .008, 0);
      for (const end of [-1, 1]) {
        add(pad, x + side * (.020 - .033 * (.108 / .138) ** 2), .003, end * .108, dark);
        for (const edge of [-1, 1]) add(bolt, x + edge * .051, .4165, end * .127, dark);
      }
    }
    group.scale.set(width / 1.75, height / .45, depth / .40);
    return group;
  },
};

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';
import { createNaturalOakFinish } from './lightOakTextures';

const source = 'Geschat uit de sfeerfoto ten opzichte van het dressoir van 220,5 cm.';
const V = THREE.Vector3;

function stoneware(color: number) {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const grain = Math.sin(i * 78.233) * 43758.5453;
    const value = 232 + Math.floor(24 * (grain - Math.floor(grain)));
    data.set([value, value, value, 255], i * 4);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 2);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ color, map, roughness: 0.94 });
}

function sprigs() {
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const positions: number[] = [];
  const colors: number[] = [];
  const palette = [0x74744b, 0x535933, 0x929063, 0x646b42].map(c => new THREE.Color(c));

  function branch(points: THREE.Vector3[], radius: number, count: number) {
    const curve = new THREE.CatmullRomCurve3(points);
    stems.push(new THREE.TubeGeometry(curve, 12, radius, 5, false));
    for (let i = 0; i < count; i++) {
      const t = 0.2 + 0.8 * ((i + 1) / count);
      const root = curve.getPointAt(t);
      const angle = i * 2.4 + count;
      const outward = new V(Math.cos(angle), 0, Math.sin(angle));
      const length = 0.019 + 0.005 * Math.sin(i * 4 + count) - 0.005 * t;
      const axis = curve.getTangentAt(t).addScaledVector(outward, 1.25).normalize();
      const side = axis.clone().cross(outward).normalize().multiplyScalar(length * 0.21);
      const mid = root.clone().addScaledVector(axis, length * 0.48);
      const tip = root.clone().addScaledVector(axis, length);
      const ridge = mid.clone().addScaledVector(outward, 0.002);
      const colour = palette[(i + count) % palette.length];
      for (const sign of [-1, 1]) {
        const edge = mid.clone().addScaledVector(side, sign);
        for (const p of [root, edge, ridge, ridge, edge, tip]) {
          positions.push(p.x, p.y, p.z);
          colors.push(colour.r, colour.g, colour.b);
        }
      }
    }
    return curve;
  }

  const main = branch([new V(0, .13, 0), new V(.004, .23, 0), new V(.024, .32, .003),
    new V(.049, .414, -.016), new V(.138, .48, -.028), new V(.16, .55, -.04)], .0017, 16);
  function shoot(t: number, x: number, y: number, z: number, count: number) {
    const start = main.getPointAt(t);
    const end = new V(x, y, z);
    branch([start, start.clone().lerp(end, .55).add(new V(-.009, .008, .006)), end], .0009, count);
  }
  shoot(.35, -.072, .51, .036, 12);
  shoot(.39, -.052, .35, -.07, 6);
  shoot(.49, .019, .456, .075, 8);
  shoot(.56, .108, .39, .041, 7);
  shoot(.64, .066, .5, -.083, 8);
  shoot(.74, .222, .466, -.01, 9);
  shoot(.83, .154, .52, .03, 6);
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  leaves.computeVertexNormals();
  group.add(new THREE.Mesh(leaves, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .88,
  })));
  group.add(new THREE.Mesh(mergeGeometries(stems), new THREE.MeshStandardMaterial({
    color: 0x69543a, roughness: .92,
  })));
  return group;
}

export const sideboardDecor: AssetPrefabDefinition = {
  prefabId: 'sideboard_decor',
  defaultLabel: 'Keramieken vazen met takjes en houten schaal',
  defaultDimensions: {
    width: cm(180, 'assumed', source),
    depth: cm(34, 'assumed', source),
    height: cm(56, 'assumed', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    // Revolve the cross-section from the foot, over the lip and down into the cavity (mm).
    function vessel(x: number, z: number, material: THREE.Material, profile: [number, number][]) {
      const path = profile.map(([r, y]) => new THREE.Vector2(r / 1000, y / 1000));
      const mesh = new THREE.Mesh(new THREE.LatheGeometry(path, 48), material);
      mesh.position.set(x, 0, z);
      group.add(mesh);
    }
    const largeX = -width / 2 + .09;
    vessel(largeX, -.018, stoneware(0xf1e4d1), [
      [0,0],[64,0],[69,2],[72,8],[73,26],[73,95],[72,111],[69,126],[63,139],
      [54,151],[42,160],[28,167],[23,172],[21,180],[21,197],[24,207],[24,210],
      [18,210],[16,197],[16,174],[21,166],[39,155],[53,143],[62,123],[66,96],[66,10],[0,10],
    ]);
    const greenery = sprigs();
    greenery.position.set(largeX, 0, -.018);
    group.add(greenery);
    vessel(largeX + .147, .021, stoneware(0xb39c82), [
      [0,0],[27,0],[32,5],[41,24],[48,46],[51,64],[50,83],[46,97],[36,114],
      [24,128],[20,134],[14,134],[15,127],[29,110],[40,93],[44,76],[41,48],[24,9],[0,9],
    ]);
    const wood = new THREE.MeshStandardMaterial({ ...createNaturalOakFinish(), color: 0xdaaf90 });
    vessel(width / 2 - depth / 2, 0, wood, [
      [0,0],[117,0],[122,2],[125,6],[137,11],[149,19],[158,28],[165,39],
      [169,49],[170,55],[169,57],[162,57],[159,50],[152,39],[143,31],[131,24],
      [114,19],[90,15],[52,12],[0,11],
    ]);
    const bounds = new THREE.Box3().setFromObject(group, true);
    greenery.scale.y = height / bounds.max.y;
    group.scale.x = width / (bounds.max.x - bounds.min.x);
    group.scale.z = depth / .34;
    for (const child of group.children) child.position.x -= (bounds.max.x + bounds.min.x) / 2;
    return group;
  },
};

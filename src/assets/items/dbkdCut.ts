import * as THREE from 'three';
import { m } from '../../model/units';
import type { AssetPrefabDefinition, PlacedAssetSpec } from '../assetTypes';
import { FLOOR_FINISH_TOP } from '../../model/houseData';

const V = THREE.Vector3;

// Heart-shaped blade, folded around the midrib with a slightly curled tip.
function blade(variegated: boolean) {
  const mesh = new THREE.PlaneGeometry(1, 1, 12, 16);
  const pos = mesh.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) * 2;
    const t = 0.5 - pos.getY(i);
    const lobes = Math.sin(Math.PI * Math.abs(u));
    const spread = Math.sqrt(t) * (1 - t) * (1.45 - t * 0.6);
    pos.setXYZ(i, u * spread, -t + 0.16 * lobes * (1 - t) ** 4,
      0.11 * Math.sin(Math.PI * t) - 0.16 * Math.abs(u) * spread - 0.08 * t ** 5);
    const stripe = variegated && Math.abs(u - 0.14 * Math.sin(6 * t)) < 0.24;
    const c = new THREE.Color(stripe ? 0xb5c56a : 0x527545);
    colors.push(...c.multiplyScalar(u === 0 ? 1.18 : 1).toArray());
  }
  mesh.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  return mesh;
}

function planter(large: boolean, variant: number) {
  const group = new THREE.Group();
  // DBKD Cut 625656-01 / 625657-01. Origin at the wall, level with the rim.
  const [radius, depth, h] = large ? [0.075, 0.10, 0.17] : [0.05, 0.07, 0.15];
  const profile = [
    [0, -h], [0.22 * radius, -h], [0.50 * radius, -h + radius * 0.075],
    [0.75 * radius, -h + radius * 0.22], [0.91 * radius, -h + radius * 0.45],
    [0.98 * radius, -h + radius * 0.72], [radius, -h + radius],
    [radius, -0.003], [radius - 0.002, 0], [radius - 0.005, 0],
    [radius - 0.007, -0.003], [radius - 0.007, -0.018], [0, -0.018],
  ];
  const pot = new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 64);
  const p = pot.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.max(0, p.getZ(i) + depth - radius));
  pot.computeVertexNormals();
  group.add(new THREE.Mesh(pot, new THREE.MeshStandardMaterial({ color: 0xc3ac92, roughness: 0.91 })));
  const soil = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.008, 48),
    new THREE.MeshStandardMaterial({ color: 0x504033, roughness: 0.94 }));
  soil.rotation.x = -Math.PI / 2;
  soil.scale.y = (depth / 2 - 0.006) / (radius - 0.008);
  soil.position.set(0, -0.016, depth / 2);
  group.add(soil);

  const stem = new THREE.MeshStandardMaterial({ color: 0x647941, roughness: 0.9 });
  const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.89 });
  const leaf = blade(variant === 1);
  function addLeaf(point: THREE.Vector3, angle: number, size: number, tilt: number) {
    const item = new THREE.Mesh(leaf, foliage);
    item.position.copy(point);
    item.scale.setScalar(size);
    item.rotation.set(tilt, 0.35 * Math.sin(angle * 3), angle, 'YXZ');
    group.add(item);
  }
  function vine(points: THREE.Vector3[]) {
    const curve = new THREE.CatmullRomCurve3(points);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.0014, 6), stem));
    return curve;
  }
  const root = new V(0, -0.016, depth / 2);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + variant;
    const tip = new V(Math.sin(a) * radius * 0.8, 0.036 + 0.024 * Math.cos(a), depth * 0.74);
    vine([root, tip.clone().multiplyScalar(0.65), tip]);
    addLeaf(tip, Math.sin(a) * 1.6 + (i % 2 ? 0.8 : -0.8), 0.065 + 0.01 * Math.cos(i), -0.46);
  }
  for (const side of [-1, 1]) {
    const length = (large ? 0.55 : 0.35) * (side === (variant === 0 ? -1 : 1) ? 1 : 0.56);
    const x = side * radius * 0.85;
    const z = depth + 0.025;
    const curve = vine([root, new V(x * 0.7, 0.036, depth), new V(x, 0, z),
      new V(x + 0.018, -length * 0.4, z), new V(x - 0.014, -length * 0.75, z),
      new V(x, -length, z)]);
    const count = Math.ceil(length / 0.044);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const point = curve.getPoint(0.4 + 0.6 * t);
      addLeaf(point, (i % 2 ? 1 : -1) * (0.95 - 0.55 * t), 0.08 - 0.032 * t, -0.3);
    }
  }
  return group;
}

// Keep the ceramic flush to the wall even when foliage changes the overall bounds.
export function wallPlant(variant: number, z: number, rimHeight: number) {
  const large = variant === 1;
  const model = planter(large, variant);
  const box = new THREE.Box3().setFromObject(model, true);
  const center = box.getCenter(new V());
  const size = box.getSize(new V());
  const source = 'DBKD Cut beige ' + (large ? 'Large 15 × 10 × 17 cm · Brasil' : 'Medium 10 × 7 × 15 cm · Scandens');
  const prefabId = 'dbkd_cut_' + variant;
  const prefab: AssetPrefabDefinition = {
    prefabId, defaultLabel: source,
    defaultDimensions: {
      width: m(size.x, 'calculated', source), height: m(size.y, 'calculated', source),
      depth: m(size.z, 'calculated', source),
    },
    build3D() {
      const group = new THREE.Group();
      const plant = model.clone();
      plant.position.set(-center.x, -box.min.y, -center.z);
      group.add(plant);
      return group;
    },
  };
  const placement: PlacedAssetSpec = {
    id: 'gf_keuken_' + prefabId, prefabId, floor: 'ground', rotationDeg: 90,
    positionXZ: [0.408 + center.z, z - center.x],
    elevationOffsetY: FLOOR_FINISH_TOP + rimHeight + box.min.y,
    partOfFloor: true, provenance: 'assumed', source,
  };
  return { prefab, placement };
}

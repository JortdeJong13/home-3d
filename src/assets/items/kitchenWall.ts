import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const design = 'Keukenwand naar boogreferentie, maatvoering geschat';

export const kitchenArches: AssetPrefabDefinition = {
  prefabId: 'kitchen_arches',
  defaultLabel: 'Geschilderde keukenbogen',
  defaultDimensions: {
    width: cm(88, 'user_supplied', '110 cm × 0,8'),
    height: cm(180, 'assumed', design),
    depth: cm(0, 'calculated', 'Vlakke verflaag'),
  },
  build3D({ width, height }) {
    const group = new THREE.Group();
    function paint(shape: THREE.Shape, color: number) {
      const geometry = new THREE.ShapeGeometry(shape, 48);
      geometry.translate(-0.67, 0, 0);
      geometry.scale(width / 1.34, height / 2.2, 1);
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.94 });
      group.add(new THREE.Mesh(geometry, material));
    }

    // All three silhouettes share one plane. Cut around the next arch with
    // its radius enlarged by 4 cm before scaling (2.6 cm horizontally, 3.3 cm vertically).
    const gap = 0.04;
    const halfPi = Math.PI / 2;
    const back = new THREE.Shape();
    back.moveTo(1.34, 0);
    back.lineTo(1.34, 1.56);
    back.absarc(0.7, 1.56, 0.64, 0, Math.PI, false);
    const leftAngle = Math.acos((0.06 - 0.45) / (0.45 + gap));
    back.absarc(0.45, 1.21, 0.45 + gap, leftAngle, 0, true);
    back.absarc(0.94, 0.85, 0.32 + gap, halfPi, 0, true);
    back.lineTo(1.30, 0);
    paint(back, 0xd69c86);

    const middle = new THREE.Shape();
    middle.moveTo(0, 0);
    middle.lineTo(0, 1.21);
    middle.absarc(0.45, 1.21, 0.45, Math.PI, 0, true);
    const rightAngle = Math.acos((0.90 - 0.94) / (0.32 + gap));
    middle.absarc(0.94, 0.85, 0.32 + gap, rightAngle, Math.PI, false);
    middle.lineTo(0.58, 0);
    paint(middle, 0xddc4a4);

    const front = new THREE.Shape();
    front.moveTo(0.62, 0);
    front.lineTo(0.62, 0.85);
    front.absarc(0.94, 0.85, 0.32, Math.PI, 0, true);
    front.lineTo(1.26, 0);
    paint(front, 0xeadaca);
    return group;
  },
};

const hookSource = 'Matwit handdoekhaakje met afgeronde knop';
export const hookHeight = 0.95;
export const towelDrop = 0.56;

export const kitchenTowelHook: AssetPrefabDefinition = {
  prefabId: 'kitchen_towel_hook',
  defaultLabel: hookSource,
  defaultDimensions: {
    width: cm(5.2, 'assumed', hookSource),
    depth: cm(4, 'assumed', hookSource),
    height: cm(5.2, 'assumed', hookSource),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    // Radius and distance from plaster in mm. The neck supports the fabric loop.
    const profile = [
      [0, 0], [13, 0], [13, 2], [12, 3.5], [9, 5], [6, 8],
      [6, 27], [8, 29], [11, 30], [16, 31], [17.5, 32.5],
      [18, 34], [17.5, 36], [16, 37.5], [13, 39], [8, 39.7], [0, 40],
    ];
    const shape = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 48);
    shape.rotateX(Math.PI / 2);
    shape.scale(width / 36, height / 36, depth / 40);
    shape.translate(0, height / 2, -depth / 2);
    group.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: 0xf3f1eb, roughness: 0.87 })));
    return group;
  },
};

const towelSource = 'Terracotta keukenhanddoek aan een lusje';
export const kitchenTowel: AssetPrefabDefinition = {
  prefabId: 'kitchen_towel',
  defaultLabel: 'Keukenhanddoek · terra',
  defaultDimensions: {
    width: cm(25, 'assumed', towelSource),
    depth: cm(6, 'assumed', towelSource),
    height: cm(towelDrop * 100 + 1.5, 'calculated', 'Inclusief lus om de hals van de knop'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    // The terracotta tape wraps around the neck behind the white button.
    const neckY = height - 0.015;
    const seamY = neckY - 0.076;
    const point = (x: number, y: number, z = -0.015) => new THREE.Vector3(x, neckY + y, z);
    // Drape a rectangular cloth from the middle of its top edge. The distance
    // to the suspension point determines how far each corner falls.
    const columns = 96;
    const rows = 72;
    const cloth = new THREE.PlaneGeometry(1, 1, columns, rows);
    const positions = cloth.attributes.position;
    const colors: number[] = [];
    for (let row = 0; row <= rows; row++) {
      const v = 0.45 * row / rows;
      const stripe = row === rows - 3 || row === rows - 5;
      const tint = new THREE.Color(stripe ? 0xead0b5 : 0xbc7054);
      for (let col = 0; col <= columns; col++) {
        const u = 0.24 * (2 * col / columns - 1);
        const r = Math.hypot(u, v);
        const a = Math.atan2(u, v + 0.085);
        const phase = 13 * a + 0.8 * Math.sin(4 * a + 3 * r) + 1.6 * r;
        const fold = 0.78 * Math.sin(phase) + 0.22 * Math.sin(2 * phase + 0.5);
        const x = u * (0.53 - 0.17 * Math.abs(a)) + 0.018 * r * Math.sin(phase + 0.5);
        const z = (1 - Math.exp(-10 * r)) * (0.029 * fold + 0.006 * Math.cos(5 * a));
        const fall = Math.sqrt(Math.max(0, r * r - x * x - z * z));
        positions.setXYZ(row * (columns + 1) + col, x, -fall, z);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
    // Fit the hanging silhouette while keeping the gathered seam under the loop.
    cloth.computeBoundingBox();
    const bounds = cloth.boundingBox!;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    cloth.translate(-center.x, -bounds.min.y, -center.z);
    cloth.scale(width / size.x, seamY / size.y, depth / size.z);
    // Sew both ends to the actual edge after scaling the cloth.
    const anchor = (offset: number) => new THREE.Vector3().fromBufferAttribute(positions, columns / 2 + offset);
    const loop = new THREE.CatmullRomCurve3([
      anchor(-4), point(-0.014, -0.038, -0.009),
      point(-0.012, 0), point(-0.008, 0.009), point(0, 0.012),
      point(0.008, 0.009), point(0.012, 0),
      point(0.014, -0.038, -0.009), anchor(4),
    ]);
    const tape = new THREE.TubeGeometry(loop, 64, 0.003, 12);
    group.add(new THREE.Mesh(tape, new THREE.MeshStandardMaterial({ color: 0xad5d43, roughness: 0.94 })));

    cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    cloth.computeVertexNormals();
    group.add(new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.94, side: THREE.DoubleSide,
    })));
    return group;
  },
};

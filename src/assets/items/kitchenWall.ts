import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const design = 'Keukenwand naar boogreferentie, maatvoering geschat';

export const kitchenArches: AssetPrefabDefinition = {
  prefabId: 'kitchen_arches',
  defaultLabel: 'Geschilderde keukenbogen',
  defaultDimensions: {
    width: cm(110, 'assumed', design),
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
    // its radius enlarged by 4 cm before scaling (3.3 cm of visible plaster).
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
export const towelDrop = 0.48;

export const kitchenTowelHook: AssetPrefabDefinition = {
  prefabId: 'kitchen_towel_hook',
  defaultLabel: hookSource,
  defaultDimensions: {
    width: cm(3.6, 'assumed', hookSource),
    depth: cm(4, 'assumed', hookSource),
    height: cm(3.6, 'assumed', hookSource),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    // Radius and distance from plaster in mm. The neck supports the fabric loop.
    const profile = [
      [0, 0], [13, 0], [13, 2], [12, 3.5], [9, 5], [7, 8],
      [7, 27], [8, 29], [11, 30], [16, 31], [17.5, 32.5],
      [18, 34], [17.5, 36], [16, 37.5], [13, 39], [8, 39.7], [0, 40],
    ];
    const shape = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), 48);
    shape.rotateX(Math.PI / 2);
    shape.scale(width / 36, height / 36, depth / 40);
    shape.translate(0, height / 2, -depth / 2);
    group.add(new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: 0xfaf9f5, roughness: 0.87 })));
    return group;
  },
};

const towelSource = 'Terracotta keukenhanddoek aan een lusje';
export const kitchenTowel: AssetPrefabDefinition = {
  prefabId: 'kitchen_towel',
  defaultLabel: 'Keukenhanddoek · terra',
  defaultDimensions: {
    width: cm(26, 'assumed', towelSource),
    depth: cm(4, 'assumed', towelSource),
    height: cm(towelDrop * 100 + 1, 'calculated', 'Val van de handdoek plus 1 cm lus boven de haak'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const loop = new THREE.CurvePath<THREE.Vector3>();
    const point = (x: number, y: number) => new THREE.Vector3(x, towelDrop + y, 0);
    loop.add(new THREE.LineCurve3(point(-0.006, -0.035), point(-0.0085, 0)));
    loop.add(new THREE.CubicBezierCurve3(
      point(-0.0085, 0), point(-0.0085, 0.01133), point(0.0085, 0.01133), point(0.0085, 0),
    ));
    loop.add(new THREE.LineCurve3(point(0.0085, 0), point(0.006, -0.035)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(loop, 48, 0.0015, 8),
      new THREE.MeshStandardMaterial({ color: 0xbc7054, roughness: 0.94 })));

    const columns = 64;
    const rows = 64;
    const cloth = new THREE.PlaneGeometry(1, 1, columns, rows);
    const positions = cloth.attributes.position;
    const colors: number[] = [];
    for (let row = 0; row <= rows; row++) {
      const drop = row / rows;
      const spread = 1 - (1 - drop) ** 2;
      const hem = row === rows - 3 || row === rows - 5;
      const tint = new THREE.Color(hem ? 0xead0b5 : 0xbc7054);
      for (let col = 0; col <= columns; col++) {
        const u = col / columns - 0.5;
        const wave = Math.sin(8 * Math.PI * u + 0.6 * (1 - drop));
        const edgeLift = 0.14 * u * u + 0.006 * wave * wave;
        positions.setXYZ(row * (columns + 1) + col,
          u * THREE.MathUtils.lerp(0.016, width, spread),
          (height - 0.041) * (1 - drop) + drop * edgeLift,
          wave * depth / 2 * spread);
        colors.push(tint.r, tint.g, tint.b);
      }
    }
    cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    cloth.computeVertexNormals();
    group.add(new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.94, side: THREE.DoubleSide,
    })));
    return group;
  },
};

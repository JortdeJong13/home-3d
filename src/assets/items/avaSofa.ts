import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const source = 'https://www.goossenswonen.nl/p/300917855/loungebank-ava-beige-stof/';

export const avaSofa: AssetPrefabDefinition = {
  prefabId: 'ava_sofa_right',
  defaultLabel: 'Goossens Ava – 2,5-zits met chaise longue rechts, naturel',
  defaultDimensions: {
    width: cm(300, 'verified_drawing', source),
    depth: cm(175, 'verified_drawing', source),
    height: cm(83, 'verified_drawing', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    group.scale.set(width / 3, height / 0.83, depth / 1.75);
    const fabric = new THREE.MeshStandardMaterial({ color: 0xe0d8cc, roughness: 0.93 });
    const feet = new THREE.MeshStandardMaterial({ color: 0x38322f, roughness: 0.87 });

    // Two fabric panels meet at a pinched seam. Sample more densely near the
    // perimeter so the inflated faces turn smoothly into the narrow edge.
    const welt = new THREE.MeshStandardMaterial({ color: 0xd5ccbe, roughness: .93 });
    function pillow(name: string, w: number, h: number, d: number, x: number,
      z: number, yaw: number, tilt: number, phase: number) {
      const n = 36;
      const vertices: number[] = [];
      const faces: number[] = [];
      const seam: THREE.Vector3[] = [];
      const grid = (i: number) => Math.sin(Math.PI * (i / n - .5));
      function panel(u: number, v: number, side: number) {
        const a = 1 - u * u, b = 1 - v * v;
        const loft = (a * b) ** .48;
        // Ears at the top corners, compressed bottom edge and shallow gathers
        // radiating from the stitching. Vary their positions between cushions.
        const fold = .009 * Math.sin(24 * u + 5 * v + phase) * Math.exp(-7 * b)
          + .007 * Math.sin(19 * v - 4 * u + phase) * Math.exp(-8 * a);
        const px = w / 2 * u * (1 - .042 * b - .026 * (1 - v) / 2);
        const py = h / 2 * v - .019 * a * (v + 1) / 2 + .005 * u * Math.sin(phase);
        const pz = .009 * Math.sin(3 * u + phase) * v + .013 * b
          + side * (d / 2 * loft + fold * Math.min(1, loft * 5));
        return new THREE.Vector3(px, py, pz);
      }
      for (const side of [1, -1]) {
        const start = vertices.length / 3;
        for (let j = 0; j <= n; j++) {
          for (let i = 0; i <= n; i++) {
            vertices.push(...panel(grid(i), grid(j), side).toArray());
            if (!i || !j) continue;
            const k = start + j * (n + 1) + i;
            const l = k - n - 1;
            if (side > 0) faces.push(l - 1, l, k, l - 1, k, k - 1);
            else faces.push(l - 1, k, l, l - 1, k - 1, k);
          }
        }
      }
      for (let i = 0; i < 4 * n; i++) {
        const t = grid(i % n);
        seam.push(i < n ? panel(t, -1, 0) : i < 2 * n ? panel(1, t, 0)
          : i < 3 * n ? panel(-t, 1, 0) : panel(-1, -t, 0));
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geo.setIndex(faces);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, fabric);
      mesh.name = name;
      mesh.add(new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(seam, true), 180, .0018, 6, true), welt));
      mesh.rotation.set(tilt, yaw, 0, 'YXZ');
      mesh.position.set(x, 0, z);
      mesh.castShadow = mesh.receiveShadow = true;
      const box = new THREE.Box3().setFromObject(mesh, true);
      mesh.position.y = Math.min(.83 - box.max.y, .435 - box.min.y);
      group.add(mesh);
    }

    // Curves describe the inset contours in XZ. The bevel adds 7 cm around them.
    function upholstery(path: THREE.Shape, shell = false) {
      const raw = new THREE.ExtrudeGeometry(path, {
        depth: shell ? .39 : .24, steps: 12, curveSegments: 14,
        bevelSize: .07, bevelThickness: shell ? .13 : .08, bevelSegments: 8,
      });
      raw.rotateX(Math.PI / 2);
      raw.translate(0, shell ? .56 : .36, 0);
      raw.deleteAttribute('normal');
      raw.deleteAttribute('uv');
      const geo = mergeVertices(raw);
      const points = geo.attributes.position;
      if (shell) {
        for (let i = 0; i < points.count; i++) {
          const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
          const t = (y - .04) / .65;
          const fullness = 4 * t * (1 - t);
          points.setX(i, x * (1 + .078 * fullness));
          points.setZ(i, z - .078 * fullness * THREE.MathUtils.smoothstep(-z, .3, .72));
          points.setY(i, y - .12 * t * THREE.MathUtils.smoothstep(z, -.65, .12));
        }
        geo.computeBoundingBox();
        const bounds = geo.boundingBox!;
        geo.scale(1.5 / bounds.max.x, 1, -.875 / bounds.min.z);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, fabric);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // One wraparound back with lowered, inward-turning arm ends.
    const shell = new THREE.Shape();
    shell.moveTo(-.87, -.765);
    shell.quadraticCurveTo(0, -.85, .87, -.765);
    shell.bezierCurveTo(1.43, -.765, 1.43, -.29, 1.29, .035);
    shell.bezierCurveTo(1.25, .12, 1.19, .08, 1.21, -.015);
    shell.bezierCurveTo(1.28, -.41, 1.18, -.65, .84, -.65);
    shell.quadraticCurveTo(0, -.735, -.84, -.65);
    shell.bezierCurveTo(-1.18, -.65, -1.28, -.41, -1.21, -.015);
    shell.bezierCurveTo(-1.19, .08, -1.25, .12, -1.29, .035);
    shell.bezierCurveTo(-1.43, -.29, -1.43, -.765, -.87, -.765);
    upholstery(shell, true);

    // The seat bows forward on the left and scoops back towards the join.
    const seat = new THREE.Shape();
    seat.moveTo(.27, -.59);
    seat.lineTo(.27, .045);
    seat.bezierCurveTo(.27, .15, -.06, .015, -.44, .12);
    seat.bezierCurveTo(-.82, .225, -1.17, .185, -1.19, -.04);
    seat.bezierCurveTo(-1.22, -.43, -1.11, -.59, -.85, -.59);
    seat.closePath();
    upholstery(seat);

    // Broad oval nose with a narrower waist where the chaise meets the seat.
    const chaise = new THREE.Shape();
    chaise.moveTo(.41, -.59);
    chaise.lineTo(.41, .12);
    chaise.bezierCurveTo(.41, .23, .35, .29, .35, .405);
    chaise.bezierCurveTo(.35, .67, .56, .805, .84, .805);
    chaise.bezierCurveTo(1.14, .805, 1.34, .66, 1.34, .405);
    chaise.bezierCurveTo(1.34, .22, 1.19, .11, 1.19, -.08);
    chaise.bezierCurveTo(1.19, -.42, 1.11, -.59, .84, -.59);
    chaise.closePath();
    upholstery(chaise);

    pillow('Rug midden', .714, .406, .245, 0, -.532, 0, -.21, 1);
    for (const side of [-1, 1]) {
      pillow('Rug ' + side, .696, .406, .24, side * .695, -.496, -side * .11, -.22, side * 2);
      // Both side pillows lean against the arm in the same local plane.
      const yaw = -side * 1.02;
      pillow('Arm ' + side, .434, .383, .139, side * 1.114, -.211, yaw, -.41, side);
      pillow('Voor ' + side, .382, .368, .16, side * .973, -.110, yaw, -.41, side * 3);
    }
    for (const [x, z] of [[-1.06, -.62], [-1.10, .03], [.23, .03], [.23, -.74],
      [.58, .63], [1.10, .63], [1.06, -.62]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.032, .025, .065, 12), feet);
      foot.position.set(x, .0325, z);
      group.add(foot);
    }
    return group;
  },
};

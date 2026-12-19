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

    // Superellipsoids give the upholstery broad faces and softly bulging edges.
    // Local +Z faces the viewer. Module proportions estimated from the front photo.
    function cushion(w: number, h: number, d: number, x: number, y: number, z: number,
      power: number, tilt = 0, lean = 0) {
      const geo = new THREE.SphereGeometry(1, 48, 32);
      const points = geo.attributes.position;
      const curve = (v: number) => Math.abs(v) < 1e-7 ? 0 : Math.sign(v) * Math.abs(v) ** power;
      for (let i = 0; i < points.count; i++) {
        points.setXYZ(i, curve(points.getX(i)) * w / 2, curve(points.getY(i)) * h / 2,
          curve(points.getZ(i)) * d / 2);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, fabric);
      mesh.position.set(x, y, z);
      mesh.rotation.set(tilt, 0, lean);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // Curves describe the inset contours in XZ. The bevel adds 7 cm around them.
    function upholstery(path: THREE.Shape, shell = false) {
      const raw = new THREE.ExtrudeGeometry(path, {
        depth: shell ? .49 : .24, steps: 8, curveSegments: 14,
        bevelSize: .07, bevelThickness: .08, bevelSegments: 8,
      });
      raw.rotateX(Math.PI / 2);
      raw.translate(0, shell ? .61 : .36, 0);
      raw.deleteAttribute('normal');
      raw.deleteAttribute('uv');
      const geo = mergeVertices(raw);
      const points = geo.attributes.position;
      if (shell) {
        for (let i = 0; i < points.count; i++) {
          const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
          const t = (y - .04) / .65;
          const fullness = 4 * t * (1 - t);
          points.setX(i, x * (1 + .045 * fullness));
          points.setZ(i, z - .04 * fullness * THREE.MathUtils.smoothstep(-z, .3, .72));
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
    shell.lineTo(.87, -.765);
    shell.bezierCurveTo(1.43, -.765, 1.43, -.29, 1.29, .035);
    shell.bezierCurveTo(1.25, .12, 1.19, .08, 1.21, -.015);
    shell.bezierCurveTo(1.28, -.41, 1.18, -.65, .84, -.65);
    shell.lineTo(-.84, -.65);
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

    for (const x of [-.72, 0, .72]) {
      cushion(.726, .42, .25, x, .62, -.55, .35);
    }
    for (const side of [-1, 1]) {
      cushion(.22, .39, .58, side * 1.14, .587, -.40, .46, 0, -side * .39);
      cushion(.37, .37, .155, side * .97, .603, -.241, .43, -.23, -side * .28);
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

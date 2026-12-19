import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const source = 'https://www.goossenswonen.nl/p/300917855/loungebank-ava-beige-stof/';

// A 35.2 cm repeat with alternating warp and weft, flecks and yarn variation.
function createNaturalWeave() {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 917855;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  };
  const yarn = Array.from({ length: 256 }, noise);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const row = y >> 2, col = x >> 2;
      const warp = (row + col) % 2 === 0;
      const ridge = Math.cos(((warp ? x : y) - 1.5) * Math.PI / 2);
      const thread = yarn[warp ? col : 128 + row];
      const tone = 222 + 11 * ridge + 15 * thread + 35 * noise();
      const i = (y * size + x) * 4;
      pixels[i] = Math.min(255, tone + 3);
      pixels[i + 1] = Math.min(255, tone + 2 * thread);
      pixels[i + 2] = Math.min(255, tone - 3 + 5 * thread);
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

const weave = createNaturalWeave();

// Project each triangle onto its broadest plane to keep thread spacing
// consistent on the front, top and curved sides. Retain the smooth normals.
function fabricGeometry(geo: THREE.BufferGeometry) {
  geo.computeVertexNormals();
  const flat = geo.toNonIndexed();
  const pos = flat.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1).sub(a);
    c.fromBufferAttribute(pos, i + 2).sub(a);
    const normal = b.cross(c);
    const x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z);
    for (let j = i; j < i + 3; j++) {
      uv[j * 2] = (x > y && x > z ? pos.getZ(j) : pos.getX(j)) / .352;
      uv[j * 2 + 1] = (y >= x && y > z ? pos.getZ(j) : pos.getY(j)) / .352;
    }
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return mergeVertices(flat, 1e-6);
}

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
    const fabric = new THREE.MeshStandardMaterial({ color: 0xede7dc, roughness: .93, map: weave, bumpMap: weave, bumpScale: .00048 });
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
      const mesh = new THREE.Mesh(fabricGeometry(geo), fabric);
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

    // Inset contours in XZ allow for a 5 cm shell bevel and 7 cm seat bevel.
    function upholstery(path: THREE.Shape, shell = false) {
      const raw = new THREE.ExtrudeGeometry(path, {
        depth: shell ? .39 : .24, steps: 12, curveSegments: 14,
        bevelSize: shell ? .05 : .07, bevelThickness: shell ? .13 : .08, bevelSegments: 8,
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
          points.setX(i, x * (1 + .023 * fullness));
          points.setZ(i, z - .078 * fullness * THREE.MathUtils.smoothstep(-z, .3, .72));
          points.setY(i, y - .12 * t * THREE.MathUtils.smoothstep(z, -.65, .12));
        }
        geo.computeBoundingBox();
        const bounds = geo.boundingBox!;
        geo.scale(1.5 / bounds.max.x, 1, -.875 / bounds.min.z);
      }
      const mesh = new THREE.Mesh(fabricGeometry(geo), fabric);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }

    // One wraparound back with lowered, inward-turning arm ends.
    const shell = new THREE.Shape();
    shell.moveTo(-.87, -.765);
    shell.quadraticCurveTo(0, -.85, .87, -.765);
    shell.bezierCurveTo(1.43, -.765, 1.43, -.29, 1.29, .035);
    shell.bezierCurveTo(1.25, .12, 1.225, .08, 1.255, -.015);
    shell.bezierCurveTo(1.37, -.45, 1.23, -.682, .84, -.682);
    shell.quadraticCurveTo(0, -.703, -.84, -.682);
    shell.bezierCurveTo(-1.23, -.682, -1.37, -.45, -1.255, -.015);
    shell.bezierCurveTo(-1.225, .08, -1.25, .12, -1.29, .035);
    shell.bezierCurveTo(-1.43, -.29, -1.43, -.765, -.87, -.765);
    upholstery(shell, true);

    // The seat bows forward on the left and scoops back towards the join.
    const seat = new THREE.Shape();
    seat.moveTo(.27, -.633);
    seat.lineTo(.27, .045);
    seat.bezierCurveTo(.27, .15, -.06, .015, -.44, .12);
    seat.bezierCurveTo(-.82, .225, -1.19, .185, -1.225, -.04);
    seat.bezierCurveTo(-1.33, -.47, -1.16, -.633, -.85, -.633);
    seat.closePath();
    upholstery(seat);

    // Keep the inside edge tangent to the module join. The rounded end
    // sits slightly inboard so the sides flow into the same arc.
    const chaise = new THREE.Shape();
    chaise.moveTo(.41, -.633);
    chaise.lineTo(.41, .12);
    chaise.bezierCurveTo(.41, .22, .39, .29, .39, .415);
    chaise.absellipse(.80, .415, .41, .39, Math.PI, 0, true, 0);
    chaise.bezierCurveTo(1.21, .22, 1.21, .08, 1.23, -.08);
    chaise.bezierCurveTo(1.32, -.48, 1.16, -.633, .84, -.633);
    chaise.closePath();
    upholstery(chaise);

    pillow('Rug midden', .714, .406, .245, 0, -.532, 0, -.21, 1);
    for (const side of [-1, 1]) {
      pillow('Rug ' + side, .679, .406, .24, side * .695, -.514, -side * .085, -.22, side * 2);
      // Both side pillows lean against the arm in the same local plane.
      const yaw = -side * 1.08;
      pillow('Arm ' + side, .434, .383, .139, side * 1.144, -.249, yaw, -.41, side);
      pillow('Voor ' + side, .382, .368, .16, side * 1.003, -.148, yaw, -.41, side * 3);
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

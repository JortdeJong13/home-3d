import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const source = 'https://www.goossenswonen.nl/p/300917855/loungebank-ava-beige-stof/';

// A seamless 35.2 cm repeat with irregular clusters of raised yarn.
function createNaturalWeave() {
  const size = 512;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 917855;
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  };
  const pile = new Float32Array(size * size);
  const relief = new Uint8Array(size * size);
  // Overlap small tufts in loose rows. Wrap each tuft across tile boundaries.
  for (let row = 0; row < 80; row++) {
    for (let col = 0; col < 72; col++) {
      const cx = (col + .7 * noise() + .5 * (row % 2)) * size / 72;
      const cy = (row + .7 * noise()) * size / 80;
      const angle = 2.4 * noise();
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const width = 5.6 + 2 * noise(), depth = 4.2 + 1.6 * noise();
      const height = .84 + .3 * noise();
      for (let y = Math.floor(cy) - 7; y <= cy + 7; y++) {
        for (let x = Math.floor(cx) - 7; x <= cx + 7; x++) {
          const u = ((x - cx) * cos + (y - cy) * sin) / width;
          const v = ((y - cy) * cos - (x - cx) * sin) / depth;
          const r = u * u + v * v + .17 * noise();
          if (r >= 1) continue;
          const i = ((y + size) % size) * size + (x + size) % size;
          pile[i] = Math.max(pile[i], height * Math.sqrt(1 - r));
        }
      }
    }
  }
  // Blend lighter and darker yarn patches that remain visible beyond close-up.
  function yarnTones(count: number) {
    const tones = Float32Array.from({ length: count * count }, noise);
    const at = (x: number, y: number) => tones[(y % count) * count + x % count];
    return (u: number, v: number) => {
      const x = Math.floor(u * count), y = Math.floor(v * count);
      const tx = THREE.MathUtils.smoothstep(u * count - x, 0, 1);
      const ty = THREE.MathUtils.smoothstep(v * count - y, 0, 1);
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(at(x, y), at(x + 1, y), tx),
        THREE.MathUtils.lerp(at(x, y + 1), at(x + 1, y + 1), tx), ty);
    };
  }
  const broad = yarnTones(7), fine = yarnTones(23);
  for (let i = 0; i < pile.length; i++) {
    const h = pile[i];
    const u = (i % size) / size, v = Math.floor(i / size) / size;
    const variation = 28 * broad(u, v) + 34 * fine(u, v);
    const tone = Math.min(252, 157 + 87 * Math.sqrt(h) + 24 * noise() + variation);
    pixels[4 * i] = tone + 3;
    pixels[4 * i + 1] = tone;
    pixels[4 * i + 2] = tone - 3;
    pixels[4 * i + 3] = 255;
    relief[i] = Math.max(0, Math.min(255, 245 * h + 18 * noise()));
  }
  const map = new THREE.DataTexture(pixels, size, size);
  const bumpMap = new THREE.DataTexture(relief, size, size, THREE.RedFormat);
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }
  return { map, bumpMap };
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
    const fabric = new THREE.MeshStandardMaterial({ color: 0xe5d4c5, roughness: .93, ...weave, bumpScale: .0011 });
    const feet = new THREE.MeshStandardMaterial({ color: 0x38322f, roughness: 0.87 });

    // Two fabric panels meet at a pinched seam. Sample more densely near the
    // perimeter so the inflated faces turn smoothly into the narrow edge.
    const welt = new THREE.MeshStandardMaterial({ color: 0xcdbbab, roughness: .93 });
    function pillow(name: string, w: number, h: number, d: number, x: number,
      z: number, yaw: number, tilt: number, phase: number, corner = 0, backEnd = 0, tint?: number) {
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
        const wrap = THREE.MathUtils.smoothstep(backEnd * u, .35, 1);
        const px = backEnd * .138 * wrap + w / 2 * u * (1 - .042 * b - .026 * (1 - v) / 2);
        const py = h / 2 * v - .019 * a * (v + 1) / 2 + .005 * u * Math.sin(phase);
        // Fill the rear of the arm cushion towards the curved corner.
        // Leave the contact face and perimeter seam shared by both panels.
        const padding = corner && side < 0
          ? loft * (.075 + .064 * THREE.MathUtils.smoothstep(-corner * u, -.65, .6)) : 0;
        const pz = -.049 * wrap - (side < 0 ? .08 * wrap * loft : 0) - padding + .009 * Math.sin(3 * u + phase) * v + .013 * b
          + side * (d / 2 * loft + fold * Math.min(1, loft * 5));
        return new THREE.Vector3(px + corner * .46 * padding, py, pz);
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
      const cloth = tint === undefined ? fabric : fabric.clone();
      const piping = tint === undefined ? welt : welt.clone();
      if (tint !== undefined) {
        cloth.color.setHex(tint);
        piping.color.copy(cloth.color).multiplyScalar(.78);
      }
      const mesh = new THREE.Mesh(fabricGeometry(geo), cloth);
      mesh.name = name;
      mesh.add(new THREE.Mesh(new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(seam, true), 180, .0018, 6, true), piping));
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
    // Explicit shared endpoints avoid a nearly zero-length connector from
    // the ellipse start, which folds the extruded bevel back on itself.
    const k = 4 * (Math.SQRT2 - 1) / 3;
    chaise.bezierCurveTo(.39, .415 + k * .39, .80 - k * .41, .805, .80, .805);
    chaise.bezierCurveTo(.80 + k * .41, .805, 1.21, .415 + k * .39, 1.21, .415);
    chaise.bezierCurveTo(1.21, .22, 1.21, .08, 1.23, -.08);
    chaise.bezierCurveTo(1.32, -.48, 1.16, -.633, .84, -.633);
    chaise.closePath();
    upholstery(chaise);

    pillow('Rug midden', .714, .406, .245, 0, -.532, 0, -.21, 1);
    for (const side of [-1, 1]) {
      pillow('Rug ' + side, .679, .406, .24, side * .695, -.514, -side * .085, -.22, side * 2, 0, side);
      // Both side pillows lean against the arm in the same local plane.
      const yaw = -side * 1.08;
      pillow('Arm ' + side, .434, .383, .139, side * 1.144, -.249, yaw, -.41, side, side, 0,
        side < 0 ? 0xb68570 : 0xb99f88);
      pillow('Voor ' + side, .382, .368, .16, side * 1.003, -.148, yaw, -.41, side * 3, 0, 0,
        side < 0 ? 0x68423a : 0xb67542);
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

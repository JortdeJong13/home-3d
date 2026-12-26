import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

// JYSK 3725183, rev. 2, pp. 1, 17–19. The shop rounds the assembled sizes to cm.
const source = 'JYSK SYLTHOLM 3725183 · https://cdn4.jysk.com/ttr/ai/6338950';
const measured = (value: number) => cm(value, 'verified_drawing', source);

function finish(wood: boolean) {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const base = wood ? [216, 202, 180] : [196, 184, 173];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = 2 * Math.PI * x / size, v = 2 * Math.PI * y / size;
      const tone = wood
        ? 4 * Math.sin(4 * u + .65 * Math.sin(v)) + 2 * Math.cos(9 * u - Math.sin(v))
        : 6 * Math.sin(32 * u) + 4 * Math.cos(32 * v) + 5 * Math.sin(16 * (u + v));
      const i = 4 * (y * size + x);
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(base[c] + tone);
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, roughness: wood ? .87 : .94 });
}

const acacia = finish(true);
const fabric = finish(false);
const fastener = new THREE.MeshStandardMaterial({ color: 0x918576, roughness: .86 });

// Bake the boards into one mesh per frame. Shear the legs to keep the feet
// level and the tops flush with the armrests or tabletop.
function frame() {
  const parts: THREE.BufferGeometry[] = [];
  function board(w: number, h: number, d: number, x: number, y: number, z: number,
    leanX = 0, leanZ = 0) {
    const geo = new RoundedBoxGeometry(w, h, d, 1, .0018);
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i), b = position.getY(i), c = position.getZ(i);
      // The long grain follows each cut, with a different offset per board.
      const along = h > w && h > d ? b : w > d ? a : c;
      uv.setXY(i, (a + b + c - along) / .16 + parts.length * .37, along / .9);
    }
    geo.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, leanX, leanZ, 0, 0));
    parts.push(geo.translate(x, y, z));
  }
  function slats(count: number, span: number, gap: number, h: number, d: number, y: number) {
    const pitch = (span + gap) / count;
    for (let i = 0; i < count; i++) {
      board(pitch - gap, h, d, (i - (count - 1) / 2) * pitch, y, 0);
    }
  }
  function mesh(name: string) {
    const result = new THREE.Mesh(mergeGeometries(parts), acacia);
    result.name = name;
    return result;
  }
  return { board, slats, mesh };
}

// Two filled panels with a flat, rippled 12 mm sewn border. The nominal
// 19 cm loose cushions compress against the slats and one another in use.
function cushion(w: number, h: number, thickness: number, phase: number) {
  const nx = w > 1 ? 48 : 32, ny = 32;
  const points: number[] = [], uv: number[] = [], triangles: number[] = [];
  const grid = (i: number, n: number) => Math.sin(Math.PI * (i / n - .5));
  for (const side of [1, -1]) {
    const start = points.length / 3;
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const u = grid(i, nx), v = grid(j, ny);
        const a = 1 - u * u, b = 1 - v * v;
        const edge = Math.min((1 - Math.abs(u)) * w, (1 - Math.abs(v)) * h) / 2;
        const loft = Math.pow(Math.max(0, a - .048 / w) * Math.max(0, b - .048 / h), .34);
        const folds = .006 * (Math.sin(21 * u + 3 * v + phase) * Math.exp(-6 * b)
          + Math.sin(17 * v - 4 * u + phase) * Math.exp(-6 * a));
        const x = u * (w / 2 - .007 * b - .005 * (1 - a) ** 8 * (1 - b) ** 8);
        const y = v * (h / 2 - .009 * a - .004 * (1 - a) ** 8 * (1 - b) ** 8);
        const z = folds + side * (.0016 * Math.min(1, edge / .002) + thickness / 2 * loft);
        points.push(x, y, z);
        uv.push(x / .095, y / .095);
        if (!i || !j) continue;
        const k = start + j * (nx + 1) + i, l = k - nx - 1;
        if (side > 0) triangles.push(l - 1, l, k, l - 1, k, k - 1);
        else triangles.push(l - 1, k, l, l - 1, k - 1, k);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, fabric);
}

function seating(sofa: boolean): AssetPrefabDefinition {
  const nominalWidth = sofa ? 1.50 : .71;
  return {
    prefabId: sofa ? 'syltholm_sofa' : 'syltholm_chair',
    defaultLabel: 'JYSK SYLTHOLM · ' + (sofa ? '2,5-zitsbank' : 'loungestoel'),
    defaultDimensions: { width: measured(nominalWidth * 100), depth: measured(75.5), height: measured(71.1) },
    build3D({ width, depth, height }) {
      const group = new THREE.Group();
      const inner = nominalWidth - .08;
      const sides = frame();
      const bolt = new THREE.CylinderGeometry(.006, .006, .002, 10).rotateZ(Math.PI / 2);
      for (const sign of [-1, 1]) {
        const x = sign * (nominalWidth / 2 - .026);
        sides.board(.06, .019, .688, sign * (nominalWidth / 2 - .03), .5305, .009);
        sides.board(.028, .06, .632, x, .19, .007);
        for (const end of [-1, 1]) {
          // Allow for the eased bottom edge on the forward rake.
          const foot = end > 0 ? .35673 : -.3425;
          sides.board(.03, .521, .042, x, .2605, foot - end * .034, 0, -end * .068 / .521);
          const screw = new THREE.Mesh(bolt, fastener);
          screw.position.set(x + sign * .015, .19, foot - end * .068 * .19 / .521);
          group.add(screw);
        }
      }
      group.add(sides.mesh('armrests_and_legs'));

      const seat = frame();
      for (const end of [-1, 1]) seat.board(inner + .02, .046, .025, 0, -.037, end * .2475);
      seat.slats(sofa ? 20 : 9, inner + .02, .027, .014, .52, -.007);
      const base = seat.mesh('seat_frame');
      base.rotation.x = -.07;
      base.position.set(0, .224, .042);
      group.add(base);

      const back = frame();
      for (const sign of [-1, 1]) {
        back.board(.028, .52, .043, sign * (inner / 2 - .014), 0, 0);
      }
      back.board(inner - .056, .03, .036, 0, .245, 0);
      back.board(inner - .056, .03, .036, 0, -.17, 0);
      back.slats(sofa ? 19 : 8, inner - .09, .029, .385, .016, .0375);
      const support = back.mesh('slatted_back');
      support.rotation.x = -.27;
      // Use the finished, bevelled rear edge as the depth datum.
      support.position.y = .402;
      support.position.z = -.3775 - new THREE.Box3().setFromObject(support, true).min.z;
      group.add(support);

      const pad = cushion(inner, .65, .166, sofa ? 2 : 1);
      pad.name = 'seat_cushion';
      pad.rotation.x = -Math.PI / 2 - .07;
      pad.position.set(0, .302, .049);
      group.add(pad);
      const count = sofa ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const pillow = cushion(inner / count, .405, .19, 3 * i + .6);
        pillow.name = 'back_cushion';
        pillow.rotation.x = -.27;
        pillow.position.set((i - (count - 1) / 2) * inner / count, 0, -.207);
        pillow.position.y = .711 - new THREE.Box3().setFromObject(pillow, true).max.y;
        group.add(pillow);
      }
      // Tie the rear corners of the seat pad to the two back uprights.
      for (const sign of [-1, 1]) {
        const tie = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-.03, .294, -.226), new THREE.Vector3(-.018, .287, -.288),
          new THREE.Vector3(.006, .282, -.262), new THREE.Vector3(.013, .248, -.284),
          new THREE.Vector3(.006, .237, -.299), new THREE.Vector3(.007, .282, -.264),
          new THREE.Vector3(.004, .212, -.239),
        ]);
        const loop = new THREE.Mesh(new THREE.TubeGeometry(tie, 30, .0028, 5), fabric);
        loop.position.x = sign * inner / 2;
        loop.scale.x = sign;
        group.add(loop);
      }
      group.scale.set(width / nominalWidth, height / .711, depth / .755);
      return group;
    },
  };
}

export const syltholmSofa = seating(true);
export const syltholmChair = seating(false);
export const syltholmTable: AssetPrefabDefinition = {
  prefabId: 'syltholm_table',
  defaultLabel: 'JYSK SYLTHOLM · loungetafel',
  defaultDimensions: { width: measured(100.3), depth: measured(55), height: measured(41) },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const top = frame();
    top.slats(21, width, .006, .014, depth, height - .007);
    group.add(top.mesh('tabletop_slats'));
    const base = frame();
    const legHeight = height - .014;
    for (const side of [-1, 1]) {
      base.board(width - .16, .049, .022, 0, height - .0385, side * (depth / 2 - .048));
      base.board(.022, .049, depth - .118, side * (width / 2 - .091), height - .0385, 0);
      for (const end of [-1, 1]) {
        base.board(.032, legHeight, .06, side * (width / 2 - .09), legHeight / 2,
          end * (depth / 2 - .089), -side * .056 / legHeight);
      }
    }
    base.board(width - .204, .02, .024, 0, height - .024, 0);
    group.add(base.mesh('table_frame'));
    return group;
  },
};

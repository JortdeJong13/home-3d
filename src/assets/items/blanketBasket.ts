import * as THREE from 'three';
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js';
import { m } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Geschat uit productfoto en HomeByMe, inclusief hengsels en overhangende plaid.';
const { sin, cos, PI } = Math;

// A seamless four-by-four patch of raised squares with fine yarn variation.
function waffleTexture() {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 55;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = 2 * PI * x / size, v = 2 * PI * y / size;
      const warp = sin(2 * u + 0.06 * sin(3 * v)) ** 2;
      const weft = sin(2 * v + 0.05 * cos(4 * u)) ** 2;
      const puff = (warp * weft) ** 0.24;
      seed = (1664525 * seed + 1013904223) >>> 0;
      const yarn = 4 * sin(36 * u + sin(32 * v)) + 12 * (seed / 2 ** 32 - 0.5);
      const shade = Math.round(193 + 52 * puff + yarn);
      pixels.set([shade, shade, shade, 255], 4 * (y * size + x));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export const blanketBasket: AssetPrefabDefinition = {
  prefabId: 'blanket_basket',
  defaultLabel: 'Gevlochten mand met plaids',
  defaultDimensions: {
    width: m(0.43, 'assumed', source),
    depth: m(0.54, 'assumed', source),
    height: m(0.52, 'assumed', source),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    function matte(color: number) {
      return new THREE.MeshStandardMaterial({ color, roughness: 0.94, side: THREE.DoubleSide });
    }
    const straw = [0xceb184, 0xd4b98e, 0xc9ac80, 0xd0b589].map(matte);
    function add(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
      const mesh = new THREE.Mesh(geometry, material);
      if (straw.includes(material) && geometry instanceof ParametricGeometry) mesh.name = 'basket_weave';
      group.add(mesh);
    }

    // Rounded rope courses with a shallow diagonal twist across each strand.
    add(new THREE.CylinderGeometry(0.159, 0.158, 0.012, 64).translate(0, 0.006, 0), straw[2]);
    for (let i = 0; i < 40; i++) {
      add(new ParametricGeometry((u, v, p) => {
        const a = u * 2 * PI, b = v * 2 * PI;
        const cord = 0.0058 + 0.00055 * sin(60 * a - 2 * b);
        const r = 0.155 + i * 0.001 + cord * cos(b);
        p.set(r * cos(a), 0.0065 + i * 0.01 + cord * sin(b), r * sin(a));
      }, 240, 10), straw[i % straw.length]);
    }

    for (const side of [-1, 1]) {
      const loop = new THREE.CatmullRomCurve3([
        [0.18, 0.18, -0.035], [0.201, 0.4, -0.046], [0.207, 0.48, -0.039],
        [0.207, 0.512, 0], [0.207, 0.48, 0.039], [0.201, 0.4, 0.046],
        [0.18, 0.18, 0.035],
      ].map(([x,y,z]) => new THREE.Vector3(side * x, y, z)));
      for (let j = 0; j < 3; j++) {
        const points = Array.from({ length: 241 }, (_, k) => {
          const t = k / 240, a = 2 * PI * (24 * t + j / 3);
          const tangent = loop.getTangentAt(t);
          return loop.getPointAt(t).add(new THREE.Vector3(cos(a), -tangent.z * sin(a), tangent.y * sin(a)).multiplyScalar(0.004));
        });
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 0.0044, 6), straw[j]);
      }
    }

    // Soft folded throws tucked into the opening.
    const mustard = matte(0xd4a017);
    mustard.map = waffleTexture();
    function addThrow(geometry: THREE.BufferGeometry, span: number, length: number) {
      // Scale surface UVs to keep each waffle about 12 mm across.
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * span / 0.048, uv.getY(i) * length / 0.048);
      }
      add(geometry, mustard);
    }
    addThrow(new THREE.CylinderGeometry(0.183, 0.165, 0.24, 64).translate(0, 0.24, 0), 1.104, 0.24);
    for (let i = 0; i < 3; i++) {
      const folded = new ParametricGeometry((u, v, p) => {
        const x = 2 * u - 1, a = 2 * PI * v;
        const peak = 0.096 - i * 0.022 + 0.024 * sin(4 * x + i * 2) + 0.012 * x;
        p.set(x * (i === 0 ? 0.133 : 0.158),
          0.35 + peak * Math.sqrt(1 - x ** 8) * sin(a),
          -0.102 + i * 0.076 + 0.018 * sin(5 * x + i) + 0.04 * cos(a) * (1 - x ** 6));
      }, 48, 32);
      // Each end collapses to a point, so the parametric tangent there is zero.
      const normals = folded.getAttribute('normal');
      const uv = folded.getAttribute('uv');
      for (let j = 0; j < normals.count; j++) {
        const u = uv.getX(j);
        if (u === 0 || u === 1) normals.setXYZ(j, 2 * u - 1, 0, 0);
      }
      addThrow(folded, i === 0 ? 0.266 : 0.316, 0.444 - i * 0.072);
    }

    // Follow the rim, then let the hem pool just above the floor.
    const drape = new THREE.CatmullRomCurve3([
      [0.34, 0.09], [0.415, 0.126], [0.432, 0.178], [0.403, 0.22],
      [0.22, 0.241], [0.048, 0.272], [0.012, 0.304], [0.009, 0.34],
    ].map(([y,z]) => new THREE.Vector3(0,y,z)));
    addThrow(new ParametricGeometry((u, v, p) => {
      const x = 2 * u - 1;
      const t = drape.getTangentAt(v);
      const fold = 0.01 * sin(6 * x + v * 3) + 0.004 * cos(10 * x);
      p.copy(drape.getPointAt(v));
      p.x = 0.093 * x - 0.036 - 0.034 * v;
      p.y += fold * t.z * (1 - v * v);
      p.z -= fold * t.y + (1 - v) * 2.2 * p.x ** 2;
    }, 40, 64), 0.20, drape.getLength());

    const bounds = new THREE.Box3().setFromObject(group, true);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    for (const mesh of group.children) {
      mesh.position.set(-center.x, -bounds.min.y, -center.z);
    }
    group.scale.set(width / size.x, height / size.y, depth / size.z);
    return group;
  },
};

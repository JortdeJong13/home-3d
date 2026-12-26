import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const { sin, cos, PI } = Math;
const diameter = cm(40, 'user_supplied', 'Wasmand Ø 40 cm volgens opgave');

// A repeating patch of four braided rows, with mipmaps for distant views.
function weaveTexture() {
  const size = 96;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = 2 * PI * x / size, v = 2 * PI * y / size;
      const yarn = 8 * u + 2.4 * cos(4 * v);
      const shade = Math.round(224 - 14 * cos(4 * v) + 10 * sin(yarn) + 5 * sin(3 * yarn + 4 * v));
      pixels.set([shade, shade, shade, 255], 4 * (y * size + x));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const laundryBasketPrefab: AssetPrefabDefinition = {
  prefabId: 'laundry_basket',
  defaultLabel: 'Ronde wasmand met crèmekleurige voering en gevlochten hengsels',
  defaultDimensions: {
    width: diameter,
    depth: diameter,
    height: cm(50, 'user_supplied', 'Hoogte 50 cm, inclusief hengsels aangenomen'),
  },
  build3D({ width, depth, height }) {
    const basket = new THREE.Group();
    const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.93 });
    const jute = matte(0xc9ac8c);
    jute.map = weaveTexture();
    const cotton = matte(0xefe3cf);
    cotton.vertexColors = true;
    const cord = matte(0xfff8ef);
    const rope = [0xb89876, 0xc3a483, 0xbfa07e].map(matte);
    function add(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial) {
      basket.add(new THREE.Mesh(geometry, material));
    }
    function revolve(profile: number[][], segments = 96) {
      return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
    }

    // Slight taper, rounded foot and a narrow band of pale braid below the cuff.
    const shell = revolve([
      [0, 0], [0.174, 0], [0.18, 0.001], [0.184, 0.005], [0.185, 0.012],
      [0.196, 0.332], [0.196, 0.36], [0.193, 0.407], [0.188, 0.407],
    ]);
    const { position, uv } = shell.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 56, position.getY(i) * 50);
    add(shell, jute);
    const band = matte(0xf1dfbf);
    band.map = jute.map;
    const trim = new THREE.CylinderGeometry(0.197, 0.1963, 0.016, 96, 1, true).translate(0, 0.339, 0);
    const trimUV = trim.attributes.uv;
    for (let i = 0; i < trimUV.count; i++) trimUV.setX(i, trimUV.getX(i) * 56);
    add(trim, band);

    // Follow the folded hem up over the lip and down into the open, lined base.
    const lining = revolve([
      [0.196, 0.343], [0.198, 0.341], [0.199, 0.343], [0.199, 0.349],
      [0.198, 0.351], [0.199, 0.364], [0.198, 0.395], [0.2, 0.41],
      [0.199, 0.414], [0.195, 0.416], [0.191, 0.415], [0.188, 0.411],
      [0.186, 0.39], [0.185, 0.34], [0.179, 0.025], [0.17, 0.012], [0, 0.012],
    ], 192);
    const cloth = lining.attributes.position;
    const colors = [];
    const tieAngle = PI / 7;
    for (let i = 0; i < cloth.count; i++) {
      const a = lining.attributes.uv.getX(i) * 2 * PI;
      const r = Math.hypot(cloth.getX(i), cloth.getZ(i)), y = cloth.getY(i);
      const fold = sin(33 * a + 3 * sin(7 * a) + 15 * y) + 0.45 * cos(51 * a);
      const gather = r > 0.19 ? Math.exp(-900 * (a - tieAngle) ** 2) * Math.max(0, 0.375 - y) : 0;
      const ripple = Math.max(0, y - 0.025) / 0.391;
      const radius = r + (r > 0.19 ? 0.00055 : 0.0017) * fold * ripple;
      cloth.setXYZ(i, radius * sin(a), y + gather * 0.82 + 0.0005 * sin(5 * a) * ripple, radius * cos(a));
      const shade = r < 0.19 ? 0.52 + y : 1;
      colors.push(shade, shade, shade);
    }
    lining.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    lining.computeVertexNormals();
    add(lining, cotton);

    // Three strands wind around each arch, anchored just below the folded cuff.
    for (const side of [-1, 1]) {
      const arch = new THREE.CatmullRomCurve3([
        [0.17, 0.333, -0.087], [0.185, 0.35, -0.086], [0.187, 0.417, -0.081],
        [0.181, 0.47, -0.055], [0.174, 0.492, 0], [0.181, 0.47, 0.055],
        [0.187, 0.417, 0.081], [0.185, 0.35, 0.086], [0.17, 0.333, 0.087],
      ].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
      const segments = 192;
      const { normals, binormals } = arch.computeFrenetFrames(segments, false);
      rope.forEach((material, strand) => {
        const path = normals.map((normal, i) => {
          const t = i / segments, a = 2 * PI * (14 * t + strand / 3);
          return arch.getPointAt(t).addScaledVector(normal, 0.004 * cos(a))
            .addScaledVector(binormals[i], 0.004 * sin(a));
        });
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), segments, 0.0043, 7), material);
      });
    }

    // Off-centre drawstring with a loop, two unequal tails and knotted ends.
    function tie(points: number[][], tail = false) {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      add(new THREE.TubeGeometry(curve, 24, 0.0026, 8).rotateY(tieAngle), cord);
      if (tail) {
        const end = curve.getPoint(1);
        add(new THREE.SphereGeometry(0.0045, 10, 8).translate(end.x, end.y, end.z).rotateY(tieAngle), cord);
      }
    }
    tie([[0, 0.347, 0.194], [0.013, 0.339, 0.2], [0.014, 0.331, 0.202], [0.006, 0.332, 0.204], [0, 0.345, 0.203]]);
    tie([[0, 0.346, 0.195], [-0.006, 0.337, 0.203], [-0.009, 0.317, 0.202], [-0.014, 0.307, 0.201]], true);
    tie([[0, 0.347, 0.194], [0, 0.338, 0.206], [0.001, 0.29, 0.202], [0.005, 0.274, 0.201]], true);

    const bounds = new THREE.Box3().setFromObject(basket, true);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    basket.scale.set(width / size.x, height / size.y, depth / size.z);
    basket.position.set(-center.x, 0, -center.z).multiply(basket.scale);
    return new THREE.Group().add(basket);
  },
};

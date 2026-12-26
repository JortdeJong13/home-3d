import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const V = THREE.Vector3;
const rad = THREE.MathUtils.degToRad;
const reference = 'Ontwerpmaat Strelitzia nicolai inclusief pot, op verzoek 20% verkleind';
const modelHeight = 1.92;

export const strelitzia: AssetPrefabDefinition = {
  prefabId: 'strelitzia_nicolai',
  defaultLabel: 'Paradijsvogelplant in een matte, lichtbeige keramieken pot',
  defaultDimensions: {
    width: cm(72, 'calculated', reference),
    depth: cm(80, 'calculated', reference),
    height: cm(153.6, 'calculated', reference),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const scale = height / modelHeight;
    group.scale.setScalar(scale);
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .9 });
    const profile = [[0, 0], [.166, 0], [.179, .004], [.187, .016], [.192, .032],
      [.224, .32], [.225, .35], [.222, .358], [.216, .36], [.209, .357], [.207, .35],
      [.204, .30], [0, .30]];
    group.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r, y]) =>
      new THREE.Vector2(r, y)), 64), matte('#f4efe5')));
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(.206, .204, .026, 64), matte('#42352c'));
    soil.position.y = .313;
    group.add(soil);

    const roots = [new V(-.038, .31, -.015), new V(.056, .31, -.024), new V(-.008, .31, .067)];
    // Each shoot fans out in two ranks. Older blades arch low, the newest is still folded.
    // Shoot, azimuth, petiole reach and top, blade length and width, pitch, bend, twist, split rows.
    const blades = [
      [0, 215, .22, .94, .46, .205, 42, 84, -19, 13, -22],
      [0,  45, .19, 1.16, .64, .25, 65, 54, 24, -18],
      [0, 228, .12, 1.26, .68, .26, 73, 43, -30, 21],
      [0,  53, .05, 1.34, .64, .21, 86, 24, -20],
      [0, 200, .02, 1.18, .64, .065, 88, 9, 48],
      [1, 287, .19, .84, .43, .18, 38, 77, 26, -14],
      [1,  82, .18, .99, .51, .22, 52, 72, -28, 17],
      [1, 302, .15, 1.11, .59, .24, 66, 57, 14, 11, -23],
      [1,   9, .14, 1.21, .56, .215, 72, 39, -23],
      [2, 148, .20, .74, .40, .17, 36, 81, -12, 15],
      [2,  25, .21, .81, .44, .19, 45, 70, 18, -19],
      [2, 132, .15, .95, .53, .21, 61, 58, 25, 20],
      [2, 114, .08, 1.07, .48, .18, 77, 34, -22],
    ];
    const stalks: THREE.BufferGeometry[] = [];
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    for (const [shoot, angle, reach, top, length, span, pitch, bend, twist, ...splits] of blades) {
      const root = roots[shoot];
      const out = new V(Math.cos(rad(angle)), 0, Math.sin(rad(angle)));
      const side = new V(-out.z, 0, out.x);
      const base = root.clone().addScaledVector(out, reach).setY(top);
      const tangent = out.clone().multiplyScalar(Math.cos(rad(pitch))).setY(Math.sin(rad(pitch)));
      const stem = new THREE.CubicBezierCurve3(root.clone().addScaledVector(out, reach * .14),
        root.clone().addScaledVector(out, reach * .22).setY(top * .58),
        base.clone().addScaledVector(tangent, -.15), base);
      const stalk = new THREE.TubeGeometry(stem, 16, .009 + reach * .014, 8);
      // Narrow the petiole into the blade, closing the tube at the leaf base.
      const { position, normal, uv } = stalk.attributes;
      for (let i = 0; i < position.count; i++) {
        const taper = .4 * uv.getX(i) + .6 * uv.getX(i) ** 32;
        const p = new V().fromBufferAttribute(position, i)
          .addScaledVector(new V().fromBufferAttribute(normal, i), -stalk.parameters.radius * taper);
        position.setXYZ(i, p.x, p.y, p.z);
      }
      stalks.push(stalk);

      const folded = span < .1;
      const tint = new THREE.Color('#244b35').lerp(new THREE.Color('#729345'),
        folded ? .94 : .12 + .44 * (top - .74) + .13 * Math.sin(angle));
      // Follow a circular midrib. Rotate the cupped cross section with its tangent.
      const radius = length / rad(bend);
      const offsets = [-1, -.83, -.65, -.47, -.29, -.14, -.035, 0, .035, .14, .29, .47, .65, .83, 1];
      const stride = offsets.length;
      for (let j = 0; j <= 32; j++) {
        const u = j / 32;
        const slope = rad(pitch - bend * u);
        const mid = base.clone().addScaledVector(out, radius * (Math.sin(rad(pitch)) - Math.sin(slope)));
        mid.y += radius * (Math.cos(slope) - Math.cos(rad(pitch)));
        const normal = out.clone().multiplyScalar(-Math.sin(slope)).setY(Math.cos(slope));
        const along = out.clone().multiplyScalar(Math.cos(slope)).setY(Math.sin(slope));
        const roll = rad(twist) * u;
        const half = span * .5 * Math.pow(Math.sin(Math.PI * u), .55) * (1.1 - .2 * u);
        for (let k = 0; k < stride; k++) {
          const v = offsets[k], edge = Math.abs(v);
          const ripple = .075 * Math.sin(24 * u + angle + v) * edge ** 3;
          const cup = half * ((folded ? 1.45 : .24) * edge ** 1.5 + ripple);
          const p = mid.clone().addScaledVector(side, half * v * Math.cos(roll) - cup * Math.sin(roll))
            .addScaledVector(normal, half * v * Math.sin(roll) + cup * Math.cos(roll));
          // Narrow each tear towards the midrib, following the lateral veins.
          const split = splits.includes(v > 0 ? j : -j);
          if (split && edge > .29) p.addScaledVector(along, -length / 32 * (1 - .7 * edge));
          const n = positions.length / 3;
          positions.push(p.x, p.y, p.z);
          const vein = .055 * Math.cos(30 * Math.PI * u - 3 * edge);
          const shade = tint.clone().multiplyScalar(.86 + .24 * u - .13 * edge + vein);
          if (!v) shade.lerp(new THREE.Color('#a2b666'), .58 - .3 * u);
          colors.push(shade.r, shade.g, shade.b);
          if (!j || !k) continue;
          if (!split || Math.abs(offsets[k - 1]) <= .29) indices.push(n - stride - 1, n - 1, n);
          if (!split || edge <= .29) indices.push(n - stride - 1, n, n - stride);
        }
      }
    }
    const leaves = new THREE.BufferGeometry();
    leaves.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    leaves.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    leaves.setIndex(indices);
    leaves.computeBoundingBox();
    const bounds = leaves.boundingBox!.clone();
    const center = bounds.getCenter(new V()), size = bounds.getSize(new V());
    const stems = mergeGeometries(stalks);
    // Fit the fans together, keeping the roots buried and the planter round.
    for (const geometry of [leaves, stems]) {
      geometry.translate(-center.x, -.31, -center.z);
      geometry.scale(width / scale / size.x, (modelHeight - .31) / (bounds.max.y - .31), depth / scale / size.z);
      geometry.translate(0, .31, 0);
      geometry.computeVertexNormals();
    }
    group.add(new THREE.Mesh(stems, matte('#648048')), new THREE.Mesh(leaves,
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .86 })));
    return group;
  },
};

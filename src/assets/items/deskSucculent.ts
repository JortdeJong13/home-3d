import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const diameter = cm(7.5, 'user_supplied', 'Diameter zwart potje');
const potHeight = cm(7.5, 'user_supplied', 'Hoogte potje');

export const deskSucculent: AssetPrefabDefinition = {
  prefabId: 'desk_succulent',
  defaultLabel: 'Vetplantje in zwart potje met kiezelsteentjes',
  defaultDimensions: {
    width: diameter, depth: diameter,
    height: cm(13, 'user_supplied', 'Inclusief potje'),
  },
  build3D({ width, depth, height }) {
    // Sculpt in millimetres. The foot, rolled lip and leaf spacing follow the photo.
    const group = new THREE.Group();
    const rim = potHeight.metres * 1000;
    group.scale.set(width / 75, .001, depth / 75);
    const profile = [
      [0, 0], [20, 0], [21, .5], [21.5, 2], [25, 4], [28, 7],
      [31, 12], [33.5, 19], [35, 27], [36.5, 43], [37.5, rim - 1],
      [37.3, rim - .3], [36.6, rim], [35.8, rim - .2], [35.4, rim - 1],
      [35, rim - 7], [0, rim - 7],
    ];
    const pot = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 48);
    const colors = [];
    for (let i = 0; i < pot.attributes.position.count; i++) {
      const y = pot.attributes.position.getY(i);
      const shade = new THREE.Color('#514d4a').lerp(new THREE.Color('#19191b'),
        THREE.MathUtils.smoothstep(y, 3, 32));
      colors.push(...shade.toArray());
    }
    pot.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const matte = new THREE.MeshStandardMaterial({ roughness: .88, vertexColors: true });
    group.add(new THREE.Mesh(pot, matte));

    const soil = new THREE.Mesh(new THREE.CylinderGeometry(35, 35, 3, 40),
      new THREE.MeshStandardMaterial({ color: '#493930', roughness: .94 }));
    soil.position.y = rim - 5;
    group.add(soil);

    // Pack warm, irregular gravel in a single mesh.
    const gravel = new THREE.IcosahedronGeometry(1).attributes.position;
    const stones = new THREE.BufferGeometry();
    const points = [], tones = [];
    const palette = ['#847465', '#b69b74', '#65594c', '#c5b6a2', '#a47442', '#625d55'];
    for (let i = 1; i <= 154; i++) {
      const angle = i * 2.399963, radius = 32 * Math.sqrt(i / 154);
      const tint = new THREE.Color(palette[i % palette.length]);
      for (let j = 0; j < gravel.count; j++) {
        const x = gravel.getX(j) * (2.7 + .6 * Math.sin(i));
        const z = gravel.getZ(j) * 2.25;
        points.push((radius + x) * Math.cos(angle) - z * Math.sin(angle),
          rim - 3.3 + gravel.getY(j) * (1.9 + .7 * Math.cos(i)),
          (radius + x) * Math.sin(angle) + z * Math.cos(angle));
        tones.push(...tint.toArray());
      }
    }
    stones.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    stones.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
    stones.computeVertexNormals();
    group.add(new THREE.Mesh(stones, matte));

    const crown = new THREE.Group();
    crown.position.y = rim - 4;
    group.add(crown);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.95, 2.5, 46, 10),
      new THREE.MeshStandardMaterial({ color: '#536849', roughness: .9 }));
    stem.position.y = 23;
    crown.add(stem);

    // Opposite pairs alternate around the stem, with smaller, upright new growth.
    const pairs = [
      [6, 62, 33, 14, 6], [14, -25, 35, 15, 3], [23, 55, 30, 12, 4],
      [31, -38, 28, 11, 6], [40, 48, 22, 8, 5], [45, -20, 18, 6, 11],
    ];
    const greens = ['#67785a', '#77815c', '#879064', '#969961', '#a1a46b', '#a8ac72'];
    pairs.forEach(([base, angle, length, breadth, rise], index) => {
      for (const side of [0, 1]) {
        const blade = new THREE.SphereGeometry(1, 24, 12);
        const p = blade.attributes.position;
        const shades = [];
        for (let i = 0; i < p.count; i++) {
          const t = (p.getX(i) + 1) / 2, z = p.getZ(i);
          const arch = Math.sin(Math.PI * t);
          p.setXYZ(i, t * (length - side * 2),
            t * (rise + side * 2) + arch * 3 + z * z * 2 + p.getY(i) * breadth * .21,
            z * breadth * (.52 + .8 * t));
          const tint = new THREE.Color(greens[index]).lerp(new THREE.Color('#cfbd88'), t ** 4 * .42);
          shades.push(...tint.toArray());
        }
        blade.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
        blade.computeVertexNormals();
        const leaf = new THREE.Mesh(blade, matte);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.y = THREE.MathUtils.degToRad(angle + side * 174);
        leaf.rotation.x = .18 * Math.sin(index * 3 + side);
        leaf.position.y = base;
        crown.add(leaf);
      }
    });
    const top = new THREE.Box3().setFromObject(crown, true).max.y;
    crown.scale.y = (height * 1000 - crown.position.y) / (top - crown.position.y);
    return group;
  },
};

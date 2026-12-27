import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Geschat naar de referentiefoto met glazen vloervaas en witte bloesem.';
const V = THREE.Vector3;

export const blossomVase: AssetPrefabDefinition = {
  prefabId: 'blossom_vase',
  defaultLabel: 'Glazen vloervaas met witte bloesemtakken',
  defaultDimensions: {
    width: cm(106, 'assumed', source),
    height: cm(115, 'assumed', source),
    depth: cm(48, 'assumed', source),
  },
  build3D({ width, height, depth }) {
    const group = new THREE.Group();
    let seed = 5527;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const jitter = () => random() - .5;

    // Closed glass section with a thick foot and a rolled, open rim.
    const profile = [
      [0,0],[53,0],[65,4],[76,15],[84,34],[89,60],[90,90],[87,138],
      [79,198],[68,255],[54,310],[39,350],[32,362],[32,369],[30,371],
      [28,369],[28,361],[35,348],[50,309],[64,254],[75,197],[83,138],
      [86,90],[85,60],[80,35],[72,19],[60,11],[0,11],
    ].map(([r,y]) => new THREE.Vector2(r / 1000, y / 1000));
    const glass = new THREE.MeshStandardMaterial({
      color: 0xc3d5d4, transparent: true, opacity: .19, depthWrite: false, roughness: .16,
    });
    const vase = new THREE.Mesh(new THREE.LatheGeometry(profile, 56), glass);
    group.add(vase);

    const branches: THREE.BufferGeometry[] = [];
    function stem(points: THREE.Vector3[], radius: number) {
      const curve = new THREE.CatmullRomCurve3(points);
      branches.push(new THREE.TubeGeometry(curve, points.length * 3, radius, 5));
      return curve;
    }

    // Fold each leaf and petal along its midrib, batching all colours together.
    const vertices: number[] = [];
    const colors: number[] = [];
    function blade(base: THREE.Vector3, axis: THREE.Vector3, side: THREE.Vector3, tint: number) {
      const middle = base.clone().addScaledVector(axis, .56);
      const ridge = middle.clone().addScaledVector(axis.clone().cross(side).normalize(), side.length() * .28);
      const tip = base.clone().add(axis);
      const color = new THREE.Color(tint);
      for (const sign of [-1, 1]) {
        const edge = middle.clone().addScaledVector(side, sign);
        const corner = base.clone().addScaledVector(axis, .86).addScaledVector(side, sign * .72);
        for (const p of [base, edge, ridge, ridge, edge, corner, ridge, corner, tip]) {
          vertices.push(p.x, p.y, p.z);
          colors.push(color.r, color.g, color.b);
        }
      }
    }
    function bloom(p: THREE.Vector3) {
      const normal = new V(jitter(), random() * .85, jitter() + .2).normalize();
      const radial = new V(normal.z, 0, -normal.x).normalize();
      for (let i = 0; i < 5; i++) {
        radial.applyAxisAngle(normal, Math.PI * .4);
        const side = normal.clone().cross(radial);
        if (i < 2) {
          blade(p, radial.clone().multiplyScalar(-.032).addScaledVector(normal, -.014),
            side.clone().multiplyScalar(.008), random() < .5 ? 0x50663c : 0x758959);
        }
        const petal = radial.clone().multiplyScalar(.013 + random() * .006).addScaledVector(normal, .007 + random() * .006);
        blade(p, petal, side.multiplyScalar(.009), i % 2 ? 0xfffcf3 : 0xf3efe4);
      }
    }

    // Three stems converge at the neck before fanning out along the wall.
    const tips = [[-.44,.78,-.09],[-.21,1,.08],[.17,1.14,-.04],[.52,.86,.06],[.4,.61,.16]];
    for (const [i, [x,y,z]] of tips.entries()) {
      const neck = new V((i - 2) * .009, .37, jitter() * .018);
      if (i % 2 === 0) {
        stem([new V(-neck.x * 2,.012,neck.z), new V(jitter() * .05,.17,neck.z), neck], .004);
      }
      const fork = new V(x * .15,.49,z * .32);
      const limb = stem([i % 2 ? new V(tips[i - 1][0] * .15,.49,tips[i - 1][2] * .32) : neck, fork,
        new V(x * .55, .49 + (y - .49) * .59, z * .5 + jitter() * .09), new V(x,y,z)], .003);
      for (let j = 0; j < 9; j++) {
        const root = limb.getPoint(.25 + .75 * j / 8);
        const end = root.clone().add(new V(jitter() * .22, .025 + jitter() * .16, jitter() * .18));
        const twig = stem([root, root.clone().lerp(end,.5).add(new V(.014,-.012,.013)), end], .0016);
        bloom(end);
        for (const t of [.38,.74]) {
          const bud = twig.getPoint(t);
          const tip = bud.clone().add(new V(jitter() * .105,.012 + jitter() * .08,jitter() * .085));
          stem([bud, tip], .001);
          bloom(tip);
        }
      }
    }
    for (let i = 0; i < 54; i++) {
      const angle = random() * Math.PI * 2;
      const r = .103 + random() * .105;
      const dir = new V(Math.cos(angle),0,Math.sin(angle));
      blade(dir.clone().multiplyScalar(r).setY(.0006), dir.multiplyScalar(.014).setY(random() * .004),
        new V(-Math.sin(angle),0,Math.cos(angle)).multiplyScalar(-.006), 0xf8f3e7);
    }
    const foliage = new THREE.BufferGeometry();
    foliage.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    foliage.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    foliage.computeVertexNormals();
    group.add(new THREE.Mesh(foliage, new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: .9,
    })));
    group.add(new THREE.Mesh(mergeGeometries(branches), new THREE.MeshStandardMaterial({ color: 0x503d35, roughness: .93 })));
    const bounds = new THREE.Box3().setFromObject(group, true);
    const center = bounds.getCenter(new V());
    const size = bounds.getSize(new V());
    for (const child of group.children) child.position.set(-center.x, 0, -center.z);
    group.scale.set(width / size.x, height / size.y, depth / size.z);
    return group;
  },
};

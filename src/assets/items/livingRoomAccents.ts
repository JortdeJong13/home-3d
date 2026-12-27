import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const V = THREE.Vector3;
const estimate = (n: number) => cm(n, 'assumed', 'Styling zithoek, geschatte maat');
const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .9 });

function turned(profile: number[][], material: THREE.Material) {
  return new THREE.Mesh(new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)), 48), material);
}

export const candleJar: AssetPrefabDefinition = {
  prefabId: 'candle_jar',
  defaultLabel: 'Kaars in honingkleurig glas',
  defaultDimensions: { width: estimate(8), depth: estimate(8), height: estimate(9) },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    group.scale.set(width / .08, height / .09, depth / .08);
    group.add(turned([[0,0],[.035,0],[.039,.002],[.04,.006],[.04,.089],
      [.039,.09],[.037,.09],[.036,.089],[.036,.009],[0,.009]],
    new THREE.MeshStandardMaterial({ color: '#b57239', transparent: true, opacity: .42,
      roughness: .24, side: THREE.DoubleSide, depthWrite: false })));
    group.add(turned([[0,.009],[.0359,.009],[.0359,.068],[.033,.067],[.006,.066],[0,.065]], matte('#fff0d6')));
    group.add(turned([[0,.065],[.001,.065],[.001,.075],[0,.075]], matte('#49372b')));
    return group;
  },
};

export const dracaena: AssetPrefabDefinition = {
  prefabId: 'dracaena_marginata',
  defaultLabel: 'Dracaena marginata in zandkleurig aardewerk',
  defaultDimensions: { width: estimate(72), depth: estimate(68), height: estimate(164) },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    group.add(turned([[0,0],[.125,0],[.139,.008],[.164,.09],[.17,.23],
      [.161,.335],[.156,.34],[.145,.34],[.143,.33],[.145,.29],[0,.29]], matte('#c7a687')));
    group.add(turned([[0,.29],[.144,.29],[.144,.305],[0,.305]], matte('#46372d')));
    const stems: THREE.BufferGeometry[] = [];
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const greens = ['#435832','#617540','#526836','#75874b'].map(c => new THREE.Color(c));
    for (const [x,y,z] of [[-.08,1.02,.08],[.1,1.24,.035],[-.045,1.43,-.055]]) {
      const crown = new V(x,y,z);
      stems.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new V(x*.45,.3,z*.45), new V(x*.85,y*.68,z), crown]), 14,.014,9));
      // Older leaves arch down around the upright central shoots.
      for (let i = 0; i < 48; i++) {
        const age = i / 47;
        const angle = 2.4*i + y;
        const radial = new V(Math.cos(angle),0,Math.sin(angle));
        const across = new V(-radial.z,0,radial.x);
        const color = greens[i % greens.length];
        for (let j = 0; j <= 10; j++) {
          const t = j / 10;
          const p = crown.clone().addScaledVector(radial, (.035+.235*age)*t);
          p.y += .31*t - age*(.05+.47*t*t);
          const half = .014*(1-t)*(.7+2*t);
          const k = positions.length / 3;
          for (const side of [-1,0,1]) {
            const v = p.clone().addScaledVector(across,side*half);
            positions.push(v.x,v.y+(side ? 0 : half*.32),v.z);
            colors.push(color.r,color.g,color.b);
          }
          if (j) for (const a of [k,k+1]) indices.push(a-3,a,a+1,a-3,a+1,a-2);
        }
      }
    }
    const leaves = new THREE.BufferGeometry();
    leaves.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    leaves.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
    leaves.setIndex(indices);
    leaves.computeVertexNormals();
    group.add(new THREE.Mesh(mergeGeometries(stems),matte('#887052')),
      new THREE.Mesh(leaves,new THREE.MeshStandardMaterial({
        vertexColors: true, side: THREE.DoubleSide, roughness: .91,
      })));
    const bounds = new THREE.Box3().setFromObject(group,true);
    const size = bounds.getSize(new V());
    const center = bounds.getCenter(new V());
    group.children.forEach(child => {
      child.position.set(-center.x,0,-center.z);
      child.castShadow = child.receiveShadow = true;
    });
    group.scale.set(width/size.x,height/size.y,depth/size.z);
    return group;
  },
};

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AssetPrefabDefinition } from '../assetTypes';
import { cm } from '../../model/units';

const V = THREE.Vector3;
const reference = 'Geschat op basis van de HomeByMe-afbeelding van de kamerplant';

export const fiddleLeafFig: AssetPrefabDefinition = {
  prefabId: 'fiddle_leaf_fig',
  defaultLabel: 'Vioolbladplant in witte keramieken pot',
  defaultDimensions: {
    width: cm(84, 'assumed', reference),
    depth: cm(78, 'assumed', reference),
    height: cm(190, 'assumed', reference),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const profile = [[0,0],[.21,0],[.223,.003],[.229,.012],[.23,.025],
      [.23,.274],[.228,.282],[.221,.285],[.214,.282],[.212,.274],[.212,.23],[0,.23]];
    group.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,y]) =>
      new THREE.Vector2(r,y)), 64), matte('#f7f6f3')));
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(.213,.213,.03,48), matte('#42352c'));
    soil.position.y = .242;
    group.add(soil);

    const branches: THREE.BufferGeometry[] = [];
    const leaves = new THREE.BufferGeometry();
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    // Two trunks and a lower lateral shoot. Each petiole starts on the stem curve.
    const stems = [
      [[-.04,.25,0],[-.03,.82,.02],[.02,1.14,0],[-.13,1.59,.04]],
      [[.055,.25,0],[.07,.75,-.045],[.11,1.24,-.06],[.24,1.66,-.02]],
      [[-.03,.82,.02],[-.125,1,.08],[-.16,1.24,.13]],
    ];
    stems.forEach((points, s) => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new V(x,y,z)));
      branches.push(new THREE.TubeGeometry(curve, 24, s === 2 ? .006 : .012, 8));
      const count = [15,14,6][s];
      for (let i = 0; i < count; i++) {
        const f = i / (count - 1);
        const base = curve.getPoint(s === 2 ? f : .22 + .78 * f);
        const angle = i * 2.4 + s * 2;
        const outward = new V(Math.cos(angle),0,Math.sin(angle));
        const side = new V(-outward.z,0,outward.x);
        const start = base.clone().addScaledVector(outward,.045);
        start.y += .035;
        branches.push(new THREE.TubeGeometry(new THREE.LineCurve3(base,start),1,.003,5));
        const tint = new THREE.Color('#294727').lerp(new THREE.Color('#507037'), .32*f + .24*(1+Math.sin(angle*3)));
        const length = .27 + .035*Math.sin(i*7+s);
        const pitch = f === 1 ? 1.34 : -.55 + f + .33*Math.cos(angle);
        // Arch along the midrib, then cup and ripple the violin-shaped margins.
        for (let j = 0; j <= 20; j++) {
          const u = j/20;
          const radius = length * (.36 - .10*Math.sin(2*Math.PI*u)) * Math.pow(Math.sin(Math.PI*u),.48);
          for (let k = -6; k <= 6; k++) {
            const v = k/6;
            const p = start.clone().addScaledVector(outward,length*u*Math.cos(pitch))
              .addScaledVector(side,radius*v);
            p.y += length*(u*Math.sin(pitch)+.17*Math.sin(Math.PI*u))
              + radius*(.23*Math.abs(v)+.10*v*v*Math.sin(23*u+angle+v));
            const n = positions.length/3;
            positions.push(p.x,p.y,p.z);
            const vein = Math.pow(Math.max(0,Math.cos(40*u-4*Math.abs(v))),8);
            const c = tint.clone().multiplyScalar(1-.17*v*v+.13*vein+(k === 0 ? .32 : 0));
            colors.push(c.r,c.g,c.b);
            if (j && k > -6) indices.push(n-14,n-1,n,n-14,n,n-13);
          }
        }
      }
    });
    leaves.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    leaves.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    leaves.setIndex(indices);
    const wood = mergeGeometries(branches);
    const bounds = new THREE.Box3().setFromBufferAttribute(leaves.getAttribute('position') as THREE.BufferAttribute);
    const center = bounds.getCenter(new V()), size = bounds.getSize(new V());
    // Fit only the crown so the planter stays circular and the roots stay in the soil.
    for (const geometry of [wood, leaves]) {
      geometry.translate(-center.x,-.25,-center.z);
      geometry.scale(width/size.x,(height-.25)/(bounds.max.y-.25),depth/size.z);
      geometry.translate(0,.25,0);
      geometry.computeVertexNormals();
    }
    group.add(new THREE.Mesh(wood,matte('#705440')), new THREE.Mesh(leaves,
      new THREE.MeshStandardMaterial({ vertexColors:true, side:THREE.DoubleSide, roughness:.88 })));
    return group;
  },
};

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const seatDepth = cm(47, 'user_supplied', 'Zitdiepte').metres;
const seatHeight = cm(50, 'assumed', 'Midden van opgegeven bereik 45–55 cm').metres;
const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .9 });
const V = THREE.Vector3;
type Point = [number, number, number];

// A staggered knit repeat. Mipmaps blend the holes at room scale.
function knit() {
  const pixels = new Uint8Array(16 * 16 * 4);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = (x + (y < 8 ? 0 : 8)) % 16 - 7.5;
      const d = Math.hypot(dx * .75, y % 8 - 3.5);
      const shade = Math.min(255, 195 + 10 * d);
      pixels.set([shade, shade, shade, d < 2.4 ? 35 : 255], 4 * (16 * y + x));
    }
  }
  const map = new THREE.DataTexture(pixels, 16, 16);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(115, 228);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const officeChair: AssetPrefabDefinition = {
  prefabId: 'office_chair',
  defaultLabel: 'Bureaustoel · gedempt rood mesh met warmgrijs frame',
  defaultDimensions: {
    width: cm(66, 'assumed', 'Buitenmaat armleggers en wielen naar vooraanzicht'),
    depth: cm(64, 'assumed', 'Stervoet inclusief wielen naar zijaanzicht'),
    height: cm(106, 'assumed', 'Midden van opgegeven bereik 101–111 cm'),
  },
  build3D({ width, depth, height, registerInteractiveDoor }) {
    const group = new THREE.Group();
    const carriage = new THREE.Group(), swivel = new THREE.Group();
    group.add(carriage);
    carriage.add(swivel);
    let parent = swivel;
    const frame = matte('#bdbcb6'), pads = matte('#b8b2a7');
    const tire = matte('#282832'), hub = matte('#464650'), steel = matte('#777680');
    const binding = matte('#9f3934');
    const fabric = matte('#b7473e');
    fabric.map = knit();
    fabric.side = THREE.DoubleSide;
    fabric.transparent = true;
    fabric.depthWrite = false;

    function add(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }
    function block(w: number, h: number, d: number, r: number, ...center: Point) {
      return add(new RoundedBoxGeometry(w, h, d, 3, r), frame, ...center);
    }
    function cylinder(r: number, h: number, mat: THREE.Material, ...center: Point) {
      return add(new THREE.CylinderGeometry(r, r, h, 24), mat, ...center);
    }
    function rail(points: THREE.Vector3[], radius: number, material = frame) {
      const curve = new THREE.CatmullRomCurve3(points);
      return add(new THREE.TubeGeometry(curve, Math.max(20, points.length), radius, 10), material);
    }

    // One tensioned sling from the waterfall lip through the lumbar curve to the crown.
    // Profile coordinates are half-width, elevation and forward distance.
    const front = .285, rear = front - seatDepth;
    const profile = new THREE.CatmullRomCurve3([
      new V(.192, .464, front), new V(.228, .485, .263), new V(.247, .502, .206),
      new V(.249, seatHeight, .035), new V(.238, .489, -.135),
      new V(.232, .502, rear), new V(.227, .548, rear),
      new V(.217, .711, -.119), new V(.208, .848, -.147),
      new V(.209, 1.011, -.207), new V(.197, 1.041, -.222), new V(.161, height - .005, -.228),
    ]);
    const cols = 48, rows = 88;
    function surface(u: number, t: number) {
      const p = profile.getPoint(t);
      const edge = u * u;
      const back = THREE.MathUtils.smoothstep(t, .42, .62);
      const crown = THREE.MathUtils.smoothstep(t, .8, 1);
      return new V(u * p.x, p.y + edge * (.014 * (1 - back) - .014 * crown),
        p.z + edge * (.044 * back - .018 * (1 - back)));
    }
    const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
    let length = 0;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      if (j) length += surface(0, t).distanceTo(surface(0, (j - 1) / rows));
      for (let i = 0; i <= cols; i++) {
        const p = surface(2 * i / cols - 1, t);
        vertices.push(...p.toArray());
        uv.push(p.x * 2, length);
        const a = j * (cols + 1) + i, b = a + cols + 1;
        if (j < rows && i < cols) indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const sling = new THREE.BufferGeometry();
    sling.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    sling.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    sling.setIndex(indices);
    sling.computeVertexNormals();
    add(sling, fabric).name = 'office_chair_sling';
    for (const t of [0, 1]) {
      const edge = Array.from({ length: cols + 1 }, (_, i) => surface(2 * i / cols - 1, t));
      rail(edge, .005, binding);
      if (t) rail(edge.map(p => p.clone().add(new V(0, -.012, -.034))), .012);
    }
    for (const side of [-1, 1]) {
      const edge = Array.from({ length: rows + 1 }, (_, j) => surface(side, j / rows));
      rail(edge, .005, binding);
      const rim = edge.slice(8, -7).map((p, i) => {
        // Offset along the fabric normal, including the tight bend behind the seat.
        const j = i + 8;
        const across = p.clone().sub(surface(side * .99, j / rows)).multiplyScalar(side);
        const along = edge[Math.min(rows, j + 1)].clone().sub(edge[j - 1]);
        const normal = across.cross(along).normalize();
        return p.clone().addScaledVector(normal, -.018).add(new V(-side * .006, 0, 0));
      });
      rim.push(surface(side, 1).add(new V(0, -.012, -.034)));
      rail(rim, .013);
      // Split rear support leaves a slot behind the lumbar bend.
      const point = (x: number, y: number, z: number) => new V(side * x, y, z);
      rail([point(.05,.38,0), point(.104,.427,-.154), point(.148,.486,-.232),
        point(.185,.61,-.183), rim[48].clone().add(new V(0, 0, -.013))], .021);
      rail([point(.041,.35,0), point(.133,.38,.068), point(.205,.487,.154)], .019);
      rail([point(.064,.35,0), point(.268,.432,-.054), point(.285,.462,-.053),
        point(.285,.616,.012)], .018);
      const sleeve = block(.034,.163,.065,.016,side * .285,.536,-.022);
      sleeve.rotation.x = .4;
      cylinder(.014,.054,frame,side * .285,.636,.013);
      block(.067,.029,.103,.014,side * .285,.658,.035);
      block(.09,.031,.216,.015,side * .285,.677,.067).material = pads;
    }
    block(.207,.074,.178,.035,0,.373,0);
    block(.18,.09,.121,.026,0,.425,-.059).rotation.x = .24;
    parent = carriage;
    cylinder(.022,.151,hub,0,.103,0);
    cylinder(.014,.171,steel,0,.259,0);
    cylinder(.026,.012,tire,0,.184,0);
    cylinder(.038,.023,frame,0,.333,0);
    add(new THREE.CylinderGeometry(.047,.068,.062,32),frame,0,.145,0);

    // Five tapered spokes with paired dark rollers and inset hubs.
    const wheels: THREE.Group[] = [];
    const wheelRadius = .029;
    const radius = (.64 - 2 * wheelRadius) / (1 + Math.cos(Math.PI / 5));
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4;
      const x = radius * Math.sin(angle), z = radius * Math.cos(angle);
      const spoke = new RoundedBoxGeometry(.078,.055,radius,2,.009);
      const pos = spoke.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const t = pos.getZ(k) / radius + .5;
        pos.setXYZ(k, pos.getX(k) * (1 - .66*t), .146 - .052*t + pos.getY(k) * (1 - .56*t), radius*t);
      }
      spoke.computeVertexNormals();
      add(spoke,frame).rotation.y = angle;
      cylinder(.014,.038,frame,x,.083,z);
      cylinder(.009,.028,steel,x,.056,z);
      const wheel = new THREE.Group();
      wheel.position.set(x, wheelRadius, z);
      carriage.add(wheel);
      wheels.push(wheel);
      parent = wheel;
      cylinder(.021,.041,tire,0,0,0).rotation.z = Math.PI / 2;
      for (const side of [-1,1]) {
        cylinder(wheelRadius,.013,tire,side*.016,0,0).rotation.z = Math.PI / 2;
        cylinder(.023,.003,hub,side*.022,0,0).rotation.z = Math.PI / 2;
      }
      parent = carriage;
    }
    const box = new THREE.Box3().setFromObject(group, true);
    const center = box.getCenter(new V()), size = box.getSize(new V());
    const rest = new V(-center.x, -box.min.y, -center.z);
    carriage.position.copy(rest);
    if (registerInteractiveDoor) {
      // Keep the original silhouette under a stationary pointer throughout the roll.
      const target = carriage.clone();
      target.visible = false;
      group.add(target);
      const triggerMeshes: THREE.Mesh[] = [];
      for (const root of [target, carriage]) {
        root.traverse(part => {
          if (!(part instanceof THREE.Mesh)) return;
          if (root === target) {
            part.visible = false;
            part.userData.isInteractiveTrigger = true;
          }
          triggerMeshes.push(part);
        });
      }
      const turn = THREE.MathUtils.degToRad(34);
      const bend = THREE.MathUtils.degToRad(60);
      const arcRadius = .32 / Math.sin(bend);
      registerInteractiveDoor({
        hoverOnly: true,
        triggerMeshes,
        pivots: [{
          group: swivel, closedAngle: 0, currentAngle: 0, openAngle: turn, durationSeconds: .68,
          onUpdate(_, t) {
            // Local -Z rolls away from the desk, -X bends towards the rear window.
            const heading = bend * THREE.MathUtils.smoothstep(t, 0, 1);
            carriage.position.x = rest.x - arcRadius * (1 - Math.cos(heading));
            carriage.position.z = rest.z - arcRadius * Math.sin(heading);
            swivel.rotation.y = turn * THREE.MathUtils.smoothstep(t, .12, 1);
            for (const wheel of wheels) {
              wheel.rotation.set(-arcRadius * heading / wheelRadius, heading, 0, 'YXZ');
            }
          },
        }],
      });
    }
    group.scale.set(width / size.x, height / size.y, depth / size.z);
    return group;
  },
};

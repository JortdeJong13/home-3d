import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm, m } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: .88 });

// Full-length oak strips with gentle shifts in colour and grain direction.
// The entire desktop uses one map, so no floorboard joints repeat across it.
function createDeskOakMap() {
  const width = 512, height = 256;
  const data = new Uint8Array(width * height * 4);
  const cuts = [0, .14, .32, .47, .66, .84, 1];
  const tones = [2, -3, 0, 3, -2, 1];
  for (let y = 0; y < height; y++) {
    const v = (y + .5) / height;
    const strip = cuts.findIndex(end => end > v) - 1;
    const phase = strip * 2.37;
    const across = (v - cuts[strip]) / (cuts[strip + 1] - cuts[strip]);
    for (let x = 0; x < width; x++) {
      const u = (x + .5) / width;
      const bend = .055 * Math.sin(5 * u + phase) + .022 * Math.sin(11 * u - phase);
      const flow = across + bend + .12 * Math.sin(phase) * u;
      const grain = 2.6 * Math.sin(flow * 13 + phase) + 1.4 * Math.sin(flow * 34 + 2 * u);
      const tone = Math.round(tones[strip] + grain);
      const i = 4 * (y * width + x);
      data[i] = 209 + tone;
      data[i + 1] = 163 + tone;
      data[i + 2] = 126 + tone;
      data[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(data, width, height);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const officeDesk: AssetPrefabDefinition = {
  prefabId: 'office_desk',
  defaultLabel: 'Bureau · licht eiken met witte verstelbare poten',
  defaultDimensions: {
    width: cm(180, 'user_supplied', 'Breedte bureaublad'),
    depth: cm(90, 'user_supplied', 'Diepte bureaublad'),
    height: cm(75, 'user_supplied', 'Inclusief blad'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const thickness = cm(2.5, 'user_supplied', 'Dikte bureaublad').metres;
    const legHeight = height - thickness;
    // Broad corners in plan, with a much smaller eased edge around the rim.
    const radius = cm(10, 'assumed', 'Afronding naar productfoto').metres;
    const bevel = .002;
    const shape = new THREE.Shape();
    for (let i = 0; i < 4; i++) {
      const x = (i === 0 || i === 3 ? 1 : -1) * (width / 2 - radius);
      const y = (i < 2 ? 1 : -1) * (depth / 2 - radius);
      shape.absarc(x, y, radius - bevel, i * Math.PI / 2, (i + 1) * Math.PI / 2, false);
    }
    shape.closePath();
    const slab = new THREE.ExtrudeGeometry(shape, {
      depth: thickness - 2 * bevel, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: 3, curveSegments: 8,
    });
    slab.rotateX(-Math.PI / 2).translate(0, legHeight + bevel, 0);
    const { position, uv } = slab.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, .5 + position.getX(i) / width, .5 - position.getZ(i) / depth);
    }
    const oak = matte('#ffffff');
    oak.map = createDeskOakMap();
    const top = new THREE.Mesh(slab, oak);
    top.name = 'office_desktop';
    group.add(top);

    const white = matte('#f4f3ee');
    const leg = new THREE.Group();
    function section(radius: number, bottom: number, end: number, material: THREE.Material) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, end - bottom, 32), material);
      tube.position.y = (bottom + end) / 2;
      leg.add(tube);
    }
    const joint = legHeight - .60;
    section(.022, 0, .006, matte('#252527'));
    section(.022, .006, joint, white);
    section(.025, joint, joint + .005, matte('#e1e0db'));
    section(.025, joint + .005, legHeight - .003, white);
    section(.06, legHeight - .003, legHeight, matte('#cdcdc9'));
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const copy = leg.clone();
      copy.position.set(x * (width / 2 - .105), 0, z * (depth / 2 - .105));
      group.add(copy);
    }
    return group;
  },
};

const pixelUnit = 32 * .0254 / Math.hypot(16, 9);
const rim = .006;
const chin = .016;

export const officeMonitor: AssetPrefabDefinition = {
  prefabId: 'office_monitor_lg',
  defaultLabel: 'LG 32″ · wandmonitor',
  defaultDimensions: {
    width: m(16 * pixelUnit + 2 * rim, 'assumed', '32 inch, 16:9 en geschatte zijranden'),
    height: m(9 * pixelUnit + rim + chin, 'assumed', '32 inch, 16:9 en bredere onderrand naar foto'),
    depth: cm(6.5, 'user_supplied', 'Van muur tot schermfront inclusief beugel'),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const black = matte('#191a1d');
    // Depths measured from the wall. The white rear shell steps in behind the black bezel.
    function layer(w: number, h: number, back: number, front: number, y: number, material: THREE.Material) {
      const part = new THREE.Mesh(new RoundedBoxGeometry(w, h, front - back, 2, .003), material);
      part.position.set(0, y, (back + front - depth) / 2);
      group.add(part);
    }
    layer(.13, .13, 0, .018, height / 2, black);
    const shell = matte('#f5f3ed');
    layer(width * .67, height * .63, .018, .043, height / 2, shell);
    layer(width - .001, height - .001, .043, .05, height / 2, shell);
    layer(width, height, .05, depth - .001, height / 2, black);
    layer(width - 2 * rim, height - rim - chin, depth - .001, depth,
      (height + chin - rim) / 2, matte('#292d34'));

    // Small silver mark centred on the wider lower bezel.
    const silver = matte('#bdbfc2');
    const badge = new THREE.Mesh(new THREE.CircleGeometry(.0036, 24), silver);
    badge.position.set(-.0045, chin / 2, depth / 2 - .0009);
    group.add(badge);
    for (const [x, y, w, h] of [
      [.0006, 0, .0012, .006], [.002, -.0024, .004, .0012],
      [.0046, 0, .0012, .006], [.0065, .0024, .004, .0012],
      [.0065, -.0024, .004, .0012], [.008, -.001, .0012, .003], [.007, 0, .002, .001],
    ]) {
      const stroke = new THREE.Mesh(new THREE.PlaneGeometry(w, h), silver);
      stroke.position.set(x, chin / 2 + y, badge.position.z);
      group.add(stroke);
    }
    return group;
  },
};

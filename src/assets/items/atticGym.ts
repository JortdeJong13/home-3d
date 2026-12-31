import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOOR_FINISH_TOP } from '../../model/houseData';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';
import { getLightOakTextures } from './lightOakTextures';

const matte = (color: string, map: THREE.Texture | null = null) =>
  new THREE.MeshStandardMaterial({ color, map, roughness: .88 });

// Work in distances from the wall. The two prefabs face +Z before placement.
function fittings(depth: number) {
  const group = new THREE.Group();
  function add(shape: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, d: number) {
    const mesh = new THREE.Mesh(shape, mat);
    mesh.position.set(x, y, d - depth / 2);
    group.add(mesh);
    return mesh;
  }
  function box(mat: THREE.Material, w: number, h: number, t: number, x: number, y: number, d: number, r = .003) {
    return add(new RoundedBoxGeometry(w, h, t, 1, r), mat, x, y, d);
  }
  function brace(mat: THREE.Material, x: number, y: number, d: number,
                 endY: number, endD: number, w: number, t: number) {
    const length = Math.hypot(endY - y, endD - d);
    const bar = box(mat, w, length, t, x, (y + endY) / 2, (d + endD) / 2);
    bar.rotation.x = Math.atan2(endD - d, endY - y);
  }
  return { group, add, box, brace };
}

const wallBarsSource = 'NOHRD WallBar Eiken 10 treden · waterrower.nl/product/nohrd-wallbar-eiken/';
export const oakWallBarsPrefab: AssetPrefabDefinition = {
  prefabId: 'oak_wall_bars',
  defaultLabel: 'NOHRD WallBar Eiken · 10 sporten met uitstaande optrekarm',
  defaultDimensions: {
    width: cm(79, 'user_supplied', wallBarsSource),
    depth: cm(51, 'user_supplied', 'NOHRD WallBars maatschets met uitgeklapte arm (ingeklapt 13 cm)'),
    height: cm(230, 'user_supplied', wallBarsSource),
  },
  build3D({ width, depth, height }) {
    const { group, box, add, brace } = fittings(depth);
    const { oakVertMap, oakHorizMap } = getLightOakTextures();
    const oak = matte('#ffdfbe', oakVertMap);
    const slat = matte('#fff0d6', oakHorizMap);
    const steel = matte('#414044');
    const bolt = matte('#a39885');
    const side = width / 2 - .022;
    const gripD = depth - .042;
    const gripY = height - .042;
    const hinge = height - .522;
    const rung = new THREE.CylinderGeometry(.019, .019, 2 * side, 24);
    for (let i = 0; i < 10; i++) {
      const y = .133 + i * .193;
      add(rung, oak, 0, y, .096).rotation.z = Math.PI / 2;
    }
    for (const sign of [-1, 1]) {
      const x = sign * side;
      // The rails stand clear of the skirting. Only the steel brackets touch the wall.
      box(oak, .038, height, .106, x, height / 2, .077, .018);
      for (const y of [.23, hinge]) {
        box(steel, .059, .081, .006, x - sign * .041, y, .003);
        box(steel, .006, .081, .102, x - sign * .022, y, .051);
        add(new THREE.CylinderGeometry(.008, .008, .044, 12), steel, x, y, .069).rotation.z = Math.PI / 2;
      }
      const armX = x - sign * .041;
      brace(oak, armX, hinge, .093, gripY, gripD, .042, .084);
      for (const [y, d] of [[hinge, .093], [gripY, gripD]]) {
        add(new THREE.CylinderGeometry(.042, .042, .042, 32), oak, armX, y, d).rotation.z = Math.PI / 2;
        add(new THREE.CylinderGeometry(.011, .011, .004, 16), bolt, armX + sign * .022, y, d).rotation.z = Math.PI / 2;
      }
      // Tension cords keep the upper frame at its open angle.
      brace(steel, armX, height - .093, .079, height - .185, .357, .004, .004);
      add(new THREE.CylinderGeometry(.012, .012, .045, 16), steel, armX, height - .185, .357).rotation.z = Math.PI / 2;
    }
    add(rung, oak, 0, gripY, gripD).rotation.z = Math.PI / 2;
    box(slat, width - .16, .082, .041, 0, height - .288, .276, .007);
    for (let i = -2; i <= 2; i++) {
      add(new THREE.CylinderGeometry(.014, .014, .003, 20), steel, i * .117, height - .288, .297).rotation.x = Math.PI / 2;
    }
    return group;
  },
};

// White print follows the curvature of the black vinyl. No external fonts or image requests.
function legendPrint() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#edece9';
  ctx.translate(128, 112);
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.moveTo(-92, 26);
    ctx.bezierCurveTo(-176, -44, 14, -74, 91, -6);
    ctx.bezierCurveTo(22, -32, -142, -43, -92, 26);
    ctx.fill();
    ctx.rotate(Math.PI);
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, 418);
  ctx.rotate(Math.PI / 2);
  ctx.font = 'italic 900 144px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('LEGEND', 0, 0, 460);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const bagSource = 'Legend Sports Pro Line Bisonyl 180 × Ø 35 cm';
// Left roof plane at the requested bag centre. Checked against the assembled lining.
const pitch = 3.04 / 1.845;
const plateWidth = .064;
export const bagCentreX = 2.07;
const roofAtAxis = 1.50 + (bagCentreX - 1.14) * pitch - FLOOR_FINISH_TOP - .10;
export const roofPunchingBagPrefab: AssetPrefabDefinition = {
  prefabId: 'roof_punching_bag',
  defaultLabel: 'Legend Pro Line · hangende bokszak aan de kap',
  defaultDimensions: {
    width: cm(35, 'user_supplied', bagSource),
    depth: cm(35, 'user_supplied', bagSource),
    height: cm(100 * (roofAtAxis + pitch * plateWidth / 2), 'calculated', 'Hoogste rand van de schuine ophangplaat'),
  },
  build3D({ depth, height, registerInteractiveDoor }) {
    const { group, add, box } = fittings(depth);
    const metal = matte('#343337');
    const vinyl = matte('#29282c');
    const piping = matte('#201f22');
    const zinc = matte('#a6a4a0');
    const axis = depth / 2;
    const profile = [
      [0, 0], [.142, 0], [.157, .004], [.168, .013], [.173, .033],
      [.173, 1.755], [.17, 1.778], [.156, 1.797], [.144, 1.80], [0, 1.80],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(profile, 64), vinyl, 0, 0, axis).name = 'Legend Pro Line 180';
    for (const y of [.045, 1.75]) {
      add(new THREE.TorusGeometry(.172, .003, 8, 64), piping, 0, y, axis).rotation.x = Math.PI / 2;
    }
    const print = legendPrint();
    if (print) {
      const ink = matte('#ffffff', print);
      ink.alphaTest = .5;
      add(new THREE.CylinderGeometry(.1736, .1736, 1.31, 48, 1, true, -1.02, 2.04), ink, 0, .805, axis);
    }
    const body = group.children.slice();
    // Concept only. The plate follows the slope, the swivel hangs vertically.
    const top = height - pitch * plateWidth / 2;
    const plate = new THREE.BoxGeometry(plateWidth, .016, .15);
    plate.applyMatrix4(new THREE.Matrix4().makeShear(pitch, 0, 0, 0, 0, 0));
    add(plate, metal, 0, top - .008, axis);
    const pivotY = top - .086;
    add(new THREE.CylinderGeometry(.009, .009, .067, 16), zinc, 0, top - .04, axis);
    const eye = new THREE.TorusGeometry(.017, .004, 8, 24);
    add(eye, zinc, 0, pivotY, axis);
    const chainStart = group.children.length;
    add(eye, zinc, 0, 2.234, axis);
    const coil = Array.from({ length: 121 }, (_, i) =>
      new THREE.Vector3(.019 * Math.cos(i * Math.PI / 6), i * .00065, .019 * Math.sin(i * Math.PI / 6)));
    coil.unshift(new THREE.Vector3(0, -.017, 0));
    coil.push(new THREE.Vector3(0, .095, 0));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 144, .0035, 6), zinc, 0, 2.124, axis);
    add(eye, zinc, 0, 2.092, axis).rotation.y = Math.PI / 2;

    const links: THREE.BufferGeometry[] = [];
    const link = new THREE.TorusGeometry(.009, .0024, 6, 16);
    link.scale(1, 1.65, 1);
    const extension = pivotY - 2.234;
    const count = 2 * Math.round(extension / .044) + 1;
    for (let j = 0; j < count; j++) {
      links.push(link.clone().rotateY((j + 1) % 2 * Math.PI / 2)
        .translate(0, 2.234 + (j + .5) * extension / count, 0));
    }
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (.25 + i / 2);
      const dx = Math.sin(a), dz = Math.cos(a);
      box(piping, .058, .151, .008, dx * .172, 1.681, axis + dz * .172, .004).rotation.y = a;
      add(new THREE.CylinderGeometry(.007, .007, .006, 12), zinc, dx * .177, 1.644, axis + dz * .177)
        .rotation.set(Math.PI / 2, a, 0, 'YXZ');
      add(eye, zinc, dx * .174, 1.767, axis + dz * .174).rotation.y = a;
      // Each chain runs from the webbing ring to the common swivel.
      const tilt = -Math.atan2(.174, .31);
      for (let j = 0; j < 15; j++) {
        const f = (j + .5) / 15;
        const radius = .174 * (1 - f);
        links.push(link.clone().rotateY(j % 2 * Math.PI / 2).rotateX(tilt).rotateY(a)
          .translate(dx * radius, 1.778 + f * .31, dz * radius));
      }
    }
    add(mergeGeometries(links), zinc, 0, 0, axis);

    const swing = new THREE.Group();
    swing.position.set(0, pivotY, 0);
    group.add(swing);
    for (const part of [...body, ...group.children.slice(chainStart, -1)]) swing.attach(part);

    // Damped small-angle pendulum in two axes. Limit total energy so
    // repeated punches cannot drive the base more than ~29 cm sideways.
    const angle = new THREE.Vector2(), velocity = new THREE.Vector2();
    const omega = Math.sqrt(9.81 / (pivotY - .90)), damping = .86;
    const frequency = Math.sqrt(omega ** 2 - damping ** 2);
    function punch(hit: THREE.Intersection) {
      // Swing away from the contact point, from either side of the bag.
      const impact = swing.worldToLocal(hit.point.clone());
      const impulse = new THREE.Vector2(impact.z, -impact.x);
      if (impulse.lengthSq() < 1e-6) impulse.x = 1;
      velocity.add(impulse.setLength(.14 + Math.random() * .08));
      const limit = omega * Math.sqrt(Math.max(0, (.29 / pivotY) ** 2 - angle.lengthSq()));
      velocity.clampLength(0, limit);
    }
    function animate(dt: number) {
      if (!angle.lengthSq() && !velocity.lengthSq()) return false;
      // Exact damped oscillator step, independent of render frame rate.
      const decay = Math.exp(-damping * dt);
      const c = decay * Math.cos(frequency * dt);
      const s = decay * Math.sin(frequency * dt) / frequency;
      const previous = angle.clone();
      angle.multiplyScalar(c + damping * s).addScaledVector(velocity, s);
      velocity.multiplyScalar(c - damping * s).addScaledVector(previous, -omega * omega * s);
      if (angle.lengthSq() + velocity.lengthSq() / omega ** 2 < 1e-7) {
        angle.set(0, 0);
        velocity.set(0, 0);
      }
      swing.rotation.set(angle.x, 0, angle.y);
      return true;
    }
    registerInteractiveDoor?.({
      clickOnly: true, onClick: punch, triggerMeshes: body,
      pivots: [{ group: swing, openAngle: 0, closedAngle: 0, currentAngle: 0, onAnimate: animate }],
    });
    return group;
  },
};

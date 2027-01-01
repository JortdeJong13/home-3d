import * as THREE from 'three';
import type { InteractiveDoorPivot } from '../../viewer/interactiveDoors';

// Order 47359/1, positions 1, 5, 8 and 10. Internal dimensions and travel
// are estimates. Local origin is the bottom front edge, depth runs towards -Z.
const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
const porcelain = matte(0xf6f4ee);
const rail = matte(0xaaa9a4);
const graphite = matte(0x555855);
const oak = matte(0xdac09a);
const oakEdge = matte(0xd3b88f);
const glass = new THREE.MeshStandardMaterial({
  color: 0xb9d7d6, transparent: true, opacity: 0.38, depthWrite: false, roughness: 0.28,
});

function box(parent: THREE.Group, mat: THREE.Material, w: number, h: number, d: number,
  x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function tray(parent: THREE.Group, w: number, h: number, d: number,
  mat: THREE.Material, sides = mat, t = 0.008) {
  box(parent, mat, w, t, d, 0, t / 2, -d / 2);
  for (const sign of [-1, 1]) {
    box(parent, mat, w, h - t, t, 0, (h + t) / 2, -d / 2 + sign * (d - t) / 2);
    box(parent, sides, t, h - t, d - 2 * t, sign * (w - t) / 2, (h + t) / 2, -d / 2);
    if (sides === glass) {
      box(parent, rail, t, 0.032, d - 2 * t, sign * (w - t) / 2, t + 0.016, -d / 2);
    }
  }
}

export function cookDrawer(parent: THREE.Group, w: number, cutlery: boolean) {
  const d = 0.42;
  tray(parent, w, cutlery ? 0.09 : 0.24, d, porcelain, glass);
  if (cutlery) {
    // ZB9056EI1 natural oak insert, long utensil bays flanking the centre.
    const insert = new THREE.Group();
    insert.position.set(0, 0.008, -0.01);
    parent.add(insert);
    tray(insert, w - 0.02, 0.055, 0.40, oak);
    for (const i of [-2, -1, 0, 1, 2]) {
      box(insert, oakEdge, 0.008, 0.047, Math.abs(i) === 2 ? 0.384 : 0.27,
        i * 0.105, 0.0315, Math.abs(i) === 2 ? -0.20 : -0.143);
    }
    box(insert, oakEdge, 0.412, 0.047, 0.008, 0, 0.0315, -0.282);
  } else {
    // ZTH90AG lid rack along one side of the pan basket.
    for (let i = 0; i < 4; i++) {
      box(parent, rail, 0.006, 0.115, 0.30, w / 2 - 0.05 - i * 0.046, 0.0655, -0.21);
    }
  }
}

export function wasteSorter(parent: THREE.Group, w: number) {
  tray(parent, w, 0.075, 0.45, graphite);
  const binW = w / 2 - 0.022;
  for (const sign of [-1, 1]) {
    const bin = new THREE.Group();
    bin.name = sign < 0 ? 'waste_bin_left' : 'waste_bin_right';
    bin.position.set(sign * (binW + 0.012) / 2, 0.008, -0.03);
    parent.add(bin);
    tray(bin, binW, 0.365, 0.39, rail, rail, 0.005);
    for (const edge of [-1, 1]) {
      box(bin, graphite, binW + 0.01, 0.014, 0.01, 0, 0.365, -0.195 + edge * 0.195);
      box(bin, graphite, 0.01, 0.014, 0.38, edge * binW / 2, 0.365, -0.195);
    }
  }
}

export function pantryPivots(parent: THREE.Group, x: number, floor: number, front: number,
  vegetableBox: boolean): InteractiveDoorPivot[] {
  // One shallow drawer over two baskets. Fan out after the door clears
  // the runners and reverse the same path before closing.
  return [0, 0.265, 0.505].map((rise, index) => {
    const drawer = new THREE.Group();
    drawer.name = `pantry_${vegetableBox ? 'right' : 'left'}_${index}`;
    drawer.position.set(x, floor + rise, front);
    parent.add(drawer);
    const h = index === 2 ? 0.095 : 0.175;
    tray(drawer, 0.51, h, 0.48, porcelain, glass);
    box(drawer, rail, 0.51, 0.012, 0.014, 0, h, 0.004);
    if (vegetableBox && index === 0) {
      const tub = new THREE.Group();
      tub.name = 'pantry_box_ZPB6056';
      tub.position.set(0, 0.008, -0.02);
      drawer.add(tub);
      tray(tub, 0.472, 0.19, 0.44, porcelain);
      box(tub, glass, 0.48, 0.008, 0.448, 0, 0.194, -0.22).name = 'pantry_clear_lid';
      box(tub, porcelain, 0.115, 0.012, 0.024, 0, 0.204, -0.035);
    }
    return {
      group: drawer, closedAngle: 0, currentAngle: 0, openAngle: 1, durationSeconds: 1,
      onUpdate: (_angle, t) => {
        drawer.position.z = front + (0.46 - index * 0.15) * THREE.MathUtils.smoothstep(t, 0.5, 1);
      },
    };
  });
}

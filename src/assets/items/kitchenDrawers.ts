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
  mat: THREE.Material, t = 0.008) {
  box(parent, mat, w, t, d, 0, t / 2, -d / 2);
  for (const sign of [-1, 1]) {
    box(parent, mat, w, h - t, t, 0, (h + t) / 2, -d / 2 + sign * (d - t) / 2);
    box(parent, mat, t, h - t, d - 2 * t, sign * (w - t) / 2, (h + t) / 2, -d / 2);
  }
}

function drawerTray(parent: THREE.Group, w: number, h: number, d: number) {
  tray(parent, w, h, d, porcelain);
  // Runners sit against the outside faces, with no shared visible surfaces.
  for (const sign of [-1, 1]) {
    box(parent, rail, 0.008, 0.032, d - 0.024, sign * (w + 0.008) / 2, 0.028, -d / 2);
  }
}

export function cookDrawer(parent: THREE.Group, w: number, cutlery: boolean) {
  const d = 0.42;
  drawerTray(parent, w, cutlery ? 0.09 : 0.24, d);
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
  // Allow 8 mm for each carrier wall and 8 mm of air on each side
  // and between the two rims. The lip sits on top of the bin walls.
  const gap = 0.008;
  const rimW = (w - 2 * 0.008 - 3 * gap) / 2;
  const rimD = 0.37;
  const lip = 0.01;
  const height = 0.46;
  for (const sign of [-1, 1]) {
    const bin = new THREE.Group();
    bin.name = sign < 0 ? 'waste_bin_left' : 'waste_bin_right';
    bin.position.set(sign * (rimW + gap) / 2, 0.008, -0.225);
    parent.add(bin);
    const body = new THREE.Group();
    body.position.z = (rimD - lip) / 2;
    bin.add(body);
    tray(body, rimW - lip, height, rimD - lip, rail, 0.005);
    for (const edge of [-1, 1]) {
      box(bin, graphite, rimW, lip, lip, 0, height + lip / 2, edge * (rimD - lip) / 2);
      box(bin, graphite, lip, lip, rimD - 2 * lip, edge * (rimW - lip) / 2, height + lip / 2, 0);
    }
  }
}

export function pantryPivots(parent: THREE.Group, x: number, floor: number, front: number,
  vegetableBox: boolean): InteractiveDoorPivot[] {
  // The vegetable drawer occupies the two lower slots on the right.
  const slots = vegetableBox ? [0, 2] : [0, 1, 2];
  return slots.map((slot, index) => {
    const doubleHeight = vegetableBox && slot === 0;
    const drawer = new THREE.Group();
    drawer.name = `pantry_${vegetableBox ? 'right' : 'left'}_${index}`;
    drawer.position.set(x, floor + slot * 0.22, front);
    parent.add(drawer);
    const h = doubleHeight ? 0.38 : 0.19;
    drawerTray(drawer, 0.51, h, 0.48);
    box(drawer, rail, 0.51, 0.012, 0.014, 0, h + 0.006, -0.003);
    if (doubleHeight) {
      const tub = new THREE.Group();
      tub.name = 'pantry_box_ZPB6056';
      tub.position.set(0, 0.008, -0.02);
      drawer.add(tub);
      tray(tub, 0.472, h, 0.44, porcelain);
      box(tub, glass, 0.48, 0.008, 0.448, 0, h + 0.004, -0.22).name = 'pantry_clear_lid';
      box(tub, porcelain, 0.115, 0.012, 0.024, 0, h + 0.014, -0.035);
    }
    return {
      group: drawer, closedAngle: 0, currentAngle: 0, openAngle: 1, durationSeconds: 1,
      onUpdate: (_angle, t) => {
        drawer.position.z = front + (0.46 - slot * 0.15) * THREE.MathUtils.smoothstep(t, 0.5, 1);
      },
    };
  });
}

// Position 10, sheet 3. Estimated 51 × 48 cm appliance shelf on telescopic runners.
export function applianceShelf(parent: THREE.Group, x: number, floor: number, front: number,
  finish: THREE.Material): InteractiveDoorPivot {
  const shelf = new THREE.Group();
  shelf.name = 'pantry_appliance_shelf';
  shelf.position.set(x, floor, front);
  parent.add(shelf);
  box(shelf, finish, 0.51, 0.024, 0.48, 0, 0.048, -0.24);
  for (const side of [-1, 1]) {
    const offset = side * 0.225;
    box(parent, rail, 0.032, 0.016, 0.48, x + offset, floor + 0.008, front - 0.24);
    box(shelf, graphite, 0.024, 0.02, 0.48, offset, 0.026, -0.24);
  }
  return {
    group: shelf, closedAngle: 0, currentAngle: 0, openAngle: 1, durationSeconds: 1,
    onUpdate: (_, t) => {
      shelf.position.z = front + 0.40 * THREE.MathUtils.smoothstep(t, 0.5, 1);
    },
  };
}

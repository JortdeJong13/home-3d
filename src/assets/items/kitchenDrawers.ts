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

// Order 47359/1, position 11. Keep the insulated shell fixed and attach
// the liner and bottle racks to the existing right-hand furniture hinge.
export function coldAppliance(parent: THREE.Group, pivot: THREE.Group, x: number,
  bottom: number, front: number, fridge: boolean, height: number) {
  const name = fridge ? 'fridge' : 'freezer';
  const body = new THREE.Group();
  body.name = name;
  body.position.set(x, bottom, front - 0.032);
  parent.add(body);
  const door = new THREE.Group();
  door.name = name + '_liner';
  door.position.copy(body.position).sub(pivot.position);
  pivot.add(door);

  const white = matte(0xf5f8fa);
  const seal = matte(0xc3ced2);
  const clear = new THREE.MeshStandardMaterial({
    color: 0xb2d4e5, transparent: true, opacity: 0.46, depthWrite: false, roughness: 0.32,
  });
  const w = 0.54;
  const inner = 0.46;
  const d = 0.51;
  const base = 0.04;
  const header = fridge ? 0.04 : 0.065;
  box(body, white, w, base, d, 0, base / 2, -d / 2);
  box(body, white, w, header, d, 0, height - header / 2, -d / 2);
  const cavity = height - base - header;
  for (const sign of [-1, 1]) {
    box(body, white, 0.04, cavity, d, sign * 0.25, base + cavity / 2, -d / 2);
  }
  box(body, white, inner, cavity, 0.06, 0, base + cavity / 2, -0.48);
  box(door, seal, w - 0.008, height - 0.008, 0.003, 0, height / 2, 0.0065);
  box(door, white, w, height, 0.024, 0, height / 2, 0.020);
  box(door, white, 0.434, cavity - 0.02, 0.019, 0, base + cavity / 2, -0.0045);

  function bin(id: string, y: number, h: number, depth: number, z: number) {
    const drawer = new THREE.Group();
    drawer.name = id;
    drawer.position.set(0, y, z);
    body.add(drawer);
    tray(drawer, 0.45, h, depth, clear, 0.005);
    box(drawer, white, 0.45, 0.023, 0.014, 0, h - 0.0115, 0.007);
    box(drawer, seal, 0.18, 0.009, 0.009, 0, h - 0.028, 0.0045);
  }

  if (fridge) {
    // Juno JCN102E0S4. Estimated shelf spacing and rack depths.
    bin('fridge_crisper', base, 0.18, 0.30, -0.145);
    for (const y of [0.23, 0.415, 0.6, 0.785]) {
      box(body, glass, inner, 0.006, 0.305, 0, y, -0.2975).name = 'fridge_shelf';
      box(body, white, inner, 0.012, 0.012, 0, y, -0.139);
    }
    for (const y of [0.085, 0.47, 0.73]) {
      const rack = new THREE.Group();
      rack.name = 'fridge_door_rack';
      rack.position.set(0, y, -0.014);
      door.add(rack);
      tray(rack, 0.39, y < 0.1 ? 0.105 : 0.065, 0.103, clear, 0.005);
      box(rack, white, 0.39, 0.012, 0.103, 0, -0.006, -0.0515);
    }
    box(body, white, 0.024, 0.055, 0.15, 0.218, 0.913, -0.24);
    const lens = matte(0xe4f6ff);
    lens.emissive.setHex(0x899aa4);
    box(body, lens, 0.004, 0.032, 0.103, 0.204, 0.913, -0.24);
  } else {
    // Siemens GI11VAFE0. Fit the three drawers to the existing clear opening.
    const pitch = cavity / 3;
    for (let i = 0; i < 3; i++) {
      bin('freezer_drawer_' + i, base + i * pitch, pitch - 0.016, 0.405, -0.038);
      if (i > 0) box(body, white, inner, 0.008, 0.414, 0, base + i * pitch - 0.004, -0.243);
    }
    box(body, graphite, 0.158, 0.029, 0.003, 0, height - header / 2, 0.0015);
    for (const i of [-2, -1, 0, 1, 2]) {
      box(body, i === 0 ? white : rail, 0.012, 0.005, 0.001, i * 0.023, height - header / 2, 0.0035);
    }
  }
}

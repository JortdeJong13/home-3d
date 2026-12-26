import { cupboardPullFactory } from '../../geometry/cupboardPull';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

export const atticLaundryPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_laundry',
  defaultLabel: 'Waskast met eiken vouwblad en open vakken',
  defaultDimensions: {
    width: cm(271, 'calculated', 'Van X 2,07 naast WTW tot knieschot X 4,78'),
    height: cm(228.6, 'calculated', 'Schuine bovenkant bij X 4,31 m'),
    depth: cm(76.8, 'assumed', 'Inclusief grepen en aansluitruimte'),
  },
  build3D({ registerInteractiveDoor, getMat }) {
    const root = new THREE.Group();
    // Cabinet coordinates from the rear left corner, finished floor level.
    const unit = new THREE.Group();
    unit.position.set(-1.355, 0, -0.384);
    root.add(unit);
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.89 });
    const cream = matte('#eee9df'), white = matte('#faf9f5'), shadow = matte('#746e65');
    const graphite = matte('#303337'), steel = matte('#a8acac'), glass = matte('#394652');
    const cloth = matte('#abbabd'), linen = matte('#d1c5ae');
    const oak = matte('#e1c19b'), panel = matte('#d5b18c');
    const makePull = cupboardPullFactory(getMat('window_frame_cream'));
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });

    function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, mat: THREE.Material,
      x: number, y: number, z: number) {
      const part = new THREE.Mesh(geometry, mat);
      part.position.set(x, y, z);
      part.castShadow = part.receiveShadow = true;
      parent.add(part);
      return part;
    }
    function box(parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number,
      w: number, h: number, d: number, radius = 0) {
      return mesh(parent, radius ? new RoundedBoxGeometry(w,h,d,2,radius) : new THREE.BoxGeometry(w,h,d),
        mat,x,y,z);
    }
    function disc(x: number, y: number, z: number, r: number, d: number, mat: THREE.Material, parent = unit) {
      const part = mesh(parent, new THREE.CylinderGeometry(r,r,d,48),mat,x,y,z);
      part.rotation.x = Math.PI / 2;
      return part;
    }
    // Two floor-standing 60 cm appliances with 20 mm clearance above.
    for (const x of [0.01,0.66,1.31]) box(unit,panel,x,0.435,0.425,0.02,0.87,0.61);
    for (const dryer of [false,true]) {
      const machine = new THREE.Group();
      machine.position.x = dryer ? 0.63 : -0.01;
      unit.add(machine);
      const centerY = 0.415;
      // Hollow front with a fixed rubber seal and recessed drum behind the porthole.
      const casing = new THREE.Shape();
      casing.moveTo(-0.295,-0.41);
      casing.lineTo(0.295,-0.41);
      casing.lineTo(0.295,0.43);
      casing.lineTo(-0.295,0.43);
      casing.closePath();
      const opening = new THREE.Path();
      opening.absarc(0,0,0.18,0,2*Math.PI,true);
      casing.holes.push(opening);
      mesh(machine,new THREE.ExtrudeGeometry(casing,{
        depth:0.57,bevelSize:0.005,bevelThickness:0.005,bevelSegments:3,curveSegments:32,
      }),white,0.35,centerY,0.143);
      disc(0.35,centerY,0.229,0.182,0.18,graphite,machine);
      disc(0.35,centerY,0.321,0.15,0.005,steel,machine);
      disc(0.35,centerY,0.325,0.118,0.004,shadow,machine);
      mesh(machine,new THREE.TorusGeometry(0.183,0.012,12,64),graphite,0.35,centerY,0.714);
      for (let i=0;i<3;i++) {
        const angle = i * 2*Math.PI/3;
        const rib = box(machine,steel,0.35+0.172*Math.sin(angle),centerY+0.172*Math.cos(angle),
          0.515,0.042,0.026,0.34,0.009);
        rib.rotation.z = -angle;
      }
      box(machine,cream,0.35,0.785,0.721,0.594,0.118,0.008,0.003);
      box(machine,graphite,0.519,0.786,0.728,0.205,0.078,0.008,0.004);
      for (let i=0;i<4;i++) box(machine,steel,0.46+i*0.037,0.766,0.733,0.019,0.003,0.002);
      disc(0.35,0.785,0.736,0.042,0.022,steel,machine);
      disc(0.35,0.785,0.748,0.036,0.004,white,machine);
      box(machine,graphite,0.35,0.81,0.751,0.003,0.014,0.002);
      box(machine,shadow,0.16,0.757,0.726,0.143,0.009,0.002);
      const pivot = new THREE.Group();
      pivot.position.set(0.115,centerY,0.74);
      machine.add(pivot);
      box(machine,steel,0.115,centerY,0.729,0.019,0.08,0.024,0.004);
      const rim = disc(0.235,0,-0.01,0.235,0.008,steel,pivot);
      const surround = disc(0.235,0,0.001,0.227,0.014,graphite,pivot);
      const pane = disc(0.235,0,0.01,0.178,0.004,glass,pivot);
      disc(0.235,0,-0.016,0.165,0.005,glass,pivot);
      mesh(pivot,new THREE.TorusGeometry(0.167,0.005,8,48,2.1),steel,0.235,0,0.013).rotation.z=0.85;
      const trigger = disc(0.35,centerY,0.74,0.235,0.024,triggerMat,machine);
      trigger.userData.isInteractiveTrigger = true;
      registerInteractiveDoor?.({
        subId: dryer ? 'droger' : 'wasmachine',
        triggerMeshes: [trigger,rim,surround,pane],
        pivots: [{group:pivot,closedAngle:0,currentAngle:0,openAngle:THREE.MathUtils.degToRad(-108)}],
      });
      if (dryer) {
        for (let i=0;i<5;i++) box(machine,steel,0.185,0.046+i*0.012,0.719,0.2,0.005,0.003);
      } else disc(0.563,0.082,0.72,0.048,0.005,cream,machine);
    }

    // One removable top, relieved at the rear only for the projecting sill.
    const worktop = new THREE.Shape();
    worktop.moveTo(0,0);
    for (const [x,z] of [[0.70,0],[0.70,0.035],[1.13,0.035],[1.13,0],[2.24,0],[2.24,0.76],[0,0.76]]) {
      worktop.lineTo(x,-z);
    }
    worktop.closePath();
    const removableTop = new THREE.Group();
    removableTop.name = 'Demontabel vouwblad met stopcontact';
    unit.add(removableTop);
    mesh(removableTop,new THREE.ExtrudeGeometry(worktop,{depth:0.03,bevelEnabled:false}),
      oak,0,0.87,0).rotation.x = -Math.PI/2;

    const hamperRight = 1.84;
    const cupboardLeft = hamperRight + 0.02;
    const cupboardRight = 2.24;

    // Low-profile brackets screwed from below, clear of the appliance tops.
    for (const [edge, direction] of [[0.02,1],[0.65,-1],[1.30,-1],[1.32,1],[hamperRight,-1]]) {
      for (const z of [0.20,0.64]) {
        box(unit,steel,edge + direction * 0.001,0.862,z,0.002,0.016,0.03);
        box(unit,steel,edge + direction * 0.012,0.869,z,0.024,0.002,0.03);
        mesh(unit,new THREE.CylinderGeometry(0.004,0.004,0.002,12),
          steel,edge + direction * 0.016,0.867,z);
      }
    }

    box(unit,oak,1.78,0.045,0.37,0.92,0.09,0.6);
    box(unit,oak,1.78,0.1,0.4,0.92,0.02,0.64);
    box(unit,panel,hamperRight + 0.01,0.49,0.4,0.02,0.76,0.64);

    // Freestanding linen hamper on the open shelf.
    const basket = new THREE.Group();
    basket.position.set((1.32 + hamperRight) / 2, 0.11, 0.445);
    unit.add(basket);
    function squareContour(path: THREE.Path, half: number, radius: number) {
      const c = half - radius;
      path.moveTo(-c,-half);
      path.lineTo(c,-half);
      path.quadraticCurveTo(half,-half,half,-c);
      path.lineTo(half,c);
      path.quadraticCurveTo(half,half,c,half);
      path.lineTo(-c,half);
      path.quadraticCurveTo(-half,half,-half,c);
      path.lineTo(-half,-c);
      path.quadraticCurveTo(-half,-half,-c,-half);
    }
    const walls = new THREE.Shape();
    squareContour(walls,0.235,0.026);
    const inside = new THREE.Path();
    squareContour(inside,0.221,0.012);
    walls.holes.push(inside);
    mesh(basket,new THREE.ExtrudeGeometry(walls,{
      depth:0.569,bevelThickness:0.003,bevelSize:0.003,bevelSegments:3,curveSegments:6,
    }),linen,0,0.003,0).rotation.x = -Math.PI/2;
    box(basket,linen,0,0.012,0,0.448,0.02,0.448,0.009);
    for (const side of [-1,1]) {
      const loop = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.067,0.495,side*0.237),
        new THREE.Vector3(-0.06,0.59,side*0.248),
        new THREE.Vector3(0,0.621,side*0.25),
        new THREE.Vector3(0.06,0.59,side*0.248),
        new THREE.Vector3(0.067,0.495,side*0.237),
      ]);
      mesh(basket,new THREE.TubeGeometry(loop,24,0.009,8,false),cream,0,0,0);
    }

    // Two shelves leave three 24 cm openings and a rear channel for the socket lead.
    for (const y of [0.36, 0.62]) {
      box(unit,oak,(cupboardLeft + cupboardRight)/2,y,0.41,cupboardRight - cupboardLeft,0.02,0.60);
    }

    // Right hinge at the front edge keeps the door clear of the tall side panel.
    const door = new THREE.Group();
    const doorWidth = cupboardRight - (hamperRight + 0.01) - 0.004;
    door.position.set(cupboardRight - 0.002,0.48,0.741);
    unit.add(door);
    const face = box(door,panel,-doorWidth/2,0,-0.01,doorWidth,0.772,0.02,0.002);
    const pull = makePull();
    pull.rotation.y = Math.PI;
    pull.position.set(-doorWidth + 0.045,0.285,0.027);
    door.add(pull);
    const trigger = box(unit,triggerMat,door.position.x - doorWidth/2,0.48,0.731,doorWidth,0.772,0.02);
    trigger.castShadow = trigger.receiveShadow = false;
    trigger.userData.isInteractiveTrigger = true;
    registerInteractiveDoor?.({
      subId: 'onderkast',
      triggerMeshes: [trigger, face, pull],
      pivots: [{group:door,closedAngle:0,currentAngle:0,openAngle:Math.PI/2}],
    });

    // Route the white countertop socket lead behind the shelves to E32.
    mesh(removableTop,new THREE.CylinderGeometry(0.055,0.055,0.005,48),white,2.08,0.902,0.115);
    mesh(removableTop,new THREE.CylinderGeometry(0.048,0.048,0.002,48),white,2.08,0.905,0.115);
    box(removableTop,cream,2.08,0.906,0.147,0.032,0.002,0.006);
    // Disconnect inside the top compartment before lifting the worktop.
    box(removableTop,graphite,2.08,0.852,0.115,0.036,0.036,0.024,0.003);
    box(unit,graphite,2.08,0.817,0.115,0.032,0.034,0.022,0.003);
    const lead = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.08,0.80,0.115), new THREE.Vector3(2.08,0.69,0.047),
      new THREE.Vector3(2.34,0.48,0.04), new THREE.Vector3(2.34,0.39,0.046),
      new THREE.Vector3(2.34,0.337,0.044),
    ]);
    mesh(unit,new THREE.TubeGeometry(lead,24,0.005,8,false),graphite,0,0,0);
    box(unit,graphite,2.34,0.337,0.044,0.038,0.038,0.042,0.008);

    // Two 20 mm cheeks leave 150 mm clear from x=2.54 to 2.69.
    // Right roof underside: 4.54 m at the ridge (X 2.985), 1.50 m at X 4.78.
    const slope = (4.54 - 1.50) / (4.78 - 2.985);
    const top = (x: number) => 1.50 - 0.01 + (2.71 - x) * slope;
    const lidDrop = 0.02 * Math.hypot(1, slope);
    const underside = (x: number) => top(x) - lidDrop;
    function slopedPanel(x0: number, x1: number, depth: number, lid = false, z = 0, bottom = 0) {
      const profile = new THREE.Shape();
      profile.moveTo(x0, lid ? underside(x0) : bottom);
      profile.lineTo(x1, lid ? underside(x1) : bottom);
      profile.lineTo(x1, lid ? top(x1) : underside(x1));
      profile.lineTo(x0, lid ? top(x0) : underside(x0));
      profile.closePath();
      mesh(unit, new THREE.ExtrudeGeometry(profile, { depth, bevelEnabled: false }),
        lid ? oak : panel, 0, 0, z);
    }
    // Full-depth side with a small rear cable notch behind the shelves.
    slopedPanel(2.24, 2.26, 0.70, false, 0.06);
    slopedPanel(2.24, 2.26, 0.06, false, 0, 0.52);
    box(unit,panel,2.25,0.18,0.03,0.02,0.36,0.06);

    // Flush outer back, with an opening for E32 and its plug below shelf level.
    slopedPanel(2.26, 2.52, 0.02, false, 0, 0.42);
    box(unit,panel,2.39,0.09,0.01,0.26,0.18,0.02);
    box(unit,panel,2.27,0.30,0.01,0.02,0.24,0.02);
    box(unit,panel,2.46,0.30,0.01,0.12,0.24,0.02);

    // Retain the inset back so the open shelves remain 39 cm deep.
    slopedPanel(2.26, 2.52, 0.02, false, 0.35);
    for (const y of [0.01,0.30,0.59,0.88,1.23,1.56]) {
      box(unit,oak,2.39,y,0.565,0.26,0.02,0.39);
    }
    slopedPanel(2.52, 2.54, 0.76);
    slopedPanel(2.69, 2.71, 0.76);
    slopedPanel(2.54, 2.69, 0.02);
    slopedPanel(2.24, 2.71, 0.76, true);
    box(unit,oak,2.615,0.01,0.39,0.15,0.02,0.74);

    box(unit,cloth,2.587,0.745,0.47,0.045,1.40,0.38,0.022);
    disc(2.642,0.745,0.47,0.02,0.42,steel);
    for (const sign of [-1,1]) {
      const leg = mesh(unit,new THREE.CylinderGeometry(0.012,0.012,1.43,16),
        steel,2.642+sign*0.015,0.745,0.47);
      leg.rotation.x = sign*0.135;
      for (const y of [0.037,1.453]) disc(2.642+sign*0.015,y,0.47,0.017,0.39,graphite);
    }

    // Iron, detergent and folded towels in separate open compartments.
    box(unit,steel,2.39,0.613,0.56,0.13,0.026,0.28,0.012);
    box(unit,white,2.39,0.654,0.56,0.12,0.064,0.27,0.03);
    for (const z of [0.47,0.63]) box(unit,cloth,2.39,0.704,z,0.05,0.075,0.04,0.014);
    box(unit,cloth,2.39,0.741,0.55,0.05,0.035,0.20,0.016);
    for (const x of [2.33,2.45]) {
      box(unit,x<2.39 ? linen : white,x,1.01,0.6,0.105,0.24,0.14,0.025);
      box(unit,cream,x,1.01,0.67,0.078,0.078,0.002);
      mesh(unit,new THREE.CylinderGeometry(0.032,0.032,0.043,20),graphite,x,1.146,0.6);
    }
    for (let i=0;i<4;i++) {
      box(unit,i%2 ? cream : cloth,2.39,1.267+i*0.054,0.57,0.225,0.054,0.31,0.018);
    }
    return root;
  },
};

import { cupboardPullFactory } from '../../geometry/cupboardPull';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

export const atticLaundryPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_laundry',
  defaultLabel: 'Waskast met eiken vouwblad en huishoudkast',
  defaultDimensions: {
    width: cm(271, 'calculated', 'Van X 2,07 naast WTW tot knieschot X 4,78'),
    height: cm(234, 'calculated', 'Onder dakhelling bij X 4,27 met circa 24 mm speling'),
    depth: cm(77.1, 'assumed', 'Inclusief grepen en aansluitruimte'),
  },
  build3D({ registerInteractiveDoor, getMat }) {
    const root = new THREE.Group();
    // Cabinet coordinates from the rear left corner, finished floor level.
    const unit = new THREE.Group();
    unit.position.set(-1.355, 0, -0.3855);
    root.add(unit);
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.89 });
    const cream = matte('#eee9df'), white = matte('#faf9f5'), shadow = matte('#746e65');
    const graphite = matte('#303337'), steel = matte('#a8acac'), glass = matte('#394652');
    const cloth = matte('#abbabd'), linen = matte('#d1c5ae');
    const oak = matte('#e1c19b'), panel = matte('#d5b18c');
    const makePull = cupboardPullFactory(getMat('window_frame_cream'));
    function handle(parent: THREE.Group, x: number, y: number, faceZ: number, horizontal = false) {
      const pull = makePull();
      pull.rotation.y = Math.PI;
      if (horizontal) pull.rotation.z = Math.PI / 2;
      pull.position.set(x, y, faceZ + 0.027);
      parent.add(pull);
      return pull;
    }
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
    function disc(x: number, y: number, z: number, r: number, d: number, mat: THREE.Material) {
      mesh(unit, new THREE.CylinderGeometry(r,r,d,48),mat,x,y,z).rotation.x = Math.PI / 2;
    }
    // Keep a fixed hit area at the closed front while the oak front moves.
    function front(parent: THREE.Group, x: number, y: number, z: number, w: number, h: number,
      pullX: number) {
      const face = box(parent, panel, x, y, z, w, h, 0.02, 0.002);
      const pull = handle(parent, x + pullX, y + (pullX ? -1 : 1) * (h / 2 - 0.085),
        z + 0.01, pullX === 0);
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), triggerMat);
      trigger.position.set(parent.position.x + x, parent.position.y + y, parent.position.z + z);
      trigger.userData.isInteractiveTrigger = true;
      unit.add(trigger);
      return [trigger, face, pull];
    }

    // Full depth cheeks and lid conceal the service void. Leave a notch for the PVC trap.
    box(unit,panel,0.01,1.14,0.38,0.02,2.28,0.76);
    box(unit,panel,0.69,1.14,0.445,0.02,2.28,0.63);
    box(unit,panel,0.69,1.5475,0.065,0.02,1.465,0.13);
    box(unit,oak,0.35,2.27,0.38,0.66,0.02,0.76);
    for (const y of [0, 0.87]) {
      box(unit,white,0.35,y+0.425,0.428,0.6,0.85,0.58,0.012);
      box(unit,cream,0.35,y+0.785,0.721,0.594,0.118,0.008,0.003);
      box(unit,graphite,0.519,y+0.786,0.728,0.205,0.078,0.008,0.004);
      for (let i=0;i<4;i++) box(unit,steel,0.46+i*0.037,y+0.766,0.733,0.019,0.003,0.002);
      disc(0.35,y+0.785,0.736,0.042,0.022,steel);
      disc(0.35,y+0.785,0.748,0.036,0.004,white);
      box(unit,graphite,0.35,y+0.81,0.751,0.003,0.014,0.002);
      box(unit,shadow,0.16,y+0.757,0.726,0.143,0.009,0.002);
      disc(0.35,y+0.415,0.726,0.235,0.018,steel);
      disc(0.35,y+0.415,0.74,0.227,0.018,graphite);
      disc(0.35,y+0.415,0.75,0.178,0.004,glass);
      mesh(unit,new THREE.TorusGeometry(0.167,0.005,8,48,2.1),steel,0.35,y+0.415,0.753).rotation.z=0.85;
      if (y) {
        for (let i=0;i<5;i++) box(unit,steel,0.185,y+0.046+i*0.012,0.719,0.2,0.005,0.003);
      } else disc(0.563,0.082,0.72,0.048,0.005,cream);
    }
    box(unit,cream,0.35,0.86,0.44,0.62,0.02,0.6);
    box(unit,oak,0.35,1.745,0.433,0.66,0.02,0.606);
    box(unit,panel,0.35,2.01,0.14,0.66,0.51,0.02);
    function door(x: number, y: number, z: number, w: number, h: number, id: string) {
      const pivot = new THREE.Group();
      unit.add(pivot);
      pivot.position.set(x,y,z);
      const triggerMeshes = front(pivot, -w/2, 0, 0, w, h, -w/2 + 0.055);
      registerInteractiveDoor?.({subId:id, triggerMeshes,
        pivots:[{group:pivot,closedAngle:0,currentAngle:0,openAngle:Math.PI/2}]});
    }
    door(0.678,2.015,0.731,0.656,0.486,'voorraad');
    for (let i=0;i<3;i++) {
      const x=0.16+i*0.128;
      box(unit,[linen,cloth,white][i],x,1.875,0.57,0.108,0.24,0.14,0.028);
      box(unit,white,x,1.877,0.64,0.078,0.078,0.002);
      mesh(unit,new THREE.CylinderGeometry(0.032,0.032,0.043,20),graphite,x,2.011,0.57);
    }

    // Sill underside: 850 + 10 - 12 = 848 mm. Keep 3 mm clear.
    box(unit,oak,1.45,0.830,0.38,1.50,0.03,0.76,0.003);
    box(unit,oak,1.705,0.045,0.37,2.01,0.09,0.6);
    box(unit,oak,1.705,0.1,0.4,2.01,0.02,0.64);
    for (const x of [0.71,1.30,1.90,2.19]) box(unit,panel,x,0.4625,0.4,0.02,0.705,0.64);

    function pullout(x: number, y: number, w: number, h: number, id: string) {
      const tray = new THREE.Group();
      unit.add(tray);
      tray.position.set(x,y,0);
      const triggerMeshes = front(tray,0,h/2,0.731,w-0.004,h,0);
      box(tray,oak,0,0.041,0.42,w-0.08,0.025,0.58);
      registerInteractiveDoor?.({subId:id,triggerMeshes,
        slides:[{group:tray,axis:'z',closedPos:0,currentPos:0,openPos:0.51}]});
      return tray;
    }
    for (const [i,x] of [1,1.6].entries()) {
      const bin = pullout(x,0.094,0.60,0.716,'wasmand_'+i);
      for (const side of [-1,1]) {
        box(bin,linen,side*0.244,0.356,0.42,0.014,0.60,0.51,0.006);
        box(bin,linen,0,0.356,0.42+side*0.25,0.48,0.60,0.014,0.006);
      }
    }
    for (let i=0;i<3;i++) {
      const tray = pullout(2.05,0.094+i*0.24,0.30,0.236,'lade_'+i);
      for (const side of [-1,1]) box(tray,oak,side*0.103,0.12,0.42,0.014,0.135,0.58);
      box(tray,oak,0,0.12,0.137,0.192,0.135,0.014);
    }

    // Route the white countertop socket lead behind the drawers to E32.
    mesh(unit,new THREE.CylinderGeometry(0.055,0.055,0.005,48),white,2.05,0.847,0.115);
    mesh(unit,new THREE.CylinderGeometry(0.048,0.048,0.002,48),white,2.05,0.850,0.115);
    box(unit,cream,2.05,0.851,0.147,0.032,0.002,0.006);
    const lead = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.05,0.815,0.115), new THREE.Vector3(2.05,0.69,0.047),
      new THREE.Vector3(2.2,0.48,0.04), new THREE.Vector3(2.34,0.39,0.046),
      new THREE.Vector3(2.34,0.337,0.044),
    ]);
    mesh(unit,new THREE.TubeGeometry(lead,24,0.005,8,false),graphite,0,0,0);
    box(unit,graphite,2.34,0.337,0.044,0.038,0.038,0.042,0.008);

    // Roof underside falls from 2.364 to 1.500 m over this 51 cm bay.
    const topAt = (x: number) => 2.34 - (x-2.20)*0.864/0.51;
    function slopedPanel(parent: THREE.Group, x: number, end: number, z: number,
      depth: number, bottom: number, inset: number, thickness?: number) {
      const shape = new THREE.Shape();
      const left = topAt(x)-inset, right = topAt(end)-inset;
      shape.moveTo(x,thickness ? left-thickness : bottom);
      shape.lineTo(end,thickness ? right-thickness : bottom);
      shape.lineTo(end,right);
      shape.lineTo(x,left);
      shape.closePath();
      return mesh(parent,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),panel,0,0,z);
    }
    slopedPanel(unit,2.2,2.71,0,0.72,0,0,0.038);
    for (const x of [2.2,2.37,2.69]) slopedPanel(unit,x,x+0.02,0.08,0.64,0.11,0.038);
    for (const y of [0.60,0.98,1.32]) box(unit,oak,2.54,y,0.405,0.30,0.018,0.61);

    // Hinge on the tall side so the door swings into greater headroom.
    const pivot = new THREE.Group();
    unit.add(pivot);
    pivot.position.set(2.219,0,0.736);
    const leaf = slopedPanel(pivot,2.204,2.706,-0.012,0.02,0.094,0.048);
    leaf.position.x = -pivot.position.x;
    const pull = handle(pivot, 0.432, 1.05, 0.008);
    const trigger = new THREE.Mesh(leaf.geometry,triggerMat);
    trigger.position.z = 0.724;
    trigger.userData.isInteractiveTrigger = true;
    unit.add(trigger);
    registerInteractiveDoor?.({subId:'huishoudkast',triggerMeshes:[trigger,leaf,pull],
      pivots:[{group:pivot,closedAngle:0,currentAngle:0,openAngle:-Math.PI/2}]});

    // Folded freestanding board stored edge-on, with tubular legs and rubber feet.
    box(unit,cloth,2.255,0.91,0.43,0.045,1.50,0.38,0.022);
    disc(2.31,0.9,0.43,0.02,0.42,steel);
    for (const sign of [-1,1]) {
      const leg = mesh(unit,new THREE.CylinderGeometry(0.012,0.012,1.49,16),
        steel,2.31+sign*0.015,0.895,0.43);
      leg.rotation.x = sign*0.135;
      for (const y of [0.127,1.663]) disc(2.31+sign*0.015,y,0.43,0.017,0.39,graphite);
    }
    // Iron on the middle shelf, handle open through the centre.
    box(unit,steel,2.54,1.002,0.54,0.13,0.026,0.28,0.012);
    box(unit,white,2.54,1.043,0.54,0.12,0.064,0.27,0.03);
    for (const z of [0.45,0.61]) box(unit,cloth,2.54,1.093,z,0.05,0.075,0.04,0.014);
    box(unit,cloth,2.54,1.13,0.53,0.05,0.035,0.20,0.016);
    for (const y of [0.145,0.645]) {
      box(unit,linen,2.54,y+0.10,0.48,0.26,0.27,0.40,0.016);
      box(unit,shadow,2.54,y+0.16,0.681,0.085,0.025,0.004,0.002);
    }
    return root;
  },
};

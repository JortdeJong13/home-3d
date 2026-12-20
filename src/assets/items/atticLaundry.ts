import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

export const atticLaundryPrefab: AssetPrefabDefinition = {
  prefabId: 'attic_laundry',
  defaultLabel: 'Waskast met eiken vouwblad en draaibare strijkplank',
  defaultDimensions: {
    width: cm(271, 'calculated', 'Van X 2,07 naast WTW tot knieschot X 4,78'),
    height: cm(228, 'assumed', 'Wastoren inclusief voorraadkast'),
    depth: cm(76, 'assumed', 'Inclusief aansluitruimte achter apparaten'),
  },
  build3D({ registerInteractiveDoor }) {
    const root = new THREE.Group();
    // Cabinet coordinates from the rear left corner, finished floor level.
    const unit = new THREE.Group();
    unit.position.set(-1.355, 0, -0.38);
    root.add(unit);
    const matte = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.89 });
    const cream = matte('#eee9df'), white = matte('#faf9f5'), shadow = matte('#746e65');
    const graphite = matte('#303337'), steel = matte('#a8acac'), glass = matte('#394652');
    const cloth = matte('#abbabd'), linen = matte('#d1c5ae');
    function lightOak(vertical: boolean) {
      const material = matte(vertical ? '#d5b18c' : '#e1c19b');
      const grain = new Uint8Array(128 * 4);
      for (let i = 0; i < 128; i++) {
        const v = 248 + Math.round(4 * Math.sin(i * Math.PI / 16) + 2 * Math.sin(i * Math.PI / 8));
        grain.set([v, v, v, 255], i * 4);
      }
      material.map = new THREE.DataTexture(grain, vertical ? 128 : 1, vertical ? 1 : 128);
      material.map.magFilter = THREE.LinearFilter;
      material.map.needsUpdate = true;
      return material;
    }
    const oak = lightOak(false), panel = lightOak(true);
    const bronze = matte('#66503c'), triggerMat = new THREE.MeshBasicMaterial({ visible: false });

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
    // Keep a fixed hit area at the closed front while the oak boards move.
    function front(parent: THREE.Group, x: number, y: number, z: number, w: number, h: number,
      knobX: number) {
      const boards = [];
      const pitch = w / 7;
      for (let i = -3; i <= 3; i++) {
        boards.push(box(parent, panel, x + pitch * i, y, z, pitch - 0.0015, h, 0.02, 0.0015));
      }
      const knob = mesh(parent, new THREE.CylinderGeometry(0.012, 0.009, 0.018, 16),
        bronze, x + knobX, y + h / 2 - 0.043, z + 0.019);
      knob.rotation.x = Math.PI / 2;
      const trigger = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), triggerMat);
      trigger.position.set(parent.position.x + x, parent.position.y + y, parent.position.z + z);
      trigger.userData.isInteractiveTrigger = true;
      unit.add(trigger);
      return [trigger, ...boards, knob];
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
      const triggerMeshes = front(pivot, -w/2, 0, 0, w, h, -w/2 + 0.045);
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
    box(unit,oak,1.705,0.830,0.38,2.01,0.03,0.76,0.003);
    box(unit,oak,1.705,0.045,0.37,2.01,0.09,0.6);
    box(unit,oak,1.705,0.1,0.4,2.01,0.02,0.64);
    for (const x of [0.71,1.37,2.04,2.70]) box(unit,panel,x,0.4625,0.4,0.02,0.705,0.64);
    for (const x of [1.035,1.705,2.375]) box(unit,shadow,x,0.801,0.7,0.65,0.027,0.035);
    for (const [i,x] of [1.035,1.705].entries()) {
      const bin = new THREE.Group();
      unit.add(bin);
      const top = i ? 0.64 : 0.79;
      const triggerMeshes = front(bin, x, (top+0.094)/2, 0.731, 0.666, top-0.094, 0);
      box(bin,oak,x,0.135,0.42,0.6,0.025,0.58);
      const h=top-0.19;
      for (const side of [-1,1]) {
        box(bin,linen,x+side*0.268,0.15+h/2,0.42,0.014,h,0.51,0.006);
        box(bin,linen,x,0.15+h/2,0.42+side*0.25,0.53,h,0.014,0.006);
      }
      registerInteractiveDoor?.({subId:'wasmand_'+i,triggerMeshes,
        slides:[{group:bin,axis:'z',closedPos:0,currentPos:0,openPos:0.51}]});
    }
    door(2.708,0.442,0.731,0.666,0.696,'opslag');
    box(unit,oak,2.37,0.46,0.44,0.63,0.018,0.54);
    // Flush socket cover and concealed lead to the existing E32 outlet.
    mesh(unit,new THREE.CylinderGeometry(0.055,0.055,0.005,48),graphite,2.34,0.847,0.19);
    mesh(unit,new THREE.CylinderGeometry(0.048,0.048,0.002,48),shadow,2.34,0.850,0.19);
    box(unit,graphite,2.34,0.851,0.222,0.032,0.002,0.006);
    const lead = new THREE.CatmullRomCurve3([[0.815,0.19],[0.69,0.16],[0.54,0.087],[0.34,0.071],[0.337,0.032]]
      .map(([y,z])=>new THREE.Vector3(2.34,y,z)));
    mesh(unit,new THREE.TubeGeometry(lead,24,0.005,8,false),graphite,0,0,0);
    box(unit,graphite,2.34,0.337,0.044,0.038,0.038,0.042,0.008);

    // Slide clear of the counter, lift, unfold the 95 × 30 cm board and swivel left.
    const drawer = new THREE.Group(), swivel = new THREE.Group(), tip = new THREE.Group();
    unit.add(drawer);
    drawer.position.x=1.705;
    const drawerFront = front(drawer, 0, 0.722, 0.731, 0.666, 0.14, 0);
    box(drawer,steel,0,0.671,0.43,0.39,0.018,0.56);
    for (const x of [-0.18,0.18]) box(drawer,steel,x,0.694,0.43,0.02,0.03,0.56);
    drawer.add(swivel);
    swivel.position.set(0,0.735,0.196);
    const post=mesh(drawer,new THREE.CylinderGeometry(0.052,0.052,1,32),steel,0,0,0.196);
    const basePad = box(swivel,cloth,0,0,0.2375,0.3,0.03,0.475,0.014);
    swivel.add(tip);
    tip.position.set(0,0.016,0.475);
    const endPad = box(tip,cloth,0,-0.016,0.1625,0.3,0.03,0.325,0.012);
    const nose = mesh(tip,new THREE.CylinderGeometry(0.15,0.15,0.03,48,1,false,-Math.PI/2,Math.PI),
      cloth,0,-0.016,0.325);
    function deploy(t:number) {
      const phase=(a:number,b:number)=>THREE.MathUtils.smoothstep(t,a,b);
      drawer.position.z=0.61*phase(0,0.4);
      swivel.position.y=0.735+0.17*phase(0.4,0.58);
      post.scale.y=swivel.position.y-0.695;
      post.position.y=0.68+post.scale.y/2;
      tip.rotation.x=-Math.PI*(1-phase(0.58,0.86));
      swivel.rotation.y=-Math.PI/6*phase(0.82,1);
    }
    deploy(0);
    registerInteractiveDoor?.({subId:'strijkplank',triggerMeshes:[...drawerFront,basePad,endPad,nose],
      slides:[{group:drawer,axis:'z',closedPos:0,currentPos:0,openPos:0.61,onUpdate:(_,t)=>deploy(t)}]});
    return root;
  },
};

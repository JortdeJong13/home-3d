import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const diameter = cm(10, 'assumed', 'Ronde centraaldoosplaat');
export const ceilingCover: AssetPrefabDefinition = {
  prefabId: 'ceiling_cover', defaultLabel: 'Witte afdekplaat',
  defaultDimensions: { width: diameter, depth: diameter, height: cm(.4, 'assumed', 'Dunne kunststof plaat') },
  build3D: ({ width, height }) => {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(width / 2, width / 2 - .001, height, 40),
      new THREE.MeshStandardMaterial({ color: 0xfaf9f6, roughness: .92 }));
    plate.position.y = height / 2;
    group.add(plate);
    return group;
  },
};

const measure = (value: number) => cm(value, 'user_supplied', 'Maatfoto hanglamp eetkamer');
export const diningPendant: AssetPrefabDefinition = {
  prefabId: 'dining_pendant', defaultLabel: 'Hanglamp champagneglas · 9 lichts',
  defaultDimensions: { width: measure(130), depth: measure(37), height: measure(130) },
  build3D: ({ getMat, registerEmitter }) => {
    const group = new THREE.Group();
    const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: .85 });
    const champagne = matte(0xc4aa90), cord = matte(0x887361), trim = matte(0x635346);
    const glow = getMat('garden_lamp_glow');
    const glass = new THREE.MeshStandardMaterial({
      color: 0xe7bb87, roughness: .16, transparent: true, opacity: .24,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const lip = glass.clone();
    lip.opacity = .54;
    function add(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      group.add(mesh);
      return mesh;
    }
    function cylinder(x: number, z: number, bottom: number, top: number, r: number, mat: THREE.Material) {
      return add(new THREE.CylinderGeometry(r, r, top - bottom, r < .005 ? 8 : 32),
        mat, x, (bottom + top) / 2, z);
    }
    // Rounded plan with a thin champagne face and inset dark backing.
    for (const [w, d, h, y, mat] of [
      [1.30, .37, .006, 1.273, champagne], [1.28, .35, .024, 1.288, trim],
    ] as const) {
      const plate = new RoundedBoxGeometry(w, .14, d, 5, .068);
      plate.scale(1, h / .14, 1);
      add(plate, mat, 0, y, 0);
    }
    for (const x of [-.35, .35]) cylinder(x, 0, 1.264, 1.27, .006, champagne);
    function suspension(x: number, z: number, top: number) {
      cylinder(x, z, top, 1.27, .0019, cord);
      for (const y of [top, 1.255]) cylinder(x, z, y, y + .015, .006, champagne);
    }
    // Heights and stagger inferred from the front elevation.
    for (const [x, z, y] of [[-.46,.115,.47], [-.23,-.115,0], [.23,-.115,.20], [.46,.115,.39]]) {
      suspension(x, z, y + .28);
      cylinder(x, z, y + .0002, y + .28, .0275, champagne);
      cylinder(x, z, y + .0001, y + .001, .025, trim);
      const lens = cylinder(x, z, y, y + .001, .022, glow);
      registerEmitter?.({ anchor: lens, offset: [0,-.006,0], power: .65, halfAngle: 32, reach: 2, kelvin: 2700 });
    }
    function turned(profile: number[][]) {
      const curve = new THREE.SplineCurve(profile.map(([r,y]) => new THREE.Vector2(r,y)));
      return new THREE.LatheGeometry(curve.getPoints(36), 48);
    }
    for (const [x,z,y,tall] of [[-.52,-.065,.40,0], [-.19,.065,.41,1], [0,-.065,.15,0],
      [.19,.065,.55,0], [.52,-.065,.30,1]]) {
      const h = tall ? .18 : .15;
      const top = y + h;
      suspension(x, z, top + .075);
      cylinder(x,z,top,top + .075,.020,champagne);
      cylinder(x,z,top,top + .008,.030,champagne);
      cylinder(x,z,top - .018,top,.021,trim);
      const shade = turned(tall
        ? [[.047,.009],[.072,.002],[.105,.014],[.12,.08],[.111,.145],[.08,.171],[.024,h]]
        : [[.047,.009],[.078,.002],[.109,.025],[.12,.075],[.104,.119],[.073,.142],[.024,h]]);
      add(shade, glass, x,y,z);
      add(new THREE.TorusGeometry(.047,.002,8,48),lip,x,y+.009,z).rotation.x = Math.PI / 2;
      const bulb = turned(tall
        ? [[0,0],[.021,.007],[.032,.032],[.024,.071],[.013,.105]]
        : [[0,0],[.025,.010],[.035,.035],[.026,.059],[.013,.074]]);
      const base = top - (tall ? .122 : .091);
      add(bulb, glass, x,base,z);
      for (const dx of [-.009,0,.009]) cylinder(x+dx,z,base+.019,base+(tall ? .077 : .056),.002,glow);
      registerEmitter?.({ anchor: group, offset: [x,base+.04,z], power: .46, reach: 2.8, kelvin: 2400 });
    }
    return group;
  },
};

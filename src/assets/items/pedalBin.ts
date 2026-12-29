import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const size = (n: number) => cm(n, 'user_supplied', 'Pedaalemmer · opgegeven buitenmaten');

export const pedalBin: AssetPrefabDefinition = {
  prefabId: 'white_pedal_bin',
  defaultLabel: 'Matwitte pedaalemmer met zwarte binnenemmer',
  defaultDimensions: { width: size(17.5), depth: size(22.5), height: size(25) },
  build3D({ registerInteractiveDoor }) {
    // Photo-derived sections in mm. The pedal projects further than the rear handle.
    const root = new THREE.Group();
    root.scale.setScalar(.001);
    const white = new THREE.MeshStandardMaterial({ color: 0xf3f7f6, roughness: .88 });
    const black = new THREE.MeshStandardMaterial({ color: 0x242527, roughness: .92 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xbfc4c4, roughness: .84, metalness: .05 });
    function add(parent: THREE.Group, name: string, geo: THREE.BufferGeometry,
      material: THREE.MeshStandardMaterial, x: number, y: number, z: number) {
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    }
    const turn = (points: number[][]) =>
      new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), 64);
    const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w,h,d,3,r);
    function wire(name: string, points: number[][], radius: number, material = steel) {
      const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
      add(root, name, new THREE.TubeGeometry(curve, 32, radius, 8), material, 0, 0, 0);
    }

    const foot = add(root, 'Voetring', turn([[0,0],[84,0],[86,1],[86,6],[0,6]]), black, 0,0,-10);
    const body = add(root, 'Gelakte mantel', turn([[84,5],[86,5],[87,7],[87,228],[84,228],[84,5]]), white, 0,0,-10);
    const bucket = add(root, 'Losse binnenemmer', turn([
      [0,7],[73,7],[82,225],[86,226],[86,230],[85,231],[79,231],[78,230],[70,11],[0,11],
    ]), black, 0,0,-10);
    wire('Neergeklapte draagbeugel', Array.from({ length: 13 }, (_, i) => {
      const a = i * Math.PI / 12;
      return [78*Math.cos(a), 224-6*Math.sin(a), -10-75*Math.sin(a)];
    }), 1.2);
    add(root, 'Scharnierhuis', box(36,24,14,3), black, 0,219,-100);
    wire('Achtergreep', [[-17,212,-99],[-21,224,-109],[0,229,-111],[21,224,-109],[17,212,-99]], 1.5, black);

    const lid = new THREE.Group();
    lid.position.set(0,231,-98);
    root.add(lid);
    add(lid, 'Scharnier', box(30,5,13,2), black, 0,2,-0.5);
    const cap = add(lid, 'Bol deksel', turn([
      [0,16],[65,16],[74,15],[79,13],[83,9],[84,1],[85,0],[87.5,0],
      [87.5,6],[87,9],[85,13],[82,16],[77,18],[69,19],[0,19],
    ]), white, 0,0,88);

    const plate = add(root, 'Pedaalhuis', box(78,34,14,4), black, 0,34,74);
    add(root, 'Voetsteun', box(49,5,38,2), black, 0,2.5,92);
    wire('Hefstang', [[-19,32,89],[-19,7,102],[19,7,102],[19,32,89]], 1.5);
    const pedal = new THREE.Group();
    pedal.position.set(0,34,80);
    root.add(pedal);
    const pad = add(pedal, 'Breed kunststof pedaal', box(70,12,34,6), black, 0,0,15.5);
    add(pedal, 'Inleg', box(54,2,21,1), steel, 0,6,16);
    registerInteractiveDoor?.({
      subId: 'lid',
      triggerMeshes: [foot, body, bucket, plate, pad, cap],
      pivots: [{
        group: lid, closedAngle: 0, openAngle: -Math.PI / 2, currentAngle: 0,
        onUpdate(angle) { lid.rotation.x = angle; },
      }, {
        group: pedal, closedAngle: 0, openAngle: .32, currentAngle: 0,
        onUpdate(angle) { pedal.rotation.x = angle; },
      }],
    });
    return root;
  },
};

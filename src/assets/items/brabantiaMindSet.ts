import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

// Catalogue envelopes in cm. Internal profiles in mm, estimated from Brabantia's product photos.
function dimensions(w: number, d: number, h: number, source: string) {
  const size = (n: number) => cm(n, 'user_supplied', source);
  return { width: size(w), depth: size(d), height: size(h) };
}

function model() {
  const group = new THREE.Group();
  group.scale.setScalar(.001);
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f5f1, roughness: .88 });
  function add(name: string, geometry: THREE.BufferGeometry, x: number, y: number, z: number, material = white) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  return { group, add };
}

export const mindSetBrush: AssetPrefabDefinition = {
  prefabId: 'brabantia_mindset_brush',
  defaultLabel: 'Brabantia MindSet toiletborstel met houder · Mineral Fresh White',
  defaultDimensions: dimensions(9.6, 11, 42, 'Brabantia 303845 · https://www.brabantia.com/nl/mindset-toiletborstel-houder-mineral-fresh-white/'),
  build3D() {
    const { group, add } = model();
    function turn(name: string, profile: number[][], material?: THREE.MeshStandardMaterial) {
      add(name, new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 48), 0, 0, 7, material);
    }
    add('Wandplaat', new RoundedBoxGeometry(55, 92, 6, 3, 3), 0, 46, -52);
    add('Steun', new RoundedBoxGeometry(55, 6, 62, 3, 3), 0, 3, -21);
    turn('Voet', [[0,6],[31,6],[34,8],[35,14],[39,17],[0,17]]);
    turn('Stalen koker', [[0,16],[39,16],[44,17],[47,20],[48,24],[48,298],[47,299],[0,299]]);
    turn('Binnenbak', [[0,299],[46,299],[46,301],[0,301]],
      new THREE.MeshStandardMaterial({ color: 0xbfbeb9, roughness: .94 }));
    turn('Deksel', [[0,301],[47,301],[48,302],[48,306],[47,307],[10,307],[0,307]]);
    turn('Greep', [[0,307],[9,307],[9,418.5],[8.6,419.6],[7.5,420],[0,420]]);
    return group;
  },
};

export const mindSetHolder: AssetPrefabDefinition = {
  prefabId: 'brabantia_mindset_holder',
  defaultLabel: 'Brabantia MindSet toiletrolhouder · Mineral Fresh White',
  defaultDimensions: dimensions(14, 8.6, 4.2, 'Brabantia 303104 · https://www.brabantia.com/mindset-toilet-roll-holder-mineral-fresh-white/'),
  build3D() {
    const { group, add } = model();
    const plate = new THREE.Shape();
    plate.moveTo(-44, 41);
    plate.lineTo(-44, 16);
    plate.quadraticCurveTo(-44, 1, -29, 1);
    plate.lineTo(29, 1);
    plate.quadraticCurveTo(44, 1, 44, 16);
    plate.lineTo(44, 41);
    plate.closePath();
    add('Wandplaat', new THREE.ExtrudeGeometry(plate, { depth: 4, bevelThickness: 1, bevelSize: 1, bevelSegments: 3 }), 0, 0, -42);
    add('Afdekkap', new RoundedBoxGeometry(91, 11, 12, 3, 1), 0, 36.5, -37);
    // Flat strip with three concentric bends and an open return on the right.
    const strip = new THREE.Shape();
    strip.moveTo(-44,-36);
    strip.lineTo(-48,-36);
    strip.absarc(-48,-16,20,-Math.PI/2,-Math.PI,true);
    strip.lineTo(-68,21);
    strip.absarc(-48,21,20,Math.PI,Math.PI/2,true);
    strip.lineTo(48,41);
    strip.absarc(48,21,20,Math.PI/2,0,true);
    strip.lineTo(68,16);
    strip.lineTo(70,16);
    strip.absarc(48,21,22,0,Math.PI/2,false);
    strip.lineTo(-48,43);
    strip.absarc(-48,21,22,Math.PI/2,Math.PI,false);
    strip.lineTo(-70,-16);
    strip.absarc(-48,-16,22,Math.PI,1.5*Math.PI,false);
    strip.lineTo(-44,-38);
    strip.closePath();
    const arm = new THREE.ExtrudeGeometry(strip, { depth: 10, bevelEnabled: false });
    add('Beugel', arm.rotateX(Math.PI/2), 0, 41.5, 0);
    return group;
  },
};

// Keep consumables separate so the bare fixture retains its catalogue dimensions.
export const toiletRoll: AssetPrefabDefinition = {
  prefabId: 'toilet_roll',
  defaultLabel: 'Toiletpapier',
  defaultDimensions: {
    width: cm(9.4, 'assumed', 'Rolbreedte'),
    height: cm(11, 'assumed', 'Diameter volle rol'),
    depth: cm(11, 'assumed', 'Diameter volle rol'),
  },
  build3D() {
    const { group, add } = model();
    function ring(name: string, inner: number, outer: number, color: number) {
      const section = new THREE.Shape();
      section.absarc(0,0,outer,0,2*Math.PI,false);
      const hole = new THREE.Path();
      hole.absarc(0,0,inner,0,2*Math.PI,true);
      section.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(section, { depth: 94, bevelEnabled: false, curveSegments: 24 });
      add(name, geo.rotateY(Math.PI/2), -47, 55, 0, new THREE.MeshStandardMaterial({ color, roughness: .94 }));
    }
    ring('Koker', 20, 21.5, 0xbda387);
    ring('Papier', 21.5, 55, 0xfffefa);
    add('Los vel', new THREE.BoxGeometry(93.8, 48, .3), 0, 31, 54.85,
      new THREE.MeshStandardMaterial({ color: 0xfffefa, roughness: .94 }));
    return group;
  },
};

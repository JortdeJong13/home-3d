import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

const source = 'Aqara DB-C03E · https://www.aqara.com/en/product/doorbell-camera-g400-wired/';
// Keep the manufacturer's hundredths of a millimetre beyond cm()'s usual 0.1 mm rounding.
function productSize(mm: number) {
  return { ...cm(mm / 10, 'verified_drawing', source), metres: mm / 1000 };
}

// Only the overall dimensions are specified. Detail proportions follow Aqara's product photos.
export const g400ButtonY = 0.0265;

// Small printed wordmark in millimetres, independent of browser fonts.
function aqaraMark() {
  const a = new THREE.Shape();
  a.moveTo(-6.5, -1).lineTo(-5.4, 1.65).quadraticCurveTo(-5.15, 2.2, -4.9, 1.65);
  a.lineTo(-3.8, -1).lineTo(-4.33, -1).lineTo(-5.15, 1.03).lineTo(-5.97, -1);
  const dot = new THREE.Shape();
  dot.absarc(-5.15, -0.22, 0.26, 0, Math.PI * 2, false);
  const r = new THREE.Shape();
  r.moveTo(1.86, -1).lineTo(1.86, 0.2).quadraticCurveTo(1.86, 1.45, 3.42, 1.45);
  r.lineTo(3.42, 0.98).quadraticCurveTo(2.35, 0.98, 2.35, 0.2).lineTo(2.35, -1);
  const letters = [a, dot, r];
  for (const x of [-2.4, 0.4, 4.9]) {
    const bowl = new THREE.Shape();
    bowl.absarc(x, 0.2, 1.25, 0, Math.PI * 1.71, false);
    const bottom = x < 0 ? -1.95 : -1;
    bowl.lineTo(x + 0.76, bottom).lineTo(x + 1.25, bottom);
    const hole = new THREE.Path();
    hole.absarc(x, 0.2, 0.76, 0, Math.PI * 2, false);
    bowl.holes.push(hole);
    letters.push(bowl);
  }
  return new THREE.ShapeGeometry(letters, 8).scale(0.001, 0.001, 1);
}

export const aqaraDoorbellG400: AssetPrefabDefinition = {
  prefabId: 'aqara_doorbell_g400',
  defaultLabel: 'Aqara Doorbell Camera G400 (bedraad)',
  defaultDimensions: {
    width: productSize(52.97),
    depth: productSize(32.4),
    height: productSize(140.97),
  },
  build3D({ width, depth, height }) {
    const group = new THREE.Group();
    const matte = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
    const graphite = matte(0x37383c);
    const black = matte(0x15161a);
    const trim = matte(0x585a60);
    const print = matte(0x989a9e);
    const faceZ = depth / 2 - 0.0045;
    const cameraY = height - 0.0255;

    function add(geometry: THREE.BufferGeometry, material: THREE.Material, y: number, z: number) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(0, y, z);
      group.add(mesh);
      return mesh;
    }

    // Broad corner radii in front view, with a much shallower roll at the edges.
    function plate(inset: number, back: number, front: number, bevel: number, material: THREE.Material) {
      const radius = 0.013 - inset;
      const scaleZ = bevel / radius;
      const geometry = new RoundedBoxGeometry(width - 2 * inset, height - 2 * inset,
        (front - back) / scaleZ, 3, radius);
      add(geometry.scale(1, 1, scaleZ), material, height / 2, (front + back) / 2);
    }
    const seam = -depth / 2 + 0.0025;
    plate(0.0023, -depth / 2, seam, 0.0005, black);
    plate(0, seam, faceZ - 0.0024, 0.0015, graphite);
    plate(0.0008, faceZ - 0.0048, faceZ, 0.0023, black);

    // Radial profiles in mm, measured outwards from the black faceplate.
    function revolve(y: number, material: THREE.Material, profile: [number, number][]) {
      const points = profile.map(([r, z]) => new THREE.Vector2(r / 1000, z / 1000));
      return add(new THREE.LatheGeometry(points, 40).rotateX(Math.PI / 2), material, y, faceZ);
    }

    // Circular camera surround, recessed optics and the two small apertures below.
    revolve(cameraY, trim, [[16.7, 0], [16.7, 0.5], [16.3, 0.9], [15.9, 0.9], [15.9, 0.4]]);
    const surround = new THREE.RingGeometry(0.0071, 0.016, 48);
    const colors = [];
    const { position } = surround.attributes;
    for (let i = 0; i < position.count; i++) {
      const angle = Math.atan2(position.getY(i), position.getX(i));
      const shade = 0.45 + 0.5 * Math.cos(2 * angle) ** 4;
      colors.push(shade, shade, shade);
    }
    surround.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const satin = matte(0x434449);
    satin.vertexColors = true;
    add(surround, satin, cameraY, faceZ + 0.0007);
    revolve(cameraY, black, [[7.4, 0], [7.4, 1], [6.8, 2.1], [5, 2.9], [4, 2.9], [3.8, 2.4]]);
    revolve(cameraY, matte(0x233141), [[3.9, 2.4], [3, 3.1], [1.6, 3.5], [0, 3.6]]).name = 'g400_lens';
    add(new THREE.CircleGeometry(0.00064, 12), print, cameraY + 0.0013, faceZ + 0.0036).position.x = -0.0013;
    add(new THREE.CircleGeometry(0.0005, 12), matte(0x060609), cameraY - 0.022, faceZ + 0.0001);
    add(new THREE.CircleGeometry(0.001, 16), trim, cameraY - 0.032, faceZ + 0.0001);
    add(aqaraMark(), print, 0.055, faceZ + 0.0001);

    // Raised button with an unlit indicator ring and a printed bell.
    revolve(g400ButtonY, graphite, [[19, 0], [19, 2.2], [18.5, 3.4], [17.6, 4], [16, 4], [16, 3]]);
    revolve(g400ButtonY, print, [[16.4, 3.8], [16.2, 4.2], [15.4, 4.2], [15.2, 3.8]]);
    revolve(g400ButtonY, matte(0x242529), [[15.5, 3.6], [15.5, 4], [14.9, 4.4], [0, 4.4]]).name = 'g400_button';
    const bell = new THREE.Shape();
    bell.moveTo(-3.5, -2.7).lineTo(-2.8, -1.8).lineTo(-2.8, 1.35);
    bell.absarc(0, 1.35, 2.8, Math.PI, 0, true);
    bell.lineTo(2.8, -1.8).lineTo(3.5, -2.7);
    const clapper = new THREE.Shape();
    clapper.absarc(0, -3.2, 1, Math.PI, 2 * Math.PI, false);
    add(new THREE.ShapeGeometry([bell, clapper], 8).scale(0.001, 0.001, 1), print, g400ButtonY, depth / 2);
    return group;
  },
};

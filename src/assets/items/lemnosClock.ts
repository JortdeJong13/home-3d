import * as THREE from 'three';
import { cm } from '../../model/units';
import { AssetPrefabDefinition } from '../assetTypes';

const source = 'Lemnos NL17-01OR, afmetingen en productfoto van de eigenaar';
const orange = '#d86641';

// Draw in product-photo pixels, with the three o'clock scale pointing right.
function dialMap() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = orange;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(1024, 1024);
  const scale = canvas.width / 944;
  ctx.scale(scale, scale);
  ctx.strokeStyle = ctx.fillStyle = '#fffaf5';
  ctx.textAlign = 'center';
  ctx.font = 'bold 9px sans-serif';
  for (let hour = 1; hour <= 12; hour++) {
    ctx.save();
    ctx.rotate((hour - 3) * Math.PI / 6);
    const step = 160 / hour;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(270, 0);
    ctx.lineTo(430, 0);
    for (let i = 0; i <= hour; i++) {
      const x = 270 + step * i;
      ctx.moveTo(x, -3.5);
      ctx.lineTo(x, 3.5);
    }
    ctx.stroke();
    const labelX = 430 - step / 2;
    ctx.fillText('1', labelX, 10);
    ctx.fillRect(labelX - 4, 12, 8, 1);
    ctx.fillText(String(hour), labelX, 22);

    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    for (let i = 0; i < hour; i++) {
      const x = 270 + step * i;
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + step / 2, -16, x + step, 0);
    }
    ctx.stroke();
    ctx.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export const lemnosClock: AssetPrefabDefinition = {
  prefabId: 'lemnos_nl17_01or',
  defaultLabel: 'Lemnos NL17-01OR oranje wandklok',
  defaultDimensions: {
    width: cm(29, 'user_supplied', source),
    height: cm(29, 'user_supplied', source),
    depth: cm(4, 'user_supplied', source),
  },
  build3D({ width, height, depth }) {
    const group = new THREE.Group();
    const plastic = new THREE.MeshStandardMaterial({ color: orange, roughness: .88 });
    const white = new THREE.MeshStandardMaterial({ color: 0xfffaf5, roughness: .86 });
    // Radius and depth in mm, from the back over the rounded lip to the recessed dial.
    const profile = [
      [0,-20], [142,-20], [144,-19], [145,-17], [145,19], [144.5,20],
      [142.5,20], [142,19.5], [142,6], [141,5], [0,5],
    ].map(([r, z]) => new THREE.Vector2(r, z));
    const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), plastic);
    shell.rotation.x = Math.PI / 2;
    group.add(shell);
    const map = dialMap();
    const dial = new THREE.Mesh(new THREE.CircleGeometry(141.5, 128),
      map ? new THREE.MeshStandardMaterial({ map, roughness: .88 }) : plastic);
    dial.position.z = 5.2;
    group.add(dial);

    function hand(length: number, tail: number, thickness: number, degrees: number, z: number) {
      const geometry = new THREE.BoxGeometry(thickness, length + tail, 1.2);
      geometry.translate(0, (length - tail) / 2, 0);
      const mesh = new THREE.Mesh(geometry, white);
      mesh.rotation.z = -THREE.MathUtils.degToRad(degrees);
      mesh.position.z = z;
      mesh.castShadow = true;
      group.add(mesh);
    }
    hand(76, 15, 4.4, 304.5, 11);
    hand(112, 27, 3.1, 55.5, 14);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 6, 32), white);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = 14;
    group.add(hub);
    group.scale.set(width / 290, height / 290, depth / 40);
    group.position.y = height / 2;
    const root = new THREE.Group();
    root.add(group);
    return root;
  },
};

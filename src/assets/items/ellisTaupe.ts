import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

// Small repeat of alternating warp and weft, filtered to avoid shimmer at house scale.
function linenWeave() {
  const pixels = new Uint8Array(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const warp = x % 4 !== 0;
      const weft = y % 4 !== 0;
      const over = ((x >> 2) + (y >> 2)) % 2;
      const tone = 239 + Math.round(9 * Math.sin(over ? x * 3 : y * 5));
      pixels.set([tone, tone, tone, warp && weft ? 255 : warp || weft ? 235 : 165], (y * 32 + x) * 4);
    }
  }
  const map = new THREE.DataTexture(pixels, 32, 32);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function ellisTaupe(): AssetPrefabDefinition {
  return {
    prefabId: 'ellis_taupe',
    defaultLabel: 'Kwantum Ellis Taupe · dubbele plooi',
    defaultDimensions: {
      width: cm(320, 'assumed', 'Kozijn plus 30 cm per kant'),
      height: cm(259, 'calculated', 'Plafondhoogte min 1 cm vloerspeling'),
      depth: cm(18, 'assumed', '11 cm wandafstand plus 7 cm plooidiepte'),
    },
    build3D({ width, height, depth, getMat, registerInteractiveDoor }) {
      const group = new THREE.Group();
      const rail = new THREE.Mesh(new THREE.BoxGeometry(width, .016, .024), getMat('door_interior_white'));
      // Local +Z faces the wall. Centre the complete assembly including brackets.
      const wallZ = depth / 2;
      const railZ = wallZ - .11;
      rail.position.set(0, height - .008, railZ);
      group.add(rail);
      const intervals = Math.ceil((width - .20) / .70);
      const plateGeometry = new THREE.BoxGeometry(.04, .065, .006);
      const armGeometry = new THREE.BoxGeometry(.025, .012, .092);
      for (let i = 0; i <= intervals; i++) {
        const x = (width - .20) * (i / intervals - .5);
        const plate = new THREE.Mesh(plateGeometry, rail.material);
        plate.position.set(x, height - .0325, wallZ - .003);
        const arm = new THREE.Mesh(armGeometry, rail.material);
        arm.position.set(x, rail.position.y, wallZ - .052);
        group.add(plate, arm);
      }
      const fabric = new THREE.MeshStandardMaterial({
        color: 0xb5a393, roughness: .92, map: linenWeave(),
        transparent: true, opacity: .94, depthWrite: false, side: THREE.DoubleSide,
      });
      const span = width / 2;
      const panels: THREE.Mesh[] = [];
      const stackRatio = .22;
      const pleats = Math.round(width / 2 / .125);
      // Dense rows at the heading capture the turned edge and the pinch 10 cm down.
      const rows = [0, .003, .008, .015, .04, .075, .094, .10, .106, .12, .15, .20, .28, .40, .58, .85, 1.2, 1.7, 2.1, height];
      const segments = pleats * 32;
      for (const side of [-1, 1]) {
        const cloth = new THREE.PlaneGeometry(span, height, segments, rows.length - 1);
        const { position, uv } = cloth.attributes;
        for (let i = 0; i < position.count; i++) {
          const u = (i % (segments + 1)) / segments;
          const down = rows[Math.floor(i / (segments + 1))];
          const cycle = u * pleats;
          const t = cycle % 1 - .5;
          const pinch = Math.exp(-(((down - .10) / .028) ** 2));
          const gather = 1 - THREE.MathUtils.smoothstep(down, .11, .38);
          // Two narrow ridges meet at the stitch, then fan into a soft full fold.
          const spacing = .094 - .054 * pinch;
          const ridge = Math.exp(-(((Math.abs(t) - spacing) / .055) ** 2));
          const heading = .017 + (.044 - .014 * pinch) * ridge;
          const phase = cycle * Math.PI * 2;
          const drape = -.07 * Math.cos(phase + .13 * Math.sin(phase / 2) * down / height);
          const projection = THREE.MathUtils.lerp(drape, heading, gather);
          const lift = .006 * ridge * Math.max(0, 1 - down / .04);
          position.setXYZ(i, -side * span * u, height - .006 - down + lift + .006 * down / height, railZ - projection);
          uv.setXY(i, u * width / 2 / .016, (height - down) / .016);
        }
        cloth.computeVertexNormals();
        const panel = new THREE.Mesh(cloth, fabric);
        panel.receiveShadow = true;
        // Scale along the rail around the fixed outside edge, keeping fold depth.
        panel.position.x = side * span;
        panel.scale.x = stackRatio;
        panels.push(panel);
        group.add(panel);
      }
      registerInteractiveDoor?.({
        clickOnly: true,
        triggerMeshes: [rail, ...panels],
        slides: [{
          group: panels[0], axis: 'x', closedPos: -span, openPos: -span * stackRatio, currentPos: -span,
          onUpdate: (_, t) => {
            const scale = THREE.MathUtils.lerp(stackRatio, 1, t);
            for (const panel of panels) panel.scale.x = scale;
          },
        }],
      });
      return group;
    },
  };
}

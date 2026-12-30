import * as THREE from 'three';
import { cm } from '../../model/units';
import type { AssetPrefabDefinition } from '../assetTypes';

let sharedWeave: THREE.DataTexture | undefined;

// Dense warp and weft with irregular yarn thickness and longer flecks.
function curtainWeave() {
  if (sharedWeave) return sharedWeave;
  const size = 512;
  const ridges = [0, 12, 14, 4];
  // Stable grain in short yarn segments that remains visible beyond the fine weave.
  const grain = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return 2 * (n - Math.floor(n)) - 1;
  };
  const pixels = new Uint8Array(size * size * 4);
  const yarn = (i: number) => Math.sin(i * 19.37) * Math.cos(i * 3.17);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = x >> 2, weft = y >> 2;
      const across = (warp + weft) % 2 === 0;
      const ridge = ridges[(across ? x : y) % 4];
      const fleck = yarn(warp + 73 * (y >> 5));
      const fibres = 16 * grain(x >> 2, y >> 3) + 10 * grain(x >> 3, y >> 2);
      const mottling = 9 * grain(x >> 4, y >> 4);
      const tone = Math.min(255, Math.round(
        222 + ridge + 8 * yarn(warp) + 5 * yarn(weft) + 6 * fleck + fibres + mottling
      ));
      const offset = (y * size + x) * 4;
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = tone;
      pixels[offset + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  sharedWeave = map;
  return map;
}

export function susetteTerra(
  prefabId = 'susette_terra',
  fabricType: 'standard' | 'sheer' | 'blackout' = 'standard',
  rightClearance?: { height: number; depth: number },
): AssetPrefabDefinition {
  const sheer = fabricType === 'sheer';
  const blackout = fabricType === 'blackout';
  return {
    prefabId,
    defaultLabel: sheer ? 'Terra · inbetween' : blackout ? 'Terra · verduisterend gevoerd' : 'Kwantum Susette Terra · dubbele plooi',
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
      const weave = curtainWeave();
      // The rear inbetween should soften the view while retaining daylight,
      // with more coverage than the previous very sheer setting.
      const sheerOpacity = .68;
      const sheerClosedOpacity = .94;
      const fabric = new THREE.MeshStandardMaterial({
        transparent: sheer, depthWrite: !sheer, opacity: sheer ? sheerClosedOpacity : 1,
        color: 0xd6a580, roughness: .93, map: weave,
        bumpMap: weave, bumpScale: .001, side: THREE.DoubleSide,
      });
      const span = width / 2;
      const panels: THREE.Mesh[] = [];
      const stackRatio = .22;
      // Short rails move less fabric per frame, so their hems swing less and catch up sooner.
      const travelScale = Math.min(1, span / 1.60);
      const springFrequency = (blackout ? 6.5 : sheer ? 9 : 7.5) / Math.sqrt(travelScale);
      const dampingRatio = blackout ? .72 : sheer ? .49 : .60;
      const swayDistance = (blackout ? .14 : .24) * travelScale;
      const decayRate = springFrequency * dampingRatio;
      const oscillationRate = springFrequency * Math.sqrt(1 - dampingRatio ** 2);
      let headingTravel = 0;
      let hemTravel = 0;
      let hemVelocity = 0;
      const pleats = Math.round(width / 2 / .125);
      // Dense rows at the heading capture the turned edge and the pinch 10 cm down.
      const rows = [0, .003, .008, .015, .04, .075, .094, .10, .106, .12, .15, .20, .28, .40, .58, .80, 1.05, 1.30, 1.55, 1.80, 2.02, 2.20, 2.34, 2.45, 2.53, height];
      const segments = pleats * 32;
      for (const side of [-1, 1]) {
        const cloth = new THREE.PlaneGeometry(span, height, segments, rows.length - 1);
        const { position, uv } = cloth.attributes;
        const stacked = position.clone();
        const sway = position.clone();
        const seed = width * 3.7 + side * 2.1;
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
          // The stitched heading stays fixed while folds drift and soften below it.
          const fall = down / height;
          const free = THREE.MathUtils.smoothstep(down, .12, height);
          const edge = Math.sin(Math.PI * u);
          const bias = Math.sin(cycle * 1.43 + seed + fall * 2.4);
          const drift = .17 * bias + .21 * Math.sin(cycle * .68 - fall * 3 + seed);
          const phase = 2 * Math.PI * (cycle + edge * (.06 + free) * drift);
          const amplitude = .069 - edge * (.012 + .008 * bias + .004 * Math.cos(cycle * 2.3 + seed));
          const drape = -amplitude * Math.cos(phase + .23 * bias * Math.sin(phase));
          const projection = THREE.MathUtils.lerp(drape, heading, gather);
          const lift = .006 * ridge * Math.max(0, 1 - down / .04);
          const hem = fall ** 5 * (.004 * (1 + Math.cos(phase)) + .005 * (1 + bias));
          const y = (height - .006) * (1 - fall) + lift + hem;
          // Overlap the lined panels by 3 cm, guiding the leading edges past each other.
          const overlap = blackout ? THREE.MathUtils.smoothstep(u, .92, .96) : 0;
          const x = -side * (span * u + .015 * overlap);
          const flare = .055 * free + .012 * Math.sin(Math.PI * fall) * Math.sin(seed + fall * 4);
          const stackedX = x - side * u * flare / stackRatio;
          // Ease the lower right folds behind nearby furniture, retaining the wall gap.
          let z = railZ - projection;
          if (side === 1 && rightClearance) {
            const contact = 1 - THREE.MathUtils.smoothstep(y, rightClearance.height, rightClearance.height + .45);
            const tuck = (offset: number) => {
              const weight = contact * THREE.MathUtils.smoothstep(offset, .04, .30);
              const compressed = wallZ - .04 - (projection + .07) * (rightClearance.depth - .04) / .14;
              return THREE.MathUtils.lerp(railZ - projection, compressed, weight);
            };
            z = tuck(span + x);
            stacked.setZ(i, tuck(span + stackedX * stackRatio));
          } else {
            stacked.setZ(i, z);
          }
          if (overlap) z = THREE.MathUtils.lerp(z, railZ + side * .009, overlap);
          position.setXYZ(i, x, y, z);
          // Keep the stitched heading attached and let the leading hem carry the motion.
          const furnitureClearance = side === 1 && rightClearance
            ? THREE.MathUtils.smoothstep(y, rightClearance.height, rightClearance.height + .45)
            : 1;
          const swing = free ** 1.15 * u ** .8;
          const flutter = .009 * Math.sin(cycle * .82 + seed);
          sway.setXYZ(
            i,
            x - side * swayDistance * swing * THREE.MathUtils.lerp(.35, 1, furnitureClearance),
            y,
            z + flutter * swing * furnitureClearance,
          );

          // Gathered panels fan out at the hem. Remove the flare as the edges meet.
          stacked.setXY(i, stackedX, y);
          uv.setXY(i, u * width / 2 / .32, (height - down) / .32);
        }
        cloth.morphAttributes.position = [stacked, sway];
        cloth.computeVertexNormals();
        // Signed sway weights can move vertices outside the union of the target bounds.
        cloth.computeBoundingBox();
        const swayBounds = new THREE.Vector3(swayDistance / stackRatio, 0, .009 / stackRatio);
        cloth.boundingBox!.min.sub(swayBounds);
        cloth.boundingBox!.max.add(swayBounds);
        cloth.boundingSphere = cloth.boundingBox!.getBoundingSphere(new THREE.Sphere());
        const panel = new THREE.Mesh(cloth, fabric);
        panel.castShadow = blackout;
        panel.receiveShadow = true;
        // Scale along the rail around the fixed outside edge, keeping fold depth.
        panel.position.x = side * span;
        panel.scale.x = stackRatio;
        panel.morphTargetInfluences![0] = 1;
        panels.push(panel);
        group.add(panel);
      }
      registerInteractiveDoor?.({
        clickOnly: true,
        triggerMeshes: [rail, ...panels],
        slides: [{
          group: panels[0], axis: 'x', closedPos: -span, openPos: -span * stackRatio, currentPos: -span,
          onUpdate: (_, t) => {
            headingTravel = t;
            const scale = THREE.MathUtils.lerp(stackRatio, 1, t);
            // More layers of fabric are visible through the gathered folds.
            if (sheer) fabric.opacity = THREE.MathUtils.lerp(sheerClosedOpacity, sheerOpacity, t);
            for (const panel of panels) {
              panel.scale.x = scale;
              panel.morphTargetInfluences![0] = (1 - t) * stackRatio / scale;
            }
          },
          onAnimate: (dt) => {
            const displacement = hemTravel - headingTravel;
            if (displacement === 0 && hemVelocity === 0) return false;

            // Integrate the damped spring in closed form so the response is stable
            // even when a frame is delayed.
            const phase = oscillationRate * dt;
            const decay = Math.exp(-decayRate * dt);
            const cosine = Math.cos(phase);
            const sine = Math.sin(phase);
            const nextDisplacement = decay * (
              displacement * cosine + (hemVelocity + decayRate * displacement) * sine / oscillationRate
            );
            hemVelocity = decay * (
              hemVelocity * cosine - (decayRate * hemVelocity + springFrequency ** 2 * displacement)
                * sine / oscillationRate
            );
            const settled = Math.abs(nextDisplacement) < .001 && Math.abs(hemVelocity) < .01;
            hemTravel = settled ? headingTravel : headingTravel + nextDisplacement;
            if (settled) hemVelocity = 0;

            // Limit inward follow-through near the meeting point to keep the panels from crossing.
            const swayWeight = THREE.MathUtils.clamp(3.3 * (hemTravel - headingTravel), -1, 1);
            const meetingLimit = (span * (1 - stackRatio) - .055) * (1 - headingTravel) / swayDistance;
            for (const panel of panels) {
              panel.morphTargetInfluences![1] = Math.min(swayWeight, meetingLimit) / panel.scale.x;
            }
            return true;
          },
        }],
      });
      return group;
    },
  };
}

import * as THREE from 'three';
import type { InteractiveDoor, InteractiveDoorPivot } from './interactiveDoors';
import type { LightVolume } from './lightVolume';
import { mobileRendering } from '../model/renderProfile';

type Floor = 'ground' | 'first' | 'second';
const offsets = { ground: 0, first: 1, second: 2 };
const resolution = mobileRendering ? 12 : 20;
const width = 6 * resolution, rows = 13 * resolution;
interface Footprint {
  object: THREE.Object3D;
  floor: Floor;
  center: THREE.Vector3;
  half: THREE.Vector3;
  portal?: { pivot: InteractiveDoorPivot; centre: THREE.Vector3; alongX: boolean };
}

// These contacts live on a small floor atlas separate from the baked probes.
// Red tracks furniture contacts, green/blue carry day/night spill through
// doorways, and alpha keeps swinging door shadows separate from furniture.
export class MovingLight {
  readonly pixels = new Uint8Array(width * rows * 3 * 4);
  readonly texture = new THREE.DataTexture(this.pixels, width, rows * 3);
  private parts: Footprint[] = [];
  private world = new THREE.Vector3();

  constructor(doors: readonly InteractiveDoor[], private field: LightVolume) {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    const inverse = new THREE.Matrix4(), matrix = new THREE.Matrix4(), temp = new THREE.Box3();
    for (const door of doors) {
      const floor = door.floor;
      if (floor === 'plot' || floor === 'roof' || /curtain|_win_|_screen|_bin_|_lid/.test(door.id)) continue;
      for (const { group } of [...door.pivots, ...door.slides ?? []]) {
        group.updateWorldMatrix(true, true);
        inverse.copy(group.matrixWorld).invert();
        const bounds = new THREE.Box3();
        group.traverse(o => {
          if (!(o instanceof THREE.Mesh) || o.userData.isInteractiveTrigger || !o.material.visible) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          matrix.multiplyMatrices(inverse, o.matrixWorld);
          bounds.union(temp.copy(o.geometry.boundingBox!).applyMatrix4(matrix));
        });
        if (bounds.isEmpty()) continue;
        const global = temp.copy(bounds).applyMatrix4(group.matrixWorld);
        const centre = global.getCenter(new THREE.Vector3());
        if (centre.x < .35 || centre.x > 5.62 || global.min.y > offsets[floor] * 2.85 + .65) continue;
        const half = bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
        const part: Footprint = { object: group, floor, center: bounds.getCenter(new THREE.Vector3()), half };
        if (/^(gf|ff|sf)_door_/.test(door.id) && door.pivots.length === 1) {
          const size = global.getSize(new THREE.Vector3());
          part.portal = { pivot: door.pivots[0], centre, alongX: size.x > size.z };
        }
        this.parts.push(part);
      }
    }
    this.update();
  }

  update() {
    this.pixels.fill(0);
    for (const part of this.parts) {
      const { object, center, half, floor, portal } = part;
      object.updateWorldMatrix(true, false);
      const p = this.world.copy(center).applyMatrix4(object.matrixWorld);
      const h = Math.max(0, p.y - offsets[floor] * 2.85 - half.y);
      if (h > 1) continue;
      const m = object.matrixWorld.elements;
      const span = Math.hypot(half.x, half.z) + .25;
      const blur = .13 + .15 * h;
      const strength = 96 / (1 + 4 * h);
      const channel = portal ? 3 : 0;
      this.paint(floor, p, span, (i, x, z) => {
        const a = Math.max(0, Math.abs(x * m[0] + z * m[2]) - half.x * .8);
        const b = Math.max(0, Math.abs(x * m[8] + z * m[10]) - half.z * .8);
        const weight = Math.max(0, 1 - (a * a + b * b) / (blur * blur));
        this.pixels[i + channel] = Math.max(this.pixels[i + channel], strength * weight * weight);
      });
      if (!portal) continue;
      const { pivot, centre, alongX } = portal;
      const openness = Math.abs(Math.sin(pivot.currentAngle - pivot.closedAngle));
      if (openness < .005) continue;
      // The opposite room supplies the spill. Sample beyond the partition,
      // and attenuate within a short distance of the clear opening.
      for (const sign of [-1, 1]) {
        const sx = centre.x + (alongX ? 0 : .32 * sign);
        const sz = centre.z + (alongX ? .32 * sign : 0);
        const sy = offsets[floor] * 2.85 + .55;
        const day = this.field.energy(floor, sx, sy, sz, false);
        const night = this.field.energy(floor, sx, sy, sz, true);
        this.paint(floor, centre, .85, (i, x, z) => {
          const distance = -(alongX ? z : x) * sign;
          if (distance < 0) return;
          const across = Math.abs(alongX ? x : z);
          const f = openness * Math.max(0, 1 - distance / .85) ** 2 *
            (1 - THREE.MathUtils.smoothstep(across, .27, .44 + .12 * distance));
          this.pixels[i + 1] = Math.min(255, this.pixels[i + 1] + day * f * 90);
          this.pixels[i + 2] = Math.min(255, this.pixels[i + 2] + night * f * 90);
        });
      }
    }
    this.texture.needsUpdate = true;
  }

  private paint(floor: Floor, p: THREE.Vector3, r: number, write: (i: number, x: number, z: number) => void) {
    const x0 = Math.max(0, Math.floor((p.x - r) * resolution));
    const x1 = Math.min(width, Math.ceil((p.x + r) * resolution));
    const z0 = Math.max(0, Math.floor((-p.z - r) * resolution));
    const z1 = Math.min(rows, Math.ceil((-p.z + r) * resolution));
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        write(4 * (x + width * (z + rows * offsets[floor])), (x + .5) / resolution - p.x, -(z + .5) / resolution - p.z);
      }
    }
  }
}

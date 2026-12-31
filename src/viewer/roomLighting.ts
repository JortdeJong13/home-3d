import * as THREE from 'three';
import type { FixtureEmitter, NightShader, PlacedAssetSpec } from '../assets/assetTypes';
import type { WallSpec } from '../model/houseData';
import { circuitFor, switchPitch, groupsBySwitch, lightLabels, type Circuit } from '../model/lightingPlan';
import { FLOOR_STOPS } from './scrollTimeline';
import { bindLightingSurfaces } from './lightingSurfaces';
import { MovingLight } from './movingLight';
import type { InteractiveDoorManager } from './interactiveDoors';
import { installLightField, LightVolume, type Emitter, type FixedBlock, type Zone } from './lightVolume';

type Rocker = {
  mesh: THREE.Mesh;
  circuit: Circuit;
  day: boolean;
  night: boolean;
  target: number;
  restZ: number;
  start: number;
  time: number;
};
type Control = { circuit: Circuit; rocker?: Rocker };
const freeStanding = new Set<Circuit>(['amber', 'allan', 'lantern']);

// Large static sections only. Never bake a movable leaf, pulled-out chair,
// curtain or drawer into the surfaces behind it.
const furniture = /ava_woonkamer|salontafel|eettafel|keuken_eiland|kastenwand|wastafelmeubel|bed_livson|dressoir|kledingkast|kantoor_(bureau$|kast_)|meterkast|zolder_(waskast|warmtepomp|wtw)|inloopkast_planken/;

export class RoomLighting {
  readonly sources: Emitter[] = [];
  readonly rockers: Rocker[] = [];
  readonly lift = new THREE.Vector3();
  readonly mix = new THREE.Vector3(0, 1, 0);
  readonly day = new Set<Circuit>();
  readonly night = new Set<Circuit>();
  private fixed: FixedBlock[] = [];
  moving!: MovingLight;
  readonly openSky = new THREE.Vector3();
  private glow = new Map<Circuit, Set<THREE.MeshStandardMaterial>>();
  private effects = new Map<Circuit, NightShader[]>();
  private switches: { asset: THREE.Group; halfWidth: number; keys: Rocker[] }[] = [];
  readonly clickableLamps: THREE.Mesh[] = [];
  private dirty = false;
  field!: LightVolume;

  constructor(private root: THREE.Group, private doors: InteractiveDoorManager) { }

  register(placed: PlacedAssetSpec, asset: THREE.Group, emitters: FixtureEmitter[], shaders: NightShader[]) {
    const { id, prefabId, floor } = placed;
    const groups = groupsBySwitch.get(id);
    if (groups) {
      const paddles = asset.children.filter((m): m is THREE.Mesh =>
        m instanceof THREE.Mesh && m.name === 'light_rocker');
      if (paddles.length !== groups.length) throw new Error('Missing rocker: ' + id);
      const keys = paddles.map((mesh, i) => {
        const circuit = groups[i];
        // For two-way circuits use opposite positions when on. Only the
        // physical rocker being pressed moves when toggling either end.
        const first = !this.rockers.some(r => r.circuit === circuit);
        return { mesh, circuit, restZ: mesh.position.z, day: false, night: first, target: -.05, start: -.05, time: 1 };
      });
      this.switches.push({ asset, keys, halfWidth: placed.switchFrame ? switchPitch / 2 : .041 });
      this.rockers.push(...keys);
      return;
    }
    const circuit = circuitFor(id, prefabId);
    if (!circuit && (emitters.length || shaders.length)) throw new Error('Unlinked light ' + id);
    if (floor === 'plot' || floor === 'roof') return;
    const zone: Zone = circuit === 'a' || circuit === 'garden' || circuit === 'lantern' ? 'outside'
      : circuit === 'q' ? 'garage' : floor;
    if (!circuit && !furniture.test(id)) return;
    asset.updateWorldMatrix(true, true);
    if (!circuit) {
      const moving = new Set(this.doors.getDoors().flatMap(d =>
        [...d.pivots, ...(d.slides ?? [])].map(part => part.group)));
      asset.traverse(m => {
        if (!(m instanceof THREE.Mesh) || m.material.transparent || m.userData.isInteractiveTrigger) return;
        for (let parent: THREE.Object3D | null = m; parent && parent !== asset; parent = parent.parent) {
          if (moving.has(parent)) return;
        }
        // Concave meshes can supply smaller local boxes for the static light field.
        const blockers: THREE.Box3[] | undefined = m.geometry.userData.lightBlockers;
        if (blockers) {
          for (const local of blockers) {
            this.fixed.push({ box: local.clone().applyMatrix4(m.matrixWorld), zone });
          }
          return;
        }
        const box = new THREE.Box3().setFromObject(m);
        const size = box.getSize(new THREE.Vector3());
        if (size.x * size.z > .16 && size.y > .012) this.fixed.push({ box, zone });
      });
      return;
    }

    this.night.add(circuit);
    this.effects.set(circuit, [...(this.effects.get(circuit) ?? []), ...shaders]);
    const glow = this.glow.get(circuit) ?? new Set<THREE.MeshStandardMaterial>();
    this.glow.set(circuit, glow);
    // The global palette is shared by many independent circuits. Isolate only
    // luminous parts, retaining ordinary materials and mobile batching.
    const kelvin = emitters[0]?.kelvin ?? 2700;
    let diffuser: THREE.MeshStandardMaterial | undefined;
    asset.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return;
      if (freeStanding.has(circuit) && !m.userData.isLightBeam) this.clickableLamps.push(m);
      if (m.material.name === 'garden_lamp_glow') {
        diffuser ??= new THREE.MeshStandardMaterial({
          name: 'fixture_lens', color: '#f6f1e7', roughness: .48,
          emissive: kelvin >= 4000 ? '#fff1db' : kelvin < 2500 ? '#ffbe66' : '#ffda99', emissiveIntensity: 0,
        });
        m.material = diffuser;
      }
      if (m.material === diffuser || m.material.name === 'amber_bulb' || m.material.name === 'mirror_led') {
        glow.add(m.material);
      }
    });

    // A rail can have independently aimed heads sharing one physical switch.
    if (!emitters.length) throw new Error('No emitter registered for fixture ' + id);
    for (const { anchor, offset, axis, lumens, reach, softRadius, halfAngle = 180, kelvin = 2700 } of emitters) {
      if (!(halfAngle === 180 || (halfAngle > 0 && halfAngle < 90)) || !Number.isFinite(lumens) || lumens <= 0 || !(reach > 0)) {
        throw new Error('Invalid emitter profile for ' + id);
      }
      this.sources.push({
        circuit, zone, lumens, reach, softRadius, halfAngle, kelvin,
        position: new THREE.Vector3(...(offset ?? [0, 0, 0])).applyMatrix4(anchor.matrixWorld),
        axis: new THREE.Vector3(...(axis ?? [0, -1, 0])).transformDirection(anchor.matrixWorld),
      });
    }
  }

  *bake(walls: WallSpec[], skylight: THREE.Vector3) {
    this.field = new LightVolume(walls);
    yield* this.field.bake(this.sources, walls, this.fixed, skylight);
    this.fixed.length = 0;
    this.field.compose(false, this.day);
    this.field.compose(true, this.night);
    this.moving = new MovingLight(this.doors.getDoors(), this.field);
    bindLightingSurfaces(this.root, walls);
    installLightField(this.root, this.field, this.mix, this.lift, this.openSky, this.moving.texture);
    // Fixture registration order need not match switch registration order.
    for (const key of this.rockers) key.day = key.night && this.day.has(key.circuit);
    this.setDayNight(0, 1);
  }

  strength(circuit: Circuit) {
    return THREE.MathUtils.lerp(Number(this.day.has(circuit)), Number(this.night.has(circuit)), this.mix.x);
  }

  setDayNight(t: number, boost: number) {
    this.mix.set(t, boost, Number(this.day.size > 0));
    for (const [circuit, mats] of this.glow) {
      const level = this.strength(circuit);
      for (const mat of mats) {
        const gain = mat.name === 'mirror_led' ? .88 : mat.name === 'amber_bulb' ? 1.55 : 2.4;
        mat.emissiveIntensity = level * gain * boost;
      }
      for (const shader of this.effects.get(circuit) ?? []) {
        const value = shader.uniforms.uNightStrength ?? shader.uniforms.uNightFactor;
        if (value) value.value = level;
      }
    }
    for (const key of this.rockers) {
      const target = (t >= .5 ? key.night : key.day) ? .05 : -.05;
      if (key.target !== target) {
        key.start = key.mesh.rotation.x;
        key.target = target;
        key.time = 0;
      }
      const pilot = key.mesh.children[0];
      if (pilot instanceof THREE.Mesh && pilot.name === 'switch_pilot') {
        pilot.material.emissiveIntensity = this.strength(key.circuit) * 2;
      }
    }
  }

  label({ circuit, rocker }: Control) {
    return lightLabels[circuit] + (rocker ? ' · ' + circuit : '');
  }

  toggle({ circuit, rocker }: Control) {
    const night = this.mix.x >= .5;
    const enabled = night ? this.night : this.day;
    if (enabled.has(circuit)) enabled.delete(circuit);
    else enabled.add(circuit);
    if (rocker) {
      if (night) rocker.night = !rocker.night;
      else rocker.day = !rocker.day;
    }
    this.field.compose(night, enabled, circuit);
    this.moving.update();
    this.setDayNight(this.mix.x, this.mix.y);
    this.dirty = true;
  }

  update(dt: number) {
    let moved = this.dirty;
    this.dirty = false;
    for (const key of this.rockers) {
      if (key.time >= 1) continue;
      key.time = Math.min(1, key.time + dt / .145);
      const t = key.time;
      key.mesh.rotation.x = THREE.MathUtils.lerp(key.start, key.target, THREE.MathUtils.smoothstep(t, 0, 1));
      key.mesh.position.z = key.restZ - Math.sin(t * Math.PI) * .001;
      moved = true;
    }
    return moved;
  }

  // Test stationary face planes in switch-local coordinates. Only the rocker
  // area of a socket/switch combination is active. No invisible picking meshes.
  pick(ray: THREE.Raycaster, walkingFloor?: number): Control | undefined {
    const floor = walkingFloor === undefined ? undefined : FLOOR_STOPS[walkingFloor].id;
    const localRay = new THREE.Ray(), inv = new THREE.Matrix4(), point = new THREE.Vector3();
    let closest = ray.far;
    let control: Control | undefined;
    const visible = (obj: THREE.Object3D) => {
      for (let m: THREE.Object3D | null = obj; m; m = m.parent) if (!m.visible) return false;
      return true;
    };
    for (const { asset, keys, halfWidth } of this.switches) {
      if ((floor && keys[0].mesh.userData.floor !== floor) || !visible(asset)) continue;
      localRay.copy(ray.ray).applyMatrix4(inv.copy(asset.matrixWorld).invert());
      if (localRay.direction.z >= -.01) continue;
      const centre = keys[0].mesh.position;
      const t = (centre.z + .002 - localRay.origin.z) / localRay.direction.z;
      if (t < ray.near || t > closest) continue;
      localRay.at(t, point);
      if (Math.abs(point.x) > halfWidth || Math.abs(point.y - centre.y) > .036) continue;
      const rocker = keys[point.x > 0 ? keys.length - 1 : 0];
      closest = t;
      control = { circuit: rocker.circuit, rocker };
    }
    for (const hit of ray.intersectObjects(this.clickableLamps, false)) {
      if (hit.distance >= closest) break;
      if ((floor && hit.object.userData.floor !== floor) || !visible(hit.object)) continue;
      closest = hit.distance;
      control = { circuit: hit.object.userData.lightGroup };
      break;
    }
    if (!control || floor) return control;
    // The walkthrough already clips its ray to the first visible surface.
    // The dollhouse ray also needs to reject controls behind solid walls.
    const occlusion = new THREE.Raycaster(ray.ray.origin, ray.ray.direction, ray.near, closest - .004);
    let blocked = false;
    this.root.traverseVisible(obj => {
      if (blocked || !(obj instanceof THREE.Mesh) || obj.userData.isInteractiveTrigger ||
        obj.material.opacity < .4 || !obj.material.visible || obj.userData.isLightBeam) return;
      if (occlusion.intersectObject(obj, false).length) blocked = true;
    });
    return blocked ? undefined : control;
  }
}

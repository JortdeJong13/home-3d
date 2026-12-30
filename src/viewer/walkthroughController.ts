import * as THREE from 'three';
import type { HouseSceneGroups } from '../geometry/houseBuilder';
import { starts, WalkSpace, type StairArrival } from './walkSpace';

const shortClickSpeed = 2.5;
const longClickSpeed = 3.6;
const walkingSpeed = 1.6;
const acceleration = 7;
const up = new THREE.Vector3(0, 1, 0);
const movementKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'];

export class WalkthroughController {
  readonly camera = new THREE.PerspectiveCamera(60, 1, .035, 100);
  private space!: WalkSpace;
  private ring = new THREE.Mesh(new THREE.RingGeometry(.105, .122, 48),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .68, depthWrite: false }));
  private rim = new THREE.Mesh(new THREE.RingGeometry(.096, .131, 48),
    new THREE.MeshBasicMaterial({ color: 0x413b35, transparent: true, opacity: .46, depthWrite: false }));
  private ray = new THREE.Raycaster();
  private events = new AbortController();
  private keys = new Set<string>();
  private path: THREE.Vector3[] = [];
  private speedLimit = shortClickSpeed;
  private retries = 0;
  private velocity = 0;
  private dirty = true;
  private drag?: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean };
  private hover?: PointerEvent;
  index = 1;

  constructor(private house: HouseSceneGroups, private canvas: HTMLCanvasElement,
    private takeStairs: (arrival: StairArrival) => void) {
    this.resize();
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.rim.renderOrder = -1;
    this.ring.add(this.rim);
    house.root.add(this.ring);
    const { signal } = this.events;
    canvas.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag = {
        id: e.pointerId, x: e.clientX, y: e.clientY,
        yaw: this.camera.rotation.y, pitch: this.camera.rotation.x, moved: false
      };
    }, { signal });
    canvas.addEventListener('pointermove', e => {
      if (!e.isPrimary) return;
      if (this.drag) this.look(e);
      else if (e.pointerType === 'mouse') this.hover = e;
    }, { signal });
    canvas.addEventListener('pointerup', e => {
      if (this.drag?.id !== e.pointerId) return;
      this.look(e);
      if (!this.drag.moved) this.pick(e, true);
      this.drag = undefined;
    }, { signal });
    canvas.addEventListener('pointercancel', () => this.resetInput(), { signal });
    canvas.addEventListener('pointerleave', () => this.clearHover(), { signal });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()), { signal });
    window.addEventListener('blur', () => this.resetInput(), { signal });
  }

  resize() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera.aspect = aspect;
    // 85° horizontally, with a vertical cap for portrait screens.
    this.camera.fov = Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(85 * Math.PI / 360) / aspect)));
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  goTo(index: number, arrival?: StairArrival) {
    this.resetInput();
    this.index = THREE.MathUtils.clamp(index, 1, 3);
    const start = arrival ?? starts[this.index - 1];
    this.space = new WalkSpace(this.house, this.index);
    this.camera.position.set(start.x, this.space.floorY + 1.72, start.z);
    this.camera.rotation.set(-.14, start.yaw, 0, 'YXZ');
  }

  private clearHover() {
    this.canvas.title = '';
    this.hover = undefined;
    this.house.doorManager.clearHover();
    this.ring.visible = false;
    this.canvas.style.cursor = 'grab';
    this.dirty = true;
  }

  private resetInput() {
    this.clearHover();
    this.drag = undefined;
    this.path = [];
    this.velocity = 0;
    this.keys.clear();
    for (const passage of this.space?.passages ?? []) {
      passage.door.isPassing = false;
      passage.hold = 0;
    }
  }

  dispose() {
    this.resetInput();
    this.events.abort();
    this.ring.removeFromParent();
    this.rim.geometry.dispose();
    this.rim.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }

  private look(e: PointerEvent) {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) <= 5) return;
    d.moved = true;
    this.clearHover();
    const scale = 2.4 / Math.min(window.innerWidth, window.innerHeight);
    this.camera.rotation.set(THREE.MathUtils.clamp(d.pitch + dy * scale, -1.48, 1.48), d.yaw + dx * scale, 0, 'YXZ');
  }

  private pick(e: PointerEvent, click: boolean) {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(new THREE.Vector2(2 * e.clientX / window.innerWidth - 1, 1 - 2 * e.clientY / window.innerHeight), this.camera);
    this.ray.far = 18;
    const hit = this.ray.intersectObjects(this.space.surfaces, false)[0];
    this.ring.visible = false;
    this.dirty = true;
    const manager = this.house.doorManager;
    this.ray.far = hit ? hit.distance + .012 : 18;
    const control = this.house.lighting.pick(this.ray, this.index);
    const label = control ? this.house.lighting.label(control) : '';
    if (this.canvas.title !== label) this.canvas.title = label;
    if (control) {
      manager.clearHover();
      this.canvas.style.cursor = 'pointer';
      if (click) {
        this.house.lighting.toggle(control);
        this.hover = undefined;
      }
      return;
    }
    const stairs = hit && this.space.stairArrival(hit);
    if (hit && stairs) {
      manager.clearHover();
      if (click) {
        this.takeStairs(stairs);
      } else {
        this.canvas.style.cursor = 'pointer';
        this.showRing(hit.point, true);
      }
      return;
    }
    this.ray.far = hit ? hit.distance + .025 : 18;
    const floor = hit && Math.abs(hit.point.y - this.space.floorY) <= .05;
    const point = floor ? hit.point.clone().setY(this.camera.position.y) : undefined;
    // A visible, reachable floor takes precedence over an invisible doorway trigger.
    // Keep hover active until the user commits to walking through the opening.
    const route = point && this.space.routes.find(this.camera.position, point);
    if (click) {
      this.hover = undefined;
      if (route) {
        this.setRoute(route);
        this.retries = 0;
        this.clearHover();
      } else {
        manager.handleClick(this.ray, true);
      }
      return;
    }
    const interactive = manager.handlePointerMove(this.ray, true);
    this.canvas.style.cursor = interactive && !route ? 'pointer' : 'grab';
    if (hit && route) this.showRing(hit.point, false);
  }

  private showRing(point: THREE.Vector3, tread: boolean) {
    this.ring.position.copy(point);
    this.ring.position.y += .004;
    this.ring.scale.setScalar(tread ? .56 : 1);
    this.rim.visible = tread;
    this.ring.visible = true;
  }

  keyDown(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    if (e.altKey || e.ctrlKey || e.metaKey || !movementKeys.includes(key)) return;
    e.preventDefault();
    this.keys.add(key);
    this.path = [];
    this.clearHover();
  }

  private routeLength() {
    let length = 0;
    for (let i = 0; i < this.path.length; i++) {
      length += this.path[i].distanceTo(i ? this.path[i - 1] : this.camera.position);
    }
    return length;
  }

  private setRoute(route: THREE.Vector3[]) {
    this.path = route;
    // Use the full route including detours. Keep one cruising speed through bends.
    const blend = THREE.MathUtils.smoothstep(this.routeLength(), 2, 9);
    this.speedLimit = THREE.MathUtils.lerp(shortClickSpeed, longClickSpeed, blend);
  }

  private followPath(dt: number) {
    const pos = this.camera.position;
    const goal = this.path[this.path.length - 1];
    // Allow the same opening time even on longer, faster walks.
    this.space.updatePassages(pos, this.path, dt, this.speedLimit * .7);
    const cruise = THREE.MathUtils.clamp(this.speedLimit, this.velocity - acceleration * dt, this.velocity + acceleration * dt);
    this.velocity = Math.min(cruise, Math.sqrt(2 * acceleration * this.routeLength()));
    // Carry unused distance around a bend instead of braking at every waypoint.
    let budget = this.velocity * dt;
    while (this.path.length && budget > 0) {
      const target = this.path[0];
      const distance = pos.distanceTo(target);
      const next = distance <= budget ? target : pos.clone().lerp(target, budget / distance);
      if (!this.space.reachable(pos, next)) {
        this.velocity = 0;
        this.setRoute(this.retries++ < 2 ? this.space.routes.find(pos, goal) ?? [] : []);
        return;
      }
      pos.copy(next);
      if (distance <= budget) this.path.shift();
      budget -= distance;
    }
  }

  update(dt: number, doorsMoved: boolean) {
    if (doorsMoved) this.space.refresh();
    // A stationary pointer no longer identifies the same door as the camera moves.
    if (this.velocity > 0) {
      if (this.canvas.title) this.canvas.title = '';
      for (const { door } of this.space.passages) door.isHovered = false;
    }
    if (this.hover) {
      this.pick(this.hover, false);
      this.hover = undefined;
    }
    const changed = this.dirty;
    this.dirty = false;
    if (this.path.length) {
      this.followPath(dt);
      return true;
    }
    if (!this.keys.size) {
      this.space.updatePassages(this.camera.position, this.path, dt);
      this.velocity = 0;
      return changed;
    }
    const pos = this.camera.position;
    const held = (key: string, arrow: string) => Number(this.keys.has(key) || this.keys.has(arrow));
    const direction = new THREE.Vector3(held('d', 'arrowright') - held('a', 'arrowleft'), 0,
      held('s', 'arrowdown') - held('w', 'arrowup')).applyAxisAngle(up, this.camera.rotation.y);
    if (direction.lengthSq() < 1e-8) {
      this.space.updatePassages(pos, this.path, dt);
      this.velocity = 0;
      return changed;
    }
    direction.normalize();
    this.space.updatePassages(pos, [pos.clone().addScaledVector(direction, 1.25)], dt);
    this.velocity = Math.min(walkingSpeed, this.velocity + acceleration * dt);
    const step = this.velocity * dt;
    const next = this.space.move(pos, direction.multiplyScalar(step));
    if (next === pos) {
      this.velocity = 0;
      return changed;
    }
    pos.copy(next);
    return true;
  }
}

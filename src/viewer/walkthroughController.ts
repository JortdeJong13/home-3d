import * as THREE from 'three';
import type { HouseSceneGroups } from '../geometry/houseBuilder';
import type { InteractiveDoor } from './interactiveDoors';
import { starts, WalkSpace } from './walkSpace';

const clickSpeed = 2.5;
const walkingSpeed = 1.3;
const acceleration = 7;
const up = new THREE.Vector3(0, 1, 0);
const movementKeys = ['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright'];

export class WalkthroughController {
  readonly camera = new THREE.PerspectiveCamera(60, 1, .035, 100);
  private space!: WalkSpace;
  private ring = new THREE.Mesh(new THREE.RingGeometry(.105, .122, 48),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .68, depthWrite: false }));
  private ray = new THREE.Raycaster();
  private events = new AbortController();
  private keys = new Set<string>();
  private target?: THREE.Vector3;
  private velocity = 0;
  private passages: { door: InteractiveDoor; bounds: THREE.Box3 }[] = [];
  private dirty = true;
  private drag?: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean };
  private hover?: PointerEvent;
  index = 1;

  constructor(private house: HouseSceneGroups, private canvas: HTMLCanvasElement) {
    this.resize();
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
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

  goTo(index: number) {
    this.resetInput();
    this.index = THREE.MathUtils.clamp(index, 1, 3);
    const start = starts[this.index - 1];
    this.space = new WalkSpace(this.house, this.index);
    this.passages = this.house.doorManager.getDoors()
      .filter(d => d.floor === ['ground', 'first', 'second'][this.index - 1] &&
        (/^(gf|ff|sf)_door_/.test(d.id) || d.id === 'garden_gate'))
      .map(door => ({ door, bounds: new THREE.Box3().setFromObject(door.triggerMeshes[0]) }));
    this.camera.position.set(start.x, this.space.floorY + 1.72, start.z);
    this.camera.rotation.set(-.14, start.yaw, 0, 'YXZ');
  }

  private clearHover() {
    this.hover = undefined;
    this.house.doorManager.clearHover();
    this.ring.visible = false;
    this.canvas.style.cursor = 'grab';
    this.dirty = true;
  }

  private resetInput() {
    this.clearHover();
    this.drag = undefined;
    this.target = undefined;
    this.velocity = 0;
    this.keys.clear();
    for (const { door } of this.passages) door.isPassing = false;
  }

  dispose() {
    this.resetInput();
    this.events.abort();
    this.ring.removeFromParent();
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
    this.ray.far = hit ? hit.distance + .025 : 18;
    const floor = hit && Math.abs(hit.point.y - this.space.floorY) <= .05;
    const point = floor ? hit.point.clone().setY(this.camera.position.y) : undefined;
    // A visible, reachable floor takes precedence over an invisible doorway trigger.
    // Keep hover active until the user commits to walking through the opening.
    const reachable = point && this.space.reachable(this.camera.position, point);
    if (click) {
      this.hover = undefined;
      if (point && reachable) {
        this.target = point;
        const path = point.clone().sub(this.camera.position);
        this.approachDoors(path.clone().normalize(), path.length());
        this.clearHover();
      } else {
        manager.handleClick(this.ray, true);
      }
      return;
    }
    const interactive = manager.handlePointerMove(this.ray, true);
    this.canvas.style.cursor = interactive && !reachable ? 'pointer' : 'grab';
    if (hit && reachable) {
      this.ring.position.copy(hit.point);
      this.ring.position.y += .004;
      this.ring.visible = true;
    }
  }

  keyDown(e: KeyboardEvent) {
    const key = e.key.toLowerCase();
    if (e.altKey || e.ctrlKey || e.metaKey || !movementKeys.includes(key)) return;
    e.preventDefault();
    this.keys.add(key);
    this.target = undefined;
    this.clearHover();
  }

  // Approach the stationary doorway, not the swinging leaf. Leave explicit pins intact.
  private approachDoors(direction: THREE.Vector3, remaining: number) {
    const pos = this.camera.position;
    const ahead = new THREE.Ray(pos, direction);
    const hit = new THREE.Vector3();
    for (const { door, bounds } of this.passages) {
      const distance = bounds.distanceToPoint(pos);
      if (door.isPassing && (distance < 1.35 || (this.target && ahead.intersectsBox(bounds)))) continue;
      door.isPassing = !!ahead.intersectBox(bounds, hit) && pos.distanceTo(hit) <= Math.min(door.isHovered && this.target ? Infinity : 1.25, remaining);
    }
  }

  update(dt: number, doorsMoved: boolean) {
    if (doorsMoved) this.space.refresh();
    if (this.hover) {
      this.pick(this.hover, false);
      this.hover = undefined;
    }
    const changed = this.dirty;
    this.dirty = false;
    if (!this.target && !this.keys.size) {
      this.velocity = 0;
      return changed;
    }
    const pos = this.camera.position;
    const direction = new THREE.Vector3();
    let remaining = Infinity;
    if (this.target) {
      direction.subVectors(this.target, pos);
      remaining = direction.length();
    } else {
      const held = (key: string, arrow: string) => Number(this.keys.has(key) || this.keys.has(arrow));
      direction.set(held('d', 'arrowright') - held('a', 'arrowleft'), 0,
        held('s', 'arrowdown') - held('w', 'arrowup')).applyAxisAngle(up, this.camera.rotation.y);
    }
    if (direction.lengthSq() < 1e-8) {
      this.velocity = 0;
      this.target = undefined;
      return changed;
    }
    direction.normalize();
    this.approachDoors(direction, remaining);
    const limit = this.target ? clickSpeed : walkingSpeed;
    this.velocity = Math.min(limit, this.velocity + acceleration * dt, Math.sqrt(2 * acceleration * remaining));
    const step = Math.min(remaining, this.velocity * dt);
    const next = this.space.move(pos, direction.multiplyScalar(step));
    if (next === pos) {
      this.target = undefined;
      this.velocity = 0;
      return changed;
    }
    pos.copy(next);
    return true;
  }
}

import * as THREE from 'three';
import type { HouseSceneGroups } from '../geometry/houseBuilder';
import { starts, WalkSpace } from './walkSpace';

const speed = 1.3;
const acceleration = 3;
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
    // Limit door picking to the first visible surface. A pinned doorway stays passable.
    this.ray.far = hit ? hit.distance + .025 : 18;
    const manager = this.house.doorManager;
    const interactive = click ? manager.handleClick(this.ray, true) : manager.handlePointerMove(this.ray, true);
    this.canvas.style.cursor = interactive ? 'pointer' : 'grab';
    if (interactive || !hit || Math.abs(hit.point.y - this.space.floorY) > .05) return;
    const point = hit.point.clone();
    point.y = this.camera.position.y;
    if (!this.space.reachable(this.camera.position, point)) return;
    if (click) {
      this.hover = undefined;
      this.target = point;
    }
    else {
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
    this.velocity = Math.min(speed, this.velocity + acceleration * dt, Math.sqrt(2 * acceleration * remaining));
    const step = Math.min(remaining, this.velocity * dt);
    const next = pos.clone().addScaledVector(direction.normalize(), step);
    if (!this.space.reachable(pos, next)) {
      this.target = undefined;
      this.velocity = 0;
      return changed;
    }
    pos.copy(next);
    return true;
  }
}

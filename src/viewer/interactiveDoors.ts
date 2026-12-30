import * as THREE from 'three';
import { FloorLayerId } from '../model/houseData';

export interface InteractiveDoorPivot {
  group: THREE.Group;
  /** Independent motion driven by impulses instead of an open angle. */
  onAnimate?: (dt: number) => boolean;
  openAngle: number;
  closedAngle: number;
  currentAngle: number;
  /** Seconds for a full turn with eased start and stop. */
  durationSeconds?: number;
  /** Optional custom transform callback (e.g. for tilt/slide kanteldeur kinematics). */
  onUpdate?: (currentAngle: number, t: number) => void;
}

export interface InteractiveDoorSlide {
  group: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  closedPos: number;
  openPos: number;
  currentPos: number;
  /** Constant travel in metres per second for motorized slides. */
  speed?: number;
  /** Optional custom transform callback receiving the current axis position and normalized t in [0, 1]. */
  onUpdate?: (currentPos: number, t: number) => void;
  /** Follow-through after the slide stops. Return true when the attached mesh changes. */
  onAnimate?: (dt: number) => boolean;
}

export interface InteractiveDoor {
  onClick?: (hit: THREE.Intersection) => void;
  clickOnly?: boolean;
  hoverOnly?: boolean;
  blockedBy?: InteractiveDoor;
  waitForSash?: InteractiveDoor;
  id: string;
  label: string;
  floor: FloorLayerId;
  pivots: InteractiveDoorPivot[];
  slides?: InteractiveDoorSlide[];
  triggerMeshes: THREE.Object3D[];
  isPassing?: boolean;
  isHovered: boolean;
  isPinned: boolean;
}

/**
 * Manages hover-to-open and click-to-pin animations for doors, gates, and
 * interactive furniture assets in Bouwnummer 55.
 */
export class InteractiveDoorManager {
  private doors: InteractiveDoor[] = [];

  public register(door: InteractiveDoor): void {
    this.doors.push(door);
  }

  public getDoors(): readonly InteractiveDoor[] {
    return this.doors;
  }

  /**
   * Clear hover state across all doors (e.g. when the pointer leaves the canvas).
   */
  public clearHover(): void {
    for (const door of this.doors) {
      door.isHovered = false;
    }
  }

  /**
   * Check if a door or sliding drawer's hierarchy is currently visible in the Three.js scene graph.
   */
  private isDoorVisible(door: InteractiveDoor): boolean {
    const root = door.pivots[0]?.group ?? door.slides?.[0]?.group;
    if (!root) return false;
    let curr: THREE.Object3D | null = root;
    while (curr) {
      if (!curr.visible) return false;
      curr = curr.parent;
    }
    return true;
  }

  private isBlocked(door: InteractiveDoor): boolean {
    const blocker = door.blockedBy;
    if (!blocker || !this.isDoorVisible(blocker)) return false;
    return blocker.isPinned || !!blocker.slides?.some(s => s.currentPos !== s.closedPos);
  }

  private findHitDoor(raycaster: THREE.Raycaster, walking = false): { door: InteractiveDoor; hit: THREE.Intersection } | null {
    const candidateMeshes: THREE.Object3D[] = [];
    const meshToDoor = new Map<THREE.Object3D, InteractiveDoor>();

    for (const door of this.doors) {
      if (!this.isDoorVisible(door) || this.isBlocked(door)) continue;
      for (const mesh of door.triggerMeshes) {
        if (walking && (door.isPinned || door.isPassing) && mesh.userData.isInteractiveTrigger && !door.clickOnly) continue;
        candidateMeshes.push(mesh);
        meshToDoor.set(mesh, door);
      }
    }

    if (candidateMeshes.length === 0) return null;

    const hits = raycaster.intersectObjects(candidateMeshes, false);
    for (const hit of hits) {
      const match = meshToDoor.get(hit.object);
      if (match) return { door: match, hit };
    }
    return null;
  }

  /**
   * Raycast against all visible doors to update hover state.
   */
  public handlePointerMove(raycaster: THREE.Raycaster, walking = false): boolean {
    const hoveredDoor = this.findHitDoor(raycaster, walking)?.door ?? null;
    for (const door of this.doors) {
      door.isHovered = door === hoveredDoor;
    }
    return hoveredDoor !== null;
  }

  /**
   * Clicking a door toggles its pinned-open state.
   */
  public handleClick(raycaster: THREE.Raycaster, walking = false): InteractiveDoor | null {
    const hit = this.findHitDoor(raycaster, walking);
    if (hit && !hit.door.hoverOnly) {
      if (hit.door.onClick) hit.door.onClick(hit.hit);
      else hit.door.isPinned = !hit.door.isPinned;
      return hit.door;
    }
    return null;
  }

  /**
   * Smoothly interpolate pivot rotation angles and linear slide positions toward their target
   * using frame-rate-independent exponential damping.
   * Returns true if any door pivot or sliding drawer moved this frame.
   */
  public update(dt: number): boolean {
    const lambda = 1 - Math.exp(-dt * 5.7);
    let moved = false;

    for (const door of this.doors) {
      if (this.isBlocked(door)) {
        door.isHovered = false;
        door.isPinned = false;
      }
      // Pinning the curtain first closes the sash via blockedBy. Delay
      // the fabric until the leaf is back inside the deep window reveal.
      const sashInWay = door.waitForSash?.pivots.some(p => Math.abs(p.currentAngle - p.closedAngle) > 0.2);
      const wantOpen = !sashInWay && (door.isPassing || door.isPinned || (!door.clickOnly && door.isHovered));

      for (const pivot of door.pivots) {
        if (pivot.onAnimate) {
          if (pivot.onAnimate(dt)) moved = true;
          continue;
        }
        const target = wantOpen ? pivot.openAngle : pivot.closedAngle;
        const diff = target - pivot.currentAngle;

        if (pivot.durationSeconds && diff !== 0) {
          const travel = Math.abs(pivot.openAngle - pivot.closedAngle) * dt / pivot.durationSeconds;
          pivot.currentAngle = Math.abs(diff) <= travel ? target : pivot.currentAngle + Math.sign(diff) * travel;
          moved = true;
        } else if (Math.abs(diff) > 0.0005) {
          pivot.currentAngle += diff * lambda;
          moved = true;
        } else if (pivot.currentAngle !== target) {
          pivot.currentAngle = target;
          moved = true;
        } else {
          continue;
        }

        if (pivot.onUpdate) {
          const span = pivot.openAngle - pivot.closedAngle;
          const t = Math.abs(span) > 1e-6 ? (pivot.currentAngle - pivot.closedAngle) / span : 0;
          pivot.onUpdate(pivot.currentAngle, t);
        } else if (pivot.durationSeconds) {
          const t = (pivot.currentAngle - pivot.closedAngle) / (pivot.openAngle - pivot.closedAngle);
          pivot.group.rotation.y = THREE.MathUtils.lerp(pivot.closedAngle, pivot.openAngle, THREE.MathUtils.smoothstep(t, 0, 1));
        } else {
          pivot.group.rotation.y = pivot.currentAngle;
        }
      }

      if (door.slides) {
        for (const slide of door.slides) {
          const target = wantOpen ? slide.openPos : slide.closedPos;
          const diff = target - slide.currentPos;

          if (Math.abs(diff) > 0.0002) {
            slide.currentPos = slide.speed === undefined
              ? slide.currentPos + diff * lambda
              : slide.currentPos + Math.sign(diff) * Math.min(Math.abs(diff), slide.speed * dt);
            moved = true;
          } else if (slide.currentPos !== target) {
            slide.currentPos = target;
            moved = true;
          } else {
            if (slide.onAnimate?.(dt)) moved = true;
            continue;
          }

          if (slide.onUpdate) {
            const span = slide.openPos - slide.closedPos;
            const t = Math.abs(span) > 1e-6 ? (slide.currentPos - slide.closedPos) / span : 0;
            slide.onUpdate(slide.currentPos, t);
          } else {
            slide.group.position[slide.axis] = slide.currentPos;
          }
          slide.onAnimate?.(dt);
        }
      }
    }
    return moved;
  }
}

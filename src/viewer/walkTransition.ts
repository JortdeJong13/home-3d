import * as THREE from 'three';

// Keep one outgoing frame while the live scene changes floors and projection.
// A direct flight between cameras would take the viewer through walls.
export function captureView(canvas: HTMLCanvasElement, sky: HTMLCanvasElement) {
  const frame = document.createElement('canvas');
  frame.width = canvas.width;
  frame.height = canvas.height;
  const ctx = frame.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(sky, 0, 0, frame.width, frame.height);
  ctx.drawImage(canvas, 0, 0);
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none';
  canvas.after(frame);
  return frame;
}

export class WalkTransition {
  private start?: number;
  private focus: THREE.Vector3;

  constructor(private frame: HTMLCanvasElement, private model: THREE.OrthographicCamera,
    eye: THREE.Vector3, private incoming?: THREE.PerspectiveCamera) {
    this.focus = eye.clone().project(model);
  }

  // Start on the first frame of the new scene, after preparing the walkable geometry.
  update(now: number) {
    this.start ??= now;
    const t = THREE.MathUtils.smootherstep(now - this.start, 0, 850);
    this.frame.style.opacity = String(1 - THREE.MathUtils.smoothstep(t, .08, .9));
    const zoom = 1 + .7 * (this.incoming ? t : 1 - t);
    // Keep the enlarged image covering the viewport even for a panned model.
    const limit = (zoom - 1) / 2;
    const x = THREE.MathUtils.clamp(this.focus.x * limit * 1.2, -limit, limit);
    const y = THREE.MathUtils.clamp(this.focus.y * limit * 1.2, -limit, limit);
    if (this.incoming) {
      this.frame.style.transform = `translate(${-100 * x}%, ${100 * y}%) scale(${zoom})`;
      this.incoming.zoom = .9 + .1 * t;
      this.incoming.updateProjectionMatrix();
    } else {
      // Crop the live orthographic view without changing orbit, target or zoom.
      const w = window.innerWidth, h = window.innerHeight;
      this.model.setViewOffset(w, h, (limit + x) * w / zoom, (limit - y) * h / zoom, w / zoom, h / zoom);
    }
    if (t < 1) return true;
    this.finish();
    return false;
  }

  finish() {
    this.frame.remove();
    if (this.incoming) {
      this.incoming.zoom = 1;
      this.incoming.updateProjectionMatrix();
    } else {
      this.model.clearViewOffset();
    }
  }
}

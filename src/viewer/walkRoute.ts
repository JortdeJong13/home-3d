import { QuadraticBezierCurve3, Vector3 } from 'three';

type Clear = (a: Vector3, b: Vector3) => boolean;
const spacing = .1;
const directions = [-1, 0, 1];

// A* on the current floor. Only sample cells the search actually visits.
// Floor support bounds the search, including outside on the owned plot.
export class WalkRoute {
  private free = new Map<number, boolean>();

  constructor(private clear: Clear) {}

  invalidate() {
    this.free.clear();
  }

  find(from: Vector3, goal: Vector3): Vector3[] | undefined {
    if (this.clear(from, goal)) return [goal];
    if (!this.clear(goal, goal)) return;

    type Node = { p: Vector3; cost: number; score: number; parent?: Node };
    // Search backwards so an isolated destination fails locally.
    const start: Node = { p: goal, cost: 0, score: from.distanceTo(goal) };
    const queue = [start];
    const best = new Map<number, Node>();
    // Integer grid indices, with ample separation for the plot width.
    const key = (x: number, z: number) => x + 65536 * z;
    while (queue.length) {
      const current = queue.pop()!;
      const { p } = current;
      const x = Math.round(p.x / spacing), z = Math.round(p.z / spacing);
      if (current !== start && best.get(key(x, z)) !== current) continue;
      if (p.distanceTo(from) < .22 && this.clear(from, p)) {
        const path = [from];
        for (let node: Node | undefined = current; node; node = node.parent) path.push(node.p);
        return this.smooth(path);
      }
      for (const dx of directions) for (const dz of directions) {
        if (!dx && !dz && current !== start) continue;
        const id = key(x + dx, z + dz);
        if (this.free.get(id) === false) continue;
        const next = new Vector3((x + dx) * spacing, from.y, (z + dz) * spacing);
        const cost = current.cost + p.distanceTo(next);
        if ((best.get(id)?.cost ?? Infinity) <= cost + 1e-8) continue;
        if (!this.free.has(id)) this.free.set(id, this.clear(next, next));
        if (!this.free.get(id)) continue;
        // A diagonal can clip a corner even when both grid points are free.
        if ((current === start || (dx && dz)) && !this.clear(next, p)) continue;
        const node = { p: next, cost, score: cost + next.distanceTo(from), parent: current };
        best.set(id, node);
        // Keep the cheapest estimate at the end of the small frontier.
        let lo = 0, hi = queue.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (queue[mid].score > node.score) lo = mid + 1;
          else hi = mid;
        }
        queue.splice(lo, 0, node);
      }
    }
  }

  private smooth(path: Vector3[]) {
    const corners = [path[0]];
    for (let i = 0; i < path.length - 1;) {
      let j = i, end = path.length - 1;
      if (this.clear(path[i], path[end])) j = end;
      while (j < end) {
        const mid = Math.ceil((j + end) / 2);
        if (this.clear(path[i], path[mid])) j = mid;
        else end = mid - 1;
      }
      if (j === i) return;
      corners.push(path[j]);
      i = j;
    }

    // Round turns only where the whole sampled quadratic stays clear.
    const result: Vector3[] = [];
    for (let i = 1; i < corners.length - 1; i++) {
      const a = corners[i - 1], b = corners[i], c = corners[i + 1];
      const length = Math.min(.38, b.distanceTo(a) * .45, b.distanceTo(c) * .45);
      for (const size of [length, length / 2, length / 4, 0]) {
        if (!size) {
          result.push(b);
          break;
        }
        const entry = b.clone().lerp(a, size / b.distanceTo(a));
        const exit = b.clone().lerp(c, size / b.distanceTo(c));
        const curve = new QuadraticBezierCurve3(entry, b, exit).getPoints(5);
        if (curve.every((v, k) => !k || this.clear(curve[k - 1], v))) {
          result.push(...curve);
          break;
        }
      }
    }
    result.push(corners[corners.length - 1]);
    return result;
  }
}

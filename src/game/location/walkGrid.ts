/**
 * Collision for a location map: the walk mask (0 blocked, 85 road, 170 open, 255 woods) as a coarse
 * grid with path finding. Houses, rock and water are blocked; woods are open, soldiers may stand
 * between the trees.
 */
import type { Vec2 } from "../../core/data/types";

/** Grid cell, picture pixels. */
const CELL = 6;
const NEIGHBOURS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]] as const;

export class WalkGrid {
  readonly width: number;
  readonly height: number;
  /** Cost of one step into the cell; 0 = blocked. */
  private readonly cost: Float32Array;
  /** Connected area of every open cell, so nobody is sent to the far bank of a river without a bridge. */
  private readonly area: Int32Array;

  constructor(size: Vec2, private readonly groundAt: (x: number, y: number) => number) {
    this.width = Math.ceil(size[0] / CELL);
    this.height = Math.ceil(size[1] / CELL);
    const n = this.width * this.height;
    this.cost = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [x, y] = this.point(i);
      if ([[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]].some(([dx, dy]) => groundAt(x + dx, y + dy) <= 40)) continue;
      const g = groundAt(x, y);
      this.cost[i] = g < 120 ? 0.7 : g > 200 ? 1.25 : 1;
    }
    this.area = new Int32Array(n);
    let areas = 0;
    const queue = new Int32Array(n);
    for (let seed = 0; seed < n; seed++) {
      if (!this.cost[seed] || this.area[seed]) continue;
      this.area[seed] = ++areas;
      queue[0] = seed;
      for (let i = 0, length = 1; i < length; i++) {
        this.around(queue[i], (next) => {
          if (this.area[next]) return;
          this.area[next] = areas;
          queue[length++] = next;
        });
      }
    }
  }

  /** May a man stand here? */
  open([x, y]: Vec2): boolean {
    const i = this.index(x, y);
    return i >= 0 && this.cost[i] > 0;
  }

  woods([x, y]: Vec2): boolean {
    return this.groundAt(x, y) > 200;
  }

  /** The open point nearest to `p`, in the same area as `from` if given, and `apart` pixels from every `taken` one. */
  nearest(p: Vec2, from?: Vec2, taken: readonly Vec2[] = [], apart = 0): Vec2 {
    const home = from ? this.area[this.cellNear(from)] : 0;
    const fits = (q: Vec2) => {
      const i = this.index(q[0], q[1]);
      return i >= 0 && this.cost[i] > 0 && (!home || this.area[i] === home) && taken.every((t) => Math.hypot(t[0] - q[0], t[1] - q[1]) >= apart);
    };
    if (fits(p)) return [p[0], p[1]];
    const col = Math.floor(p[0] / CELL), row = Math.floor(p[1] / CELL);
    let best: Vec2 | undefined, bestD = Infinity;
    const limit = Math.max(this.width, this.height);
    for (let r = 0; r <= limit; r++) {
      if (best && r * CELL > bestD + CELL) break;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : Math.max(1, 2 * r)) {
        const q: Vec2 = [(col + dx + 0.5) * CELL, (row + dy + 0.5) * CELL];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d < bestD && fits(q)) { best = q; bestD = d; }
      }
    }
    return best ?? (from ? [from[0], from[1]] : [p[0], p[1]]);
  }

  /** A way round the obstacles from `from` to `to` (or to the nearest reachable point), corners straightened. */
  path(from: Vec2, to: Vec2): Vec2[] {
    const start = this.cellNear(from);
    const goalPoint = this.nearest(to, from);
    const goal = this.index(goalPoint[0], goalPoint[1]);
    if (start < 0 || goal < 0 || !this.cost[start] || this.area[start] !== this.area[goal]) return [from];
    if (this.clear(from, goalPoint)) return [from, goalPoint];
    const n = this.cost.length;
    const g = new Float32Array(n).fill(Infinity), parent = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    const heap: [number, number][] = [[0, start]];
    g[start] = 0;
    const gx = goal % this.width, gy = Math.floor(goal / this.width);
    const h = (i: number) => Math.hypot((i % this.width) - gx, Math.floor(i / this.width) - gy) * 0.7;
    while (heap.length) {
      const i = pop(heap);
      if (i === goal) break;
      if (done[i]) continue;
      done[i] = 1;
      this.around(i, (next, step) => {
        const d = g[i] + step * this.cost[next];
        if (d >= g[next]) return;
        g[next] = d;
        parent[next] = i;
        push(heap, [d + h(next), next]);
      });
    }
    const cells: Vec2[] = [];
    for (let i = goal; i !== start && i >= 0; i = parent[i]) cells.push(this.point(i));
    cells.push(from);
    cells.reverse();
    cells[cells.length - 1] = goalPoint;
    // String pulling: drop every corner that can be seen past.
    const out: Vec2[] = [from];
    for (let i = 0; i < cells.length - 1;) {
      let j = Math.min(cells.length - 1, i + 12);
      while (j > i + 1 && !this.clear(cells[i], cells[j])) j--;
      out.push(cells[j]);
      i = j;
    }
    return out;
  }

  /** Is the straight line free of obstacles? */
  clear(a: Vec2, b: Vec2): boolean {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.ceil(d / (CELL / 2));
    for (let k = 1; k <= steps; k++) if (!this.open([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps])) return false;
    return true;
  }

  private around(i: number, visit: (next: number, step: number) => void) {
    const x = i % this.width, y = Math.floor(i / this.width);
    for (const [dx, dy, step] of NEIGHBOURS) {
      const col = x + dx, row = y + dy;
      if (col < 0 || row < 0 || col >= this.width || row >= this.height) continue;
      const next = row * this.width + col;
      // No slipping diagonally between two blocked cells.
      if (!this.cost[next] || (dx && dy && (!this.cost[y * this.width + col] || !this.cost[row * this.width + x]))) continue;
      visit(next, step);
    }
  }

  private cellNear(p: Vec2): number {
    const i = this.index(p[0], p[1]);
    if (i >= 0 && this.cost[i]) return i;
    const q = this.nearest(p);
    return this.index(q[0], q[1]);
  }

  private index(x: number, y: number) {
    const col = Math.floor(x / CELL), row = Math.floor(y / CELL);
    return col < 0 || row < 0 || col >= this.width || row >= this.height ? -1 : row * this.width + col;
  }

  private point(i: number): Vec2 {
    return [((i % this.width) + 0.5) * CELL, (Math.floor(i / this.width) + 0.5) * CELL];
  }
}

function push(heap: [number, number][], item: [number, number]) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (heap[up][0] <= item[0]) break;
    heap[i] = heap[up];
    i = up;
  }
  heap[i] = item;
}

function pop(heap: [number, number][]): number {
  const top = heap[0][1], last = heap.pop()!;
  if (heap.length) {
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= heap.length) break;
      if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
      if (heap[c][0] >= last[0]) break;
      heap[i] = heap[c];
      i = c;
    }
    heap[i] = last;
  }
  return top;
}

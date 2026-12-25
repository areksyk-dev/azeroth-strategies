import type { Vec2, WorldDef } from "../data/types";
import { regionRings } from "./geometry";

const CELL = 40;
const SQ = Math.SQRT2;
const STEPS: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, SQ], [1, -1, SQ], [-1, 1, SQ], [-1, -1, SQ]];

/**
 * The open sea as a grid of square cells: everything outside the subregions, plus the bays cut into the
 * coast. Ships find their way over it round the land. Pure and deterministic; built once per world.
 */
export class SeaGrid {
  readonly cols: number;
  readonly rows: number;
  readonly origin: Vec2;
  /** 1 = water that joins the ocean. */
  readonly water: Uint8Array;
  /** Cells to the nearest land (capped), so ships and expeditions keep off the shore. */
  readonly offing: Uint8Array;
  private readonly fields = new Map<string, { dist: Float32Array; prev: Int32Array }>();

  constructor(world: WorldDef) {
    this.origin = world.origin ?? [0, 0];
    this.cols = Math.ceil(world.size[0] / CELL);
    this.rows = Math.ceil(world.size[1] / CELL);
    const n = this.cols * this.rows;
    const land = new Uint8Array(n);
    for (const region of world.regions) for (const ring of regionRings(world, region)) this.fill(ring, land, 1);
    for (const f of world.features ?? []) if (f.kind === "sea" && f.points.length > 2) {
      this.fill(f.points, land, 0);
      // Narrow inlets slip between cell centres: open every cell their middle line touches.
      const half = f.points.length / 2 | 0;
      for (let i = 0; i <= half; i++) {
        const a = f.points[i], b = f.points[(f.points.length - i) % f.points.length];
        const c = f.points[Math.min(i + 1, half)], d = f.points[(f.points.length - Math.min(i + 1, half)) % f.points.length];
        const p: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q: Vec2 = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2];
        for (let t = 0; t <= 1; t += 0.1) {
          const at = this.cell([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
          if (at >= 0) land[at] = 0;
        }
      }
    }
    // The ocean is the water reached from the edge of the map; ponds and gaps between lands are not.
    this.water = new Uint8Array(n);
    const queue: number[] = [];
    const add = (i: number) => { if (!land[i] && !this.water[i]) (this.water[i] = 1, queue.push(i)); };
    for (let x = 0; x < this.cols; x++) (add(x), add(n - 1 - x));
    for (let y = 0; y < this.rows; y++) (add(y * this.cols), add(y * this.cols + this.cols - 1));
    for (let k = 0; k < queue.length; k++) for (const [dx, dy] of STEPS.slice(0, 4)) {
      const j = this.near(queue[k], dx, dy);
      if (j >= 0) add(j);
    }
    this.offing = new Uint8Array(n).fill(255);
    const shore: number[] = [];
    for (let i = 0; i < n; i++) if (!this.water[i]) (this.offing[i] = 0, shore.push(i));
    for (let k = 0; k < shore.length; k++) for (const [dx, dy] of STEPS) {
      const j = this.near(shore[k], dx, dy);
      if (j >= 0 && this.offing[j] === 255) (this.offing[j] = Math.min(250, this.offing[shore[k]] + 1), shore.push(j));
    }
  }

  private near(i: number, dx: number, dy: number) {
    const x = i % this.cols + dx, y = (i / this.cols | 0) + dy;
    return x < 0 || y < 0 || x >= this.cols || y >= this.rows ? -1 : y * this.cols + x;
  }

  private fill(ring: Vec2[], grid: Uint8Array, value: number) {
    const [ox, oy] = this.origin;
    const ys = ring.map((p) => p[1]);
    const from = Math.max(0, Math.floor((Math.min(...ys) - oy) / CELL)), to = Math.min(this.rows - 1, Math.ceil((Math.max(...ys) - oy) / CELL));
    for (let row = from; row <= to; row++) {
      const y = oy + (row + 0.5) * CELL, cuts: number[] = [];
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [x1, y1] = ring[i], [x2, y2] = ring[j];
        if (y1 > y !== y2 > y) cuts.push(x1 + (x2 - x1) * (y - y1) / (y2 - y1));
      }
      cuts.sort((a, b) => a - b);
      for (let k = 0; k + 1 < cuts.length; k += 2)
        for (let col = Math.max(0, Math.ceil((cuts[k] - ox) / CELL - 0.5)); col < this.cols && ox + (col + 0.5) * CELL < cuts[k + 1]; col++) grid[row * this.cols + col] = value;
    }
  }

  cell(p: Vec2) {
    const x = Math.floor((p[0] - this.origin[0]) / CELL), y = Math.floor((p[1] - this.origin[1]) / CELL);
    return x < 0 || y < 0 || x >= this.cols || y >= this.rows ? -1 : y * this.cols + x;
  }

  point(i: number): Vec2 {
    return [this.origin[0] + (i % this.cols + 0.5) * CELL, this.origin[1] + ((i / this.cols | 0) + 0.5) * CELL];
  }

  /** The ocean cell nearest to a mooring. */
  private entry(p: Vec2) {
    const start = this.cell(p);
    if (start >= 0 && this.water[start]) return start;
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.water.length; i++) if (this.water[i]) {
      const q = this.point(i), d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
      if (d < bd) (bd = d), (best = i);
    }
    return best;
  }

  /** Sea distances from a mooring to every cell (Dijkstra, kept per mooring). Sailing close to land counts as longer. */
  private field(from: Vec2) {
    const key = from.join(",");
    const hit = this.fields.get(key);
    if (hit) return hit;
    const n = this.water.length;
    const dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
    const heap: number[] = [], cost: number[] = [];
    const push = (i: number, c: number) => {
      let k = heap.length;
      heap.push(i); cost.push(c);
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (cost[p] <= c) break;
        heap[k] = heap[p]; cost[k] = cost[p]; k = p;
      }
      heap[k] = i; cost[k] = c;
    };
    const pop = (): [number, number] => {
      const top: [number, number] = [heap[0], cost[0]];
      const i = heap.pop()!, c = cost.pop()!;
      const size = heap.length;
      if (size) {
        let k = 0;
        for (;;) {
          let s = 2 * k + 1;
          if (s >= size) break;
          if (s + 1 < size && cost[s + 1] < cost[s]) s++;
          if (cost[s] >= c) break;
          heap[k] = heap[s]; cost[k] = cost[s]; k = s;
        }
        heap[k] = i; cost[k] = c;
      }
      return top;
    };
    const start = this.entry(from);
    dist[start] = 0;
    push(start, 0);
    while (heap.length) {
      const [i, d] = pop();
      if (d > dist[i]) continue;
      for (const [dx, dy, len] of STEPS) {
        const j = this.near(i, dx, dy);
        if (j < 0 || !this.water[j]) continue;
        const nd = Math.fround(d + len * CELL * (this.offing[j] < 2 ? 1.6 : 1));
        if (nd < dist[j]) (dist[j] = nd), (prev[j] = i), push(j, nd);
      }
    }
    const out = { dist, prev };
    // A few moorings are enough to keep: every port has at most one.
    if (this.fields.size > 60) this.fields.clear();
    this.fields.set(key, out);
    return out;
  }

  /** The way by sea between two points, smoothed, or null when no water joins them. */
  path(from: Vec2, to: Vec2): Vec2[] | null {
    const { dist, prev } = this.field(from);
    const goal = this.entry(to);
    if (goal < 0 || dist[goal] === Infinity) return null;
    const cells: number[] = [];
    for (let i = goal; i >= 0; i = prev[i]) cells.push(i);
    const raw: Vec2[] = [from, ...cells.reverse().map((i) => this.point(i)), to];
    // Pull the line taut wherever the straight way stays on the water.
    const out: Vec2[] = [raw[0]];
    let at = 0;
    while (at < raw.length - 1) {
      let next = Math.min(raw.length - 1, at + 1);
      for (let k = Math.min(raw.length - 1, at + 60); k > next; k--) if (this.clear(raw[at], raw[k])) { next = k; break; }
      out.push(raw[next]);
      at = next;
    }
    return round(rounded(out));
  }

  private clear(a: Vec2, b: Vec2) {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 3));
    for (let s = 0; s <= steps; s++) {
      const i = this.cell([a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps]);
      if (i < 0 || !this.water[i] || this.offing[i] < 2) return false;
    }
    return true;
  }

  /** A random spot on the open sea, the given distance beyond the port's own waters (straits and bays do not count). */
  randomSpot(from: Vec2, range: readonly [number, number], random: () => number): Vec2 | null {
    const { dist } = this.field(from);
    const fits: number[] = [];
    const margin = 5;
    let own = Infinity;
    for (let i = 0; i < dist.length; i++) if (this.offing[i] >= 4 && dist[i] < own) own = dist[i];
    for (let i = 0; i < dist.length; i++) {
      if (dist[i] < own + range[0] || dist[i] > own + range[1] || this.offing[i] < 4) continue;
      const x = i % this.cols, y = i / this.cols | 0;
      if (x >= margin && y >= margin && x < this.cols - margin && y < this.rows - margin) fits.push(i);
    }
    if (!fits.length) return null;
    const [x, y] = this.point(fits[Math.floor(random() * fits.length)]);
    return [Math.round(x + (random() - 0.5) * CELL), Math.round(y + (random() - 0.5) * CELL)];
  }
}

/** Cuts the corners of a course once, so ships do not turn on the spot. */
function rounded(pts: Vec2[]): Vec2[] {
  if (pts.length < 3) return pts;
  const out: Vec2[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    out.push([b[0] + (a[0] - b[0]) * 0.2, b[1] + (a[1] - b[1]) * 0.2], [b[0] + (c[0] - b[0]) * 0.2, b[1] + (c[1] - b[1]) * 0.2]);
  }
  return [...out, pts[pts.length - 1]];
}
const round = (pts: Vec2[]): Vec2[] => pts.map(([x, y]) => [Math.round(x), Math.round(y)]);

const grids = new WeakMap<WorldDef, SeaGrid>();
/** The sea of a world, built on first use and shared by every engine over it. */
export function seaOf(world: WorldDef): SeaGrid {
  let grid = grids.get(world);
  if (!grid) grids.set(world, (grid = new SeaGrid(world)));
  return grid;
}


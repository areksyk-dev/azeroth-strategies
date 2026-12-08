import { MOVE_COST, siteGround, type Field } from "./field";

/**
 * Where soldiers may walk on a battlefield, at one metre, and how they get round what is in the way.
 * Pure data like the field itself: the simulation, the 3D replay and a future 2D view all ask the
 * same questions here, so nobody walks through a house, over a rocky crest or across a river.
 *
 * - `walkable` / `clearLine`: may a man stand here, may he walk straight from A to B.
 * - `flowField` / `wayToward`: when the straight way is blocked, the next point on the shortest
 *   walk around the obstacle (between the houses, through the pass, over the bridge).
 */

/** Resolution of the walk map, metres. */
export const FINE = 1;
/** Clearance kept around a house or a landmark: eaves and porches stick out of the footprint. */
export const HOUSE_MARGIN = 0.8;
/** Resolution of the way-finding grid, metres. */
export const FLOW_CELL = 2;

export interface WalkMap {
  cols: number;
  rows: number;
  /** 1 where a man may stand. */
  open: Uint8Array;
}

const walkMaps = new WeakMap<Field, WalkMap>();

/** The walk map of a field (built once, then kept with the field). */
export function walkMap(field: Field): WalkMap {
  let m = walkMaps.get(field);
  if (m) return m;
  const site = field.site;
  const cols = Math.ceil(site.size[0] / FINE), rows = Math.ceil(site.size[1] / FINE);
  const open = new Uint8Array(cols * rows);
  // Ground without the houses first (rivers, rock, walls), then each house stamped with its margin:
  // much cheaper than testing every house at every point.
  const bare = { ...site, features: site.features.filter((f) => f.kind !== "building") };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    open[r * cols + c] = MOVE_COST[siteGround(bare, [(c + 0.5) * FINE, (r + 0.5) * FINE])] < Infinity ? 1 : 0;
  }
  for (const f of site.features) {
    if (f.kind !== "building") continue;
    const hw = f.size[0] / 2 + HOUSE_MARGIN, hd = f.size[1] / 2 + HOUSE_MARGIN;
    const rot = f.rot ?? 0, cs = Math.cos(-rot), sn = Math.sin(-rot);
    const reach = Math.hypot(hw, hd);
    const c0 = Math.max(0, Math.floor((f.at[0] - reach) / FINE)), c1 = Math.min(cols - 1, Math.ceil((f.at[0] + reach) / FINE));
    const r0 = Math.max(0, Math.floor((f.at[1] - reach) / FINE)), r1 = Math.min(rows - 1, Math.ceil((f.at[1] + reach) / FINE));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const dx = (c + 0.5) * FINE - f.at[0], dy = (r + 0.5) * FINE - f.at[1];
      const lx = dx * cs - dy * sn, ly = dx * sn + dy * cs;
      if (Math.abs(lx) <= hw && Math.abs(ly) <= hd) open[r * cols + c] = 0;
    }
  }
  m = { cols, rows, open };
  walkMaps.set(field, m);
  return m;
}

/** May a man stand at this point? */
export function walkable(field: Field, x: number, y: number): boolean {
  const m = walkMap(field);
  if (x < 0 || y < 0) return false;
  const c = Math.floor(x / FINE), r = Math.floor(y / FINE);
  return c < m.cols && r < m.rows && m.open[r * m.cols + c] === 1;
}

/** Can a man walk straight from A to B without touching a house, rock, wall or water? */
export function clearLine(field: Field, ax: number, ay: number, bx: number, by: number): boolean {
  const len = Math.hypot(bx - ax, by - ay);
  const n = Math.max(1, Math.ceil(len / (FINE * 0.5)));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    if (!walkable(field, ax + (bx - ax) * k, ay + (by - ay) * k)) return false;
  }
  return true;
}

/** The nearest point where a man may stand (the point itself when it is free), or null within `maxR`. */
export function nearestWalkable(field: Field, x: number, y: number, maxR = 12): [number, number] | null {
  if (walkable(field, x, y)) return [x, y];
  for (let r = FINE * 0.5; r <= maxR; r += FINE * 0.5) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / FINE));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (walkable(field, px, py)) return [px, py];
    }
  }
  return null;
}

export interface FlowField {
  cols: number;
  rows: number;
  /** Walking cost from each cell to the target; Infinity where it cannot be reached. */
  dist: Float64Array;
  tx: number;
  ty: number;
}

interface FlowGrid { cols: number; rows: number; open: Uint8Array; cache: Map<number, FlowField> }
const flowGrids = new WeakMap<Field, FlowGrid>();
const FLOW_CACHE = 96;

function flowGrid(field: Field): FlowGrid {
  let g = flowGrids.get(field);
  if (g) return g;
  const cols = Math.ceil(field.site.size[0] / FLOW_CELL), rows = Math.ceil(field.site.size[1] / FLOW_CELL);
  const open = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) open[r * cols + c] = walkable(field, (c + 0.5) * FLOW_CELL, (r + 0.5) * FLOW_CELL) ? 1 : 0;
  g = { cols, rows, open, cache: new Map() };
  flowGrids.set(field, g);
  return g;
}

const flowCell = (g: { cols: number; rows: number }, x: number, y: number) =>
  Math.min(g.rows - 1, Math.max(0, Math.floor(y / FLOW_CELL))) * g.cols + Math.min(g.cols - 1, Math.max(0, Math.floor(x / FLOW_CELL)));

/** Shortest walking distance to a point from every cell of the field (cached per target cell). */
export function flowField(field: Field, tx: number, ty: number): FlowField {
  const g = flowGrid(field);
  const key = flowCell(g, tx, ty);
  const hit = g.cache.get(key);
  if (hit) {
    g.cache.delete(key);
    g.cache.set(key, hit);
    return hit;
  }
  const n = g.cols * g.rows;
  const dist = new Float64Array(n).fill(Infinity);
  // Dijkstra with a binary heap, 8 neighbours, no cutting corners past a blocked cell.
  const heap: number[] = [], hd: number[] = [];
  const push = (i: number, d: number) => {
    heap.push(i); hd.push(d);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hd[p] <= hd[k]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]]; [hd[p], hd[k]] = [hd[k], hd[p]];
      k = p;
    }
  };
  const pop = () => {
    const i = heap[0], d = hd[0];
    const li = heap.pop()!, ld = hd.pop()!;
    if (heap.length) {
      heap[0] = li; hd[0] = ld;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && hd[l] < hd[m]) m = l;
        if (r < heap.length && hd[r] < hd[m]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; [hd[m], hd[k]] = [hd[k], hd[m]];
        k = m;
      }
    }
    return [i, d] as const;
  };
  dist[key] = 0;
  push(key, 0);
  while (heap.length) {
    const [i, d] = pop();
    if (d > dist[i]) continue;
    const c = i % g.cols, r = (i / g.cols) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nc = c + dx, nr = r + dy;
      if (nc < 0 || nr < 0 || nc >= g.cols || nr >= g.rows) continue;
      const j = nr * g.cols + nc;
      if (!g.open[j]) continue;
      if (dx && dy && (!g.open[r * g.cols + nc] || !g.open[nr * g.cols + c])) continue;
      const nd = d + (dx && dy ? 1.414 : 1);
      if (nd < dist[j]) { dist[j] = nd; push(j, nd); }
    }
  }
  const flow: FlowField = { cols: g.cols, rows: g.rows, dist, tx, ty };
  g.cache.set(key, flow);
  if (g.cache.size > FLOW_CACHE) g.cache.delete(g.cache.keys().next().value!);
  return flow;
}

/**
 * The next point to walk to on the way from (x, y) to (tx, ty): the target itself when the straight
 * way is clear, else the furthest cell down the flow field that can be seen from here (so the walk is
 * smooth, not a staircase). Null when the target cannot be reached from here.
 */
export function wayToward(field: Field, x: number, y: number, tx: number, ty: number): [number, number] | null {
  if (clearLine(field, x, y, tx, ty)) return [tx, ty];
  const flow = flowField(field, tx, ty);
  let at = flowCell(flow, x, y);
  if (!Number.isFinite(flow.dist[at])) {
    // Standing at the edge of a blocked cell: start from the best open neighbour.
    let best = Infinity, bi = -1;
    const c = at % flow.cols, r = (at / flow.cols) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nc = c + dx, nr = r + dy;
      if (nc < 0 || nr < 0 || nc >= flow.cols || nr >= flow.rows) continue;
      const j = nr * flow.cols + nc;
      if (flow.dist[j] < best) { best = flow.dist[j]; bi = j; }
    }
    if (bi < 0) return null;
    return [((bi % flow.cols) + 0.5) * FLOW_CELL, (((bi / flow.cols) | 0) + 0.5) * FLOW_CELL];
  }
  let way: [number, number] | null = null;
  for (let k = 0; k < 12; k++) {
    const c = at % flow.cols, r = (at / flow.cols) | 0;
    let best = flow.dist[at], bi = -1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nc = c + dx, nr = r + dy;
      if ((!dx && !dy) || nc < 0 || nr < 0 || nc >= flow.cols || nr >= flow.rows) continue;
      const j = nr * flow.cols + nc;
      if (flow.dist[j] < best) { best = flow.dist[j]; bi = j; }
    }
    if (bi < 0) break;
    const p: [number, number] = [((bi % flow.cols) + 0.5) * FLOW_CELL, (((bi / flow.cols) | 0) + 0.5) * FLOW_CELL];
    if (way && !clearLine(field, x, y, p[0], p[1])) break;
    way = p;
    at = bi;
    if (flow.dist[bi] === 0) break;
  }
  return way;
}

/**
 * One step of at most `step` metres from (x, y) towards (tx, ty) around whatever is in the way.
 * Never ends on ground where nobody may stand; slides along a wall when the step is blocked.
 */
export function walkStep(field: Field, x: number, y: number, tx: number, ty: number, step: number): [number, number] {
  const way = wayToward(field, x, y, tx, ty) ?? [tx, ty];
  const dx = way[0] - x, dy = way[1] - y, len = Math.hypot(dx, dy);
  if (len < 1e-3) return [x, y];
  const m = Math.min(step, len);
  const here = walkable(field, x, y);
  for (const [mx, my] of [[(dx / len) * m, (dy / len) * m], [Math.sign(dx) * Math.min(m, Math.abs(dx)), 0], [0, Math.sign(dy) * Math.min(m, Math.abs(dy))]]) {
    if (!mx && !my) continue;
    // Someone caught on blocked ground (dropped there by a jump in time) may walk off it.
    if (walkable(field, x + mx, y + my) || !here) return [x + mx, y + my];
  }
  return [x, y];
}

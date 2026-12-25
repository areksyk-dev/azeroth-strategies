import type { ContentDef, Id, RoadDef, Vec2, WorldDef } from "../data/types";
import { polylineLength } from "./roads";

/** A road stretch between two neighbouring places (cities) on a road. */
export interface CityEdge {
  to: Id;
  road: Id;
  kind: Id;
  /** Nominal travel days along the stretch. */
  cost: number;
  /** The stretch as drawn, from this city to `to`. */
  points: Vec2[];
}

/** How close (map units) a settlement must lie to a road line to count as standing on it. */
export const ON_ROAD = 20;

function project(p: Vec2, pts: Vec2[]): { d: number; along: number } {
  let best = { d: Infinity, along: 0 }, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
    const t = len2 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2)) : 0;
    const d = Math.hypot(p[0] - (ax + dx * t), p[1] - (ay + dy * t));
    if (d < best.d) best = { d, along: acc + len * t };
    acc += len;
  }
  return best;
}

function slice(pts: Vec2[], s0: number, s1: number): Vec2[] {
  const out: Vec2[] = [];
  let acc = 0;
  const at = (i: number, s: number): Vec2 => {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t = len ? (s - acc) / len : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  let started = false;
  for (let i = 1; i < pts.length; i++) {
    const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (!started && s0 <= acc + len) {
      out.push(at(i, s0));
      started = true;
    }
    if (started) {
      if (s1 <= acc + len) {
        out.push(at(i, s1));
        return out;
      }
      out.push(pts[i]);
    }
    acc += len;
  }
  return out.length ? out : [pts[0], pts[pts.length - 1]];
}

/**
 * Movement graph between places (the Stellaris "systems"): every settlement is a node. Roads link the
 * settlements that stand on them, each to the next one along the line. Used for scouting, building and expansion.
 */
export class CityGraph {
  readonly adj = new Map<Id, CityEdge[]>();

  constructor(world: WorldDef, content: ContentDef) {
    const speed = (r: RoadDef) => content.roadKinds.find((k) => k.id === r.kind)?.speed ?? 5;
    // Settlements are the nodes. Road ends are helper nodes (junctions, bridges): they join roads that meet
    // without a settlement at the crossing, and are folded away afterwards.
    const nodes: { id: Id; pos: Vec2 }[] = world.settlements.map((s) => ({ id: s.id, pos: s.pos }));
    const occupied = new Set(nodes.map(({ pos }) => pos.join(",")));
    const helpers = new Set<Id>();
    for (const r of world.roads) {
      if (r.points.length < 2) continue;
      for (const [k, p] of [[0, r.points[0]], [1, r.points[r.points.length - 1]]] as [number, Vec2][]) {
        // Folding a helper at a town would let traffic skip the named junction.
        if (occupied.has(p.join(","))) continue;
        const id = `~${r.id}:${k}`;
        helpers.add(id);
        nodes.push({ id, pos: p });
      }
    }
    for (const n of nodes) this.adj.set(n.id, []);
    for (const road of [...world.roads].sort((a, b) => a.id.localeCompare(b.id))) {
      if (road.points.length < 2) continue;
      // Most places lie nowhere near this road: skip them before measuring.
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of road.points) (x0 = Math.min(x0, x), y0 = Math.min(y0, y), x1 = Math.max(x1, x), y1 = Math.max(y1, y));
      const on = nodes
        .filter(({ pos: [x, y] }) => x >= x0 - ON_ROAD && x <= x1 + ON_ROAD && y >= y0 - ON_ROAD && y <= y1 + ON_ROAD)
        .map((n) => ({ n, ...project(n.pos, road.points) }))
        .filter((x) => x.d <= (helpers.has(x.n.id) ? 6 : ON_ROAD))
        .sort((a, b) => a.along - b.along || a.d - b.d);
      for (let i = 1; i < on.length; i++) {
        const a = on[i - 1], b = on[i];
        if (a.n.id === b.n.id) continue;
        const pts = slice(road.points, a.along, b.along);
        const cost = polylineLength(pts) / speed(road);
        this.link(a.n.id, { to: b.n.id, road: road.id, kind: road.kind, cost, points: pts });
        this.link(b.n.id, { to: a.n.id, road: road.id, kind: road.kind, cost, points: [...pts].reverse() });
      }
    }
    // Fold the helper nodes away: their neighbours become neighbours of each other.
    for (const h of [...helpers].sort()) {
      const around = this.adj.get(h) ?? [];
      for (const ea of around)
        for (const eb of around) {
          if (ea.to === eb.to) continue;
          const back = this.adj.get(ea.to)!.find((x) => x.to === h)!;
          this.link(ea.to, { to: eb.to, road: back.road, kind: back.kind, cost: back.cost + eb.cost, points: [...back.points, ...eb.points] });
        }
      for (const e of around) this.adj.set(e.to, this.adj.get(e.to)!.filter((x) => x.to !== h));
      this.adj.delete(h);
    }
    for (const list of this.adj.values()) {
      for (const e of list) e.cost = Math.max(1, e.cost);
      list.sort((x, y) => x.to.localeCompare(y.to));
    }
  }

  private link(from: Id, e: CityEdge) {
    const list = this.adj.get(from)!;
    const i = list.findIndex((x) => x.to === e.to);
    if (i < 0) list.push(e);
    else if (e.cost < list[i].cost) list[i] = e;
  }

  neighbours(id: Id): CityEdge[] {
    return this.adj.get(id) ?? [];
  }

  /** Fastest route (Dijkstra on travel days): city ids from start to goal, never along a road that is `shut`. `jumps` adds ways that are not roads (portals). */
  path(start: Id, goal: Id, shut?: (from: Id, to: Id) => boolean, jumps?: (from: Id) => { to: Id; cost: number }[]): { cities: Id[]; days: number } | null {
    if (!this.adj.has(start) || !this.adj.has(goal)) return null;
    const dist = new Map<Id, number>([[start, 0]]);
    const prev = new Map<Id, Id>();
    const open = new Set<Id>([start]);
    while (open.size) {
      let cur: Id | null = null;
      for (const id of open) if (cur === null || dist.get(id)! < dist.get(cur)! || (dist.get(id) === dist.get(cur) && id < cur)) cur = id;
      open.delete(cur!);
      if (cur === goal) break;
      const ways = jumps?.(cur!);
      for (const e of ways?.length ? [...this.neighbours(cur!), ...ways] : this.neighbours(cur!)) {
        if (shut?.(cur!, e.to)) continue;
        const nd = dist.get(cur!)! + e.cost;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, cur!);
          open.add(e.to);
        }
      }
    }
    if (!dist.has(goal)) return null;
    const out = [goal];
    while (out[0] !== start) out.unshift(prev.get(out[0])!);
    return { cities: out, days: dist.get(goal)! };
  }

  /** Connected components (as lists of city ids). */
  components(): Id[][] {
    const seen = new Set<Id>(), out: Id[][] = [];
    for (const id of [...this.adj.keys()].sort()) {
      if (seen.has(id)) continue;
      const comp: Id[] = [], stack = [id];
      seen.add(id);
      while (stack.length) {
        const c = stack.pop()!;
        comp.push(c);
        for (const e of this.neighbours(c)) if (!seen.has(e.to)) (seen.add(e.to), stack.push(e.to));
      }
      out.push(comp);
    }
    return out;
  }
}

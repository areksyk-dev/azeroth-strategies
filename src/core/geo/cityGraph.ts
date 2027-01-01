import type { ContentDef, Id, RegionDef, RoadDef, SettlementDef, Vec2, WorldDef } from "../data/types";
import { polylineLength, RegionLocator } from "./roads";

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
/** Step used to follow a road through the subregions, and how much of a corner it may clip without stopping there. */
const SAMPLE = 2, CLIP = 8;

const built = new WeakMap<RoadDef[], { key: string; adj: Map<Id, CityEdge[]> }>();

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
  readonly adj: Map<Id, CityEdge[]>;

  constructor(world: WorldDef, content: ContentDef) {
    // Following every road through the subregions takes a moment: done once for the same map and road kinds.
    const key = `${world.settlements.length}:${world.roads.length}:${content.roadKinds.map((k) => `${k.id}=${k.speed}`).join()}`;
    const have = built.get(world.roads);
    if (have?.key === key) {
      this.adj = have.adj;
      return;
    }
    this.adj = new Map();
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
    this.stopOnTheWay(world, speed);
    for (const list of this.adj.values()) {
      for (const e of list) e.cost = Math.max(1, e.cost);
      list.sort((x, y) => x.to.localeCompare(y.to));
    }
    built.set(world.roads, { key, adj: this.adj });
  }

  /**
   * Two places are neighbours only when the road between them stays on their own ground (Arek 2027-01-01).
   * Where it crosses another place's subregion (a fork there, or a road passing by), the way leads through
   * that place. Applies to subregions with one place; sea lanes are left as they are.
   */
  private stopOnTheWay(world: WorldDef, speed: (r: RoadDef) => number) {
    const places = new Map<Id, SettlementDef[]>();
    for (const s of world.settlements) (places.get(s.region) ?? places.set(s.region, []).get(s.region)!).push(s);
    const regionOf = new Map(world.settlements.map((s) => [s.id, s.region]));
    const roads = new Map(world.roads.map((r) => [r.id, r]));
    const locator = new RegionLocator(world);
    // Each pair once, with the way back: past a fork the two directions may be of different kinds.
    const found: [Id, CityEdge, CityEdge][] = [];
    for (const [from, list] of this.adj) for (const e of list) if (from < e.to) found.push([from, e, this.adj.get(e.to)!.find((x) => x.to === from)!]);
    for (const list of this.adj.values()) list.length = 0;
    // Sea lanes last, and they stay as charted even where a road chain now joins the same two places.
    const position = new Map(world.settlements.map((s) => [s.id, s.pos]));
    /** Lays the stretch from one place to another, stopping at every place whose ground it crosses. */
    const lay = (from: Id, e: CityEdge, depth: number): void => {
      const road = roads.get(e.road)!;
      // The stretch in short steps, and the runs of it that lie in a third subregion.
      const pts: Vec2[] = [e.points[0]];
      for (let i = 1; i < e.points.length; i++) {
        const [a, b] = [e.points[i - 1], e.points[i]];
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE);
        for (let k = 1; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
      const runs: { region: Id; from: number; to: number }[] = [];
      let inside: RegionDef | undefined;
      pts.forEach((p, i) => {
        inside = locator.at(p, inside);
        const region = inside?.id;
        const last = runs[runs.length - 1];
        if (last && last.region === region && last.to === i - 1) last.to = i;
        else if (region) runs.push({ region, from: i, to: i });
      });
      const stops: { id: Id; at: number; pos: Vec2 }[] = [];
      for (const run of runs) {
        const town = places.get(run.region);
        if (town?.length !== 1 || run.region === regionOf.get(from) || run.region === regionOf.get(e.to)) continue;
        if (polylineLength(pts.slice(run.from, run.to + 1)) < CLIP || stops.some((s) => s.id === town[0].id)) continue;
        const gap = (i: number) => Math.hypot(pts[i][0] - town[0].pos[0], pts[i][1] - town[0].pos[1]);
        let at = run.from;
        for (let i = run.from + 1; i <= run.to; i++) if (gap(i) < gap(at)) at = i;
        stops.push({ id: town[0].id, at, pos: town[0].pos });
      }
      if (!stops.length || depth > 2) {
        this.link(from, e);
        this.link(e.to, { ...e, to: from, points: [...e.points].reverse() });
        return;
      }
      const chain = [{ id: from, at: 0, pos: position.get(from) }, ...stops, { id: e.to, at: pts.length - 1, pos: position.get(e.to) }];
      for (let i = 1; i < chain.length; i++) {
        const a = chain[i - 1], b = chain[i];
        // Between two stops the way runs from town to road, along it, and into the next town.
        const points = [...(i > 1 ? [a.pos!] : []), ...pts.slice(a.at, b.at + 1), ...(i < chain.length - 1 ? [b.pos!] : [])];
        lay(a.id, { to: b.id, road: e.road, kind: e.kind, cost: polylineLength(points) / speed(road), points }, depth + 1);
      }
    };
    // Sea lanes are left as charted, and stay so even where a road chain now joins the same two places.
    const lanes: typeof found = [];
    for (const pair of found) {
      const [from, e, back] = pair;
      if (e.kind === "sea" || back.kind === "sea" || roads.get(e.road)!.kind === "sea") lanes.push(pair);
      else lay(from, e, 0);
    }
    for (const [from, e, back] of lanes) {
      this.link(from, e, true);
      this.link(e.to, back, true);
    }
  }

  private link(from: Id, e: CityEdge, replace = false) {
    const list = this.adj.get(from)!;
    const i = list.findIndex((x) => x.to === e.to);
    if (i < 0) list.push(e);
    else if (e.cost < list[i].cost || (replace && list[i].kind !== e.kind)) list[i] = e;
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

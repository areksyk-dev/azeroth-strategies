import type { ContentDef, Id, WorldDef } from "../data/types";
import { roadDays } from "./roads";

export interface Edge {
  to: Id;
  /** Road kind id. */
  kind: Id;
  road: Id;
  /** Travel time in days. */
  cost: number;
}

/**
 * Movement graph built from world.roads (roads are the connections). Used by the
 * simulation and the UI alike. Between two regions the fastest road counts.
 */
export class MoveGraph {
  readonly adj = new Map<Id, Edge[]>();

  constructor(world: WorldDef, content: ContentDef) {
    const terrain = new Map(content.terrains.map((t) => [t.id, t]));
    const regionTerrain = new Map(world.regions.map((r) => [r.id, terrain.get(r.terrain)]));
    for (const r of world.regions) this.adj.set(r.id, []);
    const roads = [...world.roads].sort((x, y) => x.id.localeCompare(y.id));
    for (const road of roads) {
      const ta = regionTerrain.get(road.a), tb = regionTerrain.get(road.b);
      if (!this.adj.has(road.a) || !this.adj.has(road.b) || road.a === road.b) continue;
      if (ta?.impassable || tb?.impassable) continue;
      const cost = roadDays(world, content, road, (id) => regionTerrain.get(id)?.moveCost ?? 1);
      this.link(road.a, { to: road.b, kind: road.kind, road: road.id, cost });
      this.link(road.b, { to: road.a, kind: road.kind, road: road.id, cost });
    }
    for (const list of this.adj.values()) list.sort((x, y) => x.to.localeCompare(y.to));
  }

  private link(from: Id, e: Edge) {
    const list = this.adj.get(from)!;
    const i = list.findIndex((x) => x.to === e.to);
    if (i < 0) list.push(e);
    else if (e.cost < list[i].cost) list[i] = e;
  }

  neighbours(id: Id): Edge[] {
    return this.adj.get(id) ?? [];
  }

  /** Hop distance from any of the sources (BFS). Unreachable regions are absent. */
  hops(sources: Iterable<Id>): Map<Id, number> {
    const dist = new Map<Id, number>();
    const queue: Id[] = [];
    for (const s of sources) {
      dist.set(s, 0);
      queue.push(s);
    }
    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i];
      for (const e of this.neighbours(cur)) {
        if (!dist.has(e.to)) {
          dist.set(e.to, dist.get(cur)! + 1);
          queue.push(e.to);
        }
      }
    }
    return dist;
  }

  /** Fastest route (Dijkstra on travel days). Returns region ids from start to goal, or null. */
  path(start: Id, goal: Id): { regions: Id[]; days: number } | null {
    const dist = new Map<Id, number>([[start, 0]]);
    const prev = new Map<Id, Id>();
    const open = new Set<Id>([start]);
    while (open.size) {
      let cur: Id | null = null;
      for (const id of open) if (cur === null || dist.get(id)! < dist.get(cur)! || (dist.get(id) === dist.get(cur) && id < cur)) cur = id;
      open.delete(cur!);
      if (cur === goal) break;
      for (const e of this.neighbours(cur!)) {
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
    return { regions: out, days: dist.get(goal)! };
  }
}

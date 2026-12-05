import type { ContentDef, Id, LinkKind, WorldDef } from "../data/types";

export interface Edge {
  to: Id;
  kind: LinkKind;
  cost: number;
}

/** Movement graph built from world.links. Used by the simulation and by the UI (same data). */
export class MoveGraph {
  readonly adj = new Map<Id, Edge[]>();

  constructor(world: WorldDef, content: ContentDef) {
    const terrainCost = new Map(content.terrains.map((t) => [t.id, t]));
    const linkCost = new Map(content.linkKinds.map((k) => [k.id, k.moveCost]));
    const regionById = new Map(world.regions.map((r) => [r.id, r]));
    for (const r of world.regions) this.adj.set(r.id, []);
    // Links are sorted so iteration order (and so the simulation) never depends on file order quirks.
    const links = [...world.links].sort((x, y) => (x.a + x.b).localeCompare(y.a + y.b));
    for (const l of links) {
      const ra = regionById.get(l.a), rb = regionById.get(l.b);
      if (!ra || !rb) continue;
      const ta = terrainCost.get(ra.terrain), tb = terrainCost.get(rb.terrain);
      if (ta?.impassable || tb?.impassable) continue;
      const base = linkCost.get(l.kind) ?? 1;
      const cost = base * (((ta?.moveCost ?? 1) + (tb?.moveCost ?? 1)) / 2);
      this.adj.get(l.a)!.push({ to: l.b, kind: l.kind, cost });
      this.adj.get(l.b)!.push({ to: l.a, kind: l.kind, cost });
    }
    for (const list of this.adj.values()) list.sort((x, y) => x.to.localeCompare(y.to));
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

  /** Cheapest path (Dijkstra). Returns region ids from start to goal, or null. */
  path(start: Id, goal: Id): Id[] | null {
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
    return out;
  }
}

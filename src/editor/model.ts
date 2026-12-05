/**
 * Editing operations on a WorldDef. Pure functions: each returns a new world,
 * so undo/redo is a stack of snapshots. Shared vertices keep borders shared.
 */
import type { ContentDef, Id, LinkDef, LinkKind, RegionDef, Vec2, WorldDef } from "../core/data/types";
import { WORLD_SCHEMA_VERSION } from "../core/data/types";
import { edgeKey, edgeOwners, pointInRegion, polylineCrossesRing, regionRings } from "../core/geo/geometry";

export function emptyWorld(size: Vec2 = [1600, 1000]): WorldDef {
  return {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: "my-world",
    name: "Nowy świat",
    dataVersion: 1,
    size,
    vertices: {},
    areas: [{ id: "a_main", name: "Obszar 1" }],
    regions: [],
    roads: [],
    settlements: [],
    links: [],
  };
}

const clone = (w: WorldDef): WorldDef => structuredClone(w);

export function uniqueId(prefix: string, taken: Iterable<string>): string {
  const set = new Set(taken);
  let n = set.size + 1;
  while (set.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function slugId(prefix: string, name: string, taken: Iterable<string>): string {
  const base =
    prefix +
    name
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
  const set = new Set(taken);
  if (base !== prefix && !set.has(base)) return base;
  return uniqueId(base === prefix ? prefix : `${base}_`, set);
}

export function addVertex(world: WorldDef, p: Vec2): { world: WorldDef; id: Id } {
  const w = clone(world);
  const id = uniqueId("v", Object.keys(w.vertices));
  w.vertices[id] = [round(p[0]), round(p[1])];
  return { world: w, id };
}

const round = (n: number) => Math.round(n * 10) / 10;

export function moveVertex(world: WorldDef, id: Id, p: Vec2): WorldDef {
  const w = clone(world);
  if (w.vertices[id]) w.vertices[id] = [round(p[0]), round(p[1])];
  return w;
}

/** Replaces vertex `from` by `into` everywhere (drag-and-drop snap). Removes resulting duplicates. */
export function mergeVertices(world: WorldDef, from: Id, into: Id): WorldDef {
  if (from === into) return world;
  const w = clone(world);
  for (const r of w.regions) {
    r.parts = r.parts
      .map((ring) => dedupeRing(ring.map((v) => (v === from ? into : v))))
      .filter((ring) => ring.length >= 3);
  }
  delete w.vertices[from];
  return w;
}

function dedupeRing(ring: Id[]): Id[] {
  const out: Id[] = [];
  for (const v of ring) if (out[out.length - 1] !== v) out.push(v);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}

export function deleteVertex(world: WorldDef, id: Id): WorldDef {
  const w = clone(world);
  for (const r of w.regions) r.parts = r.parts.map((ring) => ring.filter((v) => v !== id)).filter((ring) => ring.length >= 3);
  w.regions = w.regions.filter((r) => r.parts.length > 0);
  delete w.vertices[id];
  return w;
}

/** Inserts a new vertex in edge a–b of every ring using that edge. */
export function splitEdge(world: WorldDef, a: Id, b: Id, p: Vec2): { world: WorldDef; id: Id } {
  const { world: w, id } = addVertex(world, p);
  for (const r of w.regions) {
    r.parts = r.parts.map((ring) => {
      const out: Id[] = [];
      for (let i = 0; i < ring.length; i++) {
        const cur = ring[i], next = ring[(i + 1) % ring.length];
        out.push(cur);
        if ((cur === a && next === b) || (cur === b && next === a)) out.push(id);
      }
      return out;
    });
  }
  return { world: w, id };
}

/**
 * Shortest way along an existing border from vertex a to vertex b (both on one ring),
 * excluding a and b. Lets the user click two points of a neighbour's border and
 * get every vertex in between, so the new region shares that border exactly.
 */
export function traceAlongBorder(world: WorldDef, a: Id, b: Id): Id[] | null {
  let best: Id[] | null = null;
  for (const r of world.regions) {
    for (const ring of r.parts) {
      const i = ring.indexOf(a), j = ring.indexOf(b);
      if (i < 0 || j < 0) continue;
      const n = ring.length;
      const fwd: Id[] = [], back: Id[] = [];
      for (let k = (i + 1) % n; k !== j; k = (k + 1) % n) fwd.push(ring[k]);
      for (let k = (i - 1 + n) % n; k !== j; k = (k - 1 + n) % n) back.push(ring[k]);
      const len = (path: Id[]) => {
        const pts = [a, ...path, b].map((v) => world.vertices[v]);
        let s = 0;
        for (let k = 1; k < pts.length; k++) s += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
        return s;
      };
      const pick = len(fwd) <= len(back) ? fwd : back;
      if (!best || len(pick) < len(best)) best = pick;
    }
  }
  return best;
}

export function addRegion(world: WorldDef, ring: Id[], props: Partial<RegionDef> = {}): { world: WorldDef; id: Id } {
  const w = clone(world);
  const name = props.name ?? `Region ${w.regions.length + 1}`;
  const id = props.id ?? slugId("r_", name, w.regions.map((r) => r.id));
  w.regions.push({ id, name, terrain: props.terrain ?? "plains", area: props.area ?? w.areas[0]?.id, parts: [dedupeRing(ring)] });
  return { world: w, id };
}

export function updateRegion(world: WorldDef, id: Id, patch: Partial<RegionDef>): WorldDef {
  const w = clone(world);
  const r = w.regions.find((x) => x.id === id);
  if (!r) return world;
  const newId = patch.id && patch.id !== id ? patch.id : null;
  Object.assign(r, patch);
  if (newId) {
    for (const s of w.settlements) if (s.region === id) s.region = newId;
    for (const l of w.links) {
      if (l.a === id) l.a = newId;
      if (l.b === id) l.b = newId;
    }
  }
  return w;
}

export function deleteRegion(world: WorldDef, id: Id): WorldDef {
  const w = clone(world);
  w.regions = w.regions.filter((r) => r.id !== id);
  w.links = w.links.filter((l) => l.a !== id && l.b !== id);
  w.settlements = w.settlements.filter((s) => s.region !== id);
  return pruneVertices(w);
}

export function pruneVertices(w: WorldDef): WorldDef {
  const used = new Set(w.regions.flatMap((r) => r.parts.flat()));
  for (const id of Object.keys(w.vertices)) if (!used.has(id)) delete w.vertices[id];
  return w;
}

export function regionAt(world: WorldDef, p: Vec2): RegionDef | undefined {
  // Last drawn wins, matching the draw order on screen.
  for (let i = world.regions.length - 1; i >= 0; i--) if (pointInRegion(world, world.regions[i], p)) return world.regions[i];
  return undefined;
}

export function toggleLink(world: WorldDef, a: Id, b: Id, kind: LinkKind = "land"): WorldDef {
  if (a === b) return world;
  const w = clone(world);
  const i = w.links.findIndex((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  if (i >= 0) w.links.splice(i, 1);
  else w.links.push({ a, b, kind });
  return w;
}

/**
 * Rebuilds movement links from shared borders. Keeps the kind of links that
 * already exist, keeps manual links between non-touching regions (sea lanes,
 * portals), skips impassable terrain, and upgrades to "road" where a road crosses the border.
 */
export function autoLinks(world: WorldDef, content?: ContentDef): WorldDef {
  const w = clone(world);
  const impassable = new Set(content?.terrains.filter((t) => t.impassable).map((t) => t.id) ?? ["sea", "lake", "peaks"]);
  const byId = new Map(w.regions.map((r) => [r.id, r]));
  const old = new Map(w.links.map((l) => [edgeKey(l.a, l.b), l]));
  const pairs = new Set<string>();
  for (const owners of edgeOwners(w).values())
    for (let i = 0; i < owners.length; i++) for (let j = i + 1; j < owners.length; j++) pairs.add(edgeKey(owners[i], owners[j]));
  const links: LinkDef[] = [];
  for (const key of [...pairs].sort()) {
    const [a, b] = key.split("|");
    const ra = byId.get(a)!, rb = byId.get(b)!;
    if (impassable.has(ra.terrain) || impassable.has(rb.terrain)) continue;
    const prev = old.get(key);
    let kind: LinkKind = prev?.kind ?? "land";
    if (!prev) {
      const crossing = w.roads.find((road) => {
        const ia = road.points.some((p) => pointInRegion(w, ra, p)), ib = road.points.some((p) => pointInRegion(w, rb, p));
        return ia && ib && regionRings(w, ra).some((ring) => polylineCrossesRing(road.points, ring));
      });
      if (crossing) kind = crossing.kind === "pass" ? "pass" : crossing.kind === "bridge" ? "bridge" : crossing.kind === "tunnel" ? "tunnel" : "road";
    }
    links.push({ a, b, kind });
  }
  for (const l of w.links) if (!pairs.has(edgeKey(l.a, l.b)) && byId.has(l.a) && byId.has(l.b)) links.push(l);
  w.links = links;
  return w;
}

/** Re-assigns each settlement to the region that contains it. */
export function reassignSettlements(world: WorldDef): WorldDef {
  const w = clone(world);
  for (const s of w.settlements) {
    const r = regionAt(w, s.pos);
    if (r) s.region = r.id;
  }
  return w;
}

export function nearestVertex(world: WorldDef, p: Vec2, maxDist: number, exclude?: Id): Id | null {
  let best: Id | null = null, bd = maxDist;
  for (const [id, v] of Object.entries(world.vertices)) {
    if (id === exclude) continue;
    const d = Math.hypot(v[0] - p[0], v[1] - p[1]);
    if (d < bd) {
      bd = d;
      best = id;
    }
  }
  return best;
}

export function nearestEdge(world: WorldDef, p: Vec2, maxDist: number): { a: Id; b: Id; point: Vec2 } | null {
  let best: { a: Id; b: Id; point: Vec2 } | null = null, bd = maxDist;
  const seen = new Set<string>();
  for (const r of world.regions)
    for (const ring of r.parts)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const k = edgeKey(a, b);
        if (seen.has(k)) continue;
        seen.add(k);
        const pa = world.vertices[a], pb = world.vertices[b];
        if (!pa || !pb) continue;
        const dx = pb[0] - pa[0], dy = pb[1] - pa[1];
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0.05, Math.min(0.95, ((p[0] - pa[0]) * dx + (p[1] - pa[1]) * dy) / l2));
        const q: Vec2 = [pa[0] + t * dx, pa[1] + t * dy];
        const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d < bd) {
          bd = d;
          best = { a, b, point: q };
        }
      }
  return best;
}

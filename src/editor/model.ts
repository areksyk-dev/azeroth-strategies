/**
 * Editing operations on a WorldDef. Pure functions: each returns a new world,
 * so undo/redo is a stack of snapshots. Shared vertices keep borders shared.
 */
import type { ContentDef, Id, RegionDef, Vec2, WorldDef } from "../core/data/types";
import { WORLD_SCHEMA_VERSION } from "../core/data/types";
import { edgeKey, pointInRegion } from "../core/geo/geometry";
import { addRoads, addWildRoads, RegionLocator, splitIntoRoads } from "../core/geo/roads";

export function emptyWorld(size: Vec2 = [1600, 1000]): WorldDef {
  return {
    schemaVersion: WORLD_SCHEMA_VERSION,
    id: "my-world",
    name: "Nowy świat",
    dataVersion: 1,
    size,
    vertices: {},
    continents: [{ id: "c_1", name: "Continent 1" }],
    areas: [{ id: "a_main", name: "Region 1", continent: "c_1" }],
    regions: [],
    roads: [],
    settlements: [],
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
    for (const l of w.roads) {
      if (l.a === id) l.a = newId;
      if (l.b === id) l.b = newId;
    }
  }
  return w;
}

export function deleteRegion(world: WorldDef, id: Id): WorldDef {
  const w = clone(world);
  w.regions = w.regions.filter((r) => r.id !== id);
  w.roads = w.roads.filter((l) => l.a !== id && l.b !== id);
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

/** Kinds that jump straight from the first to the last region of the line (they cross sea or nothing at all). */
export const DIRECT_ROAD_KINDS = new Set(["sea", "portal"]);

/**
 * Adds a drawn road. A land road is cut at region borders into region-to-region
 * roads; a sea route or portal joins only the regions at its two ends.
 * Returns the new road ids.
 */
export function addRoadLine(world: WorldDef, line: Vec2[], kind: Id): { world: WorldDef; ids: Id[] } {
  const w = clone(world);
  const locator = new RegionLocator(w);
  if (DIRECT_ROAD_KINDS.has(kind)) {
    const a = locator.at(line[0]), b = locator.at(line[line.length - 1]);
    if (!a || !b || a.id === b.id) return { world: w, ids: [] };
    return { world: w, ids: addRoads(w, [{ a: a.id, b: b.id, kind, points: line }]) };
  }
  const ids = addRoads(w, splitIntoRoads(w, line, kind, locator));
  return { world: w, ids };
}

/** Adds cross-country ("wild") roads between neighbours that have no road yet. */
export function addMissingWildRoads(world: WorldDef, content?: ContentDef): { world: WorldDef; ids: Id[] } {
  const w = clone(world);
  const impassable = new Set(content?.terrains.filter((t) => t.impassable).map((t) => t.id) ?? ["sea", "lake", "peaks"]);
  return { world: w, ids: addWildRoads(w, impassable) };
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

/**
 * Adds an imported piece of map (one region with its subregions, e.g. from a
 * picture) to an existing world, shifted by `offset`, on the given continent.
 * Every id is renamed where it would clash, so nothing in `base` changes.
 * The world grows to fit. The new piece shares no border vertices with the
 * old map: connect them with roads.
 */
export function mergeWorld(base: WorldDef, piece: WorldDef, offset: Vec2, continentId: Id): WorldDef {
  const w = clone(base);
  const taken = {
    v: new Set(Object.keys(w.vertices)),
    r: new Set(w.regions.map((r) => r.id)),
    a: new Set(w.areas.map((a) => a.id)),
    s: new Set(w.settlements.map((s) => s.id)),
    road: new Set(w.roads.map((r) => r.id)),
  };
  const fresh = (set: Set<string>, id: string) => {
    let out = id, n = 2;
    while (set.has(out)) out = `${id}_${n++}`;
    set.add(out);
    return out;
  };
  const shift = (p: Vec2): Vec2 => [Math.round((p[0] + offset[0]) * 10) / 10, Math.round((p[1] + offset[1]) * 10) / 10];
  const vMap = new Map<Id, Id>(), rMap = new Map<Id, Id>(), aMap = new Map<Id, Id>();
  let vn = Object.keys(w.vertices).length;
  for (const [id, p] of Object.entries(piece.vertices)) {
    let nid = id;
    if (taken.v.has(nid)) {
      do nid = `v${++vn}`;
      while (taken.v.has(nid));
    }
    taken.v.add(nid);
    vMap.set(id, nid);
    w.vertices[nid] = shift(p);
  }
  for (const a of piece.areas) {
    const nid = fresh(taken.a, a.id);
    aMap.set(a.id, nid);
    w.areas.push({ ...a, id: nid, continent: continentId });
  }
  for (const r of piece.regions) {
    const nid = fresh(taken.r, r.id);
    rMap.set(r.id, nid);
    w.regions.push({ ...r, id: nid, area: r.area ? aMap.get(r.area) : undefined, parts: r.parts.map((ring) => ring.map((v) => vMap.get(v)!)), label: r.label && shift(r.label) });
  }
  for (const s of piece.settlements) w.settlements.push({ ...s, id: fresh(taken.s, s.id), region: rMap.get(s.region)!, pos: shift(s.pos) });
  for (const r of piece.roads) w.roads.push({ ...r, id: fresh(taken.road, r.id), a: rMap.get(r.a)!, b: rMap.get(r.b)!, points: r.points.map(shift) });
  w.size = [Math.max(w.size[0], offset[0] + piece.size[0]), Math.max(w.size[1], offset[1] + piece.size[1])];
  return w;
}

import type { ContentDef, Id, RegionDef, RoadDef, Vec2, WorldDef } from "../data/types";
import { bbox, edgeKey, edgeOwners, pointInRing, regionLabelPoint, regionRings } from "./geometry";

/** Fast region lookup by point (map squares, then bounding boxes). */
export class RegionLocator {
  private squares = new Map<number, { r: RegionDef; rings: Vec2[][]; box: [number, number, number, number] }[]>();
  private rings = new Map<RegionDef, Vec2[][]>();
  constructor(world: WorldDef) {
    for (const r of world.regions) {
      const rings = regionRings(world, r), box = bbox(rings.flat());
      this.rings.set(r, rings);
      for (let x = Math.floor(box[0] / SQUARE); x <= Math.floor(box[2] / SQUARE); x++)
        for (let y = Math.floor(box[1] / SQUARE); y <= Math.floor(box[3] / SQUARE); y++) {
          const key = x * 65536 + y;
          (this.squares.get(key) ?? this.squares.set(key, []).get(key)!).push({ r, rings, box });
        }
    }
  }
  /** `last` is tried first: neighbouring points mostly share a subregion. */
  at(p: Vec2, last?: RegionDef): RegionDef | undefined {
    if (last && this.rings.get(last)?.some((ring) => pointInRing(p, ring))) return last;
    const items = this.squares.get(Math.floor(p[0] / SQUARE) * 65536 + Math.floor(p[1] / SQUARE)) ?? [];
    for (let i = items.length - 1; i >= 0; i--) {
      const { r, rings, box } = items[i];
      if (p[0] < box[0] || p[0] > box[2] || p[1] < box[1] || p[1] > box[3]) continue;
      if (rings.some((ring) => pointInRing(p, ring))) return r;
    }
    return undefined;
  }
}

const SQUARE = 128;

export function polylineLength(pts: Vec2[]): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return s;
}

/** Where roads of a region start and end: its capital, else its first settlement, else the label point. */
export function regionHub(world: WorldDef, regionId: Id): Vec2 {
  const settl = world.settlements.filter((s) => s.region === regionId);
  const s = settl.find((x) => x.kind === "capital") ?? settl[0];
  if (s) return s.pos;
  const r = world.regions.find((x) => x.id === regionId);
  return r ? regionLabelPoint(world, r) : [0, 0];
}

/** Travel time in days along a road, from its length, kind speed and (off-road) terrain. */
export function roadDays(world: WorldDef, content: ContentDef, road: RoadDef, terrainOf?: (id: Id) => number): number {
  const kind = content.roadKinds.find((k) => k.id === road.kind);
  const speed = kind?.speed ?? 5;
  let mult = 1;
  if (kind?.terrainAffected) {
    const cost = terrainOf ?? ((id: Id) => content.terrains.find((t) => t.id === world.regions.find((r) => r.id === id)?.terrain)?.moveCost ?? 1);
    mult = (cost(road.a) + cost(road.b)) / 2;
  }
  return Math.max(1, Math.round((polylineLength(road.points) / speed) * mult));
}

function simplify(pts: Vec2[], eps: number): Vec2[] {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = pts[s], [bx, by] = pts[e];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    let md = -1, mi = -1;
    for (let i = s + 1; i < e; i++) {
      const t = Math.max(0, Math.min(1, ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / l2));
      const d = Math.hypot(pts[i][0] - ax - t * dx, pts[i][1] - ay - t * dy);
      if (d > md) (md = d), (mi = i);
    }
    if (md > eps) {
      keep[mi] = 1;
      stack.push([s, mi], [mi, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * Cuts a drawn line into region-to-region roads. The line is sampled, each
 * sample gets its region, and a road is made for every border the line crosses.
 * Each region on the way gets an anchor (a settlement the line passes near, or
 * the middle of its stretch), so consecutive roads join into one continuous line.
 */
export function splitIntoRoads(world: WorldDef, line: Vec2[], kind: Id, locator = new RegionLocator(world)): Omit<RoadDef, "id">[] {
  if (line.length < 2) return [];
  const samples: Vec2[] = [];
  const step = 2;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) samples.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  samples.push(line[line.length - 1]);
  const reg = samples.map((p) => locator.at(p)?.id ?? null);
  // Points outside any region belong to the previous stretch.
  for (let i = 0; i < reg.length; i++) if (reg[i] === null) reg[i] = i > 0 ? reg[i - 1] : null;
  for (let i = reg.length - 2; i >= 0; i--) if (reg[i] === null) reg[i] = reg[i + 1];
  if (reg[0] === null) return [];

  type Run = { region: Id; from: number; to: number };
  let runs: Run[] = [];
  for (let i = 0; i < reg.length; i++) {
    const last = runs[runs.length - 1];
    if (last && last.region === reg[i]) last.to = i;
    else runs.push({ region: reg[i]!, from: i, to: i });
  }
  // A line that only clips a corner of a region (a few samples) does not stop there.
  runs = runs.filter((r, i) => i === 0 || i === runs.length - 1 || r.to - r.from >= 3);
  const merged: Run[] = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && last.region === r.region) last.to = r.to;
    else merged.push({ ...r });
  }
  if (merged.length < 2) return [];

  const anchors = merged.map((r, i) => {
    if (i === 0) return 0;
    if (i === merged.length - 1) return samples.length - 1;
    let best = Math.floor((r.from + r.to) / 2), bd = 10;
    for (const s of world.settlements) {
      if (s.region !== r.region) continue;
      for (let k = r.from; k <= r.to; k++) {
        const d = Math.hypot(samples[k][0] - s.pos[0], samples[k][1] - s.pos[1]);
        if (d < bd) (bd = d), (best = k);
      }
    }
    return best;
  });
  const out: Omit<RoadDef, "id">[] = [];
  for (let i = 0; i + 1 < merged.length; i++) {
    const pts = simplify(samples.slice(anchors[i], anchors[i + 1] + 1), 0.8).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Vec2);
    if (pts.length >= 2) out.push({ a: merged[i].region, b: merged[i + 1].region, kind, points: pts });
  }
  return out;
}

/**
 * Adds roads, skipping duplicates (same regions, kind and ends). Two different
 * roads of one kind between the same regions are allowed: the faster one counts
 * for movement. Returns ids of the added roads.
 */
export function addRoads(world: WorldDef, roads: Omit<RoadDef, "id">[]): Id[] {
  const keyOf = (r: Omit<RoadDef, "id">) => {
    const e = [r.points[0], r.points[r.points.length - 1]].map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).sort();
    return `${edgeKey(r.a, r.b)}|${r.kind}|${e.join("|")}`;
  };
  const have = new Set(world.roads.map(keyOf));
  const ids = new Set(world.roads.map((r) => r.id));
  const added: Id[] = [];
  let n = world.roads.length;
  for (const r of roads) {
    const key = keyOf(r);
    if (have.has(key) || r.points.length < 2) continue;
    have.add(key);
    while (ids.has(`road_${++n}`));
    const id = `road_${n}`;
    ids.add(id);
    world.roads.push({ id, ...r });
    added.push(id);
  }
  return added;
}

/** Midpoint of the border two regions share (for drawing cross-country links). */
export function sharedBorderPoint(world: WorldDef, a: Id, b: Id): Vec2 | null {
  const edges: [Id, Id][] = [];
  for (const [key, owners] of edgeOwners(world)) if (owners.includes(a) && owners.includes(b)) edges.push(key.split("|") as [Id, Id]);
  if (!edges.length) return null;
  const [p, q] = edges[Math.floor(edges.length / 2)];
  const vp = world.vertices[p], vq = world.vertices[q];
  return [(vp[0] + vq[0]) / 2, (vp[1] + vq[1]) / 2];
}

/**
 * For neighbouring passable regions with no road between them, adds a
 * cross-country road (kind "wild" by default) hub → border midpoint → hub.
 */
export function addWildRoads(world: WorldDef, impassable: Set<Id>, kind = "wild"): Id[] {
  const linked = new Set(world.roads.map((r) => edgeKey(r.a, r.b)));
  const byId = new Map(world.regions.map((r) => [r.id, r]));
  const pairs = new Set<string>();
  for (const owners of edgeOwners(world).values())
    for (let i = 0; i < owners.length; i++) for (let j = i + 1; j < owners.length; j++) pairs.add(edgeKey(owners[i], owners[j]));
  const add: Omit<RoadDef, "id">[] = [];
  for (const key of [...pairs].sort()) {
    if (linked.has(key)) continue;
    const [a, b] = key.split("|");
    if (impassable.has(byId.get(a)!.terrain) || impassable.has(byId.get(b)!.terrain)) continue;
    const mid = sharedBorderPoint(world, a, b);
    const ha = regionHub(world, a), hb = regionHub(world, b);
    add.push({ a, b, kind, points: mid ? [ha, mid, hb] : [ha, hb] });
  }
  return addRoads(world, add);
}

/**
 * Cuts a region's districts into Stellaris-like subregions, one lore place each (Arek 2026-12-10, Elwynn first).
 * Each district becomes Voronoi cells around its places; every new subregion remembers its district in `parent`.
 * A district's main town keeps the district's id, so scenarios and factions still point at the same places.
 * Outer borders keep their vertices (split points are added to the neighbours too), inner borders wander a
 * little, the old roads stay the main roads, and every place off the road network gets a side road.
 */
import type { ResourceBag, RoadDef, SettlementDef, Vec2, WorldDef } from "../../src/core/data/types";
import { pointInRing, ringPoints } from "../../src/core/geo/geometry";
import { RegionLocator } from "../../src/core/geo/roads";

export type Kind = "capital" | "village" | "farm" | "lumber" | "quarry" | "mine" | "temple" | "watchtower" | "ruins" | "port" | "camp" | "major_site";
/** [settlement id, name, kind, position, district, deposits]. Existing settlements keep id, kind and position. */
export type Place = [string, string, Kind | null, Vec2 | null, string, ResourceBag];

export interface SplitOptions {
  places: Place[];
  /** District region id -> the settlement that keeps the district's id. */
  main: Record<string, string>;
  /** Short tag for new vertex and road ids (v_<tag>_N, road_<tag>_N). */
  tag: string;
  seed?: number;
  /** Side roads never start from another land (false in the first splits, which relied on it). */
  keepInside?: boolean;
}

/** Splits in place; returns what it made. Throws if a place lies outside its district or a district is already split. */
export function splitArea(world: WorldDef, opts: SplitOptions) {
  const { places: placeList, main, tag } = opts;
  const districts = Object.keys(main);
  if (world.regions.some((r) => r.parent && districts.includes(r.parent))) throw new Error(`${districts.join(", ")}: already split`);
  const slug = (sid: string) => sid.replace(/^s_/, "");

  // ------------------------------------------------------------------ settlements
  const byId = new Map(world.settlements.map((s) => [s.id, s]));
  const places = placeList.map(([id, name, kind, pos, district, deposits]) => {
    const old = byId.get(id);
    if (!old && (!kind || !pos)) throw new Error(`${id}: new place needs kind and position`);
    if (old && old.region !== district) throw new Error(`${id} lies in ${old.region}, not ${district}`);
    return { id, name, kind: (old?.kind ?? kind)!, pos: (old?.pos ?? pos)!, district, deposits, region: main[district] === id ? district : `r_${slug(id)}` };
  });
  const inArea = world.settlements.filter((s) => districts.includes(s.region));
  for (const s of inArea) if (!places.some((p) => p.id === s.id)) throw new Error(`${s.id} (${s.name}) is not in the list`);

  // ------------------------------------------------------------------ cells: Voronoi inside each district
  type Pt = Vec2;
  const EPS = 1e-6;
  function clip(ring: Pt[], nx: number, ny: number, c: number): Pt[] {
    const out: Pt[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= EPS) out.push(a);
      if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  let vn = 0;
  const key = (p: Pt) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  const vByKey = new Map<string, string>();
  for (const [id, p] of Object.entries(world.vertices)) vByKey.set(key(p), id);
  function vertexAt(p: Pt): string {
    const k = key(p);
    let id = vByKey.get(k);
    if (!id) {
      id = `v_${tag}_${++vn}`;
      world.vertices[id] = [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];
      vByKey.set(k, id);
    }
    return id;
  }

  /** Split points on the districts' outer edges: edge "u|v" -> new vertex ids, to be added to the neighbours. */
  const splits = new Map<string, string[]>();
  const newRegions: WorldDef["regions"] = [];
  for (const district of districts) {
    const old = world.regions.find((r) => r.id === district)!;
    if (old.parts.length !== 1) throw new Error(`${district} has ${old.parts.length} parts`);
    const outline = old.parts[0];
    const outlinePts = ringPoints(world, outline);
    const seeds = places.filter((p) => p.district === district);
    for (const s of seeds) if (!pointInRing(s.pos, outlinePts)) throw new Error(`${s.name} lies outside ${district}`);
    for (const s of seeds) {
      let ring: Pt[] = outlinePts.map((p) => [p[0], p[1]] as Pt);
      for (const o of seeds) {
        if (o === s) continue;
        const nx = o.pos[0] - s.pos[0], ny = o.pos[1] - s.pos[1];
        const c = (nx * (o.pos[0] + s.pos[0]) + ny * (o.pos[1] + s.pos[1])) / 2;
        ring = clip(ring, nx, ny, c);
      }
      const ids: string[] = [];
      for (const p of ring) {
        const id = vertexAt(p);
        if (ids[ids.length - 1] !== id) ids.push(id);
        // A new point on an outer edge: remember it for the neighbour across that edge.
        if (id.startsWith(`v_${tag}_`)) {
          for (let i = 0; i < outline.length; i++) {
            const u = outline[i], v = outline[(i + 1) % outline.length];
            const [a, b] = [world.vertices[u], world.vertices[v]];
            const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
            const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
            if (t <= 0 || t >= 1) continue;
            if (Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) > 1e-3) continue;
            const k = `${u}|${v}`;
            const list = splits.get(k) ?? [];
            if (!list.includes(id)) list.push(id);
            splits.set(k, list);
          }
        }
      }
      if (ids[0] === ids[ids.length - 1]) ids.pop();
      if (ids.length < 3) throw new Error(`${s.name}: empty cell`);
      newRegions.push({ id: s.region, name: s.name, area: old.area, terrain: old.terrain, parts: [ids], parent: district });
    }
  }

  // Split points go into every ring that runs along them: the neighbours outside the area, and the cells of
  // two districts that split their shared edge at different points. Found by position, not by edge name.
  const splitIds = [...new Set([...splits.values()].flat())];
  function addSplits(ring: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < ring.length; i++) {
      const u = ring[i], v = ring[(i + 1) % ring.length];
      out.push(u);
      const [a, b] = [world.vertices[u], world.vertices[v]];
      const dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const on: [string, number][] = [];
      for (const id of splitIds) {
        if (ring.includes(id)) continue;
        const p = world.vertices[id];
        const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
        if (t <= 1e-6 || t >= 1 - 1e-6) continue;
        if (Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) > 1e-3) continue;
        on.push([id, t]);
      }
      for (const [id] of on.sort((p, q) => p[1] - q[1])) out.push(id);
    }
    return out;
  }
  world.regions = world.regions.flatMap((r) => (districts.includes(r.id) ? [] : [{ ...r, parts: r.parts.map(addSplits) }]));
  // Each cell's own outer stretch may also run past split points made by its sibling cells.
  for (const r of newRegions) r.parts = r.parts.map(addSplits);

  // Inner borders wander a little (hedges, brooks, ridges) instead of running ruler-straight.
  const owners = new Map<string, string[]>();
  for (const r of newRegions) {
    const ring = r.parts[0];
    for (let i = 0; i < ring.length; i++) {
      const u = ring[i], v = ring[(i + 1) % ring.length];
      const k = u < v ? `${u}|${v}` : `${v}|${u}`;
      owners.set(k, [...(owners.get(k) ?? []), r.id]);
    }
  }
  const wobble = new Map<string, string[]>();
  const keepInside = opts.keepInside ?? false;
  let seed = opts.seed ?? 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [k, who] of owners) {
    if (who.length !== 2) continue;
    const [u, v] = k.split("|");
    const a = world.vertices[u], b = world.vertices[v];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 25) continue;
    const n = Math.min(4, Math.floor(len / 30));
    const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const ids: string[] = [];
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), off = (rnd() - 0.5) * Math.min(14, len * 0.12);
      ids.push(vertexAt([a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off]));
    }
    wobble.set(`${u}|${v}`, ids);
  }
  for (const r of newRegions) {
    const ring = r.parts[0], out: string[] = [];
    for (let i = 0; i < ring.length; i++) {
      const u = ring[i], v = ring[(i + 1) % ring.length];
      out.push(u);
      const fwd = wobble.get(`${u}|${v}`), back = wobble.get(`${v}|${u}`);
      if (fwd) out.push(...fwd);
      else if (back) out.push(...[...back].reverse());
    }
    r.parts = [out];
  }
  world.regions.push(...newRegions);

  // ------------------------------------------------------------------ settlements into their cells
  world.settlements = world.settlements.filter((s) => !districts.includes(s.region));
  for (const p of places) {
    const old = byId.get(p.id);
    const s: SettlementDef = { ...(old ?? {}), id: p.id, name: p.name, region: p.region, kind: p.kind, pos: p.pos, role: "center", deposits: p.deposits };
    world.settlements.push(s);
  }

  // ------------------------------------------------------------------ roads: the old ones stay, side roads to the rest
  const locator = new RegionLocator(world);
  for (const r of world.roads) {
    const a = locator.at(r.points[0]), b = locator.at(r.points[r.points.length - 1]);
    if (a && (districts.includes(a.parent ?? "") || districts.includes(r.a))) r.a = a.id;
    if (b && (districts.includes(b.parent ?? "") || districts.includes(r.b))) r.b = b.id;
  }
  const ON_ROAD = 20;
  // Side roads stay inside their own land when they can: mountains usually part it from the next one.
  const areaOf = (q: Vec2) => locator.at(q)?.area;
  function nearestOnRoads(p: Vec2, roads: RoadDef[], area?: string) {
    let best = { d: Infinity, at: p as Vec2 };
    for (const r of roads) for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1], b = r.points[i];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      const q: Vec2 = [a[0] + dx * t, a[1] + dy * t];
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < best.d && (!area || areaOf(q) === area)) best = { d, at: q };
    }
    return best;
  }
  const lakes = (world.features ?? []).filter((f) => f.kind === "lake" && !f.width);
  const wet = (p: Vec2) => lakes.some((f) => pointInRing(p, f.points));
  let rn = 0;
  for (const p of places) {
    const nearRoads = world.roads.filter((r) => r.points.some((q) => Math.abs(q[0] - p.pos[0]) < 400 && Math.abs(q[1] - p.pos[1]) < 400));
    const home = keepInside ? nearestOnRoads(p.pos, nearRoads, areaOf(p.pos)) : undefined;
    const near = home && home.d < Infinity ? home : nearestOnRoads(p.pos, nearRoads);
    if (near.d <= ON_ROAD) continue;
    // A lane from the nearest road, bending a little, kept off the lakes.
    const [sx, sy] = near.at, [ex, ey] = p.pos;
    const len = near.d, nx = -(ey - sy) / len, ny = (ex - sx) / len;
    let bend = (rnd() - 0.5) * len * 0.25;
    let mid: Vec2 = [(sx + ex) / 2 + nx * bend, (sy + ey) / 2 + ny * bend];
    for (let k = 0; k < 8 && wet(mid); k++) {
      bend = (k % 2 ? -1 : 1) * len * (0.2 + k * 0.08);
      mid = [(sx + ex) / 2 + nx * bend, (sy + ey) / 2 + ny * bend];
    }
    const pts: Vec2[] = [near.at, mid, p.pos].map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Vec2);
    const a = locator.at(pts[0])?.id ?? p.region;
    world.roads.push({ id: `road_${tag}_${++rn}`, a, b: p.region, kind: len > 60 ? "road" : "track", points: pts });
  }
  world.dataVersion = (world.dataVersion ?? 1) + 1;
  return { subregions: newRegions.length, sideRoads: rn, vertices: vn };
}

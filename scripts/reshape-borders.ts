/**
 * Redraws subregion borders around the road network (Arek 2027-01-01): a road from A to B should lie in A and B
 * only, and the two should touch where it passes from one to the other.
 *
 * Every stretch of road belongs to the place it leads to (stretches between two places are halved, a side road
 * belongs to its place up to the fork), and the land goes to the subregion of the nearest stretch or town.
 * Away from roads and towns the old borders stay; coastlines and other outer edges keep their vertices. Only `vertices` and `regions[].parts` change, so it can be run again after
 * roads or places are added: `npx tsx scripts/reshape-borders.ts [world ids]`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Delaunay } from "d3-delaunay";
import type { Id, Vec2, WorldDef } from "../src/core/data/types";
import { area, bbox, distToSegment, edgeKey, edgeOwners, poleOfInaccessibility, pointInRing, regionRings, segmentsIntersect } from "../src/core/geo/geometry";
import { RegionLocator } from "../src/core/geo/roads";

/** As in CityGraph: how close a town or a road end must lie to a road to be joined to it. */
const ON_TOWN = 20, ON_END = 6;
const STEP = 3; // spacing of samples along roads
const KEEP = 24, KEEP_STEP = 10; // farther than this from roads and towns the old borders stay
const TOWN_RING = 9; // every town keeps at least about this much ground around it
const SIMPLIFY = 2.2;
const SMOOTHING = 10, NEAR_ROAD = 6; // rounds of rounding off; border points this close to a road stay put

const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const round2 = (p: Vec2): Vec2 => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];

/** Buckets of items by map square, for "what is near this box". */
class Grid<T> {
  private cells = new Map<string, T[]>();
  constructor(private size: number) {}
  private *keys(x0: number, y0: number, x1: number, y1: number) {
    for (let i = Math.floor(x0 / this.size); i <= Math.floor(x1 / this.size); i++)
      for (let j = Math.floor(y0 / this.size); j <= Math.floor(y1 / this.size); j++) yield `${i},${j}`;
  }
  add(item: T, x0: number, y0: number, x1 = x0, y1 = y0) {
    for (const k of this.keys(x0, y0, x1, y1)) (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(item);
  }
  near(x0: number, y0: number, x1: number, y1: number): Set<T> {
    const out = new Set<T>();
    for (const k of this.keys(x0, y0, x1, y1)) for (const item of this.cells.get(k) ?? []) out.add(item);
    return out;
  }
}

interface Site {
  p: Vec2;
  region: Id;
}

// ------------------------------------------------------------------------------- roads -> owned samples

/** Splits the road network at towns, forks and road ends, and gives every stretch to a subregion. */
function roadSites(world: WorldDef): Site[] {
  const roads = world.roads.filter((r) => r.kind !== "sea" && r.points.length > 1);
  interface Node {
    p: Vec2;
    town?: Id;
    links: [number, Vec2[]][];
  }
  const nodes: Node[] = [];
  const nodeAt = new Map<string, number>();
  const nodeFor = (p: Vec2) => {
    const k = `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    let i = nodeAt.get(k);
    if (i === undefined) nodeAt.set(k, (i = nodes.push({ p, links: [] }) - 1));
    return i;
  };
  const cuts = roads.map(() => [] as { seg: number; t: number; p: Vec2; node: number }[]);
  const segs = new Grid<[number, number]>(64);
  roads.forEach((r, ri) => {
    for (let i = 1; i < r.points.length; i++) {
      const [a, b] = [r.points[i - 1], r.points[i]];
      segs.add([ri, i], Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
    }
  });
  /** The closest point of every road within `reach` of p. */
  function projections(p: Vec2, reach: number) {
    const best = new Map<number, { d: number; seg: number; t: number; q: Vec2 }>();
    for (const [ri, i] of segs.near(p[0] - reach, p[1] - reach, p[0] + reach, p[1] + reach)) {
      const [a, b] = [roads[ri].points[i - 1], roads[ri].points[i]];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      const q: Vec2 = [a[0] + dx * t, a[1] + dy * t];
      const d = dist(p, q);
      if (d <= reach && d < (best.get(ri)?.d ?? Infinity)) best.set(ri, { d, seg: i, t, q });
    }
    return best;
  }
  // Towns: one node each, tied to the closest point of every road that passes by.
  const spurs: Site[] = [];
  for (const s of world.settlements) {
    const near = projections(s.pos, ON_TOWN);
    for (const [ri, hit] of near) {
      const node = nodeFor(hit.q);
      nodes[node].town ??= s.region;
      cuts[ri].push({ seg: hit.seg, t: hit.t, p: hit.q, node });
      const n = Math.ceil(hit.d / STEP);
      for (let k = 0; k < n; k++) spurs.push({ p: [s.pos[0] + ((hit.q[0] - s.pos[0]) * k) / n, s.pos[1] + ((hit.q[1] - s.pos[1]) * k) / n], region: s.region });
    }
  }
  // Road ends: forks and joins, on their own road and on every road they touch.
  roads.forEach((r, ri) => {
    for (const end of [0, r.points.length - 1]) {
      const p = r.points[end];
      const node = nodeFor(p);
      cuts[ri].push({ seg: end === 0 ? 1 : end, t: end === 0 ? 0 : 1, p, node });
      for (const [other, hit] of projections(p, ON_END)) if (other !== ri) cuts[other].push({ seg: hit.seg, t: hit.t, p, node });
    }
  });
  roads.forEach((r, ri) => {
    const list = cuts[ri].sort((a, b) => a.seg - b.seg || a.t - b.t);
    for (let c = 1; c < list.length; c++) {
      const a = list[c - 1], b = list[c];
      if (a.node === b.node) continue;
      const pts = [a.p, ...r.points.slice(a.seg, b.seg), b.p];
      nodes[a.node].links.push([b.node, pts]);
      nodes[b.node].links.push([a.node, [...pts].reverse()]);
    }
  });

  // Nearest town of every fork, along the roads.
  const length = (pts: Vec2[]) => pts.reduce((s, p, i) => (i ? s + dist(pts[i - 1], p) : 0), 0);
  const best: { d: number; region?: Id }[] = nodes.map((n) => ({ d: n.town ? 0 : Infinity, region: n.town }));
  const open = new Set(nodes.flatMap((n, i) => (n.town ? [i] : [])));
  while (open.size) {
    let cur = -1;
    for (const i of open) if (cur < 0 || best[i].d < best[cur].d) cur = i;
    open.delete(cur);
    for (const [to, pts] of nodes[cur].links) {
      const d = best[cur].d + length(pts);
      if (d < best[to].d) {
        best[to] = { d, region: best[cur].region };
        open.add(to);
      }
    }
  }

  const sites: Site[] = [...spurs];
  nodes.forEach((node, i) => {
    for (const [to, pts] of node.links) {
      if (to < i) continue;
      const a = node.town, b = nodes[to].town;
      const total = length(pts);
      // A stretch with a town at one end is that town's up to the fork; between two towns or two forks it is halved.
      const first = a && !b ? a : !a && b ? b : best[i].region;
      const second = a && !b ? a : !a && b ? b : best[to].region;
      let walked = 0;
      for (let k = 1; k < pts.length; k++) {
        const len = dist(pts[k - 1], pts[k]), n = Math.max(1, Math.ceil(len / STEP));
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n;
          const region = walked + len * t < total / 2 ? first : second;
          if (region) sites.push({ p: [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t], region });
        }
        walked += len;
      }
    }
  });
  return sites;
}

// ------------------------------------------------------------------------------- one world

function reshape(world: WorldDef) {
  const owners = edgeOwners(world);
  const regionById = new Map(world.regions.map((r) => [r.id, r]));

  // Landmasses: subregions joined by shared edges. Land never jumps across water.
  const group = new Map<Id, Id>(world.regions.map((r) => [r.id, r.id]));
  const root = (id: Id): Id => (group.get(id) === id ? id : (group.set(id, root(group.get(id)!)), group.get(id)!));
  for (const who of owners.values()) for (const other of who.slice(1)) group.set(root(other), root(who[0]));

  const locator = new RegionLocator(world);
  const sites: Site[] = roadSites(world);
  for (const s of world.settlements) {
    sites.push({ p: s.pos, region: s.region });
    for (let i = 0; i < 8; i++) {
      const p: Vec2 = [s.pos[0] + Math.cos((i * Math.PI) / 4) * TOWN_RING, s.pos[1] + Math.sin((i * Math.PI) / 4) * TOWN_RING];
      if (locator.at(p)) sites.push({ p, region: s.region });
    }
  }

  // Land away from every road and town stays with the subregion that had it.
  const roadGrid = new Grid<Site>(32);
  for (const s of sites) roadGrid.add(s, s.p[0], s.p[1]);
  const nearRoad = ([x, y]: Vec2, reach: number) => {
    for (const s of roadGrid.near(x - reach, y - reach, x + reach, y + reach)) if (Math.hypot(s.p[0] - x, s.p[1] - y) < reach) return true;
    return false;
  };
  const xsAll = Object.values(world.vertices).map((v) => v[0]), ysAll = Object.values(world.vertices).map((v) => v[1]);
  const [left, right, top, bottom] = [Math.min(...xsAll), Math.max(...xsAll), Math.min(...ysAll), Math.max(...ysAll)];
  const kept: Site[] = [];
  for (let y = top, row = 0; y <= bottom; y += KEEP_STEP, row++)
    for (let x = left + (row % 2) * (KEEP_STEP / 2); x <= right; x += KEEP_STEP) {
      const region = locator.at([x, y]);
      if (region && !nearRoad([x, y], KEEP)) kept.push({ p: [x, y], region: region.id });
    }
  sites.push(...kept);

  const towns = new Set(world.settlements.map((s) => s.pos.join()));
  const vertices: Record<Id, Vec2> = {};
  const parts = new Map<Id, Id[][]>();
  let made = 0;
  const landmasses = new Map<Id, Id[]>();
  for (const r of world.regions) (landmasses.get(root(r.id)) ?? landmasses.set(root(r.id), []).get(root(r.id))!).push(r.id);

  for (const members of landmasses.values()) {
    const inside = new Set(members);
    const outer: [Id, Id][] = [];
    for (const [key, who] of owners) if (who.length === 1 && inside.has(who[0])) outer.push(key.split("|") as [Id, Id]);
    const keepAsIs = () => {
      for (const id of members) {
        parts.set(id, regionById.get(id)!.parts);
        for (const v of regionById.get(id)!.parts.flat()) vertices[v] = world.vertices[v];
      }
    };
    if (members.length === 1) {
      keepAsIs();
      continue;
    }
    const seen = new Set<string>();
    const mine = sites.filter((s) => {
      if (!inside.has(s.region)) return false;
      const k = `${s.p[0].toFixed(1)},${s.p[1].toFixed(1)}`;
      return !seen.has(k) && (seen.add(k), true);
    });
    const rings = members.flatMap((id) => regionRings(world, regionById.get(id)!));
    const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
    const box: [number, number, number, number] = [Math.min(...xs) - 50, Math.min(...ys) - 50, Math.max(...xs) + 50, Math.max(...ys) + 50];
    // Points on a straight line or a circle make degenerate triangles: nudge them apart a hair.
    let seed = 7;
    const nudge = () => (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * 0.02;
    const points = mine.map((s) => [s.p[0] + nudge(), s.p[1] + nudge()] as Vec2);
    // Far guards keep every border that crosses the land finite.
    const w = box[2] - box[0], h = box[3] - box[1];
    for (const gx of [box[0] - w, box[0] + w / 2, box[2] + w]) for (const gy of [box[1] - h, box[1] + h / 2, box[3] + h]) if (gx < box[0] || gx > box[2] || gy < box[1] || gy > box[3]) points.push([gx, gy]);
    const delaunay = Delaunay.from(points);
    const { circumcenters } = delaunay.voronoi(box);
    const { triangles, halfedges } = delaunay;

    // Voronoi edges between two different subregions.
    const cellEdges: { a: Vec2; b: Vec2 }[] = [];
    const centre = (t: number): Vec2 => round2([circumcenters[2 * t], circumcenters[2 * t + 1]]);
    for (let e = 0; e < halfedges.length; e++) {
      const twin = halfedges[e];
      if (twin < e) continue;
      const i = triangles[e], j = triangles[e % 3 === 2 ? e - 2 : e + 1];
      if (i >= mine.length || j >= mine.length || mine[i].region === mine[j].region) continue;
      cellEdges.push({ a: centre(Math.floor(e / 3)), b: centre(Math.floor(twin / 3)) });
    }

    // Planar graph: the outer edges (kept) plus the new borders clipped to the land.
    const nodes: Vec2[] = [], keyId = new Map<string, number>(), oldId: (Id | undefined)[] = [];
    const node = (p: Vec2, id?: Id) => {
      const k = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
      let n = keyId.get(k);
      if (n === undefined) (keyId.set(k, (n = nodes.push(p) - 1)), (oldId[n] = id));
      return n;
    };
    const outerNodes = outer.map(([u, v]) => [node(world.vertices[u], u), node(world.vertices[v], v)] as [number, number]);
    const cutsOn = outer.map(() => [] as { t: number; n: number }[]);
    const outerGrid = new Grid<number>(64);
    outerNodes.forEach(([u, v], i) => {
      const a = nodes[u], b = nodes[v];
      outerGrid.add(i, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
    });
    const land = new RegionLocator({ ...world, regions: members.map((id) => regionById.get(id)!) });
    const inner: [number, number][] = [];
    for (const { a, b } of cellEdges) {
      const hits: { t: number; n: number }[] = [];
      for (const i of outerGrid.near(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) {
        const c = nodes[outerNodes[i][0]], d = nodes[outerNodes[i][1]];
        const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
        if (Math.abs(den) < 1e-12) continue;
        const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
        const s = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
        if (t < -1e-9 || t > 1 + 1e-9 || s < -1e-9 || s > 1 + 1e-9) continue;
        const n = node(round2([c[0] + (d[0] - c[0]) * s, c[1] + (d[1] - c[1]) * s]));
        hits.push({ t, n });
        if (n !== outerNodes[i][0] && n !== outerNodes[i][1]) cutsOn[i].push({ t: s, n });
      }
      const chain = [{ t: 0, n: -1 }, ...hits.sort((p, q) => p.t - q.t), { t: 1, n: -2 }];
      for (let k = 1; k < chain.length; k++) {
        const p = chain[k - 1], q = chain[k];
        const tm = (p.t + q.t) / 2;
        if (!land.at([a[0] + (b[0] - a[0]) * tm, a[1] + (b[1] - a[1]) * tm])) continue;
        const from = p.n === -1 ? node(a) : p.n, to = q.n === -2 ? node(b) : q.n;
        if (from !== to) inner.push([from, to]);
      }
    }
    const edges = new Map<string, { u: number; v: number; outer: boolean }>();
    const addEdge = (u: number, v: number, isOuter: boolean) => {
      if (u === v) return;
      const k = u < v ? `${u}|${v}` : `${v}|${u}`;
      const have = edges.get(k);
      if (have) have.outer ||= isOuter;
      else edges.set(k, { u, v, outer: isOuter });
    };
    outerNodes.forEach(([u, v], i) => {
      const chain = [u, ...cutsOn[i].sort((p, q) => p.t - q.t).map((c) => c.n), v];
      for (let k = 1; k < chain.length; k++) addEdge(chain[k - 1], chain[k], true);
    });
    for (const [u, v] of inner) addEdge(u, v, false);

    // Dangling ends (borders that ran out to sea) go.
    const next = new Map<number, Set<number>>();
    const link = (u: number, v: number) => (next.get(u) ?? next.set(u, new Set()).get(u)!).add(v);
    for (const { u, v } of edges.values()) (link(u, v), link(v, u));
    const drop = (u: number) => {
      const set = next.get(u);
      if (!set || set.size !== 1) return;
      const [v] = set;
      next.delete(u);
      edges.delete(u < v ? `${u}|${v}` : `${v}|${u}`);
      next.get(v)?.delete(u);
      drop(v);
    };
    for (const u of [...next.keys()]) drop(u);

    // Borders run smoother without the samples' sawtooth: drop points off chains of inner edges.
    const isOuter = (u: number, v: number) => edges.get(u < v ? `${u}|${v}` : `${v}|${u}`)!.outer;
    const pinned = (u: number) => {
      const set = next.get(u)!;
      return set.size !== 2 || [...set].some((v) => isOuter(u, v));
    };
    // A straightened stretch must not cross another border or the coast.
    const edgeGrid = new Grid<string>(32);
    const file = (key: string) => {
      const e = edges.get(key)!, a = nodes[e.u], b = nodes[e.v];
      edgeGrid.add(key, Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]));
    };
    for (const key of edges.keys()) file(key);
    const nodeGrid = new Grid<number>(32);
    for (const u of next.keys()) nodeGrid.add(u, nodes[u][0], nodes[u][1]);
    /** Whether some other border point lies in the ground a border would sweep over. */
    const sweeps = (course: Vec2[], own: number[]) => {
      for (const n of nodeGrid.near(...bbox(course))) if (next.has(n) && !own.includes(n) && pointInRing(nodes[n], course)) return true;
      return false;
    };
    const crosses = (u: number, v: number, own: Set<string>) => {
      const a = nodes[u], b = nodes[v];
      for (const key of edgeGrid.near(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1]))) {
        const e = edges.get(key);
        if (!e || own.has(key) || e.u === u || e.u === v || e.v === u || e.v === v) continue;
        if (segmentsIntersect(a, b, nodes[e.u], nodes[e.v])) return true;
      }
      return false;
    };
    const done = new Set<string>();
    for (const start of [...next.keys()]) {
      if (!next.has(start) || !pinned(start)) continue;
      for (const first of [...next.get(start)!]) {
        if (isOuter(start, first)) continue;
        const chain = [start, first];
        while (!pinned(chain[chain.length - 1])) {
          const here = chain[chain.length - 1];
          chain.push([...next.get(here)!].find((v) => v !== chain[chain.length - 2])!);
        }
        const id = [chain.join(), [...chain].reverse().join()].sort()[0];
        if (done.has(id) || start === chain[chain.length - 1]) continue; // a loop stays as it is
        done.add(id);
        const before = chain.map((n) => nodes[n]);
        /** No town may change sides: none lies between the old course of the border and the new one. */
        const swallows = (course: Vec2[]) => {
          const between = [...before, ...[...course].reverse()];
          const [x0, y0, x1, y1] = bbox(between);
          return world.settlements.some((s) => s.pos[0] >= x0 && s.pos[0] <= x1 && s.pos[1] >= y0 && s.pos[1] <= y1 && pointInRing(s.pos, between));
        };
        // Round off the sawtooth of the samples, keeping clear of roads and towns.
        for (let pass = 0; pass < SMOOTHING; pass++)
          // The first step from each junction stays, so borders meeting there keep their order.
          for (let i = 2; i < chain.length - 2; i++) {
            const a = nodes[chain[i - 1]], b = nodes[chain[i]], c = nodes[chain[i + 1]];
            const p: Vec2 = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4];
            if (nearRoad(b, NEAR_ROAD) || nearRoad(p, NEAR_ROAD) || !land.at(p)) continue;
            const near = [...edgeGrid.near(Math.min(a[0], p[0], c[0]), Math.min(a[1], p[1], c[1]), Math.max(a[0], p[0], c[0]), Math.max(a[1], p[1], c[1]))];
            const hit = near.some((key) => {
              const e = edges.get(key);
              if (!e || [e.u, e.v].some((n) => n === chain[i - 1] || n === chain[i] || n === chain[i + 1])) return false;
              const u = nodes[e.u], v = nodes[e.v];
              return distToSegment(p, u, v) < 2 || segmentsIntersect(a, p, u, v) || segmentsIntersect(p, c, u, v);
            });
            if (hit || sweeps([a, b, c, p], [chain[i - 1], chain[i], chain[i + 1]])) continue;
            nodes[chain[i]] = round2(p);
            nodeGrid.add(chain[i], p[0], p[1]);
            for (const v of [chain[i - 1], chain[i + 1]]) file(chain[i] < v ? `${chain[i]}|${v}` : `${v}|${chain[i]}`);
          }
        if (swallows(chain.map((n) => nodes[n]))) chain.forEach((n, i) => (nodes[n] = before[i]));
        const own = new Set(chain.slice(1).map((v, i) => (v < chain[i] ? `${v}|${chain[i]}` : `${chain[i]}|${v}`)));
        if (chain.length < 5) continue;
        const keep = new Set([0, 1, chain.length - 2, chain.length - 1]);
        const stack: [number, number][] = [[1, chain.length - 2]];
        while (stack.length) {
          const [s, e] = stack.pop()!;
          let far = -1, fd = SIMPLIFY;
          for (let i = s + 1; i < e; i++) {
            const d = distToSegment(nodes[chain[i]], nodes[chain[s]], nodes[chain[e]]);
            if (d > fd) (far = i), (fd = d);
          }
          if (far < 0 && e - s > 1 && (crosses(chain[s], chain[e], own) || sweeps(chain.slice(s, e + 1).map((n) => nodes[n]), chain))) far = (s + e) >> 1;
          if (far >= 0) (keep.add(far), stack.push([s, far], [far, e]));
        }
        const kept = [...keep].sort((a, b) => a - b).map((i) => chain[i]);
        // A straight piece that is already another border would swallow the ground between the two.
        const taken = (u: number, v: number) => {
          const key = u < v ? `${u}|${v}` : `${v}|${u}`;
          return edges.has(key) && !own.has(key);
        };
        if (kept.length === chain.length || kept.some((v, i) => i > 0 && taken(kept[i - 1], v)) || swallows(kept.map((n) => nodes[n]))) continue;
        for (let i = 1; i < chain.length; i++) {
          const [u, v] = [chain[i - 1], chain[i]];
          edges.delete(u < v ? `${u}|${v}` : `${v}|${u}`);
          next.get(u)?.delete(v);
          next.get(v)?.delete(u);
        }
        for (const u of chain.slice(1, -1)) next.delete(u);
        for (let i = 1; i < kept.length; i++) (addEdge(kept[i - 1], kept[i], false), link(kept[i - 1], kept[i]), link(kept[i], kept[i - 1]), file(kept[i - 1] < kept[i] ? `${kept[i - 1]}|${kept[i]}` : `${kept[i]}|${kept[i - 1]}`));
      }
    }

    // Faces of the graph.
    const angle = (u: number, v: number) => Math.atan2(nodes[v][1] - nodes[u][1], nodes[v][0] - nodes[u][0]);
    const sorted = new Map([...next].map(([u, set]) => [u, [...set].sort((a, b) => angle(u, a) - angle(u, b))]));
    const walked = new Set<string>();
    const faces: number[][] = [];
    for (const [u, list] of sorted)
      for (const v of list) {
        if (walked.has(`${u}>${v}`)) continue;
        const ring: number[] = [];
        let a = u, b = v;
        while (!walked.has(`${a}>${b}`)) {
          walked.add(`${a}>${b}`);
          ring.push(a);
          const around = sorted.get(b)!;
          const c = around[(around.indexOf(a) + around.length - 1) % around.length];
          (a = b), (b = c);
        }
        faces.push(ring);
      }
    const signed = (ring: number[]) => ring.reduce((s, n, i) => {
      const p = nodes[n], q = nodes[ring[(i + 1) % ring.length]];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2;
    // A loop of border that reaches neither coast nor another border lies inside a face and is left out.
    const joined = new Set(outerNodes.map(([u]) => u).filter((u) => next.has(u)));
    for (const u of joined) for (const v of next.get(u)!) joined.add(v);
    // Water enclosed by a landmass (a bay, a strait) is a face too: it stays water.
    const interior = faces.filter((f) => f.length > 2 && joined.has(f[0]) && signed(f) > 0.05 && land.at(poleOfInaccessibility(f.map((n) => nodes[n]))));

    const finder = Delaunay.from(mine.map((s) => s.p));
    const nearest = (p: Vec2) => mine[finder.find(p[0], p[1])];
    // Every face goes to the subregion with most samples in it (a town counts for all), else to the nearest one.
    const sampleGrid = new Grid<Site>(32);
    for (const s of mine) sampleGrid.add(s, s.p[0], s.p[1]);
    const label = interior.map((f) => {
      const ring = f.map((n) => nodes[n]);
      const votes = new Map<Id, number>();
      for (const s of sampleGrid.near(...bbox(ring))) if (pointInRing(s.p, ring)) votes.set(s.region, (votes.get(s.region) ?? 0) + (towns.has(s.p.join()) ? 1e6 : 1));
      return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? nearest(poleOfInaccessibility(ring)).region;
    });
    const byEdge = new Map<string, number[]>();
    interior.forEach((f, i) => f.forEach((n, k) => {
      const e = edgeKey(String(n), String(f[(k + 1) % f.length]));
      (byEdge.get(e) ?? byEdge.set(e, []).get(e)!).push(i);
    }));

    // One piece per subregion: a detached sliver with no town in it joins the neighbour it borders longest.
    const original = new Map(members.map((id) => [id, regionById.get(id)!.parts.length]));
    for (let pass = 0; pass < 6; pass++) {
      const comp = interior.map(() => -1);
      const comps: number[][] = [];
      interior.forEach((_, i) => {
        if (comp[i] >= 0) return;
        const list = [i];
        comp[i] = comps.length;
        for (let k = 0; k < list.length; k++) {
          const f = interior[list[k]];
          f.forEach((n, j) => {
            for (const o of byEdge.get(edgeKey(String(n), String(f[(j + 1) % f.length])))!)
              if (comp[o] < 0 && label[o] === label[i]) (comp[o] = comps.length), list.push(o);
          });
        }
        comps.push(list);
      });
      const size = (list: number[]) => list.reduce((s, i) => s + signed(interior[i]), 0);
      const townsIn = (list: number[]) => world.settlements.filter((s) => s.region === label[list[0]] && list.some((i) => pointInRing(s.pos, interior[i].map((n) => nodes[n])))).length;
      let changed = 0;
      for (const id of members) {
        const own = comps.filter((c) => label[c[0]] === id);
        if (own.length <= original.get(id)!) continue;
        own.sort((a, b) => townsIn(b) - townsIn(a) || size(b) - size(a));
        for (const list of own.slice(original.get(id)!)) {
          const border = new Map<Id, number>();
          for (const i of list) {
            const f = interior[i];
            f.forEach((n, j) => {
              for (const o of byEdge.get(edgeKey(String(n), String(f[(j + 1) % f.length])))!)
                if (label[o] !== id) border.set(label[o], (border.get(label[o]) ?? 0) + dist(nodes[n], nodes[f[(j + 1) % f.length]]));
            });
          }
          const to = [...border].sort((a, b) => b[1] - a[1])[0]?.[0];
          if (to) {
            for (const i of list) label[i] = to;
            changed++;
          }
        }
      }
      if (!changed) break;
    }

    // Merge the faces of each subregion into its outline: edges walked both ways cancel out.
    const lost = members.filter((id) => !label.includes(id));
    if (lost.length) throw new Error(`no land left for ${lost.join(", ")}`);
    const ids = new Map<number, Id>();
    const idOf = (n: number) => {
      let id = ids.get(n) ?? oldId[n];
      if (!id) id = `v_b_${world.id === "kalimdor" ? "k" : "e"}${++made}`;
      ids.set(n, id);
      vertices[id] = nodes[n];
      return id;
    };
    for (const region of members) {
      const directed = new Set<string>();
      interior.forEach((f, i) => {
        if (label[i] !== region) return;
        f.forEach((n, j) => {
          const m = f[(j + 1) % f.length];
          if (!directed.delete(`${m}>${n}`)) directed.add(`${n}>${m}`);
        });
      });
      const out = new Map<number, number[]>();
      for (const e of directed) {
        const [u, v] = e.split(">").map(Number);
        (out.get(u) ?? out.set(u, []).get(u)!).push(v);
      }
      const loops: number[][] = [];
      for (const e of [...directed]) {
        if (!directed.has(e)) continue;
        let [a, b] = e.split(">").map(Number);
        const ring: number[] = [];
        while (directed.delete(`${a}>${b}`)) {
          ring.push(a);
          const options = out.get(b)!.filter((v) => directed.has(`${b}>${v}`));
          if (!options.length) break;
          const turn = (v: number) => (angle(b, a) - angle(b, v) + 4 * Math.PI) % (2 * Math.PI);
          const c = options.sort((p, q) => turn(p) - turn(q))[0];
          (a = b), (b = c);
        }
        // A ring that touches itself at a point becomes two rings.
        const stack: number[] = [];
        for (const n of ring) {
          const at = stack.indexOf(n);
          if (at >= 0) {
            const loop = stack.splice(at);
            if (loop.length > 2) loops.push(loop);
          }
          stack.push(n);
        }
        if (stack.length > 2) loops.push(stack);
      }
      const holes = loops.filter((l) => signed(l) <= 0);
      if (holes.length) console.warn(`${region}: ${holes.length} hole(s), area ${holes.map((h) => Math.abs(signed(h)).toFixed(0)).join(", ")}`);
      parts.set(region, loops.filter((l) => signed(l) > 0).sort((a, b) => signed(b) - signed(a)).map((l) => l.map(idOf)));
    }
  }

  world.vertices = vertices;
  for (const r of world.regions) {
    r.parts = parts.get(r.id)!;
    if (r.label && !r.parts.some((ring) => pointInRing(r.label!, ring.map((v) => vertices[v])))) delete r.label;
  }
  // A side road starts at a fork, which may now lie on other ground.
  const after = new RegionLocator(world);
  for (const road of world.roads) {
    const a = after.at(road.points[0])?.id, b = after.at(road.points[road.points.length - 1])?.id;
    if (a) road.a = a;
    if (b) road.b = b;
  }
  world.dataVersion = (world.dataVersion ?? 1) + 1;
  const total = world.regions.reduce((s, r) => s + regionRings(world, r).reduce((a, ring) => a + area(ring), 0), 0);
  return { sites: sites.length, vertices: Object.keys(vertices).length, land: Math.round(total) };
}

const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["continent-1", "kalimdor"];
for (const id of ids) {
  const file = new URL(`../public/data/worlds/${id}.json`, import.meta.url);
  const text = readFileSync(file, "utf8");
  const world = JSON.parse(text) as WorldDef;
  const landBefore = Math.round(world.regions.reduce((s, r) => s + regionRings(world, r).reduce((a, ring) => a + area(ring), 0), 0));
  const result = reshape(world);
  const indent = /^\{\r?\n( +)/.exec(text)?.[1].length;
  writeFileSync(file, JSON.stringify(world, null, indent) + (text.endsWith("\n") ? "\n" : ""));
  console.log(id, { ...result, landBefore });
}

/**
 * Elwynn Forest in 40 subregions (Arek 2026-12-10): Stellaris-like, one place per subregion, nothing empty.
 * The six old districts (Stormwind, Northshire, Stone Cairn Lake, Eastvale, Goldshire, Westbrook) are cut into
 * cells around lore places; each new subregion remembers its district in `parent`. The old main towns keep
 * their district's id, so scenarios and factions still point at the same places. Outer borders keep their
 * vertices (split points are added to the neighbours too), the main roads stay as they are, and every place
 * off the road network gets a side road.
 *
 *   npx tsx scripts/elwynn-40.ts            # rewrites public/data/worlds/continent-1.json (once)
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { ResourceBag, RoadDef, SettlementDef, Vec2, WorldDef } from "../src/core/data/types";
import { pointInRing, ringPoints } from "../src/core/geo/geometry";
import { RegionLocator } from "../src/core/geo/roads";

const FILE = "public/data/worlds/continent-1.json";
const world = JSON.parse(readFileSync(FILE, "utf8")) as WorldDef;
if (world.regions.some((r) => r.parent === "r_goldshire")) throw new Error("Elwynn is already split");

type Kind = "capital" | "village" | "farm" | "lumber" | "quarry" | "mine" | "temple" | "watchtower" | "ruins" | "port" | "camp" | "major_site";
/** [settlement id, name, kind, position, district, deposits]. Existing settlements keep id, kind and position. */
type Place = [string, string, Kind | null, Vec2 | null, string, ResourceBag];

const PLACES: Place[] = [
  // Stormwind: the capital and the hills around it.
  ["s_stormwind", "Stormwind", null, null, "r_stormwind", { gold: 6, goods: 3, research: 3, unity: 2, manpower: 3 }],
  ["s_stormwind_harbor", "Stormwind Harbor", "port", [1858, 6905], "r_stormwind", { gold: 3, food: 2, goods: 1 }],
  ["s_stonemasons_quarry", "Stonemasons' Quarry", "quarry", [1965, 6750], "r_stormwind", { stone: 5, gold: 1 }],
  ["s_stormwind_mountains", "Stormwind Mountains", "mine", [2140, 6800], "r_stormwind", { ore: 3, stone: 2 }],
  ["s_valley_of_heroes", "Valley of Heroes", "watchtower", [2150, 6985], "r_stormwind", { manpower: 2, unity: 1 }],
  ["s_westridge", "Westridge", "village", [1925, 7050], "r_stormwind", { food: 2, wood: 1, gold: 1 }],
  // Northshire Valley.
  ["s_northshire", "Northshire", null, null, "r_northshire", { food: 2, gold: 1, manpower: 1 }],
  ["s_abbey", "Northshire Abbey", null, null, "r_northshire", { unity: 3, research: 2 }],
  ["s_northshire_vineyards", "Northshire Vineyards", "farm", [2262, 6975], "r_northshire", { food: 3, goods: 1 }],
  ["s_echo_ridge_mine", "Echo Ridge Mine", "mine", [2322, 6828], "r_northshire", { ore: 2, stone: 1 }],
  ["s_kurtoks_breach", "Kurtok's Breach", "ruins", [2440, 6850], "r_northshire", { stone: 2, research: 1 }],
  // Stone Cairn Lake.
  ["s_stone_cairn_lake", "Stone Cairn Lake", null, null, "r_stone_cairn_lake", { food: 3, stone: 1, gold: 1 }],
  ["s_riverpaw_camp", "Riverpaw Camp", "camp", [2690, 6955], "r_stone_cairn_lake", { food: 1, wood: 1 }],
  ["s_thunder_falls", "Thunder Falls", "village", [2800, 6990], "r_stone_cairn_lake", { food: 1, wood: 2, mana: 1 }],
  // Eastvale.
  ["s_eastvale_logging_camp", "Eastvale Logging Camp", null, null, "r_eastvale", { wood: 6, gold: 1 }],
  ["s_eastvale_garrison", "Eastvale Garrison", null, null, "r_eastvale", { manpower: 2 }],
  ["s_brackwell_pumpkin_patch", "Brackwell Pumpkin Patch", null, null, "r_eastvale", { food: 4 }],
  ["s_ridgepoint_tower", "Ridgepoint Tower", "watchtower", [3035, 7250], "r_eastvale", { manpower: 1, stone: 1 }],
  ["s_heroes_vigil", "Heroes' Vigil", "temple", [2990, 7130], "r_eastvale", { unity: 2, research: 1 }],
  ["s_thieves_camp", "Thieves Camp", "camp", [2605, 7305], "r_eastvale", { gold: 2, wood: 1 }],
  ["s_tyler_farm", "Agee Tyler's Farm", "farm", [2830, 7322], "r_eastvale", { food: 2, goods: 1 }],
  ["s_darkhollow_mine", "Darkhollow Mine", "mine", [2918, 7040], "r_eastvale", { ore: 4, alloys: 1 }],
  ["s_haggard_homestead", "Haggard's Homestead", "farm", [2640, 7165], "r_eastvale", { food: 2, wood: 1 }],
  // Goldshire, the heart of Elwynn.
  ["s_goldshire", "Goldshire", null, null, "r_goldshire", { food: 3, gold: 3, goods: 1 }],
  ["s_gate", "Gate", null, null, "r_goldshire", { manpower: 2, gold: 1 }],
  ["s_tower_of_azora", "Tower of Azora", null, null, "r_goldshire", { research: 3, mana: 2 }],
  ["s_maclure_vineyards", "Maclure Vineyards", null, null, "r_goldshire", { food: 4, goods: 1 }],
  ["s_stonefield_farm", "Stonefield Farm", null, null, "r_goldshire", { food: 3 }],
  ["s_crystal_lake", "Crystal Lake", "village", [2455, 7112], "r_goldshire", { food: 2, gold: 1 }],
  ["s_jasperlode_mine", "Jasperlode Mine", "mine", [2570, 7080], "r_goldshire", { ore: 4, stone: 1 }],
  ["s_fargodeep_mine", "Fargodeep Mine", "mine", [2195, 7345], "r_goldshire", { ore: 3, alloys: 1, gold: 1 }],
  ["s_jerods_landing", "Jerod's Landing", "port", [2365, 7350], "r_goldshire", { gold: 2, food: 1 }],
  ["s_goldtooths_den", "Goldtooth's Den", "ruins", [2205, 7192], "r_goldshire", { gold: 2, ore: 1 }],
  ["s_eagans_lodge", "Eagan's Lodge", "lumber", [2290, 7080], "r_goldshire", { wood: 3, food: 1 }],
  ["s_darkmoon_faire", "Darkmoon Faire Grounds", "major_site", [2400, 7238], "r_goldshire", { gold: 3, goods: 1 }],
  // Westbrook.
  ["s_westbrook_garrison", "Westbrook Garrison", null, null, "r_westbrook", { manpower: 2, food: 1 }],
  ["s_mirror_lake", "Mirror Lake", "village", [2042, 7122], "r_westbrook", { food: 2, gold: 1 }],
  ["s_mirror_lake_orchard", "Mirror Lake Orchard", "farm", [1925, 7155], "r_westbrook", { food: 3, goods: 1 }],
  ["s_forests_edge", "Forest's Edge", "camp", [2068, 7372], "r_westbrook", { wood: 2, food: 1 }],
  ["s_hogger_hill", "Hogger Hill", "camp", [2005, 7198], "r_westbrook", { food: 1, stone: 1 }],
];

const DISTRICTS = ["r_stormwind", "r_northshire", "r_stone_cairn_lake", "r_eastvale", "r_goldshire", "r_westbrook"];
const MAIN: Record<string, string> = {
  r_stormwind: "s_stormwind", r_northshire: "s_northshire", r_stone_cairn_lake: "s_stone_cairn_lake",
  r_eastvale: "s_eastvale_logging_camp", r_goldshire: "s_goldshire", r_westbrook: "s_westbrook_garrison",
};
const slug = (sid: string) => sid.replace(/^s_/, "");

// ------------------------------------------------------------------ settlements
const byId = new Map(world.settlements.map((s) => [s.id, s]));
const places = PLACES.map(([id, name, kind, pos, district, deposits]) => {
  const old = byId.get(id);
  if (!old && (!kind || !pos)) throw new Error(`${id}: new place needs kind and position`);
  if (old && old.region !== district) throw new Error(`${id} lies in ${old.region}, not ${district}`);
  return { id, name, kind: (old?.kind ?? kind)!, pos: (old?.pos ?? pos)!, district, deposits, region: MAIN[district] === id ? district : `r_${slug(id)}` };
});
if (places.length !== 40) throw new Error(`${places.length} places, want 40`);
const inElwynn = world.settlements.filter((s) => DISTRICTS.includes(s.region));
for (const s of inElwynn) if (!places.some((p) => p.id === s.id)) throw new Error(`${s.id} (${s.name}) is not in the list`);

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
    id = `v_e40_${++vn}`;
    world.vertices[id] = [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];
    vByKey.set(k, id);
  }
  return id;
}

/** Split points on the districts' outer edges: edge "u|v" -> new vertex ids, to be added to the neighbours. */
const splits = new Map<string, string[]>();
const newRegions: WorldDef["regions"] = [];
for (const district of DISTRICTS) {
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
      if (id.startsWith("v_e40_")) {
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

// Split points go into every ring that runs along them: the neighbours outside Elwynn, and the cells of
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
world.regions = world.regions.flatMap((r) => (DISTRICTS.includes(r.id) ? [] : [{ ...r, parts: r.parts.map(addSplits) }]));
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
let seed = 7;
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
world.settlements = world.settlements.filter((s) => !DISTRICTS.includes(s.region));
for (const p of places) {
  const old = byId.get(p.id);
  const s: SettlementDef = { ...(old ?? {}), id: p.id, name: p.name, region: p.region, kind: p.kind, pos: p.pos, role: "center", deposits: p.deposits };
  world.settlements.push(s);
}

// ------------------------------------------------------------------ roads: the old ones stay, side roads to the rest
const locator = new RegionLocator(world);
for (const r of world.roads) {
  const a = locator.at(r.points[0]), b = locator.at(r.points[r.points.length - 1]);
  if (a && (DISTRICTS.includes(a.parent ?? "") || DISTRICTS.includes(r.a))) r.a = a.id;
  if (b && (DISTRICTS.includes(b.parent ?? "") || DISTRICTS.includes(r.b))) r.b = b.id;
}
const ON_ROAD = 20;
function nearestOnRoads(p: Vec2, roads: RoadDef[]) {
  let best = { d: Infinity, at: p as Vec2 };
  for (const r of roads) for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1], b = r.points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    const q: Vec2 = [a[0] + dx * t, a[1] + dy * t];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < best.d) best = { d, at: q };
  }
  return best;
}
const lakes = (world.features ?? []).filter((f) => f.kind === "lake" && !f.width);
const wet = (p: Vec2) => lakes.some((f) => pointInRing(p, f.points));
let rn = 0;
for (const p of places) {
  const elwynnRoads = world.roads.filter((r) => r.points.some((q) => Math.abs(q[0] - p.pos[0]) < 400 && Math.abs(q[1] - p.pos[1]) < 400));
  const near = nearestOnRoads(p.pos, elwynnRoads);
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
  world.roads.push({ id: `road_e40_${++rn}`, a, b: p.region, kind: len > 60 ? "road" : "track", points: pts });
}

world.dataVersion = (world.dataVersion ?? 1) + 1;
writeFileSync(FILE, JSON.stringify(world));
console.log(`Elwynn: ${newRegions.length} subregions, ${rn} side roads, ${vn} new vertices`);

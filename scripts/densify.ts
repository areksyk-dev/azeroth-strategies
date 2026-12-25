/**
 * Makes every land as dense as Elwynn (Arek, 2026-12-25): each subregion is cut again around new lore places.
 * The places are written in scripts/zones/dense/*.txt. Every existing place keeps its id, spot, roads and
 * the id of its subregion, so scenarios, ports, monsters and saves still point at the same towns.
 *
 *   npx tsx scripts/densify.ts      # once: rewrites continent-1.json and kalimdor.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { FeatureDef, ResourceBag, Vec2, WorldDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { hashString } from "../src/core/geo/cities";
import { CityGraph } from "../src/core/geo/cityGraph";
import { area as ringArea, bbox, distToSegment, pointInRegion, pointInRing, regionRings } from "../src/core/geo/geometry";
import { validateWorld } from "../src/core/data/validate";
import { deposits } from "./lib/deposits";
import { type Place, splitArea } from "./lib/splitArea";
import { readZones, type ZoneText } from "./lib/zoneText";

const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8"));
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const round = ([x, y]: Vec2): Vec2 => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
const roll = (key: string) => (hashString(key) % 9973) / 9973;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const content = load<ConstructorParameters<typeof CityGraph>[1]>("public/data/content/base.json");

/** Bays cut into the coast on the joined map (worlds/azeroth.json): the land under them is water. */
const inlets = load<{ inlets: Record<string, FeatureDef[]> }>("public/data/worlds/azeroth.json").inlets;
let bays: FeatureDef[] = [];

function densify(world: WorldDef, zone: ZoneText, attempt: number) {
  const tag = `d_${slug(zone.name)}`;
  const land = world.regions.filter((r) => r.area === zone.id);
  const rings = new Map(land.map((r) => [r.id, regionRings(world, r)[0]]));
  const boxes = new Map([...rings].map(([id, ring]) => [id, bbox(ring)]));
  const homeOf = (p: Vec2) => land.find((r) => {
    const [a, b, c, d] = boxes.get(r.id)!;
    return p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d && pointInRing(p, rings.get(r.id)!);
  })?.id;
  const [x0, y0, x1, y1] = bbox([...rings.values()].flat());
  const old = world.settlements.filter((s) => rings.has(s.region));
  const size = [...rings.values()].reduce((sum, r) => sum + ringArea(r), 0);
  const spacing = Math.min(92, Math.sqrt(size / (old.length + zone.places.length)) * .62) * (1 - Math.min(.3, attempt * .01));
  const taken: Vec2[] = old.map((s) => s.pos);
  const near = (f: { points: Vec2[] }) => { const [a, b, c, d] = bbox(f.points); return a < x1 && c > x0 && b < y1 && d > y0; };
  const shapes = (world.features ?? []).filter((f) => !f.width && near(f));
  const lakes = [...shapes.filter((f) => f.kind !== "mountains" && f.kind !== "ridge"), ...bays], peaks = shapes.filter((f) => f.kind === "mountains");
  const rivers = (world.features ?? []).filter((f) => f.width && f.kind !== "ridge" && near(f));
  const roads = world.roads.filter((r) => r.kind !== "sea" && near(r));
  const wet = (p: Vec2) => lakes.some((f) => pointInRing(p, f.points) && !(f.holes ?? []).some((h) => pointInRing(p, h)))
    || rivers.some((f) => f.points.some((q, i) => i > 0 && distToSegment(p, f.points[i - 1], q) < f.width! / 2 + 12));
  // The nearest free spot: on land, off the water, the mountains and other places.
  const settle = (want: Vec2): Vec2 => {
    for (let r = 0; r < 420; r += 7) for (let k = 0; k < (r ? 24 : 1); k++) {
      const p = round([want[0] + r * Math.cos(k * Math.PI / 12), want[1] + r * Math.sin(k * Math.PI / 12)]);
      if (taken.some((q) => dist(p, q) < spacing) || !homeOf(p) || wet(p) || (r < 180 && peaks.some((f) => pointInRing(p, f.points)))) continue;
      if ([...Array(8)].every((_, i) => homeOf([p[0] + 24 * Math.cos(i * Math.PI / 4), p[1] + 24 * Math.sin(i * Math.PI / 4)]))) return p;
    }
    throw new Error(`${zone.name}: no room near ${want}`);
  };
  /** A crossroads lies on a road. */
  const onRoad = (want: Vec2): Vec2 => {
    let best: Vec2 | undefined, d = 150;
    for (const r of roads) for (let i = 1; i < r.points.length; i++) for (let k = 0; k <= 6; k++) {
      const p = round([r.points[i - 1][0] + (r.points[i][0] - r.points[i - 1][0]) * k / 6, r.points[i - 1][1] + (r.points[i][1] - r.points[i - 1][1]) * k / 6]);
      if (dist(p, want) < d && taken.every((q) => dist(p, q) > spacing) && !wet(p) && [...Array(8)].every((_, j) => homeOf([p[0] + 24 * Math.cos(j * Math.PI / 4), p[1] + 24 * Math.sin(j * Math.PI / 4)]))) (d = dist(p, want), best = p);
    }
    return best ?? settle(want);
  };
  const shift = Math.min(60, attempt * 3);
  const spots = zone.places.map((p) => {
    const want: Vec2 = [x0 + (x1 - x0) * p.at[0] / 100 + shift * (roll(`${p.name}x${attempt}`) - .5), y0 + (y1 - y0) * p.at[1] / 100 + shift * (roll(`${p.name}y${attempt}`) - .5)];
    const pos = p.kind === ("crossroads" as string) ? onRoad(want) : settle(want);
    taken.push(pos);
    const id = `s_${slug(p.name)}`;
    if (world.settlements.some((s) => s.id === id)) throw new Error(`${p.name} exists twice`);
    return { ...p, id, pos, home: homeOf(pos)! };
  });
  const before = new Map(land.map((r) => [r.id, r]));
  const cut = new Set(spots.map((s) => s.home));
  const main: Record<string, string> = {}, places: Place[] = [];
  for (const s of old) if (cut.has(s.region)) {
    if (!main[s.region] || s.role === "center") main[s.region] = s.id;
    places.push([s.id, s.name, null, null, s.region, s.deposits as ResourceBag]);
  }
  for (const s of spots) places.push([s.id, s.name, s.kind, s.pos, s.home, deposits(s.id, s.kind, s.terrain)]);
  // The first cut left `parent` marks that point at districts long gone; the splitter only minds its own.
  const parents = new Map(world.regions.map((r) => [r.id, r.parent]));
  for (const r of world.regions) delete r.parent;
  const made = splitArea(world, { places, main, tag, keepInside: true, seed: 11 + Math.floor(roll(`${tag}${attempt}`) * 9000) });
  // A side road that ends a step from a town ends in it, or traffic would slip past the named junction.
  // Lanes that met it at the old spot move along; a move that would cut somebody off is taken back.
  const side = world.roads.filter((r) => r.id.startsWith(`road_${tag}_`));
  let islands = new CityGraph(world, content).components().length;
  for (const r of side) for (const k of [0, r.points.length - 1]) {
    const foot = r.points[k], town = world.settlements.find((s) => dist(s.pos, foot) <= 24);
    if (!town || dist(town.pos, foot) < .01) continue;
    const met = side.flatMap((o) => [0, o.points.length - 1].filter((e) => dist(o.points[e], foot) < 1).map((e) => ({ o, e, was: o.points[e] })));
    for (const { o, e } of met) o.points[e] = [...town.pos];
    const now = new CityGraph(world, content).components().length;
    if (now > islands) for (const { o, e, was } of met) o.points[e] = was;
    else islands = now;
  }
  const bySpot = new Map(spots.map((s) => [s.id, s]));
  const regionOf = new Map(world.settlements.map((s) => [s.region, s.id]));
  for (const r of world.regions) {
    const home = r.parent;
    if (!home) { if (parents.get(r.id)) r.parent = parents.get(r.id); continue; }
    r.parent = parents.get(home) ?? home;
    const spot = bySpot.get(regionOf.get(r.id)!), from = before.get(home)!;
    if (spot) (r.terrain = spot.terrain, r.note = spot.note);
    else { r.terrain = from.terrain; if (from.note) r.note = from.note; if (from.name) r.name = r.id === home ? from.name : r.name; }
  }
  return { ...made, tag, spots };
}

/** Lanes between neighbours far apart by road, and enough arms for every new crossroads. */
function lanes(world: WorldDef, zone: ZoneText, tag: string, fresh: Set<string>) {
  const inLand = new Set(world.regions.filter((r) => r.area === zone.id).map((r) => r.id));
  const here = world.settlements.filter((s) => inLand.has(s.region));
  const blocks = (world.features ?? []).filter((f) => !f.width && f.kind !== "ridge").concat(bays);
  let n = 0;
  const lane = (a: (typeof here)[0], b: (typeof here)[0], strict: boolean) => {
    const mid = round([(a.pos[0] + b.pos[0]) / 2 + (roll(a.id + b.id) - .5) * 20, (a.pos[1] + b.pos[1]) / 2 + (roll(b.id + a.id) - .5) * 20]);
    const at = (t: number): Vec2 => t < .5 ? [a.pos[0] + (mid[0] - a.pos[0]) * t * 2, a.pos[1] + (mid[1] - a.pos[1]) * t * 2] : [mid[0] + (b.pos[0] - mid[0]) * (t * 2 - 1), mid[1] + (b.pos[1] - mid[1]) * (t * 2 - 1)];
    const line = [...Array(13)].map((_, k) => at(k / 12));
    const homes = line.map((p) => world.regions.find((r) => inLand.has(r.id) && pointInRegion(world, r, p))?.id);
    // Straight from one cell into the other, off lakes, mountains and other roads.
    if (homes.some((h) => h !== a.region && h !== b.region) || line.some((p) => blocks.some((f) => pointInRing(p, f.points)))) return false;
    if (strict && line.slice(3, 10).some((p) => world.roads.some((r) => r.points.some((q, k) => k > 0 && distToSegment(p, r.points[k - 1], q) < 18)))) return false;
    world.roads.push({ id: `road_${tag}_lane_${++n}`, a: a.region, b: b.region, kind: "track", points: [a.pos, mid, b.pos] });
    return true;
  };
  let graph = new CityGraph(world, content);
  for (const s of here) if (s.kind === "crossroads" && fresh.has(s.id)) {
    const known = new Set(graph.neighbours(s.id).map((e) => e.to));
    for (const o of [...here].sort((a, b) => dist(a.pos, s.pos) - dist(b.pos, s.pos)).slice(1, 9)) {
      if (known.size >= 3) break;
      if (!known.has(o.id) && lane(s, o, false)) known.add(o.id);
    }
    if (known.size < 3) s.kind = "watchtower";
  }
  graph = new CityGraph(world, content);
  const used = new Set<string>();
  const pairs = here.flatMap((a, i) => here.slice(i + 1).map((b) => ({ a, b, d: dist(a.pos, b.pos) }))).filter((p) => p.d < 230).sort((p, q) => p.d - q.d);
  const limit = n + here.length / 4;
  for (const { a, b } of pairs) {
    if (n >= limit) break;
    if (used.has(a.id) || used.has(b.id) || graph.neighbours(a.id).some((e) => e.to === b.id) || graph.neighbours(a.id).length + graph.neighbours(b.id).length > 6) continue;
    if (lane(a, b, true)) (used.add(a.id), used.add(b.id));
  }
  return n;
}

for (const [file, sheets] of [["continent-1", ["eastern-north", "eastern-south"]], ["kalimdor", ["kalimdor"]]] as const) {
  const path = `public/data/worlds/${file}.json`;
  let world = migrateWorld(load(path));
  if (world.roads.some((r) => r.id.startsWith("road_d_"))) throw new Error(`${file}: already dense`);
  const start = world.dataVersion;
  bays = inlets[file] ?? [];
  for (const zone of sheets.flatMap((s) => readZones(`scripts/zones/dense/${s}.txt`))) {
    let error = "";
    for (let attempt = 0; ; attempt++) {
      if (attempt === 60) throw new Error(`${zone.name}: no clean cut (${error})`);
      const draft = structuredClone(world);
      let made: ReturnType<typeof densify>;
      try { made = densify(draft, zone, attempt); } catch (e) { error = String(e); if (/twice|unknown/.test(error)) throw e; continue; }
      const broken = validateWorld(draft).filter((i) => i.severity === "error");
      const wet = draft.roads.find((r) => r.kind !== "sea" && r.id.startsWith("road_d_") && r.points.some((p) => bays.some((b) => pointInRing(p, b.points))));
      if (wet) { error = `${wet.id} runs into a bay`; continue; }
      if (broken.length) { error = broken[0].message; continue; }
      const extra = lanes(draft, zone, made.tag, new Set(made.spots.map((s) => s.id)));
      world = draft;
      console.log(`${zone.name}: ${world.regions.filter((r) => r.area === zone.id).length} subregions, ${made.sideRoads} side roads, ${extra} lanes${attempt ? `, attempt ${attempt + 1}` : ""}`);
      break;
    }
  }
  world.dataVersion = start + 1;
  if (!process.argv.includes("--dry")) writeFileSync(path, JSON.stringify(world));
  console.log(`${file}: ${world.regions.length} subregions, ${world.roads.length} roads`);
}

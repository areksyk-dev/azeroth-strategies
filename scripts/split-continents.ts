/**
 * Splits the rest of the world the way Elwynn, Westfall and Duskwood were split (scripts/lib/splitArea.ts):
 * every region of the Eastern Kingdoms still empty or coarse, and all of Kalimdor (a world of its own).
 * The places, climates, roads, ridges, lakes, rare monsters and dungeons are written in scripts/zones/*.txt.
 *
 *   npx tsx scripts/split-continents.ts      # once: rewrites continent-1.json, writes kalimdor.json, adds to wilds.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { ResourceBag, Vec2, WorldDef } from "../src/core/data/types";
import type { DigStageDef, WildEventDef, WildsDef } from "../src/core/data/wilds";
import { distToSegment, pointInRegion, pointInRing, regionRings, bbox } from "../src/core/geo/geometry";
import { hashString } from "../src/core/geo/cities";
import { validateWorld } from "../src/core/data/validate";
import { kalimdorWorld } from "./lib/kalimdorOutline";
import { type Place, splitArea } from "./lib/splitArea";
import { readRoads, readZones, type DungeonText, type MonsterText, type RoadText, type ZoneText } from "./lib/zoneText";

const DATA = "public/data", ZONES = "scripts/zones";
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8"));
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const round = ([x, y]: Vec2): Vec2 => [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
const roll = (key: string) => (hashString(key) % 9973) / 9973;
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ------------------------------------------------------------------ resources: by kind, then the land adds its own
const KIND: Record<string, ResourceBag> = {
  capital: { gold: 5, goods: 3, manpower: 3, research: 2, unity: 2 }, major_site: { gold: 2, goods: 1, manpower: 2 },
  village: { food: 2, gold: 1 }, farm: { food: 3 }, lumber: { wood: 3 }, quarry: { stone: 3 }, mine: { ore: 3 },
  temple: { mana: 2, unity: 1 }, watchtower: { manpower: 2 }, ruins: { research: 1 }, port: { gold: 2, food: 2 }, camp: { food: 1 }, crossroads: {},
};
const LAND: Record<string, string[]> = {
  plains: ["food", "gold"], farmland: ["food", "goods"], forest: ["wood", "food"], hills: ["stone", "ore"], jungle: ["wood", "food"], marsh: ["food", "mana"],
  mountains: ["ore", "stone"], barren: ["stone", "ore"], blasted: ["stone", "mana"], tainted: ["wood", "mana"], redridge: ["food", "stone"], volcanic: ["ore", "stone"],
  snow: ["stone", "ore"], desert: ["gold", "stone"], savanna: ["food", "gold"], plague: ["mana", "research"], enchanted: ["wood", "mana"],
};
function deposits(id: string, kind: string, terrain: string): ResourceBag {
  if (kind === "crossroads") return {};
  const bag: ResourceBag = { ...KIND[kind] };
  const [first, second] = LAND[terrain] ?? ["food", "gold"];
  // Uneven on purpose: some places get nothing extra from the land, a few are rich.
  const r = roll(id);
  if (r > 0.25) bag[first] = (bag[first] ?? 0) + 1;
  if (r > 0.6) bag[second] = (bag[second] ?? 0) + 1;
  if (r > 0.88) bag[first] = (bag[first] ?? 0) + 2;
  return bag;
}

// ------------------------------------------------------------------ one region
interface Spot { id: string; pos: Vec2 }

function cut(world: WorldDef, zone: ZoneText, tag: string, names: Map<string, Spot>, attempt: number) {
  const area = world.areas.find((a) => a.id === zone.id)!;
  const districts = world.regions.filter((r) => r.area === zone.id);
  const [x0, y0, x1, y1] = bbox(districts.flatMap((r) => regionRings(world, r).flat()));
  const local = ([x, y]: Vec2): Vec2 => [x0 + (x1 - x0) * x / 100, y0 + (y1 - y0) * y / 100];
  const inside = (p: Vec2, margin: number) => {
    const home = districts.find((r) => pointInRegion(world, r, p));
    return !!home && [...Array(8)].every((_, k) => districts.some((r) => pointInRegion(world, r, [p[0] + margin * Math.cos(k * Math.PI / 4), p[1] + margin * Math.sin(k * Math.PI / 4)])));
  };
  const old = world.settlements.filter((s) => districts.some((r) => r.id === s.region));
  const taken: Vec2[] = old.map((s) => s.pos);
  const oldLakes = (world.features ?? []).filter((f) => f.kind === "lake" || f.kind === "lava").filter((f) => !f.width);
  // A place keeps its spot unless that lies in the sea, a lake, or on top of another place: then the nearest free one.
  function settle(want: Vec2): Vec2 {
    for (let r = 0; r < 400; r += 6) for (let k = 0; k < (r ? 24 : 1); k++) {
      const p = round([want[0] + r * Math.cos(k * Math.PI / 12), want[1] + r * Math.sin(k * Math.PI / 12)]);
      if (inside(p, 22) && taken.every((q) => dist(p, q) > (old.length ? 42 : 58)) && !oldLakes.some((f) => pointInRing(p, f.points))) return p;
    }
    throw new Error(`${zone.name}: no room near ${want}`);
  }
  const spots = zone.places.map((p) => {
    const want = p.absolute ? p.at : local(p.at), shift = Math.min(40, attempt * 2);
    const pos = settle([want[0] + shift * (roll(`${p.name}x${attempt}`) - 0.5), want[1] + shift * (roll(`${p.name}y${attempt}`) - 0.5)]);
    taken.push(pos);
    let id = `s_${slug(p.name)}`;
    if (world.settlements.some((s) => s.id === id) || names.has(p.name)) throw new Error(`${p.name} exists twice`);
    names.set(p.name, { id, pos });
    return { ...p, id, pos, district: districts.find((r) => pointInRegion(world, r, pos))!.id };
  });
  for (const s of old) names.set(s.name.replace(/’/g, "'"), { id: s.id, pos: s.pos });

  // Water and ridges first, so that lanes can go round the lakes.
  const features = (world.features ??= []);
  const wobble = (key: string, amount: number) => (roll(key) - 0.5) * 2 * amount;
  zone.lakes.forEach((l, i) => {
    const c = local(l.at), free = Math.min(...taken.map((p) => dist(p, c)));
    const r = Math.min((x1 - x0) * l.r / 100, free - 16);
    if (r < 12) throw new Error(`${zone.name}: no room for ${l.name}`);
    features.push({ id: `${tag}_lake_${i + 1}`, kind: "lake", name: l.name, points: [...Array(18)].map((_, k) => {
      const q = r * (1 + wobble(`${l.name}${k}`, 0.16)), t = k * Math.PI / 9;
      return round([c[0] + q * Math.cos(t), c[1] + q * 0.8 * Math.sin(t)]);
    }) });
  });
  const bend = (pts: Vec2[], key: string, amount: number): Vec2[] => pts.flatMap((p, i) => {
    if (!i) return [p];
    const a = pts[i - 1], len = dist(a, p), n = Math.max(1, Math.round(len / 55));
    return [...Array(n)].map((_, k): Vec2 => {
      const t = (k + 1) / n, off = k + 1 === n ? 0 : wobble(`${key}${i}${k}`, Math.min(amount, len * 0.12));
      return round([a[0] + (p[0] - a[0]) * t - (p[1] - a[1]) / len * off, a[1] + (p[1] - a[1]) * t + (p[0] - a[0]) / len * off]);
    });
  });
  zone.rivers.forEach((r, i) => features.push({ id: `${tag}_river_${i + 1}`, kind: "river", name: r.name, width: 9, points: bend(r.points.map(local), r.name, 16) }));
  zone.ridges.forEach((r, i) => {
    const line = bend(r.map(local), `${tag}${i}`, 14).filter((p) => inside(p, 6) && taken.every((q) => dist(p, q) > 46));
    if (line.length < 3) return;
    const side = (s: number) => line.map((p, k): Vec2 => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], len = dist(a, b) || 1;
      const w = (k === 0 || k === line.length - 1 ? 8 : 24 + wobble(`${tag}${i}${s}${k}`, 8)) * s;
      return round([p[0] - (b[1] - a[1]) / len * w, p[1] + (b[0] - a[0]) / len * w]);
    });
    features.push({ id: `${tag}_ridge_${i + 1}`, kind: "mountains", points: [...side(1), ...side(-1).reverse()] });
  });

  // Main roads before the cut: they decide where the side lanes start.
  layRoads(world, zone.roads, names, tag, (p) => districts.find((r) => pointInRegion(world, r, p))?.id);

  const places: Place[] = [
    ...old.map((s): Place => [s.id, s.name, null, null, s.region, s.deposits ?? deposits(s.id, s.kind, districts.find((r) => r.id === s.region)!.terrain)]),
    ...spots.map((s): Place => [s.id, s.name, s.kind, s.pos, s.district, deposits(s.id, s.kind, s.terrain)]),
  ];
  // Districts nobody was added to stay whole (the two islands of Stranglethorn).
  const main: Record<string, string> = {};
  for (const d of districts) {
    if (old.length && !spots.some((s) => s.district === d.id) && old.filter((s) => s.region === d.id).length < 2) continue;
    main[d.id] = old.find((s) => s.region === d.id && s.role === "center")?.id ?? spots.find((s) => s.district === d.id)!.id;
  }
  const made = splitArea(world, { places: places.filter((p) => main[p[4]]), main, tag, keepInside: true, seed: 7 + Math.floor(roll(`${tag}${attempt || ""}`) * 9000) });
  area.name = zone.name;
  area.climate = zone.climate;
  for (const e of zone.extra) world.areas.push({ id: e.id, name: e.name, continent: area.continent, climate: e.climate });
  for (const s of spots) {
    const r = world.regions.find((q) => q.id === world.settlements.find((t) => t.id === s.id)!.region)!;
    r.terrain = s.terrain;
    r.note = s.note;
    if (s.area) r.area = s.area;
  }
  return { name: zone.name, ...made };
}

// ------------------------------------------------------------------ roads between named places
function layRoads(world: WorldDef, list: RoadText[], names: Map<string, Spot>, tag: string, regionAt: (p: Vec2) => string | undefined) {
  const lakes = (world.features ?? []).filter((f) => (f.kind === "lake" || f.kind === "lava") && !f.width);
  const wetAt = (p: Vec2) => lakes.some((f) => pointInRing(p, f.points) && !(f.holes ?? []).some((h) => pointInRing(p, h)));
  let n = 0;
  for (const { kind, stops } of list) for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]].map((s) => {
      const hit = names.get(s);
      if (!hit) throw new Error(`road: unknown place ${s}`);
      return hit;
    });
    const len = dist(a.pos, b.pos), nx = -(b.pos[1] - a.pos[1]) / len, ny = (b.pos[0] - a.pos[0]) / len, steps = Math.max(2, Math.round(len / 60));
    // Try gentle curves first, wider ones when the line would leave the land or cross a lake.
    let best: { bad: number; points: Vec2[] } | undefined;
    const lean = roll(`${a.id}${b.id}`) - 0.5;
    for (const curve of [lean * 0.2, -lean * 0.2, 0.15, -0.15, 0.28, -0.28, 0.42, -0.42, 0.6, -0.6]) {
      const points = [...Array(steps + 1)].map((_, k): Vec2 => {
        const t = k / steps;
        const off = k === 0 || k === steps ? 0 : Math.sin(Math.PI * t) * curve * len + (roll(`${a.id}${b.id}${k}`) - 0.5) * Math.min(18, len * 0.1);
        return k === 0 ? a.pos : k === steps ? b.pos : round([a.pos[0] + (b.pos[0] - a.pos[0]) * t + nx * off, a.pos[1] + (b.pos[1] - a.pos[1]) * t + ny * off]);
      });
      let bad = 0;
      for (let k = 1; k < points.length; k++) for (let q = 0; q < 6; q++) {
        const p: Vec2 = [points[k - 1][0] + (points[k][0] - points[k - 1][0]) * q / 6, points[k - 1][1] + (points[k][1] - points[k - 1][1]) * q / 6];
        if (kind === "sea" ? false : wetAt(p) || !world.regions.some((r) => pointInRegion(world, r, p))) bad++;
      }
      if (!best || bad < best.bad) best = { bad, points };
      if (!bad) break;
    }
    if (best!.bad) console.log(`  ${tag}: ${stops[i - 1]} > ${stops[i]} leaves the land or crosses water (${best!.bad})`);
    world.roads.push({ id: `road_${tag}_main_${++n}`, a: regionAt(a.pos)!, b: regionAt(b.pos)!, kind, points: best!.points });
  }
  return n;
}

/** Short lanes between neighbours that are close on the map but far apart by road, so regions get loops. */
function addLoops(world: WorldDef, zone: ZoneText, tag: string) {
  const areas = new Set([zone.id, ...zone.extra.map((e) => e.id)]);
  const regions = world.regions.filter((r) => areas.has(r.area!) && r.parent);
  const here = world.settlements.filter((s) => regions.some((r) => r.id === s.region));
  const pairs = here.flatMap((a, i) => here.slice(i + 1).map((b) => ({ a, b, d: dist(a.pos, b.pos) }))).sort((p, q) => p.d - q.d);
  const lakes = (world.features ?? []).filter((f) => f.kind === "lake" || f.kind === "lava" || f.kind === "mountains").filter((f) => !f.width);
  const degree = new Map<string, number>();
  let n = 0;
  for (const { a, b, d } of pairs) {
    if (n >= here.length / 4 || d > 230) break;
    if ((degree.get(a.id) ?? 0) + (degree.get(b.id) ?? 0) > 0) continue;
    const mid: Vec2 = round([(a.pos[0] + b.pos[0]) / 2 + (roll(a.id + b.id) - 0.5) * 24, (a.pos[1] + b.pos[1]) / 2 + (roll(b.id + a.id) - 0.5) * 24]);
    const samples = [...Array(11)].map((_, k): Vec2 => k <= 5 ? [a.pos[0] + (mid[0] - a.pos[0]) * k / 5, a.pos[1] + (mid[1] - a.pos[1]) * k / 5] : [mid[0] + (b.pos[0] - mid[0]) * (k - 5) / 5, mid[1] + (b.pos[1] - mid[1]) * (k - 5) / 5]);
    if (samples.some((p) => lakes.some((f) => pointInRing(p, f.points)) || !world.regions.some((r) => pointInRegion(world, r, p)))) continue;
    // Only where no road runs already: the middle of the lane must lie away from every other road and place.
    if (samples.slice(3, 8).some((p) => world.roads.some((r) => r.points.some((q, k) => k > 0 && distToSegment(p, r.points[k - 1], q) < 24)))) continue;
    if (here.some((s) => s !== a && s !== b && distToSegment(s.pos, a.pos, b.pos) < 40)) continue;
    degree.set(a.id, 1);
    degree.set(b.id, 1);
    world.roads.push({ id: `road_${tag}_lane_${++n}`, a: a.region, b: b.region, kind: "track", points: [a.pos, mid, b.pos] });
  }
  return n;
}

// ------------------------------------------------------------------ rare monsters, events, dungeons
interface Themes { events: Record<string, (WildEventDef & { terrains?: string[] })[]>; dungeons: Record<string, [number, string, string, number, number, DigStageDef["effects"]][]> }
function addWilds(world: WorldDef, wilds: WildsDef, themes: Themes, monsters: MonsterText[], dungeons: DungeonText[], names: Map<string, Spot>) {
  const spot = (name: string) => {
    const hit = names.get(name);
    if (!hit) throw new Error(`wilds: unknown place ${name}`);
    return hit.id;
  };
  for (const m of monsters) {
    const city = spot(m.place);
    const terrain = world.regions.find((r) => r.id === world.settlements.find((s) => s.id === city)!.region)!.terrain;
    const land = themes.events.land.filter((e) => e.terrains!.includes(terrain)).map((e) => e.id);
    const own = (themes.events[m.kind] ?? []).map((e) => e.id);
    const events = [...own.slice(0, 2), ...land.slice(0, 2)];
    if (!events.length) throw new Error(`${m.name}: no events`);
    wilds.monsters.push({ id: `m_${slug(m.name)}`, name: m.name, kind: m.kind as never, city, hostile: m.hostile, strength: m.strength, description: m.text, events });
  }
  for (const d of dungeons) {
    const id = `d_${slug(d.name)}`, stages = themes.dungeons[d.theme];
    if (!stages) throw new Error(`${d.name}: no theme ${d.theme}`);
    // The deeper the lands lie from Elwynn, the tougher the raids.
    const power = 1 + roll(id) * 0.5;
    wilds.dungeons.push({ id, name: d.name, city: spot(d.place), description: d.text, level: 5, stories: 6, tags: [], value: 80, stages: stages.map(([phase, title, text, days, raid, effects], i) => ({
      id: `${id}_${i + 1}`, phase: phase as never, title, text, days, ...(raid ? { raid: Math.round(raid * power / 20) * 20 } : {}), effects,
    })) });
  }
}

function readMonsters(file: string): MonsterText[] {
  return readFileSync(file, "utf8").split("\n").filter((l) => l.trim() && !l.startsWith("#")).map((l) => {
    const [name, kind, strength, place, text] = l.slice(1).split("|");
    if (!text) throw new Error(l);
    return { name, kind, strength: +strength, place, text, hostile: l[0] === "!" };
  });
}

function build(world: WorldDef, zones: ZoneText[], links: string, prefix: string) {
  const names = new Map<string, Spot>(world.settlements.map((s) => [s.name.replace(/’/g, "'"), { id: s.id, pos: s.pos }]));
  // Bays and headlands can pinch a cell in two. Then the places of that region shift a little and it is cut again.
  const report = zones.map((z) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      const draft = structuredClone(world), spots = new Map(names);
      const made = cut(draft, z, `${prefix}_${slug(z.name)}`, spots, attempt);
      const broken = validateWorld(draft).filter((i) => i.severity === "error");
      if (broken.length) continue;
      Object.assign(world, draft);
      for (const [k, v] of spots) names.set(k, v);
      return made;
    }
    throw new Error(`${z.name}: no clean cut`);
  });
  const at = (p: Vec2) => world.regions.find((r) => pointInRegion(world, r, p))?.id;
  layRoads(world, readRoads(links), names, `${prefix}_link`, at);
  // Settlement regions are final now: the main roads point at them.
  zones.forEach((z, i) => console.log(`${report[i].name}: ${report[i].subregions} subregions, ${report[i].sideRoads} side roads, ${addLoops(world, z, `${prefix}_${slug(z.name)}`)} lanes`));
  return names;
}

const themes = load<Themes>(`${ZONES}/dungeon-themes.json`);
const wilds = load<WildsDef>(`${DATA}/content/wilds.json`);
const known = new Set(wilds.events.map((e) => e.id));
for (const list of Object.values(themes.events)) for (const { terrains: _, ...e } of list) if (!known.has(e.id)) (known.add(e.id), wilds.events.push(e));

const east = load<WorldDef>(`${DATA}/worlds/continent-1.json`);
if (east.areas.some((a) => a.climate)) throw new Error("already split");
east.name = east.continents[0].name = "Eastern Kingdoms";
const eastZones = ["eastern-north", "eastern-south", "eastern-cuts"].flatMap((f) => readZones(`${ZONES}/${f}.txt`));
const eastNames = build(east, eastZones, `${ZONES}/links-eastern.txt`, "ek");
const more = readMonsters(`${ZONES}/monsters.txt`);
addWilds(east, wilds, themes, [...eastZones.flatMap((z) => z.monsters), ...more.filter((m) => eastNames.has(m.place))], eastZones.flatMap((z) => z.dungeons), eastNames);

const west = kalimdorWorld();
const westZones = readZones(`${ZONES}/kalimdor.txt`).map((z) => ({ ...z, id: `a_${z.id}` }));
const westNames = build(west, westZones, `${ZONES}/links-kalimdor.txt`, "ka");
addWilds(west, wilds, themes, [...westZones.flatMap((z) => z.monsters), ...more.filter((m) => !eastNames.has(m.place))], westZones.flatMap((z) => z.dungeons), westNames);

writeFileSync(`${DATA}/worlds/continent-1.json`, JSON.stringify(east));
writeFileSync(`${DATA}/worlds/kalimdor.json`, JSON.stringify(west));
writeFileSync(`${DATA}/content/wilds.json`, JSON.stringify(wilds, null, 2) + "\n");
console.log(`Eastern Kingdoms ${east.regions.length} subregions, Kalimdor ${west.regions.length}; ${wilds.monsters.length} rare monsters, ${wilds.dungeons.length} dungeons, ${wilds.events.length} events`);

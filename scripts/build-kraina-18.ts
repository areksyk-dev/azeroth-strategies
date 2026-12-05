/**
 * Builds the first test map, Kraina 18, from Arek's painted map picture.
 *   npx tsx scripts/build-kraina-18.ts <map.jpg> <legend.csv>
 * Writes public/data/worlds/kraina-18.json and public/data/scenarios/kraina-18.json.
 * The picture itself is not kept in the repository.
 *
 * Steps (the recipe for every next region):
 *  1. import the picture in legend mode (subregions, rivers, lakes, mountains, roads, dots);
 *  2. name the settlements from the labels on the picture (table below);
 *  3. add what the picture shows but the importer cannot see (a lake painted over in the region colour);
 *  4. validate and write the world and the scenario.
 */
import { readFileSync, writeFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { importImage, traceMask } from "../src/editor/importImage";
import { validateScenario, validateWorld } from "../src/core/data/validate";
import { bbox, pointInRegion, pointInRing, regionRings } from "../src/core/geo/geometry";
import { ellipse, offsetLine, outlineRun, roundPts, scaleAbout, smoothLine } from "../src/core/geo/shapes";
import type { ContentDef, FeatureDef, RoadDef, ScenarioDef, Vec2 } from "../src/core/data/types";

const [imgPath, csvPath] = process.argv.slice(2);
if (!imgPath || !csvPath) throw new Error("użycie: build-kraina-18 <mapa.jpg> <legenda.csv>");
const buf = readFileSync(imgPath);
const img = /\.jpe?g$/i.test(imgPath) ? jpeg.decode(buf, { useTArray: true, formatAsRGBA: true }) : PNG.sync.read(buf);
const { world, report } = importImage(img, {
  csv: readFileSync(csvPath, "utf8"),
  areaName: "Kraina 18",
  continentName: "Kontynent 1",
  worldName: "Kontynent 1 – Kraina 18",
  worldId: "kraina-18",
});
console.log(report);

// 2. Settlement names from the labels on the picture; kinds are a first guess.
const names: [number, number, string, string][] = [
  [621, 241, "Opactwo", "temple"],
  [325, 278, "Stormwind", "capital"],
  [620, 352, "Northshire", "village"],
  [420, 381, "Brama", "watchtower"],
  [937, 414, "Stone Cairn Lake", "village"],
  [546, 509, "Goldshire", "village"],
  [1093, 527, "Eastvale Logging Camp", "lumber"],
  [771, 550, "Tower of Azora", "watchtower"],
  [312, 600, "Westbrook Garrison", "watchtower"],
  [368, 606, "Stonefield Farm", "farm"],
  [959, 622, "Brackwell Pumpkin Patch", "farm"],
  [537, 668, "Maclure Vineyards", "farm"],
];
for (const s of world.settlements) {
  const n = names.find(([x, y]) => Math.hypot(x - s.pos[0], y - s.pos[1]) < 12);
  if (!n) throw new Error(`Osada bez nazwy w ${s.pos}`);
  [, , s.name, s.kind] = n;
  s.id = "s_" + n[2].toLowerCase().replace(/[^a-z0-9]+/g, "_");
}
const missing = names.filter((n) => !world.settlements.some((s) => s.name === n[2]));
if (missing.length) console.warn("Nie znaleziono kropek:", missing.map((n) => n[2]));

// 3. The lake in Stone Cairn Lake is painted in the region colour, a shade darker.
{
  const W = img.width, H = img.height;
  const region = world.regions.find((r) => r.id === "r_stone_cairn_lake")!;
  const [x0, y0, x1, y1] = bbox(regionRings(world, region).flat()).map(Math.round);
  const lum = (x: number, y: number) => (img.data[(y * W + x) * 4] + img.data[(y * W + x) * 4 + 1] + img.data[(y * W + x) * 4 + 2]) / 3;
  const inside = new Uint8Array(W * H);
  const values: number[] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (pointInRegion(world, region, [x + 0.5, y + 0.5])) (inside[y * W + x] = 1), values.push(lum(x, y));
  values.sort((a, b) => a - b);
  const median = values[values.length >> 1];
  let m = new Uint8Array(W * H);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside[y * W + x] && lum(x, y) < median * 0.95) m[y * W + x] = 1;
  const morph = (src: Uint8Array, r: number, grow: boolean) => {
    const out = new Uint8Array(W * H);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        let hit = !grow;
        for (let dy = -r; dy <= r && hit !== grow; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const v = src[Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))];
            if (grow ? v : !v) {
              hit = grow;
              break;
            }
          }
        out[y * W + x] = hit ? 1 : 0;
      }
    return out;
  };
  m = morph(morph(m, 6, true), 6, false); // close the darker rim and spots into one area
  m = morph(morph(m, 6, false), 6, true); // open: drop thin shading
  // Keep the largest such area, with its holes filled.
  const comp = new Int32Array(W * H).fill(-1);
  let best = -1, bestN = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const s0 = y * W + x;
      if (!m[s0] || comp[s0] >= 0) continue;
      const stack = [s0];
      comp[s0] = s0;
      let n = 0;
      while (stack.length) {
        const i = stack.pop()!;
        n++;
        for (const j of [i - 1, i + 1, i - W, i + W]) if (m[j] && comp[j] < 0) (comp[j] = s0), stack.push(j);
      }
      if (n > bestN) (bestN = n), (best = s0);
    }
  const keep = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (comp[i] === best) keep[i] = 1;
  for (let i = 0; i < W * H; i++) keep[i] &= inside[i];
  const outline = traceMask(keep, W, H, 200, 1.5)[0];
  if (outline) {
    // Water bits the importer found inside this lake (a label halo) are part of it.
    const ring = outline as Vec2[];
    const centre = (pts: Vec2[]): Vec2 => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    world.features = (world.features ?? []).filter((f) => f.kind === "mountains" || !pointInRing(centre(f.points), ring));
    world.features.push({ id: "lake_stone_cairn", kind: "lake", points: ring });
  }
  else console.warn("Nie znaleziono jeziora w Stone Cairn Lake");
}

// 5. Arek's corrections (2026-12-05): what the picture means, beyond what the importer reads.
{
  const centre = (pts: Vec2[]): Vec2 => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  const region = (id: string) => world.regions.find((r) => r.id === id)!;
  const feats = world.features ?? [];
  // Keep the importer's mountains in the north and east, and the Goldshire lake. Rivers are drawn by hand
  // below; the band at the bottom and left of the map is a river to the next regions, not mountains.
  const goldLake = feats
    .filter((f) => f.kind === "lake" && pointInRegion(world, region("r_goldshire"), centre(f.points)))
    .sort((a, b) => b.points.length - a.points.length)[0];
  const kept: FeatureDef[] = feats.filter((f) => f.kind === "mountains" && centre(f.points)[1] < 540);
  if (goldLake) kept.push({ ...goldLake, id: "lake_goldshire", name: "Jezioro Goldshire" });
  const stone = feats.find((f) => f.id === "lake_stone_cairn");

  /** A river running just outside a subregion's outline, on the edges `keep` accepts. */
  const along = (rid: string, keep: Parameters<typeof outlineRun>[2], gap: number, reverse = false) => {
    let run = outlineRun(world, rid, keep);
    if (reverse) run = [...run].reverse();
    if (run.length < 2) throw new Error(`Brak granicy dla rzeki przy ${rid}`);
    let line = offsetLine(run, gap);
    // Offset away from the subregion: flip if the middle of the line falls inside it.
    if (pointInRegion(world, region(rid), line[line.length >> 1])) line = offsetLine(run, -gap);
    return line;
  };
  const river = (id: string, name: string, pts: Vec2[], width: number): FeatureDef => ({ id, kind: "river", name, width, points: roundPts(smoothLine(pts, 3)) });

  // Around Northshire: from the tower in the north-west, along the top and east side, down into the Goldshire lake.
  const nsRun = along("r_northshire", (a, b, o) => o.length === 1 && Math.min(a[1], b[1]) < 340 && Math.max(a[0], b[0]) > 560, 6);
  const nsLine = nsRun[0][0] < nsRun[nsRun.length - 1][0] ? nsRun : [...nsRun].reverse();
  const toLake: Vec2[] = [[694, 335], [684, 370], [668, 400], [646, 425], [630, 452], [626, 478]];
  kept.push(river("river_northshire", "Rzeka Northshire", [...nsLine.filter((p) => p[1] < 330), ...toLake], 9));

  // Between Westbrook and Goldshire, from a small lake in the north down to the border river in the south.
  // Run it a little inside Westbrook, so Stonefield Farm stays on the Goldshire bank.
  const wb = outlineRun(world, "r_westbrook", (_a, _b, o) => o.includes("r_goldshire"));
  let wbShift = offsetLine(wb, 6);
  if (!pointInRegion(world, region("r_westbrook"), wbShift[wbShift.length >> 1])) wbShift = offsetLine(wb, -6);
  const wbLine = wbShift[0][1] < wbShift[wbShift.length - 1][1] ? wbShift : [...wbShift].reverse();
  const pondC: Vec2 = [wbLine[0][0] + 4, wbLine[0][1] - 12];
  kept.push({ id: "lake_westbrook", kind: "lake", name: "Stawek Westbrook", points: roundPts(ellipse(pondC, 16, 10, 18)) });
  kept.push(river("river_westbrook", "Rzeka Westbrook", [pondC, ...wbLine], 8));

  // West of Westbrook: a river towards the next region, crossed by a bridge.
  const west = along("r_westbrook", (a, b, o) => o.length === 1 && Math.min(a[0], b[0]) > 212 && Math.max(a[0], b[0]) < 318 && (a[1] + b[1]) / 2 > 535, 6);
  const westLine = west[0][1] < west[west.length - 1][1] ? west : [...west].reverse();
  kept.push(river("river_west", "Rzeka Zachodnia", westLine, 9));

  // Along the bottom: the river between this region and the next one to the south.
  const south = (rid: string, minX: number) =>
    along(rid, (a, b, o) => o.length === 1 && (a[1] + b[1]) / 2 > 600 && Math.min(a[0], b[0]) > minX, 7);
  const byX = (l: Vec2[]) => (l[0][0] < l[l.length - 1][0] ? l : [...l].reverse());
  const southLine = [...byX(south("r_goldshire", 365)), ...byX(south("r_tower_of_azora", 0))];
  kept.push(river("river_south", "Rzeka Graniczna", [[wbLine[wbLine.length - 1][0], wbLine[wbLine.length - 1][1] + 4], ...southLine], 11));

  // Stone Cairn Lake: the lake is a ring, the town stands on the island in the middle.
  if (stone) {
    const c = centre(stone.points);
    const town = world.settlements.find((s) => s.id === "s_stone_cairn_lake")!;
    const shore = town.pos;
    // The old dot marks the landing on the shore: shrink the traced lake so that the landing is on dry land.
    const dir: Vec2 = [shore[0] - c[0], shore[1] - c[1]];
    const dist = Math.hypot(...dir);
    let edge = dist;
    for (let t = 0; t <= 2; t += 0.005) if (pointInRing([c[0] + dir[0] * t, c[1] + dir[1] * t], stone.points)) edge = dist * t;
    const outer = roundPts(scaleAbout(stone.points, c, Math.min(1, (dist - 5) / edge)));
    const island = roundPts(scaleAbout(stone.points, c, 0.55));
    kept.push({ ...stone, points: outer, name: "Jezioro Stone Cairn", holes: [island] });
    // The subregion's name goes on the dry land north of the lake.
    region("r_stone_cairn_lake").label = [880, 302];
    town.pos = [Math.round(c[0]), Math.round(c[1])];
    // Bridge from the old landing on the shore over the water, then a road to the town.
    const steps = 40;
    let landing: Vec2 = town.pos;
    for (let i = 0; i <= steps; i++) {
      const p: Vec2 = [shore[0] + ((town.pos[0] - shore[0]) * i) / steps, shore[1] + ((town.pos[1] - shore[1]) * i) / steps];
      if (pointInRing(p, island)) {
        landing = [Math.round(p[0]), Math.round(p[1])];
        break;
      }
    }
    const local = (id: string, kind: string, points: Vec2[]): RoadDef => ({ id, a: "r_stone_cairn_lake", b: "r_stone_cairn_lake", kind, points });
    world.roads.push(local("road_stone_cairn_bridge", "bridge", [shore, landing]), local("road_stone_cairn_island", "road", [landing, town.pos]));
    // The river out of the lake, along the road south, into the border river by Brackwell Pumpkin Patch.
    const outlet: Vec2[] = [[1014, 456], [1020, 478], [1034, 502], [1044, 528], [1036, 556], [1022, 580], [1015, 604], [1020, 628], [1026, 652]];
    // Start it right at the lake shore.
    const source = outer.reduce((b, p) => (Math.hypot(p[0] - outlet[0][0], p[1] - outlet[0][1]) < Math.hypot(b[0] - outlet[0][0], b[1] - outlet[0][1]) ? p : b));
    kept.push(river("river_stone_cairn", "Strumień Stone Cairn", [[source[0], source[1] - 3], ...outlet.filter((p) => p[1] > source[1] + 4)], 6));
  }

  // West of Westbrook Garrison the road crosses the river on a bridge; the far bank is the next region (not built yet).
  {
    const g = world.settlements.find((s) => s.id === "s_westbrook_garrison")!;
    const y = g.pos[1];
    const riverX = westLine.reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best))[0];
    const mk = (id: string, kind: string, points: Vec2[]): RoadDef => ({ id, a: "r_westbrook", b: "r_westbrook", kind, points });
    world.roads.push(
      mk("road_westbrook_west", "highway", [g.pos, [riverX + 12, y]]),
      mk("road_westbrook_bridge", "bridge", [[riverX + 12, y], [riverX - 12, y]]),
    );
  }
  // The highway east of Tower of Azora runs on to the edge of the map, towards the next region.
  world.roads.push({
    id: "road_east_edge",
    a: "r_tower_of_azora",
    b: "r_tower_of_azora",
    kind: "highway",
    points: [[1046, 557.5], [1100, 566], [1150, 567], [1200, 563], [1250, 557], [1300, 553], [1330, 552]],
  });
  world.features = kept;
}

// 4. Validate and write.
const content: ContentDef = JSON.parse(readFileSync("public/data/content/base.json", "utf8"));
const issues = validateWorld(world, content);
for (const i of issues) console.log(i.severity, i.message);
writeFileSync("public/data/worlds/kraina-18.json", JSON.stringify(world, null, 1));
const res = (gold: number, food: number, wood: number, stone: number, influence: number, manpower: number) => ({ gold, food, wood, stone, ore: 0, alloys: 0, goods: 0, mana: 0, research: 0, unity: 0, influence, manpower });
const scenario: ScenarioDef = {
  schemaVersion: 1,
  id: "kraina-18-1",
  name: "Kraina 18: pierwsza mapa testowa",
  world: "kraina-18",
  startDate: { year: 1, month: 1, day: 1 },
  seed: 1337,
  playerFaction: "f_crown",
  factions: [
    { id: "f_crown", name: "Korona", adjective: "koronny", color: "#2f5fa8", playable: true, ai: "none", capital: "r_stormwind", regions: ["r_stormwind"], resources: res(150, 100, 80, 60, 100, 50) },
    { id: "f_bandits", name: "Rozbójnicy", adjective: "rozbójniczy", color: "#8a2f2f", playable: true, ai: "expander", capital: "r_westbrook", regions: ["r_westbrook"], resources: res(80, 40, 40, 0, 60, 30) },
    { id: "f_hills", name: "Klan ze wzgórz", adjective: "klanowy", color: "#7a5a2a", playable: true, ai: "expander", capital: "r_stone_cairn_lake", regions: ["r_stone_cairn_lake"], resources: res(80, 40, 20, 60, 60, 30) },
  ],
};
for (const i of validateScenario(scenario, world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/scenarios/kraina-18.json", JSON.stringify(scenario, null, 2) + "\n");
console.log(`podregiony ${world.regions.length}, osady ${world.settlements.length}, drogi ${world.roads.length}, obiekty ${world.features?.length ?? 0}`);

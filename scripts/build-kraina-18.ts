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
import { ellipse, offsetLine, outlineRun, pushBorder, roundPts, scaleAbout, smoothLine } from "../src/core/geo/shapes";
import { addRoads, RegionLocator, splitIntoRoads } from "../src/core/geo/roads";
import type { ContentDef, FeatureDef, RoadDef, ScenarioDef, SettlementRole, SketchDef, Vec2 } from "../src/core/data/types";

const [imgPath, csvPath] = process.argv.slice(2);
if (!imgPath || !csvPath) throw new Error("użycie: build-kraina-18 <mapa.jpg> <legenda.csv>");
const buf = readFileSync(imgPath);
const img = /\.jpe?g$/i.test(imgPath) ? jpeg.decode(buf, { useTArray: true, formatAsRGBA: true }) : PNG.sync.read(buf);
// 1a. Arek's corrections to the territory, applied to the region labels of the picture (ink, rivers and
//     the rest stay): the southern band is part of Eastvale, Tower of Azora lies in Goldshire, and
//     Goldshire reaches along the dashed road up to Stone Cairn Lake.
const relabel = (color: Int32Array, W: number, H: number) => {
  const BLUE = 0x2988b9, PINK = 0xe91e63, TEAL = 0x1abc9c;
  const tower = [772.7, 550.4];
  // Goldshire's strip runs east of the dashed road from Tower of Azora up to the lake: x limit per row.
  const edge: [number, number][] = [[400, 960], [420, 960], [440, 905], [460, 872], [480, 852], [500, 840], [560, 830]];
  const lobeEdge = (y: number) => {
    if (y <= edge[0][0]) return edge[0][1];
    for (let i = 1; i < edge.length; i++) {
      if (y <= edge[i][0]) return edge[i - 1][1] + ((edge[i][1] - edge[i - 1][1]) * (y - edge[i - 1][0])) / (edge[i][0] - edge[i - 1][0]);
    }
    return edge[edge.length - 1][1];
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = color[y * W + x];
      if (c !== PINK && c !== TEAL) continue;
      const nearTower = Math.hypot(x - tower[0], y - tower[1]) < 55;
      const westLobe = c === PINK && y < 560 && x < lobeEdge(y); // Eastvale's western lobe along the road to Stone Cairn Lake
      color[y * W + x] = nearTower || westLobe ? BLUE : PINK; // the southern band and Eastvale are one subregion
    }
  }
};
const { world, report } = importImage(img, {
  relabel,
  csv: readFileSync(csvPath, "utf8"),
  areaName: "Region 18",
  continentName: "Continent 1",
  worldName: "Elwynn Forest",
  worldId: "kraina-18",
});
world.areas[0].name = world.name;
console.log(report);

// 2. Settlement names from the labels on the picture; kinds are a first guess.
//    Each subregion has one main town ("center"); the other places are sites for sub-outposts.
const names: [number, number, string, string, SettlementRole, string][] = [
  [621, 241, "Abbey", "temple", "site", "r_northshire"],
  [325, 278, "Stormwind", "capital", "center", "r_stormwind"],
  [620, 352, "Northshire", "village", "center", "r_northshire"],
  [420, 381, "Gate", "watchtower", "site", "r_goldshire"],
  [937, 414, "Stone Cairn Lake", "village", "center", "r_stone_cairn_lake"],
  [546, 509, "Goldshire", "village", "center", "r_goldshire"],
  [1093, 527, "Eastvale Logging Camp", "lumber", "center", "r_eastvale"],
  [771, 550, "Tower of Azora", "watchtower", "site", "r_goldshire"],
  [312, 600, "Westbrook Garrison", "watchtower", "center", "r_westbrook"],
  [368, 606, "Stonefield Farm", "farm", "site", "r_goldshire"],
  [959, 622, "Brackwell Pumpkin Patch", "farm", "site", "r_eastvale"],
  [537, 668, "Maclure Vineyards", "farm", "site", "r_goldshire"],
];
for (const s of world.settlements) {
  const n = names.find(([x, y]) => Math.hypot(x - s.pos[0], y - s.pos[1]) < 12);
  if (!n) throw new Error(`Osada bez nazwy w ${s.pos}`);
  [, , s.name, s.kind, s.role] = n;
  s.id = "s_" + n[2].toLowerCase().replace(/[^a-z0-9]+/g, "_");
  // A town drawn right on a border belongs to the subregion named on the map:
  // move the border a little rather than the town.
  const want = n[5];
  if (s.region !== want) {
    const moved = pushBorder(world, want, s.region, s.pos, 9);
    console.log(`Granica ${want} / ${s.region} przesunięta przy ${s.name} (${moved} wierzchołków)`);
    s.region = want;
  }
}
const missing = names.filter((n) => !world.settlements.some((s) => s.name === n[2]));
if (missing.length) console.warn("Nie znaleziono kropek:", missing.map((n) => n[2]));
const abbey = world.settlements.find((s) => s.id === "s_abbey");
if (abbey) abbey.name = "Northshire Abbey";
// The little tower south of the logging camp is not a dot on the picture; Arek named it Eastvale Garrison.
world.settlements.push({ id: "s_eastvale_garrison", name: "Eastvale Garrison", kind: "watchtower", region: "r_eastvale", pos: [1178, 622], role: "site" });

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
  if (goldLake) kept.push({ ...goldLake, id: "lake_goldshire", name: "Goldshire Lake" });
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
  kept.push(river("river_northshire", "Northshire River", [...nsLine.filter((p) => p[1] < 330), ...toLake], 9));

  // Between Westbrook and Goldshire, from a small lake in the north down to the border river in the south.
  // Run it a little inside Westbrook, so Stonefield Farm stays on the Goldshire bank.
  const wb = outlineRun(world, "r_westbrook", (_a, _b, o) => o.includes("r_goldshire"));
  let wbShift = offsetLine(wb, 6);
  if (!pointInRegion(world, region("r_westbrook"), wbShift[wbShift.length >> 1])) wbShift = offsetLine(wb, -6);
  const wbLine = wbShift[0][1] < wbShift[wbShift.length - 1][1] ? wbShift : [...wbShift].reverse();
  const pondC: Vec2 = [wbLine[0][0] + 4, wbLine[0][1] - 12];
  kept.push({ id: "lake_westbrook", kind: "lake", name: "Westbrook Pond", points: roundPts(ellipse(pondC, 16, 10, 18)) });
  kept.push(river("river_westbrook", "Westbrook River", [pondC, ...wbLine], 8));

  // West of Westbrook: a river towards the next region, crossed by a bridge.
  const west = along("r_westbrook", (a, b, o) => o.length === 1 && Math.min(a[0], b[0]) > 212 && Math.max(a[0], b[0]) < 318 && (a[1] + b[1]) / 2 > 535, 6);
  const westLine = west[0][1] < west[west.length - 1][1] ? west : [...west].reverse();
  kept.push(river("river_west", "West River", westLine, 9));

  // Along the bottom: the river between this region and the next one to the south.
  const south = (rid: string, minX: number) =>
    along(rid, (a, b, o) => o.length === 1 && (a[1] + b[1]) / 2 > 600 && Math.min(a[0], b[0]) > minX, 7);
  const byX = (l: Vec2[]) => (l[0][0] < l[l.length - 1][0] ? l : [...l].reverse());
  const southLine = [...byX(south("r_goldshire", 365)), ...byX(south("r_eastvale", 0))];
  kept.push(river("river_south", "Border River", [[wbLine[wbLine.length - 1][0], wbLine[wbLine.length - 1][1] + 4], ...southLine], 11));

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
    kept.push({ ...stone, points: outer, name: "Stone Cairn Lake", holes: [island] });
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
    kept.push(river("river_stone_cairn", "Stone Cairn Stream", [[source[0], source[1] - 3], ...outlet.filter((p) => p[1] > source[1] + 4)], 6));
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
  world.features = kept;
}

// 6. Roads: the importer follows the ink, this fixes what it read wrong, then joins roads
//    through sites, so a road runs from main town to main town and a site lies on the way.
{
  const near = (p: Vec2, q: Vec2, d = 4) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
  const town = (id: string) => world.settlements.find((s) => s.id === id)!.pos;
  const ends = (r: RoadDef) => [r.points[0], r.points[r.points.length - 1]];
  const locator = new RegionLocator(world);
  const regionAt = (p: Vec2, fallback: string) => locator.at(p)?.id ?? fallback;
  // Borders moved in step 2: recompute which subregions each road joins.
  for (const r of world.roads) {
    r.a = regionAt(r.points[0], r.a);
    r.b = regionAt(r.points[r.points.length - 1], r.b);
  }
  const brackwell = town("s_brackwell_pumpkin_patch"), camp = town("s_eastvale_logging_camp");
  // The solid road from Stone Cairn Lake runs south past Brackwell to the river, not into the farm,
  // and the camp has only the dashed road; drop the solid pieces read into those two places.
  world.roads = world.roads.filter((r) => !(r.kind === "highway" && ends(r).some((e) => near(e, brackwell) || near(e, camp))));
  // The dashed road from the camp ends at Brackwell (the importer ran it on to Tower of Azora).
  for (const r of world.roads) {
    if (r.kind !== "road" || !ends(r).some((e) => near(e, camp)) || !r.points.some((p) => near(p, brackwell, 20))) continue;
    if (!near(r.points[0], camp)) r.points.reverse();
    const i = r.points.findIndex((p) => near(p, brackwell, 20));
    r.points = [...r.points.slice(0, i), brackwell];
    r.a = regionAt(r.points[0], r.a);
    r.b = regionAt(brackwell, r.b);
  }
  const add = (kind: string, pts: Vec2[]) => addRoads(world, splitIntoRoads(world, pts, kind, locator));
  // The east-west highway between the Stone Cairn road and the eastern edge, and the camp road.
  // The main road from Tower of Azora leads straight into the logging camp, and from there on east, to the next
  // region; a second highway comes down from Stone Cairn Lake and meets it at the crossroads.
  add("highway", [[771.2, 550], [788, 553], [812, 561], [848, 569], [872, 572], [896, 566], [920, 551], [944, 546], [968, 555], [1004, 557], [1018, 556], [1046, 559], [1070, 545], camp]);
  // From the camp the highway runs on east to the border of the subregion (the edge of the map).
  {
    let xEnd = 1300;
    for (let x = 1300; x <= 1370; x++) if (locator.at([x, 553])) xEnd = x;
    world.roads.push({
      id: "road_east_edge",
      a: "r_eastvale",
      b: "r_eastvale",
      kind: "highway",
      points: [camp, [1115, 548], [1140, 566], [1172, 573], [1208, 569], [1244, 569], [1268, 567], [1292, 554], [1330, 553], [xEnd - 2, 553]],
    });
    // A side road from the camp to the little tower in the south of Eastvale.
    world.roads.push({ id: "road_eastvale_garrison", a: "r_eastvale", b: "r_eastvale", kind: "road", points: [camp, [1110, 550], [1138, 582], [1162, 606], [1178, 622]] });
  }
  add("highway", [[937.1, 414.1], [975, 455], [1010, 490], [1030, 530], [1018, 556]]);
  // South from the crossroads to the border river (towards the third region), with a bridge.
  const south: Vec2[] = [[1018, 556], [1000, 572], [996, 590], [1004, 610], [1016, 630], [1022, 645]];
  world.roads.push({ id: "road_south_edge", a: "r_eastvale", b: "r_eastvale", kind: "highway", points: south });
  world.roads.push({ id: "road_south_bridge", a: "r_eastvale", b: "r_eastvale", kind: "bridge", points: [[1022, 645], [1027, 672]] });

  // Join two roads of one kind that meet at a site into one road through it.
  // Tower of Azora is a junction of several roads, not a stop on one: nothing is joined there.
  for (const s of world.settlements.filter((x) => x.role === "site" && x.id !== "s_tower_of_azora")) {
    for (const kind of ["highway", "road"]) {
      const at = world.roads.filter((r) => r.kind === kind && ends(r).some((e) => near(e, s.pos)));
      if (at.length !== 2) continue;
      const [r1, r2] = at;
      const p1 = near(r1.points[r1.points.length - 1], s.pos) ? r1.points : [...r1.points].reverse();
      const p2 = near(r2.points[0], s.pos) ? r2.points : [...r2.points].reverse();
      const points = [...p1, ...p2.slice(1)];
      const joined: RoadDef = { id: r1.id, a: regionAt(points[0], r1.a), b: regionAt(points[points.length - 1], r2.b), kind, points };
      world.roads = world.roads.filter((r) => r !== r1 && r !== r2);
      world.roads.push(joined);
      console.log(`Droga przez ${s.name}: ${joined.a} – ${joined.b}`);
    }
  }
  // Join the pieces the importer cut at every border wiggle (two roads of one kind meeting where
  // there is no town), so a road's length, and so its travel time, runs from town to town.
  // A join that would hide a crossing between two subregions (both ends in one) is skipped.
  const passThrough = (e: Vec2, kind: string) => {
    if (world.settlements.some((s) => near(s.pos, e))) return null;
    const at = world.roads.filter((r) => ends(r).some((q) => near(q, e, 1)));
    return at.length === 2 && at.every((r) => r.kind === kind) ? at : null;
  };
  const done = new Set<RoadDef>();
  for (const start of [...world.roads]) {
    if (done.has(start)) continue;
    // Walk both ways from this piece through junctions where only it and one more piece meet.
    let chain: RoadDef[] = [start];
    let points = [...start.points];
    for (const forward of [true, false]) {
      for (;;) {
        const e = forward ? points[points.length - 1] : points[0];
        const at = passThrough(e, start.kind);
        const next = at?.find((r) => !chain.includes(r));
        if (!next) break;
        const np = near(next.points[0], e, 1) ? next.points : [...next.points].reverse();
        if (forward) {
          points = [...points, ...np.slice(1)];
          chain = [...chain, next];
        } else {
          points = [...[...np].reverse().slice(0, -1), ...points];
          chain = [next, ...chain];
        }
      }
    }
    chain.forEach((r) => done.add(r));
    if (chain.length < 2) continue;
    // Pieces in travel order, each oriented along the chain.
    const oriented: Vec2[][] = [];
    let cur = points[0];
    for (const r of chain) {
      const p = near(r.points[0], cur, 1) ? r.points : [...r.points].reverse();
      oriented.push(p);
      cur = p[p.length - 1];
    }
    const join = (parts: Vec2[][]): RoadDef | null => {
      const pts = parts.reduce<Vec2[]>((acc, p) => (acc.length ? [...acc, ...p.slice(1)] : [...p]), []);
      const a = regionAt(pts[0], ""), b = regionAt(pts[pts.length - 1], "");
      return a && b && a !== b ? { id: "", a, b, kind: start.kind, points: pts } : null;
    };
    // One road for the whole chain, or two if one would hide a crossing (both ends in one subregion).
    let merged: RoadDef[] | null = null;
    const whole = join(oriented);
    if (whole || chain.every((r) => r.a === r.b)) merged = [whole ?? { id: "", a: chain[0].a, b: chain[0].a, kind: start.kind, points }];
    else
      for (let k = oriented.length - 1; k >= 1 && !merged; k--) {
        const x = join(oriented.slice(0, k)), y = join(oriented.slice(k));
        if (x && y) merged = [x, y];
      }
    if (!merged) continue;
    world.roads = world.roads.filter((r) => !chain.includes(r));
    merged.forEach((m, i) => world.roads.push({ ...m, id: chain[i === 0 ? 0 : chain.length - 1].id }));
  }
  world.roads.sort((x, y) => x.id.localeCompare(y.id, "en", { numeric: true }));
}

// 7. What the picture only sketches faintly: fields, vineyards, little buildings and escarpments.
//    Read off the picture by eye (positions in picture pixels); the game draws them very lightly.
{
  const sk = (kind: SketchDef["kind"], x: number, y: number, size?: number, angle?: number): Omit<SketchDef, "id"> => ({ kind, pos: [x, y], size, angle });
  const list: Omit<SketchDef, "id">[] = [
    // Farmland by the farms.
    sk("field", 421, 665, 46, -8),
    sk("vineyard", 541, 662, 50, 8),
    sk("field", 925, 605, 50, -14),
    // Towers, camp and chapel drawn on the picture.
    sk("tower", 861, 540, 30),
    sk("camp", 1173, 507, 30),
    sk("hut", 1065, 524, 16),
    sk("temple", 634, 306, 28),
    sk("fort", 318, 566, 30),
    sk("tower", 299, 628, 20),
    sk("tower", 384, 392, 22),
    sk("tower", 463, 376, 22),
    sk("fort", 560, 128, 42),
    // Groves.
    sk("grove", 532, 503, 24),
    sk("grove", 573, 503, 22),
    sk("grove", 506, 640, 22),
    sk("grove", 631, 682, 20),
  ];
  world.sketches = list.map((s, i) => ({ id: `sk_${i + 1}`, ...s }));
  // Escarpments: faint hatched lines on the land.
  const ridges: [number, number][][] = [
    [[498, 547], [517, 552], [527, 557], [543, 563], [547, 577], [560, 588], [573, 590]],
    [[572, 567], [590, 560], [607, 563], [620, 568], [640, 565]],
    [[427, 553], [447, 555], [470, 550]],
    [[663, 572], [677, 577], [692, 588]],
    [[500, 625], [487, 650], [495, 672]],
    [[663, 418], [683, 413], [700, 417]],
    [[672, 433], [697, 430], [710, 433]],
    [[727, 423], [743, 422], [753, 427], [767, 425]],
    [[752, 605], [773, 613], [787, 608], [813, 590]],
    [[715, 637], [730, 633], [743, 627], [752, 620]],
    [[1268, 580], [1287, 585], [1300, 593]],
    [[190, 495], [215, 485], [240, 495], [262, 483]],
    [[200, 520], [228, 508], [255, 520], [278, 508]],
    [[230, 470], [255, 460], [280, 470]],
    [[520, 205], [545, 195], [570, 205], [595, 195]],
    [[560, 232], [590, 224], [620, 232]],
  ];
  world.features = [...(world.features ?? []), ...ridges.map((points, i): FeatureDef => ({ id: `ridge_${i + 1}`, kind: "ridge", points: points as Vec2[] }))];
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
  name: world.name,
  world: "kraina-18",
  startDate: { year: 1, month: 1, day: 1 },
  seed: 1337,
  playerFaction: "f_crown",
  factions: [
    { id: "f_crown", name: "Królestwo Stormwind", adjective: "Stormwind", color: "#2f5fa8", playable: true, ai: "none", capital: "r_stormwind", regions: ["r_stormwind"], resources: res(150, 100, 80, 60, 100, 50) },
    { id: "f_bandits", name: "Defias Brotherhood", adjective: "Defias", color: "#8a2f2f", playable: true, ai: "expander", capital: "r_westbrook", regions: ["r_westbrook"], resources: res(80, 40, 40, 0, 60, 30) },
    { id: "f_hills", name: "Hill Clan", adjective: "clan", color: "#7a5a2a", playable: true, ai: "expander", capital: "r_stone_cairn_lake", regions: ["r_stone_cairn_lake"], resources: res(80, 40, 20, 60, 60, 30) },
  ],
};
for (const i of validateScenario(scenario, world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/scenarios/kraina-18.json", JSON.stringify(scenario, null, 2) + "\n");
console.log(`podregiony ${world.regions.length}, osady ${world.settlements.length}, drogi ${world.roads.length}, obiekty ${world.features?.length ?? 0}`);

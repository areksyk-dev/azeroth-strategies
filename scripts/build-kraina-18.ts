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
import type { ContentDef, ScenarioDef, Vec2 } from "../src/core/data/types";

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

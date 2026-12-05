/**
 * Builds Kraina 27 (the region west of Kraina 18) from Arek's painted map picture.
 *   npx tsx scripts/build-kraina-27.ts <map.jpg> <legend.csv>
 * Writes public/data/worlds/kraina-27.json and public/data/scenarios/kraina-27.json.
 * The picture itself is not kept in the repository. Recipe: see build-kraina-18.ts.
 * The legend printed on the picture has a wrong colour for the blue area, so the CSV uses
 * #E74C3C (Północ), #FFA500 (Zachód) and #2988B9 (Wschód).
 */
import { readFileSync, writeFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { importImage } from "../src/editor/importImage";
import { validateScenario, validateWorld } from "../src/core/data/validate";
import { pointInRegion } from "../src/core/geo/geometry";
import { pushBorder, roundPts, smoothLine } from "../src/core/geo/shapes";
import { addRoads, RegionLocator, splitIntoRoads } from "../src/core/geo/roads";
import type { ContentDef, FeatureDef, RoadDef, ScenarioDef, SettlementRole, SketchDef, Vec2 } from "../src/core/data/types";

const [imgPath, csvPath] = process.argv.slice(2);
if (!imgPath || !csvPath) throw new Error("użycie: build-kraina-27 <mapa.jpg> <legenda.csv>");
const img = jpeg.decode(readFileSync(imgPath), { useTArray: true, formatAsRGBA: true });

// 1. Import. The south tip of Zachód is painted a little too short: the lighthouse stands just outside it.
const relabel = (color: Int32Array, W: number, H: number) => {
  const known = new Set([0xe74c3c, 0xffa500, 0x2988b9]);
  const c = [374, 760], r = 27;
  for (let y = Math.floor(c[1] - r); y <= c[1] + r; y++)
    for (let x = Math.floor(c[0] - r); x <= c[0] + r; x++)
      if (Math.hypot(x - c[0], y - c[1]) < r && !known.has(color[y * W + x])) color[y * W + x] = 0xffa500;
};
const { world, report } = importImage(img, {
  relabel,
  csv: readFileSync(csvPath, "utf8"),
  areaName: "Kraina 27",
  continentName: "Kontynent 1",
  worldName: "Kontynent 1 – Kraina 27",
  worldId: "kraina-27",
});
console.log(report);

// 2. Settlements from the white dots. Each subregion has one main town ("center"), the rest are sites.
//    Names from the labels; the few places the picture does not name are placeholders for Arek to rename.
const names: [number, number, string, string, SettlementRole, string][] = [
  [702, 183, "Brama Północna", "watchtower", "site", "r_polnoc"],
  [539, 253, "Jangolode Mine", "mine", "center", "r_polnoc"],
  [380, 401, "Gold Coast Quarry", "quarry", "site", "r_zachod"],
  [647, 429, "Sentinel Hill", "watchtower", "center", "r_wschod"],
  [768, 455, "Eastside Farms", "farm", "site", "r_wschod"],
  [728, 525, "Eastside Farms II", "farm", "site", "r_wschod"],
  [516, 601, "Moonbrook East", "village", "site", "r_zachod"],
  [430, 642, "Moonbrook", "village", "center", "r_zachod"],
  [367, 770, "Westfall Lighthouse", "port", "site", "r_zachod"],
];
const slug = (n: string) => "s_" + n.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_");
for (const s of world.settlements) {
  const n = names.find(([x, y]) => Math.hypot(x - s.pos[0], y - s.pos[1]) < 12);
  if (!n) throw new Error(`Osada bez nazwy w ${s.pos}`);
  [, , s.name, s.kind, s.role] = n;
  s.id = slug(n[2]);
  if (s.region !== n[5]) {
    console.log(`Granica ${n[5]} / ${s.region} przesunięta przy ${s.name} (${pushBorder(world, n[5], s.region, s.pos, 9)} wierzchołków)`);
    s.region = n[5];
  }
}
// A place with no dot on the picture: Saldean's Farm (the dashed road leads to it).
const extra: [number, number, string, string, SettlementRole, string][] = [
  [641, 279, "Saldean's Farm", "farm", "site", "r_polnoc"],
];
for (const [x, y, name, kind, role, region] of extra) world.settlements.push({ id: slug(name), name, kind, region, pos: [x, y], role });
const pos = (id: string) => world.settlements.find((s) => s.id === id)!.pos;

// 3. Rivers, ridges and mountains: drawn by hand from the picture (the importer's lakes and rivers are the sea and the coast).
const river = (id: string, name: string, pts: Vec2[], width: number): FeatureDef => ({ id, kind: "river", name, width, points: roundPts(smoothLine(pts, 3)) });
// The importer's mountains hug the coast and the road; the picture shows the range only south of the road.
const features: FeatureDef[] = [
  { id: "mountains_south", kind: "mountains", name: "Góry Południowe", points: [[440, 690], [455, 665], [500, 650], [520, 632], [570, 628], [600, 640], [650, 625], [700, 640], [745, 655], [785, 675], [800, 705], [770, 740], [790, 775], [740, 800], [660, 790], [600, 800], [520, 795], [470, 775], [440, 740]] },
];
features.push(
  // The border river on the east side, with the branch that runs east between Elwynn Forest and Duskwood.
  river("river_east", "Rzeka Graniczna", [[725, 52], [737, 75], [741, 110], [743, 145], [762, 170], [775, 185], [782, 215], [780, 245], [772, 280], [780, 310], [790, 335], [790, 380], [807, 425], [822, 470], [822, 515], [825, 550], [828, 585], [850, 620], [890, 655], [900, 675]], 12),
  river("river_branch", "Dopływ wschodni", [[1190, 210], [1160, 225], [1130, 230], [1095, 222], [1075, 230], [1050, 255], [1030, 277], [1000, 282], [960, 280], [930, 270], [890, 265], [868, 272], [860, 290], [845, 305], [815, 315], [790, 325]], 9),
  river("river_north", "Dopływ północny", [[902, 25], [900, 55], [885, 85], [865, 112], [852, 125], [852, 150], [857, 185], [862, 220], [865, 250], [868, 272]], 7),
);
// Escarpments drawn on the picture: the cliffs along the west coast and the north-west edge.
const ridges: Vec2[][] = [
  [[350, 335], [342, 360], [338, 390], [343, 420], [350, 445], [352, 480], [345, 505], [335, 540], [322, 570], [330, 600], [350, 625], [362, 650], [365, 690]],
  [[372, 262], [390, 230], [410, 200], [440, 160], [470, 128], [500, 115], [540, 118], [560, 108]],
];
ridges.forEach((points, i) => features.push({ id: `ridge_${i + 1}`, kind: "ridge", points }));
world.features = features;

// 4. Roads, read by eye from the picture. The importer's roads are dropped: it doubled the thin road
//    and ran a road along the border. Roads run from town to town (the thin road ends at the dashed one).
world.roads = [];
const locator = new RegionLocator(world);
const regionAt = (p: Vec2) => locator.at(p)?.id ?? "";
const local = (id: string, kind: string, points: Vec2[]): RoadDef => ({ id, a: regionAt(points[0]) || regionAt(points[points.length - 1]), b: regionAt(points[points.length - 1]) || regionAt(points[0]), kind, points });
const road = (id: string, kind: string, points: Vec2[]) => {
  const r = local(id, kind, points);
  if (r.a !== r.b) addRoads(world, splitIntoRoads(world, points, kind, locator));
  else world.roads.push(r);
};
const brama = pos("s_brama_polnocna"), jangolode = pos("s_jangolode_mine"), sentinel = pos("s_sentinel_hill");
// The main road: from the north-east edge to the gate, down through Sentinel Hill, round the bend to the east exit.
road("road_ne_edge", "highway", [[752, 139], [730, 158], brama]);
road("road_gate_sentinel", "highway", [brama, [704, 230], [703, 280], [695, 320], [672, 365], [652, 395], sentinel]);
road("road_sentinel_east", "highway", [sentinel, [652, 480], [665, 540], [685, 590], [710, 612], [740, 617], [780, 607], [820, 582], [840, 569], [863, 561]]);
// The thin road: from the gate west through Jangolode Mine, then down the border to the end of the road;
// a dashed road leads on to the quarry.
road("road_gate_jangolode", "highway", [brama, [685, 205], [660, 225], [630, 240], [600, 252], [570, 257], jangolode]);
road("road_jangolode_west", "highway", [jangolode, [510, 258], [490, 272], [472, 290], [458, 315], [450, 345], [447, 382]]);
road("road_quarry", "road", [[447, 382], [440, 372], [415, 380], [392, 388], pos("s_gold_coast_quarry")]);
road("road_saldean", "road", [[617, 243], [625, 255], [633, 268], pos("s_saldean_s_farm")]);
// Wschód: Sentinel Hill to the farms, and the farms down to the main road.
road("road_eastside_1", "road", [sentinel, [700, 431], [722, 435], [750, 442], pos("s_eastside_farms")]);
road("road_eastside_2", "road", [pos("s_eastside_farms"), [770, 475], [755, 500], [745, 515], pos("s_eastside_farms_ii")]);
road("road_eastside_3", "road", [pos("s_eastside_farms_ii"), [710, 540], [700, 560], [694, 575], [685, 590]]);
// Zachód: a dashed road from the quarry down the middle to Moonbrook, so the west is one network, then
// the lighthouse and the buildings east of Moonbrook.
road("road_quarry_moonbrook", "road", [pos("s_gold_coast_quarry"), [388, 440], [398, 490], [410, 540], [420, 590], [428, 620], pos("s_moonbrook")]);
road("road_lighthouse", "road", [pos("s_westfall_lighthouse"), [375, 760], [385, 710], [382, 680], [390, 667], [415, 657], pos("s_moonbrook")]);
road("road_moonbrook_east", "road", [pos("s_moonbrook"), [447, 620], [449, 602], [462, 585], [485, 575], [510, 577], [517, 590], pos("s_moonbrook_east")]);
world.roads.sort((x, y) => x.id.localeCompare(y.id, "en", { numeric: true }));

// 5. What the picture only sketches faintly: fields and little buildings (by eye, in picture pixels).
{
  const sk = (kind: SketchDef["kind"], x: number, y: number, size?: number, angle?: number): Omit<SketchDef, "id"> => ({ kind, pos: [x, y], size, angle });
  const list: Omit<SketchDef, "id">[] = [
    sk("field", 607, 188, 50, -28),
    sk("field", 536, 315, 55, -28),
    sk("field", 650, 281, 48, -28),
    sk("field", 697, 152, 28, -28),
    sk("field", 460, 460, 70, -30),
    sk("field", 746, 545, 60, -28),
    sk("hut", 675, 167, 16),
    sk("hut", 592, 165, 14),
    sk("hut", 565, 340, 16),
    sk("hut", 450, 515, 16),
    sk("hut", 467, 517, 16),
    sk("fort", 487, 590, 26),
    sk("hut", 527, 607, 16),
    sk("tower", 682, 420, 26),
    sk("hut", 627, 477, 16),
    sk("hut", 642, 480, 16),
    sk("hut", 787, 463, 20),
  ];
  world.sketches = list.map((s, i) => ({ id: `sk_${i + 1}`, ...s }));
}

// 6. Validate and write.
void pointInRegion;
const content: ContentDef = JSON.parse(readFileSync("public/data/content/base.json", "utf8"));
for (const i of validateWorld(world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/worlds/kraina-27.json", JSON.stringify(world, null, 1));
const res = (gold: number, food: number, wood: number, stone: number, influence: number, manpower: number) => ({ gold, food, wood, stone, ore: 0, alloys: 0, goods: 0, mana: 0, research: 0, unity: 0, influence, manpower });
const scenario: ScenarioDef = {
  schemaVersion: 1,
  id: "kraina-27-1",
  name: "Kraina 27: druga mapa",
  world: "kraina-27",
  startDate: { year: 1, month: 1, day: 1 },
  seed: 2701,
  playerFaction: "f_crown",
  factions: [
    { id: "f_crown", name: "Korona", adjective: "koronny", color: "#2f5fa8", playable: true, ai: "none", capital: "r_polnoc", regions: ["r_polnoc"], resources: res(150, 100, 80, 60, 100, 50) },
    { id: "f_coast", name: "Wybrzeżowcy", adjective: "wybrzeżowy", color: "#8a2f2f", playable: true, ai: "expander", capital: "r_zachod", regions: ["r_zachod"], resources: res(80, 40, 40, 0, 60, 30) },
  ],
};
for (const i of validateScenario(scenario, world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/scenarios/kraina-27.json", JSON.stringify(scenario, null, 2) + "\n");
console.log(`podregiony ${world.regions.length}, osady ${world.settlements.length}, drogi ${world.roads.length}, obiekty ${world.features?.length ?? 0}`);

/**
 * Builds Kraina 27 (the region west of Kraina 18) from Arek's painted map picture.
 *   npx tsx scripts/build-kraina-27.ts <painted.png>
 * Writes public/data/worlds/kraina-27.json and public/data/scenarios/kraina-27.json.
 * The picture is not kept in the repository. Recipe: see build-kraina-18.ts.
 *
 * Arek's picture: three subregions painted in flat colours (orange = Północ, blue-violet = Zachód,
 * magenta = Wschód), solid light-green lines = main roads, dark-green dashes = side roads, brown dots =
 * towns. The picture is turned into a flat picture of just the three subregions (the painting under
 * the roads, dots and hatching is filled in), which the importer then reads; roads and towns are
 * set below from the lines and dots (positions read off the painted picture).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { importImage } from "../src/editor/importImage";
import { validateScenario, validateWorld } from "../src/core/data/validate";
import { pushBorder, roundPts, smoothLine } from "../src/core/geo/shapes";
import { addRoads, RegionLocator, splitIntoRoads } from "../src/core/geo/roads";
import type { ContentDef, FeatureDef, RoadDef, ScenarioDef, SettlementRole, SketchDef, Vec2 } from "../src/core/data/types";

const [imgPath] = process.argv.slice(2);
if (!imgPath) throw new Error("użycie: build-kraina-27 <namalowana-mapa.png>");
const src = PNG.sync.read(readFileSync(imgPath));
const W = src.width, H = src.height;

// Towns: the brown dots. Names: Arek's where he gave them, the rest invented to fit.
const towns: [number, number, string, string, SettlementRole, string][] = [
  [580, 152, "Saldean's Farm", "farm", "site", "r_polnoc"],
  [442, 196, "Jangolode Mine", "mine", "center", "r_polnoc"],
  [361, 291, "Gold Coast Quarry", "quarry", "site", "r_zachod"],
  [570, 352, "Sentinel Hill", "watchtower", "center", "r_wschod"],
  [648, 372, "Eastside Farms", "farm", "site", "r_wschod"],
  [583, 436, "Harrow's Ford", "village", "site", "r_wschod"],
  [442, 462, "Moonbrook", "village", "center", "r_zachod"],
  [310, 556, "Westfall Lighthouse", "port", "site", "r_zachod"],
];
// 1. The painted picture to three flat subregions.
const REGIONS = [
  { id: 1, hex: 0xe74c3c, name: "Północ", terrain: "hills", is: (r: number, g: number, b: number) => r > 205 && g < 110 && b < 70 },
  { id: 2, hex: 0xffa500, name: "Zachód", terrain: "plains", is: (r: number, g: number, b: number) => b > 140 && r < 150 && g < 120 && b > r + 20 },
  { id: 3, hex: 0x2988b9, name: "Wschód", terrain: "farmland", is: (r: number, g: number, b: number) => r > 135 && b > 105 && g < 105 && r > g + 50 && b > g + 20 && !(b > 140 && r < 150) },
];
const label = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const [r, g, b] = [src.data[i * 4], src.data[i * 4 + 1], src.data[i * 4 + 2]];
  label[i] = REGIONS.find((q) => q.is(r, g, b))?.id ?? 0;
}
// Close the gaps left by the roads, dots, text and hatching: close the painted area, then give each
// gap pixel the nearest painted label.
{
  const R = 6;
  const fg = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) fg[i] = label[i] ? 1 : 0;
  const box = (a: Uint8Array, r: number, max: boolean) => {
    const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let v = max ? 0 : 1;
        for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r); k++) v = max ? v | a[y * W + k] : v & a[y * W + k];
        tmp[y * W + x] = v;
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let v = max ? 0 : 1;
        for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r); k++) v = max ? v | tmp[k * W + x] : v & tmp[k * W + x];
        out[y * W + x] = v;
      }
    return out;
  };
  const closed = box(box(fg, R, true), R, false);
  let frontier: number[] = [];
  for (let i = 0; i < W * H; i++) if (label[i]) frontier.push(i);
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % W, y = (i - x) / W;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (!label[j] && closed[j]) (label[j] = label[i]), next.push(j);
      }
    }
    frontier = next;
  }
}
// A dot on the very edge of the painting (the lighthouse) gets a little land under it.
for (const [x, y, , , , region] of towns) {
  const id = { r_polnoc: 1, r_zachod: 2, r_wschod: 3 }[region]!;
  for (let yy = Math.max(0, y - 16); yy <= Math.min(H - 1, y + 16); yy++)
    for (let xx = Math.max(0, x - 16); xx <= Math.min(W - 1, x + 16); xx++)
      if (Math.hypot(xx - x, yy - y) <= 16 && !label[yy * W + xx]) label[yy * W + xx] = id;
}
const flat = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) };
for (let i = 0; i < W * H; i++) {
  const q = REGIONS.find((r) => r.id === label[i]);
  const c = q ? q.hex : 0x8c785a; // background: unpainted land, sea and paper
  flat.data.set([(c >> 16) & 255, (c >> 8) & 255, c & 255, 255], i * 4);
}
const csv = "kolor,nazwa,teren\n" + REGIONS.map((r) => `#${r.hex.toString(16).padStart(6, "0")},${r.name},${r.terrain}`).join("\n");
const { world, report } = importImage(flat, { csv, mode: "legend", areaName: "Kraina 27", continentName: "Kontynent 1", worldName: "Kontynent 1 – Kraina 27", worldId: "kraina-27" });
console.log(report);
const rid: Record<string, string> = { Północ: "r_polnoc", Zachód: "r_zachod", Wschód: "r_wschod" };
for (const r of world.regions) if (!Object.values(rid).includes(r.id)) throw new Error(`nieoczekiwany podregion ${r.id}`);
world.roads = [];
world.settlements = [];

// 2. Towns (table above).
const slug = (n: string) => "s_" + n.toLowerCase().replace(/[^a-z0-9]+/g, "_");
{
  const locator0 = new RegionLocator(world);
  for (const [x, y, name, kind, role, region] of towns) {
    const found = locator0.at([x, y])?.id;
    if (found && found !== region) console.log(`Granica ${region} / ${found} przesunięta przy ${name} (${pushBorder(world, region, found, [x, y], 9)} wierzchołków)`);
    world.settlements.push({ id: slug(name), name, kind, region, pos: [x, y], role });
  }
}
const pos = (name: string) => world.settlements.find((s) => s.id === slug(name))!.pos;

// 3. Looks: the river along the east edge, and the south mountains in the unpainted band below the land.
const features: FeatureDef[] = [];
{
  const east: Vec2[] = [];
  for (let y = 125; y <= 545; y += 10) {
    let mx = -1;
    for (let x = 0; x < W; x++) if (label[y * W + x] === 1 || label[y * W + x] === 3) mx = x;
    if (mx > 0) east.push([mx + 14, y]);
  }
  features.push({ id: "river_east", kind: "river", name: "Rzeka Graniczna", width: 11, points: roundPts(smoothLine(east, 3)) });
  const top: Vec2[] = [];
  for (let x = 395; x <= 735; x += 25) {
    let y = 440;
    while (y < H - 1 && !(label[y * W + x] === 0 && label[(y - 1) * W + x] !== 0)) y++;
    if (y < H - 1) top.push([x, y + 6]);
  }
  if (top.length > 4) features.push({ id: "mountains_south", kind: "mountains", name: "Góry Południowe", points: [...top, ...[...top].reverse().map(([x, y]): Vec2 => [x, y + 95])] });
}
world.features = features;

// 4. Roads, from the painted lines. Main roads are "highway", the dashed ones "road".
const locator = new RegionLocator(world);
const regionAt = (p: Vec2) => locator.at(p)?.id ?? "";
const road = (id: string, kind: string, points: Vec2[]) => {
  const a = regionAt(points[0]) || regionAt(points[points.length - 1]);
  const b = regionAt(points[points.length - 1]) || a;
  if (a !== b) addRoads(world, splitIntoRoads(world, points, kind, locator));
  else world.roads.push({ id, a, b, kind, points } as RoadDef);
};
const sal = pos("Saldean's Farm"), jan = pos("Jangolode Mine"), quarry = pos("Gold Coast Quarry"), sentinel = pos("Sentinel Hill");
const farms = pos("Eastside Farms"), ford = pos("Harrow's Ford"), moon = pos("Moonbrook"), light = pos("Westfall Lighthouse");
// The main road: from the north-east edge to Saldean's Farm, west to Jangolode Mine and down the west side to Moonbrook,
// and down the middle through Sentinel Hill to the ford and on east.
road("road_ne_edge", "highway", [[621, 121], [606, 125], [592, 136], sal]);
road("road_saldean_jangolode", "highway", [sal, [565, 165], [550, 170], [520, 180], [490, 185], [465, 195], jan]);
road("road_jangolode_quarry", "highway", [jan, [425, 202], [405, 218], [387, 240], [375, 265], [369, 280], quarry]);
road("road_quarry_moonbrook", "highway", [quarry, [375, 297], [400, 315], [420, 335], [430, 355], [437, 380], [445, 400], [455, 425], [462, 447], moon]);
road("road_saldean_sentinel", "highway", [sal, [585, 170], [580, 195], [578, 215], [586, 240], [590, 258], [580, 280], [580, 300], [585, 315], [578, 335], sentinel]);
road("road_sentinel_ford", "highway", [sentinel, [570, 375], [572, 400], [580, 420], ford]);
road("road_moonbrook_ford", "highway", [moon, [462, 450], [490, 435], [510, 429], [530, 431], [550, 441], [570, 442], ford]);
road("road_ford_east", "highway", [ford, [600, 435], [620, 432], [650, 431], [670, 422], [695, 417], [712, 417]]);
// Dashed side roads: down the west coast to the lighthouse, Moonbrook to the lighthouse, and round the eastern farms.
road("road_quarry_lighthouse", "road", [quarry, [347, 322], [339, 352], [330, 382], [322, 407], [317, 432], [312, 450], [307, 472], [305, 500], [307, 520], [312, 537], light]);
road("road_moonbrook_lighthouse", "road", [moon, [415, 472], [390, 480], [370, 490], [355, 502], [340, 518], [325, 538], light]);
road("road_eastside_1", "road", [[585, 315], [612, 335], [622, 347], [627, 365], farms]);
road("road_eastside_2", "road", [farms, [637, 388], [642, 407], [665, 412], [695, 417]]);
world.roads.sort((x, y) => x.id.localeCompare(y.id, "en", { numeric: true }));

// 4b. Faint pencil sketches (fields, huts, towers) and escarpments. Placed near the towns they belong to,
//     inside the subregion, off the roads and the towns: a candidate that does not fit is dropped.
{
  const segDist = (p: Vec2, a: Vec2, b: Vec2) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  };
  const clearance = (p: Vec2) => {
    let d = Math.min(...world.settlements.map((s) => Math.hypot(s.pos[0] - p[0], s.pos[1] - p[1]) - 6));
    for (const r of world.roads) for (let i = 1; i < r.points.length; i++) d = Math.min(d, segDist(p, r.points[i - 1], r.points[i]));
    return d;
  };
  const sk = (kind: SketchDef["kind"], x: number, y: number, size: number, angle?: number) => ({ kind, x, y, size, angle });
  const candidates = [
    // Północ: fields round Saldean's Farm and the mine, huts, a watchtower by the mine.
    sk("field", 500, 232, 52, -28), sk("field", 540, 262, 48, -28), sk("field", 625, 190, 44, -28),
    sk("hut", 604, 172, 14), sk("hut", 470, 172, 14), sk("hut", 520, 150, 14), sk("tower", 428, 222, 22),
    // Zachód: fields and huts round the quarry, a fort at Moonbrook, huts on the coast road.
    sk("field", 392, 372, 58, -30), sk("field", 390, 430, 62, -30), sk("hut", 380, 336, 14), sk("hut", 405, 520, 14),
    sk("hut", 335, 470, 14), sk("fort", 418, 612, 26), sk("hut", 462, 492, 14), sk("grove", 352, 522, 22),
    // Wschód: the watchtower of Sentinel Hill, huts, fields by the farms and the ford.
    sk("tower", 534, 326, 24), sk("hut", 532, 372, 14), sk("hut", 552, 384, 14), sk("field", 620, 402, 50, -28),
    sk("field", 612, 478, 58, -28), sk("hut", 672, 388, 14), sk("hut", 562, 458, 14), sk("hut", 604, 458, 14), sk("grove", 640, 340, 22),
  ];
  const sketches: Omit<SketchDef, "id">[] = [];
  for (const c of candidates) {
    const where = locator.at([c.x, c.y]);
    if (!where || clearance([c.x, c.y]) < Math.max(10, c.size * 0.45)) {
      console.log(`Szkic ${c.kind} (${c.x}, ${c.y}) pominięty`);
      continue;
    }
    sketches.push({ kind: c.kind, pos: [c.x, c.y], size: c.size, angle: c.angle });
  }
  world.sketches = sketches.map((s, i) => ({ id: `sk_${i + 1}`, ...s }));
  // Escarpments: along the west coast of Zachód and the north-west rim of Północ (read off the painted outline),
  // and three short ones inland.
  const ridges: Vec2[][] = [];
  const coast: Vec2[] = [];
  for (let y = 300; y <= 540; y += 15) {
    let x = 0;
    while (x < W && label[y * W + x] !== 2) x++;
    if (x < W) coast.push([x + 9, y]);
  }
  if (coast.length > 3) ridges.push(coast);
  const rim: Vec2[] = [];
  for (let x = 330; x <= 560; x += 15) {
    let y = 0;
    while (y < H && label[y * W + x] !== 1) y++;
    if (y < H) rim.push([x, y + 9]);
  }
  if (rim.length > 3) ridges.push(rim);
  ridges.push([[470, 245], [500, 237], [530, 243]], [[335, 425], [350, 417], [366, 423]], [[680, 352], [662, 346], [650, 352]]);
  ridges.forEach((points, i) => world.features!.push({ id: `ridge_${i + 1}`, kind: "ridge", points: roundPts(points) }));
}

// 5. Validate and write.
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

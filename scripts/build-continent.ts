/**
 * Builds Continent 1 from Arek's colour sketch of the whole continent: every numbered region in the sketch is an
 * area of the world; Region 18 and Region 27 are filled in with their detailed maps (public/data/worlds/kraina-18.json
 * and kraina-27.json, built by build-kraina-18.ts and build-kraina-27.ts) and joined by a road. Duskwood
 * replaces Region 22, and Stranglethorn Vale joins Regions 28 (III), 29 (II) and 30 (III).
 *   npx tsx scripts/build-continent.ts <continent-sketch.png>
 * Writes public/data/worlds/continent-1.json and public/data/scenarios/continent-1.json. The sketch is not kept in the repository.
 *
 * How it works: the sketch is cut into areas by colour (a name is given by a point inside each area), drawn into a
 * working picture at 2.5 px per sketch pixel, the two detailed maps are painted over their areas, and the importer
 * turns that flat picture into polygons with shared borders. Coordinates are then scaled to the detailed maps' scale.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { PNG } from "pngjs";
import { importImage } from "../src/editor/importImage";
import { validateScenario, validateWorld } from "../src/core/data/validate";
import { regionRings } from "../src/core/geo/geometry";
import { migrateWorld } from "../src/core/data/migrate";
import { addDuskwood } from "./duskwood";
import { addStranglethorn } from "./stranglethorn";
import { addDeadwind } from "./deadwind";
import { addSwampOfSorrows } from "./swamp-of-sorrows";
import { addBlastedLands } from "./blasted-lands";
import { addRedridgeMountains } from "./redridge-mountains";
import { addBurningSteppes } from "./burning-steppes";
import type { ContentDef, FeatureDef, RoadDef, ScenarioDef, SketchDef, Vec2, WorldDef } from "../src/core/data/types";

const [imgPath] = process.argv.slice(2);
if (!imgPath) throw new Error("usage: build-continent <continent-sketch.png>");
const sketch = PNG.sync.read(readFileSync(imgPath));
const W = sketch.width, H = sketch.height;
const S = 2.5; // working pixels per sketch pixel
const SCALE = 6.7; // map units per sketch pixel: Region 18 and Region 27 keep the scale of their own maps
const F = SCALE / S; // map units per working pixel

// 1. The areas, named by a point inside each (the sketch repeats some numbers: later ones get (II), (III)).
const AREAS: { name: string; x: number; y: number }[] = [
  { name: "Region 2", x: 616, y: 330 }, { name: "Region 3", x: 598, y: 440 }, { name: "Region 4", x: 456, y: 478 },
  { name: "Region 5", x: 326, y: 470 }, { name: "Region 4 (II)", x: 297, y: 562 }, { name: "Region 5 (II)", x: 378, y: 578 },
  { name: "Region 6", x: 542, y: 562 }, { name: "Region 9", x: 510, y: 648 }, { name: "Region 27 (II)", x: 272, y: 686 },
  { name: "Region 28", x: 190, y: 704 }, { name: "Region 29", x: 73, y: 795 }, { name: "Region 30", x: 105, y: 838 },
  { name: "Region 11", x: 480, y: 745 }, { name: "Region 13", x: 610, y: 775 }, { name: "Region 1 (Base)", x: 385, y: 857 },
  { name: "Region 14", x: 538, y: 866 }, { name: "Region 15", x: 426, y: 937 }, { name: "Region 16", x: 546, y: 937 },
  { name: "Region 17", x: 470, y: 997 }, { name: "Region 18", x: 368, y: 1045 }, { name: "Region 26", x: 512, y: 1048 },
  { name: "Region 25", x: 540, y: 1105 }, { name: "Region 22", x: 394, y: 1131 }, { name: "Region 28 (II)", x: 470, y: 1135 },
  { name: "Region 27", x: 292, y: 1133 }, { name: "Region 30 (II)", x: 525, y: 1192 }, { name: "Region 28 (III)", x: 350, y: 1195 },
  { name: "Region 29 (II)", x: 427, y: 1220 }, { name: "Region 30 (III)", x: 357, y: 1280 },
  { name: "Unnumbered North", x: 611, y: 224 }, { name: "Unnumbered Island", x: 599, y: 71 },
];
const A18 = AREAS.findIndex((a) => a.name === "Region 18"), A27 = AREAS.findIndex((a) => a.name === "Region 27");

// Cut the sketch into coloured areas: dominant colours, connected pieces of one colour, then the pieces
// holding a name point (a piece with several name points is split between them).
const px = (i: number) => [sketch.data[i * 4], sketch.data[i * 4 + 1], sketch.data[i * 4 + 2]];
const white = new Uint8Array(W * H), dark = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) {
  const [r, g, b] = px(i);
  if (Math.min(r, g, b) > 225) white[i] = 1;
  else if (Math.max(r, g, b) < 95) dark[i] = 1;
}
// Seeded watershed from the name points: an area grows over pixels of its own colour; a jump in colour between
// neighbouring pixels (an area border) is very expensive, white lines are walls and text is crossed cheaply.
const areaOf = new Int16Array(W * H).fill(-1);
{
  const cost = new Float64Array(W * H).fill(Infinity);
  const heap: [number, number][] = [];
  const push = (c: number, i: number) => {
    heap.push([c, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const par = (k - 1) >> 1;
      if (heap[par][0] <= heap[k][0]) break;
      [heap[par], heap[k]] = [heap[k], heap[par]];
      k = par;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  AREAS.forEach((a, ai) => {
    let found = -1;
    for (let r = 0; r <= 24 && found < 0; r++)
      for (let dy = -r; dy <= r && found < 0; dy++)
        for (let dx = -r; dx <= r && found < 0; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = a.x + dx, y = a.y + dy;
          if (x >= 0 && y >= 0 && x < W && y < H && !white[y * W + x]) found = y * W + x;
        }
    if (found < 0) throw new Error(`no area under the point of ${a.name}`);
    cost[found] = 0;
    areaOf[found] = ai;
    push(0, found);
  });
  while (heap.length) {
    const [c, i] = pop();
    if (c > cost[i]) continue;
    const x = i % W, y = (i - x) / W;
    const [r0, g0, b0] = px(i);
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j < 0 || white[j]) continue;
      let step = 1;
      if (!dark[i] && !dark[j]) {
        const [r1, g1, b1] = px(j);
        const d = Math.abs(r0 - r1) + Math.abs(g0 - g1) + Math.abs(b0 - b1);
        step = d > 24 ? 400 : 1 + d * 0.3;
      }
      if (c + step < cost[j]) {
        cost[j] = c + step;
        areaOf[j] = areaOf[i];
        push(cost[j], j);
      }
    }
  }
}
// Text, label halos and the white lines between areas: claimed by the nearest area (white lines and coasts only 3 px deep).
{
  let frontier: number[] = [];
  for (let i = 0; i < W * H; i++) if (areaOf[i] >= 0) frontier.push(i);
  const grow = (maxSteps: number, allowWhite: boolean) => {
    for (let step = 0; step < maxSteps && frontier.length; step++) {
      const next: number[] = [];
      for (const i of frontier) {
        const x = i % W, y = (i - x) / W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
          if (j < 0 || areaOf[j] >= 0 || (!allowWhite && white[j])) continue;
          areaOf[j] = areaOf[i];
          next.push(j);
        }
      }
      frontier = next;
    }
  };
  grow(40, false);
  frontier = [];
  for (let i = 0; i < W * H; i++) if (areaOf[i] >= 0) frontier.push(i);
  grow(2, true);
}

if (process.env.DUMP_SEG) {
  const o = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) { const a = areaOf[i]; const c = a < 0 ? [255,255,255] : [(a * 67) % 200 + 40, (a * 131) % 200 + 40, (a * 29) % 200 + 40]; o.data[i*4]=c[0]; o.data[i*4+1]=c[1]; o.data[i*4+2]=c[2]; o.data[i*4+3]=255; }
  writeFileSync(process.env.DUMP_SEG, PNG.sync.write(o));
}
// 2. The detailed maps: where they go (centre of their area in the sketch), and their polygons.
const detail = (file: string) => migrateWorld(JSON.parse(readFileSync(`public/data/worlds/${file}.json`, "utf8"))) as WorldDef;
const w18 = detail("kraina-18"), w27 = detail("kraina-27");
const bboxOf = (w: WorldDef): [number, number, number, number] => {
  const pts = Object.values(w.vertices);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
};
const areaBox = (ai: number) => {
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < W * H; i++) if (areaOf[i] === ai) {
    const x = i % W, y = (i - x) / W;
    (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  }
  return [x0, y0, x1, y1];
};
const place = (w: WorldDef, ai: number): Vec2 => {
  const b = bboxOf(w), a = areaBox(ai);
  return [((a[0] + a[2]) / 2) * SCALE - (b[0] + b[2]) / 2, ((a[1] + a[3]) / 2) * SCALE - (b[1] + b[3]) / 2];
};
// Region 18 sits with its southern border (the river) on the border with Region 22 and is centred sideways in its
// sketch area; Region 27 hangs on the road that leaves Westbrook's bridge, so that road has no jump.
const o18 = place(w18, A18);
{
  const b = bboxOf(w18), a = areaBox(A18);
  o18[1] = a[3] * SCALE - b[3];
}
const o27 = place(w27, A27);
{
  const bridge = w18.roads.find((r) => r.id === "road_westbrook_bridge")!;
  const e = bridge.points[bridge.points.length - 1];
  const gate: Vec2 = [621, 121];
  o27[0] = e[0] + o18[0] - gate[0];
  o27[1] = e[1] + o18[1] - gate[1];
}
console.log("offsets", o18.map(Math.round), o27.map(Math.round));

// 3. The working picture: one label per region.
type Reg = { name: string; terrain: string; area: string };
const regs: Reg[] = [];
const pendingOf = new Map<number, number>(); // sketch area -> pseudo region waiting for the detailed one
AREAS.forEach((a, ai) => {
  if (ai === A18 || ai === A27) {
    pendingOf.set(ai, regs.length);
    regs.push({ name: `(pending ${a.name})`, terrain: "plains", area: a.name });
  } else regs.push({ name: a.name, terrain: "plains", area: a.name });
});
const WW = Math.ceil(W * S), HH = Math.ceil(H * S);
const wl = new Int16Array(WW * HH).fill(-1);
for (let y = 0; y < HH; y++)
  for (let x = 0; x < WW; x++) {
    const a = areaOf[Math.min(H - 1, Math.floor(y / S)) * W + Math.min(W - 1, Math.floor(x / S))];
    wl[y * WW + x] = a < 0 ? -1 : a;
  }
const detailRegions = (w: WorldDef, o: Vec2, areaName: string) =>
  w.regions.map((r) => {
    const ri = regs.length;
    regs.push({ name: r.name, terrain: r.terrain, area: areaName });
    return { ri, rings: regionRings(w, r).map((ring) => ring.map((p): Vec2 => [(p[0] + o[0]) / F, (p[1] + o[1]) / F])) };
  });
const fill = (rings: Vec2[][], value: number) => {
  const ys = rings.flat().map((p) => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(HH - 1, Math.ceil(Math.max(...ys))); y++) {
    const xs: number[] = [];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if ((a[1] <= y + 0.5 && b[1] > y + 0.5) || (b[1] <= y + 0.5 && a[1] > y + 0.5)) xs.push(a[0] + ((y + 0.5 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.round(xs[k])); x < Math.min(WW, Math.round(xs[k + 1])); x++) wl[y * WW + x] = value;
  }
};
for (const [w, o, ai] of [[w18, o18, A18], [w27, o27, A27]] as [WorldDef, Vec2, number][]) {
  const list = detailRegions(w, o, AREAS[ai].name);
  for (const d of list) fill(d.rings, d.ri);
  // What is left of the sketch's own area: a thin margin goes to the nearest detailed subregion (so the outline is
  // smooth); the rest goes to the neighbouring sketch areas, so the detailed map keeps its own shape and its
  // mountains and rivers stay on its borders.
  const pend = pendingOf.get(ai)!, mine = new Set(list.map((d) => d.ri));
  const detailed = new Set([...mine, ...regs.map((r, k) => (r.area === "Region 18" || r.area === "Region 27" ? k : -1)).filter((k) => k >= 0)]);
  const spread = (sources: (v: number) => boolean, maxSteps: number) => {
    let frontier: number[] = [];
    for (let i = 0; i < WW * HH; i++) if (sources(wl[i])) frontier.push(i);
    for (let step = 0; step < maxSteps && frontier.length; step++) {
      const next: number[] = [];
      for (const i of frontier) {
        const x = i % WW, y = (i - x) / WW;
        for (const j of [x > 0 ? i - 1 : -1, x < WW - 1 ? i + 1 : -1, y > 0 ? i - WW : -1, y < HH - 1 ? i + WW : -1])
          if (j >= 0 && wl[j] === pend) (wl[j] = wl[i]), next.push(j);
      }
      frontier = next;
    }
  };
  spread((v) => mine.has(v), 5);
  spread((v) => v >= 0 && v !== pend && !detailed.has(v), 1e9);
  for (let i = 0; i < WW * HH; i++) if (wl[i] === pend) wl[i] = -1;
}

// 4. Flat picture with a colour per region, and the importer.
const BG = [140, 120, 90];
const colourOf = (k: number): number[] => {
  const h = ((k * 137.508) % 360) / 360, s = 0.7, l = [0.42, 0.52, 0.6][k % 3];
  const f = (n: number) => {
    const a = s * Math.min(l, 1 - l), t = (n + h * 12) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(t - 3, 9 - t, 1))));
  };
  return [f(0), f(8), f(4)];
};
const flat = { width: WW, height: HH, data: new Uint8ClampedArray(WW * HH * 4) };
const cols = regs.map((_, k) => colourOf(k));
for (let i = 0; i < WW * HH; i++) {
  const c = wl[i] < 0 ? BG : cols[wl[i]];
  flat.data.set([c[0], c[1], c[2], 255], i * 4);
}
const hex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const csv = "color,name,terrain,area\n" + regs.map((r, k) => (r.name.startsWith("(pending") ? "" : `${hex(cols[k])},${r.name},${r.terrain},${r.area}`)).filter(Boolean).join("\n");
const { world, report } = importImage(flat, { csv, mode: "legend", minRegionPx: 600, areaName: "Region 1", continentName: "Continent 1", worldName: "Continent 1", worldId: "continent-1" });
console.log(report);

// Back to map units.
world.size = [Math.round(WW * F), Math.round(HH * F)];
for (const k of Object.keys(world.vertices)) world.vertices[k] = [Math.round(world.vertices[k][0] * F * 10) / 10, Math.round(world.vertices[k][1] * F * 10) / 10];
const scaleFeature = (f: FeatureDef): FeatureDef => ({ ...f, points: f.points.map((p): Vec2 => [Math.round(p[0] * F), Math.round(p[1] * F)]), holes: f.holes?.map((h) => h.map((p): Vec2 => [Math.round(p[0] * F), Math.round(p[1] * F)])) });
world.features = (world.features ?? []).filter((f) => f.kind === "lake").map(scaleFeature);
world.roads = [];
world.settlements = [];

// 5. The detailed content of the two maps.
const shift = (p: Vec2, o: Vec2): Vec2 => [Math.round((p[0] + o[0]) * 10) / 10, Math.round((p[1] + o[1]) * 10) / 10];
const regionIds = new Set(world.regions.map((r) => r.id));
for (const [w, o, tag] of [[w18, o18, "k18"], [w27, o27, "k27"]] as [WorldDef, Vec2, string][]) {
  for (const r of w.regions) if (!regionIds.has(r.id)) throw new Error(`${r.id} (${tag}) is missing in the continent`);
  for (const r of w.regions) {
    const target = world.regions.find((x) => x.id === r.id)!;
    if (r.label) target.label = shift(r.label, o);
  }
  for (const s of w.settlements) world.settlements.push({ ...s, pos: shift(s.pos, o) });
  for (const r of w.roads) world.roads.push({ ...r, id: `${tag}_${r.id}`, points: r.points.map((p) => shift(p, o)) } as RoadDef);
  for (const f of w.features ?? []) world.features!.push({ ...f, id: `${tag}_${f.id}`, points: f.points.map((p) => shift(p, o)), holes: f.holes?.map((h) => h.map((p) => shift(p, o))) });
  for (const s of w.sketches ?? []) (world.sketches ??= []).push({ ...s, id: `${tag}_${s.id}`, pos: shift(s.pos, o) } as SketchDef);
}
world.areas.find((a) => a.id === "a_region_18")!.name = w18.name;
world.areas.find((a) => a.id === "a_region_27")!.name = w27.name;
// The road west out of Westbrook (Region 18) ends at its bridge; it goes on to the north-east gate of Region 27.
{
  const bridge = world.roads.find((r) => r.id === "k18_road_westbrook_bridge")!;
  const end = bridge.points[bridge.points.length - 1];
  const gate = shift([621, 121], o27);
  world.roads.push({ id: "road_region_18_27", a: "r_westbrook", b: "r_north", kind: "highway", points: Math.hypot(end[0] - gate[0], end[1] - gate[1]) < 1 ? [end, [end[0] + 1, end[1]]] : [end, [Math.round((end[0] + gate[0]) / 2), Math.round((end[1] + gate[1]) / 2)], gate] });
}
addDuskwood(world);
addStranglethorn(world);
addDeadwind(world);
addSwampOfSorrows(world);
addBlastedLands(world);
addRedridgeMountains(world);
addBurningSteppes(world);
world.roads.sort((x, y) => x.id.localeCompare(y.id, "en", { numeric: true }));

// 6. Validate and write.
const content: ContentDef = JSON.parse(readFileSync("public/data/content/base.json", "utf8"));
for (const i of validateWorld(world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/worlds/continent-1.json", JSON.stringify(world));
const s18: ScenarioDef = JSON.parse(readFileSync("public/data/scenarios/kraina-18.json", "utf8"));
const s27: ScenarioDef = JSON.parse(readFileSync("public/data/scenarios/kraina-27.json", "utf8"));
const scenario: ScenarioDef = {
  ...s18,
  id: "continent-1-1",
  name: `${s18.name}, ${s27.name}, Duskwood, Stranglethorn Vale, Deadwind Pass, Swamp of Sorrows, Blasted Lands, Redridge Mountains i Burning Steppes`,
  world: "continent-1",
  factions: [...s18.factions, ...s27.factions.filter((f) => f.id !== "f_crown")],
};
for (const i of validateScenario(scenario, world, content)) console.log(i.severity, i.message);
writeFileSync("public/data/scenarios/continent-1.json", JSON.stringify(scenario, null, 2) + "\n");
console.log(`areas ${world.areas.length}, subregions ${world.regions.length}, towns ${world.settlements.length}, roads ${world.roads.length}, features ${world.features.length}`);

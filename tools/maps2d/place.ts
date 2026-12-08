/**
 * 2D painted maps, location scale: a simple drawn plan and a prompt for one place (a town, a farm, a tower).
 *
 * Arek's reference images (Goldshire, Darkshire, Sentinel Hill) show one place up close: every house,
 * fence and tree. This tool draws the plan for such an image. The march roads are cut from the world
 * map, so they leave the picture exactly where the game's roads go (to Stormwind, to Northshire...).
 * Buildings are laid out beside the roads, never on them; named landmarks come first, near the centre.
 * Arek gives plan.png + prompt.txt to an image model; meta.json says where the picture lies on the
 * world map (view = [x0, y0, W, H] in world units), so the painting can be put back in place.
 *
 *   NODE_PATH=$(npm root -g) npx -y tsx tools/maps2d/place.ts <out dir> <settlement id ...>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { Vec2, WorldDef, SettlementDef, RoadDef } from "../../src/core/data/types";
import { PLACES, ZONES } from "./lore";

/** Picture size: 3:2 like Arek's reference images. */
export const PX: [number, number] = [1536, 1024];
/** World units the picture spans across. A village fills the middle, its roads run out to the edges. */
const SPAN = 200;

/** A building of the plan: centre and size in world units, rotation in radians. */
interface Building { at: Vec2; size: [number, number]; rot: number; label?: string; kind: "landmark" | "house" | "square" | "tents" | "yard"; door?: Vec2; garden?: { at: Vec2; size: [number, number] } }

/** Hand-written landmarks of key places: name, footprint (world units), where from the centre (bearing in degrees, 0 = north), how far. */
type Landmark = { label: string; size: [number, number]; bearing: number; dist: number; kind?: Building["kind"] };
const LANDMARKS: Record<string, Landmark[]> = {
  s_goldshire: [
    { label: "Fountain square", size: [16, 16], bearing: 0, dist: 0, kind: "square" },
    { label: "Lion's Pride Inn", size: [22, 15], bearing: 200, dist: 18 },
    { label: "Blacksmith", size: [12, 9], bearing: 345, dist: 16 },
    { label: "Town Hall", size: [15, 11], bearing: 70, dist: 20 },
    { label: "Stables", size: [13, 8], bearing: 250, dist: 26 },
    { label: "Market stalls", size: [12, 8], bearing: 40, dist: 13, kind: "tents" },
    { label: "Chapel", size: [9, 13], bearing: 140, dist: 24 },
  ],
};
/** How many plain houses a place of this kind gets. */
const HOUSES: Record<string, number> = { capital: 60, major_site: 26, village: 22, port: 18, temple: 5, watchtower: 3, farm: 4, lumber: 5, mine: 4, quarry: 3, ruins: 6, crossroads: 2 };

const ROAD_PX: Record<string, number> = { highway: 30, road: 22, track: 12, pass: 20, bridge: 26, ford: 26, sea: 0 };
const ROAD_WORD: Record<string, string> = { highway: "main road", road: "dirt road", track: "footpath", pass: "mountain pass road", bridge: "road", ford: "road" };
const GROUND: Record<string, string> = {
  plains: "#9cc46e", forest: "#9cc46e", hills: "#aab86e", farmland: "#d9c86e", redridge: "#c08458", volcanic: "#4a4040",
  marsh: "#7a8a5a", barren: "#a39d90", blasted: "#c0684a", tainted: "#6a5a48", jungle: "#4f9a50",
};
const WOODS: Record<string, string> = { forest: "#3f7a34", plains: "#4f8a3e", hills: "#5a8a44", jungle: "#2f6a30", tainted: "#3a3a2c", redridge: "#8a5a2c", farmland: "#6a8a3e" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pts = (p: Vec2[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
const ring = (p: Vec2[]) => `M${pts(p).replace(/ /g, " L")}Z`;

function segDist(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
const lineDist = (p: Vec2, line: Vec2[]) => line.slice(1).reduce((m, q, i) => Math.min(m, segDist(p, line[i], q)), Infinity);
function inRing(p: Vec2, r: Vec2[]) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  }
  return inside;
}
/** Direction of the nearest road at p (radians), so houses face the street. */
function roadAngle(p: Vec2, lines: Vec2[][]) {
  let best = Infinity, ang = 0;
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const d = segDist(p, l[i - 1], l[i]);
    if (d < best) { best = d; ang = Math.atan2(l[i][1] - l[i - 1][1], l[i][0] - l[i - 1][0]); }
  }
  return ang;
}
/** Seeded random numbers, so a plan is the same on every run. */
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

export interface PlacePlan { id: string; svg: string; prompt: string; meta: { place: string; region: string; view: [number, number, number, number]; px: [number, number]; exits: { to: string; kind: string; at: Vec2 }[] } }

export function placePlan(world: WorldDef, place: SettlementDef): PlacePlan {
  const [cx, cy] = place.pos;
  const W = SPAN, H = (SPAN * PX[1]) / PX[0];
  const x0 = cx - W / 2, y0 = cy - H / 2;
  const u = W / PX[0]; // world units per pixel
  const region = world.regions.find((r) => r.id === place.region)!;
  const area = world.areas?.find((a) => a.id === region.area);
  const rnd = rng(place.id);
  const inView = (p: Vec2, m = 0) => p[0] > x0 + m && p[0] < x0 + W - m && p[1] > y0 + m && p[1] < y0 + H - m;

  // The roads that reach the picture, and where each leaves it.
  const near = (p: Vec2) => world.settlements.reduce((a, b) => (Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1]) < Math.hypot(a.pos[0] - p[0], a.pos[1] - p[1]) ? b : a));
  const roads: (RoadDef & { to: string })[] = [];
  for (const r of world.roads ?? []) {
    if (!r.points.some((p) => inView(p, -40)) || r.kind === "sea") continue;
    let line = r.points;
    const a = near(line[0]), b = near(line[line.length - 1]);
    if (b.id === place.id) line = [...line].reverse();
    const far = b.id === place.id ? a : b.id === place.id ? a : Math.hypot(line[0][0] - cx, line[0][1] - cy) < Math.hypot(line[line.length - 1][0] - cx, line[line.length - 1][1] - cy) ? b : a;
    roads.push({ ...r, points: line, to: far.name });
  }
  const exits: { to: string; kind: string; at: Vec2 }[] = [];
  for (const r of roads) {
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1], b = r.points[i];
      if (inView(a) && !inView(b)) {
        // Step along the segment to the frame.
        let t = 0;
        while (t < 1 && inView([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) t += 0.01;
        exits.push({ to: r.to, kind: r.kind, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] });
        break;
      }
    }
  }
  const roadLines = roads.map((r) => r.points);
  const water = (world.features ?? []).filter((f) => f.kind === "lake" || f.kind === "sea" || f.kind === "lava" || f.kind === "mountains");
  const ridges = (world.features ?? []).filter((f) => f.kind === "ridge");
  const rivers = (world.features ?? []).filter((f) => f.width);

  // Lay out the buildings: landmarks first, then houses along the roads near the centre.
  const placed: Building[] = [];
  const clear = (p: Vec2, r: number) =>
    inView(p, r + 4)
    && roadLines.every((l) => lineDist(p, l) > r + 4.5)
    && rivers.every((f) => lineDist(p, f.points) > r + (f.width ?? 0) / 2 + 2)
    && water.every((f) => !inRing(p, f.points) && lineDist(p, f.points) > r + 2)
    && ridges.every((f) => lineDist(p, f.points) > r + 3)
    && placed.every((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) > r + Math.max(...b.size) / 2 + 2.5);
  for (const lm of LANDMARKS[place.id] ?? []) {
    const r = Math.max(...lm.size) / 2;
    const want: Vec2 = [cx + Math.sin((lm.bearing * Math.PI) / 180) * lm.dist, cy - Math.cos((lm.bearing * Math.PI) / 180) * lm.dist];
    if (lm.kind === "square") { placed.push({ at: [cx, cy], size: lm.size, rot: 0, label: lm.label, kind: "square" }); continue; }
    let spot: Vec2 | undefined;
    for (let k = 0; k < 4000 && !spot; k++) {
      const a = k * 2.399, d = Math.sqrt(k) * 0.9;
      const p: Vec2 = [want[0] + Math.cos(a) * d, want[1] + Math.sin(a) * d];
      if (clear(p, r)) spot = p;
    }
    if (spot) placed.push({ at: spot, size: lm.size, rot: roadAngle(spot, roadLines), label: lm.label, kind: lm.kind ?? "landmark" });
  }
  const houses = HOUSES[place.kind] ?? 6;
  const reach = place.kind === "capital" ? 90 : place.kind === "village" || place.kind === "major_site" ? 55 : 28;
  for (let n = 0, tries = 0; n < houses && tries < 6000; tries++) {
    // Houses cling to the roads: pick a road point near the centre and step to one side.
    const l = roadLines[Math.floor(rnd() * roadLines.length)];
    if (!l) break;
    const i = 1 + Math.floor(rnd() * (l.length - 1)), t = rnd();
    const a = l[i - 1], b = l[i];
    const q: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (Math.hypot(q[0] - cx, q[1] - cy) > reach * (0.4 + rnd() * 0.6)) continue;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), side = rnd() < 0.5 ? -1 : 1;
    const size: [number, number] = [6 + rnd() * 4, 5 + rnd() * 2.5];
    const off = 4 + size[1] / 2 + 3 + rnd() * 6;
    const p: Vec2 = [q[0] - Math.sin(ang) * off * side, q[1] + Math.cos(ang) * off * side];
    if (!clear(p, Math.max(...size) / 2)) continue;
    // A garden plot behind some houses, away from the street.
    const back = off + size[1] / 2 + 4.5;
    const g: Vec2 = [q[0] - Math.sin(ang) * back * side, q[1] + Math.cos(ang) * back * side];
    const garden = rnd() < 0.55 && clear(g, 4) ? { at: g, size: [size[0] * 0.9, 5] as [number, number] } : undefined;
    placed.push({ at: p, size, rot: ang + (rnd() - 0.5) * 0.15, kind: "house", door: q, garden });
    if (garden) placed.push({ at: g, size: [garden.size[0], 4], rot: ang, kind: "yard" });
    n++;
  }

  // Draw. Ground, woods outside a clearing round the place and along the roads, water, fields, roads, buildings.
  const ground = GROUND[region.terrain] ?? "#9cc46e";
  const woods = WOODS[region.terrain];
  const out: string[] = [];
  out.push(`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="${woods ?? ground}"/>`);
  if (woods) {
    // The clearing: round the houses, and a band along every road.
    out.push(`<g fill="${ground}" stroke="${ground}" stroke-linecap="round" stroke-linejoin="round">`);
    out.push(`<circle cx="${cx}" cy="${cy}" r="${reach * 0.95}"/>`);
    for (const l of roadLines) out.push(`<polyline points="${pts(l)}" fill="none" stroke-width="${24}"/>`);
    for (const b of placed) out.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${Math.max(...b.size) * 0.9}"/>`);
    out.push(`</g>`);
  }
  for (const s of world.sketches ?? []) {
    if (!inView(s.pos, -30)) continue;
    const size = s.size ?? 24, t = `translate(${s.pos[0]} ${s.pos[1]}) rotate(${s.angle ?? 0})`;
    if (s.kind === "field") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#crop)" stroke="#7a5a32" stroke-width="${2 * u}" transform="${t}"/>`);
    else if (s.kind === "vineyard") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#vine)" stroke="#5a4a2a" stroke-width="${2 * u}" transform="${t}"/>`);
  }
  for (const f of water) {
    const fill = { sea: "#2f74b0", lake: "#3f86c0", lava: "#ff6a1a", mountains: "#8a8070" }[f.kind] ?? "#888";
    out.push(`<path d="${ring(f.points)}${(f.holes ?? []).map(ring).join("")}" fill="${fill}" fill-rule="evenodd" stroke="${f.kind === "mountains" ? "#4a4036" : "#2a5a80"}" stroke-width="${3 * u}"/>`);
    if (f.kind === "mountains") out.push(`<path d="${ring(f.points)}" fill="url(#peaks)"/>`);
  }
  for (const f of rivers) out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="${f.kind === "lava" ? "#ff6a1a" : "#3f86c0"}" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const f of (world.features ?? []).filter((f) => f.kind === "ridge")) out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="#6d5a44" stroke-width="${8 * u}" stroke-dasharray="${6 * u} ${4 * u}" stroke-linecap="round"/>`);
  for (const r of roads) {
    const w = (ROAD_PX[r.kind] ?? 22) * u;
    out.push(`<polyline points="${pts(r.points)}" fill="none" stroke="#5a3e22" stroke-width="${w + 6 * u}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<polyline points="${pts(r.points)}" fill="none" stroke="${r.kind === "highway" ? "#e8dcc0" : "#d4b27a"}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  // Small paths from the doors to the street, under the houses.
  for (const b of placed) if (b.door) out.push(`<line x1="${b.door[0]}" y1="${b.door[1]}" x2="${b.at[0]}" y2="${b.at[1]}" stroke="#c9a86a" stroke-width="${8 * u}" stroke-linecap="round"/>`);
  // Lone trees and bushes in the open ground, so the plan is not bare.
  const trees: Vec2[] = [];
  for (let k = 0; k < 400 && trees.length < 70; k++) {
    const p: Vec2 = [x0 + rnd() * W, y0 + rnd() * H];
    const d = Math.hypot(p[0] - cx, p[1] - cy);
    if (d < 10 || !clear(p, 2.5) || trees.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 5)) continue;
    trees.push(p);
  }
  for (const t of trees) out.push(`<circle cx="${t[0]}" cy="${t[1]}" r="${2 + rnd() * 1.6}" fill="#2f6a2a" stroke="#1f4a1a" stroke-width="${2 * u}"/>`);
  const labels: string[] = [];
  for (const b of placed) {
    const [w, h] = b.size;
    const t = `translate(${b.at[0]} ${b.at[1]}) rotate(${(b.rot * 180) / Math.PI})`;
    if (b.kind === "square") out.push(`<circle cx="${b.at[0]}" cy="${b.at[1]}" r="${w / 2}" fill="#c9c0ad" stroke="#5a4a3a" stroke-width="${3 * u}"/><circle cx="${b.at[0]}" cy="${b.at[1]}" r="${w / 9}" fill="#3f86c0" stroke="#5a4a3a" stroke-width="${2 * u}"/>`);
    else if (b.kind === "yard") out.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="url(#garden)" stroke="#6a5030" stroke-width="${2 * u}" transform="${t}"/>`);
    else if (b.kind === "tents") for (let k = 0; k < 3; k++) out.push(`<rect x="${-w / 2 + (k * w) / 3 + 0.4}" y="${-h / 2}" width="${w / 3 - 0.8}" height="${h}" fill="${["#c0453a", "#e8dcc0", "#3a6ab0"][k]}" stroke="#3a2a1a" stroke-width="${2 * u}" transform="${t}"/>`);
    else out.push(`<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="${b.kind === "landmark" ? "#7a4a2a" : "#9a6a42"}" stroke="#2a1608" stroke-width="${3 * u}" transform="${t}"/><line x1="${-w / 2}" y1="0" x2="${w / 2}" y2="0" stroke="#2a1608" stroke-width="${2 * u}" transform="${t}"/>`);
    if (b.label) labels.push(`<text x="${b.at[0]}" y="${b.at[1] - Math.max(w, h) / 2 - 6 * u}" font-size="${17 * u}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#111" stroke="#fff" stroke-width="${4 * u}" paint-order="stroke">${esc(b.label)}</text>`);
  }
  for (const e of exits) {
    const fx = (e.at[0] - x0) / W, fy = (e.at[1] - y0) / H;
    const anchor = fx < 0.02 ? "start" : fx > 0.98 ? "end" : "middle";
    const lx = e.at[0] + (fx < 0.02 ? 6 * u : fx > 0.98 ? -6 * u : 0), ly = e.at[1] + (fy < 0.02 ? 28 * u : fy > 0.98 ? -14 * u : -16 * u);
    labels.push(`<text x="${lx}" y="${ly}" font-size="${17 * u}" text-anchor="${anchor}" font-family="sans-serif" font-weight="bold" fill="#7a0010" stroke="#fff" stroke-width="${4 * u}" paint-order="stroke">to ${esc(e.to)}</text>`);
  }
  const defs = `<defs>
    <pattern id="crop" width="${8 * u}" height="${8 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="${8 * u}" height="${8 * u}" fill="#e8d46a"/><rect width="${3 * u}" height="${8 * u}" fill="#c7a94a"/></pattern>
    <pattern id="garden" width="${6 * u}" height="${6 * u}" patternUnits="userSpaceOnUse"><rect width="${6 * u}" height="${6 * u}" fill="#7a8a3a"/><rect width="${3 * u}" height="${6 * u}" fill="#5a6a2a"/></pattern>
    <pattern id="vine" width="${8 * u}" height="${8 * u}" patternUnits="userSpaceOnUse"><rect width="${8 * u}" height="${8 * u}" fill="#b8c47a"/><rect width="${3 * u}" height="${8 * u}" fill="#6a4a7a"/></pattern>
    <pattern id="peaks" width="${24 * u}" height="${18 * u}" patternUnits="userSpaceOnUse"><path d="M0,${18 * u} L${12 * u},0 L${24 * u},${18 * u}" fill="none" stroke="#4a4036" stroke-width="${2 * u}"/></pattern>
  </defs>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${W} ${H}" width="${PX[0]}" height="${PX[1]}">${defs}${out.join("")}${labels.join("")}</svg>`;

  // The prompt.
  const where = (p: Vec2) => {
    const fx = (p[0] - x0) / W, fy = (p[1] - y0) / H;
    const v = fy < 0.33 ? "top" : fy > 0.67 ? "bottom" : "", h = fx < 0.33 ? "left" : fx > 0.67 ? "right" : "";
    return v || h ? `${v}${v && h ? "-" : ""}${h}` : "middle";
  };
  const zone = area?.name ?? "";
  const prompt = [
    `Create a highly detailed top-down map of "${place.name}" in ${zone}, for a fantasy strategy game. Soldiers will march along its roads and fight between its houses.`,
    ``,
    `STYLE: realistic hand-painted fantasy map seen straight from above (orthographic, no horizon, no tilt), like a detailed tabletop battle map: every roof tile, tree crown, fence, garden bed, barrel, cart and rock drawn by hand, soft natural light and shadows. If a style reference image is attached, match its style exactly.`,
    ``,
    `LAYOUT: the attached plan is a simple drawing of this exact place. Keep everything where the plan has it. The ROAD ENDS matter most: every road must leave the picture at exactly the same edge point as in the plan, because the game connects them to the neighbouring maps. Inside the picture the roads may bend naturally around houses, hills and trees, but each edge point must stay connected by road to the village centre. Do not remove or merge roads; you may add small paths and alleys between houses.`,
    `Plan legend: pale wide line = main cobbled or packed road; tan line = dirt road; dark green = woodland (dense trees seen from above); light ground = open meadow or yards; blue = water; grey with peak marks = mountains or cliffs (impassable); dashed brown line = a ridge or escarpment; yellow striped patch = crop field; purple striped patch = vineyard; small dark green circles = single trees and bushes; olive striped patches = vegetable gardens behind houses; thin tan lines = footpaths from doors to the street; brown rectangles = buildings (paint each as a roof seen from above, same place, size and direction; the darker labelled ones are landmarks); grey circle = paved square with a fountain; coloured strips = market stalls. Red text at the edges only says where each road leads: do not paint it.`,
    ``,
    `THE LAND (${zone}): ${ZONES[zone.toLowerCase()] ?? ""}`,
    `THIS PLACE: ${PLACES[place.id] ?? place.kind}`,
    ...((LANDMARKS[place.id] ?? []).length ? [``, `LANDMARKS (make each recognisable at its labelled spot): ${(LANDMARKS[place.id] ?? []).map((l) => l.label).join(", ")}.`] : []),
    ``,
    `ROADS leaving the picture: ${exits.map((e) => `a ${ROAD_WORD[e.kind] ?? "road"} to ${e.to} at the ${where(e.at)} edge`).join("; ")}.`,
    ``,
    `Fill the rest with fitting detail: gardens, fences, woodpiles, wells, carts, hay, rocks, bushes and paths. Keep the roads and the space between houses clear and walkable.`,
    `Do NOT draw: text, labels, names, a compass, a legend, a frame or border, people or soldiers. Full-bleed image, landscape 3:2.`,
  ].join("\n");

  return { id: place.id, svg, prompt, meta: { place: place.id, region: region.id, view: [x0, y0, W, H], px: PX, exits } };
}

async function main() {
  const [outDir = "maps2d-places", ...ids] = process.argv.slice(2);
  const world: WorldDef = JSON.parse(readFileSync(new URL("../../public/data/worlds/continent-1.json", import.meta.url), "utf8"));
  const list = world.settlements.filter((s) => ids.includes(s.id));
  const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: PX[0], height: PX[1] } });
  for (const place of list) {
    const p = placePlan(world, place);
    const dir = join(outDir, place.id);
    mkdirSync(dir, { recursive: true });
    await page.setContent(`<html><body style="margin:0">${p.svg}</body></html>`);
    await page.screenshot({ path: join(dir, "plan.png") });
    writeFileSync(join(dir, "prompt.txt"), p.prompt + "\n");
    writeFileSync(join(dir, "meta.json"), JSON.stringify(p.meta, null, 1));
    console.log(`${place.id}: ${place.name}, exits: ${p.meta.exits.map((e) => e.to).join(", ")}`);
  }
  await browser.close();
}

if (process.argv[1]?.endsWith("place.ts")) main();

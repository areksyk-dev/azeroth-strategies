/**
 * 2D painted maps, step 1: a mockup and a prompt for every subregion of the named zones.
 *
 * The mockup is a flat colour-coded crop of our world map around one subregion: land by terrain,
 * sea, lakes, rivers, lava, mountains, ridges, every road exactly where the world map has it (by
 * kind), the settlements with their names, and the fields, vineyards and towers sketched on the map.
 * The prompt asks an image model (Gemini, ChatGPT) to paint that exact layout as a detailed
 * hand-painted map, with the zone's look and each place's description (tools/maps2d/lore.ts).
 * meta.json keeps the crop in world units, so the painting can be laid back onto the world map.
 *
 *   NODE_PATH=$(npm root -g) npx -y tsx tools/maps2d/mockup.ts <out dir> [subregion id ...]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import type { Vec2, WorldDef, RegionDef, SettlementDef } from "../../src/core/data/types";
import { PLACES, SUBREGIONS, ZONES } from "./lore";

/** Aspect ratios the image models offer. */
const RATIOS: [string, number][] = [["1:1", 1], ["5:4", 1.25], ["4:3", 4 / 3], ["3:2", 1.5], ["16:9", 16 / 9], ["21:9", 21 / 9], ["4:5", 0.8], ["3:4", 0.75], ["2:3", 2 / 3], ["9:16", 9 / 16]];
const LONG_SIDE = 1536;

const TERRAIN: Record<string, string> = {
  plains: "#9cc46e", forest: "#5f9a48", hills: "#aab86e", farmland: "#d9c86e", redridge: "#c08458", volcanic: "#4a4040",
  marsh: "#7a8a5a", barren: "#a39d90", blasted: "#c0684a", tainted: "#6a5a48", jungle: "#3f8a44",
};
const TERRAIN_WORD: Record<string, string> = {
  plains: "meadows", forest: "woodland", hills: "hills", farmland: "farmland", redridge: "red rocky hills and autumn woods", volcanic: "volcanic ash and rock",
  marsh: "marsh", barren: "barren rock", blasted: "scorched red wasteland", tainted: "poisoned dead forest", jungle: "jungle",
};
/** Footprint radius of a place on the mockup, by kind, in map units. */
const FOOT: Record<string, number> = { capital: 70, major_site: 34, village: 22, port: 22, temple: 20, watchtower: 12, ruins: 16, farm: 14, lumber: 14, mine: 12, quarry: 14, crossroads: 6 };
const ROAD: Record<string, { w: number; color: string; dash?: string; word: string }> = {
  highway: { w: 9, color: "#e6dcc4", word: "a wide main road (cobbled in human lands, packed earth or planks elsewhere)" },
  road: { w: 6, color: "#d8b77a", word: "a dirt road" },
  track: { w: 3.5, color: "#c9a86a", dash: "8 5", word: "a narrow track or footpath" },
  pass: { w: 5, color: "#9a7a52", word: "a mountain pass road" },
  bridge: { w: 7, color: "#7a4e2a", word: "a road crossing a bridge" },
  ford: { w: 7, color: "#a8d8f0", word: "a road crossing a ford" },
  sea: { w: 3, color: "#ffffff", dash: "4 6", word: "a sea route for boats" },
};

const pts = (p: Vec2[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const ring = (p: Vec2[]) => `M${pts(p).replace(/ /g, " L")}Z`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

export interface Mockup { id: string; svg: string; prompt: string; meta: { region: string; view: [number, number, number, number]; ratio: string; px: [number, number] } }

export function mockup(world: WorldDef, region: RegionDef): Mockup {
  const V = world.vertices as unknown as Record<string, Vec2>;
  const rings = (r: RegionDef) => r.parts.map((part) => part.map((v) => V[v]));
  const own = rings(region).flat();
  const xs = own.map((p) => p[0]), ys = own.map((p) => p[1]);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(x1 - x0, y1 - y0) * 0.1 + 20;
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  // Widen the crop to the nearest ratio the image models make.
  const want = (x1 - x0) / (y1 - y0);
  const [ratio, r] = RATIOS.reduce((a, b) => (Math.abs(Math.log(b[1] / want)) < Math.abs(Math.log(a[1] / want)) ? b : a));
  if (r > want) { const w = (y1 - y0) * r, c = (x0 + x1) / 2; x0 = c - w / 2; x1 = c + w / 2; }
  else { const h = (x1 - x0) / r, c = (y0 + y1) / 2; y0 = c - h / 2; y1 = c + h / 2; }
  const W = x1 - x0, H = y1 - y0;
  const px: [number, number] = r >= 1 ? [LONG_SIDE, Math.round(LONG_SIDE / r)] : [Math.round(LONG_SIDE * r), LONG_SIDE];
  const u = W / px[0]; // map units per pixel, for line widths and text that stay readable

  const out: string[] = [];
  out.push(`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" fill="#2f74b0"/>`);
  for (const rg of world.regions) out.push(`<path d="${rings(rg).map(ring).join("")}" fill="${TERRAIN[rg.terrain] ?? "#9cc46e"}" fill-rule="evenodd"/>`);
  // Neighbours paler: the model paints them too, but they are not this map's subject.
  out.push(`<path d="M${x0},${y0}h${W}v${H}h${-W}Z${rings(region).map(ring).join("")}" fill="#ffffff" fill-opacity="0.28" fill-rule="evenodd"/>`);
  for (const f of world.features ?? []) {
    const holes = (f.holes ?? []).map(ring).join("");
    if (f.width) {
      const col = f.kind === "lava" ? "#ff6a1a" : f.kind === "river" ? "#3f86c0" : "#777";
      out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="${col}" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
    } else if (f.kind === "ridge") {
      out.push(`<polyline points="${pts(f.points)}" fill="none" stroke="#6d5a44" stroke-width="${5 * u * 1.5}" stroke-dasharray="${2 * u} ${2 * u}" stroke-linecap="round"/>`);
    } else {
      const fill = { sea: "#2f74b0", lake: "#3f86c0", lava: "#ff6a1a", mountains: "#8a8070" }[f.kind] ?? "#888";
      out.push(`<path d="${ring(f.points)}${holes}" fill="${fill}" fill-rule="evenodd"${f.kind === "mountains" ? ` stroke="#4a4036" stroke-width="${2 * u}"` : ""}/>`);
      if (f.kind === "mountains") out.push(`<path d="${ring(f.points)}${holes}" fill="url(#peaks)" fill-rule="evenodd"/>`);
    }
  }
  for (const s of world.sketches ?? []) {
    const size = s.size ?? 24, a = s.angle ?? 0;
    const t = `translate(${s.pos[0]} ${s.pos[1]}) rotate(${a})`;
    if (s.kind === "field") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#crop)" stroke="#7a5a32" stroke-width="${u}" transform="${t}"/>`);
    else if (s.kind === "vineyard") out.push(`<rect x="${-size / 2}" y="${-size / 3}" width="${size}" height="${(size * 2) / 3}" fill="url(#vine)" stroke="#5a4a2a" stroke-width="${u}" transform="${t}"/>`);
    else out.push(`<circle cx="${s.pos[0]}" cy="${s.pos[1]}" r="${Math.max(4, size / 4)}" fill="#6a3a22" stroke="#fff" stroke-width="${u}"/>`);
  }
  const inView = (p: Vec2) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1;
  const places = world.settlements.filter((s) => inView(s.pos));
  const labels: string[] = [];
  for (const s of places) {
    const mine = s.region === region.id;
    const rr = FOOT[s.kind] ?? 14;
    out.push(`<circle cx="${s.pos[0]}" cy="${s.pos[1]}" r="${rr}" fill="#8a5232" fill-opacity="${mine ? 0.75 : 0.45}" stroke="#2a1608" stroke-width="${1.5 * u}"/>`);
    const fs = (mine ? 15 : 11) * u;
    labels.push(`<text x="${s.pos[0]}" y="${s.pos[1] - rr - 4 * u}" font-size="${fs}" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="${mine ? "#111" : "#444"}" stroke="#fff" stroke-width="${3 * u}" paint-order="stroke">${esc(s.name)}</text>`);
  }
  for (const rd of world.roads ?? []) {
    const st = ROAD[rd.kind] ?? ROAD.road;
    out.push(`<polyline points="${pts(rd.points)}" fill="none" stroke="#3a2a1a" stroke-opacity="0.5" stroke-width="${st.w + 2.5}" stroke-linecap="round" stroke-linejoin="round"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""}/>`);
    out.push(`<polyline points="${pts(rd.points)}" fill="none" stroke="${st.color}" stroke-width="${st.w}" stroke-linecap="round" stroke-linejoin="round"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""}/>`);
  }
  out.push(`<path d="${rings(region).map(ring).join("")}" fill="none" stroke="#c0182a" stroke-width="${3 * u}" stroke-dasharray="${10 * u} ${6 * u}"/>`);
  const defs = `<defs>
    <pattern id="crop" width="${6 * u}" height="${6 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="${6 * u}" height="${6 * u}" fill="#e8d46a"/><rect width="${2.5 * u}" height="${6 * u}" fill="#c7a94a"/></pattern>
    <pattern id="vine" width="${6 * u}" height="${6 * u}" patternUnits="userSpaceOnUse"><rect width="${6 * u}" height="${6 * u}" fill="#b8c47a"/><rect width="${2.5 * u}" height="${6 * u}" fill="#6a4a7a"/></pattern>
    <pattern id="peaks" width="${16 * u}" height="${12 * u}" patternUnits="userSpaceOnUse"><path d="M0,${12 * u} L${8 * u},0 L${16 * u},${12 * u}" fill="none" stroke="#4a4036" stroke-width="${1.5 * u}"/></pattern>
  </defs>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${W} ${H}" width="${px[0]}" height="${px[1]}">${defs}${out.join("")}${labels.join("")}</svg>`;
  return { id: region.id, svg, prompt: promptFor(world, region, places, [x0, y0, W, H], ratio), meta: { region: region.id, view: [x0, y0, W, H], ratio, px } };
}

/** "the north-west", "the centre"... of the image. */
function where(p: Vec2, [x0, y0, W, H]: number[]) {
  const fx = (p[0] - x0) / W, fy = (p[1] - y0) / H;
  const v = fy < 0.36 ? "north" : fy > 0.64 ? "south" : "", h = fx < 0.36 ? "west" : fx > 0.64 ? "east" : "";
  return v || h ? `${v}${v && h ? "-" : ""}${h}` : "centre";
}

function promptFor(world: WorldDef, region: RegionDef, places: SettlementDef[], view: number[], ratio: string) {
  const area = world.areas?.find((a) => a.id === region.area);
  const zoneName = area?.name ?? "";
  const zone = ZONES[zoneName.toLowerCase()] ?? "";
  const mine = places.filter((s) => s.region === region.id);
  const others = places.filter((s) => s.region !== region.id);
  const near = (p: Vec2) => world.settlements.reduce((a, b) => (Math.hypot(b.pos[0] - p[0], b.pos[1] - p[1]) < Math.hypot(a.pos[0] - p[0], a.pos[1] - p[1]) ? b : a));
  const [x0, y0, W, H] = view;
  const inView = (p: Vec2) => p[0] > x0 && p[0] < x1(view) && p[1] > y0 && p[1] < y0 + H;
  function x1(v: number[]) { return v[0] + v[2]; }
  // The roads of this subregion, by the places they join (segments split at junctions merge into one line).
  const roads = [...new Set((world.roads ?? []).filter((r) => r.a === region.id || r.b === region.id).flatMap((r) => {
    const a = near(r.points[0]), b = near(r.points[r.points.length - 1]);
    if (a.id === b.id) return [];
    const [p, q] = [a.name, b.name].sort();
    return [`- ${(ROAD[r.kind] ?? ROAD.road).word}${r.name ? ` ("${r.name}")` : ""} between ${p} and ${q}`];
  }))];
  const lines = [
    `Create a highly detailed top-down 2D map of "${region.name}", a part of ${zoneName}, for a fantasy strategy game. Armies will march along its roads and fight battles at its towns.`,
    ``,
    `STYLE: hand-painted illustrated fantasy map seen straight from above (orthographic, no horizon, no perspective tilt). Rich painterly detail: every tree, roof, fence, field row, rock, cart and barrel is drawn by hand. Soft shading and warm light. If a style reference image is attached, match its style exactly.`,
    ``,
    `LAYOUT: the attached mockup image is a colour-coded plan of this exact area. Follow it exactly: keep every road, river, lake, coast, mountain and place in the same position, size and shape. The ROADS are the most important: each road must run exactly along the line drawn in the mockup, with the same bends and junctions, because the game moves armies along them.`,
    `Mockup legend: pale grey-white wide line = main road; tan line = dirt road; thin dashed tan line = track or footpath; brown line = mountain pass; dark brown segment = bridge; pale blue segment = ford; white dashed line over water = sea route (paint only water there); blue = sea, lakes and rivers; orange = lava; grey-brown with peak marks = mountains (impassable); dashed brown line = a ridge or escarpment; yellow striped patch = crop field; purple striped patch = vineyard; small brown dot = tower, camp or lone building; brown circles = settlements (paint the buildings described below inside them, at the same scale); red dashed line = border of ${region.name}; paler land outside it = neighbouring lands (paint them too, in their own style, with a little less detail).`,
    `Ground colour in the mockup only marks the terrain type: ${[...new Set(world.regions.filter((r) => r.parts.flat().some((v) => inView((world.vertices as unknown as Record<string, Vec2>)[v]))).map((r) => r.terrain))].map((t) => `${TERRAIN_WORD[t] ?? t}`).join(", ")}. Paint the real land, not flat colours.`,
    ``,
    `THE LAND (${zoneName}): ${zone}`,
    `THIS AREA: ${SUBREGIONS[region.id] ?? ""}`,
    ``,
    `PLACES in ${region.name} (make each recognisable at its circle):`,
    ...mine.map((s) => `- ${s.name} (${where(s.pos, view)}): ${PLACES[s.id] ?? s.kind}`),
    ...(others.length ? [``, `Neighbouring places at the edges (paint them smaller): ${others.map((s) => `${s.name} (${where(s.pos, view)})`).join(", ")}.`] : []),
    ``,
    `ROADS in view (follow the mockup lines):`,
    ...roads,
    ``,
    `Between the places fill the land with the zone's natural detail: woods, groves, meadows, farms, rocks, streams and small paths, as fits ${zoneName}. Keep open ground around the roads and towns, where armies will meet.`,
    `Do NOT draw: text, labels, names, a compass, a legend, a frame or border, the red dashed line, people or soldiers. Full-bleed image, aspect ratio ${ratio}.`,
  ];
  return lines.join("\n");
}

async function main() {
  const [outDir = "maps2d-out", ...ids] = process.argv.slice(2);
  const world: WorldDef = JSON.parse(readFileSync(new URL("../../public/data/worlds/continent-1.json", import.meta.url), "utf8"));
  const named = new Set((world.areas ?? []).filter((a) => ZONES[a.name.toLowerCase()]).map((a) => a.id));
  const list = world.regions.filter((r) => (ids.length ? ids.includes(r.id) : named.has(r.area)));
  const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const region of list) {
    const m = mockup(world, region);
    const dir = join(outDir, region.id);
    mkdirSync(dir, { recursive: true });
    await page.setViewportSize({ width: m.meta.px[0], height: m.meta.px[1] });
    await page.setContent(`<html><body style="margin:0">${m.svg}</body></html>`);
    await page.screenshot({ path: join(dir, "makieta.png") });
    writeFileSync(join(dir, "prompt.txt"), m.prompt + "\n");
    writeFileSync(join(dir, "meta.json"), JSON.stringify(m.meta, null, 1));
    console.log(`${region.id}: ${region.name} ${m.meta.ratio}`);
  }
  await browser.close();
}

if (process.argv[1]?.endsWith("mockup.ts")) main();

/**
 * Painted battlefields, step 1: the layout sketch and the prompt for one place.
 *
 * For each settlement we take the battlefield the simulation uses (siteFor), draw it as a flat
 * colour-coded plan (meadow, roads, forest, water, buildings with names, hills, rock) and write a
 * prompt that asks an image model to paint that exact plan in the style of a reference map.
 * Because the painting follows our plan, the simulation's ground grid matches what the player sees.
 *
 *   npx -y tsx tools/battlemaps/sketch.ts [out dir] [settlement id ...]
 *
 * Writes <out>/<id>/sketch.png and <out>/<id>/prompt.txt. Needs Playwright to turn the SVG plan into
 * a PNG (local or global; for a global one set NODE_PATH to `npm root -g`).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { siteFor } from "../../src/core/battle/places";
import type { BattleSiteDef, SiteFeature } from "../../src/core/battle/field";
import type { Vec2 } from "../../src/core/data/types";

/** The painting's pixel size: 3:2, the nearest ratio the image model offers to our 360 x 248 m field. */
export const PAINT_W = 1536, PAINT_H = 1024;

/** How each zone should look, for the prompt (from the zone descriptions; original wording). */
export const ZONE_TEXT: Record<string, string> = {
  "elwynn forest": "lush green meadows, oak and birch woods, wildflowers, tidy farmland, a peaceful pastoral kingdom heartland",
  westfall: "golden-yellow dry grassland and wheat fields, scattered windmills and scarecrows, few trees, dusty dirt roads, abandoned farms",
  "redridge mountains": "red-brown rocky hills, autumn forests in orange and crimson, clear blue lake, stone and timber houses",
  duskwood: "dark gloomy forest under permanent dusk, twisted bare trees, mist, overgrown graveyards, muted blue-green and grey palette",
  "swamp of sorrows": "murky green-brown swamp, stagnant pools, mangroves and hanging moss, foggy and damp",
  "deadwind pass": "barren grey canyon, dead leafless trees, cracked stone, cold desaturated colours",
  "blasted lands": "scorched red desert, cracked earth, jagged rock spires, demonic ruins, no vegetation",
  "burning steppes": "charred black rock and ash plains, rivers of glowing lava, smoke, embers, no living plants",
  "stranglethorn vale": "dense tropical jungle, palm trees and vines, rich green, ancient overgrown stone ruins, warm humid light",
};
const DEFAULT_ZONE = "green temperate countryside with meadows, woods and farmland";

const LEGEND = [
  "light green = open meadow (paint as grass and ground typical of the zone)",
  "tan lines = dirt or cobbled roads",
  "dark green areas = forest (dense trees seen from above)",
  "blue = water (river, lake or sea); orange = lava",
  "brown boxes = buildings, drawn as roofs seen from above, same position, size and orientation; labelled ones are landmarks",
  "brown bars over water = bridges; pale blue circles = shallow fords",
  "lighter rings = hills; grey bands = impassable rocky ridges and cliffs",
  "yellow striped patches = crop fields with fences",
  "dark grey thick lines = stone town walls with gate gaps",
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const pts = (p: Vec2[]) => p.map(([x, y]) => `${x},${y}`).join(" ");

/** The plan as SVG, in field metres (x east, y south). */
export function sketchSvg(site: BattleSiteDef): string {
  const [W, H] = site.size;
  const by = (k: SiteFeature["kind"]) => site.features.filter((f) => f.kind === k) as never[];
  const out: string[] = [];
  out.push(`<rect width="${W}" height="${H}" fill="#9cc46e"/>`);
  out.push(`<defs><pattern id="crop" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="3" height="3" fill="#e2cf6a"/><rect width="1.2" height="3" fill="#c7a94a"/></pattern></defs>`);
  for (const f of by("farm") as Extract<SiteFeature, { kind: "farm" }>[]) out.push(`<polygon points="${pts(f.poly)}" fill="url(#crop)" stroke="#7a5a32" stroke-width="0.8"/>`);
  for (const f of by("hill") as Extract<SiteFeature, { kind: "hill" }>[]) {
    for (let i = 3; i >= 1; i--) out.push(`<circle cx="${f.at[0]}" cy="${f.at[1]}" r="${(f.r * i) / 3}" fill="#c8dc96" fill-opacity="0.35" stroke="#6f8a4a" stroke-width="0.5"/>`);
  }
  for (const f of by("ridge") as Extract<SiteFeature, { kind: "ridge" }>[]) {
    out.push(`<polyline points="${pts(f.path)}" fill="none" stroke="#b9b2a0" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
    out.push(`<polyline points="${pts(f.path)}" fill="none" stroke="#6d6760" stroke-width="${f.width * 0.45}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  for (const f of by("forest") as Extract<SiteFeature, { kind: "forest" }>[]) out.push(`<polygon points="${pts(f.poly)}" fill="#2f6a2c" stroke="#1d461c" stroke-width="0.8"/>`);
  for (const f of by("river") as Extract<SiteFeature, { kind: "river" }>[]) out.push(`<polyline points="${pts(f.path)}" fill="none" stroke="${f.lava ? "#ff6a1a" : "#3f86c0"}" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  for (const f of by("ford") as Extract<SiteFeature, { kind: "ford" }>[]) out.push(`<circle cx="${f.at[0]}" cy="${f.at[1]}" r="${f.r}" fill="#9fd0ee"/>`);
  for (const f of by("road") as Extract<SiteFeature, { kind: "road" }>[]) out.push(`<polyline points="${pts(f.path)}" fill="none" stroke="#dcc28c" stroke-width="${f.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
  // The sea after the roads: a road that runs to the shore ends there.
  for (const f of by("sea") as Extract<SiteFeature, { kind: "sea" }>[]) out.push(`<polygon points="${pts(f.poly)}" fill="#3f86c0"/>`);
  for (const f of by("bridge") as Extract<SiteFeature, { kind: "bridge" }>[]) {
    // Across the river at that point: find the river's direction there.
    const river = (by("river") as Extract<SiteFeature, { kind: "river" }>[])[0];
    let ang = 0;
    if (river) {
      let best = Infinity;
      for (let i = 1; i < river.path.length; i++) {
        const [a, b] = [river.path[i - 1], river.path[i]];
        const d = Math.hypot((a[0] + b[0]) / 2 - f.at[0], (a[1] + b[1]) / 2 - f.at[1]);
        if (d < best) { best = d; ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + 90; }
      }
    }
    out.push(`<rect x="${-f.r}" y="-4.5" width="${f.r * 2}" height="9" fill="#7a4e2a" transform="translate(${f.at[0]} ${f.at[1]}) rotate(${ang})"/>`);
  }
  for (const f of by("walls") as Extract<SiteFeature, { kind: "walls" }>[]) out.push(`<polygon points="${pts(f.poly)}" fill="none" stroke="#4a4a50" stroke-width="${f.width}"/>`);
  const labels: string[] = [];
  for (const f of by("building") as Extract<SiteFeature, { kind: "building" }>[]) {
    const deg = ((f.rot ?? 0) * 180) / Math.PI;
    const fill = f.style ? "#6a3a22" : "#9a5a34";
    out.push(`<rect x="${-f.size[0] / 2}" y="${-f.size[1] / 2}" width="${f.size[0]}" height="${f.size[1]}" fill="${fill}" stroke="#3a2010" stroke-width="0.6" transform="translate(${f.at[0]} ${f.at[1]}) rotate(${deg})"/>`);
    const name = f.label ?? (f.style && !["logs", "stones", "brazier", "post", "tent", "hut", "grave"].includes(f.style) ? f.style : undefined);
    if (name) labels.push(`<text x="${f.at[0]}" y="${f.at[1] - f.size[1] / 2 - 2}" font-size="5.5" text-anchor="middle" font-family="sans-serif" font-weight="bold" fill="#111" stroke="#fff" stroke-width="1.2" paint-order="stroke">${esc(name)}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${PAINT_W}" height="${PAINT_H}" preserveAspectRatio="none">${out.join("")}${labels.join("")}</svg>`;
}

/** Names of the landmarks on the plan, for the prompt. */
function landmarks(site: BattleSiteDef) {
  return site.features.flatMap((f) => (f.kind === "building" && f.label ? [f.label] : []));
}

export function promptFor(site: BattleSiteDef): string {
  const zone = site.look ? ZONE_TEXT[site.look] ?? DEFAULT_ZONE : DEFAULT_ZONE;
  const marks = landmarks(site);
  const culture = site.culture && site.culture !== "human" ? `Buildings are ${site.culture} style. ` : site.town ? "Buildings are stone houses with slate roofs. " : "Buildings are timber-framed cottages with thatch or tiled roofs. ";
  return [
    `Paint a top-down battlefield map of the place "${site.name}"${site.look ? ` in ${site.look.replace(/\b\w/g, (c) => c.toUpperCase())}` : ""} for a fantasy strategy game.`,
    `Style: match the FIRST image exactly: hand-painted illustrated fantasy map, rich detail, soft painterly shading, warm light, crisp outlines, every tree, fence, cart, barrel and stone drawn by hand.`,
    `Layout: follow the SECOND image exactly. It is a colour-coded plan seen straight from above; keep every element in the same position, size and shape. Legend: ${LEGEND.join("; ")}.`,
    `Land and mood: ${zone}. ${culture}`,
    marks.length ? `Landmarks to make recognisable at their marked spots: ${marks.join(", ")}.` : "",
    `Fill the open ground with small natural detail (paths, grass tufts, rocks, bushes, fences, haystacks) but keep it open and walkable: armies will fight on it.`,
    `Camera straight down (orthographic, no horizon, no perspective tilt). No text, no labels, no banners, no compass, no frame, no soldiers or people. Full-bleed image, landscape 3:2.`,
  ].filter(Boolean).join("\n");
}

async function main() {
  const [outDir = "battlemaps-out", ...ids] = process.argv.slice(2);
  const load = (p: string) => JSON.parse(readFileSync(new URL(`../../public/data/${p}`, import.meta.url), "utf8"));
  const world = load("worlds/continent-1.json");
  const battlesites: Record<string, BattleSiteDef> = {};
  for (const id of load("battlesites/index.json") as string[]) battlesites[id] = load(`battlesites/${id}.json`);
  const data = { world, battlesites };
  const list: string[] = ids.length ? ids : world.settlements.map((s: { id: string }) => s.id);
  const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: PAINT_W, height: PAINT_H } });
  for (const id of list) {
    const site = siteFor(data, id);
    const dir = join(outDir, id);
    mkdirSync(dir, { recursive: true });
    await page.setContent(`<html><body style="margin:0">${sketchSvg(site)}</body></html>`);
    await page.screenshot({ path: join(dir, "sketch.png"), clip: { x: 0, y: 0, width: PAINT_W, height: PAINT_H } });
    writeFileSync(join(dir, "prompt.txt"), promptFor(site) + "\n");
    writeFileSync(join(dir, "site.json"), JSON.stringify(site));
    console.log(`${id}: ${site.name} (${site.look ?? "-"})`);
  }
  await browser.close();
}

if (process.argv[1]?.endsWith("sketch.ts")) main();

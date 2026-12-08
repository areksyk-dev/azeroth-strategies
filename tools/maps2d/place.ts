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
import type { WorldDef, SettlementDef } from "../../src/core/data/types";
import { PX, SPAN, edgeWord, placePlan } from "../../src/core/geo/placePlan";
import { PLACES, ZONES } from "./lore";

/** The prompt: short and free (Arek): only the road ends are fixed. */
export function placePrompt(world: WorldDef, place: SettlementDef, plan: ReturnType<typeof placePlan>) {
  const region = world.regions.find((r) => r.id === place.region);
  const zone = world.areas?.find((a) => a.id === region?.area)?.name ?? "";
  return [
    `Top-down painted fantasy map of "${place.name}" in ${zone}, in the style of the first image (if attached). ${(ZONES[zone.toLowerCase()] ?? "").replace(/\.$/, "")}.`,
    `${PLACES[place.id] ?? place.kind}`,
    `Use the plan image only as a loose guide for the layout; paint it freely and naturally. One rule: roads must leave the picture at the same edge points as in the plan (${plan.meta.exits.map((e) => `${edgeWord(e.at, plan.meta.view)} edge`).join(", ")}) and all connect to the village.`,
    `No text, labels, frame or people. Camera straight down, 3:2.`,
  ].join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  // --span=200: the view width in world units (Goldshire's first painting used 200).
  const span = Number(args.find((a) => a.startsWith("--span="))?.slice(7) ?? SPAN);
  const [outDir = "maps2d-places", ...ids] = args.filter((a) => !a.startsWith("--"));
  const world: WorldDef = JSON.parse(readFileSync(new URL("../../public/data/worlds/continent-1.json", import.meta.url), "utf8"));
  const list = world.settlements.filter((s) => ids.includes(s.id));
  const { chromium } = createRequire(import.meta.url)("playwright") as typeof import("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: PX[0], height: PX[1] } });
  for (const place of list) {
    const p = placePlan(world, place, span);
    const dir = join(outDir, place.id);
    mkdirSync(dir, { recursive: true });
    await page.setContent(`<html><body style="margin:0">${p.svg}</body></html>`);
    await page.screenshot({ path: join(dir, "plan.png") });
    writeFileSync(join(dir, "prompt.txt"), placePrompt(world, place, p) + "\n");
    writeFileSync(join(dir, "meta.json"), JSON.stringify(p.meta, null, 1));
    console.log(`${place.id}: ${place.name}, exits: ${p.meta.exits.map((e) => e.to).join(", ")}`);
  }
  await browser.close();
}

if (process.argv[1]?.endsWith("place.ts")) main();

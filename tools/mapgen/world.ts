/**
 * What the world map says about each subregion of a zone: the roads, water and high ground inside
 * its picture, so a generated map shows the same land the player sees from above.
 *   npx tsx tools/mapgen/world.ts <out.json>
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { Vec2, WorldDef } from "../../src/core/data/types";
import { placePlan } from "../../src/core/geo/placePlan";

/** The painted Goldshire covers 400 world units; every generated map keeps that scale. */
export const SPAN = 400;
const ZONES = ["Elwynn", "Westfall", "Duskwood"];

const world: WorldDef = JSON.parse(readFileSync(new URL("../../public/data/worlds/continent-1.json", import.meta.url), "utf8"));
const out: Record<string, unknown> = {};
for (const place of world.settlements) {
  const region = world.regions.find((r) => r.id === place.region);
  const zone = world.areas?.find((a) => a.id === region?.area)?.name ?? "";
  if (!ZONES.some((z) => zone.includes(z))) continue;
  const plan = placePlan(world, place, SPAN, { labels: false });
  const [x0, y0, w, h] = plan.meta.view;
  const inView = (points: Vec2[], margin = 60) => points.some(([x, y]) => x > x0 - margin && x < x0 + w + margin && y > y0 - margin && y < y0 + h + margin);
  // A long stretch may cross the picture without a point inside it, so judge by its bounds.
  const touches = (points: Vec2[]) => {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return Math.min(...xs) < x0 + w && Math.max(...xs) > x0 && Math.min(...ys) < y0 + h && Math.max(...ys) > y0;
  };
  out[place.id] = {
    name: place.name, kind: place.kind, zone: ZONES.find((z) => zone.includes(z)), region: region!.id, view: plan.meta.view, pos: place.pos,
    exits: plan.meta.exits,
    roads: (world.roads ?? []).filter((r) => r.kind !== "sea" && touches(r.points)).map((r) => ({ kind: r.kind, points: r.points })),
    features: (world.features ?? []).filter((f) => touches(f.points)).map((f) => ({ kind: f.kind, width: f.width, name: (f as { name?: string }).name, points: f.points })),
    near: world.settlements.filter((s) => s.id !== place.id && inView([s.pos], 0)).map((s) => ({ id: s.id, name: s.name, kind: s.kind, pos: s.pos })),
  };
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(Object.keys(out).length, "places");

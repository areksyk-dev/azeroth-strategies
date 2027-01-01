/**
 * Builds public/data/content/races/*.json from the sheets next to this file:
 *   npx tsx scripts/races/build.ts
 * The sheets are the source: change them, not the JSON.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { allGear, gearLevels, gearRequirements } from "../../src/core/data/armory";
import { human } from "./silver";
import { orc } from "./orc";
import { tauren } from "./tauren";
import { troll } from "./troll";
import { gnome } from "./gnome";
import { ground } from "./ground";

const root = new URL("../../public/data/", import.meta.url);
const known = new Set(["kalimdor", "continent-1"].flatMap((world) =>
  (JSON.parse(readFileSync(new URL(`worlds/${world}.json`, root), "utf8")) as { settlements: { id: string }[] }).settlements.map((s) => s.id)));

/** The armory says which card brings which piece of gear; the cards repeat it for the player. */
const gearOf = (tech: string) => allGear.flatMap((item) => gearLevels.filter((level) => gearRequirements(item, level).at(-1) === tech).map((level) => ({ kind: "gear", id: item.id, level })));

/** One line per entry of a long list: readable, and small diffs. */
function print(value: unknown, depth = 0): string {
  const flat = JSON.stringify(value);
  if (depth > 5 || flat.length < 160 || typeof value !== "object" || !value) return flat;
  const pad = " ".repeat(depth + 1), end = " ".repeat(depth);
  return Array.isArray(value) ? `[\n${value.map((v) => pad + print(v, depth + 1)).join(",\n")}\n${end}]`
    : `{\n${Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => `${pad}${JSON.stringify(k)}: ${print(v, depth + 1)}`).join(",\n")}\n${end}}`;
}

mkdirSync(new URL("content/races/", root), { recursive: true });
for (const race of [orc, tauren, troll, gnome, human]) {
  const missing: string[] = [];
  for (const tech of race.research.technologies) (tech.effects as object[]).push(...gearOf(tech.id));
  const shared = ground(race.id as "orc", known, missing);
  writeFileSync(new URL(`content/races/${race.id}.json`, root), print({ races: [race], shared }) + "\n");
  console.log(race.id, `${race.buildings.length} budynków, ${race.companies.length} kompanii, ${race.research.technologies.length} kart, ${Object.keys(shared.deposits).length} złóż`,
    missing.length ? `\n  brak na mapie: ${missing.join(" ")}` : "");
}

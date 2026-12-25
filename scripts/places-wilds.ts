/**
 * Monsters of the places added when every land was made dense. Re-runnable:
 *   npx tsx scripts/places-wilds.ts      # scripts/zones/dense/monsters.txt -> public/data/content/wilds-places.json
 * The strengths of the sheet are lore strengths: they go to scripts/spoils/lore-strength.json, and
 * `npx tsx scripts/spoils/build.ts` (run it afterwards) turns them into the strengths of the game.
 */
import { readFileSync, writeFileSync } from "node:fs";
import type { WorldDef } from "../src/core/data/types";
import type { WildsDef } from "../src/core/data/wilds";

const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8"));
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const worlds = ["continent-1", "kalimdor"].map((w) => load<WorldDef>(`public/data/worlds/${w}.json`));
const terrain = new Map(worlds.flatMap((w) => w.regions.map((r) => [r.id, r.terrain as string] as const)));
const places = new Map(worlds.flatMap((w) => w.settlements.map((s) => [s.name, s] as const)));
const themes = load<{ events: Record<string, { id: string; terrains?: string[] }[]> }>("scripts/zones/dungeon-themes.json").events;
const wilds = load<WildsDef>("public/data/content/wilds.json");
const taken = new Set(wilds.monsters.map((m) => m.id)), busy = new Map<string, number>();
for (const m of wilds.monsters) busy.set(m.city, (busy.get(m.city) ?? 0) + 1);

const monsters: WildsDef["monsters"] = [];
for (const line of readFileSync("scripts/zones/dense/monsters.txt", "utf8").split("\n")) {
  if (!/^[!?]/.test(line)) continue;
  const [name, kind, strength, place, text] = line.slice(1).split("|");
  const city = places.get(place), id = `m_${slug(name)}`;
  if (!city || !themes[kind] || !text) throw new Error(`unknown place or kind: ${line}`);
  if (taken.has(id)) throw new Error(`${name} exists twice`);
  if ((busy.get(city.id) ?? 0) >= 3) throw new Error(`${place} is full`);
  taken.add(id);
  const land = themes.land.filter((e) => e.terrains!.includes(terrain.get(city.region)!)).slice(0, 2);
  monsters.push({ id, name, kind: kind as never, city: city.id, hostile: line[0] === "!", strength: +strength, description: text, events: [...themes[kind].slice(0, 2), ...land].map((e) => e.id) });
}
const lore = load<Record<string, number>>("scripts/spoils/lore-strength.json");
for (const m of monsters) lore[m.id] = m.strength;
writeFileSync("scripts/spoils/lore-strength.json", `{\n${Object.entries(lore).map(([id, n]) => `${JSON.stringify(id)}: ${n}`).join(",\n")}\n}\n`);
writeFileSync("public/data/content/wilds-places.json", JSON.stringify({ monsters }, null, 2) + "\n");
console.log(`${monsters.length} monsters`);

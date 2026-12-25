import { readFileSync } from "node:fs";
import { joinRaces, mergeRaces, playAs, RACE_FILES, type RacesFile } from "../src/core/data/races";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { ItemDef } from "../src/core/data/items";
import type { NavalDef } from "../src/core/data/naval";
import type { WildsDef } from "../src/core/data/wilds";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

/** The full game as loadData puts it together, seen from one realm's throne. */
export function fullData(faction?: string, scenarioId = "continent-1"): GameData {
  const content = mergeRaces({
    ...load<ContentDef>("content/base.json"), research: load("content/technologies.json"),
    wilds: { ...load<WildsDef>("content/wilds.json"), monsters: [...load<WildsDef>("content/wilds.json").monsters, ...load<WildsDef>("content/wilds-places.json").monsters] },
    diplomacy: load("content/diplomacy.json"), naval: { ...load<NavalDef>("content/naval.json"), stories: load("content/sea-stories.json") },
    delves: load("content/delves.json"), spoils: load("content/spoils.json"), raids: load("content/raids.json"),
    items: [...load<ItemDef[]>("content/items.json"), ...load<ItemDef[]>("content/relics.json")],
  }, joinRaces(load<RacesFile>("content/races.json"), ...RACE_FILES.map((race) => load<RacesFile>(`content/races/${race}.json`))));
  const scenario = load<ScenarioDef>(`scenarios/${scenarioId}.json`);
  return {
    world: ensureCities(migrateWorld(load<unknown>(`worlds/${scenario.world}.json`))),
    content, scenario: playAs(scenario, faction ?? scenario.playerFaction),
  };
}

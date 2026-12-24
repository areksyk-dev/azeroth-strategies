import { readFileSync } from "node:fs";
import { mergeRaces, playAs, type RacesFile } from "../src/core/data/races";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

/** The full game as loadData puts it together, seen from one realm's throne. */
export function fullData(faction?: string, scenarioId = "continent-1"): GameData {
  const content = mergeRaces({
    ...load<ContentDef>("content/base.json"), research: load("content/technologies.json"),
    wilds: load("content/wilds.json"), diplomacy: load("content/diplomacy.json"), naval: load("content/naval.json"),
  }, load<RacesFile>("content/races.json"));
  const scenario = load<ScenarioDef>(`scenarios/${scenarioId}.json`);
  return {
    world: ensureCities(migrateWorld(load<unknown>(`worlds/${scenario.world}.json`))),
    content, scenario: playAs(scenario, faction ?? scenario.playerFaction),
  };
}

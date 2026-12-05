import { readFileSync } from "node:fs";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

export function testData(): GameData {
  return {
    world: ensureCities(migrateWorld(load<unknown>("worlds/test-start.json"))),
    content: load<ContentDef>("content/base.json"),
    scenario: load<ScenarioDef>("scenarios/test-start.json"),
  };
}

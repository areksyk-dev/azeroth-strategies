import { readFileSync } from "node:fs";
import type { ContentDef, GameData, ScenarioDef, WorldDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

export function testData(): GameData {
  return {
    world: load<WorldDef>("worlds/test-start.json"),
    content: load<ContentDef>("content/base.json"),
    scenario: load<ScenarioDef>("scenarios/test-start.json"),
  };
}

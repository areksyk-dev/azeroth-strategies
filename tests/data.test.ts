import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateAll } from "../src/core/data/validate";
import type { ContentDef, ScenarioDef, WorldDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));

describe("shipped data", () => {
  it("test world, content and scenario validate without errors", () => {
    const issues = validateAll(load<WorldDef>("worlds/test-start.json"), load<ContentDef>("content/base.json"), load<ScenarioDef>("scenarios/test-start.json"));
    const errors = issues.filter((i) => i.severity === "error");
    expect(errors.map((e) => e.message)).toEqual([]);
  });
});

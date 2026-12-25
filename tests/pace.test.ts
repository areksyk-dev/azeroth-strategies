import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { RESEARCH_AREAS, RESEARCH_FIELDS } from "../src/core/data/research";
import { loadGameData } from "../src/shared/loadData";

const file = (path: string) => readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8");
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = file(url.replace(/^.*?data\//, ""));
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());

describe("Stellaris-like pace", () => {
  it("stretches the written durations and research costs once", async () => {
    const data = await loadGameData(new URLSearchParams({ realm: "f_crown" }));
    const raw = JSON.parse(file("content/base.json"));
    const pace = data.content.rules.pace!;
    expect(data.content.rules.survey.days).toBe(120);
    expect(data.content.rules.outpost.days).toBe(raw.rules.outpost.days * pace.outpost);
    expect(data.content.buildings.find((b) => b.id === "library")!.days).toBe(30 * pace.building);
    for (const tech of data.content.research!.technologies.filter((t) => t.tier === 1)) expect(tech.cost).toBeGreaterThanOrEqual(100);
  });

  it("never finishes a study in one month from a full stockpile", async () => {
    const data = await loadGameData(new URLSearchParams({ realm: "f_crown" }));
    const e = Engine.newGame(data);
    const f = e.state.factions.f_crown;
    for (const field of RESEARCH_AREAS) {
      f.resources[RESEARCH_FIELDS[field].resource] = 100_000;
      expect(e.apply({ type: "research", faction: f.id, field, technology: e.research.options(f, field)[0].id })).toMatchObject({ ok: true });
    }
    e.run(data.content.rules.calendar.daysPerMonth * 3);
    expect(f.research!.completed).toEqual([]);
  });
});

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { loadGameData } from "../src/shared/loadData";

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, text: async () => text, json: async () => JSON.parse(text) };
  });
  vi.stubGlobal("location", { search: "" });
});
afterAll(() => vi.unstubAllGlobals());

describe("district specializations", () => {
  it("can be researched by every realm", async () => {
    const data = await loadGameData(new URLSearchParams({ realm: "f_crown" }));
    const e = Engine.newGame(data);
    for (const faction of e.state.factionOrder)
      for (const spec of data.content.districtSpecializations!)
        expect(e.research.technology(faction, spec.technology), `${faction} ${spec.technology}`).toBeDefined();
  });

  it("need a district and its technology, change what the district gives and survive a save", async () => {
    const data = await loadGameData(new URLSearchParams({ realm: "f_crown" }));
    const e = Engine.newGame(data);
    const me = e.state.player, city = e.owned(me)[0], state = e.state.cities[city], faction = e.state.factions[me];
    Object.assign(faction.resources, { gold: 500, wood: 300 });
    const command = { type: "specializeDistrict", faction: me, city, specialization: "food_processing" } as const;
    expect(e.canSpecialize(me, city, command.specialization).reason).toContain("zbuduj");
    state.buildings.push("district_farm");
    expect(e.canSpecialize(me, city, command.specialization).reason).toContain("Wymaga technologii");
    faction.research!.completed.push("engineering.farming.03");
    const plain = e.districtOutput(city, e.content.buildings.find((b) => b.id === "district_farm")!)!.food!;
    const before = faction.resources.gold;
    expect(e.apply(command).ok).toBe(true);
    // Calling it off hands the price back.
    expect(e.apply({ type: "cancel", faction: me, project: faction.projects.find((p) => p.kind === "specialize")!.id }).ok).toBe(true);
    expect(faction.resources.gold).toBe(before);
    expect(e.apply(command).ok).toBe(true);
    expect(e.canSpecialize(me, city, command.specialization).reason).toContain("trwa");
    for (let day = 0; day < 2000 && !state.districtSpecializations; day++) e.step();
    expect(state.districtSpecializations).toEqual({ district_farm: "food_processing" });
    expect(e.districtOutput(city, e.content.buildings.find((b) => b.id === "district_farm")!)!.food).toBeCloseTo(plain * 1.25);
    const loaded = new Engine(data, fromSave(toSave(e.state), data).state!);
    expect(loaded.districtSpecialization(city, "district_farm")?.id).toBe("food_processing");
    expect(e.apply({ type: "demolish", faction: me, city, building: "district_farm" }).ok).toBe(true);
    expect(state.districtSpecializations).toEqual({});
  });
});

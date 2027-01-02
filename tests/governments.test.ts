import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { loadGameData } from "../src/shared/loadData";
import { governed, realmNames } from "../src/core/data/governments";

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, json: async () => JSON.parse(text), text: async () => text };
  });
  vi.stubGlobal("location", { search: "" });
});

const load = () => loadGameData(new URLSearchParams({ realm: "f_crown" }));

describe("governments and realm names", () => {
  it("offer humans more than twenty forms", async () => {
    const data = await load(), crown = data.scenario.factions.find((f) => f.id === "f_crown")!;
    const forms = data.content.governments!.governments.flatMap((g) => realmNames(data.content.governments!, crown, g.id).map((n) => n.name.replace(` ${n.land}`, "")));
    expect(new Set(forms).size).toBeGreaterThanOrEqual(20);
  });

  it("give every young realm its own name, the same for the same seed, and leave the old powers alone", async () => {
    const data = await load(), e = Engine.newGame(data, 7);
    const young = data.scenario.factions.filter(governed);
    const lands = young.map((f) => e.state.factions[f.id].realm!.land);
    expect(new Set(lands).size).toBe(young.length);
    for (const f of young) expect(f.name).toBe(e.state.factions[f.id].realm!.name);
    expect(data.scenario.factions.find((f) => f.id === "p_stormwind")!.name).toBe("Stormwind");
    const again = Engine.newGame(await load(), 7);
    expect(again.state.factions.f_hills.realm).toEqual(e.state.factions.f_hills.realm);
  });

  it("keeps the player's pick, with its gift, and brings saved names back", async () => {
    const data = await load();
    data.scenario.playerRealm = { government: "dictatorship", name: "Dyktatura Alterac", land: "Alterac" };
    const e = Engine.newGame(data, 3);
    expect(data.scenario.factions.find((f) => f.id === "f_crown")!.name).toBe("Dyktatura Alterac");
    const training = e.bonus("f_crown", "training");
    delete e.state.factions.f_crown.realm;
    expect(training - e.bonus("f_crown", "training")).toBeCloseTo(0.15);
    // A save from before governments gets the old names back.
    new Engine(data, e.state);
    expect(data.scenario.factions.find((f) => f.id === "f_crown")!.name).not.toBe("Dyktatura Alterac");
  });
});

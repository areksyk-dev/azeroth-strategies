import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readCampaign } from "../src/core/data/compose";
import { validateAll, validateItems } from "../src/core/data/validate";
import { ensureCities } from "../src/core/geo/cities";
import { pointInRing } from "../src/core/geo/geometry";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import type { WildsDef } from "../src/core/data/wilds";
import { grantItem } from "../src/core/sim/items";
import type { GameData, WorldDef } from "../src/core/data/types";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const campaign = async (id: string, player?: string): Promise<GameData> => {
  const { scenario, world } = await readCampaign(id, load);
  const content = {
    ...load<GameData["content"]>("content/base.json"), naval: load<GameData["content"]["naval"]>("content/naval.json"),
    wilds: load<GameData["content"]["wilds"]>("content/wilds.json"), diplomacy: load<GameData["content"]["diplomacy"]>("content/diplomacy.json"),
    research: load<GameData["content"]["research"]>("content/technologies.json"),
  };
  content.wilds!.monsters.push(...load<WildsDef>("content/wilds-places.json").monsters);
  return { world: ensureCities(world), content, scenario: player ? { ...scenario, playerFaction: player } : scenario };
};

describe("Azeroth: both continents on one map", () => {
  it("joins the continent files without errors, keeping every place", async () => {
    const data = await campaign("azeroth");
    const errors = validateAll(data.world, data.content, data.scenario).filter((i) => i.severity === "error");
    expect(errors.map((e) => e.message)).toEqual([]);
    const east = load<WorldDef>("worlds/continent-1.json"), west = load<WorldDef>("worlds/kalimdor.json");
    expect(data.world.regions).toHaveLength(east.regions.length + west.regions.length);
    // The Eastern Kingdoms keep their coordinates (paintings and atlases are drawn in them).
    expect(data.world.settlements.find((s) => s.id === "s_stormwind")!.pos).toEqual(east.settlements.find((s) => s.id === "s_stormwind")!.pos);
  });

  it("leaves open sea between the continents", async () => {
    const { world } = await campaign("azeroth");
    const [east, west] = world.parts!.map((part) => {
      const areas = new Set(part.areas);
      return world.regions.filter((r) => areas.has(r.area!)).flatMap((r) => r.parts.flat().map((v) => world.vertices[v][0]));
    });
    expect(Math.min(...east) - Math.max(...west)).toBeGreaterThan(1500);
    for (const [x] of Object.values(world.vertices)) expect(x).toBeGreaterThan(world.origin![0]);
  });

  it("any playable realm can be led; the others are led by the computer", async () => {
    const engine = Engine.newGame(await campaign("azeroth", "f_orgrimmar"));
    engine.run(360 * 2);
    expect(engine.state.player).toBe("f_orgrimmar");
    expect(engine.owned("f_orgrimmar")).toContain("s_razor_hill");
    expect(engine.owned("p_orgrimmar")).toEqual(["s_orgrimmar"]);
    expect(engine.state.factions.f_crown.surveyed.length + engine.state.factions.f_crown.projects.length).toBeGreaterThan(1);
  }, 20_000);
});

describe("ports", () => {
  it("lie on the water: each mooring is off the land or in a bay", async () => {
    const { world, content } = await campaign("azeroth");
    const rings = world.regions.flatMap((r) => r.parts.map((p) => p.map((v) => world.vertices[v])));
    const bays = world.features!.filter((f) => f.kind === "sea").map((f) => f.points);
    const roads = world.roads.filter((r) => r.kind !== "sea");
    for (const [id, { dock }] of Object.entries(content.naval!.harbors)) {
      const town = world.settlements.find((s) => s.id === id);
      expect(town, id).toBeDefined();
      const at: [number, number] = [town!.pos[0] + dock[0], town!.pos[1] + dock[1]];
      expect(bays.some((b) => pointInRing(at, b)) || !rings.some((r) => pointInRing(at, r)), `${id} moors on land`).toBe(true);
    }
    // No town and no road ends up under a bay.
    for (const bay of bays.filter((_, i) => world.features!.filter((f) => f.kind === "sea")[i].id.startsWith("bay_"))) {
      expect(world.settlements.filter((s) => pointInRing(s.pos, bay)).map((s) => s.id)).toEqual([]);
      expect(roads.filter((r) => r.points.some((p) => pointInRing(p, bay))).map((r) => r.id)).toEqual([]);
    }
  });

  it("bring gold by themselves, more than an ordinary town, and less while plundered", async () => {
    const engine = Engine.newGame(await campaign("azeroth"));
    const before = engine.monthlyBalance("f_crown").total.gold;
    engine.state.cities.s_booty_bay = { owner: "f_crown", level: 1, pop: 0, buildings: [] };
    const trade = 12 * (1 + engine.bonus("f_crown", "yield:gold")); // the Alliance's open roads add to it
    const gain = engine.monthlyBalance("f_crown").total.gold - before;
    expect(gain).toBeCloseTo(trade - 1); // 12 from trade, 1 for the outpost's upkeep
    engine.state.wilds!.plundered.s_booty_bay = 3;
    expect(engine.monthlyBalance("f_crown").total.gold - before).toBeCloseTo(trade / 2 - 1);
  });
});

describe("saves of a single continent", () => {
  // The continent the save does not know starts by the campaign's rules: a village, and a power in the capital.
  for (const [id, player, other, towns] of [["continent-1", "f_crown", "f_orgrimmar", 1], ["kalimdor", "f_orgrimmar", "f_crown", 1]] as const) {
    it(`${id} goes on on the joined map`, { timeout: 20_000 }, async () => {
      const old = Engine.newGame(await campaign(id));
      old.run(200);
      const joined = await campaign("azeroth");
      const { state, error } = fromSave(JSON.parse(JSON.stringify(toSave(old.state))), joined);
      expect(error).toBeUndefined();
      expect(state!.player).toBe(player);
      expect(state!.factions[player].resources).toEqual(old.state.factions[player].resources);
      expect(new Set(state!.units.map((u) => u.id)).size).toBe(state!.units.length);
      expect(state!.wilds!.camps.f_bandits).toBeDefined();
      const engine = new Engine(joined, state!);
      expect(engine.owned(other)).toHaveLength(towns);
      engine.run(120);
      expect(engine.state.worldId).toBe("azeroth");
    });
  }
});

describe("dense lands", () => {
  it("no land of the two continents is left thin", () => {
    // The fewest subregions a land may have; the small ones are islands, one city, a mountain pass.
    const small: Record<string, number> = { "Gilneas City": 10, "Tol Barad Peninsula": 8, "Tol Barad": 18, "Isle of Quel'Danas": 18, Moonglade: 13, "Deadwind Pass": 14, "Swamp of Sorrows": 23, "Azuremyst Isle": 23, "Loch Modan": 24, Westfall: 20 };
    for (const file of ["continent-1", "kalimdor"]) {
      const w = load<WorldDef>(`worlds/${file}.json`), names = new Set<string>();
      for (const a of w.areas ?? []) {
        const n = w.regions.filter((r) => r.area === a.id).length;
        if (n) expect(n, a.name).toBeGreaterThanOrEqual(small[a.name] ?? 24);
      }
      for (const s of w.settlements) (expect(names.has(s.name), s.name).toBe(false), names.add(s.name));
      for (const r of w.regions) expect(w.settlements.filter((s) => s.region === r.id).length, r.id).toBeGreaterThan(0);
    }
  });
});

describe("relics", () => {
  it("give a monthly income; a unique one is found only once", async () => {
    const data = await campaign("azeroth");
    data.content.items = load("content/items.json");
    expect(validateItems(data.content)).toEqual([]);
    const { state } = Engine.newGame(data), engine = new Engine(data, state);
    const before = engine.monthlyBalance("f_crown").total.gold;
    expect(grantItem(data.content, state, "f_crown", "sea_merchant_king_ring", "test")?.name).toBeTruthy();
    expect(engine.monthlyBalance("f_crown").total.gold - before).toBe(6);
    expect(grantItem(data.content, state, "f_orgrimmar", "sea_merchant_king_ring", "test")).toBeUndefined();
    expect(grantItem(data.content, state, "f_orgrimmar", "sea_pearl_string", "test")).toBeDefined();
  });
});

describe("places absorbed by a town", () => {
  it("moves a save's harbour buildings, parties and ships into Stormwind", async () => {
    const data = await campaign("continent-1");
    const engine = Engine.newGame(data);
    const save = JSON.parse(JSON.stringify(toSave(engine.state)));
    // A save from before the harbour became part of the city.
    save.worldDataVersion -= 1;
    save.state.cities.s_stormwind_harbor = { owner: "f_crown", level: 1, pop: 0, buildings: ["harbour_thing"] };
    save.state.naval.ports.s_stormwind_harbor = save.state.naval.ports.s_stormwind;
    delete save.state.naval.ports.s_stormwind;
    const unit = save.state.units.find((u: { faction: string }) => u.faction === "f_crown");
    unit.at = "s_stormwind_harbor";
    const { state, error } = fromSave(save, data);
    expect(error).toBeUndefined();
    expect(state!.cities.s_stormwind_harbor).toBeUndefined();
    expect(state!.cities.s_stormwind.buildings).toContain("harbour_thing");
    expect(state!.naval!.ports.s_stormwind.ships).toEqual(engine.state.naval!.ports.s_stormwind.ships);
    expect(state!.units.find((u) => u.id === unit.id)!.at).toBe("s_stormwind");
  });
});

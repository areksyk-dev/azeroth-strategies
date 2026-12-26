import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type ResearchDef } from "../src/core/data/research";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { validateAll, validateContent } from "../src/core/data/validate";
import { ensureCities } from "../src/core/geo/cities";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8"));

function dataFor(worldId = "kraina-18"): GameData {
  const content = read<ContentDef>("content/base.json");
  content.research = read<ResearchDef>("content/technologies.json");
  // These tests fill the stores to jump ahead; the campaign's cap on stored points is covered in pace.test.ts.
  content.rules.pace = undefined;
  const scenario = read<ScenarioDef>(`scenarios/${worldId}.json`);
  for (const faction of scenario.factions) faction.ai = "none";
  return { content, scenario, world: ensureCities(migrateWorld(read<unknown>(`worlds/${worldId}.json`))) };
}

describe("research", () => {
  it("unlocks the administrative district and its archive through societal research", () => {
    const game = Engine.newGame(dataFor());
    const faction = game.state.player;
    const state = game.state.factions[faction];
    const city = "s_stormwind";
    const district = "district_administration";
    const baselineUnity = game.monthlyBalance(faction).cities[city].unity ?? 0;
    const build = (building: string, quarter?: string) =>
      game.apply({ type: "build", faction, city, building, district: quarter, enqueue: true });

    expect(game.canBuild(faction, city, district).reason).toContain("Household Registers");
    state.research!.completed.push("society.administration.01");
    Object.assign(state.resources, { gold: 500, wood: 300, stone: 300 });
    expect(build(district).ok).toBe(true);
    game.run(30);
    expect(game.monthlyBalance(faction).cities[city].unity).toBe(baselineUnity + 2);
    expect(game.canBuild(faction, city, "town_hall", undefined, null).ok).toBe(false);
    expect(build("town_hall", district).ok).toBe(true);
    expect(game.canBuild(faction, city, "civic_archive").reason).toContain("Parish Schools");
    state.research!.completed.push("society.education.02");
    expect(build("civic_archive", district).ok).toBe(true);
    game.run(65);
    expect(game.buildingZones(city).find((zone) => zone.id === district)?.buildings).toEqual(["town_hall", "civic_archive"]);
    expect(game.monthlyBalance(faction).cities[city].research_society).toBeGreaterThanOrEqual(3);
    expect(game.monthlyBalance(faction).cities[city].unity).toBe(baselineUnity + 5);
  });

  it("loads all 1177 reachable cards and draws deterministic hands for all three fields", () => {
    const data = dataFor("continent-1");
    const catalogue = data.content.research!.technologies;
    expect(validateAll(data.world, data.content, data.scenario).filter((issue) => issue.severity === "error")).toEqual([]);
    expect(catalogue).toHaveLength(1177);
    expect(new Set(catalogue.map((tech) => tech.name)).size).toBe(catalogue.length);
    const game = Engine.newGame(data);
    expect(stateHash(game.state)).toBe(stateHash(Engine.newGame(data).state));
    const faction = game.state.factions[game.state.player];
    const sizes = { magic: 298, engineering: 345, society: 534 };
    for (const field of RESEARCH_AREAS) {
      expect(catalogue.filter((tech) => tech.field === field)).toHaveLength(sizes[field]);
      expect(game.research.options(faction, field)).toHaveLength(3);
      expect(game.research.options(faction, field).every((tech) => tech.tier === 1 && !tech.discoveryOnly)).toBe(true);
      expect(game.monthlyBalance(faction.id).total[RESEARCH_FIELDS[field].resource]).toBeGreaterThan(0);
    }
    catalogue[0].requires = [catalogue[0].id];
    expect(validateContent(data.content).some((issue) => issue.field?.includes(catalogue[0].id))).toBe(true);
  });

  it("preserves active projects and offers saved with the original catalogue", () => {
    const data = dataFor();
    const original = { ...data, content: {
      ...data.content, research: { ...data.content.research!, technologies: data.content.research!.technologies.filter((tech) => !tech.artwork) },
    } };
    const game = Engine.newGame(original);
    const faction = game.state.factions[game.state.player];
    const [option] = game.research.options(faction, "magic");
    expect(game.apply({ type: "research", faction: faction.id, field: "magic", technology: option.id }).ok).toBe(true);
    game.run(game.content.rules.calendar.daysPerMonth);
    const restored = new Engine(data, fromSave(toSave(game.state), data).state!);
    expect(restored.state.factions[faction.id].research).toEqual(faction.research);
    expect(restored.research.byId.size).toBe(1177);
  });

  it("runs three projects together, pauses one, and resumes the same progress after load", () => {
    const data = dataFor();
    const game = Engine.newGame(data);
    const faction = game.state.factions[game.state.player];
    const projects = RESEARCH_AREAS.map((field) => game.research.options(faction, field)[0]);
    for (const tech of projects) {
      expect(game.apply({ type: "research", faction: faction.id, field: tech.field, technology: tech.id }).ok).toBe(true);
    }
    const month = game.content.rules.calendar.daysPerMonth;
    game.run(month);
    const magic = projects[0];
    const progress = faction.research!.slots.magic.progress[magic.id];
    expect(progress).toBeGreaterThan(0);
    expect(game.apply({ type: "research", faction: faction.id, field: "magic", technology: null }).ok).toBe(true);

    const loaded = new Engine(data, fromSave(toSave(game.state), data).state!);
    const saved = loaded.state.factions[faction.id];
    expect(saved.research).toEqual(faction.research);
    for (const { field } of projects) saved.resources[RESEARCH_FIELDS[field].resource] += 100;
    loaded.run(month);
    expect(saved.research!.completed).toEqual(projects.slice(1).map((tech) => tech.id));
    expect(saved.research!.slots.magic.progress[magic.id]).toBe(progress);
    expect(loaded.apply({ type: "research", faction: faction.id, field: "magic", technology: magic.id }).ok).toBe(true);
    loaded.run(month);
    expect(saved.research!.completed).toContain(magic.id);
    expect(saved.research!.slots.magic.cards).not.toContain(magic.id);
  });

  it("enforces technology gates and unlocks the foundry and economic bonuses after completing research", () => {
    const game = Engine.newGame(dataFor());
    const id = game.state.player;
    const faction = game.state.factions[id];
    const city = "s_stormwind";
    const card = "engineering.metallurgy.01";
    expect(game.canBuild(id, city, "stormwind_foundry").reason).toContain("Wymaga technologii");
    expect(game.apply({ type: "research", faction: id, field: "magic", technology: card }).ok).toBe(false);
    for (let attempt = 0; attempt < 20 && !faction.research!.completed.includes(card); attempt++) {
      const options = game.research.options(faction, "engineering");
      const technology = options.find((option) => option.id === card) ?? options[0];
      expect(game.apply({ type: "research", faction: id, field: "engineering", technology: technology.id }).ok).toBe(true);
      faction.resources.research_engineering = 400;
      game.run(game.content.rules.calendar.daysPerMonth);
    }
    expect(faction.research!.completed).toContain(card);
    expect(game.research.bonus(faction, "yield:alloys")).toBeGreaterThan(0);
    Object.assign(faction.resources, { gold: 100, stone: 100 });
    expect(game.canBuild(id, city, "stormwind_foundry").ok).toBe(true);
  });

  it("only opens a higher tier after six completions from the preceding tier in that field", () => {
    const data = dataFor();
    data.content.research!.choices = 100;
    const game = Engine.newGame(data);
    const faction = game.state.factions[game.state.player];
    for (let count = 0; count < 6; count++) {
      const options = game.research.options(faction, "engineering");
      expect(options.every((tech) => tech.tier === 1)).toBe(true);
      const required = options.find((tech) => tech.id.endsWith(".01"))!;
      game.apply({ type: "research", faction: faction.id, field: "engineering", technology: required.id });
      faction.resources.research_engineering = 400;
      game.run(game.content.rules.calendar.daysPerMonth);
    }
    expect(game.research.options(faction, "engineering").some((tech) => tech.tier === 2)).toBe(true);
    expect(game.research.options(faction, "magic").every((tech) => tech.tier === 1)).toBe(true);
  });

  it("keeps starting district buildings available and applies targeted research to output rather than input", () => {
    const data = dataFor();
    data.content.research!.choices = 100;
    const game = Engine.newGame(data);
    const faction = game.state.factions[game.state.player];
    const city = "s_stormwind";
    const district = "district_farm";
    const state = game.state.cities[city];
    state.buildings.push(district);
    Object.assign(faction.resources, { gold: 500, wood: 200, food: 200, research_engineering: 200 });
    const basic = data.content.buildings.filter((building) =>
      building.requiresDistrict && !game.research.buildingGate(faction, building.requiresDistrict).length);
    expect(basic).toHaveLength(12);
    expect(basic.every((building) => game.research.buildingTechnologies(building.id).some((tech) =>
      tech.effects.some((effect) => effect.kind === "bonus" && effect.target === `output:${building.id}`)))).toBe(true);
    for (const id of new Set(basic.map((building) => building.requiresDistrict))) {
      expect(basic.filter((building) => building.requiresDistrict === id && !game.research.buildingGate(faction, building.id).length).length)
        .toBeGreaterThanOrEqual(2);
    }
    expect(game.canBuild(faction.id, city, "windmill", undefined, district).ok).toBe(true);
    expect(game.canBuild(faction.id, city, "apiary", undefined, district).reason).toContain("Managed Apiaries");
    const card = "engineering.orchards.11";
    expect(game.apply({ type: "research", faction: faction.id, field: "engineering", technology: card }).ok).toBe(true);
    game.run(game.content.rules.calendar.daysPerMonth);
    expect(game.canBuild(faction.id, city, "apiary", undefined, district).ok).toBe(true);
    expect(game.canBuild(faction.id, city, "market_gardens", undefined, district).reason).toContain("Irrigation Ditches");
    expect(game.apply({ type: "build", faction: faction.id, city, building: "windmill", district }).ok).toBe(true);
    game.run(20);
    const mill = () => game.monthlyBalance(faction.id).recipes.find((job) => job.city === city && job.building === "windmill")!;
    const baseline = mill();
    expect(baseline.blocked).toBeUndefined();
    faction.research!.completed.push("engineering.farming.05");
    const improved = mill();
    expect(improved.inputs.food).toBe(baseline.inputs.food);
    expect(improved.outputs.goods).toBeCloseTo((baseline.outputs.goods ?? 0) * 1.15);
    expect(game.apply({ type: "cityPolicy", faction: faction.id, city, specialization: "agriculture", automated: false }).ok).toBe(true);
    expect(mill().outputs.goods).toBeCloseTo((improved.outputs.goods ?? 0) * 1.15);
  });

  it("offers endless studies again, dearer and stronger each time", () => {
    const data = dataFor();
    const game = Engine.newGame(data);
    const faction = game.state.factions[game.state.player];
    const tech = data.content.research!.technologies.find((card) => card.kind === "repeatable" && card.field === "magic")!;
    const effect = tech.effects[0] as { kind: "bonus"; target: "yield:mana"; amount: number };
    const before = game.research.bonus(faction, effect.target);
    const slot = faction.research!.slots.magic;
    const price = game.research.cost(faction, tech);
    for (let round = 0; round < 2; round++) {
      slot.cards = [tech.id];
      expect(game.apply({ type: "research", faction: faction.id, field: "magic", technology: tech.id }).ok).toBe(true);
      faction.resources.research_magic = 5000;
      game.run(game.content.rules.calendar.daysPerMonth);
      expect(slot.active).toBeNull();
    }
    expect(faction.research!.repeats).toEqual({ [tech.id]: 2 });
    expect(faction.research!.completed.filter((id) => id === tech.id)).toHaveLength(1);
    expect(game.research.bonus(faction, effect.target)).toBeCloseTo(before + 2 * effect.amount);
    expect(game.research.cost(faction, tech)).toBe(Math.round(price * 1.44));
  });

  it("ties branches and fields together with breakthroughs", () => {
    const cards = dataFor().content.research!.technologies;
    const byId = new Map(cards.map((card) => [card.id, card]));
    const leaps = cards.filter((card) => card.kind === "breakthrough");
    expect(leaps.length).toBeGreaterThan(40);
    expect(leaps.every((card) => new Set(card.requires!.map((id) => byId.get(id)!.branch)).size === 2)).toBe(true);
    expect(leaps.some((card) => new Set(card.requires!.map((id) => byId.get(id)!.field)).size === 2)).toBe(true);
  });

  it("migrates general knowledge and recovers a known site card without granting the old reward again", () => {
    const data = dataFor();
    const legacy = { ...data, content: { ...data.content, research: undefined } };
    const old = Engine.newGame(legacy);
    const faction = old.state.factions[old.state.player];
    faction.resources.research = 30;
    faction.surveyed.push("s_tower_of_azora");

    const restored = new Engine(data, fromSave(toSave(old.state), data).state!);
    const migrated = restored.state.factions[faction.id];
    expect(migrated.resources.research).toBe(0);
    expect(RESEARCH_AREAS.map((field) => migrated.resources[RESEARCH_FIELDS[field].resource])).toEqual([10, 10, 10]);
    expect(restored.research.options(migrated, "magic").some((tech) => tech.id === "magic.arcana.02")).toBe(true);
  });
});

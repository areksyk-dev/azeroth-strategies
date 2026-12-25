import { describe, expect, it } from "vitest";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { testData } from "./helpers";

const faction = "f_kingdom";
const city = "s_grodzisko";
const farming = "district_farm";
const extraction = "district_mining";

describe("city management", () => {
  it("uses the local terrain for resource district production and staffing", () => {
    const data = testData();
    const region = data.world.regions.find((item) => item.id === "r_grodzisko")!;
    const definition = data.content.buildings.find((item) => item.id === extraction)!;
    region.terrain = "forest";
    const engine = Engine.newGame(data);
    engine.state.cities[city].buildings.push(extraction);
    expect(engine.districtOutput(city, definition)).toEqual({ wood: 8 });
    expect(engine.workforce(region.id, faction).places.find((job) => job.building === extraction)?.occupation).toBe("forester");
    expect(engine.monthlyBalance(faction).cities[city].wood).toBeGreaterThan(0);
    region.terrain = "hills";
    expect(engine.districtOutput(city, definition)).toEqual({ wood: 8, ore: 4, stone: 5 });
    region.terrain = "mountains";
    expect(engine.districtOutput(city, definition)).toEqual({ ore: 4, stone: 5 });
    expect(engine.workforce(region.id, faction).places.find((job) => job.building === extraction)?.occupation).toBe("miner");
  });

  it("merges legacy district sectors, levels, parcels and projects when loading a save", () => {
    const data = testData();
    const engine = Engine.newGame(data);
    const save = toSave(engine.state);
    const forestry = "district_lumber";
    Object.assign(save.state.cities[city], {
      specialization: "forestry",
      buildings: [forestry, extraction, "resin_works", "lime_kiln"],
      buildingLevels: { [forestry]: 2, [extraction]: 3 },
      districtSectors: { [forestry]: 2, [extraction]: 1 },
      buildingDistricts: { resin_works: forestry, lime_kiln: extraction },
    });
    save.state.factions[faction].projects.push(
      { id: 401, city, kind: "building", building: forestry, districtExpansion: true, daysLeft: 2, daysTotal: 24 },
      { id: 402, city, kind: "building", building: "charcoal_kiln", district: forestry, daysLeft: 4, daysTotal: 20 },
    );
    const loaded = fromSave(save, data).state!;
    expect(loaded.cities[city]).toMatchObject({
      specialization: "mining",
      buildings: [extraction, "resin_works", "lime_kiln"],
      buildingLevels: { [extraction]: 3 },
      districtSectors: { [extraction]: 3 },
      buildingDistricts: { resin_works: extraction, lime_kiln: extraction },
    });
    expect(loaded.cities[city].districtSectors?.[forestry]).toBeUndefined();
    expect(loaded.factions[faction].projects).toMatchObject([
      { building: extraction, districtExpansion: true, daysLeft: 2 },
      { building: "charcoal_kiln", district: extraction, daysLeft: 4 },
    ]);
    expect(fromSave(toSave(loaded), data).state).toEqual(loaded);
  });

  it("preserves both founding orders from an old save even when the second order finishes first", () => {
    const data = testData();
    const save = toSave(Engine.newGame(data).state);
    save.state.factions[faction].projects.push(
      { id: 401, city, kind: "building", building: "district_lumber", daysLeft: 3, daysTotal: 24 },
      { id: 402, city, kind: "building", building: extraction, daysLeft: 1, daysTotal: 32 },
    );
    const engine = new Engine(data, fromSave(save, data).state!);
    engine.run(8);
    expect(engine.districtSectors(city, extraction)).toBe(2);
  });

  it("fills both farm district parcels without a deposit or discovered site and resumes the queue from a save", () => {
    const data = testData();
    const engine = Engine.newGame(data);
    expect(engine.pointsOfInterest(faction, city)).toEqual([]);
    expect(engine.canBuild(faction, city, "grain_barn").ok).toBe(false);
    expect(engine.apply({ type: "build", faction, city, building: farming }).ok).toBe(true);
    engine.run(24);
    expect(engine.canBuild(faction, city, "grain_barn", undefined, null).ok).toBe(false);
    const build = (building: string) => engine.apply({ type: "build", faction, city, building, district: farming, enqueue: true });
    expect(build("grain_barn").ok).toBe(true);
    expect(build("windmill").ok).toBe(true);
    expect(build("apiary").ok).toBe(false);
    const pending = engine.buildingZones(city).find((zone) => zone.id === farming)?.pending;
    expect(pending?.map((project) => [project.building, project.waitingForBuilder])).toEqual([
      ["grain_barn", undefined], ["windmill", true],
    ]);
    expect(engine.canDemolish(faction, city, farming).ok).toBe(false);
    const loaded = fromSave(toSave(engine.state), data);
    const resumed = new Engine(data, loaded.state!);
    resumed.run(40);
    expect(resumed.buildingZones(city).find((zone) => zone.id === farming)).toMatchObject({
      buildings: ["grain_barn", "windmill"], pending: [], capacity: 2,
    });
    expect(resumed.monthlyBalance(faction).recipes.find((job) => job.building === "grain_barn")?.outputs.food).toBeGreaterThan(0);
    expect(resumed.apply({ type: "suspendBuilding", faction, city, building: "grain_barn", suspended: true }).ok).toBe(true);
    expect(resumed.monthlyBalance(faction).recipes.some((job) => job.building === "grain_barn")).toBe(false);
    expect(resumed.buildingZones(city).find((zone) => zone.id === farming)?.buildings).toContain("grain_barn");
    expect(resumed.apply({ type: "demolish", faction, city, building: "grain_barn" }).ok).toBe(true);
    expect(resumed.canBuild(faction, city, "apiary", undefined, farming).ok).toBe(true);
  });

  it("builds a specialized district through automation and saves a serving governor", () => {
    const data = testData();
    const engine = Engine.newGame(data);
    const state = engine.state.factions[faction];
    Object.assign(state.resources, { gold: 500, wood: 200, stone: 200, influence: 100 });
    const candidate = engine.leaderCandidates(faction).find((person) => person.trait === "quartermaster")!;
    const duration = engine.buildDays(city, 100);
    expect(engine.apply({ type: "hire", faction, candidate: candidate.key, govern: city }).ok).toBe(true);
    const governor = engine.governor(city)!;
    expect(engine.buildDays(city, 100)).toBeLessThan(duration);
    expect(engine.canAssignGovernor(faction, "s_polana_kmieca", governor.id).ok).toBe(false);
    const xp = governor.xp ?? 0;
    expect(engine.apply({ type: "cityPolicy", faction, city, specialization: "magic", automated: true }).ok).toBe(true);
    engine.run(data.content.rules.calendar.daysPerMonth);
    expect(governor.xp).toBe(xp + 2);
    expect(state.projects).toEqual(expect.arrayContaining([expect.objectContaining({ building: "district_magic", city })]));
    engine.run(40);
    expect(engine.buildingZones(city).find((zone) => zone.id === "district_magic")?.capacity).toBe(2);
    expect(engine.monthlyBalance(faction).cities[city].mana).toBeCloseTo(6 * 1.15);
    const saved = fromSave(toSave(engine.state), data);
    expect(saved.state?.cities[city]).toMatchObject({ governor: governor.id, specialization: "magic", automated: true });
  });

  it("opens military parcels and recruitment infrastructure in a new garrison", () => {
    const data = testData();
    const engine = Engine.newGame(data);
    const district = "district_military";
    const state = engine.state.cities[city];
    state.level = 1;
    state.buildings = state.buildings.filter((id) => id !== "barracks");
    Object.assign(engine.state.factions[faction].resources, { gold: 500, wood: 200, stone: 200 });
    expect(engine.canBuild(faction, city, "barracks").ok).toBe(false);
    expect(engine.apply({ type: "build", faction, city, building: district }).ok).toBe(true);
    engine.run(34);
    const catalogue = engine.availableBuildings(faction, city).filter((building) => building.requiresDistrict === district);
    expect(catalogue.map((building) => building.id)).toEqual(["drill_yard", "armory"]);
    expect(engine.canBuild(faction, city, "barracks", undefined, district).ok).toBe(true);
  });

  it("adds a district sector when land clearance completes and charges only once", () => {
    const engine = Engine.newGame(testData());
    const limit = engine.districtSlots(city).limit;
    expect(engine.apply({ type: "clearLand", faction, city }).ok).toBe(true);
    const gold = engine.state.factions[faction].resources.gold;
    expect(engine.apply({ type: "clearLand", faction, city }).ok).toBe(false);
    expect(engine.state.factions[faction].resources.gold).toBe(gold);
    expect(engine.districtSlots(city).limit).toBe(limit);
    engine.run(190);
    expect(engine.districtSlots(city).limit).toBe(limit + 1);
    expect(engine.canClearLand(faction, city).ok).toBe(false);
  });
});

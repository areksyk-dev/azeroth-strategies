import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { acceptsGear, gearCatalogue, gearRequirements, type Equipment } from "../src/core/data/armory";
import type { ResearchDef } from "../src/core/data/research";
import { profileOf } from "../src/core/battle/profiles";
import { equippedCompany, kitSummary } from "../src/core/sim/armory";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { testData } from "./helpers";

function campaign() {
  const data = testData();
  data.content.research = JSON.parse(readFileSync(new URL("../public/data/content/technologies.json", import.meta.url), "utf8")) as ResearchDef;
  for (const faction of data.scenario.factions) faction.ai = "none";
  const engine = Engine.newGame(data);
  const player = engine.state.player;
  const city = engine.capitalCity(player)!;
  const faction = engine.state.factions[player];
  engine.state.cities[city].buildings.push("barracks", "armory");
  Object.assign(faction.resources, { gold: 10000, manpower: 10000, goods: 1000, ore: 1000, mana: 1000, food: 1000, unity: 1000, influence: 1000, wood: 1000, alloys: 1000 });
  const enableEquipment = () => faction.research!.completed.push(...new Set(gearCatalogue.flatMap((item) => gearRequirements(item, 3))));
  return { data, engine, player, faction, city, enableEquipment };
}

const pikemen: Equipment = {
  weapon: { id: "hooked_pikes", level: 2 },
  armor: { id: "riveted_mail", level: 2 },
  ward: { id: "brace_buckles", level: 1 },
  potion: { id: "red_draught", level: 1 },
  doctrine: { id: "hold_line", level: 1 },
  utility: { id: "spare_fittings", level: 1 },
};

describe("company templates", () => {
  it("provides at least two compatible weapons for every company and links every rank to research", () => {
    const { engine } = campaign();
    for (const company of engine.companyById.values())
      expect(gearCatalogue.filter((item) => item.slot === "weapon" && acceptsGear(company, item)).length, company.id).toBeGreaterThanOrEqual(2);
    for (const item of gearCatalogue) for (const id of gearRequirements(item, 3)) expect(engine.research.byId.has(id), id).toBe(true);
  });

  it("enforces technology, role, occupied slot and load budget in the worker's command path", () => {
    const { engine, player, faction, enableEquipment } = campaign();
    const draft = { type: "saveTemplate", faction: player, name: "Linia szturmowa", company: "ash_pikemen" } as const;
    expect(engine.apply({ ...draft, gear: pikemen }).reason).toMatch(/Wymaga technologii/);
    faction.research!.completed.push("society.military.02");
    expect(engine.apply({ ...draft, gear: { weapon: { id: "hooked_pikes", level: 2 } } }).reason).toContain("Professional Officers");
    enableEquipment();
    expect(engine.apply({ ...draft, company: "field_mages", gear: pikemen }).ok).toBe(false);
    expect(engine.apply({ ...draft, gear: { ward: { id: "hooked_pikes", level: 1 } } }).ok).toBe(false);
    const overweight: Equipment = {
      weapon: { id: "hooked_pikes", level: 3 }, armor: { id: "field_plate", level: 3 },
      ward: { id: "folding_shields", level: 3 }, potion: { id: "mixed_draught", level: 3 },
    };
    expect(engine.apply({ ...draft, gear: overweight }).reason).toContain("udźwig");
    expect(engine.apply({ ...draft, gear: pikemen }).ok).toBe(true);
    expect(kitSummary(pikemen)).toMatchObject({ load: 10, extraCommand: 1 });
    const base = engine.companyById.get("ash_pikemen")!;
    expect(profileOf(equippedCompany(base, pikemen)).brace!).toBeGreaterThan(profileOf(base).brace!);
    expect(profileOf(equippedCompany(base, pikemen)).speed).toBeLessThan(profileOf(base).speed);
  });

  it("keeps offhand equipment and talents role-specific and caps ranged relief and resurrection", () => {
    const { engine, player, enableEquipment } = campaign();
    enableEquipment();
    const main = { weapon: { id: "duel_wand", level: 2 }, offhand: { id: "parrying_dagger", level: 3 } } as const;
    expect(engine.templateCheck(player, "field_mages", "Pojedynek", main).ok).toBe(true);
    expect(engine.templateCheck(player, "ash_pikemen", "Pojedynek", main).ok).toBe(false);
    const mage = engine.companyById.get("field_mages")!;
    expect(profileOf(equippedCompany(mage, main)).closeShotRelief).toBeCloseTo(.075);
    const talent = { talent: { id: "resurrection", level: 3 } } as const;
    expect(engine.templateCheck(player, "chaplain_company", "Talent", talent).ok).toBe(false);
    expect(engine.templateCheck(player, "field_priests", "Talent", talent).ok).toBe(true);
    expect(profileOf(equippedCompany(engine.companyById.get("field_priests")!, talent)).resurrectionChance).toBe(.03);
  });

  it("charges for the chosen template, persists a snapshot through edits and transfers, and allows refitting", () => {
    const { data, engine, player, faction, city, enableEquipment } = campaign();
    enableEquipment();
    const draft = { type: "saveTemplate", faction: player, name: "Linia szturmowa", company: "ash_pikemen" } as const;
    expect(engine.apply({ ...draft, gear: pikemen }).ok).toBe(true);
    const id = faction.templates![0].id;
    const gold = faction.resources.gold;
    const definition = engine.companyById.get("ash_pikemen")!;
    const recruit = { type: "recruitCompany", faction: player, city, company: definition.id, template: id } as const;
    expect(engine.apply(recruit).ok).toBe(true);
    const [order] = engine.trainingQueue(player, city);
    expect(gold - faction.resources.gold).toBe((definition.cost.gold ?? 0) + kitSummary(pikemen).cost.gold);
    expect(order.daysTotal).toBeGreaterThan(engine.companyDays(player, city, definition));
    expect(engine.apply({ ...draft, template: id, gear: { weapon: { id: "ash_spears", level: 1 } } }).ok).toBe(true);
    expect(order.kit?.gear).toEqual(pikemen);
    expect(engine.apply({ type: "recruitCompany", faction: player, city, company: "footmen" }).ok).toBe(true);

    const restored = new Engine(data, fromSave(toSave(engine.state), data).state!);
    restored.run(restored.trainingQueue(player, city).reduce((sum, project) => sum + project.daysTotal, 0));
    const [army] = restored.armiesAt(player, city);
    expect(army.companyKits?.[0]?.gear).toEqual(pikemen);
    expect(restored.armyCommandCost(army)).toBe(4);
    expect(restored.apply({ type: "transferCompanies", faction: player, source: army.id, target: null, slots: [0] }).ok).toBe(true);
    const detached = restored.armiesAt(player, city).find((unit) => unit.id !== army.id)!;
    expect(restored.armyCommandCost(detached)).toBe(3);
    expect(detached.companyKits?.[0]?.gear).toEqual(pikemen);
    expect(restored.apply({ type: "refitCompany", faction: player, army: detached.id, slot: 0, template: id }).ok).toBe(true);
    expect(restored.armyCommandCost(detached)).toBe(2);
    expect(detached.companyKits?.[0]?.gear.weapon?.id).toBe("ash_spears");
    expect(restored.apply({ type: "deleteTemplate", faction: player, template: id }).ok).toBe(true);
    expect(detached.companyKits?.[0]?.gear.weapon?.id).toBe("ash_spears");
  });
});

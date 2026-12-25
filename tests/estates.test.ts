import { describe, expect, it } from "vitest";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { fullData } from "./races.helpers";

const HUMANS = "f_crown", DWARVES = "f_ironforge";
const data = fullData(HUMANS);
const def = data.content.races!.find((race) => race.id === "human")!.estates!;
const start = () => {
  const engine = Engine.newGame(structuredClone(data));
  const faction = engine.state.factions[HUMANS];
  // Not the pre-field "research" pool, which a load shares out between the fields.
  for (const r of engine.content.resources) if (r.id !== "research") faction.resources[r.id] = 9999;
  return { engine, faction, estates: engine.races.estates, capital: engine.capitalCity(HUMANS)! };
};
const months = (engine: Engine, n: number) => engine.run(n * engine.content.rules.calendar.daysPerMonth);

describe("the estates of the realm", { timeout: 20_000 }, () => {
  it("gives humans traits with drawbacks, and leaves them to humans alone", () => {
    const { engine } = start();
    const traits = engine.races.of(HUMANS)!.traits;
    expect(traits.length).toBeGreaterThanOrEqual(5);
    expect(traits.some((trait) => trait.bonuses.every((b) => b.amount < 0))).toBe(true);
    expect(engine.races.bonus(HUMANS, "growth")).toBeCloseTo(.2);
    expect(engine.races.bonus("f_undercity", "growth")).toBe(0);
    for (const other of ["f_undercity", DWARVES]) {
      expect(engine.races.estates.def(other)).toBeUndefined();
      expect(engine.apply({ type: "summonParliament", faction: other }).ok).toBe(false);
    }
    expect(engine.recruitableCompanies("f_undercity").length).toBeGreaterThan(0);
  });

  it("votes with every estate's weight: the forecast is the result", () => {
    const { engine, faction, estates } = start();
    expect([...estates.shares(HUMANS).values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    faction.resources.influence = 0;
    expect(engine.apply({ type: "summonParliament", faction: HUMANS }).ok).toBe(true);
    const { bills } = faction.court!.session!;
    expect(new Set(bills).size).toBe(3);
    const law = def.laws.find((x) => x.id === bills[0])!;
    const { passes } = estates.forecast(HUMANS, law);
    expect(engine.apply({ type: "voteLaw", faction: HUMANS, law: "nonsense" }).ok).toBe(false);
    expect(engine.apply({ type: "voteLaw", faction: HUMANS, law: law.id }).ok).toBe(true);
    expect(faction.court!.laws).toEqual(passes ? [law.id] : []);
    expect(engine.apply({ type: "summonParliament", faction: HUMANS }).reason).toContain("Parlament zbierze się");
  });

  it("carries a hated bill with pledges, and the law then works and is resented", () => {
    const { engine, faction, estates } = start();
    const law = def.laws.find((x) => x.id === "muster_act")!;
    faction.court = { favour: Object.fromEntries(def.list.map((x) => [x.id, 50])), laws: [], session: { bills: [law.id], pledged: [] } };
    const before = estates.forecast(HUMANS, law).yes;
    for (const estate of ["guilds", "clergy", "college"]) expect(engine.apply({ type: "pledgeEstate", faction: HUMANS, estate }).ok).toBe(true);
    expect(engine.apply({ type: "pledgeEstate", faction: HUMANS, estate: "guilds" }).ok).toBe(false);
    expect(estates.forecast(HUMANS, law).yes).toBeGreaterThan(before);
    const limit = engine.militaryCapacity(HUMANS).limit;
    expect(engine.apply({ type: "voteLaw", faction: HUMANS, law: law.id }).ok).toBe(true);
    expect(engine.militaryCapacity(HUMANS).limit).toBe(limit + 5);
    expect(estates.favour(HUMANS, "commons")).toBeLessThan(50);
    expect(estates.settles(HUMANS, "commons")).toBeLessThan(50);
    expect(engine.apply({ type: "repealLaw", faction: HUMANS, law: law.id }).ok).toBe(true);
    expect(engine.militaryCapacity(HUMANS).limit).toBe(limit);
  });

  it("keeps only as many laws as there are seats for", () => {
    const { engine, faction, estates } = start();
    const ids = def.laws.map((law) => law.id);
    faction.court = { favour: {}, laws: ids.slice(0, 2), session: { bills: [ids[2]], pledged: [] } };
    expect(engine.apply({ type: "voteLaw", faction: HUMANS, law: ids[2] }).reason).toContain("uchyl");
    faction.research!.completed.push("society.parliament.05");
    expect(estates.lawSlots(HUMANS)).toBe(3);
    expect(engine.apply({ type: "voteLaw", faction: HUMANS, law: ids[2] }).ok).toBe(true);
  });

  it("rewards content estates and suffers from angry ones", () => {
    const { engine, faction } = start();
    const gold = engine.races.bonus(HUMANS, "yield:gold");
    faction.court = { favour: { guilds: 80 }, laws: [] };
    expect(engine.races.bonus(HUMANS, "yield:gold")).toBeCloseTo(gold + .08);
    faction.court.favour.guilds = 20;
    expect(engine.races.bonus(HUMANS, "yield:gold")).toBeCloseTo(gold - .1);
  });

  it("charters a town: more income, a grateful estate, and nothing for the next owner", () => {
    const { engine, estates, capital } = start();
    engine.state.cities[capital].level = Math.max(2, engine.state.cities[capital].level);
    const gold = engine.monthlyBalance(HUMANS).total.gold;
    expect(engine.apply({ type: "grantCharter", faction: HUMANS, city: capital, charter: "market_town" }).ok).toBe(true);
    expect(engine.monthlyBalance(HUMANS).total.gold).toBeGreaterThan(gold);
    expect(estates.favour(HUMANS, "guilds")).toBe(55);
    expect(engine.apply({ type: "grantCharter", faction: HUMANS, city: capital, charter: "market_town" }).ok).toBe(false);
    expect(engine.apply({ type: "grantCharter", faction: HUMANS, city: capital, charter: "abbey_town" }).ok).toBe(true);
    expect(estates.favour(HUMANS, "guilds")).toBe(45);
    engine.diplomacy.transferCity(capital, DWARVES, true);
    expect(engine.state.cities[capital].charter).toBeUndefined();
  });

  it("can answer every petition in every way", () => {
    const { engine, capital } = start();
    const fresh = structuredClone(engine.state);
    for (const petition of def.petitions.list) for (const option of petition.options.keys()) {
      engine.state = structuredClone(fresh);
      const faction = engine.state.factions[HUMANS];
      engine.races.ask(faction, capital, petition);
      const notice = faction.notices!.at(-1)!;
      expect(engine.apply({ type: "dismiss", faction: HUMANS, notice: notice.id }).ok).toBe(false);
      expect(engine.apply({ type: "deepChoice", faction: HUMANS, notice: notice.id, option }), `${petition.id} ${option}`).toEqual({ ok: true });
      expect(faction.court).toBeDefined();
    }
  });

  it("plays on for years and reloads to the same state", () => {
    const { engine } = start();
    engine.apply({ type: "summonParliament", faction: HUMANS });
    months(engine, 8);
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(engine.state))), data);
    expect(loaded.error).toBeUndefined();
    const twin = new Engine(data, loaded.state!);
    months(engine, 4);
    months(twin, 4);
    expect(twin.state).toEqual(engine.state);
  });

  it("lets the AI pass laws", () => {
    const engine = Engine.newGame(structuredClone(fullData(DWARVES)));
    months(engine, 18);
    const court = engine.state.factions[HUMANS].court!;
    expect(court.laws.length).toBeGreaterThan(0);
    expect(court.session).toBeUndefined();
  });
});

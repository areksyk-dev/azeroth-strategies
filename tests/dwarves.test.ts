import { describe, expect, it } from "vitest";
import { acceptsGear, allGear } from "../src/core/data/armory";
import { HUMAN, playAs, raceTechnologies } from "../src/core/data/races";
import { validateAll } from "../src/core/data/validate";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { playableSeats } from "../src/game/ui/StartScreen";
import { readFileSync } from "node:fs";
import { readCampaign } from "../src/core/data/compose";
import { ensureCities } from "../src/core/geo/cities";
import { fullData } from "./races.helpers";

const DWARVES = "f_ironforge";
const HUMANS = "f_crown";
const data = fullData(DWARVES);
const human = fullData(HUMANS);
const race = data.content.races!.find((r) => r.id === "dwarf")!;
const start = () => {
  const engine = Engine.newGame(structuredClone(data));
  const capital = engine.capitalCity(DWARVES)!;
  return { engine, capital, faction: engine.state.factions[DWARVES] };
};
const rich = (engine: Engine, faction = DWARVES) => {
  for (const r of engine.content.resources) engine.state.factions[faction].resources[r.id] = 9999;
};
const months = (engine: Engine, n: number) => engine.run(n * engine.content.rules.calendar.daysPerMonth);

describe("the dwarven set", { timeout: 20_000 }, () => {
  it("is valid from either throne", () => {
    for (const d of [data, human]) expect(validateAll(d.world, d.content, d.scenario).filter((i) => i.severity === "error")).toEqual([]);
  });

  it("stands on the joined map of both continents", async () => {
    const { world, scenario } = await readCampaign("azeroth", (path) => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8")));
    const joined = { content: data.content, world: ensureCities(world), scenario: playAs(scenario, DWARVES) };
    expect(validateAll(joined.world, joined.content, joined.scenario).filter((i) => i.severity === "error")).toEqual([]);
    expect(playableSeats(joined).map((s) => s.faction.id)).toEqual([HUMANS, DWARVES, "f_orgrimmar", "f_thunder_bluff", "f_senjin", "f_gnomeregan"]);
    const engine = Engine.newGame(joined);
    months(engine, 2);
    expect(engine.state.player).toBe(DWARVES);
    expect(engine.aiOf(HUMANS)).toBe("expander");
  });

  it("offers both races in Eastern Kingdoms", () => {
    expect(playableSeats(human).map((s) => [s.race.id, s.faction.id])).toEqual([["human", HUMANS], ["dwarf", DWARVES], ["gnome", "f_gnomeregan"]]);
  });

  it("shares no buildings or companies with the humans beyond the common works", () => {
    const { engine } = start();
    const ours = engine.races.buildings(DWARVES), theirs = engine.races.buildings(HUMANS);
    const common = ours.filter((b) => theirs.includes(b));
    expect(common.every((b) => !b.race)).toBe(true);
    expect(ours.filter((b) => b.race === "dwarf")).toHaveLength(43);
    expect(theirs.some((b) => b.race === "dwarf")).toBe(false);
    for (const role of ["barracks", "forge", "farmstead", "town_hall", "district_military"]) expect(engine.races.building(DWARVES, role)).toMatch(/^dw_/);
    const companies = engine.recruitableCompanies(DWARVES).map((c) => c.id);
    expect(companies.length).toBeGreaterThanOrEqual(12);
    expect(companies.every((id) => id.startsWith("dw_"))).toBe(true);
    expect(engine.recruitableCompanies(HUMANS).some((c) => c.id.startsWith("dw_"))).toBe(false);
    expect(engine.canRecruitCompany(DWARVES, engine.capitalCity(DWARVES)!, "footmen").ok).toBe(false);
  });

  it("gives every company gear of its own and refuses the other race's", () => {
    for (const company of data.content.companies!.filter((c) => c.race === "dwarf"))
      expect(allGear.filter((g) => acceptsGear(company, g)).length, company.id).toBeGreaterThan(3);
    const footmen = data.content.companies!.find((c) => c.id === "footmen")!;
    expect(allGear.filter((g) => g.race === "dwarf").some((g) => acceptsGear(footmen, g))).toBe(false);
  });

  it("has a research tree every card of which can be reached", () => {
    const list = raceTechnologies(data.content, race);
    const ids = new Set(list.map((t) => t.id));
    expect(ids.size).toBe(list.length);
    expect(list.some((t) => t.branch === "Deep Delving")).toBe(true);
    for (const branch of ["Blackpowder", "Runecraft", "Steamworks", "Stormcalling"]) expect(list.find((t) => t.branch === branch)?.race).toBe("dwarf");
    const people = human.content.races!.find((r) => r.id === HUMAN)!;
    const theirs = raceTechnologies(human.content, people);
    for (const branch of ["Parliament", "Chivalry", "The Light", "Hunter Tactics"]) {
      expect(theirs.find((t) => t.branch === branch)?.race).toBe(HUMAN);
      expect(list.some((t) => t.branch === branch), branch).toBe(false);
    }
    // Everything unmarked is the same card for both.
    const common = list.filter((t) => !t.race);
    expect(common.length).toBeGreaterThan(900);
    expect(common.map((t) => [t.id, t.name])).toEqual(theirs.filter((t) => !t.race).map((t) => [t.id, t.name]));
    for (const tree of [list, theirs]) expect(tree.length).toBeGreaterThan(1250);
    for (const tech of list) for (const fx of tech.effects)
      if (fx.kind === "building") expect(data.content.buildings.find((b) => b.id === fx.id)?.race ?? "dwarf").toBe("dwarf");
    expect(raceTechnologies(human.content, human.content.races!.find((r) => r.id === HUMAN)).some((t) => t.branch === "Runecraft")).toBe(false);
  });

  it("puts every special deposit in a real place, some of them on human land", () => {
    const worlds = [data.world, fullData(undefined, "kalimdor").world];
    const known = new Set(worlds.flatMap((w) => w.settlements.map((s) => s.id)));
    for (const city of Object.keys(data.content.deposits!)) expect(known.has(city), city).toBe(true);
    const { engine } = start();
    const found = Object.keys(engine.state.cities).filter((c) => engine.deposits(c).some((d) => d.resource === "runestone" || d.resource === "firesalt"));
    expect(found.length).toBeGreaterThan(5);
    for (const id of ["runestone", "firesalt"]) expect(data.content.resources.find((r) => r.id === id)?.usedBy).toEqual(["dwarf"]);
  });
});

describe("a dwarven campaign", { timeout: 20_000 }, () => {
  it("starts with its own buildings, people and a first gallery", () => {
    const { engine, capital, faction } = start();
    expect(engine.state.player).toBe(DWARVES);
    expect(engine.state.cities[capital].buildings.every((id) => engine.content.buildings.find((b) => b.id === id)?.race !== undefined
      || !engine.content.buildings.some((b) => b.race === "dwarf" && b.counterpart === id))).toBe(true);
    expect(engine.races.deep(capital)?.level).toBe(1);
    expect(engine.leaderCandidates(DWARVES).every((c) => c.key.startsWith("dw_"))).toBe(true);
    expect(faction.clan).toBeUndefined();
  });

  it("leaves the human crown to the AI, and Ironforge when humans play", () => {
    const { engine } = start();
    expect(engine.aiOf(DWARVES)).toBe("none");
    expect(engine.aiOf(HUMANS)).toBe("expander");
    const other = Engine.newGame(structuredClone(human));
    expect(other.aiOf(HUMANS)).toBe("none");
    expect(other.aiOf(DWARVES)).not.toBe("none");
    expect(playAs(data.scenario, "f_nobody").playerFaction).toBe(DWARVES);
  });

  it("lets one clan lead the moot, free at first and then for a price", () => {
    const { engine, faction } = start();
    const [first, second] = race.clans!.list;
    const target = first.bonuses[0].target;
    const before = engine.races.bonus(DWARVES, target);
    expect(engine.apply({ type: "leadClan", faction: DWARVES, clan: first.id }).ok).toBe(true);
    expect(engine.races.bonus(DWARVES, target)).toBeCloseTo(before + first.bonuses[0].amount);
    rich(engine);
    expect(engine.apply({ type: "leadClan", faction: DWARVES, clan: second.id }).reason).toContain("Rada zbierze się");
    engine.state.tick += race.clans!.cooldownMonths * engine.content.rules.calendar.daysPerMonth;
    expect(engine.apply({ type: "leadClan", faction: DWARVES, clan: second.id }).ok).toBe(true);
    expect(faction.resources.influence).toBe(9999 - race.clans!.cost.influence!);
    expect(engine.apply({ type: "leadClan", faction: HUMANS, clan: first.id }).ok).toBe(false);
  });

  it("digs deeper: more housing, yields and unrest", () => {
    const { engine, capital } = start();
    rich(engine);
    const cs = engine.state.cities[capital];
    cs.level = 6;
    const housing = engine.housing(capital), slots = engine.districtSlots(capital).limit, unrest = engine.races.unrestChange(capital);
    const order = engine.apply({ type: "deepen", faction: DWARVES, city: capital });
    expect(order.reason).toBeUndefined();
    expect(engine.apply({ type: "deepen", faction: DWARVES, city: capital }).ok).toBe(false);
    for (let i = 0; i < 12 && cs.deep!.level < 2; i++) months(engine, 1);
    expect(cs.deep!.level).toBe(2);
    expect(engine.housing(capital)).toBeGreaterThan(housing);
    expect(engine.districtSlots(capital).limit).toBeGreaterThanOrEqual(slots);
    expect(engine.races.unrestChange(capital)).toBeGreaterThan(unrest);
  });

  it("answers what wakes below, and will not simply wave it away", () => {
    const { engine, capital, faction } = start();
    rich(engine);
    const deep = engine.races.deep(capital)!;
    deep.unrest = 100;
    delete deep.quiet;
    engine.races.monthly(DWARVES);
    const notice = faction.notices!.find((n) => n.deep)!;
    expect(notice.city).toBe(capital);
    expect(engine.apply({ type: "dismiss", faction: DWARVES, notice: notice.id }).ok).toBe(false);
    expect(engine.apply({ type: "deepChoice", faction: DWARVES, notice: notice.id, option: 99 }).ok).toBe(false);
    expect(engine.apply({ type: "deepChoice", faction: DWARVES, notice: notice.id, option: 0 }).ok).toBe(true);
    expect(faction.notices!.some((n) => n.deep)).toBe(false);
    expect(faction.notices![0].title).toBe(notice.title);
  });

  it("can carry out every option of every event", () => {
    const { engine, capital } = start();
    rich(engine);
    const fresh = structuredClone(engine.state);
    for (const ev of race.deeps!.events) for (const option of ev.options.keys()) {
      engine.state = structuredClone(fresh);
      const faction = engine.state.factions[DWARVES];
      engine.races.deep(capital)!.level = 3;
      engine.wilds.notify(faction, { title: ev.title, text: ev.text, lines: [], city: capital, deep: ev.id });
      const notice = faction.notices!.at(-1)!;
      expect(engine.apply({ type: "deepChoice", faction: DWARVES, notice: notice.id, option }), `${ev.id} ${option}`).toEqual({ ok: true });
    }
  });

  it("works harder or softer on demand", () => {
    const { engine, capital } = start();
    const at = (stance: "careful" | "greedy") => {
      expect(engine.apply({ type: "deepStance", faction: DWARVES, city: capital, stance }).ok).toBe(true);
      return engine.races.unrestChange(capital);
    };
    expect(at("greedy")).toBeGreaterThan(at("careful"));
    expect(engine.apply({ type: "deepStance", faction: HUMANS, city: engine.capitalCity(HUMANS)!, stance: "greedy" }).ok).toBe(false);
  });

  it("turns a taken town's buildings into its own kind and back", () => {
    const { engine } = start();
    const capital = engine.capitalCity(HUMANS)!;
    const before = [...engine.state.cities[capital].buildings];
    engine.diplomacy.transferCity(capital, DWARVES, true);
    const taken = engine.state.cities[capital].buildings;
    expect(taken).toHaveLength(before.length);
    expect(taken.some((id) => id.startsWith("dw_"))).toBe(true);
    engine.diplomacy.transferCity(capital, HUMANS, true);
    expect(engine.state.cities[capital].buildings).toEqual(before);
  });

  it("plays on for years and reloads to the same state", () => {
    const { engine } = start();
    engine.apply({ type: "leadClan", faction: DWARVES, clan: race.clans!.list[0].id });
    months(engine, 8);
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(engine.state))), data);
    expect(loaded.error).toBeUndefined();
    const twin = new Engine(data, loaded.state!);
    months(engine, 4);
    months(twin, 4);
    expect(twin.state).toEqual(engine.state);
    expect(engine.owned(DWARVES).length).toBeGreaterThan(0);
  });

  it("modernises a human-built Ironforge from an older save", () => {
    const { engine, capital } = start();
    const save = JSON.parse(JSON.stringify(toSave(engine.state)));
    save.state.cities[capital].buildings = ["barracks", "farmstead"];
    delete save.state.cities[capital].deep;
    const { state } = fromSave(save, data);
    expect(state!.cities[capital].buildings).toEqual(["dw_war_hall", "dw_mushroom_hall"]);
  });

  it("lets the AI run the dwarves", () => {
    const engine = Engine.newGame(structuredClone(human));
    months(engine, 18);
    expect(engine.state.factions[DWARVES].clan).toBeDefined();
    expect(engine.state.factions[DWARVES].notices?.some((n) => n.deep) ?? false).toBe(false);
  });

  it("keeps computer realms of either race fed for years", () => {
    const engine = Engine.newGame(structuredClone(fullData("f_silvermoon")));
    const people = (id: string) => engine.owned(id).reduce((sum, city) => sum + engine.popOf(city), 0);
    const realms = [HUMANS, DWARVES, "f_undercity"];
    const before = realms.map(people);
    months(engine, 96);
    for (const [i, id] of realms.entries()) {
      expect(people(id), id).toBeGreaterThan(before[i]);
      // Laws of its alliance may cost a realm a little bread; its stores must bear that for years.
      const stock = engine.state.factions[id].resources.food ?? 0, food = engine.monthlyBalance(id).total.food;
      expect(stock + 24 * Math.min(0, food), id).toBeGreaterThan(0);
    }
  }, 60_000);
});

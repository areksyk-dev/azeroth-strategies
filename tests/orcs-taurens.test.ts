import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { acceptsGear, allGear } from "../src/core/data/armory";
import { readCampaign } from "../src/core/data/compose";
import { playAs, raceTechnologies } from "../src/core/data/races";
import { validateAll } from "../src/core/data/validate";
import { ensureCities } from "../src/core/geo/cities";
import { SeaSim } from "../src/core/battle/seaSim";
import { shipClass, shipClasses } from "../src/core/battle/shipClasses";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import { raceOfHero } from "../src/game/ui/raceArt";
import { playableSeats } from "../src/game/ui/StartScreen";
import { fullData } from "./races.helpers";

const ORCS = "f_orgrimmar", TAUREN = "f_thunder_bluff", HUMANS = "f_crown", DWARVES = "f_ironforge";
const PREFIX = { orc: "or_", tauren: "ta_" } as const;
const HOME = { orc: ORCS, tauren: TAUREN } as const;
const kalimdor = { orc: fullData(ORCS, "kalimdor"), tauren: fullData(TAUREN, "kalimdor") };
const race = (id: "orc" | "tauren") => kalimdor[id].content.races!.find((r) => r.id === id)!;
const start = (id: "orc" | "tauren") => {
  const engine = Engine.newGame(structuredClone(kalimdor[id])), me = HOME[id];
  for (const r of engine.content.resources) if (r.id !== "research") engine.state.factions[me].resources[r.id] = 9999;
  return { engine, me, capital: engine.capitalCity(me)!, faction: engine.state.factions[me] };
};
const months = (engine: Engine, n: number) => engine.run(n * engine.content.rules.calendar.daysPerMonth);
const azeroth = async (player: string) => {
  const { world, scenario } = await readCampaign("azeroth", (path) => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8")));
  return { content: kalimdor.orc.content, world: ensureCities(world), scenario: playAs(scenario, player) };
};

describe.each(["orc", "tauren"] as const)("the %s set", (id) => {
  const data = kalimdor[id], me = HOME[id], prefix = PREFIX[id];

  it("is valid", () => expect(validateAll(data.world, data.content, data.scenario).filter((i) => i.severity === "error")).toEqual([]));

  it("has buildings, companies and heroes of its own", () => {
    const engine = Engine.newGame(structuredClone(data));
    const own = engine.races.buildings(me).filter((b) => b.race === id);
    expect(own.length).toBeGreaterThanOrEqual(40);
    for (const role of ["barracks", "forge", "farmstead", "town_hall", "district_military"]) expect(engine.races.building(me, role)).toMatch(new RegExp(`^${prefix}`));
    const companies = engine.recruitableCompanies(me).map((c) => c.id);
    expect(companies.length).toBeGreaterThanOrEqual(12);
    expect(companies.every((c) => c.startsWith(prefix))).toBe(true);
    expect(engine.leaderCandidates(me).every((c) => c.key.startsWith(prefix))).toBe(true);
    expect(engine.state.cities[engine.capitalCity(me)!].buildings.some((b) => b.startsWith(prefix))).toBe(true);
  });

  it("draws its scouts as its own people", () => {
    for (const name of race(id).leaders!.scouts) expect(raceOfHero(undefined, name), name).toBe(id);
  });

  it("arms every company with gear of its own", () => {
    for (const company of data.content.companies!.filter((c) => c.race === id)) expect(allGear.filter((g) => acceptsGear(company, g)).length, company.id).toBeGreaterThan(3);
    const footmen = data.content.companies!.find((c) => c.id === "footmen")!;
    expect(allGear.filter((g) => g.race === id).some((g) => acceptsGear(footmen, g))).toBe(false);
  });

  it("has a research tree of its own on top of the common one", () => {
    const list = raceTechnologies(data.content, race(id)), ids = new Set(list.map((t) => t.id));
    expect(ids.size).toBe(list.length);
    expect(list.length).toBeGreaterThan(1200);
    expect(list.filter((t) => t.race === id).length).toBeGreaterThan(120);
    expect(list.every((t) => !t.race || t.race === id)).toBe(true);
    for (const tech of list) for (const fx of tech.effects)
      if (fx.kind === "building") expect(data.content.buildings.find((b) => b.id === fx.id)?.race ?? id, tech.id).toBe(id);
  });

  it("sails a fleet of its own", () => {
    const engine = Engine.newGame(structuredClone(data));
    const fleet = data.content.naval!.ships!.filter((s) => s.style === id);
    expect(fleet).toHaveLength(7);
    for (const s of fleet) expect(shipClasses.find((c) => c.id === s.id)?.style, s.id).toBe(id);
    expect(engine.naval.style(me)).toBe(id);
  });

  it("can carry out every option of every event", () => {
    const { engine, capital } = start(id), fresh = structuredClone(engine.state);
    const events = (race(id).warpath ?? race(id).earth)!.events.list;
    expect(events.length).toBeGreaterThanOrEqual(15);
    for (const ev of events) for (const option of ev.options.keys()) {
      engine.state = structuredClone(fresh);
      const faction = engine.state.factions[me];
      if (faction.warpath) faction.warpath.glory = 500;
      engine.races.ask(faction, capital, ev);
      expect(engine.apply({ type: "deepChoice", faction: me, notice: faction.notices!.at(-1)!.id, option }), `${ev.id} ${option}`).toEqual({ ok: true });
    }
  });

  it("plays on for years and reloads to the same state", () => {
    const { engine } = start(id);
    months(engine, 8);
    const loaded = fromSave(JSON.parse(JSON.stringify(toSave(engine.state))), data);
    expect(loaded.error).toBeUndefined();
    const twin = new Engine(data, loaded.state!);
    months(engine, 4);
    months(twin, 4);
    expect(twin.state).toEqual(engine.state);
  }, 30_000);

  it("takes over the buildings of a human-built capital from an older save", () => {
    const { engine, capital } = start(id);
    const save = JSON.parse(JSON.stringify(toSave(engine.state)));
    save.state.cities[capital].buildings = ["barracks", "farmstead"];
    const { state } = fromSave(save, data);
    expect(state!.cities[capital].buildings.every((b) => b.startsWith(prefix))).toBe(true);
  });
});

describe("the four thrones", () => {
  it("can all be taken in the joined world, and hate and love as they should", async () => {
    const data = await azeroth(ORCS);
    expect(validateAll(data.world, data.content, data.scenario).filter((i) => i.severity === "error")).toEqual([]);
    expect(playableSeats(data).map((s) => s.faction.id).sort()).toEqual([HUMANS, DWARVES, ORCS, TAUREN, "f_senjin", "f_gnomeregan"].sort());
    data.scenario.firstContact = false; // old scores apply from the first meeting; here all have met
    const engine = Engine.newGame(data), d = engine.diplomacy;
    for (const ours of [ORCS, TAUREN]) for (const theirs of [HUMANS, DWARVES]) {
      expect(d.rel(ours, theirs).rival).toBe(true);
      expect(d.rel(theirs, ours).rival).toBe(true);
      expect(d.opinion(ours, theirs)).toBeLessThan(-40);
      expect(d.atWar(ours, theirs)).toBe(false);
      expect(d.contact(ours, theirs)).toBe(true);
    }
    expect(!!d.pact(ORCS, TAUREN, "alliance")).toBe(true);
    expect(d.opinion(ORCS, TAUREN)).toBeGreaterThan(40);
    expect(d.contacts(ORCS)).toEqual(expect.arrayContaining([HUMANS, DWARVES, TAUREN]));
    months(engine, 14);
    expect(!!d.pact(ORCS, TAUREN, "alliance")).toBe(true);
    expect([TAUREN, HUMANS, DWARVES].map((f) => engine.aiOf(f) !== "none")).toEqual([true, true, true]);
  }, 60_000);

  it("have deposits of their own on real places", () => {
    const known = new Set([fullData().world, kalimdor.orc.world].flatMap((w) => w.settlements.map((s) => s.id)));
    const content = kalimdor.orc.content;
    for (const city of Object.keys(content.deposits!)) expect(known.has(city), city).toBe(true);
    for (const [id, who] of [["bloodiron", "orc"], ["ochre", "orc"], ["windstone", "tauren"], ["ancestor_sage", "tauren"], ["brightsilver", "human"]] as const) {
      expect(content.resources.find((r) => r.id === id)?.usedBy).toEqual([who]);
      expect(Object.values(content.deposits!).filter((bag) => bag[id]).length, id).toBeGreaterThan(5);
    }
  });
});

describe("the warpath", () => {
  it("wins glory and heats the blood with deeds, and calls it back in cries", () => {
    const { engine, me, faction } = start("orc"), w = engine.races.warpath;
    const before = structuredClone(w.state(me)!);
    w.deed(me, "battleWon");
    expect(faction.warpath!.glory).toBeGreaterThan(before.glory);
    expect(faction.warpath!.blood).toBeGreaterThan(before.blood);
    w.deed(HUMANS, "battleWon");
    const cry = w.def(me)!.cries.list[0];
    faction.warpath!.glory = 200;
    const target = cry.bonuses[0].target, had = engine.bonus(me, target);
    expect(engine.apply({ type: "warCry", faction: me, cry: cry.id })).toEqual({ ok: true });
    expect(engine.bonus(me, target)).toBeGreaterThan(had);
    expect(engine.apply({ type: "warCry", faction: me, cry: cry.id }).ok).toBe(false);
    faction.warpath!.quiet = 99;
    months(engine, cry.months + 1);
    expect(faction.warpath!.cries).toEqual([]);
  });

  it("cools in peace to its rest", () => {
    const { engine, me, faction } = start("orc"), def = race("orc").warpath!;
    engine.races.warpath.shiftBlood(faction, 100);
    faction.warpath!.quiet = 999;
    months(engine, 40);
    expect(faction.warpath!.blood).toBeLessThan(60);
    expect(faction.warpath!.blood).toBeGreaterThanOrEqual(def.drift.rest - 1);
    expect(me).toBe(ORCS);
  }, 20_000);

  it("hangs trophies that pay each month, and loses them with the town", () => {
    const { engine, me, capital, faction } = start("orc"), w = engine.races.warpath;
    engine.state.cities[capital].level = 6;
    w.shiftGlory(faction, 1);
    faction.warpath!.store = w.def(me)!.trophies.list.map((t) => t.id);
    let hung = 0;
    for (const t of w.def(me)!.trophies.list) if (engine.apply({ type: "hangTrophy", faction: me, city: capital, trophy: t.id }).ok) hung++;
    expect(hung).toBe(w.slots(me, capital));
    expect(Object.keys(w.output(capital)).length).toBeGreaterThan(0);
    expect(w.full(capital)).toBe(hung >= 3);
    engine.diplomacy.transferCity(capital, TAUREN, true);
    expect(engine.state.cities[capital].trophies).toBeUndefined();
  });

  it("is for orcs only", () => {
    const { engine, me } = start("tauren");
    expect(engine.apply({ type: "warCry", faction: me, cry: race("orc").warpath!.cries.list[0].id }).ok).toBe(false);
  });
});

describe("the bond with the earth", () => {
  it("holds a rite once in its season", () => {
    const { engine, me } = start("tauren"), earth = engine.races.earth, list = earth.def(me)!.rites.list;
    const now = list.filter((r) => r.season === earth.season()), wrong = list.find((r) => r.season !== earth.season())!;
    expect(now.length).toBe(2);
    expect(engine.apply({ type: "holdRite", faction: me, rite: wrong.id }).ok).toBe(false);
    const target = now[0].bonuses[0].target, had = engine.bonus(me, target);
    expect(engine.apply({ type: "holdRite", faction: me, rite: now[0].id })).toEqual({ ok: true });
    expect(engine.bonus(me, target)).toBeGreaterThan(had);
    expect(engine.apply({ type: "holdRite", faction: me, rite: now[1].id }).ok).toBe(false);
  });

  it("repeats the rites of last year by itself", () => {
    const { engine, me, faction } = start("tauren"), earth = engine.races.earth;
    engine.apply({ type: "repeatRites", faction: me, on: true });
    engine.apply({ type: "holdRite", faction: me, rite: earth.def(me)!.rites.list.find((r) => r.season === earth.season())!.id });
    faction.earth!.quiet = 999;
    months(engine, 14);
    expect(faction.earth!.rites.length).toBeGreaterThan(0);
  });

  it("feels a totem in the neighbouring towns, and all four as a circle", () => {
    const { engine, me, capital } = start("tauren"), earth = engine.races.earth, totems = earth.def(me)!.totems.list;
    const near = engine.graph.neighbours(capital).map((n) => n.to).filter((c) => !engine.isCrossroads(c)).slice(0, 3);
    for (const c of near) { engine.state.cities[c].owner = me; engine.state.cities[c].level = 1; }
    const before = engine.monthlyBalance(me).total;
    expect(engine.apply({ type: "raiseTotem", faction: me, city: capital, totem: totems[0].id })).toEqual({ ok: true });
    expect(earth.felt(near[0]).get(totems[0].id)).toBeLessThan(1);
    expect(engine.monthlyBalance(me).total).not.toEqual(before);
    near.forEach((city, i) => expect(engine.apply({ type: "raiseTotem", faction: me, city, totem: totems[i + 1].id }).ok).toBe(true));
    expect(earth.circle(capital)).toBe(near.length === 3);
    expect(engine.apply({ type: "raiseTotem", faction: me, city: capital, totem: totems[1].id }).ok).toBe(false);
  });

  it("settles lower for a digging people than for a gentle one", () => {
    const { engine, me } = start("tauren"), earth = engine.races.earth, ways = [...earth.def(me)!.ways].sort((a, b) => a.harmony - b.harmony);
    const at = (way: string) => { (engine.state.factions[me].earth ??= earth.state(me)!).way = way; return earth.settles(me); };
    expect(at(ways[0].id)).toBeLessThan(at(ways.at(-1)!.id));
  });
});

describe("harbours and airships", () => {
  it("give the orcs a great port from the first day and the tauren a mast inland", () => {
    const { engine } = start("orc"), naval = engine.naval;
    expect(engine.ownerOf("s_dranoshar_yards")).toBe(ORCS);
    expect(engine.harbor("s_dranoshar_yards")?.size).toBe(2);
    expect(naval.port("s_dranoshar_yards").yard).toBe(2);
    expect(naval.portsOf(TAUREN)).toEqual(["s_thunder_bluff"]);
    expect(engine.harbor("s_thunder_bluff")).toBeUndefined();
    expect(naval.flies(TAUREN) && !naval.flies(ORCS)).toBe(true);
  });

  it("carry a tauren party straight to a town far from any coast", () => {
    const { engine, me, capital } = start("tauren");
    engine.state.naval!.ports[capital].ships = { ta_village: 1 };
    const unit = engine.state.units.find((u) => u.faction === me && u.kind === "scout")!;
    const far = engine.world.settlements.find((s) => s.id === "s_orgrimmar")!.id;
    const way = engine.naval.crossing(me, unit.id, far);
    expect(way.ok).toBe(true);
    expect(way.path).toHaveLength(2);
    expect(engine.apply({ type: "sail", faction: me, unit: unit.id, city: far }).ok).toBe(true);
    engine.run(way.days! + 1);
    expect(unit.at).toBe(far);
  });

  it("keep orc ships thinner and worse gunned than human ones", () => {
    for (const [orc, human] of [["or_hauler", "transport"], ["or_reaver", "cutter"], ["or_spikeship", "warship"], ["or_dread", "liner"]]) {
      expect(shipClass(orc).hull).toBeLessThan(shipClass(human).hull);
      expect(shipClass(orc).guns).toBeLessThan(shipClass(human).guns);
    }
  });

  it("let airships be boarded only by their own kind or by hooks", () => {
    const fight = (foe: string) => {
      const sim = new SeaSim({ seed: 7, sides: [{ name: "a", color: "#f00", ships: { ta_hornship: 2 }, skill: 1 }, { name: "b", color: "#00f", ships: { [foe]: 2 }, skill: 1 }] });
      let grappled = false;
      while (!sim.result) { sim.step(); grappled ||= sim.ships.some((s) => s.state === "board"); }
      return grappled;
    };
    expect(fight("warship")).toBe(false);
  });
});

describe("computer realms", () => {
  it("of both races stay fed, keep their customs and grow", () => {
    const engine = Engine.newGame(structuredClone(fullData("f_theramore", "kalimdor")));
    const people = (id: string) => engine.owned(id).reduce((sum, city) => sum + engine.popOf(city), 0);
    const before = [ORCS, TAUREN].map(people);
    months(engine, 96);
    for (const [i, id] of [ORCS, TAUREN].entries()) {
      expect(people(id), id).toBeGreaterThan(before[i]);
      expect(engine.monthlyBalance(id).total.food, id).toBeGreaterThan(0);
    }
    expect(engine.owned(TAUREN).some((c) => engine.races.earth.totem(c))).toBe(true);
    expect(engine.owned(ORCS).some((c) => engine.state.cities[c].trophies?.length)).toBe(true);
  }, 90_000);
});

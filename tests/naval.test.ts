import { countShips, shipClasses } from "../src/core/battle/shipClasses";
import type { Ships } from "../src/core/data/naval";
import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runSeaBattle, SEA_H, SEA_W, SeaSim, SKERRIES, type SeaBattleSetup } from "../src/core/battle/seaSim";
import { readCampaign } from "../src/core/data/compose";
import type { SeaEffect } from "../src/core/data/naval";
import type { StoryOutcome } from "../src/core/data/stories";
import type { ContentDef, GameData } from "../src/core/data/types";
import { validateNaval } from "../src/core/data/validate";
import { ensureCities } from "../src/core/geo/cities";
import { seaOf } from "../src/core/geo/seaGrid";
import { Engine } from "../src/core/sim/engine";
import { MAX_STORIES, type Voyage } from "../src/core/sim/naval";

const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../public/data/${path}`, import.meta.url), "utf8")) as T;
const ME = "f_theramore", PORT = "s_theramore_isle", OVERSEAS = "s_booty_bay";
let data: GameData;

beforeAll(async () => {
  const { scenario, world } = await readCampaign("azeroth", load);
  const content = {
    ...load<ContentDef>("content/base.json"), items: load("content/items.json"), wilds: load("content/wilds.json"), diplomacy: load("content/diplomacy.json"),
    research: load("content/technologies.json"), naval: { ...load<object>("content/naval.json"), stories: load("content/sea-stories.json") },
  } as ContentDef;
  data = { world: ensureCities(world), content, scenario: { ...scenario, playerFaction: ME } };
});

/** A game with a yard, ships and money. */
function game(ships: Ships = { transport: 4, warship: 4 }) {
  const e = Engine.newGame(data);
  Object.assign(e.state.factions[ME].resources, { gold: 5000, wood: 5000, food: 5000, stone: 5000 });
  expect(e.apply({ type: "shipyard", faction: ME, city: PORT }).ok).toBe(true);
  const port = e.state.naval!.ports[PORT];
  port.orders = [];
  port.yard = 1;
  port.ships = { ...ships };
  return e;
}

/** Sends an expedition of the wanted kind to a spot found the usual way. */
function send(e: Engine, def: string, transport = 2, warship = 2): Voyage {
  const from = e.naval.dock(PORT)!, target = seaOf(e.world).randomSpot(from, e.naval.expedition(def)!.range, () => 0.4)!;
  e.state.naval!.ports[PORT].offers.push({ id: 9000, def, target, days: 10, length: 500, monthsLeft: 5 });
  const r = e.apply({ type: "expedition", faction: ME, city: PORT, offer: 9000, ships: { transport, warship } });
  expect(r).toEqual({ ok: true });
  return e.state.naval!.voyages.find((v) => v.faction === ME)!;
}

function until(e: Engine, done: () => boolean, days = 900) {
  for (let d = 0; d < days && !done(); d++) e.step();
  expect(done()).toBe(true);
}
const tell = (e: Engine, v: Voyage, id: string) => Object.assign(v, { phase: "decision", story: id, told: [id] }) && e;

describe("sea content", () => {
  it("is consistent: goods, relics, foes, chains and marks all exist", () => {
    expect(validateNaval(data.content)).toEqual([]);
  });

  it("holds more than 200 stories, each with 2 or 3 choices", () => {
    const stories = data.content.naval!.stories!;
    expect(stories.length).toBeGreaterThanOrEqual(200);
    for (const s of stories) {
      expect(s.choices.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.choices.length, s.id).toBeLessThanOrEqual(3);
      // No choice may be the same as another one under a different label.
      const texts = s.choices.flatMap((c) => [c.success, ...(c.failure ? [c.failure] : [])]).flat().map((o: StoryOutcome<SeaEffect>) => o.text);
      expect(new Set(texts).size, s.id).toBe(texts.length);
    }
    expect(new Set(stories.map((s) => s.title)).size).toBe(stories.length);
    expect(new Set(stories.map((s) => s.text)).size).toBe(stories.length);
  });
});

describe("shipyard and ports", () => {
  it("builds a yard and then ships, and pays for them", () => {
    const e = Engine.newGame(data), f = e.state.factions[ME];
    expect(e.apply({ type: "buildShip", faction: ME, city: PORT, ship: "transport" }).ok).toBe(false);
    Object.assign(f.resources, { gold: 1000, wood: 1000 });
    expect(e.apply({ type: "shipyard", faction: ME, city: PORT }).ok).toBe(true);
    expect(e.apply({ type: "shipyard", faction: ME, city: PORT }).ok).toBe(false);
    expect(f.resources.gold).toBe(930);
    until(e, () => e.naval.port(PORT).yard === 1, 100);
    expect(e.apply({ type: "buildShip", faction: ME, city: PORT, ship: "transport" }).ok).toBe(true);
    until(e, () => e.naval.port(PORT).ships.transport === 1, 60);
    expect(e.naval.upkeep(ME)).toBeGreaterThan(0);
    expect(e.apply({ type: "shipyard", faction: ME, city: "s_goldshire" }).ok).toBe(false);
  });

  it("offers expeditions from time to time and lets them lapse", () => {
    const e = Engine.newGame(data), seen = new Set<number>();
    let empty = 0, most = 0;
    for (let d = 0; d < 360 * 3; d++) {
      e.step();
      const { offers } = e.naval.port(PORT);
      offers.forEach((o) => seen.add(o.id));
      if (!offers.length) empty++;
      most = Math.max(most, offers.length);
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(most).toBeLessThanOrEqual(3);
    expect(empty).toBeGreaterThan(0);
  }, 20_000);
});

describe("expeditions", () => {
  it("sail to a spot at sea, wait there and come back", () => {
    const e = game(), v = send(e, "fishing");
    expect(e.naval.port(PORT).ships).toEqual({ transport: 2, warship: 2 });
    expect(seaOf(e.world).path(e.naval.dock(PORT)!, v.target)).toBeTruthy();
    until(e, () => v.phase === "stay", 60);
    expect(e.naval.position(v)).toEqual(v.target);
    expect(e.apply({ type: "recallShips", faction: ME, voyage: v.id }).ok).toBe(true);
    until(e, () => !e.naval.voyage(v.id), 200);
    expect(countOf(e)).toBe(8);
  });

  it("can meet nothing at all", () => {
    const e = game(), v = send(e, "fishing");
    v.phase = "stay";
    v.daysLeft = 1;
    const def = e.naval.expedition("fishing")!, luck = def.luck;
    def.luck = 0;
    e.step();
    def.luck = luck;
    expect(v.phase).toBe("back");
    until(e, () => !e.naval.voyage(v.id), 200);
    expect(e.state.factions[ME].notices!.at(-1)!.title).toBe("Puste morze");
  });

  it("wait for the player's answer and can always turn home", () => {
    const e = game(), v = send(e, "fishing");
    tell(e, v, "calm");
    for (let i = 0; i < 20; i++) e.step();
    expect(v.phase).toBe("decision");
    expect(e.apply({ type: "seaChoice", faction: ME, voyage: v.id, choice: 9 }).ok).toBe(false);
    expect(e.apply({ type: "seaChoice", faction: ME, voyage: v.id, choice: null }).ok).toBe(true);
    expect(v.phase).toBe("back");
  });

  it("bring home no more than the holds carry, and only on arrival", () => {
    const e = game(), v = send(e, "fishing", 1, 0), gold = () => e.state.factions[ME].resources.gold!;
    tell(e, v, "calm");
    v.hold = { food: 119 };
    const before = gold();
    e.apply({ type: "seaChoice", faction: ME, voyage: v.id, choice: 1 });
    expect(e.naval.cargo(v)).toBeLessThanOrEqual(120);
    expect(gold()).toBe(before);
    v.hold = { gold: 100 };
    v.items = ["sea_brass_compass"];
    v.chased = true;
    e.apply({ type: "recallShips", faction: ME, voyage: v.id });
    v.daysLeft = 1;
    e.step();
    expect(gold()).toBeGreaterThan(before + 95);
    expect(e.state.factions[ME].items!.map((i) => i.id)).toEqual(["sea_brass_compass"]);
  });

  it("live through at most five stories and differ from each other", { timeout: 30_000 }, () => {
    const e = game(), counts = new Map<number, number>(), told: string[] = [];
    let ended = 0;
    for (let d = 0; d < 360 * 8 && ended < 25; d++) {
      const port = e.state.naval!.ports[PORT];
      Object.assign(port.ships, { transport: 3, warship: 3 });
      Object.assign(e.state.factions[ME].resources, { gold: 5000, food: 5000 });
      if (port.offers[0]) e.apply({ type: "expedition", faction: ME, city: PORT, offer: port.offers[0].id, ships: { transport: 2, warship: 2 } });
      const before = [...e.naval.voyagesOf(ME)];
      e.step();
      if (e.state.war?.pending) e.apply({ type: "fightBattle", faction: ME });
      for (const v of e.naval.voyagesOf(ME)) if (v.phase === "decision") {
        const story = e.naval.book.byId.get(v.story!)!, open = e.naval.book.choices(story, e.naval.context(v));
        expect(open.length, story.id).toBeGreaterThanOrEqual(2);
        told.push(story.id);
        expect(e.apply({ type: "seaChoice", faction: ME, voyage: v.id, choice: open[d % open.length].index }).ok).toBe(true);
      }
      for (const v of before) if (!e.naval.voyage(v.id)) {
        const n = v.told.filter((t) => t !== "clash").length;
        counts.set(n, (counts.get(n) ?? 0) + 1);
        ended++;
      }
    }
    expect(Math.max(...counts.keys())).toBeLessThanOrEqual(MAX_STORIES);
    expect(counts.get(0)).toBeGreaterThan(0);
    expect([...counts].filter(([n]) => n >= 2).reduce((a, [, c]) => a + c, 0)).toBeGreaterThanOrEqual(5);
    // Stories come back only when the others have been told.
    expect(new Set(told).size).toBeGreaterThan(told.length * 0.8);
  });

  it("lose ships to damage and vanish with the last one", () => {
    const e = game(), v = send(e, "fishing", 1, 0);
    tell(e, v, "whistle");
    v.damage = 79;
    v.story = "calm";
    // Rowing fails sooner or later: ten damage is enough for the last ship.
    for (let i = 0; i < 60 && e.naval.voyage(v.id); i++) {
      Object.assign(v, { phase: "decision", story: "calm", damage: 79, daysLeft: 5 });
      e.apply({ type: "seaChoice", faction: ME, voyage: v.id, choice: 0 });
    }
    expect(e.naval.voyage(v.id)).toBeUndefined();
    expect(e.state.factions[ME].notices!.some((n) => n.title === "Zaginieni na morzu")).toBe(true);
  });

  it("fight when they meet an enemy realm's expedition", () => {
    const e = game(), v = send(e, "fishing", 2, 4);
    const foe = { ...structuredClone(v), id: 777, faction: "f_exodar", ships: { transport: 1, warship: 1 }, hold: { gold: 50 }, phase: "stay" as const, daysLeft: 90 };
    e.state.naval!.voyages.push(foe);
    e.diplomacy.hostile = () => true;
    const def = e.naval.expedition("fishing")!, luck = def.luck;
    def.luck = 1;
    for (let i = 0; i < 40 && !e.state.naval!.battles.length; i++) {
      Object.assign(v, { phase: "stay", daysLeft: 1, told: [], story: undefined });
      Object.assign(foe, { phase: "stay", daysLeft: 90 });
      e.step();
    }
    def.luck = luck;
    const battle = e.state.naval!.battles[0];
    expect(battle.setup.sides[0].name).toBe("Theramore");
    expect(runSeaBattle(battle.setup)).toEqual(battle.result);
    expect(e.state.factions[ME].notices!.some((n) => n.seaBattle === battle.id)).toBe(true);
  });

  it("are sent by computer realms too", () => {
    const e = Engine.newGame(data);
    const from = e.owned("f_exodar").find((c) => e.harbor(c)) ?? "s_valaars_berth";
    e.state.cities[from].owner = "f_exodar";
    let sent = false;
    for (let d = 0; d < 360 * 3 && !sent; d++) {
      e.state.factions["f_exodar"].resources.gold = 500;
      e.step();
      sent = e.naval.voyagesOf("f_exodar").length > 0;
    }
    expect(sent).toBe(true);
  });

  it("run the same way after saving and loading", () => {
    const e = game();
    send(e, "deep");
    for (let i = 0; i < 40; i++) e.step();
    const copy = new Engine(data, structuredClone(e.state));
    for (let i = 0; i < 90; i++) { e.step(); copy.step(); }
    expect(copy.state).toEqual(e.state);
  });
});

const countOf = (e: Engine) => { const s = e.naval.port(PORT).ships; return countShips(s); };

describe("crossings", () => {
  it("carry a party between the continents and send the transports home", { timeout: 20_000 }, () => {
    const e = game(), u = e.unitsOf(ME).find((x) => x.kind === "builder") ?? e.unitsOf(ME)[0];
    const way = e.naval.crossing(ME, u.id, OVERSEAS);
    expect(way.ok).toBe(true);
    expect(e.apply({ type: "sail", faction: ME, unit: u.id, city: OVERSEAS }).ok).toBe(true);
    expect(e.naval.port(PORT).ships.transport).toBe(3);
    until(e, () => !u.leg, way.days! + 2);
    expect(u.at).toBe(OVERSEAS);
    until(e, () => e.naval.port(PORT).ships.transport === 4, way.days! + 5);
  });

  it("need transports and a port", () => {
    const e = game({ transport: 0, warship: 4 }), u = e.unitsOf(ME)[0];
    expect(e.apply({ type: "sail", faction: ME, unit: u.id, city: OVERSEAS }).ok).toBe(false);
    expect(e.apply({ type: "sail", faction: ME, unit: u.id, city: "s_goldshire" }).ok).toBe(false);
  });
});

describe("sea battle", () => {
  const setup = (seed: number, a: [number, number], b: [number, number], skill = 1): SeaBattleSetup => ({
    seed, sides: [{ name: "A", color: "#36c", ships: { transport: a[0], warship: a[1] }, skill: 1 }, { name: "B", color: "#222", ships: { transport: b[0], warship: b[1] }, skill }],
  });

  it("replays exactly and ends in reasonable time", () => {
    for (let seed = 1; seed < 25; seed++) {
      const s = setup(seed, [2, 3], [0, 3]), r = runSeaBattle(s);
      expect(runSeaBattle(s)).toEqual(r);
      expect(r.seconds).toBeLessThan(275);
      expect(r.left[0].warship ?? 0).toBeLessThanOrEqual(6);
    }
  });

  it("favours the stronger fleet", () => {
    let wins = 0;
    for (let seed = 1; seed <= 40; seed++) if (runSeaBattle(setup(seed, [0, 4], [0, 2])).winner === 0) wins++;
    expect(wins).toBeGreaterThan(32);
  });

  it("keeps ships off the rocks", () => {
    const sim = new SeaSim(setup(4242, [2, 5], [2, 5]));
    while (!sim.result) {
      sim.step();
      for (const s of sim.ships) {
        if (s.state === "sunk" || s.state === "away") continue;
        for (const [x, y, r] of SKERRIES) expect(Math.hypot(s.x - x, s.y - y)).toBeGreaterThan(r + 8);
        expect(s.x).toBeGreaterThan(-60); expect(s.x).toBeLessThan(SEA_W + 60);
        expect(s.y).toBeGreaterThan(-40); expect(s.y).toBeLessThan(SEA_H + 40);
      }
    }
  });
});

describe("ship types", () => {
  it("are different for dwarves and wait for a larger yard", () => {
    const e = game(), naval = e.naval;
    const mine = naval.shipsOf(ME).map((s) => s.id), theirs = naval.shipsOf("f_ironforge").map((s) => s.id);
    expect(mine).toEqual(["transport", "caravel", "galleon", "cutter", "warship", "fireship", "liner"]);
    expect(theirs).toEqual(["barge", "steamer", "ark", "ram", "ironclad", "mortar", "runeship"]);
    const build = (ship: string) => e.apply({ type: "buildShip", faction: ME, city: PORT, ship });
    expect(build("cutter").ok).toBe(true);
    expect(build("ram").ok).toBe(false);
    expect(build("liner").ok).toBe(false);
    e.state.naval!.ports[PORT].yard = 3;
    expect(build("liner").ok).toBe(true);
    expect(naval.yardName("f_ironforge", 1)).not.toBe(naval.yardName(ME, 1));
    e.state.cities[OVERSEAS].owner = "f_ironforge";
    Object.assign(e.state.factions["f_ironforge"].resources, { gold: 999, wood: 999, stone: 999 });
    e.state.naval!.ports[OVERSEAS] = { yard: 1, ships: {}, orders: [], offers: [], nextOffer: 99 };
    expect(e.apply({ type: "buildShip", faction: "f_ironforge", city: OVERSEAS, ship: "ram" }).ok).toBe(true);
    expect(e.apply({ type: "buildShip", faction: "f_ironforge", city: OVERSEAS, ship: "warship" }).ok).toBe(false);
  });

  it("sail as fast as the slowest and carry as many as they hold", () => {
    const { naval } = game();
    expect(naval.daysOut(2000, { caravel: 1 })).toBeLessThan(naval.daysOut(2000, { caravel: 1, galleon: 1 }));
    const army = (companies: number) => ({ kind: "army", companies: Array(companies).fill({}) }) as never;
    expect(naval.transportsFor(army(1), { caravel: 2, galleon: 1 })).toEqual({ caravel: 1 });
    expect(naval.transportsFor(army(7), { caravel: 2, galleon: 1, warship: 5 })).toEqual({ galleon: 1, caravel: 1 });
    expect(naval.transportsFor(army(9), { caravel: 2, galleon: 1 })).toBeUndefined();
  });

  it("all fight, burn and sink by the same rules every time", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const humans = { liner: 1, warship: 1, cutter: 2, fireship: 1, galleon: 1, caravel: 1 }, dwarves = { runeship: 1, ram: 1, ironclad: 1, mortar: 1, ark: 1, steamer: 1 };
      const setup: SeaBattleSetup = { seed, sides: [{ name: "A", color: "#36c", ships: humans, skill: 1 }, { name: "B", color: "#b73", ships: dwarves, skill: 1 }] };
      const sim = new SeaSim(setup);
      while (!sim.result) { sim.step(); for (const x of sim.events) seen.add(x.kind); }
      expect(runSeaBattle(setup)).toEqual(sim.result);
      expect(countShips(sim.result.left[0]) + countShips(sim.result.left[1])).toBeLessThanOrEqual(13);
      for (const kind of Object.keys(sim.result.left[sim.result.winner])) expect(shipClasses.some((c) => c.id === kind)).toBe(true);
      // The last wrecks go under after the battle is decided, and the result does not change.
      const { result } = sim;
      for (let i = 0; i < 130; i++) sim.step();
      expect(sim.result).toBe(result);
      expect(sim.ships.some((s) => s.state === "sinking")).toBe(false);
    }
    for (const kind of ["volley", "hit", "burst", "beam", "ram", "fire", "mast", "blast", "sink", "board", "taken"]) expect(seen).toContain(kind);
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HERO_ROLES, PARTY, SLOTS, type DelvesDef } from "../src/core/data/delves";
import { migrateWorld } from "../src/core/data/migrate";
import type { ResearchDef } from "../src/core/data/research";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import { validateContent } from "../src/core/data/validate";
import type { WildsDef } from "../src/core/data/wilds";
import { ensureCities } from "../src/core/geo/cities";
import { Engine } from "../src/core/sim/engine";
import { fromSave, toSave } from "../src/core/sim/save";
import type { GameState, Unit } from "../src/core/sim/state";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
const data = (world = "continent-1"): GameData => {
  const content = load<ContentDef>("content/base.json");
  content.research = load<ResearchDef>("content/technologies.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.delves = load<DelvesDef>("content/delves.json");
  return { world: ensureCities(migrateWorld(load<unknown>(`worlds/${world}.json`))), content, scenario: load<ScenarioDef>(`scenarios/${world}.json`) };
};
const me = "f_crown", rival = "f_hills";
const EASY = "d_cracked_sanctum", FARGO = "d_fargodeep";
const game = () => {
  const e = Engine.newGame(data());
  for (const f of e.scenario.factions) f.ai = "none";
  return e;
};
const own = (e: Engine, f = me) => e.state.factions[f].delves!;
const scouts = (e: Engine, f = me): Unit => e.unitsOf(f).find((u) => u.kind === "scout")!;
/** The starting party, played as the given specialisations. */
const as = (e: Engine, ...specs: string[]) => {
  const party = e.delves.party(me, scouts(e).id);
  specs.forEach((s, i) => { party[i].spec = s; });
  return party;
};
/** The party stands at a dungeon it knows. */
function at(e: Engine, dungeon: string, f = me) {
  const u = scouts(e, f);
  own(e, f).places[dungeon] = { ready: 0, cleared: 0 };
  Object.assign(u, { at: e.delves.dungeon(dungeon)!.city, route: [], leg: undefined });
  return u;
}
/** Runs days until the condition holds. The rest of the world stands still: only parties and dungeons move. */
function days(e: Engine, cond: () => boolean, max = 600) {
  for (let i = 0; i < max && !cond(); i++) { e.state.tick++; e.delves.daily(); }
  expect(cond()).toBe(true);
}

describe("dungeon content", () => {
  it("validates; hundreds of items, over a hundred stories, 3–15 events per dungeon", () => {
    const { content } = data();
    expect(validateContent(content).filter((i) => i.severity === "error")).toEqual([]);
    const d = content.delves!;
    expect(d.items.length).toBeGreaterThanOrEqual(500);
    expect(new Set(d.items.map((i) => i.name)).size).toBe(d.items.length);
    expect(d.stories.length).toBeGreaterThanOrEqual(100);
    for (const role of HERO_ROLES) for (const slot of SLOTS) expect(d.items.filter((i) => i.role === role && i.slot === slot).length, `${role} ${slot}`).toBeGreaterThanOrEqual(10);
    const dungeons = content.wilds!.dungeons;
    for (const x of dungeons) {
      expect(x.stories, x.id).toBeGreaterThanOrEqual(3);
      expect(x.stories, x.id).toBeLessThanOrEqual(15);
    }
    expect(Math.min(...dungeons.map((x) => x.level))).toBe(1);
    expect(dungeons.length).toBeGreaterThanOrEqual(84);
    expect(Math.max(...dungeons.map((x) => x.level))).toBeGreaterThanOrEqual(26);
  });

  it("every dungeon can always tell enough stories, each with a choice that is open", () => {
    const e = game();
    for (const d of e.wilds.dungeons) {
      const book = e.delves.book(d), told: string[] = [];
      for (let i = 0; i < d.stories; i++) {
        const ctx = { scope: d.id, tags: d.tags, numbers: { level: d.level }, told };
        const story = book.draw({ ...ctx, finale: i === d.stories - 1 }, {}, () => 0.5);
        expect(story, `${d.id} ${i}`).toBeTruthy();
        expect(book.choices(story!, ctx).length, `${d.id} ${story!.id}`).toBeGreaterThanOrEqual(2);
        told.push(story!.id);
      }
    }
  });
});

describe("parties of five", () => {
  it("every realm starts with a full, usable party: a tank, a healer and three fighters", () => {
    for (const world of ["continent-1", "kalimdor"]) {
      const e = Engine.newGame(data(world));
      for (const u of e.state.units.filter((x) => x.kind === "scout")) {
        const party = e.delves.party(u.faction, u.id);
        for (const role of HERO_ROLES) expect(party.filter((h) => h.role === role).length).toBe(PARTY[role]);
        expect(e.delves.busy(u)).toBeUndefined();
        expect(party.filter((h) => h.leader === u.leader).length).toBe(1);
      }
      expect(scouts(e, e.state.player)).toBeTruthy();
    }
  });

  it("a party of fewer than five goes nowhere: no march, no survey, no dungeon", () => {
    const e = game();
    const u = scouts(e);
    const near = e.graph.neighbours(u.at)[0].to;
    expect(e.canMove(me, u.id, near).ok).toBe(true);
    const healer = e.delves.party(me, u.id).find((h) => h.role === "healer")!;
    expect(e.apply({ type: "assignHero", faction: me, hero: healer.id, unit: null }).ok).toBe(true);
    expect(e.canMove(me, u.id, near).reason).toContain("5 osób");
    expect(e.canSurvey(me, near, u.id).ok).toBe(false);
    own(e).places[EASY] = { ready: 0, cleared: 0 };
    expect(e.delves.canDelve(me, EASY).reason).toContain("uzdrowiciel");
    // Nobody takes a place meant for another role.
    const spare = e.delves.grantScout(me, { role: "tank", level: 1 })!;
    const tank = own(e).heroes.find((h) => h.name === spare.name && h.role === "tank" && h.unit === undefined)!;
    expect(e.apply({ type: "assignHero", faction: me, hero: tank.id, unit: u.id }).ok).toBe(false);
    expect(e.apply({ type: "assignHero", faction: me, hero: healer.id, unit: u.id }).ok).toBe(true);
    expect(e.canMove(me, u.id, near).ok).toBe(true);
  });

  it("a party walks to the dungeon along the roads and enters only once it is there", () => {
    const e = game();
    const u = scouts(e);
    const start = u.at;
    const far = data().content.wilds!.dungeons.find((d) => d.city !== start && !e.ownerOf(d.city) && (e.graph.path(start, d.city)?.cities.length ?? 0) > 3)!;
    own(e).places[far.id] = { ready: 0, cleared: 0 };
    const march = e.travelDaysTo(u, far.city)!;
    const road = e.graph.path(start, far.city)!.cities;
    // Known ground: surveying on the way would teach the captain to march faster.
    e.state.factions[me].surveyed = e.world.settlements.map((c) => c.id);
    expect(march).toBeGreaterThanOrEqual(road.length - 1);
    expect(e.apply({ type: "delve", faction: me, dungeon: far.id, unit: u.id, auto: true }).ok).toBe(true);
    expect(e.travelDaysRemaining(u)).toBe(march);
    const seen = [u.at];
    let walked = 0;
    while (e.delves.run(me, u.id)!.phase === "travel" && walked <= march + 1) {
      e.step();
      walked++;
      if (u.at !== seen.at(-1)) seen.push(u.at);
      if (e.delves.run(me, u.id)!.phase === "inside") expect(u.at).toBe(far.city);
    }
    expect(walked).toBe(march);
    expect(seen).toEqual(road);
    expect(e.delves.run(me, u.id)!.phase).toBe("inside");
  });

  it("a second party starts with its captain alone; hired scouts fill it", () => {
    const e = game();
    const f = e.state.factions[me];
    for (const k of Object.keys(f.resources)) f.resources[k] = 50000;
    expect(e.canRecruit(me, "scout").reason).toContain("przywódcę");
    const captain = e.leaderCandidates(me).find((c) => c.career === "scout")!;
    expect(e.apply({ type: "hire", faction: me, candidate: captain.key }).reason).toBeUndefined();
    expect(e.apply({ type: "scout", faction: me }).reason).toBeUndefined();
    for (let i = 0; i < 200 && e.unitsOf(me).filter((u) => u.kind === "scout").length < 2; i++) e.step();
    const second = e.unitsOf(me).filter((u) => u.kind === "scout")[1];
    expect(second).toBeTruthy();
    expect(e.delves.missing(me, second.id).length).toBe(4);
    expect(e.delves.busy(second)).toContain("5 osób");
    const gold = f.resources.gold;
    for (let i = 0; i < 40 && e.delves.missing(me, second.id).length; i++) {
      const lacks = e.delves.missing(me, second.id);
      const offer = own(e).offers.find((o) => lacks.includes(o.hero.role));
      if (offer) expect(e.apply({ type: "hireHero", faction: me, hero: offer.hero.id }).reason).toBeUndefined();
      else e.run(30);
    }
    expect(e.delves.missing(me, second.id)).toEqual([]);
    expect(f.resources.gold).not.toBe(gold);
    expect(e.delves.busy(second)).toBeUndefined();
  });

  it("gear raises stats, only fits its role and slot, and goes back to the armoury", () => {
    const e = game();
    const tank = e.delves.party(me, scouts(e).id)[0];
    expect(tank.role).toBe("tank");
    const items = e.content.delves!.items;
    const shield = items.find((i) => i.role === "tank" && i.slot === "offhand" && i.level >= 20)!;
    const robe = items.find((i) => i.role === "healer" && i.slot === "chest")!;
    Object.assign(own(e).spare, { [shield.id]: 1, [robe.id]: 1 });
    const before = e.delves.heroPower(tank);
    expect(e.apply({ type: "equipHero", faction: me, hero: tank.id, slot: "chest", item: robe.id }).ok).toBe(false);
    expect(e.apply({ type: "equipHero", faction: me, hero: tank.id, slot: "offhand", item: shield.id }).ok).toBe(true);
    expect(e.delves.heroPower(tank)).toBeGreaterThan(before);
    expect(own(e).spare[shield.id]).toBeUndefined();
    e.apply({ type: "equipHero", faction: me, hero: tank.id, slot: "offhand", item: null });
    expect(own(e).spare[shield.id]).toBe(1);
    e.apply({ type: "equipParty", faction: me, unit: tank.unit! });
    expect(tank.gear.offhand).toBe(shield.id);
  });
});

describe("classes", () => {
  it("tanks are warriors, paladins or druids; every hero has a class its people teach, each class its own perk", () => {
    const d = data().content.delves!;
    const of = (role: string) => new Set(d.specs.filter((s) => s.role === role).map((s) => s.class));
    expect(of("tank")).toEqual(new Set(["warrior", "paladin", "druid"]));
    expect(of("healer")).toEqual(new Set(["priest", "paladin", "druid", "shaman"]));
    expect(of("dps").size).toBe(d.classes.length);
    expect(new Set(d.classes.map((c) => c.perk.kind)).size).toBe(d.classes.length);
    for (const c of d.classes) { expect(c.strong.length).toBe(2); expect(c.weak.length).toBe(2); }
    for (const world of ["continent-1", "kalimdor"]) {
      const e = Engine.newGame(data(world));
      for (const f of Object.values(e.state.factions)) for (const h of f.delves!.heroes) {
        expect(h.race).toBe(e.delves.folk(f.id));
        expect(e.delves.raceById.get(h.race!)!.classes).toContain(e.delves.classOf(h)!.id);
        expect(e.delves.specById.get(h.spec)!.role).toBe(h.role);
      }
    }
  });

  it("strong and weak sides, favourite places and the druid's perk change the party's chances", () => {
    const e = game();
    const mages = as(e, "paladin_guard", "priest_light", "mage_flame", "mage_flame", "mage_flame");
    expect(e.delves.classEdge(mages, "lore")).toBeCloseTo(0.32);
    expect(e.delves.classEdge(mages, "guard")).toBeCloseTo(-0.24);
    expect(e.delves.outlook(mages, { level: 1, tags: ["arcane"] })).toBeGreaterThan(e.delves.outlook(mages, { level: 1, tags: [] }));
    expect(e.delves.outlook(mages, { level: 1, tags: ["water"] })).toBeLessThan(e.delves.outlook(mages, { level: 1, tags: [] }));
  });

  /** One story that surely fails and wounds; returns the run's condition after it. */
  const fail = (e: Engine, condition: number) => {
    const u = at(e, EASY);
    if (!e.delves.run(me, u.id)) e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id });
    days(e, () => !!e.delves.waiting(me, u.id));
    const run = e.delves.run(me, u.id)!;
    run.condition = condition;
    const choice = { label: "test", check: { skill: "fight" }, success: { text: "" }, failure: { text: "", effects: [{ kind: "wounds" as const, amount: 30 }] } };
    (e.delves as unknown as { choose: (...a: unknown[]) => void }).choose(e.state.factions[me], run, choice, 0);
    return { run: e.delves.run(me, u.id), unit: u, lines: run.last!.lines };
  };

  it("a warrior keeps a falling party on its feet, once; a paladin's prayer mends it, once", () => {
    const e = game();
    as(e, "warrior_guard", "priest_light", "rogue_blades", "rogue_blades", "rogue_blades");
    const first = fail(e, 5);
    expect(first.run!.condition).toBeGreaterThanOrEqual(20);
    const second = fail(e, 5);
    expect(second.run).toBeUndefined();
    // The priest halves the rest.
    expect(second.unit.rest).toBe(16);

    const p = game();
    as(p, "paladin_guard", "shaman_water", "rogue_blades", "rogue_blades", "rogue_blades");
    expect(fail(p, 60).run!.condition).toBeGreaterThan(50);
    expect(fail(p, 60).run!.condition).toBeLessThan(50);
  });

  it("a mage turns back the first failure; a warlock's party loses no goods; a rogue brings more gold", () => {
    const e = game();
    as(e, "druid_bear", "druid_grove", "mage_flame", "warlock_doom", "rogue_blades");
    expect(fail(e, 100).lines[0]).toContain("Cofnięta chwila");
    expect(fail(e, 100).lines[0]).not.toContain("Cofnięta chwila");
    const run = e.delves.run(me, scouts(e).id)!;
    run.haul = { gold: 100, wood: 100 };
    const before = { ...e.state.factions[me].resources };
    expect(fail(e, 1).run).toBeUndefined();
    expect(e.state.factions[me].resources.gold - before.gold).toBe(145);
    expect((e.state.factions[me].resources.wood ?? 0) - (before.wood ?? 0)).toBe(115);
  });

  it("scouts from saves before the classes get one that fits their role; known towns show their dungeons", () => {
    const d = data(), e = Engine.newGame(d);
    for (const h of own(e).heroes) { h.spec = "shieldbearer"; delete h.race; }
    delete own(e).places.d_stockade;
    const back = new Engine(d, JSON.parse(JSON.stringify(e.state)));
    for (const h of own(back).heroes) expect(back.delves.specById.get(h.spec)?.role).toBe(h.role);
    expect(own(back).places.d_stockade).toBeTruthy();
    expect(back.delves.party(me, scouts(back).id).every((h) => h.race === "human")).toBe(true);
  });
});

describe("expeditions", () => {
  it("scouts find a dungeon by surveying; the player chooses in every event; the dungeon then rests", () => {
    const e = game();
    e.wilds.dungeonAt("s_fargodeep_mine");
    expect(e.delves.onSurvey(e.state.factions[me], "s_fargodeep_mine")).toContain("Fargodeep");
    expect(own(e).places[FARGO]).toBeTruthy();
    const u = at(e, EASY), d = e.delves.dungeon(EASY)!;
    const xp = e.delves.party(me, u.id).map((h) => h.level * 1e6 + h.xp);
    expect(e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id }).reason).toBeUndefined();
    let seen = 0;
    while (e.delves.run(me, u.id) && seen < 30) {
      days(e, () => !e.delves.run(me, u.id) || !!e.delves.waiting(me, u.id));
      const w = e.delves.waiting(me, u.id);
      if (!w) break;
      expect(e.canMove(me, u.id, e.owned(me)[0]).ok).toBe(false);
      // Time does not decide for the player.
      e.delves.daily();
      expect(e.delves.waiting(me, u.id)!.story.id).toBe(w.story.id);
      for (const c of w.choices) { expect(c.chance).toBeGreaterThan(0); expect(c.chance).toBeLessThanOrEqual(1); }
      w.run.condition = 100;
      const best = [...w.choices].sort((a, b) => b.chance - a.chance)[0];
      expect(e.apply({ type: "delveChoose", faction: me, unit: u.id, choice: best.index }).ok).toBe(true);
      seen++;
    }
    expect(seen).toBeGreaterThanOrEqual(3);
    expect(seen).toBeLessThanOrEqual(d.stories + 3 * d.stories);
    expect(e.delves.party(me, u.id).map((h) => h.level * 1e6 + h.xp).every((x, i) => x > xp[i])).toBe(true);
    expect(e.delves.readyIn(me, EASY)).toBeGreaterThan(30);
    expect(e.delves.canDelve(me, EASY).reason).toContain("wrócić za");
    e.state.tick += e.delves.readyIn(me, EASY);
    expect(e.delves.canDelve(me, EASY).ok).toBe(true);
  });

  it("a beaten party comes home alive with all its gear and needs time to recover", () => {
    const e = game();
    const u = at(e, EASY);
    as(e, "druid_bear", "druid_grove", "druid_cat", "druid_cat", "druid_cat");
    const gear = e.delves.party(me, u.id).map((h) => ({ ...h.gear }));
    const found = e.content.delves!.items[0].id;
    // Hard luck: the party is at the end of its strength and takes the worst choice, until it falls.
    for (let i = 0; i < 2000 && !u.rest; i++) {
      own(e).places[EASY].ready = 0;
      const run = e.delves.run(me, u.id);
      const w = e.delves.waiting(me, u.id);
      if (!run) e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id });
      else if (w) {
        run.condition = 1;
        run.haul.gold = 100;
        if (!run.items.length) run.items.push(found);
        e.apply({ type: "delveChoose", faction: me, unit: u.id, choice: [...w.choices].sort((a, b) => a.chance - b.chance)[0].index });
      } else e.delves.daily();
    }
    expect(u.rest).toBeGreaterThan(20);
    expect(e.delves.party(me, u.id).map((h) => h.gear)).toEqual(gear);
    expect(own(e).spare[found]).toBeGreaterThanOrEqual(1);
    expect(e.canMove(me, u.id, e.graph.neighbours(u.at)[0].to).reason).toContain("leczy rany");
    expect(e.delves.canDelve(me, EASY).ok).toBe(false);
    days(e, () => !u.rest, 200);
    expect(e.delves.busy(u)).toBeUndefined();
  });

  it("turning back keeps the haul; the captain can decide alone; the same seed gives the same story", () => {
    const play = () => {
      const e = game();
      const u = at(e, EASY);
      e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id, auto: true });
      days(e, () => !e.delves.run(me, u.id));
      return e;
    };
    expect(own(play())).toEqual(own(play()));
    const e = game(), u = at(e, EASY);
    as(e, "druid_bear", "druid_grove", "druid_cat", "druid_cat", "druid_cat");
    e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id });
    days(e, () => !!e.delves.waiting(me, u.id));
    e.delves.run(me, u.id)!.haul.gold = 77;
    const gold = e.state.factions[me].resources.gold;
    expect(e.apply({ type: "delveChoose", faction: me, unit: u.id, choice: null }).ok).toBe(true);
    expect(e.state.factions[me].resources.gold).toBe(gold + 77);
    expect(e.delves.run(me, u.id)).toBeUndefined();
    expect(u.rest).toBeUndefined();
  });

  it("the hardest places are hopeless for beginners and fair for veterans", () => {
    const e = game();
    const party = e.delves.party(me, scouts(e).id);
    expect(e.delves.outlook(party, { level: 1, tags: [] })).toBeGreaterThan(0.55);
    expect(e.delves.outlook(party, { level: 10, tags: [] })).toBeLessThan(0.35);
    for (const h of party) h.level = 28;
    for (const h of party) for (const slot of SLOTS) {
      const fit = e.content.delves!.items.filter((i) => i.role === h.role && i.slot === slot && !i.dungeon && i.level <= 28).sort((a, b) => b.level - a.level)[0];
      if (fit) h.gear[slot] = fit.id;
    }
    expect(e.delves.outlook(party, { level: 28, tags: [] })).toBeGreaterThan(0.5);
  });
});

describe("dungeon access and gear in deals", () => {
  it("lent entries keep the owner out until they are used up", () => {
    const e = game();
    const d = e.delves.dungeon(EASY)!;
    e.state.cities[d.city].owner = me;
    const guest = at(e, EASY, rival);
    expect(e.delves.canDelve(rival, EASY).reason).toContain("należy do");
    const mine = at(e, EASY);
    expect(e.delves.lendable(me)).toContain(EASY);
    expect(e.delves.accessValue(EASY, 2)).toBeGreaterThan(e.delves.accessValue(EASY, 1));
    expect(e.delves.lend(me, rival, EASY, 1)).toBe(true);
    expect(e.delves.loanAt(d.city)?.entries).toBe(1);
    expect(e.delves.canDelve(me, EASY, mine.id).reason).toContain("odstąpiono");
    expect(e.delves.canLend(me, rival, EASY).ok).toBe(false);
    expect(e.apply({ type: "delve", faction: rival, dungeon: EASY, unit: guest.id }).reason).toBeUndefined();
    days(e, () => e.delves.run(rival, guest.id)?.phase === "inside" || !e.delves.run(rival, guest.id));
    expect(e.delves.loan(EASY)).toBeUndefined();
    expect(e.delves.canDelve(me, EASY, mine.id).ok).toBe(true);
  });

  it("gear moves between armouries, and gifts land there", () => {
    const e = game();
    const gift = e.delves.grantItem(me, { level: 12, rarity: "epic" })!;
    expect(own(e).spare[gift.id]).toBe(1);
    expect(e.delves.moveItem(me, rival, gift.id, 2)).toBe(false);
    expect(e.delves.moveItem(me, rival, gift.id, 1)).toBe(true);
    expect(own(e).spare[gift.id]).toBeUndefined();
    expect(own(e, rival).spare[gift.id]).toBe(1);
  });
});

describe("saves and computer realms", () => {
  it("a run survives saving; saves from before the parties keep their dungeons and get full parties", () => {
    const d = data();
    const e = Engine.newGame(d);
    const u = at(e, EASY);
    e.apply({ type: "delve", faction: me, dungeon: EASY, unit: u.id });
    days(e, () => !!e.delves.waiting(me, u.id));
    const reload = (s: GameState) => {
      const r = fromSave(JSON.parse(JSON.stringify(toSave(s))), d);
      expect(r.error).toBeUndefined();
      return new Engine(d, r.state!);
    };
    const back = reload(e.state);
    expect(back.delves.waiting(me, u.id)?.story.id).toBe(e.delves.waiting(me, u.id)!.story.id);

    const old = Engine.newGame(d).state;
    for (const f of Object.values(old.factions)) delete f.delves;
    old.factions[me].digs = { [FARGO]: { plan: [], stage: 2, progress: 5 } };
    const loaded = reload(old);
    expect(Object.keys(loaded.state.factions[me].delves!.places)).toEqual(expect.arrayContaining([FARGO]));
    expect(loaded.delves.party(me, scouts(loaded).id).length).toBe(5);
  });

  it("computer realms send parties into dungeons and come back with something", () => {
    const e = Engine.newGame(data());
    own(e, rival).places[EASY] = { ready: 0, cleared: 0 };
    at(e, EASY, rival);
    let went = false;
    for (let i = 0; i < 400 && !(went && !own(e, rival).runs.length); i++) {
      if (!own(e, rival).runs.length) e.delves.aiTurn(rival);
      went ||= own(e, rival).runs.length > 0;
      e.state.tick++;
      for (const u of e.unitsOf(rival)) if (u.kind === "scout" && u.route.length) Object.assign(u, { at: u.route.at(-1), route: [], leg: undefined });
      e.delves.daily();
    }
    expect(went).toBe(true);
    expect(own(e, rival).places[EASY].ready).toBeGreaterThan(0);
  });
});

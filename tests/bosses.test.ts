import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { readCampaign } from "../src/core/data/compose";
import { EVENTS_PER_BOSS, OWN_EVENTS_PER_BOSS, validateContent } from "../src/core/data/validate";
import { isElder } from "../src/core/data/spoils";
import type { ContentDef, GameData } from "../src/core/data/types";
import { armyPower } from "../src/core/battle/profiles";
import { ensureCities } from "../src/core/geo/cities";
import { Engine } from "../src/core/sim/engine";
import { foeRoster } from "../src/core/sim/foes";
import { fromSave, toSave } from "../src/core/sim/save";
import { PARTY_SIZE } from "../src/core/data/delves";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
let data: GameData;
beforeAll(async () => {
  const campaign = await readCampaign("azeroth", (async (p: string) => load(p)) as never);
  const content = load<ContentDef>("content/base.json");
  Object.assign(content, {
    wilds: load("content/wilds.json"), delves: load("content/delves.json"), spoils: load("content/spoils.json"), diplomacy: load("content/diplomacy.json"),
    research: load("content/technologies.json"), items: [...load<[]>("content/items.json"), ...load<[]>("content/relics.json")],
  });
  content.wilds!.monsters.push(...load<NonNullable<ContentDef["wilds"]>>("content/wilds-places.json").monsters);
  data = { world: ensureCities(campaign.world), content, scenario: campaign.scenario };
});

/** A game where only the player gives orders. */
function game() {
  const e = Engine.newGame({ ...data, scenario: { ...data.scenario, factions: data.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) } });
  return { e, me: e.state.player };
}
function army(e: Engine, faction: string, city: string, n = 8, company = "royal_guard") {
  const u = { id: e.state.nextId++, faction, kind: "army" as const, name: "Testowa armia", companies: Array(n).fill(company) as string[], companyLevels: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 4])), at: city, route: [] as string[] };
  e.state.units.push(u);
  return u;
}
/** Beats a boss and leaves its story waiting (or none, when an old short event was told). */
function beat(e: Engine, id: string) {
  const me = e.state.player, m = e.spoils.foeById.get(id)!;
  const u = army(e, me, m.city, 40);
  expect(e.apply({ type: "slay", faction: me, monster: id }).ok, id).toBe(true);
  expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
  expect(e.state.wilds!.slain).toContain(id);
  e.state.units = e.state.units.filter((x) => x !== u);
}

describe("boss content", () => {
  it("validates, and every place and relic exists", () => {
    expect(validateContent(data.content).filter((i) => i.severity === "error")).toEqual([]);
    const { e } = game();
    const cities = new Set(data.world.settlements.map((s) => s.id)), areas = new Set(data.world.areas!.map((a) => a.id));
    for (const p of data.content.spoils!.packPlaces) expect(cities.has(p.city), p.city).toBe(true);
    for (const x of data.content.spoils!.elders) {
      expect(cities.has(x.city), x.id).toBe(true);
      if (x.area) expect(areas.has(x.area), x.id).toBe(true);
    }
    expect(e.spoils.foes.length).toBe(data.content.wilds!.monsters.length + data.content.spoils!.packPlaces.length + data.content.spoils!.elders.length);
  });

  it("every single boss may be followed by at least 20 different events, with every kind of outcome", () => {
    const { e } = game();
    const bosses = e.spoils.foes.filter((m) => !m.pack);
    expect(bosses.length).toBeGreaterThan(550);
    for (const m of bosses) {
      const pool = e.spoils.pool(m), kinds = new Set<string>();
      let nothing = false;
      for (const s of pool) for (const c of s.choices) for (const o of [c.success, c.failure ?? []].flat()) {
        if (!o.effects?.length) nothing = true;
        for (const fx of o.effects ?? []) kinds.add(fx.kind);
      }
      expect(pool.length, m.id).toBeGreaterThanOrEqual(EVENTS_PER_BOSS);
      for (const k of ["loot", "item", "scout", "relic", "awaken"]) expect(kinds.has(k), `${m.id} ${k}`).toBe(true);
      expect(nothing, m.id).toBe(true);
    }
  });

  it("every boss has many events of its own, different from everyone else's, and they come up most of the time", () => {
    const { e } = game();
    const texts = new Map<string, string>();
    for (const m of e.spoils.foes.filter((x) => !x.pack)) {
      const pool = e.spoils.pool(m), own = pool.filter((s) => s.scope === m.id);
      expect(own.length, m.id).toBeGreaterThanOrEqual(OWN_EVENTS_PER_BOSS);
      expect(new Set(own.map((s) => s.title)).size, m.id).toBe(own.length);
      for (const s of own) {
        expect(texts.get(s.text), s.id).toBeUndefined();
        texts.set(s.text, s.id);
        expect(s.choices.length, s.id).toBeGreaterThan(1);
      }
      const weight = (list: typeof pool) => list.reduce((a, s) => a + (s.weight ?? 1), 0);
      expect(weight(own) / weight(pool), m.id).toBeGreaterThan(0.85);
    }
  });

  it("the company roster is worth what the map says", () => {
    const { e } = game();
    for (const m of e.spoils.foes.filter((_, i) => i % 9 === 0)) {
      const power = armyPower(foeRoster(m).map((id) => ({ company: e.war.company(id, 1)! })));
      expect(Math.abs(power - m.strength) / m.strength, m.id).toBeLessThan(0.05);
    }
  });

  it("bosses grow harder with the distance from the starting realms", () => {
    const { e } = game();
    const capitals = data.scenario.factions.filter((f) => f.playable || f.ai !== "none").map((f) => e.capitalCity(f.id)).filter((c): c is string => !!c);
    const far = new Map(capitals.map((c) => [c, 0]));
    for (const queue = [...capitals]; queue.length;) {
      const c = queue.shift()!;
      for (const n of e.graph.neighbours(c)) if (!far.has(n.to)) { far.set(n.to, far.get(c)! + 1); queue.push(n.to); }
    }
    const mean = (from: number, to: number) => {
      const list = e.spoils.foes.filter((m) => !m.pack && !isElder(m) && (far.get(m.city) ?? 0) >= from && (far.get(m.city) ?? 0) < to);
      return list.reduce((a, m) => a + m.strength, 0) / list.length;
    };
    expect(mean(0, 4)).toBeLessThan(mean(4, 8));
    expect(mean(4, 8)).toBeLessThan(mean(8, 14));
  });
});

describe("lesser enemies", () => {
  it("attack at once when an army enters, are not attacked by order, and come back only to free land", () => {
    const { e, me } = game();
    const pack = e.spoils.living().filter((m) => m.pack && e.ownerOf(m.city) === null).sort((a, b) => a.strength - b.strength)[0];
    const from = e.graph.neighbours(pack.city)[0].to;
    for (const m of e.wilds.monstersAt(from)) e.state.wilds!.slain.push(m.id);
    const u = army(e, me, from);
    expect(e.apply({ type: "move", faction: me, unit: u.id, city: pack.city }).ok).toBe(true);
    for (let i = 0; i < 4000 && !e.state.war?.pending; i++) e.step();
    const battle = e.state.war!.pending!;
    expect(battle.city).toBe(pack.city);
    expect(battle.sides.find((s) => s.foe)).toMatchObject({ foe: pack.id, attacker: true });
    expect(e.apply({ type: "fightBattle", faction: me }).ok).toBe(true);
    expect(e.wilds.monstersAt(pack.city).some((m) => m.pack)).toBe(false);
    expect(e.state.wilds!.slain).not.toContain(pack.id);
    expect(e.state.factions[me].tales ?? []).toEqual([]);
    const months = data.content.spoils!.rules.packReturn;
    for (let i = 0; i < months; i++) e.spoils.monthly();
    expect(e.wilds.monstersAt(pack.city).some((m) => m.pack)).toBe(true);
  });

  it("scouts pass unharmed", () => {
    const { e, me } = game();
    const pack = e.spoils.living().find((m) => m.pack)!;
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    scout.at = pack.city;
    expect(e.spoils.ambush(scout)).toBe(false);
  });
});

describe("single bosses", () => {
  const first = (e: Engine) => e.spoils.living().filter((m) => !m.pack).sort((a, b) => a.strength - b.strength)[0];

  it("wait to be attacked, die for good, and always leave an event", () => {
    let tales = 0;
    for (let seed = 0; seed < 3; seed++) {
      const { e, me } = game();
      e.state.rng = (e.state.rng + seed * 7919) >>> 0;
      const m = first(e);
      const u = army(e, me, m.city);
      expect(e.spoils.ambush(u)).toBe(false);
      const notices = e.state.factions[me].notices?.length ?? 0;
      beat(e, m.id);
      const tale = e.spoils.tale(me);
      // The report of the battle, and besides it a story with choices or a short event.
      if (tale) tales++;
      else expect(e.state.factions[me].notices!.length).toBeGreaterThanOrEqual(notices + 2);
      for (let i = 0; i < 40; i++) e.spoils.monthly();
      expect(e.wilds.monstersAt(m.city).some((x) => x.id === m.id)).toBe(false);
      expect(e.apply({ type: "slay", faction: me, monster: m.id }).ok).toBe(false);
      if (!tale) continue;
      expect(e.apply({ type: "closeTale", faction: me, tale: tale.id }).ok).toBe(false);
      const choices = e.spoils.choices(tale);
      expect(choices.length).toBeGreaterThanOrEqual(2);
      expect(e.apply({ type: "tellTale", faction: me, tale: tale.id, choice: choices[0].index }).ok).toBe(true);
      expect(tale.result!.text).toBeTruthy();
      expect(e.apply({ type: "tellTale", faction: me, tale: tale.id, choice: choices[0].index }).ok).toBe(false);
      expect(e.apply({ type: "closeTale", faction: me, tale: tale.id }).ok).toBe(true);
      expect(e.spoils.tale(me)).toBeUndefined();
    }
    expect(tales).toBeGreaterThan(0);
  }, 20000);

  it("beat a weak army, keep their wounds, and heal", () => {
    const { e, me } = game();
    const m = e.spoils.living().filter((x) => !x.pack && x.strength > 1500 && x.strength < 2200)[0];
    army(e, me, m.city, 3, "footmen");
    expect(e.apply({ type: "slay", faction: me, monster: m.id }).ok).toBe(true);
    e.apply({ type: "fightBattle", faction: me });
    const after = e.wilds.monstersAt(m.city).find((x) => x.id === m.id)!;
    expect(after.strength).toBeLessThan(m.strength);
    for (let i = 0; i < 12; i++) e.spoils.monthly();
    expect(e.wilds.monstersAt(m.city).find((x) => x.id === m.id)!.strength).toBe(m.strength);
  });

  it("wake the lord of their region when enough of them are dead; it leaves its relic, and the ancients wake after the lords", () => {
    const { e, me } = game();
    const area = data.world.areas!.map((a) => a.id).filter((a) => e.spoils.hunt(a).elder).sort((a, b) => e.spoils.hunt(a).bosses.length - e.spoils.hunt(b).bosses.length)[0];
    const { bosses, elder, needed } = e.spoils.hunt(area);
    expect(e.wilds.monstersAt(elder!.city).some((m) => m.id === elder!.id)).toBe(false);
    for (const m of bosses.slice(0, needed)) beat(e, m.id);
    expect(e.spoils.hunt(area).awake).toBe(true);
    beat(e, elder!.id);
    expect(e.state.factions[me].items!.some((i) => i.id === elder!.relic)).toBe(true);
    // Saved and loaded, the dead stay dead and stories wait.
    const loaded = new Engine(e, fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e).state!);
    expect(loaded.spoils.hunt(area).elderDead).toBe(true);
    expect(loaded.state.factions[me].tales).toEqual(e.state.factions[me].tales);
    const ancient = e.spoils.elders.filter((x) => x.wakesAfter).sort((a, b) => a.wakesAfter! - b.wakesAfter!)[0];
    const lords = e.spoils.elders.filter((x) => !x.wakesAfter && x.id !== elder!.id).slice(0, ancient.wakesAfter! - 2);
    e.state.wilds!.slain.push(...lords.map((x) => x.id));
    const last = e.spoils.elders.find((x) => !x.wakesAfter && !e.state.wilds!.slain.includes(x.id))!;
    (e.state.wilds!.awake ??= []).push(last.id);
    beat(e, last.id);
    expect(e.state.wilds!.awake).toContain(ancient.id);
  }, 20000);

  it("an awake lord plunders a held town nearby unless an army stands there", () => {
    const { e, me } = game();
    const elder = e.spoils.elders.find((x) => x.area)!;
    e.state.cities[elder.city].owner = me;
    (e.state.wilds!.awake ??= []).push(elder.id);
    (e.state.wilds!.menace ??= {})[elder.id] = 1;
    const guard = army(e, me, elder.city, 24);
    e.spoils.monthly();
    expect(e.state.wilds!.plundered[elder.city]).toBeUndefined();
    e.state.units = e.state.units.filter((u) => u !== guard);
    e.state.wilds!.menace![elder.id] = 1;
    e.spoils.monthly();
    expect(e.state.wilds!.plundered[elder.city]).toBeGreaterThan(0);
  });
});

describe("rewards for the scouts", () => {
  it("a scout and gear won from a boss join the parties; an expedition needs all five", () => {
    const { e, me } = game();
    const f = e.state.factions[me], own = e.delves.of(me)!, before = own.heroes.length, spare = () => Object.values(own.spare).reduce((a, n) => a + n, 0), had = spare();
    const lines = e.spoils.applyEffects(f, [{ kind: "scout" }, { kind: "item" }, { kind: "item", rarity: "rare" }], e.capitalCity(me)!, 1500);
    expect(own.heroes.length).toBe(before + 1);
    expect(spare()).toBe(had + 2);
    expect(lines.length).toBe(3);
    // One short: no expedition.
    expect(PARTY_SIZE).toBe(5);
    const scout = e.unitsOf(me).find((u) => u.kind === "scout")!;
    while (e.delves.party(me, scout.id).length >= 5) own.heroes.splice(own.heroes.findIndex((h) => h.unit === scout.id && h.leader === undefined), 1);
    const dungeon = e.wilds.dungeons.find((d) => e.cityById.has(d.city) && e.ownerOf(d.city) === null)!;
    own.places[dungeon.id] ??= { ready: 0, runs: 0 } as never;
    expect(e.delves.canDelve(me, dungeon.id, scout.id).reason).toContain("musi mieć 5 osób");
  });
});

describe("computer realms", () => {
  it("raise troops against what blocks them, and stay solvent and slow", () => {
    const e = Engine.newGame(data);
    e.run(6 * 360);
    const realms = e.state.factionOrder.filter((f) => f !== e.state.player && e.owned(f).length);
    const towns = realms.map((f) => e.owned(f).length);
    expect(Math.max(...towns)).toBeLessThanOrEqual(12);
    expect(towns.filter((n) => n > 1).length).toBeGreaterThan(realms.length / 2);
    expect(realms.filter((f) => e.unitsOf(f).some((u) => u.kind === "army")).length).toBeGreaterThan(realms.length / 3);
    expect(realms.filter((f) => (e.state.factions[f].resources.gold ?? 0) > -100).length).toBeGreaterThan(realms.length / 2);
  }, 60000);
});

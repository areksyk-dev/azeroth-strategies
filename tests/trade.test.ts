import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { DiplomacyDef } from "../src/core/data/diplomacy";
import type { WildsDef } from "../src/core/data/wilds";
import type { DelvesForTrade, TradeAct, TradeOffer } from "../src/core/sim/trade";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
let base: GameData;
beforeAll(() => {
  const content = load<ContentDef>("content/base.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.diplomacy = load<DiplomacyDef>("content/diplomacy.json");
  base = { world: ensureCities(migrateWorld(load<unknown>("worlds/continent-1.json"))), content, scenario: load<ScenarioDef>("scenarios/continent-1.json") };
});
const me = "f_crown", hills = "f_hills", defias = "f_bandits";
const stock = { gold: 1000, food: 500, wood: 500, stone: 500, ore: 500, goods: 100, alloys: 100 };

/** Everyone idle, everyone known to us, full stores. */
function game(ai: "none" | "expander" = "none") {
  const data = structuredClone(base);
  for (const f of data.scenario.factions) f.ai = ai;
  const e = Engine.newGame(data);
  for (const f of data.scenario.factions) {
    Object.assign(e.state.factions[f.id].resources, stock);
    if (f.id !== me) for (const c of e.owned(f.id)) e.state.factions[me].surveyed.push(c);
  }
  const camp = e.state.wilds!.camps[defias];
  if (camp) { e.state.factions[me].surveyed.push(camp.city); camp.nextRaid = 9999; }
  return e;
}
const trade = (e: Engine, act: TradeAct, faction = me) => e.apply({ type: "trade", faction, act });
const months = (e: Engine, n: number) => e.run(n * e.content.rules.calendar.daysPerMonth);
const res = (e: Engine, f = me) => e.state.factions[f].resources;
const goods = (id: string, amount: number) => ({ kind: "resource" as const, id, amount });
const monthly = (id: string, amount: number) => ({ kind: "monthly" as const, id, amount });
/** A free town for a faction, next to its capital. */
function town(e: Engine, f: string) {
  const id = e.graph.neighbours(e.capitalCity(f)!).map((n) => n.to).find((c) => !e.ownerOf(c) && !e.isCrossroads(c))!;
  Object.assign(e.state.cities[id], { owner: f, level: 1, pop: 10 });
  return id;
}

describe("market", () => {
  it("the more is sold, the worse the price, for everyone; it recovers with time", () => {
    const e = game();
    // The bandits would sell their hoard meanwhile.
    res(e, defias).wood = 0;
    const first = e.trade.quote(me, "sell", "wood", 100).gold;
    expect(trade(e, { kind: "market", side: "sell", resource: "wood", amount: 200 }, hills).ok).toBe(true);
    const after = e.trade.quote(me, "sell", "wood", 100).gold;
    expect(after).toBeLessThan(first * 0.75);
    months(e, 6);
    const later = e.trade.quote(me, "sell", "wood", 100).gold;
    expect(later).toBeGreaterThan(after);
    expect(later).toBeLessThan(first);
    expect(e.trade.history("wood")).toHaveLength(6);
  });

  it("splitting an order changes nothing and a round trip always loses", () => {
    const e = game(), once = game();
    for (let i = 0; i < 10; i++) trade(e, { kind: "market", side: "sell", resource: "wood", amount: 40 });
    trade(once, { kind: "market", side: "sell", resource: "wood", amount: 400 });
    expect(Math.abs(res(e).gold - res(once).gold)).toBeLessThan(0.2);
    trade(e, { kind: "market", side: "buy", resource: "wood", amount: 400 });
    expect(res(e).wood).toBe(500);
    expect(res(e).gold).toBeLessThan(1000);
    expect(e.trade.level("wood")).toBeCloseTo(1, 6);
  });

  it("the price stays within its limits however much is dumped", () => {
    const e = game();
    res(e).food = 100000;
    trade(e, { kind: "market", side: "sell", resource: "food", amount: 100000 });
    expect(e.trade.level("food")).toBeCloseTo(e.trade.def.rules.minPrice, 6);
    expect(res(e).food).toBe(0);
  });

  it("refuses what cannot be traded, paid for or delivered", () => {
    const e = game();
    for (const [side, resource, amount] of [["sell", "wood", 501], ["buy", "alloys", 1000], ["sell", "influence", 1], ["sell", "wood", -5], ["sell", "wood", 1.5], ["sell", "gold", 5], ["buy", "wood", NaN]] as const)
      expect(trade(e, { kind: "market", side, resource, amount }).ok, `${side} ${resource} ${amount}`).toBe(false);
    expect(res(e).gold).toBe(1000);
  });

  it("standing orders run monthly within their limit", () => {
    const e = game();
    trade(e, { kind: "order", order: { resource: "ore", side: "sell", amount: 50, limit: 0.8 } });
    // What the towns dig themselves stays in the store.
    const mined = e.monthlyBalance(e.state.player).total.ore ?? 0;
    months(e, 1);
    expect(res(e).ore).toBe(450 + mined);
    e.state.trade!.index.ore = Math.log(0.5);
    months(e, 1);
    expect(res(e).ore).toBe(450 + 2 * mined);
    trade(e, { kind: "order", order: { resource: "ore", side: "sell", amount: 0 } });
    expect(e.trade.orders(me)).toEqual([]);
  });

  it("other factions sell what piles up, and we feel it in the price", () => {
    const e = game("expander");
    res(e, hills).stone = 2000;
    months(e, 1);
    expect(e.state.trade!.lastFlow.stone[hills]).toBeGreaterThan(300);
    expect(e.trade.level("stone")).toBeLessThan(0.7);
  });

  it("ports cut the fee and raise the worth of a town", () => {
    const e = game();
    const cap = e.capitalCity(me)!;
    const fee = e.trade.fee(me), worth = e.trade.cityWorth(cap);
    (e.content as unknown as { naval: unknown }).naval = { harbors: { [cap]: { size: 2 } } };
    expect(e.trade.fee(me)).toBeCloseTo(fee - 0.04, 6);
    expect(e.trade.cityWorth(cap)).toBeGreaterThan(worth);
  });

  it("goods only dwarves use are worth more to dwarves", () => {
    const e = game();
    e.content.resources.push({ id: "runestone", name: "Kamień runiczny", icon: "", color: "", topBar: false });
    res(e, hills).runestone = 0;
    const human = e.trade.itemValue(hills, me, goods("runestone", 10), true);
    (e.scenario.factions.find((f) => f.id === hills) as { race?: string }).race = "dwarf";
    expect(e.trade.uses(me, "runestone")).toBe(false);
    expect(e.trade.itemValue(hills, me, goods("runestone", 10), true)).toBeGreaterThan(human * 2);
  });
});

describe("deals", () => {
  it("balancing with gold finds terms they accept, and the goods change hands", () => {
    const e = game();
    const offer = e.trade.balance(me, hills, { give: [], take: [goods("stone", 100)] })!;
    const gold = offer.give[0];
    expect(gold).toMatchObject({ kind: "resource", id: "gold" });
    const paid = (gold as { amount: number }).amount;
    expect(trade(e, { kind: "offer", target: hills, offer: { ...offer, give: [goods("gold", paid - 1)] } }).ok).toBe(false);
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(true);
    expect(res(e).stone).toBe(600);
    expect(res(e).gold).toBe(1000 - paid);
    expect(res(e, hills).gold).toBe(1000 + paid);
    const sale = e.trade.balance(me, hills, { give: [goods("goods", 50)], take: [] })!;
    expect(trade(e, { kind: "offer", target: hills, offer: sale }).ok).toBe(true);
    expect(res(e).gold).toBeGreaterThan(1000 - paid);
  });

  it("buying from a faction and selling back is never a profit", () => {
    const e = game();
    for (let i = 0; i < 5; i++) {
      const buy = e.trade.balance(me, hills, { give: [], take: [goods("ore", 60)] })!;
      expect(trade(e, { kind: "offer", target: hills, offer: buy }).ok).toBe(true);
    }
    for (let i = 0; i < 5; i++) {
      const sell = e.trade.balance(me, hills, { give: [goods("ore", 60)], take: [] })!;
      expect(trade(e, { kind: "offer", target: hills, offer: sell }).ok).toBe(true);
    }
    expect(res(e).ore).toBe(500);
    expect(res(e).gold).toBeLessThanOrEqual(1000);
  });

  it("the Defias deal too, on much worse terms", () => {
    const e = game();
    expect(e.trade.margin(defias, me)).toBeGreaterThan(e.trade.margin(hills, me) + 0.3);
    const offer = e.trade.balance(me, defias, { give: [], take: [goods("wood", 50)] })!;
    expect(trade(e, { kind: "offer", target: defias, offer }).ok).toBe(true);
  });

  it("deals raise opinion and soften the next terms, then fade", () => {
    const e = game();
    const opinion = e.diplomacy.opinion(hills, me), margin = e.trade.margin(hills, me);
    trade(e, { kind: "offer", target: hills, offer: e.trade.balance(me, hills, { give: [], take: [goods("stone", 300)] })! });
    const ties = e.trade.ties(me, hills);
    expect(ties).toBeGreaterThan(10);
    expect(e.diplomacy.opinion(hills, me)).toBeGreaterThan(opinion);
    expect(e.trade.margin(hills, me)).toBeLessThan(margin);
    months(e, 5);
    expect(e.trade.ties(me, hills)).toBeCloseTo(ties - 5, 6);
  });

  it("no contact, embargo, empty or impossible offers: no deal", () => {
    const e = game();
    const offer: TradeOffer = { give: [goods("gold", 500)], take: [goods("stone", 10)] };
    const bad: TradeOffer[] = [
      { give: [goods("gold", 5000)], take: [goods("stone", 10)] },
      { give: [goods("gold", 500)], take: [goods("stone", 5000)] },
      { give: [], take: [goods("stone", 10)] },
      { give: [goods("stone", 50)], take: [goods("stone", 10)] },
      { give: [goods("gold", 500), goods("gold", 600)], take: [goods("stone", 10)] },
      { give: [goods("gold", 500)], take: [goods("stone", -10)] },
      { give: [goods("gold", 500)], take: [monthly("stone", 10)], months: 7 },
      { give: [goods("gold", 500)], take: [{ kind: "artifact", id: "x" } as never] },
    ];
    for (const o of bad) expect(trade(e, { kind: "offer", target: hills, offer: o }).ok, JSON.stringify(o)).toBe(false);
    e.diplomacy.rel(hills, me).embargo = true;
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(false);
    e.diplomacy.rel(hills, me).embargo = false;
    e.state.factions[me].surveyed = [];
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(false);
    expect(res(e).gold).toBe(1000);
  });

  it("enemies still trade on the spot, but not arms, towns or contracts", () => {
    const e = game();
    const before = e.trade.margin(hills, me);
    e.diplomacy.startWar(me, hills);
    expect(e.trade.margin(hills, me)).toBeGreaterThan(before + 0.5);
    expect(e.trade.balance(me, hills, { give: [], take: [goods("wood", 10)] })).toBeDefined();
    expect(e.trade.balance(me, hills, { give: [], take: [goods("alloys", 10)] })).toBeUndefined();
    expect(e.trade.canSellCity(me, hills, town(e, me)).ok).toBe(false);
    expect(e.trade.canOffer(me, hills, { give: [goods("gold", 10)], take: [monthly("wood", 1)], months: 12 }).ok).toBe(false);
  });

  it("towns can be sold, the capital cannot; a sale leaves no grudge", () => {
    const e = game();
    const mine = town(e, me), theirs = town(e, hills);
    expect(e.trade.canSellCity(me, hills, e.capitalCity(me)!).ok).toBe(false);
    expect(e.trade.canSellCity(hills, me, e.capitalCity(hills)!).ok).toBe(false);
    expect(e.trade.canSellCity(me, defias, mine).ok).toBe(false);
    const sale = e.trade.balance(me, hills, { give: [{ kind: "city", city: mine }], take: [] })!;
    expect(trade(e, { kind: "offer", target: hills, offer: sale }).ok).toBe(true);
    expect(e.ownerOf(mine)).toBe(hills);
    expect(res(e).gold).toBeGreaterThan(1000);
    res(e).gold = 5000;
    const buy = e.trade.balance(me, hills, { give: [], take: [{ kind: "city", city: theirs }] })!;
    expect(trade(e, { kind: "offer", target: hills, offer: buy }).ok).toBe(true);
    expect(e.ownerOf(theirs)).toBe(me);
    expect(e.diplomacy.claimsOn(hills, me)).toEqual([]);
  });

  it("an offer to the player waits for the answer", () => {
    const e = game();
    e.state.factions[hills].surveyed.push(...e.owned(me));
    expect(trade(e, { kind: "offer", target: me, offer: { give: [goods("stone", 20)], take: [goods("gold", 20)] } }, hills).ok).toBe(true);
    expect(res(e).gold).toBe(1000);
    const p = e.state.diplomacy!.proposals.find((x) => x.kind === "trade")!;
    e.apply({ type: "diplomacy", faction: me, act: { kind: "answer", proposal: p.id, accept: true } });
    expect(res(e).gold).toBe(980);
    expect(res(e).stone).toBe(520);
  });
});

describe("gear and dungeon entries", () => {
  /** A stand-in for the dungeon expeditions, which keep the gear and the right to enter. */
  function delves(e: Engine) {
    const gear: Record<string, Record<string, number>> = { [me]: {}, [hills]: { helm: 2 } };
    const loans: { from: string; to: string; dungeon: string; entries: number }[] = [];
    const system: DelvesForTrade = {
      spareItems: (f) => gear[f] ?? {},
      itemValue: () => 40,
      moveItem: (a, b, i, n) => { gear[a][i] -= n; gear[b][i] = (gear[b][i] ?? 0) + n; return true; },
      lendable: (f) => (f === me ? ["deep"] : []),
      canLend: () => (loans.length ? { ok: false, reason: "sprzedane" } : { ok: true }),
      lend: (from, to, dungeon, entries) => { loans.push({ from, to, dungeon, entries }); return true; },
      accessValue: (_d, n) => 50 * n,
      loanAt: () => loans[0],
    };
    (e as unknown as { delves: DelvesForTrade }).delves = system;
    return { gear, loans };
  }

  it("entries are sold once, for more gold the more of them, and block the sale of the town", () => {
    const e = game();
    const { loans } = delves(e);
    const mine = town(e, me);
    const price = (n: number) => (e.trade.balance(me, hills, { give: [{ kind: "dungeon", dungeon: "deep", entries: n }], take: [] })!.take[0] as { amount: number }).amount;
    expect(price(3)).toBeGreaterThan(price(1) * 2);
    const offer = e.trade.balance(me, hills, { give: [{ kind: "dungeon", dungeon: "deep", entries: 3 }], take: [] })!;
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(true);
    expect(loans).toEqual([{ from: me, to: hills, dungeon: "deep", entries: 3 }]);
    expect(res(e).gold).toBeGreaterThan(1000);
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(false);
    expect(e.trade.canSellCity(me, hills, mine).ok).toBe(false);
  });

  it("refuses bad entries, buyers without scouts, enemies and dungeons of others", () => {
    const e = game();
    delves(e);
    for (const n of [0, 6, 1.5]) expect(e.trade.canSellEntries(me, hills, "deep", n).ok).toBe(false);
    expect(e.trade.canSellEntries(me, defias, "deep").ok).toBe(false);
    expect(e.trade.canSellEntries(hills, me, "deep").ok).toBe(false);
    e.diplomacy.startWar(me, hills);
    expect(e.trade.canSellEntries(me, hills, "deep").ok).toBe(false);
  });

  it("spare gear changes hands, never more than there is; without dungeons nothing to trade", () => {
    const e = game();
    const buy = (count: number): TradeOffer => ({ give: [goods("gold", 400)], take: [{ kind: "gear", item: "helm", count }] });
    expect(trade(e, { kind: "offer", target: hills, offer: buy(1) }).ok).toBe(false);
    const { gear } = delves(e);
    expect(trade(e, { kind: "offer", target: hills, offer: buy(3) }).ok).toBe(false);
    expect(trade(e, { kind: "offer", target: hills, offer: buy(2) }).ok).toBe(true);
    expect(gear[me].helm).toBe(2);
  });
});

describe("contracts", () => {
  const sign = (e: Engine, amount = 5, months = 12) => {
    const offer = e.trade.balance(me, hills, { give: [], take: [monthly("stone", amount)], months })!;
    expect(trade(e, { kind: "offer", target: hills, offer }).ok).toBe(true);
  };

  it("deliver every month, show in the balance and run out", () => {
    const e = game(), plain = game();
    sign(e);
    expect(e.monthlyBalance(me).lines.find((l) => l.label.startsWith("Kontrakt"))?.bag.stone).toBe(5);
    expect(e.monthlyBalance(hills).lines.find((l) => l.label.startsWith("Kontrakt"))?.bag.stone).toBe(-5);
    months(e, 13);
    months(plain, 13);
    expect(e.trade.contracts(me)).toEqual([]);
    expect(res(e).stone - res(plain).stone).toBeCloseTo(60, 6);
    expect(res(plain, hills).stone - res(e, hills).stone).toBeCloseTo(60, 6);
  });

  it("nothing appears from thin air when the stores are empty; three misses end it", () => {
    const e = game();
    sign(e, 40);
    res(e, hills).stone = 0;
    const plain = game();
    months(e, 1);
    months(plain, 1);
    expect(res(e).stone).toBeCloseTo(res(plain).stone, 6);
    for (let i = 0; i < 2; i++) { res(e, hills).stone = 0; months(e, 1); }
    expect(e.trade.contracts(me)).toEqual([]);
    expect(e.diplomacy.opinionLines(me, hills).some((l) => l.label.includes("Zerwali kontrakt"))).toBe(true);
  });

  it("war ends them; breaking one costs opinion and ties", () => {
    const e = game();
    sign(e);
    const c = e.trade.contracts(me)[0], ties = e.trade.ties(me, hills);
    expect(trade(e, { kind: "cancel", contract: c.id }).ok).toBe(true);
    expect(e.trade.ties(me, hills)).toBeCloseTo(ties / 2, 6);
    expect(e.diplomacy.opinionLines(hills, me).some((l) => l.label.includes("Zerwali kontrakt"))).toBe(true);
    sign(e);
    e.diplomacy.startWar(me, hills);
    months(e, 1);
    expect(e.trade.contracts(me)).toEqual([]);
  });

  it("a save resumes the market exactly", () => {
    const e = game("expander");
    sign(e);
    trade(e, { kind: "order", order: { resource: "wood", side: "sell", amount: 10 } });
    months(e, 2);
    const other = new Engine(e.data, fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e.data).state!);
    months(e, 3);
    months(other, 3);
    expect(stateHash(other.state)).toBe(stateHash(e.state));
  });
});

describe("relics", () => {
  const relic = { id: "test_idol", name: "Idol", text: "", rarity: "rare" as const, income: { gold: 3 }, value: 100, unique: true };
  it("change hands with their income; nobody sells what it does not hold", () => {
    const e = game();
    e.content.items = [relic];
    const buy: TradeOffer = { give: [goods("gold", 400)], take: [{ kind: "relic", relic: relic.id }] };
    expect(trade(e, { kind: "offer", target: hills, offer: buy }).ok).toBe(false);
    e.state.factions[hills].items = [{ id: relic.id, date: { ...e.state.date }, from: "Morze" }];
    const before = e.monthlyBalance(me).total.gold;
    expect(e.trade.evaluate(me, hills, { ...buy, give: [goods("gold", 100)] }).accept).toBe(false);
    expect(trade(e, { kind: "offer", target: hills, offer: buy }).ok).toBe(true);
    expect(e.state.factions[hills].items).toEqual([]);
    expect(e.trade.relics(me)).toEqual([relic.id]);
    expect(e.monthlyBalance(me).total.gold).toBeCloseTo(before + 3);
    expect(e.trade.itemValue(hills, me, { kind: "relic", relic: relic.id }, true)).toBe(80);
  });
});

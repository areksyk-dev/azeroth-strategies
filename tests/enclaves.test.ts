import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { DEFAULT_ENCLAVES } from "../src/core/sim/enclaves";
import { fromSave, stateHash, toSave } from "../src/core/sim/save";
import { migrateWorld } from "../src/core/data/migrate";
import { validateScenario } from "../src/core/data/validate";
import { ensureCities } from "../src/core/geo/cities";
import type { ContentDef, GameData, ScenarioDef } from "../src/core/data/types";
import type { DiplomacyDef, OneSidedAction, TreatyKind } from "../src/core/data/diplomacy";
import type { NavalDef } from "../src/core/data/naval";
import type { WildsDef } from "../src/core/data/wilds";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../public/data/${p}`, import.meta.url), "utf8"));
let base: GameData;
beforeAll(() => {
  const content = load<ContentDef>("content/base.json");
  content.wilds = load<WildsDef>("content/wilds.json");
  content.diplomacy = load<DiplomacyDef>("content/diplomacy.json");
  content.naval = load<NavalDef>("content/naval.json");
  base = { world: ensureCities(migrateWorld(load<unknown>("worlds/continent-1.json"))), content, scenario: load<ScenarioDef>("scenarios/continent-1.json") };
});
const me = "f_crown", hills = "f_hills", cartel = "f_steamwheedle", bay = "s_booty_bay";
const def = DEFAULT_ENCLAVES.enclaves.steamwheedle;

function game(host: string | null = null) {
  const data = structuredClone(base);
  for (const f of data.scenario.factions) f.ai = "none";
  const e = Engine.newGame(data);
  for (const camp of Object.values(e.state.wilds!.camps)) camp.nextRaid = 9999;
  Object.assign(e.state.factions[me].resources, { gold: 3000, food: 5000, wood: 1000, stone: 1000, influence: 500 });
  if (host) take(e, host);
  return e;
}
function take(e: Engine, owner: string | null) {
  Object.assign(e.state.cities[bay], { owner, level: 1, pop: 10 });
  e.step();
}
const months = (e: Engine, n: number) => e.run(n * e.content.rules.calendar.daysPerMonth);
const hire = (e: Engine, band = "tidecoin", faction = me) => e.apply({ type: "enclave", faction, act: { kind: "hire", enclave: cartel, band } });

describe("neutral enclave", () => {
  it("lives in Booty Bay without owning any land, in valid data", () => {
    const e = game();
    expect(validateScenario(base.scenario, base.world, base.content).filter((i) => i.severity === "error")).toEqual([]);
    expect(e.owned(cartel)).toEqual([]);
    expect(e.unitsOf(cartel)).toEqual([]);
    expect(e.enclaves.at(bay)).toBe(cartel);
    expect(e.ownerOf(bay)).toBeFalsy();
    for (const b of def.bands) for (const c of b.companies) expect(e.companyById.has(c.company)).toBe(true);
    expect(e.recruitableCompanies().some((c) => DEFAULT_ENCLAVES.companies.some((x) => x.id === c.id))).toBe(false);
  });

  it("stays, alive and neutral, whoever takes the town", () => {
    const e = game(hills);
    expect(e.enclaves.host(cartel)).toBe(hills);
    take(e, me);
    expect(e.enclaves.host(cartel)).toBe(me);
    months(e, 3);
    expect(e.diplomacy.alive(cartel)).toBe(true);
    expect(e.diplomacy.atWar(me, cartel) || e.diplomacy.hostile(me, cartel)).toBe(false);
    expect(e.state.factions[me].notices?.some((n) => n.title.includes("Steamwheedle"))).toBe(true);
  });

  it("cannot be fought, made a vassal, allied, claimed or sold a town", () => {
    const e = game(me), d = e.diplomacy;
    expect(d.contact(me, cartel)).toBe(true);
    expect(d.canDeclareWar(me, cartel, "none", "humiliation").ok).toBe(false);
    for (const k of Object.keys(d.def.treaties) as TreatyKind[]) if (!def.treaties.includes(k)) expect(d.canPropose(me, cartel, k).ok, k).toBe(false);
    expect(d.canPropose(me, cartel, "embassy").ok).toBe(true);
    for (const a of ["rival", "demandTribute", "ultimatum", "denounce"] as OneSidedAction[]) expect(d.canAct(me, cartel, a).ok, a).toBe(false);
    expect(d.canAct(me, cartel, "gift", 50).ok).toBe(true);
    expect(e.trade.canSellCity(me, cartel, bay).ok).toBe(false);
  });

  it("trades with everyone who has seen its town or holds a sea port", () => {
    const e = game();
    expect(e.trade.canTrade(hills, cartel).ok).toBe(false);
    e.state.factions[hills].surveyed.push(bay);
    expect(e.trade.canTrade(hills, cartel).ok).toBe(true);
    const offer = e.trade.balance(hills, cartel, { give: [], take: [{ kind: "resource", id: "goods", amount: 20 }], months: 12 })!;
    e.state.factions[hills].resources.gold = 1000;
    expect(e.apply({ type: "trade", faction: hills, act: { kind: "offer", target: cartel, offer } }).ok).toBe(true);
    const left = e.state.factions[cartel].resources.goods;
    months(e, 6);
    expect(e.state.factions[cartel].resources.goods).toBeGreaterThan(left);
  });
});

describe("the host of the town", () => {
  it("builds transports cheaper and faster, and pays a lower market fee; others do not", () => {
    const e = game(), ship = e.naval.ship("transport")!;
    expect(e.naval.shipCost(me, "transport")).toEqual(ship.cost);
    const fee = e.trade.fee(me), days = e.naval.shipDays(bay, "transport");
    take(e, me);
    expect(e.naval.shipCost(me, "transport").gold).toBe(Math.ceil(ship.cost.gold! * 0.6));
    for (const kind of ["galleon", "ark"]) expect(e.naval.shipCost(me, kind).gold).toBe(Math.ceil(e.naval.ship(kind)!.cost.gold! * 0.6));
    expect(e.naval.shipCost(me, "warship")).toEqual(e.naval.ship("warship")!.cost);
    expect(e.naval.shipDays(bay, "transport")).toBeLessThan(days);
    expect(e.trade.fee(me)).toBeLessThan(fee);
    expect(e.naval.shipCost(hills, "transport")).toEqual(ship.cost);
    e.naval.state.ports[bay] = { yard: 1, ships: {}, orders: [], offers: [], nextOffer: 99 };
    const gold = e.state.factions[me].resources.gold;
    expect(e.apply({ type: "buildShip", faction: me, city: bay, ship: "transport" }).ok).toBe(true);
    expect(e.state.factions[me].resources.gold).toBe(gold - 24);
  });

  it("loses the services when the enclave thinks badly of it", () => {
    const e = game(me);
    for (const id of ["insulted", "betrayed", "denounced"]) e.diplomacy.addMod(cartel, me, id, -60);
    expect(e.enclaves.serves(cartel, me).ok).toBe(false);
    expect(e.naval.shipCost(me, "transport")).toEqual(e.naval.ship("transport")!.cost);
    expect(hire(e).ok).toBe(false);
  });
});

describe("mercenaries", () => {
  it("only the host hires them; they are ready at once, outside the military limit, for a wage", () => {
    const e = game();
    expect(hire(e).ok).toBe(false);
    take(e, me);
    const gold = e.state.factions[me].resources.gold, used = e.militaryCapacity(me).used;
    expect(hire(e).ok).toBe(true);
    expect(e.state.factions[me].resources.gold).toBe(gold - 90);
    const army = e.enclaves.hired(cartel, "tidecoin")!;
    expect(army).toMatchObject({ faction: me, at: bay, kind: "army" });
    expect(e.armyPower(army)).toBeGreaterThan(0);
    expect(e.militaryCapacity(me).used).toBe(used);
    expect(e.monthlyBalance(me).lines.find((l) => l.label === "Żołd najemników")?.bag).toEqual({ gold: -8 });
    expect(hire(e).ok).toBe(false);
    expect(hire(e, "gilded_anchor").ok).toBe(false); // needs a better opinion
  });

  it("serve in their own roster", () => {
    const e = game(me);
    hire(e);
    const army = e.enclaves.hired(cartel, "tidecoin")!;
    expect(e.canTransferCompanies(me, army.id, null, [0]).ok).toBe(false);
    expect(e.companyUpgrade(me, army.id, 0)).toBeUndefined();
    expect(e.refitCompanyCheck(me, army.id, 0, null).ok).toBe(false);
  });

  it("leave when the contract ends, can be prolonged in its last year, and need a rest", () => {
    const e = game(me);
    hire(e);
    const army = e.enclaves.hired(cartel, "tidecoin")!;
    expect(e.enclaves.canRenew(me, army.id).ok).toBe(false);
    months(e, 13);
    expect(e.apply({ type: "enclave", faction: me, act: { kind: "renew", unit: army.id } }).ok).toBe(true);
    expect(army.contract!.monthsLeft).toBe(35);
    e.state.factions[me].resources.gold = 99999;
    months(e, 35);
    expect(e.enclaves.hired(cartel, "tidecoin")).toBeUndefined();
    expect(hire(e).ok).toBe(false);
    months(e, def.rest);
    expect(hire(e).ok).toBe(true);
  });

  it("leave when they are not paid, and stay to the end when the town is lost", () => {
    const e = game(me);
    hire(e);
    take(e, hills);
    months(e, 2);
    const army = e.enclaves.hired(cartel, "tidecoin")!;
    expect(army.faction).toBe(me);
    expect(e.enclaves.canRenew(me, army.id).ok).toBe(false);
    e.state.factions[me].resources.gold = -500;
    months(e, 1);
    expect(e.enclaves.hired(cartel, "tidecoin")).toBeUndefined();
  });
});

describe("saves", () => {
  it("keep contracts and stay deterministic", () => {
    const e = game(me);
    hire(e);
    const copy = new Engine(e.data, fromSave(JSON.parse(JSON.stringify(toSave(e.state))), e.data).state!);
    months(e, 5); months(copy, 5);
    expect(stateHash(copy.state)).toBe(stateHash(e.state));
  });

  it("from before the enclaves get them", () => {
    const e = game();
    const save = JSON.parse(JSON.stringify(toSave(e.state)));
    delete save.state.factions[cartel];
    save.state.factionOrder = save.state.factionOrder.filter((f: string) => f !== cartel);
    const { state, error } = fromSave(save, e.data);
    expect(error).toBeUndefined();
    const loaded = new Engine(e.data, state!);
    expect(loaded.enclaves.all()).toEqual([cartel]);
    months(loaded, 2);
  });
});

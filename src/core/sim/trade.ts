import DEFAULT_MARKET from "../../../public/data/content/market.json";
import type { GoodDef, MarketDef } from "../data/market";
import type { Id, ResourceBag } from "../data/types";
import type { Evaluation, Line } from "./diplomacy";
import type { CommandResult, Engine } from "./engine";
import { itemDef } from "./items";
import { addBag } from "./state";

/**
 * Trade (docs/systems/TRADE.md):
 *  - the market: one price per good for the whole world. Selling pushes it down, buying up, and it
 *    slowly returns to the usual price. The trader takes a cut both ways.
 *  - deals: any two factions that know each other may swap goods, gold and towns, at once or month
 *    by month. The other side weighs the values; the worse it thinks of us, the more it asks.
 *  - ties: every honest deal binds the two, which raises opinion and softens the next terms.
 */

/** One thing on the table. New kinds join here, in checkItems, itemValue and hand. */
export type TradeItem =
  | { kind: "resource"; id: Id; amount: number }
  | { kind: "monthly"; id: Id; amount: number }
  | { kind: "city"; city: Id }
  | { kind: "gear"; item: Id; count: number }
  /** A relic from the treasury, one of its kind in a deal. */
  | { kind: "relic"; relic: Id }
  | { kind: "dungeon"; dungeon: Id; entries: number };

/**
 * What trade needs from the dungeon expeditions (Engine.delves). They own gear and the right to
 * enter: selling entries locks the seller out until they are used up or run out of time.
 * Without that system in the game neither can be put on the table.
 */
export interface DelvesForTrade {
  /** Gear no scout wears: count per item id. */
  spareItems(faction: Id): Record<Id, number>;
  itemName?(item: Id): string;
  itemValue(item: Id): number;
  moveItem(from: Id, to: Id, item: Id, count: number): boolean;
  /** Dungeons whose entries the faction could sell. */
  lendable(faction: Id): Id[];
  canLend(from: Id, to: Id, dungeon: Id): CommandResult;
  lend(from: Id, to: Id, dungeon: Id, entries: number): boolean;
  accessValue(dungeon: Id, entries: number): number;
  /** Entries to a dungeon at this town are sold and not used up yet. */
  loanAt?(city: Id): unknown;
}

/** Seen from the side that makes the offer. */
export interface TradeOffer {
  give: TradeItem[];
  take: TradeItem[];
  /** Length of the monthly deliveries, when there are any. */
  months?: number;
}

export interface TradeContract {
  id: number;
  a: Id;
  b: Id;
  /** Delivered every month by a to b, and by b to a. */
  give: ResourceBag;
  take: ResourceBag;
  monthsLeft: number;
  /** Deliveries missed in a row. */
  missed: number;
}

export interface StandingOrder {
  resource: Id;
  side: "buy" | "sell";
  amount: number;
  /** Trades only while the price is at least (sell) or at most (buy) this multiple of the usual one. */
  limit?: number;
}

export interface TradeState {
  /** Natural logarithm of price / usual price, per good. Missing: 0. */
  index: Record<Id, number>;
  /** Price at the end of past months, as a multiple of the usual one. */
  history: Record<Id, number[]>;
  /** Net units put on the market (sold minus bought) by faction, this month and the last. */
  flow: Record<Id, Record<Id, number>>;
  lastFlow: Record<Id, Record<Id, number>>;
  /** Trade ties by pair ("a|b", sorted). */
  ties: Record<string, number>;
  contracts: TradeContract[];
  orders: Record<Id, StandingOrder[]>;
}

export type TradeAct =
  | { kind: "market"; side: "buy" | "sell"; resource: Id; amount: number }
  /** Amount 0 removes the order. */
  | { kind: "order"; order: StandingOrder }
  | { kind: "offer"; target: Id; offer: TradeOffer }
  | { kind: "cancel"; contract: number };

const BIG = 1000;
/** What a deal is valued at moves less than the market, so a price pushed for a moment fools no one. */
const CALM = 0.3;
const coins = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");
const pair = (a: Id, b: Id) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export class TradeSystem {
  readonly def = DEFAULT_MARKET as unknown as MarketDef;
  /** Contracts being delivered in the month now closing. */
  private delivering?: Set<number>;

  constructor(readonly engine: Engine) {}

  private get state(): TradeState {
    return (this.engine.state.trade ??= { index: {}, history: {}, flow: {}, lastFlow: {}, ties: {}, contracts: [], orders: {} });
  }

  get delves(): DelvesForTrade | undefined {
    return (this.engine as unknown as { delves?: DelvesForTrade }).delves;
  }

  // ------------------------------------------------------------------- goods and prices

  good(id: Id): GoodDef {
    return this.def.goods[id] ?? this.def.defaultGood;
  }

  /** Goods the market deals in, in the order of the content file. */
  tradable() {
    return this.engine.content.resources.filter((r) => this.isTradable(r.id));
  }

  isTradable(id: Id) {
    return id !== "gold" && !this.def.untradable.includes(id) && this.engine.content.resources.some((r) => r.id === id);
  }

  /** Has this faction any use for the good beyond selling it on? */
  uses(f: Id, id: Id) {
    const users = this.good(id).usedBy;
    const race = (this.engine.scenario.factions.find((x) => x.id === f) as { race?: Id } | undefined)?.race ?? "human";
    return !users || users.includes(race);
  }

  /** Current price as a multiple of the usual one. */
  level(id: Id) {
    return Math.exp(this.engine.state.trade?.index[id] ?? 0);
  }

  price(id: Id) {
    return this.good(id).price * this.level(id);
  }

  history(id: Id): number[] {
    return this.engine.state.trade?.history[id] ?? [];
  }

  /** Size of the sea port in a town (0: none). Ports are listed in content/naval.json, when it is there. */
  port(city: Id): number {
    const naval = (this.engine.content as { naval?: { harbors?: Record<Id, { size: number }> } }).naval;
    return naval?.harbors?.[city]?.size ?? 0;
  }

  feeLines(f: Id): Line[] {
    const r = this.def.rules, e = this.engine, d = e.diplomacy;
    const lines: Line[] = [{ label: "Prowizja kantoru", value: r.fee * 100 }];
    const push = (label: string, share: number) => { if (share) lines.push({ label, value: -share * 100 }); };
    const markets = e.owned(f).filter((c) => e.state.cities[c].buildings.includes("market") && !e.state.cities[c].suspendedBuildings?.includes("market")).length;
    push(`Place targowe (${markets})`, Math.min(r.feeMarketMax, markets * r.feePerMarket));
    const ports = e.owned(f).reduce((s, c) => s + this.port(c), 0);
    push("Porty", Math.min(r.feePortMax, ports * r.feePerPort));
    const agreements = d.pactsOf(f).filter((p) => p.kind === "tradeAgreement").length;
    push(`Umowy handlowe (${agreements})`, Math.min(r.feeAgreementMax, agreements * r.feePerAgreement));
    if (d.traits(f).includes("mercantile")) push("Cecha: Kupcy", r.feeMerchants);
    for (const cut of e.enclaves.marketCuts(f)) push(cut.label, cut.share);
    return lines;
  }

  fee(f: Id) {
    return Math.max(this.def.rules.feeMin, this.feeLines(f).reduce((s, l) => s + l.value, 0) / 100);
  }

  /**
   * Gold for a purchase or sale, the trader's cut included. The price moves with every unit, so ten
   * small orders cost as much as one large one and selling back at once always loses the cut.
   */
  quote(f: Id, side: "buy" | "sell", id: Id, amount: number): { gold: number; index: number } {
    const { price, depth } = this.good(id);
    const from = this.engine.state.trade?.index[id] ?? 0;
    const edge = Math.log(side === "buy" ? this.def.rules.maxPrice : this.def.rules.minPrice);
    // Units until the price limit; whatever is left trades at the limit.
    const moving = Math.min(amount, Math.max(0, Math.abs(edge - from) * depth));
    const index = side === "buy" ? from + moving / depth : from - moving / depth;
    const value = price * (depth * Math.abs(Math.exp(index) - Math.exp(from)) + (amount - moving) * Math.exp(edge));
    const gold = side === "buy" ? Math.ceil(value * (1 + this.fee(f)) * 100) / 100 : Math.floor(value * (1 - this.fee(f)) * 100) / 100;
    return { gold, index };
  }

  canMarket(f: Id, side: "buy" | "sell", id: Id, amount: number): CommandResult {
    const res = this.engine.state.factions[f]?.resources;
    if (!res) return { ok: false, reason: "Nieznana frakcja." };
    if (side !== "buy" && side !== "sell") return { ok: false, reason: "Nieznane zlecenie." };
    if (!this.isTradable(id)) return { ok: false, reason: "Rynek nie prowadzi tego towaru." };
    if (!Number.isInteger(amount) || amount <= 0) return { ok: false, reason: "Podaj ilość towaru." };
    if (side === "sell" && (res[id] ?? 0) < amount) return { ok: false, reason: "Nie mamy tyle towaru." };
    if (side === "buy" && (res.gold ?? 0) < this.quote(f, side, id, amount).gold) return { ok: false, reason: "Brak złota." };
    return { ok: true };
  }

  private market(f: Id, side: "buy" | "sell", id: Id, amount: number): CommandResult {
    const check = this.canMarket(f, side, id, amount);
    if (!check.ok) return check;
    const { gold, index } = this.quote(f, side, id, amount);
    const sign = side === "buy" ? 1 : -1;
    addBag(this.engine.state.factions[f].resources, { [id]: amount, gold: -gold }, sign);
    this.state.index[id] = index;
    const flow = (this.state.flow[id] ??= {});
    flow[f] = (flow[f] ?? 0) - sign * amount;
    return { ok: true, reason: side === "buy" ? `Kupiono za ${coins(gold)} złota.` : `Sprzedano za ${coins(gold)} złota.` };
  }

  orders(f: Id): StandingOrder[] {
    return this.engine.state.trade?.orders[f] ?? [];
  }

  // ------------------------------------------------------------------- ties

  /** How well the two know each other from past deals (0–100). */
  ties(a: Id, b: Id) {
    return this.engine.state.trade?.ties[pair(a, b)] ?? 0;
  }

  tiesOpinion(a: Id, b: Id) {
    return this.ties(a, b) * this.def.rules.tiesOpinion;
  }

  private bind(a: Id, b: Id, gold: number) {
    const r = this.def.rules;
    this.state.ties[pair(a, b)] = Math.min(100, this.ties(a, b) + Math.min(r.tiesMaxPerDeal, gold * r.tiesPerGold));
  }

  // ------------------------------------------------------------------- what things are worth to a faction

  /**
   * How much a faction wants one more unit at this stock (1 = the market price): a lot when it has none,
   * little when the stores are full. It never pays more than the market asks nor gives for less than it pays.
   */
  private want(f: Id, id: Id, stock: number, gets: boolean) {
    const want = this.uses(f, id) ? 0.4 + Math.exp(-Math.max(0, stock) / 200) : 0.5;
    const fee = this.def.rules.fee;
    return gets ? Math.min(want, 1 + fee) : Math.max(want, 1 - fee);
  }

  private unitValue(f: Id, id: Id, change: number) {
    if (id === "gold") return 1;
    const index = this.engine.state.trade?.index[id] ?? 0;
    const calm = change > 0 ? Math.min(index, CALM) : Math.max(index, -CALM);
    return this.good(id).price * Math.exp(calm) * this.want(f, id, (this.engine.state.factions[f].resources[id] ?? 0) + change, change > 0);
  }

  /** What a town is worth in gold: what was put into it, its people and what its land yields. */
  cityWorth(city: Id) {
    const e = this.engine, r = this.def.rules, rules = e.content.rules;
    const cs = e.state.cities[city];
    const inGold = (bag: ResourceBag) => Object.entries(bag).reduce((s, [id, v]) => s + (v ?? 0) * (id === "gold" ? 1 : id === "influence" ? r.cityInfluencePrice : this.good(id).price), 0);
    let worth = inGold(rules.outpost.cost) + cs.pop + this.port(city) * r.cityPort;
    for (const l of rules.outpostLevels) if (l.level <= cs.level) worth += inGold(l.upgradeCost);
    for (const id of cs.buildings) {
      const b = e.content.buildings.find((x) => x.id === id);
      if (b) worth += inGold(b.cost) * (b.district ? e.districtSectors(city, id) : 1) * e.buildingProfile(city, id).cost;
    }
    for (const d of e.deposits(city)) worth += inGold({ [d.resource]: d.amount }) * r.cityYieldMonths;
    return Math.round(worth);
  }

  /** Value of an item in gold to `f`, which gets it from or gives it to `other`. */
  itemValue(f: Id, other: Id, item: TradeItem, gets: boolean, months = 0): number {
    const r = this.def.rules, e = this.engine;
    if (item.kind === "relic") return this.relicWorth(item.relic) * (gets ? r.findsBuyer : r.findsSeller);
    if (item.kind === "gear") return (this.delves?.itemValue(item.item) ?? 0) * item.count * (gets ? r.findsBuyer : r.findsSeller);
    if (item.kind === "dungeon") return (this.delves?.accessValue(item.dungeon, item.entries) ?? 0) * (gets ? r.findsBuyer : r.findsSeller);
    if (item.kind === "city") {
      const linked = e.graph.neighbours(item.city).some((n) => e.ownerOf(n.to) === f);
      return this.cityWorth(item.city) * (!gets ? r.citySeller : linked ? r.cityBuyer : r.cityBuyerFar);
    }
    if (item.kind === "resource") return item.amount * this.unitValue(f, item.id, gets ? item.amount : -item.amount);
    const total = item.amount * months;
    const value = total * this.unitValue(f, item.id, item.amount * Math.min(months, 6) * (gets ? 1 : -1));
    // Promises are worth less than goods in hand, and still less from someone it does not trust.
    return gets ? value * r.contractDiscount * (0.6 + 0.4 * Math.min(1, e.diplomacy.trust(f, other) / 40)) : value;
  }

  /** Relics a faction holds, by id. */
  relics(f: Id): Id[] {
    return [...new Set((this.engine.state.factions[f]?.items ?? []).map((i) => i.id))];
  }

  relicName(relic: Id) {
    return itemDef(this.engine.content, relic)?.name ?? relic;
  }

  /** Its set price, or three years of what it brings. */
  relicWorth(relic: Id) {
    const def = itemDef(this.engine.content, relic);
    return def?.value ?? 36 * Object.entries(def?.income ?? {}).reduce((s, [id, n]) => s + (n ?? 0) * (id === "gold" ? 1 : this.good(id).price), 0);
  }

  gearName(item: Id) {
    const items = (this.engine.content as { delves?: { items?: { id: Id; name: string }[] } }).delves?.items;
    return this.delves?.itemName?.(item) ?? (Array.isArray(items) ? items.find((i) => i.id === item)?.name : undefined) ?? item;
  }

  dungeonName(dungeon: Id) {
    return this.engine.wilds.dungeons.find((d) => d.id === dungeon)?.name ?? dungeon;
  }

  itemName(item: TradeItem, months = 0) {
    if (item.kind === "city") return `Miasto ${this.engine.cityById.get(item.city)?.name ?? item.city}`;
    if (item.kind === "relic") return `Relikt: ${this.relicName(item.relic)}`;
    if (item.kind === "gear") return `${this.gearName(item.item)}: ${item.count}`;
    if (item.kind === "dungeon") return `Wejścia do lochu ${this.dungeonName(item.dungeon)}: ${item.entries}`;
    const name = this.engine.content.resources.find((r) => r.id === item.id)?.name ?? item.id;
    return item.kind === "monthly" ? `${name}: ${item.amount}/mies. przez ${months} mies.` : `${name}: ${item.amount}`;
  }

  // ------------------------------------------------------------------- terms and acceptance

  /** What `to` asks from `from` above the value of its goods, in percent, reason by reason. */
  marginLines(to: Id, from: Id): Line[] {
    const m = this.def.rules.margin, d = this.engine.diplomacy;
    const lines: Line[] = [{ label: "Zwykły zysk", value: m.base }];
    const push = (label: string, value: number) => { if (Math.round(value)) lines.push({ label, value: Math.round(value) }); };
    const opinion = d.opinion(to, from);
    push(`Opinia o nas (${Math.round(opinion)})`, opinion < 0 ? -opinion * m.badOpinion : -Math.min(m.goodOpinionMax, opinion * m.goodOpinion));
    if (d.atWar(to, from)) push("Wojna", m.war);
    else if (d.hostile(to, from)) push("Bandy bez opłaconego haraczu", m.raiders);
    if (d.def.blocs[d.bloc(to)]?.opposes?.includes(d.bloc(from))) push("Przeciwne bloki", m.opposedBloc);
    push("Nasza zła reputacja", Math.max(0, 50 - d.reputation(from)) * m.badReputation);
    push("Zaufanie", -d.trust(to, from) * m.trust);
    if (d.has(to, from, "tradeAgreement")) push("Umowa handlowa", -m.tradeAgreement);
    if (d.traits(to).includes("mercantile")) push("Cecha: Kupcy", -m.merchants);
    push("Dotychczasowe interesy", -this.ties(to, from) * m.ties);
    return lines;
  }

  /** Never below zero: a faction does not give its goods away, however friendly. */
  margin(to: Id, from: Id) {
    const sum = this.marginLines(to, from).reduce((s, l) => s + l.value, 0);
    return Math.max(0, Math.min(this.def.rules.margin.max, sum)) / 100;
  }

  /** Would `to` accept the offer of `from`? Every line is in gold; at 0 or more it agrees. */
  evaluate(from: Id, to: Id, offer: TradeOffer): Evaluation {
    const d = this.engine.diplomacy, r = this.def.rules;
    const lines: Line[] = [];
    const refuse = (label: string) => lines.push({ label, value: -BIG * BIG });
    const opinion = d.opinion(to, from);
    const dealsWithAll = d.nomadic(to) || d.traits(to).includes("mercantile");
    if (!dealsWithAll && opinion <= r.refuseOpinion) refuse("Nie robią z nami interesów");
    if (offer.take.some((i) => i.kind === "city") && opinion < r.cityMinOpinion) refuse("Nie sprzedadzą nam swojej ziemi");
    if (d.atWar(from, to) && offer.take.some((i) => (i.kind === "resource" || i.kind === "monthly") && this.good(i.id).warGood)) refuse("Nie uzbroją wroga");
    let given = 0, score = 0;
    for (const item of offer.give) {
      const value = Math.floor(this.itemValue(to, from, item, true, offer.months));
      score += value;
      lines.push({ label: this.itemName(item, offer.months), value });
    }
    for (const item of offer.take) {
      const value = Math.ceil(this.itemValue(to, from, item, false, offer.months));
      given += value;
      lines.push({ label: this.itemName(item, offer.months), value: -value });
    }
    const margin = this.margin(to, from);
    const asked = Math.ceil(given * margin);
    if (asked) lines.push({ label: `Ich zysk (${Math.round(margin * 100)}%)`, value: -asked });
    score = lines.some((l) => l.value <= -BIG * BIG) ? -BIG * BIG : score - given - asked;
    return { score, lines, accept: score >= 0 };
  }

  /** The same offer with gold added on one side so that `to` just agrees; undefined when nothing helps. */
  balance(from: Id, to: Id, offer: TradeOffer): TradeOffer | undefined {
    const noGold = (items: TradeItem[]) => items.filter((i) => !(i.kind === "resource" && i.id === "gold"));
    const bare: TradeOffer = { ...offer, give: noGold(offer.give), take: noGold(offer.take) };
    const { score } = this.evaluate(from, to, bare);
    if (score <= -BIG * BIG) return undefined;
    if (score < 0) return { ...bare, give: [...bare.give, { kind: "resource", id: "gold", amount: -score }] };
    // Rounding up of what it gives and of its profit can cost a coin.
    for (let amount = Math.floor(score / (1 + this.margin(to, from))); amount > 0; amount--) {
      const even: TradeOffer = { ...bare, take: [...bare.take, { kind: "resource", id: "gold", amount }] };
      if (this.evaluate(from, to, even).accept) return even;
    }
    return bare;
  }

  /** May this town be sold at all? */
  canSellCity(seller: Id, buyer: Id, city: Id): CommandResult {
    const e = this.engine, d = e.diplomacy;
    const name = e.cityById.get(city)?.name ?? city;
    const no = (reason: string): CommandResult => ({ ok: false, reason });
    if (e.ownerOf(city) !== seller) return no(`${name} nie należy do sprzedającego.`);
    if (e.capitalCity(seller) === city) return no("Stolicy nie można sprzedać.");
    if (d.enclave(buyer)) return no("Neutralna enklawa nie przyjmuje miast.");
    if (d.nomadic(buyer)) return no("Koczownicy nie osiedlają się w miastach.");
    if (d.wars().some((w) => w.occupied[city] || w.targets?.includes(city))) return no(`O ${name} toczy się wojna.`);
    if (this.delves?.loanAt?.(city)) return no(`${name}: wejścia do lochu są sprzedane, trzeba poczekać.`);
    if (d.atWar(seller, buyer)) return no("W czasie wojny o miastach decyduje pokój.");
    for (const f of [seller, buyer]) {
      const pact = d.subjectPact(f);
      if (pact && !d.subjectTerms(pact.kind).ownTreaties && d.overlordOf(f) !== (f === seller ? buyer : seller)) return no("Podległe państwo nie handluje ziemią bez seniora.");
    }
    return { ok: true };
  }

  canSellEntries(seller: Id, buyer: Id, dungeon: Id, entries = 1): CommandResult {
    const d = this.engine.diplomacy, max = this.def.rules.entriesMax;
    if (!this.delves) return { ok: false, reason: "Tym nie można jeszcze handlować." };
    if (d.enclave(buyer)) return { ok: false, reason: "Neutralna enklawa nie wysyła wypraw do lochów." };
    if (d.nomadic(buyer)) return { ok: false, reason: "Koczownicy nie kupują wejść do lochów." };
    if (d.atWar(seller, buyer)) return { ok: false, reason: "W czasie wojny nie sprzedaje się wejść do lochów." };
    if (!Number.isInteger(entries) || entries < 1 || entries > max) return { ok: false, reason: `Jedna umowa to od 1 do ${max} wejść.` };
    if (!this.delves.lendable(seller).includes(dungeon)) return { ok: false, reason: `Nie można sprzedać wejść do lochu ${this.dungeonName(dungeon)}.` };
    return this.delves.canLend(seller, buyer, dungeon);
  }

  private checkItems(giver: Id, taker: Id, items: TradeItem[]): CommandResult {
    const e = this.engine;
    const stock = e.state.factions[giver].resources;
    const seen = new Set<string>();
    for (const item of items) {
      const key = item.kind === "city" ? item.city : item.kind === "relic" ? `relic:${item.relic}` : item.kind === "dungeon" ? `dungeon:${item.dungeon}` : item.kind === "gear" ? `gear:${item.item}` : `${item.kind}:${item.id}`;
      if (seen.has(key)) return { ok: false, reason: "Ta sama rzecz jest w ofercie dwa razy." };
      seen.add(key);
      if (item.kind === "city") {
        const can = this.canSellCity(giver, taker, item.city);
        if (!can.ok) return can;
        continue;
      }
      if (item.kind === "relic") {
        if (!this.relics(giver).includes(item.relic)) return { ok: false, reason: `${giver === e.state.player ? "Nie mamy" : "Druga strona nie ma"} tego reliktu: ${this.relicName(item.relic)}.` };
        continue;
      }
      if (item.kind === "gear") {
        if (!Number.isInteger(item.count) || item.count < 1) return { ok: false, reason: "Podaj liczbę sztuk." };
        if ((this.delves?.spareItems(giver)[item.item] ?? 0) < item.count) return { ok: false, reason: `Za mało wolnych sztuk: ${this.gearName(item.item)}.` };
        continue;
      }
      if (item.kind === "dungeon") {
        const can = this.canSellEntries(giver, taker, item.dungeon, item.entries);
        if (!can.ok) return can;
        if (items.some((i) => i.kind === "city")) return { ok: false, reason: "Miasto i wejścia do lochu sprzedaje się osobno." };
        continue;
      }
      if (item.kind !== "resource" && item.kind !== "monthly") return { ok: false, reason: "Tym nie można jeszcze handlować." };
      if (item.id !== "gold" && !this.isTradable(item.id)) return { ok: false, reason: "Tym nie można handlować." };
      if (!Number.isInteger(item.amount) || item.amount <= 0) return { ok: false, reason: "Podaj ilość towaru." };
      if ((stock[item.id] ?? 0) < item.amount)
        return { ok: false, reason: `${giver === e.state.player ? "Nie mamy" : "Druga strona nie ma"} tyle: ${this.itemName({ ...item, kind: "resource" })}.` };
    }
    const cities = items.filter((i) => i.kind === "city").length;
    if (cities && e.owned(giver).length <= cities) return { ok: false, reason: "Nie można sprzedać ostatniego miasta." };
    return { ok: true };
  }

  /** Can the two talk business at all? Prices are another matter. */
  canTrade(f: Id, target: Id): CommandResult {
    const e = this.engine, d = e.diplomacy;
    if (f === target || !e.state.factions[f] || !e.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    if (!d.alive(target)) return { ok: false, reason: "Ta frakcja już nie istnieje." };
    if (!d.contact(f, target)) return { ok: false, reason: "Nie nawiązaliśmy jeszcze kontaktu." };
    if (d.hasTrait(f, "noDiplomacy") || d.hasTrait(target, "noDiplomacy")) return { ok: false, reason: "Plaga nie prowadzi rozmów." };
    if (this.embargo(f, target)) return { ok: false, reason: "Obowiązuje embargo." };
    return { ok: true };
  }

  private embargo(a: Id, b: Id) {
    return !!this.engine.diplomacy.peek(a, b)?.embargo || !!this.engine.diplomacy.peek(b, a)?.embargo;
  }

  canOffer(f: Id, target: Id, offer: TradeOffer): CommandResult {
    const can = this.canTrade(f, target);
    if (!can.ok) return can;
    if (!offer.give.length || !offer.take.length) return { ok: false, reason: "Wymiana potrzebuje czegoś z obu stron." };
    const goods = (items: TradeItem[]) => items.flatMap((i) => (i.kind === "resource" || i.kind === "monthly" ? [i.id] : []));
    if (goods(offer.give).some((id) => goods(offer.take).includes(id))) return { ok: false, reason: "Ten sam towar jest po obu stronach." };
    if ([...offer.give, ...offer.take].some((i) => i.kind === "monthly")) {
      if (!offer.months || !this.def.rules.contractMonths.includes(offer.months)) return { ok: false, reason: "Wybierz czas trwania dostaw." };
      if (this.engine.diplomacy.atWar(f, target)) return { ok: false, reason: "W czasie wojny handluje się tylko od ręki." };
    }
    const mine = this.checkItems(f, target, offer.give);
    return mine.ok ? this.checkItems(target, f, offer.take) : mine;
  }

  // ------------------------------------------------------------------- commands

  apply(f: Id, act: TradeAct): CommandResult & { evaluation?: Evaluation } {
    switch (act.kind) {
      case "market": return this.market(f, act.side, act.resource, act.amount);
      case "order": {
        const o = act.order;
        if (!this.isTradable(o.resource) || (o.side !== "buy" && o.side !== "sell")) return { ok: false, reason: "Rynek nie prowadzi tego towaru." };
        if (!Number.isInteger(o.amount) || o.amount < 0) return { ok: false, reason: "Podaj ilość towaru." };
        if (o.limit !== undefined && !(o.limit > 0)) return { ok: false, reason: "Zły limit ceny." };
        const rest = this.orders(f).filter((x) => x.resource !== o.resource);
        this.state.orders[f] = o.amount ? [...rest, { ...o }] : rest;
        return { ok: true };
      }
      case "offer": return this.offer(f, act.target, act.offer);
      case "cancel": {
        const c = this.engine.state.trade?.contracts.find((x) => x.id === act.contract && (x.a === f || x.b === f));
        if (!c) return { ok: false, reason: "Nie ma takiego kontraktu." };
        this.breakContract(c, f, "zrywa kontrakt przed czasem");
        return { ok: true };
      }
    }
    return { ok: false, reason: "Nieznane działanie." };
  }

  private offer(f: Id, target: Id, offer: TradeOffer): CommandResult & { evaluation?: Evaluation } {
    const can = this.canOffer(f, target, offer);
    if (!can.ok) return can;
    const d = this.engine.diplomacy;
    if (d.isPlayer(target)) {
      d.ask({ kind: "trade", from: f, to: target, offer });
      return { ok: true };
    }
    const evaluation = this.evaluate(f, target, offer);
    if (!evaluation.accept) return { ok: false, reason: `${d.name(target)} odmawia.`, evaluation };
    this.conclude(f, target, offer);
    return { ok: true, reason: `${d.name(target)} dobija targu.`, evaluation };
  }

  /** Both sides agreed: goods and towns change hands, deliveries begin. */
  conclude(a: Id, b: Id, offer: TradeOffer): boolean {
    if (!this.canOffer(a, b, offer).ok) return false;
    const e = this.engine, d = e.diplomacy;
    const worth = (items: TradeItem[], to: Id, from: Id) => items.reduce((s, i) => s + this.itemValue(to, from, i, true, i.kind === "monthly" ? 0 : offer.months), 0);
    const volume = Math.min(worth(offer.give, b, a), worth(offer.take, a, b));
    for (const [items, from, to] of [[offer.give, a, b], [offer.take, b, a]] as const) for (const item of items) this.hand(item, from, to);
    const monthly = (items: TradeItem[]) => Object.fromEntries(items.flatMap((i) => (i.kind === "monthly" ? [[i.id, i.amount]] : []))) as ResourceBag;
    const give = monthly(offer.give), take = monthly(offer.take);
    if (Object.keys(give).length || Object.keys(take).length)
      this.state.contracts.push({ id: e.state.nextId++, a, b, give, take, monthsLeft: offer.months!, missed: 0 });
    this.bind(a, b, volume);
    // Those fighting one side do not like the other keeping it supplied.
    for (const [seller, friend] of [[a, b], [b, a]] as const)
      for (const x of d.contacts(seller)) if (x !== friend && d.atWar(x, friend)) d.addMod(x, seller, "tradesWithEnemy");
    const list = (items: TradeItem[]) => items.map((i) => this.itemName(i, offer.months)).join(", ");
    e.log(a, `Umowa z ${d.name(b)}: oddajemy ${list(offer.give)}; dostajemy ${list(offer.take)}.`);
    e.log(b, `Umowa z ${d.name(a)}: oddajemy ${list(offer.take)}; dostajemy ${list(offer.give)}.`);
    for (const f of [a, b]) e.state.factions[f].income = e.monthlyBalance(f).total;
    return true;
  }

  private hand(item: TradeItem, from: Id, to: Id) {
    const e = this.engine;
    if (item.kind === "city") e.diplomacy.transferCity(item.city, to, true);
    if (item.kind === "relic") {
      const own = e.state.factions[from].items ?? [], at = own.findIndex((i) => i.id === item.relic);
      if (at >= 0) {
        own.splice(at, 1);
        (e.state.factions[to].items ??= []).push({ id: item.relic, date: { ...e.state.date }, from: `Od ${e.diplomacy.name(from)}` });
      }
      return;
    }
    if (item.kind === "gear") this.delves?.moveItem(from, to, item.item, item.count);
    if (item.kind === "dungeon") this.delves?.lend(from, to, item.dungeon, item.entries);
    if (item.kind === "resource") {
      addBag(e.state.factions[from].resources, { [item.id]: item.amount }, -1);
      addBag(e.state.factions[to].resources, { [item.id]: item.amount });
    }
  }

  // ------------------------------------------------------------------- deliveries

  contracts(f: Id): TradeContract[] {
    return (this.engine.state.trade?.contracts ?? []).filter((c) => c.a === f || c.b === f);
  }

  /** Contracts both sides can deliver now, from what lies in their stores. */
  deliverable(): Set<number> {
    const out = new Set<number>();
    const left: Record<Id, Record<Id, number>> = {};
    const stores = (f: Id) => (left[f] ??= { ...this.engine.state.factions[f]?.resources });
    for (const c of this.engine.state.trade?.contracts ?? []) {
      if (!this.missing(stores(c.a), c.give) && !this.missing(stores(c.b), c.take)) {
        addBag(stores(c.a), c.give, -1);
        addBag(stores(c.b), c.take, -1);
        out.add(c.id);
      }
    }
    return out;
  }

  private missing(have: Record<Id, number>, bag: ResourceBag) {
    return Object.entries(bag).some(([id, v]) => (have[id] ?? 0) < (v ?? 0));
  }

  incomeLines(f: Id): { label: string; bag: ResourceBag }[] {
    const mine = this.contracts(f);
    if (!mine.length) return [];
    const delivered = this.delivering ?? this.deliverable();
    return mine.filter((c) => delivered.has(c.id)).map((c) => {
      const bag: Record<Id, number> = {};
      addBag(bag, c.give, c.a === f ? -1 : 1);
      addBag(bag, c.take, c.a === f ? 1 : -1);
      return { label: `Kontrakt: ${this.engine.diplomacy.name(c.a === f ? c.b : c.a)}`, bag };
    });
  }

  /** Before the month's balance is drawn up: what will be delivered is settled once for both sides. */
  beginMonth() {
    this.endBroken();
    this.delivering = this.deliverable();
  }

  private endBroken() {
    const t = this.engine.state.trade, d = this.engine.diplomacy;
    if (!t) return;
    t.contracts = t.contracts.filter((c) => {
      const why = !d.alive(c.a) || !d.alive(c.b) ? "druga strona przestała istnieć" : d.atWar(c.a, c.b) ? "wojna" : this.embargo(c.a, c.b) ? "embargo" : null;
      if (why) for (const [f, o] of [[c.a, c.b], [c.b, c.a]]) this.engine.log(f, `Kontrakt z ${d.name(o)} przepadł: ${why}.`);
      return !why;
    });
  }

  private breakContract(c: TradeContract, by: Id, how: string) {
    const d = this.engine.diplomacy;
    const other = c.a === by ? c.b : c.a;
    this.state.contracts = this.state.contracts.filter((x) => x !== c);
    const key = pair(by, other);
    this.state.ties[key] = this.ties(by, other) / 2;
    d.addMod(other, by, "brokeContract");
    this.engine.log(by, `Kontrakt z ${d.name(other)} zerwany z naszej winy.`);
    d.notify(other, "Zerwany kontrakt", `${d.name(by)} ${how}.`, []);
    for (const f of [by, other]) this.engine.state.factions[f].income = this.engine.monthlyBalance(f).total;
  }

  // ------------------------------------------------------------------- the month

  monthly() {
    const e = this.engine, d = e.diplomacy, t = this.state, r = this.def.rules;
    const delivered = this.delivering ?? new Set<number>();
    this.delivering = undefined;
    for (const c of [...t.contracts]) {
      if (delivered.has(c.id)) {
        c.missed = 0;
        const value = (bag: ResourceBag) => Object.entries(bag).reduce((s, [id, v]) => s + (v ?? 0) * (id === "gold" ? 1 : this.good(id).price), 0);
        this.bind(c.a, c.b, Math.max(value(c.give), value(c.take)));
      } else {
        const debtor = this.missing(e.state.factions[c.a].resources, c.give) ? c.a : c.b;
        if (++c.missed >= r.contractMaxMissed) { this.breakContract(c, debtor, "nie dostarcza umówionych towarów"); continue; }
        for (const f of [c.a, c.b]) e.log(f, `Kontrakt ${d.name(c.a)} – ${d.name(c.b)}: brak dostawy, ${d.name(debtor)} nie ma towaru.`);
      }
      if (--c.monthsLeft <= 0) {
        t.contracts = t.contracts.filter((x) => x !== c);
        for (const [f, o] of [[c.a, c.b], [c.b, c.a]]) e.log(f, `Kontrakt z ${d.name(o)} wypełniony.`);
      }
    }
    for (const f of e.state.factionOrder) {
      if (f === e.state.player) this.runOrders(f);
      else this.aiMarket(f);
    }
    // The month closes: prices are noted, then drift back to the usual ones.
    for (const { id } of this.tradable()) {
      const past = (t.history[id] ??= []);
      past.push(Math.round(this.level(id) * 1000) / 1000);
      if (past.length > r.historyMonths) past.shift();
      const index = (t.index[id] ?? 0) * (1 - r.recovery);
      t.index[id] = Math.abs(index) < 0.001 ? 0 : index;
    }
    t.lastFlow = t.flow;
    t.flow = {};
    for (const [k, v] of Object.entries(t.ties)) {
      if (v <= r.tiesDecay) delete t.ties[k];
      else t.ties[k] = v - r.tiesDecay;
    }
  }

  private runOrders(f: Id) {
    for (const o of this.orders(f)) {
      const level = this.level(o.resource);
      if (o.limit !== undefined && (o.side === "sell" ? level < o.limit : level > o.limit)) continue;
      const amount = o.side === "sell" ? Math.min(o.amount, Math.floor(this.engine.state.factions[f].resources[o.resource] ?? 0)) : o.amount;
      if (amount > 0 && !this.market(f, o.side, o.resource, amount).ok) this.engine.log(f, `Zlecenie stałe na rynku niewykonane: brak złota (${this.engine.content.resources.find((x) => x.id === o.resource)?.name}).`);
    }
  }

  /** Housekeeping, not strategy: a faction without a player sells what piles up and buys what runs out. */
  private aiMarket(f: Id) {
    const e = this.engine, d = e.diplomacy, ai = this.def.ai;
    const active = d.nomadic(f) || (e.scenario.factions.find((x) => x.id === f)?.ai ?? "none") !== "none";
    if (!active || !d.alive(f) || d.hasTrait(f, "noDiplomacy")) return;
    const { resources, income } = e.state.factions[f];
    for (const { id } of this.tradable()) {
      const stock = Math.floor(resources[id] ?? 0);
      const spare = !this.uses(f, id) ? stock : resources.gold < ai.poor ? stock - ai.keepPoor : Math.floor((stock - ai.keep) * ai.sellShare);
      if (spare >= 5) this.market(f, "sell", id, spare);
      else if (this.uses(f, id) && stock < ai.low && (income[id] ?? 0) < 0 && this.level(id) <= ai.maxBuyPrice
        && resources.gold - this.quote(f, "buy", id, ai.buy).gold >= ai.goldReserve) this.market(f, "buy", id, ai.buy);
    }
  }
}

import { bossRank, foesOf, isElder, landOf, livingFoes, noise, strengthHidden, type ElderDef, type SpoilEffect, type SpoilsDef } from "../data/spoils";
import type { Id, RegionDef, ResourceBag } from "../data/types";
import type { MonsterDef, WildEffect } from "../data/wilds";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { grantItem, itemFree } from "./items";
import type { BossTale, FactionState, Unit } from "./state";
import { plainChance, StoryBook } from "./stories";

export type SpoilsCommand =
  /** The player's answer to a story told after a boss fell. */
  | { type: "tellTale"; faction: Id; tale: number; choice: number }
  /** The player has read what came of it. */
  | { type: "closeTale"; faction: Id; tale: number };

/** A boss this strong gives exactly what its story says; loot grows with strength from there. */
const EVEN_STRENGTH = 600;
/** How often an old short event of the wilds is told instead of a story with choices. */
const SHORT_EVENT = 0.05;
/** Under this share of a region's bosses dead, noise only rouses a living boss; past it, the elder hears. */
const ELDER_HEARS = 0.34;
/** Lairs this many roads from a starting town keep their listed strength and show it. */
const NEAR_ROADS = 3;
/** The monthly chance that a neutral turns red once somebody has settled by its lair. */
const ANGERS = 0.08;
/** An army worth this share of an elder's strength keeps it out of a town. */
const HOLDS_ELDER = 0.6;

/**
 * What comes of beating the monsters of the map (docs/systems/BOSSES.md): lesser enemies fall on
 * armies that enter their ground, single bosses die for good and leave a story with a choice,
 * and the elders of the regions wake as the others fall. State lives in GameState.wilds and in the
 * realm's `tales`; the battles themselves are WarSystem's.
 */
export class SpoilsSystem {
  readonly def: SpoilsDef | undefined;
  readonly foes: MonsterDef[];
  readonly foeById: ReadonlyMap<Id, MonsterDef>;
  readonly elders: ElderDef[];
  private readonly regions: ReadonlyMap<Id, RegionDef>;
  readonly book: StoryBook<SpoilEffect>;

  constructor(private readonly engine: Engine) {
    this.def = engine.content.spoils;
    // Content is shared by all worlds: only what lies in this world takes part.
    this.foes = foesOf(engine.content).filter((m) => engine.cityById.has(m.city));
    this.foeById = new Map(this.foes.map((m) => [m.id, m]));
    this.regions = new Map(engine.world.regions.map((r) => [r.id, r]));
    this.elders = this.foes.filter(isElder);
    this.book = new StoryBook(this.def?.stories ?? []);
  }

  private get wilds() {
    return this.engine.wilds.state;
  }

  private random = () => nextRandom(this.engine.state);

  // ------------------------------------------------------------- the draw of a new campaign

  /**
   * Which lairs are taken this time, and whose strength nobody knows. Nothing stands where a realm
   * already is, and every region keeps at least one boss for its elder.
   */
  scatter(seed: number) {
    const spawn = this.def?.rules.spawn;
    if (!spawn) return;
    const e = this.engine;
    const held = new Set([...Object.keys(e.state.cities).filter((c) => e.state.cities[c].owner), ...e.state.units.map((u) => u.at)]);
    const roll = (what: string, id: Id) => noise(`${seed}:${what}:${id}`);
    const lairs = this.foes.filter((m) => !isElder(m));
    const out = new Set(lairs.filter((m) => held.has(m.city) || roll("here", m.id) >= (m.pack ? spawn.pack : spawn.boss)).map((m) => m.id));
    const areas = new Map<Id, MonsterDef[]>();
    for (const m of lairs) {
      const area = this.regionOf(m.city)?.area;
      if (area && !m.pack && !held.has(m.city)) (areas.get(area) ?? areas.set(area, []).get(area)!).push(m);
    }
    for (const list of areas.values()) if (list.every((m) => out.has(m.id))) out.delete(list.reduce((a, b) => (roll("here", a.id) <= roll("here", b.id) ? a : b)).id);
    const w = this.wilds;
    w.roll = seed;
    w.absent = [...out];
    const near = this.nearStarts(NEAR_ROADS);
    w.soft = lairs.filter((m) => !out.has(m.id) && near.has(m.city)).map((m) => m.id);
    const soft = new Set(w.soft);
    w.veiled = this.foes.filter((m) => !m.pack && !out.has(m.id) && !soft.has(m.id) && (isElder(m) || roll("veil", m.id) < spawn.veiled)).map((m) => m.id);
  }

  /** Places within this many roads of a town a living realm starts with. */
  private nearStarts(roads: number): Set<Id> {
    const e = this.engine;
    let edge = Object.keys(e.state.cities).filter((c) => { const owner = e.state.cities[c].owner; return !!owner && !e.sleeping(owner); });
    const seen = new Set(edge);
    for (let d = 0; d < roads; d++) {
      edge = edge.flatMap((c) => e.graph.neighbours(c).map((n) => n.to)).filter((c) => !seen.has(c));
      for (const c of edge) seen.add(c);
    }
    return seen;
  }

  /** The player has met it in battle: its strength is no secret any more. */
  reveal(monster: Id) {
    const w = this.wilds;
    if (strengthHidden(w, monster)) (w.known ??= []).push(monster);
  }

  /** A neutral that can be provoked turns red. */
  private anger(m: MonsterDef) {
    const e = this.engine, w = this.wilds;
    if (!m.turns || w.angry?.includes(m.id)) return;
    (w.angry ??= []).push(m.id);
    const city = e.cityById.get(m.city)!, me = e.state.factions[e.state.player];
    if (!me || !e.seen(me.id).has(m.city)) return;
    e.log(me.id, `${m.name} (${city.name}) jest teraz wrogi.`, city.region);
    e.wilds.notify(me, { title: `${m.name} czerwienieje`, text: m.description, city: m.city, button: "Rozumiem", lines: ["Napada teraz na każdą armię, która tam wejdzie.", "Blokuje posterunek i osadników, dopóki żyje."] });
  }

  // ------------------------------------------------------------- queries

  private byCity?: Map<Id, MonsterDef[]>;

  /** Everything that ever lairs at a city, there this time or not. */
  lairsAt(city: Id): readonly MonsterDef[] {
    if (!this.byCity) {
      this.byCity = new Map();
      for (const m of this.foes) (this.byCity.get(m.city) ?? this.byCity.set(m.city, []).get(m.city)!).push(m);
    }
    return this.byCity.get(city) ?? [];
  }

  /** Everything that stands in its lair now, with its strength of today. */
  living(): MonsterDef[] {
    return livingFoes(this.foes, this.wilds, this.def?.rules);
  }

  regionOf(city: Id) {
    return this.regions.get(this.engine.cityById.get(city)?.region ?? "");
  }

  /** The single bosses of a region of this campaign, without its elder. */
  bossesOf(area: Id | undefined): MonsterDef[] {
    const absent = new Set(this.wilds.absent);
    return this.foes.filter((m) => !m.pack && !isElder(m) && !absent.has(m.id) && this.regionOf(m.city)?.area === area);
  }

  /** How far the hunt in a region has come. */
  hunt(area: Id) {
    const bosses = this.bossesOf(area), slain = new Set(this.wilds.slain);
    const elder = this.elders.find((x) => x.area === area);
    const dead = bosses.filter((m) => slain.has(m.id)).length;
    return {
      bosses, dead, elder,
      awake: !!elder && !!this.wilds.awake?.includes(elder.id),
      elderDead: !!elder && slain.has(elder.id),
      /** Deaths that surely wake the elder. */
      needed: Math.max(1, Math.ceil(bosses.length * (this.def?.rules.wakeShare ?? 1))),
    };
  }

  /** Stories that may be told after this boss. */
  pool(m: MonsterDef) {
    return this.book.eligible(this.context(m, 0));
  }

  private context(m: MonsterDef, edge: number) {
    return { scope: m.id, tags: [`kind:${m.kind}`, `land:${landOf(this.regionOf(m.city)?.terrain)}`], numbers: { edge, rank: bossRank(m.strength) }, told: [] };
  }

  tale(faction: Id) {
    return this.engine.state.factions[faction]?.tales?.[0];
  }

  /** The choices of a waiting story, with their chances. */
  choices(tale: BossTale) {
    const story = this.book.byId.get(tale.story), m = this.foeById.get(tale.monster);
    if (!story || !m) return [];
    const ctx = this.context(m, tale.edge);
    return this.book.choices(story, ctx).map(({ index, choice }) => ({ index, choice, chance: choice.check && plainChance(choice.check, ctx.numbers) }));
  }

  // ------------------------------------------------------------- battles

  /** An army arrives where something red waits: it is attacked at once. True when a battle began. */
  ambush(u: Unit, from?: Id): boolean {
    if (u.kind !== "army" || u.leg || u.inRaid || !u.companies?.length) return false;
    const e = this.engine;
    const red = e.wilds.monstersAt(u.at).filter((m) => m.hostile);
    const foe = red.find((m) => m.pack) ?? red[0];
    const camp = foe ? undefined : e.wilds.campAt(u.at);
    const storm = camp && camp.faction !== u.faction && !e.diplomacy.spared(camp.faction, u.at);
    if (!foe && !storm) return false;
    // The player's troops wait their turn: one battle at a time.
    if (u.faction === e.state.player && e.war.pending) return false;
    if (!foe) return e.war.assaultCamp(u, camp!.faction);
    // Everyone of the realm who stands there joins in.
    const armies = e.armiesAt(u.faction, u.at).filter((x) => !x.leg && !x.inRaid && x.companies?.length);
    return e.war.fightFoe(armies.length ? armies : [u], foe, true, from);
  }

  /** Every day: whoever still stands where something red lairs (it came back, turned, or a battle was going on) is attacked. */
  daily() {
    if (!this.def) return;
    for (const u of [...this.engine.state.units]) if (u.kind === "army" && !u.leg) this.ambush(u);
  }

  /** A foe lost its battle: what it leaves on the field, as lines for the report. */
  beaten(faction: Id, monster: Id, party: Unit[]): string[] {
    const e = this.engine, f = e.state.factions[faction], w = this.wilds;
    const m = this.living().find((x) => x.id === monster);
    if (!f || !m) return [];
    const city = e.cityById.get(m.city)!;
    delete w.wounds?.[m.id];
    const bag: ResourceBag = m.pack ? { gold: 8, food: 6 } : { gold: 20 };
    if (m.pack) (w.beaten ??= {})[m.id] = this.def?.rules.packReturn ?? 12;
    else {
      w.slain.push(m.id);
      w.roused = w.roused?.filter((id) => id !== m.id);
      if (w.menace) delete w.menace[m.id];
    }
    for (const u of party) {
      const general = e.unitLeader(u);
      if (general) general.xp = (general.xp ?? 0) + (m.pack ? 3 : 8 * bossRank(m.strength));
    }
    e.log(faction, `${m.pack ? "Rozbito" : "Pokonano na zawsze"}: ${m.name} (${city.name}).`, city.region);
    const lines = this.applyEffects(f, [{ kind: "loot", bag }], m.city, m.strength);
    if (isElder(m)) lines.push(...this.applyEffects(f, [{ kind: "relic", id: m.relic }], m.city, m.strength));
    return lines;
  }

  /** A foe won: it keeps its wounds for a while. */
  holds(monster: Id, kept: number): string[] {
    const m = this.foeById.get(monster);
    if (!m) return [];
    this.anger(m);
    const wounds = (this.wilds.wounds ??= {});
    const now = 1 - (1 - (wounds[m.id] ?? 0)) * Math.max(0.1, Math.min(1, kept));
    if (now > 0.02) wounds[m.id] = now;
    return [`${m.name}: rany zabrały ${Math.round(now * 100)}% siły. Goją się po ${Math.round((this.def?.rules.heal ?? 0.1) * 100)}% na miesiąc.`];
  }

  /** The dust has settled: a single boss always leaves an event, and its death is heard around. */
  aftermath(faction: Id, monster: Id, party: Unit | undefined, power: number, strength: number) {
    const e = this.engine, f = e.state.factions[faction];
    const m = this.foeById.get(monster);
    if (!f || !m || m.pack) return;
    const edge = Math.max(-0.5, Math.min(1, power / Math.max(1, strength) - 1));
    const short = m.events.length && this.random() < SHORT_EVENT ? e.wilds.eventById.get(m.events[Math.floor(this.random() * m.events.length)]) : undefined;
    if (short) e.wilds.fire(f, short, m.city, party);
    else {
      const story = this.book.draw(this.context(m, edge), (f.talesTold ??= {}), this.random);
      if (story) {
        const tale: BossTale = { id: e.state.nextId++, date: { ...e.state.date }, story: story.id, monster: m.id, city: m.city, strength: Math.max(m.strength, strength), unit: party?.id, edge };
        if (faction === e.state.player) (f.tales ??= []).push(tale);
        else {
          const chances = new Map(this.choices(tale).map((c) => [c.choice, c.chance ?? 1]));
          this.answer(f, tale, this.book.pick(story, this.context(m, edge), (c) => chances.get(c) ?? 0) ?? 0);
        }
      }
    }
    this.stir(m);
  }

  // ------------------------------------------------------------- stories

  apply(cmd: SpoilsCommand): CommandResult {
    const f = this.engine.state.factions[cmd.faction];
    const tale = f?.tales?.find((t) => t.id === cmd.tale);
    if (!f || !tale) return { ok: false, reason: "Tego wydarzenia już nie ma." };
    if (cmd.type === "closeTale") {
      if (!tale.result) return { ok: false, reason: "Najpierw podejmij decyzję." };
      f.tales = f.tales!.filter((t) => t !== tale);
      return { ok: true };
    }
    if (tale.result) return { ok: false, reason: "Decyzja już zapadła." };
    if (!this.choices(tale).some((c) => c.index === cmd.choice)) return { ok: false, reason: "Nie ma takiego wyboru." };
    this.answer(f, tale, cmd.choice);
    return { ok: true };
  }

  private answer(f: FactionState, tale: BossTale, index: number) {
    const e = this.engine;
    const picked = this.choices(tale).find((c) => c.index === index), m = this.foeById.get(tale.monster);
    if (!picked || !m) return;
    const { choice, chance } = picked;
    const { success, outcome } = this.book.resolve(choice, chance ?? 1, this.random, { edge: tale.edge });
    const party = e.state.units.find((u) => u.id === tale.unit && u.faction === f.id);
    const lines = this.applyEffects(f, outcome.effects ?? [], tale.city, tale.strength, party);
    tale.result = { success, checked: !!choice.check, choice: choice.label, text: outcome.text, lines };
    e.log(f.id, `Wydarzenie: ${this.book.byId.get(tale.story)!.title} (${e.cityById.get(tale.city)?.name ?? tale.city}).`, e.cityById.get(tale.city)?.region);
  }

  /** How much more a strong boss leaves than a weak one. */
  spoilsFactor = (strength: number) => Math.max(0.6, Math.min(7, Math.pow(strength / EVEN_STRENGTH, 0.6)));

  applyEffects(f: FactionState, effects: readonly SpoilEffect[], city: Id, strength: number, party?: Unit): string[] {
    const e = this.engine, lines: string[] = [];
    const grow = this.spoilsFactor(strength), level = Math.max(1, Math.min(30, Math.round(strength / 250)));
    const plain = (fx: WildEffect) => lines.push(...e.wilds.applyEffects(f, [fx], city, party));
    const loot = (bag: ResourceBag) => plain({ kind: "resources", bag: Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, Math.round((v ?? 0) * grow)])) });
    for (const fx of effects) {
      switch (fx.kind) {
        case "loot":
          loot(fx.bag);
          break;
        case "item": {
          // Nobody finds a better thing than in the lair of a great one.
          const item = e.delves.grantItem(f.id, { level, slot: fx.slot, rarity: fx.rarity && bossRank(strength) > 3 ? "epic" : fx.rarity });
          if (item) lines.push(`Przedmiot dla zwiadowców: ${item.name}`);
          else loot({ gold: fx.rarity ? 110 : 60 });
          break;
        }
        case "scout": {
          const hero = e.delves.grantScout(f.id, { role: fx.role, level: Math.ceil(level / 2) });
          if (hero) lines.push(`Nowy zwiadowca: ${hero.name}`);
          else loot({ gold: 80 });
          break;
        }
        case "relic": {
          const free = (e.content.items ?? []).filter((i) => i.id.startsWith("relic_") && i.rarity !== "legendary" && itemFree(e.content, e.state, i.id));
          const id = fx.id ?? free[Math.floor(this.random() * free.length)]?.id;
          const relic = id && grantItem(e.content, e.state, f.id, id, `${this.regionOf(city)?.name ?? ""}: ${e.cityById.get(city)?.name ?? city}`);
          if (relic) lines.push(`Relikt: ${relic.name}${relic.income ? ` (${e.wilds.bagText(relic.income).map((t) => `${t}/mies.`).join(", ")})` : ""}`);
          else loot({ gold: 120 });
          break;
        }
        case "awaken":
          lines.push(this.awaken(city));
          break;
        case "hurt":
          if (party) lines.push(`-${e.war.wound(party, fx.share)} żołnierzy (${party.name})`);
          break;
        default:
          plain(fx);
      }
    }
    if (f.id === e.state.player) f.income = e.monthlyBalance(f.id).total;
    return lines;
  }

  // ------------------------------------------------------------- waking

  /** A noise in the region: its elder hears it when enough bosses are gone, else a living boss grows wild. */
  private awaken(city: Id): string {
    const area = this.regionOf(city)?.area, w = this.wilds;
    const hunt = area ? this.hunt(area) : undefined;
    if (hunt?.elder && !hunt.awake && !hunt.elderDead && hunt.dead >= hunt.bosses.length * ELDER_HEARS) return this.wake(hunt.elder);
    const slain = new Set(w.slain), roused = new Set(w.roused);
    const calm = (hunt?.bosses ?? []).filter((m) => !slain.has(m.id) && !roused.has(m.id));
    if (!calm.length) return hunt?.elder && !hunt.awake && !hunt.elderDead ? this.wake(hunt.elder) : "Okolica nasłuchuje, ale nie ma już komu się obudzić.";
    const m = calm[Math.floor(this.random() * calm.length)];
    (w.roused ??= []).push(m.id);
    return `Rozjuszony boss: ${m.name} (${this.engine.cityById.get(m.city)!.name}) jest silniejszy i wrogi.`;
  }

  /** An elder rises. Everyone near hears of it. */
  private wake(m: ElderDef): string {
    const e = this.engine, w = this.wilds, city = e.cityById.get(m.city)!;
    if (!w.awake?.includes(m.id)) {
      (w.awake ??= []).push(m.id);
      (w.menace ??= {})[m.id] = this.def?.rules.menaceMonths ?? 6;
      for (const fid of e.state.factionOrder) if (e.seen(fid).has(m.city) || m.wakesAfter) e.log(fid, `Przebudzenie: ${m.name} (${city.name}).`, city.region);
      const me = e.state.factions[e.state.player];
      if (me && (m.wakesAfter || e.seen(me.id).has(m.city))) e.wilds.notify(me, {
        title: m.wakesAfter ? `Pradawny powstaje: ${m.name}` : `Przebudzenie: ${m.name}`, text: m.description, city: m.city, button: "Niech przyjdzie",
        lines: [`Moc ${strengthHidden(w, m.id) ? "☠ nieznana" : `⚔ ${m.strength}`}, legowisko: ${city.name}`, "Co kilka miesięcy napada na zajęte osady w pobliżu.", `Strzeże reliktu: ${e.content.items?.find((i) => i.id === m.relic)?.name ?? "nieznany"}`],
      });
    }
    return `Przebudzenie: ${m.name} (${city.name}).`;
  }

  /** After every boss's death: the elder of the region, then the ancients, may have lost their last keeper. */
  private stir(fallen: MonsterDef) {
    const slain = new Set(this.wilds.slain);
    const area = this.regionOf(fallen.city)?.area;
    const hunt = area ? this.hunt(area) : undefined;
    if (hunt?.elder && !hunt.awake && !hunt.elderDead && hunt.dead >= hunt.needed) this.wake(hunt.elder);
    const dead = this.elders.filter((x) => !x.wakesAfter && slain.has(x.id)).length;
    for (const x of this.elders) if (x.wakesAfter && dead >= x.wakesAfter && !slain.has(x.id) && !this.wilds.awake?.includes(x.id)) this.wake(x);
  }

  /** Every month: wounds heal, packs come back to free land, elders raid. */
  monthly() {
    const e = this.engine, w = this.wilds, rules = this.def?.rules;
    if (!rules) return;
    for (const id of Object.keys(w.wounds ?? {})) if ((w.wounds![id] -= rules.heal) <= 0.01) delete w.wounds![id];
    for (const id of Object.keys(w.beaten ?? {})) {
      const city = this.foeById.get(id)?.city;
      // Held land stays safe; the count goes on once it is free again.
      if (city && e.ownerOf(city)) continue;
      if (--w.beaten![id] <= 0) delete w.beaten![id];
    }
    // Somebody settling next door is not to every neighbour's liking.
    for (const m of this.living()) if (m.turns && !m.hostile && [m.city, ...e.graph.neighbours(m.city).map((n) => n.to)].some((c) => e.ownerOf(c)) && this.random() < ANGERS) this.anger(m);
    for (const m of this.living()) if (isElder(m) && w.menace && --w.menace[m.id] <= 0) {
      w.menace[m.id] = rules.menaceMonths;
      this.raid(m);
    }
  }

  /** An elder comes down on a held town near its lair, unless an army strong enough stands there. */
  private raid(m: ElderDef) {
    const e = this.engine, range = (this.def?.rules.menaceRange ?? 2) + (m.wakesAfter ? 2 : 0);
    const seen = new Set([m.city]);
    let edge = [m.city];
    for (let i = 0; i < range; i++) edge = edge.flatMap((c) => e.graph.neighbours(c).map((n) => n.to)).filter((c) => !seen.has(c) && seen.add(c));
    const towns = [...seen].filter((c) => e.ownerOf(c)).sort();
    if (!towns.length) return;
    const target = towns[Math.floor(this.random() * towns.length)], owner = e.ownerOf(target)!, f = e.state.factions[owner], c = e.cityById.get(target)!;
    const guard = e.armiesAt(owner, target).reduce((a, u) => a + e.armyPower(u), 0);
    if (guard >= m.strength * HOLDS_ELDER) {
      e.log(owner, `${m.name} podchodzi pod ${c.name}, ale zawraca na widok armii.`, c.region);
      return;
    }
    const bandits = e.content.wilds?.bandits, months = (bandits?.plunderMonths ?? 3) + (m.wakesAfter ? 3 : 0);
    const lost = Math.min(Math.max(0, f.resources.gold ?? 0), Math.round(30 * this.spoilsFactor(m.strength)));
    f.resources.gold -= lost;
    e.state.cities[target].pop = Math.min(e.state.cities[target].pop, Math.max(1, Math.floor(e.state.cities[target].pop * 0.85)));
    this.wilds.plundered[target] = months;
    e.log(owner, `${m.name} pustoszy ${c.name}.`, c.region);
    e.wilds.notify(f, {
      title: `${m.name} pustoszy ${c.name}`, city: target, button: "Zapłaci za to",
      text: `${m.name} schodzi z legowiska i spada na ${c.name}. Kto mógł, ten uciekł. Reszta liczy straty.`,
      lines: [`-${Math.round(lost)} Złoto`, `${c.name} pracuje na ${Math.round((bandits?.plunderOutput ?? 0.5) * 100)}% przez ${months} mies.`, strengthHidden(this.wilds, m.id) ? "Odstraszy go tylko bardzo silna armia w osadzie, a zakończy to dopiero jego śmierć." : `Odstraszy go armia o mocy ⚔ ${Math.round(m.strength * HOLDS_ELDER)} w osadzie, a zakończy to dopiero jego śmierć.`],
    });
  }
}

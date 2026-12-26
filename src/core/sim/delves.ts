import { HERO_ROLES, PARTY, RARITIES, SKILLS, SLOTS, STATS, type DelveEffect, type DelvesDef, type DelveStory, type GearDef, type HeroClassDef, type HeroRaceDef, type HeroRole, type HeroSpecDef, type PerkKind, type Skill, type Slot, type Stat } from "../data/delves";
import type { StoryChoice } from "../data/stories";
import type { Id, ResourceBag } from "../data/types";
import type { DigStageDef, DungeonDef, WildEffect } from "../data/wilds";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { leaderRank } from "./leaders";
import { addBag, canAfford, type DelveLoan, type DelveRun, type FactionDelves, type FactionState, type Hero, type Unit } from "./state";
import { checkChance, pickWeighted, StoryBook } from "./stories";

/** Orders about scout parties and dungeons. They go through Engine.apply like every other command. */
export type DelveCommand =
  /** Sends a full party into a found dungeon. `auto`: its captain decides at every story. */
  | { type: "delve"; faction: Id; dungeon: Id; unit?: number; auto?: boolean }
  /** Answers the waiting story; null turns back home with everything found so far. */
  | { type: "delveChoose"; faction: Id; unit: number; choice: number | null }
  | { type: "delveAuto"; faction: Id; unit: number; auto: boolean }
  /** The player has read what came of the last choice. */
  | { type: "delveSeen"; faction: Id; unit: number }
  | { type: "hireHero"; faction: Id; hero: number }
  | { type: "assignHero"; faction: Id; hero: number; unit: number | null }
  | { type: "equipHero"; faction: Id; hero: number; slot: Slot; item: Id | null }
  | { type: "equipParty"; faction: Id; unit: number };

/** Unused entries sold to another realm come back to the owner after this long. */
const LOAN_MONTHS = 24;
const NO: CommandResult = { ok: false, reason: "Tej drużyny nie ma." };
/** The captain of an automatic run turns back below this condition, or when every choice is worse than this. */
const AUTO_CONDITION = 30;
const AUTO_CHANCE = 0.25;
/** Computer realms send parties at most this many days away. */
const AI_DAYS = 90;
const RARITY_WEIGHT: Record<GearDef["rarity"], number> = { common: 40, uncommon: 34, rare: 18, epic: 6, legendary: 2 };
const RARITY_VALUE: Record<GearDef["rarity"], number> = { common: 1, uncommon: 1.6, rare: 3, epic: 6, legendary: 14 };

/** Points a hero has of its own at a level, spread over the stats by its calling. */
const heroPoints = (level: number) => 18 + 3.2 * level;

/** Experience needed to leave a level. */
export const xpToNext = (level: number) => Math.round(55 * level ** 1.35);

export class DelveSystem {
  readonly def: DelvesDef | undefined;
  readonly itemById: ReadonlyMap<Id, GearDef>;
  readonly specById: ReadonlyMap<Id, HeroSpecDef>;
  readonly classById: ReadonlyMap<Id, HeroClassDef>;
  readonly raceById: ReadonlyMap<Id, HeroRaceDef>;
  private readonly books = new Map<Id, StoryBook<DelveEffect>>();
  private readonly pars = new Map<number, Record<Skill, number> & { vigor: number }>();

  constructor(private readonly engine: Engine) {
    this.def = engine.content.delves;
    this.itemById = new Map(this.def?.items.map((i) => [i.id, i]));
    this.specById = new Map(this.def?.specs.map((s) => [s.id, s]));
    this.classById = new Map(this.def?.classes.map((c) => [c.id, c]));
    this.raceById = new Map(this.def?.races.map((r) => [r.id, r]));
  }

  /** New game, or a save from before the parties: every scout party gets its five members. */
  initialize() {
    if (!this.def) return;
    for (const fid of this.engine.state.factionOrder) {
      const f = this.engine.state.factions[fid];
      if (!f) continue;
      if (f.delves) {
        this.renew(f);
        continue;
      }
      const d: FactionDelves = (f.delves = { heroes: [], spare: {}, told: {}, offers: [], places: {}, runs: [] });
      // Dungeons found under the old dig sites stay found.
      for (const id of Object.keys(f.digs ?? {})) d.places[id] = { ready: 0, cleared: 0 };
      delete f.digs;
      // Its own random source: a new game must not shift the rest of the world's dice.
      const dice = { rng: (this.engine.scenario.seed ^ (this.engine.state.factionOrder.indexOf(fid) * 7919 + 17)) | 0 };
      const random = () => nextRandom(dice as Parameters<typeof nextRandom>[0]);
      for (const u of this.engine.unitsOf(fid).filter((x) => x.kind === "scout")) {
        this.addCaptain(f, u, random);
        for (const role of ["tank", "healer", "dps", "dps"] as const) this.addHero(f, role, 1, random, u.id).unit = u.id;
      }
      this.refreshOffers(f, random);
      this.renew(f);
    }
  }

  /** Brings a save up to today's content: scouts from before the classes get one, known towns show their dungeons. */
  private renew(f: FactionState) {
    const d = f.delves!;
    for (const h of [...d.heroes, ...d.offers.map((o) => o.hero)]) {
      h.race ??= this.folk(f.id);
      if (this.specById.has(h.spec)) continue;
      const fits = this.def!.specs.filter((s) => s.role === h.role && this.raceById.get(h.race!)?.classes.includes(s.class));
      h.spec = fits[h.id % fits.length].id;
    }
    for (const x of this.engine.wilds.dungeons) if (f.surveyed.includes(x.city)) d.places[x.id] ??= { ready: 0, cleared: 0 };
  }

  /** The people a realm is made of. */
  folk(faction: Id): Id {
    const named = (this.engine.scenario.factions.find((x) => x.id === faction) as { race?: Id } | undefined)?.race;
    return [named, this.def?.folk[faction]].find((r) => r && this.raceById.has(r)) ?? "human";
  }

  // ------------------------------------------------------------- queries

  of(faction: Id): FactionDelves | undefined {
    return this.engine.state.factions[faction]?.delves;
  }

  hero(faction: Id, id: number) {
    return this.of(faction)?.heroes.find((h) => h.id === id);
  }

  party(faction: Id, unit: number): Hero[] {
    const order = (h: Hero) => HERO_ROLES.indexOf(h.role);
    return (this.of(faction)?.heroes ?? []).filter((h) => h.unit === unit).sort((a, b) => order(a) - order(b) || a.id - b.id);
  }

  run(faction: Id, unit: number): DelveRun | undefined {
    return this.of(faction)?.runs.find((r) => r.unit === unit);
  }

  /** Roles the party still lacks, one entry per free place. */
  missing(faction: Id, unit: number): HeroRole[] {
    const party = this.party(faction, unit);
    return HERO_ROLES.flatMap((role) => Array<HeroRole>(Math.max(0, PARTY[role] - party.filter((h) => h.role === role).length)).fill(role));
  }

  /** Why the party takes no other orders now, if it does not. */
  busy(u: Unit): string | undefined {
    if (u.rest) return `Drużyna leczy rany jeszcze ${u.rest} dni.`;
    if (this.run(u.faction, u.id)?.phase === "inside") return "Drużyna jest w dungeonie.";
    // A party works only when all five are there.
    if (u.kind === "scout" && this.of(u.faction)) {
      const lacks = this.missing(u.faction, u.id);
      if (lacks.length) return `Drużyna musi mieć 5 osób. Brakuje: ${lacks.map((r) => ROLE_NAMES[r]).join(", ")}.`;
    }
    return undefined;
  }

  dungeon(id: Id): DungeonDef | undefined {
    return this.engine.wilds.dungeons.find((d) => d.id === id);
  }

  /** Dungeons the faction has found, easiest first. */
  found(faction: Id): DungeonDef[] {
    const places = this.of(faction)?.places ?? {};
    return this.engine.wilds.dungeons.filter((d) => places[d.id]).sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
  }

  /** Days until the faction may enter again. */
  readyIn(faction: Id, dungeon: Id): number {
    return Math.max(0, (this.of(faction)?.places[dungeon]?.ready ?? 0) - this.engine.state.tick);
  }

  heroStats(hero: Hero): Record<Stat, number> {
    const out = this.ownStats(hero.spec, hero.level);
    for (const id of Object.values(hero.gear)) for (const [k, v] of Object.entries(this.itemById.get(id!)?.stats ?? {})) out[k as Stat] += v;
    return out;
  }

  private ownStats(spec: Id, level: number): Record<Stat, number> {
    const share = this.specById.get(spec)?.stats ?? {};
    return Object.fromEntries(STATS.map((s) => [s, Math.round(heroPoints(level) * (share[s] ?? 0.04))])) as Record<Stat, number>;
  }

  /** "krasnolud paladyn, obrońca" */
  title(hero: Hero): string {
    return `${this.raceById.get(hero.race ?? "")?.name ?? ""} ${this.classOf(hero)?.name.toLowerCase() ?? ""}, ${ROLE_NAMES[hero.role]}`.trim();
  }

  /** One number for a hero, for lists: the sum of its stats. */
  heroPower(hero: Hero): number {
    return Object.values(this.heroStats(hero)).reduce((a, v) => a + v, 0);
  }

  skills(party: readonly Hero[]): Record<Skill, number> & { vigor: number } {
    const out = this.measure(party.map((h) => ({ role: h.role, stats: this.heroStats(h) })));
    for (const s of SKILLS) out[s] *= 1 + this.classEdge(party, s);
    return out;
  }

  classOf(hero: Hero): HeroClassDef | undefined {
    return this.classById.get(this.specById.get(hero.spec)?.class ?? "");
  }

  /** What the classes of the party add to one skill (or take away), as a share. */
  classEdge(party: readonly Hero[], skill: Skill): number {
    const edge = this.def?.rules.classEdge ?? 0;
    return party.reduce((a, h) => {
      const c = this.classOf(h);
      return a + (c?.strong.includes(skill) ? edge : 0) - (c?.weak.includes(skill) ? edge : 0);
    }, 0);
  }

  /** Classes that feel at home in the place, and those that dread it. Each class counts once. */
  placeEdge(party: readonly Hero[], tags: readonly Id[]): { chance: number; home: HeroClassDef[]; dread: HeroClassDef[] } {
    const classes = [...new Set(party.map((h) => this.classOf(h)))].filter((c): c is HeroClassDef => !!c);
    const home = classes.filter((c) => tags.includes(c.home)), dread = classes.filter((c) => tags.includes(c.dread));
    return { chance: (home.length - dread.length) * (this.def?.rules.placeEdge ?? 0), home, dread };
  }

  /** The party's perk of this kind, if one of its classes has it. */
  private perk(party: readonly Hero[], kind: PerkKind) {
    return party.map((h) => this.classOf(h)?.perk).find((p) => p?.kind === kind);
  }

  /** What the party has against what the place expects, skill by skill; 1 = just right. */
  private ratios(party: readonly Hero[], level: number): Record<Skill, number> {
    const have = this.skills(party), par = this.par(level);
    const out = Object.fromEntries(SKILLS.map((s) => [s, par[s] > 0 ? have[s] / par[s] : 1])) as Record<Skill, number>;
    const adapt = this.perk(party, "adapt");
    if (adapt) out[SKILLS.reduce((a, s) => (out[s] < out[a] ? s : a))] *= 1 + (adapt.amount ?? 0);
    return out;
  }

  private measure(members: { role: HeroRole; stats: Record<Stat, number> }[]) {
    const sum = (f: (m: (typeof members)[number]) => number) => members.reduce((a, m) => a + f(m), 0);
    return {
      fight: sum((m) => m.stats.might * (m.role === "dps" ? 1 : 0.5)),
      guard: sum((m) => (m.stats.armor + m.stats.vigor) * (m.role === "tank" ? 1 : 0.2)),
      mend: sum((m) => m.stats.mending),
      sneak: sum((m) => m.stats.cunning),
      lore: sum((m) => m.stats.lore),
      vigor: sum((m) => m.stats.vigor),
    };
  }

  /**
   * What a dungeon of this level expects: a party of the same level in average gear of the
   * same level. Measured from the content itself, so new gear never needs new difficulty numbers.
   */
  par(level: number): Record<Skill, number> & { vigor: number } {
    const known = this.pars.get(level);
    if (known) return known;
    const near = (this.def?.items ?? []).filter((i) => !i.dungeon && i.level <= level + 1 && i.level >= level - 5);
    // Beginners are not expected to have something in every slot yet.
    const worn = Math.min(1, 0.55 + level * 0.05);
    const members = (["tank", "healer", "dps", "dps", "dps"] as const).map((role) => {
      const specs = (this.def?.specs ?? []).filter((s) => s.role === role);
      const stats = Object.fromEntries(STATS.map((s) => [s, specs.reduce((a, x) => a + this.ownStats(x.id, level)[s], 0) / Math.max(1, specs.length)])) as Record<Stat, number>;
      const gear = near.filter((i) => i.role === role);
      for (const slot of SLOTS) {
        const options = gear.filter((i) => i.slot === slot);
        for (const i of options) for (const [k, v] of Object.entries(i.stats)) stats[k as Stat] += (v * worn) / options.length;
      }
      return { role, stats };
    });
    const par = this.measure(members);
    // Legendary places ask for more than their level: the finest finds of the earlier ones.
    const steep = 1 + Math.max(0, level - 25) * 0.04;
    for (const k of Object.keys(par) as (keyof typeof par)[]) par[k] *= steep;
    this.pars.set(level, par);
    return par;
  }

  /** Chance of one check for a party in this dungeon. */
  chance(party: readonly Hero[], d: Pick<DungeonDef, "level" | "tags">, choice: StoryChoice<DelveEffect>): number {
    if (!choice.check) return 1;
    const ease = (choice.check.ease ?? 0) + this.placeEdge(party, d.tags).chance;
    return checkChance(this.ratios(party, d.level)[choice.check.skill as Skill], 1, { ...choice.check, ease });
  }

  /** Chance of an average check there: how hard the dungeon is for this very party. */
  outlook(party: readonly Hero[], d: Pick<DungeonDef, "level" | "tags">): number {
    const ratios = this.ratios(party, d.level), ease = this.placeEdge(party, d.tags).chance;
    return SKILLS.reduce((a, s) => a + checkChance(ratios[s], 1, { ease }), 0) / SKILLS.length;
  }

  /** Every story that can happen in a dungeon: its own scenes and those of the shared pool. */
  book(d: DungeonDef): StoryBook<DelveEffect> {
    let book = this.books.get(d.id);
    if (!book) this.books.set(d.id, (book = new StoryBook([...d.stages.map((s) => sceneStory(d, s)), ...(this.def?.stories ?? [])])));
    return book;
  }

  /** The story waiting for a decision, with the open choices and their chances. */
  waiting(faction: Id, unit: number) {
    const run = this.run(faction, unit);
    const d = run && this.dungeon(run.dungeon);
    if (!run?.story || !d) return undefined;
    const story = this.book(d).byId.get(run.story);
    if (!story) return undefined;
    const party = this.party(faction, unit);
    return { run, dungeon: d, story, choices: this.book(d).choices(story, this.context(d, run)).map(({ index, choice }) => ({ index, choice, chance: this.chance(party, d, choice) })) };
  }

  private context(d: DungeonDef, run: DelveRun) {
    return { scope: d.id, tags: [...d.tags, ...run.flags], numbers: { level: d.level }, told: run.told };
  }

  itemName(id: Id): string {
    return this.itemById.get(id)?.name ?? id;
  }

  itemValue(id: Id): number {
    const i = this.itemById.get(id);
    return i ? Math.round((6 + i.level * 2.5) * RARITY_VALUE[i.rarity]) : 0;
  }

  // ------------------------------------------------------------- checks

  canDelve(faction: Id, dungeonId: Id, unit?: number): CommandResult & { unit?: Unit } {
    const e = this.engine;
    const d = this.dungeon(dungeonId);
    const place = this.of(faction)?.places[dungeonId];
    if (!d || !place) return { ok: false, reason: "Nie odkryto tego dungeonu." };
    const wait = this.readyIn(faction, dungeonId);
    if (wait) return { ok: false, reason: `Można tu wrócić za ${wait} dni.` };
    if (this.of(faction)!.runs.some((r) => r.dungeon === dungeonId)) return { ok: false, reason: "Twoja drużyna już się tym zajmuje." };
    const gate = this.gate(faction, d);
    if (!gate.ok) return gate;
    const scouts = e.unitsOf(faction).filter((u) => u.kind === "scout" && (unit === undefined || u.id === unit));
    if (!scouts.length) return { ok: false, reason: "Brak drużyny zwiadowców." };
    let why = "Brak wolnej drużyny.", best: Unit | undefined, days = Infinity;
    for (const u of scouts) {
      const busy = this.busy(u) ?? (this.run(faction, u.id) ? "Drużyna jest w drodze do innego dungeonu." : undefined);
      if (busy) {
        why = busy;
        continue;
      }
      const from = u.leg?.to ?? u.at;
      const way = from === d.city ? 0 : e.borders.path(u, from, d.city)?.days;
      if (way === undefined) why = "Żadna droga tam nie prowadzi.";
      else if (way < days) (best = u), (days = way);
    }
    return best ? { ok: true, unit: best } : { ok: false, reason: why };
  }

  /** Whose dungeon it is: free ground is open to all, a held town only to its owner, or to the realm it lent its entries to. */
  private gate(faction: Id, d: DungeonDef): CommandResult {
    const loan = this.loan(d.id);
    if (loan) return loan.to === faction ? { ok: true } : { ok: false, reason: `Wejścia odstąpiono: ${this.name(loan.to)} (zostało ${loan.entries}).` };
    const owner = this.engine.ownerOf(d.city);
    return !owner || owner === faction ? { ok: true } : { ok: false, reason: `Dungeon należy do: ${this.name(owner)}.` };
  }

  private name(faction: Id) {
    return this.engine.scenario.factions.find((f) => f.id === faction)?.name ?? faction;
  }

  // ------------------------------------------------------------- loans of access and gear (trade)

  loan(dungeon: Id): DelveLoan | undefined {
    return this.engine.state.delveLoans?.find((l) => l.dungeon === dungeon);
  }

  /** Entries to a dungeon at this town that are sold and not used yet. */
  loanAt(city: Id): DelveLoan | undefined {
    const d = this.engine.wilds.dungeonAt(city);
    return d && this.loan(d.id);
  }

  /** Dungeons a realm may lend: found ones in its own towns, not lent already. */
  lendable(faction: Id): Id[] {
    return this.found(faction).filter((d) => this.engine.ownerOf(d.city) === faction && !this.loan(d.id)).map((d) => d.id);
  }

  canLend(from: Id, to: Id, dungeon: Id): CommandResult {
    const d = this.dungeon(dungeon);
    if (!d || !this.of(from) || !this.of(to) || from === to) return { ok: false, reason: "Nie można odstąpić tego dungeonu." };
    if (this.engine.ownerOf(d.city) !== from) return { ok: false, reason: `${d.name} nie leży na ziemiach: ${this.name(from)}.` };
    if (this.loan(dungeon)) return { ok: false, reason: "Wejścia do tego dungeonu są już odstąpione." };
    if (this.of(from)!.runs.some((r) => r.dungeon === dungeon)) return { ok: false, reason: "Drużyna właściciela jest właśnie na wyprawie do tego dungeonu." };
    return { ok: true };
  }

  /** Gives another realm a number of entries. Until they are used the owner stays out. */
  lend(from: Id, to: Id, dungeon: Id, entries: number): boolean {
    if (!this.canLend(from, to, dungeon).ok || !(entries >= 1)) return false;
    (this.engine.state.delveLoans ??= []).push({ dungeon, from, to, entries: Math.floor(entries), monthsLeft: LOAN_MONTHS });
    // The buyer learns where it is.
    this.of(to)!.places[dungeon] ??= { ready: 0, cleared: 0 };
    return true;
  }

  /** Gold a number of entries is worth. */
  accessValue(dungeon: Id, entries: number): number {
    return Math.round((this.dungeon(dungeon)?.value ?? 0) * entries);
  }

  /** Copies of gear nobody wears, by item id. */
  spareItems(faction: Id): Record<Id, number> {
    return this.of(faction)?.spare ?? {};
  }

  /** Loans end when a party used the last entry, when time runs out, or when the ground they stand on is gone. */
  private endLoans() {
    const e = this.engine;
    if (!e.state.delveLoans?.length) return;
    e.state.delveLoans = e.state.delveLoans.filter((l) => {
      const d = this.dungeon(l.dungeon);
      return !!d && l.entries > 0 && l.monthsLeft > 0 && e.ownerOf(d.city) === l.from && !e.diplomacy.atWar(l.from, l.to);
    });
  }

  /** A gift of scout gear (monsters, ships): lands in the armoury. Levels 1..30. */
  grantItem(faction: Id, want: { level: number; slot?: Slot; rarity?: GearDef["rarity"] }): { id: Id; name: string } | undefined {
    const own = this.of(faction);
    if (!own || !this.def) return undefined;
    const fits = this.def.items.filter((i) => (!want.slot || i.slot === want.slot) && (!want.rarity || i.rarity === want.rarity));
    // The best pieces are finds of single dungeons; a gift may still be one of them.
    let pool = fits.filter((i) => !i.dungeon);
    if (!pool.length) pool = fits;
    const gap = Math.min(...pool.map((i) => Math.abs(i.level - want.level)));
    pool = pool.filter((i) => Math.abs(i.level - want.level) <= Math.max(2, gap));
    if (!pool.length) return undefined;
    const item = pickWeighted(pool.map((x) => ({ x, weight: RARITY_WEIGHT[x.rarity] * (own.spare[x.id] ? 0.3 : 1) })), this.random).x;
    own.spare[item.id] = (own.spare[item.id] ?? 0) + 1;
    return { id: item.id, name: item.name };
  }

  /** Someone joins the realm's scouts: into a party with a free place at home, else into reserve. */
  grantScout(faction: Id, want: { role?: HeroRole; level: number; name?: string }): { name: string } | undefined {
    const f = this.engine.state.factions[faction];
    if (!f?.delves || !this.def) return undefined;
    const h = this.addHero(f, want.role ?? this.neededRole(f), Math.max(1, Math.round(want.level)), this.random);
    if (want.name) h.name = want.name;
    this.settle(f, h);
    return { name: h.name };
  }

  canAssign(faction: Id, heroId: number, unitId: number | null): CommandResult {
    const h = this.hero(faction, heroId);
    if (!h) return { ok: false, reason: "Nie ma takiego zwiadowcy." };
    if (h.leader !== undefined) return { ok: false, reason: "Kapitan prowadzi swoją drużynę i zostaje z nią." };
    for (const id of [h.unit, unitId ?? undefined]) {
      if (id === undefined) continue;
      const u = this.engine.state.units.find((x) => x.id === id && x.faction === faction && x.kind === "scout");
      if (!u) return NO;
      if (this.run(faction, id) || u.rest || u.leg || u.route.length || this.engine.ownerOf(u.at) !== faction) return { ok: false, reason: "Skład zmienisz, gdy drużyna stoi we własnym mieście i nie leczy ran." };
    }
    if (unitId !== null && unitId !== h.unit && !this.missing(faction, unitId).includes(h.role)) return { ok: false, reason: `W drużynie nie ma miejsca dla roli: ${ROLE_NAMES[h.role]}.` };
    return { ok: true };
  }

  canHire(faction: Id, heroId: number): CommandResult {
    const f = this.engine.state.factions[faction];
    const offer = f?.delves?.offers.find((o) => o.hero.id === heroId);
    if (!offer) return { ok: false, reason: "Ten zwiadowca już odszedł." };
    if (!this.engine.trainingCity(faction, "scout")) return { ok: false, reason: "Potrzebna Chata zwiadowców." };
    return canAfford(f.resources, offer.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  // ------------------------------------------------------------- orders

  apply(cmd: DelveCommand): CommandResult {
    const e = this.engine;
    const f = e.state.factions[cmd.faction];
    const own = f?.delves;
    if (!this.def || !own) return { ok: false, reason: "Dungeony są niedostępne." };
    switch (cmd.type) {
      case "delve": {
        const r = this.canDelve(cmd.faction, cmd.dungeon, cmd.unit);
        if (!r.ok || !r.unit) return { ok: false, reason: r.reason };
        const d = this.dungeon(cmd.dungeon)!;
        own.runs.push({ dungeon: d.id, unit: r.unit.id, phase: "travel", auto: cmd.auto, step: 0, chain: 0, daysLeft: 0, condition: 100, haul: {}, items: [], xp: 0, told: [], flags: [], log: [] });
        if (r.unit.leg || r.unit.at !== d.city) e.orderMove(r.unit, d.city);
        return { ok: true };
      }
      case "delveChoose": {
        const run = this.run(cmd.faction, cmd.unit);
        if (!run?.story) return { ok: false, reason: "Nic nie czeka na decyzję." };
        if (cmd.choice === null) {
          this.finish(f, run, "retreat");
          return { ok: true };
        }
        const open = this.waiting(cmd.faction, cmd.unit)?.choices.find((c) => c.index === cmd.choice);
        if (!open) return { ok: false, reason: "Nie można tego wybrać." };
        this.choose(f, run, open.choice, open.chance);
        return { ok: true };
      }
      case "delveAuto": {
        const run = this.run(cmd.faction, cmd.unit);
        if (!run) return NO;
        run.auto = cmd.auto;
        delete run.last;
        if (cmd.auto && run.story) this.decide(f, run);
        return { ok: true };
      }
      case "delveSeen": {
        const run = this.run(cmd.faction, cmd.unit);
        if (run) delete run.last;
        return { ok: true };
      }
      case "hireHero": {
        const r = this.canHire(cmd.faction, cmd.hero);
        if (!r.ok) return r;
        const i = own.offers.findIndex((o) => o.hero.id === cmd.hero);
        const [offer] = own.offers.splice(i, 1);
        addBag(f.resources, offer.cost, -1);
        own.heroes.push(offer.hero);
        this.settle(f, offer.hero);
        e.log(f.id, `Zatrudniono zwiadowcę: ${offer.hero.name} (${this.title(offer.hero)}, poziom ${offer.hero.level}).`);
        return r;
      }
      case "assignHero": {
        const r = this.canAssign(cmd.faction, cmd.hero, cmd.unit);
        if (!r.ok) return r;
        const h = this.hero(cmd.faction, cmd.hero)!;
        if (cmd.unit === null) delete h.unit;
        else h.unit = cmd.unit;
        return r;
      }
      case "equipHero": {
        const h = this.hero(cmd.faction, cmd.hero);
        if (!h) return { ok: false, reason: "Nie ma takiego zwiadowcy." };
        const item = cmd.item === null ? undefined : this.itemById.get(cmd.item);
        if (cmd.item !== null) {
          if (!item || !own.spare[cmd.item]) return { ok: false, reason: "Nie masz tego przedmiotu w zbrojowni." };
          if (item.slot !== cmd.slot || item.role !== h.role) return { ok: false, reason: "Ten zwiadowca nie użyje tego przedmiotu." };
        }
        this.wear(own, h, cmd.slot, item?.id);
        return { ok: true };
      }
      case "equipParty": {
        for (const h of this.party(cmd.faction, cmd.unit)) this.wearBest(own, h);
        return { ok: true };
      }
    }
  }

  private wear(own: FactionDelves, h: Hero, slot: Slot, item?: Id) {
    const old = h.gear[slot];
    if (item) this.takeSpare(own, item, 1);
    if (old) own.spare[old] = (own.spare[old] ?? 0) + 1;
    if (item) h.gear[slot] = item;
    else delete h.gear[slot];
  }

  private takeSpare(own: FactionDelves, item: Id, count: number) {
    if ((own.spare[item] ?? 0) <= count) delete own.spare[item];
    else own.spare[item] -= count;
  }

  /** Swaps in every spare piece that is stronger than the one worn. */
  private wearBest(own: FactionDelves, h: Hero) {
    const total = (id?: Id) => Object.values(this.itemById.get(id ?? "")?.stats ?? {}).reduce((a, v) => a + v, 0);
    for (const slot of SLOTS) {
      const best = Object.keys(own.spare).filter((id) => this.itemById.get(id)?.slot === slot && this.itemById.get(id)?.role === h.role)
        .sort((a, b) => total(b) - total(a) || a.localeCompare(b))[0];
      if (best && total(best) > total(h.gear[slot])) this.wear(own, h, slot, best);
    }
  }

  /** Hands spare gear to another realm (trade). */
  moveItem(from: Id, to: Id, item: Id, count: number): boolean {
    const a = this.of(from), b = this.of(to);
    if (!a || !b || count < 1 || (a.spare[item] ?? 0) < count) return false;
    this.takeSpare(a, item, count);
    b.spare[item] = (b.spare[item] ?? 0) + count;
    return true;
  }

  // ------------------------------------------------------------- hooks

  /** A dungeon there becomes known, without a word to the player. */
  reveal(f: FactionState, city: Id) {
    const d = this.engine.wilds.dungeonAt(city);
    if (d && f.delves) f.delves.places[d.id] ??= { ready: 0, cleared: 0 };
  }

  /** Scouts surveyed a place with a dungeon. Returns text for the log. */
  onSurvey(f: FactionState, city: Id): string {
    const d = this.engine.wilds.dungeonAt(city);
    if (!d || !f.delves || f.delves.places[d.id]) return "";
    f.delves.places[d.id] = { ready: 0, cleared: 0 };
    this.engine.wilds.notify(f, { title: `Odkryto dungeon: ${d.name}`, text: d.description, lines: [`Zalecany poziom drużyny: ${d.level}.`, `Wydarzeń na wyprawę: ${d.stories}.`, "Wyprawę wyślesz z panelu Dungeony."], city, button: "Zbadamy go" });
    return ` Odkryto dungeon: ${d.name}.`;
  }

  /** A new scout party was raised: its captain is its first member, the rest has to be hired or found. */
  onRaised(u: Unit) {
    const f = this.engine.state.factions[u.faction];
    if (!f.delves) return;
    this.addCaptain(f, u, this.random);
    // Those waiting in reserve take the free places.
    for (const h of f.delves.heroes) if (h.unit === undefined && this.canAssign(f.id, h.id, u.id).ok) h.unit = u.id;
  }

  daily() {
    const e = this.engine;
    if (!this.def) return;
    for (const u of e.state.units) if (u.rest && --u.rest <= 0) delete u.rest;
    for (const fid of e.state.factionOrder) {
      const f = e.state.factions[fid];
      for (const run of [...(f.delves?.runs ?? [])]) this.advance(f, run);
    }
  }

  monthly() {
    for (const l of this.engine.state.delveLoans ?? []) l.monthsLeft--;
    this.endLoans();
    if (!this.def || (this.engine.state.date.month - 1) % 3) return;
    for (const fid of this.engine.state.factionOrder) this.refreshOffers(this.engine.state.factions[fid], this.random);
  }

  private advance(f: FactionState, run: DelveRun) {
    const e = this.engine;
    const u = e.state.units.find((x) => x.id === run.unit);
    const d = this.dungeon(run.dungeon);
    if (!u || !d) {
      f.delves!.runs = f.delves!.runs.filter((r) => r !== run);
      return;
    }
    if (run.phase === "travel") {
      if (u.leg || u.route.length) return;
      const gate = u.at === d.city ? this.gate(f.id, d) : undefined;
      if (!gate?.ok) {
        // Stopped on the way, or the place is closed now.
        f.delves!.runs = f.delves!.runs.filter((r) => r !== run);
        if (gate) e.wilds.notify(f, { title: `${d.name}: wejście zamknięte`, text: "Drużyna dotarła na miejsce, ale nikt jej nie wpuści.", lines: [gate.reason ?? ""], city: d.city });
        return;
      }
      const loan = this.loan(d.id);
      if (loan) {
        loan.entries--;
        this.endLoans();
      }
      run.phase = "inside";
      run.daysLeft = this.pause();
      e.log(f.id, `${u.name} schodzą do dungeonu ${d.name}.`, e.regionOf(d.city));
      return;
    }
    if (run.story) {
      if (run.auto || f.id !== e.state.player) this.decide(f, run);
      return;
    }
    if (--run.daysLeft > 0) return;
    const ctx = this.context(d, run);
    const book = this.book(d);
    const last = run.step >= d.stories - 1;
    const story = (last ? book.draw({ ...ctx, finale: true }, f.delves!.told, this.random) : undefined) ?? book.draw(ctx, f.delves!.told, this.random);
    if (!story) return this.finish(f, run, "done");
    run.step++;
    run.chain = 0;
    this.tell(f, run, story.id);
  }

  private tell(f: FactionState, run: DelveRun, story: Id) {
    run.story = story;
    run.told.push(story);
    if (run.auto || f.id !== this.engine.state.player) this.decide(f, run);
  }

  /** The captain decides: the likeliest choice, or home when the party is in a bad way. */
  private decide(f: FactionState, run: DelveRun) {
    const w = this.waiting(f.id, run.unit);
    if (!w) return this.finish(f, run, "retreat");
    const party = this.party(f.id, run.unit);
    // Safe choices often give nothing, so the captain dares a check that is likely enough.
    const daring = w.choices.filter((c) => c.choice.check && c.chance >= 0.5).sort((a, b) => b.chance - a.chance)[0];
    const index = run.condition < AUTO_CONDITION ? undefined
      : daring?.index ?? this.book(w.dungeon).pick(w.story, this.context(w.dungeon, run), (c) => this.chance(party, w.dungeon, c), AUTO_CHANCE);
    const open = w.choices.find((c) => c.index === index);
    if (!open) return this.finish(f, run, "retreat");
    this.choose(f, run, open.choice, open.chance);
  }

  private choose(f: FactionState, run: DelveRun, choice: StoryChoice<DelveEffect>, chance: number) {
    const d = this.dungeon(run.dungeon)!;
    const story = this.book(d).byId.get(run.story!)!;
    const party = this.party(f.id, run.unit);
    /** Spends a once-per-run perk, if somebody has it. */
    const spend = (kind: PerkKind) => {
      const p = this.perk(party, kind);
      if (!p || run.used?.includes(kind)) return undefined;
      (run.used ??= []).push(kind);
      return p;
    };
    const roll = () => this.book(d).resolve(choice, chance, this.random, { level: d.level });
    let { success, outcome } = roll();
    const again = !success && choice.check ? spend("reroll") : undefined;
    if (again) ({ success, outcome } = roll());
    delete run.story;
    run.flags.push(...(outcome.flags ?? []));
    const lines = this.applyEffects(f, run, d, story, outcome.effects ?? []);
    if (again) lines.unshift(`${again.name}: próba powtórzona`);
    run.xp += Math.round(storyXp(d.level) * (success ? 1 : 0.5));
    const mend = this.skills(this.party(f.id, run.unit)).mend / Math.max(1, this.par(d.level).mend);
    const stand = run.condition <= 0 ? spend("laststand") : undefined;
    if (stand) {
      run.condition = stand.amount ?? 1;
      lines.push(`${stand.name}: drużyna wciąż stoi`);
    }
    const saved = run.condition > 0 && run.condition < 40 ? spend("rescue") : undefined;
    if (saved) {
      run.condition += saved.amount ?? 0;
      lines.push(`${saved.name}: +${saved.amount} kondycji drużyny`);
    }
    if (run.condition > 0) run.condition = Math.min(100, run.condition + Math.round(4 * Math.min(1.5, mend)) + (this.perk(party, "mending")?.amount ?? 0));
    run.log.push({ title: story.title, success });
    run.last = { title: story.title, choice: choice.label, checked: !!choice.check, success, text: outcome.text, lines };
    if (run.condition <= 0) return this.finish(f, run, "defeat");
    if (outcome.end) return this.finish(f, run, "retreat");
    if (outcome.next && run.chain < (this.def?.rules.chainCap ?? 3)) {
      run.chain++;
      return this.tell(f, run, outcome.next);
    }
    if (run.step >= d.stories) return this.finish(f, run, story.finale && !success ? "retreat" : "done");
    run.daysLeft = this.pause();
  }

  private finish(f: FactionState, run: DelveRun, end: "done" | "retreat" | "defeat") {
    const e = this.engine;
    const own = f.delves!;
    const rules = this.def!.rules;
    const d = this.dungeon(run.dungeon)!;
    const u = e.state.units.find((x) => x.id === run.unit)!;
    own.runs = own.runs.filter((r) => r !== run);
    const place = (own.places[d.id] ??= { ready: 0, cleared: 0 });
    place.ready = e.state.tick + (end === "done" ? rules.readyDays.done + rules.readyDays.donePerLevel * d.level : rules.readyDays.early);
    if (end === "done") {
      place.cleared++;
      e.races.warpath.deed(f.id, "dungeon", d.city);
      run.xp += Math.round(storyXp(d.level) * d.stories * 0.5);
    }
    const party = this.party(f.id, u.id);
    const trail = this.perk(party, "trail"), greed = this.perk(party, "gold"), pact = this.perk(party, "pact"), care = this.perk(party, "recovery");
    if (trail) place.ready = e.state.tick + Math.round((place.ready - e.state.tick) * (1 - (trail.amount ?? 0)));
    const lines: string[] = [];
    if (run.last) lines.push(`Ostatnie wydarzenie „${run.last.title}”: ${run.last.text}`);
    if (end === "defeat") {
      u.rest = Math.round((rules.restDays.base + rules.restDays.perLevel * d.level) * (1 - (care?.amount ?? 0)));
      if (!pact) for (const k of Object.keys(run.haul)) run.haul[k] = Math.floor((run.haul[k] ?? 0) / 2);
      lines.push(`Drużyna leczy rany przez ${u.rest} dni${care ? ` (${care.name})` : ""}. ${pact ? `${pact.name}: zapasy z wyprawy ocalały, tak jak cały sprzęt.` : "Połowa zapasów z wyprawy przepadła, ale cały sprzęt ocalał."}`);
    }
    for (const k of Object.keys(run.haul)) run.haul[k] = Math.round((run.haul[k] ?? 0) * (1 + (pact?.amount ?? 0) + (k === "gold" ? greed?.amount ?? 0 : 0)));
    addBag(f.resources, run.haul);
    lines.push(...e.wilds.bagText(run.haul));
    for (const id of run.items) {
      own.spare[id] = (own.spare[id] ?? 0) + 1;
      lines.push(`Zdobyto: ${this.itemById.get(id)?.name ?? id}`);
    }
    lines.push(...this.gainXp(f, run, d.level));
    const leader = e.unitLeader(u);
    if (leader) leader.xp = (leader.xp ?? 0) + run.step * 2;
    const title = { done: `${d.name}: wyprawa zakończona`, retreat: `${d.name}: drużyna wraca`, defeat: `${d.name}: porażka` }[end];
    const text = {
      done: `${u.name} przeszli cały dungeon i wychodzą na światło dzienne.`,
      retreat: `${u.name} zawracają, zanim będzie za późno. Wszystko, co znaleźli, niosą ze sobą.`,
      defeat: `${u.name} wracają pobici, niosąc się nawzajem. Wszyscy żyją.`,
    }[end];
    e.log(f.id, `${title}.`, e.regionOf(d.city));
    e.wilds.notify(f, { title, text, lines: [...lines, `Dungeon będzie znów dostępny za ${this.readyIn(f.id, d.id)} dni.`], city: d.city });
    if (f.id !== e.state.player) for (const h of this.party(f.id, u.id)) this.wearBest(own, h);
  }

  private gainXp(f: FactionState, run: DelveRun, level: number): string[] {
    const cap = this.def!.rules.maxLevel;
    const lines = [`+${run.xp} doświadczenia dla każdego`];
    for (const h of this.party(f.id, run.unit)) {
      if (h.level >= cap) continue;
      // Veterans learn little in places far below them.
      const over = h.level - level;
      h.xp += Math.round(run.xp * (over <= 3 ? 1 : Math.max(0.1, 1 - (over - 3) * 0.2)));
      const before = h.level;
      while (h.level < cap && h.xp >= xpToNext(h.level)) h.xp -= xpToNext(h.level++);
      if (h.level >= cap) h.xp = 0;
      if (h.level > before) lines.push(`${h.name}: poziom ${h.level}!`);
    }
    return lines;
  }

  private applyEffects(f: FactionState, run: DelveRun, d: DungeonDef, story: DelveStory, effects: DelveEffect[]): string[] {
    const e = this.engine;
    const lines: string[] = [];
    const place = f.delves!.places[d.id];
    const bring = (bag: ResourceBag, mul: number) => {
      const got = Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, Math.round((v ?? 0) * mul)]));
      addBag(run.haul as Record<Id, number>, got);
      lines.push(...e.wilds.bagText(got));
    };
    const party = e.state.units.find((u) => u.id === run.unit);
    // A deposit, a bonus or a technology from a dungeon's scene is a find: it is there only once.
    const first = !place.finds?.includes(story.id);
    const isFind = (fx: DelveEffect): fx is WildEffect => fx.kind === "deposit" || fx.kind === "modifier" || fx.kind === "tech";
    for (const fx of effects) {
      if (fx.kind === "resources") bring(fx.bag, 1);
      else if (fx.kind === "spoils") bring(fx.bag, 1 + d.level / 6);
      else if (fx.kind === "xp") run.xp += fx.amount;
      else if (isFind(fx)) {
        if (first) lines.push(...e.wilds.applyEffects(f, [fx], d.city, party));
        else bring({ gold: 12 }, 1 + d.level / 6);
      } else if (fx.kind === "wounds") {
        const tough = this.par(d.level).vigor / Math.max(1, this.skills(this.party(f.id, run.unit)).vigor);
        const loss = Math.round(fx.amount * Math.max(0.6, Math.min(1.6, tough)));
        run.condition = Math.max(0, run.condition - loss);
        lines.push(`-${loss} kondycji drużyny`);
      } else if (fx.kind === "heal") {
        run.condition = Math.min(100, run.condition + fx.amount);
        lines.push(`+${fx.amount} kondycji drużyny`);
      } else if (fx.kind === "gear") {
        const item = this.rollItem(f, d, fx.quality);
        if (item) {
          run.items.push(item.id);
          lines.push(`Zdobyto: ${item.name}`);
        }
      } else if (fx.kind === "scout") {
        const h = this.addHero(f, this.neededRole(f), Math.max(1, d.level - 1), this.random);
        this.settle(f, h);
        lines.push(`Dołącza zwiadowca: ${h.name} (${this.title(h)}, poziom ${h.level})`);
      } else if (fx.kind === "general") {
        const name = this.freeName(f, this.random);
        const xp = [0, 12, 30, 54, 84][Math.min(4, Math.floor(d.level / 7))];
        f.leaders.push({ id: e.state.nextId++, name, career: "marshal", trait: this.random() < 0.5 ? "drillmaster" : "recruiter", birthYear: e.state.date.year - 28 - Math.floor(this.random() * 20), xp });
        lines.push(`Dołącza generał: ${name} (poziom ${leaderRank({ xp }).level})`);
      }
    }
    if (effects.some(isFind)) (place.finds ??= []).includes(story.id) || place.finds!.push(story.id);
    return lines;
  }

  /** Gear fit for the dungeon: pieces the realm does not own yet come up much more often. */
  private rollItem(f: FactionState, d: DungeonDef, quality?: "fine" | "unique"): GearDef | undefined {
    const own = f.delves!;
    const has = new Set([...Object.keys(own.spare), ...own.heroes.flatMap((h) => Object.values(h.gear)), ...own.runs.flatMap((r) => r.items)]);
    const local = this.def!.items.filter((i) => i.dungeon === d.id);
    const near = this.def!.items.filter((i) => !i.dungeon && i.level <= d.level + 2 && i.level >= d.level - 4);
    const good = quality === "fine" ? near.filter((i) => RARITIES.indexOf(i.rarity) >= 1) : near;
    const pool = quality === "unique" || (local.length && this.random() < 0.15) ? local : good;
    const list = pool.length ? pool : near;
    if (!list.length) return undefined;
    return pickWeighted(list.map((item) => ({ item, weight: RARITY_WEIGHT[item.rarity] * (has.has(item.id) ? 0.15 : 1) })), this.random).item;
  }

  // ------------------------------------------------------------- people

  private random = () => nextRandom(this.engine.state);

  private pause() {
    const [a, b] = this.def!.rules.storyDays;
    return a + Math.floor(this.random() * (b - a + 1));
  }

  /** `unit`: one of the first five of a party, all of the realm's own people and each of another class if possible. */
  private makeHero(f: FactionState, role: HeroRole, level: number, random: () => number, unit?: number): Hero {
    const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
    const teaches = (race: HeroRaceDef) => this.def!.specs.filter((s) => s.role === role && race.classes.includes(s.class));
    const own = this.raceById.get(this.folk(f.id))!;
    // Every third newcomer comes from a friendly people.
    const guests = own.allies.map((id) => this.raceById.get(id)!).filter((r) => teaches(r).length);
    const race = unit === undefined && guests.length && random() < 0.35 ? pick(guests) : own;
    const present = new Set(unit === undefined ? [] : this.party(f.id, unit).map((h) => this.classOf(h)?.id));
    const all = teaches(race), fresh = all.filter((s) => !present.has(s.class));
    const spec = pick(fresh.length ? fresh : all);
    const hero: Hero = { id: this.engine.state.nextId++, name: this.freeName(f, random, race.id), role, spec: spec.id, race: race.id, level: Math.min(level, this.def!.rules.maxLevel), xp: 0, gear: {} };
    // Nobody comes empty-handed: plain gear of their own level, in some of the slots.
    const plain = this.def!.items.filter((i) => i.role === role && !i.dungeon && i.level <= Math.max(1, level) && i.level > level - 4 && RARITIES.indexOf(i.rarity) <= 1);
    for (const slot of SLOTS) {
      const options = plain.filter((i) => i.slot === slot);
      if (options.length && (slot === "weapon" || slot === "chest" || random() < 0.55)) hero.gear[slot] = options[Math.floor(random() * options.length)].id;
    }
    return hero;
  }

  private addHero(f: FactionState, role: HeroRole, level: number, random: () => number, unit?: number) {
    const h = this.makeHero(f, role, level, random, unit);
    f.delves!.heroes.push(h);
    return h;
  }

  private addCaptain(f: FactionState, u: Unit, random: () => number) {
    const leader = this.engine.unitLeader(u);
    const h = this.addHero(f, "dps", leader ? 1 + (leaderRank(leader).level - 1) * 3 : 1, random, u.id);
    h.unit = u.id;
    if (leader) (h.name = leader.name), (h.leader = leader.id);
  }

  /** A newcomer takes a free place in a party that can receive people now, else waits in reserve. */
  private settle(f: FactionState, h: Hero) {
    const u = this.engine.unitsOf(f.id).find((x) => x.kind === "scout" && this.canAssign(f.id, h.id, x.id).ok);
    if (u) h.unit = u.id;
  }

  /** The role the realm is shortest of, over all its parties. */
  private neededRole(f: FactionState): HeroRole {
    const parties = Math.max(1, this.engine.unitsOf(f.id).filter((u) => u.kind === "scout").length);
    const lack = (role: HeroRole) => PARTY[role] * parties - f.delves!.heroes.filter((h) => h.role === role).length;
    const worst = Math.max(...HERO_ROLES.map(lack));
    const roles = HERO_ROLES.filter((r) => lack(r) === worst);
    return roles[Math.floor(this.random() * roles.length)];
  }

  private freeName(f: FactionState, random: () => number, race = this.folk(f.id)): string {
    const names = this.def!.names[race] ?? this.def!.names.default;
    const taken = new Set([...f.leaders.map((l) => l.name), ...f.delves!.heroes.map((h) => h.name), ...f.delves!.offers.map((o) => o.hero.name)]);
    const free = names.filter((n) => !taken.has(n));
    // Three Dunjas in one party would only confuse people.
    const firsts = new Set([...taken].map((n) => n.split(" ")[0]));
    const fresh = free.filter((n) => !firsts.has(n.split(" ")[0]));
    const list = fresh.length ? fresh : free.length ? free : names;
    return list[Math.floor(random() * list.length)];
  }

  /** People looking for work: one of each role first, near the level of the realm's own scouts. */
  private refreshOffers(f: FactionState, random: () => number) {
    if (!f?.delves) return;
    const { hire } = this.def!.rules;
    const own = f.delves.heroes;
    const level = own.length ? own.reduce((a, h) => a + h.level, 0) / own.length : 1;
    f.delves.offers = [];
    for (let i = 0; i < hire.offers; i++) {
      const hero = this.makeHero(f, HERO_ROLES[i % HERO_ROLES.length], Math.max(1, Math.round(level * (0.5 + random() * 0.45))), random);
      f.delves.offers.push({ hero, cost: { gold: hire.gold + hire.goldPerLevel * hero.level } });
    }
  }

  // ------------------------------------------------------------- AI

  /** A computer realm fills its parties and now and then sends one to the hardest dungeon it can manage. */
  aiTurn(fid: Id): boolean {
    const e = this.engine;
    const f = e.state.factions[fid];
    if (!f?.delves) return false;
    for (const u of e.unitsOf(fid)) {
      if (u.kind !== "scout" || u.rest || this.run(fid, u.id) || u.leg || u.route.length || u.survey) continue;
      const lacks = this.missing(fid, u.id);
      if (lacks.length) {
        const offer = f.delves.offers.find((o) => lacks.includes(o.hero.role));
        if (offer && (f.resources.gold ?? 0) > (offer.cost.gold ?? 0) * 2) this.apply({ type: "hireHero", faction: fid, hero: offer.hero.id });
        continue;
      }
      // Scouting the land comes first most months.
      if (this.random() > 0.3) continue;
      const party = this.party(fid, u.id);
      const goal = this.found(fid).reverse().find((d) =>
        this.outlook(party, d) >= 0.55 && this.canDelve(fid, d.id, u.id).ok && (u.at === d.city ? 0 : e.borders.path(u, u.at, d.city)?.days ?? Infinity) <= AI_DAYS);
      if (goal && this.apply({ type: "delve", faction: fid, dungeon: goal.id, unit: u.id, auto: true }).ok) return true;
    }
    return false;
  }
}

export const ROLE_NAMES: Record<HeroRole, string> = { tank: "obrońca", healer: "uzdrowiciel", dps: "napastnik" };
export const storyXp = (level: number) => 14 + 7 * level;

/** Which skills fit a scene, by the dungeon's phase: the way in, the middle, the depths. */
const WAYS: { skill: Skill; label: string }[] = [
  { skill: "sneak", label: "Zbadać to po cichu, krok za krokiem" },
  { skill: "lore", label: "Przyjrzeć się śladom i znakom, zanim ktoś czegoś dotknie" },
  { skill: "fight", label: "Wejść szybko, z bronią w ręku" },
  { skill: "guard", label: "Obrońca idzie przodem, reszta za tarczą" },
  { skill: "mend", label: "Najpierw opatrzyć ludzi, potem działać spokojnie" },
];
const WENT_WELL = [
  "Wszystko idzie po myśli drużyny. Co warto zabrać, trafia do juków.",
  "Kapitan kiwa głową: dobra robota. Nikt nie wraca z pustymi rękami.",
  "Udaje się bez jednego zbędnego słowa. Zapiski z tego miejsca zajmą całą stronę.",
  "Ryzyko się opłaca, a drużyna nabiera pewności siebie.",
];
const WENT_BADLY = [
  "Jeden fałszywy krok i wszystko wali się naraz. Drużyna wycofuje się poobijana.",
  "Ktoś tu na nich czekał. Udaje się odskoczyć, ale nie bez ran.",
  "Pośpiech mści się szybko. Trzeba opatrywać siniaki i zostawić znalezisko.",
  "Plan był dobry tylko na papierze. Drużyna traci siły i zapał.",
];

/** A dungeon's own scene (wilds.json) as a story with choices. Raid scenes close the expedition. */
export function sceneStory(d: DungeonDef, s: DigStageDef): DelveStory {
  let h = 7;
  for (const c of s.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const good = s.effects.filter((fx) => fx.kind !== "resources" || Object.values(fx.bag).some((v) => (v ?? 0) > 0));
  const hurt = 10 + s.phase * 3;
  if (s.raid) {
    const win: DelveEffect[] = [...good, { kind: "gear", quality: "unique" }, { kind: "gear", quality: "fine" }];
    const lose = (amount: number) => ({ text: "Przeciwnik jest za silny. Drużyna cofa się krok po kroku i zostawia mu pole.", effects: [{ kind: "wounds", amount }] as DelveEffect[] });
    return {
      id: s.id, scope: d.id, finale: true, title: s.title, text: s.text, choices: [
        { label: "Uderzyć całą drużyną naraz", check: { skill: "fight" }, success: { text: "Ostatni cios kończy walkę. W ciszy słychać tylko oddechy, a droga do skarbca stoi otworem.", effects: win }, failure: lose(45) },
        { label: "Obrońca wiąże wroga walką, reszta szuka słabego punktu", check: { skill: "guard" }, success: { text: "Tarcza wytrzymuje każdy cios, aż w końcu przeciwnik się odsłania. To mu wystarczy.", effects: win }, failure: lose(38) },
        { label: "Zakraść się i zaatakować z zaskoczenia", check: { skill: "sneak", ease: -0.05 }, success: { text: "Zanim wróg zrozumie, co się dzieje, jest po wszystkim.", effects: win }, failure: lose(50) },
      ],
    };
  }
  const a = WAYS[h % WAYS.length], b = WAYS[(h + 1 + (h >>> 5) % (WAYS.length - 1)) % WAYS.length];
  const way = (w: typeof a, extra: DelveEffect[], n: number) => ({
    label: w.label, check: { skill: w.skill },
    success: { text: WENT_WELL[(h + n) % WENT_WELL.length], effects: [...good, ...extra] },
    failure: { text: WENT_BADLY[(h + n) % WENT_BADLY.length], effects: [{ kind: "wounds", amount: hurt + n * 4 }] as DelveEffect[] },
  });
  return {
    id: s.id, scope: d.id, title: s.title, text: s.text, choices: [
      way(a, h % 3 === 0 ? [{ kind: "gear" }] : [{ kind: "spoils", bag: { gold: 8 } }], 0),
      way(b, h % 3 === 0 ? [{ kind: "spoils", bag: { gold: 14 } }] : [{ kind: "gear" }], 1),
      { label: "Obejść to miejsce i iść dalej", success: { text: "Drużyna zapamiętuje drogę i idzie dalej. Nie każde drzwi trzeba otwierać.", effects: [] } },
    ],
  };
}

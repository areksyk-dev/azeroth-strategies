import type { ArtifactDef, GalleryDef, RaidBonuses, RaidBossDef, RaidDef, RaidDifficulty, RaidEffect, RaidsDef, TrophyDef } from "../data/raids";
import type { Id, ResourceBag } from "../data/types";
import type { MonsterDef } from "../data/wilds";
import { companyLevels } from "./companies";
import type { CommandResult, Engine } from "./engine";
import { nextRandom } from "./engine";
import { leaderRank } from "./leaders";
import { addBag, canAfford, type FactionState, type GameDate, type Unit } from "./state";
import { plainChance, StoryBook, type StoryMemory } from "./stories";
import type { BattleRecord } from "./war";

export type RaidCommand =
  /** Armies standing at the gate go in. `resume`: where the last army stopped; else from the first boss. */
  | { type: "raidEnter"; faction: Id; raid: Id; armies: number[]; difficulty: RaidDifficulty; resume?: boolean }
  | { type: "raidFight"; faction: Id; raid: Id }
  | { type: "raidCamp"; faction: Id; raid: Id }
  | { type: "raidRetreat"; faction: Id; raid: Id }
  /** Companies of an army at the gate go in to make up for the fallen. */
  | { type: "raidReinforce"; faction: Id; raid: Id; army: number; slots: number[] }
  | { type: "raidChoose"; faction: Id; raid: Id; choice: number }
  /** The player has read what came of an event or a battle. */
  | { type: "raidSeen"; faction: Id; raid: Id }
  | { type: "invokeArtifact"; faction: Id; artifact: Id }
  | { type: "showTrophy"; faction: Id; trophy: Id; shown: boolean };

/** What came of the last event, until the player has read it. */
export interface RaidAnswer {
  title: string;
  choice: string;
  checked: boolean;
  success: boolean;
  text: string;
  lines: string[];
}

/** What came of the last battle, until the player has read it. */
export interface RaidReport {
  boss: number;
  won: boolean;
  battle: number;
  lines: string[];
  trophy?: Id;
  artifact?: Id;
  /** The raid is cleared. */
  cleared?: boolean;
}

export interface RaidRun {
  raid: Id;
  difficulty: RaidDifficulty;
  /** Power of every boss, rolled at the first entry. Only the first one is told to the player before the fight. */
  powers: number[];
  /** The boss the army is heading for. */
  boss: number;
  /**
   * way = walking to the boss, door = before its hall, waiting for an order, camp = resting there,
   * leave = on the way out, out = nobody inside: the raid waits where it was left.
   */
  phase: "way" | "door" | "camp" | "leave" | "out";
  /** Days until the next event, the door, the end of the rest or daylight. */
  days: number;
  /** Events still to be told on this way, and the days between them. */
  events: number;
  gap: number;
  units: number[];
  /** Share of its power the boss lost in fights it won. */
  wound?: number;
  /** Share events took from the next boss (negative: gave it). */
  weaken?: number;
  /** How much better the army fights the next boss. */
  might?: number;
  /** The boss ahead has been fought: its power is known. */
  tried?: boolean;
  /** Camps made before this boss. */
  camps: number;
  /** Companies lost since the army went in (parts add up), and companies called in for them. */
  lost: number;
  sent: number;
  story?: Id;
  told: Id[];
  answer?: RaidAnswer;
  report?: RaidReport;
  /** Tick of the first entry, and when the raid fills again. */
  entered: number;
  renew: number;
  log: { title: string; success: boolean }[];
}

export interface OwnedArtifact {
  id: Id;
  heroic?: boolean;
  date: GameDate;
  /** Tick from which it can be invoked again. */
  ready: number;
  /** Months its great power still lasts. */
  active?: number;
}

export interface OwnedTrophy {
  id: Id;
  date: GameDate;
  heroic?: boolean;
  shown?: boolean;
}

/** Everything a realm has to do with raids. */
export interface RaidRealmState {
  runs: RaidRun[];
  /** Raids cleared: how often, and the tick they fill again. */
  places: Record<Id, { ready: number; normal: number; heroic: number }>;
  artifacts: OwnedArtifact[];
  trophies: OwnedTrophy[];
  told: StoryMemory;
}

const HEROIC_GIFT = 1.5;
const MONTH = 30;
/** Boss ids become monsters under this prefix, so battle records can name them. */
const PREFIX = "raid_";
/** Experience a company needs to leave a level. */
export const companyXpToNext = (level: number) => 60 * level;
/** Experience of a won fight: more for deeper bosses. */
const bossXp = (boss: number, heroic: boolean) => Math.round((22 + 3 * boss) * (heroic ? 1.5 : 1));
const NO_RUN: CommandResult = { ok: false, reason: "W tym rajdzie nie ma naszej armii." };

/**
 * Raids (docs/systems/RAIDS.md): armies walk to the gate, then fight their way from boss to boss.
 * Between two bosses come events of that very place; the dead can be replaced, up to twice their
 * number; a retreat keeps the way won until the raid fills again. Pure logic over FactionState.raids.
 */
export class RaidSystem {
  readonly def: RaidsDef | undefined;
  readonly raids: RaidDef[];
  readonly byId: ReadonlyMap<Id, RaidDef>;
  /** Every raid boss as a monster of the battlefield, by the id used in battle records. */
  readonly monsters: ReadonlyMap<Id, MonsterDef>;
  readonly artifactById: ReadonlyMap<Id, ArtifactDef & { raid: Id }>;
  readonly trophyById: ReadonlyMap<Id, TrophyDef & { raid: Id; boss: Id }>;
  readonly book: StoryBook<RaidEffect>;

  constructor(private readonly engine: Engine) {
    this.def = engine.content.raids;
    // Content is shared by all worlds: only what lies in this world takes part.
    this.raids = (this.def?.raids ?? []).filter((r) => engine.cityById.has(r.city));
    this.byId = new Map(this.raids.map((r) => [r.id, r]));
    this.monsters = new Map(this.raids.flatMap((r) => r.bosses.map((b) => [PREFIX + b.id, this.monster(r, b, r.power)] as const)));
    this.artifactById = new Map(this.raids.flatMap((r) => r.artifacts.map((a) => [a.id, { ...a, raid: r.id }] as const)));
    this.trophyById = new Map(this.raids.flatMap((r) => r.bosses.flatMap((b) => b.trophy ? [[b.trophy.id, { ...b.trophy, raid: r.id, boss: b.id }] as const] : [])));
    this.book = new StoryBook(this.def?.stories ?? []);
  }

  private random = () => nextRandom(this.engine.state);
  private between = ([a, b]: readonly [number, number]) => a + Math.floor(this.random() * (b - a + 1));

  private monster(r: RaidDef, b: RaidBossDef, strength: number): MonsterDef {
    return { id: PREFIX + b.id, name: b.name, kind: b.kind, city: r.city, hostile: false, strength, description: b.text, events: [], guards: r.guards };
  }

  // ------------------------------------------------------------- queries

  of(faction: Id): RaidRealmState | undefined {
    return this.engine.state.factions[faction]?.raids;
  }

  private own(f: FactionState): RaidRealmState {
    return (f.raids ??= { runs: [], places: {}, artifacts: [], trophies: [], told: {} });
  }

  raidAt(city: Id): RaidDef | undefined {
    return this.raids.find((r) => r.city === city);
  }

  raidsAt(city: Id): RaidDef[] {
    return this.raids.filter((r) => r.city === city);
  }

  run(faction: Id, raid: Id): RaidRun | undefined {
    return this.of(faction)?.runs.find((r) => r.raid === raid);
  }

  /** Why a unit takes no orders: it is inside a raid. */
  busy(u: Unit): string | undefined {
    return u.inRaid ? `Armia jest w rajdzie: ${this.byId.get(u.inRaid)?.name ?? "nieznane miejsce"}.` : undefined;
  }

  armies(run: RaidRun): Unit[] {
    return this.engine.state.units.filter((u) => run.units.includes(u.id));
  }

  power(run: RaidRun): number {
    return this.armies(run).reduce((a, u) => a + this.engine.armyPower(u), 0);
  }

  /** Companies inside, counting half-empty ones as halves. */
  private force(units: Unit[]): number {
    const war = this.engine.war;
    return units.reduce((a, u) => a + (u.companies ?? []).reduce((b, id, slot) =>
      b + war.men(u, slot) / Math.max(1, war.company(id, u.companyLevels?.[slot] ?? 1, u.companyKits?.[slot])?.soldiers ?? 1), 0), 0);
  }

  /** What the boss ahead is worth now, after wounds and events. */
  bossPower(run: RaidRun): number {
    return Math.max(100, Math.round((run.powers[run.boss] ?? 0) * (1 - (run.wound ?? 0)) * (1 - (run.weaken ?? 0))));
  }

  /** Suggested power for the first boss: all the player is told before going in. */
  suggested(raid: RaidDef, difficulty: RaidDifficulty): number {
    return Math.round(raid.power * (difficulty === "heroic" ? this.def!.rules.heroic : 1) / 10) * 10;
  }

  /** Companies that may still be called in. */
  reinforcements(run: RaidRun): number {
    const room = (this.byId.get(run.raid)?.room ?? 0) - this.armies(run).reduce((a, u) => a + (u.companies?.length ?? 0), 0);
    return Math.max(0, Math.min(room, Math.floor(run.lost * this.def!.rules.reinforce + 1e-6) - run.sent));
  }

  /** Is the raid full again: may one start from the first boss? */
  renewed(faction: Id, raid: Id): boolean {
    const run = this.run(faction, raid), tick = this.engine.state.tick;
    return run ? tick >= run.renew : tick >= (this.of(faction)?.places[raid]?.ready ?? 0);
  }

  /** Armies of the realm at the gate, ready to go in. */
  atGate(faction: Id, raid: RaidDef): Unit[] {
    const training = new Set(this.engine.state.factions[faction]?.projects.flatMap((p) => p.kind === "company" && p.companySlot !== undefined ? [p.army] : []));
    return this.engine.armiesAt(faction, raid.city).filter((u) => u.companies?.length && !training.has(u.id) && !this.engine.war.occupation(u.id));
  }

  canEnter(faction: Id, raidId: Id, armies: number[], resume = false): CommandResult {
    const raid = this.byId.get(raidId);
    if (!raid || !this.def) return { ok: false, reason: "Nie znamy takiego miejsca." };
    if (this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    const run = this.run(faction, raidId);
    if (run && run.phase !== "out") return { ok: false, reason: "Nasza armia już tam jest." };
    if (resume && !run) return { ok: false, reason: "Nie ma do czego wracać: zaczynamy od pierwszego bossa." };
    if (!resume && !this.renewed(faction, raidId))
      return { ok: false, reason: run ? "Rajd jeszcze się nie odnowił: możemy tylko wrócić tam, gdzie skończyliśmy." : "Rajd jest zdobyty i jeszcze się nie odnowił." };
    const gate = this.atGate(faction, raid), units = gate.filter((u) => armies.includes(u.id));
    if (!units.length || units.length !== new Set(armies).size) return { ok: false, reason: `Armia musi stać u wejścia: ${this.engine.cityById.get(raid.city)?.name ?? raid.city}.` };
    const count = units.reduce((a, u) => a + u.companies!.length, 0);
    if (count > raid.room) return { ok: false, reason: `Do środka wejdzie najwyżej ${raid.room} kompanii, a wybrano ${count}.` };
    return { ok: true };
  }

  canFight(faction: Id, raid: Id): CommandResult {
    const run = this.run(faction, raid);
    if (!run) return NO_RUN;
    if (this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    return run.phase === "door" && !run.report ? { ok: true } : { ok: false, reason: "Armia nie stoi jeszcze przed bossem." };
  }

  campCost(run: RaidRun): ResourceBag {
    return { food: this.def!.rules.camp.food * this.armies(run).reduce((a, u) => a + (u.companies?.length ?? 0), 0) };
  }

  canCamp(faction: Id, raid: Id): CommandResult {
    const run = this.run(faction, raid), camp = this.def?.rules.camp;
    if (!run || !camp) return NO_RUN;
    if (run.phase !== "door" || run.report) return { ok: false, reason: "Obóz można rozbić tylko przed drzwiami bossa." };
    if (run.camps >= camp.limit) return { ok: false, reason: "Straże już wiedzą, gdzie obozujemy. Drugi raz tu nie odpoczniemy." };
    return canAfford(this.engine.state.factions[faction].resources, this.campCost(run)) ? { ok: true } : { ok: false, reason: "Brak żywności na obóz." };
  }

  canRetreat(faction: Id, raid: Id): CommandResult {
    const run = this.run(faction, raid);
    if (!run || run.phase === "out") return NO_RUN;
    if (this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    return run.phase === "leave" ? { ok: false, reason: "Armia już wraca." } : { ok: true };
  }

  canReinforce(faction: Id, raidId: Id, armyId: number, slots: number[]): CommandResult {
    const run = this.run(faction, raidId), raid = this.byId.get(raidId);
    if (!run || !raid || run.phase === "out" || run.phase === "leave") return NO_RUN;
    if (this.engine.war.pending) return { ok: false, reason: "Najpierw rozstrzygnij bitwę." };
    const army = this.atGate(faction, raid).find((u) => u.id === armyId);
    if (!army) return { ok: false, reason: "Posiłki muszą najpierw dojść do wejścia rajdu." };
    const size = army.companies!.length;
    if (!slots.length || new Set(slots).size !== slots.length || slots.some((s) => !(s >= 0 && s < size))) return { ok: false, reason: "Zaznacz kompanie, które mają wejść." };
    const left = this.reinforcements(run);
    if (slots.length > left) return { ok: false, reason: left ? `Możemy wprowadzić jeszcze ${left} (najwyżej dwa razy tyle, ile straciliśmy).` : "Nie mamy strat do uzupełnienia: posiłki to najwyżej dwa razy tyle kompanii, ile padło." };
    return slots.length === size ? { ok: true } : this.engine.canTransferCompanies(faction, armyId, null, slots);
  }

  /** The event waiting for the realm's decision, with its open choices. */
  waiting(faction: Id, raid: Id) {
    const run = this.run(faction, raid), story = run?.story ? this.book.byId.get(run.story) : undefined;
    if (!run || !story) return undefined;
    const numbers = this.numbers(run);
    return { story, choices: this.book.choices(story, { tags: [], numbers }).map(({ index, choice }) => ({ index, choice, chance: choice.check && plainChance(choice.check, numbers) })) };
  }

  /** What helps in an event: the best general inside. */
  private numbers(run: RaidRun) {
    const general = Math.max(0, ...this.armies(run).map((u) => { const g = this.engine.unitLeader(u); return g ? leaderRank(g).level : 0; }));
    return { general };
  }

  // ------------------------------------------------------------- gifts

  gallery(faction: Id): GalleryDef | undefined {
    return this.def?.galleries[faction] ?? this.def?.galleries.default;
  }

  /** Room for trophies: every raid cleared once adds a place. */
  galleryRoom(faction: Id): number {
    const [start, most] = this.def?.rules.gallery ?? [0, 0];
    return Math.min(most, start + Object.values(this.of(faction)?.places ?? {}).filter((p) => p.normal + p.heroic > 0).length);
  }

  /** Bonuses (and income) at work now: trophies on display, artifacts held, artifacts invoked. */
  gifts(f: FactionState): { label: string; bonuses: RaidBonuses; income: ResourceBag; mul: number }[] {
    const own = f.raids, out: { label: string; bonuses: RaidBonuses; income: ResourceBag; mul: number }[] = [];
    if (!own) return out;
    const push = (label: string, heroic: boolean | undefined, x: { bonuses?: RaidBonuses; income?: ResourceBag }) => out.push({ label, bonuses: x.bonuses ?? {}, income: x.income ?? {}, mul: heroic ? HEROIC_GIFT : 1 });
    for (const t of own.trophies) {
      const def = t.shown && this.trophyById.get(t.id);
      if (def) push(def.name, t.heroic, def);
    }
    for (const a of own.artifacts) {
      const def = this.artifactById.get(a.id);
      if (!def) continue;
      push(def.name, a.heroic, def.passive);
      if (a.active) push(def.active.name, a.heroic, def.active);
    }
    return out;
  }

  bonus(f: FactionState | undefined, key: string): number {
    if (!f?.raids || (!f.raids.trophies.length && !f.raids.artifacts.length)) return 0;
    return this.gifts(f).reduce((a, g) => a + (g.bonuses[key] ?? 0) * g.mul, 0);
  }

  incomeLines(faction: Id): { label: string; bag: ResourceBag }[] {
    const f = this.engine.state.factions[faction];
    return f?.raids ? this.gifts(f).filter((g) => Object.keys(g.income).length).map((g) => {
      const bag: Record<Id, number> = {};
      addBag(bag, g.income, g.mul);
      return { label: `Zdobycze z rajdów: ${g.label}`, bag };
    }) : [];
  }

  canInvoke(faction: Id, id: Id): CommandResult {
    const f = this.engine.state.factions[faction], a = f?.raids?.artifacts.find((x) => x.id === id), def = this.artifactById.get(id);
    if (!a || !def) return { ok: false, reason: "Nie mamy tego artefaktu." };
    if (a.active) return { ok: false, reason: `Jego moc już działa: jeszcze ${a.active} mies.` };
    const wait = a.ready - this.engine.state.tick;
    if (wait > 0) return { ok: false, reason: `Artefakt śpi jeszcze ${Math.ceil(wait / MONTH)} mies.` };
    return canAfford(f.resources, def.cost) ? { ok: true } : { ok: false, reason: "Brak zasobów na przebudzenie." };
  }

  // ------------------------------------------------------------- orders

  apply(cmd: RaidCommand): CommandResult {
    const e = this.engine, f = e.state.factions[cmd.faction];
    if (!f || !this.def) return { ok: false, reason: "Rajdy są niedostępne." };
    switch (cmd.type) {
      case "raidEnter": {
        const r = this.canEnter(cmd.faction, cmd.raid, cmd.armies, cmd.resume);
        if (r.ok) this.enter(f, this.byId.get(cmd.raid)!, cmd.armies, cmd.difficulty, cmd.resume);
        return r;
      }
      case "raidFight": {
        const r = this.canFight(cmd.faction, cmd.raid);
        return r.ok ? this.fight(f, this.run(cmd.faction, cmd.raid)!) : r;
      }
      case "raidCamp": {
        const r = this.canCamp(cmd.faction, cmd.raid);
        if (!r.ok) return r;
        const run = this.run(cmd.faction, cmd.raid)!;
        addBag(f.resources, this.campCost(run), -1);
        run.camps++;
        run.phase = "camp";
        run.days = this.def.rules.camp.days;
        return r;
      }
      case "raidRetreat": {
        const r = this.canRetreat(cmd.faction, cmd.raid);
        if (r.ok) this.leave(this.run(cmd.faction, cmd.raid)!);
        return r;
      }
      case "raidReinforce": {
        const r = this.canReinforce(cmd.faction, cmd.raid, cmd.army, cmd.slots);
        if (!r.ok) return r;
        const run = this.run(cmd.faction, cmd.raid)!, raid = this.byId.get(cmd.raid)!;
        let army = e.state.units.find((u) => u.id === cmd.army)!;
        if (cmd.slots.length < army.companies!.length) {
          const next = e.state.nextId;
          e.apply({ type: "transferCompanies", faction: f.id, source: army.id, target: null, slots: cmd.slots });
          army = e.state.units.find((u) => u.id === next)!;
        }
        army.inRaid = raid.id;
        run.units.push(army.id);
        run.sent += cmd.slots.length;
        e.log(f.id, `${raid.name}: weszły posiłki (${army.name}, kompanii: ${cmd.slots.length}).`, e.regionOf(raid.city));
        return r;
      }
      case "raidChoose": {
        const run = this.run(cmd.faction, cmd.raid), open = this.waiting(cmd.faction, cmd.raid)?.choices.find((c) => c.index === cmd.choice);
        if (!run || !open) return { ok: false, reason: "Nie można tego wybrać." };
        this.choose(f, run, cmd.choice);
        return { ok: true };
      }
      case "raidSeen": {
        const run = this.run(cmd.faction, cmd.raid);
        if (!run) return NO_RUN;
        delete run.answer;
        delete run.report;
        if (run.phase === "out" && run.boss >= run.powers.length) this.drop(f, run);
        return { ok: true };
      }
      case "invokeArtifact": {
        const r = this.canInvoke(cmd.faction, cmd.artifact);
        if (!r.ok) return r;
        const a = f.raids!.artifacts.find((x) => x.id === cmd.artifact)!, def = this.artifactById.get(cmd.artifact)!;
        addBag(f.resources, def.cost, -1);
        a.active = def.active.months;
        a.ready = e.state.tick + def.cooldown * MONTH;
        e.log(f.id, `Przebudzony artefakt: ${def.name}. ${def.active.name} przez ${def.active.months} mies.`);
        f.income = e.monthlyBalance(f.id).total;
        return r;
      }
      case "showTrophy": {
        const own = f.raids, t = own?.trophies.find((x) => x.id === cmd.trophy);
        if (!own || !t) return { ok: false, reason: "Nie mamy tego trofeum." };
        if (cmd.shown && !t.shown && own.trophies.filter((x) => x.shown).length >= this.galleryRoom(f.id)) return { ok: false, reason: "Galeria jest pełna: zdejmij inne trofeum albo zdobądź kolejny rajd." };
        if (cmd.shown) t.shown = true;
        else delete t.shown;
        f.income = e.monthlyBalance(f.id).total;
        return { ok: true };
      }
    }
  }

  private enter(f: FactionState, raid: RaidDef, armies: number[], difficulty: RaidDifficulty, resume?: boolean) {
    const e = this.engine, own = this.own(f), rules = this.def!.rules;
    let run = own.runs.find((r) => r.raid === raid.id);
    if (!resume || !run) {
      own.runs = own.runs.filter((r) => r !== run);
      // Each boss a little stronger than the last, by a share nobody knows beforehand.
      let power = this.suggested(raid, difficulty);
      const powers = raid.bosses.map((_, i) => {
        if (i) power *= 1 + rules.growth[0] + this.random() * (rules.growth[1] - rules.growth[0]);
        return Math.round(power / 10) * 10;
      });
      run = { raid: raid.id, difficulty, powers, boss: 0, phase: "way", days: 0, events: 0, gap: 0, units: [], camps: 0, lost: 0, sent: 0, told: [], entered: e.state.tick, renew: e.state.tick + this.between([rules.renewal[0] * MONTH, rules.renewal[1] * MONTH]), log: [] };
      own.runs.push(run);
      this.setOut(run);
    } else {
      run.phase = "way";
      run.days = rules.returnDays;
      run.gap = Math.max(2, run.gap);
    }
    run.units = [...armies];
    run.lost = run.sent = 0;
    for (const u of this.armies(run)) u.inRaid = raid.id;
    e.log(f.id, `Armia wchodzi do rajdu: ${raid.name} (${difficulty === "heroic" ? "Heroic" : "Normal"}).`, e.regionOf(raid.city));
  }

  private scope = (run: RaidRun) => `${run.raid}:${run.boss}`;

  /** The way to the next boss: some days, with events of that very passage in between. */
  private setOut(run: RaidRun) {
    const rules = this.def!.rules, scope = this.scope(run);
    const pool = this.book.stories.some((s) => s.scope === scope);
    run.events = pool ? this.between(rules.passageEvents) : 0;
    run.gap = Math.max(1, Math.round(this.between(rules.passageDays) / (run.events + 1)));
    run.days = run.gap;
    run.phase = "way";
    run.camps = 0;
    run.told = [];
    delete run.wound;
    delete run.tried;
  }

  private fight(f: FactionState, run: RaidRun): CommandResult {
    const raid = this.byId.get(run.raid)!, boss = raid.bosses[run.boss];
    const might = (run.might ?? 0) + this.bonus(f, "raid");
    return this.engine.war.fightRaid(this.armies(run), this.monster(raid, boss, this.bossPower(run)), { id: raid.id, boss: run.boss }, might)
      ? { ok: true } : { ok: false, reason: "Nie ma kto walczyć." };
  }

  private leave(run: RaidRun) {
    run.phase = "leave";
    run.days = 3 + Math.ceil(Math.min(run.boss, run.powers.length) / 2);
    delete run.story;
    delete run.report;
    // Left alone, the boss licks its wounds, and what we knew of the way is out of date.
    delete run.wound;
    delete run.weaken;
    delete run.might;
  }

  // ------------------------------------------------------------- days inside

  daily() {
    const e = this.engine;
    for (const fid of e.state.factionOrder) {
      const f = e.state.factions[fid], own = f?.raids;
      if (!own) continue;
      for (const run of [...own.runs]) this.advance(f, run);
      if (fid === e.state.player) for (const raid of this.raids) {
        const at = this.run(fid, raid.id)?.renew ?? own.places[raid.id]?.ready;
        if (at === e.state.tick) e.wilds.notify(f, {
          title: `${raid.name}: rajd się odnowił`, city: raid.city, button: "Dobrze wiedzieć",
          text: "Zwiadowcy donoszą o ogniach za bramą. Puste sale znów mają swoich panów, a skarbce znów czegoś pilnują.",
          lines: ["Można zacząć od pierwszego bossa.", ...(this.run(fid, raid.id) ? ["Można też wrócić tam, gdzie skończyliśmy."] : [])],
        });
      }
    }
  }

  private advance(f: FactionState, run: RaidRun) {
    const e = this.engine, raid = this.byId.get(run.raid);
    if (!raid) return this.drop(f, run);
    if (run.phase === "out") return;
    run.units = this.armies(run).map((u) => u.id);
    if (!run.units.length) return this.wiped(f, run, raid);
    // An unread story, report or decision holds the army where it is.
    if (run.story) {
      if (f.id !== e.state.player) this.decide(f, run);
      return;
    }
    if (run.report || run.answer || run.phase === "door") return;
    if (--run.days > 0) return;
    switch (run.phase) {
      case "way": {
        if (run.events > 0) {
          const story = this.book.draw({ scope: this.scope(run), tags: [], numbers: this.numbers(run), told: run.told }, this.own(f).told, this.random);
          run.events--;
          run.days = run.gap;
          if (story) {
            run.story = story.id;
            run.told.push(story.id);
            if (f.id !== e.state.player) this.decide(f, run);
            return;
          }
        }
        run.phase = "door";
        e.log(f.id, `${raid.name}: armia stoi przed bossem (${raid.bosses[run.boss].name}).`, e.regionOf(raid.city));
        return;
      }
      case "camp": {
        const back = this.heal(run, this.def!.rules.camp.heal);
        run.phase = "door";
        run.log.push({ title: `Obóz: +${back} żołnierzy`, success: true });
        return;
      }
      case "leave": {
        this.free(run);
        run.phase = "out";
        e.log(f.id, `Armia wyszła z rajdu: ${raid.name}.`, e.regionOf(raid.city));
        if (run.boss >= run.powers.length) this.drop(f, run);
        else e.wilds.notify(f, { title: `${raid.name}: odwrót`, city: raid.city, button: "Wrócimy tu", text: "Armia wychodzi na światło dzienne. Oczyszczone sale na razie pozostaną puste.", lines: [`Pokonani bossowie: ${run.boss} z ${run.powers.length}.`, "Wrócimy dokładnie do tego miejsca, chyba że rajd wcześniej się odnowi. Wtedy wybierzemy: od nowa albo stąd."] });
      }
    }
  }

  /** The wounded come back to their ranks: they no longer need anyone in their place. */
  private heal(run: RaidRun, share: number): number {
    const units = this.armies(run), before = this.force(units);
    const back = units.reduce((a, u) => a + this.engine.war.heal(u, share), 0);
    run.lost = Math.max(run.sent / this.def!.rules.reinforce, run.lost - (this.force(units) - before));
    return back;
  }

  private free(run: RaidRun) {
    for (const u of this.armies(run)) delete u.inRaid;
    run.units = [];
  }

  private drop(f: FactionState, run: RaidRun) {
    this.free(run);
    f.raids!.runs = f.raids!.runs.filter((r) => r !== run);
  }

  private wiped(f: FactionState, run: RaidRun, raid: RaidDef) {
    const report = run.report;
    this.leave(run);
    run.phase = "out";
    run.units = [];
    if (report) run.report = report;
    this.engine.log(f.id, `${raid.name}: z naszej armii nikt nie wrócił.`, this.engine.regionOf(raid.city));
  }

  // ------------------------------------------------------------- events

  private decide(f: FactionState, run: RaidRun) {
    const story = this.book.byId.get(run.story!), numbers = this.numbers(run);
    const pick = story && this.book.pick(story, { tags: [], numbers }, (c) => plainChance(c.check!, numbers));
    if (pick === undefined) delete run.story;
    else this.choose(f, run, pick);
    delete run.answer;
  }

  private choose(f: FactionState, run: RaidRun, index: number) {
    const story = this.book.byId.get(run.story!)!, numbers = this.numbers(run), choice = story.choices[index];
    const { success, outcome } = this.book.resolve(choice, choice.check ? plainChance(choice.check, numbers) : 1, this.random, numbers);
    const before = this.force(this.armies(run));
    const lines = this.effects(f, run, outcome.effects ?? []);
    if (outcome.effects?.some((fx) => fx.kind === "hurt")) run.lost += Math.max(0, before - this.force(this.armies(run)));
    run.log.push({ title: story.title, success });
    delete run.story;
    run.answer = { title: story.title, choice: choice.label, checked: !!choice.check, success, text: outcome.text, lines };
  }

  private effects(f: FactionState, run: RaidRun, list: readonly RaidEffect[]): string[] {
    const e = this.engine, raid = this.byId.get(run.raid)!, units = this.armies(run), lines: string[] = [];
    const pct = (x: number) => `${Math.round(Math.abs(x) * 100)}%`;
    for (const fx of list) switch (fx.kind) {
      case "heal": {
        const back = this.heal(run, fx.share);
        lines.push(back ? `+${back} żołnierzy wraca do szeregów` : "Żołnierze odpoczęli, nikogo nie brakuje");
        break;
      }
      case "hurt":
        lines.push(`-${units.reduce((a, u) => a + e.war.wound(u, fx.share), 0)} żołnierzy`);
        break;
      case "weaken":
        run.weaken = Math.max(-0.3, Math.min(0.3, (run.weaken ?? 0) + fx.share));
        lines.push(fx.share > 0 ? `Następny boss słabszy o ${pct(fx.share)}` : `Następny boss silniejszy o ${pct(fx.share)}`);
        break;
      case "might":
        run.might = Math.min(0.3, (run.might ?? 0) + fx.share);
        lines.push(`W następnej walce bijemy mocniej o ${pct(fx.share)}`);
        break;
      case "days":
        run.days = Math.max(1, run.days + fx.amount);
        lines.push(fx.amount > 0 ? `Droga dłuższa o ${fx.amount} dni` : `Droga krótsza o ${-fx.amount} dni`);
        break;
      case "xp":
        lines.push(...this.teach(f, units, fx.amount));
        break;
      default:
        lines.push(...e.spoils.applyEffects(f, [fx], raid.city, raid.power * (run.difficulty === "heroic" ? 1.4 : 1)));
    }
    return lines;
  }

  /** Experience for every company inside and for the generals. Companies grow without barracks here. */
  private teach(f: FactionState, units: Unit[], amount: number): string[] {
    const e = this.engine, gain = Math.round(amount * (1 + this.bonus(f, "xp"))), lines = [`+${gain} doświadczenia dla każdej kompanii`], top = companyLevels[companyLevels.length - 1];
    let grown = 0;
    for (const u of units) {
      const general = e.unitLeader(u);
      if (general) general.xp = (general.xp ?? 0) + Math.round(gain / 2);
      (u.companies ?? []).forEach((_, slot) => {
        let level = u.companyLevels?.[slot] ?? 1, xp = (u.companyXp?.[slot] ?? 0) + gain;
        const missing = u.companyMen?.[slot];
        while (level < top && xp >= companyXpToNext(level)) {
          xp -= companyXpToNext(level++);
          grown++;
        }
        if (level > 1) (u.companyLevels ??= {})[slot] = level;
        (u.companyXp ??= {})[slot] = level >= top ? 0 : xp;
        // A grown company is larger: without a count of its own it would fill up by itself.
        if (missing !== undefined) u.companyMen![slot] = missing;
      });
    }
    if (grown) lines.push(`Awanse kompanii: ${grown}`);
    return lines;
  }

  // ------------------------------------------------------------- battles

  /** A battle inside is over. `kept`: share of its power the boss still has (0 = it fell). Losses are already in the armies. */
  onBattle(rec: BattleRecord, kept: number, survivors: Unit[]) {
    const e = this.engine, f = e.state.factions[rec.sides[0].faction], raid = this.byId.get(rec.raid!.id), run = f && this.run(f.id, rec.raid!.id);
    if (!f || !raid || !run) return;
    const side = rec.sides[0], won = kept <= 0, boss = raid.bosses[run.boss], rules = this.def!.rules;
    const full = (c: (typeof side.companies)[number]) => Math.max(1, e.war.company(c.id, c.level, c.kit)?.soldiers ?? 1);
    const before = side.companies.reduce((a, c) => a + c.men / full(c), 0);
    const lines = [`Straty: ${side.name} ${rec.losses![0]}, ${boss.name} i straż ${rec.losses![1]}.`];
    run.tried = true;
    run.units = this.armies(run).map((u) => u.id);
    if (won) {
      const back = survivors.reduce((a, u) => a + e.war.heal(u, rules.woundedReturn), 0);
      if (back) lines.push(`Lekko ranni wracają do szeregów: +${back}.`);
    }
    // Survivors keep their slots' order, but the count of whole companies is what matters.
    const lost = Math.max(0, before - this.force(this.armies(run)));
    run.lost += lost;
    if (lost >= 0.05) lines.push(`Ubyło kompanii: ${lost.toFixed(1).replace(".", ",")} (w całym rajdzie ${run.lost.toFixed(1).replace(".", ",")}). Posiłki, które możemy wprowadzić: ${this.reinforcements(run)}.`);
    const report: RaidReport = { boss: run.boss, won, battle: rec.id, lines };
    run.log.push({ title: boss.name, success: won });
    delete run.might;
    if (!won) {
      run.wound = Math.min(0.9, 1 - (1 - (run.wound ?? 0)) * (1 - (1 - kept) * rules.woundsKept));
      lines.push(`${boss.name} liże rany: ma o ${Math.round(run.wound * 100)}% mniej siły, dopóki nie wyjdziemy.`);
      e.log(f.id, `${raid.name}: ${boss.name} odpiera naszą armię.`, e.regionOf(raid.city));
      run.report = report;
      if (!run.units.length) this.wiped(f, run, raid);
      if (f.id !== e.state.player) delete run.report;
      return;
    }
    e.races.warpath.deed(f.id, "raid", raid.city);
    const heroic = run.difficulty === "heroic", last = run.boss === raid.bosses.length - 1;
    const strength = raid.power * (heroic ? 1.6 : 1);
    lines.push(...this.teach(f, survivors, bossXp(run.boss, heroic)));
    lines.push(...e.spoils.applyEffects(f, [{ kind: "loot", bag: last ? { gold: 80, unity: 30, influence: 10 } : { gold: 25, unity: 4 } }], raid.city, strength));
    if (last) report.artifact = this.grantArtifact(f, raid, heroic, lines);
    else if (boss.trophy && this.random() < rules.trophyChance[run.difficulty]) report.trophy = this.grantTrophy(f, boss.trophy, heroic, lines);
    e.log(f.id, `${raid.name}: pada ${boss.name}.`, e.regionOf(raid.city));
    run.boss++;
    delete run.weaken;
    if (last) {
      const own = this.own(f), place = (own.places[raid.id] ??= { ready: 0, normal: 0, heroic: 0 });
      place[run.difficulty]++;
      place.ready = Math.max(run.renew, e.state.tick + MONTH);
      report.cleared = true;
      for (const g of survivors.map((u) => e.unitLeader(u))) if (g) g.xp = (g.xp ?? 0) + 25;
      e.log(f.id, `Rajd zdobyty: ${raid.name}!`, e.regionOf(raid.city));
      this.leave(run);
    } else this.setOut(run);
    if (f.id === e.state.player) run.report = report;
  }

  private grantTrophy(f: FactionState, t: TrophyDef, heroic: boolean, lines: string[]): Id | undefined {
    const e = this.engine, own = this.own(f), had = own.trophies.find((x) => x.id === t.id);
    if (had && (had.heroic || !heroic)) {
      lines.push("Drugie takie samo trofeum trafia do kupca.", ...e.wilds.applyEffects(f, [{ kind: "resources", bag: { gold: 60 } }], e.homeCity(f.id) ?? ""));
      return undefined;
    }
    if (had) had.heroic = true;
    else own.trophies.push({ id: t.id, date: { ...e.state.date }, ...(heroic ? { heroic } : {}), ...(own.trophies.filter((x) => x.shown).length < this.galleryRoom(f.id) ? { shown: true } : {}) });
    lines.push(`Trofeum: ${t.name}`);
    return t.id;
  }

  /** The last boss always leaves an artifact: one the realm lacks, else its Heroic form, else an old one wakes again. */
  private grantArtifact(f: FactionState, raid: RaidDef, heroic: boolean, lines: string[]): Id {
    const e = this.engine, own = this.own(f), of = (a: ArtifactDef) => own.artifacts.find((x) => x.id === a.id);
    const lacking = raid.artifacts.filter((a) => !of(a)), better = heroic ? raid.artifacts.filter((a) => of(a) && !of(a)!.heroic) : [];
    const pool = lacking.length ? lacking : better.length ? better : raid.artifacts;
    const def = pool[Math.floor(this.random() * pool.length)], had = of(def);
    if (!had) own.artifacts.push({ id: def.id, date: { ...e.state.date }, ready: e.state.tick, ...(heroic ? { heroic } : {}) });
    else {
      if (heroic) had.heroic = true;
      had.ready = e.state.tick;
      if (!better.length) lines.push(...e.wilds.applyEffects(f, [{ kind: "resources", bag: { gold: 250 } }], raid.city));
    }
    lines.push(!had ? `Artefakt: ${def.name}${heroic ? " (Heroic)" : ""}` : better.length ? `Artefakt przebudzony do postaci Heroic: ${def.name}` : `Artefakt znów gotowy do użycia: ${def.name}`);
    return def.id;
  }

  /** Every month: invoked powers run out. */
  monthly() {
    for (const f of Object.values(this.engine.state.factions)) for (const a of f.raids?.artifacts ?? []) if (a.active && --a.active <= 0) {
      delete a.active;
      this.engine.log(f.id, `Artefakt zasypia: ${this.artifactById.get(a.id)?.name ?? a.id}.`);
    }
  }
}

import type { CharterDef, EstateDef, EstatesDef, LawDef, PetitionDef, RaceBonus } from "../data/races";
import type { Id, ResourceBag } from "../data/types";
import { nextRandom, type CommandResult, type Engine } from "./engine";
import { addBag, canAfford, type CourtState, type FactionState } from "./state";

export type EstateCommand =
  | { type: "summonParliament"; faction: Id }
  | { type: "pledgeEstate"; faction: Id; estate: Id }
  | { type: "voteLaw"; faction: Id; law: Id }
  | { type: "repealLaw"; faction: Id; law: Id }
  | { type: "grantCharter"; faction: Id; city: Id; charter: Id };

/** Bills laid before each sitting. */
const BILLS = 3;
/** What a pledge, a point of stance and a point of favour are worth when an estate makes up its mind. */
const PLEDGE = 35, STANCE = 20;
/** How a standing law and a charter move the favour an estate settles at. */
const LAW_FAVOUR = 7, CHARTER_FAVOUR = 4, MAX_CHARTERS = 3;
/** Weight in Parliament every estate has, and what a building or a charter adds. */
const BASE_POWER = 10, BUILDING_POWER = 2, CHARTER_POWER = 4;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

export interface EstateVote { estate: EstateDef; share: number; support: number; yes: boolean }

/**
 * The human realm is ruled with its estates: each has a mood and a weight in Parliament.
 * The crown summons a sitting, wins estates over and puts one bill to the vote; laws in force
 * please some and gall others. Town charters shape single towns and win an estate's gratitude.
 */
export class EstateSystem {
  constructor(private readonly engine: Engine) {}

  def(faction: Id): EstatesDef | undefined {
    return this.engine.races.of(faction)?.estates;
  }

  /** Created when first needed, so older campaigns get their estates too. */
  court(faction: Id): CourtState | undefined {
    const def = this.def(faction);
    const f = this.engine.state.factions[faction];
    if (!def || !f) return undefined;
    return f.court ?? { favour: Object.fromEntries(def.list.map((estate) => [estate.id, def.start])), laws: [] };
  }

  private open(f: FactionState): CourtState {
    return f.court ??= this.court(f.id)!;
  }

  favour(faction: Id, estate: Id): number {
    return this.court(faction)?.favour[estate] ?? this.def(faction)?.start ?? 0;
  }

  shift(f: FactionState, estate: Id, amount: number): string[] {
    const def = this.def(f.id)?.list.find((x) => x.id === estate);
    if (!def) return [];
    const court = this.open(f);
    court.favour[estate] = clamp(this.favour(f.id, estate) + amount);
    return [`${amount > 0 ? "+" : ""}${amount} przychylności ${def.short}`];
  }

  // ---------------------------------------------------------------- what the estates and laws give

  mood(faction: Id, estate: Id): "content" | "calm" | "angry" {
    const def = this.def(faction)!;
    const favour = this.favour(faction, estate);
    return favour >= def.contentAt ? "content" : favour <= def.angryAt ? "angry" : "calm";
  }

  laws(faction: Id): LawDef[] {
    const def = this.def(faction);
    return (this.engine.state.factions[faction]?.court?.laws ?? []).flatMap((id) => def?.laws.find((law) => law.id === id) ?? []);
  }

  sets(faction: Id): { name: string; bonuses: RaceBonus[] }[] {
    const def = this.def(faction);
    // Until the court exists everyone is lukewarm: no laws, no moods.
    if (!def || !this.engine.state.factions[faction]?.court) return [];
    return [...this.laws(faction), ...def.list.flatMap((estate) => {
      const mood = this.mood(faction, estate.id);
      return mood === "calm" ? [] : [{ name: estate.name, bonuses: mood === "content" ? estate.content : estate.angry }];
    })];
  }

  lawSlots(faction: Id): number {
    return (this.def(faction)?.lawSlots ?? 0) + this.engine.bonus(faction, "lawSlots");
  }

  /** Where an estate's favour settles, one line per reason. */
  leanings(faction: Id, estate: Id): { label: string; amount: number }[] {
    const def = this.def(faction);
    if (!def) return [];
    const lines = [{ label: "Zwykły umiar", amount: def.start }];
    for (const law of this.laws(faction)) if (law.stances[estate]) lines.push({ label: law.name, amount: law.stances[estate] * LAW_FAVOUR });
    const charters = Math.min(MAX_CHARTERS, this.charters(faction).get(estate) ?? 0);
    if (charters) lines.push({ label: "Przywileje miejskie", amount: charters * CHARTER_FAVOUR });
    const courtesy = this.engine.bonus(faction, "favour");
    if (courtesy) lines.push({ label: "Obyczaj parlamentarny", amount: courtesy });
    return lines;
  }

  settles(faction: Id, estate: Id): number {
    return clamp(this.leanings(faction, estate).reduce((sum, line) => sum + line.amount, 0));
  }

  // ---------------------------------------------------------------- Parliament

  /** Share of the votes each estate casts (they add up to 1): what stands in the towns, and their charters. */
  shares(faction: Id): Map<Id, number> {
    const e = this.engine;
    const def = this.def(faction);
    const power = new Map<Id, number>();
    if (!def) return power;
    const charters = this.charters(faction);
    const standing = new Map<Id, number>();
    for (const city of e.owned(faction)) for (const id of e.state.cities[city].buildings) {
      const role = e.races.role(id);
      standing.set(role, (standing.get(role) ?? 0) + 1);
    }
    for (const estate of def.list) power.set(estate.id, BASE_POWER + (charters.get(estate.id) ?? 0) * CHARTER_POWER
      + estate.power.reduce((sum, role) => sum + (standing.get(role) ?? 0) * BUILDING_POWER, 0));
    const total = [...power.values()].reduce((sum, n) => sum + n, 0);
    for (const [id, n] of power) power.set(id, n / total);
    return power;
  }

  /** How the estates would vote on a bill today. */
  forecast(faction: Id, law: LawDef): { votes: EstateVote[]; yes: number; passes: boolean } {
    const def = this.def(faction)!;
    const court = this.court(faction)!;
    const shares = this.shares(faction);
    const votes = def.list.map((estate) => {
      const support = (law.stances[estate.id] ?? 0) * STANCE + this.favour(faction, estate.id) - 50
        + (court.session?.pledged.includes(estate.id) ? PLEDGE : 0);
      return { estate, share: shares.get(estate.id) ?? 0, support, yes: support > 0 };
    });
    const yes = votes.reduce((sum, vote) => sum + (vote.yes ? vote.share : 0), 0);
    return { votes, yes, passes: yes > .5 };
  }

  /** Months until Parliament may sit again. */
  sittingIn(faction: Id): number {
    const def = this.def(faction);
    const last = this.engine.state.factions[faction]?.court?.last;
    if (!def || last == null) return 0;
    return Math.max(0, Math.ceil(def.sessionMonths - (this.engine.state.tick - last) / this.engine.content.rules.calendar.daysPerMonth));
  }

  /** The first sitting of a reign is free: the estates have come to swear their oaths anyway. */
  sittingCost(faction: Id): ResourceBag {
    return this.engine.state.factions[faction]?.court?.last == null ? {} : this.def(faction)?.cost ?? {};
  }

  canSummon(faction: Id): CommandResult {
    const f = this.engine.state.factions[faction];
    const def = this.def(faction);
    if (!f || !def) return { ok: false, reason: "Twój lud nie zna Parlamentu." };
    if (f.court?.session) return { ok: false, reason: "Parlament już obraduje." };
    const wait = this.sittingIn(faction);
    if (wait) return { ok: false, reason: `Parlament zbierze się ponownie za ${wait} mies.` };
    if (this.bills(faction).length === 0) return { ok: false, reason: "Wszystkie prawa już obowiązują." };
    if (!canAfford(f.resources, this.sittingCost(faction))) return { ok: false, reason: "Brak wpływów na zwołanie Parlamentu." };
    return { ok: true };
  }

  private bills(faction: Id): LawDef[] {
    const passed = this.court(faction)?.laws ?? [];
    return (this.def(faction)?.laws ?? []).filter((law) => !passed.includes(law.id));
  }

  canPledge(faction: Id, estate: Id): CommandResult {
    const f = this.engine.state.factions[faction];
    const def = this.def(faction)?.list.find((x) => x.id === estate);
    if (!f || !def || !f.court?.session) return { ok: false, reason: "Obietnice składa się podczas obrad." };
    if (f.court.session.pledged.includes(estate)) return { ok: false, reason: "Ten stan już dostał obietnicę." };
    return canAfford(f.resources, def.pledge) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  canVote(faction: Id, law: Id): CommandResult {
    const court = this.engine.state.factions[faction]?.court;
    if (!this.def(faction) || !court?.session?.bills.includes(law)) return { ok: false, reason: "Tej ustawy nie ma w porządku obrad." };
    if (court.laws.length >= this.lawSlots(faction)) return { ok: false, reason: "Obowiązuje już tyle praw, ile da się dopilnować. Najpierw uchyl któreś." };
    return { ok: true };
  }

  // ---------------------------------------------------------------- town charters

  charter(city: Id): CharterDef | undefined {
    const cs = this.engine.state.cities[city];
    return cs?.charter && cs.owner ? this.def(cs.owner)?.charters.list.find((c) => c.id === cs.charter) : undefined;
  }

  /** How many towns hold a charter dear to each estate. */
  private charters(faction: Id): Map<Id, number> {
    const count = new Map<Id, number>();
    for (const city of this.engine.owned(faction)) {
      const estate = this.charter(city)?.estate;
      if (estate) count.set(estate, (count.get(estate) ?? 0) + 1);
    }
    return count;
  }

  charterCost(city: Id): ResourceBag {
    const cs = this.engine.state.cities[city];
    const rules = this.def(cs?.owner ?? "")?.charters;
    return (cs?.charter ? rules?.changeCost : rules?.cost) ?? {};
  }

  canGrant(faction: Id, city: Id, charter: Id): CommandResult {
    const e = this.engine;
    const cs = e.state.cities[city];
    const rules = this.def(faction)?.charters;
    if (!rules) return { ok: false, reason: "Twój lud nie nadaje przywilejów miejskich." };
    if (cs?.owner !== faction || e.isCrossroads(city)) return { ok: false, reason: "Przywilej można nadać tylko własnej osadzie." };
    if (!rules.list.some((c) => c.id === charter)) return { ok: false, reason: "Nieznany przywilej." };
    if (cs.charter === charter) return { ok: false, reason: "Osada ma już ten przywilej." };
    if (cs.level < rules.level) return { ok: false, reason: `Wymaga osady na poziomie ${rules.level}: ${e.races.outpostName(faction, rules.level)}.` };
    return canAfford(e.state.factions[faction].resources, this.charterCost(city)) ? { ok: true } : { ok: false, reason: "Brak zasobów." };
  }

  /** Monthly yield of a town's charter, before the realm's yield bonuses. */
  output(city: Id, charter = this.charter(city)): ResourceBag {
    const cs = this.engine.state.cities[city];
    if (!charter || !cs?.owner) return {};
    const rate = cs.level * (1 + this.engine.bonus(cs.owner, "charter"));
    return Object.fromEntries(Object.entries(charter.output)
      .filter(([id]) => this.engine.research.data || !id.startsWith("research_"))
      .map(([id, n]) => [id, (n ?? 0) * rate]));
  }

  // ---------------------------------------------------------------- months and petitions

  petition(faction: Id, id: Id): PetitionDef | undefined {
    return this.def(faction)?.petitions.list.find((p) => p.id === id);
  }

  monthly(f: FactionState) {
    const e = this.engine;
    const def = this.def(f.id);
    if (!def || !e.owned(f.id).length) return;
    const court = this.open(f);
    for (const { id } of def.list) {
      const now = this.favour(f.id, id), goal = this.settles(f.id, id);
      court.favour[id] = clamp(now + Math.max(-def.drift, Math.min(def.drift, goal - now)));
    }
    if (court.quiet) {
      court.quiet--;
      return;
    }
    const capital = e.capitalCity(f.id);
    if (!capital || f.notices?.some((n) => n.deep) || nextRandom(e.state) >= def.petitions.chance) return;
    const pool = def.petitions.list.filter((p) => p.when === "low" ? this.mood(f.id, p.estate) === "angry"
      : p.when === "high" ? def.list.every((estate) => this.favour(f.id, estate.id) > 50) : true);
    let roll = nextRandom(e.state) * pool.reduce((sum, p) => sum + p.weight, 0);
    const petition = pool.find((p) => (roll -= p.weight) < 0);
    if (!petition) return;
    court.quiet = def.petitions.quietMonths;
    e.races.ask(f, capital, petition);
  }

  // ---------------------------------------------------------------- orders

  apply(cmd: EstateCommand): CommandResult {
    const e = this.engine;
    const f = e.state.factions[cmd.faction];
    const check = cmd.type === "summonParliament" ? this.canSummon(cmd.faction)
      : cmd.type === "pledgeEstate" ? this.canPledge(cmd.faction, cmd.estate)
      : cmd.type === "voteLaw" ? this.canVote(cmd.faction, cmd.law)
      : cmd.type === "grantCharter" ? this.canGrant(cmd.faction, cmd.city, cmd.charter)
      : this.laws(cmd.faction).some((law) => law.id === cmd.law) ? { ok: true } : { ok: false, reason: "To prawo nie obowiązuje." };
    if (!check.ok) return check;
    const def = this.def(cmd.faction)!;
    const court = this.open(f);
    switch (cmd.type) {
      case "summonParliament": {
        addBag(f.resources, this.sittingCost(f.id), -1);
        const pool = this.bills(f.id).map((law) => law.id);
        const bills: Id[] = [];
        while (bills.length < BILLS && pool.length) bills.push(...pool.splice(Math.floor(nextRandom(e.state) * pool.length), 1));
        court.session = { bills, pledged: [] };
        break;
      }
      case "pledgeEstate":
        addBag(f.resources, def.list.find((x) => x.id === cmd.estate)!.pledge, -1);
        court.session!.pledged.push(cmd.estate);
        this.shift(f, cmd.estate, 4);
        break;
      case "voteLaw": {
        const law = def.laws.find((x) => x.id === cmd.law)!;
        const { passes, yes } = this.forecast(f.id, law);
        delete court.session;
        court.last = e.state.tick;
        if (passes) {
          court.laws.push(law.id);
          for (const estate of def.list) if (law.stances[estate.id]) this.shift(f, estate.id, law.stances[estate.id] * 4);
        } else {
          // The crown is seen to lose, though those it stood up for remember it.
          addBag(f.resources, { unity: -Math.min(5, f.resources.unity ?? 0) });
          for (const estate of def.list) if ((law.stances[estate.id] ?? 0) > 0) this.shift(f, estate.id, 3);
        }
        e.log(f.id, `Parlament ${passes ? "uchwalił" : "odrzucił"} prawo „${law.name}” (${Math.round(yes * 100)}% głosów za).`);
        break;
      }
      case "repealLaw": {
        const law = def.laws.find((x) => x.id === cmd.law)!;
        court.laws = court.laws.filter((id) => id !== law.id);
        for (const estate of def.list) if ((law.stances[estate.id] ?? 0) > 0) this.shift(f, estate.id, -6 * law.stances[estate.id]);
        e.log(f.id, `Uchylono prawo „${law.name}”.`);
        break;
      }
      case "grantCharter": {
        const cs = e.state.cities[cmd.city];
        const old = this.charter(cmd.city);
        addBag(f.resources, this.charterCost(cmd.city), -1);
        cs.charter = cmd.charter;
        const charter = this.charter(cmd.city)!;
        if (old) this.shift(f, old.estate, -10);
        this.shift(f, charter.estate, 5);
        const place = e.cityById.get(cmd.city)!;
        e.log(f.id, `${place.name} otrzymuje przywilej: ${charter.name}.`, place.region);
      }
    }
    f.income = e.monthlyBalance(f.id).total;
    return { ok: true };
  }

  /** The AI keeps Parliament busy with bills that pass, and charters its towns when it has gold to spare. */
  aiTurn(faction: Id) {
    const e = this.engine;
    const def = this.def(faction);
    const f = e.state.factions[faction];
    if (!def || !f) return;
    if (this.laws(faction).length < this.lawSlots(faction) && this.canSummon(faction).ok) {
      this.apply({ type: "summonParliament", faction });
      const bills = () => f.court!.session!.bills.map((id) => def.laws.find((law) => law.id === id)!)
        .map((law) => ({ law, ...this.forecast(faction, law) })).sort((a, b) => b.yes - a.yes);
      for (let best = bills()[0]; !best.passes; best = bills()[0]) {
        const estate = best.votes.find((vote) => !vote.yes && vote.support > -PLEDGE && this.canPledge(faction, vote.estate.id).ok);
        if (!estate || (f.resources.gold ?? 0) < 60) break;
        this.apply({ type: "pledgeEstate", faction, estate: estate.estate.id });
      }
      this.apply({ type: "voteLaw", faction, law: bills()[0].law.id });
    }
    if ((f.resources.gold ?? 0) < 120) return;
    const town = e.owned(faction).find((city) => !this.charter(city) && def.charters.list.some((c) => this.canGrant(faction, city, c.id).ok));
    if (!town) return;
    const charter = [...def.charters.list].sort((a, b) => this.favour(faction, a.estate) - this.favour(faction, b.estate))[0];
    this.apply({ type: "grantCharter", faction, city: town, charter: charter.id });
  }
}

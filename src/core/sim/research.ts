import { raceTechnologies, type RaceDef } from "../data/races";
import type { ContentDef, Id } from "../data/types";
import { REPEAT_COST, RESEARCH_AREAS, RESEARCH_FIELDS, type BonusTarget, type ResearchDef, type ResearchField, type TechnologyDef } from "../data/research";
import { hashString } from "../geo/cities";
import type { FactionState } from "./state";

interface ResearchSlot {
  active: Id | null;
  cards: Id[];
  progress: Record<Id, number>;
  discoveries: Id[];
  draw: number;
}

export interface ResearchState {
  completed: Id[];
  /** How many times each endless study has been finished. */
  repeats?: Record<Id, number>;
  slots: Record<ResearchField, ResearchSlot>;
}

function emptySlot(): ResearchSlot {
  return { active: null, cards: [], progress: {}, discoveries: [], draw: 0 };
}

/** The tree as one race sees it. */
class ResearchView {
  readonly byId: ReadonlyMap<Id, TechnologyDef>;
  readonly gates = new Map<Id, TechnologyDef[]>();
  readonly companyGates = new Map<Id, TechnologyDef[]>();
  readonly improvements = new Map<Id, TechnologyDef[]>();

  constructor(readonly technologies: TechnologyDef[]) {
    this.byId = new Map(technologies.map((tech) => [tech.id, tech]));
    for (const tech of this.byId.values()) {
      for (const effect of tech.effects) {
        if (effect.kind === "gear") continue;
        const index = effect.kind === "building" ? this.gates : effect.kind === "unit" ? this.companyGates : this.improvements;
        if (effect.kind === "bonus" && !effect.target.startsWith("output:")) continue;
        const id = effect.kind === "bonus" ? effect.target.slice("output:".length) : effect.id;
        const matching = index.get(id) ?? [];
        if (!matching.includes(tech)) matching.push(tech);
        index.set(id, matching);
      }
    }
  }
}

export class ResearchSystem {
  /** The shared (human) tree and the cards of every race. For one faction use `technology`. */
  readonly byId: ReadonlyMap<Id, TechnologyDef>;
  private readonly shared: ResearchView;
  private readonly views = new Map<Id, ResearchView>();
  private readonly storedBoost?: number;
  private readonly bonusCache = new WeakMap<FactionState, { completed: number; modifiers: Map<BonusTarget, number> }>();

  /** `content` and `raceOf` give each race its own view of the tree; without them everyone shares one. */
  constructor(readonly data: ResearchDef | undefined, private readonly seed: number,
    content?: ContentDef, private readonly raceOf: (faction: Id) => RaceDef | undefined = () => undefined) {
    this.storedBoost = content?.rules.pace?.storedBoost;
    this.shared = new ResearchView(data?.technologies ?? []);
    const own = (content?.races ?? []).filter((race) => race.research);
    for (const race of own) this.views.set(race.id, new ResearchView(raceTechnologies(content!, race)));
    this.byId = own.length ? new Map([...own.flatMap((race) => race.research!.technologies.map((tech) => [tech.id, tech] as const)), ...this.shared.byId]) : this.shared.byId;
  }

  private view(faction: Id) {
    return this.views.get(this.raceOf(faction)?.id ?? "") ?? this.shared;
  }

  /** Every card this faction's people can ever research. */
  technologies(faction: Id): readonly TechnologyDef[] {
    return this.view(faction).technologies;
  }

  technology(faction: Id, id: Id): TechnologyDef | undefined {
    return this.view(faction).byId.get(id);
  }

  initialize(faction: FactionState, migrateLegacy = false) {
    if (!this.data) return;
    if (!faction.research) {
      faction.research = { completed: [], slots: { magic: emptySlot(), engineering: emptySlot(), society: emptySlot() } };
      for (const field of RESEARCH_AREAS) this.draw(faction, field);
      for (const site of this.data.sites) {
        if (site.unlock && faction.surveyed.includes(site.city)) this.discover(faction, site.unlock);
      }
    }
    // A race got its own cards after this campaign began: deal those it no longer knows again.
    if (this.view(faction.id) !== this.shared) for (const field of RESEARCH_AREAS)
      if (!this.options(faction, field).length) this.draw(faction, field);
    if (migrateLegacy && faction.resources.research) {
      const share = faction.resources.research / RESEARCH_AREAS.length;
      for (const field of RESEARCH_AREAS) {
        const id = RESEARCH_FIELDS[field].resource;
        faction.resources[id] = (faction.resources[id] ?? 0) + share;
      }
      faction.resources.research = 0;
    }
  }

  /** What a card costs this realm now: endless studies grow dearer. */
  cost(faction: FactionState, tech: TechnologyDef): number {
    return tech.kind === "repeatable" ? Math.round(tech.cost * REPEAT_COST ** (faction.research?.repeats?.[tech.id] ?? 0)) : tech.cost;
  }

  /** Studied and closed: endless studies never are. */
  private done(completed: { has(id: Id): boolean }, tech: TechnologyDef | undefined) {
    return !!tech && tech.kind !== "repeatable" && completed.has(tech.id);
  }

  private available(tech: TechnologyDef, completed: ReadonlySet<Id>, previousTier: ReadonlyMap<number, number>) {
    return !this.done(completed, tech)
      && (tech.tier <= 1 || (previousTier.get(tech.tier - 1) ?? 0) >= this.data!.previousTier)
      && (tech.requires ?? []).every((id) => completed.has(id))
      && (!tech.requiresAny?.length || tech.requiresAny.some((id) => completed.has(id)));
  }

  private draw(faction: FactionState, field: ResearchField) {
    const state = faction.research!;
    const slot = state.slots[field];
    const previous = new Set(slot.cards);
    const completed = new Set(state.completed);
    const tiers = new Map<number, number>();
    for (const id of completed) {
      const tech = this.technology(faction.id, id);
      if (tech?.field === field) tiers.set(tech.tier, (tiers.get(tech.tier) ?? 0) + 1);
    }
    const pool = this.view(faction.id).technologies.filter((tech) => tech.field === field && !tech.discoveryOnly && this.available(tech, completed, tiers));
    // The further a realm has come, the less it is offered the basics it skipped. Cards that open buildings and troops keep their weight.
    let open = 1;
    while ((tiers.get(open) ?? 0) >= this.data!.previousTier) open++;
    const weight = (tech: TechnologyDef) => tech.weight * (previous.has(tech.id) ? 0.5 : 1)
      * (tech.effects.some((fx) => fx.kind === "building" || fx.kind === "unit") ? 1 : 0.7 ** Math.max(0, open - tech.tier - 1));
    const cards: Id[] = [];
    slot.draw++;
    while (cards.length < this.data!.choices && pool.length) {
      let total = 0;
      const weights = pool.map((tech) => total += weight(tech));
      const hash = hashString(`${this.seed}:${faction.id}:${field}:${slot.draw}:${cards.length}`);
      const mixed = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
      const roll = ((mixed ^ (mixed >>> 15)) >>> 0) / 4294967296 * total;
      const index = weights.findIndex((weight) => weight > roll);
      cards.push(pool.splice(index, 1)[0].id);
    }
    slot.cards = cards;
  }

  options(faction: FactionState, field: ResearchField): TechnologyDef[] {
    const state = faction.research;
    if (!state || !RESEARCH_AREAS.includes(field)) return [];
    const slot = state.slots[field];
    const completed = new Set(state.completed);
    return [...new Set([...slot.cards, ...slot.discoveries, ...Object.keys(slot.progress)])]
      .map((id) => this.technology(faction.id, id))
      .filter((tech): tech is TechnologyDef => tech?.field === field && !this.done(completed, tech));
  }

  select(faction: FactionState, field: ResearchField, technology: Id | null) {
    if (!RESEARCH_AREAS.includes(field)) return false;
    const slot = faction.research?.slots[field];
    if (!slot) return false;
    if (technology !== null && !this.options(faction, field).some((option) => option.id === technology)) return false;
    slot.active = technology;
    return true;
  }

  discover(faction: FactionState, id: Id) {
    const tech = this.technology(faction.id, id);
    if (!tech || !faction.research || faction.research.completed.includes(id)) return;
    const discoveries = faction.research.slots[tech.field].discoveries;
    if (!discoveries.includes(id)) discoveries.push(id);
  }

  advance(faction: FactionState, autonomous: boolean): TechnologyDef[] {
    const state = faction.research;
    if (!state) return [];
    const completed: TechnologyDef[] = [];
    for (const field of RESEARCH_AREAS) {
      const slot = state.slots[field];
      if (!slot.active && autonomous) {
        slot.active = this.options(faction, field).sort((a, b) => this.cost(faction, a) - this.cost(faction, b) || a.id.localeCompare(b.id))[0]?.id ?? null;
      }
      const tech = slot.active && this.technology(faction.id, slot.active);
      if (!tech || (tech.kind !== "repeatable" && state.completed.includes(tech.id))) {
        slot.active = null;
        continue;
      }
      const resource = RESEARCH_FIELDS[field].resource;
      const progress = slot.progress[tech.id] ?? 0;
      const remaining = Math.max(0, this.cost(faction, tech) - progress);
      // As in Stellaris, a stockpile only speeds studies up: a month takes at most twice what a month brings in.
      const limit = this.storedBoost === undefined ? Infinity : this.storedBoost * Math.max(0, faction.income[resource] ?? 0);
      const used = Math.min(Math.max(0, faction.resources[resource] ?? 0), remaining, limit);
      if (used > 0) faction.resources[resource] -= used;
      if (used < remaining) {
        if (used > 0) slot.progress[tech.id] = progress + used;
        continue;
      }
      if (!state.completed.includes(tech.id)) state.completed.push(tech.id);
      if (tech.kind === "repeatable") (state.repeats ??= {})[tech.id] = (state.repeats[tech.id] ?? 0) + 1;
      slot.active = null;
      delete slot.progress[tech.id];
      slot.discoveries = slot.discoveries.filter((id) => id !== tech.id);
      this.draw(faction, field);
      completed.push(tech);
    }
    return completed;
  }

  buildingGate(faction: FactionState, building: Id): TechnologyDef[] {
    const gates = this.view(faction.id).gates.get(building) ?? [];
    return gates.some((tech) => faction.research?.completed.includes(tech.id)) ? [] : gates;
  }

  buildingTechnologies(building: Id, faction: Id = "") {
    const view = this.view(faction);
    return [...new Set([...(view.gates.get(building) ?? []), ...(view.improvements.get(building) ?? [])])];
  }

  companyGate(faction: FactionState, company: Id): TechnologyDef[] {
    const gates = this.view(faction.id).companyGates.get(company) ?? [];
    return gates.some((tech) => faction.research?.completed.includes(tech.id)) ? [] : gates;
  }

  bonus(faction: FactionState | undefined, target: BonusTarget): number {
    const completed = faction?.research?.completed;
    if (!faction || !completed?.length) return 0;
    let cache = this.bonusCache.get(faction);
    const repeats = faction.research!.repeats ?? {};
    const studied = completed.length + Object.values(repeats).reduce((sum, n) => sum + n, 0);
    if (cache?.completed !== studied) {
      const modifiers = new Map<BonusTarget, number>();
      for (const id of completed) {
        for (const effect of this.technology(faction.id, id)?.effects ?? []) {
          if (effect.kind === "bonus") modifiers.set(effect.target, (modifiers.get(effect.target) ?? 0) + effect.amount * (repeats[id] ?? 1));
        }
      }
      cache = { completed: studied, modifiers };
      this.bonusCache.set(faction, cache);
    }
    return cache.modifiers.get(target) ?? 0;
  }
}

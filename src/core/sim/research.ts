import type { Id } from "../data/types";
import { RESEARCH_AREAS, RESEARCH_FIELDS, type BonusTarget, type ResearchDef, type ResearchField, type TechnologyDef } from "../data/research";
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
  slots: Record<ResearchField, ResearchSlot>;
}

function emptySlot(): ResearchSlot {
  return { active: null, cards: [], progress: {}, discoveries: [], draw: 0 };
}

export class ResearchSystem {
  readonly byId: ReadonlyMap<Id, TechnologyDef>;
  private readonly gates = new Map<Id, TechnologyDef[]>();
  private readonly companyGates = new Map<Id, TechnologyDef[]>();
  private readonly improvements = new Map<Id, TechnologyDef[]>();
  private readonly bonusCache = new WeakMap<FactionState, { completed: number; modifiers: Map<BonusTarget, number> }>();

  constructor(readonly data: ResearchDef | undefined, private readonly seed: number) {
    this.byId = new Map(data?.technologies.map((tech) => [tech.id, tech]));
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

  initialize(faction: FactionState, migrateLegacy = false) {
    if (!this.data) return;
    if (!faction.research) {
      faction.research = { completed: [], slots: { magic: emptySlot(), engineering: emptySlot(), society: emptySlot() } };
      for (const field of RESEARCH_AREAS) this.draw(faction, field);
      for (const site of this.data.sites) {
        if (site.unlock && faction.surveyed.includes(site.city)) this.discover(faction, site.unlock);
      }
    }
    if (migrateLegacy && faction.resources.research) {
      const share = faction.resources.research / RESEARCH_AREAS.length;
      for (const field of RESEARCH_AREAS) {
        const id = RESEARCH_FIELDS[field].resource;
        faction.resources[id] = (faction.resources[id] ?? 0) + share;
      }
      faction.resources.research = 0;
    }
  }

  private available(tech: TechnologyDef, completed: ReadonlySet<Id>, previousTier: ReadonlyMap<number, number>) {
    return !completed.has(tech.id)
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
      const tech = this.byId.get(id);
      if (tech?.field === field) tiers.set(tech.tier, (tiers.get(tech.tier) ?? 0) + 1);
    }
    const pool = this.data!.technologies.filter((tech) => tech.field === field && !tech.discoveryOnly && this.available(tech, completed, tiers));
    const cards: Id[] = [];
    slot.draw++;
    while (cards.length < this.data!.choices && pool.length) {
      let total = 0;
      const weights = pool.map((tech) => total += tech.weight * (previous.has(tech.id) ? 0.5 : 1));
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
    return [...new Set([...slot.cards, ...slot.discoveries, ...Object.keys(slot.progress)])]
      .filter((id) => !state.completed.includes(id) && this.byId.get(id)?.field === field)
      .map((id) => this.byId.get(id)!);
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
    const tech = this.byId.get(id);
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
        slot.active = this.options(faction, field).sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id))[0]?.id ?? null;
      }
      const tech = slot.active && this.byId.get(slot.active);
      if (!tech || state.completed.includes(tech.id)) {
        slot.active = null;
        continue;
      }
      const resource = RESEARCH_FIELDS[field].resource;
      const progress = slot.progress[tech.id] ?? 0;
      const remaining = Math.max(0, tech.cost - progress);
      const used = Math.min(Math.max(0, faction.resources[resource] ?? 0), remaining);
      if (used > 0) faction.resources[resource] -= used;
      if (used < remaining) {
        if (used > 0) slot.progress[tech.id] = progress + used;
        continue;
      }
      state.completed.push(tech.id);
      slot.active = null;
      delete slot.progress[tech.id];
      slot.discoveries = slot.discoveries.filter((id) => id !== tech.id);
      this.draw(faction, field);
      completed.push(tech);
    }
    return completed;
  }

  buildingGate(faction: FactionState, building: Id): TechnologyDef[] {
    const gates = this.gates.get(building) ?? [];
    return gates.some((tech) => faction.research?.completed.includes(tech.id)) ? [] : gates;
  }

  buildingTechnologies(building: Id) {
    return [...new Set([...(this.gates.get(building) ?? []), ...(this.improvements.get(building) ?? [])])];
  }

  companyGate(faction: FactionState, company: Id): TechnologyDef[] {
    const gates = this.companyGates.get(company) ?? [];
    return gates.some((tech) => faction.research?.completed.includes(tech.id)) ? [] : gates;
  }

  bonus(faction: FactionState | undefined, target: BonusTarget): number {
    const completed = faction?.research?.completed;
    if (!faction || !completed?.length) return 0;
    let cache = this.bonusCache.get(faction);
    if (cache?.completed !== completed.length) {
      const modifiers = new Map<BonusTarget, number>();
      for (const id of completed) {
        for (const effect of this.byId.get(id)?.effects ?? []) {
          if (effect.kind === "bonus") modifiers.set(effect.target, (modifiers.get(effect.target) ?? 0) + effect.amount);
        }
      }
      cache = { completed: completed.length, modifiers };
      this.bonusCache.set(faction, cache);
    }
    return cache.modifiers.get(target) ?? 0;
  }
}

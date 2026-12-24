import type { BonusTarget, ResearchEffect, ResearchPoints, TechnologyDef } from "./research";
import type { BuildingDef, CompanyDef, ContentDef, Id, PointOfInterestDef, ResourceBag, ResourceDef, ScenarioDef } from "./types";
import type { LeaderCandidate } from "../sim/leaders";

/**
 * Playable races (public/data/content/races.json, docs/systems/DWARVES.md).
 *
 * base.json holds the human set and everything shared. A race adds its own buildings,
 * companies, cards and leaders on top. A race building names the human building it stands in
 * for (`counterpart`), so shared rules (barracks, districts, deposits) work for every race
 * and a captured town can be taken over by its new owners.
 */
export const HUMAN = "human";

export interface RaceBonus { target: BonusTarget; amount: number }

export interface RaceTraitDef {
  id: Id;
  name: string;
  description: string;
  /** Always on. Negative amounts are drawbacks. */
  bonuses: RaceBonus[];
}

/** A dwarven clan that may lead the moot: one leads at a time, with its gift and its price. */
export interface ClanDef {
  id: Id;
  name: string;
  motto: string;
  description: string;
  color: string;
  bonuses: RaceBonus[];
}

export type DeepStance = "careful" | "steady" | "greedy";

export interface DeepTierDef {
  level: number;
  name: string;
  description: string;
  cost: ResourceBag;
  days: number;
  /** Outpost level the town needs. */
  outpost: number;
  /** Monthly output of the whole tier at full staffing (replaces the tier above, not added to it). */
  output: ResourceBag;
  jobs: number;
  housing: number;
  districtSlots: number;
  /** How much the deep stirs each month at this depth. */
  unrest: number;
}

export type DeepEffect =
  | { kind: "resources"; bag: ResourceBag }
  | { kind: "modifier"; name: string; income: ResourceBag; months: number }
  | { kind: "deposit"; bag: ResourceBag }
  | { kind: "unrest"; amount: number }
  /** Share of the town's people lost. */
  | { kind: "people"; share: number }
  /** The lowest tier caves in. */
  | { kind: "collapse" };

export interface DeepOptionDef {
  label: string;
  /** What the player is told before choosing. */
  hint: string;
  cost?: ResourceBag;
  /** Success roll; an army in the town adds `army`. Without it the option always succeeds. */
  risk?: { chance: number; army?: number };
  success: { text: string; effects: DeepEffect[] };
  failure?: { text: string; effects: DeepEffect[] };
}

export interface DeepEventDef {
  id: Id;
  title: string;
  text: string;
  minLevel: number;
  weight: number;
  /** Happens at most once in a town. */
  once?: boolean;
  options: DeepOptionDef[];
}

export interface DeepDef {
  terrains: Id[];
  occupation: Id;
  tiers: DeepTierDef[];
  stances: Record<DeepStance, { name: string; description: string; output: number; unrest: number }>;
  /** Unrest that fades each month by itself, and what calms it further. */
  calm: { base: number; ward: Id; perWardLevel: number; army: number };
  /** Below this unrest nothing wakes. */
  threshold: number;
  events: DeepEventDef[];
}

export interface RaceDef {
  id: Id;
  name: string;
  adjective: string;
  tagline: string;
  description: string;
  /** Points shown when choosing a race: what it plays like. */
  highlights: string[];
  color: string;
  /** Missing for a race that is not in the game yet. */
  traits: RaceTraitDef[];
  terrain?: { favoured: Id[]; bonus: number; poor: Id[]; penalty: number };
  /** Raw materials of its own in the stores at the start. */
  start?: ResourceBag;
  /** Names of outpost levels 1..6. */
  outpostNames?: string[];
  /** Names of the council seats. */
  offices?: Partial<Record<"marshal" | "steward" | "scholar", string>>;
  leaders?: { scouts: string[]; candidates: LeaderCandidate[]; epic: LeaderCandidate[] };
  buildings?: BuildingDef[];
  companies?: CompanyDef[];
  occupations?: { id: Id; name: string }[];
  pointsOfInterest?: PointOfInterestDef[];
  research?: {
    /** Branches of the shared tree this race has no use for: "magic.shadowcraft". */
    hidden: string[];
    /** Shared cards under another name, with effects of their own added. */
    variants: Record<Id, { name?: string; branch?: string; add?: ResearchEffect[] }>;
    technologies: TechnologyDef[];
    /** Research points from this race's own buildings (others follow their counterpart). */
    buildings: Record<Id, ResearchPoints>;
  };
  deeps?: DeepDef;
  clans?: { cost: ResourceBag; cooldownMonths: number; list: ClanDef[] };
}

export interface RacesFile {
  races: RaceDef[];
  /** Raw materials only some races use, the works that dig them (open to everyone) and where they lie. */
  shared?: { resources: ResourceDef[]; buildings: BuildingDef[]; deposits: Record<Id, ResourceBag> };
}

/** Adds the races' buildings, companies and trades to the shared content. */
export function mergeRaces(content: ContentDef, file: RacesFile): ContentDef {
  const races = file.races;
  const own = <T extends object>(race: RaceDef, list: T[] | undefined) => (list ?? []).map((item) => ({ ...item, race: race.id }));
  const buildings = [...content.buildings, ...file.shared?.buildings ?? [], ...races.flatMap((race) => own(race, race.buildings))];
  const research = content.research && {
    ...content.research,
    buildings: {
      ...content.research.buildings,
      ...Object.fromEntries(buildings.flatMap((b) => {
        const points = b.counterpart && content.research!.buildings[b.counterpart];
        return points ? [[b.id, points]] : [];
      })),
      ...Object.assign({}, ...races.map((race) => race.research?.buildings ?? {})),
    },
  };
  return {
    ...content, races, buildings, research,
    resources: [...content.resources, ...file.shared?.resources ?? []],
    deposits: { ...content.deposits, ...file.shared?.deposits },
    companies: [...content.companies ?? [], ...races.flatMap((race) => own(race, race.companies))],
    occupations: [...content.occupations ?? [], ...races.flatMap((race) => race.occupations ?? [])],
    pointsOfInterest: [...content.pointsOfInterest ?? [], ...races.flatMap((race) => race.pointsOfInterest ?? [])],
  };
}

export function raceOfFaction(content: Pick<ContentDef, "races">, scenario: Pick<ScenarioDef, "factions">, faction: Id): RaceDef | undefined {
  const id = scenario.factions.find((f) => f.id === faction)?.race ?? HUMAN;
  return content.races?.find((race) => race.id === id);
}

/** The building this race raises in the place of a shared one: "barracks" → its own barracks. */
export function raceBuilding(content: ContentDef, race: Id, id: Id): Id {
  const canonical = canonicalBuilding(content, id);
  if (race === HUMAN) return canonical;
  return content.buildings.find((b) => b.race === race && b.counterpart === canonical)?.id ?? canonical;
}

export function canonicalBuilding(content: ContentDef, id: Id): Id {
  return content.buildings.find((b) => b.id === id)?.counterpart ?? id;
}

/** What a race may raise: its own set, and shared buildings nothing of its own stands in for. */
export function raceBuildings(content: ContentDef, race: Id): BuildingDef[] {
  const replaced = new Set(content.buildings.filter((b) => b.race === race && b.counterpart).map((b) => b.counterpart));
  return content.buildings.filter((b) => b.race ? b.race === race : !replaced.has(b.id));
}

/** The scenario as seen by a player who picked this realm: the one it was written for joins the AI. */
export function playAs(scenario: ScenarioDef, faction: Id): ScenarioDef {
  const seat = scenario.originalPlayer ?? scenario.playerFaction;
  return scenario.factions.some((f) => f.id === faction && f.playable)
    ? { ...scenario, playerFaction: faction, originalPlayer: seat } : scenario;
}

/** The technologies as one race knows them: without useless branches, with its own names and cards. */
export function raceTechnologies(content: ContentDef, race: RaceDef | undefined): TechnologyDef[] {
  const shared = content.research?.technologies ?? [];
  const own = race?.research;
  if (!own || !race) return shared;
  const companies = new Map(content.companies?.map((c) => [c.id, c]));
  const usable = (effect: ResearchEffect): ResearchEffect[] => {
    if (effect.kind === "building") return [{ ...effect, id: raceBuilding(content, race.id, effect.id) }];
    if (effect.kind === "bonus" && effect.target.startsWith("output:"))
      return [{ ...effect, target: `output:${raceBuilding(content, race.id, effect.target.slice(7))}` }];
    if (effect.kind === "unit") return companies.get(effect.id)?.race === race.id ? [effect] : [];
    return [effect];
  };
  const list = shared.flatMap((tech) => {
    if (own.hidden.some((branch) => tech.id.startsWith(`${branch}.`))) return [];
    const variant = own.variants[tech.id];
    const effects = [...tech.effects.flatMap(usable), ...variant?.add ?? []];
    return effects.length ? [{ ...tech, name: variant?.name ?? tech.name, branch: variant?.branch ?? tech.branch, effects }] : [];
  });
  return [...list, ...own.technologies];
}

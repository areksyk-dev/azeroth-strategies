import type { GearLevel } from "./armory";
import type { Id, ResourceBag } from "./types";

export const RESEARCH_FIELDS = {
  magic: { name: "Magic", resource: "research_magic", icon: "res-magic", color: "#ac7af3" },
  engineering: { name: "Engineering", resource: "research_engineering", icon: "res-engineering", color: "#f0a75c" },
  society: { name: "Social Development", resource: "research_society", icon: "res-society", color: "#83c7a6" },
} as const;

export type ResearchField = keyof typeof RESEARCH_FIELDS;
export const RESEARCH_AREAS = Object.keys(RESEARCH_FIELDS) as ResearchField[];
export type ResearchPoints = Partial<Record<ResearchField, number>>;
export type BonusTarget = "housing" | "growth" | "construction" | "training" | "claim" | "armyCapacity" | "militaryCapacity"
  /** Speed of marching armies, days needed to take a town, yield of the deeps and how fast they stir. */
  | "march" | "occupy" | "deepYield" | "deepUnrest"
  | `yield:${Id}` | `output:${Id}` | `research:${ResearchField}`;
export type ResearchEffect =
  | { kind: "bonus"; target: BonusTarget; amount: number }
  | { kind: "building"; id: Id }
  | { kind: "unit"; id: Id; name: string }
  | { kind: "gear"; id: Id; level: GearLevel };

export interface TechnologyDef {
  id: Id;
  name: string;
  field: ResearchField;
  branch: string;
  artwork?: string;
  tier: number;
  cost: number;
  weight: number;
  requires?: Id[];
  requiresAny?: Id[];
  discoveryOnly?: boolean;
  effects: ResearchEffect[];
}

export const PLAIN_BONUSES = ["housing", "growth", "construction", "training", "claim", "armyCapacity", "militaryCapacity",
  "march", "occupy", "deepYield", "deepUnrest"] as const;

export interface ResearchDef {
  choices: number;
  previousTier: number;
  technologies: TechnologyDef[];
  baseIncome: ResearchPoints;
  buildings: Record<Id, ResearchPoints>;
  sites: { city: Id; building?: Id; income?: ResearchPoints; discovery?: ResearchPoints; unlock?: Id }[];
}

export function researchBag(points: ResearchPoints): ResourceBag {
  return Object.fromEntries(RESEARCH_AREAS.filter((field) => points[field]).map((field) => [RESEARCH_FIELDS[field].resource, points[field]]));
}

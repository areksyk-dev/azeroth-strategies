import type { StoryDef } from "./stories";
import type { Id, ResourceBag, Vec2 } from "./types";

/** The sea: ports, ships and expeditions (public/data/content/naval.json, stories in sea-stories.json). */
export interface HarborDef {
  /** 1 = a fishing or smugglers' port, 2 = a great trade port. */
  size: 1 | 2;
  /** Where ships moor, measured from the settlement: on the shore, or in a bay next to the town. */
  dock: Vec2;
}

export type ShipKind = "transport" | "warship";
export type Ships = Record<ShipKind, number>;

export interface ShipDef {
  id: ShipKind;
  name: string;
  /** Genitive plural, for sentences ("brak statków transportowych"). */
  many: string;
  text: string;
  cost: ResourceBag;
  days: number;
  /** Gold a month. */
  upkeep: number;
  /** How much an expedition can carry home in one such ship. */
  hold: number;
}

export interface YardLevelDef {
  name: string;
  cost: ResourceBag;
  days: number;
  /** Ships built at the same time. */
  slips: number;
  /** Building time multiplier. */
  pace: number;
}

/** A kind of expedition ports offer from time to time. */
export interface ExpeditionDef {
  id: Id;
  name: string;
  text: string;
  /** Themes of the stories it meets. */
  tags: Id[];
  /** Only these ports offer it. Missing = any port. */
  ports?: Id[];
  /** Only great ports offer it. */
  great?: boolean;
  /** Length of the way there, map units beyond the port's own waters. */
  range: [number, number];
  /** Price of fitting it out, and what each ship adds. */
  cost: ResourceBag;
  costPerShip: ResourceBag;
  min: Ships;
  /** Days on the spot before anything can happen. */
  stay: [number, number];
  /** Chance that anything happens at all. */
  luck: number;
  /** Chance of pirates on the way home with a cargo. */
  danger: number;
  weight?: number;
}

/** What a story at sea does. */
export type SeaEffect =
  /** Cargo: it counts once it is brought home, and only as much as the ships can carry. */
  | { kind: "loot"; bag: ResourceBag }
  /** Fame, knowledge, promises: reach the realm at once. Negative = a loss. */
  | { kind: "gain"; bag: ResourceBag }
  /** A relic, brought home with the ships. */
  | { kind: "item"; id: Id }
  /** Damage to hulls: every 80 sink a ship. */
  | { kind: "damage"; amount: number }
  /** Ships joining (positive) or lost (negative). */
  | { kind: "ships"; transport?: number; warship?: number }
  /** A sea battle, fought at once. What the story gives besides counts only when it is won. */
  | { kind: "battle"; foe: Id; warship: number; transport?: number; prize?: ResourceBag }
  /** Coastal places near the ship become surveyed. */
  | { kind: "survey"; count: number }
  /** A realm-wide monthly bonus for a number of months. */
  | { kind: "modifier"; name: string; income: ResourceBag; months: number }
  /** The realm remembers it: a tag for stories of later expeditions. */
  | { kind: "mark"; id: Id }
  /** The ships need more time here. */
  | { kind: "delay"; days: number };

/** Who can be met in a sea battle besides other realms. */
export interface SeaFoeDef {
  id: Id;
  name: string;
  color: string;
  /** Fighting quality of the crews, 1 = ordinary. */
  skill: number;
  /** Monsters and ghosts look different from ships. */
  look?: "ship" | "ghost" | "beast";
}

export interface NavalDef {
  /** Sea ports by settlement id. River and lake landings are not here. */
  harbors: Record<Id, HarborDef>;
  /** Monthly income of a port's owner by port size, with no building or workers needed. */
  portIncome: Record<"1" | "2", ResourceBag>;
  ships?: ShipDef[];
  yards?: YardLevelDef[];
  expeditions?: ExpeditionDef[];
  foes?: SeaFoeDef[];
  /** Stories of the sea (content/sea-stories.json). */
  stories?: StoryDef<SeaEffect>[];
}

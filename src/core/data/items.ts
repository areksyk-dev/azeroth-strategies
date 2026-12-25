import type { Id, ResourceBag } from "./types";

export type ItemRarity = "common" | "rare" | "legendary";

/**
 * A relic a realm can own ("Relikty" in the interface): brought home by expeditions, won from
 * monsters, traded. Data lives in public/data/content/items.json; other systems may append their own lists.
 */
export interface ItemDef {
  id: Id;
  name: string;
  text: string;
  rarity: ItemRarity;
  /** What it brings its owner every month. */
  income?: ResourceBag;
  /** There is only one: it cannot be found again while any realm holds it. */
  unique?: boolean;
  /** Worth in gold, for trade. */
  value?: number;
}

/** A relic in a realm's treasury. */
export interface OwnedItem {
  id: Id;
  date: { year: number; month: number; day: number };
  /** Where it came from, for the player ("Wyprawa: Wraki Cichej Zatoki"). */
  from: string;
}

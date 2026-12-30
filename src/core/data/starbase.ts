import type { Id, ResourceBag } from "./types";

/** Who mans a defensive work in battle. */
export type GarrisonRole = "ranged" | "siege" | "mage";

/**
 * A module of an outpost: what a starbase's modules and defence platforms are in this world.
 * Defensive works fight for the town as companies of its garrison; the others help its business.
 */
export interface OutpostModuleDef {
  id: Id;
  name: string;
  description: string;
  cost: ResourceBag;
  days: number;
  upkeep: ResourceBag;
  /** Lowest outpost level that can raise it. */
  minLevel: number;
  /** A defensive work: the crew that fights from it. */
  garrison?: GarrisonRole;
  /** Only one per outpost. */
  unique?: boolean;
  income?: ResourceBag;
  /** Shorter company training here (share). */
  training?: number;
  /** Longer for an enemy to take the town over (share). */
  siege?: number;
}

export const OUTPOST_MODULES: OutpostModuleDef[] = [
  { id: "archer_tower", name: "Strażnica łucznicza", description: "Łucznicy na wieży strzelają do każdego, kto idzie na posterunek.", cost: { gold: 40, wood: 30 }, days: 90, upkeep: { gold: 1 }, minLevel: 1, garrison: "ranged" },
  { id: "ballista_bastion", name: "Bastion balist", description: "Kamienny bastion z balistami, groźny dla zwartych szyków.", cost: { gold: 70, wood: 30, stone: 30 }, days: 120, upkeep: { gold: 2 }, minLevel: 2, garrison: "siege" },
  { id: "arcane_spire", name: "Wieża arkanów", description: "Magowie z wieży rażą napastników zaklęciami.", cost: { gold: 80, stone: 40, mana: 20 }, days: 150, upkeep: { gold: 2 }, minLevel: 3, garrison: "mage" },
  { id: "ramparts", name: "Mury i fosa", description: "Wróg dużo dłużej zajmuje miejsce.", cost: { gold: 60, stone: 80 }, days: 150, upkeep: { gold: 1 }, minLevel: 2, unique: true, siege: 0.6 },
  { id: "muster_ground", name: "Plac werbunkowy", description: "Oddziały szkolą się tu szybciej.", cost: { gold: 50, wood: 30 }, days: 90, upkeep: { gold: 1 }, minLevel: 1, unique: true, training: 0.25 },
  { id: "toll_house", name: "Komora celna", description: "Opłaty od kupców na trakcie.", cost: { gold: 60, wood: 20 }, days: 90, upkeep: {}, minLevel: 1, unique: true, income: { gold: 4 } },
  { id: "quartermaster", name: "Kwatermistrzostwo", description: "Werbownicy ściągają rekrutów z okolicy.", cost: { gold: 60, wood: 30 }, days: 90, upkeep: { gold: 1 }, minLevel: 2, unique: true, income: { manpower: 3 } },
];

export const outpostModule = (id: Id) => OUTPOST_MODULES.find((m) => m.id === id);

/** Defence platforms and service modules have places of their own, like a starbase's platforms and modules. */
export type ModuleKind = "defence" | "service";
export const moduleKind = (def: OutpostModuleDef): ModuleKind => def.garrison || def.siege ? "defence" : "service";

/** Places of an outpost level (1..6): a platform per level; services grow from two to four. */
export const moduleSlots = (level: number, kind: ModuleKind) =>
  level <= 0 ? 0 : kind === "defence" ? Math.min(6, level) : Math.min(4, 1 + Math.ceil(level / 2));

import type { Id } from "../data/types";

export type ShipRole = "transport" | "warship";
export type ShipStyle = "human" | "dwarf" | "orc" | "tauren";
/** What makes a class fight unlike the others. */
export type ShipSpecial = "fire" | "mortar" | "ram" | "rune" | "hooks" | "storm";

/**
 * How a ship fights and how large it is. Prices, building times and holds are in naval.json;
 * a class here has the same id. Lengths are units of the sea battle map.
 */
export interface ShipClass {
  id: Id;
  role: ShipRole;
  style: ShipStyle;
  hull: number;
  crew: number;
  /** Guns on each side. */
  guns: number;
  /** Damage of a ball, 1 = an ordinary gun. */
  shot: number;
  range: number;
  /** Seconds between broadsides, 1 = ordinary. */
  reload: number;
  speed: number;
  turn: number;
  /** Share of every hit the hull shrugs off. */
  armor: number;
  /** How easily it catches fire. */
  tinder: number;
  /** Weight in the balance of a battle, 1 = the ordinary warship. */
  power: number;
  long: number;
  wide: number;
  /** Masts, or chimneys of the steam ships: shot away one by one. */
  masts: number;
  special?: ShipSpecial;
}

const ship = (id: Id, role: ShipRole, style: ShipStyle, s: Omit<ShipClass, "id" | "role" | "style" | "armor" | "tinder" | "range" | "reload" | "shot"> & Partial<ShipClass>): ShipClass =>
  ({ range: 185, reload: 1, shot: 1, armor: style === "dwarf" ? 0.18 : 0, tinder: style === "dwarf" ? 0.55 : 1, ...s, id, role, style });

const CLASSES: ShipClass[] = [
  // Human ships: wood, canvas and wind. Quick and many-gunned, but they burn.
  ship("transport", "transport", "human", { hull: 78, crew: 22, guns: 2, speed: 19, turn: 0.32, power: 0.2, long: 42, wide: 16.5, masts: 2 }),
  ship("caravel", "transport", "human", { hull: 58, crew: 16, guns: 1, speed: 29, turn: 0.52, power: 0.12, long: 34, wide: 11.5, masts: 2 }),
  ship("galleon", "transport", "human", { hull: 130, crew: 34, guns: 5, speed: 16, turn: 0.26, power: 0.5, long: 55, wide: 19, masts: 3 }),
  ship("cutter", "warship", "human", { hull: 70, crew: 35, guns: 4, reload: 0.8, speed: 32, turn: 0.68, power: 0.6, long: 34, wide: 10.5, masts: 1 }),
  ship("warship", "warship", "human", { hull: 110, crew: 56, guns: 7, speed: 25, turn: 0.46, power: 1, long: 48, wide: 14, masts: 3 }),
  ship("fireship", "warship", "human", { hull: 94, crew: 36, guns: 3, speed: 26, turn: 0.5, power: 1.15, long: 43, wide: 14, masts: 2, special: "fire", tinder: 0.7 }),
  ship("liner", "warship", "human", { hull: 185, crew: 86, guns: 11, speed: 19, turn: 0.31, power: 2, long: 64, wide: 18, masts: 3 }),
  // Dwarven ships: iron, steam and patience. Slow and few-gunned, but hard to sink.
  ship("barge", "transport", "dwarf", { hull: 100, crew: 20, guns: 2, speed: 16, turn: 0.28, power: 0.3, long: 41, wide: 19, masts: 1 }),
  ship("steamer", "transport", "dwarf", { hull: 72, crew: 16, guns: 1, speed: 26, turn: 0.42, power: 0.18, long: 37, wide: 13, masts: 1 }),
  ship("ark", "transport", "dwarf", { hull: 170, crew: 32, guns: 3, shot: 1.3, speed: 14, turn: 0.23, power: 0.6, long: 55, wide: 22, masts: 2 }),
  ship("ram", "warship", "dwarf", { hull: 114, crew: 49, guns: 2, shot: 1.3, speed: 31, turn: 0.5, power: 1, long: 42, wide: 12.5, masts: 1, armor: 0.25, special: "ram" }),
  ship("ironclad", "warship", "dwarf", { hull: 145, crew: 54, guns: 5, shot: 1.4, reload: 1.15, speed: 20, turn: 0.36, power: 1.25, long: 46, wide: 17, masts: 1, armor: 0.25 }),
  ship("mortar", "warship", "dwarf", { hull: 96, crew: 34, guns: 2, shot: 1.3, speed: 17, turn: 0.32, power: 1.05, long: 44, wide: 17.5, masts: 1, special: "mortar" }),
  ship("runeship", "warship", "dwarf", { hull: 158, crew: 60, guns: 7, shot: 1.4, reload: 1.15, speed: 16, turn: 0.26, power: 2.2, long: 61, wide: 21, masts: 2, armor: 0.25, special: "rune" }),
  // Orcish ships: many hands, few guns. They want to be alongside, and the sooner the better.
  ship("or_hauler", "transport", "orc", { hull: 82, crew: 30, guns: 1, speed: 20, turn: 0.34, power: 0.22, long: 43, wide: 16, masts: 1 }),
  ship("or_wolfboat", "transport", "orc", { hull: 52, crew: 22, guns: 1, speed: 31, turn: 0.55, power: 0.14, long: 34, wide: 10.5, masts: 1 }),
  ship("or_camp", "transport", "orc", { hull: 150, crew: 60, guns: 3, speed: 15, turn: 0.24, power: 0.6, long: 56, wide: 21, masts: 2 }),
  ship("or_reaver", "warship", "orc", { hull: 86, crew: 62, guns: 3, speed: 31, turn: 0.6, power: 0.9, long: 42, wide: 11.5, masts: 2, special: "hooks" }),
  ship("or_spikeship", "warship", "orc", { hull: 118, crew: 72, guns: 5, shot: 1.15, speed: 25, turn: 0.44, power: 1.1, long: 48, wide: 14.5, masts: 2 }),
  ship("or_catapult", "warship", "orc", { hull: 98, crew: 44, guns: 1, speed: 18, turn: 0.32, power: 1.1, long: 45, wide: 17.5, masts: 1, special: "mortar" }),
  ship("or_dread", "warship", "orc", { hull: 176, crew: 118, guns: 8, shot: 1.2, speed: 20, turn: 0.31, power: 2.15, long: 63, wide: 18, masts: 3, special: "hooks" }),
  // Tauren ships: broad, light and patient. Few guns, but the wind is on their side.
  ship("ta_raft", "transport", "tauren", { hull: 104, crew: 18, guns: 1, speed: 17, turn: 0.28, power: 0.24, long: 42, wide: 19, masts: 1, tinder: 0.85 }),
  ship("ta_canoe", "transport", "tauren", { hull: 56, crew: 14, guns: 1, speed: 33, turn: 0.5, power: 0.13, long: 38, wide: 13, masts: 1 }),
  ship("ta_village", "transport", "tauren", { hull: 182, crew: 36, guns: 2, speed: 14, turn: 0.22, power: 0.58, long: 57, wide: 24, masts: 2, tinder: 0.85 }),
  ship("ta_outrigger", "warship", "tauren", { hull: 84, crew: 30, guns: 4, reload: 0.85, speed: 33, turn: 0.62, power: 0.75, long: 42, wide: 16, masts: 1 }),
  ship("ta_hornship", "warship", "tauren", { hull: 128, crew: 44, guns: 4, shot: 1.15, speed: 27, turn: 0.45, power: 1.1, long: 47, wide: 15, masts: 2, special: "ram" }),
  ship("ta_totemship", "warship", "tauren", { hull: 112, crew: 34, guns: 3, speed: 23, turn: 0.42, power: 1.35, long: 47, wide: 16.5, masts: 1, special: "storm" }),
  ship("ta_mesa", "warship", "tauren", { hull: 210, crew: 62, guns: 6, shot: 1.25, speed: 16, turn: 0.27, power: 2.15, long: 62, wide: 21, masts: 2, special: "mortar", tinder: 0.8 }),
];

const byId = new Map(CLASSES.map((c) => [c.id, c]));

export const shipClasses: readonly ShipClass[] = CLASSES;
export const isShipClass = (id: Id) => byId.has(id);
/** The class of a ship; an unknown one fights like an ordinary warship. */
export const shipClass = (id: Id): ShipClass => byId.get(id) ?? byId.get("warship")!;

/** Ships of a fleet, of one role or all. */
export const countShips = (ships: Record<Id, number>, role?: ShipRole) =>
  Object.entries(ships).reduce((a, [id, n]) => a + (role && shipClass(id).role !== role ? 0 : n), 0);

/** A fleet's strength in ordinary warships. */
export const fleetPower = (ships: Record<Id, number>) => Object.entries(ships).reduce((a, [id, n]) => a + shipClass(id).power * n, 0);

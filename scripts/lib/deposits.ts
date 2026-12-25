import type { ResourceBag } from "../../src/core/data/types";
import { hashString } from "../../src/core/geo/cities";

/** Resources of a place: its kind first, then the land adds its own. */
const roll = (key: string) => (hashString(key) % 9973) / 9973;
const KIND: Record<string, ResourceBag> = {
  capital: { gold: 5, goods: 3, manpower: 3, research: 2, unity: 2 }, major_site: { gold: 2, goods: 1, manpower: 2 },
  village: { food: 2, gold: 1 }, farm: { food: 3 }, lumber: { wood: 3 }, quarry: { stone: 3 }, mine: { ore: 3 },
  temple: { mana: 2, unity: 1 }, watchtower: { manpower: 2 }, ruins: { research: 1 }, port: { gold: 2, food: 2 }, camp: { food: 1 }, crossroads: {},
};
const LAND: Record<string, string[]> = {
  plains: ["food", "gold"], farmland: ["food", "goods"], forest: ["wood", "food"], hills: ["stone", "ore"], jungle: ["wood", "food"], marsh: ["food", "mana"],
  mountains: ["ore", "stone"], barren: ["stone", "ore"], blasted: ["stone", "mana"], tainted: ["wood", "mana"], redridge: ["food", "stone"], volcanic: ["ore", "stone"],
  snow: ["stone", "ore"], desert: ["gold", "stone"], savanna: ["food", "gold"], plague: ["mana", "research"], enchanted: ["wood", "mana"],
};
export function deposits(id: string, kind: string, terrain: string): ResourceBag {
  if (kind === "crossroads") return {};
  const bag: ResourceBag = { ...KIND[kind] };
  const [first, second] = LAND[terrain] ?? ["food", "gold"];
  // Uneven on purpose: some places get nothing extra from the land, a few are rich.
  const r = roll(id);
  if (r > 0.25) bag[first] = (bag[first] ?? 0) + 1;
  if (r > 0.6) bag[second] = (bag[second] ?? 0) + 1;
  if (r > 0.88) bag[first] = (bag[first] ?? 0) + 2;
  return bag;
}

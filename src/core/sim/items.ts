import type { ItemDef } from "../data/items";
import type { ContentDef, Id, ResourceBag } from "../data/types";
import { addBag, type GameState } from "./state";

export const itemDef = (content: ContentDef, id: Id): ItemDef | undefined => content.items?.find((i) => i.id === id);

/** Can this relic still be found? A unique one only while no realm holds it. */
export function itemFree(content: ContentDef, state: GameState, id: Id): boolean {
  const def = itemDef(content, id);
  return !!def && (!def.unique || !Object.values(state.factions).some((f) => f.items?.some((i) => i.id === id)));
}

/** Adds a relic to a realm's treasury. Returns it, or undefined when it does not exist or a unique one is already held. */
export function grantItem(content: ContentDef, state: GameState, faction: Id, id: Id, from: string): ItemDef | undefined {
  const f = state.factions[faction];
  if (!f || !itemFree(content, state, id)) return undefined;
  (f.items ??= []).push({ id, date: { ...state.date }, from });
  return itemDef(content, id);
}

/** Monthly income of all the relics a realm holds. */
export function itemIncome(content: ContentDef, state: GameState, faction: Id): ResourceBag | undefined {
  const items = state.factions[faction]?.items;
  if (!items?.length) return undefined;
  const bag: Record<Id, number> = {};
  for (const { id } of items) addBag(bag, itemDef(content, id)?.income ?? {});
  return Object.keys(bag).length ? bag : undefined;
}

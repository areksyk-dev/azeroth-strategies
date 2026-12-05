import type { Id } from "../data/types";
import type { CityGraph } from "../geo/cityGraph";
import type { GameState } from "./state";

/** Cities a faction has heard of: the ones it holds or has surveyed, and their neighbours along the roads. */
export function seenCities(graph: CityGraph, state: Pick<GameState, "cities" | "factions">, faction: Id): Set<Id> {
  const out = new Set<Id>();
  const f = state.factions[faction];
  const base = [...(f?.surveyed ?? []), ...Object.keys(state.cities).filter((c) => state.cities[c].owner === faction)];
  for (const c of base) {
    out.add(c);
    for (const e of graph.neighbours(c)) out.add(e.to);
  }
  return out;
}

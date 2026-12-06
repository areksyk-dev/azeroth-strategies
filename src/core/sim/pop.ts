import type { ContentDef, Id, SettlementDef, WorldDef } from "../data/types";
import { regionCenter } from "../geo/geometry";

/** A main town can house workers even when its kind normally has no housing. */
const DEFAULT_CENTER_HOUSING = 20;

type Data = { world: Pick<WorldDef, "settlements">; content: Pick<ContentDef, "settlementKinds" | "rules"> };

/** Room for people in a city: housing of its kind (a main town at least a small default), grown by its outpost level. */
export function housingOf(d: Data, city: SettlementDef, level: number): number {
  if (city.kind === "crossroads") return 0;
  const kind = d.content.settlementKinds.find((k) => k.id === city.kind);
  const isCenter = regionCenter(d.world, city.region)?.id === city.id;
  const base = kind?.housing || (isCenter ? DEFAULT_CENTER_HOUSING : 0);
  return Math.round(base * (1 + d.content.rules.pop.housingPerLevel * Math.max(0, level - 1)));
}

/** Population of a city when it is first held at the start of a scenario. */
export function startingPop(d: Data, city: SettlementDef, level: number): number {
  return Math.round(housingOf(d, city, level) * d.content.rules.pop.startShare);
}

export interface Workplace {
  city: Id;
  building: Id;
  occupation?: Id;
  capacity: number;
  filled: number;
}

/** Split an integer workforce by capacity, assigning remaining people by largest remainder. */
export function assignWorkers(places: Workplace[], workers: number): number {
  const capacity = places.reduce((sum, place) => sum + place.capacity, 0);
  const assigned = Math.min(capacity, workers);
  if (assigned === 0) return 0;
  let remainder = assigned;
  const ranked = places.map((place) => {
    const share = assigned * place.capacity;
    place.filled = Math.floor(share / capacity);
    remainder -= place.filled;
    return { place, fraction: share % capacity };
  }).sort((a, b) => b.fraction - a.fraction);
  for (const { place } of ranked.slice(0, remainder)) place.filled++;
  return assigned;
}

import type { ContentDef, Id, SettlementDef, WorldDef } from "../data/types";
import { regionCenter } from "../geo/geometry";

/** A main town houses 20 people unless its kind says otherwise; other places house nobody. */
const DEFAULT_CENTER_HOUSING = 20;

type Data = { world: Pick<WorldDef, "settlements">; content: Pick<ContentDef, "settlementKinds" | "rules"> };

/** Room for people in a city: housing of its kind (a main town at least a small default), grown by its outpost level. */
export function housingOf(d: Data, city: SettlementDef, level: number): number {
  const kind = d.content.settlementKinds.find((k) => k.id === city.kind);
  const isCenter = regionCenter(d.world, city.region)?.id === city.id;
  const base = kind?.housing ?? (isCenter ? DEFAULT_CENTER_HOUSING : 0);
  return Math.round(base * (1 + d.content.rules.pop.housingPerLevel * Math.max(0, level - 1)));
}

/** Population of a city when it is first held at the start of a scenario. */
export function startingPop(d: Data, city: SettlementDef, level: number): number {
  return Math.round(housingOf(d, city, level) * d.content.rules.pop.startShare);
}

export type { Id };

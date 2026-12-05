import type { ContentDef, Id, WorldDef } from "../data/types";
import { isSite, regionCenter } from "../geo/geometry";

/** Defaults for a kind that does not say: a small town house 20 people, a work place takes 6. */
const DEFAULT_HOUSING = 20, DEFAULT_JOBS = 6;

type Data = { world: Pick<WorldDef, "settlements">; content: Pick<ContentDef, "settlementKinds" | "rules"> };

const kindOf = (d: Data, kind: Id) => d.content.settlementKinds.find((k) => k.id === kind);

/** Room for people in a subregion: its main town's housing, grown by the outpost level. */
export function housingOf(d: Data, region: Id, outpostLevel: number): number {
  const center = regionCenter(d.world, region);
  if (!center) return 0;
  const base = kindOf(d, center.kind)?.housing ?? DEFAULT_HOUSING;
  return Math.round(base * (1 + d.content.rules.pop.housingPerLevel * Math.max(0, outpostLevel - 1)));
}

/** Work places in a subregion: the main town plus every site that has a station. */
export function jobsOf(d: Data, region: Id, stations: Record<Id, Id>): number {
  let jobs = 0;
  for (const s of d.world.settlements) {
    if (s.region !== region) continue;
    if (isSite(d.world, s) && !stations[s.id]) continue;
    jobs += kindOf(d, s.kind)?.jobs ?? DEFAULT_JOBS;
  }
  return jobs;
}

/** Share of the work places that are staffed, 0..1. */
export function staffingOf(d: Data, region: Id, pop: number, stations: Record<Id, Id>): number {
  const jobs = jobsOf(d, region, stations);
  if (!jobs) return 1;
  return Math.min(1, (pop * d.content.rules.pop.workerShare) / jobs);
}

/** Population of a main town when the subregion is first held (the start of a scenario). */
export function startingPop(d: Data, region: Id, outpostLevel: number): number {
  return Math.round(housingOf(d, region, outpostLevel) * d.content.rules.pop.startShare);
}

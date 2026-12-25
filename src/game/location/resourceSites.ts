import type { BuildingDef, Id, Vec2 } from "../../core/data/types";
import type { Engine } from "../../core/sim/engine";
import type { LocationData } from "./locationData";

export interface ResourceSite {
  resource?: Id;
  icon: string;
  name: string;
  amount?: number;
  building?: BuildingDef;
  progress?: number;
  status: "unexplored" | "free" | "underway" | "working" | "built" | "paused";
}

/** Use the campaign's survey and deposit data, including discoveries made after the map was painted. */
export function resourceSites(engine: Engine, faction: Id, city: Id): ResourceSite[] {
  if (engine.isCrossroads(city)) return [];
  if (!engine.isSurveyed(faction, city)) {
    return [{ name: "Nierozpoznane zasoby", icon: "compass", status: "unexplored" }];
  }
  const state = engine.state.cities[city];
  const projects = engine.state.factions[faction]?.projects ?? [];
  return engine.deposits(city).map(({ resource, amount }) => {
    const def = engine.content.resources.find((entry) => entry.id === resource);
    const building = engine.buildingFor(resource, faction);
    const project = building && projects.find((entry) => entry.city === city && entry.building === building.id);
    const built = building && state?.buildings.includes(building.id);
    const paused = built && state?.suspendedBuildings?.includes(building.id);
    const crew = project && engine.state.units.find((unit) => unit.id === project.builder);
    const status = project ? crew && !crew.leg && crew.at === city ? "working" : "underway"
      : paused ? "paused" : built ? "built" : "free";
    const progress = project ? Math.round((1 - project.daysLeft / project.daysTotal) * 100) : undefined;
    return { resource, name: def?.name ?? resource, icon: def?.icon ?? "res-gold", amount, building, status, progress };
  });
}

/** Authored picture coordinates are optional. Missing slots get a stable position from the resource catalogue. */
export function resourcePoint(loc: LocationData, resource: Id | undefined, index: number): Vec2 {
  const anchor = loc.resourceAnchors?.[resource ?? "survey"];
  const [w, h] = loc.px;
  if (Array.isArray(anchor) && anchor.length === 2 && anchor[0] > 0 && anchor[0] < w && anchor[1] > 0 && anchor[1] < h)
    return anchor;
  if (resource === undefined) return [loc.centre[0], Math.min(h * 0.83, loc.centre[1] + h * 0.15)];
  const slot = Math.max(0, index);
  const a = slot * 2.399963;
  const radius = Math.min(0.35, 0.16 + 0.045 * Math.sqrt(slot));
  const x = loc.centre[0] + Math.cos(a) * radius * w;
  const y = loc.centre[1] + Math.sin(a) * radius * h;
  return [Math.max(w * 0.09, Math.min(w * 0.91, x)), Math.max(h * 0.11, Math.min(h * 0.89, y))];
}

export const resourceStatus: Record<ResourceSite["status"], string> = {
  unexplored: "Wyślij zwiadowców",
  free: "Dostępne złoże",
  underway: "Czeka na budowniczych",
  working: "Budowa w toku",
  built: "Zagospodarowane",
  paused: "Produkcja wstrzymana",
};

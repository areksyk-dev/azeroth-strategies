import type { ContentDef, Id } from "../data/types";
import type { GameState } from "./state";

/** Reconcile retired district ids when loading a campaign that predates a merger. */
export function mergeRetiredDistricts(state: GameState, content: ContentDef) {
  for (const { id, district } of content.buildings) {
    if (!district?.replaces?.length) continue;
    const retired = new Set(district.replaces);
    for (const city of Object.values(state.cities)) {
      if (retired.has("district_lumber") && String(city.specialization) === "forestry") city.specialization = "mining";
      const merged = city.buildings.filter((building) => building === id || retired.has(building));
      if (merged.some((building) => retired.has(building))) {
        const sectors = merged.reduce((sum, building) => sum + (city.districtSectors?.[building] ?? 1), 0);
        const level = Math.max(...merged.map((building) => city.buildingLevels?.[building] ?? 1));
        city.buildings = [...new Set(city.buildings.map((building) => retired.has(building) ? id : building))];
        (city.districtSectors ??= {})[id] = sectors;
        (city.buildingLevels ??= {})[id] = level;
        for (const old of retired) {
          delete city.buildingLevels[old];
          delete city.districtSectors[old];
        }
      }
      for (const [building, parcel] of Object.entries(city.buildingDistricts ?? {})) {
        if (parcel && retired.has(parcel)) city.buildingDistricts![building] = id;
      }
    }

    for (const faction of Object.values(state.factions)) {
      const affected = new Set<Id>();
      for (const project of faction.projects) {
        if (project.district && retired.has(project.district)) project.district = id;
        if (project.kind !== "building" || !project.building || !retired.has(project.building)) continue;
        project.building = id;
        affected.add(project.city);
      }
      for (const city of affected) {
        const starts = faction.projects.filter((project) => project.kind === "building" && project.city === city
          && project.building === id && !project.level && !project.districtExpansion);
        if (state.cities[city]?.buildings.includes(id) || starts.length > 1) {
          for (const project of starts) project.districtExpansion = true;
        }
      }
    }
  }
}

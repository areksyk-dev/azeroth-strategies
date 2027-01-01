import type { BuildingDef, Id } from "../data/types";

/**
 * How many of each district a place has room for, like a Stellaris planet: every land can take
 * some of each raw district, rich land takes more. The terrain sets the base, known deposits add
 * to it and every place differs by one either way.
 */
const farmLand: Record<Id, number> = {
  farmland: 8, plains: 6, enchanted: 5, savanna: 4, forest: 3, jungle: 3, marsh: 3, redridge: 3, hills: 3,
};
const rawLand: Record<Id, number> = {
  mountains: 8, hills: 6, barren: 5, volcanic: 5, redridge: 5, forest: 5, jungle: 5, snow: 4, blasted: 4,
  tainted: 4, savanna: 3, desert: 3, marsh: 2, plains: 2,
};
const marketPlace: Record<Id, number> = { capital: 8, port: 6, major_site: 5, village: 4, farm: 3, temple: 3 };

export const rawDistrictRoles: Id[] = ["district_farm", "district_mining", "district_trade"];

/** Every district but homes and the raw ones is a specialization of the town: it takes one of two slots. */
export const isSpecialization = (role: Id) => role !== "district_housing" && !rawDistrictRoles.includes(role);
/** The outpost level that opens the second slot, as a Stellaris planet's second-tier capital does. */
export const secondSpecializationLevel = 2;

/** A stable number for a place: the same town has the same room in every campaign of a seed. */
function jitter(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 3 - 1;
}

export function districtRoom(opts: {
  role: Id; building: BuildingDef; city: Id; seed: number; kind: Id; terrain: Id;
  deposits: { resource: Id; amount: number }[];
}): number {
  const { role, building, city, seed, kind, terrain, deposits } = opts;
  const most = building.district?.maxSectors ?? 1;
  if (!rawDistrictRoles.includes(role)) return most;
  const has = (...ids: Id[]) => deposits.filter((d) => ids.includes(d.resource) && d.amount > 0).length;
  let room: number;
  if (role === "district_trade") room = (marketPlace[kind] ?? 2) + has("gold");
  else {
    room = (role === "district_farm" ? farmLand : rawLand)[terrain] ?? 1;
    // A people that knows how to work this land (dwarven caverns under the mountains) has room there.
    if (building.race && building.district?.terrains?.includes(terrain)) room = Math.max(room, 4);
    room += role === "district_farm" ? has("food") : has("wood", "ore", "stone") > 0 ? 1 : 0;
  }
  return Math.max(1, Math.min(most, room + jitter(`${seed}:${city}:${role}`)));
}

import type { Id, SettlementDef } from "./types";

/** Only towns and villages can be settled; mines, camps, farms and the like only hold a crew. */
const SETTLEMENT_KINDS = new Set<Id>(["capital", "major_site", "village", "port"]);

/** "Major sites" that are lore lairs, raids or battlefields: nobody builds a town there. */
const LAIRS = new Set<Id>([
  "s_karazhan", "s_sunwell_plateau", "s_zulaman", "s_stratholme", "s_scarlet_monastery", "s_shadowfang_keep",
  "s_grim_batol", "s_bastion_of_twilight", "s_baradin_hold", "s_gnomeregan", "s_uldaman", "s_blackrock_mountain",
  "s_blackrock_depths", "s_dark_portal", "s_razorfen_downs", "s_onyxias_lair", "s_jaedenar", "s_mazthoril",
  "s_blackfathom_depths", "s_maraudon", "s_ragefire_chasm", "s_wailing_caverns", "s_razorfen_kraul", "s_dire_maul",
  "s_isle_of_dread", "s_zulfarrak", "s_caverns_of_time", "s_fire_plume_ridge", "s_ahnqiraj", "s_darkmoon_faire",
]);

/** Camps large enough to grow into a town: a people starts there. */
const CAMPS = new Set<Id>(["s_gnomeregan_reclamation_camp"]);

export function settleable(city: Pick<SettlementDef, "id" | "kind">): boolean {
  return (SETTLEMENT_KINDS.has(city.kind) || CAMPS.has(city.id)) && !LAIRS.has(city.id);
}

export type Habitability = "good" | "fair" | "poor";

export const HABITABILITY: Record<Habitability, { percent: number; growth: number; color: string; name: string }> = {
  good: { percent: 80, growth: 1.25, color: "#4fd66a", name: "dobre" },
  fair: { percent: 60, growth: 1, color: "#e8c64a", name: "przeciętne" },
  poor: { percent: 30, growth: 0.6, color: "#e2603f", name: "słabe" },
};

/** From the sign of a race's terrain factor on a place (see Races.terrainFactor). */
export const habitabilityOf = (terrainFactor: number): Habitability => (terrainFactor > 0 ? "good" : terrainFactor < 0 ? "poor" : "fair");

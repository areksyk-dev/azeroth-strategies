import type { Id } from "../data/types";

export const citySpecializations = {
  balanced: { name: "Wszechstronna", district: null, resources: [] },
  agriculture: { name: "Rolnicza", district: "district_farm", resources: ["food"] },
  mining: { name: "Surowcowa", district: "district_mining", resources: ["wood", "ore", "stone"] },
  trade: { name: "Handlowa", district: "district_trade", resources: ["gold"] },
  administration: { name: "Administracyjna", district: "district_administration", resources: ["influence", "unity", "research_society"] },
  military: { name: "Militarna", district: "district_military", resources: ["manpower", "alloys"] },
  magic: { name: "Magiczna", district: "district_magic", resources: ["mana", "research_magic"] },
} satisfies Record<string, { name: string; district: Id | null; resources: Id[] }>;

export type CitySpecialization = keyof typeof citySpecializations;
export const specializationBonus = .15;

const obstacles: Record<Id, string> = {
  forest: "Gęste zarośla", jungle: "Splątane korzenie", marsh: "Podmokły teren",
  hills: "Kamieniste zbocze", mountains: "Rumowisko skalne", plains: "Zaniedbane obrzeża",
  farmland: "Stare nieużytki",
};

export function landObstacle(terrain: Id | undefined) {
  const name = terrain && obstacles[terrain];
  if (!name) return undefined;
  return { name, cost: { gold: 35, wood: 12 }, days: 190 };
}

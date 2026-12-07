import type { CompanyDef } from "../data/types";

export const BASE_ARMY_CAPACITY = 6;

export const companyLevels = [1, 2, 3, 4, 5] as const;

export const companyCommandCost = (company: CompanyDef | undefined) => company?.commandCost ?? 1;

export function companyName(company: CompanyDef, level: number) {
  return company.rankNames?.[level - 2] ?? company.name;
}

export function companyProfile(company: CompanyDef, level: number) {
  const steps = level - 1;
  const soldiers = Math.round(company.soldiers * (100 + 10 * steps) / 100);
  const cost = Object.fromEntries(Object.entries(company.cost).map(([id, amount = 0]) => [
    id, id === "manpower" ? amount + soldiers - company.soldiers : Math.ceil(amount * (4 + steps) / 4),
  ]));
  return {
    ...company, name: companyName(company, level), level, soldiers, cost,
    barracksLevel: Math.max(company.barracksLevel, level),
    days: Math.ceil(company.days * (5 + steps) / 5),
  };
}

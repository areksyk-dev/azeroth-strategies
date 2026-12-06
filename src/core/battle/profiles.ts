import type { CompanyDef } from "../data/types";

/**
 * How a company fights. Values per soldier; `range` and `speed` in field units
 * (speed per tick). Content may override any value in CompanyDef.combat.
 */
export interface CombatProfile {
  melee: number;
  ranged: number;
  /** 0 = melee only. */
  range: number;
  defense: number;
  speed: number;
  /** Starting morale, 0..100. */
  morale: number;
  /** Extra melee damage on the first clash after a charge (0.5 = +50%). */
  charge: number;
  /** Magic ignores forest cover. */
  magic?: boolean;
  /** Soldiers healed per tick per priest company near friends; also lifts their morale. */
  heal?: number;
}

export type Role = CompanyDef["role"];

const BASE: Record<Role, CombatProfile> = {
  infantry: { melee: 1.0, ranged: 0, range: 0, defense: 1.0, speed: 0.55, morale: 70, charge: 0.3 },
  ranged: { melee: 0.4, ranged: 0.8, range: 42, defense: 0.6, speed: 0.55, morale: 55, charge: 0 },
  cavalry: { melee: 1.3, ranged: 0, range: 0, defense: 0.9, speed: 1.1, morale: 70, charge: 1.0 },
  support: { melee: 0.3, ranged: 0, range: 0, defense: 0.6, speed: 0.5, morale: 60, charge: 0 },
  siege: { melee: 0.2, ranged: 1.6, range: 70, defense: 0.5, speed: 0.3, morale: 50, charge: 0 },
};

export function profileOf(company: CompanyDef): CombatProfile {
  return { ...BASE[company.role], ...(company.combat ?? {}) };
}

export const isRanged = (p: CombatProfile) => p.ranged > 0 && p.range > 0;

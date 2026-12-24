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
  /** Morale restored per tick to nearby allies. */
  rally?: number;
  /** Relative damage to a particular battlefield role. */
  meleeVs?: Partial<Record<Role, number>>;
  rangedVs?: Partial<Record<Role, number>>;
  /** Fraction of incoming charge bonus negated. */
  brace?: number;
  /** Monsters: how little it minds blows from the flank and the sight of its own fallen (0..1). */
  fearless?: number;
  /**
   * Monsters: blows this many times harder than their power number says. Alone against a line of
   * companies they are surrounded and shot at from all sides; this keeps equal power an even fight.
   */
  ferocity?: number;
  /** Fraction of armor above the baseline ignored by shots. */
  armorPierce?: number;
  meleeArmorPierce?: number;
  magicWardPierce?: number;
  projectileWardPierce?: number;
  /** Additional matchup modifiers from equipment. */
  roleDamage?: Partial<Record<Role, number>>;
  /** Temporary movement penalty inflicted by a ranged hit. */
  chill?: number;
  /** Protection from magic and missiles provided to nearby allies. */
  wardAura?: number;
  /** Fraction of ranged damage dealt to at most two nearby enemy formations. */
  splash?: number;
  /** Multiplier for morale lost to this unit's ranged attacks. */
  shock?: number;
  magicGuard?: number;
  projectileGuard?: number;
  potionHeal?: number;
  potionMorale?: number;
  /** Fraction of ranged effectiveness recovered under close pressure. */
  closeShotRelief?: number;
  /** One resurrection roll per side, once at least one nearby soldier has fallen. */
  resurrectionChance?: number;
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

/** Damage multiplier against the defender, before terrain, range and charge. */
export function attackDefense(attacker: CombatProfile, defender: CombatProfile, role: Role, ranged: boolean, aura = 0) {
  const match = (ranged ? attacker.rangedVs : attacker.meleeVs)?.[role] ?? 1;
  const armorPierce = (ranged ? attacker.armorPierce : attacker.meleeArmorPierce) ?? 0;
  const armor = defender.defense - Math.max(0, defender.defense - 1) * armorPierce;
  const guard = (attacker.magic ? defender.magicGuard : defender.projectileGuard) ?? 0;
  const wardPierce = (attacker.magic ? attacker.magicWardPierce : attacker.projectileWardPierce) ?? 0;
  const protectedBy = Math.min(.8, guard + aura);
  const ward = ranged ? 1 - protectedBy + Math.max(0, protectedBy) * wardPierce : 1;
  return match * (1 + (attacker.roleDamage?.[role] ?? 0)) * ward / armor;
}

/**
 * Fighting worth of one soldier of a company, folded from its combat profile:
 * blows and shots, a little for the charge, healing, armour and nerve.
 */
export function soldierPower(p: CombatProfile) {
  const hit = p.melee * (1 + p.charge * 0.25) + (isRanged(p) ? p.ranged * 1.3 : 0) + (p.heal ?? 0) * 40 + (p.rally ?? 0) * 4 + (p.splash ?? 0) * p.ranged;
  return hit * (0.6 + 0.4 * p.defense + 0.12 * ((p.magicGuard ?? 0) + (p.projectileGuard ?? 0)) + (p.potionHeal ?? 0)) * (0.5 + p.morale / 100) * 10;
}

/** Army power, the single number shown on armies (like fleet power in Stellaris). */
export function armyPower(companies: { company: CompanyDef; men?: number }[], generalLevel = 0) {
  const sum = companies.reduce((s, { company, men }) => s + (men ?? company.soldiers) * soldierPower(profileOf(company)), 0);
  return Math.round(sum * (1 + 0.03 * generalLevel));
}

/** 840, 1.2k, 15k. */
export function formatPower(n: number) {
  if (n < 1000) return String(Math.round(n));
  if (n < 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `${Math.round(n / 1000)}k`;
}

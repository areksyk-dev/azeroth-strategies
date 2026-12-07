import { acceptsGear, gearById, gearLevels, gearRequirements, gearSlotIds, type Equipment, type GearSlot } from "../data/armory";
import type { CompanyDef, Id } from "../data/types";
import { profileOf, type Role, type CombatProfile } from "../battle/profiles";
import { companyCommandCost } from "./companies";
import { addBag } from "./state";

export const kitBudget = (company: CompanyDef) => 8 + companyCommandCost(company) * 2;
export const kitCommandExtra = (load: number) => Number(load > 8);

export function kitSummary(gear: Equipment, previous?: Equipment) {
  const cost: Record<Id, number> = {};
  let load = 0;
  for (const slot of gearSlotIds) {
    const entry = gear[slot];
    const def = entry && gearById.get(entry.id);
    if (!def || def.slot !== slot || !entry || !gearLevels.includes(entry.level)) continue;
    load += def.load + entry.level - 1;
    const old = previous?.[slot];
    if (old?.id !== entry.id || old.level !== entry.level) addBag(cost, def.price, entry.level);
  }
  return { cost, load, extraCommand: kitCommandExtra(load) };
}

/** Validate the full request in the simulation. UI filtering is only a convenience. */
export function checkKit(company: CompanyDef, gear: Equipment, completed: readonly Id[], techName: (id: Id) => string) {
  if (!gear || typeof gear !== "object" || Array.isArray(gear)) return "Nieprawidłowy zestaw wyposażenia.";
  for (const [slot, entry] of Object.entries(gear)) {
    const def = entry && gearById.get(entry.id);
    if (!def || def.slot !== slot || !gearLevels.includes(entry.level) || !acceptsGear(company, def))
      return "Wyposażenie nie pasuje do kompanii, gniazda lub poziomu.";
    const missing = gearRequirements(def, entry.level).find((id) => !completed.includes(id));
    if (missing) return `Wymaga technologii: ${techName(missing)}.`;
  }
  if (kitSummary(gear).load > kitBudget(company)) return "Zestaw przekracza udźwig kompanii.";
  return undefined;
}

export function equippedCompany<T extends CompanyDef>(company: T, gear?: Equipment): T {
  if (!gear) return company;
  const stats = profileOf(company);
  if (stats.roleDamage) stats.roleDamage = { ...stats.roleDamage };
  for (const slot of gearSlotIds) {
    const entry = gear[slot];
    const def = entry && gearById.get(entry.id);
    if (!def || def.slot !== slot || !entry || !gearLevels.includes(entry.level) || !acceptsGear(company, def)) continue;
    if (def.grantsMagic) stats.magic = true;
    for (const [key, bonus] of Object.entries(def.effects)) {
      const field = key as keyof typeof def.effects;
      stats[field] = (stats[field] ?? (field === "rally" && stats.heal ? .12 : field === "shock" ? 1 : 0)) + bonus * entry.level;
    }
    for (const [role, bonus] of Object.entries(def.versus ?? {})) {
      const target = role as Role;
      const modifiers = (stats.roleDamage ??= {});
      modifiers[target] = (modifiers[target] ?? 0) + bonus * entry.level;
    }
  }
  for (const field of ["brace", "splash", "potionHeal"] as const) {
    if (stats[field] !== undefined) stats[field] = Math.max(0, Math.min(.95, stats[field]));
  }
  for (const field of ["magicGuard", "projectileGuard"] as const) {
    if (stats[field] !== undefined) stats[field] = Math.max(-.5, Math.min(.8, stats[field]));
  }
  for (const [field, cap] of [
    ["armorPierce", .85], ["meleeArmorPierce", .72], ["magicWardPierce", .65], ["projectileWardPierce", .66],
    ["chill", .18], ["wardAura", .18],
  ] as const) {
    if (stats[field] !== undefined) stats[field] = Math.max(0, Math.min(cap, stats[field]));
  }
  for (const role of Object.keys(stats.roleDamage ?? {}) as Role[]) {
    stats.roleDamage![role] = Math.max(-.25, Math.min(.30, stats.roleDamage![role]!));
  }
  stats.shock = stats.shock === undefined ? undefined : Math.max(.75, Math.min(2, stats.shock));
  stats.ranged = Math.max(0, stats.ranged);
  if (stats.closeShotRelief !== undefined) stats.closeShotRelief = Math.max(0, Math.min(.09, stats.closeShotRelief));
  if (stats.resurrectionChance !== undefined) stats.resurrectionChance = Math.max(0, Math.min(.03, stats.resurrectionChance));
  stats.rally = stats.rally === undefined ? undefined : Math.max(0, stats.rally);
  stats.speed = Math.max(.12, stats.speed);
  stats.defense = Math.max(.25, stats.defense);
  stats.melee = Math.max(0, stats.melee);
  stats.heal = Math.max(0, stats.heal ?? 0);
  stats.morale = Math.max(1, Math.min(100, stats.morale));
  return { ...company, combat: stats satisfies CombatProfile };
}

export function copyEquipment(gear: Equipment) {
  const copy: Equipment = {};
  for (const [slot, item] of Object.entries(gear)) copy[slot as GearSlot] = { ...item };
  return copy;
}

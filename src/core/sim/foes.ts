import { soldierPower, profileOf, type CombatProfile } from "../battle/profiles";
import type { CompanyDef, Id } from "../data/types";
import type { MonsterDef, MonsterKind } from "../data/wilds";
import { figureOf } from "./monsterForms";

/**
 * Monsters on the battlefield. A single boss fights as one very tough company of few "soldiers"
 * (its wounds) with a retinue around it; a pack is all retinue. The companies are not in the
 * content: their ids carry the monster and the power each must be worth, so a battle record
 * replays the same after any reload.
 */

/** Faction of everything wild in a battle record: not a realm, so nobody logs or pays for it. */
export const WILD = "wild";
/** What a company of the retinue is worth before it must become better instead of more numerous. */
const PACK_POWER = 260;
const MAX_RETINUE = 9;
/**
 * Blows per kind [boss, pack], found by fighting trial battles (scripts/spoils/trials.ts): an army of
 * equal power loses about every other fight, one a quarter stronger usually wins but bleeds.
 */
const FURY: Record<MonsterKind, [number, number]> = {
  beast: [2.35, 1.75], humanoid: [2, 1.35], undead: [2.8, 1.7], aquatic: [2.1, 1.4], elemental: [2.5, 1.7],
  spider: [2.1, 1.25], construct: [1.5, 1.05], dragonkin: [2.2, 1.4], demon: [2.4, 1.4],
};
/** Seasoned armies fight above their number, so great foes must too. */
const fury = (m: MonsterDef) => FURY[m.kind][m.pack ? 1 : 0] * Math.min(1.6, Math.max(0.85, Math.pow(m.strength / 1800, 0.3)));
/** Share of a boss's strength that is the boss itself. */
const BOSS_SHARE = 0.55;

interface Look { name: string; role: CompanyDef["role"]; soldiers: number; combat?: Partial<CombatProfile> }

const RETINUE: Record<MonsterKind, Look[]> = {
  beast: [{ name: "Wataha", role: "infantry", soldiers: 20, combat: { speed: 0.8 } }, { name: "Łowcy stada", role: "cavalry", soldiers: 14 }],
  humanoid: [{ name: "Zbrojna banda", role: "infantry", soldiers: 20 }, { name: "Łucznicy", role: "ranged", soldiers: 18 }],
  undead: [{ name: "Wstający z grobów", role: "infantry", soldiers: 24, combat: { morale: 95, speed: 0.45 } }, { name: "Zjawy", role: "ranged", soldiers: 12, combat: { magic: true, range: 32 } }],
  construct: [{ name: "Mechaniczna straż", role: "infantry", soldiers: 12, combat: { morale: 100, defense: 1.6, speed: 0.4 } }, { name: "Miotacze", role: "siege", soldiers: 10 }],
  aquatic: [{ name: "Głębinowcy", role: "infantry", soldiers: 20 }, { name: "Miotacze harpunów", role: "ranged", soldiers: 16 }],
  elemental: [{ name: "Żywiołaki", role: "infantry", soldiers: 14, combat: { morale: 95, defense: 1.3 } }, { name: "Iskry", role: "ranged", soldiers: 12, combat: { magic: true, range: 34 } }],
  spider: [{ name: "Rój", role: "infantry", soldiers: 26, combat: { speed: 0.75 } }, { name: "Plujące jadem", role: "ranged", soldiers: 14, combat: { range: 34 } }],
  dragonkin: [{ name: "Smocza straż", role: "infantry", soldiers: 14, combat: { defense: 1.5 } }, { name: "Pisklęta", role: "ranged", soldiers: 10, combat: { magic: true, range: 34, splash: 0.3 } }],
  demon: [{ name: "Demoniczna straż", role: "infantry", soldiers: 16, combat: { morale: 90 } }, { name: "Siewcy ognia", role: "ranged", soldiers: 12, combat: { magic: true, range: 36, splash: 0.25 } }],
};
const BOSS: Look = { name: "", role: "infantry", soldiers: 12, combat: { melee: 2.4, defense: 1.8, morale: 100, charge: 0.5, brace: 0.5, speed: 0.6 } };

const PREFIX = "foe:";
export const isFoeCompany = (id: Id) => id.startsWith(PREFIX);

/** The company that is the boss itself. */
export const isBossCompany = (id: Id) => isFoeCompany(id) && id.split(":")[2] === "boss";

/** The companies a monster of this strength leads into battle. */
export function foeRoster(m: MonsterDef): Id[] {
  const boss = m.pack ? 0 : Math.round(m.strength * BOSS_SHARE);
  const rest = m.strength - boss;
  const count = Math.max(m.pack ? 2 : 1, Math.min(MAX_RETINUE, Math.round(rest / PACK_POWER)));
  const each = Math.max(1, Math.round(rest / count));
  const out = Array.from({ length: count }, (_, i) => `${PREFIX}${m.id}:${i % 3 === 2 ? 1 : 0}:${each}`);
  return boss ? [`${PREFIX}${m.id}:boss:${boss}`, ...out] : out;
}

/** Reads a company back from its id. */
export function foeCompany(id: Id, monster: (id: Id) => MonsterDef | undefined): CompanyDef | undefined {
  const [, monsterId, part, power] = id.split(":");
  const m = monster(monsterId);
  if (!m) return undefined;
  const look = part === "boss" ? BOSS : RETINUE[m.kind][Number(part)];
  const base: CompanyDef = { id, name: part === "boss" ? m.name : m.guards?.[Number(part)] ?? look.name, role: look.role, soldiers: look.soldiers, barracksLevel: 1, days: 0, cost: {}, recruitable: false, combat: look.combat, figure: figureOf(m, part === "boss" ? null : Number(part)) };
  const p = profileOf(base);
  // Better, not more: a stronger pack hits harder and takes more, in equal parts.
  const want = Number(power) / look.soldiers, scale = want / soldierPower(p);
  const strike = Math.pow(scale, 0.6);
  const armour = (0.6 + 0.4 * p.defense) * Math.pow(scale, 0.4);
  const defense = Math.max(0.35, (armour - 0.6) / 0.4);
  const hit = strike * (0.6 + 0.4 * p.defense) * Math.pow(scale, 0.4) / (0.6 + 0.4 * defense);
  return { ...base, combat: { fearless: part === "boss" ? 1 : 0.6, ferocity: fury(m), ...look.combat, melee: p.melee * hit, ranged: p.ranged * hit, defense } };
}

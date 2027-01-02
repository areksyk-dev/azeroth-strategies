import type { RaceBonus } from "./races";
import type { FactionDef, Id, ScenarioDef } from "./types";

/** How a realm is ruled: a small gift and price, and the forms its name can take. */
export interface GovernmentDef {
  id: Id;
  name: string;
  desc: string;
  bonuses: RaceBonus[];
  /** Polish heads of a name; the English lore name follows uninflected. */
  forms: string[];
  /** Forms a people uses instead (by race or profile). */
  raceForms?: Record<Id, string[]>;
}

export interface GovernmentsDef {
  governments: GovernmentDef[];
  /** English lore names by race, or by profile where a people has no race of its own. */
  lands: Record<Id, string[]>;
}

export interface RealmName { government: Id; name: string; land: string }

/** Realms that get a government: young settled states, not the old powers, bands or enclaves. */
export const governed = (f: FactionDef) => !f.sleeping && !f.nomadic && !f.enclave;

const people = (def: GovernmentsDef, f: FactionDef) => [f.race, f.profile].find((x) => x && def.lands[x]) ?? "default";

/** Every name this realm could carry under a government. */
export function realmNames(def: GovernmentsDef, f: FactionDef, government: Id): RealmName[] {
  const g = def.governments.find((x) => x.id === government) ?? def.governments[0];
  const key = people(def, f);
  const forms = g.raceForms?.[key] ?? g.forms;
  // "... z" reads as "of": Związek Klanów z Durotar.
  return def.lands[key].flatMap((land) => forms.map((form) => ({ government: g.id, land, name: `${form} ${land}` })));
}

/** Draws a government and a name for every young realm; no two share a land. The player's pick stands. */
export function drawRealms(def: GovernmentsDef, scenario: ScenarioDef, random: () => number): Record<Id, RealmName> {
  const out: Record<Id, RealmName> = {};
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
  const own = scenario.playerRealm;
  const taken = new Set<string>(own ? [own.land] : []);
  for (const f of scenario.factions.filter(governed)) {
    if (own && f.id === scenario.playerFaction) { out[f.id] = own; continue; }
    const names = realmNames(def, f, pick(def.governments).id);
    const free = names.filter((x) => !taken.has(x.land));
    const chosen = pick(free.length ? free : names);
    taken.add(chosen.land);
    out[f.id] = chosen;
  }
  return out;
}

/** Writes the names a campaign carries onto the scenario's realms, and takes them off where it has none. */
export function nameRealms(scenario: ScenarioDef, realms: Record<Id, { realm?: RealmName }>) {
  for (const f of scenario.factions as (FactionDef & { plain?: { name: string; adjective: string } })[]) {
    const realm = realms[f.id]?.realm;
    if (!realm && !f.plain) continue;
    f.plain ??= { name: f.name, adjective: f.adjective };
    f.name = realm?.name ?? f.plain.name;
    f.adjective = realm?.land ?? f.plain.adjective;
  }
}

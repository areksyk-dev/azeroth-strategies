import type { GameData } from "../data/types";
import { mergeRetiredDistricts } from "./districtMigration";
import { initialLeaderBirthYear } from "./leaders";
import { ResearchSystem } from "./research";
import { SAVE_SCHEMA_VERSION, type FactionState, type GameState } from "./state";

export interface SaveFile {
  format: "azeroth-strategies-save";
  saveVersion: number;
  worldId: string;
  worldDataVersion: number;
  scenarioId: string;
  state: GameState;
}

export function toSave(state: GameState): SaveFile {
  return {
    format: "azeroth-strategies-save",
    saveVersion: SAVE_SCHEMA_VERSION,
    worldId: state.worldId,
    worldDataVersion: state.worldDataVersion,
    scenarioId: state.scenarioId,
    state: structuredClone(state),
  };
}

/**
 * Migrations from version N to N+1. Add one per schema change; never edit old ones.
 * Saves before version 6 (ownership by subregion) cannot be carried over to ownership by city.
 */
const migrations: Record<number, (s: any) => any> = {};

export interface LoadResult {
  state?: GameState;
  error?: string;
  warnings: string[];
}

export function fromSave(raw: unknown, data: GameData): LoadResult {
  const warnings: string[] = [];
  const save = raw as Partial<SaveFile>;
  if (!save || save.format !== "azeroth-strategies-save" || !save.state) return { error: "To nie jest plik zapisu gry.", warnings };
  if (save.worldId !== data.world.id) return { error: `Zapis dotyczy świata „${save.worldId}”, a wczytany jest „${data.world.id}”.`, warnings };
  let version = save.saveVersion ?? 0;
  if (version > SAVE_SCHEMA_VERSION) return { error: `Zapis pochodzi z nowszej wersji gry (format ${version}).`, warnings };
  if (version < 6) return { error: "Ten zapis pochodzi ze starej wersji gry (zajmowanie podregionów) i nie da się go wczytać.", warnings };
  let state: any = structuredClone(save.state);
  while (version < SAVE_SCHEMA_VERSION) {
    const m = migrations[version];
    if (!m) return { error: `Brak migracji zapisu z wersji ${version}.`, warnings };
    state = m(state);
    version++;
  }
  if (save.worldDataVersion !== data.world.dataVersion)
    warnings.push(`Dane świata zmieniły się od zapisu (wersja ${save.worldDataVersion} → ${data.world.dataVersion}). Nowe miejsca dostały stan początkowy.`);
  // Reconcile with the current world: drop removed cities, add new ones as unheld.
  for (const id of Object.keys(state.cities)) if (!data.world.settlements.some((s) => s.id === id)) delete state.cities[id];
  for (const s of data.world.settlements) if (!state.cities[s.id]) state.cities[s.id] = { owner: null, level: 0, pop: 0, buildings: [] };
  mergeRetiredDistricts(state, data.content);
  const research = new ResearchSystem(data.content.research, data.scenario.seed);
  for (const f of Object.values<FactionState>(state.factions)) {
    f.leaders ??= [];
    for (const leader of f.leaders) {
      leader.birthYear ??= initialLeaderBirthYear(data.scenario.startDate.year, leader.candidate);
    }
    research.initialize(f, true);
  }
  const units: GameState["units"] = (state.units ?? []).filter((u: GameState["units"][number]) => state.cities[u.at] && state.factions[u.faction]);
  // The merged company types keep their roster slots, levels, equipment and orders.
  const availableCompanies = new Set(data.content.companies?.map((company) => company.id));
  const mergedCompanies: Readonly<Record<string, string>> = { chaplain_company: "field_priests", rime_invokers: "field_mages" };
  const companyId = (id: string) => {
    const merged = mergedCompanies[id];
    return merged && !availableCompanies.has(id) && availableCompanies.has(merged) ? merged : id;
  };
  for (const unit of units) if (unit.companies) unit.companies = unit.companies.map(companyId);
  for (const faction of Object.values<FactionState>(state.factions)) {
    for (const project of faction.projects) if (project.company) project.company = companyId(project.company);
    for (const template of faction.templates ?? []) template.company = companyId(template.company);
  }
  const travelFactor = data.content.rules.unitDaysFactor ?? 1;
  const savedFactor = state.unitDaysFactor ?? 10;
  if (Number.isFinite(savedFactor) && savedFactor > 0 && savedFactor !== travelFactor) {
    for (const { leg } of units) {
      if (!leg) continue;
      const progressLeft = leg.daysLeft / leg.daysTotal;
      leg.daysTotal = Math.max(1, Math.round(leg.daysTotal * travelFactor / savedFactor));
      leg.daysLeft = Math.min(leg.daysTotal, Math.max(1, Math.ceil(leg.daysTotal * progressLeft)));
    }
  }
  state.units = units;
  state.unitDaysFactor = travelFactor;
  state.worldDataVersion = data.world.dataVersion;
  return { state, warnings };
}

/** Stable fingerprint of a state, for determinism tests and desync checks. */
export function stateHash(state: GameState): string {
  const json = JSON.stringify(state, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
  let h = 2166136261;
  for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

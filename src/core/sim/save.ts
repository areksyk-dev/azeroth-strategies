import type { GameData } from "../data/types";
import { startingPop } from "./pop";
import { SAVE_SCHEMA_VERSION, type GameState } from "./state";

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

/** Migrations from version N to N+1. Add one per schema change; never edit old ones. */
const migrations: Record<number, (s: any) => any> = {
  // 1 -> 2: stations (sub-outposts) at sites.
  1: (s) => ({ ...s, stations: {} }),
  // 2 -> 3: population of main towns (filled in from the rules when loading).
  2: (s) => ({ ...s, pop: {} }),
  // 3 -> 4: scout units replace "survey" projects (the units themselves are created when loading).
  // 4 -> 5: builders (running outposts, stations and upgrades keep going without one; a builder is added on load).
  4: (s) => s,
  3: (s) => ({
    ...s,
    units: [],
    factions: Object.fromEntries(Object.entries<any>(s.factions).map(([k, f]) => [k, { ...f, projects: f.projects.filter((p: any) => p.kind !== "survey") }])),
  }),
};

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
  let state: any = structuredClone(save.state);
  while (version < SAVE_SCHEMA_VERSION) {
    const m = migrations[version];
    if (!m) return { error: `Brak migracji zapisu z wersji ${version}.`, warnings };
    state = m(state);
    version++;
  }
  if (save.worldDataVersion !== data.world.dataVersion)
    warnings.push(`Dane świata zmieniły się od zapisu (wersja ${save.worldDataVersion} → ${data.world.dataVersion}). Nowe regiony dostały stan początkowy.`);
  // Reconcile with the current world: drop removed regions, add new ones as unowned.
  for (const id of Object.keys(state.regions)) if (!data.world.regions.some((r) => r.id === id)) delete state.regions[id];
  for (const r of data.world.regions) if (!state.regions[r.id]) state.regions[r.id] = { owner: null, outpost: 0 };
  for (const id of Object.keys(state.stations ?? {})) if (!data.world.settlements.some((s) => s.id === id)) delete state.stations[id];
  state.units ??= [];
  if (!state.units.length) {
    for (const f of data.scenario.factions) {
      const cap = state.regions[f.capital]?.owner === f.id ? f.capital : Object.keys(state.regions).find((r) => state.regions[r].owner === f.id);
      if (cap) state.units.push({ id: state.nextId++, faction: f.id, kind: "scout", name: "Zwiadowcy", at: cap, route: [] });
    }
  }
  for (const f of data.scenario.factions) {
    if (state.units.some((u: any) => u.faction === f.id && u.kind === "builder")) continue;
    const cap = state.regions[f.capital]?.owner === f.id ? f.capital : Object.keys(state.regions).find((r) => state.regions[r].owner === f.id);
    if (cap) state.units.push({ id: state.nextId++, faction: f.id, kind: "builder", name: "Budowniczowie", at: cap, route: [] });
  }
  state.units = state.units.filter((u: any) => state.regions[u.at] && state.factions[u.faction]);
  state.pop ??= {};
  for (const id of Object.keys(state.pop)) if (state.regions[id]?.owner == null) delete state.pop[id];
  for (const [id, r] of Object.entries<any>(state.regions)) if (r.owner && state.pop[id] == null) state.pop[id] = startingPop(data, id, r.outpost);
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

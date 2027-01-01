import type { GameData } from "../data/types";
import { mergeRetiredDistricts } from "./districtMigration";
import { initialLeaderBirthYear } from "./leaders";
import { createInitialState, Engine } from "./engine";
import { ResearchSystem } from "./research";
import { HUMAN, raceOfFaction } from "../data/races";
import { convertBuildings, convertProjects } from "./races";
import { SAVE_SCHEMA_VERSION, type CityState, type FactionState, type GameState } from "./state";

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
  // A save of one continent goes on in the joined world: the other continent starts from its beginning.
  const joined = save.worldId !== data.world.id && data.world.parts?.some((p) => p.id === save.worldId);
  if (save.worldId !== data.world.id && !joined) return { error: `Zapis dotyczy świata „${save.worldId}”, a wczytany jest „${data.world.id}”.`, warnings };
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
  if (joined) {
    joinWorld(state, data);
    warnings.push("Zapis przeniesiono na wspólną mapę: drugi kontynent zaczyna od stanu początkowego.");
  } else if (save.worldDataVersion !== data.world.dataVersion)
    warnings.push(`Dane świata zmieniły się od zapisu (wersja ${save.worldDataVersion} → ${data.world.dataVersion}). Nowe miejsca dostały stan początkowy.`);
  // A save from before the neutral enclaves: they move in now.
  const enclaves = data.scenario.factions.filter((f) => f.enclave && !state.factions[f.id]);
  if (enclaves.length) {
    const fresh = createInitialState(data.world, data.content, data.scenario);
    for (const { id } of enclaves) {
      state.factions[id] = fresh.factions[id];
      state.factionOrder.push(id);
    }
  }
  sleepThrough(state, data);
  mergeRetiredPlaces(state, data);
  // Reconcile with the current world: drop removed cities, add new ones as unheld.
  for (const id of Object.keys(state.cities)) if (!data.world.settlements.some((s) => s.id === id)) delete state.cities[id];
  for (const s of data.world.settlements) if (!state.cities[s.id]) state.cities[s.id] = { owner: null, level: 0, pop: 0, buildings: [] };
  mergeRetiredDistricts(state, data.content);
  const raceOf = (faction: string) => raceOfFaction(data.content, data.scenario, faction);
  // Campaigns begun before a realm got its own race still hold human buildings there.
  if (data.content.races) {
    for (const cs of Object.values<CityState>(state.cities)) if (cs.owner) convertBuildings(data.content, raceOf(cs.owner)?.id ?? HUMAN, cs);
    for (const f of Object.values<FactionState>(state.factions)) convertProjects(data.content, raceOf(f.id)?.id ?? HUMAN, f.projects);
  }
  const research = new ResearchSystem(data.content.research, data.scenario.seed, data.content, raceOf);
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

/**
 * A campaign begun before the sleeping powers goes on as it was: its realms keep their old capitals,
 * and the powers stay out of it, without towns or armies.
 */
function sleepThrough(state: GameState, data: GameData) {
  for (const f of data.scenario.factions) {
    // Realms added to the game later (the powers, new peoples) join an old campaign without towns.
    if (!(f.sleeping || f.playable) || state.factions[f.id]) continue;
    state.factions[f.id] = { id: f.id, resources: Object.fromEntries(data.content.resources.map((r) => [r.id, 0])), income: {}, surveyed: [], projects: [], leaders: [] };
    state.factionOrder.push(f.id);
    const heir = f.sleeping?.heir && state.factions[f.sleeping.heir];
    if (heir) heir.capital = f.capital;
  }
}

/** Places that have become part of a bigger town. */
const RETIRED_PLACES: Readonly<Record<string, string>> = { s_stormwind_harbor: "s_stormwind", s_valley_of_heroes: "s_stormwind" };

/** Moves everything a save holds about a retired place (buildings, parties, ships) to the town that absorbed it. */
function mergeRetiredPlaces(state: any, data: GameData) {
  const gone = Object.keys(RETIRED_PLACES).filter((id) => state.cities[id] && !data.world.settlements.some((s) => s.id === id));
  if (!gone.length) return;
  for (const id of gone) {
    const from: CityState = state.cities[id], to: CityState | undefined = state.cities[RETIRED_PLACES[id]];
    delete state.cities[id];
    if (!to || (!to.owner && from.owner)) state.cities[RETIRED_PLACES[id]] = from;
    else if (from.owner === to.owner) to.buildings.push(...from.buildings.filter((b) => !to.buildings.includes(b)));
  }
  // Every other mention, as a value or as a key, now names the town.
  const rename = (value: any): any => {
    if (typeof value === "string") return gone.includes(value) ? RETIRED_PLACES[value] : value;
    if (Array.isArray(value)) return value.map(rename);
    if (!value || typeof value !== "object") return value;
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      const name = gone.includes(key) ? RETIRED_PLACES[key] : key;
      if (name === key || !(name in value)) out[name] = rename(item);
    }
    return out;
  };
  for (const key of Object.keys(state)) state[key] = rename(state[key]);
  // A march between two parts of the town is over.
  for (const unit of state.units ?? []) {
    if (unit.leg && unit.leg.from === unit.leg.to) delete unit.leg;
    if (unit.route) unit.route = unit.route.filter((city: string, i: number) => city !== (i ? unit.route[i - 1] : unit.leg?.to ?? unit.at));
  }
}

/** Adds the realms and towns of the continents the save does not know, as they are at the start of a campaign. */
function joinWorld(state: GameState, data: GameData) {
  const fresh = new Engine(data, createInitialState(data.world, data.content, data.scenario)).state;
  // A power whose capital lies on the continent the save already plays stays out of it (sleepThrough).
  const played = new Set(data.scenario.factions.filter((f) => f.sleeping)
    .filter((f) => data.world.settlements.some((s) => s.region === f.capital && state.cities[s.id])).map((f) => f.id));
  const added = fresh.factionOrder.filter((id) => !state.factions[id] && !played.has(id));
  // People and parties get numbers after the save's own.
  const shift = state.nextId;
  for (const id of added) {
    const f = (state.factions[id] = fresh.factions[id]);
    for (const leader of f.leaders) leader.id += shift;
  }
  for (const unit of fresh.units) if (added.includes(unit.faction))
    state.units.push({ ...unit, id: unit.id + shift, ...(unit.leader !== undefined ? { leader: unit.leader + shift } : {}) });
  state.nextId = shift + fresh.nextId;
  state.factionOrder = [...state.factionOrder, ...added];
  for (const [id, city] of Object.entries(fresh.cities)) if (!state.cities[id]) state.cities[id] = city;
  for (const [id, camp] of Object.entries(fresh.wilds?.camps ?? {})) if (state.wilds && added.includes(id)) state.wilds.camps[id] = camp;
  state.worldId = data.world.id;
  state.scenarioId = data.scenario.id;
}

/** Stable fingerprint of a state, for determinism tests and desync checks. */
export function stateHash(state: GameState): string {
  const json = JSON.stringify(state, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
  let h = 2166136261;
  for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, "0");
}

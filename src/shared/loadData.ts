import type { ContentDef, GameData, ScenarioDef, WorldDef } from "../core/data/types";
import type { ResearchDef } from "../core/data/research";
import type { WildsDef } from "../core/data/wilds";
import type { DelvesDef } from "../core/data/delves";
import type { DiplomacyDef } from "../core/data/diplomacy";
import { migrateWorld } from "../core/data/migrate";
import { ensureCities } from "../core/geo/cities";
import type { BattleSiteDef } from "../core/battle/field";

export const LOCAL_WORLD_KEY = "azs.editor.world";
/** Scenario started when the URL names none. */
export const DEFAULT_SCENARIO = "continent-1";

async function json<T>(path: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}data/${path}`);
  if (!r.ok) throw new Error(`Nie udało się wczytać ${path} (${r.status})`);
  return r.json();
}

/**
 * Loads world, content and scenario. With ?world=editor the world comes from the
 * editor's local copy instead of the shipped file ("Testuj w grze").
 */
export async function loadGameData(params = new URLSearchParams(location.search)): Promise<GameData> {
  const scenarioId = params.get("scenario") ?? DEFAULT_SCENARIO;
  const [content, scenario, research, wilds, diplomacy, delves] = await Promise.all([
    json<ContentDef>("content/base.json"),
    json<ScenarioDef>(`scenarios/${scenarioId}.json`),
    json<ResearchDef>("content/technologies.json"),
    json<WildsDef>("content/wilds.json"),
    json<DiplomacyDef>("content/diplomacy.json"),
    json<DelvesDef>("content/delves.json"),
  ]);
  content.diplomacy = diplomacy;
  content.research = research;
  content.wilds = wilds;
  content.delves = delves;
  let world: WorldDef;
  if (params.get("world") === "editor" && localStorage.getItem(LOCAL_WORLD_KEY)) {
    world = ensureCities(migrateWorld(JSON.parse(localStorage.getItem(LOCAL_WORLD_KEY)!)));
  } else {
    world = ensureCities(migrateWorld(await json<unknown>(`worlds/${scenario.world}.json`)));
  }
  // Hand-made battlefields: listed in battlesites/index.json.
  const sites = await json<string[]>("battlesites/index.json").catch(() => [] as string[]);
  const battlesites = Object.fromEntries(await Promise.all(sites.map(async (id) => [id, await json<BattleSiteDef>(`battlesites/${id}.json`)] as const)));
  return { world, content, scenario, battlesites };
}

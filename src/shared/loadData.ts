import type { ContentDef, GameData, WorldDef } from "../core/data/types";
import type { ResearchDef } from "../core/data/research";
import type { SpoilsDef } from "../core/data/spoils";
import type { WildsDef } from "../core/data/wilds";
import type { DelvesDef } from "../core/data/delves";
import type { RaidsDef } from "../core/data/raids";
import type { PowersDef } from "../core/data/powers";
import type { GovernmentsDef } from "../core/data/governments";
import type { DiplomacyDef } from "../core/data/diplomacy";
import { joinRaces, mergeRaces, playAs, startingAt, RACE_FILES, type RacesFile } from "../core/data/races";
import { applyPace } from "../core/data/pace";
import { migrateWorld } from "../core/data/migrate";
import { readCampaign } from "../core/data/compose";
import type { ItemDef } from "../core/data/items";
import type { NavalDef } from "../core/data/naval";
import { ensureCities } from "../core/geo/cities";
import type { BattleSiteDef } from "../core/battle/field";

export const LOCAL_WORLD_KEY = "azs.editor.world";
/** Scenario started when the URL names none. */
export const DEFAULT_SCENARIO = "azeroth";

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
  const [base, campaign, research, wilds, places, diplomacy, naval, items, seaStories, races, delves, spoils, relics, raids, powers, governments, ...raceFiles] = await Promise.all([
    json<ContentDef>("content/base.json"),
    readCampaign(scenarioId, json),
    json<ResearchDef>("content/technologies.json"),
    json<WildsDef>("content/wilds.json"),
    json<Pick<WildsDef, "monsters">>("content/wilds-places.json"),
    json<DiplomacyDef>("content/diplomacy.json"),
    json<NavalDef>("content/naval.json"),
    json<ItemDef[]>("content/items.json"),
    json<NavalDef["stories"]>("content/sea-stories.json"),
    json<RacesFile>("content/races.json"),
    json<DelvesDef>("content/delves.json"),
    json<SpoilsDef>("content/spoils.json"),
    json<ItemDef[]>("content/relics.json"),
    json<RaidsDef>("content/raids.json"),
    json<PowersDef>("content/powers.json"),
    json<GovernmentsDef>("content/governments.json"),
    ...RACE_FILES.map((race) => json<RacesFile>(`content/races/${race}.json`)),
  ]);
  const content = applyPace(mergeRaces({
    ...base, diplomacy, research, delves, spoils, raids, powers, governments,
    items: [...items, ...relics],
    wilds: { ...wilds, monsters: [...wilds.monsters, ...places.monsters] },
    naval: { ...naval, stories: seaStories },
  }, joinRaces(races, ...raceFiles)));
  // ?realm=<faction id>: the realm the player leads (one of the scenario's playable ones).
  const led = playAs(campaign.scenario, params.get("realm") ?? campaign.scenario.playerFaction);
  // ?start=<subregion id>: where the player's realm begins.
  const start = params.get("start");
  const scenario = start ? { ...led, factions: led.factions.map((f) => (f.id === led.playerFaction ? startingAt(f, start) : f)) } : led;
  let world: WorldDef;
  if (params.get("world") === "editor" && localStorage.getItem(LOCAL_WORLD_KEY)) {
    world = ensureCities(migrateWorld(JSON.parse(localStorage.getItem(LOCAL_WORLD_KEY)!)));
  } else {
    world = ensureCities(campaign.world);
  }
  // Hand-made battlefields: listed in battlesites/index.json.
  const sites = await json<string[]>("battlesites/index.json").catch(() => [] as string[]);
  const battlesites = Object.fromEntries(await Promise.all(sites.map(async (id) => [id, await json<BattleSiteDef>(`battlesites/${id}.json`)] as const)));
  return { world, content, scenario, battlesites };
}

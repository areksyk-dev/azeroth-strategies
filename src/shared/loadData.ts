import type { ContentDef, GameData, WorldDef } from "../core/data/types";
import type { ResearchDef } from "../core/data/research";
import type { SpoilsDef } from "../core/data/spoils";
import type { WildsDef } from "../core/data/wilds";
import type { DelvesDef } from "../core/data/delves";
import type { RaidsDef } from "../core/data/raids";
import type { DiplomacyDef } from "../core/data/diplomacy";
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
  const [content, campaign, research, wilds, diplomacy, naval, delves, items, spoils, relics, raids] = await Promise.all([
    json<ContentDef>("content/base.json"),
    readCampaign(scenarioId, json),
    json<ResearchDef>("content/technologies.json"),
    json<WildsDef>("content/wilds.json"),
    json<DiplomacyDef>("content/diplomacy.json"),
    json<NavalDef>("content/naval.json"),
    json<DelvesDef>("content/delves.json"),
    json<ItemDef[]>("content/items.json"),
    json<SpoilsDef>("content/spoils.json"),
    json<ItemDef[]>("content/relics.json"),
    json<RaidsDef>("content/raids.json"),
  ]);
  // ?realm=<faction id>: the realm the player leads (one of the scenario's playable ones).
  const realm = campaign.scenario.factions.find((f) => f.id === params.get("realm") && f.playable);
  const scenario = realm ? { ...campaign.scenario, playerFaction: realm.id } : campaign.scenario;
  content.items = [...items, ...relics];
  content.naval = naval;
  content.diplomacy = diplomacy;
  content.research = research;
  content.wilds = wilds;
  content.delves = delves;
  content.spoils = spoils;
  content.raids = raids;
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

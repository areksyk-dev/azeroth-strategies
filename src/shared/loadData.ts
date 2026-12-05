import type { ContentDef, GameData, ScenarioDef, WorldDef } from "../core/data/types";

export const LOCAL_WORLD_KEY = "azs.editor.world";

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
  const scenarioId = params.get("scenario") ?? "test-start";
  const [content, scenario] = await Promise.all([json<ContentDef>("content/base.json"), json<ScenarioDef>(`scenarios/${scenarioId}.json`)]);
  let world: WorldDef;
  if (params.get("world") === "editor" && localStorage.getItem(LOCAL_WORLD_KEY)) {
    world = JSON.parse(localStorage.getItem(LOCAL_WORLD_KEY)!);
  } else {
    world = await json<WorldDef>(`worlds/${scenario.world}.json`);
  }
  return { world, content, scenario };
}

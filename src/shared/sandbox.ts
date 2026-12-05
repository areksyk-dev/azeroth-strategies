import type { ContentDef, ScenarioDef, WorldDef } from "../core/data/types";

/** Minimal start for any world: the player holds the first passable region, nobody else exists. */
export function sandboxScenario(world: WorldDef, content: ContentDef): ScenarioDef {
  const impassable = new Set(content.terrains.filter((t) => t.impassable).map((t) => t.id));
  const start = world.regions.find((r) => !impassable.has(r.terrain)) ?? world.regions[0];
  const resources = Object.fromEntries(content.resources.map((r) => [r.id, r.id === "gold" ? 200 : r.id === "influence" ? 150 : 50]));
  return {
    schemaVersion: 1,
    id: "sandbox",
    name: "Piaskownica",
    world: world.id,
    startDate: { year: 1, month: 1, day: 1 },
    seed: 1,
    playerFaction: "f_player",
    factions: start
      ? [{ id: "f_player", name: "Twoja frakcja", adjective: "twój", color: "#2f5fa8", playable: true, ai: "none", capital: start.id, regions: [start.id], resources }]
      : [],
  };
}

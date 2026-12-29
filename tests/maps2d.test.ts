import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const file = (path: string) => new URL(`../public/maps2d/${path}`, import.meta.url);
const json = (path: string) => JSON.parse(readFileSync(file(path), "utf8"));

describe("painted places", () => {
  const ids: string[] = json("index.json");
  const world = JSON.parse(readFileSync(new URL("../public/data/worlds/continent-1.json", import.meta.url), "utf8"));

  it("covers the settlements of Elwynn, Westfall and Duskwood except Stormwind", () => {
    const zones = new Set(world.areas.filter((a: { name: string }) => /Elwynn|Westfall|Duskwood/.test(a.name)).map((a: { id: string }) => a.id));
    const regions = new Set(world.regions.filter((r: { area: string }) => zones.has(r.area)).map((r: { id: string }) => r.id));
    const places = world.settlements.filter((s: { id: string; region: string }) => regions.has(s.region) && s.id !== "s_stormwind");
    expect(places.map((s: { id: string }) => s.id).filter((id: string) => !ids.includes(id))).toEqual([]);
  });

  it("has every layer and a way in for each listed place", () => {
    for (const id of ids) {
      for (const layer of ["map.webp", "canopy.webp", "water.webp", "walk.png", "fx.json"]) expect(existsSync(file(`${id}/${layer}`)), `${id}/${layer}`).toBe(true);
      const place = json(`${id}/place.json`);
      expect(place.routes.length, id).toBeGreaterThan(0);
      for (const route of place.routes) expect(route.path.length, id).toBeGreaterThan(1);
    }
  });
});

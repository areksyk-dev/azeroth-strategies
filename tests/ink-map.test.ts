import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { readCampaign } from "../src/core/data/compose";
import type { Id, WorldDef } from "../src/core/data/types";
import { buildScene, type Scene } from "../src/game/map/ink/scene";
import { allSprites, CLIMATES, LANDS, climateOf } from "../src/game/map/ink/styles";

const read = (path: string) => JSON.parse(readFileSync(`public/${path}`, "utf8"));
const pack = read("art/atlases/lands/sprites.json") as { sheets: number; sprites: Record<string, [number, number, number, number, number, number]> };
const sizes = Object.fromEntries(Object.entries(pack.sprites).map(([n, [, , , w, h, anchor]]) => [n, { w, h, anchor }]));
const OWN = new Set(["a_region_18", "a_region_27", "a_region_22"]);
const CAPITALS: Record<string, string> = {
  s_ironforge: "at_cap_ironforge", s_undercity: "at_cap_undercity", s_silvermoon_city: "at_cap_silvermoon", s_orgrimmar: "at_cap_orgrimmar",
  s_thunder_bluff: "at_cap_thunder_bluff", s_darnassus: "at_cap_darnassus", s_the_exodar: "at_cap_exodar",
};

describe("engraved map of both continents", () => {
  let world: WorldDef, scene: Scene;
  beforeAll(async () => {
    world = (await readCampaign("azeroth", (path) => read(`data/${path}`))).world;
    scene = buildScene(world, sizes, OWN);
  });

  it("has every sheet and every drawing the styles name", () => {
    for (let i = 0; i < pack.sheets; i++) for (const kind of ["sheet", "far"]) expect(existsSync(`public/art/atlases/lands/${kind}-${i}.webp`)).toBe(true);
    expect(allSprites().filter((name) => !(name in pack.sprites))).toEqual([]);
  });

  it("knows the climate of every terrain and every land", () => {
    const content = read("data/content/base.json") as { terrains: { id: Id }[] };
    expect(content.terrains.map((t) => t.id).filter((id) => !(id in CLIMATES) && world.regions.some((r) => r.terrain === id))).toEqual([]);
    expect(Object.keys(LANDS).filter((id) => !world.areas.some((a) => a.id === id))).toEqual([]);
    expect(climateOf("a_region_1_base", "mountains").massif).toBe("_snow");
  });

  it("draws and names every place outside of the three older atlases", () => {
    const areas = new Map(world.regions.map((r) => [r.id, r.area ?? ""]));
    const due = world.settlements.filter((s) => !OWN.has(areas.get(s.region)!));
    expect(scene.places.length).toBe(due.length);
    expect(scene.places.filter((p) => p.name !== "signpost" && !(p.name in pack.sprites))).toEqual([]);
    const names = new Set(scene.letters.map((l) => l.text));
    expect(due.filter((s) => !s.id.startsWith("s_auto_") && !names.has(s.name)).map((s) => s.name)).toEqual([]);
  });

  it("keeps every capital's own look", () => {
    for (const [id, drawing] of Object.entries(CAPITALS)) expect(scene.places.find((p) => p.id === id)?.name).toBe(drawing);
  });

  it("gives neighbouring squares the same plants and keeps them off the sea and the roads", () => {
    const key = (s: { x: number; y: number; name: string }) => `${s.name}@${s.x.toFixed(2)},${s.y.toFixed(2)}`;
    const [x, y] = world.settlements.find((s) => s.id === "s_undercity")!.pos;
    const whole = scene.stampsIn([x - 400, y - 300, x + 400, y + 300]).stands;
    const left = new Set(scene.stampsIn([x - 400, y - 300, x, y + 300]).stands.map(key));
    expect(whole.length).toBeGreaterThan(300);
    expect(whole.filter((s) => s.x < x && s.x > x - 390 && s.y < y + 290 && s.y > y - 290 && !left.has(key(s)))).toEqual([]);
    expect(whole.filter((s) => scene.regionAt(s.x, s.y) < 0)).toEqual([]);
    const roads = scene.roads.flatMap((r) => r.points);
    expect(whole.filter((s) => roads.some(([rx, ry]) => Math.hypot(rx - s.x, ry - s.y) < 4))).toEqual([]);
  });
});

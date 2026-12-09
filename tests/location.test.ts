import { spriteDirection } from "../src/game/location/spriteDirections";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameData, WorldDef } from "../src/core/data/types";
import { migrateWorld } from "../src/core/data/migrate";
import { ensureCities } from "../src/core/geo/cities";
import { CityGraph } from "../src/core/geo/cityGraph";
import { placePlan } from "../src/core/geo/placePlan";
import { Track, type LocationData } from "../src/game/location/locationData";
import { lengthInside, placeUnit } from "../src/game/location/march";
import { testData } from "./helpers";

const world: WorldDef = ensureCities(migrateWorld(JSON.parse(readFileSync(new URL("../public/data/worlds/continent-1.json", import.meta.url), "utf8"))));
const data: GameData = { ...testData(), world };
const graph = new CityGraph(world, data.content);
const goldshire = JSON.parse(readFileSync(new URL("../public/maps2d/s_goldshire/place.json", import.meta.url), "utf8"));
const loc: LocationData = { ...goldshire, map: "", painted: true };

describe("2D location maps", () => {
  it("plans places with ways in that end at the place", () => {
    for (const s of world.settlements.filter((_, i) => i % 7 === 0)) {
      const plan = placePlan(world, s);
      expect(plan.svg.startsWith("<svg")).toBe(true);
      for (const r of plan.routes) {
        expect(r.path.at(-1)).toEqual(s.pos);
        expect(world.settlements.some((x) => x.id === r.toId)).toBe(true);
      }
    }
  }, 30000);

  it("Goldshire's painting has a way in for each of its six roads, from outside the frame to the centre", () => {
    expect(loc.routes.map((r) => r.toId).sort()).toEqual(["s_maclure_vineyards", "s_northshire", "s_stonefield_farm", "s_stormwind", "s_tower_of_azora", "s_westbrook_garrison"]);
    const [w, h] = loc.px;
    for (const r of loc.routes) {
      const [x, y] = r.path[0];
      expect(x < 0 || y < 0 || x > w || y > h).toBe(true);
      const end = r.path.at(-1)!;
      expect(Math.hypot(end[0] - loc.centre[0], end[1] - loc.centre[1])).toBeLessThan(4);
    }
  });

  it("walks a column in from the edge as the unit's leg nears the place, and out again", () => {
    const leg = (from: string, to: string, left: number) => ({ from, to, daysLeft: left, daysTotal: 10 });
    // The wider picture reaches the road from Gate, while Stormwind is still outside.
    expect(placeUnit({ at: "s_stormwind", leg: leg("s_stormwind", "s_goldshire", 10) }, loc, graph, data, 0)).toBeNull();
    const entering = placeUnit({ at: "s_gate", leg: leg("s_gate", "s_goldshire", 9) }, loc, graph, data, 0);
    expect(entering && !entering.parked && entering.s).toBeCloseTo(0.1);
    const near = placeUnit({ at: "s_gate", leg: leg("s_gate", "s_goldshire", 1) }, loc, graph, data, 0.5);
    expect(near && !near.parked && near.s).toBeGreaterThan(0.7);
    const closer = placeUnit({ at: "s_gate", leg: leg("s_gate", "s_goldshire", 1) }, loc, graph, data, 0.9);
    expect(closer && !closer.parked && closer.s).toBeGreaterThan(near && !near.parked ? near.s : 1);
    // Gate lies up the Stormwind road: the column comes in on it.
    expect(near && !near.parked && loc.routes[near.route].toId).toBe("s_stormwind");
    const out = placeUnit({ at: "s_goldshire", leg: leg("s_goldshire", "s_tower_of_azora", 9.5) }, loc, graph, data, 0);
    expect(out && !out.parked && out.outbound && loc.routes[out.route].toId).toBe("s_tower_of_azora");
    expect(placeUnit({ at: "s_goldshire" }, loc, graph, data, 0)).toEqual({ parked: true });
    expect(placeUnit({ at: "s_stormwind" }, loc, graph, data, 0)).toBeNull();
  });

  it("measures a line up to the frame and walks a track by distance", () => {
    expect(lengthInside([[0, 0], [10, 0]], [-5, -5, 10, 10]).d).toBeCloseTo(5, 3);
    const t = new Track([[0, 0], [10, 0], [10, 10]]);
    expect(t.length).toBe(20);
    expect(t.at(15).p).toEqual([10, 5]);
  });
});

it("selects perspective by road heading and holds it through threshold jitter", () => {
  const rad = (degrees: number) => degrees * Math.PI / 180;
  expect([90, 45, 0, -45, -90, -135, 180, 135].map((heading) => spriteDirection(rad(heading))))
    .toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  expect(spriteDirection(rad(67), 0)).toBe(0);
  expect(spriteDirection(rad(62), 0)).toBe(1);
  expect(spriteDirection(rad(69), 1)).toBe(1);
  expect(spriteDirection(rad(74), 1)).toBe(0);
  expect(spriteDirection(rad(-90 + 1080))).toBe(4);
});

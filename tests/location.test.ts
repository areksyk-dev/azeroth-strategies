import { spriteDirection } from "../src/game/location/spriteDirections";
import { resourcePoint, resourceSites } from "../src/game/location/resourceSites";
import { WalkGrid } from "../src/game/location/walkGrid";
import { pointsOfInterest, SEARCH_SECONDS, Troops, type Task } from "../src/game/location/troops";
import { Engine } from "../src/core/sim/engine";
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

  it("Goldshire has a way in for each of its roads, from outside the frame to the centre", () => {
    expect(loc.routes.map((r) => r.toId).sort()).toEqual(["s_fargodeep_mine", "s_jerods_landing", "s_maclure_vineyards", "s_northshire", "s_stormwind", "s_tower_of_azora", "s_westbrook_garrison"]);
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

it("conceals the deposits of an unsurveyed location and matches a revealed deposit to its building", () => {
  const engine = Engine.newGame(testData());
  const faction = engine.state.player;
  const city = [...engine.cityById.values()].find((candidate) =>
    !engine.isSurveyed(faction, candidate.id) &&
    engine.deposits(candidate.id).some((entry) => engine.buildingFor(entry.resource)))!;
  expect(city).toBeDefined();
  const before = resourceSites(engine, faction, city.id);
  expect(before).toEqual([{ name: "Nierozpoznane zasoby", icon: "compass", status: "unexplored" }]);

  engine.state.factions[faction].surveyed.push(city.id);
  const known = resourceSites(engine, faction, city.id);
  expect(known.map(({ resource, amount }) => ({ resource, amount }))).toEqual(engine.deposits(city.id));
  const workable = known.find(({ building }) => building)!;
  expect(workable.building?.resource).toBe(workable.resource);
  expect(workable.status).toBe("free");
});

it("uses authored resource points and routes builders around blocked terrain", () => {
  expect(resourcePoint(loc, "food", 1)).toEqual([504, 469]);
  const fallback = resourcePoint({ ...loc, resourceAnchors: undefined }, "food", 1);
  expect(fallback).not.toEqual([504, 469]);
  expect(resourcePoint({ ...loc, resourceAnchors: { food: [1800, 100] } }, "food", 1)).toEqual(fallback);
});

describe("units standing in a place", () => {
  // A 480 x 320 picture: a house in the middle, a river down the right side with a bridge, woods at the top.
  const ground = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= 480 || y >= 320) return 0;
    if (x >= 200 && x < 260 && y >= 120 && y < 200) return 0;
    if (x >= 360 && x < 390) return y >= 260 && y < 276 ? 85 : 0;
    return y < 60 ? 255 : 170;
  };
  const grid = new WalkGrid([480, 320], ground);
  const centre: [number, number] = [160, 160];
  const step = (troops: Troops, task: Task, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.05) {
      troops.update(1, 0.05, task, grid, centre);
      for (const man of troops.squads.get(1)!.men) expect(ground(...man.p)).toBeGreaterThan(0);
    }
  };

  it("walks round houses and over the bridge, never through them", () => {
    const path = grid.path([180, 160], [440, 160]);
    expect(path.at(-1)![0]).toBeGreaterThan(400);
    for (let i = 1; i < path.length; i++) expect(grid.clear(path[i - 1], path[i])).toBe(true);
    expect(Math.max(...path.map((p) => p[1]))).toBeGreaterThan(255);
    expect(grid.open(grid.nearest([230, 160]))).toBe(true);
  });

  it("goes where the player sends it, under the trees too, and stays there", () => {
    const troops = new Troops();
    troops.squad(1, 5, grid, centre);
    troops.send([1], [300, 30], grid);
    step(troops, { type: "idle" }, 12);
    const squad = troops.squads.get(1)!;
    for (const man of squad.men) {
      expect(Math.hypot(man.p[0] - 300, man.p[1] - 30)).toBeLessThan(60);
      expect(grid.woods(man.p)).toBe(true);
    }
    expect(squad.doing).toBe("idle");
    expect(new Set(squad.men.map((m) => m.p.join())).size).toBe(5);
  });

  it("tours the points of interest while surveying and works at the site while building", () => {
    const tour = pointsOfInterest(grid, [480, 320], centre, [[100, 100]]);
    expect(tour.length).toBeGreaterThanOrEqual(5);
    for (const p of tour) expect(grid.open(p)).toBe(true);
    const troops = new Troops();
    troops.squad(1, 5, grid, centre);
    const visited = new Set<number>();
    for (let i = 0; i < 40; i++) {
      step(troops, { type: "survey", points: tour }, SEARCH_SECONDS);
      visited.add(troops.squads.get(1)!.stop);
    }
    expect(visited.size).toBe(tour.length);
    step(troops, { type: "build", at: [100, 250], project: 1 }, 30);
    expect(troops.squads.get(1)!.doing).toBe("build");
  });
});

it("scouts walk in file at a walking pace and stroll about while they search", () => {
  const grid = new WalkGrid([480, 320], () => 170);
  const troops = new Troops();
  troops.squad(1, 5, grid, [80, 160]);
  troops.send([1], [400, 160], grid);
  const men = troops.squads.get(1)!.men;
  let before = men.map((m) => m.p);
  for (let i = 0; i < 100; i++) {
    troops.update(1, 0.05, { type: "idle" }, grid, [80, 160]);
    men.forEach((m, k) => expect(Math.hypot(m.p[0] - before[k][0], m.p[1] - before[k][1])).toBeLessThan(31 * 0.05));
    before = men.map((m) => m.p);
  }
  const task: Task = { type: "survey", points: [[400, 160]] };
  for (let i = 0; i < 600; i++) troops.update(1, 0.05, task, grid, [80, 160]);
  expect(troops.squads.get(1)!.doing).toBe("search");
  expect(men.some((m) => m.steps > 2)).toBe(true);
  for (const m of men) expect(Math.hypot(m.p[0] - m.spot[0], m.p[1] - m.spot[1])).toBeLessThanOrEqual(17);
});

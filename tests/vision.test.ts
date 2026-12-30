import { expect, it } from "vitest";
import { CityGraph } from "../src/core/geo/cityGraph";
import { Engine } from "../src/core/sim/engine";
import { seenCities, sightCities } from "../src/core/sim/vision";
import { testData } from "./helpers";

it("lifts the fog around a party's destination only once it gets there", () => {
  const data = testData();
  const engine = Engine.newGame(data);
  const me = engine.state.player;
  const graph = new CityGraph(data.world, data.content);
  const scout = engine.state.units.find((u) => u.faction === me && u.kind === "scout")!;
  const known = seenCities(graph, engine.state, me);
  // A road from the party's place to somewhere with side places still under the fog.
  const before = sightCities(graph, engine.state, me);
  const to = graph.neighbours(scout.at).map((e) => e.to).find((city) => graph.neighbours(city).some((e) => !before.has(e.to)))!;
  const side = graph.neighbours(to).map((e) => e.to).filter((city) => !before.has(city));
  expect(known.size).toBeGreaterThan(0);
  expect(side.length).toBeGreaterThan(0);
  expect(engine.apply({ type: "move", faction: me, unit: scout.id, city: to }).ok).toBe(true);
  expect(scout.leg).toBeDefined();
  for (const city of side) expect(sightCities(graph, engine.state, me).has(city)).toBe(false);
  for (let day = 0; day < 400 && scout.at !== to; day++) engine.step();
  expect(scout.at).toBe(to);
  for (const city of side) expect(sightCities(graph, engine.state, me).has(city)).toBe(true);
});

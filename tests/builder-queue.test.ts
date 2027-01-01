import { describe, expect, it } from "vitest";
import { Engine } from "../src/core/sim/engine";
import { testData } from "./helpers";

const faction = "f_kingdom";
const city = "s_grodzisko";
const farming = "district_farm";

function setup() {
  const engine = Engine.newGame(testData());
  const bag = engine.state.factions[faction].resources;
  for (const id of Object.keys(bag)) bag[id] = 10000;
  engine.state.units.push({ id: 900, faction, kind: "builder", name: "Budowniczowie", at: city, route: [] });
  expect(engine.apply({ type: "build", faction, city, building: farming, unit: 900, enqueue: true }).ok).toBe(true);
  return engine;
}
const projects = (e: Engine) => e.state.factions[faction].projects;
const builder = (e: Engine) => e.state.units.find((u) => u.id === 900)!;

describe("orders for a busy builder", () => {
  it("queues the next work on the chosen party and starts it after the first", () => {
    const engine = setup();
    const next = { type: "upgrade", faction, city, unit: 900 } as const;
    expect(engine.apply(next).ok).toBe(false);
    expect(engine.apply({ ...next, enqueue: true })).toEqual({ ok: true });
    expect(projects(engine)[1]).toMatchObject({ queuedFor: 900, waitingForBuilder: true });
    engine.run(25);
    expect(projects(engine)).toMatchObject([{ kind: "upgrade", builder: 900 }]);
  });

  it("marches off only when the work is done, and stop forgets the march", () => {
    const engine = setup();
    const target = engine.graph.neighbours(city)[0].to;
    expect(engine.apply({ type: "move", faction, unit: 900, city: target, queue: true }).ok).toBe(true);
    expect(builder(engine)).toMatchObject({ after: [target], route: [] });
    expect(builder(engine).leg).toBeUndefined();
    engine.run(25);
    expect(builder(engine).leg?.to ?? builder(engine).at).not.toBe(city);
    expect(builder(engine).after).toBeUndefined();

    const other = setup();
    other.apply({ type: "move", faction, unit: 900, city: target, queue: true });
    other.apply({ type: "stop", faction, unit: 900 });
    expect(builder(other).after).toBeUndefined();
  });
});

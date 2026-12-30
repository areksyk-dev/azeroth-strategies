import { describe, expect, it } from "vitest";
import { outpostModule } from "../src/core/data/starbase";
import { Engine } from "../src/core/sim/engine";
import { testData } from "./helpers";

const rich = () => {
  const data = testData();
  const engine = Engine.newGame(data);
  const me = engine.state.player;
  for (const r of data.content.resources) engine.state.factions[me].resources[r.id] = 5000;
  return { data, engine, me, city: engine.capitalCity(me)! };
};
const advance = (engine: Engine, days: number) => { for (let i = 0; i < days; i++) engine.step(); };

describe("outpost modules", () => {
  it("builds a tower in a free slot, which gives the outpost fighting power", () => {
    const { engine, me, city } = rich();
    expect(engine.starbase.power(city)).toBe(0);
    expect(engine.apply({ type: "buildModule", faction: me, city, module: "archer_tower" }).ok).toBe(true);
    expect(engine.starbase.slots(city, "defence").queued).toBe(1);
    advance(engine, outpostModule("archer_tower")!.days + 2);
    expect(engine.state.cities[city].modules).toEqual(["archer_tower"]);
    expect(engine.starbase.power(city)).toBeGreaterThan(0);
  });

  it("is limited by the outpost level and can be taken apart", () => {
    const { engine, me, city } = rich();
    engine.state.cities[city].level = 1;
    engine.state.cities[city].modules = ["muster_ground", "quartermaster"];
    // A full service row leaves the platform of the same outpost free.
    expect(engine.starbase.canBuild(me, city, "archer_tower").ok).toBe(true);
    expect(engine.starbase.canBuild(me, city, "toll_house").ok).toBe(false);
    expect(engine.apply({ type: "removeModule", faction: me, city, index: 0 }).ok).toBe(true);
    expect(engine.starbase.canBuild(me, city, "toll_house").ok).toBe(true);
  });

  it("loses its crews and walls when the outpost falls", () => {
    const { engine, city } = rich();
    engine.state.cities[city].modules = ["archer_tower", "ramparts", "toll_house"];
    engine.starbase.wreck(city);
    expect(engine.state.cities[city].modules).toEqual(["toll_house"]);
  });
});

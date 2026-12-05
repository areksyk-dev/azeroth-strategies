import { describe, expect, it } from "vitest";
import { validateWorld } from "../src/core/data/validate";
import { testData } from "./helpers";

describe("world validation reports broken records by id", () => {
  it("duplicate region id", () => {
    const { world, content } = testData();
    world.regions[1].id = world.regions[0].id;
    expect(validateWorld(world, content).some((i) => i.severity === "error" && i.record === world.regions[0].id && /Zdublowany/.test(i.message))).toBe(true);
  });
  it("settlement outside its region", () => {
    const { world, content } = testData();
    world.settlements[0].pos = [-50, -50];
    expect(validateWorld(world, content).some((i) => i.record === world.settlements[0].id && i.field === "pos")).toBe(true);
  });
  it("road to a removed region", () => {
    const { world, content } = testData();
    world.roads.push({ id: "road_x", a: "r_grodzisko", b: "r_nie_ma", kind: "road", points: [[0, 0], [1, 1]] });
    expect(validateWorld(world, content).some((i) => i.kind === "road" && /nieistniejący/.test(i.message))).toBe(true);
  });
  it("road of an unknown kind", () => {
    const { world, content } = testData();
    world.roads[0].kind = "teleport";
    expect(validateWorld(world, content).some((i) => i.kind === "road" && i.record === world.roads[0].id)).toBe(true);
  });
  it("missing vertex reference", () => {
    const { world, content } = testData();
    world.regions[0].parts[0][0] = "v_missing";
    expect(validateWorld(world, content).some((i) => i.record === world.regions[0].id && /wierzchołka/.test(i.message))).toBe(true);
  });
});

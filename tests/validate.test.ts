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
  it("link to a removed region", () => {
    const { world, content } = testData();
    world.links.push({ a: "r_grodzisko", b: "r_nie_ma", kind: "land" });
    expect(validateWorld(world, content).some((i) => i.kind === "link" && /nieistniejący/.test(i.message))).toBe(true);
  });
  it("missing vertex reference", () => {
    const { world, content } = testData();
    world.regions[0].parts[0][0] = "v_missing";
    expect(validateWorld(world, content).some((i) => i.record === world.regions[0].id && /wierzchołka/.test(i.message))).toBe(true);
  });
});

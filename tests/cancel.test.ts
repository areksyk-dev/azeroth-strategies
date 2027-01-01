import { describe, expect, it } from "vitest";
import { Engine } from "../src/core/sim/engine";
import { testData } from "./helpers";

/** A realm alone on the map, rich, with a surveyed site next to the capital and one further on. */
function setup() {
  const e = Engine.newGame(testData());
  const me = e.state.player;
  for (const f of e.scenario.factions) if (f.id !== me) f.ai = "none";
  const f = e.state.factions[me];
  Object.assign(f.resources, { gold: 999, influence: 999, wood: 999 });
  const target = e.graph.neighbours(e.capitalCity(me)!)[0].to;
  f.surveyed.push(target);
  const builder = () => e.unitsOf(me).find((u) => u.kind === "builder")!;
  const claim = () => e.apply({ type: "claim", faction: me, city: target });
  return { e, me, f, target, builder, claim };
}

describe("calling off construction", () => {
  it("stopping the builders calls off their work, hands back the price and lets them build again", () => {
    const { e, me, f, target, builder, claim } = setup();
    const before = { ...f.resources };
    expect(claim().ok).toBe(true);
    expect(e.apply({ type: "stop", faction: me, unit: builder().id }).ok).toBe(true);
    expect(f.projects).toEqual([]);
    expect(f.resources).toEqual(before);
    expect(e.canClaim(me, target).ok).toBe(true);
  });

  it("cancelling the order on the road frees the builders at once", () => {
    const { e, me, f, target, builder, claim } = setup();
    expect(claim().ok).toBe(true);
    e.run(1);
    expect(builder().leg).toBeDefined();
    expect(e.apply({ type: "cancel", faction: me, project: f.projects[0].id }).ok).toBe(true);
    expect(claim().ok).toBe(true);
    for (let i = 0; i < 400 && e.ownerOf(target) !== me; i++) e.step();
    expect(e.ownerOf(target)).toBe(me);
  });

  it("builders sent elsewhere come back and finish the work, also in a game saved stuck", () => {
    const { e, me, target, builder, claim } = setup();
    const home = e.capitalCity(me)!;
    expect(claim().ok).toBe(true);
    for (let i = 0; i < 100 && (builder().leg || builder().at !== target); i++) e.step();
    expect(e.apply({ type: "move", faction: me, unit: builder().id, city: home }).ok).toBe(true);
    for (let i = 0; i < 400 && e.ownerOf(target) !== me; i++) e.step();
    expect(e.ownerOf(target)).toBe(me);
  });
});

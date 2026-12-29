import { describe, expect, it } from "vitest";
import { habitabilityOf, settleable } from "../src/core/data/settle";

describe("settling", () => {
  it("lets only towns and villages be settled, not lairs or work places", () => {
    expect(settleable({ id: "s_goldshire", kind: "village" })).toBe(true);
    expect(settleable({ id: "s_darkshire", kind: "major_site" })).toBe(true);
    expect(settleable({ id: "s_karazhan", kind: "major_site" })).toBe(false);
    expect(settleable({ id: "s_fargodeep_mine", kind: "mine" })).toBe(false);
  });
  it("rates land by the race's terrain factor", () => {
    expect([habitabilityOf(0.1), habitabilityOf(0), habitabilityOf(-0.12)]).toEqual(["good", "fair", "poor"]);
  });
});

import { describe, expect, it } from "vitest";
import { companyAt, teamOf } from "../src/game/location/armySprites";

describe("armies on the location map", () => {
  it("march company after company", () => {
    const column = Array.from({ length: 14 }, (_, k) => companyAt(["footmen", "longbow_company"], k, 14));
    expect(column.slice(0, 7)).toEqual(Array(7).fill("footmen"));
    expect(column.slice(7)).toEqual(Array(7).fill("longbow_company"));
    expect(companyAt([], 0, 14)).toBeUndefined();
  });

  it("wear the faction's colour", () => {
    expect(teamOf("#3366cc").rgb).toEqual([51, 102, 204]);
    expect(teamOf("#aa2211").main).toBe("#aa2211");
  });
});

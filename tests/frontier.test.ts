import { describe, expect, it } from "vitest";
import { frontier } from "../src/game/map/FactionBorders";

describe("realm frontier", () => {
  it("leaves out the side two own cells share, even when only part of it", () => {
    const sides = frontier([[[0, 0], [48, 0], [48, 48], [0, 48]], [[48, 0], [96, 0], [96, 24], [48, 24]]]);
    const along = sides.filter((s) => s.a[0] === 48 && s.b[0] === 48);
    // Only the lower half of the first cell's east side faces foreign land.
    expect(along.every((s) => Math.min(s.a[1], s.b[1]) >= 24)).toBe(true);
    expect(along).toHaveLength(2);
  });
});

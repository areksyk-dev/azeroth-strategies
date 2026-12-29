import { describe, expect, it } from "vitest";
import { birds } from "../src/game/location/birds";

describe("birds over a location map", () => {
  it("pass now and then in small flocks and stay near the picture", () => {
    const seen = Array.from({ length: 600 }, (_, t) => birds(t, 1536, 1024));
    expect(seen.some((s) => s.length > 0)).toBe(true);
    expect(Math.max(...seen.map((s) => s.length))).toBeLessThanOrEqual(21);
    for (const s of seen) for (const b of s) {
      expect(b.p[0]).toBeGreaterThan(-200);
      expect(b.p[0]).toBeLessThan(1736);
    }
  });
});

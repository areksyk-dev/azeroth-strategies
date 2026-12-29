import { describe, expect, it } from "vitest";
import { recolour } from "../src/game/battle/topdown/painted";

describe("painted soldiers", () => {
  it("repaints the blue cloth for the other side and leaves steel and leather", () => {
    const px = new Uint8ClampedArray([47, 111, 208, 255, 150, 155, 170, 255, 120, 80, 50, 255]);
    recolour(px, "#a83a2a");
    expect(px[0]).toBeGreaterThan(px[2]);
    expect([...px.slice(4)]).toEqual([150, 155, 170, 255, 120, 80, 50, 255]);
  });
});

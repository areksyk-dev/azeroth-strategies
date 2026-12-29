import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GameData } from "../src/core/data/types";
import { drifts, dust, moodOf } from "../src/game/atmosphere";

const world = JSON.parse(readFileSync("public/data/worlds/continent-1.json", "utf8"));
const data = { world } as GameData;

describe("zone atmosphere", () => {
  it("gives Westfall and Duskwood their own mood and leaves Elwynn as painted", () => {
    expect(moodOf(data, "s_sentinel_hill")).toBe("westfall");
    expect(moodOf(data, "s_raven_hill")).toBe("duskwood");
    expect(moodOf(data, "s_goldshire")).toBeNull();
  });

  it("casts cloud shadows over Westfall and two layers of mist over Duskwood, drifting with time", () => {
    expect(drifts("westfall", 0, 1536).map((d) => d.kind)).toEqual(["shadow"]);
    expect(drifts("duskwood", 0, 1536).map((d) => d.kind)).toEqual(["mist", "mist"]);
    expect(drifts("duskwood", 10, 1536)[0].x).not.toBe(drifts("duskwood", 0, 1536)[0].x);
  });

  it("raises dust in places, scaled to the map", () => {
    const seen = [0, 3, 6, 9].flatMap((t) => dust(t, 360, 248));
    expect(seen.length).toBeGreaterThan(0);
    for (const q of seen) {
      expect(q.alpha).toBeGreaterThanOrEqual(0);
      expect(q.alpha).toBeLessThanOrEqual(1);
      expect(q.r).toBeLessThan(360 / 10);
    }
  });
});

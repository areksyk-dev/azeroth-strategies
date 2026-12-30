import { describe, expect, it } from "vitest";
import { DayClock } from "../src/worker/dayClock";
import { blend, turn } from "../src/game/location/armySprites";

/** Frames every 16 ms while days of a nominal 200 ms arrive late and unevenly. */
function run(late: number[]) {
  const clock = new DayClock();
  clock.update(0, 3, 200, 0);
  const seen: number[] = [];
  let next = 200 + late[0], tick = 0;
  for (let now = 16; now < 20000; now += 16) {
    if (now >= next) {
      clock.update(++tick, 3, 200, now);
      next = now + 200 + late[tick % late.length];
    }
    seen.push(clock.at(now));
  }
  return { seen, tick };
}

describe("map day clock", () => {
  it("runs evenly though the days arrive unevenly", () => {
    const { seen, tick } = run([10, 60, 5, 40, 25]);
    const steps = seen.slice(200).map((t, i) => t - seen[199 + i]);
    const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
    expect(Math.min(...steps)).toBeGreaterThan(mean * 0.5);
    expect(Math.max(...steps)).toBeLessThan(mean * 1.5);
    expect(Math.abs(tick - seen.at(-1)!)).toBeLessThan(1);
  });

  it("holds while paused and jumps to a loaded game", () => {
    const clock = new DayClock();
    clock.update(5, 3, 200, 0);
    const before = clock.at(150);
    clock.update(5, 0, 200, 150);
    expect(clock.at(5000)).toBe(before);
    clock.update(900, 0, 200, 5000);
    expect(clock.at(5001)).toBe(900);
    clock.update(2, 0, 200, 6000);
    expect(clock.at(6001)).toBe(2);
  });
});

describe("men on the location map", () => {
  it("blend one painted pose into the next without a break", () => {
    expect(blend([0, 1, 2, 1], 0)).toEqual({ from: 0, to: 1, mix: 0 });
    expect(blend([0, 1, 2, 1], 0.999).mix).toBeCloseTo(1, 4);
    expect(blend([0, 1, 2, 1], 3.5)).toEqual({ from: 1, to: 0, mix: 0.5 });
  });

  it("turn the short way round", () => {
    expect(turn(3.1, -3.1, 0.05)).toBeGreaterThan(3.1);
  });
});

import { expect, it } from "vitest";
import { clearGround, layoutSites, type SiteRequest } from "../src/game/location/siteLayout";

// A lake in the west, woods in the north, rocks in the south east, a road across the middle.
const ground = (x: number, y: number) => {
  if (x < 0 || y < 0 || x > 1536 || y > 1024) return 0;
  if (Math.hypot(x - 400, y - 512) < 180) return 0;
  if (x > 1150 && y > 700) return 0;
  if (y < 250) return 255;
  if (Math.abs(y - 512) < 12) return 85;
  return 170;
};
const requests: SiteRequest[] = [
  { key: "post", radius: 60, near: "post" },
  { key: "manpower", radius: 36, near: "centre", anchor: [400, 500] },
  { key: "gold", radius: 36, near: "centre" },
  { key: "wood", radius: 36, near: "woods" },
  { key: "stone", radius: 36, near: "rock" },
  { key: "tower", radius: 18, near: "beside", of: "post" },
];

it("puts every building on clear ground, apart from the others and in fitting surroundings", () => {
  const points = layoutSites(ground, [1536, 1024], [768, 512], requests);
  expect([...points.keys()]).toEqual(requests.map((r) => r.key));
  for (const { key, radius } of requests) expect(clearGround(ground, points.get(key)!, radius), key).toBe(true);
  const list = requests.map((r) => ({ p: points.get(r.key)!, r: r.radius }));
  for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) expect(Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])).toBeGreaterThanOrEqual(a.r + b.r);
  expect(points.get("wood")![1]).toBeLessThan(250 + 36 + 46);
  const post = points.get("post")!, tower = points.get("tower")!;
  expect(Math.hypot(post[0] - tower[0], post[1] - tower[1])).toBeLessThan(130);
});

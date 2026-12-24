/**
 * The outline of Kalimdor, our own drawing: each region is a few overlapping discs, warped with noise so coasts and
 * borders wander. Only the general directions (which land lies north, south or by the sea) follow the lore.
 * The flat picture goes through the same importer as Arek's sketches, so neighbours share their vertices.
 */
import { importImage } from "../../src/editor/importImage";
import type { WorldDef } from "../../src/core/data/types";

const F = 4; // map units per pixel
const W = 1130, H = 1920;
const LAND = 95; // the discs grow by this much, which closes the gaps between them
const DISCS: Record<string, [number, number, number][]> = {
  teldrassil: [[1160, 470, 320]],
  bloodmyst: [[440, 620, 210]],
  azuremyst: [[470, 1150, 250]],
  darkshore: [[1690, 1200, 200], [1500, 1480, 230], [1430, 1850, 230]],
  moonglade: [[2330, 930, 230]],
  felwood: [[2050, 1350, 240], [2030, 1770, 280]],
  winterspring: [[2920, 930, 300], [2980, 1350, 330]],
  azshara: [[3250, 1950, 300], [3680, 2130, 330], [3330, 2420, 250]],
  ashenvale: [[1520, 2360, 310], [2030, 2420, 330], [2560, 2470, 320]],
  stonetalon: [[1430, 2980, 310], [1560, 3380, 280]],
  durotar: [[3480, 3060, 270], [3560, 3520, 300], [3610, 3940, 190]],
  barrens: [[2560, 3000, 320], [2660, 3480, 390], [2560, 4000, 320], [2500, 4500, 300], [2450, 4900, 220]],
  mulgore: [[1800, 3940, 320], [1800, 4380, 310]],
  desolace: [[980, 3760, 320], [990, 4190, 330]],
  dustwallow: [[3220, 4460, 300], [3170, 4900, 310], [3560, 4680, 230]],
  feralas: [[780, 4860, 270], [1230, 4980, 330], [1690, 5120, 250]],
  thousand_needles: [[2200, 5480, 260], [2680, 5560, 270], [3110, 5640, 250]],
  tanaris: [[3080, 6340, 390], [3010, 6880, 330]],
  ungoro: [[2230, 6300, 340], [2250, 5920, 230]],
  silithus: [[1420, 6230, 340], [1560, 5780, 310], [1400, 6640, 280]],
};

function noise(x: number, y: number, cell: number, salt: number) {
  const at = (i: number, j: number) => {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(salt, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5;
  };
  const gx = x / cell, gy = y / cell, i = Math.floor(gx), j = Math.floor(gy);
  const s = (t: number) => t * t * (3 - 2 * t), u = s(gx - i), v = s(gy - j);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

export function kalimdorWorld(): WorldDef {
  const ids = Object.keys(DISCS);
  const owner = new Int16Array(W * H).fill(-1), near = new Int16Array(W * H);
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const x0 = px * F, y0 = py * F;
    const x = x0 + 170 * noise(x0, y0, 260, 1) + 70 * noise(x0, y0, 90, 2), y = y0 + 170 * noise(x0, y0, 260, 3) + 70 * noise(x0, y0, 90, 4);
    let best = -Infinity, who = 0;
    ids.forEach((id, k) => {
      for (const [cx, cy, r] of DISCS[id]) {
        const d = r - Math.hypot(x - cx, y - cy);
        if (d > best) (best = d), (who = k);
      }
    });
    near[py * W + px] = who;
    if (best > -LAND) owner[py * W + px] = who;
  }
  // Water that no longer reaches the edge of the map is a gap between discs: it becomes land.
  const open = new Uint8Array(W * H), stack = [0];
  open[0] = 1;
  while (stack.length) {
    const i = stack.pop()!, x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W])
      if (j >= 0 && j < W * H && !open[j] && owner[j] < 0) (open[j] = 1), stack.push(j);
  }
  const data = new Uint8ClampedArray(W * H * 4);
  const color = (k: number) => [60, 40 + k * 9, 225 - k * 8];
  for (let i = 0; i < W * H; i++) data.set([...(open[i] ? [0x1e, 0x3a, 0x5f] : color(owner[i] < 0 ? near[i] : owner[i])), 255], i * 4);
  const hex = (k: number) => `#${color(k).map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  const csv = ids.map((id, k) => `${hex(k)},${id},plains,${id}`).join("\n");
  const { world, report } = importImage({ width: W, height: H, data }, {
    csv, mode: "exact", simplify: 1.6, minRegionPx: 400, worldId: "kalimdor", worldName: "Kalimdor", continentName: "Kalimdor",
  });
  if (report.regions !== ids.length || report.withHoles.some((id) => !id.startsWith("r_morze"))) throw new Error(`outline: ${JSON.stringify(report)}`);
  world.regions = world.regions.filter((r) => r.terrain !== "sea");
  for (const r of world.regions) {
    const old = world.areas.find((a) => a.id === r.area)!;
    r.id = `r_${old.name}`;
    r.area = `a_${old.name}`;
  }
  world.continents = [{ id: "c_kalimdor", name: "Kalimdor" }];
  world.areas = ids.map((id) => ({ id: `a_${id}`, name: id, continent: "c_kalimdor" }));
  const used = new Set(world.regions.flatMap((r) => r.parts.flat()));
  world.vertices = Object.fromEntries(Object.entries(world.vertices).filter(([id]) => used.has(id)).map(([id, [x, y]]) => [id, [x * F, y * F]]));
  world.size = [W * F, H * F];
  world.features = [];
  return world;
}

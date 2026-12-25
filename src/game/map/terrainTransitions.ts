import * as THREE from "three";
import type { ContentDef, Id, RegionDef, Vec2, WorldDef } from "../../core/data/types";
import { bbox, distToSegment, edgeOwners, pointInRing, regionRings } from "../../core/geo/geometry";

const ATLAS_TERRAIN: Partial<Record<Id, string>> = {
  plains: "#cfc18b", farmland: "#dfc98c", forest: "#a7ad78", hills: "#b9a67d",
  jungle: "#86935e", barren: "#aea098", marsh: "#8f9872", blasted: "#c27b5e", tainted: "#85886c", redridge: "#c9ab6a", volcanic: "#615c56",
  snow: "#e3e6e2", desert: "#dfc48c", savanna: "#d3b56c", plague: "#9a865c", enchanted: "#8d92a4",
  mountains: "#a69b83", peaks: "#948b77", lake: "#7da5a2", sea: "#6d9398",
};

export const PAPER_SCALE = 420;
const TRANSITION_WIDTH = 62;
const BANDS = 24;
type Segment = [Vec2, Vec2];
export type TerrainBorders = Map<Id, Map<Id, Segment[]>>;

export function isWaterTerrain(terrain: Id) {
  return terrain === "lake" || terrain === "sea";
}

function atlasColor(region: RegionDef, content: ContentDef) {
  if (region.area === "a_region_22") return region.terrain === "hills" ? "#a3a18a" : "#949c82";
  if (region.area === "a_region_27") return region.terrain === "hills" ? "#d1c28e" : "#c8c38b";
  if ((region.parent ?? region.id) === "r_stone_cairn_lake" || (region.parent ?? region.id) === "r_westbrook") return "#a6aa73";
  return ATLAS_TERRAIN[region.terrain] ?? content.terrains.find((terrain) => terrain.id === region.terrain)?.color ?? "#888888";
}

/** Split shared edges into the sections that actually lie on dry ground. */
export function dryTerrainBorders(world: WorldDef): TerrainBorders {
  const adjacent = new Map(world.regions.map((region) => [region.id, new Map<Id, Segment[]>()]));
  const waterTerrain = new Set(world.regions.filter((region) => isWaterTerrain(region.terrain)).map((region) => region.id));
  const water = (world.features ?? []).filter((feature) => feature.kind === "river" || feature.kind === "lake" || feature.kind === "lava")
    .map((feature) => ({ feature, box: bbox(feature.points) }));
  for (const [key, owners] of edgeOwners(world)) {
    if (owners.length !== 2 || owners.some((id) => waterTerrain.has(id))) continue;
    const [a, b] = key.split("|").map((id) => world.vertices[id]);
    if (!a || !b) continue;
    const x0 = Math.min(a[0], b[0]), z0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), z1 = Math.max(a[1], b[1]);
    const nearby = water.filter(({ feature, box: [left, top, right, bottom] }) => {
      const pad = (feature.width ?? 0) / 2 + 5;
      return x0 <= right + pad && x1 >= left - pad && z0 <= bottom + pad && z1 >= top - pad;
    });
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (!length) continue;
    const segments: Segment[] = [];
    if (!nearby.length) segments.push([a, b]);
    else {
      const parts = Math.ceil(length / 9);
      const at = (t: number): Vec2 => [a[0] + dx * t, a[1] + dz * t];
      let start: number | undefined;
      for (let i = 0; i < parts; i++) {
        const point = at((i + 0.5) / parts);
        const wet = nearby.some(({ feature: { width, points, holes } }) => width
          ? points.some((end, index) => index > 0 && distToSegment(point, points[index - 1], end) <= width / 2 + 5)
          : pointInRing(point, points) && !(holes ?? []).some((ring) => pointInRing(point, ring)));
        if (!wet) start ??= i;
        if (wet && start !== undefined) {
          segments.push([at(start / parts), at(i / parts)]);
          start = undefined;
        }
      }
      if (start !== undefined) segments.push([at(start / parts), b]);
    }
    if (!segments.length) continue;
    const [left, right] = owners;
    for (const [from, to] of [[left, right], [right, left]]) {
      const neighbours = adjacent.get(from)!;
      const group = neighbours.get(to) ?? [];
      group.push(...segments);
      neighbours.set(to, group);
    }
  }
  return adjacent;
}

/** Bake the broad colour wash once; the finer parchment texture is applied by the map material. */
export function terrainPaletteTexture(world: WorldDef, content: ContentDef, borders: TerrainBorders) {
  const [width, height] = world.size;
  const scale = Math.min(1, 3072 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.fillStyle = "#9c9277";
  ctx.fillRect(0, 0, width, height);
  ctx.translate(-(world.origin?.[0] ?? 0), -(world.origin?.[1] ?? 0));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const terrain = new Map(world.regions.map((region) => {
    const shape = new Path2D();
    for (const ring of regionRings(world, region)) {
      if (!ring.length) continue;
      shape.moveTo(...ring[0]);
      for (const point of ring.slice(1)) shape.lineTo(...point);
      shape.closePath();
    }
    const color = atlasColor(region, content);
    ctx.fillStyle = color;
    ctx.fill(shape);
    return [region.id, { shape, color }];
  }));
  for (const [id, neighbours] of borders) {
    if (!neighbours.size) continue;
    const region = terrain.get(id)!;
    ctx.save();
    ctx.clip(region.shape);
    for (const [neighbour, segments] of neighbours) {
      const color = terrain.get(neighbour)!.color;
      if (color === region.color) continue;
      const brush = new Path2D();
      for (const [a, b] of segments) {
        brush.moveTo(...a);
        brush.lineTo(...b);
      }
      ctx.strokeStyle = color;
      let last = 0;
      for (let band = BANDS; band >= 1; band--) {
        const t = 1 - (band - 1) / BANDS;
        const opacity = 0.5 * t * t * (3 - 2 * t);
        ctx.globalAlpha = (opacity - last) / (1 - last);
        ctx.lineWidth = 2 * TRANSITION_WIDTH * band / BANDS;
        ctx.stroke(brush);
        last = opacity;
      }
    }
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

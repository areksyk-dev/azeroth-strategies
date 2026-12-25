import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Vec2, WorldDef } from "../../core/data/types";
import { regionRings } from "../../core/geo/geometry";
import type { TerrainBorders } from "./terrainTransitions";

const ART = `${import.meta.env.BASE_URL}art/continent/`;
const TILES = 4;
const TERRAIN_CELL = 192;
// Indices of the aerial terrain samples in terrain.jpg.
const MEADOW = 0, FOREST = 1, FARMLAND = 2, JUNGLE = 3, MARSH = 4, BARREN = 5;
const BLASTED = 6, REDRIDGE = 7, RIDGE = 8, DUSKWOOD = 10, TAINTED = 11;
const terrainTiles: Record<string, number> = {
  plains: MEADOW, farmland: FARMLAND, forest: FOREST, hills: MEADOW, jungle: JUNGLE, marsh: MARSH,
  barren: BARREN, volcanic: BARREN, blasted: BLASTED, redridge: REDRIDGE, tainted: TAINTED, mountains: RIDGE, peaks: RIDGE,
  snow: RIDGE, desert: BLASTED, savanna: FARMLAND, plague: TAINTED, enchanted: DUSKWOOD,
};
/** Climates painted as a wash over one of the samples: ash, snow, sand, dry grass, blight, moonlit woods. */
const terrainWash: Record<string, string> = {
  volcanic: "#281d1b60", snow: "#eef4f8c8", desert: "#e2bd7cb8", savanna: "#d6a94a58", plague: "#a8763a70", enchanted: "#5b5f9640",
};

function terrainPatterns(ctx: CanvasRenderingContext2D, image: HTMLImageElement) {
  return Array.from({ length: 12 }, (_, tile) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TERRAIN_CELL * 2;
    const paint = canvas.getContext("2d")!;
    const sx = (tile % TILES) * TERRAIN_CELL, sy = Math.floor(tile / TILES) * TERRAIN_CELL;
    // Mirror each edge so a repeat has no brightness seam.
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      paint.setTransform(x, 0, 0, y, x < 0 ? canvas.width : 0, y < 0 ? canvas.height : 0);
      paint.drawImage(image, sx, sy, TERRAIN_CELL, TERRAIN_CELL, 0, 0, TERRAIN_CELL, TERRAIN_CELL);
    }
    const broad = ctx.createPattern(canvas, "repeat")!;
    broad.setTransform(new DOMMatrix().rotate(tile * 31).scale(1.05));
    const detail = ctx.createPattern(canvas, "repeat")!;
    detail.setTransform(new DOMMatrix().translate(tile * 71, tile * -53).rotate(tile * 19 + 21).scale(0.41));
    return { broad, detail };
  });
}

const edgeKey = (a: Vec2, b: Vec2) => (a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? `${a}|${b}` : `${b}|${a}`);

/** Cell borders are straight; where two kinds of land meet, the ground follows a crooked line instead. */
function crookedLine(a: Vec2, b: Vec2): Vec2[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  if (length < 22) return [a, b];
  const roll = Math.sin(a[0] * 12.9898 + a[1] * 78.233 + b[0] * 37.719 + b[1] * 9.151) * 43758.5453;
  const off = (roll - Math.floor(roll) - 0.5) * 0.42;
  const mid: Vec2 = [(a[0] + b[0]) / 2 - dy * off, (a[1] + b[1]) / 2 + dx * off];
  return [...crookedLine(a, mid).slice(0, -1), ...crookedLine(mid, b)];
}

function drawRings(rings: Vec2[][], crooked?: Map<string, Vec2[]>) {
  const path = new Path2D();
  for (const ring of rings) {
    if (!ring.length) continue;
    path.moveTo(...ring[0]);
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length];
      const line = crooked?.get(edgeKey(from, to));
      if (!line) path.lineTo(...to);
      else for (const point of line[0][0] === from[0] && line[0][1] === from[1] ? line : [...line].reverse()) path.lineTo(...point);
    });
    path.closePath();
  }
  return path;
}

/** One painted sheet: the whole world, or one continent of a joined world (so each keeps its sharpness). */
interface Sheet { origin: Vec2; size: Vec2; areas?: ReadonlySet<string> }
const sheetsOf = (world: WorldDef): Sheet[] => world.parts?.map((p) => ({ origin: p.offset, size: p.size, areas: new Set(p.areas) }))
  ?? [{ origin: world.origin ?? [0, 0], size: world.size }];

function paintTerrain(world: WorldDef, sheet: Sheet, borders: TerrainBorders, image: HTMLImageElement) {
  const [width, height] = sheet.size, [ox, oz] = sheet.origin;
  const scale = Math.min(1, 3072 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, -ox * canvas.width / width, -oz * canvas.height / height);
  ctx.lineCap = ctx.lineJoin = "round";
  const patterns = terrainPatterns(ctx, image);
  const look = new Map(world.regions.map((region) => [region.id, region.terrain]));
  const crooked = new Map<string, Vec2[]>();
  for (const [id, neighbours] of borders) for (const [neighbour, segments] of neighbours) {
    if (look.get(id) === look.get(neighbour)) continue;
    for (const [a, b] of segments) if (!crooked.has(edgeKey(a, b))) crooked.set(edgeKey(a, b), crookedLine(a, b));
  }
  const terrain = new Map(world.regions.filter((region) => !sheet.areas || sheet.areas.has(region.area ?? "")).flatMap((region) => {
    const tile = terrainTiles[region.terrain];
    if (tile === undefined) return [];
    return [[region.id, {
      shape: drawRings(regionRings(world, region), crooked),
      tile: region.area === "a_region_22" ? DUSKWOOD : region.area === "a_region_27" ? FARMLAND : tile,
      wash: terrainWash[region.terrain],
    }] as const];
  }));
  for (const { tile, shape, wash } of terrain.values()) {
    ctx.fillStyle = patterns[tile].broad;
    ctx.fill(shape, "evenodd");
    ctx.globalAlpha = 0.43;
    ctx.fillStyle = patterns[tile].detail;
    ctx.fill(shape, "evenodd");
    ctx.globalAlpha = 1;
    if (wash) {
      ctx.fillStyle = wash;
      ctx.fill(shape, "evenodd");
    }
  }
  // Shared dry edges receive the neighbouring texture on both sides, with a gradual fade.
  for (const [id, neighbours] of borders) {
    const region = terrain.get(id);
    if (!region || !neighbours.size) continue;
    ctx.save();
    ctx.clip(region.shape, "evenodd");
    for (const [neighbour, segments] of neighbours) {
      const other = terrain.get(neighbour);
      if (!other || (region.tile === other.tile && region.wash === other.wash)) continue;
      const edge = new Path2D();
      for (const [a, b] of segments) {
        const line = crooked.get(edgeKey(a, b)) ?? [a, b];
        edge.moveTo(...line[0]);
        for (const point of line.slice(1)) edge.lineTo(...point);
      }
      ctx.strokeStyle = other.wash ? other.wash.slice(0, 7) : patterns[other.tile].broad;
      for (const [width, opacity] of [[140, .035], [116, .065], [92, .09], [70, .12], [48, .13], [26, .15]]) {
        ctx.globalAlpha = opacity;
        ctx.lineWidth = width;
        ctx.stroke(edge);
      }
    }
    ctx.restore();
  }
  const mountains = (world.features ?? []).filter((feature) => feature.kind === "mountains" && !feature.width
    && feature.points.some(([x, z]) => x >= ox && z >= oz && x <= ox + width && z <= oz + height));
  if (mountains.length) {
    const relief = document.createElement("canvas");
    relief.width = canvas.width;
    relief.height = canvas.height;
    const rock = relief.getContext("2d")!;
    rock.setTransform(ctx.getTransform());
    const shapes = mountains.map((feature) => {
      const tile = feature.id.startsWith("blasted_") ? BLASTED : feature.id.startsWith("burning_") || feature.id.startsWith("deadwind_") ? BARREN : RIDGE;
      const shape = drawRings([feature.points, ...(feature.holes ?? [])]);
      rock.fillStyle = patterns[tile].detail;
      rock.fill(shape, "evenodd");
      return shape;
    });
    rock.globalCompositeOperation = "destination-out";
    rock.lineJoin = "round";
    for (const [width, opacity] of [[56, .11], [42, .20], [28, .29], [16, .40], [7, .60], [2, .75]]) {
      rock.globalAlpha = opacity;
      rock.lineWidth = width;
      for (const shape of shapes) rock.stroke(shape);
    }
    ctx.drawImage(relief, ox, oz, width, height);
    relief.width = 0;
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function ScenicTerrain({ world, borders }: { world: WorldDef; borders: TerrainBorders }) {
  const source = useLoader(THREE.ImageLoader, ART + "terrain.jpg");
  const sheets = useMemo(() => sheetsOf(world).map((sheet) => ({ ...sheet, texture: paintTerrain(world, sheet, borders, source) })), [world, borders, source]);
  useEffect(() => () => sheets.forEach(({ texture }) => texture.dispose()), [sheets]);
  return <>{sheets.map(({ origin: [x, z], size: [width, height], texture }) => (
    <mesh key={`${x},${z}`} position={[x + width / 2, .28, z + height / 2]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent alphaTest={.005} toneMapped={false} />
    </mesh>
  ))}</>;
}

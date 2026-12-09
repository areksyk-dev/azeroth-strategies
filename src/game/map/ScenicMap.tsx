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

function drawRings(rings: Vec2[][]) {
  const path = new Path2D();
  for (const ring of rings) {
    if (!ring.length) continue;
    path.moveTo(...ring[0]);
    for (const point of ring.slice(1)) path.lineTo(...point);
    path.closePath();
  }
  return path;
}

function paintTerrain(world: WorldDef, borders: TerrainBorders, image: HTMLImageElement) {
  const [width, height] = world.size;
  const scale = Math.min(1, 3072 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.lineCap = ctx.lineJoin = "round";
  const patterns = terrainPatterns(ctx, image);
  const terrain = new Map(world.regions.flatMap((region) => {
    const tile = terrainTiles[region.terrain];
    if (tile === undefined) return [];
    return [[region.id, {
      shape: drawRings(regionRings(world, region)),
      tile: region.area === "a_region_22" ? DUSKWOOD : region.area === "a_region_27" ? FARMLAND : tile,
      volcanic: region.terrain === "volcanic",
    }] as const];
  }));
  for (const { tile, shape, volcanic } of terrain.values()) {
    ctx.fillStyle = patterns[tile].broad;
    ctx.fill(shape, "evenodd");
    ctx.globalAlpha = 0.43;
    ctx.fillStyle = patterns[tile].detail;
    ctx.fill(shape, "evenodd");
    ctx.globalAlpha = 1;
    if (volcanic) {
      ctx.fillStyle = "#281d1b60";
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
      if (!other || region.tile === other.tile) continue;
      const edge = new Path2D();
      for (const [a, b] of segments) { edge.moveTo(...a); edge.lineTo(...b); }
      ctx.strokeStyle = patterns[other.tile].broad;
      for (const [width, opacity] of [[140, .035], [116, .065], [92, .09], [70, .12], [48, .13], [26, .15]]) {
        ctx.globalAlpha = opacity;
        ctx.lineWidth = width;
        ctx.stroke(edge);
      }
    }
    ctx.restore();
  }
  const mountains = (world.features ?? []).filter((feature) => feature.kind === "mountains" && !feature.width);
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
    ctx.drawImage(relief, 0, 0, width, height);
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
  const [width, height] = world.size;
  const texture = useMemo(() => paintTerrain(world, borders, source), [world, borders, source]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[width / 2, .28, height / 2]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent alphaTest={.005} toneMapped={false} />
    </mesh>
  );
}

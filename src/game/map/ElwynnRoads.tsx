import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Id, RoadDef, Vec2, WorldDef } from "../../core/data/types";
import { bbox } from "../../core/geo/geometry";

const ROAD_WIDTH: Record<string, number> = { highway: 3.25, road: 2.35, track: 1.65, pass: 1.8, bridge: 4.2 };
// Carry the border roads through to the first junction on the neighbouring maps.
const APPROACHES = new Set([
  "k27_road_ne_edge", "duskwood_blackwater_approach",
  "redridge_lakeshire_crossroads_lakeshire", "redridge_lakeshire_crossroads_everstill_landing",
]);

export function isElwynnRoad(road: RoadDef, areaByRegion: Map<Id, Id | undefined>) {
  return Object.hasOwn(ROAD_WIDTH, road.kind) && (
    areaByRegion.get(road.a) === "a_region_18" || areaByRegion.get(road.b) === "a_region_18" || APPROACHES.has(road.id)
  );
}

function roadPath(points: Vec2[]) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, z] = points[i];
    const cut = ([px, pz]: Vec2): Vec2 => {
      const step = Math.min(.38, 6 / Math.hypot(px - x, pz - z));
      return [x + step * (px - x), z + step * (pz - z)];
    };
    path.lineTo(...cut(points[i - 1]));
    path.quadraticCurveTo(x, z, ...cut(points[i + 1]));
  }
  path.lineTo(...points[points.length - 1]);
  return path;
}

function dirtPattern(ctx: CanvasRenderingContext2D) {
  const grain = document.createElement("canvas");
  grain.width = grain.height = 64;
  const paint = grain.getContext("2d")!;
  const pixels = paint.createImageData(64, 64);
  let seed = 59;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = (seed >>> 27) - 16;
    pixels.data[i] = 174 + shade;
    pixels.data[i + 1] = 147 + shade;
    pixels.data[i + 2] = 105 + shade;
    pixels.data[i + 3] = 255;
  }
  paint.putImageData(pixels, 0, 0);
  const dirt = ctx.createPattern(grain, "repeat")!;
  dirt.setTransform(new DOMMatrix().rotate(17).scale(.25));
  return dirt;
}

function paintNetwork(world: WorldDef) {
  const areas = new Map(world.regions.map(({ id, area }) => [id, area]));
  const roads = world.roads.filter((road) => isElwynnRoad(road, areas) && road.points.length > 1);
  if (!roads.length) return null;
  const [minX, minZ, maxX, maxZ] = bbox(roads.flatMap(({ points }) => points));
  const left = minX - 12, north = minZ - 12;
  const width = maxX - minX + 24, depth = maxZ - minZ + 24;
  const scale = Math.min(3, 4096 / Math.max(width, depth));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(depth * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(scale, 0, 0, scale, -left * scale, -north * scale);
  ctx.lineCap = ctx.lineJoin = "round";
  const paths = roads.map(({ id, points, kind }) => {
    // The painting contains the capital's city streets. Begin the overland road at its outer gate.
    const gate = id === "k18_road_3" ? points.findIndex(([x, z]) => Math.hypot(x - 2128.4, z - 6992.5) < 1) : -1;
    return { path: roadPath(gate < 0 ? points : points.slice(gate)), width: ROAD_WIDTH[kind], bridge: kind === "bridge" };
  });
  // Draw each pass across the whole network. Dark shoulders sit under every junction.
  for (const [extra, dirt, masonry] of [
    [1.75, "#433b2b58", "#332c2280"],
    [.62, "#857453c0", "#695844"],
    [0, dirtPattern(ctx), "#af9871"],
    [-1.25, "#c2a67848", "#c5ad84"],
  ] as const) {
    for (const { path, width, bridge } of paths) {
      ctx.lineWidth = Math.max(.4, width + extra);
      ctx.strokeStyle = bridge ? masonry : dirt;
      ctx.stroke(path);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, width: canvas.width / scale, depth: canvas.height / scale, x: left + canvas.width / (scale * 2), z: north + canvas.height / (scale * 2) };
}

export function ElwynnRoads({ world, height }: { world: WorldDef; height: number }) {
  const roads = useMemo(() => paintNetwork(world), [world]);
  useEffect(() => () => roads?.texture.dispose(), [roads]);
  if (!roads) return null;
  return (
    <mesh position={[roads.x, height, roads.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1.91}>
      <planeGeometry args={[roads.width, roads.depth]} />
      <meshBasicMaterial map={roads.texture} transparent alphaTest={.005} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

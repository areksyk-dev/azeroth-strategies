import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { Id, Vec2, WorldDef } from "../../core/data/types";
import { regionRings } from "../../core/geo/geometry";
import atlases from "./pencilAtlases.json";

/** An engraved parchment atlas of one region, drawn in campaign coordinates. */
export interface PencilAtlas {
  area: Id;
  /** public/art/atlases/<name>-pencil.svg, shown as the squares tools/atlas/raster.mjs draws from it. */
  name: string;
  /** The SVG's viewBox: x, y, width, height in world units. */
  view: [number, number, number, number];
  /** Raster pixels per world unit (sharpness against texture memory). */
  ppu: number;
}

export const PENCIL_ATLASES = atlases as PencilAtlas[];
export const PENCIL_AREAS = new Set(PENCIL_ATLASES.map(({ area }) => area));

// How far past the region's border the parchment shows, and how soft that edge is (world units).
const MARGIN = 16;
const FEATHER = 9;
const TILES = `${import.meta.env.BASE_URL}art/atlases/tiles/`;

/** A picture decoded off the game's thread, ready for the graphics card. */
async function picture(file: string) {
  const response = await fetch(`${TILES}${file}`);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  const texture = new THREE.Texture(await createImageBitmap(await response.blob(), { imageOrientation: "flipY" }));
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** White inside the region (plus a soft margin), black elsewhere. */
function areaMask(world: WorldDef, { area, view: [vx, vy, vw, vh] }: PencilAtlas) {
  const scale = 1024 / vw;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(vh * scale);
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const path = new Path2D();
  const local = ([x, z]: Vec2) => [(x - vx) * scale, (z - vy) * scale] as const;
  for (const region of world.regions.filter((r) => r.area === area)) {
    for (const ring of regionRings(world, region)) {
      if (!ring.length) continue;
      path.moveTo(...local(ring[0]));
      for (const point of ring.slice(1)) path.lineTo(...local(point));
      path.closePath();
    }
  }
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.lineJoin = "round";
  ctx.lineWidth = MARGIN * 2 * scale;
  ctx.filter = `blur(${FEATHER * scale}px)`;
  ctx.fill(path);
  ctx.stroke(path);
  return canvas;
}

interface Tile { key: string; texture: THREE.Texture; mask: THREE.Texture; x: number; z: number; w: number; h: number }

function AtlasPlane({ world, atlas, height }: { world: WorldDef; atlas: PencilAtlas; height: number }) {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const mask = useMemo(() => areaMask(world, atlas), [world, atlas]);
  useEffect(() => {
    let cancelled = false;
    const made: Tile[] = [];
    const tile = async (file: string, col: number, row: number, cols: number, rows: number) => {
      const texture = await picture(file);
      const [vx, vy, vw, vh] = atlas.view;
      const w = vw / cols, h = vh / rows;
      const alpha = new THREE.CanvasTexture(mask);
      alpha.repeat.set(1 / cols, 1 / rows);
      alpha.offset.set(col / cols, 1 - (row + 1) / rows);
      const next = { key: file, texture, mask: alpha, x: vx + (col + .5) * w, z: vy + (row + .5) * h, w, h };
      if (cancelled) return release(next);
      made.push(next);
      setTiles([...made]);
    };
    (async () => {
      // A small picture of the whole atlas first, then the sharp squares, which replace it once all are here.
      await tile(`${atlas.name}-preview.webp`, 0, 0, 1, 1);
      const { cols, rows } = ((await (await fetch(`${TILES}tiles.json`)).json()) as Record<string, { cols: number; rows: number }>)[atlas.name];
      const jobs = [];
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) jobs.push(tile(`${atlas.name}-${col}-${row}.webp`, col, row, cols, rows));
      await Promise.all(jobs);
      if (cancelled) return;
      release(made.shift()!);
      setTiles([...made]);
    })().catch((error) => console.warn("Atlas could not be shown", atlas.name, error));
    return () => {
      cancelled = true;
      for (const entry of made) release(entry);
      setTiles([]);
    };
  }, [atlas, mask]);
  return <>{tiles.map((tile) => (
    <mesh key={tile.key} position={[tile.x, height, tile.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1.5}>
      <planeGeometry args={[tile.w, tile.h]} />
      <meshBasicMaterial map={tile.texture} alphaMap={tile.mask} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  ))}</>;
}

function release({ texture, mask }: Tile) {
  (texture.image as ImageBitmap).close();
  texture.dispose();
  mask.dispose();
}

/** The engraved atlases, laid over the terrain in their own regions. */
export function PencilAtlases({ world, height }: { world: WorldDef; height: number }) {
  return <>{PENCIL_ATLASES.filter(({ area }) => world.areas.some((a) => a.id === area)).map((atlas) =>
    <AtlasPlane key={atlas.area} world={world} atlas={atlas} height={height} />)}</>;
}

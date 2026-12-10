import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { Id, Vec2, WorldDef } from "../../core/data/types";
import { regionRings } from "../../core/geo/geometry";

/** An engraved parchment atlas of one region, drawn in campaign coordinates. */
export interface PencilAtlas {
  area: Id;
  file: string;
  /** The SVG's viewBox: x, y, width, height in world units. */
  view: [number, number, number, number];
}

export const PENCIL_ATLASES: PencilAtlas[] = [
  { area: "a_region_18", file: "art/atlases/elwynn-pencil.svg", view: [1696, 6550, 1506, 981] },
];
export const PENCIL_AREAS = new Set(PENCIL_ATLASES.map(({ area }) => area));

// The atlas is rasterised in tiles so the engraving stays sharp when the camera comes close.
const COLS = 3;
const ROWS = 2;
const TILE_PX = 2048;
// How far past the region's border the parchment shows, and how soft that edge is (world units).
const MARGIN = 16;
const FEATHER = 9;

async function svgTile(text: string, [vx, vy, vw, vh]: PencilAtlas["view"], col: number, row: number) {
  const w = vw / COLS, h = vh / ROWS;
  const height = Math.round(TILE_PX * h / w);
  const tile = text.replace(/<svg([^>]*?)\swidth="[^"]*"\s+height="[^"]*"\s+viewBox="[^"]*"/,
    `<svg$1 width="${TILE_PX}" height="${height}" viewBox="${vx + col * w} ${vy + row * h} ${w} ${h}"`);
  const url = URL.createObjectURL(new Blob([tile], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = TILE_PX;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(image, 0, 0, TILE_PX, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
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
    (async () => {
      const text = await (await fetch(`${import.meta.env.BASE_URL}${atlas.file}`)).text();
      const [vx, vy, vw, vh] = atlas.view;
      const w = vw / COLS, h = vh / ROWS;
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        if (cancelled) return;
        const texture = new THREE.CanvasTexture(await svgTile(text, atlas.view, col, row));
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        const alpha = new THREE.CanvasTexture(mask);
        alpha.repeat.set(1 / COLS, 1 / ROWS);
        alpha.offset.set(col / COLS, 1 - (row + 1) / ROWS);
        made.push({ key: `${col}-${row}`, texture, mask: alpha, x: vx + (col + .5) * w, z: vy + (row + .5) * h, w, h });
        if (!cancelled) setTiles([...made]);
      }
    })().catch((error) => console.warn("Atlas could not be drawn", atlas.file, error));
    return () => {
      cancelled = true;
      for (const tile of made) { tile.texture.dispose(); tile.mask.dispose(); }
    };
  }, [atlas, mask]);
  return <>{tiles.map((tile) => (
    <mesh key={tile.key} position={[tile.x, height, tile.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1.5}>
      <planeGeometry args={[tile.w, tile.h]} />
      <meshBasicMaterial map={tile.texture} alphaMap={tile.mask} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  ))}</>;
}

/** The engraved atlases, laid over the terrain in their own regions. */
export function PencilAtlases({ world, height }: { world: WorldDef; height: number }) {
  return <>{PENCIL_ATLASES.filter(({ area }) => world.areas.some((a) => a.id === area)).map((atlas) =>
    <AtlasPlane key={atlas.area} world={world} atlas={atlas} height={height} />)}</>;
}

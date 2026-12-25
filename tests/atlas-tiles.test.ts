import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import atlases from "../src/game/map/pencilAtlases.json";

const file = (path: string) => new URL(`../public/art/atlases/${path}`, import.meta.url);
const manifest = JSON.parse(readFileSync(file("tiles/tiles.json"), "utf8")) as Record<string, { cols: number; rows: number; svg: string }>;

describe("engraved atlas squares", () => {
  for (const { name } of atlases) it(`${name}: drawn from the current SVG (else run tools/atlas/raster.mjs)`, () => {
    const svg = readFileSync(file(`${name}-pencil.svg`), "utf8").replace(/\r\n/g, "\n");
    const { cols, rows, svg: drawn } = manifest[name];
    expect(drawn).toBe(createHash("sha256").update(svg).digest("hex"));
    expect(existsSync(file(`tiles/${name}-preview.webp`))).toBe(true);
    for (let col = 0; col < cols; col++) for (let row = 0; row < rows; row++) expect(existsSync(file(`tiles/${name}-${col}-${row}.webp`))).toBe(true);
  });
});

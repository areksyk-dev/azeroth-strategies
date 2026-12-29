/**
 * Draws the engraved atlases (public/art/atlases/*-pencil.svg) into WebP squares for the world map.
 * The browser needed many seconds to draw these SVG files itself on every start.
 * Run after any change to an atlas SVG or to pencilAtlases.json:
 *   NODE_PATH=$(npm root -g) node tools/atlas/raster.mjs     (needs Playwright with Chromium)
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const ATLASES = JSON.parse(readFileSync(`${ROOT}src/game/map/pencilAtlases.json`, "utf8"));
const OUT = `${ROOT}public/art/atlases/tiles`;
const MAX_TILE_PX = 2048;
/** The small picture of a whole atlas, shown until its squares arrive. */
const PREVIEW_PX = 1024;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
const manifest = {};
for (const { name, view: [vx, vy, vw, vh], ppu } of ATLASES) {
  const source = readFileSync(`${ROOT}public/art/atlases/${name}-pencil.svg`, "utf8");
  // Place names are not baked in: the game draws them over the map, white or grey.
  const svg = source.replace(/<text\b[^>]*?class="(?:primary|secondary)"[^>]*>[\s\S]*?<\/text>/g, "");
  const cols = Math.ceil(vw * ppu / MAX_TILE_PX), rows = Math.ceil(vh * ppu / MAX_TILE_PX);
  const draw = async (file, box, width, height, quality) => {
    const url = await page.evaluate(async ({ svg, box, width, height, quality }) => {
      const sized = svg.replace(/<svg([^>]*?)\swidth="[^"]*"\s+height="[^"]*"\s+viewBox="[^"]*"/,
        `<svg$1 width="${width}" height="${height}" viewBox="${box.join(" ")}"`);
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d").drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(image.src);
      return canvas.toDataURL("image/webp", quality);
    }, { svg, box, width, height, quality });
    writeFileSync(`${OUT}/${file}`, Buffer.from(url.split(",")[1], "base64"));
  };
  const w = vw / cols, h = vh / rows;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    await draw(`${name}-${col}-${row}.webp`, [vx + col * w, vy + row * h, w, h], Math.round(vw * ppu / cols), Math.round(vh * ppu / rows), 0.86);
  }
  await draw(`${name}-preview.webp`, [vx, vy, vw, vh], PREVIEW_PX, Math.round(PREVIEW_PX * vh / vw), 0.8);
  manifest[name] = { cols, rows, svg: createHash("sha256").update(source.replace(/\r\n/g, "\n")).digest("hex") };
  console.log(name, `${cols}x${rows}`);
}
await browser.close();
writeFileSync(`${OUT}/tiles.json`, `${JSON.stringify(manifest, null, 2)}\n`);

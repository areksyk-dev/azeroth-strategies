/**
 * Imports a map picture into a world file from the command line (same code as
 * the editor's "Import z obrazka").
 *   npx tsx scripts/import-map-image.ts <image.png|jpg> <legend.csv> <out.json> [areaName] [continentName]
 */
import { readFileSync, writeFileSync } from "node:fs";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { importImage } from "../src/editor/importImage";

const [img, csv, out, areaName = "Region 1", continentName = "Kontynent 1"] = process.argv.slice(2);
if (!img || !out) {
  console.error("użycie: import-map-image <obraz> <legenda.csv> <wynik.json> [nazwa regionu] [nazwa kontynentu]");
  process.exit(1);
}
const buf = readFileSync(img);
const raster = /\.jpe?g$/i.test(img) ? jpeg.decode(buf, { useTArray: true, formatAsRGBA: true }) : PNG.sync.read(buf);
const { world, report } = importImage(raster, { csv: csv ? readFileSync(csv, "utf8") : undefined, areaName, continentName, worldName: continentName });
writeFileSync(out, JSON.stringify(world, null, 1));
console.log(JSON.stringify(report));

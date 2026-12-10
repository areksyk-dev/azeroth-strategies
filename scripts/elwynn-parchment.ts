/** npx tsx scripts/elwynn-parchment.ts [output directory] [world JSON] */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FeatureDef, Vec2, WorldDef } from "../src/core/data/types";
import { bbox, distToSegment, edgeOwners, pointInRing } from "../src/core/geo/geometry";

const sourceWorld = process.argv[3] ?? new URL("../public/data/worlds/continent-1.json", import.meta.url);
const world = JSON.parse(readFileSync(sourceWorld, "utf8")) as WorldDef;
const regions = world.regions.filter((region) => region.area === "a_region_18");
if (!regions.length) throw new Error("The supplied world has no Elwynn Forest subregions.");
const ids = new Set(regions.map((region) => region.id));
const parts = regions.map((region) => region.parts.map((part) => part.map((vertex) => world.vertices[vertex])));
const output = process.argv[2] ?? "/tmp/elwynn-parchment";
const [minX, minY, maxX, maxY] = bbox(parts.flat(2));
const bounds = { x: Math.floor(minX - 123), y: Math.floor(minY - 112), w: Math.ceil(maxX - minX + 246), h: Math.ceil(maxY - minY + 211) };
const boundsAttr = `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`;
const roads = world.roads.filter((road) => (ids.has(road.a) || ids.has(road.b)) && ["highway", "road", "bridge", "track"].includes(road.kind));
const places = world.settlements.filter((place) => ids.has(place.region) && place.kind !== "crossroads");
const features = (world.features ?? []).filter((feature) => feature.id.startsWith("k18_"));
const mountains = features.filter((feature) => feature.kind === "mountains");
const lakes = features.filter((feature) => feature.kind === "lake");
const rivers = features.filter((feature) => feature.kind === "river");
const number = (value: number) => value.toFixed(1);
const esc = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const line = (points: Vec2[], close = false) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}${close ? "Z" : ""}`;
const outlines = (rings: Vec2[][]) => rings.map((part) => line(part, true)).join("");
const featurePath = (feature: FeatureDef) => outlines([feature.points, ...(feature.holes ?? [])]);
const path = (d: string, attrs = "") => `<path d="${d}" ${attrs}/>`;
const ink = "#533620";
const bank = "#624d32";
const view = (name: string, contents: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.w}" height="${bounds.h}" viewBox="${boundsAttr}" role="img" aria-label="${esc(name)}">${contents}</svg>`;

function random(x: number, y: number, seed = 0) {
  let bits = Math.imul(x, 0x1b873593) ^ Math.imul(y, 0x5bd1e995) ^ Math.imul(seed, 0xcc9e2d51);
  bits = Math.imul(bits ^ (bits >>> 16), 0x85ebca6b);
  return ((bits ^ (bits >>> 13)) >>> 0) / 4294967296;
}

const symbols = `
<g id="fir"><path d="M-7 0-3-4-5-4-2-9-3-9 0-16 4-9 2-9 6-4 3-4 8 0 2 0 1 4-1 4-2 0Z" fill="#758052" stroke="#424c30" stroke-width=".8"/><path d="M0-14 1-3 5-1M-4-1-1-4" fill="none" stroke="#4d5432" stroke-width=".7"/></g>
<g id="oak"><path d="M-1 3V-2M-3 3H3" fill="none" stroke="#574526" stroke-width="1"/><path d="M-6-3Q-9-7-5-10Q-6-14-2-15Q0-18 4-14Q7-14 7-10Q11-7 7-3Q4 0 0-2Q-4 0-6-3Z" fill="#899060" stroke="#4d5634" stroke-width=".9"/><path d="M1-12-1-6-4-5M-1-6 4-6M3-11 5-10M4-4 7-5" fill="none" stroke="#5d633b" stroke-width=".7"/></g>
<g id="peak"><path d="M-24 0-14-8-6-18 0-23 8-12 12-9 20-2 25 0 14 2 4-1-3 2-9 0Z" fill="#b89462" stroke="#62442a" stroke-width="1"/><path d="M-24 0-14-8-6-18 0-23-1-14-7-7-9 0Z" fill="#ead39d"/><path d="M0-23 3-15 2-11 9-5 14 2 4-1-3 2-9 0-7-7-1-14Z" fill="#886345" opacity=".8"/><path d="M0-22-1-14-7-7M3-15 8-10 11-7M2-11 9-5 14 2M0-10-4-3M5-7 11 0M-14-4-10-9M-2-5 0-2M11-4 16-1M-20 1-15 2M18 1 23 2" fill="none" stroke="#65472e" stroke-width=".75" stroke-linecap="round"/></g>
<g id="hill"><path d="M-16 2-10-2-5-9 0-12 8-8 12-2 17 1M-10 1-5-2-1-7M-2 0 2-3 3-7M5 0 7-3 7-5M12 0 13-1" fill="none" stroke="#745438" stroke-width="1" stroke-linecap="round"/></g>
<g id="field"><path d="M-14-6 4-11 15-3 12 6-6 10-15 3Z" fill="#b7914e" stroke="#705033" stroke-width="1"/><path d="M-11 2 4-6M-8 4 7-4M-4 6 10-2M0 7 11 0" fill="none" stroke="#735234" stroke-width="1"/></g>
<g id="house"><path d="M-8-4 0-12 9-5 8 1 3 4-7 2Z" fill="#b58753" stroke="#573a24" stroke-width="1"/><path d="M-10-3 0-12 10-5 5-3-1-8-6-2Z" fill="#845239" stroke="#573a24" stroke-width="1"/><path d="M3 3V-1M-5-1v2" stroke="#573a24" fill="none"/></g>
<g id="tower"><path d="M-5-14-7-22-3-22-2-19 1-19 2-22 6-22 5-14 4 0 0 3-5 1Z" fill="#b78f60" stroke="#543723" stroke-width="1"/><path d="M-5-14 5-14M-4-8h8M-5-1h9M-1-12v3M0 1v-5" stroke="#65432c" fill="none"/></g>
<g id="spire"><path d="M-10 3V-7l6-5 4-13 4 13 8 5-1 9L0 6Z" fill="#bc9565" stroke="#593823" stroke-width="1"/><path d="M0-25v5m-2-3h4M-12-6l8-6L0-17l5 5 9 6-4 3-6-3-4-7-5 7-4 2" fill="#825641" stroke="#573a24" stroke-width="1"/><path d="M-2 5V-2Q0-6 2-2v7M-8-1v3m14-3v3" fill="none" stroke="#573a24"/></g>
<g id="mine"><path d="M-15 2l7-9 6-5 7 2L15 1 5 5-6 6Z" fill="#b0936f" stroke="#573e2b" stroke-width="1"/><path d="M-5 5v-6l4-4 5 2L7 3Z" fill="#60422a" stroke="#835d3c" stroke-width="1"/><path d="M-11 1l4-4m13-3 4 6" fill="none" stroke="#75553a"/></g>
<g id="camp"><path d="M-10 3 0-11 12 2 7 5-2 6Z" fill="#bd925c" stroke="#654329" stroke-width="1"/><path d="M0-11-3 5m3-15 5 13m-4-8-1 9" fill="none" stroke="#68442b"/></g>
<g id="pier"><path d="M-12 0-7-4 10-4 12 0 1 0 1 5-3 6-3 0Z" fill="#b48b58" stroke="#61432a"/><path d="M-9 3h4m9-7v4m4-4v4M2 4h6m-15 0h-6" fill="none" stroke="#61432a"/></g>
<g id="citadel"><path d="M-29 1-32-9-28-14-27-22-21-26-13-24-9-25-3-35 2-43 7-30 12-26 20-25 24-19 28-17 32-9 29 1 13 9-11 11Z" fill="#b88d5b" stroke="#5d3d27" stroke-width="1.1"/><use href="#spire" transform="translate(-2 -15) scale(1.05)"/><use href="#tower" transform="translate(-23 -3) scale(.9)"/><use href="#tower" transform="translate(21 -5) scale(.95)"/><use href="#house" transform="translate(-10 -2)"/><use href="#house" transform="translate(9 -1)"/><path d="M-29 0-13 7 13 7 30-1M-13 7v4M13 7v2M-4 8V2Q0-1 4 2v6" stroke="#634127" fill="none"/></g>`;
const use = (symbol: string, x: number, y: number, scale = 1, opacity = 1) =>
  `<use href="#${symbol}" transform="translate(${number(x)} ${number(y)}) scale(${number(scale)})" opacity="${number(opacity)}"/>`;

type Segments = { points: Vec2[]; width: number };
const mapAvoidance: Segments[] = [
  ...roads.map((road) => ({ points: road.points, width: road.kind === "highway" ? 9 : 6 })),
  ...rivers.map((river) => ({ points: river.points, width: (river.width ?? 0) / 2 + 5 })),
];

function clearGround(point: Vec2) {
  if (places.some((place) => Math.hypot(point[0] - place.pos[0], point[1] - place.pos[1]) < (place.kind === "capital" ? 45 : 17))) return false;
  if (lakes.some((lake) => pointInRing(point, lake.points) && !lake.holes?.some((hole) => pointInRing(point, hole)))) return false;
  return !mapAvoidance.some(({ points, width }) => points.some((end, i) => i > 0 && distToSegment(point, points[i - 1], end) < width));
}

/** Each region samples the same world-coordinate grid. Adjacent clips share the very same strokes. */
function treesForRegion(rings: Vec2[][]) {
  const [x0, y0, x1, y1] = bbox(rings.flat());
  const grid = 16;
  const marks: { y: number; svg: string }[] = [];
  for (let row = Math.floor((y0 - 20) / grid); row <= Math.ceil((y1 + 20) / grid); row++) {
    for (let col = Math.floor((x0 - 12) / grid); col <= Math.ceil((x1 + 12) / grid); col++) {
      const x = col * grid + (random(col, row, 1) - .5) * 15;
      const y = row * grid + (random(col, row, 2) - .5) * 15;
      const point: Vec2 = [x, y];
      const density = .37 + .21 * Math.sin(x / 77 + Math.cos(y / 53)) + .15 * Math.cos(y / 39 + Math.sin(x / 44));
      if (random(col, row, 3) > density || mountains.some((feature) => pointInRing(point, feature.points)) || !clearGround(point)) continue;
      marks.push({ y, svg: use(random(col, row, 4) < .42 ? "fir" : "oak", x, y, .52 + random(col, row, 5) * .59, .54 + random(col, row, 6) * .38) });
    }
  }
  return marks.sort((a, b) => a.y - b.y).map((mark) => mark.svg).join("");
}

function mountainStrokes() {
  const shades: string[] = [];
  const stamps: { x: number; y: number; svg: string }[] = [];
  for (const feature of mountains) {
    shades.push(path(featurePath(feature), 'fill="#9b7147" opacity=".27"'));
    const [x0, y0, x1, y1] = bbox(feature.points);
    for (let row = Math.floor(y0 / 19); row <= Math.ceil(y1 / 19); row++) {
      for (let col = Math.floor(x0 / 35); col <= Math.ceil(x1 / 35); col++) {
        const x = col * 35 + (random(col, row, 7) - .5) * 27;
        const y = row * 19 + (random(col, row, 8) - .5) * 18;
        if (!pointInRing([x, y], feature.points) || !clearGround([x, y])) continue;
        const scale = .56 + random(col, row, 9) * .82;
        stamps.push({ x, y, svg: use("peak", x, y, scale, .88 + random(col, row, 10) * .12) });
      }
    }
  }
  for (const feature of features.filter((f) => f.kind === "ridge")) {
    feature.points.slice(1).forEach(([endX, endY], i) => {
      const x = (endX + feature.points[i][0]) / 2;
      const y = (endY + feature.points[i][1]) / 2;
      stamps.push({ x, y, svg: use("hill", x, y, .75, .7) });
    });
  }
  return { shades: shades.join(""), stamps: stamps.sort((a, b) => a.y - b.y) };
}

const relief = mountainStrokes();
const tiles = regions.map((region, i) => {
  const rings = parts[i];
  const outline = outlines(rings);
  const bound = bbox(rings.flat());
  const [left, top, right, bottom] = bound;
  const localRelief = relief.stamps.filter(({ x, y }) =>
    x >= left - 36 && x <= right + 36 && y >= top - 8 && y <= bottom + 36).map((mark) => mark.svg).join("");
  return {
    id: region.id,
    clip: `<clipPath id="clip-${region.id}">${path(outline)}</clipPath>`,
    art: `<g id="tile-${region.id}" clip-path="url(#clip-${region.id})">${relief.shades}${treesForRegion(rings)}${localRelief}</g>`,
    bound,
  };
});

const cellEdges = [...edgeOwners({ regions })].map(([key, owners]) => {
  const [from, to] = key.split("|").map((id) => world.vertices[id]);
  return { d: line([from, to]), exterior: owners.length === 1 };
});
const coast = cellEdges.filter((edge) => edge.exterior).map((edge) => edge.d).join("");
const internal = cellEdges.filter((edge) => !edge.exterior).map((edge) => edge.d).join("");
const land = outlines(parts.flat());
const frame = line([[bounds.x, bounds.y], [bounds.x + bounds.w, bounds.y], [bounds.x + bounds.w, bounds.y + bounds.h], [bounds.x, bounds.y + bounds.h]], true);
const outsideRelief = `<g clip-path="url(#outside-elwynn)">${relief.shades}${relief.stamps.map((mark) => mark.svg).join("")}</g>`;

const water = rivers.map((river) => {
  const d = line(river.points);
  const width = river.width ?? 1;
  return path(d, `fill="none" stroke="${bank}" stroke-width="${width + 1.8}"`) +
    path(d, `fill="none" stroke="#8da19a" stroke-width="${width}"`) +
    path(d, `fill="none" stroke="#bdc3a9" stroke-width="${Math.max(.7, width * .15)}" opacity=".65"`);
}).join("") + lakes.map((lake) =>
  path(featurePath(lake), `fill="#8da19a" fill-rule="evenodd" stroke="${bank}" stroke-width="1.5"`) +
  path(featurePath(lake), 'fill="url(#waves)" fill-rule="evenodd" opacity=".45"')).join("");

const roadsArt = roads.map((road) => {
  const d = line(road.points);
  const width = road.kind === "highway" ? 5.2 : road.kind === "track" ? 1.9 : 3.4;
  return path(d, `data-road="${esc(road.id)}" fill="none" stroke="#755139" stroke-width="${number(width + 1.45)}" opacity=".83"`) +
    path(d, `fill="none" stroke="${road.kind === "bridge" ? "#d9b17a" : "#dfc698"}" stroke-width="${width}"`);
}).join("");

const placeSymbols: Record<string, string> = {
  capital: "citadel", village: "house", watchtower: "tower", temple: "spire", camp: "camp",
  quarry: "mine", mine: "mine", farm: "field", port: "pier", ruins: "tower", lumber: "house", major_site: "spire",
};

const placeArt = places.map((place) => {
  const [x, y] = place.pos;
  return `<g data-place="${esc(place.id)}"><title>${esc(place.name)}</title>${use(placeSymbols[place.kind] ?? "house", x, y, place.kind === "capital" ? 1.3 : .94)}<circle cx="${x}" cy="${y}" r="1.5" fill="#382619"/></g>`;
}).join("");

const primary = new Set(["s_stormwind", "s_goldshire", "s_northshire", "s_stone_cairn_lake", "s_eastvale_logging_camp", "s_westbrook_garrison"]);
const labelArt = [...places].sort((a, b) => Number(primary.has(b.id)) - Number(primary.has(a.id))).map((place, i, sorted) => {
  const [x, y] = place.pos;
  const big = primary.has(place.id);
  const size = big ? 15 : 10.5;
  const above = sorted.slice(0, i).every((other) => Math.abs(x - other.pos[0]) > (place.name.length + other.name.length) * 2.4 || Math.abs(y - other.pos[1]) >= 20);
  const dy = above ? (place.kind === "capital" ? -59 : -23) : 14;
  return `<text class="${big ? "primary" : "secondary"}" x="${x}" y="${number(y + dy)}" font-size="${size}">${esc(place.name)}</text>`;
}).join("");

const defs = `<defs>${symbols}${tiles.map((tile) => tile.clip).join("")}
  <clipPath id="outside-elwynn">${path(frame + land, 'clip-rule="evenodd"')}</clipPath>
  <radialGradient id="paper"><stop stop-color="#f0ddae"/><stop offset=".74" stop-color="#dfbf83"/><stop offset="1" stop-color="#a87541"/></radialGradient>
  <radialGradient id="land"><stop stop-color="#aeb180"/><stop offset="1" stop-color="#d8c08a"/></radialGradient>
  <pattern id="waves" width="31" height="22" patternUnits="userSpaceOnUse"><path d="M2 7q4-3 8 0m4 8q5-4 10 0m1-12q3-2 6 0" fill="none" stroke="#e1d3a7" stroke-width=".8" opacity=".55"/></pattern>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" seed="15" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
</defs>`;
const rect = `x="${bounds.x}" y="${bounds.y}" width="${bounds.w}" height="${bounds.h}"`;
const map = view("Elwynn Forest", `${defs}
<style>.names{font-family:Georgia,serif;text-anchor:middle;fill:#3f2a19;stroke:#ead0a0;stroke-width:3px;paint-order:stroke;stroke-linejoin:round}.primary{font-weight:bold;stroke-width:4px}</style>
<rect ${rect} fill="url(#paper)"/>${path(land, 'fill="url(#land)"')}
<g fill="none" stroke-linejoin="round" stroke-linecap="round">
${path(coast, 'stroke="#8b6a44" stroke-width="1.5" opacity=".6"')}
${outsideRelief}${tiles.map((tile) => tile.art).join("")}${water}${roadsArt}</g>
${(world.sketches ?? []).filter((sketch) => sketch.id.startsWith("k18_") && ["field", "vineyard"].includes(sketch.kind)).map((sketch) =>
  use("field", sketch.pos[0], sketch.pos[1], .75, .58)).join("")}
<g id="borders" style="display:none">${path(internal, 'fill="none" stroke="#634430" stroke-width="1.3" stroke-dasharray="3 3" opacity=".65"')}</g>
${placeArt}
<rect ${rect} filter="url(#grain)" opacity=".18" style="mix-blend-mode:multiply;pointer-events:none"/>
<g class="names">${labelArt}</g>
<g pointer-events="none" fill="none" stroke="#68472c"><rect x="${bounds.x + 14}" y="${bounds.y + 14}" width="${bounds.w - 28}" height="${bounds.h - 28}" stroke-width="1.2"/><rect x="${bounds.x + 20}" y="${bounds.y + 20}" width="${bounds.w - 40}" height="${bounds.h - 40}" stroke-width=".6"/></g>
<g fill="${ink}" transform="translate(${bounds.x + 54} ${bounds.y + 64})">
<text font-family="Georgia,serif" font-size="31" letter-spacing="3.1">ELWYNN FOREST</text>
<path d="M0 12h259m-232 4h205" stroke="${ink}" stroke-width=".85"/>
</g>`);

mkdirSync(join(output, "regions"), { recursive: true });
for (const tile of tiles) {
  const [left, top, right, bottom] = tile.bound;
  writeFileSync(join(output, "regions", `${tile.id}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${right - left} ${bottom - top}"><defs>${symbols}${tile.clip}</defs>${tile.art}</svg>`);
}
writeFileSync(join(output, "regions", "manifest.json"), JSON.stringify(tiles.map(({ id, bound }) => ({ id, bounds: bound })), null, 2));
writeFileSync(join(output, "elwynn-pergamin.svg"), map);
writeFileSync(join(output, "elwynn-pergamin.html"), `<!doctype html>
<html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Elwynn Forest · Pergamin</title>
<style>body{margin:0;background:#302317;color:#f0d7a4;font:16px Georgia,serif}header{display:flex;flex-wrap:wrap;gap:12px 24px;padding:12px 18px;background:#412e20}svg{display:block;width:100%;height:auto}button{font:inherit}</style>
<header><strong>Elwynn Forest</strong><label><input id="show-borders" type="checkbox"> Granice podregionów</label><label><input id="show-labels" type="checkbox" checked> Nazwy osad</label></header>
${map}
<script>
document.getElementById("show-borders").onchange = e => { document.getElementById("borders").style.display = e.target.checked ? "" : "none"; };
document.getElementById("show-labels").onchange = e => { document.querySelector(".names").style.display = e.target.checked ? "" : "none"; };
</script></html>`);
console.log(`${tiles.length} region tiles, ${roads.length} roads, ${places.length} settlements · ${output}`);

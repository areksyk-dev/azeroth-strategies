/**
 * Reads the zone sheets in scripts/zones/*.txt: one block per region ("area"), written by hand.
 *
 *   # area id | Name | default terrain | climate and look (Polish, shown in the game)
 *   Place|kind|x,y|terrain|what it looks like      x,y in percent of the region's box, or @X,Y in map units
 *   @new_area_id Name|terrain|climate              the places below form a region of their own
 *   > A > B > C    main road      ~ A > B    lesser road      s A > B    sea lane
 *   ^ x,y x,y …    mountain ridge     = Name|x,y …   river      o Name|x,y|radius   lake
 *   !Name|kind|power|Place|text   hostile rare monster     ?…  a peaceful one
 *   * theme|Name|Place|text       dungeon (stages come from scripts/zones/dungeon-themes.json)
 */
import { readFileSync } from "node:fs";
import type { Vec2 } from "../../src/core/data/types";
import type { Kind } from "./splitArea";

const KINDS: Record<string, Kind> = { C: "capital", M: "major_site", v: "village", f: "farm", l: "lumber", q: "quarry", m: "mine", t: "temple", w: "watchtower", r: "ruins", p: "port", c: "camp", x: "crossroads" as Kind };

export interface PlaceText { name: string; kind: Kind; at: Vec2; absolute: boolean; terrain: string; note: string; area?: string }
export interface MonsterText { name: string; kind: string; strength: number; place: string; text: string; hostile: boolean }
export interface DungeonText { theme: string; name: string; place: string; text: string }
export interface RoadText { kind: "highway" | "road" | "sea"; stops: string[] }
export interface ZoneText {
  id: string; name: string; terrain: string; climate: string;
  places: PlaceText[]; roads: RoadText[]; ridges: Vec2[][]; rivers: { name: string; points: Vec2[] }[];
  lakes: { name: string; at: Vec2; r: number }[]; monsters: MonsterText[]; dungeons: DungeonText[];
  /** Regions carved out of this one. */
  extra: { id: string; name: string; terrain: string; climate: string }[];
}

const vec = (s: string): Vec2 => {
  const p = s.replace("@", "").split(",").map(Number);
  if (p.length !== 2 || p.some(Number.isNaN)) throw new Error(`bad point "${s}"`);
  return p as Vec2;
};
const list = (s: string) => s.trim().split(/\s+/).map(vec);
const fields = (s: string, n: number) => {
  const f = s.split("|").map((x) => x.trim());
  if (f.length !== n) throw new Error(`want ${n} fields: "${s}"`);
  return f;
};
const road = (line: string): RoadText => ({
  kind: line[0] === ">" ? "highway" : line[0] === "~" ? "road" : "sea",
  stops: line.slice(1).split(" > ").map((s) => s.trim()),
});

export function readRoads(file: string): RoadText[] {
  return readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map(road);
}

export function readZones(file: string): ZoneText[] {
  const zones: ZoneText[] = [];
  let area: string | undefined, terrain = "";
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      const [id, name, t, climate] = fields(line.slice(2), 4);
      zones.push({ id, name, terrain: t, climate, places: [], roads: [], ridges: [], rivers: [], lakes: [], monsters: [], dungeons: [], extra: [] });
      area = undefined;
      terrain = t;
      continue;
    }
    const z = zones[zones.length - 1];
    const rest = line.slice(1).trim();
    if (line[0] === "@") {
      const [head, t, climate] = fields(rest, 3), cut = head.indexOf(" ");
      area = head.slice(0, cut);
      terrain = t;
      z.extra.push({ id: area, name: head.slice(cut + 1), terrain: t, climate });
    } else if (line[0] === ">" || line[0] === "~" || line.startsWith("s ")) z.roads.push(road(line));
    else if (line[0] === "^") z.ridges.push(list(rest));
    else if (line[0] === "=") {
      const [name, pts] = fields(rest, 2);
      z.rivers.push({ name, points: list(pts) });
    } else if (line.startsWith("o ")) {
      const [name, at, r] = fields(rest, 3);
      z.lakes.push({ name, at: vec(at), r: +r });
    } else if (line[0] === "!" || line[0] === "?") {
      const [name, kind, strength, place, text] = fields(rest, 5);
      z.monsters.push({ name, kind, strength: +strength, place, text, hostile: line[0] === "!" });
    } else if (line[0] === "*") {
      const [theme, name, place, text] = fields(rest, 4);
      z.dungeons.push({ theme, name, place, text });
    } else {
      const [name, k, at, t, note] = fields(line, 5);
      if (!KINDS[k]) throw new Error(`${name}: unknown kind ${k}`);
      z.places.push({ name, kind: KINDS[k], at: vec(at), absolute: at.startsWith("@"), terrain: t || terrain, note, area });
    }
  }
  return zones;
}

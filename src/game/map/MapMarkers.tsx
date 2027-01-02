import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GameData, Id, SettlementDef, Vec2 } from "../../core/data/types";
import { HABITABILITY, habitabilityOf, settleable } from "../../core/data/settle";
import { area, regionLabelPoint, regionRings } from "../../core/geo/geometry";
import { formatPower } from "../../core/battle/profiles";
import { depositsOf } from "../../core/geo/cities";
import type { Engine } from "../../core/sim/engine";
import type { GameState } from "../../core/sim/state";
import { RESEARCH_AREAS, RESEARCH_FIELDS } from "../../core/data/research";
import { yieldsTexture } from "./meshes";
import { outpostIcon, villageIcon } from "./markerArt";
import { mapSymbol } from "../art/sheetArt";

const KNOWN = "#ffffff";
const UNKNOWN = "#a7aeb6";
const FONT = 'Marcellus, "Palatino Linotype", Palatino, Georgia, serif';

interface Props {
  data: GameData;
  state: GameState;
  engine: Engine;
  /** Places in sight (everything when the fog of war is off). */
  visible: ReadonlySet<Id>;
  /** A click on the badge or plate of an own outpost. */
  onOutpost: (city: Id) => void;
}

interface Place {
  s: SettlementDef;
  rank: number;
  settleable: boolean;
}

/** Which capital drawing belongs to which seat; other capitals are drawn as free cities. */
const CAPITAL_ART: Record<string, string> = {
  s_stormwind: "capital_human", s_ironforge: "capital_dwarf", s_orgrimmar: "capital_orc", s_thunder_bluff: "capital_tauren",
  s_undercity: "capital_undead", s_silvermoon_city: "capital_bloodelf", s_darnassus: "capital_nightelf", s_the_exodar: "capital_draenei",
};

/**
 * The world map's markers, in the manner of a Stellaris galaxy map: a small dot for every place,
 * its name in white (grey until discovered), a name plate for settled places, the outpost badge,
 * the planet of a place that can be settled and the yields under it. Drawn on a 2D canvas over the
 * map so everything keeps its size on screen and stays sharp at any zoom. Clicks pass through.
 */
export function MapMarkers({ data, state, engine, visible, onOutpost }: Props) {
  const { gl, size } = useThree();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawn = useRef("");
  const version = useRef(0);
  version.current++;
  /** Where the own outposts' badges and plates were last drawn, for clicking. */
  const targets = useRef<{ id: Id; x: number; y: number; w: number; h: number }[]>([]);
  const open = useRef(onOutpost);
  open.current = onOutpost;

  useEffect(() => {
    const el = gl.domElement;
    const hit = (e: MouseEvent) => {
      const box = el.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      return targets.current.find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);
    };
    let down = { x: 0, y: 0 };
    const press = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const click = (e: MouseEvent) => {
      const target = hit(e);
      // A drag of the map that ends on a badge is no click.
      if (!target || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      e.stopPropagation();
      open.current(target.id);
    };
    const hover = (e: PointerEvent) => { el.style.cursor = hit(e) ? "pointer" : ""; };
    el.addEventListener("pointerdown", press);
    el.addEventListener("click", click);
    el.addEventListener("pointermove", hover);
    return () => {
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("click", click);
      el.removeEventListener("pointermove", hover);
      el.style.cursor = "";
    };
  }, [gl]);

  useEffect(() => {
    const el = document.createElement("canvas");
    el.className = "map-markers";
    el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    gl.domElement.parentElement!.appendChild(el);
    canvas.current = el;
    drawn.current = "";
    return () => { el.remove(); canvas.current = null; };
  }, [gl]);

  const places = useMemo<Place[]>(() => data.world.settlements
    .filter((s) => !s.id.startsWith("s_auto_"))
    .map((s) => ({ s, settleable: settleable(s), rank: s.kind === "capital" ? 0 : s.kind === "crossroads" ? 4 : settleable(s) ? 2 : 3 })), [data.world]);

  /** Names of the lands (the middle level), with the places that make them known. */
  const lands = useMemo(() => data.world.areas.flatMap((a) => {
    const subs = data.world.regions.filter((r) => r.area === a.id && !data.content.terrains.find((t) => t.id === r.terrain)?.impassable);
    if (!subs.length) return [];
    let x = 0, y = 0, total = 0;
    for (const r of subs) {
      const w = regionRings(data.world, r).reduce((sum, ring) => sum + Math.abs(area(ring)), 0);
      const p = regionLabelPoint(data.world, r);
      x += p[0] * w; y += p[1] * w; total += w;
    }
    const ids = new Set(subs.map((r) => r.id));
    return [{ name: a.name.toUpperCase(), pos: [x / total, y / total] as Vec2, weight: total, cities: data.world.settlements.filter((s) => ids.has(s.region)).map((s) => s.id) }];
  }).sort((a, b) => b.weight - a.weight), [data.world, data.content]);

  const known = useMemo(() => {
    const mine = Object.keys(state.cities).filter((c) => state.cities[c].owner === state.player);
    return new Set([...(state.factions[state.player]?.surveyed ?? []), ...mine]);
  }, [state, version.current]); // eslint-disable-line react-hooks/exhaustive-deps

  const colors = useMemo(() => new Map(data.scenario.factions.map((f) => [f.id, f.color])), [data.scenario]);

  /** Where each realm's name stands: over the biggest cluster of its places in sight. */
  const realms = () => {
    const held = new Map<Id, Vec2[]>();
    for (const { s } of places) {
      const owner = state.cities[s.id]?.owner;
      // A capital goes first, so that it wins between clusters of equal size.
      if (owner && (visible.has(s.id) || owner === state.player)) held.set(owner, s.kind === "capital" ? [s.pos, ...(held.get(owner) ?? [])] : [...(held.get(owner) ?? []), s.pos]);
    }
    return [...held].map(([faction, spots]) => {
      const around = (p: Vec2) => spots.filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 500);
      const core = spots.map(around).reduce((a, b) => (b.length > a.length ? b : a));
      return {
        name: (data.scenario.factions.find((f) => f.id === faction)?.name ?? faction).toUpperCase(),
        color: data.scenario.factions.find((f) => f.id === faction)?.color ?? "#fff",
        pos: [core.reduce((sum, p) => sum + p[0], 0) / core.length, Math.min(...core.map((p) => p[1])) - 55] as Vec2,
        size: core.length,
      };
    }).sort((a, b) => b.size - a.size);
  };

  const yields = (s: SettlementDef): HTMLCanvasElement | null => {
    const built = new Set(state.cities[s.id]?.buildings ?? []);
    // A race's own building counts for the shared one it stands in for.
    const has = (id: Id) => built.has(id) || data.content.buildings.some((b) => b.counterpart === id && built.has(b.id));
      const rows: Parameters<typeof yieldsTexture>[0] = depositsOf(data.world, data.content, data.scenario.seed, s).map((d) => {
        const resource = data.content.research && d.resource === "research" ? RESEARCH_FIELDS.society.resource : d.resource;
        const r = data.content.resources.find((x) => x.id === resource);
        return { icon: r?.icon ?? "coin", color: r?.color ?? "#888", value: d.amount, built: data.content.buildings.some((b) => b.resource === d.resource && built.has(b.id)) };
      });
      const harbor = data.content.naval?.harbors[s.id];
      if (harbor) for (const [id, value] of Object.entries(data.content.naval!.portIncome[harbor.size])) {
        const r = data.content.resources.find((x) => x.id === id);
        rows.push({ icon: r?.icon ?? "coin", color: r?.color ?? "#888", value: value ?? 0, built: !!state.cities[s.id]?.owner });
      }
      for (const site of data.content.research?.sites ?? []) {
        if (site.city !== s.id || !site.income) continue;
        for (const field of RESEARCH_AREAS) {
          const value = site.income[field];
          if (!value) continue;
          const { icon, color } = RESEARCH_FIELDS[field];
          rows.push({ icon, color, value, built: !!state.cities[s.id]?.owner && (!site.building || has(site.building)) });
        }
      }
      for (const point of data.content.pointsOfInterest ?? []) {
        if (point.city !== s.id) continue;
        const building = data.content.buildings.find((b) => b.id === point.building);
        rows.push({ icon: point.reward ? "scroll" : building?.housing ? "people" : "gear", color: "#e7bb72", built: !point.building || has(point.building) });
      }
    return rows.length ? yieldsTexture(rows).tex.image as HTMLCanvasElement : null;
  };

  useFrame(({ camera }) => {
    const el = canvas.current;
    if (!el) return;
    camera.updateMatrixWorld();
    const key = `${camera.matrixWorld.elements.join(",")}|${size.width}x${size.height}|${version.current}|${document.fonts.status}`;
    if (key === drawn.current) return;
    drawn.current = key;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (el.width !== Math.round(size.width * dpr) || el.height !== Math.round(size.height * dpr)) {
      el.width = Math.round(size.width * dpr);
      el.height = Math.round(size.height * dpr);
    }
    const ctx = el.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    const point = new THREE.Vector3();
    const project = (p: Vec2): [number, number] | null => {
      point.set(p[0], 5, p[1]).project(camera);
      if (point.z > 1 || Math.abs(point.x) > 1.15 || Math.abs(point.y) > 1.15) return null;
      return [(point.x + 1) / 2 * size.width, (1 - point.y) / 2 * size.height];
    };
    /** Screen pixels per map unit under the middle of the view. */
    const zoom = size.height / (2 * camera.position.y * Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)));

    targets.current = [];
    const badge = (id: Id, owner: string | null, x: number, y: number, w: number, h: number) => {
      if (owner === state.player) targets.current.push({ id, x, y, w, h });
    };
    const boxes: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, h: number) => !boxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]);
    const text = (label: string, x: number, y: number, color: string) => {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(4,8,14,0.92)";
      ctx.strokeText(label, x, y);
      ctx.fillStyle = color;
      ctx.fillText(label, x, y);
    };
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";

    // Realms first, in their own colour lightened so it reads on any ground.
    ctx.letterSpacing = "3px";
    for (const realm of realms()) {
      const at = project(realm.pos);
      if (!at) continue;
      ctx.font = `bold ${Math.round(THREE.MathUtils.clamp(12 + zoom * 8 + realm.size, 14, 24))}px ${FONT}`;
      const w = ctx.measureText(realm.name).width, box: [number, number, number, number] = [at[0] - w / 2 - 6, at[1] - 12, w + 12, 24];
      if (!free(...box)) continue;
      boxes.push(box);
      text(realm.name, at[0], at[1], `#${new THREE.Color(realm.color).lerp(new THREE.Color("#fff"), 0.45).getHexString()}`);
    }
    ctx.letterSpacing = "0px";

    // Lands next: from high up they are what the map is read by.
    if (zoom < 0.75) {
      ctx.font = `${Math.round(THREE.MathUtils.clamp(11 + zoom * 16, 13, 22))}px ${FONT}`;
      ctx.letterSpacing = "2px";
      for (const land of lands) {
        // Nothing is written over the dark.
        if (!land.cities.some((c) => visible.has(c))) continue;
        const at = project(land.pos);
        if (!at) continue;
        const w = ctx.measureText(land.name).width, box: [number, number, number, number] = [at[0] - w / 2 - 6, at[1] - 12, w + 12, 24];
        if (!free(...box)) continue;
        boxes.push(box);
        text(land.name, at[0], at[1], land.cities.some((c) => known.has(c)) ? KNOWN : UNKNOWN);
      }
      ctx.letterSpacing = "0px";
    }

    const shown = places.flatMap((place) => {
      const at = visible.has(place.s.id) ? project(place.s.pos) : null;
      if (!at) return [];
      const cs = state.cities[place.s.id];
      // Who holds a place out of sight is not known.
      const owner = visible.has(place.s.id) || cs?.owner === state.player ? cs?.owner ?? null : null;
      const settled = !!owner && place.settleable && cs!.pop > 0;
      const rank = settled ? Math.min(place.rank, 1) : owner ? Math.min(place.rank, 1.5) : place.rank;
      return [{ ...place, at, cs, owner, settled, rank, known: known.has(place.s.id) }];
    }).sort((a, b) => a.rank - b.rank || Number(b.known) - Number(a.known));

    // Dots, small and never crowded out.
    const dot = THREE.MathUtils.clamp(zoom * 2.6, 1.3, 3.4);
    for (const p of shown) {
      const color = p.owner ? colors.get(p.owner) ?? "#fff" : p.known ? KNOWN : UNKNOWN;
      const r = p.s.kind === "crossroads" ? dot * 0.7 : p.rank === 0 ? dot * 1.5 : dot;
      ctx.beginPath(); ctx.arc(p.at[0], p.at[1], r + 1, 0, 7);
      ctx.fillStyle = "rgba(6,10,16,0.85)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.at[0], p.at[1], r, 0, 7);
      ctx.fillStyle = color; ctx.fill();
    }

    // The painted places themselves, under every name: capitals from afar, the rest once close.
    for (const p of shown) {
      const capital = p.s.kind === "capital";
      if (!capital && (!p.known || zoom < 0.9)) continue;
      const picture = mapSymbol(capital ? CAPITAL_ART[p.s.id] ?? "capital_free" : p.s.kind);
      if (!picture) continue;
      const side = capital ? THREE.MathUtils.clamp(zoom * 70, 30, 88) : THREE.MathUtils.clamp(zoom * 26, 22, 46);
      ctx.drawImage(picture, p.at[0] - side / 2, p.at[1] - side * 0.72, side, side);
    }

    for (const p of shown) {
      const [x, y] = p.at;
      const important = p.rank < 2;
      const named = important || zoom > (p.settleable ? 0.34 : p.s.kind === "crossroads" ? 1.6 : 0.55);
      const capital = p.s.kind === "capital";
      const font = capital ? 15 : 12;
      ctx.font = `${font}px ${FONT}`;
      const color = p.known ? KNOWN : UNKNOWN;
      const people = p.settled ? String(p.cs!.pop) : "";
      const w = named ? ctx.measureText(p.s.name).width : 0;
      const outpost = p.owner && p.cs!.level ? (important ? 19 : 15) : 0;
      const planet = p.settleable && (zoom > 0.3 || important) ? THREE.MathUtils.clamp(zoom * 7, 4.5, 7.5) : 0;

      let labelled = false;
      if (named) {
        const ny = y + dot + 11;
        const plate = p.settled;
        const pw = w + (plate ? 14 + ctx.measureText(people).width + 8 : 0);
        const left = x - pw / 2 - (outpost ? outpost + 3 : 0);
        const box: [number, number, number, number] = [left, ny - 9, x + pw / 2 + (planet ? planet * 2 + 4 : 0) - left, 18];
        // Capitals are always named; other names give way to more important ones.
        if (capital || free(...box)) {
          labelled = true;
          boxes.push(box);
          if (plate) {
            ctx.beginPath(); ctx.roundRect(x - pw / 2, ny - 9.5, pw, 19, 4);
            ctx.fillStyle = "rgba(9,15,24,0.9)"; ctx.fill();
            ctx.lineWidth = 1.5; ctx.strokeStyle = colors.get(p.owner!) ?? "#fff"; ctx.stroke();
            ctx.textAlign = "left";
            text(p.s.name, x - pw / 2 + 7, ny + 1, KNOWN);
            text(people, x - pw / 2 + 14 + w, ny + 1, "#8fe6a0");
            ctx.textAlign = "center";
          } else text(p.s.name, x, ny + 1, color);
          if (outpost) {
            outpostIcon(ctx, x - pw / 2 - outpost / 2 - 3, ny, outpost, p.cs!.level, colors.get(p.owner!) ?? "#fff");
            badge(p.s.id, p.owner, x - pw / 2 - outpost - 5, ny - 11, outpost + (plate ? pw + 5 : 4), 22);
            const power = engine.starbase.power(p.s.id);
            if (power) {
              ctx.font = `bold 10px ${FONT}`;
              text(formatPower(power), x - pw / 2 - outpost / 2 - 3, ny + outpost / 2 + 6, "#ffd48a");
              ctx.font = `${font}px ${FONT}`;
            }
          }
          if (planet) villageIcon(ctx, x + pw / 2 + planet + 3, ny, planet, HABITABILITY[habitabilityOf(engine.races.terrainFactor(state.player, p.s.id))].color);
          if (p.known && zoom > (important ? 0.9 : 1.25)) {
            const strip = yields(p.s);
            if (strip) {
              const h = THREE.MathUtils.clamp(zoom * 11, 16, 21), sw = strip.width * h / strip.height;
              if (free(x - sw / 2, ny + 11, sw, h)) {
                boxes.push([x - sw / 2, ny + 11, sw, h]);
                ctx.drawImage(strip, x - sw / 2, ny + 11, sw, h);
              }
            }
          }
        }
      }
      // Too far out (or too crowded) for a name: the icons alone stay.
      if (!labelled) {
        if (outpost) {
          outpostIcon(ctx, x - dot - outpost / 2, y - 2, outpost * 0.85, p.cs!.level, colors.get(p.owner!) ?? "#fff");
          badge(p.s.id, p.owner, x - dot - outpost, y - 11, outpost + 2, 20);
        }
        if (planet && zoom > 0.3) villageIcon(ctx, x + dot + planet, y - dot - planet * 0.6, planet * 0.8, HABITABILITY[habitabilityOf(engine.races.terrainFactor(state.player, p.s.id))].color);
      }
    }
  });
  return null;
}

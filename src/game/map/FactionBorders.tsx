import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { pointInRing } from "../../core/geo/geometry";
import type { GameState } from "../../core/sim/state";
import { geometryFrom, ribbon } from "./meshes";

/** Longest piece of a cell's side judged on its own: a side may touch own land only in part. */
const STEP = 12;
/** Widths of the coloured band inside the frontier and of the bright line on it, in map units. */
const BAND = 9, LINE = 2.8;

/**
 * The stretches of a realm's frontier: the sides of its cells with no other own land beyond them.
 * Each comes with the direction into the realm, so the border can be laid on its own side.
 */
export function frontier(rings: Vec2[][]): { a: Vec2; b: Vec2; inward: Vec2 }[] {
  const boxed = rings.map((ring) => {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    return { ring, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  const own = (p: Vec2) => boxed.some((r) => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.y0 && p[1] <= r.y1 && pointInRing(p, r.ring));
  const out: { a: Vec2; b: Vec2; inward: Vec2 }[] = [];
  for (const ring of rings) for (let i = 0; i < ring.length; i++) {
    const from = ring[i], to = ring[(i + 1) % ring.length];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (!length) continue;
    const parts = Math.ceil(length / STEP);
    const at = (t: number): Vec2 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
    let normal: Vec2 = [-(to[1] - from[1]) / length, (to[0] - from[0]) / length];
    const middle = at(0.5);
    if (!pointInRing([middle[0] + normal[0], middle[1] + normal[1]], ring)) normal = [-normal[0], -normal[1]];
    for (let k = 0; k < parts; k++) {
      const mid = at((k + 0.5) / parts);
      if (!own([mid[0] - normal[0] * 1.5, mid[1] - normal[1] * 1.5])) out.push({ a: at(k / parts), b: at((k + 1) / parts), inward: normal });
    }
  }
  return out;
}

/** Thick borders round every realm in its colour, as on a Stellaris galaxy map. */
export function FactionBorders({ data, state, cells, visible, height }: { data: GameData; state: GameState; cells: Map<Id, Vec2[][]>; visible: ReadonlySet<Id>; height: number }) {
  // Who holds a place out of sight is not known.
  const key = [...cells.keys()].map((c) => (visible.has(c) && state.cities[c]?.owner) || "").join(",");
  const meshes = useMemo(() => {
    const byFaction = new Map<Id, Vec2[][]>();
    for (const [city, rings] of cells) {
      const owner = visible.has(city) ? state.cities[city]?.owner : null;
      if (owner) byFaction.set(owner, [...(byFaction.get(owner) ?? []), ...rings]);
    }
    return [...byFaction].map(([faction, rings]) => {
      const band: number[] = [], line: number[] = [];
      for (const side of frontier(rings)) {
        const shift = (by: number): Vec2[] => [side.a, side.b].map((p) => [p[0] + side.inward[0] * by, p[1] + side.inward[1] * by]);
        ribbon(shift(BAND / 2), BAND, height, band);
        ribbon(shift(LINE / 2), LINE, height + 0.1, line);
      }
      const color = new THREE.Color(data.scenario.factions.find((f) => f.id === faction)?.color ?? "#fff");
      return { faction, band: geometryFrom(band), line: geometryFrom(line), color, bright: color.clone().lerp(new THREE.Color("#fff"), 0.35) };
    });
  }, [key, cells, height]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => meshes.forEach((m) => { m.band.dispose(); m.line.dispose(); }), [meshes]);
  return (
    <group name="faction-borders">
      {meshes.map((m) => (
        <group key={m.faction}>
          <mesh geometry={m.band} renderOrder={6}>
            <meshBasicMaterial color={m.color} transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={m.line} renderOrder={6.1}>
            <meshBasicMaterial color={m.bright} transparent depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

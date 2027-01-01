import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import { countShips } from "../../core/sim/naval";
import type { Engine } from "../../core/sim/engine";
import type { GameState } from "../../core/sim/state";
import { polylineLength } from "../../core/geo/roads";
import { pointAlong } from "../../core/geo/unitPos";
import { geometryFrom, ribbon } from "./meshes";
import { unitBadgeTexture } from "./unitBadges";

/** How much larger signs at sea are drawn with the camera high up, so they stay readable over whole continents. */
export const seaScale = (height: number) => THREE.MathUtils.clamp(height / 620, 1, 14);

interface Sailing {
  id: number;
  faction: Id;
  path: Vec2[];
  ships: number;
  at: (fraction: number) => Vec2;
  target?: Vec2;
  waiting?: boolean;
  flies?: boolean;
}

/** Expeditions and empty ships under way: a ship sign, its course and the spot it makes for. */
export function Fleets({ data, state, engine, height, dayFraction, onOpen }: { data: GameData; state: GameState; engine: Engine; height: number; dayFraction: (tick?: number) => number; onOpen?: () => void }) {
  const naval = state.naval, me = state.player;
  const list = useMemo(() => {
    if (!naval) return [];
    const out: Sailing[] = [];
    for (const v of naval.voyages) {
      if (v.faction !== me && !engine.naval.sees(me, engine.naval.position(v))) continue;
      out.push({ id: v.id, faction: v.faction, path: v.path, ships: countShips(v.ships), at: (f) => engine.naval.position(v, f), target: v.faction === me && v.phase !== "back" ? v.target : undefined, waiting: v.faction === me && v.phase === "decision" });
    }
    for (const x of naval.ferries) if (x.faction === me) {
      out.push({ id: x.id, faction: me, path: x.path, ships: countShips(x.ships), at: (f) => pointAlong(x.path, 1 - (x.daysLeft - f) / Math.max(1, x.daysTotal)) });
    }
    for (const s of out) s.flies = engine.naval.flies(s.faction);
    return out;
  }, [naval, engine, me]);
  return <group name="fleets">
    {list.map((s) => <Sailer key={s.id} tick={state.tick} sailing={s} own={s.faction === me} color={data.scenario.factions.find((f) => f.id === s.faction)?.color ?? "#ccc"} height={height} dayFraction={dayFraction} onOpen={s.faction === me ? onOpen : undefined} />)}
  </group>;
}

/** A dotted course; the dots grow with the distance of the camera. */
export function Course({ path, color, height }: { path: Vec2[]; color: string; height: number }) {
  const near = useRef<THREE.Mesh>(null), far = useRef<THREE.Mesh>(null);
  // Every day brings a fresh copy of the same course: only another course is worth drawing anew.
  const course = `${path.length}:${path[0]}:${path[path.length - 1]}`;
  const [fine, broad] = useMemo(() => [dotted(path, 5, 26, height), dotted(path, 26, 130, height)], [course, height]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { fine.dispose(); broad.dispose(); }, [fine, broad]);
  useFrame(({ camera }) => {
    const high = camera.position.y > 1900;
    if (near.current) near.current.visible = !high;
    if (far.current) far.current.visible = high;
  });
  return <>{([[near, fine], [far, broad]] as const).map(([ref, geometry], i) => <mesh key={i} ref={ref} geometry={geometry} renderOrder={16}>
    <meshBasicMaterial color={color} transparent opacity={0.8} side={THREE.DoubleSide} depthTest={false} depthWrite={false} />
  </mesh>)}</>;
}

function dotted(path: Vec2[], width: number, step: number, height: number) {
  const pos: number[] = [], length = polylineLength(path);
  for (let d = 0; d < length; d += step) ribbon([pointAlong(path, d / length), pointAlong(path, Math.min(1, (d + step * 0.5) / length))], width, height, pos);
  return geometryFrom(pos);
}

function Sailer({ tick, sailing, own, color, height, dayFraction, onOpen }: { tick: number; sailing: Sailing; own: boolean; color: string; height: number; dayFraction: (tick?: number) => number; onOpen?: () => void }) {
  const ref = useRef<THREE.Group>(null), aim = useRef<THREE.Mesh>(null);
  const badge = useMemo(() => unitBadgeTexture(sailing.flies ? "airship" : "ship", color, sailing.waiting ? "!" : String(sailing.ships)), [color, sailing.flies, sailing.waiting, sailing.ships]);
  useFrame(({ camera, clock }) => {
    const k = seaScale(camera.position.y), [x, z] = sailing.at(dayFraction(tick));
    ref.current?.position.set(x, height + 3.5, z);
    ref.current?.scale.setScalar(k * (sailing.waiting ? 1.08 + Math.sin(clock.elapsedTime * 5) * 0.1 : 1));
    aim.current?.scale.setScalar(k);
  });
  const size = 25;
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || !onOpen) return;
    e.stopPropagation();
    onOpen();
  };
  return <>
    {own && <Course path={sailing.path} color="#ffe7a3" height={height} />}
    {sailing.target && <mesh ref={aim} position={[sailing.target[0], height + 0.4, sailing.target[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={16}>
      <ringGeometry args={[7, 9, 28]} />
      <meshBasicMaterial color="#ffe7a3" side={THREE.DoubleSide} transparent opacity={0.9} depthTest={false} depthWrite={false} />
    </mesh>}
    <group ref={ref} onClick={click}>
      <mesh position={[0, 0, (size / badge.aspect - size) / 2]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={21}>
        <planeGeometry args={[size, size / badge.aspect]} />
        <meshBasicMaterial map={badge.tex} transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  </>;
}

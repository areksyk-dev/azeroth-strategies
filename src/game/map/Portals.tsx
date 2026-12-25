import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { GameData, Id, Vec2 } from "../../core/data/types";
import type { Engine } from "../../core/sim/engine";
import type { GameState } from "../../core/sim/state";
import { geometryFrom, ribbon } from "./meshes";

/** Between the roads and the parties, so that whoever stands at the portal is seen. */
const HEIGHT = 8.2;
const SIZE = 34;
type Look = "open" | "foreign" | "dormant";

const cache = new Map<string, THREE.CanvasTexture>();
function texture(key: string, draw: (c: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const c = canvas.getContext("2d")!;
  c.translate(128, 128);
  draw(c);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/** The ring of old stones; its runes glow when the portal is awake. */
const ringTexture = (look: Look) => texture(`ring:${look}`, (c) => {
  if (look !== "dormant") {
    const glow = c.createRadialGradient(0, 0, 60, 0, 0, 126);
    glow.addColorStop(0, look === "open" ? "rgba(150,120,255,.85)" : "rgba(200,120,110,.6)");
    glow.addColorStop(1, "rgba(120,90,240,0)");
    c.fillStyle = glow;
    c.beginPath(); c.arc(0, 0, 126, 0, 7); c.fill();
  }
  c.fillStyle = look === "dormant" ? "rgba(52,44,32,.72)" : "#1b1238";
  c.beginPath(); c.arc(0, 0, 74, 0, 7); c.fill();
  const stones = 12;
  for (let i = 0; i < stones; i++) {
    c.save();
    c.rotate((i / stones) * Math.PI * 2);
    c.fillStyle = i % 3 ? "#8b8371" : "#a19883";
    c.strokeStyle = "#241d14";
    c.lineWidth = 5;
    c.beginPath(); c.roundRect(66, -19, 34 + (i % 3) * 3, 38, 7); c.fill(); c.stroke();
    // One rune on every stone.
    c.strokeStyle = look === "open" ? "#d9ccff" : look === "foreign" ? "#ffc4b4" : "#4b4437";
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(76, -8); c.lineTo(90, 0); c.lineTo(76, 8); if (i % 2) { c.moveTo(84, -10); c.lineTo(84, 10); } c.stroke();
    c.restore();
  }
});

/** The light inside, turning slowly. */
const swirlTexture = (look: Look) => texture(`swirl:${look}`, (c) => {
  const core = c.createRadialGradient(0, 0, 4, 0, 0, 72);
  core.addColorStop(0, "#ffffff");
  core.addColorStop(0.35, look === "open" ? "#a98cff" : "#e79a86");
  core.addColorStop(1, look === "open" ? "rgba(58,34,150,.2)" : "rgba(110,40,30,.2)");
  c.fillStyle = core;
  c.beginPath(); c.arc(0, 0, 72, 0, 7); c.fill();
  c.strokeStyle = "rgba(255,255,255,.75)";
  c.lineCap = "round";
  for (let arm = 0; arm < 3; arm++) {
    c.beginPath();
    for (let t = 0; t <= 1; t += 0.05) {
      const a = (arm * Math.PI * 2) / 3 + t * 3.4, r = 8 + t * 58;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.lineWidth = 6;
    c.stroke();
  }
});

/**
 * Old portals: a ring of stones beside the town. Violet light: we can step through; red: awake, but
 * its host does not let us in; dark: asleep. Picking a town with a portal, or a party about to use
 * one, draws the links.
 */
export function Portals({ data, state, engine, seen, selected, selectedUnits }: { data: GameData; state: GameState; engine: Engine; seen: Set<Id>; selected: Id | null; selectedUnits: number[] }) {
  const me = state.player;
  const items = useMemo(() => engine.portals.sites.filter((id) => seen.has(id) || engine.portals.known(me, id)).map((id) => {
    const s = engine.cityById.get(id)!, big = s.kind === "capital" ? 82 : 34;
    const look: Look = engine.portals.usable(me, id) ? "open" : engine.portals.working(id) ? "foreign" : "dormant";
    return { id, look, pos: [s.pos[0] - big, s.pos[1] + 6] as Vec2 };
  }), [data, state, engine, seen, me]); // eslint-disable-line react-hooks/exhaustive-deps

  const links = useMemo(() => {
    const at = new Map(items.map((i) => [i.id, i.pos])), pairs: [Id, Id][] = [];
    if (selected) for (const to of engine.portals.links(me, selected)) pairs.push([selected, to]);
    for (const u of state.units) {
      if (u.faction !== me || !selectedUnits.includes(u.id)) continue;
      if (u.leg?.portal) pairs.push([u.leg.from, u.leg.to]);
      pairs.push(...engine.portals.passages(u, [u.leg?.to ?? u.at, ...u.route]));
    }
    const pos: number[] = [];
    for (const [a, b] of pairs) {
      const p = at.get(a), q = at.get(b);
      if (!p || !q) continue;
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]), dash = 60;
      const on = (d: number): Vec2 => [p[0] + (q[0] - p[0]) * d / length, p[1] + (q[1] - p[1]) * d / length];
      for (let d = 24; d + dash * 0.6 < length - 24; d += dash) ribbon([on(d), on(d + dash * 0.6)], 11, HEIGHT - 0.2, pos);
    }
    return pos.length ? geometryFrom(pos) : null;
  }, [items, selected, selectedUnits, state, engine, me]);

  const groups = useRef<(THREE.Group | null)[]>([]);
  const swirls = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ camera, clock }) => {
    const k = THREE.MathUtils.clamp(camera.position.y / 750, 1, 7);
    groups.current.forEach((g) => g?.scale.set(k, 1, k));
    swirls.current.forEach((m) => m && (m.rotation.z = -clock.elapsedTime * 0.5));
  });
  return <group name="portals">
    {links && <mesh geometry={links}><meshBasicMaterial color="#b9a2ff" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} /></mesh>}
    {items.map((it, i) => <group key={it.id} ref={(g) => void (groups.current[i] = g)} position={[it.pos[0], HEIGHT, it.pos[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshBasicMaterial map={ringTexture(it.look)} transparent depthWrite={false} />
      </mesh>
      {it.look !== "dormant" && <mesh ref={(m) => void (swirls.current[i] = m)} position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
        <planeGeometry args={[SIZE, SIZE]} />
        <meshBasicMaterial map={swirlTexture(it.look)} transparent depthWrite={false} />
      </mesh>}
    </group>)}
  </group>;
}

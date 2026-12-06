import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import type { CompanyDef } from "../../core/data/types";
import { groundAt, siteGround, siteHeight, type BattleSiteDef, type Field } from "../../core/battle/field";
import { STATE_CODE, zoneRect, type BattleResult, type Edge, type Frame, type Placement, type Shot } from "../../core/battle/sim";
import { engineGeometry, figureGeometry, formation, lookOf, type Look } from "./figures";

/** One company on the field, as the view needs it. */
export interface ViewRegiment { side: 0 | 1; company: CompanyDef; men: number }

/** Shared, frame-rate state: written by the HUD and the scene without re-rendering React. */
export interface Playback {
  t: number;
  playing: boolean;
  speed: number;
}

export const TICKS_PER_SECOND = 24;

/** Height of the ground surface (river beds sink, the bridge deck sits on top). */
export function surfaceY(site: BattleSiteDef, x: number, y: number) {
  const g = siteGround(site, [x, y]);
  const h = siteHeight(site, [x, y]);
  if (g === "water") return h - 1.8;
  if (g === "ford") return h - 0.7;
  if (g === "bridge") return 0.5;
  return h;
}

const GROUND_COLOR: Record<string, string> = {
  open: "#7c8748", road: "#8c7150", forest: "#4f5f33", hill: "#8a8a58", ford: "#6f6a4c", bridge: "#7c8748", water: "#4b5a4a", building: "#8c7150",
};

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function Terrain({ field, onPoint }: { field: Field; onPoint: (p: Placement | null, e: ThreeEvent<PointerEvent>) => void }) {
  const [W, H] = field.site.size;
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(W + 40, H + 40, W + 40, H + 40);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const col: number[] = [];
    const c = new THREE.Color(), hill = new THREE.Color("#9a9467"), outside = new THREE.Color("#5d6438");
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + W / 2, y = pos.getZ(i) + H / 2;
      const inside = x >= 0 && y >= 0 && x <= W && y <= H;
      const cx = Math.min(W - 0.01, Math.max(0, x)), cy = Math.min(H - 0.01, Math.max(0, y));
      const ground = groundAt(field, cx, cy);
      pos.setY(i, surfaceY(field.site, cx, cy) - (inside ? 0 : 0.4));
      c.set(GROUND_COLOR[ground]);
      const h = siteHeight(field.site, [cx, cy]);
      if (h > 2 && ground !== "road") c.lerp(hill, Math.min(1, (h - 2) / 6) * 0.6);
      if (!inside) c.lerp(outside, 0.5);
      c.offsetHSL(0, 0, (hash(x * 0.7, y * 0.9) - 0.5) * 0.05);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [field, W, H]);
  const toField = (p: THREE.Vector3): Placement => ({ x: p.x + W / 2, y: p.z + H / 2 });
  return (
    <mesh geometry={geo} receiveShadow
      onPointerMove={(e) => onPoint(toField(e.point), e)}
      onPointerDown={(e) => onPoint(toField(e.point), e)}
      onPointerLeave={(e) => onPoint(null, e)}>
      <meshStandardMaterial vertexColors roughness={0.95} flatShading />
    </mesh>
  );
}

function Water({ site }: { site: BattleSiteDef }) {
  const [W, H] = site.size;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.55, 0]}>
      <planeGeometry args={[W + 40, H + 40]} />
      <meshStandardMaterial color="#4d6c78" roughness={0.2} metalness={0.15} transparent opacity={0.85} />
    </mesh>
  );
}

function Trees({ field }: { field: Field }) {
  const { site } = field;
  const [W, H] = site.size;
  const refs = { trunk: useRef<THREE.InstancedMesh>(null), pine: useRef<THREE.InstancedMesh>(null), oak: useRef<THREE.InstancedMesh>(null) };
  const spots = useMemo(() => {
    const out: { x: number; y: number; s: number; pine: boolean; r: number }[] = [];
    for (let y = 1.5; y < H; y += 3.2) for (let x = 1.5; x < W; x += 3.2) {
      const jx = x + (hash(x, y) - 0.5) * 2.4, jy = y + (hash(y, x) - 0.5) * 2.4;
      if (jx < 0 || jy < 0 || jx >= W || jy >= H || groundAt(field, jx, jy) !== "forest") continue;
      out.push({ x: jx, y: jy, s: 0.75 + hash(jx, 3) * 0.5, pine: hash(jx, jy) < 0.5, r: hash(jy, 7) * 6 });
    }
    // A fringe of woods beyond the field so it does not end at a hard edge.
    for (let i = 0; i < 260; i++) {
      const a = hash(i, 1) * Math.PI * 2, d = 6 + hash(i, 2) * 14;
      const x = W / 2 + Math.cos(a) * (W / 2 + d), y = H / 2 + Math.sin(a) * (H / 2 + d);
      if (x > -1 && y > -1 && x < W + 1 && y < H + 1) continue;
      out.push({ x, y, s: 0.8 + hash(i, 3) * 0.6, pine: hash(i, 4) < 0.6, r: hash(i, 5) * 6 });
    }
    return out;
  }, [field, W, H]);
  const geos = useMemo(() => {
    const trunk = new THREE.CylinderGeometry(0.3, 0.45, 2.2, 5); trunk.translate(0, 1.1, 0);
    const pine = new THREE.ConeGeometry(2.1, 5.8, 6); pine.translate(0, 4.6, 0);
    const oak = new THREE.IcosahedronGeometry(2.3, 0); oak.translate(0, 3.9, 0);
    return { trunk, pine, oak };
  }, []);
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    let ti = 0, pi = 0, oi = 0;
    for (const t of spots) {
      const cx = Math.min(W - 0.01, Math.max(0, t.x)), cy = Math.min(H - 0.01, Math.max(0, t.y));
      p.set(t.x - W / 2, surfaceY(site, cx, cy) - 0.3, t.y - H / 2);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.r);
      s.set(t.s, t.s * (0.9 + hash(t.x, t.y) * 0.3), t.s);
      m.compose(p, q, s);
      refs.trunk.current!.setMatrixAt(ti++, m);
      if (t.pine) { refs.pine.current!.setMatrixAt(pi, m); c.setHSL(0.27 + hash(t.x, 9) * 0.05, 0.32, 0.2 + hash(t.y, 9) * 0.07); refs.pine.current!.setColorAt(pi++, c); }
      else { refs.oak.current!.setMatrixAt(oi, m); c.setHSL(0.16 + hash(t.x, 8) * 0.07, 0.38, 0.28 + hash(t.y, 8) * 0.08); refs.oak.current!.setColorAt(oi++, c); }
    }
    for (const [ref, n] of [[refs.trunk, ti], [refs.pine, pi], [refs.oak, oi]] as const) {
      ref.current!.count = n;
      ref.current!.instanceMatrix.needsUpdate = true;
      if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
    }
  }, [spots, site, W, H, refs.trunk, refs.pine, refs.oak]);
  const n = spots.length;
  return (
    <group>
      <instancedMesh ref={refs.trunk} args={[geos.trunk, undefined, n]} castShadow><meshStandardMaterial color="#4a3524" flatShading /></instancedMesh>
      <instancedMesh ref={refs.pine} args={[geos.pine, undefined, n]} castShadow receiveShadow><meshStandardMaterial color="#ffffff" flatShading roughness={1} /></instancedMesh>
      <instancedMesh ref={refs.oak} args={[geos.oak, undefined, n]} castShadow receiveShadow><meshStandardMaterial color="#ffffff" flatShading roughness={1} /></instancedMesh>
    </group>
  );
}

function Buildings({ site }: { site: BattleSiteDef }) {
  const [W, H] = site.size;
  return (
    <group>
      {site.features.map((f, i) => {
        if (f.kind === "building") {
          const y = siteHeight(site, f.at);
          const [w, d] = f.size;
          return (
            <group key={i} position={[f.at[0] - W / 2, y, f.at[1] - H / 2]} rotation={[0, -(f.rot ?? 0), 0]}>
              <mesh position={[0, 1.6, 0]} castShadow receiveShadow>
                <boxGeometry args={[w, 3.2, d]} />
                <meshStandardMaterial color="#d6c9aa" flatShading />
              </mesh>
              <mesh position={[0, 4.4, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w / Math.SQRT2 * 1.05, 1, d / Math.SQRT2 * 1.05]} castShadow>
                <coneGeometry args={[1, 2.6, 4]} />
                <meshStandardMaterial color={i % 2 ? "#7d4f30" : "#8f5c36"} flatShading />
              </mesh>
            </group>
          );
        }
        if (f.kind === "bridge") {
          return (
            <group key={i} position={[f.at[0] - W / 2, 0, f.at[1] - H / 2]}>
              <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
                <boxGeometry args={[f.r * 2 + 4, 0.6, 5]} />
                <meshStandardMaterial color="#8d7a5e" flatShading />
              </mesh>
              {[-2.4, 2.4].map((z) => (
                <mesh key={z} position={[0, 0.9, z]} castShadow>
                  <boxGeometry args={[f.r * 2 + 4, 0.8, 0.4]} />
                  <meshStandardMaterial color="#a59c88" flatShading />
                </mesh>
              ))}
            </group>
          );
        }
        return null;
      })}
    </group>
  );
}

function Zones({ field, edges, side }: { field: Field; edges: [Edge, Edge]; side: 0 | 1 }) {
  const [W, H] = field.site.size;
  return (
    <group>
      {edges.map((edge, s) => {
        const z = zoneRect(field, edge);
        return (
          <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[(z.x0 + z.x1) / 2 - W / 2, 9, (z.y0 + z.y1) / 2 - H / 2]} renderOrder={2}>
            <planeGeometry args={[z.x1 - z.x0, z.y1 - z.y0]} />
            <meshBasicMaterial color={s === side ? "#4a78c8" : "#c8503c"} transparent opacity={0.13} depthWrite={false} depthTest={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Ring showing how far a company shoots from where it stands. */
export function RangeRing({ site, at, range, color, opacity }: { site: BattleSiteDef; at: Placement; range: number; color: string; opacity: number }) {
  const [W, H] = site.size;
  const geo = useMemo(() => {
    const g = new THREE.RingGeometry(range - 0.35, range + 0.35, 96);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [range]);
  return (
    <mesh geometry={geo} position={[at.x - W / 2, siteHeight(site, [at.x, at.y]) + 3, at.y - H / 2]} renderOrder={3}>
      <meshBasicMaterial color={color} transparent opacity={opacity} depthTest={false} depthWrite={false} />
    </mesh>
  );
}

const SIDE_COLOR = ["#2f5597", "#8c2e22"];

interface FigureRec { reg: number; slot: [number, number]; rank: number; dead: boolean; x: number; z: number; yaw: number; tilt: number }

/** Where regiments stand at playback time t (or at their placements before the battle). */
function sample(frames: Frame[], t: number, i: number): number[] {
  if (!frames.length) return [0, 0, 0, 0, 0];
  let lo = 0, hi = frames.length - 1;
  if (t <= frames[0].t) return frames[0].u[i];
  if (t >= frames[hi].t) return frames[hi].u[i];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (frames[mid].t <= t) lo = mid; else hi = mid; }
  const a = frames[lo].u[i], b = frames[hi].u[i];
  const k = (t - frames[lo].t) / (frames[hi].t - frames[lo].t || 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3], k < 0.5 ? a[4] : b[4]];
}

export function Regiments({ site, regs, placements, result, play, own, onGrab, onHover }: {
  site: BattleSiteDef;
  regs: ViewRegiment[];
  placements: Placement[];
  result: BattleResult | null;
  play: MutableRefObject<Playback>;
  own: 0 | 1;
  onGrab: (i: number) => void;
  onHover: (i: number | null) => void;
}) {
  const [W, H] = site.size;
  const looks = useMemo(() => regs.map((r) => lookOf(r.company)), [regs]);
  const kinds = useMemo(() => [...new Set(looks)] as Look[], [looks]);
  const geos = useMemo(() => Object.fromEntries(kinds.map((k) => [k, figureGeometry(k)])) as Record<Look, ReturnType<typeof figureGeometry>>, [kinds]);
  const engineGeo = useMemo(() => engineGeometry(), []);
  const figures = useMemo(() => {
    const out: Record<string, FigureRec[]> = {};
    regs.forEach((r, i) => {
      const slots = formation(looks[i], r.men);
      // Who falls first: a fixed shuffle, so replays look the same.
      const order = slots.map((_, k) => k).sort((a, b) => hash(i * 31 + a, 5) - hash(i * 31 + b, 5));
      const rank = new Array(slots.length);
      order.forEach((k, n) => (rank[k] = n));
      slots.forEach((slot, k) => (out[looks[i]] ??= []).push({ reg: i, slot, rank: rank[k], dead: false, x: 0, z: 0, yaw: 0, tilt: hash(i, k) * 6 }));
    });
    return out;
  }, [regs, looks]);
  const cloth = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const gear = useRef<Record<string, THREE.InstancedMesh | null>>({});
  const bases = useRef<THREE.InstancedMesh>(null);
  const flags = useRef<THREE.InstancedMesh>(null);
  const poles = useRef<THREE.InstancedMesh>(null);
  const engines = useRef<THREE.InstancedMesh>(null);
  const hits = useRef<(THREE.Mesh | null)[]>([]);
  const frames = useMemo(() => (result ? [result.start, ...result.frames] : []), [result]);
  const lastT = useRef(-1);
  const engineRegs = useMemo(() => regs.map((_, i) => i).filter((i) => looks[i] === "crew"), [regs, looks]);

  useEffect(() => {
    for (const k of kinds) {
      const c = new THREE.Color();
      figures[k].forEach((f, n) => {
        c.set(SIDE_COLOR[regs[f.reg].side]).offsetHSL(0, 0, (hash(n, 2) - 0.5) * 0.06);
        cloth.current[k]!.setColorAt(n, c);
      });
      cloth.current[k]!.instanceColor!.needsUpdate = true;
    }
    regs.forEach((r, i) => flags.current!.setColorAt(i, new THREE.Color(SIDE_COLOR[r.side]).offsetHSL(0, 0.1, 0.05)));
    flags.current!.instanceColor!.needsUpdate = true;
    lastT.current = -1;
    for (const k of kinds) for (const f of figures[k]) f.dead = false;
  }, [kinds, figures, regs, result]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useFrame(({ clock }) => {
    const t = play.current.t;
    if (t < lastT.current) for (const k of kinds) for (const f of figures[k]) f.dead = false;
    lastT.current = t;
    const time = clock.elapsedTime;
    // Regiment centres, facing, alive count and state.
    const now = regs.map((r, i) => {
      if (!result) return { x: placements[i].x, y: placements[i].y, men: r.men, state: 0 };
      const s = sample(frames, t, i);
      return { x: s[0], y: s[1], men: s[2], state: s[4] };
    });
    const face = now.map((a, i) => {
      let best = Infinity, fx = 0, fy = regs[i].side === 0 ? 1 : -1;
      now.forEach((b, j) => {
        if (regs[j].side === regs[i].side || b.state >= STATE_CODE.routing) return;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < best) { best = d; fx = (b.x - a.x) / d; fy = (b.y - a.y) / d; }
      });
      return Math.atan2(fx, fy);
    });
    // Routing companies turn their backs: face away from the nearest enemy.
    now.forEach((a, i) => { if (a.state === STATE_CODE.routing) face[i] = face[i] + Math.PI; });
    for (const k of kinds) {
      const list = figures[k];
      const cm = cloth.current[k]!, gm = gear.current[k]!;
      list.forEach((f, n) => {
        const a = now[f.reg];
        const yaw = face[f.reg];
        const gone = a.state === STATE_CODE.gone && !f.dead;
        const alive = f.rank < Math.round(a.men) && a.state !== STATE_CODE.gone;
        const cs = Math.cos(yaw), sn = Math.sin(yaw);
        // Local slot: x to the right, z backwards. Right of a figure facing (sin, cos) is (cos, -sin).
        const wx = a.x + f.slot[0] * cs - f.slot[1] * sn;
        const wz = a.y - f.slot[0] * sn - f.slot[1] * cs;
        if (alive) {
          f.dead = false;
          let bob = 0, lunge = 0;
          if (a.state === STATE_CODE.fighting) { bob = Math.abs(Math.sin(time * 9 + n)) * 0.12; lunge = Math.sin(time * 7 + n * 1.7) * 0.25; }
          else if (a.state === STATE_CODE.moving || a.state === STATE_CODE.routing) bob = Math.abs(Math.sin(time * 8 + n)) * 0.1;
          const x = wx + sn * lunge, z = wz + cs * lunge;
          v.set(x - W / 2, surfaceY(site, Math.max(0, Math.min(W - 0.01, x)), Math.max(0, Math.min(H - 0.01, z))) + bob, z - H / 2);
          q.setFromEuler(e.set(0, yaw, 0));
          m.compose(v, q, one);
        } else if (!gone) {
          if (!f.dead && result) { f.dead = true; f.x = wx; f.z = wz; f.yaw = yaw + (hash(n, 9) - 0.5) * 1.5; }
          if (!result) { v.set(0, -100, 0); m.compose(v, q.identity(), one); }
          else {
            v.set(f.x - W / 2, surfaceY(site, Math.max(0, Math.min(W - 0.01, f.x)), Math.max(0, Math.min(H - 0.01, f.z))) + 0.25, f.z - H / 2);
            q.setFromEuler(e.set(-Math.PI / 2 + 0.15, f.yaw, 0, "YXZ"));
            m.compose(v, q, one);
          }
        } else { v.set(0, -100, 0); m.compose(v, q.identity(), one); }
        cm.setMatrixAt(n, m);
        gm.setMatrixAt(n, m);
      });
      cm.instanceMatrix.needsUpdate = true;
      gm.instanceMatrix.needsUpdate = true;
    }
    // Bases, banners, engines, hit boxes.
    now.forEach((a, i) => {
      const hidden = a.state === STATE_CODE.gone || a.men < 0.5;
      const y = surfaceY(site, Math.max(0, Math.min(W - 0.01, a.x)), Math.max(0, Math.min(H - 0.01, a.y)));
      const slots = formation(looks[i], Math.max(1, Math.round(a.men)));
      const wide = Math.max(...slots.map((s) => Math.abs(s[0]))) * 2 + 1.4, deep = Math.max(...slots.map((s) => Math.abs(s[1]))) * 2 + 1.4;
      q.setFromEuler(e.set(0, face[i], 0));
      v.set(a.x - W / 2, hidden ? -100 : y + 0.08, a.y - H / 2);
      m.compose(v, q, new THREE.Vector3(wide, 1, deep));
      bases.current!.setMatrixAt(i, m);
      const cs = Math.cos(face[i]), sn = Math.sin(face[i]);
      const bx = a.x - (wide / 2) * cs, bz = a.y + (wide / 2) * sn;
      v.set(bx - W / 2, hidden ? -100 : y, bz - H / 2);
      m.compose(v, q, one);
      poles.current!.setMatrixAt(i, m);
      const wave = Math.sin(time * 2 + i) * 0.15;
      q.setFromEuler(e.set(0, face[i] + Math.PI / 2 + wave, 0));
      m.compose(v, q, one);
      flags.current!.setMatrixAt(i, m);
      const hit = hits.current[i];
      if (hit) { hit.position.set(a.x - W / 2, hidden ? -100 : y + 1, a.y - H / 2); hit.rotation.y = face[i]; hit.scale.set(wide + 1, 3, deep + 1); }
    });
    engineRegs.forEach((i, n) => {
      const a = now[i];
      const hidden = a.state === STATE_CODE.gone || a.men < 0.5;
      q.setFromEuler(e.set(0, face[i], 0));
      const cs = Math.cos(face[i]), sn = Math.sin(face[i]);
      const x = a.x + sn * 2.5, z = a.y + cs * 2.5;
      v.set(x - W / 2, hidden ? -100 : surfaceY(site, Math.max(0, Math.min(W - 0.01, x)), Math.max(0, Math.min(H - 0.01, z))), z - H / 2);
      m.compose(v, q, one);
      engines.current!.setMatrixAt(n, m);
    });
    for (const r of [bases, poles, flags, engines]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  });

  const baseGeo = useMemo(() => new THREE.BoxGeometry(1, 0.22, 1), []);
  const poleGeo = useMemo(() => { const g = new THREE.CylinderGeometry(0.07, 0.07, 5.2, 5); g.translate(0, 2.6, 0); return g; }, []);
  const flagGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(2.2, 1.4, 6, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.6) * 0.2);
    g.translate(1.1, 4.4, 0);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      {kinds.map((k) => (
        <group key={k}>
          <instancedMesh ref={(el) => { cloth.current[k] = el; }} args={[geos[k].cloth, undefined, figures[k].length]} castShadow receiveShadow frustumCulled={false}>
            <meshStandardMaterial color="#ffffff" vertexColors roughness={0.6} flatShading />
          </instancedMesh>
          <instancedMesh ref={(el) => { gear.current[k] = el; }} args={[geos[k].gear, undefined, figures[k].length]} castShadow frustumCulled={false}>
            <meshStandardMaterial vertexColors roughness={0.45} metalness={0.3} flatShading />
          </instancedMesh>
        </group>
      ))}
      <instancedMesh ref={bases} args={[baseGeo, undefined, regs.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#3a2c1e" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={poles} args={[poleGeo, undefined, regs.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#2a1d12" />
      </instancedMesh>
      <instancedMesh ref={flags} args={[flagGeo, undefined, regs.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} roughness={0.8} />
      </instancedMesh>
      {engineRegs.length > 0 && (
        <instancedMesh ref={engines} args={[engineGeo, undefined, engineRegs.length]} castShadow frustumCulled={false}>
          <meshStandardMaterial vertexColors flatShading />
        </instancedMesh>
      )}
      {regs.map((r, i) => (
        <mesh key={i} ref={(el) => { hits.current[i] = el; }} visible={false}
          onPointerDown={(ev) => { if (r.side === own && !result) { ev.stopPropagation(); onGrab(i); } }}
          onPointerOver={() => onHover(i)} onPointerOut={() => onHover(null)}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial />
        </mesh>
      ))}
    </group>
  );
}

/** Arrows, bolts and spells in flight. */
export function Missiles({ site, result, play }: { site: BattleSiteDef; result: BattleResult | null; play: MutableRefObject<Playback> }) {
  const [W, H] = site.size;
  const arrows = useRef<THREE.InstancedMesh>(null);
  const magic = useRef<THREE.InstancedMesh>(null);
  const frames = useMemo(() => (result ? [result.start, ...result.frames] : []), [result]);
  const MAX = 600;
  const arrowGeo = useMemo(() => { const g = new THREE.BoxGeometry(0.07, 0.07, 1.4); return g; }, []);
  const orb = useMemo(() => new THREE.IcosahedronGeometry(0.45, 1), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const w = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!arrows.current || !magic.current) return;
    let na = 0, nm = 0;
    if (result) {
      const t = play.current.t;
      const flight = (s: Shot) => (s.kind === "magic" ? 14 : 18);
      for (const s of result.shots) {
        if (s.t > t) break;
        const k = (t - s.t) / flight(s);
        if (k > 1) continue;
        const a = sample(frames, s.t, s.from), b = sample(frames, s.t + flight(s), s.to);
        const volley = s.kind === "arrow" ? 6 : 1;
        for (let j = 0; j < volley; j++) {
          const jx = (hash(s.t + j, s.from) - 0.5) * 4, jy = (hash(s.from + j, s.t) - 0.5) * 4;
          const kk = Math.min(1, k * (0.92 + hash(j, s.t) * 0.16));
          const x0 = a[0] + jx * 0.4, y0 = a[1] + jy * 0.4, x1 = b[0] + jx, y1 = b[1] + jy;
          const d = Math.hypot(x1 - x0, y1 - y0);
          const arc = s.kind === "magic" ? 2.5 : Math.max(3, d * 0.28);
          const x = x0 + (x1 - x0) * kk, y = y0 + (y1 - y0) * kk;
          const h = 1.6 + Math.sin(Math.PI * kk) * arc + surfaceY(site, Math.max(0, Math.min(W - 0.01, x)), Math.max(0, Math.min(H - 0.01, y)));
          v.set(x - W / 2, h, y - H / 2);
          if (s.kind === "magic") {
            if (nm >= MAX) continue;
            m.compose(v, q.identity(), w.set(1, 1, 1).multiplyScalar(0.8 + Math.sin(t) * 0.2));
            magic.current.setMatrixAt(nm++, m);
          } else {
            if (na >= MAX) continue;
            const slope = Math.cos(Math.PI * kk) * arc * Math.PI / (d || 1);
            const dir = w.set(x1 - x0, slope * d, y1 - y0).normalize();
            q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
            m.compose(v, q, s.kind === "bolt" ? new THREE.Vector3(2.2, 2.2, 1.8) : new THREE.Vector3(1, 1, 1));
            arrows.current.setMatrixAt(na++, m);
          }
        }
      }
    }
    arrows.current.count = na;
    magic.current.count = nm;
    arrows.current.instanceMatrix.needsUpdate = true;
    magic.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <instancedMesh ref={arrows} args={[arrowGeo, undefined, MAX]} frustumCulled={false}>
        <meshBasicMaterial color="#2a1f15" />
      </instancedMesh>
      <instancedMesh ref={magic} args={[orb, undefined, MAX]} frustumCulled={false}>
        <meshBasicMaterial color="#9fd0ff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Strategy-style camera: wheel zooms, right drag turns, left drag on empty ground pans. */
export function BattleCamera({ size, busy }: { size: [number, number]; busy: MutableRefObject<boolean> }) {
  const { camera, gl } = useThree();
  const st = useRef({ tx: 0, tz: 6, dist: 125, yaw: 0, pitch: 0.95 });
  useEffect(() => {
    const el = gl.domElement;
    let mode: "pan" | "turn" | null = null, lx = 0, ly = 0;
    const down = (e: PointerEvent) => { mode = e.button === 2 ? "turn" : e.button === 0 || e.button === 1 ? "pan" : null; lx = e.clientX; ly = e.clientY; };
    const move = (e: PointerEvent) => {
      if (!mode || busy.current) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      const s = st.current;
      if (mode === "turn") { s.yaw -= dx * 0.005; s.pitch = Math.min(1.35, Math.max(0.45, s.pitch + dy * 0.004)); }
      else {
        const k = s.dist / 600;
        const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        s.tx -= (dx * c + dy * sn) * k;
        s.tz -= (-dx * sn + dy * c) * k;
        s.tx = Math.max(-size[0] / 2, Math.min(size[0] / 2, s.tx));
        s.tz = Math.max(-size[1] / 2, Math.min(size[1] / 2, s.tz));
      }
    };
    const up = () => { mode = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); st.current.dist = Math.min(220, Math.max(28, st.current.dist * (1 + Math.sign(e.deltaY) * 0.1))); };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
    };
  }, [gl, busy, size]);
  useFrame(() => {
    const s = st.current;
    const c = Math.cos(s.pitch);
    camera.position.set(s.tx + Math.sin(s.yaw) * s.dist * c, s.dist * Math.sin(s.pitch), s.tz + Math.cos(s.yaw) * s.dist * c);
    camera.lookAt(s.tx, 0, s.tz);
  });
  return null;
}

export function SceneSetting({ site }: { site: BattleSiteDef }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const l = sun.current!;
    l.shadow.mapSize.set(2048, 2048);
    Object.assign(l.shadow.camera, { left: -110, right: 110, top: 90, bottom: -90, near: 10, far: 400 });
    l.shadow.bias = -0.0008;
    l.shadow.camera.updateProjectionMatrix();
  }, []);
  return (
    <>
      <color attach="background" args={["#a9a89c"]} />
      <fog attach="fog" args={["#a9a89c", 170, 340]} />
      <hemisphereLight args={["#dfe4ef", "#4a3a26", 1.0]} />
      <directionalLight ref={sun} position={[-90, 110, -70]} intensity={2.4} color="#ffd9a0" castShadow />
      <Water site={site} />
      <Buildings site={site} />
    </>
  );
}

export { Terrain, Trees, Zones };

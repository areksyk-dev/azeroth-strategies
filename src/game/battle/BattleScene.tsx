import { isBossCompany } from "../../core/sim/foes";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import type { CompanyDef } from "../../core/data/types";
import { cellAt, groundAt, siteGround, siteHeight, type BattleSiteDef, type Field, type SiteFeature } from "../../core/battle/field";
import type { Vec2 } from "../../core/data/types";
import { distToRingEdge } from "../../core/geo/geometry";
import { clearLine, nearestWalkable, walkStep, walkable } from "../../core/battle/paths";
import { STATE_CODE, zoneRect, type BattleResult, type Edge, type Frame, type Placement, type Shot } from "../../core/battle/sim";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MOUNTED, kitMesh, kitModel, loadKit, setFrame, variantOf, type Clip, type Kit, type KitModel, type Variant } from "./kit";
import { cavModel, loadCav, type Cav } from "./cavalry";
import { buildVillage, loadVillage, planHouse, type VillageKit } from "./village";
import { buildFortress } from "./fortress";
import { NATURE, loadNature, type NatureKit } from "./nature";
import { ZONE_LOOKS, col, repaintLeaves, zoneLook } from "./looks";
import { HDEffects, HDSky, groundDetail, useHD } from "./hd";
import { engineAhead, engineGap, engineKind, engineModel, engineMotion, enginesPerCompany, type EngineKind } from "./engines";
import { formation, formationSpacing, lookOf, newPose, posePose, rigParts, type Action, type Look, type PartDef } from "./figures";

/** One company on the field, as the view needs it. */
export interface ViewRegiment { side: 0 | 1; company: CompanyDef; men: number; /** Drawn as outlaws (hooded cut-throats) rather than a realm's troops. */ outlaw?: boolean }

/** Shared, frame-rate state: written by the HUD and the scene without re-rendering React. */
export interface Playback {
  t: number;
  playing: boolean;
  speed: number;
}

export const TICKS_PER_SECOND = 8;

/** Height of the ground surface: smooth hills, river beds and shallows; soldiers on the bridge walk on its deck. */
export function surfaceY(site: BattleSiteDef, x: number, y: number) {
  const h = terrainY(site, x, y);
  for (const f of site.features) if (f.kind === "bridge" && Math.hypot(x - f.at[0], y - f.at[1]) < f.r && siteGround(site, [x, y]) === "bridge") return Math.max(h, 0.75);
  return h;
}

function distSeg(px: number, py: number, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
const distPath = (px: number, py: number, path: Vec2[]) => {
  let d = Infinity;
  for (let i = 1; i < path.length; i++) d = Math.min(d, distSeg(px, py, path[i - 1], path[i]));
  return d;
};
const smooth = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function inPoly(x: number, y: number, poly: Vec2[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Bare terrain height, rounded off at the river banks (no steps). */
export function terrainY(site: BattleSiteDef, x: number, y: number) {
  // Hills sink to the valley floor near a river, so the water always fills its bed.
  let valley = 1;
  for (const f of site.features) {
    if (f.kind === "river") valley = Math.min(valley, smooth(f.width / 2 + 2, f.width / 2 + 30, distPath(x, y, f.path)));
    if (f.kind === "sea") valley = Math.min(valley, smooth(0, 30, inPoly(x, y, f.poly) ? 0 : distToRingEdge([x, y], f.poly)));
  }
  let h = siteHeight(site, [x, y]) * valley + (vnoise(x * 0.05, y * 0.05) - 0.5) * 0.9;
  for (const f of site.features) if (f.kind === "river") {
    const d = distPath(x, y, f.path);
    let depth = 2.4 * smooth(f.width / 2 + 3, f.width / 2 - 1.5, d);
    for (const g of site.features) if (g.kind === "ford") depth *= 0.35 + 0.65 * smooth(g.r * 0.6, g.r * 1.4, Math.hypot(x - g.at[0], y - g.at[1]));
    h -= depth;
  }
  // Lakes and the sea: the floor falls away from a sandy shore.
  for (const f of site.features) if (f.kind === "sea") {
    const d = distToRingEdge([x, y], f.poly) * (inPoly(x, y, f.poly) ? 1 : -1);
    h -= 3.2 * smooth(-3, 10, d);
  }
  return h;
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) => vnoise(x, y) * 0.5 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.2;

const PAL = {
  grass: new THREE.Color("#6f8a3e"), grassDry: new THREE.Color("#a29a55"), grassDeep: new THREE.Color("#4f6a2e"), forest: new THREE.Color("#3f4f26"),
  road: new THREE.Color("#8a6b48"), roadEdge: new THREE.Color("#7a6a44"), mud: new THREE.Color("#5d5236"), bed: new THREE.Color("#4a4d3c"),
  rock: new THREE.Color("#8d8a7a"), snow: new THREE.Color("#eef1f4"), farm: new THREE.Color("#c2a54e"), farmGreen: new THREE.Color("#8a9a3e"), outside: new THREE.Color("#55653a"),
  paving: new THREE.Color("#8b8a84"), sand: new THREE.Color("#c2b080"), ash: new THREE.Color("#4e4844"),
};

/** How a terrain's ground looks: rock colour, dry or burnt grass, snow line (metres). */
const TERRAIN_LOOK: Record<string, { rock: THREE.Color; dry?: THREE.Color; dryAmount: number; snow?: number }> = {
  default: { rock: new THREE.Color("#8d8a7a"), dryAmount: 0 },
  peaks: { rock: new THREE.Color("#8a8984"), dryAmount: 0, snow: 36 },
  mountains: { rock: new THREE.Color("#8a8984"), dryAmount: 0, snow: 40 },
  redridge: { rock: new THREE.Color("#9a5a3c"), dry: new THREE.Color("#a08a4e"), dryAmount: 0.3 },
  barren: { rock: new THREE.Color("#94704c"), dry: new THREE.Color("#a98f5c"), dryAmount: 0.55 },
  blasted: { rock: new THREE.Color("#8a4a32"), dry: new THREE.Color("#9a6a44"), dryAmount: 0.7 },
  volcanic: { rock: new THREE.Color("#3b3532"), dry: new THREE.Color("#5a4a3a"), dryAmount: 0.75 },
};

/** Ground colour at a point: meadow patches, dirt roads with soft verges, muddy banks, crop fields. */
function groundColor(site: BattleSiteDef, field: Field, x: number, y: number, c: THREE.Color) {
  const Z = zoneLook(site);
  const n = fbm(x * 0.03, y * 0.03);
  c.copy(col(Z.grass)).lerp(col(Z.grassDry), smooth(0.45, 0.75, n)).lerp(col(Z.grassDeep), smooth(0.5, 0.2, fbm(x * 0.02 + 7, y * 0.02 + 3)) * 0.8);
  const inside = x >= 0 && y >= 0 && x <= site.size[0] && y <= site.size[1];
  const cx = Math.min(site.size[0] - 0.01, Math.max(0, x)), cy = Math.min(site.size[1] - 0.01, Math.max(0, y));
  if (groundAt(field, cx, cy) === "forest") c.lerp(col(Z.forest), 0.75);
  const look = TERRAIN_LOOK[site.terrain ?? ""] ?? TERRAIN_LOOK.default;
  // The terrain's dry grass only where the zone has no palette of its own.
  if (look.dry && Z === ZONE_LOOKS["elwynn forest"]) c.lerp(look.dry, look.dryAmount);
  const h = siteHeight(site, [x, y]);
  if (h > 6) c.lerp(look.rock, smooth(6, 16, h) * 0.45 * smooth(0.4, 0.7, fbm(x * 0.08, y * 0.08)));
  if (h > 10) {
    // Bare rock on steep mountain sides, snow on the high peaks.
    const slope = Math.hypot(siteHeight(site, [x + 1.5, y]) - siteHeight(site, [x - 1.5, y]), siteHeight(site, [x, y + 1.5]) - siteHeight(site, [x, y - 1.5])) / 3;
    c.lerp(look.rock, smooth(0.35, 0.8, slope) * smooth(10, 18, h) * (0.75 + fbm(x * 0.12, y * 0.12) * 0.25));
    if (look.snow) c.lerp(PAL.snow, smooth(look.snow, look.snow + 8, h + (fbm(x * 0.07, y * 0.07) - 0.5) * 10) * (1 - smooth(0.9, 1.4, slope) * 0.6));
  }
  for (const f of site.features) {
    if (f.kind === "farm" && inPoly(x, y, f.poly)) {
      const rows = Math.sin((x * 0.8 + y * 0.35)) > 0 ? 1 : 0.82;
      c.copy(f.poly[0][0] % 2 < 1 ? PAL.farm : PAL.farmGreen).multiplyScalar(rows);
    }
    if (f.kind === "road") {
      const d = distPath(x, y, f.path);
      c.lerp(PAL.roadEdge, smooth(f.width / 2 + 2.5, f.width / 2, d) * 0.5);
      c.lerp(Z.embers ? PAL.ash : PAL.road, smooth(f.width / 2 + 0.3, f.width / 2 - 1.2, d) * (0.85 + fbm(x * 0.4, y * 0.4) * 0.15));
    }
    if (f.kind === "sea") {
      const d = distToRingEdge([x, y], f.poly) * (inPoly(x, y, f.poly) ? 1 : -1);
      c.lerp(PAL.sand, smooth(-6, -1, d) * 0.75).lerp(PAL.bed, smooth(0, 4, d));
    }
    if (f.kind === "river") {
      const d = distPath(x, y, f.path);
      if (f.lava && Z.embers) {
        // Crusted black banks glowing red at the edge of the flow.
        c.lerp(col(Z.embers), smooth(f.width / 2 + 3.5, f.width / 2, d) * 0.85);
        continue;
      }
      c.lerp(PAL.mud, smooth(f.width / 2 + 4, f.width / 2 + 0.5, d) * 0.8);
      c.lerp(PAL.bed, smooth(f.width / 2, f.width / 2 - 2, d));
    }
  }
  // Ember cracks in the burnt ground.
  if (Z.embers) c.lerp(col(Z.embers), smooth(0.485, 0.5, 0.5 - Math.abs(fbm(x * 0.07 + 3, y * 0.07) - 0.5)) * 0.35);
  // Cobbled streets and squares inside town walls.
  // Trodden earth inside a palisade or a ring of stakes.
  if (inside && field.walled[cellAt(field, cx, cy)] && groundAt(field, cx, cy) !== "forest") {
    if (site.features.some((f) => f.kind === "walls" && !f.wood)) c.copy(PAL.paving).multiplyScalar(0.88 + fbm(x * 0.6, y * 0.6) * 0.24);
    else c.lerp(PAL.road, 0.55 + fbm(x * 0.2, y * 0.2) * 0.2);
  }
  if (!inside) c.lerp(PAL.outside, Z === ZONE_LOOKS["elwynn forest"] ? 0.35 : 0.12);
  c.offsetHSL(0, 0, (hash(x * 1.3, y * 1.7) - 0.5) * 0.035);
}

function Terrain({ field, onPoint, boundary, tint }: {
  field: Field;
  onPoint?: (p: Placement | null, e: ThreeEvent<PointerEvent>) => void;
  boundary?: Vec2[][];
  tint?: string;
}) {
  const { site } = field;
  const [W, H] = site.size;
  const geo = useMemo(() => {
    const padding = boundary ? 42 : 160;
    const step = boundary ? 2.5 : 1.25;
    const g = new THREE.PlaneGeometry(W + padding, H + padding, Math.round((W + padding) / step), Math.round((H + padding) / step));
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const shade = tint ? new THREE.Color(tint) : null;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + W / 2, y = pos.getZ(i) + H / 2;
      pos.setY(i, terrainY(site, x, y));
      groundColor(site, field, x, y, c);
      if (shade) c.lerp(shade, 0.52);
      if (boundary && !boundary.some((ring) => inPoly(x, y, ring))) {
        const distance = Math.min(...boundary.map((ring) => distToRingEdge([x, y], ring)));
        const edge = smooth(0, 7, distance);
        c.lerp(PAL.outside, 0.65 * edge).multiplyScalar(1 - 0.48 * edge);
      }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [field, site, W, H, boundary, tint]);
  useEffect(() => () => geo.dispose(), [geo]);
  const toField = (p: THREE.Vector3): Placement => ({ x: p.x + W / 2, y: p.z + H / 2 });
  const hd = useHD();
  const mat = useMemo(() => {
    if (!hd) return null;
    const d = groundDetail();
    const pad = boundary ? 42 : 160;
    const rep = new THREE.Vector2((W + pad) / 9, (H + pad) / 9);
    const map = d.map.clone(), normal = d.normal.clone();
    map.repeat.copy(rep); normal.repeat.copy(rep);
    map.needsUpdate = normal.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map, normalMap: normal, normalScale: new THREE.Vector2(0.9, 0.9) });
  }, [hd, W, H, boundary]);
  useEffect(() => () => mat?.dispose(), [mat]);
  return (
    <mesh geometry={geo} receiveShadow {...(mat ? { material: mat } : {})}
      onPointerMove={onPoint && ((e) => onPoint(toField(e.point), e))}
      onPointerDown={onPoint && ((e) => onPoint(toField(e.point), e))}
      onPointerLeave={onPoint && ((e) => onPoint(null, e))}>
      {!mat && <meshStandardMaterial vertexColors roughness={0.97} />}
    </mesh>
  );
}

function Water({ site }: { site: BattleSiteDef }) {
  const [W, H] = site.size;
  const water = zoneLook(site).water;
  const mat = useMemo(() => water.lava
    ? new THREE.MeshStandardMaterial({ color: "#ffffff", map: lavaTexture(), emissive: "#ffffff", emissiveMap: lavaTexture(), emissiveIntensity: 0.9, roughness: 0.7 })
    : new THREE.MeshPhongMaterial({ color: water.color, specular: "#2a3a40", shininess: 40, transparent: true, opacity: 0.92 }), [water]);
  useEffect(() => () => mat.dispose(), [mat]);
  const base = useMemo(() => { const hsl = { h: 0, s: 0, l: 0 }; new THREE.Color(water.color).getHSL(hsl); return hsl; }, [water]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // Water shimmers; lava throbs.
    if (water.lava) {
      (mat as THREE.MeshStandardMaterial).emissiveIntensity = 1.1 + Math.sin(t * 1.3) * 0.15 + Math.sin(t * 3.1) * 0.06;
      // The crust drifts slowly downstream.
      lavaTexture().offset.set(t * 0.004, t * 0.002);
    }
    else (mat as THREE.MeshPhongMaterial).color.setHSL(base.h, base.s, base.l + Math.sin(t * 0.6) * 0.006);
  });
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.9, 0]} material={mat} receiveShadow>
      <planeGeometry args={[W + 160, H + 160]} />
    </mesh>
  );
}

let lavaTex: THREE.CanvasTexture | null = null;
/** Molten rock: black crust plates floating on glowing orange cracks (tiles every 12 m). */
function lavaTexture() {
  if (lavaTex) return lavaTex;
  const N = 256, canvas = document.createElement("canvas");
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const hot = new THREE.Color("#ffb03a"), mid = new THREE.Color("#e8440c"), crust = new THREE.Color("#1a0a06"), c = new THREE.Color();
  // Tileable noise: sample on a torus so the edges meet.
  const tile = (x: number, y: number, f: number) => {
    const a = (x / N) * Math.PI * 2, b = (y / N) * Math.PI * 2;
    return vnoise(Math.cos(a) * f + 40, Math.sin(a) * f + Math.cos(b) * f * 0.7) * 0.5 + vnoise(Math.sin(b) * f + 9, Math.cos(b) * f + Math.sin(a) * f * 0.7) * 0.5;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const n = tile(x, y, 3) * 0.65 + tile(x, y, 9) * 0.35;
    const vein = 1 - Math.min(1, Math.abs(n - 0.5) * 9);
    c.copy(crust).lerp(mid, smooth(0.25, 0.7, vein)).lerp(hot, smooth(0.75, 1, vein));
    const i = (y * N + x) * 4;
    img.data[i] = c.r * 255; img.data[i + 1] = c.g * 255; img.data[i + 2] = c.b * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  lavaTex = new THREE.CanvasTexture(canvas);
  lavaTex.colorSpace = THREE.SRGBColorSpace;
  lavaTex.wrapS = lavaTex.wrapT = THREE.RepeatWrapping;
  lavaTex.repeat.set(40, 34);
  return lavaTex;
}

/** Instanced scatter: one InstancedMesh per geometry, matrices and colours from `spots`. */
function Scatter({ geo, spots, material, shadow = true }: { geo: THREE.BufferGeometry; spots: { m: THREE.Matrix4; c?: THREE.Color }[]; material: THREE.Material; shadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = ref.current!;
    spots.forEach((s, i) => { mesh.setMatrixAt(i, s.m); if (s.c) mesh.setColorAt(i, s.c); });
    mesh.count = spots.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spots]);
  return <instancedMesh ref={ref} args={[geo, material, Math.max(1, spots.length)]} castShadow={shadow} receiveShadow />;
}

const place = (x: number, y: number, z: number, ry: number, s: number, sy = s) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, sy, s));

function Trees({ field, boundary }: { field: Field; boundary?: Vec2[][] }) {
  const { site } = field;
  const [W, H] = site.size;
  const geos = useMemo(() => {
    const trunk = new THREE.CylinderGeometry(0.25, 0.4, 3.2, 6); trunk.translate(0, 1.6, 0);
    const pine = mergeGeometries([
      new THREE.ConeGeometry(2.6, 4.2, 7).translate(0, 4.2, 0).toNonIndexed(),
      new THREE.ConeGeometry(2.1, 3.6, 7).translate(0, 6.2, 0).toNonIndexed(),
      new THREE.ConeGeometry(1.4, 3.0, 7).translate(0, 8.0, 0).toNonIndexed(),
    ])!;
    const oak = mergeGeometries([
      new THREE.IcosahedronGeometry(2.6, 1).translate(0, 5.4, 0),
      new THREE.IcosahedronGeometry(2.0, 1).translate(1.6, 4.6, 0.6),
      new THREE.IcosahedronGeometry(1.9, 1).translate(-1.4, 4.8, -0.8),
      new THREE.IcosahedronGeometry(1.7, 1).translate(0.2, 6.8, -0.4),
    ])!;
    return { trunk, pine, oak };
  }, []);
  const [nature, setNature] = useState<NatureKit | null>(null);
  useEffect(() => { let live = true; loadNature().then((k) => live && setNature(k)).catch((err) => console.warn("nature kit", err)); return () => { live = false; }; }, []);
  const spots = useMemo(() => {
    const trunk: { m: THREE.Matrix4 }[] = [], pine: { m: THREE.Matrix4; c: THREE.Color }[] = [], oak: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    /** With the nature kit: spots by model. */
    const models = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>();
    const Z = zoneLook(site);
    const T = Z.trees;
    const pick = (list: readonly string[], k: number) => list[Math.min(list.length - 1, Math.floor(k * list.length))];
    const add = (x: number, y: number, s: number, isPine: boolean, lone = false) => {
      if (boundary && !boundary.some((ring) => inPoly(x, y, ring))) return;
      // No trees in town streets: only in a walled garden.
      if (x >= 0 && y >= 0 && x < W && y < H && field.walled[cellAt(field, x, y)] && groundAt(field, x, y) !== "forest") return;
      if (nature) {
        const k = hash(x * 1.3, y * 0.7), roll = hash(y * 0.9, x * 1.1);
        // The zone's mix of trees, by weight; a slot meant for a pine stays one where pines grow.
        const total = T.broadleaf + T.pine + T.birch + T.dead;
        if (!total) return;
        let r = roll * total;
        const kindOf = isPine && T.pine > 0 && roll > T.dead / total ? "pine"
          : (r -= T.dead) < 0 ? "dead" : (r -= T.pine) < 0 ? "pine" : (r -= T.birch) < 0 ? "birch" : "broadleaf";
        const dead = kindOf === "dead";
        const name = pick(NATURE[kindOf === "birch" && !lone ? "broadleaf" : kindOf], k);
        const sc = s * (name.startsWith("Pine") ? 2.6 : 2.4);
        const m = place(x - W / 2, terrainY(site, x, y) - 0.2, y - H / 2, hash(x, y) * 6, sc, sc * (0.9 + hash(y, x) * 0.25));
        // Charred black trunks in the burnt lands.
        const c = dead && Z.embers ? new THREE.Color().setHSL(0.05, 0.1, 0.22 + hash(y, 5) * 0.1) : new THREE.Color().setHSL(0.2 + hash(x, 5) * 0.08, 0.25, 0.86 + hash(y, 5) * 0.14);
        (models.get(name) ?? models.set(name, []).get(name)!).push({ m, c });
        return;
      }
      const m = place(x - W / 2, terrainY(site, x, y) - 0.3, y - H / 2, hash(x, y) * 6, s, s * (0.85 + hash(y, x) * 0.35));
      trunk.push({ m });
      const c = new THREE.Color();
      if (isPine) { c.setHSL(0.28 + hash(x, 9) * 0.05, 0.3, 0.18 + hash(y, 9) * 0.06); pine.push({ m, c }); }
      else { c.setHSL(0.17 + hash(x, 8) * 0.07, 0.36, 0.24 + hash(y, 8) * 0.08); oak.push({ m, c }); }
    };
    for (let y = 2; y < H; y += 4.2) for (let x = 2; x < W; x += 4.2) {
      const jx = x + (hash(x, y) - 0.5) * 3.4, jy = y + (hash(y, x) - 0.5) * 3.4;
      if (jx < 0 || jy < 0 || jx >= W || jy >= H || groundAt(field, jx, jy) !== "forest") continue;
      add(jx, jy, 0.8 + hash(jx, 3) * 0.55, hash(jx, jy) < 0.45);
    }
    // Lone trees and hedgerows dot the open ground (looks only, the battle ignores them).
    for (let i = 0; i < Z.lone; i++) {
      const x = hash(i, 11) * W, y = hash(i, 12) * H;
      if (groundAt(field, x, y) !== "open" || site.features.some((f) => f.kind === "farm" && inPoly(x, y, f.poly))) continue;
      add(x, y, 0.9 + hash(i, 13) * 0.4, false, true);
    }
    // Mountain flanks: pines climb the slopes, boulders lie on the crags.
    for (let i = 0; site.features.some((f) => f.kind === "ridge") && i < 900; i++) {
      const x = -60 + hash(i, 31) * (W + 120), y = -60 + hash(i, 32) * (H + 120);
      const h = siteHeight(site, [x, y]);
      if (h < 5 || h > 30 + hash(i, 33) * 10) continue;
      const inside = x >= 0 && y >= 0 && x < W && y < H;
      const g = inside ? siteGround(site, [x, y]) : "hill";
      if (g === "rock" || g === "water" || g === "road" || g === "building") continue;
      if (hash(x * 0.05, y * 0.05) < 0.45) continue;
      add(x, y, 0.75 + hash(i, 34) * 0.4, true);
    }
    for (let i = 0; nature && i < 500; i++) {
      const x = hash(i, 41) * W, y = hash(i, 42) * H;
      if (siteGround(site, [x, y]) !== "rock" || hash(i, 43) < 0.55) continue;
      const k = hash(i, 44);
      const c = col(Z.stone).clone().multiplyScalar(0.85 + hash(i, 45) * 0.3);
      const name = pick(NATURE.rock, k);
      (models.get(name) ?? models.set(name, []).get(name)!).push({ m: place(x - W / 2, terrainY(site, x, y) - 0.4, y - H / 2, hash(i, 46) * 6, 3 + k * 4), c });
    }
    // Bushes and mossy rocks along forest edges and by the lone trees.
    for (let i = 0; nature && i < 260 * Math.max(1, Z.bushes); i++) {
      const x = hash(i, 21) * W, y = hash(i, 22) * H;
      const g = siteGround(site, [x, y]);
      if (g === "water" || g === "ford" || g === "road" || g === "building" || g === "bridge" || g === "wall" || field.walled[cellAt(field, x, y)] || site.features.some((f) => f.kind === "farm" && inPoly(x, y, f.poly))) continue;
      if (boundary && !boundary.some((ring) => inPoly(x, y, ring))) continue;
      const k = hash(i, 23);
      if (k < 0.6 && hash(i, 27) > Z.bushes) continue;
      const name = k < 0.6 ? pick(NATURE.bush, k / 0.6) : pick(NATURE.rock, (k - 0.6) / 0.4);
      const sc = k < 0.6 ? 1.3 + hash(i, 24) * 0.8 : 0.9 + hash(i, 24) * 0.7;
      const c = k < 0.6 ? new THREE.Color().setHSL(0.1, 0.1, 0.85 + hash(i, 25) * 0.15) : col(Z.stone).clone().multiplyScalar(1.1 + hash(i, 25) * 0.2);
      (models.get(name) ?? models.set(name, []).get(name)!).push({ m: place(x - W / 2, terrainY(site, x, y) - 0.1, y - H / 2, hash(i, 26) * 6, sc), c });
    }
    // Woods beyond the field so it never ends at a hard edge.
    for (let i = 0; !boundary && i < 1400; i++) {
      const a = hash(i, 1) * Math.PI * 2, d = 8 + hash(i, 2) * 70;
      const x = W / 2 + Math.cos(a) * (W / 2 + d), y = H / 2 + Math.sin(a) * (H / 2 + d);
      if (x > -2 && y > -2 && x < W + 2 && y < H + 2) continue;
      add(x, y, 0.85 + hash(i, 3) * 0.6, hash(i, 4) < 0.55);
    }
    return { trunk, pine, oak, models };
  }, [field, site, W, H, boundary, nature]);
  const mats = useMemo(() => ({
    trunk: new THREE.MeshStandardMaterial({ color: "#4a3524", roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true }),
    kit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
  }), []);
  useEffect(() => () => {
    Object.values(geos).forEach((geometry) => geometry.dispose());
    Object.values(mats).forEach((material) => material.dispose());
  }, [geos, mats]);
  // The zone's leaf colours (autumn Redridge, dark Duskwood...), one hue per model.
  const leaves = zoneLook(site).leaves;
  const leafy = (name: string, geo: THREE.BufferGeometry) => {
    if (!leaves) return geo;
    const i = [...NATURE.broadleaf, ...NATURE.birch, ...NATURE.pine, ...NATURE.bush].indexOf(name as never);
    return i < 0 ? geo : repaintLeaves(geo, leaves.h[i % leaves.h.length], leaves.s, leaves.l);
  };
  if (nature) return (
    <group>
      {[...spots.models].map(([name, list]) => nature.get(name) && <Scatter key={name} geo={leafy(name, nature.get(name)!)} spots={list} material={mats.kit} />)}
    </group>
  );
  return (
    <group>
      <Scatter geo={geos.trunk} spots={spots.trunk} material={mats.trunk} />
      <Scatter geo={geos.pine} spots={spots.pine} material={mats.leaf} />
      <Scatter geo={geos.oak} spots={spots.oak} material={mats.leaf} />
    </group>
  );
}

/** Grass tufts, stones, fences around fields and rows of crops. */
function Decor({ field }: { field: Field }) {
  const { site } = field;
  const [W, H] = site.size;
  const geos = useMemo(() => {
    // A blade is a thin leaning triangle; a tuft is five of them.
    const blade = (rot: number, lean: number, h: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, lean, h, 0.02], 3));
      g.computeVertexNormals();
      return g.rotateY(rot);
    };
    const tuft = mergeGeometries([blade(0, 0.1, 0.55), blade(1.2, -0.15, 0.45), blade(2.4, 0.05, 0.6), blade(3.7, 0.18, 0.4), blade(5.0, -0.08, 0.5)])!;
    const rock = new THREE.DodecahedronGeometry(0.7, 0);
    const post = new THREE.BoxGeometry(0.14, 1.1, 0.14).translate(0, 0.55, 0);
    const rail = new THREE.BoxGeometry(0.06, 0.08, 1).translate(0, 0, 0.5);
    const wheat = new THREE.ConeGeometry(0.35, 1.0, 4).translate(0, 0.5, 0);
    return { tuft, rock, post, rail, wheat };
  }, []);
  const spots = useMemo(() => {
    const tufts: { m: THREE.Matrix4; c: THREE.Color }[] = [], rocks: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const posts: { m: THREE.Matrix4 }[] = [], rails: { m: THREE.Matrix4 }[] = [], wheat: { m: THREE.Matrix4; c: THREE.Color }[] = [];
    const farms = site.features.filter((f) => f.kind === "farm");
    const Z = zoneLook(site);
    for (let i = 0; i < 30000 * Z.tufts; i++) {
      const x = hash(i, 21) * W, y = hash(i, 22) * H;
      const g = groundAt(field, x, y);
      if (g !== "open" && g !== "hill" && g !== "forest") continue;
      if (field.walled[cellAt(field, x, y)] && g !== "forest") continue;
      if (farms.some((f) => inPoly(x, y, f.poly))) continue;
      const c = new THREE.Color().setHSL(Z.tuft[0] + hash(i, 23) * 0.06, Z.tuft[1], Z.tuft[2] + hash(i, 24) * 0.12);
      tufts.push({ m: place(x - W / 2, terrainY(site, x, y) - 0.05, y - H / 2, hash(i, 25) * 6, 0.7 + hash(i, 26) * 0.8), c });
    }
    for (let i = 0; i < 160; i++) {
      const x = hash(i, 31) * W, y = hash(i, 32) * H;
      const g = groundAt(field, x, y);
      if (g === "water" || g === "road" || g === "building" || g === "bridge" || g === "wall" || field.walled[cellAt(field, x, y)]) continue;
      const c = col(Z.stone).clone().multiplyScalar(0.6 + hash(i, 33) * 0.2);
      const s = 0.5 + hash(i, 34) * 1.4;
      rocks.push({ m: place(x - W / 2, terrainY(site, x, y), y - H / 2, hash(i, 35) * 6, s, s * 0.6), c });
    }
    for (const f of farms) {
      const poly = f.poly;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
        for (let d = 0; d < len; d += 3) {
          const x = a[0] + ((b[0] - a[0]) * d) / len, y = a[1] + ((b[1] - a[1]) * d) / len;
          const gy = terrainY(site, x, y);
          posts.push({ m: place(x - W / 2, gy, y - H / 2, yaw, 1) });
          const seg = Math.min(3, len - d);
          for (const ry of [0.45, 0.85]) rails.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x - W / 2, gy + ry, y - H / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, seg)) });
        }
      }
      const ripe = f.poly[0][0] % 2 < 1;
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      for (let y = Math.min(...ys); y < Math.max(...ys); y += 1.6) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.9) {
        if (!inPoly(x, y, poly) || hash(x, y) < 0.25) continue;
        const c = new THREE.Color(ripe ? "#c9a64a" : "#8fa043").offsetHSL(0, 0, (hash(y, x) - 0.5) * 0.08);
        wheat.push({ m: place(x - W / 2, terrainY(site, x, y), y - H / 2, hash(x, 2) * 3, 0.9 + hash(x, y) * 0.3, 0.8 + hash(y, 3) * 0.4), c });
      }
    }
    return { tufts, rocks, posts, rails, wheat };
  }, [field, site, W, H]);
  const mats = useMemo(() => ({
    grass: new THREE.MeshStandardMaterial({ color: "#ffffff", side: THREE.DoubleSide, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, flatShading: true }),
    wood: new THREE.MeshStandardMaterial({ color: "#5a4430", roughness: 1 }),
    wheat: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true }),
  }), []);
  return (
    <group>
      <Scatter geo={geos.tuft} spots={spots.tufts} material={mats.grass} shadow={false} />
      <Scatter geo={geos.rock} spots={spots.rocks} material={mats.rock} />
      <Scatter geo={geos.post} spots={spots.posts} material={mats.wood} />
      <Scatter geo={geos.rail} spots={spots.rails} material={mats.wood} />
      <Scatter geo={geos.wheat} spots={spots.wheat} material={mats.wheat} shadow={false} />
    </group>
  );
}

/** Half-timbered house: stone footing, plaster walls with dark beams, gabled roof, chimney. */
function House({ w, d, seed }: { w: number; d: number; seed: number }) {
  const wallH = 3.4, roofH = 2.6 + hash(seed, 1) * 0.8;
  const roofGeo = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2 - 0.5, 0), new THREE.Vector2(d / 2 + 0.5, 0), new THREE.Vector2(0, roofH)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: w + 0.8, bevelEnabled: false });
    g.translate(0, 0, -(w + 0.8) / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [w, d, roofH]);
  const gableGeo = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, roofH - 0.3)]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: w - 0.02, bevelEnabled: false });
    g.translate(0, 0, -(w - 0.02) / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [w, d, roofH]);
  const roof = ["#7b4a2c", "#8e5a33", "#6d5a45", "#5f4a3a"][Math.floor(hash(seed, 2) * 4)];
  const beams: [number, number, number, number, number, number][] = [];
  for (const side of [-1, 1]) {
    for (let k = -2; k <= 2; k++) beams.push([(k * w) / 5, wallH / 2, side * (d / 2 + 0.03), 0.18, wallH, 0.06]);
    beams.push([0, wallH - 0.1, side * (d / 2 + 0.03), w, 0.18, 0.06]);
    beams.push([0, 1.4, side * (d / 2 + 0.03), w, 0.14, 0.06]);
    for (const k of [-1.5, 1.5]) beams.push([(k * w) / 5, 2.2, side * (d / 2 + 0.06), 0.8, 0.9, 0.06]);
  }
  return (
    <group>
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow><boxGeometry args={[w + 0.3, 0.7, d + 0.3]} /><meshStandardMaterial color="#8a8578" roughness={1} /></mesh>
      <mesh position={[0, wallH / 2 + 0.3, 0]} castShadow receiveShadow><boxGeometry args={[w, wallH, d]} /><meshStandardMaterial color="#ddd1b3" roughness={0.95} /></mesh>
      <mesh geometry={gableGeo} position={[0, wallH + 0.3, 0]} castShadow><meshStandardMaterial color="#d6c9aa" roughness={0.95} /></mesh>
      {beams.map((b, i) => (
        <mesh key={i} position={[b[0], b[1] + 0.3, b[2]]} castShadow>
          <boxGeometry args={[b[3], b[4], b[5]]} />
          <meshStandardMaterial color={i % 7 >= 5 ? "#2a2219" : "#3d2c1d"} roughness={1} />
        </mesh>
      ))}
      <mesh geometry={roofGeo} position={[0, wallH + 0.3, 0]} castShadow receiveShadow><meshStandardMaterial color={roof} roughness={0.9} flatShading /></mesh>
      <mesh position={[w * 0.28, wallH + roofH * 0.75, d * 0.12]} castShadow><boxGeometry args={[0.7, 2.2, 0.7]} /><meshStandardMaterial color="#7a746a" roughness={1} /></mesh>
      <mesh position={[0, 1.4, d / 2 + 0.05]}><boxGeometry args={[1.0, 1.9, 0.06]} /><meshStandardMaterial color="#3a2818" /></mesh>
    </group>
  );
}

function Buildings({ site }: { site: BattleSiteDef }) {
  const [W, H] = site.size;
  const [village, setVillage] = useState<VillageKit | null>(null);
  useEffect(() => { let live = true; loadVillage().then((v) => live && setVillage(v)).catch((err) => console.warn("village kit", err)); return () => { live = false; }; }, []);
  /** Ground under a house: its lowest corner, so no wall floats. */
  const footing = (f: { at: [number, number]; size: [number, number] }) => Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => terrainY(site, f.at[0] + a * f.size[0] / 2, f.at[1] + b * f.size[1] / 2)));
  // The whole village from the kit, merged by material; the simple houses stand in while it loads.
  const meshes = useMemo(() => {
    if (!village) return null;
    // Orc, ogre and troll houses are huts, built with the landmarks; the kit builds the rest.
    const huts = site.culture === "orc" || site.culture === "troll";
    const list = site.features.filter((f): f is Extract<SiteFeature, { kind: "building" }> => f.kind === "building" && !f.style && !huts);
    const town = !!site.town;
    const houses = list.map((f, i) => ({
      plan: planHouse(i * 7 + site.id.length * 13 + 1, f.size[0], f.size[1], { stone: town ? 0.85 : 0.45, upper: town ? 0.85 : 0.35 }).parts,
      at: new THREE.Matrix4().compose(new THREE.Vector3(f.at[0] - W / 2, footing(f) - 0.15, f.at[1] - H / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -(f.rot ?? 0)), new THREE.Vector3(1, 1, 1)),
    }));
    // Great towns roof with blue slate; villages with red clay tiles.
    const capital = site.features.some((f) => f.kind === "walls" && f.width >= 6);
    return [
      ...buildVillage(village, houses, site.culture === "goblin" ? { roof: "#b0603a", plaster: "#c9a57a" } : site.culture === "dwarf" ? { roof: "#8a8a92", plaster: "#b8b0a0", slate: true } : town ? { roof: "#98acd8", plaster: "#f4f1ea", slate: true } : { roof: "#ffffff", plaster: "#fffaf0" }),
      // Walls, towers, keep and cathedral: white stone in the capital, grey in the border keeps.
      ...buildFortress(site, village, (x, y) => terrainY(site, x, y), capital ? { stone: "#ffffff", roof: "#6f8cc8" } : { stone: "#c4beb4", roof: "#62728f" }),
    ];
  }, [village, site]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => meshes?.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }), [meshes]);
  return (
    <group>
      {meshes?.map((m) => <primitive key={m.name} object={m} />)}
      {site.features.map((f, i) => {
        if (f.kind === "building") {
          if (meshes || f.style || site.culture === "orc" || site.culture === "troll") return null;
          const y = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => terrainY(site, f.at[0] + a * f.size[0] / 2, f.at[1] + b * f.size[1] / 2)));
          return (
            <group key={i} position={[f.at[0] - W / 2, y - 0.2, f.at[1] - H / 2]} rotation={[0, -(f.rot ?? 0), 0]}>
              <House w={f.size[0]} d={f.size[1]} seed={i} />
            </group>
          );
        }
        if (f.kind === "bridge") {
          // Stone bridge along the road (east-west) with low parapets.
          const len = f.r * 2 + 8;
          return (
            <group key={i} position={[f.at[0] - W / 2, 0, f.at[1] - H / 2]}>
              <mesh position={[0, 0.3, 0]} castShadow receiveShadow><boxGeometry args={[len, 0.9, 9]} /><meshStandardMaterial color="#8f8676" roughness={1} /></mesh>
              <mesh position={[0, 0.78, 0]} receiveShadow><boxGeometry args={[len, 0.06, 7.6]} /><meshStandardMaterial color="#7f6a4e" roughness={1} /></mesh>
              {[-4.2, 4.2].map((z) => (
                <mesh key={z} position={[0, 1.0, z]} castShadow><boxGeometry args={[len, 0.5, 0.45]} /><meshStandardMaterial color="#a39a88" roughness={1} /></mesh>
              ))}
              {[-len / 4, len / 4].map((x) => (
                <mesh key={x} position={[x, -0.8, 0]} castShadow><boxGeometry args={[2, 2, 9.2]} /><meshStandardMaterial color="#857c6d" roughness={1} /></mesh>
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

interface Soldier {
  reg: number;
  /** Index within its company (fixed): alive soldiers fill the formation in this order. */
  k: number;
  /** Small personal offset, so ranks are never ruler-straight. */
  jx: number;
  jz: number;
  /** Walks a little faster or slower than the rest. */
  pace: number;
  /** Order of falling: soldiers with rank >= men alive are dead. */
  rank: number;
  phase: number;
  x: number;
  z: number;
  yaw: number;
  placed: boolean;
  /** Men differ a little in height. */
  size: number;
  /** Clock time when it fell, or -1 while alive. */
  diedAt: number;
  fallYaw: number;
}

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

const angleTo = (from: number, to: number, step: number) => {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + Math.max(-step, Math.min(step, d));
};

/** Which baked clip shows a company's action. */
function kitClip(act: Action, variant: Variant, cue: number, k: number): Clip | string {
  if (MOUNTED.has(variant)) {
    if (act === "walk" || act === "run") return "walk";
    if (act === "strike") return "strike";
    if (act === "shoot") return cue >= 0 && cue < 0.5 ? "shoot" : "aim";
    return "idle";
  }
  if (variant === "crew") {
    if (act === "shoot") return k % 3 === 0 ? "work" : k % 3 === 1 ? "fix" : "idle";
    if (act === "walk" || act === "run") return act;
    return act === "strike" ? "strike" : "idle";
  }
  switch (act) {
    case "walk": return "walk";
    case "run": return "run";
    case "strike": return "strike";
    case "shoot": return cue >= 0 && cue < 0.5 ? "shoot" : "aim";
    case "cast": return "cast";
    case "bless": return "bless";
    default: return variant === "footman" || variant === "guard" ? "guard" : "idle";
  }
}

/** A single boss is one figure, a head above everybody, however many "wounds" the simulation counts. */
const BOSS_SIZE = 2.6;
const figures = (r: ViewRegiment, men: number) => (isBossCompany(r.company.id) ? Math.min(1, Math.ceil(men - 0.5)) : men);

export function Regiments({ field, regs, placements, result, play, own, onGrab, onHover }: {
  field: Field;
  regs: ViewRegiment[];
  placements: Placement[];
  result: BattleResult | null;
  play: MutableRefObject<Playback>;
  own: 0 | 1;
  onGrab: (i: number) => void;
  onHover: (i: number | null) => void;
}) {
  const site = field.site;
  const [W, H] = site.size;
  /** Exact ground (the 4 m grid is too coarse at a bridge's edge). */
  const ground = (x: number, z: number) => surfaceY(site, Math.max(0, Math.min(W - 0.01, x)), Math.max(0, Math.min(H - 0.01, z)));
  const looks = useMemo(() => regs.map((r) => lookOf(r.company)), [regs]);
  const [kit, setKit] = useState<Kit | null>(null);
  const [cav, setCav] = useState<Cav | null>(null);
  useEffect(() => {
    let live = true;
    loadKit().then((k) => {
      if (!live) return;
      setKit(k);
      return loadCav(k).then((c) => live && setCav(c));
    }).catch((err) => console.warn("soldier models", err));
    return () => { live = false; };
  }, []);
  /** Each company is drawn by a group: an animated model in its army colour, or the limb rig. */
  const groupOf = useMemo(() => regs.map((r, i) => {
    const v = kit ? variantOf(r.company, looks[i], !!r.outlaw) : null;
    return v && (cav || !MOUNTED.has(v)) ? `${v}:${r.side}` : looks[i];
  }), [regs, looks, kit, cav]);
  const kinds = useMemo(() => [...new Set(groupOf)], [groupOf]);
  const rigKinds = useMemo(() => kinds.filter((k) => !k.includes(":")) as Look[], [kinds]);
  const parts = useMemo(() => Object.fromEntries(rigKinds.map((k) => [k, rigParts(k)])) as Record<Look, PartDef[]>, [rigKinds]);
  const soldiers = useMemo(() => {
    const out = {} as Record<string, Soldier[]>;
    regs.forEach((r, i) => {
      const slots = formation(looks[i], figures(r, r.men));
      const order = slots.map((_, k) => k).sort((a, b) => hash(i * 31 + a, 5) - hash(i * 31 + b, 5));
      const rank: number[] = new Array(slots.length);
      order.forEach((k, n) => (rank[k] = n));
      slots.forEach((_, k) => (out[groupOf[i]] ??= []).push({ reg: i, k, jx: (hash(k, i + 7) - 0.5) * 0.4, jz: (hash(i + 3, k) - 0.5) * 0.45, pace: 0.85 + hash(k * 3, i) * 0.3, rank: rank[k], phase: hash(i, k) * 10, size: isBossCompany(r.company.id) ? BOSS_SIZE : 0.94 + hash(k * 7, i + 1) * 0.1, x: 0, z: 0, yaw: 0, placed: false, diedAt: -1, fallYaw: (hash(k, i) - 0.5) * 1.2 }));
    });
    return out;
  }, [regs, looks, groupOf]);
  const kitGroups = useMemo(() => {
    if (!kit) return {} as Record<string, { model: KitModel; mesh: THREE.InstancedMesh; anim: THREE.InstancedBufferAttribute; variant: Variant }>;
    return Object.fromEntries(kinds.filter((k) => k.includes(":")).map((k) => {
      const [variant, side] = k.split(":") as [Variant, string];
      const model = MOUNTED.has(variant) ? cavModel(kit, cav!, variant, SIDE_COLOR[+side]) : kitModel(kit, variant, SIDE_COLOR[+side]);
      return [k, { model, variant, ...kitMesh(model, soldiers[k].length) }];
    }));
  }, [kit, cav, kinds, soldiers]);
  useEffect(() => () => { for (const g of Object.values(kitGroups)) { g.mesh.geometry.dispose(); (g.mesh.material as THREE.Material).dispose(); g.mesh.dispose(); } }, [kitGroups]);
  const meshes = useRef<Record<string, (THREE.InstancedMesh | null)[]>>({});
  const flags = useRef<THREE.InstancedMesh>(null);
  const poles = useRef<THREE.InstancedMesh>(null);
  const engineMeshes = useRef<Record<string, { base: THREE.InstancedMesh | null; arm: THREE.InstancedMesh | null }>>({});
  const hits = useRef<(THREE.Mesh | null)[]>([]);
  const frames = useMemo(() => (result ? [result.start, ...result.frames] : []), [result]);
  const shotTimes = useMemo(() => {
    const m = regs.map(() => [] as number[]);
    for (const s of result?.shots ?? []) m[s.from].push(s.t);
    return m;
  }, [regs, result]);
  /** Every engine on the field: its company, its kind and its place in the company's battery. */
  const engineList = useMemo(() => {
    const list: { reg: number; kind: EngineKind; slot: number; of: number }[] = [];
    regs.forEach((r, i) => {
      if (looks[i] !== "crew") return;
      const kind = engineKind(r.company), of = enginesPerCompany(kind);
      for (let slot = 0; slot < of; slot++) list.push({ reg: i, kind, slot, of });
    });
    return list;
  }, [regs, looks]);
  const engineKinds = useMemo(() => [...new Set(engineList.map((e) => e.kind))].map((kind) => ({ kind, model: engineModel(kind), items: engineList.filter((e) => e.kind === kind) })), [engineList]);
  const lastT = useRef(-1);
  const facing = useRef<number[]>([]);
  const narrow = useRef<number[]>([]);
  const lastNarrow = useRef(-1);

  useEffect(() => {
    const c = new THREE.Color();
    for (const k of rigKinds) parts[k].forEach((p, pi) => {
      if (p.paint !== "cloth") return;
      const mesh = meshes.current[k]?.[pi];
      if (!mesh) return;
      soldiers[k].forEach((s, n) => { c.set(SIDE_COLOR[regs[s.reg].side]).offsetHSL(0, 0, (hash(n, 2) - 0.5) * 0.07); mesh.setColorAt(n, c); });
      mesh.instanceColor!.needsUpdate = true;
    });
    regs.forEach((r, i) => flags.current!.setColorAt(i, new THREE.Color(SIDE_COLOR[r.side]).offsetHSL(0, 0.1, 0.05)));
    flags.current!.instanceColor!.needsUpdate = true;
    for (const k of kinds) for (const s of soldiers[k]) { s.diedAt = -1; s.placed = false; }
    lastT.current = -1;
  }, [kinds, rigKinds, parts, soldiers, regs, result]);

  const pose = useMemo(() => newPose(), []);
  const root = useMemo(() => new THREE.Matrix4(), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const hidden = useMemo(() => new THREE.Matrix4().makeTranslation(0, -500, 0), []);
  const scl = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const t = play.current.t;
    if (t < lastT.current) for (const k of kinds) for (const s of soldiers[k]) { s.diedAt = -1; s.placed = false; }
    const dTicks = Math.max(0, t - Math.max(0, lastT.current));
    lastT.current = t;
    const time = clock.elapsedTime;
    const now = regs.map((r, i) => {
      if (!result) return { x: placements[i].x, y: placements[i].y, men: figures(r, r.men), state: 0 };
      const s = sample(frames, t, i);
      return { x: s[0], y: s[1], men: figures(r, s[2]), state: s[4] };
    });
    // Each company faces its nearest standing enemy; a broken one turns its back.
    const face = now.map((a, i) => {
      let best = Infinity, fx = 0, fy = regs[i].side === 0 ? 1 : -1;
      now.forEach((b, j) => {
        if (regs[j].side === regs[i].side || b.state >= STATE_CODE.routing) return;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < best) { best = d; fx = (b.x - a.x) / d; fy = (b.y - a.y) / d; }
      });
      const want = Math.atan2(fx, fy) + (a.state === STATE_CODE.routing ? Math.PI : 0);
      const prev = facing.current[i] ?? want;
      return (facing.current[i] = result ? angleTo(prev, want, delta * 2.5) : want);
    });
    const fighting = now.map((a) => a.state === STATE_CODE.fighting);
    const action = now.map((a, i): Action => {
      const look = looks[i];
      if (a.state === STATE_CODE.routing) return "run";
      if (a.state === STATE_CODE.fighting) return look === "priest" ? "bless" : "strike";
      const shots = shotTimes[i];
      const recent = shots.some((st) => st <= t && t - st < 8);
      if (recent && look === "bow") return "shoot";
      if (recent && look === "mage") return "cast";
      if (look === "priest" && fighting.some((f, j) => f && regs[j].side === regs[i].side && Math.hypot(now[j].x - a.x, now[j].y - a.y) < 18)) return "bless";
      if (a.state === STATE_CODE.moving) return regs[i].company.role === "cavalry" ? "run" : "walk";
      return "idle";
    });
    // Companies squeeze their line through bridges, fords and gaps between houses.
    if (time - lastNarrow.current > 0.3 || !result) {
      lastNarrow.current = time;
      now.forEach((a, i) => {
        const look = looks[i];
        const full = formation(look, Math.max(1, Math.round(a.men))).reduce((m, p) => Math.max(m, p[0]), 0) * 2 + formationSpacing(look);
        const cs = Math.cos(face[i]), sn = Math.sin(face[i]);
        let width = full;
        for (const ahead of a.state === STATE_CODE.moving || a.state === STATE_CODE.routing ? [0, 3, 6] : [0]) {
          const cx = a.x + sn * ahead, cz = a.y + cs * ahead;
          const reach = (dir: number) => {
            let d = 0;
            while (d < full / 2 + 1) {
              const x = cx + cs * dir * (d + 0.5), z = cz - sn * dir * (d + 0.5);
              if (!walkable(field, x, z)) break;
              d += 0.5;
            }
            return d;
          };
          width = Math.min(width, reach(1) + reach(-1));
        }
        narrow.current[i] = Math.max(1, Math.floor(width / formationSpacing(look)));
      });
    }
    const layout = now.map((a, i) => formation(looks[i], Math.max(1, Math.round(a.men)), narrow.current[i] ?? Infinity));
    const aliveIdx = new Array(regs.length).fill(0);
    for (const k of kinds) {
      const list = soldiers[k];
      const kg = kitGroups[k];
      const ms = kg ? [kg.mesh] : meshes.current[k];
      if (!ms || (kg && !kg.mesh)) continue;
      const look = looks[list[0].reg];
      list.forEach((s, n) => {
        const a = now[s.reg];
        const yaw = face[s.reg];
        const gone = a.state === STATE_CODE.gone;
        const alive = s.rank < Math.round(a.men) && !gone;
        const cs = Math.cos(yaw), sn = Math.sin(yaw);
        // Alive soldiers fill the formation in order, so ranks close up as men fall.
        const slotOf = alive ? layout[s.reg][Math.min(layout[s.reg].length - 1, aliveIdx[s.reg]++)] : [0, 0];
        const narrowed = (narrow.current[s.reg] ?? 99) < 4;
        const slot: [number, number] = [slotOf[0] + s.jx * (narrowed ? 0.3 : 1), slotOf[1] + s.jz];
        let tx = a.x + slot[0] * cs - slot[1] * sn;
        let tz = a.y - slot[0] * sn - slot[1] * cs;
        // Nobody stands in the river, on rock or inside a house, nor on the far side of one from his
        // standard: squeeze towards the standard instead.
        if (alive && !clearLine(field, a.x, a.y, tx, tz)) {
          let placed = false;
          for (const f of [0.7, 0.45, 0.2]) {
            const x = a.x + slot[0] * f * cs - slot[1] * Math.max(f, 0.5) * sn, z = a.y - slot[0] * f * sn - slot[1] * Math.max(f, 0.5) * cs;
            if (clearLine(field, a.x, a.y, x, z)) { tx = x; tz = z; placed = true; break; }
          }
          if (!placed) [tx, tz] = nearestWalkable(field, a.x, a.y, 6) ?? [a.x, a.y];
        }
        if (alive && a.state === STATE_CODE.fighting && slot[1] < 1.2) {
          // The front ranks press in and sway back and forth.
          const push = 0.7 + Math.sin(time * 1.3 + s.phase) * 0.35;
          tx += sn * push + Math.sin(time * 0.7 + s.phase) * 0.25;
          tz += cs * push;
        }
        let act = action[s.reg];
        if (alive) {
          s.diedAt = -1;
          const d = Math.hypot(tx - s.x, tz - s.z);
          if (!s.placed || d > 25 || !result) { s.x = tx; s.z = tz; s.yaw = yaw; s.placed = true; }
          else {
            const step = Math.min(d, (regs[s.reg].company.role === "cavalry" ? 1.6 : 0.9) * s.pace * dTicks + delta * 0.6);
            if (d > 0.01 && step > 0) {
              // Straight to his place when nothing is in the way, else round the houses, rocks and
              // water along the shortest walk (core/battle/paths): never through them.
              [s.x, s.z] = walkStep(field, s.x, s.z, tx, tz, step);
            }
            // Soldiers catching up with their place walk, even when the company stands.
            if (d > 0.6 && act === "idle") act = "walk";
            s.yaw = angleTo(s.yaw, d > 1.5 && (act === "walk" || act === "run") ? Math.atan2(tx - s.x, tz - s.z) : yaw, delta * 5);
          }
          if (act === "strike" && slot[1] > 2.5) act = "idle";
          const cue = act === "shoot" ? (() => {
            const last = shotTimes[s.reg].filter((st) => st <= t).pop() ?? 0;
            return (((t - last) / 6 + 0.75) % 1 + 1) % 1;
          })() : -1;
          if (kg) {
            root.compose(v.set(s.x - W / 2, ground(s.x, s.z), s.z - H / 2), q.setFromEuler(e.set(0, s.yaw, 0)), scl.set(s.size, s.size, s.size));
            kg.mesh.setMatrixAt(n, root);
            const clip = kitClip(!result ? "idle" : act, kg.variant, cue, s.k);
            const len = kg.model.clips[clip].seconds;
            const fast = act === "run" && MOUNTED.has(kg.variant) ? 1.7 : 1;
            setFrame(kg.model, kg.anim, n, clip, cue >= 0 ? cue * len : (time + s.phase) * s.pace * fast);
            return;
          }
          root.compose(v.set(s.x - W / 2, ground(s.x, s.z), s.z - H / 2), q.setFromEuler(e.set(0, s.yaw, 0)), one);
          posePose(pose, root, { look: look, action: !result ? "idle" : act, time: time + s.phase, cue });
        } else if (!gone || s.diedAt >= 0) {
          if (s.diedAt < 0) {
            if (!result || !s.placed) { for (const mesh of ms) mesh?.setMatrixAt(n, hidden); return; }
            s.diedAt = time;
          }
          if (kg) {
            root.compose(v.set(s.x - W / 2, ground(s.x, s.z), s.z - H / 2), q.setFromEuler(e.set(0, s.yaw + s.fallYaw * 0.5, 0)), scl.set(s.size, s.size, s.size));
            kg.mesh.setMatrixAt(n, root);
            setFrame(kg.model, kg.anim, n, "die", (time - s.diedAt) * 1.4, false);
            return;
          }
          // Falls backwards (riders: horse topples sideways) and stays where it fell.
          const k2 = Math.min(1, (time - s.diedAt) / 0.7);
          const fall = (k2 * k2) * (Math.PI / 2 - 0.08);
          q.setFromEuler(look === "cav" ? e.set(0, s.yaw + s.fallYaw, fall, "YXZ") : e.set(-fall, s.yaw + s.fallYaw, 0, "YXZ"));
          root.compose(v.set(s.x - W / 2, ground(s.x, s.z) + k2 * 0.12, s.z - H / 2), q, one);
          posePose(pose, root, { look: look, action: "idle", time: s.phase, cue: -1 });
        } else { for (const mesh of ms) mesh?.setMatrixAt(n, hidden); return; }
        parts[k as Look].forEach((p, pi) => ms[pi]?.setMatrixAt(n, pose[p.joint]));
      });
      for (const mesh of ms) if (mesh) mesh.instanceMatrix.needsUpdate = true;
      if (kg) kg.anim.needsUpdate = true;
    }
    // Standards, engines and hit boxes.
    now.forEach((a, i) => {
      const gone = a.state === STATE_CODE.gone || a.men < 0.5;
      const cs = Math.cos(face[i]), sn = Math.sin(face[i]);
      const slots = formation(looks[i], Math.max(1, Math.round(a.men)));
      const deep = Math.max(...slots.map((s) => Math.abs(s[1]))) + 1.2;
      const wide = Math.max(...slots.map((s) => Math.abs(s[0]))) * 2 + 1.5;
      const bx = a.x - sn * deep, bz = a.y - cs * deep;
      q.setFromEuler(e.set(0, face[i], 0));
      v.set(bx - W / 2, gone ? -500 : ground(bx, bz), bz - H / 2);
      m.compose(v, q, one);
      poles.current!.setMatrixAt(i, m);
      q.setFromEuler(e.set(0, face[i] + Math.PI / 2 + Math.sin(time * 2 + i) * 0.2, 0));
      m.compose(v, q, one);
      flags.current!.setMatrixAt(i, m);
      const hit = hits.current[i];
      if (hit) { hit.position.set(a.x - W / 2, gone ? -500 : ground(a.x, a.y) + 1, a.y - H / 2); hit.rotation.y = face[i]; hit.scale.set(wide + 1, 3, deep * 2 + 1); }
    });
    for (const { kind, model, items } of engineKinds) {
      const em = engineMeshes.current[kind];
      const base = em?.base;
      if (!em || !base) continue;
      items.forEach((it, n) => {
        const a = now[it.reg];
        const gone = a.state === STATE_CODE.gone || a.men < 0.5;
        const cs = Math.cos(face[it.reg]), sn = Math.sin(face[it.reg]);
        const last = shotTimes[it.reg].filter((st) => st <= t).pop();
        // Each engine of a battery looses a moment after the one before.
        const k = result && last !== undefined && t - last < 10 ? Math.min(1, (t - last - it.slot * 0.6) / 5) : -1;
        const { arm, recoil } = engineMotion(kind, k < 0 && result && last !== undefined && t - last < 10 ? 1 : k, model);
        const off = (it.slot - (it.of - 1) / 2) * engineGap(kind), ahead = engineAhead(kind) - recoil;
        let x = a.x + sn * ahead + cs * off, z = a.y + cs * ahead - sn * off;
        // An engine never stands in a house or the river: it keeps to the battery's own ground.
        if (!clearLine(field, a.x, a.y, x, z)) [x, z] = nearestWalkable(field, a.x, a.y, 6) ?? [a.x, a.y];
        q.setFromEuler(e.set(0, face[it.reg], 0));
        v.set(x - W / 2, gone ? -500 : ground(x, z), z - H / 2);
        m.compose(v, q, one);
        base.setMatrixAt(n, m);
        if (em.arm && model.arm) {
          const [px, py, pz] = model.arm.pivot;
          em.arm.setMatrixAt(n, root.copy(m).multiply(new THREE.Matrix4().makeTranslation(px, py, pz)).multiply(new THREE.Matrix4().makeRotationX(arm)));
        }
      });
      base.instanceMatrix.needsUpdate = true;
      if (em.arm) em.arm.instanceMatrix.needsUpdate = true;
    }
    for (const r of [poles, flags]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  });

  const poleGeo = useMemo(() => {
    const pole = new THREE.CylinderGeometry(0.04, 0.05, 4.2, 5); pole.translate(0, 2.1, 0);
    const tip = new THREE.ConeGeometry(0.08, 0.3, 4); tip.translate(0, 4.35, 0);
    return mergeGeometries([pole.toNonIndexed(), tip.toNonIndexed()])!;
  }, []);
  const flagGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1.5, 1.0, 8, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.2) * 0.12);
    g.translate(0.75, 3.6, 0);
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <group>
      {Object.entries(kitGroups).map(([k, g]) => <primitive key={k} object={g.mesh} />)}
      {rigKinds.map((k) => parts[k].map((p, pi) => (
        <instancedMesh key={`${k}-${pi}`} ref={(el) => { (meshes.current[k] ??= [])[pi] = el; }} args={[p.geo, undefined, soldiers[k].length]}
          castShadow receiveShadow frustumCulled={false}>
          {p.paint === "glow"
            ? <meshBasicMaterial color="#cfe9ff" toneMapped={false} />
            : <meshStandardMaterial vertexColors roughness={p.paint === "cloth" ? 0.75 : 0.5} metalness={p.paint === "cloth" ? 0 : 0.25} flatShading />}
        </instancedMesh>
      )))}
      <instancedMesh ref={poles} args={[poleGeo, undefined, regs.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#3a2a18" metalness={0.2} />
      </instancedMesh>
      <instancedMesh ref={flags} args={[flagGeo, undefined, regs.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#ffffff" side={THREE.DoubleSide} roughness={0.85} />
      </instancedMesh>
      {engineKinds.map(({ kind, model, items }) => (
        <group key={kind}>
          <instancedMesh ref={(el) => { (engineMeshes.current[kind] ??= { base: null, arm: null }).base = el; }} args={[model.base, undefined, items.length]} castShadow receiveShadow frustumCulled={false}>
            <meshStandardMaterial vertexColors flatShading roughness={0.8} metalness={0.15} />
          </instancedMesh>
          {model.arm && (
            <instancedMesh ref={(el) => { (engineMeshes.current[kind] ??= { base: null, arm: null }).arm = el; }} args={[model.arm.geo, undefined, items.length]} castShadow frustumCulled={false}>
              <meshStandardMaterial vertexColors flatShading roughness={0.8} metalness={0.15} />
            </instancedMesh>
          )}
        </group>
      ))}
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
  const st = useRef({ tx: 0, tz: 10, dist: 170, yaw: 0, pitch: 0.9 });
  useEffect(() => {
    // Dev builds: let screenshot scripts place the camera.
    if (import.meta.env.DEV) (window as unknown as { __battleCamera: unknown }).__battleCamera = st.current;
    const el = gl.domElement;
    let mode: "pan" | "turn" | null = null, lx = 0, ly = 0;
    const down = (e: PointerEvent) => { mode = e.button === 2 ? "turn" : e.button === 0 || e.button === 1 ? "pan" : null; lx = e.clientX; ly = e.clientY; };
    const move = (e: PointerEvent) => {
      if (!mode || busy.current) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      const s = st.current;
      if (mode === "turn") { s.yaw -= dx * 0.005; s.pitch = Math.min(1.4, Math.max(0.25, s.pitch + dy * 0.004)); }
      else {
        const k = s.dist / 700;
        const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        s.tx -= (dx * c + dy * sn) * k;
        s.tz -= (-dx * sn + dy * c) * k;
        s.tx = Math.max(-size[0] / 2, Math.min(size[0] / 2, s.tx));
        s.tz = Math.max(-size[1] / 2, Math.min(size[1] / 2, s.tz));
      }
    };
    const up = () => { mode = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); st.current.dist = Math.min(420, Math.max(9, st.current.dist * (1 + Math.sign(e.deltaY) * 0.12))); };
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
    // Closer in, the camera tilts toward the horizon to look along the battle line.
  });
  return null;
}

export function SceneSetting({ site }: { site: BattleSiteDef }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const Z = zoneLook(site);
  const hd = useHD();
  useEffect(() => {
    const l = sun.current!;
    l.shadow.mapSize.set(4096, 4096);
    Object.assign(l.shadow.camera, { left: -210, right: 210, top: 160, bottom: -160, near: 10, far: 700 });
    l.shadow.bias = -0.0008;
    l.shadow.normalBias = hd ? 0.4 : 0;
    l.shadow.radius = hd ? 3 : 1;
    l.shadow.camera.updateProjectionMatrix();
  }, [hd]);
  return (
    <>
      <color attach="background" args={[Z.sky]} />
      <fog attach="fog" args={[Z.sky, Z.fog[0], Z.fog[1]]} />
      <hemisphereLight args={[Z.hemi[0], Z.hemi[1], Z.hemi[2] * (hd ? 0.85 : 1)]} />
      {hd && <HDSky Z={Z} />}
      {hd && <HDEffects lava={!!Z.water.lava || site.features.some((f) => f.kind === "building" && f.style === "portal")} />}
      <directionalLight ref={sun} position={[-180, 220, -140]} intensity={Z.sun[1]} color={Z.sun[0]} castShadow />
      <Water site={site} />
      <Buildings site={site} />
    </>
  );
}

export { Terrain, Trees, Zones, Decor, Water };

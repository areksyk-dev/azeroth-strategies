/**
 * Aerial terrain (stage 1 of docs/systems/CONTINENT_TERRAIN.md): the continent map at its real scale,
 * one world unit ~ 55 m, so the road from Gate to Goldshire reads as ~10 km and a village is a speck.
 *
 * Layers, all from the world data:
 *  - baked low-frequency layers (tools/terrain/bake.py): hill shading, forest, fields, rock, shore, water;
 *  - detail textures tiled in the shader (public/art/terrain/textures), sharp at any zoom;
 *  - vector water, roads and town roofs drawn from the game's own lines and points.
 */
import { useFrame, useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { RoadDef, SettlementDef, Vec2, WorldDef } from "../../core/data/types";
import { AerialTrees } from "./AerialTrees";
import { polygonGeometry } from "./meshes";

const ART = `${import.meta.env.BASE_URL}art/terrain/`;
/** Areas with an aerial bake, and the folder of each. */
export const AERIAL_AREAS: Record<string, string> = { a_region_18: "elwynn" };
/** Bake bounds (tools/terrain/bake.py prints them into meta.json; kept here so the scene needs no fetch). */
const BAKES: Record<string, { bbox: [number, number, number, number] }> = {
  elwynn: { bbox: [1729, 6572, 1441, 950] },
};
/** Rivers at the real scale: the data widths (6-11 units = 330-600 m) are far too wide. Same rule as the bake. */
export const riverWidth = (w: number) => Math.max(1.4, w * 0.34);
const ROAD_WIDTH: Record<string, number> = { highway: 0.85, road: 0.62, track: 0.42, pass: 0.5, bridge: 0.9 };

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { return 0.5 * vnoise(p) + 0.3 * vnoise(p * 2.03 + 17.1) + 0.2 * vnoise(p * 4.1 + 3.7); }
  vec3 srgb(vec3 c) { return pow(c, vec3(2.2)); }
`;

const terrainVertex = /* glsl */ `
  varying vec2 vW;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
  }
`;

/** Arek's satellite pack, as 3x3 mosaics of his variants (tools/terrain/textures.py --pack): one tile = MOSAIC units. */
const TEXTURES = ["las", "las-ciemny", "las-jesien", "las-iglasty", "laka", "laka-sucha", "zarosla", "pole", "sad",
  "skala", "ziemia", "piasek", "trzcina"] as const;
const uniformName = (t: string) => "t_" + t.replace("-", "_");

const terrainFragment = /* glsl */ `
  uniform sampler2D masksA, masksB, lightMap;
  uniform sampler2D ${TEXTURES.map(uniformName).join(", ")};
  uniform vec4 bbox;
  varying vec2 vW;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  // One mosaic covers 27 units (3 x 3 variants of ~9 units). Two samples at the same scale (one detail size
  // everywhere), the second shifted, blended by slow noise: even the mosaic never shows a repeat.
  vec3 tile(sampler2D t, vec2 p, float size) {
    vec2 a = p / size;
    vec2 b = p / size + vec2(0.37, 0.71);
    float k = smoothstep(0.3, 0.7, vnoise(p / (size * 1.9)));
    return mix(texture2D(t, a).rgb, texture2D(t, b).rgb, k);
  }
  float lum(vec3 c) { return dot(c, vec3(0.3, 0.55, 0.15)); }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 uv = (vW - bbox.xy) / bbox.zw;
    vec4 A = texture2D(masksA, uv);
    vec4 B = texture2D(masksB, uv);
    float light = texture2D(lightMap, uv).r;
    float alt = B.a;
    float n1 = vnoise(vW * 0.22), n2 = vnoise(vW * 0.9), n3 = vnoise(vW * 3.1);
    float big = fbm(vW * 0.012), mid = fbm(vW * 0.05 + 31.0);

    // Meadow: lush and dry grass drifting over kilometres, scrub patches, more scrub towards the woods.
    float dry = clamp(B.b * 0.9 + (big - 0.5) * 0.8, 0.0, 1.0);
    vec3 col = mix(tile(t_laka, vW, 27.0), tile(t_laka_sucha, vW, 27.0), smoothstep(0.35, 0.85, dry) * 0.8);
    col *= mix(vec3(1.0, 1.06, 0.95), vec3(1.12, 1.06, 0.94), fbm(vW * 0.008));
    float scrub = smoothstep(0.55, 0.72, mid + A.r * 0.35 + (n2 - 0.5) * 0.15);
    col = mix(col, tile(t_zarosla, vW, 27.0), scrub * 0.85);

    // Fields: blocks ~1.5 km across, each with its own furrow direction (local coordinates, no swirl),
    // cut into parcels: Arek's strip fields, orchards, pasture, ploughed earth and stubble.
    vec2 warp = vW + (vec2(vnoise(vW * 0.05), vnoise(vW * 0.05 + 9.0)) - 0.5) * 9.0;
    vec2 block = floor(warp / 27.0);
    float ang = hash(block) * 3.1416;
    mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
    vec2 q = R * (vW - block * 27.0);
    vec2 parcel = vec2(4.5 + 4.0 * hash(block + 3.1), 1.3 + 1.8 * hash(block + 7.7));
    vec2 cell = floor(q / parcel);
    float h = hash(cell + block * 13.0);
    vec2 inCell = fract(q / parcel);
    vec3 fc;
    if (h < 0.12) fc = tile(t_sad, q + block * 5.0, 22.0);                                  // orchard
    else if (h < 0.50) fc = texture2D(t_pole, (q + block * 7.0) / 34.0).rgb;                  // strip fields, along the block
    else if (h < 0.62) fc = tile(t_laka, vW, 27.0) * 1.05;                                    // pasture
    else if (h < 0.74) fc = mix(tile(t_ziemia, vW, 27.0), vec3(lum(tile(t_ziemia, vW, 27.0))), 0.35) * 0.85; // ploughed
    else if (h < 0.87) fc = tile(t_laka_sucha, vW, 27.0) * vec3(1.08, 1.02, 0.85);            // stubble
    else fc = mix(texture2D(t_pole, (q + block * 7.0) / 20.0).rgb, tile(t_laka, vW, 27.0), 0.5); // young crop
    fc *= 0.94 + 0.12 * hash(cell * 1.7 + block);
    fc *= 0.95 + 0.05 * sin(q.y * 38.0 + h * 9.0);
    float hedge = 1.0 - smoothstep(0.0, 0.05, min(min(inCell.x, 1.0 - inCell.x) * 3.2, min(inCell.y, 1.0 - inCell.y)));
    fc = mix(fc, tile(t_zarosla, vW, 27.0) * 0.75, hedge * 0.75 * step(0.35, vnoise(q * 1.7)));
    float fieldMask = smoothstep(0.45, 0.6, A.g + (n2 - 0.5) * 0.2);
    col = mix(col, fc, fieldMask);

    // Shore: sand and wet earth, reed beds in quiet bays.
    vec3 bank = mix(tile(t_piasek, vW, 27.0), tile(t_ziemia, vW, 27.0) * vec3(0.7, 0.72, 0.75), n2 * 0.7);
    float reed = smoothstep(0.5, 0.7, vnoise(vW * 0.12) + A.a * 0.3);
    bank = mix(bank, tile(t_trzcina, vW, 27.0), reed);
    col = mix(col, bank, smoothstep(0.15, 0.6, A.a + (n3 - 0.5) * 0.25));

    // Forest: mixed stands. Dark old wood deep inside, conifers up the hills, autumn groves here and there.
    // Forest edge: a belt of loose clumps and single trees thinning into the meadow, not a cut line.
    float clump = vnoise(vW * 1.7) * 0.6 + vnoise(vW * 4.3) * 0.4;
    float f = smoothstep(0.45, 0.62, A.r + (n1 - 0.5) * 0.3 + (clump - 0.5) * 0.55 * (1.0 - smoothstep(0.75, 0.95, A.r)));
    float fNW = texture2D(masksA, uv - vec2(0.55, 0.55) / bbox.zw).r;
    float shade = smoothstep(0.42, 0.6, fNW + (n2 - 0.5) * 0.2) * (1.0 - f);
    col *= 1.0 - shade * 0.32;
    vec3 trees = tile(t_las, vW, 27.0);
    float deepW = smoothstep(0.8, 1.0, A.r + (fbm(vW * 0.04 + 5.0) - 0.5) * 0.6);
    trees = mix(trees, tile(t_las_ciemny, vW, 27.0) * 1.5, deepW * 0.55);
    // Broadleaf stands of different age: lighter young wood, warmer old oaks.
    float age = fbm(vW * 0.025 + 51.0);
    trees *= mix(vec3(1.0, 1.06, 0.92), vec3(0.84, 0.82, 0.76), age);
    float conifer = smoothstep(0.5, 0.7, alt + (fbm(vW * 0.03 + 11.0) - 0.5) * 0.5);
    trees = mix(trees, tile(t_las_iglasty, vW, 27.0) * 1.1, conifer);
    float autumn = smoothstep(0.68, 0.8, fbm(vW * 0.06 + 23.0));
    trees = mix(trees, tile(t_las_jesien, vW, 27.0), autumn * 0.85);
    trees *= 0.9 + 0.25 * smoothstep(0.3, 0.75, fbm(vW * 0.45));
    // Glades and clearings inside the woods.
    f *= 1.0 - smoothstep(0.7, 0.76, fbm(vW * 0.07 + 40.0) + (n2 - 0.5) * 0.1) * 0.9;   // groves and older stands
    col = mix(col, trees, f);

    // Rock on steep ground and mountain cores.
    float r = smoothstep(0.35, 0.65, A.b + (n2 - 0.5) * 0.3);
    col = mix(col, tile(t_skala, vW, 27.0) * 0.9, r);

    // Micro relief: small hummocks in the meadow, tree clumps in the forest, lit from the north-west.
    float fq = mix(0.5, 1.8, f);
    float e = 0.12;
    float hc = fbm(vW * fq), hx = fbm((vW + vec2(e, 0.0)) * fq), hy = fbm((vW + vec2(0.0, e)) * fq);
    float micro = dot(vec2(hx - hc, hy - hc) / e, vec2(-0.7, -0.7)) / fq;
    col *= clamp(1.0 + micro * mix(0.35, 0.6, f), 0.75, 1.25);
    // Arek's textures are bright and saturated: settle them a little, then the baked hill shading.
    col = mix(vec3(lum(col)), col, 0.85) * 0.92;
    col *= clamp(0.1 + light * 1.8, 0.2, 1.6);
    // Under and beside the water: wet, silty ground that the shallows show through.
    col = mix(col * (1.0 - B.r * 0.25), srgb(vec3(0.27, 0.29, 0.21)) * (0.85 + 0.3 * n2), B.r * 0.7);
    gl_FragColor = vec4(col, B.g);
    #include <colorspace_fragment>
  }
`;

const waterVertex = /* glsl */ `
  attribute float side;
  attribute float along;
  varying vec2 vW;
  varying float vSide;
  varying float vAlong;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xz;
    vSide = side;
    vAlong = along;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
  }
`;

/**
 * Water as a satellite sees it: dark and a little green in deep water, the bottom showing through in
 * the shallows, wind slicks and ripples on lakes, flow lines along rivers, sun glints, soft shores.
 */
const waterFragment = /* glsl */ `
  uniform sampler2D lightMap;
  uniform vec4 bbox;
  uniform float time;
  uniform float lake;
  varying vec2 vW;
  varying float vSide;
  varying float vAlong;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  void main() {
    #include <logdepthbuf_fragment>
    vec2 uv = (vW - bbox.xy) / bbox.zw;
    vec3 L = texture2D(lightMap, uv).rgb;                    // G lake mask, B lake depth (bake.py)
    float deep, edge;
    if (lake > 0.5) {
      deep = clamp(L.b + (vnoise(vW * 0.15) - 0.5) * 0.15, 0.0, 1.0);
      // Soft shore: fades out right at the outline, frayed by noise (reeds and mud along the bank).
      edge = smoothstep(0.5, 0.92, L.g + (vnoise(vW * 2.5) - 0.5) * 0.3);
    } else {
      float s = abs(vSide) + (vnoise(vec2(vAlong * 0.7, vSide * 3.0)) - 0.5) * 0.25;
      deep = 0.75 - 0.75 * smoothstep(0.6, 1.0, s);          // even across, shallow only at the banks
      edge = 1.0 - smoothstep(0.75, 1.05, s);
      // A river mouth hands over to the lake: no second layer of water on top of it.
      edge *= 1.0 - smoothstep(0.35, 0.65, L.g);
    }
    vec3 deepC = srgb(vec3(0.09, 0.17, 0.19));
    vec3 midC = srgb(vec3(0.16, 0.26, 0.25));
    vec3 shallowC = srgb(vec3(0.27, 0.34, 0.30));           // the bottom showing through: silt and weed
    vec3 col = mix(shallowC, midC, smoothstep(0.0, 0.45, deep));
    col = mix(col, deepC, smoothstep(0.45, 1.0, deep));
    vec2 wind = vec2(time * 0.05, time * 0.02);
    if (lake > 0.5) {
      // Wind slicks: long smooth bands where the surface turns lighter, slowly drifting.
      vec2 sp = mat2(0.9, 0.4, -0.4, 0.9) * vW;
      float slick = fbm(vec2(sp.x * 0.05, sp.y * 0.22) + wind);
      col *= 0.92 + 0.22 * smoothstep(0.45, 0.75, slick) * deep;
      float rip = vnoise(vW * 2.2 + wind * 6.0) * vnoise(vW * 4.7 - wind * 5.0);
      col += srgb(vec3(0.09, 0.11, 0.11)) * smoothstep(0.3, 0.6, rip) * (0.4 + 0.6 * deep);
    } else {
      // Flow lines drawn along the current.
      float flow = vnoise(vW * 1.3 + vec2(vAlong * 0.6 - time * 0.5)) * vnoise(vW * 2.9 - vec2(time * 0.7, vAlong * 0.4));
      col += srgb(vec3(0.07, 0.09, 0.09)) * smoothstep(0.3, 0.6, flow) * deep;
    }
    // Sun glints, from the south-east where the light lands on wave faces.
    float g = vnoise(vW * 9.0 + wind * 20.0) * vnoise(vW * 13.0 - wind * 16.0);
    col += vec3(0.9, 0.85, 0.7) * pow(g, 6.0) * 1.2 * deep;
    gl_FragColor = vec4(col, edge * mix(0.55, 0.95, deep));
    #include <colorspace_fragment>
  }
`;

const roadFragment = /* glsl */ `
  uniform sampler2D tDirt;
  varying vec2 vW;
  varying float vSide;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${NOISE}
  void main() {
    #include <logdepthbuf_fragment>
    vec3 col = texture2D(tDirt, vW / 9.0).rgb;
    col = mix(vec3(dot(col, vec3(0.33))), col, 0.55) * vec3(1.15, 1.08, 0.98);   // trodden, paler than ploughland
    float s = abs(vSide);
    col *= 0.9 + 0.12 * smoothstep(0.15, 0.45, s);                 // worn centre, lighter wheel tracks
    float a = (1.0 - smoothstep(0.55, 1.0, s + (vnoise(vW * 6.0) - 0.5) * 0.35)) * 0.92;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

/** Rounded corners (Chaikin), so roads and rivers bend like they were walked and worn. */
function smooth(points: Vec2[], passes = 2): Vec2[] {
  let p = points;
  for (let k = 0; k < passes; k++) {
    if (p.length < 3) return p;
    const out: Vec2[] = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  return p;
}

/** A strip along a line with a `side` attribute running -1..1 across it. */
function strips(lines: { points: Vec2[]; width: number }[], y: number) {
  const pos: number[] = [], side: number[] = [], along: number[] = [];
  for (const { points, width } of lines) {
    const pts = smooth(points);
    if (pts.length < 2) continue;
    const half = width / 2;
    const n = pts.length;
    const dist = [0];
    for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const off = pts.map((_, i) => {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)];
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l * half, dx / l * half] as Vec2;
    });
    for (let i = 0; i < n - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], [ox, oy] = off[i], [px, py] = off[i + 1];
      pos.push(ax + ox, y, ay + oy, ax - ox, y, ay - oy, bx + px, y, by + py);
      pos.push(ax - ox, y, ay - oy, bx - px, y, by - py, bx + px, y, by + py);
      side.push(1, -1, 1, -1, -1, 1);
      const la = dist[i], lb = dist[i + 1];
      along.push(la, la, lb, la, lb, lb);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("side", new THREE.Float32BufferAttribute(side, 1));
  g.setAttribute("along", new THREE.Float32BufferAttribute(along, 1));
  g.computeBoundingSphere();
  return g;
}

function extend(points: Vec2[], by: number): Vec2[] {
  if (points.length < 2) return points;
  const out = (a: Vec2, b: Vec2): Vec2 => {
    const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1;
    return [a[0] + dx / l * by, a[1] + dy / l * by];
  };
  const n = points.length;
  return [out(points[0], points[1]), ...points, out(points[n - 1], points[n - 2])];
}

/** Rivers and lakes the aerial terrain draws itself (the base map must not draw them a second time). */
export function aerialWaterIds(world: WorldDef): Set<string> {
  const boxes = Object.values(BAKES).map((b) => b.bbox);
  return new Set((world.features ?? [])
    .filter((f) => (f.kind === "river" || f.kind === "lake") && f.points.some((p) => boxes.some((b) => inBox(p, b))))
    .map((f) => f.id));
}

function inBox([x, y]: Vec2, [x0, y0, w, h]: [number, number, number, number]) {
  return x >= x0 && x <= x0 + w && y >= y0 && y <= y0 + h;
}

/** Roofs per settlement kind: a speck at continent scale (Arek: a village is barely visible). */
const ROOFS: Record<string, [count: number, radius: number]> = {
  village: [26, 4.2], farm: [7, 2.2], temple: [9, 2.4], watchtower: [5, 1.6], lumber: [8, 2.4], crossroads: [10, 2.6], capital: [0, 0],
};

function townRoofs(world: WorldDef, towns: SettlementDef[]) {
  const roads = world.roads.filter((r: RoadDef) => r.points?.length);
  const out: { x: number; z: number; w: number; d: number; rot: number; tone: number }[] = [];
  for (const s of towns) {
    const [count, radius] = ROOFS[s.kind] ?? [6, 2];
    let seed = [...s.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    // Street directions near the town: houses line the roads.
    const segs: [Vec2, Vec2][] = [];
    for (const r of roads) for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1], b = r.points[i];
      if (Math.hypot(a[0] - s.pos[0], a[1] - s.pos[1]) < radius * 6 || Math.hypot(b[0] - s.pos[0], b[1] - s.pos[1]) < radius * 6) segs.push([a, b]);
    }
    for (let n = 0, tries = 0; n < count && tries < count * 30; tries++) {
      let x = s.pos[0] + (rnd() - 0.5) * 2 * radius, z = s.pos[1] + (rnd() - 0.5) * 2 * radius, rot = rnd() * Math.PI;
      if (segs.length && rnd() < 0.8) {
        const [a, b] = segs[Math.floor(rnd() * segs.length)];
        const t = rnd(), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        const sideOff = (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.5);
        x = a[0] + dx * t - dz / l * sideOff;
        z = a[1] + dz * t + dx / l * sideOff;
        rot = Math.atan2(dz, dx) + (rnd() - 0.5) * 0.25;
      }
      if (Math.hypot(x - s.pos[0], z - s.pos[1]) > radius) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.42)) continue;
      out.push({ x, z, w: 0.32 + rnd() * 0.18, d: 0.2 + rnd() * 0.08, rot, tone: rnd() });
      n++;
    }
  }
  return out;
}

export function AerialTerrain({ world, height }: { world: WorldDef; height: number }) {
  return <>{Object.entries(AERIAL_AREAS).map(([area, folder]) => <AerialArea key={area} world={world} area={area} folder={folder} height={height} />)}</>;
}

function AerialArea({ world, area, folder, height }: { world: WorldDef; area: string; folder: string; height: number }) {
  const { bbox } = BAKES[folder];
  const [mA, mB, lightMap] = useLoader(THREE.TextureLoader, ["masks_a.png", "masks_b.png", "light.png"].map((f) => `${ART}${folder}/${f}`));
  const tex = useLoader(THREE.TextureLoader, TEXTURES.map((t) => `${ART}textures/${t}.jpg`));
  const bboxU = useMemo(() => new THREE.Vector4(...bbox), [bbox]);
  useMemo(() => {
    for (const t of [mA, mB, lightMap]) {
      t.flipY = false;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
    for (const t of tex) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.needsUpdate = true;
    }
  }, [mA, mB, lightMap, tex]);
  const terrain = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      masksA: { value: mA }, masksB: { value: mB }, lightMap: { value: lightMap }, bbox: { value: bboxU },
      ...Object.fromEntries(TEXTURES.map((t, i) => [uniformName(t), { value: tex[i] }])),
    },
    vertexShader: terrainVertex, fragmentShader: terrainFragment, transparent: true, depthWrite: false,
  }), [mA, mB, lightMap, bboxU, tex]);
  const tDirt = tex[TEXTURES.indexOf("ziemia")];
  const water = useMemo(() => [0, 1].map((lake) => new THREE.ShaderMaterial({
    uniforms: { lightMap: { value: lightMap }, bbox: { value: bboxU }, time: { value: 0 }, lake: { value: lake } },
    vertexShader: waterVertex, fragmentShader: waterFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  })), [lightMap, bboxU]);
  const road = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { tDirt: { value: tDirt } }, vertexShader: waterVertex, fragmentShader: roadFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), [tDirt]);
  const geo = useMemo(() => {
    const feats = (world.features ?? []).filter((f) => f.points.some((p) => inBox(p, bbox)));
    // Rivers run on a little past their drawn ends, so a mouth reaches into its lake (where it fades out).
    const rivers = strips(feats.filter((f) => f.kind === "river" && f.width).map((f) => ({ points: extend(f.points, 6), width: riverWidth(f.width!) })), height + 0.3);
    const lakesF = feats.filter((f) => f.kind === "lake" && !f.width);
    const lakes = polygonGeometry(lakesF.map((f) => f.points), height + 0.3, lakesF.map((f) => f.holes));
    const nLake = lakes.getAttribute("position").count;
    lakes.setAttribute("side", new THREE.Float32BufferAttribute(new Float32Array(nLake), 1));
    lakes.setAttribute("along", new THREE.Float32BufferAttribute(new Float32Array(nLake), 1));
    const roads = strips(world.roads.filter((r) => ROAD_WIDTH[r.kind] && r.points?.some((p) => inBox(p, bbox)))
      .map((r) => ({ points: r.points, width: ROAD_WIDTH[r.kind] })), height + 0.6);
    return { rivers, lakes, roads };
  }, [world, bbox, height]);
  const roofs = useMemo(() => {
    const areas = new Map(world.regions.map((r) => [r.id, r.area]));
    const towns = world.settlements.filter((s) => areas.get(s.region) === area && !s.id.startsWith("s_auto_"));
    const list = townRoofs(world, towns);
    const box = new THREE.BoxGeometry(1, 0.2, 1);
    const roofMat = new THREE.MeshBasicMaterial({ vertexColors: false, color: "#ffffff" });
    const shadowMat = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.35, depthWrite: false });
    const mesh = new THREE.InstancedMesh(box, roofMat, list.length);
    const shadow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const tones = ["#8a3f2c", "#9c5a3a", "#6e4a3a", "#7d7a74", "#a0683f"];
    list.forEach((r, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -r.rot);
      m.compose(new THREE.Vector3(r.x, height + 0.9, r.z), q, new THREE.Vector3(r.w, 1, r.d));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(tones[Math.floor(r.tone * tones.length)]));
      m.compose(new THREE.Vector3(r.x + 0.09, height + 0.7, r.z + 0.09), q, new THREE.Vector3(r.w * 1.05, 1, r.d * 1.1));
      shadow.setMatrixAt(i, m);
    });
    mesh.frustumCulled = shadow.frustumCulled = false;
    return { mesh, shadow };
  }, [world, area, height]);
  useEffect(() => () => {
    terrain.dispose(); road.dispose(); water.forEach((w) => w.dispose());
    geo.rivers.dispose(); geo.lakes.dispose(); geo.roads.dispose();
  }, [terrain, road, water, geo]);
  useFrame(({ clock }) => { for (const w of water) w.uniforms.time.value = clock.elapsedTime; });
  const [x0, z0, w, h] = bbox;
  return (
    <group>
      <mesh position={[x0 + w / 2, height, z0 + h / 2]} rotation={[-Math.PI / 2, 0, 0]} material={terrain} renderOrder={1.6}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh geometry={geo.lakes} material={water[1]} renderOrder={1.62} />
      <mesh geometry={geo.rivers} material={water[0]} renderOrder={1.63} />
      <mesh geometry={geo.roads} material={road} renderOrder={1.65} />
      <primitive object={roofs.shadow} renderOrder={1.67} />
      <primitive object={roofs.mesh} renderOrder={1.69} />
      <AerialTrees bake={{ folder, bbox }} height={height} lightMap={lightMap} />
    </group>
  );
}

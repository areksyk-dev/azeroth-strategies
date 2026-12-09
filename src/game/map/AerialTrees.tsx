/**
 * Close zoom of the aerial map: single trees and small rocks, like the Goldshire location painting seen
 * from afar (Arek 2026-12-10). Far away the forest is the baked texture; past a zoom threshold every tree
 * stands on its own, sways in the wind with its branches, and casts a shadow to the south-east.
 *
 * Trees are generated per 12-unit chunk from the bake's masks (deterministic, nothing stored), and only
 * for the chunks around what the camera looks at, so a few tens of thousands are drawn at a time.
 * Sprites: tools/terrain/sprites.py.
 */
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

const ART = `${import.meta.env.BASE_URL}art/terrain/`;
const CHUNK = 12;
/** Camera height above the map where trees start to appear, and where they are fully in. */
const SHOW_FROM = 150, SHOW_FULL = 110;
const MAX_CHUNKS = 700;

type Scatter = { a: Uint8ClampedArray; b: Uint8ClampedArray; w: number; h: number };
type Bake = { folder: string; bbox: [number, number, number, number] };

function hash(x: number, y: number, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, s: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

async function loadScatter(folder: string): Promise<Scatter> {
  const read = async (f: string) => {
    const img = await createImageBitmap(await (await fetch(`${ART}${folder}/${f}`)).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    return { data: g.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height };
  };
  const [a, b] = await Promise.all([read("scatter_a.png"), read("scatter_b.png")]);
  return { a: a.data, b: b.data, w: a.w, h: a.h };
}

/** Sprite index ranges in trees.png (see sprites.py). */
const OAK = [0, 8], BEECH = [8, 12], DARK = [12, 16], BIRCH = [16, 20], AUTUMN = [20, 24], CONIFER = [24, 32];
const pick = ([a, b]: number[], r: number) => a + Math.floor(r * (b - a));

/** Instances of one chunk: [x, z, size, sprite, tint, phase, lift] per tree; the same for rocks. */
function chunk(cx: number, cz: number, sc: Scatter, [bx, bz, bw, bh]: Bake["bbox"]) {
  const trees: number[] = [], rocks: number[] = [];
  const at = (x: number, z: number) => {
    const px = Math.floor((x - bx) / bw * sc.w), pz = Math.floor((z - bz) / bh * sc.h);
    if (px < 0 || pz < 0 || px >= sc.w || pz >= sc.h) return null;
    const i = (pz * sc.w + px) * 4;
    return { forest: sc.a[i] / 255, rock: sc.a[i + 1] / 255, alt: sc.a[i + 2] / 255, alpha: sc.b[i] / 255, water: sc.b[i + 1] / 255, fields: sc.b[i + 2] / 255 };
  };
  const n = Math.round(CHUNK / 0.36);
  const step = CHUNK / n;   // whole cells per chunk, so chunks tile the map exactly
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = cx * n + i, gz = cz * n + j;
    const x = (gx + 0.15 + 0.7 * hash(gx, gz, 1)) * step, z = (gz + 0.15 + 0.7 * hash(gx, gz, 2)) * step;
    const m = at(x, z);
    if (!m || m.alpha < 0.6 || m.water > 0.05) continue;
    const r = hash(gx, gz, 3);
    // Same edge rule as the shader: clumps thin out into the meadow; lone trees and hedgerow trees elsewhere.
    const clump = vnoise(x * 1.7, z * 1.7, 4) * 0.6 + vnoise(x * 4.3, z * 4.3, 5) * 0.4;
    const pForest = smooth(0.45, 0.62, m.forest + (vnoise(x * 0.22, z * 0.22, 6) - 0.5) * 0.3 + (clump - 0.5) * 0.55 * (1 - smooth(0.75, 0.95, m.forest)));
    const pLone = (1 - m.rock) * (m.fields > 0.5 ? 0.004 : 0.012) * smooth(0.55, 0.8, vnoise(x * 0.4, z * 0.4, 7));
    if (r < Math.max(pForest * 0.97, pLone)) {
      const s = hash(gx, gz, 8), t = vnoise(x * 0.06, z * 0.06, 9);
      let kind: number;
      if (m.alt + (vnoise(x * 0.03, z * 0.03, 10) - 0.5) * 0.5 > 0.6 || s < 0.06) kind = pick(CONIFER, hash(gx, gz, 11));
      else if (vnoise(x * 0.06, z * 0.06, 12) > 0.78 && s < 0.7) kind = pick(AUTUMN, hash(gx, gz, 11));
      else if (m.forest > 0.85 && t > 0.5) kind = pick(DARK, hash(gx, gz, 11));
      else if (pForest < 0.6 && s > 0.75) kind = pick(BIRCH, hash(gx, gz, 11));
      else kind = pick(s > 0.6 ? BEECH : OAK, hash(gx, gz, 11));
      const size = (0.62 + 0.36 * hash(gx, gz, 13)) * (kind >= CONIFER[0] ? 0.85 : 1) * (pForest < 0.5 ? 1.1 : 1);
      trees.push(x, z, size, kind, 0.85 + 0.3 * hash(gx, gz, 14), hash(gx, gz, 15) * 6.283, hash(gx, gz, 16));
      continue;
    }
    // Rocks: scattered on rocky ground, and small outcrops here and there on open hills.
    const outcrop = smooth(0.8, 0.9, vnoise(x * 0.25, z * 0.25, 17)) * 0.05 * (1 - m.fields);
    if (hash(gx, gz, 18) < m.rock * 0.06 + outcrop) {
      rocks.push(x, z, (0.22 + 0.45 * hash(gx, gz, 19) ** 2) * (1 + 0.6 * m.rock), Math.floor(hash(gx, gz, 20) * 32), 0.9 + 0.2 * hash(gx, gz, 21), 0, hash(gx, gz, 22));
    }
  }
  return { trees: new Float32Array(trees), rocks: new Float32Array(rocks) };
}

const spriteVertex = /* glsl */ `
  attribute vec4 iA;   // x, z, size, sprite
  attribute vec3 iB;   // tint, phase, lift
  uniform float time, base, shadow, cols, rows, sway;
  uniform sampler2D lightMap;
  uniform vec4 bbox;
  varying vec2 vUv, vCell;
  varying float vTint, vPhase, vLight;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    float size = iA.z;
    // Gusts roll across the forest; each crown answers with its own phase.
    float gust = 0.6 + 0.4 * sin(time * 0.7 + iA.x * 0.15 + iA.y * 0.11);
    vec2 lean = sway * gust * size * vec2(sin(time * 1.6 + iB.y), cos(time * 1.3 + iB.y * 1.7)) * 0.035;
    vec2 off = shadow > 0.5 ? vec2(0.22, 0.26) * size : lean;
    vec3 p = vec3(iA.x + position.x * size + off.x, base + (shadow > 0.5 ? 0.0 : iB.z * 0.2), iA.y - position.y * size + off.y);
    vUv = uv;
    vCell = vec2(mod(iA.w, cols), floor(iA.w / cols));
    vTint = iB.x;
    vPhase = iB.y;
    vLight = texture2D(lightMap, (iA.xy - bbox.xy) / bbox.zw).r;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const spriteFragment = /* glsl */ `
  uniform sampler2D atlas;
  uniform float time, shadow, cols, rows, fade, sway;
  varying vec2 vUv, vCell;
  varying float vTint, vPhase, vLight;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), u.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    #include <logdepthbuf_fragment>
    // Branches: the outer crown moves more than the middle, each bough on its own.
    vec2 c = vUv - 0.5;
    float reach = smoothstep(0.05, 0.45, length(c));
    vec2 w = (vec2(vn(vUv * 7.0 + vec2(time * 0.9 + vPhase, 0.0)), vn(vUv * 7.0 + vec2(3.7, time * 0.8 + vPhase))) - 0.5);
    vec2 uv = vUv + w * 0.05 * reach * sway;
    vec2 cell = clamp(uv, 0.02, 0.98);
    vec4 s = texture2D(atlas, vec2((vCell.x + cell.x) / cols, (rows - 1.0 - vCell.y + cell.y) / rows));
    // Fade in with zoom by dithering, so overlapping crowns never need sorting.
    if (s.a < 0.45 || h2(gl_FragCoord.xy) > fade) discard;
    if (shadow > 0.5) {
      gl_FragColor = vec4(0.0, 0.02, 0.0, 0.32);
    } else {
      vec3 col = s.rgb * vTint;
      col *= clamp(0.25 + vLight * 1.5, 0.55, 1.35);       // the same hill shading as the ground
      gl_FragColor = vec4(col, 1.0);
    }
    #include <colorspace_fragment>
  }
`;

function spriteMaterial(atlas: THREE.Texture, lightMap: THREE.Texture, bbox: THREE.Vector4, opts: { base: number; shadow: boolean; cols: number; rows: number; sway: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: atlas }, lightMap: { value: lightMap }, bbox: { value: bbox }, time: { value: 0 }, fade: { value: 0 },
      base: { value: opts.base }, shadow: { value: opts.shadow ? 1 : 0 }, cols: { value: opts.cols }, rows: { value: opts.rows }, sway: { value: opts.sway },
    },
    vertexShader: spriteVertex, fragmentShader: spriteFragment,
    transparent: opts.shadow, depthWrite: !opts.shadow,
  });
}

function instanced(data: Float32Array) {
  const g = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  g.index = plane.index;
  g.setAttribute("position", plane.getAttribute("position"));
  g.setAttribute("uv", plane.getAttribute("uv"));
  const count = data.length / 7;
  const a = new Float32Array(count * 4), b = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    a.set(data.subarray(i * 7, i * 7 + 4), i * 4);
    b.set(data.subarray(i * 7 + 4, i * 7 + 7), i * 3);
  }
  g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 3));
  g.instanceCount = count;
  return g;
}

export function AerialTrees({ bake, height, lightMap }: { bake: Bake; height: number; lightMap: THREE.Texture }) {
  const [trees, rocks] = useLoader(THREE.TextureLoader, [`${ART}sprites/trees.png`, `${ART}sprites/rocks.png`]);
  useMemo(() => {
    for (const t of [trees, rocks]) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; }
  }, [trees, rocks]);
  const [scatter, setScatter] = useState<Scatter | null>(null);
  useEffect(() => { let live = true; loadScatter(bake.folder).then((s) => live && setScatter(s)); return () => { live = false; }; }, [bake.folder]);
  const bboxU = useMemo(() => new THREE.Vector4(...bake.bbox), [bake.bbox]);
  const mats = useMemo(() => ({
    tree: spriteMaterial(trees, lightMap, bboxU, { base: height + 1.0, shadow: false, cols: 8, rows: 4, sway: 1 }),
    treeShadow: spriteMaterial(trees, lightMap, bboxU, { base: height + 0.62, shadow: true, cols: 8, rows: 4, sway: 1 }),
    rock: spriteMaterial(rocks, lightMap, bboxU, { base: height + 0.66, shadow: false, cols: 8, rows: 4, sway: 0 }),
    rockShadow: spriteMaterial(rocks, lightMap, bboxU, { base: height + 0.61, shadow: true, cols: 8, rows: 4, sway: 0 }),
  }), [trees, rocks, lightMap, bboxU, height]);
  const cache = useRef(new Map<string, ReturnType<typeof chunk>>());
  const [view, setView] = useState<{ key: string; cx: number; cz: number; r: number } | null>(null);
  const { camera } = useThree();
  const ray = useMemo(() => new THREE.Ray(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), [height]);
  const hit = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const above = camera.position.y - height;
    const fade = 1 - smooth(SHOW_FULL, SHOW_FROM, above);
    for (const m of Object.values(mats)) { m.uniforms.time.value = clock.elapsedTime; m.uniforms.fade.value = fade; }
    let next: typeof view = null;
    if (fade > 0) {
      camera.getWorldDirection(ray.direction);
      ray.origin.copy(camera.position);
      if (ray.intersectPlane(plane, hit)) {
        const r = Math.min(13, Math.ceil(above * 1.05 / CHUNK) + 1);
        const cx = Math.floor(hit.x / CHUNK), cz = Math.floor(hit.z / CHUNK);
        next = { key: `${cx},${cz},${r}`, cx, cz, r };
      }
    }
    if ((next?.key ?? null) !== (view?.key ?? null)) setView(next);
  });

  const geo = useMemo(() => {
    if (!view || !scatter) return null;
    const t: Float32Array[] = [], k: Float32Array[] = [];
    const [bx, bz, bw, bh] = bake.bbox;
    let n = 0;
    for (let dz = -view.r; dz <= view.r && n < MAX_CHUNKS; dz++) for (let dx = -view.r; dx <= view.r; dx++, n++) {
      const cx = view.cx + dx, cz = view.cz + dz;
      if ((cx + 1) * CHUNK < bx || cx * CHUNK > bx + bw || (cz + 1) * CHUNK < bz || cz * CHUNK > bz + bh) continue;
      const key = `${cx},${cz}`;
      let c = cache.current.get(key);
      if (!c) { c = chunk(cx, cz, scatter, bake.bbox); cache.current.set(key, c); }
      t.push(c.trees); k.push(c.rocks);
    }
    const join = (parts: Float32Array[]) => {
      const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
      let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return out;
    };
    return { trees: instanced(join(t)), rocks: instanced(join(k)) };
  }, [view, scatter, bake.bbox]);
  useEffect(() => () => { geo?.trees.dispose(); geo?.rocks.dispose(); }, [geo]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  if (!geo) return null;
  return (
    <group>
      <mesh geometry={geo.rocks} material={mats.rockShadow} renderOrder={1.655} frustumCulled={false} />
      <mesh geometry={geo.rocks} material={mats.rock} renderOrder={1.657} frustumCulled={false} />
      <mesh geometry={geo.trees} material={mats.treeShadow} renderOrder={1.66} frustumCulled={false} />
      <mesh geometry={geo.trees} material={mats.tree} renderOrder={1.7} frustumCulled={false} />
    </group>
  );
}

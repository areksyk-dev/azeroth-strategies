import { useEffect, useMemo, useSyncExternalStore } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import {
  BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass,
  SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from "postprocessing";
import { N8AOPostPass } from "n8ao";
import type { ZoneLook } from "./looks";

/**
 * "HD" trial for the 3D views: the same scene with film-like post-processing (ambient occlusion,
 * bloom on lava, fel and fire, AgX tone mapping, a light grade and vignette), image-based light
 * from our own painted sky dome, soft shadows and fine detail (albedo grain + normal map) on the
 * ground. Everything is made in code, no outside textures. Toggle with the HD button or ?hd=1.
 */

const KEY = "azeroth.hd";
const subs = new Set<() => void>();
let on = (() => {
  try {
    const q = new URLSearchParams(location.search).get("hd");
    if (q != null) return q !== "0";
    return localStorage.getItem(KEY) === "1";
  } catch { return false; }
})();

export function setHD(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useHD(): boolean {
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => on);
}

/** The HD button for a view's panel. */
export function HDToggle() {
  const hd = useHD();
  return (
    <button type="button" className={hd ? "btn" : "rbtn"} onClick={() => setHD(!hd)} title="Grafika HD (próba)">
      {hd ? "HD ✓" : "HD"}
    </button>
  );
}

// --- Ground detail: tileable value-noise height turned into a grain map and a normal map. ---------------

function tileNoise(n: number, cells: number, seed: number): Float32Array {
  const g = new Float32Array(cells * cells);
  let s = seed;
  for (let i = 0; i < g.length; i++) g[i] = ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = (x / n) * cells, fy = (y / n) * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (a: number, b: number) => g[((b % cells) * cells) + (a % cells)];
    const top = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx;
    const bot = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
    out[y * n + x] = top * (1 - sy) + bot * sy;
  }
  return out;
}

let detail: { map: THREE.Texture; normal: THREE.Texture } | null = null;
export function groundDetail() {
  if (detail) return detail;
  const n = 512;
  const h = new Float32Array(n * n);
  // Clods, pebbles and blades: a few octaves plus fine speckle.
  [[4, 0.45, 11], [12, 0.28, 23], [40, 0.17, 37], [128, 0.1, 51]].forEach(([cells, w, seed]) => {
    const o = tileNoise(n, cells, seed);
    for (let i = 0; i < h.length; i++) h[i] += o[i] * w;
  });
  const albedo = new Uint8Array(n * n * 4), normal = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const v = 0.78 + h[i] * 0.3;
    albedo.set([v * 255, v * 255, v * 255, 255].map((c) => Math.min(255, c)), i * 4);
    const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
    const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    const v3 = new THREE.Vector3(-dx * 9, -dy * 9, 1).normalize();
    normal.set([(v3.x * 0.5 + 0.5) * 255, (v3.y * 0.5 + 0.5) * 255, (v3.z * 0.5 + 0.5) * 255, 255], i * 4);
  }
  const make = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  detail = { map: make(albedo, true), normal: make(normal, false) };
  return detail;
}

// --- Sky dome and the light it casts. --------------------------------------------------------------------

function skyMaterial(Z: ZoneLook) {
  const horizon = new THREE.Color(Z.sky);
  const zenith = horizon.clone().lerp(new THREE.Color(Z.hemi[0]), 0.35).offsetHSL(0.02, 0.08, -0.12);
  const ground = new THREE.Color(Z.hemi[1]).lerp(horizon, 0.35);
  const sun = new THREE.Color(Z.sun[0]);
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zenith: { value: zenith }, horizon: { value: horizon }, ground: { value: ground }, sun: { value: sun }, sunDir: { value: new THREE.Vector3(-180, 220, -140).normalize() } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }",
    fragmentShader: `uniform vec3 zenith, horizon, ground, sun, sunDir; varying vec3 vDir;
      void main(){ float h = vDir.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(smoothstep(0.0, 0.7, h), 0.8)) : mix(horizon, ground, smoothstep(0.0, -0.15, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += sun * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

export function HDSky({ Z }: { Z: ZoneLook }) {
  const { gl, scene } = useThree();
  const mat = useMemo(() => skyMaterial(Z), [Z]);
  useEffect(() => {
    // Light the scene with the sky itself.
    const pm = new THREE.PMREMGenerator(gl);
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
    const rt = pm.fromScene(env, 0.02);
    const prev = scene.environment, prevI = scene.environmentIntensity;
    scene.environment = rt.texture;
    scene.environmentIntensity = 0.55;
    return () => { scene.environment = prev; scene.environmentIntensity = prevI; rt.dispose(); pm.dispose(); };
  }, [gl, scene, mat]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh material={mat} renderOrder={-1} frustumCulled={false}><sphereGeometry args={[1500, 48, 24]} /></mesh>;
}

// --- Post-processing. ------------------------------------------------------------------------------------

export function HDEffects({ lava }: { lava: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: 4 });
    c.addPass(new RenderPass(scene, camera));
    const ao = new N8AOPostPass(scene, camera, size.width, size.height);
    Object.assign(ao.configuration, { aoRadius: 6, distanceFalloff: 1.5, intensity: 1.8, halfRes: false, color: new THREE.Color("#1a1410") });
    ao.setQualityMode("High");
    c.addPass(ao);
    c.addPass(new EffectPass(camera,
      new BloomEffect({ luminanceThreshold: lava ? 0.62 : 0.85, luminanceSmoothing: 0.2, intensity: lava ? 1.4 : 0.7, mipmapBlur: true, radius: 0.7 }),
      new HueSaturationEffect({ saturation: 0.04 }),
      new BrightnessContrastEffect({ brightness: 0.03, contrast: 0.1 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      new VignetteEffect({ offset: 0.32, darkness: 0.45 }),
      new SMAAEffect(),
    ));
    return c;
  }, [gl, scene, camera, lava]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const prev = gl.toneMapping;
    gl.toneMapping = THREE.NoToneMapping;
    return () => { gl.toneMapping = prev; composer.dispose(); };
  }, [gl, composer]);
  useEffect(() => composer.setSize(size.width, size.height), [composer, size]);
  useFrame((_, dt) => composer.render(dt), 1);
  return null;
}

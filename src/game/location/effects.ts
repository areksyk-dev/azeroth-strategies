/**
 * Living touches on a painted location map: wind in the tree crowns, moving water, chimney smoke,
 * camp fires and fountains.
 *
 * Arek (2026-12-08): the first wind ("random displacement noise drifting over the crowns") looked
 * like everything was melting; then: "every tree should have its branches animated separately".
 * treeMap.ts finds the single crowns in the canopy layer; here each tree leans a little with the
 * gusts and its crown is split into 5 to 7 boughs round the trunk, each swinging at its own pace,
 * tips most, the trunk not at all. Gusts roll across the map in one wind direction; the leaves only
 * flutter a little on top. The water gets ripples, rolling bands and glints instead of a faint wobble.
 *
 * Both filters work in picture pixels (the shader gets the camera), so the motion does not change
 * when the player zooms. Point effects come from public/maps2d/<place>/fx.json, placed by hand on
 * the painting (chimneys, fires, fountains).
 */
import { Container, Filter, GlProgram, Graphics, Sprite, Texture, UniformGroup } from "pixi.js";
import type { Vec2 } from "../../core/data/types";
import type { PeopleFx } from "./people";

/** The wind blows towards east-south-east, the same for trees and smoke. */
export const WIND: Vec2 = (() => { const l = Math.hypot(1, 0.35); return [1 / l, 0.35 / l]; })();

/** Point effects of one place, in picture pixels. */
export interface PlaceFx {
  /** Chimneys that smoke. */
  chimneys?: Vec2[];
  /** Open fires: [x, y, size] (1 = camp fire; a forge glow is smaller). Size ≥ 0.8 also smokes. */
  fires?: [number, number, number][];
  /** Fountains: [x, y, basin radius]. */
  fountains?: [number, number, number][];
  /** Waterfalls: [x of the lip, y of the lip, x of the foot, y of the foot, width]. */
  falls?: [number, number, number, number, number][];
  /** Villagers (people.ts). */
  people?: PeopleFx;
}

const VERTEX = `in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 vWorld;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform vec3 uCam;
void main(void) {
  vec2 screen = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  vec2 position = screen;
  position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
  position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(position, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
  vWorld = (screen - uCam.xy) / uCam.z;
}`;

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

const WIND_FRAG = `precision highp float;
in vec2 vTextureCoord;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uTrees;
uniform vec4 uInputSize;
uniform vec3 uCam;
uniform float uTime;
uniform vec2 uWind;
uniform vec2 uPx;
${NOISE}
void main(void) {
  vec2 w = vWorld;
  float t = uTime;
  vec2 side = vec2(-uWind.y, uWind.x);
  // Gusts: broad bands rolling across the map with the wind.
  float gust = 0.5 + 0.5 * sin(dot(w, uWind) * 0.007 - t * 0.8);
  gust = 0.35 + 0.65 * gust * (0.6 + 0.4 * vnoise(w * 0.003 + t * 0.04));
  // Which tree this pixel belongs to (treeMap): the way to its trunk and its crown radius.
  vec4 tr = texture(uTrees, w / uPx);
  float radius = tr.b * 255.0;
  vec2 off;
  float light;
  if (radius > 0.5) {
    vec2 fromTrunk = -(tr.rg * 255.0 - 128.0);
    vec2 trunk = floor(w) - fromTrunk;
    float d = clamp(length(fromTrunk) / radius, 0.0, 1.3);
    // The whole tree leans with the gust, a little, at its own pace.
    float treePh = hash(trunk) * 6.2831;
    float lean = sin(t * (0.9 + hash(trunk + 5.3) * 0.4) + treePh);
    // Branches: the crown split into 5 to 7 boughs round the trunk, each swinging on its own;
    // neighbouring boughs blend so the crown does not tear. Tips move most, the trunk not at all.
    float nb = 5.0 + floor(hash(trunk + 9.1) * 3.0);
    float a = (atan(fromTrunk.y, fromTrunk.x) / 6.2831 + 0.5) * nb + hash(trunk + 2.7) * nb;
    float b0 = mod(floor(a), nb), b1 = mod(b0 + 1.0, nb);
    float k = smoothstep(0.15, 0.85, fract(a));
    float sw0 = sin(t * (1.5 + hash(trunk + b0) * 1.1) + hash(trunk + b0 + 0.5) * 6.2831);
    float sw1 = sin(t * (1.5 + hash(trunk + b1) * 1.1) + hash(trunk + b1 + 0.5) * 6.2831);
    float bough = mix(sw0, sw1, k);
    vec2 dir = length(fromTrunk) > 0.01 ? normalize(fromTrunk) : uWind;
    vec2 across = vec2(-dir.y, dir.x);
    off = uWind * (lean * 0.45 + 0.35) * gust * d
        + (across * 0.8 + uWind * 0.5) * bough * (0.5 + gust) * d * d * 1.5;
    light = bough * d * 0.05;
  } else {
    // Outside any crown found: gentle sway of the patch.
    float sway = sin(t * 1.3 + vnoise(w / 24.0) * 6.2831);
    off = uWind * (sway * 0.6 + 0.3) * gust;
    light = 0.0;
  }
  // Leaves: a small flutter on top, stronger in a gust.
  float flutter = (vnoise(w / 3.5 + vec2(t * 1.4, 0.0)) - 0.5) * 0.45 * gust;
  off += vec2(flutter, flutter * 0.6);
  vec4 c = texture(uTexture, vTextureCoord - off * uCam.z * uInputSize.zw);
  // Leaves turning in the wind catch the light.
  c.rgb *= 1.0 + light + flutter * 0.08;
  finalColor = c;
}`;

const WATER_FRAG = `precision highp float;
in vec2 vTextureCoord;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec3 uCam;
uniform float uTime;
uniform vec2 uWind;
${NOISE}
void main(void) {
  vec2 w = vWorld;
  float t = uTime;
  // Wavelets moving with the wind, and two slow swells crossing each other. Kept gentle (Arek 2026-12-08: "a bit more delicate").
  vec2 drift = uWind * t * 6.0;
  float n1 = vnoise((w - drift) / 11.0);
  float n2 = vnoise((w - drift * 0.7) / 7.0 + 31.0);
  float swell = 0.5 * sin(dot(w, vec2(0.09, 0.035)) - t * 1.4) + 0.5 * sin(dot(w, vec2(-0.03, 0.08)) - t * 1.0);
  vec2 off = vec2(n1 - 0.5, n2 - 0.5) * 1.6 + vec2(swell * 0.6, swell * 0.38);
  vec4 c = texture(uTexture, vTextureCoord - off * uCam.z * uInputSize.zw);
  // Lighter crests, darker troughs.
  c.rgb *= 0.96 + 0.06 * (swell * 0.5 + 0.5) + (n1 - 0.5) * 0.04;
  // Sun glints sparkling on the crests.
  // Small and soft, only where a bright patch of the surface and a crest meet, twinkling.
  float g = vnoise((w - drift * 1.3) / 1.6) * vnoise((w + drift) / 2.3 + 17.0) * vnoise(w / 30.0 + t * 0.1);
  float glint = smoothstep(0.22, 0.4, g) * (0.5 + 0.5 * sin(t * 4.0 + n1 * 20.0));
  c.rgb += vec3(0.9, 0.97, 1.0) * glint * 0.2 * c.a;
  float fleck = vnoise((w - drift * 2.2) * vec2(0.22, 0.55)) * vnoise((w - drift * 1.6) / 17.0 + 5.0);
  c.rgb += vec3(0.75, 0.86, 0.9) * smoothstep(0.42, 0.66, fleck) * 0.14 * c.a;
  finalColor = c;
}`;

/** A shader effect that moves with the picture (picture pixels, not screen pixels). */
export class PictureFilter extends Filter {
  constructor(fragment: string, name: string, extra: { trees?: Texture; px?: Vec2 } = {}) {
    super({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment, name }),
      resources: {
        fx: new UniformGroup({
          uCam: { value: new Float32Array([0, 0, 1]), type: "vec3<f32>" },
          uTime: { value: 0, type: "f32" },
          uWind: { value: new Float32Array(WIND), type: "vec2<f32>" },
          uPx: { value: new Float32Array(extra.px ?? [1, 1]), type: "vec2<f32>" },
        }),
        ...(extra.trees ? { uTrees: extra.trees.source } : {}),
      },
    });
  }
  update(time: number, cam: { x: number; y: number; s: number }) {
    const u = this.resources.fx.uniforms;
    u.uTime = time;
    const c = u.uCam as Float32Array;
    c[0] = cam.x; c[1] = cam.y; c[2] = cam.s;
  }
}

/** Wind in the tree crowns; `trees` is the crown map from treeMap.ts, `px` the picture size. */
export const windFilter = (trees: Texture, px: Vec2) => new PictureFilter(WIND_FRAG, "location-wind", { trees, px });
export const waterFilter = () => new PictureFilter(WATER_FRAG, "location-water");

interface Puff { s: Sprite; age: number; life: number; vx: number; vy: number; grow: number; peak: number; spin: number }

/**
 * Smoke, fire glow and fountains. `under` goes below the tree crowns (glows, fountains),
 * `over` above them (smoke rises over the roofs and the trees).
 */
export class PointEffects {
  readonly under = new Container();
  readonly over = new Container();
  private readonly glow = new Graphics();
  private readonly water = new Graphics();
  private readonly puffs: Puff[] = [];
  private readonly free: Sprite[] = [];
  private readonly emitters: { p: Vec2; every: number; next: number; heavy: boolean }[] = [];
  private readonly fires: [number, number, number][];
  private readonly fountains: [number, number, number][];
  private readonly falls: NonNullable<PlaceFx["falls"]>;
  private readonly sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
  private readonly puffTex: Texture;

  constructor(fx: PlaceFx) {
    this.puffTex = puffTexture();
    this.glow.blendMode = "add";
    this.under.addChild(this.water, this.glow);
    this.fires = fx.fires ?? [];
    this.fountains = fx.fountains ?? [];
    this.falls = fx.falls ?? [];
    // Not every house has its fire lit; the ones that do smoke at their own pace.
    for (const p of fx.chimneys ?? []) {
      if (Math.random() < 0.3) continue;
      this.emitters.push({ p, every: 0.5 + Math.random() * 0.6, next: Math.random() * 2, heavy: false });
    }
    for (const [x, y, size] of this.fires) if (size >= 0.8) this.emitters.push({ p: [x, y], every: 0.28, next: 0, heavy: true });
  }

  update(time: number, dt: number) {
    dt = Math.min(dt, 0.1);
    // Smoke.
    for (const e of this.emitters) {
      e.next -= dt;
      if (e.next > 0) continue;
      e.next += e.every * (0.7 + Math.random() * 0.6);
      const s = this.free.pop() ?? new Sprite(this.puffTex);
      s.anchor.set(0.5);
      s.position.set(e.p[0] + (Math.random() - 0.5) * 2, e.p[1] + (Math.random() - 0.5) * 2);
      s.rotation = Math.random() * 6.28;
      s.tint = e.heavy ? 0x9a9690 : 0xd8d4cc;
      this.over.addChild(s);
      const speed = 5 + Math.random() * 3;
      this.puffs.push({
        s, age: 0, life: (e.heavy ? 5 : 4) + Math.random() * 2,
        // Drifts with the wind and "up" (towards the top of the picture, the way the painting is tilted).
        vx: WIND[0] * speed + (Math.random() - 0.5) * 1.5, vy: WIND[1] * speed - 3.5 - Math.random() * 2,
        grow: e.heavy ? 0.55 : 0.5, peak: e.heavy ? 0.85 : 0.9, spin: (Math.random() - 0.5) * 0.4,
      });
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i];
      q.age += dt;
      const k = q.age / q.life;
      if (k >= 1) {
        q.s.removeFromParent();
        this.free.push(q.s);
        this.puffs.splice(i, 1);
        continue;
      }
      // Slows down and spreads as it rises.
      const slow = 1 - k * 0.5;
      q.s.x += q.vx * dt * slow;
      q.s.y += q.vy * dt * slow;
      q.s.rotation += q.spin * dt;
      q.s.scale.set((0.12 + k * q.grow) * 0.5);
      q.s.alpha = q.peak * Math.min(1, k * 5) * (1 - k);
    }

    // Fire: flickering light, embers rising.
    this.glow.clear();
    for (const [x, y, size] of this.fires) {
      const f = 0.75 + 0.15 * Math.sin(time * 13 + x) + 0.1 * Math.sin(time * 23 + y) + (Math.random() - 0.5) * 0.12;
      this.glow.circle(x, y, 16 * size * (0.9 + f * 0.15)).fill({ color: 0xff7a1a, alpha: 0.10 * f });
      this.glow.circle(x, y, 8 * size).fill({ color: 0xff9a30, alpha: 0.22 * f });
      this.glow.circle(x + Math.sin(time * 17) * 0.5, y, 3.2 * size).fill({ color: 0xffd070, alpha: 0.55 * f });
      if (size >= 0.8 && Math.random() < dt * 3) this.sparks.push({ x, y, vx: (Math.random() - 0.5) * 8 + WIND[0] * 4, vy: -8 - Math.random() * 8, age: 0, life: 0.8 + Math.random() * 0.8 });
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.life) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      this.glow.circle(sp.x, sp.y, 0.7).fill({ color: 0xffc060, alpha: 0.9 * (1 - sp.age / sp.life) });
    }

    this.water.clear();
    // Waterfalls: white streaks racing down, foam boiling at the foot, rings running out into the pool.
    for (const [x0, y0, x1, y1, width] of this.falls) {
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let k = 0; k < 46; k++) {
        const lane = (((k * 0.618) % 1) - 0.5) * width;
        const ph = (time * (0.9 + (k % 5) * 0.13) + k * 0.377) % 1;
        const fall = ph * ph * 0.5 + ph * 0.5; // gathering speed
        const x = x0 + dx * fall + nx * lane * (0.5 + fall * 0.6), y = y0 + dy * fall + ny * lane * (0.5 + fall * 0.6);
        this.water.moveTo(x, y).lineTo(x + (dx / len) * (2 + fall * 4), y + (dy / len) * (2 + fall * 4))
          .stroke({ width: 0.9, color: 0xf2fbff, alpha: 0.75 * Math.sin(ph * Math.PI) });
      }
      for (let k = 0; k < 22; k++) {
        const ph = (time * 1.1 + k * 0.29) % 1;
        const a = k * 2.4;
        const r = width * (0.15 + ph * 0.45);
        this.water.circle(x1 + Math.cos(a) * r, y1 + Math.sin(a) * r * 0.45 - Math.sin(ph * Math.PI) * 2, 0.8 + ph * 1.4)
          .fill({ color: 0xffffff, alpha: 0.6 * (1 - ph) });
      }
      for (let k = 0; k < 3; k++) {
        const ph = (time * 0.35 + k / 3) % 1;
        this.water.ellipse(x1, y1 + 4, width * (0.4 + ph * 0.8), width * (0.2 + ph * 0.45)).stroke({ width: 0.7, color: 0xe8f6ff, alpha: 0.4 * (1 - ph) });
      }
    }

    // Fountains: rings spreading over the basin, the jet sparkling, drops falling back.
    for (const [x, y, r] of this.fountains) {
      for (let k = 0; k < 3; k++) {
        const ph = ((time * 0.45 + k / 3) % 1);
        const rr = r * (0.3 + ph * 0.65);
        this.water.circle(x, y, rr).stroke({ width: 0.6, color: 0xe8f6ff, alpha: 0.45 * (1 - ph) });
      }
      const jet = 0.55 + 0.25 * Math.sin(time * 9) + 0.2 * Math.sin(time * 14.3);
      this.water.circle(x, y, 2.2).fill({ color: 0xffffff, alpha: 0.35 + 0.25 * jet });
      this.water.circle(x, y, 1.1).fill({ color: 0xffffff, alpha: 0.8 });
      for (let k = 0; k < 10; k++) {
        const a = k * 0.628 + time * 0.3;
        const ph = (time * 1.3 + k * 0.37) % 1;
        const d = 1.5 + ph * r * 0.55;
        this.water.circle(x + Math.cos(a) * d, y + Math.sin(a) * d - Math.sin(ph * Math.PI) * 2.5, 0.45).fill({ color: 0xffffff, alpha: 0.75 * (1 - ph) });
      }
    }
  }
}

/** A soft round puff of smoke (white; tinted per puff). */
function puffTexture(): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 6; i++) {
    const x = 32 + (Math.random() - 0.5) * 18, y = 32 + (Math.random() - 0.5) * 18, r = 14 + Math.random() * 12;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.6)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return Texture.from(c);
}

/**
 * Living touches on a painted location map: wind in the tree crowns, moving water, chimney smoke,
 * camp fires and fountains.
 *
 * Arek (2026-12-08): the first wind ("random displacement noise drifting over the crowns") looked
 * like everything was melting. Here the crowns sway as whole patches of about one tree, slowly, a
 * pixel or so, with gusts rolling across the map in the wind direction; the leaves only flutter a
 * little on top of that. The water gets ripples, rolling bands and glints instead of a faint wobble.
 *
 * Both filters work in picture pixels (the shader gets the camera), so the motion does not change
 * when the player zooms. Point effects come from public/maps2d/<place>/fx.json, placed by hand on
 * the painting (chimneys, fires, fountains).
 */
import { Container, Filter, GlProgram, Graphics, Sprite, Texture, UniformGroup } from "pixi.js";
import type { Vec2 } from "../../core/data/types";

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
uniform vec4 uInputSize;
uniform vec3 uCam;
uniform float uTime;
uniform vec2 uWind;
${NOISE}
void main(void) {
  vec2 w = vWorld;
  // Gusts: broad bands rolling across the map with the wind.
  float along = dot(w, uWind);
  float gust = 0.5 + 0.5 * sin(along * 0.007 - uTime * 0.8);
  gust = 0.35 + 0.65 * gust * (0.6 + 0.4 * vnoise(w * 0.003 + uTime * 0.04));
  // Every patch about one crown wide sways as a whole, at its own pace.
  float phase = vnoise(w / 24.0) * 6.2831;
  float pace = 1.3 + vnoise(w / 40.0 + 7.0) * 0.6;
  float sway = sin(uTime * pace + phase);
  // Leaves: a small flutter on top, stronger in a gust.
  float flutter = (vnoise(w / 4.0 + vec2(uTime * 1.2, 0.0)) - 0.5) * 0.5 * gust;
  vec2 side = vec2(-uWind.y, uWind.x);
  vec2 off = uWind * (sway * 0.9 + 0.5) * gust + side * sway * 0.2 + vec2(flutter, flutter * 0.6);
  vec4 c = texture(uTexture, vTextureCoord - off * uCam.z * uInputSize.zw);
  // Leaves turning in the wind catch the light.
  c.rgb *= 1.0 + sway * gust * 0.05 + flutter * 0.08;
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
  // Wavelets moving with the wind, and two slow swells crossing each other.
  vec2 drift = uWind * t * 6.0;
  float n1 = vnoise((w - drift) / 11.0);
  float n2 = vnoise((w - drift * 0.7) / 7.0 + 31.0);
  float swell = 0.5 * sin(dot(w, vec2(0.09, 0.035)) - t * 1.4) + 0.5 * sin(dot(w, vec2(-0.03, 0.08)) - t * 1.0);
  vec2 off = vec2(n1 - 0.5, n2 - 0.5) * 2.6 + vec2(swell * 0.7, swell * 0.45);
  vec4 c = texture(uTexture, vTextureCoord - off * uCam.z * uInputSize.zw);
  // Lighter crests, darker troughs.
  c.rgb *= 0.93 + 0.12 * (swell * 0.5 + 0.5) + (n1 - 0.5) * 0.08;
  // Sun glints sparkling on the crests.
  // Small and soft, only where a bright patch of the surface and a crest meet, twinkling.
  float g = vnoise((w - drift * 1.3) / 1.6) * vnoise((w + drift) / 2.3 + 17.0) * vnoise(w / 30.0 + t * 0.1);
  float glint = smoothstep(0.22, 0.4, g) * (0.5 + 0.5 * sin(t * 4.0 + n1 * 20.0));
  c.rgb += vec3(0.9, 0.97, 1.0) * glint * 0.28 * c.a;
  finalColor = c;
}`;

/** A shader effect that moves with the picture (picture pixels, not screen pixels). */
export class PictureFilter extends Filter {
  constructor(fragment: string, name: string) {
    super({
      glProgram: GlProgram.from({ vertex: VERTEX, fragment, name }),
      resources: {
        fx: new UniformGroup({
          uCam: { value: new Float32Array([0, 0, 1]), type: "vec3<f32>" },
          uTime: { value: 0, type: "f32" },
          uWind: { value: new Float32Array(WIND), type: "vec2<f32>" },
        }),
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

export const windFilter = () => new PictureFilter(WIND_FRAG, "location-wind");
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
  private readonly sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number }[] = [];
  private readonly puffTex: Texture;

  constructor(fx: PlaceFx) {
    this.puffTex = puffTexture();
    this.glow.blendMode = "add";
    this.under.addChild(this.water, this.glow);
    this.fires = fx.fires ?? [];
    this.fountains = fx.fountains ?? [];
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

    // Fountains: rings spreading over the basin, the jet sparkling, drops falling back.
    this.water.clear();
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

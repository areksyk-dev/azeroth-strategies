import type { Kind } from "./crowd";

/**
 * Soldiers seen straight from above, facing right, drawn once onto small canvases.
 * Frames: 0 step, 1 stand, 2 step, 3 blow or shot, 4 fallen.
 */
export interface Team { main: string; dark: string; light: string; metal: string; horse: string; glow: string; rgb: [number, number, number] }

export const TEAMS: { own: Team; foe: Team; outlaw: Team } = {
  own: { main: "#3f74b8", dark: "#1f3f70", light: "#8db6e6", metal: "#8fa6c0", horse: "#6b4a30", glow: "#7fe0ff", rgb: [70, 150, 255] },
  foe: { main: "#a83a2a", dark: "#5c1a14", light: "#e08a6a", metal: "#96705f", horse: "#3b2a22", glow: "#ffb347", rgb: [255, 72, 48] },
  outlaw: { main: "#8c3326", dark: "#3a120e", light: "#b5533c", metal: "#4a3a30", horse: "#3b2a22", glow: "#ffb347", rgb: [255, 72, 48] },
};

export const FRAMES = 5;
const TAU = Math.PI * 2;

function figure(kind: Kind, t: Team, frame: number, px: number): HTMLCanvasElement {
  const c = Object.assign(document.createElement("canvas"), { width: px, height: px });
  const k = c.getContext("2d")!;
  k.scale(px / 64, px / 64); k.translate(32, 32); k.lineJoin = k.lineCap = "round";
  const el = (x: number, y: number, a: number, b: number, f: string, r = 0, line: string | null = "#1a130d") => {
    k.beginPath(); k.ellipse(x, y, a, b, r, 0, TAU); k.fillStyle = f; k.fill();
    if (line) { k.lineWidth = 2; k.strokeStyle = line; k.stroke(); }
  };
  const ln = (x: number, y: number, X: number, Y: number, w: number, f: string) => {
    k.beginPath(); k.moveTo(x, y); k.lineTo(X, Y); k.lineWidth = w + 2.4; k.strokeStyle = "#1a130d"; k.stroke(); k.lineWidth = w; k.strokeStyle = f; k.stroke();
  };
  const step = frame === 0 ? 6 : frame === 2 ? -6 : 0, hit = frame === 3;
  if (kind === "cav") {
    if (frame === 4) { el(-2, 0, 23, 8, t.horse); el(22, 5, 9, 4.5, t.horse, 0.6); ln(-8, 7, -3, 18, 3, t.horse); ln(8, 7, 14, 18, 3, t.horse); el(-6, -16, 9, 5.5, t.main, 0.4); return c; }
    el(0, 2, 27, 11, "#0005", 0, null);
    const L = frame === 1 ? 2 : frame === 0 ? 7 : -5;
    ln(10, -6, 15 + L, -7, 3, t.horse); ln(10, 6, 15 - L, 7, 3, t.horse); ln(-12, -6, -16 - L, -7, 3, t.horse); ln(-12, 6, -16 + L, 7, 3, t.horse);
    ln(-20, 0, -29, step / 3, 3, "#1c130d"); el(-3, 0, 18, 8, t.horse); ln(12, 0, 20, 0, 7, t.horse); el(24, 0, 6, 3.6, t.horse);
    el(-5, 0, 9.5, 8.5, t.dark); el(-3, 0, 5.5, 10, t.main); ln(-4, 9, hit ? 31 : 25, 7, 2, "#d8c7a0"); el(-2, 0, 4.8, 4.8, t.metal);
    return c;
  }
  if (kind === "siege") {
    if (frame === 4) { ln(-18, -10, 14, 12, 6, "#4a3422"); ln(-14, 14, 18, -8, 5, "#5a4028"); el(-10, 12, 7, 7, "#3a2a1c"); return c; }
    el(2, 3, 26, 20, "#0005", 0, null);
    for (const y of [-17, 17]) { el(-12, y, 8, 4, "#3a2a1c"); el(14, y, 8, 4, "#3a2a1c"); }
    ln(-22, -10, 22, -10, 6, "#7a5530"); ln(-22, 10, 22, 10, 6, "#7a5530"); ln(-14, -10, -14, 10, 5, "#5a4028"); ln(12, -10, 12, 10, 5, "#5a4028");
    ln(-24, 0, hit ? 30 : 20, 0, 5, "#9a7040"); el(hit ? 30 : 20, 0, 6, 6, "#5d5a55"); el(-6, 0, 7, 7, t.main); el(-6, 0, 3.5, 3.5, t.light, 0, null);
    return c;
  }
  if (frame === 4) {
    ln(-16, 5, -25, 10, 5, "#3a2a1c"); ln(-16, -4, -26, -5, 5, "#3a2a1c"); ln(0, 10, 9, 20, 5, t.dark); ln(0, -10, -2, -21, 5, t.dark);
    el(-5, 0, 14, 9, t.main); el(13, 1, 7, 7, kind === "inf" ? t.metal : "#8a6444");
    if (kind === "inf") el(-3, 22, 9, 9, t.dark);
    return c;
  }
  el(1, 2, 19, 20, "#0005", 0, null);
  ln(-2, -7, 5 + step, -7, 6, "#3a2a1c"); ln(-2, 7, 5 - step, 7, 6, "#3a2a1c");
  if (kind === "boss") {
    // A great beast: broad shoulders, horns and claws.
    ln(4, 17, hit ? 29 : 18, hit ? 8 : 22, 8, t.dark); ln(4, -17, hit ? 29 : 18, hit ? -8 : -22, 8, t.dark);
    el(-4, 0, 17, 24, t.dark); el(-5, 0, 11, 17, t.main, 0, null); el(10, 0, 11, 11, t.dark);
    ln(14, -8, 27, -15, 3, "#e6dcc0"); ln(14, 8, 27, 15, 3, "#e6dcc0"); el(15, -4, 2, 2, "#ffd060", 0, null); el(15, 4, 2, 2, "#ffd060", 0, null);
  } else if (kind === "inf") {
    ln(2, 13, hit ? 17 : 11, hit ? 9 : 16, 5, t.main);
    ln(hit ? 17 : 11, hit ? 9 : 16, hit ? 31 : 21, hit ? 0 : 22, 3, "#e8edf2");
    el(-2, 0, 9, 16, t.main); el(-4, 0, 5, 13, t.dark, 0, null);
    el(11, -11, 6, 11, t.dark, 0.25); el(12, -11, 3.4, 7.5, t.light, 0.25, null);
    el(1, 0, 7.5, 7.5, t.metal); ln(-4, 0, 5, 0, 1.6, t.light);
  } else if (kind === "arc") {
    el(-9, 7, 7, 3.6, "#6b4526", 0.6);
    el(-1, 0, 8, 14, t.main); ln(2, -10, 15, -3, 4, t.main); ln(1, 11, hit ? 2 : 12, hit ? 8 : 3, 4, t.main);
    k.beginPath(); k.arc(5, 0, 18, -1, 1); k.lineWidth = 5; k.strokeStyle = "#1a130d"; k.stroke(); k.lineWidth = 2.8; k.strokeStyle = "#b98748"; k.stroke();
    k.beginPath(); k.moveTo(14.7, -15); k.lineTo(hit ? 3 : 14, 0); k.lineTo(14.7, 15); k.lineWidth = 1; k.strokeStyle = "#eee"; k.stroke();
    el(0, 0, 7, 7, t.dark); el(2, 0, 4, 4, t.light, 0, null);
  } else {
    const priest = kind === "priest", robe = priest ? "#e8dfc4" : t.main, shine = priest ? "#ffe9a0" : t.glow;
    el(-5, 0, 16, 15, t.dark); el(-3, 0, 12, 12, robe); ln(3, 11, hit ? 18 : 12, 10, 4, robe); ln(5, 17, hit ? 27 : 20, 6, 2.6, "#7a5530");
    const o = k.createRadialGradient(hit ? 28 : 21, 5, 0, hit ? 28 : 21, 5, hit ? 13 : 9);
    o.addColorStop(0, "#fff"); o.addColorStop(0.35, shine); o.addColorStop(1, "#0000"); k.fillStyle = o; k.fillRect(6, -12, 42, 34);
    el(0, 0, 10, 10, priest ? "#cfc3a0" : t.dark); el(-2, 0, 5.5, 5.5, priest ? t.main : t.light);
  }
  return c;
}

const cache = new Map<string, HTMLCanvasElement[][]>();
/** [small, large] pictures of each frame; the large one is used when zoomed in. */
export function sprites(kind: Kind, team: Team): HTMLCanvasElement[][] {
  const key = kind + team.main + team.metal;
  let s = cache.get(key);
  if (!s) {
    const big = kind === "boss" ? 192 : 96;
    s = [0, 1, 2, 3, 4].map((f) => [figure(kind, team, f, 32), figure(kind, team, f, big)]);
    cache.set(key, s);
  }
  return s;
}

/** A soft round spot: dust, smoke, fire, frost. */
export function soft(stops: [number, string][], n = 64): HTMLCanvasElement {
  const c = Object.assign(document.createElement("canvas"), { width: n, height: n });
  const k = c.getContext("2d")!, o = k.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [p, col] of stops) o.addColorStop(p, col);
  k.fillStyle = o; k.fillRect(0, 0, n, n);
  return c;
}

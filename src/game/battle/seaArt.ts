import type { ShipKind } from "../../core/data/naval";
import { SEA_H, SEA_W, SKERRIES } from "../../core/battle/seaSim";

/**
 * Pictures of the sea battle, all drawn in code: the sea with its skerries, hulls and sails from above,
 * the crews, the ghosts and the beast. Every picture is painted once at SCALE pixels per unit and reused.
 */
export const SCALE = 4;
/** Ships are drawn a little larger than the rules see them, so the crews can be told apart. */
export const SHIP_DRAW = 1.28;
export type SeaLook = "ship" | "ghost" | "beast";

export const HULL_SIZE: Record<ShipKind, { long: number; wide: number }> = {
  warship: { long: 48, wide: 14 },
  transport: { long: 42, wide: 16.5 },
};

/** A small repeatable stream of numbers for the paintings and the crews; never touches the rules. */
export function dice(seed: number) {
  let s = seed | 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return [c, c.getContext("2d")!];
}

export function tint(color: string, other: string, t: number) {
  const parse = (c: string) => {
    let h = c.replace("#", "");
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = parse(color), b = parse(other);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

/** Soft round spot: smoke, glow, foam. */
export function spot(stops: [number, string][], size = 64): HTMLCanvasElement {
  const [c, k] = sheet(size, size);
  const g = k.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) g.addColorStop(p, col);
  k.fillStyle = g;
  k.fillRect(0, 0, size, size);
  return c;
}

/** The one shared sea: depth, swell, shallows and skerries. */
export function paintSea(scale = 2): HTMLCanvasElement {
  const margin = 160;
  const [c, k] = sheet((SEA_W + margin * 2) * scale, (SEA_H + margin * 2) * scale);
  const r = dice(77);
  k.scale(scale, scale);
  k.translate(margin, margin);
  const deep = k.createLinearGradient(0, -margin, SEA_W * 0.4, SEA_H + margin);
  deep.addColorStop(0, "#1f5a68");
  deep.addColorStop(0.5, "#174a5b");
  deep.addColorStop(1, "#113a4c");
  k.fillStyle = deep;
  k.fillRect(-margin, -margin, SEA_W + margin * 2, SEA_H + margin * 2);
  // Broad patches of lighter and darker water.
  for (let i = 0; i < 90; i++) {
    const x = r() * (SEA_W + margin * 2) - margin, y = r() * (SEA_H + margin * 2) - margin, s = 60 + r() * 170;
    const g = k.createRadialGradient(x, y, 0, x, y, s), light = r() < 0.5;
    g.addColorStop(0, light ? "rgba(74,148,152,.16)" : "rgba(6,28,42,.2)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    k.fillStyle = g;
    k.save(); k.translate(x, y); k.scale(1.8, 0.7); k.translate(-x, -y); k.fillRect(x - s, y - s, s * 2, s * 2); k.restore();
  }
  // The swell: thousands of short, broken crests running the same way.
  k.lineCap = "round";
  for (let i = 0; i < 9500; i++) {
    const x = r() * (SEA_W + margin * 2) - margin, y = r() * (SEA_H + margin * 2) - margin, l = 4 + r() * 15, up = r() * 2.4;
    k.strokeStyle = r() < 0.62 ? `rgba(150,206,204,${0.05 + r() * 0.12})` : `rgba(4,26,38,${0.08 + r() * 0.16})`;
    k.lineWidth = 0.4 + r() * 0.9;
    k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + l / 2, y - up, x + l, y + up * 0.3); k.stroke();
  }
  for (const [x, y, rad] of SKERRIES) skerry(k, x, y, rad, r);
  return c;
}

function blob(k: CanvasRenderingContext2D, x: number, y: number, rad: number, rough: number, r: () => number) {
  const n = 18, pts = Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2, d = rad * (1 - rough / 2 + r() * rough);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  k.beginPath();
  for (let i = 0; i <= n; i++) {
    const p = pts[i % n], q = pts[(i + 1) % n];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    if (!i) k.moveTo(mx, my);
    else k.quadraticCurveTo(p[0], p[1], mx, my);
  }
  k.closePath();
}

function skerry(k: CanvasRenderingContext2D, x: number, y: number, rad: number, r: () => number) {
  const shoal = k.createRadialGradient(x, y, rad * 0.5, x, y, rad * 2.1);
  shoal.addColorStop(0, "rgba(120,196,178,.62)");
  shoal.addColorStop(0.5, "rgba(84,164,158,.34)");
  shoal.addColorStop(1, "rgba(60,130,140,0)");
  k.fillStyle = shoal;
  k.beginPath(); k.arc(x, y, rad * 2.1, 0, 7); k.fill();
  // Surf, rock, moss and the lit side.
  for (const [grow, a] of [[1.2, 0.2], [1.1, 0.45], [1.03, 0.8]] as const) { blob(k, x, y, rad * grow, 0.2, r); k.fillStyle = `rgba(232,246,240,${a})`; k.fill(); }
  blob(k, x + 1, y + 2, rad * 0.98, 0.28, r); k.fillStyle = "#2f3431"; k.fill();
  blob(k, x, y, rad * 0.9, 0.3, r); k.fillStyle = "#6d7065"; k.fill();
  k.save(); k.clip();
  for (let i = 0; i < rad * 3; i++) {
    const a = r() * 7, d = Math.sqrt(r()) * rad * 0.85, s = 2 + r() * rad * 0.2;
    blob(k, x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0.6, r);
    k.fillStyle = ["#8c8d7e", "#565a51", "#7d7f71", "#5c6b43", "#6f7f4c", "#a3a28f"][Math.floor(r() * 6)];
    k.fill();
  }
  const light = k.createLinearGradient(x - rad, y - rad, x + rad, y + rad);
  light.addColorStop(0, "rgba(255,246,214,.3)");
  light.addColorStop(0.5, "rgba(0,0,0,0)");
  light.addColorStop(1, "rgba(0,10,16,.5)");
  k.fillStyle = light;
  k.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  k.restore();
}

/** Outline of a hull lying along x, bow to the right. */
function hullPath(k: CanvasRenderingContext2D, kind: ShipKind, grow = 0) {
  const { long, wide } = HULL_SIZE[kind], a = long / 2 + grow, b = wide / 2 + grow;
  k.beginPath();
  if (kind === "warship") {
    k.moveTo(a, 0);
    k.bezierCurveTo(a * 0.82, -b * 0.75, a * 0.5, -b, a * 0.1, -b);
    k.lineTo(-a * 0.78, -b * 0.86);
    k.quadraticCurveTo(-a, -b * 0.8, -a, -b * 0.55);
    k.lineTo(-a, b * 0.55);
    k.quadraticCurveTo(-a, b * 0.8, -a * 0.78, b * 0.86);
    k.lineTo(a * 0.1, b);
    k.bezierCurveTo(a * 0.5, b, a * 0.82, b * 0.75, a, 0);
  } else {
    k.moveTo(a, 0);
    k.bezierCurveTo(a * 0.98, -b * 0.6, a * 0.75, -b, a * 0.35, -b);
    k.lineTo(-a * 0.7, -b * 0.95);
    k.quadraticCurveTo(-a, -b * 0.8, -a, -b * 0.4);
    k.lineTo(-a, b * 0.4);
    k.quadraticCurveTo(-a, b * 0.8, -a * 0.7, b * 0.95);
    k.lineTo(a * 0.35, b);
    k.bezierCurveTo(a * 0.75, b, a * 0.98, b * 0.6, a, 0);
  }
  k.closePath();
}

const PAD = 12;
const cache = new Map<string, HTMLCanvasElement>();
function once(key: string, make: () => HTMLCanvasElement) {
  let c = cache.get(key);
  if (!c) cache.set(key, (c = make()));
  return c;
}

/** The hull and deck, bow to the right. */
export function hullPicture(kind: ShipKind, color: string, look: SeaLook) {
  return once(`hull:${kind}:${color}:${look}`, () => {
    const { long, wide } = HULL_SIZE[kind];
    const [c, k] = sheet((long + PAD * 2) * SCALE, (wide + PAD * 2) * SCALE);
    const r = dice(kind === "warship" ? 5 : 9);
    k.scale(SCALE, SCALE);
    k.translate(long / 2 + PAD, wide / 2 + PAD);
    const ghost = look === "ghost";
    const wood = ghost ? ["#31534f", "#5f8f86", "#44706a"] : kind === "warship" ? ["#38200f", "#a87a48", "#8b6036"] : ["#43290f", "#bb8f58", "#9c7243"];
    // Bowsprit, side of the hull, wale in the team colour, deck.
    k.strokeStyle = wood[0]; k.lineCap = "round";
    k.lineWidth = 1.5; k.beginPath(); k.moveTo(long / 2 - 3, 0); k.lineTo(long / 2 + (kind === "warship" ? 10 : 6), 0); k.stroke();
    hullPath(k, kind, 0.9); k.fillStyle = wood[0]; k.fill();
    hullPath(k, kind, 0.1); k.strokeStyle = ghost ? tint(color, "#dffcf4", 0.3) : tint(color, "#ffffff", 0.12); k.lineWidth = 1.3; k.stroke();
    hullPath(k, kind, -0.9); k.fillStyle = wood[2]; k.fill();
    k.save();
    k.clip();
    for (let y = -wide / 2; y < wide / 2; y += 1.15) {
      let x = -long / 2 - r() * 8;
      while (x < long / 2) {
        const l = 6 + r() * 9;
        k.fillStyle = tint(wood[2].startsWith("#") ? wood[2] : "#8b6036", r() < 0.5 ? wood[1] : wood[0], 0.1 + r() * 0.4);
        k.fillRect(x, y, l - 0.18, 1);
        x += l;
      }
    }
    // Quarterdeck, hatches, rails.
    const stern = -long / 2;
    k.fillStyle = tint(wood[1], wood[0], 0.12); k.fillRect(stern, -wide / 2, long * 0.2, wide);
    k.fillStyle = "rgba(20,10,4,.5)"; k.fillRect(stern + long * 0.2, -wide / 2, 0.8, wide);
    k.fillStyle = "rgba(20,10,4,.28)"; k.fillRect(stern + long * 0.2 + 0.8, -wide / 2, 1.2, wide);
    if (kind === "transport") {
      for (const x of [-8.5, 2.5]) {
        k.fillStyle = "#2a190b"; k.fillRect(x, -4.2, 8, 8.4);
        for (let i = 0; i < 9; i++) {
          k.fillStyle = ["#c7a468", "#8d6a3c", "#a8553c", "#b8ab86", "#6f7f56"][Math.floor(r() * 5)];
          const px = x + 0.7 + (i % 3) * 2.4, py = -3.6 + Math.floor(i / 3) * 2.5;
          if (i % 4) k.fillRect(px, py, 2, 2);
          else { k.beginPath(); k.arc(px + 1, py + 1, 1, 0, 7); k.fill(); }
        }
      }
    } else {
      for (const x of [-7, 5]) {
        k.fillStyle = "#23150a"; k.fillRect(x, -2, 5, 4);
        k.strokeStyle = ghost ? "#7ab8ac" : "#c39a5f"; k.lineWidth = 0.28;
        for (let i = 1; i < 5; i++) { k.beginPath(); k.moveTo(x + i, -2); k.lineTo(x + i, 2); k.stroke(); }
        for (let i = -1; i < 2; i++) { k.beginPath(); k.moveTo(x, i); k.lineTo(x + 5, i); k.stroke(); }
      }
    }
    const shade = k.createLinearGradient(0, -wide / 2, 0, wide / 2);
    shade.addColorStop(0, "rgba(255,240,200,.18)"); shade.addColorStop(0.5, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.32)");
    k.fillStyle = shade; k.fillRect(-long / 2, -wide / 2, long, wide);
    k.restore();
    // Guns along the sides.
    const guns = kind === "warship" ? 7 : 2;
    for (let i = 0; i < guns; i++) {
      const x = (i - (guns - 1) / 2) * 5.2 / SHIP_DRAW;
      for (const s of [-1, 1]) {
        const y = s * (wide / 2 - 1.5);
        k.fillStyle = ghost ? "#24413d" : "#5a3a1e"; k.fillRect(x - 0.9, y - 1, 1.8, 2);
        k.fillStyle = ghost ? "#a9e8da" : "#1b1d20"; k.fillRect(x - 0.5, Math.min(y, y + s * 2.7), 1, 2.7);
      }
    }
    // Wheel and stern lantern.
    k.strokeStyle = ghost ? "#a9e8da" : "#2c180a"; k.lineWidth = 0.5; k.beginPath(); k.arc(stern + long * 0.14, 0, 1.3, 0, 7); k.stroke();
    k.fillStyle = ghost ? "#c9fff0" : "#ffd989"; k.beginPath(); k.arc(stern + 0.8, 0, 0.9, 0, 7); k.fill();
    return c;
  });
}

/** Masts and sails seen from above; `full` 0..1 is how much wind they hold. */
export function sailPicture(kind: ShipKind, color: string, look: SeaLook, torn: boolean) {
  return once(`sail:${kind}:${color}:${look}:${torn}`, () => {
    const { long, wide } = HULL_SIZE[kind], reach = 9;
    const [c, k] = sheet((long + PAD * 2) * SCALE, (wide + (PAD + reach) * 2) * SCALE);
    const r = dice(torn ? 31 : 3);
    k.scale(SCALE, SCALE);
    k.translate(long / 2 + PAD, wide / 2 + PAD + reach);
    const ghost = look === "ghost";
    const masts = kind === "warship" ? [[-13.5, 9.2], [0.5, 12], [13, 10]] : [[-9, 9.5], [9.5, 10.5]];
    for (const [x, half] of masts) {
      // The yard, then the canvas bellying forward, darker where it falls away.
      const belly = 6.2;
      const cloth = k.createLinearGradient(x - 1, 0, x + belly + 1, 0);
      const base = ghost ? "#a9d8cc" : "#efe2c2";
      cloth.addColorStop(0, tint(base, "#5a4a30", ghost ? 0.1 : 0.3));
      cloth.addColorStop(0.45, base);
      cloth.addColorStop(1, tint(base, "#ffffff", 0.45));
      const shape = () => {
        k.beginPath(); k.moveTo(x, -half);
        k.quadraticCurveTo(x + belly * 1.9, 0, x, half);
        k.quadraticCurveTo(x - 0.6, 0, x, -half);
        k.closePath();
      };
      k.save();
      k.shadowColor = "rgba(0,0,0,.5)"; k.shadowBlur = 6; k.shadowOffsetX = 5; k.shadowOffsetY = 8;
      shape(); k.fillStyle = cloth; k.globalAlpha = ghost ? 0.62 : 0.93; k.fill();
      k.restore();
      k.save(); shape(); k.clip();
      // A band in the team colour across every sail, seams along the cloth.
      k.fillStyle = color; k.globalAlpha = ghost ? 0.35 : 0.82; k.fillRect(x - 2, -half * 0.17, 12, half * 0.34);
      k.globalAlpha = 0.25; k.strokeStyle = "#4b3a20"; k.lineWidth = 0.25;
      for (let y = -half; y < half; y += 2.1) { k.beginPath(); k.moveTo(x, y); k.lineTo(x + 9, y * 0.86); k.stroke(); }
      if (torn) {
        k.globalAlpha = 1; k.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 7; i++) { k.beginPath(); k.ellipse(x + r() * 5, (r() - 0.5) * half * 1.7, 0.5 + r() * 1.7, 0.4 + r() * 1.2, r() * 3, 0, 7); k.fill(); }
      }
      k.restore();
      k.strokeStyle = ghost ? "#8fcabd" : "#3b2310"; k.lineCap = "round"; k.lineWidth = 0.95;
      k.beginPath(); k.moveTo(x, -half - 0.6); k.lineTo(x, half + 0.6); k.stroke();
      k.fillStyle = ghost ? "#d5fff4" : "#5e3c1d"; k.beginPath(); k.arc(x, 0, 1.25, 0, 7); k.fill();
      k.strokeStyle = "rgba(255,235,190,.6)"; k.lineWidth = 0.3; k.beginPath(); k.arc(x, 0, 0.8, 3.4, 5.2); k.stroke();
    }
    // Jib: a small three-cornered sail at the bow.
    k.fillStyle = ghost ? "rgba(169,216,204,.55)" : "rgba(244,233,204,.92)";
    k.beginPath(); k.moveTo(long / 2 + 8, 0); k.quadraticCurveTo(long / 2 - 2, 3.4, long / 2 - 7, 1.2); k.closePath(); k.fill();
    return c;
  });
}

/** A crewman from above; frame 0/1 = strides, 2 = blow, 3 = fallen. */
export function sailorPicture(color: string, look: SeaLook, frame: number, hat: number) {
  return once(`man:${color}:${look}:${frame}:${hat}`, () => {
    const S = 48, [c, k] = sheet(S, S);
    k.translate(S / 2, S / 2);
    const ghost = look === "ghost", line = ghost ? "#17403a" : "#150d07";
    const el = (x: number, y: number, a: number, b: number, fill: string, rot = 0) => {
      k.beginPath(); k.ellipse(x, y, a, b, rot, 0, 7); k.fillStyle = fill; k.fill(); k.strokeStyle = line; k.lineWidth = 1.6; k.stroke();
    };
    const limb = (x: number, y: number, X: number, Y: number, w: number, fill: string) => {
      k.lineCap = "round"; k.strokeStyle = line; k.lineWidth = w + 2.2; k.beginPath(); k.moveTo(x, y); k.lineTo(X, Y); k.stroke();
      k.strokeStyle = fill; k.lineWidth = w; k.beginPath(); k.moveTo(x, y); k.lineTo(X, Y); k.stroke();
    };
    const coat = ghost ? tint(color, "#dffff6", 0.55) : color, skin = ghost ? "#d9fff4" : ["#e2b48c", "#b97f55", "#d6a077"][hat % 3];
    const boots = ghost ? "#5fa395" : "#3a2716", steel = ghost ? "#eafffa" : "#d8dee2";
    if (frame === 3) {
      limb(-3, -4, -9, -10, 4, boots); limb(2, -4, 6, -11, 4, boots);
      el(0, 2, 7.5, 9, tint(color, "#1a120a", 0.35)); el(2, 13, 5, 5, skin);
      return c;
    }
    const s = frame === 0 ? 1 : frame === 1 ? -1 : 0;
    // Facing right (x+).
    limb(-1, -4, s * 5, -4, 4, boots); limb(-1, 4, -s * 5, 4, 4, boots);
    limb(0, -8, frame === 2 ? 11 : 6 - s * 3, -9, 3.6, skin); limb(0, 8, frame === 2 ? 12 : 6 + s * 3, frame === 2 ? 5 : 9, 3.6, skin);
    if (frame === 2) limb(12, 5, 21, -1, 1.8, steel); else limb(6 + s * 3, 9, 15 + s * 2, 12, 1.6, steel);
    el(0, 0, 6, 9.5, coat);
    k.fillStyle = "rgba(255,255,255,.22)"; k.beginPath(); k.ellipse(1.5, -3.5, 2.5, 4, 0, 0, 7); k.fill();
    el(1, 0, 5, 5, hat % 2 ? skin : ghost ? "#bff3e6" : "#7b2f22");
    if (hat % 2) { k.fillStyle = ghost ? "#9adccd" : ["#33231a", "#6d4a26", "#1d1a18"][hat % 3]; k.beginPath(); k.arc(0, 0, 4.4, 1.2, 5.1); k.fill(); }
    return c;
  });
}

/** The beast's back, drawn over its waving arms (those are live, see SeaBattleView). */
export function beastPicture(color: string) {
  return once(`beast:${color}`, () => {
    const S = 60, [c, k] = sheet(S * SCALE, S * SCALE), r = dice(12);
    k.scale(SCALE, SCALE); k.translate(S / 2, S / 2);
    const g = k.createRadialGradient(-3, -5, 2, 0, 0, 22);
    g.addColorStop(0, tint(color, "#e6ffd8", 0.45)); g.addColorStop(0.55, color); g.addColorStop(1, tint(color, "#02110f", 0.7));
    k.fillStyle = g;
    k.beginPath(); k.moveTo(15, 0); k.bezierCurveTo(13, -11, -4, -12, -20, -5); k.quadraticCurveTo(-26, 0, -20, 5); k.bezierCurveTo(-4, 12, 13, 11, 15, 0); k.fill();
    k.save(); k.clip();
    for (let i = 0; i < 70; i++) {
      k.fillStyle = r() < 0.5 ? "rgba(6,28,24,.35)" : "rgba(214,255,206,.2)";
      k.beginPath(); k.ellipse(-22 + r() * 36, (r() - 0.5) * 20, 0.5 + r() * 1.6, 0.4 + r(), r() * 3, 0, 7); k.fill();
    }
    k.restore();
    k.strokeStyle = "rgba(5,24,20,.6)"; k.lineWidth = 0.7;
    for (let i = 0; i < 6; i++) { k.beginPath(); k.moveTo(-17 + i * 4.4, -6 - Math.sin(i / 5 * 3) * 3); k.quadraticCurveTo(-14 + i * 4.4, 0, -17 + i * 4.4, 6 + Math.sin(i / 5 * 3) * 3); k.stroke(); }
    for (const s of [-1, 1]) {
      k.fillStyle = "#ffd667"; k.beginPath(); k.ellipse(9, s * 5.6, 2.3, 1.7, s * 0.5, 0, 7); k.fill();
      k.fillStyle = "#160e04"; k.beginPath(); k.ellipse(9.4, s * 5.6, 0.6, 1.5, 0, 0, 7); k.fill();
    }
    return c;
  });
}

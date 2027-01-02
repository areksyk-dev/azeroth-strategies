import * as THREE from "three";
import { mapSymbol } from "../art/sheetArt";

/**
 * Map badges for parties (armies, scouts, builders, bandit bands), in the same manner as the
 * wild-monster badges (see wildIcons.ts): a dark round badge with a glow and a ring in the
 * faction colour, a light glyph and, for anything that fights, its strength in a pill
 * underneath. A soft sheen across the top makes them look slightly glossy, like enamel.
 * Drawn on a canvas: original art, no image files.
 */
export type UnitBadgeKind = "scout" | "builder" | "settlers" | "army" | "raiders" | "port" | "ship" | "airship";

const DISC = "#0d1219";
const GLYPH = "#f4ead2";
const RAIDERS = "#c8262b";
/** The player's own parties: their glyph glows green, as their ring does. */
const OWN = "#46d878";
const OWN_GLYPH = "#c4ffd6";

const cache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

/** Badge of a party; `power` (already formatted) adds the strength pill. */
export function unitBadgeTexture(kind: UnitBadgeKind, color: string, power?: string): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `${kind}:${color}:${power ?? ""}:${mapSymbol(kind) ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = unitBadgeCanvas(kind, color, power);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const out = { tex, aspect: c.width / c.height };
  cache.set(key, out);
  return out;
}

/** "+2": orders a party has waiting behind the one it is on. */
export function queueBadgeTexture(count: number): THREE.CanvasTexture {
  const key = `queue:${count}`;
  const hit = cache.get(key);
  if (hit) return hit.tex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = DISC;
  ctx.beginPath(); ctx.arc(32, 32, 28, 0, 7); ctx.fill();
  ctx.strokeStyle = "#ffb63d"; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = GLYPH;
  ctx.font = "bold 30px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`+${count}`, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, { tex, aspect: 1 });
  return tex;
}

export function unitBadgeCanvas(kind: UnitBadgeKind, color: string, power?: string): HTMLCanvasElement {
  const S = 128, pill = power != null ? 44 : 0;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S + pill;
  const ctx = c.getContext("2d")!;
  const ring = kind === "raiders" ? RAIDERS : color;
  const cx = S / 2, cy = S / 2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Glow in the ring colour, then a dark disc lit a little from the top left.
  const glow = ctx.createRadialGradient(cx, cy, 30, cx, cy, 64);
  glow.addColorStop(0, withAlpha(ring, 0.67));
  glow.addColorStop(1, withAlpha(ring, 0));
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 64, 0, 7); ctx.fill();
  const disc = ctx.createRadialGradient(cx - 14, cy - 18, 4, cx, cy, 48);
  disc.addColorStop(0, "#26313f");
  disc.addColorStop(1, DISC);
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.fill();
  // The ring, brighter at the top as if polished.
  const rim = ctx.createLinearGradient(0, cy - 50, 0, cy + 50);
  rim.addColorStop(0, mix(ring, "#ffffff", 0.45));
  rim.addColorStop(0.5, ring);
  rim.addColorStop(1, mix(ring, "#000000", 0.35));
  ctx.strokeStyle = rim; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 7); ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = kind === "raiders" ? ring : color === OWN ? OWN_GLYPH : GLYPH;
  ctx.strokeStyle = ctx.fillStyle;
  const painted = mapSymbol(kind);
  if (painted) ctx.drawImage(painted, -33, -33, 66, 66);
  else if (kind === "army") shield(ctx, ring);
  else if (kind === "scout") spyglass(ctx);
  else if (kind === "builder") hammer(ctx);
  else if (kind === "settlers") wagon(ctx);
  else if (kind === "port") anchor(ctx);
  else if (kind === "ship") ship(ctx);
  else if (kind === "airship") airship(ctx);
  else daggers(ctx);
  ctx.restore();

  // Sheen: a soft white crescent over the top half of the badge.
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 43, 0, 7); ctx.clip();
  const sheen = ctx.createLinearGradient(0, cy - 44, 0, cy + 4);
  sheen.addColorStop(0, "rgba(255,255,255,0.30)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.beginPath(); ctx.ellipse(cx, cy - 22, 40, 26, 0, 0, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(cx - 20, cy - 30, 7, 3.5, -0.6, 0, 7); ctx.fill();

  if (power != null) {
    const w = 104, h = 34, x = cx - w / 2, y = S + 4;
    const bg = ctx.createLinearGradient(0, y, 0, y + h);
    bg.addColorStop(0, "#26313f");
    bg.addColorStop(1, DISC);
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = ring; ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 10); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    roundRect(ctx, x + 3, y + 3, w - 6, h / 2 - 3, 7); ctx.fill();
    // Crossed swords, then the strength. Ships only show how many they are.
    const swords = kind !== "ship" && kind !== "airship";
    if (swords) {
    ctx.save();
    ctx.translate(x + 19, y + h / 2);
    ctx.strokeStyle = mix(ring, "#ffffff", 0.3); ctx.lineWidth = 3.5;
    for (const dir of [1, -1]) {
      ctx.save(); ctx.rotate(dir * Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 9); ctx.moveTo(-5, 5); ctx.lineTo(5, 5); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    }
    ctx.fillStyle = GLYPH;
    ctx.font = `bold ${!swords ? 32 : power.length > 4 ? 22 : 26}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(power, swords ? x + 64 : cx, y + h / 2 + 1);
  }
  return c;
}

/** A gas bag with a basket under it. */
function airship(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.ellipse(0, -9, 27, 18, 0, 0, 7); ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-16, 4); ctx.lineTo(-9, 17); ctx.moveTo(16, 4); ctx.lineTo(9, 17); ctx.stroke();
  ctx.fillRect(-12, 16, 24, 11);
}

/** A kite shield with a cross, its field in the faction colour. */
function shield(ctx: CanvasRenderingContext2D, ring: string) {
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(-22, -26); ctx.lineTo(22, -26); ctx.lineTo(21, 2);
    ctx.quadraticCurveTo(16, 20, 0, 30); ctx.quadraticCurveTo(-16, 20, -21, 2);
    ctx.closePath();
  };
  outline(); ctx.fill();
  ctx.save();
  ctx.scale(0.78, 0.78); outline(); ctx.fillStyle = ring; ctx.fill();
  ctx.restore();
  ctx.fillStyle = GLYPH;
  ctx.fillRect(-3.5, -18, 7, 38);
  ctx.fillRect(-15, -7, 30, 7);
}

function spyglass(ctx: CanvasRenderingContext2D) {
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath(); ctx.moveTo(-30, -6); ctx.lineTo(-6, -9); ctx.lineTo(-6, 9); ctx.lineTo(-30, 6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(16, -14); ctx.lineTo(16, 14); ctx.lineTo(-3, 12); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(19, -17); ctx.lineTo(32, -18); ctx.lineTo(32, 18); ctx.lineTo(19, 17); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#9fd0e8";
  ctx.beginPath(); ctx.ellipse(33, 0, 3.5, 14, 0, 0, 7); ctx.fill();
}

function hammer(ctx: CanvasRenderingContext2D) {
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3.5, -14, 7, 44);
  ctx.beginPath(); ctx.moveTo(-20, -28); ctx.lineTo(16, -28); ctx.lineTo(22, -22); ctx.lineTo(22, -12); ctx.lineTo(-20, -12); ctx.closePath(); ctx.fill();
  ctx.rotate(-Math.PI / 2);
  // A trowel behind it.
  ctx.fillRect(-2.5, 4, 5, 24);
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(11, -12); ctx.lineTo(0, 4); ctx.lineTo(-11, -12); ctx.closePath(); ctx.fill();
}

/** A covered wagon, side on. */
function wagon(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.moveTo(-26, 6); ctx.bezierCurveTo(-28, -36, 24, -36, 22, 6); ctx.closePath(); ctx.fill();
  ctx.fillRect(-28, 8, 54, 9);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(26, 12); ctx.lineTo(36, 6); ctx.stroke();
  for (const x of [-17, 15]) { ctx.beginPath(); ctx.arc(x, 23, 8, 0, 7); ctx.stroke(); }
}

function daggers(ctx: CanvasRenderingContext2D) {
  for (const dir of [1, -1]) {
    ctx.save();
    ctx.rotate(dir * Math.PI / 4);
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(5, -22); ctx.lineTo(4, 8); ctx.lineTo(-4, 8); ctx.lineTo(-5, -22); ctx.closePath(); ctx.fill();
    ctx.fillRect(-12, 8, 24, 5);
    ctx.fillRect(-3, 13, 6, 14);
    ctx.restore();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rgb(color: string): [number, number, number] {
  let h = color.replace("#", "");
  if (h.length === 3) h = [...h].map((x) => x + x).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [200, 200, 200];
}

function withAlpha(color: string, a: number) {
  const [r, g, b] = rgb(color);
  return `rgba(${r},${g},${b},${a})`;
}

function mix(color: string, other: string, t: number) {
  const a = rgb(color), b = rgb(other);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}

function anchor(ctx: CanvasRenderingContext2D) {
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(0, -21, 6, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(0, 26);
  ctx.moveTo(-13, -6); ctx.lineTo(13, -6);
  ctx.moveTo(-24, 7); ctx.quadraticCurveTo(-20, 26, 0, 27); ctx.quadraticCurveTo(20, 26, 24, 7);
  ctx.moveTo(-29, 13); ctx.lineTo(-24, 5); ctx.lineTo(-17, 11);
  ctx.moveTo(29, 13); ctx.lineTo(24, 5); ctx.lineTo(17, 11);
  ctx.stroke();
}

function ship(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.moveTo(-28, 12); ctx.lineTo(28, 12); ctx.quadraticCurveTo(24, 27, 12, 27); ctx.lineTo(-14, 27); ctx.quadraticCurveTo(-25, 26, -28, 12); ctx.fill();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -30); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -28); ctx.quadraticCurveTo(28, -14, 25, 6); ctx.lineTo(4, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4, -20); ctx.quadraticCurveTo(-20, -8, -22, 6); ctx.lineTo(-4, 6); ctx.fill();
}

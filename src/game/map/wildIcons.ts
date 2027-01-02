import * as THREE from "three";
import { mapSymbol } from "../art/sheetArt";

/**
 * Map badges for the wilds, in the manner of a space-strategy galaxy map: a dark round badge,
 * a coloured ring that says what it is (red = hostile, amber = neutral, orange claws = a pack that
 * attacks on sight, purple crown = the awake lord of a region, violet = anomaly,
 * gold = dig site), a flat light glyph and, for anything you would fight, its strength in a
 * pill underneath. Drawn on a canvas: original art, no image files.
 */
export type WildBadge = "hostile" | "neutral" | "pack" | "elder" | "camp" | "dig" | "digDone" | "raid" | "anomaly" | "plundered";

const RING: Record<WildBadge, string> = {
  hostile: "#e0412f",
  neutral: "#e6b43c",
  pack: "#d96f3a",
  elder: "#c64bff",
  camp: "#c8262b",
  dig: "#e7bb72",
  digDone: "#7fc77a",
  raid: "#ff9d3c",
  anomaly: "#a77bff",
  plundered: "#f08a2c",
};

const cache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

export function wildBadgeTexture(kind: WildBadge, power?: number | "☠"): { tex: THREE.CanvasTexture; aspect: number } {
  const painted = mapSymbol(kind);
  const key = `${kind}:${power ?? ""}:${painted ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 128, pill = power != null ? 44 : 0;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S + pill;
  const ctx = c.getContext("2d")!;
  const ring = RING[kind];
  const cx = S / 2, cy = S / 2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Soft glow in the ring colour, dark disc, bright ring.
  const glow = ctx.createRadialGradient(cx, cy, 30, cx, cy, 64);
  glow.addColorStop(0, `${ring}aa`);
  glow.addColorStop(1, `${ring}00`);
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 64, 0, 7); ctx.fill();
  ctx.fillStyle = "#0d1219";
  ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.fill();
  ctx.strokeStyle = ring; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 7); ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  const glyph = kind === "hostile" || kind === "camp" || kind === "pack" ? ring : kind === "anomaly" ? "#d9c6ff" : "#f4ead2";
  ctx.fillStyle = glyph;
  ctx.strokeStyle = glyph;
  if (painted) ctx.drawImage(painted, -34, -34, 68, 68);
  else if (kind === "hostile") skull(ctx);
  else if (kind === "elder") { ctx.scale(0.8, 0.8); ctx.translate(0, 9); skull(ctx); crown(ctx); }
  else if (kind === "pack") claws(ctx);
  else if (kind === "neutral") paw(ctx);
  else if (kind === "camp") daggers(ctx);
  else if (kind === "dig" || kind === "digDone") pickAndShovel(ctx, kind === "digDone");
  else if (kind === "raid") portal(ctx);
  else if (kind === "anomaly") question(ctx);
  else flame(ctx);
  ctx.restore();

  if (power != null) {
    const w = 92, h = 34, x = cx - w / 2, y = S + 4;
    ctx.fillStyle = "#0d1219";
    roundRect(ctx, x, y, w, h, 10); ctx.fill();
    ctx.strokeStyle = ring; ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 10); ctx.stroke();
    // Crossed swords, then the strength.
    ctx.save();
    ctx.translate(x + 20, y + h / 2);
    ctx.strokeStyle = ring; ctx.lineWidth = 3.5;
    for (const dir of [1, -1]) {
      ctx.save(); ctx.rotate(dir * Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(0, 9); ctx.moveTo(-5, 5); ctx.lineTo(5, 5); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = "#f4ead2";
    ctx.font = "bold 26px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(power), x + 58, y + h / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const out = { tex, aspect: c.width / c.height };
  cache.set(key, out);
  return out;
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

function skull(ctx: CanvasRenderingContext2D) {
  // Cranium and jaw.
  ctx.beginPath();
  ctx.arc(0, -6, 24, Math.PI * 0.85, Math.PI * 2.15);
  ctx.lineTo(14, 16); ctx.lineTo(-14, 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-12, 14, 24, 12);
  // Eye sockets and nose cut out.
  ctx.fillStyle = "#0d1219";
  ctx.beginPath(); ctx.ellipse(-9, -4, 7, 8, 0.2, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(9, -4, 7, 8, -0.2, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, 5); ctx.lineTo(-4, 12); ctx.lineTo(4, 12); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = "#0d1219";
  for (const x of [-6, 0, 6]) { ctx.beginPath(); ctx.moveTo(x, 17); ctx.lineTo(x, 26); ctx.stroke(); }
}

function paw(ctx: CanvasRenderingContext2D) {
  ctx.beginPath(); ctx.ellipse(0, 9, 15, 12, 0, 0, 7); ctx.fill();
  for (const [x, y, r] of [[-17, -6, 6.5], [-7, -17, 7], [7, -17, 7], [17, -6, 6.5]] as const) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.25, x * 0.02, 0, 7); ctx.fill();
  }
}

/** On a skull's brow. */
function crown(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#ffd77a";
  ctx.beginPath();
  ctx.moveTo(-22, -22); ctx.lineTo(-28, -46); ctx.lineTo(-13, -34); ctx.lineTo(0, -52); ctx.lineTo(13, -34); ctx.lineTo(28, -46); ctx.lineTo(22, -22);
  ctx.closePath();
  ctx.fill();
}

/** Three slashes. */
function claws(ctx: CanvasRenderingContext2D) {
  for (const x of [-15, 0, 15]) {
    ctx.beginPath();
    ctx.moveTo(x + 9, -26); ctx.quadraticCurveTo(x + 5, 4, x - 9, 27); ctx.quadraticCurveTo(x - 6, 0, x + 1, -24);
    ctx.closePath();
    ctx.fill();
  }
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

function pickAndShovel(ctx: CanvasRenderingContext2D, done: boolean) {
  ctx.lineWidth = 6;
  ctx.save();
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, 28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-24, -20); ctx.quadraticCurveTo(0, -34, 24, -20); ctx.lineTo(22, -16); ctx.quadraticCurveTo(0, -27, -22, -16); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(0, 14); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10, 12); ctx.lineTo(10, 12); ctx.lineTo(8, 28); ctx.quadraticCurveTo(0, 34, -8, 28); ctx.closePath(); ctx.fill();
  ctx.restore();
  if (done) {
    ctx.strokeStyle = "#7fc77a"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(8, 22); ctx.lineTo(17, 31); ctx.lineTo(34, 12); ctx.stroke();
  }
}

/** A great gate with fire behind it: a raid. */
function portal(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(-29, 28); ctx.lineTo(-29, -6); ctx.arc(0, -6, 29, Math.PI, 0); ctx.lineTo(29, 28); ctx.lineTo(18, 28); ctx.lineTo(18, -4);
  ctx.arc(0, -4, 18, 0, Math.PI, true); ctx.lineTo(-18, 28);
  ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(0, 9); ctx.scale(0.62, 0.66); flame(ctx); ctx.restore();
}

function question(ctx: CanvasRenderingContext2D) {
  ctx.font = "bold 58px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, 3);
}

function flame(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#f08a2c";
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.bezierCurveTo(20, -8, 24, 8, 14, 22);
  ctx.quadraticCurveTo(0, 32, -14, 22);
  ctx.bezierCurveTo(-24, 8, -14, -6, -6, -12);
  ctx.quadraticCurveTo(-4, 0, 2, 4);
  ctx.quadraticCurveTo(6, -14, 0, -30);
  ctx.fill();
  ctx.fillStyle = "#ffd77a";
  ctx.beginPath(); ctx.ellipse(0, 16, 7, 10, 0, 0, 7); ctx.fill();
}

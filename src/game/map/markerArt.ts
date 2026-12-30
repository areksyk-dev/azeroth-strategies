/**
 * Icons of the map markers, drawn straight onto the 2D overlay (original art, no image files):
 * the outpost badge that grows with its level (a starbase of this world), and the little hamlet
 * of a place that can be settled.
 */
type Ctx = CanvasRenderingContext2D;

/** Outpost levels 1..6: tent with pennant, watchtower, fort, keep, citadel, crowned citadel. */
export function outpostIcon(ctx: Ctx, x: number, y: number, size: number, level: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  // Hexagon badge in the owner's colour, like a starbase.
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx[i ? "lineTo" : "moveTo"](Math.cos(a) * 12, Math.sin(a) * 12);
  }
  ctx.closePath();
  ctx.fillStyle = "rgba(10,16,24,0.92)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = level >= 6 ? "#ffd75e" : color;
  ctx.stroke();

  ctx.fillStyle = "#f4ead2";
  ctx.strokeStyle = "#f4ead2";
  const block = (bx: number, by: number, w: number, h: number) => ctx.fillRect(bx, by, w, h);
  /** A tower with two merlons. */
  const tower = (bx: number, top: number, w: number) => {
    block(bx, top + 2, w, 6 - top - 2);
    block(bx, top, w * 0.36, 2.2);
    block(bx + w * 0.64, top, w * 0.36, 2.2);
  };
  if (level <= 1) {
    ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(-1, -3); ctx.lineTo(5, 6); ctx.closePath(); ctx.fill();
    block(4, -8, 1.4, 14);
    ctx.beginPath(); ctx.moveTo(5.4, -8); ctx.lineTo(9, -6); ctx.lineTo(5.4, -4); ctx.fill();
  } else if (level === 2) {
    tower(-3.5, -7, 7);
    block(-6, 5, 12, 2);
  } else if (level === 3) {
    tower(-8, -5, 5);
    tower(3, -5, 5);
    block(-3, 0, 6, 6);
  } else {
    tower(-9, -3, 4.6);
    tower(4.4, -3, 4.6);
    tower(-3, -8, 6);
    block(-4.4, 1, 8.8, 5);
    if (level >= 5) block(-10, 6, 20, 2.2);
    if (level >= 6) {
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath(); ctx.moveTo(-4, -8.6); ctx.lineTo(-4, -12); ctx.lineTo(-2, -10); ctx.lineTo(0, -12.6); ctx.lineTo(2, -10); ctx.lineTo(4, -12); ctx.lineTo(4, -8.6); ctx.fill();
    }
  }
  ctx.restore();
}

/** A tiny hamlet, two houses: this place can be settled, coloured by how well its land suits your people. */
export function villageIcon(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 7, r / 7);
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = "rgba(6,10,14,0.95)";
  ctx.fillStyle = color;
  const house = (left: number, top: number, width: number) => {
    ctx.beginPath();
    ctx.moveTo(left, top + width * 0.55);
    ctx.lineTo(left + width / 2, top);
    ctx.lineTo(left + width, top + width * 0.55);
    ctx.lineTo(left + width, 6);
    ctx.lineTo(left, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  };
  house(0, -2, 8);
  house(-8, -7, 10);
  ctx.fillStyle = "rgba(6,20,10,0.7)";
  ctx.fillRect(-4.5, 1, 3, 5);
  ctx.restore();
}

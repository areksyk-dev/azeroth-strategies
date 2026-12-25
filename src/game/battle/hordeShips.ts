import type { ShipClass } from "../../core/battle/shipClasses";

/**
 * Looks of the orcish and tauren ships (sea battles and the shipyard). Orcs: dark, narrow, spiked,
 * red canvas and a jaw at the bow. Tauren: pale wide timber, outriggers, painted hides and a totem.
 */
type K = CanvasRenderingContext2D;
type Side = [number, number][];
const TUSK = "#e9dcb8", RUST = "#7d3b26", SPIKE = "#8b8f93", HIDE = "#d8b88a", OCHRE = "#b5532c", TURQUOISE = "#5fb0a8";

/** One side of the hull from bow to stern, in halves of length and width. */
export function hordeHull({ id, style }: ShipClass): Side | undefined {
  if (style === "orc") {
    if (id === "or_camp" || id === "or_catapult") return [[1, -.34], [.84, -.82], [.62, -1], [-.84, -1], [-1, -.66]];
    if (id === "or_hauler") return [[1, -.2], [.72, -.84], [.4, -1], [-.8, -.96], [-1, -.5]];
    return [[1, -.05], [.66, -.62], [.34, -.92], [-.1, -1], [-.72, -.84], [-1, -.3]];
  }
  if (style === "tauren") {
    if (id === "ta_raft" || id === "ta_village") return [[1, -.55], [.93, -.86], [.8, -.96], [-.8, -.96], [-.93, -.86], [-1, -.55]];
    if (id === "ta_canoe" || id === "ta_outrigger") return [[1, -.04], [.74, -.4], [.3, -.58], [-.3, -.58], [-.74, -.4], [-1, -.04]];
    return [[1, -.12], [.8, -.62], [.45, -.94], [0, -1], [-.5, -.95], [-.84, -.68], [-1, -.24]];
  }
}

/** Shadow, light and base of the planks. */
export const hordeWood = ({ style }: ShipClass): [string, string, string] | undefined =>
  style === "orc" ? ["#1f120c", "#6e4630", "#4c2e1f"] : style === "tauren" ? ["#4d3318", "#dcb67c", "#bb9257"] : undefined;

export const hordeSail = ({ style, id }: ShipClass): string | undefined =>
  style === "orc" ? (id === "or_dread" ? "#5c1612" : "#8d2f22") : style === "tauren" ? HIDE : undefined;

/** What lies outside the hull: jaws and spikes, or outriggers on their poles. */
export function hordeOutside(k: K, cls: ShipClass, color: string) {
  const { long, wide, id, style } = cls, a = long / 2, b = wide / 2;
  if (style === "orc") {
    // Spikes along the sides, and two tusks reaching past the bow.
    k.fillStyle = SPIKE;
    if (id !== "or_wolfboat") for (let x = -a * .7; x < a * .4; x += 5) for (const s of [-1, 1]) {
      k.beginPath(); k.moveTo(x - 1, s * (b - .4)); k.lineTo(x + 1.6, s * (b + 2.6)); k.lineTo(x + 1.2, s * (b - .4)); k.fill();
    }
    k.lineCap = "round";
    for (const s of [-1, 1]) for (const [w, c] of [[2.4, "#3a2515"], [1.6, TUSK]] as const) {
      k.strokeStyle = c; k.lineWidth = w; k.beginPath(); k.moveTo(a - 5, s * 2.6); k.quadraticCurveTo(a + 3, s * 5.6, a + 7, s * 1.6); k.stroke();
    }
    return;
  }
  const floats = id === "ta_outrigger" ? b * .95 : id === "ta_canoe" ? b * .9 : 0;
  if (floats) {
    k.strokeStyle = "#6a4722"; k.lineWidth = 1.1;
    for (const x of [-a * .34, a * .3]) { k.beginPath(); k.moveTo(x, id === "ta_canoe" ? 0 : -floats); k.lineTo(x, floats); k.stroke(); }
    for (const s of id === "ta_canoe" ? [1] : [-1, 1]) {
      k.fillStyle = "#4d3318"; k.beginPath(); k.ellipse(0, s * floats, a * .62, 1.9, 0, 0, 7); k.fill();
      k.fillStyle = "#d4ab6c"; k.beginPath(); k.ellipse(0, s * floats, a * .58, 1.15, 0, 0, 7); k.fill();
    }
  }
  // A carved head with two horns looks out over the bow; on the horned ship it is there to be used.
  const horn = id === "ta_hornship" ? 9 : 4.6;
  k.lineCap = "round";
  for (const s of [-1, 1]) for (const [w, c] of [[2.1, "#4d3318"], [1.3, TUSK]] as const) {
    k.strokeStyle = c; k.lineWidth = w; k.beginPath(); k.moveTo(a - 1, s * 1.4); k.quadraticCurveTo(a + 1, s * 5, a + horn, s * 3.4); k.stroke();
  }
  k.fillStyle = "#7c5227"; k.fillRect(a - 3, -2, 5, 4); k.fillStyle = color; k.fillRect(a - 2.2, -2, 1.4, 4);
  k.fillStyle = TURQUOISE; k.fillRect(a + .2, -1.4, .9, .9); k.fillRect(a + .2, .5, .9, .9);
}

/** Zigzags and dots in the way of painted hides. */
function pattern(k: K, x: number, y: number, w: number, color: string) {
  k.strokeStyle = color; k.lineWidth = .6; k.beginPath(); k.moveTo(x, y);
  for (let i = 1; i <= 6; i++) k.lineTo(x + w * i / 6, y + (i % 2 ? 1.4 : 0));
  k.stroke();
}
function hut(k: K, x: number, y: number, rad: number, roof: string, trim: string) {
  k.fillStyle = "rgba(0,0,0,.4)"; k.beginPath(); k.arc(x + .9, y + 1.3, rad, 0, 7); k.fill();
  k.fillStyle = roof; k.beginPath(); k.arc(x, y, rad, 0, 7); k.fill();
  k.strokeStyle = "rgba(40,22,8,.55)"; k.lineWidth = .35;
  for (let i = 0; i < 9; i++) { const w = i / 9 * Math.PI * 2; k.beginPath(); k.moveTo(x, y); k.lineTo(x + Math.cos(w) * rad, y + Math.sin(w) * rad); k.stroke(); }
  k.strokeStyle = trim; k.lineWidth = .8; k.beginPath(); k.arc(x, y, rad - .4, 0, 7); k.stroke();
  k.fillStyle = "#1c0f07"; k.beginPath(); k.arc(x, y, rad * .2, 0, 7); k.fill();
}
function stones(k: K, x: number, y: number, n: number) {
  for (let i = 0; i < n; i++) {
    const px = x + (i % 3) * 2.6, py = y + Math.floor(i / 3) * 2.5;
    k.fillStyle = "#3d3a36"; k.beginPath(); k.arc(px + .3, py + .4, 1.4, 0, 7); k.fill();
    k.fillStyle = "#a29b8d"; k.beginPath(); k.arc(px, py, 1.2, 0, 7); k.fill();
  }
}
/** A throwing arm on its frame, pointing to the bow. */
function thrower(k: K, x: number, load: string) {
  k.fillStyle = "#2a190e"; k.fillRect(x - 5, -4.2, 10, 8.4);
  k.strokeStyle = "#8a5d33"; k.lineWidth = 1.1; k.strokeRect(x - 5, -4.2, 10, 8.4);
  k.strokeStyle = "#c79a5c"; k.lineWidth = 1.5; k.beginPath(); k.moveTo(x + 4, 0); k.lineTo(x - 6.5, 0); k.stroke();
  k.fillStyle = "#17110c"; k.beginPath(); k.arc(x - 7, 0, 2, 0, 7); k.fill();
  k.fillStyle = load; k.beginPath(); k.arc(x - 7, 0, 1.35, 0, 7); k.fill();
}

/** What stands on the deck. */
export function hordeDeck(k: K, cls: ShipClass, color: string, cargo: (x: number, y: number, w: number, h: number) => void) {
  const { long, wide, id } = cls, a = long / 2, b = wide / 2;
  if (cls.style === "orc") {
    k.fillStyle = RUST; k.fillRect(-a, -b, long * .16, wide); k.fillStyle = "rgba(0,0,0,.4)"; k.fillRect(-a + long * .16, -b, .8, wide);
    // Iron bands across the planks.
    k.fillStyle = "rgba(20,20,22,.55)"; for (let x = -a * .55; x < a * .8; x += 8) k.fillRect(x, -b, 1, wide);
    if (id === "or_hauler") for (const x of [-8, 3]) cargo(x, -4, 7.5, 8);
    else if (id === "or_wolfboat") cargo(-2, -2, 5, 4);
    else if (id === "or_camp") { for (const [x, y] of [[-14, -4.4], [-14, 4.4], [8, -4.6], [8, 4.6]]) hut(k, x, y, 4.1, "#8a5b38", color); cargo(-4, -4, 6, 8); }
    else if (id === "or_reaver") {
      // Hooks on coiled chains, ready at both rails.
      for (const x of [-4, 6]) for (const s of [-1, 1]) {
        k.strokeStyle = SPIKE; k.lineWidth = .6; k.beginPath(); k.arc(x, s * b * .45, 1.6, 0, 7); k.stroke(); k.beginPath(); k.arc(x, s * b * .45, .8, 0, 7); k.stroke();
        k.lineWidth = .9; k.beginPath(); k.arc(x + 2.6, s * b * .62, 1.1, s > 0 ? .2 : 3, s > 0 ? 3.6 : 6.4); k.stroke();
      }
    } else if (id === "or_spikeship") { k.fillStyle = color; k.beginPath(); k.arc(-3, 0, 3.4, 0, 7); k.fill(); skull(k, -3, 0, 2.1); }
    else if (id === "or_catapult") { thrower(k, -6, "#ff9a35"); thrower(k, 11, "#ff9a35"); stones(k, -1, 3.4, 6); }
    else if (id === "or_dread") {
      k.fillStyle = "#16100d"; k.beginPath(); k.ellipse(3, 0, 11, b * .62, 0, 0, 7); k.fill(); k.strokeStyle = SPIKE; k.lineWidth = .9; k.stroke();
      k.fillStyle = color; k.beginPath(); k.arc(3, 0, 5.2, 0, 7); k.fill(); skull(k, 3, 0, 3.6);
      for (let i = 0; i < 10; i++) { const w = i / 10 * Math.PI * 2; k.fillStyle = TUSK; k.beginPath(); k.arc(3 + Math.cos(w) * 8.6, Math.sin(w) * b * .48, .7, 0, 7); k.fill(); }
    }
    return;
  }
  // Painted borders along both rails.
  for (const s of [-1, 1]) { pattern(k, -a * .7, s * b * .52 - .7, a * .6, OCHRE); pattern(k, a * .05, s * b * .52 - .7, a * .55, TURQUOISE); }
  if (id === "ta_raft") { hut(k, -11, 0, 5, HIDE, OCHRE); for (const x of [-3, 6]) cargo(x, -4.6, 7, 9.2); }
  else if (id === "ta_canoe") cargo(-3, -1.6, 7, 3.2);
  else if (id === "ta_village") {
    for (const [x, y, r] of [[-17, -4.6, 4.4], [-17, 4.8, 4], [0, 0, 5.8], [17, -4.6, 4], [17, 4.6, 4.4]]) hut(k, x, y, r, HIDE, x ? OCHRE : TURQUOISE);
    k.fillStyle = "#4d7a35"; for (const [x, y] of [[-8.5, -6.5], [8.6, 6.4], [-8.5, 6.4]]) { k.beginPath(); k.arc(x, y, 1.7, 0, 7); k.fill(); }
  } else if (id === "ta_hornship") { k.fillStyle = "#5d3d1c"; k.beginPath(); k.moveTo(a * .95, 0); k.lineTo(a * .3, -b * .55); k.lineTo(a * .3, b * .55); k.fill(); pattern(k, a * .32, -.7, a * .4, TUSK); }
  else if (id === "ta_totemship") {
    // The storm totem: four faces round a windstone.
    k.fillStyle = "#4d3318"; k.beginPath(); k.arc(3, 0, 5.8, 0, 7); k.fill(); k.strokeStyle = OCHRE; k.lineWidth = 1; k.stroke();
    for (let i = 0; i < 4; i++) { const w = i * Math.PI / 2; k.fillStyle = i % 2 ? TURQUOISE : TUSK; k.beginPath(); k.arc(3 + Math.cos(w) * 3.9, Math.sin(w) * 3.9, 1.25, 0, 7); k.fill(); }
    k.fillStyle = "#dff8ff"; k.beginPath(); k.arc(3, 0, 1.7, 0, 7); k.fill();
  } else if (id === "ta_mesa") {
    k.fillStyle = "#8a7a5c"; k.beginPath(); k.ellipse(2, 0, 12.5, b * .64, 0, 0, 7); k.fill(); k.fillStyle = "#b4a37e"; k.beginPath(); k.ellipse(1.2, -.8, 11, b * .52, 0, 0, 7); k.fill();
    thrower(k, 5, "#c3bcaa"); hut(k, -7, 0, 3.6, HIDE, color); stones(k, 9.5, -3, 6);
  }
}
function skull(k: K, x: number, y: number, r: number) {
  k.fillStyle = TUSK; k.beginPath(); k.arc(x - r * .15, y, r * .75, 0, 7); k.fill(); k.fillRect(x + r * .2, y - r * .42, r * .7, r * .84);
  k.fillStyle = "#1a0f0a"; for (const s of [-1, 1]) { k.beginPath(); k.arc(x, y + s * r * .33, r * .2, 0, 7); k.fill(); }
}

/** The sign painted on a sail: a jaw with tusks, or a sun in a ring. */
export function hordeEmblem(k: K, { style }: ShipClass, half: number) {
  const r = half * .3;
  if (style === "orc") {
    k.fillStyle = "#1c0a07"; k.beginPath(); k.arc(half * .3, 0, r, 0, 7); k.fill();
    k.fillStyle = TUSK; for (const s of [-1, 1]) { k.beginPath(); k.moveTo(half * .1, s * r * .3); k.lineTo(half * .62, s * r * .62); k.lineTo(half * .16, s * r * .85); k.fill(); }
  } else {
    k.strokeStyle = OCHRE; k.lineWidth = .9; k.beginPath(); k.arc(half * .3, 0, r, 0, 7); k.stroke();
    k.fillStyle = TURQUOISE; k.beginPath(); k.arc(half * .3, 0, r * .4, 0, 7); k.fill();
    for (let i = 0; i < 8; i++) { const w = i / 8 * Math.PI * 2; k.beginPath(); k.moveTo(half * .3 + Math.cos(w) * r * .55, Math.sin(w) * r * .55); k.lineTo(half * .3 + Math.cos(w) * r * .9, Math.sin(w) * r * .9); k.stroke(); }
  }
}

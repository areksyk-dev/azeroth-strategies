/**
 * Our own ink drawings for the lands that the first engraving packs do not cover: palms, needles, hives, the
 * halls of other peoples and their capitals. Every drawing is an SVG made of a few hand-shaky strokes.
 *
 *   node tools/atlas/lands/draw.mjs <out dir>      (needs Playwright; writes one PNG per drawing)
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const INK = "#4a2f1a", PAPER = "#e3d09f", SHADE = "#c9b07a", DARK = "#5a3d24";
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const j = (a) => (rnd() - 0.5) * 2 * a;
const f = (n) => n.toFixed(1);
let uid = 0, W = 400, H = 300, S = 1; // S: the scale of the pen inside a group
const at = (x, y, k, body) => { const old = S; S = k; const s = `<g transform="translate(${x} ${y}) scale(${k})">${body()}</g>`; S = old; return s; };
const pen = (w) => f(w / Math.sqrt(S));

/** A shaky closed or open line. */
function trace(pts, close, shake = 0.9) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [x, y] = pts[i], [u, v] = pts[(i + 1) % n];
    const len = Math.hypot(u - x, v - y), steps = Math.max(1, Math.round(len / 26));
    for (let k = 0; k < steps; k++) out.push([x + (u - x) * k / steps + (k ? j(shake) : j(shake * .4)), y + (v - y) * k / steps + (k ? j(shake) : j(shake * .4))]);
  }
  if (!close) out.push(pts[n - 1]);
  return "M" + out.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + (close ? "Z" : "");
}
const path = (d, fill = "none", w = 3, stroke = INK, more = "") => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${pen(w)}" stroke-linejoin="round" stroke-linecap="round" ${more}/>`;
const line = (pts, w = 2.4, stroke = INK) => path(trace(pts, false), "none", w, stroke);
/** A filled shape with hatching from the lit left to the shaded right. */
function form(pts, fill = PAPER, { hatch = 0, angle = 62, gap = 6, from = 0.55, w = 3, ink = INK, d } = {}) {
  const shape = d ?? trace(pts, true);
  let s = path(shape, fill, w, ink);
  if (hatch) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), id = `c${++uid}`;
    const t = angle * Math.PI / 180, dx = Math.cos(t), dy = Math.sin(t), L = Math.hypot(x1 - x0, y1 - y0);
    let lines = "";
    for (let x = x0 + (x1 - x0) * from; x < x1 + L; x += gap * (0.8 + rnd() * 0.4)) lines += `M${f(x + j(1))} ${f(y0)}l${f(-dx * L * (0.75 + rnd() * .5))} ${f(dy * L * (0.75 + rnd() * .5))}`;
    s += `<clipPath id="${id}"><path d="${shape}"/></clipPath><g clip-path="url(#${id})">${path(lines, "none", hatch, ink)}</g>`;
  }
  return s;
}
const rect = (x, y, w, h, fill, o) => form([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, o);
const door = (x, y, w, h) => path(`M${f(x - w / 2)} ${f(y)}V${f(y - h * .55)}Q${f(x - w / 2)} ${f(y - h)} ${f(x)} ${f(y - h)}Q${f(x + w / 2)} ${f(y - h)} ${f(x + w / 2)} ${f(y - h * .55)}V${f(y)}Z`, DARK, 2.2);
const win = (x, y, w = 7, h = 11) => rect(x - w / 2, y - h / 2, w, h, DARK, { w: 1.6 });
const flag = (x, y, h = 34, c = "#8c4a34") => line([[x, y], [x, y - h]], 2.6) + path(`M${x} ${y - h}q10 -5 18 1t14 0l-4 13q-8 3 -14 -1t-14 2Z`, c, 1.8);
const spike = (x, y, h, w = 9, lean = 0) => form([[x - w / 2, y], [x + w / 2, y], [x + lean, y - h]], PAPER, { hatch: 1.2, gap: 4 });
const smoke = (x, y) => path(`M${x} ${y}q-9 -11 0 -19t2 -19q-6 -10 5 -15`, "none", 2.4);
const ground = (x, y, w) => Array.from({ length: Math.round(w / 9) }, () => { const gx = x + j(w / 2), gy = y + j(6); return path(`M${f(gx)} ${f(gy)}l${f(-2 + j(2))} ${f(-6 - rnd() * 5)}M${f(gx + 3)} ${f(gy)}l${f(1 + j(2))} ${f(-5 - rnd() * 5)}`, "none", 1.4); }).join("");
const stones = (x, y, n = 3, k = 1) => Array.from({ length: n }, (_, i) => { const r = (8 + rnd() * 9) * k, cx = x + i * r * 1.7; return form([[cx - r, y], [cx - r * .7, y - r * .7], [cx, y - r], [cx + r * .8, y - r * .6], [cx + r, y]], SHADE, { hatch: 1.2, gap: 4, w: 2.2 }); }).join("");
const bricks = (x, y, w, h, n) => path(Array.from({ length: n }, () => `M${f(x + rnd() * w)} ${f(y + rnd() * h)}h${f(5 + rnd() * 7)}v4`).join(""), "none", 1.2);
const crenels = (x, y, w, n) => Array.from({ length: n }, (_, i) => rect(x + i * w / n, y - 8, w / n * .6, 9, PAPER, { w: 2 })).join("");
function tower(x, y, w, h, roof, fill = PAPER, { crown = false, windows = 2 } = {}) {
  let s = rect(x - w / 2, y - h, w, h, fill, { hatch: 1.4, gap: 5 }) + bricks(x - w / 2 + 2, y - h + 6, w * .5, h - 14, Math.round(h / 16));
  for (let i = 0; i < windows; i++) s += win(x, y - h * (0.3 + i * .32), w * .18, w * .3);
  if (crown) s += crenels(x - w * .58, y - h, w * 1.16, 4);
  if (roof) s += form([[x - w * .66, y - h + 2], [x + w * .66, y - h + 2], [x, y - h - roof]], SHADE, { hatch: 1.5, gap: 5, angle: 75 });
  return s;
}
const wall = (x0, y0, x1, y1, h, fill = PAPER) => form([[x0, y0], [x1, y1], [x1, y1 - h], [x0, y0 - h]], fill, { hatch: 1.2, gap: 8, from: .7 }) + bricks(Math.min(x0, x1), Math.min(y0, y1) - h * .7, Math.abs(x1 - x0) * .9, h * .4 + Math.abs(y1 - y0), Math.round(Math.abs(x1 - x0) / 14));
/** A rocky hill or cliff with strata. */
function rock(x, y, w, h, top = .5, fill = SHADE) {
  const n = 7, pts = [[x - w / 2, y]];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x - w * top / 2 + w * top * t - (1 - top) * w * .18 * (t < .5 ? 1 : -1), y - h * (.82 + .18 * Math.sin(t * Math.PI)) + j(h * .05)]); }
  pts.push([x + w / 2, y]);
  let s = form(pts, fill, { hatch: 1.5, gap: 7, angle: 78, from: .3 });
  for (let i = 0; i < w / 26; i++) { const u = x + j(w * top * .5), v = y - h * (.15 + rnd() * .65); s += line([[u, v], [u + 5 + j(4), v + h * .12], [u + j(5), v + h * .24]], 1.6); }
  return s;
}

// ---------------------------------------------------------------- land
function palm(x, y, h, lean) {
  const tx = x + lean, ty = y - h;
  let s = path(`M${x - 5} ${y}Q${f(x + lean * .1 - 4)} ${f(y - h * .6)} ${f(tx - 3)} ${f(ty)}L${f(tx + 3)} ${f(ty)}Q${f(x + lean * .1 + 6)} ${f(y - h * .6)} ${x + 7} ${y}Z`, "#b99b64", 2.6);
  for (let k = 1; k < 9; k++) { const t = k / 9, px = x + lean * t * t * .9; s += line([[px - 4, y - h * t], [px + 5, y - h * t - 3]], 1.3); }
  const leaves = [-172, -8, -150, -30, -205, 25, -118, -62, -90].map((a) => a + j(7));
  for (const a of leaves) {
    const r = h * .5 * (0.85 + rnd() * .3), t = a * Math.PI / 180, ex = tx + Math.cos(t) * r, ey = ty + Math.sin(t) * r * .72 + r * .32, mx = tx + Math.cos(t) * r * .55, my = ty + Math.sin(t) * r * .75 - r * .16;
    s += path(`M${f(tx)} ${f(ty)}Q${f(mx)} ${f(my - 7)} ${f(ex)} ${f(ey)}Q${f(mx)} ${f(my + 13)} ${f(tx)} ${f(ty)}Z`, "#6f8f4c", 2, "#2f3d1f");
    let ribs = "";
    for (let k = 2; k < 8; k++) { const q = k / 8, bx = (1 - q) ** 2 * tx + 2 * q * (1 - q) * mx + q * q * ex, by = (1 - q) ** 2 * ty + 2 * q * (1 - q) * (my - 5) + q * q * ey; ribs += `M${f(bx)} ${f(by)}l${f(Math.cos(t) * 4)} ${f(11 * (1 - q * .5))}`; }
    s += path(ribs, "none", 1.5, "#2f3d1f");
  }
  return s + `<circle cx="${tx - 4}" cy="${ty + 5}" r="4" fill="#7d5a33" stroke="${INK}"/><circle cx="${tx + 5}" cy="${ty + 6}" r="4" fill="#7d5a33" stroke="${INK}"/>`;
}
const blob = (x, y, rx, ry, fill, ink, bumps = 11) => {
  const pts = Array.from({ length: bumps }, (_, i) => { const a = i / bumps * Math.PI * 2; return [x + Math.cos(a) * rx * (.93 + rnd() * .12), y + Math.sin(a) * ry * (.93 + rnd() * .12)]; });
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  pts.forEach((p, i) => { const q = pts[(i + 1) % bumps], r = Math.hypot(q[0] - p[0], q[1] - p[1]) * .56; d += `A${f(r)} ${f(r)} 0 0 1 ${f(q[0])} ${f(q[1])}`; });
  let marks = "";
  for (let i = 0; i < rx * ry / 95; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * .82, px = x + Math.cos(a) * rx * r, py = y + Math.sin(a) * ry * r; marks += `M${f(px)} ${f(py)}q3 ${f(3 + rnd() * 2)} 7 0`; }
  return path(d + "Z", fill, 2.6, ink) + path(marks, "none", 1.4, ink);
};
function acacia(x, y, k) {
  return at(x, y, k, () => path("M-6 0Q-3 -34 -4 -52Q-22 -74 -44 -88L-38 -92Q-14 -78 0 -62Q18 -84 42 -92L47 -87Q20 -66 6 -48Q4 -22 8 0Z", "#a5804a", 2.8)
    + blob(-34, -96, 42, 13, "#a9a04f", "#4a431c") + blob(38, -98, 44, 14, "#a9a04f", "#4a431c") + blob(2, -110, 52, 15, "#b9ae5c", "#4a431c"));
}
function cactus(x, y, k) {
  const c = "#8a9a56", i = "#39431f";
  return at(x, y, k, () => path("M-9 0V-96Q-9 -108 0 -108Q9 -108 9 -96V0Z", c, 2.8, i) + path("M-9 -42H-24Q-28 -42 -28 -48V-74Q-28 -82 -22 -82Q-16 -82 -16 -74V-55H-9Z", c, 2.6, i)
    + path("M9 -30H25Q31 -30 31 -37V-62Q31 -70 25 -70Q19 -70 19 -62V-44H9Z", c, 2.6, i) + path("M-3 -4V-98M3 -4V-100M-22 -50V-76M25 -38V-64", "none", 1.4, i));
}
const mushroom = (x, y, k, cap = "#b5794c") => at(x, y, k, () => path("M-8 0Q-4 -40 -7 -66L8 -66Q5 -36 11 0Z", "#d8c69a", 2.8) + path("M-46 -62Q-40 -108 0 -110Q42 -108 47 -62Q24 -52 0 -53Q-25 -52 -46 -62Z", cap, 3)
  + path("M-40 -61Q0 -72 41 -61M-28 -57L-9 -66M-12 -54L-3 -66M10 -54L4 -66M28 -57L10 -66", "none", 1.4) + [[-22, -84, 6], [4, -95, 7], [24, -80, 5], [2, -76, 4]].map(([a, b, r]) => `<ellipse cx="${a}" cy="${b}" rx="${r}" ry="${r * .7}" fill="#e9d9ac" stroke="${INK}" stroke-width="1.4"/>`).join(""));
function needle(x, y, w, h, fill = "#c98f5e") {
  const L = [], R = [], n = 9;
  for (let i = 0; i <= n; i++) { const t = i / n, r = w / 2 * (t < .86 ? .62 + .5 * (1 - t) ** 2 + j(.07) : .8 + j(.05)); L.push([x - r, y - h * t]); R.unshift([x + r, y - h * t]); }
  let s = form([...L, ...R], fill, { hatch: 1.5, gap: 5, angle: 84, from: .45 });
  for (let i = 1; i < n; i++) { const r = w * .36; s += line([[x - r, y - h * i / n + j(3)], [x + j(4), y - h * i / n + 4], [x + r, y - h * i / n + j(3)]], 1.6); }
  return s + ground(x, y - h - 1, w * .7);
}
const crystal = (x, y, h, lean, c) => { const w = h * .24; return form([[x - w / 2, y], [x + w / 2, y], [x + w / 2 + lean, y - h * .78], [x + lean * 1.15, y - h], [x - w / 2 + lean, y - h * .74]], c, { w: 2.4, ink: "#33414a" }) + line([[x + 1, y], [x + lean + 1, y - h * .7], [x + lean * 1.15, y - h]], 1.4, "#33414a"); };
const hive = (x, y, w, h, lean) => { let s = path(`M${x - w / 2} ${y}Q${f(x - w * .3)} ${f(y - h * .6)} ${f(x + lean)} ${f(y - h)}Q${f(x + w * .28)} ${f(y - h * .5)} ${x + w / 2} ${y}Z`, "#b98b5a", 3); for (let i = 1; i < 7; i++) { const t = i / 7, r = w * .5 * (1 - t) * .95; s += path(`M${f(x + lean * t * t - r)} ${f(y - h * t)}q${f(r)} ${f(9)} ${f(r * 2)} -1`, "none", 1.8); } return s + `<ellipse cx="${f(x - w * .05)}" cy="${f(y - h * .22)}" rx="${f(w * .11)}" ry="${f(h * .07)}" fill="${DARK}"/><ellipse cx="${f(x + w * .1 + lean * .2)}" cy="${f(y - h * .45)}" rx="${f(w * .07)}" ry="${f(h * .045)}" fill="${DARK}"/>`; };
const mound = (x, y, w, h, fill = "#f3f1e4") => path(`M${x - w / 2} ${y}Q${f(x - w * .28)} ${f(y - h * 1.15)} ${x} ${f(y - h)}T${x + w / 2} ${y}`, fill, 2.2, "#7c8084") + path(`M${f(x + w * .1)} ${f(y - h * .7)}l${f(w * .1)} ${f(h * .35)}M${f(x + w * .18)} ${f(y - h * .66)}l${f(w * .1)} ${f(h * .36)}M${f(x + w * .27)} ${f(y - h * .52)}l${f(w * .07)} ${f(h * .3)}`, "none", 1.4, "#7c8084");
const dune = (x, y, w, h) => path(`M${x - w / 2} ${y}Q${f(x - w * .1)} ${f(y - h * .4)} ${f(x + w * .08)} ${f(y - h)}Q${f(x + w * .16)} ${f(y - h * .3)} ${x + w / 2} ${y}`, "#e2c283", 2.4, "#80592f") + path(Array.from({ length: 9 }, (_, i) => `M${f(x + w * (.09 + i * .035))} ${f(y - h * (.86 - i * .09))}q${f(-w * .03)} ${f(h * .4)} ${f(w * .02)} ${f(h * (.72 - i * .07))}`).join(""), "none", 1.3, "#80592f") + path(`M${f(x - w * .34)} ${f(y - h * .12)}q${f(w * .2)} ${f(-h * .1)} ${f(w * .33)} ${f(-h * .5)}`, "none", 1.2, "#80592f");

// ---------------------------------------------------------------- peoples
const orcHut = (x, y, k) => at(x, y, k, () => path("M-58 0Q-64 -52 -34 -78Q0 -98 34 -78Q64 -52 58 0Z", "#c79a66", 3.4) + path("M-52 -26Q0 -10 52 -26M-46 -52Q0 -36 46 -52M-34 -78Q0 -64 34 -78", "none", 2) + form([[16, -86], [48, -62], [58, 0], [36, 0], [30, -50]], "#b1814f", { hatch: 1.5, gap: 5, w: 1.4 })
  + spike(-44, -62, 34, 11, -18) + spike(44, -62, 34, 11, 18) + spike(-16, -84, 34, 10, -6) + spike(16, -84, 34, 10, 6) + door(0, 0, 30, 42) + spike(-24, 0, 36, 8, -5) + spike(24, 0, 36, 8, 5));
const palisade = (pts, h = 34) => pts.flatMap(([x0, y0, x1, y1]) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 11); return Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; return form([[x - 5, y], [x - 5, y - h], [x, y - h - 9], [x + 5, y - h], [x + 5, y]], "#b98d5b", { w: 2.2 }) + line([[x + 1, y - 3], [x + 1, y - h + 4]], 1); }); }).join("");
const tent = (x, y, k, c = "#d9bd84") => at(x, y, k, () => line([[-14, -98], [10, -122]], 3) + line([[14, -98], [-10, -122]], 3) + line([[0, -98], [2, -126]], 3) + form([[-50, 0], [0, -106], [50, 0]], c, { hatch: 1.5, gap: 6, angle: 70 }) + path("M-38 -26L-26 -36L-14 -26L-2 -36L10 -26L22 -36L38 -26M-28 -48L-18 -56L-8 -48L2 -56L12 -48L26 -52", "none", 2.2, "#8a3f2a") + form([[-13, 0], [0, -46], [13, 0]], DARK, { w: 2.4 }));
const totem = (x, y, k) => at(x, y, k, () => rect(-11, -40, 22, 40, "#b98d5b", { hatch: 1.3, gap: 5 }) + rect(-13, -76, 26, 36, "#a8573c", { hatch: 1.3, gap: 5 }) + rect(-11, -110, 22, 34, "#c9a567", { hatch: 1.3, gap: 5 }) + form([[-13, -90], [-52, -112], [-44, -94], [-13, -78]], PAPER, { w: 2.4 }) + form([[13, -90], [52, -112], [44, -94], [13, -78]], PAPER, { w: 2.4 }) + form([[-13, -110], [0, -128], [13, -110]], SHADE, { w: 2.4 })
  + path("M-6 -60h4M3 -60h4M-5 -50q5 5 11 0M-6 -98h4M3 -98h4M-4 -88h9M-5 -24h4M3 -24h4M-5 -12q5 -5 11 0", "none", 2.6));
const trollHut = (x, y, k) => at(x, y, k, () => line([[-30, 0], [-26, -34]], 4) + line([[30, 0], [26, -34]], 4) + line([[0, 2], [0, -34]], 4) + rect(-34, -62, 68, 28, "#c7a467", { hatch: 1.3, gap: 5 }) + form([[-52, -56], [-14, -112], [14, -112], [52, -56], [26, -62], [0, -54], [-26, -62]], "#cfae62", { hatch: 1.4, gap: 5, angle: 74, from: .2 }) + path("M-14 -112L-28 -128M14 -112L28 -128", "none", 4) + door(0, -34, 18, 24) + line([[14, -34], [22, 0]], 2) + line([[22, -34], [30, 0]], 2));
function ziggurat(x, y, k, tiers = 4, c = "#cdb27a") {
  return at(x, y, k, () => {
    let s = "";
    for (let i = 0; i < tiers; i++) { const w = 200 - i * 44, h = 34, by = -i * h; s += form([[-w / 2, by], [-w / 2 + 9, by - h], [w / 2 - 9, by - h], [w / 2, by]], c, { hatch: 1.4, gap: 6, from: .62 }) + bricks(-w / 2 + 12, by - h + 7, w * .8, h - 14, 9); }
    const t = -tiers * 34;
    s += rect(-20, t - 30, 40, 30, c, { hatch: 1.4, gap: 5 }) + form([[-30, t - 28], [-20, t - 50], [20, t - 50], [30, t - 28]], SHADE, { hatch: 1.4, gap: 5 }) + door(0, t, 14, 22);
    s += form([[-20, 0], [-12, t], [12, t], [20, 0]], PAPER, { w: 2.4 });
    for (let i = 1; i < tiers * 4; i++) s += line([[-19 + i * .5, t * i / (tiers * 4)], [19 - i * .5, t * i / (tiers * 4)]], 1.4);
    return s;
  });
}
const column = (x, y, h, broken) => rect(x - 7, y - h, 14, h, PAPER, { hatch: 1.2, gap: 4 }) + rect(x - 11, y - 7, 22, 8, PAPER, { w: 2.2 }) + (broken ? form([[x - 8, y - h + 3], [x - 3, y - h - 8], [x + 3, y - h - 1], [x + 8, y - h - 6], [x + 8, y - h + 4]], PAPER, { w: 2 }) : rect(x - 11, y - h - 6, 22, 8, PAPER, { w: 2.2 }));
const moonTemple = (x, y, k) => at(x, y, k, () => form([[-86, 0], [-74, -14], [74, -14], [86, 0]], PAPER, { hatch: 1.2, from: .7 }) + [-60, -30, 30, 60].map((c) => column(c, -14, 58)).join("") + door(0, -14, 30, 46) + form([[-78, -76], [-62, -92], [62, -92], [78, -76]], "#a9a3b4", { hatch: 1.4, gap: 6 })
  + path("M-56 -92Q-50 -140 0 -152Q50 -140 56 -92Z", "#9d94b3", 3) + path("M-30 -94Q-28 -134 0 -150Q28 -134 30 -94M0 -152V-94", "none", 1.8) + path("M4 -186a15 15 0 1 0 9 26a19 19 0 0 1 -9 -26Z", PAPER, 2.6) + path("M-78 -78Q-96 -90 -92 -108M78 -78Q96 -90 92 -108", "none", 3.4));
const elfLodge = (x, y, k) => at(x, y, k, () => path("M-34 0Q-14 -30 -20 -84L-54 -112L20 -100L52 -120L22 -82Q16 -28 38 0Z", "#a58560", 3.2) + path("M-10 -4Q-4 -40 -8 -80M10 -4Q4 -40 8 -78", "none", 1.6) + door(0, 0, 22, 34)
  + blob(-44, -124, 48, 30, "#7b7f9c", "#2f3047", 13) + blob(46, -128, 48, 30, "#7b7f9c", "#2f3047", 13) + blob(0, -152, 58, 34, "#8d90ad", "#2f3047", 14) + form([[-46, -56], [0, -86], [46, -56], [30, -58], [0, -74], [-30, -58]], "#9d94b3", { w: 2.4 }));
const sunSpire = (x, y, k, h = 170) => at(x, y, k, () => path(`M-20 0Q-10 ${-h * .4} -15 ${-h * .62}Q-24 ${-h * .72} -12 ${-h * .8}L0 ${-h}L12 ${-h * .8}Q24 ${-h * .72} 15 ${-h * .62}Q10 ${-h * .4} 20 0Z`, "#f0dfae", 3) + path(`M-16 ${-h * .62}Q0 ${-h * .56} 16 ${-h * .62}M-16 ${-h * .74}Q0 ${-h * .68} 16 ${-h * .74}M-14 ${-h * .22}Q0 ${-h * .17} 15 ${-h * .22}`, "none", 2.2, "#a3432f") + form([[4, 0], [20, 0], [12, -h * .4], [14, -h * .62], [6, -h * .6]], SHADE, { hatch: 1.3, gap: 4, w: 1 })
  + path(`M-15 ${-h * .66}Q-44 ${-h * .74} -40 ${-h * .92}Q-26 ${-h * .8} -12 ${-h * .78}M15 ${-h * .66}Q44 ${-h * .74} 40 ${-h * .92}Q26 ${-h * .8} 12 ${-h * .78}`, "#b8503a", 2.4) + `<circle cx="0" cy="${-h - 8}" r="6" fill="#d8a13c" stroke="${INK}" stroke-width="2"/>` + win(0, -h * .4, 8, 16));
const elfHouse = (x, y, k) => at(x, y, k, () => rect(-34, -36, 68, 36, "#f0dfae", { hatch: 1.3 }) + path("M-46 -34Q-34 -70 0 -84Q34 -70 46 -34Q20 -46 0 -42Q-20 -46 -46 -34Z", "#b8503a", 3) + path("M0 -84V-42M-22 -72Q-20 -54 -24 -42M22 -72Q20 -54 24 -42", "none", 1.5) + door(0, 0, 16, 24) + `<circle cx="0" cy="-90" r="5" fill="#d8a13c" stroke="${INK}" stroke-width="2"/>`);
const dwarfHall = (x, y, k) => at(x, y, k, () => rock(0, 0, 230, 130, .55) + form([[-52, 0], [-52, -66], [-34, -90], [34, -90], [52, -66], [52, 0]], PAPER, { hatch: 1.4, gap: 6, from: .7 }) + form([[-28, 0], [-28, -48], [-16, -62], [16, -62], [28, -48], [28, 0]], DARK) + line([[0, -4], [0, -58]], 2, PAPER) + path("M-44 -72H44M-52 -24H-28M28 -24H52M-52 -48H-28M28 -48H52", "none", 2) + path("M-13 -84h26v10h-26ZM-3 -74h6v14h-6Z", SHADE, 2) + tower(-74, 0, 26, 64, 0, PAPER, { crown: true, windows: 1 }) + tower(74, 0, 26, 64, 0, PAPER, { crown: true, windows: 1 }));
const dwarfHouse = (x, y, k) => at(x, y, k, () => rect(-46, -44, 92, 44, PAPER, { hatch: 1.4 }) + bricks(-42, -40, 60, 34, 10) + form([[-56, -42], [-34, -72], [34, -72], [56, -42]], SHADE, { hatch: 1.5, gap: 5, angle: 74, from: .3 }) + rect(18, -96, 16, 30, PAPER, { hatch: 1.3 }) + smoke(26, -98) + door(-8, 0, 22, 30) + win(26, -22, 12, 12));
const goblinShack = (x, y, k) => at(x, y, k, () => rect(-40, -46, 78, 46, "#c7a467", { hatch: 1.3 }) + path("M-28 -46V0M-14 -46V0M14 -46V0", "none", 1.3) + form([[-52, -42], [-30, -80], [36, -70], [48, -40]], "#8f9a78", { hatch: 1.4, gap: 6 }) + rect(14, -116, 12, 46, "#a57f58", { hatch: 1.2 }) + rect(10, -122, 20, 8, SHADE) + smoke(20, -124) + door(0, 0, 20, 30) + `<circle cx="-44" cy="-14" r="16" fill="${SHADE}" stroke="${INK}" stroke-width="3"/><circle cx="-44" cy="-14" r="5" fill="${DARK}"/>` + path(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return `M${f(-44 + Math.cos(a) * 16)} ${f(-14 + Math.sin(a) * 16)}l${f(Math.cos(a) * 6)} ${f(Math.sin(a) * 6)}`; }).join(""), "none", 5));
const crystalDome = (x, y, k) => at(x, y, k, () => path("M-54 0Q-60 -58 0 -74Q60 -58 54 0Z", "#b9aac6", 3.2) + path("M-54 -2Q-30 -20 0 -20T54 -2M-46 -36Q0 -52 46 -36M0 -74V-20M-28 -66Q-34 -40 -28 -18M28 -66Q34 -40 28 -18", "none", 1.8) + path("M20 -66Q56 -50 54 0H34Q38 -40 20 -66Z", "#9685a8", 1.4) + door(0, 0, 24, 32) + crystal(0, -70, 46, 0, "#d79ac4") + crystal(-52, 0, 34, -10, "#a9c9e0") + crystal(54, 0, 40, 12, "#a9c9e0"));
const gothicHouse = (x, y, k, lean = 6) => at(x, y, k, () => form([[-34, 0], [-30 + lean, -58], [32 + lean, -58], [32, 0]], "#b3a98a", { hatch: 1.5, gap: 5 }) + form([[-46 + lean, -52], [-4 + lean * 2, -124], [44 + lean, -54]], "#6f6a5e", { hatch: 1.6, gap: 5, angle: 70, from: .2 }) + rect(18 + lean, -112, 12, 34, "#a09676", { hatch: 1.2 }) + door(-2, 0, 18, 28) + win(-14 + lean, -40, 9, 14) + win(16 + lean, -40, 9, 14) + path("M-34 -12L32 -20M-33 -34L30 -30", "none", 1.6));
const darkPortal = (x, y, k) => at(x, y, k, () => form([[-104, 0], [-92, -16], [92, -16], [104, 0]], SHADE, { hatch: 1.3 }) + form([[-84, -16], [-76, -130], [76, -130], [84, -16], [48, -16], [46, -94], [-46, -94], [-48, -16]], "#a08d6b", { hatch: 1.6, gap: 6, from: .4 }) + `<path d="M-46 -16V-94H46V-16Z" fill="#5f8f57"/>` + path("M0 -56m-6 0q6 -10 14 0t-14 13q-20 -8 -8 -26t34 6q6 30 -24 34", "none", 3, "#cfe3a8") + form([[-88, -128], [-60, -160], [60, -160], [88, -128]], "#a08d6b", { hatch: 1.5 }) + spike(-64, -158, 34, 12, -14) + spike(64, -158, 34, 12, 14) + path("M-14 -146h28M-60 -60q6 -8 0 -16M60 -60q-6 -8 0 -16", "none", 3));
const obelisk = (x, y, h) => form([[x - 13, y], [x - 8, y - h], [x, y - h - 14], [x + 8, y - h], [x + 13, y]], "#c9a567", { hatch: 1.4, gap: 4 }) + path(`M${x - 4} ${y - h * .3}h8M${x - 4} ${y - h * .5}h7M${x - 3} ${y - h * .7}h6`, "none", 2);
const hiveTemple = (x, y, k) => at(x, y, k, () => form([[-120, 0], [-96, -52], [96, -52], [120, 0]], "#c9a567", { hatch: 1.5, gap: 7 }) + path("M-62 -52Q-60 -118 0 -130Q60 -118 62 -52Z", "#b98b5a", 3.2) + path("M-40 -52Q-36 -104 0 -128Q36 -104 40 -52M0 -128V-52", "none", 1.8) + door(0, 0, 40, 46) + path("M-62 -60Q-96 -96 -80 -140Q-66 -108 -44 -96M62 -60Q96 -96 80 -140Q66 -108 44 -96", "#a5764a", 3) + obelisk(-104, 0, 84) + obelisk(104, 0, 84));
const necropolis = (x, y, k) => at(x, y, k, () => form([[-92, -70], [92, -70], [44, -18], [0, 8], [-44, -18]], "#8e8672", { hatch: 1.6, gap: 6, from: .3 }) + ziggurat(0, -70, .86, 3, "#a89f86") + spike(-88, -70, 44, 14, -10) + spike(88, -70, 44, 14, 10) + path("M-30 18q8 8 16 0M12 24q8 8 16 0M-60 6q6 6 12 0", "none", 2));
const cauldron = (x, y, k) => at(x, y, k, () => path("M-32 -46Q-44 0 0 2Q44 0 32 -46Z", "#6f6a5e", 3) + `<ellipse cx="0" cy="-46" rx="34" ry="9" fill="#8fa34c" stroke="${INK}" stroke-width="3"/>` + path("M-24 0L-32 12M24 0L32 12M-8 -56q-6 -10 2 -16M10 -56q-4 -12 4 -18", "none", 3) + `<circle cx="-6" cy="-60" r="5" fill="#a9ba62" stroke="${INK}"/><circle cx="12" cy="-68" r="4" fill="#a9ba62" stroke="${INK}"/>`);

const D = {
  // land: [width, height, body]
  palms: [400, 300, () => palm(120, 262, 150, -28) + palm(280, 268, 158, 34) + palm(200, 284, 190, 8) + ground(200, 284, 280) + stones(70, 286, 2)],
  jungle: [420, 300, () => blob(90, 170, 66, 48, "#4f7340", "#1e2c18", 14) + blob(330, 166, 70, 50, "#587d43", "#1e2c18", 14) + path("M84 212V272M92 212V270M324 210V270M334 210V272", "none", 4) + palm(150, 276, 158, -22) + palm(276, 280, 150, 26) + blob(212, 236, 74, 34, "#64894a", "#1e2c18", 15) + blob(60, 262, 46, 22, "#64894a", "#1e2c18") + blob(360, 264, 44, 20, "#4f7340", "#1e2c18")],
  acacias: [420, 260, () => acacia(120, 214, 1.02) + acacia(312, 218, .88) + acacia(214, 246, 1.28) + ground(210, 248, 340)],
  cacti: [360, 240, () => cactus(90, 206, 1) + cactus(270, 212, .86) + cactus(182, 226, 1.36) + stones(214, 228, 3) + ground(170, 228, 240)],
  dunes: [440, 200, () => dune(120, 120, 220, 62) + dune(318, 136, 230, 70) + dune(210, 182, 330, 84)],
  bones: [360, 220, () => path("M70 190Q180 140 300 176", "none", 7) + Array.from({ length: 7 }, (_, i) => { const x = 98 + i * 29, y = 174 - Math.sin(i / 6 * 3.1) * 12, h = 62 + Math.sin(i / 6 * 3.1) * 44; return path(`M${x} ${y}Q${x - 30} ${y - h * .7} ${x + 14} ${y - h}Q${x - 14} ${y - h * .6} ${x + 8} ${y}Z`, PAPER, 2.6); }).join("") + path("M284 190Q276 150 306 142Q338 140 344 168Q344 178 330 180V194H296Z", PAPER, 3) + `<circle cx="314" cy="164" r="7" fill="${DARK}"/>` + ground(180, 196, 280)],
  mushrooms: [380, 280, () => mushroom(100, 226, 1.1) + mushroom(290, 232, .98, "#a06a58") + mushroom(196, 256, 1.75, "#a8894a") + mushroom(262, 262, .5) + mushroom(132, 262, .56, "#a06a58") + ground(190, 258, 280)],
  needles: [400, 340, () => needle(74, 290, 62, 170) + needle(324, 298, 68, 206) + needle(140, 312, 74, 250) + needle(254, 316, 86, 288) + stones(40, 322, 3) + stones(300, 326, 3)],
  mesa: [440, 240, () => rock(330, 200, 190, 116, .72, "#c98f5e") + rock(160, 218, 280, 160, .74, "#d29a66") + [70, 100, 134].map((h) => line([[70, 218 - h], [150, 222 - h], [250, 217 - h]], 2)).join("") + stones(280, 224, 4)],
  crystals: [340, 240, () => crystal(110, 212, 112, -26, "#a9c9e0") + crystal(232, 214, 122, 30, "#c9b4de") + crystal(150, 220, 160, -10, "#c9b4de") + crystal(194, 222, 186, 12, "#a9d8d0") + crystal(76, 222, 60, -20, "#a9d8d0") + crystal(270, 224, 66, 20, "#a9c9e0") + stones(60, 230, 6)],
  lava: [420, 200, () => { const l = [[18, 120], [84, 96], [132, 122], [196, 84], [246, 112], [318, 80], [402, 104]], b = [[196, 84], [214, 46], [262, 26]], c = [[132, 122], [150, 160], [208, 182]]; return [[16, "#4a2f22"], [10, "#c9501f"], [4.5, "#f5b14a"]].map(([w, k]) => [l, b, c].map((p) => path(trace(p, false, 5), "none", w, k)).join("")).join("") + stones(40, 82, 3) + stones(270, 160, 4) + line([[318, 80], [340, 52]], 2.6) + line([[84, 96], [70, 60]], 2.6); }],
  volcano: [460, 330, () => form([[20, 300], [120, 196], [186, 92], [208, 104], [236, 96], [262, 106], [284, 92], [352, 200], [440, 300]], "#8d7a68", { hatch: 2, gap: 8, angle: 66, from: .32 }) + path("M186 92Q236 122 284 92Q262 82 236 84T186 92Z", "#c9501f", 2.8) + path("M214 108Q206 160 178 206L190 210Q222 164 226 110ZM252 108Q262 150 300 214L286 220Q250 160 242 110Z", "#e58a32", 2.2) + path("M236 78q-26 -18 -2 -34t-8 -36M250 78q28 -18 12 -40t18 -30M222 78q-34 -8 -26 -34", "none", 3) + Array.from({ length: 16 }, () => { const x = 90 + rnd() * 270, y = 220 + rnd() * 70; return line([[x, y], [x + j(8), y + 22]], 1.8); }).join("")],
  hives: [400, 300, () => hive(90, 246, 90, 150, -26) + hive(310, 252, 96, 170, 30) + hive(200, 272, 150, 236, -14) + hive(130, 280, 70, 92, 22) + hive(276, 284, 60, 70, -12) + ground(200, 280, 320)],
  drifts: [420, 160, () => mound(110, 110, 190, 54) + mound(312, 116, 200, 60) + mound(206, 146, 280, 66)],
  // peoples
  orc_village: [440, 300, () => orcHut(116, 192, .92) + orcHut(326, 196, .86) + flag(222, 180, 60) + orcHut(216, 262, 1.22) + palisade([[18, 246, 88, 274], [352, 274, 424, 244]], 26) + ground(220, 276, 330)],
  orc_hold: [480, 340, () => palisade([[60, 150, 180, 118], [180, 118, 310, 118], [310, 118, 424, 150]], 38) + orcHut(150, 206, .8) + orcHut(338, 206, .8) + orcHut(244, 228, 1.3) + tower(56, 270, 46, 122, 0, "#b98d5b") + spike(36, 150, 38, 10, -8) + spike(76, 150, 38, 10, 8) + tower(430, 270, 46, 122, 0, "#b98d5b") + spike(410, 150, 38, 10, -8) + spike(450, 150, 38, 10, 8) + palisade([[84, 276, 196, 310], [286, 310, 404, 276]], 40) + flag(56, 150, 54) + flag(430, 150, 54)],
  tauren_camp: [440, 300, () => tent(98, 206, .98) + tent(340, 210, .92) + totem(222, 196, 1.12) + tent(180, 268, 1.1, "#e1c890") + tent(302, 272, .86) + path("M226 262l14 -20l14 20ZM220 266h40", "#d88a3a", 2.4) + ground(220, 276, 340)],
  troll_village: [440, 290, () => trollHut(102, 196, 1) + trollHut(338, 200, .94) + totem(222, 178, .86) + trollHut(218, 262, 1.24) + ground(220, 268, 330)],
  troll_temple: [460, 310, () => ziggurat(230, 276, 1.42, 4) + totem(52, 284, .78) + totem(412, 284, .78) + ground(230, 288, 380)],
  elf_temple: [400, 320, () => moonTemple(200, 270, 1.34) + `<ellipse cx="200" cy="288" rx="70" ry="13" fill="#9fc0c4" stroke="${INK}" stroke-width="3"/>` + ground(80, 288, 110) + ground(320, 288, 110)],
  elf_village: [440, 310, () => elfLodge(108, 206, .92) + elfLodge(338, 210, .88) + elfLodge(222, 278, 1.22) + ground(220, 284, 340)],
  elf_ruins: [420, 250, () => column(80, 200, 104, true) + column(138, 190, 132) + column(236, 190, 132) + rect(122, 40, 132, 16, PAPER, { hatch: 1.4 }) + form([[118, 42], [188, 8], [258, 42]], "#a9a3b4", { hatch: 1.5 }) + column(306, 204, 70, true) + form([[330, 218], [396, 194], [402, 208], [338, 232]], PAPER, { hatch: 1.3 }) + form([[60, 226], [80, 206], [296, 206], [322, 226]], PAPER, { hatch: 1.3, from: .7 }) + stones(150, 234, 4) + ground(210, 234, 320)],
  sun_village: [440, 310, () => elfHouse(108, 214, 1.1) + sunSpire(226, 218, 1.05, 190) + elfHouse(342, 218, 1.04) + elfHouse(178, 278, 1.3) + elfHouse(302, 282, 1.02) + ground(220, 286, 340)],
  sun_spire: [320, 330, () => rock(160, 292, 200, 46, .8) + sunSpire(160, 262, 1.26, 184) + elfHouse(84, 286, .7) + elfHouse(236, 288, .7) + ground(160, 294, 220)],
  dwarf_hall: [420, 270, () => dwarfHall(210, 236, 1.55) + stones(40, 246, 3) + stones(320, 248, 3)],
  dwarf_village: [440, 280, () => dwarfHouse(114, 180, 1.02) + dwarfHouse(334, 186, .96) + tower(222, 176, 40, 108, 0, PAPER, { crown: true }) + dwarfHouse(212, 256, 1.32) + stones(330, 254, 4) + ground(220, 260, 300)],
  goblin_town: [440, 290, () => goblinShack(112, 190, 1.02) + goblinShack(338, 196, .96) + line([[222, 178], [222, 60]], 4) + line([[180, 66], [270, 56]], 4) + line([[268, 56], [268, 98]], 2) + rect(256, 98, 24, 20, SHADE, { hatch: 1.3 }) + goblinShack(222, 264, 1.26) + ground(220, 268, 330)],
  draenei_camp: [420, 270, () => crystalDome(100, 186, .86) + crystalDome(318, 190, .84) + crystalDome(208, 246, 1.42) + stones(320, 252, 3) + ground(200, 254, 300)],
  dead_village: [420, 290, () => gothicHouse(98, 198, 1.04, -8) + gothicHouse(318, 202, 1, 9) + line([[210, 190], [210, 96]], 4) + line([[190, 122], [230, 118]], 3.4) + gothicHouse(196, 264, 1.3, 7) + cauldron(318, 266, .72) + ground(210, 268, 320)],
  dead_keep: [420, 330, () => tower(96, 246, 46, 128, 62, "#b3a98a") + tower(326, 246, 46, 128, 62, "#b3a98a") + tower(212, 216, 74, 156, 0, "#b3a98a", { crown: true, windows: 3 }) + wall(74, 280, 186, 304, 52, "#b3a98a") + wall(236, 304, 350, 280, 52, "#b3a98a") + rect(184, 226, 54, 82, "#a09676", { hatch: 1.5 }) + door(211, 308, 32, 50) + crenels(180, 226, 62, 4) + flag(212, 58, 40, "#5d4a72")],
  cauldrons: [340, 220, () => cauldron(98, 152, .9) + cauldron(244, 156, .86) + cauldron(170, 190, 1.3) + line([[40, 190], [44, 110]], 4) + line([[26, 126], [62, 122]], 3) + ground(170, 196, 260)],
  necropolis: [420, 330, () => necropolis(210, 288, 1.16)],
  portal: [420, 300, () => darkPortal(210, 280, 1.36) + stones(30, 284, 3) + stones(330, 286, 3)],
  hive_temple: [460, 260, () => hiveTemple(230, 230, 1.55) + ground(230, 240, 380)],
  desert_ruins: [420, 260, () => obelisk(76, 214, 124) + obelisk(344, 218, 104) + ziggurat(206, 220, 1.05, 3, "#d8b878") + rect(282, 176, 34, 46, "#d8b878", { hatch: 1.4 }) + form([[118, 236], [180, 220], [186, 232], [124, 248]], "#d8b878", { hatch: 1.3 }) + dune(330, 246, 170, 28)],
  oasis: [420, 280, () => palm(98, 212, 132, -26) + palm(318, 214, 140, 28) + `<ellipse cx="210" cy="222" rx="128" ry="34" fill="#8fb4ad" stroke="${INK}" stroke-width="3"/>` + path("M130 218h34M196 232h44M250 214h30M170 206h26", "none", 1.8, "#4f7f80") + palm(160, 236, 120, -10) + tent(270, 258, .56) + ground(210, 256, 300)],
  dragon_roost: [420, 310, () => rock(210, 290, 360, 170, .6, "#a3917a") + `<path d="M150 290Q150 214 208 210Q268 214 268 290Z" fill="${DARK}" stroke="${INK}" stroke-width="3.4"/>` + path("M124 132Q160 60 224 84Q236 50 268 56Q292 62 286 82L262 86Q250 108 262 128Q214 148 124 132Z", "#8a4a36", 3) + path("M176 96Q130 20 66 34Q104 56 104 84Q124 80 132 106Q152 96 176 112Z", "#a45c42", 3) + path("M214 86Q230 14 314 12Q290 40 304 60Q276 60 272 84", "none", 3) + path("M66 34L132 106M104 84L160 92", "none", 1.8) + stones(66, 300, 4) + stones(290, 302, 4)],
  port: [440, 270, () => rect(120, 128, 92, 60, PAPER, { hatch: 1.4 }) + form([[106, 134], [140, 84], [204, 84], [228, 134]], SHADE, { hatch: 1.5, angle: 72, from: .3 }) + door(150, 188, 24, 34) + win(190, 160, 14, 14) + rect(40, 186, 270, 16, "#b98d5b", { hatch: 1.2 }) + [56, 110, 164, 220, 276, 302].map((x) => rect(x, 200, 9, 34, "#a57f58", { w: 2 })).join("") + path("M288 214Q302 250 350 250Q398 250 414 212Z", "#b98d5b", 3.2) + line([[352, 212], [352, 92]], 4) + path("M356 100Q404 128 400 194H356ZM346 112Q314 140 306 194H346Z", PAPER, 2.8) + path("M16 246q12 -8 24 0t24 0t24 0t24 0M200 252q12 -8 24 0t24 0", "none", 2, "#4f7f80")],
  // capitals
  cap_ironforge: [820, 600, () => rock(410, 560, 800, 400, .42, "#bfb39a") + rock(410, 330, 420, 220, .3, "#d6cfbc") + path("M290 206L330 172L352 196L392 122L416 160L442 128L474 190L502 168L540 214Q470 236 410 224Q340 238 290 206Z", "#f3f1e4", 3) + form([[226, 540], [226, 360], [280, 300], [540, 300], [594, 360], [594, 540]], PAPER, { hatch: 1.8, gap: 9, from: .72 }) + bricks(236, 330, 340, 190, 60) + form([[312, 540], [312, 400], [356, 352], [464, 352], [508, 400], [508, 540]], DARK) + path("M330 540V410L364 372H456L490 410V540M410 372V540M330 450H490", "none", 4, "#c79a4a") + path("M372 306h76v24h-76ZM402 330h16v26h-16Z", SHADE, 3)
    + tower(196, 548, 70, 190, 0, PAPER, { crown: true, windows: 3 }) + tower(624, 548, 70, 190, 0, PAPER, { crown: true, windows: 3 }) + tower(116, 560, 50, 120, 0, PAPER, { crown: true }) + tower(704, 560, 50, 120, 0, PAPER, { crown: true }) + form([[330, 584], [350, 540], [470, 540], [490, 584]], PAPER) + [550, 562, 574].map((y) => line([[340, y], [480, y]], 2)).join("") + flag(196, 348, 54, "#3f5f86") + flag(624, 348, 54, "#3f5f86") + smoke(300, 200) + smoke(520, 200)],
  cap_undercity: [820, 600, () => wall(120, 300, 330, 230, 60, "#b3a98a") + wall(490, 230, 700, 300, 60, "#b3a98a") + tower(330, 260, 60, 150, 70, "#b3a98a") + tower(490, 260, 60, 150, 0, "#b3a98a", { crown: true }) + rect(350, 160, 130, 200, "#b3a98a", { hatch: 2, gap: 8, from: .5 }) + form([[336, 166], [414, 40], [494, 170]], "#6f6a5e", { hatch: 2, gap: 6, angle: 72 }) + win(390, 230, 16, 34) + win(438, 230, 16, 34) + door(414, 360, 44, 74) + gothicHouse(230, 380, 1.24, -8) + gothicHouse(604, 382, 1.2, 8) + gothicHouse(300, 470, 1.1, 5) + gothicHouse(536, 474, 1.1, -6)
    + tower(120, 430, 74, 190, 80, "#b3a98a", { windows: 3 }) + tower(700, 430, 74, 190, 0, "#b3a98a", { crown: true, windows: 3 }) + wall(120, 440, 330, 548, 74, "#b3a98a") + wall(494, 548, 700, 440, 74, "#b3a98a") + tower(330, 560, 66, 150, 74, "#a89d7d") + tower(494, 560, 66, 150, 74, "#a89d7d") + rect(362, 440, 100, 122, "#a09676", { hatch: 1.8 }) + door(412, 562, 62, 92) + path("M412 452m-14 0a14 14 0 1 0 28 0a14 14 0 1 0 -28 0M406 450h2M416 450h2M408 460h8", PAPER, 2.6) + cauldron(412, 416, .7) + flag(700, 232, 50, "#5d4a72") + flag(490, 104, 46, "#5d4a72")],
  cap_silvermoon: [820, 600, () => sunSpire(300, 300, 1.6, 170) + sunSpire(530, 300, 1.6, 170) + sunSpire(414, 330, 2.4, 128) + elfHouse(200, 330, 1.2) + elfHouse(630, 332, 1.2) + elfHouse(320, 400, 1.4) + elfHouse(510, 402, 1.4) + elfHouse(414, 440, 1.2) + form([[70, 430], [70, 366], [210, 420], [330, 460], [330, 530], [200, 492]], "#f0dfae", { hatch: 1.6, gap: 9, from: .7 }) + form([[750, 430], [750, 366], [610, 420], [494, 460], [494, 530], [620, 492]], "#f0dfae", { hatch: 1.6, gap: 9, from: .7 }) + path("M70 372L210 426L330 466M750 372L610 426L494 466", "none", 6, "#a3432f")
    + sunSpire(70, 440, 1.24, 180) + sunSpire(750, 440, 1.24, 180) + sunSpire(330, 548, 1.36, 170) + sunSpire(494, 548, 1.36, 170) + path("M346 548V480Q412 400 478 480V548H452V492Q412 446 372 492V548Z", "#b8503a", 3.4) + `<circle cx="412" cy="444" r="13" fill="#d8a13c" stroke="${INK}" stroke-width="3"/>` + ground(412, 562, 500)],
  cap_orgrimmar: [820, 600, () => rock(170, 400, 330, 330, .6, "#c98f5e") + rock(650, 400, 330, 340, .6, "#c98f5e") + rock(410, 300, 380, 230, .7, "#bd8455") + orcHut(280, 340, 1.1) + orcHut(540, 340, 1.1) + orcHut(410, 350, 1.9) + orcHut(230, 440, 1) + orcHut(590, 440, 1) + tower(330, 440, 44, 130, 0, "#b98d5b") + tower(490, 440, 44, 130, 0, "#b98d5b") + spike(312, 312, 42, 11, -10) + spike(348, 312, 42, 11, 10) + spike(472, 312, 42, 11, -10) + spike(508, 312, 42, 11, 10)
    + palisade([[70, 480, 290, 540], [530, 540, 750, 480]], 78) + tower(290, 560, 76, 196, 0, "#a57f58", { windows: 3 }) + tower(530, 560, 76, 196, 0, "#a57f58", { windows: 3 }) + [262, 318, 502, 558].map((x, i) => spike(x, 368, 70, 18, i % 2 ? 14 : -14)).join("") + rect(326, 412, 168, 46, "#a57f58", { hatch: 1.8 }) + [344, 377, 410, 443, 476].map((x) => spike(x, 414, 40, 16)).join("") + form([[328, 560], [328, 458], [492, 458], [492, 560]], DARK) + path("M360 458V560M392 458V560M428 458V560M460 458V560M328 500H492", "none", 5, "#a57f58") + flag(290, 300, 64, "#96352a") + flag(530, 300, 64, "#96352a") + path("M390 428h40l-6 22h-28Z", "#96352a", 3)],
  cap_thunder_bluff: [820, 600, () => { const bluff = (x, y, w, h) => rock(x, y, w, h, .86, "#d2a06c") + [.35, .6].map((t) => line([[x - w * .4, y - h * t], [x, y - h * t + 6], [x + w * .4, y - h * t]], 2)).join(""); return bluff(170, 500, 210, 250) + bluff(650, 510, 220, 240) + bluff(410, 420, 260, 270) + tent(130, 266, 1) + tent(212, 272, .9) + tent(604, 284, 1) + tent(690, 286, .94) + tent(340, 168, .92) + tent(486, 170, .92) + totem(410, 160, 1.36) + tent(376, 178, .8) + tent(448, 180, .8) + path("M268 268Q290 290 302 250M530 236Q548 300 562 290", "none", 8, "#a57f58") + path("M262 250Q288 278 306 228M528 214Q548 276 564 270", "none", 2.6) + bluff(410, 580, 300, 200) + tent(330, 396, 1.2) + tent(490, 398, 1.2) + totem(410, 392, 1.1) + tent(410, 416, .9, "#e1c890") + path("M268 520l-14 40M560 500l14 60", "none", 3) + stones(260, 588, 3, 1.5) + stones(520, 588, 3, 1.5) + ground(410, 586, 640) + line([[90, 252], [60, 180]], 4) + path("M60 180l-34 -16M60 180l34 -20M60 180l-22 26M60 180l26 22", "none", 5); }],
  cap_darnassus: [820, 600, () => path("M300 330Q360 200 340 110H480Q460 200 524 330Z", "#a58560", 4) + path("M360 320Q392 220 384 120M430 120Q428 220 462 320", "none", 2.4) + blob(230, 120, 150, 70, "#767a9a", "#2f3047", 20) + blob(590, 120, 150, 70, "#767a9a", "#2f3047", 20) + blob(410, 76, 190, 72, "#8d90ad", "#2f3047", 24) + `<ellipse cx="410" cy="440" rx="350" ry="104" fill="#9fc0c4" stroke="${INK}" stroke-width="4"/>` + path("M130 440h70M620 440h80M300 508h60M480 512h70M180 480h50", "none", 2.4, "#4f7f80") + `<ellipse cx="410" cy="420" rx="230" ry="66" fill="#b9b57c" stroke="${INK}" stroke-width="3.4"/>` + moonTemple(410, 430, 1.7) + elfLodge(150, 400, 1) + elfLodge(676, 400, 1) + elfLodge(250, 540, 1.1) + elfLodge(574, 544, 1.1) + form([[372, 560], [384, 474], [438, 474], [450, 560]], PAPER, { hatch: 1.6 }) + [492, 510, 528, 546].map((y) => line([[380, y], [442, y]], 1.8)).join("") + column(356, 572, 60) + column(466, 572, 60) + ground(410, 582, 560)],
  cap_exodar: [820, 600, () => rock(410, 570, 760, 120, .8, "#b3a98a") + path("M110 520Q150 360 300 320Q330 190 470 176Q610 190 640 330Q730 380 740 520Z", "#b9aac6", 4.4) + path("M640 330Q730 380 740 520H640Q640 420 590 350Q560 240 470 176Q610 190 640 330Z", "#9685a8", 2) + path("M300 320Q470 280 640 330M190 420Q430 360 704 420M470 176Q420 300 430 520M470 176Q560 300 566 520M300 320Q250 420 262 520", "none", 3) + crystal(470, 184, 130, 10, "#d79ac4") + crystal(420, 196, 86, -28, "#d79ac4") + crystal(524, 200, 90, 30, "#d79ac4") + crystalDome(210, 524, 1.2) + crystalDome(650, 526, 1.2) + form([[352, 530], [360, 420], [430, 360], [500, 420], [508, 530]], "#d5c8de", { hatch: 1.7, gap: 8 }) + door(430, 530, 84, 118) + crystal(110, 552, 120, -34, "#a9c9e0") + crystal(76, 560, 74, -26, "#c9b4de") + crystal(738, 556, 130, 40, "#a9c9e0") + crystal(774, 564, 70, 26, "#c9b4de") + crystal(330, 566, 60, -14, "#a9d8d0") + crystal(532, 566, 60, 14, "#a9d8d0")],
};
const out = process.argv[2];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
let n = 0;
for (const [name, [w, h, body]] of Object.entries(D)) {
  seed = 1000 + ++n * 7919; W = w; H = h; S = 1;
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body()}</svg>`);
  await page.screenshot({ path: `${out}/${name}.png`, omitBackground: true });
}
await browser.close();

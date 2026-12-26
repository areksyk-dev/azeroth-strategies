import { CELL, siteHeight, type Field, type SiteFeature } from "../../../core/battle/field";
import type { Vec2 } from "../../../core/data/types";
import { zoneLook } from "../looks";
import { soft } from "./sprites";

/**
 * A battlefield seen straight from above: the ground (under the soldiers) and the tree crowns
 * (over them). A place with a painted map uses the painting; every other place is drawn here from
 * the same features the simulation walks on.
 */
export interface FieldArt {
  ground: HTMLCanvasElement;
  canopy: HTMLCanvasElement | null;
  /** Pixels per metre. */
  scale: number;
}

const make = (w: number, h: number) => Object.assign(document.createElement("canvas"), { width: w, height: h });

function picture(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`brak obrazu ${src}`));
    img.src = `${import.meta.env.BASE_URL}${src}`;
  });
}

export async function fieldArt(field: Field): Promise<FieldArt> {
  const p = field.site.painted;
  if (p) {
    try {
      const [map, canopy] = await Promise.all([picture(p.map), p.canopy ? picture(p.canopy) : null]);
      const copy = (img: HTMLImageElement) => { const c = make(img.width, img.height); c.getContext("2d")!.drawImage(img, 0, 0); return c; };
      return { ground: copy(map), canopy: canopy ? copy(canopy) : null, scale: map.width / field.site.size[0] };
    } catch (err) {
      console.warn("painted battlefield", err);
    }
  }
  return drawField(field);
}

function seeded(text: string) {
  let s = 7;
  for (const ch of text) s = (s * 31 + ch.charCodeAt(0)) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function drawField(field: Field, scale = 4.5): FieldArt {
  const site = field.site, look = zoneLook(site), rnd = seeded(site.id);
  const [W, H] = site.size;
  const ground = make(Math.round(W * scale), Math.round(H * scale)), canopy = make(ground.width, ground.height);
  const g = ground.getContext("2d")!, top = canopy.getContext("2d")!;
  g.scale(scale, scale); top.scale(scale, scale);
  g.lineCap = g.lineJoin = "round";
  const blob = (color: string) => soft([[0, color], [0.55, color + "99"], [1, color + "00"]]);

  // Meadow: patches of lighter, dry and deep grass, then tufts.
  g.fillStyle = look.grass; g.fillRect(0, 0, W, H);
  const patches = [blob(look.grassDry), blob(look.grassDeep), blob(look.grass)];
  for (let i = 0; i < 700; i++) {
    const r = 5 + rnd() * 20;
    g.globalAlpha = 0.22 + rnd() * 0.3;
    g.drawImage(patches[i % 3], rnd() * W - r, rnd() * H - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
  const [th, ts, tl] = look.tuft;
  for (let i = 0; i < 9000 * look.tufts; i++) {
    g.fillStyle = `hsla(${th * 360},${ts * 100}%,${(tl + (rnd() - 0.5) * 0.22) * 100}%,.55)`;
    g.fillRect(rnd() * W, rnd() * H, 0.35, 0.8);
  }

  const path = (c: CanvasRenderingContext2D, pts: Vec2[], close = false) => {
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (close) c.closePath();
  };
  const stroke = (pts: Vec2[], width: number, color: string) => { path(g, pts); g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  const fill = (pts: Vec2[], color: string) => { path(g, pts, true); g.fillStyle = color; g.fill(); };
  const disc = (x: number, y: number, r: number, color: string) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); };
  const of = <K extends SiteFeature["kind"]>(kind: K) => site.features.filter((f): f is Extract<SiteFeature, { kind: K }> => f.kind === kind);

  // Crop fields.
  for (const f of of("farm")) {
    fill(f.poly, "#b89a48");
    g.save(); path(g, f.poly, true); g.clip();
    const xs = f.poly.map((p) => p[0]), ys = f.poly.map((p) => p[1]);
    for (let y = Math.min(...ys); y < Math.max(...ys); y += 2.6) stroke([[Math.min(...xs), y], [Math.max(...xs), y]], 1.1, "#8d7a32aa");
    g.restore();
    path(g, f.poly, true); g.lineWidth = 0.8; g.strokeStyle = "#6a4a28"; g.stroke();
  }

  // Forest floor.
  for (const f of of("forest")) { g.globalAlpha = 0.75; fill(f.poly, look.forest); g.globalAlpha = 1; }

  // Water and lava.
  for (const f of of("sea")) {
    path(g, f.poly, true); g.lineWidth = 7; g.strokeStyle = "#c2b07a"; g.stroke();
    fill(f.poly, look.water.color);
    path(g, f.poly, true); g.lineWidth = 2; g.strokeStyle = "#ffffff30"; g.stroke();
  }
  for (const f of of("river")) {
    const lava = !!f.lava;
    stroke(f.path, f.width + 5, lava ? "#2a1a14" : "#8d7d52");
    stroke(f.path, f.width, lava ? "#c8400e" : look.water.color);
    stroke(f.path, f.width * 0.55, lava ? "#ff8a1e" : "#ffffff14");
    for (let i = 1; i < f.path.length; i++) {
      const [a, b] = [f.path[i - 1], f.path[i]];
      for (let k = 0; k < 26; k++) {
        const t = rnd(), x = a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * f.width * 0.7, y = a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * f.width * 0.7;
        if (lava) disc(x, y, 0.2 + rnd() * 0.55, "#ffd25a"); else stroke([[x, y], [x + 2.2, y + 0.3]], 0.3, "#ffffff45");
      }
    }
  }

  // Roads: a soft verge, packed earth, two ruts.
  for (const f of of("road")) {
    stroke(f.path, f.width + 2.4, "#7a6a4466");
    stroke(f.path, f.width, "#9a7c54");
    stroke(f.path, f.width * 0.45, "#a98c62");
    for (let i = 1; i < f.path.length; i++) {
      const [a, b] = [f.path[i - 1], f.path[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.6;
      for (let k = 0; k < n; k++) {
        const t = rnd();
        disc(a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * f.width, a[1] + (b[1] - a[1]) * t + (rnd() - 0.5) * f.width, 0.15 + rnd() * 0.3, rnd() < 0.5 ? "#6f573a" : "#bfa77c");
      }
    }
  }

  // Fords: pale stones under shallow water.
  for (const f of of("ford")) for (let i = 0; i < 60; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * f.r * 0.85;
    disc(f.at[0] + Math.cos(a) * d, f.at[1] + Math.sin(a) * d, 0.5 + rnd() * 0.9, "#c6bc98aa");
  }

  // Bridges: a plank deck along the road, with rails.
  const roads = of("road");
  for (const f of of("bridge")) {
    let angle = 0, best = Infinity;
    for (const r of roads) for (let i = 1; i < r.path.length; i++) {
      const [a, b] = [r.path[i - 1], r.path[i]];
      const d = Math.hypot((a[0] + b[0]) / 2 - f.at[0], (a[1] + b[1]) / 2 - f.at[1]);
      if (d < best) { best = d; angle = Math.atan2(b[1] - a[1], b[0] - a[0]); }
    }
    g.save(); g.translate(f.at[0], f.at[1]); g.rotate(angle);
    g.fillStyle = "#0006"; g.fillRect(-f.r + 1, -3.6, f.r * 2, 10);
    g.fillStyle = "#8a6638"; g.fillRect(-f.r, -4.5, f.r * 2, 9);
    for (let x = -f.r; x < f.r; x += 1.3) { g.fillStyle = "#5e4222"; g.fillRect(x, -4.5, 0.25, 9); }
    g.fillStyle = "#4a3420"; g.fillRect(-f.r, -5.2, f.r * 2, 1.1); g.fillRect(-f.r, 4.1, f.r * 2, 1.1);
    g.restore();
  }

  // Relief: light from the north-west, and bare rock where nobody can climb.
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const h = siteHeight(site, [x + 1, y + 1]);
    if (h < 0.5) continue;
    const slope = siteHeight(site, [x + 3, y + 3]) - siteHeight(site, [x - 1, y - 1]);
    g.fillStyle = slope > 0 ? `rgba(255,240,200,${Math.min(0.3, slope * 0.055)})` : `rgba(20,14,8,${Math.min(0.42, -slope * 0.07)})`;
    g.fillRect(x, y, 2, 2);
  }
  for (let r = 0; r < field.rows; r++) for (let c = 0; c < field.cols; c++) {
    if (field.ground[r * field.cols + c] !== "rock") continue;
    for (let i = 0; i < 3; i++) {
      const x = (c + rnd()) * CELL, y = (r + rnd()) * CELL, s = 1.6 + rnd() * 2.2;
      disc(x + 0.7, y + 0.8, s, "#0005");
      disc(x, y, s, look.stone);
      disc(x - s * 0.25, y - s * 0.3, s * 0.45, "#ffffff2e");
    }
  }

  // Town walls with towers; the gates stay open.
  for (const f of of("walls")) {
    const ring: Vec2[] = [...f.poly, f.poly[0]];
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n;
        if (f.gates.some((q) => Math.hypot(q[0] - x, q[1] - y) < 7)) continue;
        disc(x + 1.2, y + 1.6, f.width / 2, "#00000030");
        disc(x, y, f.width / 2, f.wood ? (k % 2 ? "#6e4c2a" : "#7f5a33") : (k % 3 ? "#a7a299" : "#948f86"));
      }
    }
    for (const [x, y] of f.poly) { disc(x + 1.5, y + 2, f.width * 0.95, "#0004"); disc(x, y, f.width * 0.95, f.wood ? "#5f4022" : "#8d887f"); disc(x, y, f.width * 0.55, f.wood ? "#8a6238" : "#bab4a8"); }
  }

  // Houses and landmarks, from the roof.
  const roof = site.culture === "orc" ? ["#6a3a24", "#8a4e2e"] : site.culture === "troll" ? ["#7a6a34", "#98843f"] : site.culture === "goblin" ? ["#3e6a52", "#56866a"]
    : site.culture === "dwarf" ? ["#56585e", "#72757c"] : site.town ? ["#3f5478", "#56709a"] : ["#8a3f2a", "#aa5636"];
  for (const f of of("building")) {
    const [w, d] = f.size;
    g.save(); g.translate(f.at[0], f.at[1]); g.rotate(f.rot ?? 0);
    const rect = (x: number, y: number, a: number, b: number, color: string) => { g.fillStyle = color; g.fillRect(x, y, a, b); };
    const gable = (light: string, dark: string) => {
      rect(-w / 2 + 1.4, -d / 2 + 1.8, w, d, "#00000055");
      rect(-w / 2, -d / 2, w, d / 2, light); rect(-w / 2, 0, w, d / 2, dark);
      for (let x = -w / 2 + 1; x < w / 2; x += 1.4) rect(x, -d / 2, 0.18, d, "#0000002e");
      rect(-w / 2, -0.35, w, 0.7, "#2c1a10");
      g.strokeStyle = "#24140c"; g.lineWidth = 0.4; g.strokeRect(-w / 2, -d / 2, w, d);
    };
    switch (f.style) {
      case "spire": case "watchtower": case "lighthouse": case "statue": {
        const r = Math.max(w, d) / 2;
        disc(1.6, 2.2, r, "#0005"); disc(0, 0, r, "#8f8a80"); disc(0, 0, r * 0.68, f.style === "lighthouse" ? "#ffe9a0" : f.style === "spire" ? "#3c3458" : "#6b5a44"); disc(-r * 0.2, -r * 0.2, r * 0.25, "#ffffff44");
        break;
      }
      case "portal":
        rect(-w / 2, -d / 2, w, d, "#4c4a48"); rect(-w / 2 + 2, -d / 2 + 1, w - 4, d - 2, "#2f8c3a"); rect(-w / 3, -d / 5, (w * 2) / 3, (d * 2) / 5, "#8dff8a");
        break;
      case "ziggurat": case "altar":
        [1, 0.72, 0.46, 0.22].forEach((k, i) => rect((-w * k) / 2, (-d * k) / 2, w * k, d * k, ["#6f6a58", "#85806a", "#9a947c", "#b0a98e"][i]));
        break;
      case "mine":
        disc(0, 0, Math.max(w, d) / 2, "#6e655a"); rect(-w / 4, -d / 6, w / 2, d / 2, "#14100c"); rect(-w / 3, -d / 4, (w * 2) / 3, 1, "#7a5530");
        break;
      case "ruin":
        rect(-w / 2, -d / 2, w, d, "#7a736655"); rect(-w / 2, -d / 2, w, 1.4, "#9a9486"); rect(-w / 2, -d / 2, 1.4, d * 0.7, "#8a8478"); rect(w / 2 - 1.4, d * 0.05, 1.4, d * 0.4, "#9a9486");
        break;
      case "grave": rect(-w / 2, -d / 2, w, d, "#8d8b84"); rect(-0.2, -d / 2, 0.4, d, "#5a5852"); break;
      case "stones": for (let i = 0; i < 4; i++) disc((rnd() - 0.5) * w, (rnd() - 0.5) * d, 0.8 + rnd(), look.stone); break;
      case "logs": for (let y = -d / 2; y < d / 2; y += 1) { rect(-w / 2, y, w, 0.85, "#7d5a32"); disc(w / 2, y + 0.42, 0.42, "#c9a56a"); } break;
      case "brazier": disc(0, 0, Math.max(w, d) / 2, "#3a302a"); disc(0, 0, Math.max(w, d) / 3, "#ff9a2e"); disc(0, 0, Math.max(w, d) / 6, "#ffe9a0"); break;
      case "tent": case "hut": {
        const r = Math.max(w, d) / 2;
        disc(1.2, 1.6, r, "#0005"); disc(0, 0, r, roof[0]);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; stroke([[0, 0], [Math.cos(a) * r, Math.sin(a) * r]], 0.35, "#2c1a1088"); }
        disc(0, 0, r * 0.22, "#2c1a10");
        break;
      }
      case "post": disc(0, 0, 0.9, "#5a4028"); rect(0, -0.3, 2.4, 1.6, "#a83a2a"); break;
      case "pier": rect(-w / 2, -d / 2, w, d, "#8a6638"); for (let x = -w / 2; x < w / 2; x += 1.3) rect(x, -d / 2, 0.22, d, "#5e4222"); break;
      case "keep": case "church": case "chapel": case "hall":
        gable(f.style === "keep" ? "#8d8a82" : "#56709a", f.style === "keep" ? "#73706a" : "#3f5478");
        if (f.style === "keep") for (const x of [-w / 2, w / 2]) for (const y of [-d / 2, d / 2]) { disc(x, y, 2.6, "#8d887f"); disc(x, y, 1.5, "#bab4a8"); }
        if (f.style === "church" || f.style === "chapel") { disc(-w / 2 + d / 4, 0, d / 4, "#d8cfa8"); rect(-w / 2 + d / 4 - 0.25, -1.6, 0.5, 3.2, "#6a4a18"); }
        break;
      default:
        gable(roof[1], roof[0]);
        rect(w / 4, -d / 4 - 0.6, 1.3, 1.3, "#4a443c");
    }
    g.restore();
  }

  // Trees: crowns on their own layer, so soldiers walk under them.
  const [hue, sat, lit] = look.leaves ? [look.leaves.h, look.leaves.s, look.leaves.l] : [[0.25, 0.29, 0.22], 0.42, 0.29];
  const shade = soft([[0, "#0000008c"], [0.6, "#00000055"], [1, "#00000000"]]);
  const crowns = hue.map((h) => [0, 1].map((v) => {
    const c = make(64, 64), k = c.getContext("2d")!;
    const leaf = (dl: number) => `hsl(${h * 360},${sat * 100}%,${(lit + dl + v * 0.04) * 100}%)`;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; k.beginPath(); k.arc(32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17, 11 + rnd() * 3, 0, 7); k.fillStyle = leaf(-0.07); k.fill(); }
    k.beginPath(); k.arc(32, 32, 21, 0, 7); k.fillStyle = leaf(-0.02); k.fill();
    for (let i = 0; i < 70; i++) { const a = rnd() * 7, d = Math.sqrt(rnd()) * 24; k.beginPath(); k.arc(29 + Math.cos(a) * d, 29 + Math.sin(a) * d, 2 + rnd() * 3, 0, 7); k.fillStyle = leaf((rnd() - 0.3) * 0.16); k.fill(); }
    return c;
  })).flat();
  const tree = (x: number, y: number, r: number) => {
    g.drawImage(shade, x - r + r * 0.45, y - r + r * 0.55, r * 2.2, r * 2.2);
    if (rnd() < look.trees.dead / (look.trees.dead + look.trees.broadleaf + look.trees.pine)) {
      top.strokeStyle = "#3a2e22"; top.lineWidth = 0.5;
      for (let i = 0; i < 6; i++) { const a = rnd() * 7; top.beginPath(); top.moveTo(x, y); top.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); top.stroke(); }
    } else top.drawImage(crowns[Math.floor(rnd() * crowns.length)], x - r, y - r, r * 2, r * 2);
  };
  const clear = (x: number, y: number) => {
    const c = Math.floor(x / CELL), r = Math.floor(y / CELL), k = field.ground[r * field.cols + c];
    return k === "forest" || k === "open" || k === "hill";
  };
  for (let y = 3; y < H; y += 6.5) for (let x = 3; x < W; x += 6.5) {
    const px = x + (rnd() - 0.5) * 4, py = y + (rnd() - 0.5) * 4;
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    if (field.ground[Math.floor(py / CELL) * field.cols + Math.floor(px / CELL)] === "forest") tree(px, py, 3.4 + rnd() * 2);
  }
  for (let i = 0, put = 0; i < 900 && put < look.lone; i++) {
    const x = 5 + rnd() * (W - 10), y = 5 + rnd() * (H - 10);
    if (!clear(x, y) || !clear(x + 4, y) || !clear(x - 4, y) || !clear(x, y + 4) || !clear(x, y - 4)) continue;
    tree(x, y, 2.2 + rnd() * 1.8);
    put++;
  }
  return { ground, canopy, scale };
}

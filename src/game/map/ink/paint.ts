import type { Vec2 } from "../../../core/data/types";
import type { Box, Line, Scene, Shape, Sprite, Stamp } from "./scene";
import { overlap } from "./scene";

/** Draws one square of the engraved map. Works on any 2D canvas, in the worker or on a page. */
export type Ctx = OffscreenCanvasRenderingContext2D;
export interface SpriteSheets {
  /** name → [sheet, x, y, w, h, anchorY] */
  index: Record<string, [number, number, number, number, number, number]>;
  /** The sheets, each at full size and halved again and again: small drawings are taken from small sheets. Missing ones are not loaded (yet). */
  mips: (CanvasImageSource | null)[][];
  paper: CanvasImageSource;
}

/** Drawn by the processor: the graphics card stays free for the game, and thousands of small stamps are not slower. */
export const SOFT = { willReadFrequently: true };
const canvas = (w: number, h: number) => new OffscreenCanvas(w, h);
export const spriteSizes = (index: SpriteSheets["index"]): Record<string, Sprite> =>
  Object.fromEntries(Object.entries(index).map(([name, [, , , w, h, anchor]]) => [name, { w, h, anchor }]));

const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A line through the points with its corners rounded. */
function curve(points: Vec2[], closed = false) {
  const path = new Path2D();
  const n = points.length;
  if (closed) {
    const mid = (i: number): Vec2 => [(points[i % n][0] + points[(i + 1) % n][0]) / 2, (points[i % n][1] + points[(i + 1) % n][1]) / 2];
    path.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) path.quadraticCurveTo(...points[i % n], ...mid(i));
    path.closePath();
  } else {
    path.moveTo(...points[0]);
    for (let i = 1; i < n - 1; i++) path.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
    path.lineTo(...points[n - 1]);
  }
  return path;
}
function polygon(rings: Vec2[][]) {
  const path = new Path2D();
  for (const ring of rings) {
    path.moveTo(...ring[0]);
    for (const p of ring.slice(1)) path.lineTo(...p);
    path.closePath();
  }
  return path;
}

const tones = new Map<string, [number, number, number, number]>();
/** A ground colour drawn a little towards old paper, which ties all the lands together. */
function rgb(colour: string) {
  let tone = tones.get(colour);
  if (!tone) {
    const n = parseInt(colour.slice(1), 16), paper = [212, 188, 136];
    const k = (n >> 16) + (n >> 8 & 255) + (n & 255) > 640 ? .06 : .24;
    const c = [n >> 16, n >> 8 & 255, n & 255].map((v, i) => Math.round(v * (1 - k) + paper[i] * k));
    tones.set(colour, tone = [c[0], c[1], c[2], 255]);
  }
  return tone;
}
const mellow = (colour: string) => `rgb(${rgb(colour).slice(0, 3).join(",")})`;

const ROAD_STYLE: Record<string, { casing: number; fill: number; dash?: number[]; alpha: number }> = {
  highway: { casing: 6.7, fill: 5.2, alpha: .85 },
  road: { casing: 4.8, fill: 3.4, alpha: .85 },
  bridge: { casing: 4.8, fill: 3.4, alpha: .85 },
  pass: { casing: 3.6, fill: 2.1, dash: [2.6, 1.6], alpha: .72 },
  track: { casing: 3.3, fill: 1.9, dash: [2.4, 1.6], alpha: .62 },
};
const FIELD_TONES = [["#d7bd74", "#9c7a3c"], ["#c5b36c", "#86763c"], ["#b9b070", "#77753d"], ["#ccaa66", "#8f6a35"]];
/** World units per pixel of the ground picture that every square is coloured from. */
const GROUND = 12;

export class InkPainter {
  private ground: OffscreenCanvas;
  private land: { path: Path2D; box: Box; own: boolean }[];
  private paths = new Map<Line | Shape, Path2D>();
  private coast = new Map<string, Path2D>();

  constructor(private scene: Scene, private sheets: SpriteSheets) {
    this.land = scene.regions.map((r) => ({ path: polygon(r.rings), box: r.box, own: r.own }));
    for (const l of scene.rivers) this.paths.set(l, curve(l.points));
    for (const l of scene.roads) this.paths.set(l, polyline(l.points));
    for (const s of scene.lakes) {
      const path = new Path2D();
      for (const ring of s.rings) path.addPath(curve(ring, true));
      this.paths.set(s, path);
    }
    for (const s of scene.seas) this.paths.set(s, polygon(s.rings));
    // Coast lines by 512-unit squares.
    for (const [a, b] of scene.coast) {
      const key = `${Math.floor(a[0] / 512)},${Math.floor(a[1] / 512)}`;
      let path = this.coast.get(key);
      if (!path) this.coast.set(key, path = new Path2D());
      path.moveTo(...a);
      path.lineTo(...b);
    }
    this.ground = this.paintGround();
  }

  private paintGround() {
    const { origin: [ox, oy], size, regions } = this.scene;
    const w = Math.ceil(size[0] / GROUND), h = Math.ceil(size[1] / GROUND);
    const flat = canvas(w, h), g = flat.getContext("2d", SOFT)!;
    g.setTransform(1 / GROUND, 0, 0, 1 / GROUND, -ox / GROUND, -oy / GROUND);
    g.lineJoin = "round";
    // Wide edges first, so colour runs past the coast; then the lands themselves.
    regions.forEach((r, i) => { g.strokeStyle = mellow(r.climate.ground); g.lineWidth = 90; g.stroke(this.land[i].path); });
    const picture = g.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const climate = this.scene.climateAt(ox + (x + .5) * GROUND, oy + (y + .5) * GROUND);
      if (climate) picture.data.set(rgb(climate.ground), (y * w + x) * 4);
    }
    g.putImageData(picture, 0, 0);
    const random = rand(7);
    for (const r of regions) {
      const [x0, y0, x1, y1] = r.box, n = Math.min(400, (x1 - x0) * (y1 - y0) / 1500);
      for (let i = 0; i < n; i++) {
        const x = x0 + random() * (x1 - x0), y = y0 + random() * (y1 - y0);
        const home = this.scene.climateAt(x, y), rx = 14 + random() * 38, ry = rx * (.4 + random() * .4), a = random() * 3, tone = random();
        if (!home) continue;
        const { pigments } = home;
        g.globalAlpha = .34;
        g.fillStyle = mellow(pigments[Math.floor(tone * pigments.length)]);
        g.beginPath();
        g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
        g.fill();
      }
    }
    const soft = canvas(w, h), s = soft.getContext("2d", SOFT)!;
    s.drawImage(flat, 0, 0);
    s.filter = "blur(1.8px)";
    s.drawImage(flat, 0, 0);
    return soft;
  }

  private stamp(g: Ctx, s: Stamp, ppu: number) {
    const entry = this.sheets.index[s.name];
    if (!entry) return;
    const [sheet, sx, sy, sw, sh, anchor] = entry;
    const h = s.w * sh / sw, mips = this.sheets.mips[sheet];
    let level = Math.max(0, Math.min(mips.length - 1, Math.floor(Math.log2(sw / (s.w * ppu)) + .3)));
    while (level < mips.length - 1 && !mips[level]) level++;
    const image = mips[level], k = 1 / 2 ** level;
    if (!image) return;
    g.globalAlpha = s.alpha;
    if (s.flip) {
      g.save();
      g.translate(s.x, 0);
      g.scale(-1, 1);
      g.drawImage(image, sx * k, sy * k, sw * k, sh * k, -s.w / 2, s.y - h * anchor, s.w, h);
      g.restore();
    } else g.drawImage(image, sx * k, sy * k, sw * k, sh * k, s.x - s.w / 2, s.y - h * anchor, s.w, h);
    g.globalAlpha = 1;
  }

  /** One square of `px` pixels a side, `units` world units wide; null when it is all sea. */
  paint(x0: number, y0: number, units: number, px: number): OffscreenCanvas | null {
    const { scene } = this;
    const ppu = px / units;
    const box: Box = [x0, y0, x0 + units, y0 + units];
    const near = (b: Box, m = 0) => overlap(box, [b[0] - m, b[1] - m, b[2] + m, b[3] + m]);
    const land = this.land.filter((l) => near(l.box, 30));
    if (!land.length) return null;
    const out = canvas(px, px), g = out.getContext("2d", SOFT)!;
    const world = (c: Ctx) => c.setTransform(ppu, 0, 0, ppu, -x0 * ppu, -y0 * ppu);
    world(g);
    g.lineJoin = g.lineCap = "round";
    g.imageSmoothingQuality = "high";

    const [ox, oy] = scene.origin;
    g.drawImage(this.ground, ox, oy, this.ground.width * GROUND, this.ground.height * GROUND);
    const fine = ppu >= 1;
    if (ppu >= .5) {
      // Paper grain, fixed to the world so squares join.
      g.globalCompositeOperation = "multiply";
      g.globalAlpha = .42;
      const pattern = g.createPattern(this.sheets.paper as ImageBitmap, "repeat")!;
      pattern.setTransform(new DOMMatrix().scale(.32));
      g.fillStyle = pattern;
      g.fillRect(...box.slice(0, 2) as [number, number], units, units);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
    if (ppu >= 2) this.stipple(g, box, ppu);
    const { floor, peaks, stands } = scene.stampsIn(box);
    if (fine) for (const s of floor) this.stamp(g, s, ppu);

    for (const p of scene.parcels) if (near([p.x, p.y, p.x, p.y], 40)) this.parcel(g, p, ppu);
    for (const s of peaks) this.stamp(g, s, ppu);
    for (const r of scene.ridges) if (near(r.box, 40)) this.ridge(g, r, ppu);
    this.water(g, near);
    for (const r of scene.roads) if (near(r.box)) this.road(g, r, fine);
    for (const b of scene.bridges) if (near([b.x, b.y, b.x, b.y], 40)) this.bridge(g, b);
    // The older atlases show through here; whatever stands on this side of their border reaches over it.
    const open = this.land.filter((l) => l.own && near(l.box, 30));
    if (open.length) {
      // A wider picture than the square, so the soft edge does not start over at the square's own edge.
      const soft = Math.max(.6, 5 * ppu), pad = Math.ceil(soft * 3);
      const hole = canvas(px + pad * 2, px + pad * 2), h = hole.getContext("2d", SOFT)!;
      h.setTransform(ppu, 0, 0, ppu, pad - x0 * ppu, pad - y0 * ppu);
      for (const { path } of open) { h.fill(path); h.lineWidth = 1.5; h.stroke(path); }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = "destination-out";
      g.filter = `blur(${soft}px)`;
      g.drawImage(hole, -pad, -pad);
      g.filter = "none";
      g.globalCompositeOperation = "source-over";
      world(g);
    }
    // Trees, rocks and towns hide one another by how far south they stand.
    const places = scene.places.filter((p) => near([p.x, p.y, p.x, p.y], 200));
    for (const p of places) if (p.kind !== "crossroads") this.glow(g, p);
    for (const s of [...stands, ...places].sort((a, b) => a.y - b.y)) {
      if (s.name === "signpost") this.signpost(g, s);
      else this.stamp(g, s, ppu);
    }
    this.cutToLand(out, g, land, near, world, ppu);
    // Towers and names may reach over the water.
    for (const p of places) if (p.name !== "signpost" && this.byWater(p)) this.stamp(g, p, ppu);
    if (fine) for (const l of scene.letters) if (near([l.x, l.y, l.x, l.y], 160)) this.letter(g, l);
    return out;
  }

  private byWater({ x, y, w, name }: Stamp) {
    const entry = this.sheets.index[name], h = entry ? w * entry[4] / entry[3] : w;
    return [-.5, 0, .5].some((i) => [0, .5, 1].some((k) => this.scene.regionAt(x + w * i, y - h * k) < 0));
  }

  private stipple(g: Ctx, [x0, y0, x1, y1]: Box, ppu: number) {
    const path = new Path2D(), step = 9;
    for (let gy = Math.floor(y0 / step); gy <= y1 / step; gy++) for (let gx = Math.floor(x0 / step); gx <= x1 / step; gx++) {
      const random = rand(gx * 73856093 ^ gy * 19349663);
      if (random() < .35) continue;
      const x = (gx + random()) * step, y = (gy + random()) * step, l = .5 + random() * 1.3;
      path.moveTo(x, y);
      path.lineTo(x + l, y - l * (.1 + random() * .5));
    }
    g.strokeStyle = "#5a4326";
    g.lineWidth = Math.max(.22, .8 / ppu);
    g.globalAlpha = .3;
    g.stroke(path);
    g.globalAlpha = 1;
  }

  private parcel(g: Ctx, { x, y, w, h, angle, tone }: Scene["parcels"][number], ppu: number) {
    const [fill, ink] = FIELD_TONES[tone];
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(-w / 2 + 2, -h / 2);
    g.lineTo(w / 2, -h / 2 + 1);
    g.lineTo(w / 2 - 2, h / 2);
    g.lineTo(-w / 2, h / 2 - 1);
    g.closePath();
    g.globalAlpha = .86;
    g.fillStyle = fill;
    g.fill();
    g.globalAlpha = .8;
    g.strokeStyle = ink;
    g.lineWidth = .7;
    g.stroke();
    if (ppu >= 1) {
      g.clip();
      g.globalAlpha = .55;
      g.lineWidth = .45;
      g.beginPath();
      for (let r = -h / 2 + 2; r < h / 2; r += 2.3) {
        g.moveTo(-w / 2, r);
        g.quadraticCurveTo(0, r + .8, w / 2, r + .3);
      }
      g.stroke();
    }
    g.restore();
  }

  private ridge(g: Ctx, { points }: Line, ppu: number) {
    let left = 12, i = 0;
    for (let k = 1; k < points.length; k++) {
      const [ax, ay] = points[k - 1], [bx, by] = points[k], length = Math.hypot(bx - ax, by - ay);
      for (; left < length; left += 20, i++) {
        const t = left / length;
        this.stamp(g, { name: `cliff_detail_${1 + (i * 5 + points.length) % 6}`, x: ax + (bx - ax) * t, y: ay + (by - ay) * t + 4, w: 32, flip: i % 2 > 0, alpha: .9 }, ppu);
      }
      left -= length;
    }
  }

  private water(g: Ctx, near: (b: Box, m?: number) => boolean) {
    const rivers = this.scene.rivers.filter((r) => near(r.box, 6)), lakes = this.scene.lakes.filter((s) => near(s.box, 12));
    const tone = (kind: string) => (kind === "lava" ? ["#5a2f20", "#d9642a", "#f3a947"] : ["#5f8482", "#8fb4ad", "#b4cfc2"]);
    for (const pass of [0, 1]) {
      for (const r of rivers) {
        g.strokeStyle = tone(r.kind)[pass];
        g.lineWidth = r.width * .82 + (pass ? 0 : 1.5);
        g.stroke(this.paths.get(r)!);
      }
      for (const s of lakes) {
        const path = this.paths.get(s)!;
        g.fillStyle = g.strokeStyle = tone(s.kind)[pass];
        g.lineWidth = 1.5;
        if (!pass) g.stroke(path);
        g.fill(path, "evenodd");
      }
    }
    for (const r of rivers) {
      g.strokeStyle = tone(r.kind)[2];
      g.lineWidth = Math.max(.5, r.width * .16);
      g.globalAlpha = .6;
      g.setLineDash([9, 6, 3, 8]);
      g.stroke(this.paths.get(r)!);
    }
    g.setLineDash([]);
    // Engraved lines following the shore.
    for (const s of lakes) {
      const path = this.paths.get(s)!;
      g.save();
      g.clip(path, "evenodd");
      for (const [w, a] of [[13, .2], [8.4, .3], [4.4, .42]]) {
        g.globalAlpha = a;
        g.strokeStyle = tone(s.kind)[0];
        g.lineWidth = w;
        g.stroke(path);
        g.globalAlpha = 1;
        g.strokeStyle = tone(s.kind)[1];
        g.lineWidth = w - .8;
        g.stroke(path);
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  private road(g: Ctx, r: Line, fine: boolean) {
    const style = ROAD_STYLE[r.kind] ?? ROAD_STYLE.road, path = this.paths.get(r)!;
    g.globalAlpha = style.alpha;
    g.strokeStyle = "#74502b";
    g.lineWidth = style.casing;
    g.stroke(path);
    g.globalAlpha = 1;
    g.strokeStyle = "#caab6d";
    g.lineWidth = style.fill;
    if (style.dash && fine) { g.lineCap = "butt"; g.setLineDash(style.dash); }
    g.stroke(path);
    g.setLineDash([]);
    g.lineCap = "round";
  }

  private bridge(g: Ctx, { x, y, angle, length }: Scene["bridges"][number]) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = "#b58f5c";
    g.strokeStyle = "#4f3820";
    g.lineWidth = .8;
    g.beginPath();
    g.rect(-length / 2, -3.6, length, 7.2);
    g.fill();
    g.stroke();
    g.lineWidth = .35;
    g.beginPath();
    for (let i = -length / 2 + 1.6; i < length / 2; i += 1.6) { g.moveTo(i, -3.2); g.lineTo(i, 3.2); }
    g.stroke();
    g.restore();
  }

  /** Bare light ground under a town, so its engraving stays readable. */
  private glow(g: Ctx, p: Stamp) {
    const entry = this.sheets.index[p.name];
    const h = entry ? p.w * entry[4] / entry[3] : p.w;
    g.save();
    g.translate(p.x, p.y - h * .4);
    g.scale(1, h / p.w);
    const fade = g.createRadialGradient(0, 0, p.w * .2, 0, 0, p.w * .6);
    fade.addColorStop(0, "rgba(226,206,152,.62)");
    fade.addColorStop(1, "rgba(226,206,152,0)");
    g.fillStyle = fade;
    g.fillRect(-p.w, -p.w, p.w * 2, p.w * 2);
    g.restore();
  }

  private signpost(g: Ctx, { x, y }: Stamp) {
    g.save();
    g.translate(x, y - 2);
    g.strokeStyle = "#4a3522";
    g.fillStyle = "#d8bd84";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(5, 0);
    g.lineTo(5, -11);
    g.stroke();
    g.lineWidth = .5;
    for (const [dy, dir] of [[-10.5, 1], [-7.2, -1]]) {
      g.beginPath();
      g.moveTo(5 - dir * 1.5, dy);
      g.lineTo(5 + dir * 5, dy);
      g.lineTo(5 + dir * 6.4, dy + 1.2);
      g.lineTo(5 + dir * 5, dy + 2.4);
      g.lineTo(5 - dir * 1.5, dy + 2.4);
      g.closePath();
      g.fill();
      g.stroke();
    }
    g.restore();
  }

  private letter(g: Ctx, { text, x, y, size, style }: Scene["letters"][number]) {
    const italic = style === "water" || style === "land";
    g.font = `${italic ? "italic " : style === "primary" ? "bold " : ""}${size}px Georgia, "Noto Serif", "DejaVu Serif", serif`;
    g.textAlign = "center";
    g.strokeStyle = style === "water" ? "#cfd8be" : "#dbc588";
    g.fillStyle = style === "water" ? "#2f5961" : style === "land" ? "#5d4526" : "#3e2e1a";
    g.lineWidth = size * (style === "primary" ? .24 : .22);
    g.globalAlpha = style === "land" ? .85 : 1;
    g.strokeText(text, x, y);
    g.fillText(text, x, y);
    g.globalAlpha = 1;
  }

  /** Cuts the square to the shape of the land and engraves the coast. */
  private cutToLand(out: OffscreenCanvas, g: Ctx, land: { path: Path2D }[], near: (b: Box, m?: number) => boolean, world: (c: Ctx) => void, ppu: number) {
    const mask = canvas(out.width, out.height), m = mask.getContext("2d", SOFT)!;
    world(m);
    m.lineJoin = "round";
    m.lineWidth = Math.max(2.6, 1.2 / ppu);
    for (const { path } of land) { m.fill(path); m.stroke(path); }
    const seas = this.scene.seas.filter((s) => near(s.box, 30));
    m.globalCompositeOperation = "destination-out";
    for (const s of seas) m.fill(this.paths.get(s)!, "evenodd");
    const coast = [...this.coast].filter(([key]) => {
      const [cx, cy] = key.split(",").map(Number);
      return near([cx * 512, cy * 512, cx * 512 + 512, cy * 512 + 512], 120);
    }).map(([, path]) => path);
    const engrave = (width: number, colour: string, alpha: number) => {
      g.lineWidth = width;
      g.strokeStyle = colour;
      g.globalAlpha = alpha;
      for (const path of coast) g.stroke(path);
      g.globalAlpha = 1;
    };
    // Sand along the water, then the ink line.
    engrave(13, "#dfc890", .34);
    engrave(7, "#e2cd98", .42);
    engrave(Math.max(1.9, 1.2 / ppu), "#5b4127", .9);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(mask, 0, 0);
    // Shallows: pale rings round the land, over the sea of the map.
    world(g);
    g.globalCompositeOperation = "destination-over";
    if (ppu >= .5) {
      engrave(12.6, "#d5e0c8", .3);
      engrave(11.4, "#7fa7a3", .12);
      engrave(22.8, "#d5e0c8", .2);
    }
    engrave(34, "#8db3ab", .22);
    g.globalCompositeOperation = "source-over";
  }
}

function polyline(points: Vec2[]) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (const p of points.slice(1)) path.lineTo(...p);
  return path;
}

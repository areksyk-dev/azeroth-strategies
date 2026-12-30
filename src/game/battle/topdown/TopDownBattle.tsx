import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { Field } from "../../../core/battle/field";
import { STATE_CODE, zoneRect, type BattleResult, type Edge, type Placement } from "../../../core/battle/sim";
import type { CompanyDef } from "../../../core/data/types";
import { canvasAtmosphere, GRADE, type Mood } from "../../atmosphere";
import { Crowd, sizeOf, type Effect, type Kind } from "./crowd";
import { fieldArt, type FieldArt } from "./paintField";
import { PAINTED_SCALE, painted, sheetOf } from "./painted";
import { TEAMS, soft, sprites, type Team } from "./sprites";

/** One company on the field, as the view needs it. */
export interface ViewRegiment { side: 0 | 1; company: CompanyDef; men: number; /** Drawn as outlaws (hooded cut-throats) rather than a realm's troops. */ outlaw?: boolean }
export interface Playback { t: number; playing: boolean; speed: number }
export interface Ring { at: Placement; range: number; color: string; opacity: number }
export interface PointerAt { clientX: number; clientY: number }

interface Props {
  field: Field;
  /** The zone's colours, shadows, mist and dust (atmosphere.ts). */
  mood?: Mood | null;
  regs: ViewRegiment[];
  placements: Placement[];
  result: BattleResult | null;
  play: MutableRefObject<Playback>;
  own: 0 | 1;
  edges: [Edge, Edge];
  rings: (Ring | null)[];
  onPoint: (p: Placement, e: PointerAt) => void;
  onGrab: (i: number) => void;
  onHover: (i: number | null) => void;
}

interface Particle { img: HTMLCanvasElement | null; color?: string; x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; grow: number; a: number; add: boolean }

const TAU = Math.PI * 2;
const ICON: Record<Kind, string> = {
  inf: "M-5-6H5V1Q4 6 0 8Q-4 6-5 1Z", cav: "M-5 7Q-6-2 0-7L1-4L7 0L5 3L1 2L3 7Z", arc: "M-4-7Q7 0-4 7M-7 0H7",
  mag: "M0-8L2-2L8 0L2 2L0 8L-2 2L-8 0L-2-2Z", priest: "M-2-8H2V-3H6V1H2V8H-2V1H-6V-3H-2Z", siege: "M-7 5L7-6M-7 6H7M-3 6A3 3 0 1 0-3 .1",
  boss: "M-8-7L-3-2H3L8-7L6 3L0 8L-6 3Z",
};

/**
 * The battlefield from straight above, in a window the player can zoom and drag: the painted or
 * drawn land, every soldier of every company, a glow in each army's colour under them, tree crowns
 * above them, arrows, spells and dust.
 */
export function TopDownBattle(props: Props) {
  const { field, regs } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [art, setArt] = useState<FieldArt | null>(null);
  const live = useRef(props);
  live.current = props;
  const crowd = useMemo(() => new Crowd(field, regs), [field, regs]);
  const cam = useRef({ x: field.site.size[0] / 2, y: field.site.size[1] / 2, z: 1, touched: false });
  const view = useRef({ zoom: (_: number) => {}, fit: () => {} });

  useEffect(() => {
    let on = true;
    setArt(null);
    fieldArt(field).then((a) => on && setArt(a));
    return () => { on = false; };
  }, [field]);

  useEffect(() => {
    const cv = canvas.current!;
    const g = cv.getContext("2d")!;
    const mood = live.current.mood;
    cv.style.filter = mood ? GRADE[mood] : "";
    const air = mood ? canvasAtmosphere(mood) : null;
    const [W, H] = field.site.size;
    // Blood, corpses and spent arrows stay on the ground.
    const DS = 4, decal = Object.assign(document.createElement("canvas"), { width: W * DS, height: H * DS }), dg = decal.getContext("2d")!;
    const GS = W / 224, glow = Object.assign(document.createElement("canvas"), { width: 224, height: Math.ceil(H / GS) }), gg = glow.getContext("2d")!;
    const gi = gg.createImageData(glow.width, glow.height), den = [new Float32Array(glow.width * glow.height), new Float32Array(glow.width * glow.height)];
    const KR = 4, kern: [number, number, number][] = [];
    for (let y = -KR; y <= KR; y++) for (let x = -KR; x <= KR; x++) { const q = 1 - (x * x + y * y) / (KR * KR + 1); if (q > 0) kern.push([x, y, q * q]); }
    const PUFF = {
      dust: soft([[0, "rgba(196,168,118,.55)"], [0.5, "rgba(180,150,100,.25)"], [1, "rgba(180,150,100,0)"]]),
      smoke: soft([[0, "rgba(50,45,42,.6)"], [0.5, "rgba(60,55,50,.3)"], [1, "rgba(60,55,50,0)"]]),
      fire: soft([[0, "#fffbe0"], [0.25, "#ffd060"], [0.55, "rgba(255,96,20,.6)"], [1, "rgba(255,40,0,0)"]]),
      ice: soft([[0, "#ffffff"], [0.25, "#a8f0ff"], [0.55, "rgba(50,140,255,.6)"], [1, "rgba(30,80,255,0)"]]),
      flash: soft([[0, "rgba(255,255,240,1)"], [0.3, "rgba(255,235,170,.6)"], [1, "rgba(255,220,120,0)"]]),
      scorch: soft([[0, "rgba(18,12,8,.8)"], [0.5, "rgba(25,18,10,.5)"], [1, "rgba(25,18,10,0)"]]),
    };
    let parts: Particle[] = [];
    let seenResult: BattleResult | null = null, lastTick = 0, last = performance.now(), raf = 0, shake = 0;
    let vw = 1, vh = 1, dpr = 1, hover: number | null = null;
    const teamOf = (i: number): Team => {
      const r = live.current.regs[i];
      return r.side === live.current.own ? TEAMS.own : r.outlaw ? TEAMS.outlaw : TEAMS.foe;
    };
    /** A machine's crew walk beside it in militia clothes. */
    const paintedFor = (i: number, kind: Kind) => {
      const co = crowd.companies[i];
      return painted(co.kind === "siege" && kind === "inf" ? "militia" : sheetOf(live.current.regs[i].company), teamOf(i));
    };
    const fit = () => Math.min(vw / W, vh / H);
    const bound = () => {
      const c = cam.current;
      c.z = Math.min(7, Math.max(1, c.z));
      const s = fit() * c.z, hw = vw / 2 / s, hh = vh / 2 / s;
      c.x = hw * 2 >= W ? W / 2 : Math.min(W - hw, Math.max(hw, c.x));
      c.y = hh * 2 >= H ? H / 2 : Math.min(H - hh, Math.max(hh, c.y));
    };
    const size = new ResizeObserver(() => {
      vw = cv.clientWidth || 1; vh = cv.clientHeight || 1; dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = vw * dpr; cv.height = vh * dpr; bound();
    });
    size.observe(cv);

    const at = (e: { clientX: number; clientY: number }) => {
      const b = cv.getBoundingClientRect(), s = fit() * cam.current.z, px = e.clientX - b.left, py = e.clientY - b.top;
      return { px, py, x: (px - vw / 2) / s + cam.current.x, y: (py - vh / 2) / s + cam.current.y };
    };
    const zoom = (k: number, p?: { x: number; y: number }) => {
      const c = cam.current, s = fit() * c.z, q = p ?? c;
      c.touched = true;
      c.z = Math.min(7, Math.max(1, c.z * k));
      const n = fit() * c.z;
      c.x = q.x - ((q.x - c.x) * s) / n; c.y = q.y - ((q.y - c.y) * s) / n;
      bound();
    };
    view.current = { zoom: (k) => zoom(k), fit: () => { cam.current.touched = false; cam.current.z = 1; } };
    const badge = (i: number): [number, number] => {
      const c = crowd.companies[i], s = fit() * cam.current.z;
      return [(c.cx - cam.current.x) * s + vw / 2, (c.cy - cam.current.y) * s + vh / 2 - 26];
    };
    const hit = (e: PointerEvent): number | null => {
      const p = at(e);
      let best: number | null = null, bd = 22;
      crowd.companies.forEach((c, i) => {
        if (!c.alive) return;
        const [x, y] = badge(i), d = Math.hypot(x - p.px, y - p.py);
        if (d < bd) { bd = d; best = i; }
      });
      if (best != null) return best;
      bd = 3;
      crowd.companies.forEach((c, i) => c.men.forEach((m) => {
        if (!m.alive || m.left) return;
        const d = Math.hypot(m.x - p.x, m.y - p.y);
        if (d < bd) { bd = d; best = i; }
      }));
      return best;
    };

    // Pointer: drag your company while deploying, drag the land to look around, wheel or pinch to zoom.
    const points = new Map<number, [number, number]>();
    let grabbed = false, pinch = 0;
    const down = (e: PointerEvent) => {
      points.set(e.pointerId, [e.clientX, e.clientY]);
      pinch = 0;
      const i = hit(e), p = live.current;
      if (points.size === 1 && e.button === 0 && !p.result && i != null && p.regs[i].side === p.own) { grabbed = true; p.onGrab(i); }
    };
    const move = (e: PointerEvent) => {
      const o = points.get(e.pointerId), p = at(e);
      if (grabbed || !o) live.current.onPoint({ x: p.x, y: p.y }, e);
      if (!o) {
        const i = e.target === cv ? hit(e) : null;
        if (i !== hover) { hover = i; live.current.onHover(i); }
        cv.style.cursor = i != null && !live.current.result && live.current.regs[i].side === live.current.own ? "grab" : "default";
        return;
      }
      points.set(e.pointerId, [e.clientX, e.clientY]);
      if (points.size === 2) {
        const [a, b] = [...points.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(d / pinch, at({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }));
        pinch = d;
      } else if (!grabbed) {
        const s = fit() * cam.current.z;
        cam.current.x -= (e.clientX - o[0]) / s; cam.current.y -= (e.clientY - o[1]) / s;
        cam.current.touched = true;
        bound();
      }
    };
    const up = (e: PointerEvent) => { points.delete(e.pointerId); grabbed = false; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), at(e)); };
    cv.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", wheel, { passive: false });

    const puff = (img: HTMLCanvasElement, x: number, y: number, r: number, life: number, add = false, a = 1, vx = 0, vy = 0, grow = 1.2) => {
      if (parts.length < 900) parts.push({ img, x, y, r, life, max: life, vx, vy, grow, a, add });
    };
    const sparks = (x: number, y: number, n: number, color: string, v: number) => {
      for (let i = 0; i < n && parts.length < 900; i++) {
        const d = Math.random() * TAU, s = v * (0.4 + Math.random() * 0.6);
        parts.push({ img: null, color, x, y, r: 0.3, life: 0.12 + Math.random() * 0.22, max: 0.34, vx: Math.cos(d) * s, vy: Math.sin(d) * s, grow: 0, a: 1, add: true });
      }
    };
    const apply = (e: Effect) => {
      if (e.kind === "corpse") {
        const c = crowd.companies[e.g], kind: Kind = c.kind === "siege" ? "inf" : c.kind, z = sizeOf(live.current.regs[e.g].company, kind).art;
        dg.save(); dg.translate(e.x * DS, e.y * DS);
        dg.fillStyle = "rgba(70,14,6,.34)"; dg.beginPath(); dg.ellipse(0, 0, z * DS * 0.22, z * DS * 0.16, Math.random() * 3, 0, TAU); dg.fill();
        dg.rotate(e.dir + Math.PI + (Math.random() - 0.5)); dg.globalAlpha = 0.66;
        const art = paintedFor(e.g, kind);
        const d = z * DS * (art ? PAINTED_SCALE : 1);
        dg.drawImage((art ? art[Math.floor(Math.random() * art.length)] : sprites(kind, teamOf(e.g)))[4][1], -d / 2, -d / 2, d, d);
        dg.restore();
      } else if (e.kind === "spark") sparks(e.x, e.y, 3, "#fff0b8", 16);
      else if (e.kind === "dust") puff(PUFF.dust, e.x, e.y, 2 + Math.random() * 3, 0.8 + Math.random() * 0.8, false, 0.8);
      else if (e.kind === "flash") puff(PUFF.flash, e.x, e.y, 2.6, 0.14, true);
      else if (e.kind === "stuck") {
        const q = e.dir ?? 0;
        dg.lineWidth = 1.1; dg.strokeStyle = "rgba(50,34,18,.75)";
        dg.beginPath(); dg.moveTo(e.x * DS, e.y * DS); dg.lineTo((e.x - Math.cos(q) * 1.6) * DS, (e.y - Math.sin(q) * 1.6) * DS); dg.stroke();
      } else {
        const fire = e.side !== live.current.own, img = fire ? PUFF.fire : PUFF.ice;
        puff(PUFF.flash, e.x, e.y, 4.5, 0.18, true, 0.6);
        puff(img, e.x, e.y, 3, 0.45, true, 0.75, 0, 0, 1.1);
        for (let i = 0; i < 4; i++) puff(PUFF.smoke, e.x + Math.random() * 3 - 1.5, e.y + Math.random() * 3 - 1.5, 2 + Math.random() * 2, 1 + Math.random(), false, 0.7, 1, -1.5, 1);
        sparks(e.x, e.y, 10, fire ? "#ffc65a" : "#c9f6ff", 26);
        dg.globalAlpha = 0.6; dg.drawImage(PUFF.scorch, (e.x - 3.5) * DS, (e.y - 3.5) * DS, 7 * DS, 7 * DS); dg.globalAlpha = 1;
        shake = Math.min(2.5, shake + 1);
      }
    };

    const sm = (a: number, b: number, v: number) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
    const buildGlow = () => {
      const own = live.current.own, GW = glow.width, GH = glow.height;
      den[0].fill(0); den[1].fill(0);
      for (const c of crowd.companies) {
        const d = den[c.side === own ? 0 : 1], w = (c.state === STATE_CODE.routing ? 0.4 : 1) * (c.kind === "cav" ? 0.9 : c.kind === "boss" ? 3 : 0.62);
        for (const m of c.men) if (m.alive && !m.left) {
          const X = Math.floor(m.x / GS), Y = Math.floor(m.y / GS);
          for (const [i, j, q] of kern) { const x = X + i, y = Y + j; if (x >= 0 && y >= 0 && x < GW && y < GH) d[y * GW + x] += q * w; }
        }
      }
      const D = gi.data, B = TEAMS.own.rgb, R = TEAMS.foe.rgb, gold = [255, 236, 180];
      for (let i = 0, p = 0; i < GW * GH; i++, p += 4) {
        const b = den[0][i], r = den[1][i], s = b + r;
        if (s < 0.12) { D[p + 3] = 0; continue; }
        const f = sm(0.32, 0.68, r / s), top = Math.max(b, r), rim = sm(0.2, 0.42, top) * (1 - sm(0.5, 0.95, top)), front = sm(0.25, 0.8, Math.min(b, r));
        for (let k = 0; k < 3; k++) { const base = B[k] * (1 - f) + R[k] * f; D[p + k] = base + (gold[k] - base) * Math.min(1, front * 0.75 + rim * 0.18); }
        D[p + 3] = 255 * Math.min(0.9, sm(0.15, 0.5, top) * 0.27 + rim * 0.42 + front * 0.3);
      }
      gg.putImageData(gi, 0, 0);
    };

    // The camera follows the fighting until the player takes it over.
    const follow = (dt: number) => {
      const c = cam.current;
      if (c.touched) return;
      let x0 = 0, y0 = 0, x1 = W, y1 = H;
      if (live.current.result) {
        const living = crowd.companies.filter((o) => o.alive && o.state < STATE_CODE.routing);
        if (!living.length) return;
        x0 = Math.min(...living.map((o) => o.cx)) - 26; x1 = Math.max(...living.map((o) => o.cx)) + 26;
        y0 = Math.min(...living.map((o) => o.cy)) - 22; y1 = Math.max(...living.map((o) => o.cy)) + 22;
      }
      const z = Math.min(2.6, Math.max(1, Math.min(vw / (x1 - x0), vh / (y1 - y0)) / fit()));
      const k = Math.min(1, dt * 1.4);
      c.z += (z - c.z) * k; c.x += ((x0 + x1) / 2 - c.x) * k; c.y += ((y0 + y1) / 2 - c.y) * k;
      bound();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = live.current;
      const tick = p.play.current.t;
      if (p.result !== seenResult || (p.result && tick < lastTick - 1)) {
        dg.clearRect(0, 0, decal.width, decal.height);
        parts = [];
        if (p.result) crowd.begin(p.result, p.placements); else crowd.end();
        if (p.result !== seenResult) cam.current.touched = false;
        seenResult = p.result;
      }
      if (!p.result) crowd.place(p.placements);
      const moving = !!p.result && p.play.current.playing;
      // Faster playback is the same animation in more, smaller steps.
      const speed = moving ? p.play.current.speed : 0;
      for (let i = 0; i < speed; i++) crowd.update(dt, lastTick + ((tick - lastTick) * (i + 1)) / speed);
      // After the last tick the men settle where they are.
      if (p.result && !p.play.current.playing && tick >= p.result.ticks) crowd.update(dt, tick);
      lastTick = tick;
      for (const e of crowd.effects) apply(e);
      crowd.effects.length = 0;
      const still = p.result && !p.play.current.playing && tick < p.result.ticks;
      if (!still) {
        for (const q of parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 1 - dt * 1.8; q.vy *= 1 - dt * 1.8; }
        parts = parts.filter((q) => q.life > 0);
        shake *= Math.exp(-dt * 7);
      }
      follow(dt);

      const c = cam.current, s = fit() * c.z, D = dpr;
      const ox = vw / 2 - c.x * s + (Math.random() - 0.5) * shake * 2, oy = vh / 2 - c.y * s + (Math.random() - 0.5) * shake * 2;
      const world = () => g.setTransform(s * D, 0, 0, s * D, ox * D, oy * D);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1; g.fillStyle = "#1c2214"; g.fillRect(0, 0, cv.width, cv.height);
      world();
      g.imageSmoothingQuality = "high";
      if (art) g.drawImage(art.ground, 0, 0, W, H);
      g.drawImage(decal, 0, 0, W, H);
      if (!p.result) {
        p.edges.forEach((edge, side) => {
          const z = zoneRect(field, edge), mine = side === p.own;
          g.fillStyle = mine ? "rgba(80,150,255,.13)" : "rgba(255,70,45,.1)";
          g.fillRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0);
          g.setLineDash([3, 3]); g.lineWidth = 0.6; g.strokeStyle = mine ? "#9cc4ff" : "#ff9a7a";
          g.strokeRect(z.x0 + 0.3, z.y0 + 0.3, z.x1 - z.x0 - 0.6, z.y1 - z.y0 - 0.6);
          g.setLineDash([]);
        });
      }
      buildGlow();
      g.drawImage(glow, 0, 0, W, glow.height * GS);
      for (const r of p.rings) if (r) {
        g.globalAlpha = r.opacity; g.strokeStyle = r.color; g.lineWidth = 2 / s;
        g.beginPath(); g.arc(r.at.x, r.at.y, r.range, 0, TAU); g.stroke();
        g.globalAlpha = 1;
      }
      // Soldiers.
      crowd.companies.forEach((co, i) => {
        // Only a few of an engine crew are the engines themselves; the rest walk beside them.
        const engines = co.kind !== "siege" ? 0 : /trebuchet|catapult/.test(p.regs[i].company.id) ? 1 : 2;
        for (const [n, m] of co.men.entries()) {
          if (!m.alive || m.left) continue;
          const kind: Kind = co.kind === "siege" && n >= engines ? "inf" : co.kind;
          const men = paintedFor(i, kind);
          const pics = men ? men[n % men.length] : sprites(kind, teamOf(i)), art = sizeOf(p.regs[i].company, kind).art, lod = s * D * art > 30 ? 1 : 0;
          const moved = Math.hypot(m.vx, m.vy) > 0.8;
          const f = m.pose > 0 ? 3 : moved ? [0, 1, 2, 1][Math.floor(m.walk / (co.kind === "cav" ? 1.2 : 0.55)) % 4] : 1;
          const cos = Math.cos(m.dir), sin = Math.sin(m.dir), k = s * D;
          g.setTransform(cos * k, sin * k, -sin * k, cos * k, (m.x * s + ox) * D, (m.y * s + oy) * D);
          const d = art * (men ? PAINTED_SCALE : 1);
          g.drawImage(pics[f][lod], -d / 2, -d / 2, d, d);
        }
      });
      world();
      if (art?.canopy) g.drawImage(art.canopy, 0, 0, W, H);
      g.globalAlpha = 0.4; g.drawImage(glow, 0, 0, W, glow.height * GS); g.globalAlpha = 1;
      for (const q of parts) if (!q.add && q.img) {
        const u = q.life / q.max, z = q.r * (1 + (1 - u) * q.grow) * 2;
        g.globalAlpha = u * q.a; g.drawImage(q.img, q.x - z / 2, q.y - z / 2, z, z);
      }
      g.globalAlpha = 1; g.lineCap = "round";
      // Arrows with their shadows, spells and stones.
      for (const m of crowd.missiles) {
        if (m.t <= 0) continue;
        const u = m.t / m.dur, len = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
        const x = m.x0 + (m.x1 - m.x0) * u, y = m.y0 + (m.y1 - m.y0) * u, h = Math.sin(u * Math.PI) * len * (m.kind === "magic" ? 0.05 : 0.16);
        if (m.kind === "arrow") {
          const vx = m.x1 - m.x0, vy = m.y1 - m.y0 - Math.cos(u * Math.PI) * Math.PI * len * 0.16, l = Math.hypot(vx, vy) || 1;
          g.lineWidth = 0.28; g.strokeStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ((m.x1 - m.x0) / len) * 1.7, y - ((m.y1 - m.y0) / len) * 1.7); g.stroke();
          g.strokeStyle = "#f4e6c4"; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - (vx / l) * 1.9, y - h - (vy / l) * 1.9); g.stroke();
        } else if (m.kind === "bolt") {
          g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.arc(x, y, 0.8, 0, TAU); g.fill();
          g.fillStyle = "#6d675e"; g.beginPath(); g.arc(x, y - h, 1.1, 0, TAU); g.fill();
        } else {
          const img = m.side === p.own ? PUFF.ice : PUFF.fire;
          puff(img, x, y - h, 0.9, 0.3, true, 0.8, 0, 0, 0.2);
          g.globalCompositeOperation = "lighter"; g.drawImage(img, x - 2.4, y - h - 2.4, 4.8, 4.8); g.globalCompositeOperation = "source-over";
        }
      }
      g.globalCompositeOperation = "lighter";
      for (const q of parts) if (q.add) {
        const u = q.life / q.max;
        if (q.img) { const z = q.r * (1 + (1 - u) * q.grow) * 2; g.globalAlpha = u * q.a; g.drawImage(q.img, q.x - z / 2, q.y - z / 2, z, z); }
        else { g.globalAlpha = Math.min(1, u * 1.6); g.strokeStyle = q.color!; g.lineWidth = 0.22; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - q.vx * 0.05, q.y - q.vy * 0.05); g.stroke(); }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";

      if (air) { world(); air(g, now / 1000, W, H); }

      // Banners, in screen pixels.
      g.setTransform(D, 0, 0, D, 0, 0); g.textAlign = "center"; g.textBaseline = "middle";
      const order = crowd.companies.map((_, i) => i).sort((a, b) => crowd.companies[a].cy - crowd.companies[b].cy);
      for (const i of order) {
        const co = crowd.companies[i];
        if (!co.alive || co.men.every((m) => !m.alive || m.left)) continue;
        const [x, y] = badge(i), R = 11, t = teamOf(i), routing = co.state === STATE_CODE.routing;
        g.globalAlpha = routing ? 0.55 : 0.96;
        g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = "#17110d"; g.fill(); g.lineWidth = 2.4; g.strokeStyle = hover === i ? "#ffe9a8" : t.light; g.stroke();
        g.save(); g.translate(x, y - 1); g.scale(0.75, 0.75); g.fillStyle = g.strokeStyle = "#f3e6c6"; g.lineWidth = 1.8;
        const icon = new Path2D(ICON[co.kind]);
        if (co.kind === "arc" || co.kind === "siege") g.stroke(icon); else g.fill(icon);
        g.restore();
        const label = routing ? "ucieka" : String(co.kind === "boss" ? "boss" : co.alive), w = Math.max(24, label.length * 7 + 10);
        g.fillStyle = t.dark; g.fillRect(x - w / 2, y + R - 2, w, 13);
        g.fillStyle = "#fff"; g.font = "700 11px sans-serif"; g.fillText(label, x, y + R + 5);
        g.globalAlpha = 1;
      }
    };
    raf = requestAnimationFrame(frame);
    // Dev builds: let screenshot scripts look at the camera and the men.
    if (import.meta.env.DEV) (window as unknown as { __battle2d: unknown }).__battle2d = { cam: cam.current, crowd };

    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      cv.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      cv.removeEventListener("wheel", wheel);
    };
  }, [art, crowd, field, props.mood]);

  return (
    <div className="bv-stage">
      <canvas ref={canvas} aria-label="Pole bitwy widziane z góry" />
      <div className="bv-zoom">
        <button type="button" className="btn" aria-label="Przybliż" onClick={() => view.current.zoom(1.4)}>+</button>
        <button type="button" className="btn" aria-label="Oddal" onClick={() => view.current.zoom(1 / 1.4)}>−</button>
        <button type="button" className="btn" onClick={() => view.current.fit()}>Śledź walkę</button>
      </div>
      {!art && <div className="bv-loading">WCZYTYWANIE…</div>}
    </div>
  );
}

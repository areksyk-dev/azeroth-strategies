/**
 * Villagers on a painted location map (Arek 2026-12-08: "people strolling the lanes, working the
 * fields"). Only for looks: the simulation knows nothing about them.
 *
 * The overhead atlas is shared by painted places. Each inhabitant faces their heading, with
 * a small movement cycle tied to the distance covered rather than to the simulation clock.
 *
 * Who does what:
 * - walkers stroll the ways in (place.json routes) between the centre and the edge of the village,
 *   stop for a while, sometimes turn into another street at the centre;
 * - workers stay at their spot from fx.json ("people"): farmers hoe, a woman picks vegetables,
 *   the merchant pushes his cart about, the baker offers bread, a boy plays with a wooden sword;
 * - when a hostile column comes near, everyone runs to the nearest house and hides; they come out
 *   again some seconds after the danger is gone.
 * They are drawn under the tree crowns, so they disappear under trees like soldiers.
 */
import { Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import type { Vec2 } from "../../core/data/types";
import type { Track } from "./locationData";

export const PEOPLE_KINDS = ["farmer", "peasant_woman", "townsman", "baker", "merchant", "boy"] as const;
export type PersonKind = typeof PEOPLE_KINDS[number];

/** A worker standing at a spot (picture pixels); `r` = how far it wanders while working. */
export interface WorkSpot { kind: PersonKind; at: Vec2; r?: number }

export interface PeopleFx {
  /** How many people stroll the streets (default 10). */
  walkers?: number;
  /** Who strolls: kinds drawn at random (default townsman, peasant woman, baker, merchant, boy). */
  walkerKinds?: PersonKind[];
  work?: WorkSpot[];
  /** Pixels per world unit relative to the standard painting; 0.5 for a twice-wider view. */
  scale?: number;
  /** Doorways in picture pixels, independent of chimney positions. */
  shelters?: Vec2[];
}

/** Adult figure size in standard picture pixels. */
const SIZE = 12;
const CELL = 96;
const FRAMES = 4;
const FIGURE_HEIGHT = 68;
/** How near a hostile column must come before people run (picture pixels). */
const DANGER = 280;

type Mode = "walk" | "pause" | "work" | "flee" | "hidden" | "return";

interface Person {
  kind: PersonKind;
  sprite: Sprite;
  mode: Mode;
  /** Strolling: track, distance along it, target distance, lateral offset. */
  track?: number; s?: number; target?: number; side?: number;
  /** Working: home spot. */
  spot?: WorkSpot; at: Vec2; goal?: Vec2;
  wait: number;
  calm: number;
  gait: number;
  speed: number;
  phase: number;
  /** Where it hides when in danger. */
  shelter?: Vec2;
  heading: number;
  /** Where it is drawn and which way it faces: both follow the logic smoothly (no jumps, no snapping turns). */
  shown: Vec2;
  face: number;
  /** Coming back out of hiding: the house it left and where it goes. */
  back?: Vec2;
}

export async function loadPeople(base: string): Promise<Map<PersonKind, Texture[]> | null> {
  const img = new Image();
  img.src = `${base}people/villagers.webp`;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const { source } = Texture.from(img);
  return new Map(PEOPLE_KINDS.map((kind, i) => [kind, Array.from({ length: FRAMES }, (_, frame) => new Texture({
    source,
    frame: new Rectangle((i % 3) * CELL, (Math.floor(i / 3) * FRAMES + frame) * CELL, CELL, CELL),
  }))]));
}

export class Villagers {
  readonly layer = new Container();
  private readonly shadows = new Graphics();
  private readonly people: Person[] = [];
  private readonly scale: number;

  constructor(
    private readonly sheets: Map<PersonKind, Texture[]>,
    private readonly tracks: Track[],
    fx: PeopleFx,
    /** Houses to run to (the chimneys), else the centre. */
    private readonly houses: Vec2[],
    private readonly centre: Vec2,
    private readonly walkable: (p: Vec2) => boolean,
  ) {
    this.scale = fx.scale ?? 1;
    this.layer.addChild(this.shadows);
    const kinds = (fx.walkerKinds ?? ["townsman", "peasant_woman", "baker", "merchant", "boy", "townsman"]).filter((k) => sheets.has(k));
    const n = kinds.length && tracks.length ? fx.walkers ?? 10 : 0;
    for (let i = 0; i < n; i++) {
      const p = this.make(kinds[i % kinds.length]);
      if (!p) continue;
      p.track = Math.floor(Math.random() * tracks.length);
      const t = tracks[p.track];
      p.s = t.length - Math.random() * Math.min(t.length, VILLAGE * this.scale);
      p.target = p.s;
      p.side = (Math.random() - 0.5) * 6 * this.scale;
      p.mode = "pause";
      p.wait = Math.random() * 3;
      p.at = this.onTrack(p);
    }
    for (const spot of fx.work ?? []) {
      const p = this.make(spot.kind);
      if (!p) continue;
      p.spot = spot;
      p.at = spot.at;
      p.mode = "work";
      p.wait = 2 + Math.random() * 6;
    }
  }

  private make(kind: PersonKind): Person | null {
    const frames = this.sheets.get(kind);
    if (!frames) return null;
    const sprite = new Sprite(frames[0]);
    sprite.anchor.set(0.5);
    this.layer.addChild(sprite);
    const p: Person = { kind, sprite, mode: "pause", at: [0, 0], wait: 0, calm: 0, gait: 0, speed: (kind === "boy" ? 16 : 9 + Math.random() * 4) * this.scale, phase: Math.random() * 10, heading: Math.PI / 2, shown: [0, 0], face: Math.PI / 2 };
    this.people.push(p);
    return p;
  }

  private onTrack(p: Person): Vec2 {
    const q = this.tracks[p.track!].at(p.s!);
    return [q.p[0] - Math.sin(q.dir) * p.side!, q.p[1] + Math.cos(q.dir) * p.side!];
  }

  /** `threats`: where hostile columns are now (picture pixels). */
  update(time: number, dt: number, threats: Vec2[]) {
    dt = Math.min(dt, 0.1);
    const danger = (at: Vec2) => threats.some((t) => Math.hypot(t[0] - at[0], t[1] - at[1]) < DANGER * this.scale);
    this.shadows.clear();
    for (const p of this.people) {
      const before = p.at;
      // Danger: run home.
      if (p.mode !== "flee" && p.mode !== "hidden" && danger(p.at)) {
        p.mode = "flee";
        p.calm = 0;
        p.shelter = this.shelterFor(p.at, threats);
      }
      // Calm again for a while: come out, one by one.
      if (p.mode === "hidden") {
        p.calm = danger(p.at) ? 0 : p.calm + dt;
      }
      if (p.mode === "hidden" && p.calm > 4 + p.phase) {
        // Out of the house door and back, on foot, to where it was.
        p.mode = "return";
        p.back = !p.spot && p.track != null ? this.onTrack(p) : [...(p.spot ?? { at: p.at }).at] as Vec2;
        p.at = [...p.shelter!] as Vec2;
        p.shown = [...p.at] as Vec2;
      }
      let moving = false;
      switch (p.mode) {
        case "hidden":
          p.sprite.visible = false;
          continue;
        case "flee": {
          const to = p.shelter!;
          const dx = to[0] - p.at[0], dy = to[1] - p.at[1], d = Math.hypot(dx, dy);
          if (d < 2) { p.mode = "hidden"; p.sprite.visible = false; continue; }
          const step = Math.min(d, p.speed * 2.6 * dt);
          p.at = [p.at[0] + (dx / d) * step, p.at[1] + (dy / d) * step];
          p.heading = Math.atan2(dy, dx);
          moving = true;
          break;
        }
        case "return": {
          const to = p.back!;
          const dx = to[0] - p.at[0], dy = to[1] - p.at[1], d = Math.hypot(dx, dy);
          if (d < 1) { p.mode = p.spot ? "work" : "pause"; p.wait = 1 + Math.random() * 2; break; }
          const step = Math.min(d, p.speed * dt);
          p.at = [p.at[0] + (dx / d) * step, p.at[1] + (dy / d) * step];
          p.heading = Math.atan2(dy, dx);
          moving = true;
          break;
        }
        case "pause":
          p.wait -= dt;
          if (p.wait <= 0) this.nextStroll(p);
          break;
        case "walk": {
          const dir = Math.sign(p.target! - p.s!);
          p.s! += dir * Math.min(Math.abs(p.target! - p.s!), p.speed * dt);
          p.at = this.onTrack(p);
          const q = this.tracks[p.track!].at(p.s!);
          p.heading = q.dir + (dir < 0 ? Math.PI : 0);
          moving = true;
          if (Math.abs(p.target! - p.s!) < 0.5) { p.mode = "pause"; p.wait = 1 + Math.random() * 5; }
          break;
        }
        case "work": {
          const spot = p.spot!;
          p.wait -= dt;
          if (p.goal) {
            // A few steps to the next place in the field.
            const dx = p.goal[0] - p.at[0], dy = p.goal[1] - p.at[1], d = Math.hypot(dx, dy);
            if (d < 0.5) p.goal = undefined;
            else {
              const step = Math.min(d, p.speed * 0.6 * dt);
              p.at = [p.at[0] + (dx / d) * step, p.at[1] + (dy / d) * step];
              p.heading = Math.atan2(dy, dx);
              moving = true;
              break;
            }
          }
          if (p.wait <= 0) {
            const r = spot.r ?? 10 * this.scale;
            const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
            const goal: Vec2 = [spot.at[0] + Math.cos(a) * rr, spot.at[1] + Math.sin(a) * rr];
            const midpoint: Vec2 = [(goal[0] + p.at[0]) / 2, (goal[1] + p.at[1]) / 2];
            if (this.walkable(goal) && this.walkable(midpoint)) p.goal = goal;
            p.wait = 4 + Math.random() * 8;
          }
          break;
        }
      }
      const s = p.sprite;
      // First frame, or out of a house: start where it is.
      if (!s.visible || Math.hypot(p.shown[0] - p.at[0], p.shown[1] - p.at[1]) > 25) p.shown = [...p.at] as Vec2;
      s.visible = true;
      // Drawn position eases after the logical one: corners of the street and changes of step are smooth.
      const ease = Math.min(1, dt * 7);
      p.shown = [p.shown[0] + (p.at[0] - p.shown[0]) * ease, p.shown[1] + (p.at[1] - p.shown[1]) * ease];
      const distance = Math.hypot(p.at[0] - before[0], p.at[1] - before[1]);
      if (moving) p.gait += distance / this.scale * 3;
      const sway = moving ? Math.sin(p.gait) : Math.sin(time * 3 + p.phase) * (p.mode === "work" ? 0.5 : 0.15);
      const turn = Math.atan2(Math.sin(p.heading - p.face), Math.cos(p.heading - p.face));
      p.face += Math.max(-3.5 * dt, Math.min(3.5 * dt, turn));
      const size = SIZE * this.scale * (p.kind === "boy" ? 0.72 : 1);
      const frame = moving ? Math.floor(p.gait * FRAMES / (2 * Math.PI)) % FRAMES : 0;
      s.texture = this.sheets.get(p.kind)![frame];
      const base = (size / FIGURE_HEIGHT) * (1 + sway * 0.025);
      s.scale.set(base);
      s.rotation = p.face - Math.PI / 2 + sway * 0.075;
      s.position.set(p.shown[0], p.shown[1] - Math.abs(sway) * size * 0.055);
      this.shadows.ellipse(p.shown[0] + size * 0.13, p.shown[1] + size * 0.14, size * 0.35, size * 0.27).fill({ color: 0x241d0e, alpha: 0.2 });
    }
  }

  private nextStroll(p: Person) {
    const t = this.tracks[p.track!];
    // At the centre: sometimes into another street.
    if (t.length - p.s! < 3 && Math.random() < 0.6) {
      const k = Math.floor(Math.random() * this.tracks.length);
      p.track = k;
      p.s = this.tracks[k].length;
    }
    const tr = this.tracks[p.track!];
    const lo = Math.max(0, tr.length - VILLAGE * this.scale);
    p.target = Math.random() < 0.35 ? tr.length : lo + Math.random() * (tr.length - lo);
    p.mode = "walk";
  }

  /** The nearest house not towards the danger (else the house furthest from it). */
  private shelterFor(at: Vec2, threats: Vec2[]): Vec2 {
    const houses = this.houses.length ? this.houses : [this.centre];
    const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const fromThreat = (q: Vec2) => Math.min(...threats.map((t) => dist(t, q)));
    const mine = fromThreat(at);
    let best: Vec2 | null = null, bd = Infinity;
    for (const h of houses) if (fromThreat(h) > mine * 0.9 && dist(at, h) < bd) { bd = dist(at, h); best = h; }
    if (best) return best;
    let far = houses[0];
    for (const h of houses) if (fromThreat(h) > fromThreat(far)) far = h;
    return far;
  }
}

/** How far from the centre people stroll along a street (picture pixels). */
const VILLAGE = 260;

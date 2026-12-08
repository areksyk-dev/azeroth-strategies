/**
 * Villagers on a painted location map (Arek 2026-12-08: "people strolling the lanes, working the
 * fields"). Only for looks: the simulation knows nothing about them.
 *
 * Sprites: public/maps2d/people/<kind>.webp, made by tools/maps2d/people.mjs from Arek's sheets:
 * a 4×4 grid, rows = standing, walking towards the camera, working, running away with arms up.
 * The painting is seen from almost straight above, so a walker is turned (gradually) to face where
 * it goes, and turns back to face the viewer when it stops (Arek 2026-12-08: mirrored upright figures
 * "walked sideways and jumped"). The drawn position eases after the logical one, so nobody jumps.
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
}

/** Rows of a sheet. */
const STAND = 0, WALK = 1, WORK = 2, FLEE = 3;
/** Height of a grown-up in picture pixels (houses are 25–40 px across). */
const SIZE = 12;
/** The cell holds ~0.85 of the original cell; a grown-up is ~0.65 of the original cell high. */
const CELL_TO_PERSON = 0.85 / 0.65;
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

export async function loadPeople(base: string): Promise<Map<PersonKind, Texture[][]> | null> {
  const sheets = new Map<PersonKind, Texture[][]>();
  await Promise.all(PEOPLE_KINDS.map(async (kind) => {
    try {
      const img = new Image();
      img.src = `${base}people/${kind}.webp`;
      await img.decode();
      const tex = Texture.from(img);
      const cell = img.width / 4;
      sheets.set(kind, [0, 1, 2, 3].map((row) => [0, 1, 2, 3].map((col) => new Texture({ source: tex.source, frame: new Rectangle(col * cell, row * cell, cell, cell) }))));
    } catch { /* this kind is missing: nobody of it */ }
  }));
  return sheets.size ? sheets : null;
}

export class Villagers {
  readonly layer = new Container();
  private readonly shadows = new Graphics();
  private readonly people: Person[] = [];
  private calm = 0;

  constructor(
    private readonly sheets: Map<PersonKind, Texture[][]>,
    private readonly tracks: Track[],
    fx: PeopleFx,
    /** Houses to run to (the chimneys), else the centre. */
    private readonly houses: Vec2[],
    private readonly centre: Vec2,
  ) {
    this.layer.addChild(this.shadows);
    const kinds = (fx.walkerKinds ?? ["townsman", "peasant_woman", "baker", "merchant", "boy", "townsman"]).filter((k) => sheets.has(k));
    const n = kinds.length && tracks.length ? fx.walkers ?? 10 : 0;
    for (let i = 0; i < n; i++) {
      const p = this.make(kinds[i % kinds.length]);
      if (!p) continue;
      p.track = Math.floor(Math.random() * tracks.length);
      const t = tracks[p.track];
      p.s = t.length - Math.random() * Math.min(t.length, VILLAGE);
      p.target = p.s;
      p.side = (Math.random() - 0.5) * 6;
      p.mode = "pause";
      p.wait = Math.random() * 3;
      p.at = this.onTrack(p);
    }
    for (const spot of fx.work ?? []) {
      const p = this.make(spot.kind);
      if (!p) continue;
      p.spot = spot;
      p.at = [spot.at[0] + (Math.random() - 0.5) * 4, spot.at[1] + (Math.random() - 0.5) * 4];
      p.mode = "work";
      p.wait = 2 + Math.random() * 6;
    }
  }

  private make(kind: PersonKind): Person | null {
    const frames = this.sheets.get(kind);
    if (!frames) return null;
    const sprite = new Sprite(frames[STAND][0]);
    sprite.anchor.set(0.5);
    const cell = frames[0][0].frame.width;
    // Children are drawn smaller on the sheet already; one scale for everyone.
    sprite.scale.set((SIZE * CELL_TO_PERSON) / cell);
    this.layer.addChild(sprite);
    const p: Person = { kind, sprite, mode: "pause", at: [0, 0], wait: 0, speed: kind === "boy" ? 16 : 9 + Math.random() * 4, phase: Math.random() * 10, heading: Math.PI / 2, shown: [0, 0], face: Math.PI / 2 };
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
    const danger = (at: Vec2) => threats.some((t) => Math.hypot(t[0] - at[0], t[1] - at[1]) < DANGER);
    const anyDanger = this.people.some((p) => p.mode !== "hidden" && danger(p.at)) || (threats.length > 0 && this.people.some((p) => p.mode === "hidden" && danger(p.shelter ?? p.at)));
    this.calm = anyDanger ? 0 : this.calm + dt;
    this.shadows.clear();
    for (const p of this.people) {
      const frames = this.sheets.get(p.kind)!;
      // Danger: run home.
      if (p.mode !== "flee" && p.mode !== "hidden" && danger(p.at)) {
        p.mode = "flee";
        p.shelter = this.shelterFor(p.at, threats);
      }
      // Calm again for a while: come out, one by one.
      if (p.mode === "hidden" && this.calm > 4 + p.phase) {
        // Out of the house door and back, on foot, to where it was.
        p.mode = "return";
        p.back = !p.spot && p.track != null ? this.onTrack(p) : [...(p.spot ?? { at: p.at }).at] as Vec2;
        p.at = [...p.shelter!] as Vec2;
        p.shown = [...p.at] as Vec2;
      }
      let row = STAND, frame = 0, moving = false;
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
          row = FLEE; frame = Math.floor(time * 10 + p.phase) % 4; moving = true;
          break;
        }
        case "return": {
          const to = p.back!;
          const dx = to[0] - p.at[0], dy = to[1] - p.at[1], d = Math.hypot(dx, dy);
          if (d < 1) { p.mode = p.spot ? "work" : "pause"; p.wait = 1 + Math.random() * 2; break; }
          const step = Math.min(d, p.speed * dt);
          p.at = [p.at[0] + (dx / d) * step, p.at[1] + (dy / d) * step];
          p.heading = Math.atan2(dy, dx);
          row = WALK; frame = Math.floor(time * 7 + p.phase) % 4; moving = true;
          break;
        }
        case "pause":
          p.wait -= dt;
          row = STAND; frame = Math.floor(time * 1.5 + p.phase) % 4;
          if (p.wait <= 0) this.nextStroll(p);
          break;
        case "walk": {
          const dir = Math.sign(p.target! - p.s!);
          p.s! += dir * Math.min(Math.abs(p.target! - p.s!), p.speed * dt);
          p.at = this.onTrack(p);
          const q = this.tracks[p.track!].at(p.s!);
          p.heading = q.dir + (dir < 0 ? Math.PI : 0);
          // The townsman sometimes carries a crate (his work row is a walk with a crate).
          row = p.kind === "townsman" && p.phase % 2 > 1 ? WORK : WALK;
          frame = Math.floor(time * 7 + p.phase) % 4; moving = true;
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
              row = WALK; frame = Math.floor(time * 6 + p.phase) % 4; moving = true;
              break;
            }
          }
          if (p.wait <= 0) {
            const r = spot.r ?? 10;
            const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
            p.goal = [spot.at[0] + Math.cos(a) * rr, spot.at[1] + Math.sin(a) * rr];
            p.wait = 4 + Math.random() * 8;
          }
          // Working: the boy runs about with his sword, everybody else works on the spot.
          row = WORK; frame = Math.floor(time * (p.kind === "boy" ? 7 : 3) + p.phase) % 4;
          break;
        }
      }
      const s = p.sprite;
      // First frame, or out of a house: start where it is.
      if (!s.visible || Math.hypot(p.shown[0] - p.at[0], p.shown[1] - p.at[1]) > 25) p.shown = [...p.at] as Vec2;
      s.visible = true;
      s.texture = frames[row][frame];
      // Drawn position eases after the logical one: corners of the street and changes of step are smooth.
      const ease = Math.min(1, dt * 7);
      p.shown = [p.shown[0] + (p.at[0] - p.shown[0]) * ease, p.shown[1] + (p.at[1] - p.shown[1]) * ease];
      s.position.set(p.shown[0], p.shown[1]);
      // Seen from above, a walker faces where it goes (the sheet's walk faces down the picture, the run
      // faces up); standing, it turns back to face the viewer. Turning is gradual, at most ~200°/s.
      const want = moving ? p.heading : Math.PI / 2;
      let turn = Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face));
      turn = Math.max(-3.5 * dt, Math.min(3.5 * dt, turn));
      p.face += turn;
      s.scale.x = Math.abs(s.scale.y);
      s.rotation = p.face - Math.PI / 2 + (row === FLEE ? Math.PI : 0);
      this.shadows.ellipse(p.shown[0] + 1, p.shown[1] + SIZE * 0.2, SIZE * 0.32, SIZE * 0.16).fill({ color: 0x000000, alpha: 0.22 });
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
    const lo = Math.max(0, tr.length - VILLAGE);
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

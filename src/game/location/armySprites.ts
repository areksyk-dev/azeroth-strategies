/**
 * Every man on the location map, seen from above: soldiers, scouts and builders are the same painted
 * men as on the battlefield (battle/topdown/painted.ts). The painting has few poses, so each step is
 * blended into the next. A sheet that is missing or still loading gets the battlefield's drawn figure.
 */
import { Container, ImageSource, Sprite, Texture } from "pixi.js";
import type { Vec2 } from "../../core/data/types";
import { SIZE, type Kind } from "../battle/topdown/crowd";
import { PAINTED_SCALE, painted } from "../battle/topdown/painted";
import { sprites, TEAMS, type Team } from "../battle/topdown/sprites";

/** Which company the k-th of `figures` marching men belongs to. */
export function companyAt<T>(companies: readonly T[], k: number, figures: number): T | undefined {
  return companies[Math.floor((k * companies.length) / figures)];
}

export function teamOf(color: string): Team {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  return { ...(rgb[2] >= rgb[0] ? TEAMS.own : TEAMS.foe), main: color, rgb };
}

/** What a man is doing, as far as his picture cares. */
export type Gait = "walk" | "idle" | "search" | "work";

/** Picture pixels across a footman's frame, a little bigger than a villager; riders and engines grow with their kind. */
export const MAN_SIZE = 26;
/** Picture pixels walked from one painted pose to the next. */
const STEP = 4;

/** The two painted poses to blend and how far the second one is in, for a phase that only ever grows. */
export function blend(cycle: readonly number[], phase: number): { from: number; to: number; mix: number } {
  const i = Math.floor(phase), t = phase - i;
  return { from: cycle[i % cycle.length], to: cycle[(i + 1) % cycle.length], mix: t * t * (3 - 2 * t) };
}

/** Eases a heading towards `to` the short way round. */
export function turn(from: number, to: number, dt: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * (1 - Math.exp(-dt * 10));
}

interface Actor { man: Container; base: Sprite; over: Sprite; x: number; y: number; steps: number; dir: number; time: number }

export class ArmySprites {
  readonly layer = new Container();
  private readonly actors = new Map<string, Actor>();
  private readonly visible = new Set<string>();
  private readonly textures = new Map<HTMLCanvasElement, Texture>();

  beginFrame() { this.visible.clear(); }

  /** Draws one man seen from above. `sheet` is null for a band drawn by code; `scale` is the place's. */
  draw(key: string, sheet: string | null, kind: Kind, color: string, [x, y]: Vec2, dir: number, gait: Gait, time: number,
    into: Container = this.layer, alpha = 1, scale = 1) {
    const team = teamOf(color);
    const men = painted(sheet, team);
    let actor = this.actors.get(key);
    if (!actor) {
      const man = new Container(), base = new Sprite(), over = new Sprite();
      base.anchor.set(0.5);
      over.anchor.set(0.5);
      man.addChild(base, over);
      this.actors.set(key, (actor = { man, base, over, x, y, steps: this.actors.size * 0.7, dir, time }));
    }
    if (actor.man.parent !== into) into.addChild(actor.man);
    const dt = Math.min(0.1, Math.max(0, time - actor.time));
    const distance = Math.hypot(x - actor.x, y - actor.y);
    if (gait === "walk" && distance < 20) actor.steps += distance / (STEP * scale);
    actor.dir = turn(actor.dir, dir, dt);
    actor.x = x;
    actor.y = y;
    actor.time = time;
    const index = Number(key.slice(key.indexOf(":") + 1));
    const frames = men ? men[index % men.length] : sprites(kind, team);
    // Frames: 0 step, 1 stand, 2 step, 3 blow.
    const pose = gait === "walk" ? blend([0, 1, 2, 1], actor.steps)
      : gait === "work" ? blend([1, 1, 3], time * 2.6 + index * 0.9)
        : { from: 1, to: 1, mix: 0 };
    const size = MAN_SIZE * (SIZE[kind].art / SIZE.inf.art) * (men ? 1 : 1 / PAINTED_SCALE) * scale;
    for (const [sprite, frame, opacity] of [[actor.base, pose.from, 1], [actor.over, pose.to, pose.mix]] as const) {
      sprite.texture = this.texture(frames[frame][1]);
      sprite.setSize(size, size);
      sprite.alpha = alpha * opacity;
    }
    // Shoulders roll with each step; a man at rest breathes, a scout looks about him.
    const roll = gait === "walk" ? Math.sin(actor.steps * Math.PI / 2) * 0.09
      : gait === "search" ? Math.sin(time * 1.3 + index * 2.1) * 0.7 : 0;
    actor.man.rotation = actor.dir + roll;
    actor.man.scale.set(1 + Math.sin(time * 2.2 + index * 1.7) * (gait === "walk" ? 0 : 0.02));
    actor.man.position.set(x, y);
    this.visible.add(key);
  }

  endFrame() {
    for (const [key, actor] of this.actors) {
      if (this.visible.has(key)) continue;
      actor.man.destroy({ children: true });
      this.actors.delete(key);
    }
  }

  dispose() {
    for (const actor of this.actors.values()) if (!actor.man.destroyed) actor.man.destroy({ children: true });
    this.layer.destroy({ children: true });
    for (const texture of this.textures.values()) texture.destroy(true);
    this.textures.clear();
  }

  private texture(canvas: HTMLCanvasElement) {
    let texture = this.textures.get(canvas);
    if (!texture) this.textures.set(canvas, (texture = new Texture({ source: new ImageSource({ resource: canvas, autoGenerateMipmaps: true }) })));
    return texture;
  }
}

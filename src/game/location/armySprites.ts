/**
 * The soldiers of an army or raiding band on the location map: the same painted men as on the
 * battlefield (battle/topdown/painted.ts), one company after another along the column. A company
 * without a painted sheet, or whose sheet is still loading, gets the battlefield's drawn figure.
 */
import { Container, ImageSource, Sprite, Texture } from "pixi.js";
import type { CompanyDef, Vec2 } from "../../core/data/types";
import { kindOf, SIZE } from "../battle/topdown/crowd";
import { PAINTED_SCALE, painted, sheetOf } from "../battle/topdown/painted";
import { sprites, TEAMS, type Team } from "../battle/topdown/sprites";

/** Picture pixels per metre of a battlefield figure: larger than true scale, so single men read. */
const SCALE = 3.8;
const STRIDE = [0, 1, 2, 1];

/** Which company the k-th of `figures` marching men belongs to. */
export function companyAt<T>(companies: readonly T[], k: number, figures: number): T | undefined {
  return companies[Math.floor((k * companies.length) / figures)];
}

export function teamOf(color: string): Team {
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  return { ...(rgb[2] >= rgb[0] ? TEAMS.own : TEAMS.foe), main: color, rgb };
}

interface Actor { sprite: Sprite; x: number; y: number; steps: number }

export class ArmySprites {
  readonly layer = new Container();
  private readonly actors = new Map<string, Actor>();
  private readonly visible = new Set<string>();
  private readonly textures = new Map<HTMLCanvasElement, Texture>();

  beginFrame() { this.visible.clear(); }

  /** `company` is undefined for a band that has no companies yet. */
  draw(key: string, company: CompanyDef | undefined, color: string, [x, y]: Vec2, dir: number, walking: boolean, into: Container = this.layer, alpha = 1, scale = 1) {
    const team = teamOf(color);
    const kind = company ? kindOf(company) : "inf";
    const men = painted(company ? sheetOf(company) : "bandit", team);
    let actor = this.actors.get(key);
    if (!actor) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      this.actors.set(key, (actor = { sprite, x, y, steps: this.actors.size }));
    }
    if (actor.sprite.parent !== into) into.addChild(actor.sprite);
    actor.sprite.alpha = alpha;
    const distance = Math.hypot(x - actor.x, y - actor.y);
    if (walking && distance < 20) actor.steps += distance / 3;
    actor.x = x;
    actor.y = y;
    const index = Number(key.slice(key.indexOf(":") + 1));
    const frames = men ? men[index % men.length] : sprites(kind, team);
    actor.sprite.texture = this.texture(frames[walking ? STRIDE[Math.floor(actor.steps) % 4] : 1][1]);
    const size = SIZE[kind].art * SCALE * (men ? PAINTED_SCALE : 1) * scale;
    actor.sprite.setSize(size, size);
    actor.sprite.rotation = dir;
    actor.sprite.position.set(x, y);
    this.visible.add(key);
  }

  endFrame() {
    for (const [key, actor] of this.actors) {
      if (this.visible.has(key)) continue;
      actor.sprite.destroy();
      this.actors.delete(key);
    }
  }

  dispose() {
    for (const actor of this.actors.values()) if (!actor.sprite.destroyed) actor.sprite.destroy();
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

import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import { partyFrame, partyRoles, type PartyKind, type PartyMotion, type PartyRole } from "./partySpriteFormat";
import { spriteAngles, spriteDirection } from "./spriteDirections";

const motionIndex = { walk: 0, observe: 1, plan: 1, combat: 2, build: 2 } satisfies Record<PartyMotion, number>;
const views = Object.keys(spriteAngles).length;
interface Sheet { atlas: Texture; poses: Texture[][] }
interface Actor { sprite: Sprite; direction?: number; x: number; y: number; steps: number }

/** Visible campaign parties share the atlas for each profession. All poses and directions use one anchor. */
export class PartySprites {
  readonly layer = new Container();
  private readonly actors = new Map<string, Actor>();
  private readonly visible = new Set<string>();

  constructor(private readonly sheets: ReadonlyMap<PartyRole, Sheet>) {}

  beginFrame() { this.visible.clear(); }

  draw(kind: PartyKind, unit: number, index: number, x: number, y: number, heading: number, motion: PartyMotion, seconds: number,
    into: Container = this.layer, alpha = 1, scale = 1) {
    const sheet = this.sheets.get(partyRoles[kind][index]);
    if (!sheet) return false;
    const key = `${unit}:${index}`;
    let actor = this.actors.get(key);
    if (!actor) {
      const sprite = new Sprite(sheet.poses[0][0]);
      sprite.anchor.set(...partyFrame.anchor);
      actor = { sprite, x, y, steps: index };
      this.actors.set(key, actor);
    }
    if (actor.sprite.parent !== into) into.addChild(actor.sprite);
    actor.sprite.scale.set((24 * scale) / partyFrame.size);
    actor.sprite.alpha = alpha;
    const distance = Math.hypot(x - actor.x, y - actor.y);
    if (motion === "walk" && distance < 20) actor.steps += distance / 1.5;
    actor.direction = spriteDirection(heading, actor.direction);
    actor.x = x;
    actor.y = y;
    const phase = motion === "walk" ? actor.steps : seconds * (motion === "build" ? 5 : 2.5) + index;
    const column = motionIndex[motion] * partyFrame.frames + Math.floor(phase) % partyFrame.frames;
    actor.sprite.texture = sheet.poses[actor.direction][column];
    actor.sprite.position.set(x, y);
    this.visible.add(key);
    return true;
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
    for (const { poses, atlas } of this.sheets.values()) {
      for (const row of poses) for (const pose of row) pose.destroy();
      atlas.destroy(true);
    }
  }
}

export async function loadPartySprites(base: string) {
  const sheets = new Map<PartyRole, Sheet>();
  const { size, frames } = partyFrame;
  await Promise.all([...partyRoles.scout, ...partyRoles.builder].map(async (role) => {
    try {
      const image = new Image();
      image.src = `${base}parties/${role}.webp`;
      await image.decode();
      if (image.width !== size * frames * 3 || image.height !== size * views) return;
      const atlas = Texture.from(image);
      const poses = Array.from({ length: views }, (_, row) => Array.from({ length: frames * 3 }, (_, col) =>
        new Texture({ source: atlas.source, frame: new Rectangle(col * size, row * size, size, size) })));
      sheets.set(role, { atlas, poses });
    } catch { /* The map can still show its original markers when a sprite is missing. */ }
  }));
  return new PartySprites(sheets);
}

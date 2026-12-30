/**
 * The realm's own buildings on a location map: the outpost (its look by people and level, roofs in the
 * owner's colour), the buildings raised on deposits, and the outpost's defence works and modules.
 * The pictures come from tools/maps2d/buildings.py.
 */
import { Container, Graphics, ImageSource, Sprite, Texture } from "pixi.js";
import type { Id, Vec2 } from "../../core/data/types";
import { outpostModule } from "../../core/data/starbase";
import type { Engine } from "../../core/sim/engine";
import type { ResourceSite } from "./resourceSites";
import { layoutSites, type SiteRequest, type Surroundings } from "./siteLayout";

/** Width of an outpost by level, picture pixels (a village house is about 32). */
const OUTPOST_WIDTH = [52, 64, 76, 90, 104, 120];
const BUILDING_WIDTH = 58;
const WORK_WIDTH = 36;

const NEAR: Record<string, Surroundings> = { wood: "woods", stone: "rock", ore: "rock", food: "field", goods: "centre", gold: "centre" };
const PEOPLES = new Set(["human", "dwarf", "orc", "tauren"]);

export interface Piece {
  key: string;
  art: string;
  at: Vec2;
  width: number;
  color: number;
  /** Share done of a building still going up. */
  progress?: number;
  /** Stars under an upgraded building. */
  stars?: number;
  flag?: boolean;
}

export interface Settlement {
  pieces: Piece[];
  /** Where each resource badge and building site lies, by site key. */
  points: Map<string, Vec2>;
  /** Half the height a badge must clear, by site key. */
  lift: Map<string, number>;
}

/** Everything that decides the picture, as one string: redraw only when it changes. */
export function settlementKey(engine: Engine, city: Id, sites: readonly ResourceSite[]): string {
  const state = engine.state.cities[city];
  const owner = state?.owner;
  const projects = engine.state.factions[owner ?? ""]?.projects.filter((p) => p.city === city) ?? [];
  return JSON.stringify([owner, state?.level, state?.modules, state?.buildings,
    sites.map((s) => [s.resource, s.status, s.building && state?.buildings.includes(s.building.id) ? engine.buildingProfile(city, s.building.id).level : 0]),
    projects.map((p) => [p.kind, p.module, p.building, Math.round((1 - p.daysLeft / p.daysTotal) * 20)])]);
}

export function planSettlement(engine: Engine, city: Id, sites: readonly (ResourceSite & { key: string })[],
  ground: (x: number, y: number) => number, size: Vec2, centre: Vec2, anchors: Record<Id, Vec2> = {}, paintedCity = false): Settlement {
  const state = engine.state.cities[city];
  const owner = state?.owner;
  const level = Math.max(0, Math.min(6, state?.level ?? 0));
  const post = !!owner && level > 0 && !engine.isCrossroads(city);
  const projects = engine.state.factions[owner ?? ""]?.projects.filter((p) => p.city === city) ?? [];
  const works = [
    ...(state?.modules ?? []).map((id, i) => ({ id, key: `module:${i}`, progress: undefined as number | undefined })),
    ...projects.filter((p) => p.kind === "module" && p.module).map((p) => ({ id: p.module!, key: `project:${p.id}`, progress: 1 - p.daysLeft / p.daysTotal })),
  ];
  // The outpost keeps room for its largest size, so nothing moves as it grows.
  const requests: SiteRequest[] = [
    ...(post ? [{ key: "post", radius: OUTPOST_WIDTH[5] / 2, near: "post" as const }] : []),
    ...sites.map((s) => ({ key: s.key, radius: BUILDING_WIDTH * 0.62, near: NEAR[s.resource ?? ""] ?? ("centre" as const), anchor: anchors[s.resource ?? "survey"] })),
    ...works.filter((w) => w.id !== "ramparts").map((w) => ({ key: w.key, radius: WORK_WIDTH / 2, near: "beside" as const, of: "post" })),
  ];
  const points = layoutSites(ground, size, centre, requests);
  const color = Number.parseInt((engine.scenario.factions.find((f) => f.id === owner)?.color ?? "#8a8f99").slice(1), 16);
  const race = owner ? engine.races.id(owner) : "human";
  const people = PEOPLES.has(race) ? race : "human";
  const pieces: Piece[] = [];
  const lift = new Map<string, number>();

  for (const site of sites) {
    const at = points.get(site.key);
    if (!at || !site.resource || !site.building) continue;
    const built = state?.buildings.includes(site.building.id);
    const project = projects.find((p) => p.building === site.building!.id);
    if (!built && !project) continue;
    const rank = built ? engine.buildingProfile(city, site.building.id).level : 1;
    const width = BUILDING_WIDTH * (1 + 0.12 * (rank - 1));
    lift.set(site.key, width / 2);
    pieces.push({ key: site.key, art: site.resource, at, width, color, stars: rank - 1,
      progress: project ? 1 - project.daysLeft / project.daysTotal : undefined });
  }

  const home = points.get("post");
  if (post && home) {
    const width = OUTPOST_WIDTH[level - 1];
    const upgrade = projects.find((p) => p.kind === "upgrade");
    const walls = works.find((w) => w.id === "ramparts");
    if (walls) {
      // A ring of wall or palisade round the outpost, open to the south.
      const art = people === "orc" || people === "tauren" ? "palisade" : "wall";
      const r = width * 0.68, step = r * 0.92;
      for (const [i, [dx, dy, turn]] of ([[-0.5, -1, 0], [0.5, -1, 0], [-1, -0.5, 1], [-1, 0.5, 1], [1, -0.5, 1], [1, 0.5, 1], [-0.62, 1, 0], [0.62, 1, 0]] as const).entries()) {
        pieces.push({ key: `wall:${i}`, art: turn ? `${art}|turn` : art, at: [home[0] + dx * r, home[1] + dy * r], width: turn ? step : step * (dy > 0 ? 0.8 : 1.05), color, progress: walls.progress });
      }
    }
    pieces.push({ key: "post", art: `outpost-${people}-${level}`, at: home, width, color, flag: true });
    // An upgrade in the works: scaffolding's progress beside the old walls.
    if (upgrade) pieces.push({ key: "upgrade", art: "quartermaster", at: [home[0] - width * 0.42, home[1] + width * 0.36], width: 26, color, progress: 1 - upgrade.daysLeft / upgrade.daysTotal });
  }
  for (const work of works) {
    const at = points.get(work.key);
    if (!at || !outpostModule(work.id)) continue;
    pieces.push({ key: work.key, art: work.id, at, width: WORK_WIDTH, color, progress: work.progress });
  }
  // A painted capital already shows its own halls and keep: only the added works are drawn there.
  if (paintedCity) {
    lift.clear();
    pieces.splice(0, pieces.length, ...pieces.filter((piece) => piece.key.startsWith("module:") || piece.key.startsWith("project:")));
  }
  // Those lower on the picture cover those above them.
  pieces.sort((a, b) => Number(a.key === "post") - Number(b.key === "post") || a.at[1] - b.at[1]);
  return { pieces, points, lift };
}

/** Draws a plan; pictures load on first use and are kept while the place is open. */
export class SettlementLayer {
  readonly layer = new Container();
  private readonly textures = new Map<string, Promise<Texture | null>>();
  private drawn = 0;
  private dead = false;

  constructor(private readonly base: string) {}

  private texture(name: string): Promise<Texture | null> {
    let found = this.textures.get(name);
    if (!found) {
      found = (async () => {
        const img = new Image();
        img.src = `${this.base}${name}.webp`;
        try { await img.decode(); } catch { return null; }
        return new Texture({ source: new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: "linear", mipmapFilter: "linear" }) });
      })();
      this.textures.set(name, found);
    }
    return found;
  }

  async show(pieces: readonly Piece[]) {
    const turn = ++this.drawn;
    const parts = await Promise.all(pieces.map(async (piece) => {
      const [name] = piece.art.split("|");
      return { piece, art: await this.texture(name), tint: name.includes("wall") || name === "palisade" ? null : await this.texture(`${name}-tint`) };
    }));
    // A newer plan, or the view has closed.
    if (turn !== this.drawn || this.dead) return;
    for (const child of this.layer.removeChildren()) child.destroy({ children: true });
    for (const { piece, art, tint } of parts) {
      if (!art) continue;
      const node = new Container();
      node.position.set(piece.at[0], piece.at[1]);
      const turned = piece.art.endsWith("|turn");
      const scale = piece.width / art.width;
      const height = art.height * scale;
      const picture = (texture: Texture, color?: number) => {
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.scale.set(scale);
        if (turned) sprite.rotation = Math.PI / 2;
        if (color !== undefined) { sprite.tint = color; sprite.alpha = 0.82; }
        return sprite;
      };
      const shadow = picture(art);
      shadow.tint = 0x000000;
      shadow.alpha = 0.35;
      shadow.position.set(3, 4);
      const body = new Container();
      body.addChild(picture(art));
      if (tint) body.addChild(picture(tint, piece.color));
      if (piece.progress !== undefined) body.alpha = 0.35 + 0.45 * piece.progress;
      node.addChild(shadow, body);
      const marks = new Graphics();
      if (piece.progress !== undefined && !piece.key.startsWith("wall:")) {
        marks.rect(-18, height / 2 + 3, 36, 4).fill({ color: 0x17100a, alpha: 0.85 });
        marks.rect(-17, height / 2 + 4, 34 * piece.progress, 2).fill({ color: 0xffd24a });
      }
      for (let i = 0; i < (piece.stars ?? 0); i++) {
        const x = (i - ((piece.stars ?? 0) - 1) / 2) * 10, y = height / 2 + 4;
        marks.star(x, y, 5, 5, 2.3).fill({ color: 0xffd86a }).stroke({ width: 1, color: 0x2a1a0a });
      }
      if (piece.flag) {
        const x = piece.width * 0.36, y = -height * 0.22;
        marks.moveTo(x, y).lineTo(x, y - 30).stroke({ width: 2, color: 0x2a1a0a });
        marks.poly([x, y - 30, x + 18, y - 25, x, y - 19]).fill({ color: piece.color }).stroke({ width: 1, color: 0xf4e3bd });
      }
      node.addChild(marks);
      this.layer.addChild(node);
    }
  }

  dispose() {
    this.dead = true;
    for (const texture of this.textures.values()) void texture.then((t) => t?.destroy(true));
  }
}

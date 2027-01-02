/**
 * The 2D location map: what opens when the player enters a subregion (replaces the old 3D scene).
 *
 * One place up close, painted (Arek's image cut into layers by tools/maps2d/layers.py) or, until it
 * has a painting, its drawn plan. Layers, bottom to top: the picture, rippling water, fire glow and
 * fountains, strangers' soldiers, the tree crowns swaying in the wind (strangers hide under them),
 * the player's own units (fading under trees; troops.ts moves them, the player can place them),
 * what they are doing (unitFx.ts), chimney smoke, fireflies, fog, rain
 * or snow. Wind, water, smoke and fire are in effects.ts. Signposts at the road ends lead to
 * the neighbouring places. PixiJS 8 draws it; the simulation is untouched.
 */
import { Application, Container, Graphics, ImageSource, Sprite, Texture, TilingSprite } from "pixi.js";
import { ArmySprites, companyAt, type Gait } from "./armySprites";
import { kindOf } from "../battle/topdown/crowd";
import { sheetOf } from "../battle/topdown/painted";
import { birds } from "./birds";
import { PointEffects, waterFilter, windFilter, type PlaceFx } from "./effects";
import { treeMap } from "./treeMap";
import { drifts, dust, dustTile, GRADE, mistTile, moodOf, shadowTile } from "../atmosphere";
import { loadPeople, Villagers } from "./people";
import { partyRoles, partySheets } from "./partySpriteFormat";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameData, Id, RegionDef, Vec2 } from "../../core/data/types";
import { foesOf, isElder, livingFoes } from "../../core/data/spoils";
import type { CityGraph } from "../../core/geo/cityGraph";
import type { GameState, Unit } from "../../core/sim/state";
import type { MapMenu } from "../map/MapView";
import { loadLocation, Track, type LocationData, figureScale } from "./locationData";
import { placeUnit } from "./march";
import type { Engine } from "../../core/sim/engine";
import { Icon } from "../ui/Icon";
import { resourcePoint, resourceSites, resourceStatus } from "./resourceSites";
import { WalkGrid } from "./walkGrid";
import { planSettlement, SettlementLayer, settlementKey, type Settlement } from "./settlement";
import { pointsOfInterest, Troops, type Squad, type Task } from "./troops";
import { footRing, hammering, interest, lantern, scaffold, searchPulse } from "./unitFx";
import "./location.css";

export type Weather = "clear" | "fog" | "rain" | "snow";

interface Props {
  data: GameData;
  state: GameState;
  engine: Engine;
  region: RegionDef;
  place: Id;
  graph: CityGraph;
  seen: Set<Id>;
  dayFraction: (tick?: number) => number;
  selectedUnits: number[];
  onPlace: (id: Id) => void;
  onSelectCity?: (id: Id) => void;
  onOrder?: (city: Id, at: { x: number; y: number; menu?: boolean }) => void;
  onSelectUnit?: (id: number | null, add?: boolean) => void;
  onBoxSelectUnits?: (ids: number[]) => void;
  onContext?: (menu: MapMenu) => void;
  onZoomOut: () => void;
}

/** How many figures a unit shows on the location map. */
const FIGURES: Record<string, number> = { army: 14, raiders: 7, settlers: 6, scout: partyRoles.scout.length, builder: partyRoles.builder.length };
const SPACING = 12;
const isParty = (unit: Unit) => unit.kind === "scout" || unit.kind === "builder" || unit.kind === "settlers";
/** How see-through your own man is under a tree. */
const UNDER_TREE = 0.65;

/** Where the units stand in each place, kept while the campaign runs, so leaving the view does not reset them. */
const standing = new WeakMap<GameData, Map<Id, Troops>>();
function troopsOf(data: GameData, place: Id): Troops {
  let places = standing.get(data);
  if (!places) standing.set(data, (places = new Map()));
  let troops = places.get(place);
  if (!troops) places.set(place, (troops = new Troops()));
  return troops;
}

export function LocationView(props: Props) {
  const { data, place } = props;
  const zone = data.world.areas?.find((a) => a.id === props.region.area)?.name.toLowerCase() ?? "";
  const [loc, setLoc] = useState<LocationData | null>(null);
  const [weather, setWeather] = useState<Weather>("clear");
  useEffect(() => {
    let live = true, made: LocationData | null = null;
    loadLocation(data, place).then((l) => { made = l; if (live) setLoc(l); else l.dispose?.(); });
    return () => { live = false; made?.dispose?.(); };
  }, [data, place]);
  const name = data.world.settlements.find((s) => s.id === place)?.name ?? place;
  return (
    <div className="location-view">
      {loc && loc.place === place && <LocationScene {...props} loc={loc} weather={weather} fireflies={zone === "duskwood"} />}
      <div className="location-weather" role="group" aria-label="Pogoda">
        {(["clear", "fog", "rain", "snow"] as Weather[]).map((w) => (
          <button key={w} type="button" className={`btn${weather === w ? " active" : ""}`} onClick={() => setWeather(w)}>
            {{ clear: "Pogodnie", fog: "Mgła", rain: "Deszcz", snow: "Śnieg" }[w]}
          </button>
        ))}
      </div>
      {loc && !loc.painted && <div className="location-note">{name} · plan osady</div>}
    </div>
  );
}

type Live = Props & { loc: LocationData; weather: Weather; fireflies: boolean };

function LocationScene(props: Live) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const siteLabels = useRef(new Map<string, HTMLButtonElement>());
  const { loc } = props;
  const sites = useMemo(() => resourceSites(props.engine, props.state.player, loc.place).map((site) => ({
    ...site, key: site.resource ?? "survey",
    point: resourcePoint(loc, site.resource, props.data.content.resources.findIndex((entry) => entry.id === site.resource)),
  })), [loc, props.engine, props.state, props.data.content.resources]);
  const live = useRef({ ...props, sites });
  live.current = { ...props, sites };
  const tracks = useMemo(() => loc.routes.map((r) => new Track(r.path)), [loc]);
  const tags = useRef<HTMLDivElement>(null);
  const centreName = props.data.world.settlements.find((s) => s.id === loc.place)?.name ?? loc.place;

  useEffect(() => {
    const el = host.current!;
    const app = new Application();
    let destroyed = false, started = false;
    const cleanups: (() => void)[] = [];
    (async () => {
      // WebGL: the wind and water shaders are written in GLSL.
      await app.init({ preference: "webgl", resizeTo: el, background: "#1b140d", antialias: true, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio || 1) });
      if (destroyed) { app.destroy(true); return; }
      started = true;
      el.appendChild(app.canvas);
      // The zone's colours over everything on the canvas, soldiers too (atmosphere.ts).
      const mood = moodOf(props.data, loc.place);
      if (mood) app.canvas.style.filter = GRADE[mood];
      const [pw, ph] = loc.px;
      const mapImage = await image(loc.map);
      // A layer is either its own picture or a mask that cuts its colours out of the map.
      const layer = async (url: string) => {
        const img = await image(url);
        return texture(loc.maskLayers ? cutOut(mapImage, img) : img);
      };
      const [mapTex, canopyTex, waterTex, walk, fx] = await Promise.all([texture(mapImage), loc.canopy ? layer(loc.canopy) : null, loc.water ? layer(loc.water) : null, loc.walk ? pixels(loc.walk) : null, loc.fx ? placeFx(loc.fx) : ({} as PlaceFx)]);
      const groundAt = (x: number, y: number) => {
        if (!walk) return 170;
        const wx = Math.floor((x / pw) * walk.width), wy = Math.floor((y / ph) * walk.height);
        return wx >= 0 && wy >= 0 && wx < walk.width && wy < walk.height ? walk.data[(wy * walk.width + wx) * 4] : 0;
      };
      if (destroyed) return;
      let grid = new WalkGrid(loc.px, groundAt);
      const troops = troopsOf(props.data, loc.place);
      const points0 = loc.routes.map((r) => new Track(r.path)).map((t) => t.at(t.length * 0.22).p);
      // Scouts visit every place that yields something first, then the rest of the region.
      const deposits = [...Object.values(loc.resourceAnchors ?? {}), ...props.engine.deposits(loc.place).map(({ resource }) =>
        resourcePoint(loc, resource, props.data.content.resources.findIndex((entry) => entry.id === resource)))];
      const tour = pointsOfInterest(grid, loc.px, loc.centre, [...deposits, ...points0], 10);

      // --- World (picture pixels) ---
      const world = new Container();
      app.stage.addChild(world);
      const base = new Sprite(mapTex);
      base.width = pw; base.height = ph;
      world.addChild(base);
      const shaders = [] as ReturnType<typeof windFilter>[];
      if (waterTex) {
        // Only the water, cut out of the painting: ripples, swells and glints (effects.ts).
        const water = new Sprite(waterTex);
        water.width = pw; water.height = ph;
        const f = waterFilter();
        shaders.push(f);
        water.filters = [f];
        water.filterArea = app.screen; // filter only what is on screen (zoomed in, the sprite is huge)
        world.addChild(water);
      }
      const points = new PointEffects(fx);
      world.addChild(points.under);
      // Villagers (people.ts): only on painted places that list them in fx.json.
      const people = fx.people;
      const spriteBase = `${import.meta.env.BASE_URL}maps2d/`;
      const sheets = people ? await loadPeople(spriteBase) : null;
      if (destroyed) return;
      const villagers = sheets && people
        ? new Villagers(sheets, tracks, people, people.shelters ?? fx.chimneys ?? [], loc.centre, ([x, y]) => groundAt(x, y) > 0)
        : null;
      if (villagers) world.addChild(villagers.layer);
      const units = new Graphics();
      const armies = new ArmySprites();
      const banners = new Graphics();
      cleanups.push(() => armies.dispose());
      // Rings and building sites lie on the ground, under the men.
      const ground = new Graphics();
      // The realm's buildings stand on the ground, the men walk before them.
      const settlement = new SettlementLayer(`${spriteBase}buildings/`);
      cleanups.push(() => settlement.dispose());
      let built: Settlement | undefined, builtKey = "";
      world.addChild(settlement.layer, ground, units, armies.layer, banners);
      if (canopyTex) {
        // Tree crowns swaying in the wind, crown by crown (effects.ts).
        const canopy = new Sprite(canopyTex);
        canopy.width = pw; canopy.height = ph;
        // Single trees found in the crowns (same size as the picture), so each sways on its own.
        const f = windFilter(treeMap(await pixels(loc.canopy!, loc.px)), [pw, ph]);
        if (destroyed) return;
        shaders.push(f);
        canopy.filters = [f];
        canopy.filterArea = app.screen;
        world.addChild(canopy);
      }
      world.addChild(points.over);
      // Your own men are drawn over the trees and fade under them; strangers stay hidden beneath.
      const overGround = new Graphics(), overMen = new Container(), lights = new Graphics(), effects = new Graphics();
      // Lanterns and search rings add light, so they read on dark woods and bright fields alike.
      lights.blendMode = "add";
      world.addChild(overGround, overMen, lights, effects);
      const glow = new Graphics();
      glow.blendMode = "add";
      world.addChild(glow);
      const fog = new TilingSprite({ texture: fogTexture(), width: pw, height: ph });
      const fog2 = new TilingSprite({ texture: fogTexture(), width: pw, height: ph });
      fog2.tileScale.set(1.7);
      world.addChild(fog, fog2);
      // Cloud shadows or mist over the zone, and Westfall's dust.
      const tiles = new Map<string, Texture>();
      const sheets2 = (mood ? drifts(mood, 0, pw) : []).map((d) => {
        let tile = tiles.get(d.kind);
        if (!tile) tiles.set(d.kind, (tile = Texture.from(d.kind === "mist" ? mistTile() : shadowTile())));
        const sheet = new TilingSprite({ texture: tile, width: pw, height: ph });
        sheet.tileScale.set(d.scale);
        sheet.alpha = d.alpha;
        world.addChild(sheet);
        return sheet;
      });
      const dustLayer = new Container();
      world.addChild(dustLayer);
      const flock = new Graphics();
      world.addChild(flock);
      const dustTex = mood === "westfall" ? Texture.from(dustTile()) : null;
      const motes: Sprite[] = [];

      // --- Screen (weather) ---
      const tint = new Graphics();
      const sky = new Graphics();
      app.stage.addChild(tint, sky);
      const drops = Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6 }));
      const flies = Array.from({ length: props.fireflies ? 70 : 0 }, () => ({ x: Math.random() * pw, y: Math.random() * ph, a: Math.random() * 6.28, t: Math.random() * 10 }));

      // Fit the whole painting on entry; keep the pointer anchored when zooming in.
      const cam = { s: 1, x: 0, y: 0 };
      let zoom = 1;
      const fitScale = () => Math.min(app.screen.width / pw, app.screen.height / ph);
      const clampAxis = (offset: number, image: number, screen: number) =>
        image <= screen ? (screen - image) / 2 : Math.max(screen - image, Math.min(0, offset));
      const clamp = () => {
        cam.s = fitScale() * zoom;
        cam.x = clampAxis(cam.x, pw * cam.s, app.screen.width);
        cam.y = clampAxis(cam.y, ph * cam.s, app.screen.height);
      };
      clamp();
      let outTicks = 0;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const atMin = zoom === 1;
        if (e.deltaY > 0 && atMin) {
          if (++outTicks >= 4) live.current.onZoomOut();
          return;
        }
        outTicks = 0;
        const k = Math.exp(-e.deltaY * 0.0015);
        const wx = (mx - cam.x) / cam.s, wy = (my - cam.y) / cam.s;
        zoom = Math.max(1, Math.min(4, zoom * k));
        clamp();
        cam.x = mx - wx * cam.s;
        cam.y = my - wy * cam.s;
        clamp();
      };
      // The left button frames units; the right or middle button (or a finger) moves the view.
      let drag: { button: number; x: number; y: number; cx: number; cy: number; moved: boolean; box: boolean; to: Vec2 } | null = null;
      let panned = false, orderOnRelease = false;
      const toWorld = (cx: number, cy: number): Vec2 => {
        const r = el.getBoundingClientRect();
        return [(cx - r.left - cam.x) / cam.s, (cy - r.top - cam.y) / cam.s];
      };
      const hits: { id: number; p: Vec2 }[] = [];
      const unitAt = (p: Vec2) => {
        let best: number | null = null, d = 14 / Math.min(cam.s, 1);
        for (const h of hits) {
          const dd = Math.hypot(h.p[0] - p[0], h.p[1] - p[1]);
          if (dd < d) { d = dd; best = h.id; }
        }
        return best;
      };
      const nearCentre = (p: Vec2) => Math.hypot(p[0] - loc.centre[0], p[1] - loc.centre[1]) < 120;
      const onButton = (event: Event) => event.target instanceof Element && !!event.target.closest("button");
      const onDown = (e: PointerEvent) => {
        panned = orderOnRelease = false;
        if (drag || e.button > 2 || onButton(e)) return;
        e.preventDefault(); // no text highlighting or autoscroll while dragging
        drag = { button: e.button, x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false, box: e.button === 0 && e.pointerType !== "touch", to: [e.clientX, e.clientY] };
      };
      const onMove = (e: PointerEvent) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        drag.to = [e.clientX, e.clientY];
        if (drag.moved && !drag.box) { cam.x = drag.cx + dx; cam.y = drag.cy + dy; clamp(); }
      };
      const onMap = ([x, y]: Vec2) => x >= 0 && x <= pw && y >= 0 && y <= ph;
      const onUp = (e: PointerEvent) => {
        if (!drag || e.button !== drag.button) return;
        const { button, moved, box, x, y } = drag;
        drag = null;
        if (button !== 0) {
          panned = moved;
          if (orderOnRelease && !moved) order(e);
          orderOnRelease = false;
          return;
        }
        if (moved) {
          if (!box) return;
          // Picks every one of your units with a man inside the frame; Shift adds them to those picked.
          const a = toWorld(Math.min(x, e.clientX), Math.min(y, e.clientY)), b = toWorld(Math.max(x, e.clientX), Math.max(y, e.clientY));
          const own = new Set(live.current.state.units.filter((q) => q.faction === live.current.state.player).map((q) => q.id));
          const inside = hits.filter((h) => own.has(h.id) && h.p[0] >= a[0] && h.p[0] <= b[0] && h.p[1] >= a[1] && h.p[1] <= b[1]).map((h) => h.id);
          live.current.onBoxSelectUnits?.([...new Set([...(e.shiftKey ? live.current.selectedUnits : []), ...inside])]);
          return;
        }
        const p = toWorld(e.clientX, e.clientY), u = unitAt(p), P = live.current;
        if (!onMap(p)) return;
        if (u != null && e.shiftKey) P.onSelectUnit?.(u, true);
        else if (u != null) P.onSelectUnit?.(P.selectedUnits.includes(u) ? null : u);
        else if (nearCentre(p)) P.onSelectCity?.(loc.place);
        else P.onSelectUnit?.(null);
      };
      const onCtx = (e: MouseEvent) => {
        if (onButton(e)) return;
        e.preventDefault();
        // Some systems ask for the menu as the button goes down: wait to see whether the view is dragged.
        if (e.buttons & 2) orderOnRelease = true;
        else if (!panned) order(e);
        panned = false;
      };
      const order = (e: MouseEvent) => {
        const p = toWorld(e.clientX, e.clientY), P = live.current;
        if (!onMap(p)) return;
        const u = unitAt(p);
        const own = (id: number) => P.state.units.find((q) => q.id === id && q.faction === P.state.player);
        // Picked units that stand in this place. Alt (or nobody picked) goes to the campaign orders.
        const here = e.altKey ? [] : P.selectedUnits.filter((id) => troops.squads.has(id) && own(id));
        const walk = () => troops.send(here, p, grid);
        if (u != null && !here.includes(u)) return P.onContext?.({ x: e.clientX, y: e.clientY, unit: u });
        // Scouts and builders choose from the list of what they can do here; soldiers just walk.
        if (here.some((id) => isParty(own(id)!))) P.onContext?.({ x: e.clientX, y: e.clientY, city: loc.place, here: walk });
        else if (here.length) walk();
        // Parties that are elsewhere or on the road get the list too, never an order at once.
        else P.onOrder?.(loc.place, { x: e.clientX, y: e.clientY, menu: P.selectedUnits.some((id) => { const q = own(id); return !!q && isParty(q); }) });
      };
      el.addEventListener("wheel", onWheel, { passive: false });
      el.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      el.addEventListener("contextmenu", onCtx);
      cleanups.push(() => {
        el.removeEventListener("wheel", onWheel);
        el.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        el.removeEventListener("contextmenu", onCtx);
      });

      /** Units on their way here: when they arrive they walk in rather than appear in camp. */
      const arrived = new Set<number>();
      // --- Every frame ---
      const frameBox = new Graphics();
      app.stage.addChild(frameBox);
      const chips = new Map<number, HTMLButtonElement>();
      cleanups.push(() => { for (const chip of chips.values()) chip.remove(); });
      const fades = new Map<string, number>();
      let time = 0;
      app.ticker.add((tk) => {
        const P = live.current;
        time += tk.deltaMS / 1000;
        const dt = Math.min(tk.deltaMS, 50) / 1000;
        clamp();
        world.scale.set(cam.s);
        world.position.set(cam.x, cam.y);
        for (const f of shaders) f.update(time, cam);
        if (mood) drifts(mood, time, pw).forEach((d, i) => sheets2[i].tilePosition.set(d.x, d.y));
        if (dustTex) {
          const puffs = dust(time, pw, ph);
          while (motes.length < puffs.length) { const s = new Sprite(dustTex); s.anchor.set(0.5); motes.push(dustLayer.addChild(s)); }
          motes.forEach((s, i) => {
            const q = puffs[i];
            s.visible = !!q;
            if (!q) return;
            s.position.set(q.x, q.y);
            s.width = s.height = q.r * 2;
            s.alpha = q.alpha;
          });
        }
        points.update(time, tk.deltaMS / 1000);

        const key = settlementKey(P.engine, loc.place, P.sites);
        if (key !== builtKey) {
          builtKey = key;
          built = planSettlement(P.engine, loc.place, P.sites, groundAt, loc.px, loc.centre, loc.resourceAnchors,
            loc.painted && P.engine.cityById.get(loc.place)?.kind === "capital");
          void settlement.show(built.pieces);
          // Nobody walks through the walls.
          const solid = built.pieces.filter((piece) => !piece.key.startsWith("wall:"));
          grid = new WalkGrid(loc.px, (x, y) => solid.some((piece) => Math.hypot(piece.at[0] - x, piece.at[1] - y) < piece.width * 0.32) ? 0 : groundAt(x, y));
        }
        /** Where a site lies: on clear ground, or the old spot if the map has none. */
        const siteAt = (site: { key: string; point: Vec2 }): Vec2 => built?.points.get(site.key) ?? site.point;

        // Birds, their shadows on the ground below them.
        flock.clear();
        for (const b of birds(time, pw, ph)) {
          const [x, y] = b.p, cos = Math.cos(b.dir), sin = Math.sin(b.dir);
          const span = 2.6 + 1.4 * Math.abs(b.wing), back = 1.2 + (1 - b.wing) * 1.1;
          const wings = (ox: number, oy: number) => flock
            .moveTo(x + ox - cos * back - sin * span, y + oy - sin * back + cos * span)
            .lineTo(x + ox + cos * 0.8, y + oy + sin * 0.8)
            .lineTo(x + ox - cos * back + sin * span, y + oy - sin * back - cos * span);
          wings(14, 22).stroke({ width: 1, color: 0x0b0f08, alpha: 0.22 });
          wings(0, 0).stroke({ width: 1.25, color: mood === "duskwood" ? 0x14161a : 0xf1ede2, alpha: 0.95 });
          flock.ellipse(x, y, 1, 0.8).fill({ color: mood === "duskwood" ? 0x14161a : 0xf1ede2 });
        }

        // Units.
        units.clear();
        banners.clear();
        ground.clear();
        overGround.clear();
        effects.clear();
        lights.clear();
        armies.beginFrame();
        hits.length = 0;
        const colors = new Map(P.data.scenario.factions.map((f) => [f.id, f.color]));
        const day = P.dayFraction(P.state.tick);
        const threats: Vec2[] = [];
        const placeOwner = P.state.cities[loc.place]?.owner;
        const here = new Set<number>(), tagged = new Set<number>();
        let touring: Squad | undefined;
        for (const unit of P.state.units) {
          if (unit.faction !== P.state.player && !P.seen.has(unit.at) && !(unit.leg && (P.seen.has(unit.leg.from) || P.seen.has(unit.leg.to)))) continue;
          const at = placeUnit(unit, loc, P.graph, P.data, day);
          if (!at) continue;
          const count = FIGURES[unit.kind] ?? 4;
          if (!at.parked) {
            const track = tracks[at.route];
            // The column walks towards the centre when arriving, away from it when leaving.
            const head = at.s * track.length;
            const dirSign = at.outbound ? -1 : 1;
            drawUnit(unit, Array.from({ length: count }, (_, k) => {
              const pos = track.at(head - dirSign * k * SPACING);
              const dir = pos.dir + (at.outbound ? Math.PI : 0), off = ((k % 2) - 0.5) * 9; // two files
              return { p: [pos.p[0] - Math.sin(dir) * off, pos.p[1] + Math.cos(dir) * off] as Vec2, dir };
            }), "walk", "w drodze");
            continue;
          }
          here.add(unit.id);
          const project = unit.kind === "builder" ? P.state.factions[unit.faction]?.projects.find(
            (entry) => entry.builder === unit.id && entry.city === loc.place && !entry.waitingForBuilder) : undefined;
          let task: Task = { type: "idle" };
          if (unit.survey) task = { type: "survey", points: tour };
          else if (project) {
            const resource = project.building && P.data.content.buildings.find((entry) => entry.id === project.building)?.resource;
            const site = resource ? P.sites.find((entry) => entry.resource === resource) : undefined;
            const at = site && siteAt(site);
            // Builders work at the foot of the house, not inside it.
            task = { type: "build", project: project.id, at: at ? [at[0], at[1] + 34] : [loc.centre[0] + 70, loc.centre[1] + 55] };
          }
          // A unit that has just marched in walks on from where its road ended.
          troops.squad(unit.id, count, grid, loc.centre, arrived.has(unit.id) ? loc.centre : undefined);
          const squad = troops.update(unit.id, dt, task, grid, loc.centre);
          let status = squad.doing === "walk" ? "idzie" : "czeka";
          if (unit.survey) {
            const percent = Math.round((1 - unit.survey.daysLeft / unit.survey.daysTotal) * 100);
            status = `zwiad ${percent}%`;
            if (unit.faction === P.state.player) touring = squad;
          } else if (project) status = `buduje ${Math.round((1 - project.daysLeft / project.daysTotal) * 100)}%`;
          if (project && squad.doing === "build") scaffold(squad.men.some((m) => grid.woods(m.p)) ? overGround : ground, squad.goal, 1 - project.daysLeft / project.daysTotal);
          drawUnit(unit, squad.men, squad.doing, status);
        }
        arrived.clear();
        for (const unit of P.state.units) if (unit.leg && unit.leg.to === loc.place) arrived.add(unit.id);
        troops.keep(here);

        // While scouts survey: the points they have to visit.
        if (touring) tour.forEach((p, i) => interest(effects, p, time, i === touring!.stop && !touring!.order, i < touring!.stop));
        // Where your picked units are heading.
        for (const id of P.selectedUnits) {
          const squad = troops.squads.get(id);
          if (!squad || squad.doing !== "walk") continue;
          const [x, y] = squad.goal, r = 9 + Math.sin(time * 6) * 2;
          effects.ellipse(x, y, r, r * 0.7).stroke({ width: 2, color: 0xfff0a1 });
          effects.moveTo(x, y).lineTo(x, y - 14).stroke({ width: 1.6, color: 0x2a1a0a });
          effects.poly([x, y - 14, x + 9, y - 11.5, x, y - 9]).fill({ color: 0xfff0a1 });
        }

        function drawUnit(unit: Unit, men: { p: Vec2; dir: number; path?: Vec2[]; wait?: number }[], doing: Squad["doing"], status: string) {
          const { kind } = unit;
          const n = men.length;
          const party = kind === "scout" || kind === "builder";
          const size = figureScale(loc);
          const color = colors.get(unit.faction) ?? "#b98c65";
          const mine = unit.faction === P.state.player;
          const selected = P.selectedUnits.includes(unit.id);
          const ringColor = mine ? 0x58e06a : Number.parseInt(color.slice(1), 16);
          const still: Gait = doing === "build" ? "work" : doing === "search" ? "search" : "idle";
          const into = mine ? overMen : armies.layer;
          let sx = 0, sy = 0, top = Infinity;
          for (let k = 0; k < n; k++) {
            const { p, dir, path, wait = 0 } = men[k], [x, y] = p;
            // Marching columns have no path of their own; a standing man walks only while he has one.
            const gait: Gait = (path ? path.length && wait <= 0 : doing === "walk") ? "walk" : still;
            const key = `${unit.id}:${k}`;
            const fade = (fades.get(key) ?? 1) + ((mine && grid.woods(p) ? UNDER_TREE : 1) - (fades.get(key) ?? 1)) * Math.min(1, dt * 8);
            fades.set(key, fade);
            footRing(mine ? overGround : ground, p, ringColor, selected);
            if (party) {
              const role = partyRoles[kind][k];
              const kit = role === "archer" ? "arc" : role === "mage" ? "mag" : role === "healer" ? "priest" : "inf";
              armies.draw(key, partySheets[role], kit, color, p, dir, gait, time, into, fade, size);
            } else if (kind === "settlers") {
              // Plain folk on the road: the militia painting, as for the builders.
              armies.draw(key, partySheets[partyRoles.builder[k % partyRoles.builder.length]], "inf", color, p, dir, gait, time, into, fade, size);
            } else {
              const slot = companyAt(unit.companies?.map((id, i) => ({ id, i })) ?? [], k, n);
              const company = slot && P.engine.war.company(slot.id, unit.companyLevels?.[slot.i] ?? 1);
              armies.draw(key, company ? sheetOf(company) : "bandit", company ? kindOf(company) : "inf", color, p, dir, gait, time, into, fade, size);
            }
            if (unit.survey && !unit.leg) lantern(lights, p, dir, time, k);
            if (doing === "build") hammering(effects, p, dir, time, k);
            if (k === 0 && (kind === "army" || kind === "raiders")) banner(mine ? effects : banners, x, y, color);
            if (k === 0 && kind === "settlers") wagon(mine ? overGround : units, x, y, color, size * 2);
            sx += x; sy += y; top = Math.min(top, y);
          }
          const c: Vec2 = [sx / n, sy / n];
          for (const man of men) hits.push({ id: unit.id, p: man.p });
          if (unit.survey && !unit.leg) searchPulse(lights, c, time);
          // Villagers run from fighting men who are not their lord's (in a place nobody holds:
          // from everyone but the player's).
          if ((kind === "army" || kind === "raiders") && unit.faction !== placeOwner && (placeOwner || unit.faction !== P.state.player)) threats.push(c);
          // A name plate over your own units, so they are found at once. Strangers under trees get none.
          if (!mine) return;
          let chip = chips.get(unit.id);
          if (!chip) {
            chip = document.createElement("button");
            chip.type = "button";
            chip.className = "location-unit";
            chip.addEventListener("click", (e) => live.current.onSelectUnit?.(unit.id, e.shiftKey));
            chip.append(document.createElement("strong"), document.createElement("small"));
            tags.current?.append(chip);
            chips.set(unit.id, chip);
          }
          tagged.add(unit.id);
          chip.classList.toggle("selected", selected);
          if (chip.firstChild!.textContent !== unit.name) chip.firstChild!.textContent = unit.name;
          if (chip.lastChild!.textContent !== status) chip.lastChild!.textContent = status;
          const px = cam.x + c[0] * cam.s, at = cam.y + (top - 22) * cam.s, py = Math.max(38, at);
          // At the top edge the plate stays inside the picture; off screen it goes away with its unit.
          chip.style.visibility = px >= 0 && px <= app.screen.width && at >= -20 && at <= app.screen.height ? "visible" : "hidden";
          chip.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
        }
        armies.endFrame();
        for (const [id, chip] of chips) if (!tagged.has(id)) { chip.remove(); chips.delete(id); }
        frameBox.clear();
        if (drag?.box && drag.moved) {
          const r = el.getBoundingClientRect();
          frameBox.rect(Math.min(drag.x, drag.to[0]) - r.left, Math.min(drag.y, drag.to[1]) - r.top, Math.abs(drag.to[0] - drag.x), Math.abs(drag.to[1] - drag.y))
            .fill({ color: 0x58e06a, alpha: 0.12 }).stroke({ width: 1.5, color: 0x58e06a });
        }
        villagers?.update(time, tk.deltaMS / 1000, threats);

        // Fireflies.
        glow.clear();
        for (const f of flies) {
          f.a += (Math.random() - 0.5) * 0.3;
          f.x = (f.x + Math.cos(f.a) * 0.35 + pw) % pw;
          f.y = (f.y + Math.sin(f.a) * 0.35 + ph) % ph;
          const on = Math.max(0, Math.sin(time * 1.6 + f.t * 3));
          glow.circle(f.x, f.y, 6).fill({ color: 0xc8ff6a, alpha: 0.12 * on });
          glow.circle(f.x, f.y, 1.6).fill({ color: 0xf4ffb0, alpha: 0.9 * on });
        }

        // Weather.
        const w = P.weather;
        fog.visible = fog2.visible = w === "fog" || w === "rain";
        fog.alpha = w === "fog" ? 0.55 : 0.25;
        fog2.alpha = w === "fog" ? 0.35 : 0.15;
        fog.tilePosition.set(time * 6, time * 2);
        fog2.tilePosition.set(-time * 4, time * 3);
        const W = app.screen.width, H = app.screen.height;
        tint.clear();
        if (w === "rain") tint.rect(0, 0, W, H).fill({ color: 0x1a2430, alpha: 0.22 });
        if (w === "snow") tint.rect(0, 0, W, H).fill({ color: 0xe8f0ff, alpha: 0.12 });
        sky.clear();
        if (w === "rain" || w === "snow") {
          const dt = tk.deltaMS / 1000;
          for (const d of drops) {
            if (w === "rain") { d.y += d.v * dt * 1.6; d.x += d.v * dt * 0.25; }
            else { d.y += d.v * dt * 0.09; d.x += Math.sin(time + d.v * 9) * dt * 0.02; }
            if (d.y > 1) { d.y -= 1; d.x = Math.random(); }
            d.x = (d.x + 1) % 1;
            const x = d.x * W, y = d.y * H;
            if (w === "rain") sky.moveTo(x, y).lineTo(x - 3, y - 16 * d.v);
            else sky.circle(x, y, 1 + d.v * 1.4);
          }
          if (w === "rain") sky.stroke({ width: 1, color: 0xb8c8e0, alpha: 0.45 });
          else sky.fill({ color: 0xffffff, alpha: 0.85 });
        }

        for (const site of P.sites) {
          const marker = siteLabels.current.get(site.key);
          if (!marker) continue;
          const [px, py] = siteAt(site);
          const x = cam.x + px * cam.s, y = cam.y + (py - (built?.lift.get(site.key) ?? 0)) * cam.s;
          marker.style.visibility = x >= 0 && x <= W && y >= 0 && y <= H ? "visible" : "hidden";
          marker.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        }

        // Signposts and the place's name follow the picture.
        // Each sign stands where its road first comes into the part of the screen the side panels leave free.
        const safe = { l: Math.min(90, W * 0.24), r: W - Math.min(90, W * 0.24), t: 18, b: H - 20 };
        const placedSigns: Vec2[] = [];
        for (const [key, node] of labels.current) {
          let sx: number, sy: number;
          if (key === "centre") { sx = cam.x + loc.centre[0] * cam.s; sy = cam.y + (loc.centre[1] - 84) * cam.s; }
          else {
            const t = tracks[Number(key)];
            let found: Vec2 | null = null;
            for (let d = 0; d < t.length && !found; d += 8) {
              const q = t.at(d).p, x = cam.x + q[0] * cam.s, y = cam.y + q[1] * cam.s;
              if (x > safe.l && x < safe.r && y > safe.t && y < safe.b) found = [x, y];
            }
            node.style.visibility = found ? "visible" : "hidden";
            if (!found) continue;
            [sx, sy] = found;
          }
          // Two roads leaving together: keep their signs apart.
          for (const q of placedSigns) if (Math.abs(q[0] - sx) < 150 && Math.abs(q[1] - sy) < 26) sy = q[1] + 28;
          if (key !== "centre") placedSigns.push([sx, sy]);
          node.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -50%)`;
        }
      });
    })();
    return () => {
      destroyed = true;
      cleanups.forEach((f) => f());
      if (started) app.destroy(true, { children: true, texture: true });
    };
  }, [loc, tracks]);

  const monsters = useMemo(() => livingFoes(foesOf(props.data.content), props.state.wilds, props.data.content.spoils?.rules)
    .filter((m) => m.city === loc.place && props.seen.has(m.city)), [props.data, props.state, props.seen, loc.place]);
  const owner = props.state.cities[loc.place]?.owner;
  const ownerName = owner ? props.engine.diplomacy.knownName(props.state.player, owner) : undefined;
  return (
    <div className="location-scene" ref={host}>
      {props.selectedUnits.some((id) => props.state.units.some((u) => u.id === id && u.faction === props.state.player && u.at === loc.place && !u.leg)) && (
        <div className="location-hint">Prawy klik: opcje (armie od razu idą) · Przeciągnij lewym: zaznacz kilka · prawym: przesuń widok · Alt + prawy klik: rozkazy kampanii</div>
      )}
      <div className="location-labels">
        <div ref={tags} />
        <div className="location-centre" ref={(n) => { if (n) labels.current.set("centre", n); else labels.current.delete("centre"); }}>
          <strong>{centreName}</strong>
          {ownerName && <small>{ownerName}</small>}
          {monsters.map((m) => <span key={m.id} className={`location-monster${m.hostile ? " hostile" : ""}`}>{isElder(m) ? "♛" : m.pack ? "⚔" : m.hostile ? "☠" : "◆"} {m.name}</span>)}
        </div>
        {sites.map((site) => {
          const label = [site.name, site.amount === undefined ? "" : `+${site.amount}`, site.building?.name,
            resourceStatus[site.status], site.progress === undefined ? "" : `${site.progress}%`].filter(Boolean).join(" · ");
          const open = (x: number, y: number) => props.onContext?.({ city: loc.place, site: { resource: site.resource }, x, y });
          return (
            <button type="button" className="location-resource" data-status={site.status} key={site.key}
              aria-label={label} title={label}
              ref={(node) => { if (node) siteLabels.current.set(site.key, node); else siteLabels.current.delete(site.key); }}
              onClick={(event) => {
                const { left, bottom } = event.currentTarget.getBoundingClientRect();
                open(left, bottom);
              }}
              onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); open(event.clientX, event.clientY); }}>
              <span className="location-resource-icon"><Icon name={site.icon} size={22} /></span>
              <span className="location-resource-label">
                <strong>{site.amount === undefined ? site.name : `+${site.amount}`}</strong>
                {site.building && <small>{site.building.name}</small>}
              </span>
              {site.progress !== undefined && <>
                <Icon name="gear" size={13} />
                <span aria-hidden="true" className="location-resource-progress" style={{ width: `${site.progress}%` }} />
              </>}
            </button>
          );
        })}
        {loc.routes.map((r, i) => loc.routes.findIndex((x) => x.toId === r.toId) === i && (
          <button key={i} type="button" className="location-sign"
            title={`Idź do: ${r.to} · prawy klik otwiera rozkazy`}
            ref={(n) => { if (n) labels.current.set(String(i), n); else labels.current.delete(String(i)); }}
            onClick={() => props.onPlace(r.toId)}
            onContextMenu={(e) => {
              e.preventDefault(); e.stopPropagation();
              // With scouts or builders picked, a sign offers the list too instead of sending them off at once.
              const menu = props.state.units.some((u) => isParty(u) && props.selectedUnits.includes(u.id));
              props.onOrder?.(r.toId, { x: e.clientX, y: e.clientY, menu });
            }}>
            ➜ {r.to}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The covered wagon a settler caravan travels with. */
function wagon(g: Graphics, x: number, y: number, color: string, f: number) {
  g.ellipse(x + 2 * f, y + 4 * f, 9 * f, 4 * f).fill({ color: 0x000000, alpha: 0.3 });
  for (const dx of [-5, 5]) g.circle(x + dx * f, y + 3 * f, 2.6 * f).fill({ color: 0x3a2614 }).stroke({ width: 1, color: 0x1a120a });
  g.rect(x - 8 * f, y - 1 * f, 16 * f, 4 * f).fill({ color: 0x8a5a2c }).stroke({ width: 1, color: 0x1a120a });
  g.roundRect(x - 7 * f, y - 8 * f, 14 * f, 8 * f, 4 * f).fill({ color: 0xe8dcc0 }).stroke({ width: 1, color: 0x1a120a });
  g.rect(x - 1.5 * f, y - 8 * f, 3 * f, 8 * f).fill({ color });
}

/** The standard carried at the head of a column, in the faction colour. */
function banner(g: Graphics, x: number, y: number, color: string) {
  g.moveTo(x, y).lineTo(x, y - 12).stroke({ width: 1.1, color: 0x2a1a0a });
  g.poly([x, y - 12, x + 7, y - 10, x, y - 7.5]).fill({ color }).stroke({ width: 0.8, color: 0x1a120a });
}

/** An image's pixels (for the walk map). */
async function pixels(url: string, size?: Vec2): Promise<ImageData> {
  const img = await image(url);
  const c = document.createElement("canvas");
  [c.width, c.height] = size ?? [img.width, img.height];
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}

async function image(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return img;
}

/** The map's colours where the mask is, clear elsewhere. */
function cutOut(map: HTMLImageElement, mask: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = map.width; c.height = map.height;
  const g = c.getContext("2d")!;
  g.drawImage(mask, 0, 0, c.width, c.height);
  g.globalCompositeOperation = "source-in";
  g.drawImage(map, 0, 0);
  return c;
}

/** Mipmapped, so a large map seen whole does not turn grainy. */
function texture(resource: HTMLImageElement | HTMLCanvasElement): Texture {
  return new Texture({ source: new ImageSource({ resource, autoGenerateMipmaps: true, scaleMode: "linear", mipmapFilter: "linear" }) });
}

/** The place's chimneys, fires and fountains; none if it has no fx.json yet. */
async function placeFx(url: string): Promise<PlaceFx> {
  try {
    const res = await fetch(url);
    if (res.ok && res.headers.get("content-type")?.includes("json")) return await res.json() as PlaceFx;
  } catch { /* no effects */ }
  return {};
}

/** Soft white blotches for drifting fog (tileable enough when scrolled slowly). */
function fogTexture(): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * 512, y = Math.random() * 512, r = 40 + Math.random() * 110;
    for (const [dx, dy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      grad.addColorStop(0, "rgba(220,228,235,0.22)");
      grad.addColorStop(1, "rgba(220,228,235,0)");
      g.fillStyle = grad;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  return Texture.from(c);
}

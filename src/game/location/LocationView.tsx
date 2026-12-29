/**
 * The 2D location map: what opens when the player enters a subregion (replaces the old 3D scene).
 *
 * One place up close, painted (Arek's image cut into layers by tools/maps2d/layers.py) or, until it
 * has a painting, its drawn plan. Layers, bottom to top: the picture, rippling water, fire glow and
 * fountains, soldiers walking the traced roads, the tree crowns swaying in the wind (soldiers hide
 * under them; the player's own stay visible as faint outlines), chimney smoke, fireflies, fog, rain
 * or snow. Wind, water, smoke and fire are in effects.ts. Signposts at the road ends lead to
 * the neighbouring places. PixiJS 8 draws it; the simulation is untouched.
 */
import { Application, Container, Graphics, ImageSource, Sprite, Texture, TilingSprite } from "pixi.js";
import { birds } from "./birds";
import { PointEffects, waterFilter, windFilter, type PlaceFx } from "./effects";
import { treeMap } from "./treeMap";
import { drifts, dust, dustTile, GRADE, mistTile, moodOf, shadowTile } from "../atmosphere";
import { loadPeople, Villagers } from "./people";
import { loadPartySprites } from "./partySprites";
import { partyRoles, type PartyMotion } from "./partySpriteFormat";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameData, Id, RegionDef, Vec2 } from "../../core/data/types";
import { foesOf, isElder, livingFoes } from "../../core/data/spoils";
import type { CityGraph } from "../../core/geo/cityGraph";
import type { GameState, Unit } from "../../core/sim/state";
import type { MapMenu } from "../map/MapView";
import { loadLocation, Track, type LocationData } from "./locationData";
import { placeUnit } from "./march";
import type { Engine } from "../../core/sim/engine";
import { Icon } from "../ui/Icon";
import { resourcePoint, resourceSites, resourceStatus } from "./resourceSites";
import { workTrack } from "./workTrack";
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
  dayFraction: () => number;
  selectedUnits: number[];
  onPlace: (id: Id) => void;
  onSelectCity?: (id: Id) => void;
  onOrder?: (city: Id, at: { x: number; y: number }) => void;
  onSelectUnit?: (id: number | null) => void;
  onContext?: (menu: MapMenu) => void;
  onZoomOut: () => void;
}

/** How many figures a unit shows on the location map. */
const FIGURES: Record<string, number> = { army: 14, raiders: 7, scout: partyRoles.scout.length, builder: partyRoles.builder.length };
const SPACING = 11;
/** Figure size in picture pixels: larger than true scale, so single soldiers read at a glance. */
const FIG = 1.7;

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
      const underTrees = (x: number, y: number) => groundAt(x, y) > 200;
      if (destroyed) return;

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
      const [sheets, parties] = await Promise.all([people ? loadPeople(spriteBase) : null, loadPartySprites(spriteBase)]);
      if (destroyed) { parties.dispose(); return; }
      cleanups.push(() => parties.dispose());
      const villagers = sheets && people
        ? new Villagers(sheets, tracks, people, people.shelters ?? fx.chimneys ?? [], loc.centre, ([x, y]) => groundAt(x, y) > 0)
        : null;
      if (villagers) world.addChild(villagers.layer);
      const units = new Graphics();
      world.addChild(units, parties.layer);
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
      const ghosts = new Graphics();
      ghosts.alpha = 0.55;
      world.addChild(ghosts);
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
      let drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
      const toWorld = (cx: number, cy: number): Vec2 => {
        const r = el.getBoundingClientRect();
        return [(cx - r.left - cam.x) / cam.s, (cy - r.top - cam.y) / cam.s];
      };
      const hits: { id: number; p: Vec2 }[] = [];
      const unitAt = (p: Vec2) => {
        let best: number | null = null, d = 16 / Math.min(cam.s, 1.5);
        for (const h of hits) {
          const dd = Math.hypot(h.p[0] - p[0], h.p[1] - p[1]);
          if (dd < d) { d = dd; best = h.id; }
        }
        return best;
      };
      const nearCentre = (p: Vec2) => Math.hypot(p[0] - loc.centre[0], p[1] - loc.centre[1]) < 120;
      const onButton = (event: Event) => event.target instanceof Element && !!event.target.closest("button");
      const onDown = (e: PointerEvent) => {
        if (e.button === 0 && !onButton(e)) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      };
      const onMove = (e: PointerEvent) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.moved) { cam.x = drag.cx + dx; cam.y = drag.cy + dy; clamp(); }
      };
      const onMap = ([x, y]: Vec2) => x >= 0 && x <= pw && y >= 0 && y <= ph;
      const onUp = (e: PointerEvent) => {
        if (!drag || e.button !== 0) return;
        const moved = drag.moved;
        drag = null;
        if (moved) return;
        const p = toWorld(e.clientX, e.clientY), u = unitAt(p), P = live.current;
        if (!onMap(p)) return;
        if (u != null) P.onSelectUnit?.(P.selectedUnits.includes(u) ? null : u);
        else if (nearCentre(p)) P.onSelectCity?.(loc.place);
        else P.onSelectUnit?.(null);
      };
      const onCtx = (e: MouseEvent) => {
        if (onButton(e)) return;
        e.preventDefault();
        const p = toWorld(e.clientX, e.clientY), P = live.current;
        if (!onMap(p)) return;
        const u = unitAt(p);
        if (u != null) P.onContext?.({ x: e.clientX, y: e.clientY, unit: u });
        else P.onOrder?.(loc.place, { x: e.clientX, y: e.clientY });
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

      // --- Every frame ---
      const walks = new Map<number, { key: string; track: Track; distance: number }>();
      let time = 0;
      app.ticker.add((tk) => {
        const P = live.current;
        time += tk.deltaMS / 1000;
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

        // Soldiers.
        units.clear();
        parties.beginFrame();
        ghosts.clear();
        hits.length = 0;
        const colors = new Map(P.data.scenario.factions.map((f) => [f.id, f.color]));
        const day = P.dayFraction();
        const parked: Unit[] = [];
        const threats: Vec2[] = [];
        const placeOwner = P.state.cities[loc.place]?.owner;
        for (const unit of P.state.units) {
          if (unit.faction !== P.state.player && !P.seen.has(unit.at) && !(unit.leg && (P.seen.has(unit.leg.from) || P.seen.has(unit.leg.to)))) continue;
          const at = placeUnit(unit, loc, P.graph, P.data, day);
          if (!at) continue;
          if (at.parked) { parked.push(unit); continue; }
          const track = tracks[at.route];
          // The column walks towards the centre when arriving, away from it when leaving.
          const head = at.s * track.length;
          const dirSign = at.outbound ? -1 : 1;
          drawColumn(unit, "walk", (k) => {
            const pos = track.at(head - dirSign * k * SPACING);
            return { p: pos.p, dir: pos.dir + (at.outbound ? Math.PI : 0) };
          });
        }
        const stillHere = new Set<number>();
        // Local parties walk from town to the artwork coordinates of their survey or project.
        parked.forEach((unit, i) => {
          const a = i * Math.PI * 2 / parked.length + 0.6, r = 55 + (i % 2) * 20;
          const start: Vec2 = [loc.centre[0] + Math.cos(a) * r, loc.centre[1] + Math.sin(a) * r];
          const project = unit.kind === "builder" ? P.state.factions[unit.faction]?.projects.find(
            (entry) => entry.builder === unit.id && entry.city === loc.place && !entry.waitingForBuilder) : undefined;
          const resource = project?.building && P.data.content.buildings.find((entry) => entry.id === project.building)?.resource;
          const site = resource && P.sites.find((entry) => entry.resource === resource);
          let approach = walks.get(unit.id);
          const target = site ? site.point : unit.kind === "scout" ? resourcePoint(loc, undefined, 0) : approach ? start : undefined;
          const motion = unit.kind === "scout" ? "observe" : project ? "build" : "plan";
          if (!target) {
            drawColumn(unit, motion, (k) => ({
              p: [start[0] + ((k % 4) - 1.5) * SPACING, start[1] + (Math.floor(k / 4) - 1.5) * SPACING],
              dir: Math.PI / 2,
            }));
            return;
          }
          stillHere.add(unit.id);
          const key = site && project ? String(project.id) : unit.kind === "scout" ? "survey" : "return";
          if (!approach || approach.key !== key) {
            const from = approach ? approach.track.at(approach.distance).p : start;
            approach = { key, track: workTrack(from, target, [pw, ph], walk ? groundAt : undefined), distance: 0 };
            walks.set(unit.id, approach);
          }
          const { track } = approach;
          approach.distance = Math.min(track.length, approach.distance + Math.min(tk.deltaMS, 50) * Math.max(32, track.length / 2.8) / 1000);
          const distance = approach.distance;
          const { p, dir } = track.at(distance);
          const moving = distance < track.length;
          drawColumn(unit, moving ? "walk" : motion, (k) => {
            if (moving) return track.at(distance - k * 5);
            const angle = k * Math.PI * 2 / (FIGURES[unit.kind] ?? 4);
            return { p: [p[0] + Math.cos(angle) * 11, p[1] + Math.sin(angle) * 9], dir: dir + angle };
          });
        });
        for (const id of walks.keys()) if (!stillHere.has(id)) walks.delete(id);
        function drawColumn(unit: Unit, motion: PartyMotion, slot: (k: number) => { p: Vec2; dir: number }) {
          const { kind } = unit;
          const n = FIGURES[kind] ?? 4;
          const party = kind === "scout" || kind === "builder";
          const color = colors.get(unit.faction) ?? "#b98c65";
          const mine = unit.faction === P.state.player;
          const selected = P.selectedUnits.includes(unit.id);
          let sx = 0, sy = 0;
          for (let k = 0; k < n; k++) {
            const { p, dir } = slot(k);
            const off = ((k % 2) - 0.5) * 7; // two files
            const x = p[0] - Math.sin(dir) * off, y = p[1] + Math.cos(dir) * off;
            const bob = Math.sin(time * 9 + k * 1.7) * 0.5;
            if (party && parties.draw(kind, unit.id, k, x, y, dir, motion, time)) {
              units.ellipse(x + 1, y + 1, 2.9, 1.8).fill({ color: 0x261d11, alpha: 0.24 });
            } else figure(units, x, y + bob, dir, color, kind);
            if (mine && underTrees(x, y)) ghosts.circle(x, y, 2.8 * FIG).stroke({ width: 1.2, color: selected ? 0xfff0a1 : 0xffffff });
            if (k === 0 && (kind === "army" || kind === "raiders")) banner(units, x, y, color);
            sx += x; sy += y;
          }
          const c: Vec2 = [sx / n, sy / n];
          hits.push({ id: unit.id, p: c });
          // Villagers run from fighting men who are not their lord's (in a place nobody holds:
          // from everyone but the player's).
          if ((kind === "army" || kind === "raiders") && unit.faction !== placeOwner && (placeOwner || unit.faction !== P.state.player)) threats.push(c);
          if (selected) ghosts.ellipse(c[0], c[1], 26, 18).stroke({ width: 2, color: 0xfff0a1, alpha: 0.9 });
        }
        parties.endFrame();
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
          const x = cam.x + site.point[0] * cam.s, y = cam.y + site.point[1] * cam.s;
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
  const ownerName = props.data.scenario.factions.find((f) => f.id === owner)?.name;
  return (
    <div className="location-scene" ref={host}>
      <div className="location-labels">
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
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); props.onOrder?.(r.toId, { x: e.clientX, y: e.clientY }); }}>
            ➜ {r.to}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A soldier seen from above: shadow, shoulders in the faction colour, head, weapon. */
function figure(g: Graphics, x: number, y: number, dir: number, color: string, kind: string) {
  const c = Math.cos(dir) * FIG, s = Math.sin(dir) * FIG;
  const f = FIG;
  if (kind === "scout" || kind === "builder") {
    // Fallback when a sprite asset cannot be loaded.
    g.circle(x + 0.8 * f, y + 1.2 * f, 3 * f).fill({ color: 0x000000, alpha: 0.3 });
    g.circle(x, y, 3 * f).fill({ color }).stroke({ width: 1.2, color: 0x1a120a });
    g.circle(x, y, 1.4 * f).fill({ color: kind === "scout" ? 0x7fd08a : 0xf0b85a });
    return;
  }
  g.ellipse(x + 1.2 * f, y + 1.6 * f, 3.4 * f, 2.6 * f).fill({ color: 0x000000, alpha: 0.3 });
  // Shoulders across the heading, head, and a spear or tool held forward.
  g.ellipse(x, y, 3.1 * f, 3.1 * f).fill({ color: kind === "raiders" ? 0x6d4438 : color }).stroke({ width: 1, color: 0x1a120a });
  g.circle(x + c * 0.6, y + s * 0.6, 1.6 * f).fill({ color: kind === "scout" ? 0x3d644d : kind === "builder" ? 0xc09045 : 0xa4a8aa }).stroke({ width: 0.6, color: 0x1a120a });
  if (kind === "army" || kind === "raiders") g.moveTo(x - s * 2.4, y + c * 2.4).lineTo(x - s * 2.4 + c * 6, y + c * 2.4 + s * 6).stroke({ width: 1.1, color: 0x3a2a1a });
}

/** The standard carried at the head of a column, in the faction colour. */
function banner(g: Graphics, x: number, y: number, color: string) {
  g.moveTo(x, y).lineTo(x, y - 16).stroke({ width: 1.4, color: 0x2a1a0a });
  g.poly([x, y - 16, x + 10, y - 13.5, x, y - 10]).fill({ color }).stroke({ width: 0.8, color: 0x1a120a });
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

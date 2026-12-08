/**
 * The 2D location map: what opens when the player enters a subregion (replaces the old 3D scene).
 *
 * One place up close, painted (Arek's image cut into layers by tools/maps2d/layers.py) or, until it
 * has a painting, its drawn plan. Layers, bottom to top: the picture, rippling water, soldiers walking
 * the traced roads, the tree crowns swaying in the wind (soldiers hide under them; the player's own
 * stay visible as faint outlines), fireflies, fog, rain or snow. Signposts at the road ends lead to
 * the neighbouring places. PixiJS 8 draws it; the simulation is untouched.
 */
import { Application, Container, DisplacementFilter, Graphics, Rectangle, Sprite, Texture, TilingSprite } from "pixi.js";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GameData, Id, RegionDef, Vec2 } from "../../core/data/types";
import type { CityGraph } from "../../core/geo/cityGraph";
import type { GameState, Unit } from "../../core/sim/state";
import type { MapMenu } from "../map/MapView";
import { loadLocation, Track, type LocationData } from "./locationData";
import { placeUnit } from "./march";
import "./location.css";

export type Weather = "clear" | "fog" | "rain" | "snow";

interface Props {
  data: GameData;
  state: GameState;
  region: RegionDef;
  place: Id;
  graph: CityGraph;
  seen: Set<Id>;
  dayFraction: () => number;
  selectedUnits: number[];
  /** Places that have a painted map: road signs lead only there. */
  painted: Set<Id>;
  onPlace: (id: Id) => void;
  onSelectCity?: (id: Id) => void;
  onOrder?: (city: Id, at: { x: number; y: number }) => void;
  onSelectUnit?: (id: number | null) => void;
  onContext?: (menu: MapMenu) => void;
  onZoomOut: () => void;
}

/** How many figures a unit shows on the location map. */
const FIGURES: Record<string, number> = { army: 14, raiders: 7, scout: 2, builder: 3 };
const SPACING = 11;
/** Figure size in picture pixels: larger than true scale, so single soldiers read at a glance. */
const FIG = 1.7;

export function LocationView(props: Props) {
  const { data, place } = props;
  const zone = data.world.areas?.find((a) => a.id === props.region.area)?.name.toLowerCase() ?? "";
  const [loc, setLoc] = useState<LocationData | null>(null);
  const [weather, setWeather] = useState<Weather>(zone === "duskwood" ? "fog" : "clear");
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
      {loc && !loc.painted && <div className="location-note">{name}: szkic planu (czeka na malowaną mapę)</div>}
    </div>
  );
}

type Live = Props & { loc: LocationData; weather: Weather; fireflies: boolean };

function LocationScene(props: Live) {
  const host = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const live = useRef(props);
  live.current = props;
  const { loc } = props;
  const tracks = useMemo(() => loc.routes.map((r) => new Track(r.path)), [loc]);
  const centreName = props.data.world.settlements.find((s) => s.id === loc.place)?.name ?? loc.place;

  useEffect(() => {
    const el = host.current!;
    const app = new Application();
    let destroyed = false, started = false;
    const cleanups: (() => void)[] = [];
    (async () => {
      await app.init({ resizeTo: el, background: "#1b140d", antialias: true, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio || 1) });
      if (destroyed) { app.destroy(true); return; }
      started = true;
      el.appendChild(app.canvas);
      const [pw, ph] = loc.px;
      const [mapTex, canopyTex, waterTex, walk, crownsTex, waterPx] = await Promise.all([
        texture(loc.map), loc.canopy && !loc.crowns ? texture(loc.canopy) : null, loc.water ? texture(loc.water) : null,
        loc.walk ? pixels(loc.walk) : null, loc.crowns && loc.crownsAtlas ? texture(loc.crownsAtlas) : null, loc.water ? pixels(loc.water) : null]);
      /** Under tree crowns? (walk map: 255 = woods) */
      const underTrees = (x: number, y: number) => {
        if (!walk) return false;
        const wx = Math.floor((x / pw) * walk.width), wy = Math.floor((y / ph) * walk.height);
        return wx >= 0 && wy >= 0 && wx < walk.width && wy < walk.height && walk.data[(wy * walk.width + wx) * 4] > 200;
      };
      if (destroyed) return;

      // --- World (picture pixels) ---
      const world = new Container();
      app.stage.addChild(world);
      // Displacement map for the water's ripples; hidden under the picture.
      const noise2 = new Sprite(noiseTexture(256, 40));
      noise2.scale.set(4);
      world.addChild(noise2);
      const base = new Sprite(mapTex);
      base.width = pw; base.height = ph;
      world.addChild(base);
      // Water: the water cut out of the painting, rippled; glints twinkle on it.
      const glints: Vec2[] = [];
      if (waterTex) {
        const water = new Sprite(waterTex);
        water.width = pw; water.height = ph;
        water.filters = [new DisplacementFilter({ sprite: noise2, scale: 7 })];
        water.filterArea = app.screen; // filter only what is on screen (zoomed in, the sprite is huge)
        world.addChild(water);
        if (waterPx) for (let k = 0; k < 4000 && glints.length < 170; k++) {
          const x = Math.floor(Math.random() * waterPx.width), y = Math.floor(Math.random() * waterPx.height);
          if (waterPx.data[(y * waterPx.width + x) * 4 + 3] > 240) glints.push([(x / waterPx.width) * pw, (y / waterPx.height) * ph]);
        }
      }
      const sparkle = new Graphics();
      sparkle.blendMode = "add";
      world.addChild(sparkle);
      const units = new Graphics();
      world.addChild(units);
      // Trees: every crown is its own sprite and sways alone as gusts of wind cross the map.
      // Every branch (a wedge of a crown) is its own sprite pivoting on the crown's centre.
      const crowns: { s: Sprite; x: number; y: number; r: number; ph: number; bph: number; reach: number; crown: number }[] = [];
      if (crownsTex && loc.crowns) {
        const layer = new Container();
        world.addChild(layer);
        const crownPhase = new Map<number, number>();
        for (const c of loc.crowns) {
          const [ax, ay, w, h] = c.a;
          const sp = new Sprite(new Texture({ source: crownsTex.source, frame: new Rectangle(ax, ay, w, h) }));
          const [px, py] = c.p ?? [c.at[0] + w / 2, c.at[1] + h / 2];
          sp.anchor.set((px - c.at[0]) / w, (py - c.at[1]) / h);
          sp.position.set(px, py);
          layer.addChild(sp);
          const far = Math.max(Math.hypot(c.at[0] - px, c.at[1] - py), Math.hypot(c.at[0] + w - px, c.at[1] - py), Math.hypot(c.at[0] - px, c.at[1] + h - py), Math.hypot(c.at[0] + w - px, c.at[1] + h - py));
          if (!crownPhase.has(c.c ?? 0)) crownPhase.set(c.c ?? 0, Math.random() * Math.PI * 2);
          crowns.push({ s: sp, x: px, y: py, r: c.r, ph: crownPhase.get(c.c ?? 0)!, bph: Math.random() * Math.PI * 2, reach: Math.max(8, far), crown: c.c ?? 0 });
        }
      } else if (canopyTex) {
        const canopy = new Sprite(canopyTex);
        canopy.width = pw; canopy.height = ph;
        world.addChild(canopy);
      }
      // Smoke from chimneys and camp fires, fires' glow, the fountain's ripples.
      const smokeTex = puffTexture();
      const smokeLayer = new Container();
      const fxGlow = new Graphics();
      fxGlow.blendMode = "add";
      const fountain = new Graphics();
      world.addChild(fountain, smokeLayer, fxGlow);
      const sources = [
        ...(loc.fx?.smoke ?? []).map((p) => ({ p, fire: false, next: Math.random() * 2 })),
        ...(loc.fx?.fire ?? []).map((p) => ({ p, fire: true, next: 0 })),
      ];
      const puffs: { s: Sprite; age: number; life: number; vx: number; vy: number; grow: number }[] = [];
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

      // --- Screen (weather) ---
      const tint = new Graphics();
      const sky = new Graphics();
      app.stage.addChild(tint, sky);
      const drops = Array.from({ length: 420 }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6 }));
      const flies = Array.from({ length: props.fireflies ? 70 : 0 }, () => ({ x: Math.random() * pw, y: Math.random() * ph, a: Math.random() * 6.28, t: Math.random() * 10 }));

      // --- Camera: cover the screen, zoom with the wheel, drag to pan, zoom out past the edge to leave ---
      const cam = { s: 1, x: 0, y: 0 };
      const minScale = () => Math.max(app.screen.width / pw, app.screen.height / ph);
      const clamp = () => {
        cam.s = Math.max(minScale(), Math.min(minScale() * 4, cam.s));
        cam.x = Math.min(0, Math.max(app.screen.width - pw * cam.s, cam.x));
        cam.y = Math.min(0, Math.max(app.screen.height - ph * cam.s, cam.y));
      };
      cam.s = minScale();
      cam.x = app.screen.width / 2 - loc.centre[0] * cam.s;
      cam.y = app.screen.height / 2 - loc.centre[1] * cam.s;
      clamp();
      let outTicks = 0;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const r = el.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const atMin = cam.s <= minScale() * 1.001;
        if (e.deltaY > 0 && atMin) {
          if (++outTicks >= 4) live.current.onZoomOut();
          return;
        }
        outTicks = 0;
        const k = Math.exp(-e.deltaY * 0.0015);
        const wx = (mx - cam.x) / cam.s, wy = (my - cam.y) / cam.s;
        cam.s *= k;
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
      const onDown = (e: PointerEvent) => { if (e.button === 0) drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false }; };
      const onMove = (e: PointerEvent) => {
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 4) drag.moved = true;
        if (drag.moved) { cam.x = drag.cx + dx; cam.y = drag.cy + dy; clamp(); }
      };
      const onUp = (e: PointerEvent) => {
        if (!drag || e.button !== 0) return;
        const moved = drag.moved;
        drag = null;
        if (moved) return;
        const p = toWorld(e.clientX, e.clientY), u = unitAt(p), P = live.current;
        if (u != null) P.onSelectUnit?.(P.selectedUnits.includes(u) ? null : u);
        else if (nearCentre(p)) P.onSelectCity?.(loc.place);
        else P.onSelectUnit?.(null);
      };
      const onCtx = (e: MouseEvent) => {
        e.preventDefault();
        const u = unitAt(toWorld(e.clientX, e.clientY)), P = live.current;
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
      let time = 0;
      let lastPinned: number | undefined;
      app.ticker.add((tk) => {
        const P = live.current;
        // Dev hook for recording smooth clips: window.__locTime pins the animation clock.
        const pinned = import.meta.env.DEV ? (window as unknown as { __locTime?: number }).__locTime : undefined;
        let step: number;
        if (pinned !== undefined) {
          step = lastPinned === undefined ? 0 : Math.max(0, pinned - lastPinned);
          lastPinned = pinned;
          time = pinned;
        } else {
          step = tk.deltaMS / 1000;
          lastPinned = undefined;
          time += step;
        }
        clamp();
        world.scale.set(cam.s);
        world.position.set(cam.x, cam.y);
        const dt = Math.min(0.1, step);
        noise2.position.set(500 + Math.sin(time * 0.16) * 110, Math.cos(time * 0.13) * 90 - 60);

        // Wind: a steady breeze from the west with gusts rolling across the map.
        const wx = 0.92, wy = 0.38;
        const gustiness = 0.55 + 0.45 * Math.sin(time * 0.31) * Math.sin(time * 0.13 + 1);
        for (const c of crowns) {
          // The whole tree leans with the gust...
          const wave = 0.5 + 0.5 * Math.sin((c.x * wx + c.y * wy) * 0.007 - time * 1.4);
          const g = wave * gustiness;
          const lean = Math.min(1.6, 0.5 + c.r * 0.04) * (g + Math.sin(time * 1.7 + c.ph) * 0.25);
          // ...and each branch bends on its own rhythm, more in a strong gust; tips move at most ~2.5 px.
          const bend = Math.sin(time * (2.1 + (c.bph % 1)) + c.bph) * (0.35 + g * 0.65) + g * 0.4;
          c.s.position.set(c.x + wx * lean, c.y + wy * lean);
          c.s.rotation = bend * Math.min(0.03, 2.5 / c.reach);
        }

        // Water glints.
        sparkle.clear();
        for (let k = 0; k < glints.length; k++) {
          const a = Math.max(0, Math.sin(time * 1.3 + k * 2.39) - 0.75) * 4;
          if (a <= 0) continue;
          const [gx, gy] = glints[k];
          sparkle.ellipse(gx + Math.sin(time + k) * 2, gy, 3.2, 1.1).fill({ color: 0xfff6d8, alpha: 0.32 * a });
        }

        // Smoke and fires.
        for (const src of sources) {
          src.next -= dt;
          if (src.next > 0) continue;
          src.next = src.fire ? 0.18 + Math.random() * 0.1 : 0.45 + Math.random() * 0.35;
          const sp = new Sprite(smokeTex);
          sp.anchor.set(0.5);
          sp.position.set(src.p[0] + (Math.random() - 0.5) * 2, src.p[1] + (Math.random() - 0.5) * 2);
          sp.tint = src.fire ? 0x9a948c : 0xc8c4be;
          smokeLayer.addChild(sp);
          puffs.push({ s: sp, age: 0, life: 3.5 + Math.random() * 2, vx: wx * (5 + Math.random() * 3), vy: wy * (5 + Math.random() * 3) - 1.5, grow: src.fire ? 1.3 : 1 });
        }
        for (let k = puffs.length - 1; k >= 0; k--) {
          const f = puffs[k];
          f.age += dt;
          const t = f.age / f.life;
          if (t >= 1) { f.s.destroy(); puffs.splice(k, 1); continue; }
          f.s.x += (f.vx * (0.4 + t) + Math.sin(time * 2 + k) * 1.5) * dt;
          f.s.y += f.vy * (0.4 + t) * dt;
          f.s.scale.set((0.12 + t * 0.5) * f.grow);
          f.s.alpha = Math.min(1, t * 6) * (1 - t) * 0.75;
        }
        fxGlow.clear();
        for (const [x, y] of loc.fx?.fire ?? []) {
          const fl = 0.75 + 0.25 * Math.sin(time * 13) * Math.sin(time * 7.3 + 1);
          fxGlow.circle(x, y, 22 * fl).fill({ color: 0xff8a2a, alpha: 0.16 });
          fxGlow.circle(x, y, 9 * fl).fill({ color: 0xffb347, alpha: 0.45 });
          fxGlow.circle(x + Math.sin(time * 9) * 1.5, y, 3.5 * fl).fill({ color: 0xfff0b0, alpha: 0.8 });
        }
        fountain.clear();
        for (const [x, y] of loc.fx?.fountain ?? []) {
          for (let k = 0; k < 3; k++) {
            const t = (time * 0.6 + k / 3) % 1;
            fountain.circle(x, y, 4 + t * 15).stroke({ width: 1.2, color: 0xe8f4ff, alpha: 0.55 * (1 - t) });
          }
          for (let k = 0; k < 10; k++) {
            // Droplets thrown out by the jet and falling back into the basin.
            const t = (time * 1.7 + k * 0.613) % 1, a = k * 2.4;
            const d = 1.5 + t * 7;
            fountain.circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.8).fill({ color: 0xffffff, alpha: 0.6 * (1 - t) });
          }
          fountain.circle(x, y, 2.4 + Math.sin(time * 11) * 0.5).fill({ color: 0xffffff, alpha: 0.75 });
        }

        // Soldiers.
        units.clear();
        ghosts.clear();
        hits.length = 0;
        const colors = new Map(P.data.scenario.factions.map((f) => [f.id, f.color]));
        const day = P.dayFraction();
        const parked: Unit[] = [];
        for (const unit of P.state.units) {
          if (unit.faction !== P.state.player && !P.seen.has(unit.at) && !(unit.leg && (P.seen.has(unit.leg.from) || P.seen.has(unit.leg.to)))) continue;
          const at = placeUnit(unit, loc, P.graph, P.data, day);
          if (!at) continue;
          if (at.parked) { parked.push(unit); continue; }
          const track = tracks[at.route];
          // The column walks towards the centre when arriving, away from it when leaving.
          const head = at.s * track.length;
          const dirSign = at.outbound ? -1 : 1;
          drawColumn(unit, (k) => {
            const pos = track.at(head - dirSign * k * SPACING);
            return { p: pos.p, dir: pos.dir + (at.outbound ? Math.PI : 0) };
          });
        }
        // Units in the place stand in blocks round the centre.
        parked.forEach((unit, i) => {
          const a = (i / Math.max(1, parked.length)) * Math.PI * 2 + 0.6, r = 55 + (i % 2) * 20;
          const cx = loc.centre[0] + Math.cos(a) * r, cy = loc.centre[1] + Math.sin(a) * r;
          drawColumn(unit, (k) => ({ p: [cx + ((k % 4) - 1.5) * SPACING, cy + (Math.floor(k / 4) - 1.5) * SPACING], dir: Math.PI / 2 }));
        });
        function drawColumn(unit: Unit, slot: (k: number) => { p: Vec2; dir: number }) {
          const n = FIGURES[unit.kind] ?? 4;
          const color = colors.get(unit.faction) ?? "#b98c65";
          const mine = unit.faction === P.state.player;
          const selected = P.selectedUnits.includes(unit.id);
          let sx = 0, sy = 0;
          for (let k = 0; k < n; k++) {
            const { p, dir } = slot(k);
            const off = ((k % 2) - 0.5) * 7; // two files
            const x = p[0] - Math.sin(dir) * off, y = p[1] + Math.cos(dir) * off;
            const bob = Math.sin(time * 9 + k * 1.7) * 0.5;
            figure(units, x, y + bob, dir, color, unit.kind);
            if (mine && underTrees(x, y)) ghosts.circle(x, y, 2.8 * FIG).stroke({ width: 1.2, color: selected ? 0xfff0a1 : 0xffffff });
            if (k === 0) banner(units, x, y, color);
            sx += x; sy += y;
          }
          const c: Vec2 = [sx / n, sy / n];
          hits.push({ id: unit.id, p: c });
          if (selected) ghosts.ellipse(c[0], c[1], 26, 18).stroke({ width: 2, color: 0xfff0a1, alpha: 0.9 });
        }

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

        // Signposts and the place's name follow the picture.
        // Each sign stands where its road first comes into the part of the screen the side panels leave free.
        const safe = { l: Math.min(190, W * 0.15), r: W - Math.min(290, W * 0.2), t: 150, b: H - 120 };
        const placedSigns: Vec2[] = [];
        for (const [key, node] of labels.current) {
          let sx: number, sy: number;
          if (key === "centre") { sx = cam.x + loc.centre[0] * cam.s; sy = cam.y + (loc.centre[1] - 60) * cam.s; }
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

  const slain = new Set(props.state.wilds?.slain ?? []);
  const monsters = (props.data.content.wilds?.monsters ?? []).filter((m) => m.city === loc.place && props.seen.has(m.city) && !slain.has(m.id));
  const owner = props.state.cities[loc.place]?.owner;
  const ownerName = props.data.scenario.factions.find((f) => f.id === owner)?.name;
  return (
    <div className="location-scene" ref={host}>
      <div className="location-labels">
        <div className="location-centre" ref={(n) => { if (n) labels.current.set("centre", n); else labels.current.delete("centre"); }}>
          <strong>{centreName}</strong>
          {ownerName && <small>{ownerName}</small>}
          {monsters.map((m) => <span key={m.id} className={`location-monster${m.hostile ? " hostile" : ""}`}>{m.hostile ? "☠" : "◆"} {m.name}</span>)}
        </div>
        {loc.routes.map((r, i) => loc.routes.findIndex((x) => x.toId === r.toId) === i && (
          <button key={i} type="button" className={`location-sign${props.painted.has(r.toId) ? "" : " unpainted"}`}
            title={props.painted.has(r.toId) ? `Idź do: ${r.to}` : `${r.to}: mapa 2D wkrótce (prawy klik: wyślij oddział)`}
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
async function pixels(url: string): Promise<ImageData> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

async function texture(url: string): Promise<Texture> {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  return Texture.from(img);
}

/** Smooth random noise in red and green, for displacement (wind, ripples). */
function noiseTexture(size: number, cells: number): Texture {
  const small = document.createElement("canvas");
  small.width = small.height = cells;
  const sc = small.getContext("2d")!;
  const im = sc.createImageData(cells, cells);
  for (let i = 0; i < cells * cells; i++) {
    im.data[i * 4] = Math.random() * 255;
    im.data[i * 4 + 1] = Math.random() * 255;
    im.data[i * 4 + 2] = 128;
    im.data[i * 4 + 3] = 255;
  }
  sc.putImageData(im, 0, 0);
  const big = document.createElement("canvas");
  big.width = big.height = size;
  const bc = big.getContext("2d")!;
  bc.imageSmoothingQuality = "high";
  bc.drawImage(small, 0, 0, size, size);
  return Texture.from(big);
}

/** A soft round puff of smoke. */
function puffTexture(): Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return Texture.from(c);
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

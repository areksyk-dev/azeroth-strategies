import { useEffect, useMemo, useRef, useState } from "react";
import type { GameData } from "../../core/data/types";
import type { Ships } from "../../core/data/naval";
import { countShips, type SeaBattleRecord } from "../../core/sim/naval";
import { SEA_DT, SEA_H, SEA_W, SeaSim, type SeaShip } from "../../core/battle/seaSim";
import { formatDate } from "../../core/sim/engine";
import { Icon } from "../ui/Icon";
import { beastPicture, dice, HULL_SIZE, hullPicture, paintSea, sailorPicture, sailPicture, SCALE, SHIP_DRAW, spot } from "./seaArt";
import "./sea-battle.css";

/** One man of a crew. He exists only in the picture: the rules know a crew by its number. */
interface Man {
  /** Place on the deck, in the ship's own directions. */
  x: number; y: number; tx: number; ty: number;
  wait: number; pace: number; step: number; hat: number; face: number; blow: number;
  /** Aboard the enemy during a boarding. */
  across: number;
  bold: number;
}
interface Fallen { x: number; y: number; dir: number; hat: number }
interface Puff { kind: "smoke" | "fire" | "foam" | "dark" | "mist"; x: number; y: number; vx: number; vy: number; r: number; grow: number; life: number; max: number; a: number }
interface Bit { x: number; y: number; vx: number; vy: number; h: number; vh: number; life: number; color: string; long: number }
interface Ring { x: number; y: number; r: number; life: number; max: number }
interface Drift { x: number; y: number; dir: number; life: number; kind: "plank" | "barrel" | "man"; side: 0 | 1 }

const SHOWN = 0.46;
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Everything that moves on the picture. It only watches the simulation, so it can never change the result. */
class SeaStage {
  sim: SeaSim;
  acc = 0;
  private before: { x: number; y: number; dir: number }[] = [];
  private crews: Man[][] = [];
  private fallen: Fallen[][] = [];
  private puffs: Puff[] = [];
  private bits: Bit[] = [];
  private rings: Ring[] = [];
  private drift: Drift[] = [];
  private wakes: { x: number; y: number; dir: number }[][] = [];
  private rnd: () => number;
  private time = 0;
  private readonly sea = paintSea();
  private readonly art = {
    smoke: spot([[0, "rgba(236,232,220,.85)"], [0.5, "rgba(206,204,196,.42)"], [1, "rgba(180,184,182,0)"]]),
    dark: spot([[0, "rgba(38,34,32,.8)"], [0.55, "rgba(52,48,46,.36)"], [1, "rgba(60,58,56,0)"]]),
    fire: spot([[0, "rgba(255,246,190,1)"], [0.3, "rgba(255,186,74,.85)"], [0.65, "rgba(226,84,24,.4)"], [1, "rgba(150,40,10,0)"]]),
    foam: spot([[0, "rgba(240,252,250,.75)"], [0.5, "rgba(214,240,238,.32)"], [1, "rgba(200,232,232,0)"]]),
    mist: spot([[0, "rgba(168,240,222,.5)"], [0.6, "rgba(130,214,196,.18)"], [1, "rgba(120,200,190,0)"]]),
  };
  private readonly glow: HTMLCanvasElement[];
  readonly colors: [string, string];
  cam = { x: SEA_W / 2, y: SEA_H / 2, z: 1 };
  free = false;

  constructor(readonly record: SeaBattleRecord) {
    this.sim = new SeaSim(record.setup);
    this.rnd = dice(record.setup.seed ^ 0x51f);
    const [a, b] = record.setup.sides;
    this.colors = [a.color, b.color];
    this.glow = this.colors.map((c) => {
      const n = c.replace("#", ""), h = n.length === 3 ? [...n].map((x) => x + x).join("") : n;
      // Very dark flags get a lighter glow, or it would be lost on the water.
      const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0), dark = Math.max(...rgb) < 90;
      const col = (dark ? [206, 74, 62] : rgb).join(",");
      return spot([[0, `rgba(${col},.95)`], [0.4, `rgba(${col},.5)`], [1, `rgba(${col},0)`]]);
    });
    this.sim.ships.forEach((s) => {
      this.crews.push(s.look === "beast" ? [] : Array.from({ length: Math.round(s.maxCrew * SHOWN) }, () => this.man(s)));
      this.fallen.push([]);
      this.wakes.push([]);
    });
    this.remember();
  }

  private remember() {
    this.before = this.sim.ships.map(({ x, y, dir }) => ({ x, y, dir }));
  }

  private man(s: SeaShip): Man {
    const [x, y] = this.place(s);
    return { x, y, tx: x, ty: y, wait: this.rnd() * 4, pace: 5 + this.rnd() * 5, step: this.rnd() * 6, hat: Math.floor(this.rnd() * 6), face: this.rnd() * TAU, blow: 0, across: 0, bold: this.rnd() };
  }

  /** A free spot on the deck. */
  private place(s: SeaShip): [number, number] {
    const { long, wide } = HULL_SIZE[s.kind], x = (this.rnd() - 0.52) * long * 0.8;
    const room = wide * 0.34 * (x > long * 0.2 ? 0.55 : 1);
    return [x, (this.rnd() * 2 - 1) * room];
  }

  /** Plays the battle on by `dt` seconds of its own time. */
  advance(dt: number) {
    this.time += dt;
    if (!this.sim.result) {
      this.acc += dt;
      while (this.acc >= SEA_DT && !this.sim.result) {
        this.remember();
        this.sim.step();
        this.watch();
        this.acc -= SEA_DT;
      }
    }
    this.live(dt);
  }

  /** To the end at once: what is left on the water. */
  finish() {
    while (!this.sim.result) this.sim.step();
    this.remember();
    this.puffs = []; this.bits = []; this.rings = []; this.wakes = this.wakes.map(() => []);
    this.sim.ships.forEach((s, i) => { this.crews[i].length = Math.min(this.crews[i].length, Math.round(s.crew * SHOWN)); this.crews[i].forEach((m) => (m.across = 0)); });
  }

  private at(i: number) {
    const s = this.sim.ships[i], b = this.before[i], t = this.sim.result ? 1 : Math.min(1, this.acc / SEA_DT);
    return { x: lerp(b.x, s.x, t), y: lerp(b.y, s.y, t), dir: b.dir + Math.atan2(Math.sin(s.dir - b.dir), Math.cos(s.dir - b.dir)) * t };
  }

  private puff(kind: Puff["kind"], x: number, y: number, r: number, life: number, vx = 0, vy = 0, grow = 6, a = 1) {
    if (this.puffs.length < 900) this.puffs.push({ kind, x, y, r, life, max: life, vx, vy, grow, a });
  }

  private splinters(x: number, y: number, n: number, ghost = false) {
    for (let i = 0; i < n && this.bits.length < 500; i++) {
      const a = this.rnd() * TAU, v = 8 + this.rnd() * 34;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, h: 2, vh: 14 + this.rnd() * 26, life: 1.1, color: ghost ? "#9fe6d6" : ["#8b6036", "#c59a5e", "#4a2c13"][i % 3], long: 1 + this.rnd() * 2.2 });
    }
  }

  /** Turns what happened in the last step into smoke, fire and water. */
  private watch() {
    for (const e of this.sim.events) {
      if (e.kind === "volley") {
        const s = this.sim.ships[e.ship], out = s.dir + e.side * Math.PI / 2, wide = HULL_SIZE[s.kind].wide * SHIP_DRAW / 2 + 2;
        const guns = s.kind === "warship" ? 7 : 2;
        for (let g = 0; g < guns; g++) {
          const l = (g - (guns - 1) / 2) * 5.2, x = s.x + Math.cos(s.dir) * l + Math.cos(out) * wide, y = s.y + Math.sin(s.dir) * l + Math.sin(out) * wide;
          this.puff("fire", x, y, 4.5, 0.16 + this.rnd() * 0.14, Math.cos(out) * 20, Math.sin(out) * 20, 10);
          for (let i = 0; i < 3; i++) this.puff(s.look === "ghost" ? "mist" : "smoke", x, y, 2.4 + this.rnd() * 2, 1.8 + this.rnd() * 2.6, Math.cos(out) * (6 + this.rnd() * 16) + 3, Math.sin(out) * (6 + this.rnd() * 16) - 1, 4 + this.rnd() * 3, 0.7);
        }
        // The gun crews of that side flinch and reload.
        for (const m of this.crews[e.ship]) if (m.bold < 0.6) { m.ty = e.side * HULL_SIZE[s.kind].wide * 0.32; m.tx = m.x; m.wait = 2 + this.rnd() * 2; m.blow = 0.3; }
      } else if (e.kind === "splash") {
        this.rings.push({ x: e.x, y: e.y, r: 1.5, life: 1.3, max: 1.3 });
        for (let i = 0; i < 5; i++) this.puff("foam", e.x, e.y, 1.6 + this.rnd() * 1.6, 0.5 + this.rnd() * 0.5, (this.rnd() - 0.5) * 9, (this.rnd() - 0.5) * 9 - 7, 5);
      } else if (e.kind === "hit") {
        this.splinters(e.x, e.y, 7);
        this.puff("fire", e.x, e.y, 3, 0.22, 0, 0, 16);
        this.puff("dark", e.x, e.y, 2.5, 1.4, 4, -2, 5, 0.7);
      } else if (e.kind === "sink") {
        const s = this.sim.ships[e.ship];
        this.splinters(s.x, s.y, 40, s.look === "ghost");
        for (let i = 0; i < 9; i++) this.puff("fire", s.x + (this.rnd() - 0.5) * 34, s.y + (this.rnd() - 0.5) * 12, 6 + this.rnd() * 6, 0.4 + this.rnd() * 0.6, 0, 0, 14);
        for (let i = 0; i < 12; i++) this.puff("dark", s.x + (this.rnd() - 0.5) * 34, s.y + (this.rnd() - 0.5) * 14, 6, 3 + this.rnd() * 3, 5, -4, 6, 0.8);
        if (s.look === "ship") for (let i = 0; i < 15; i++) this.drift.push({ x: s.x + (this.rnd() - 0.5) * 58, y: s.y + (this.rnd() - 0.5) * 34, dir: this.rnd() * TAU, life: 26 + this.rnd() * 40, kind: i < 6 ? "man" : i < 9 ? "barrel" : "plank", side: s.side });
      } else if (e.kind === "board") {
        const a = e.ship, b = this.sim.ships[a].grapple;
        for (const id of b === undefined ? [a] : [a, b]) for (const m of this.crews[id]) m.wait = this.rnd() * 1.6;
      }
    }
  }

  /** The crews go about their work and the smoke drifts, between and during the steps. */
  private live(dt: number) {
    const ships = this.sim.ships;
    ships.forEach((s, i) => {
      const crew = this.crews[i], want = s.state === "sunk" || s.state === "away" ? 0 : s.state === "sinking" ? Math.round(crew.length * (1 - s.sinking / 9)) : Math.round(s.crew * SHOWN);
      const { long, wide } = HULL_SIZE[s.kind];
      while (crew.length > want) {
        const m = crew.splice(Math.floor(this.rnd() * crew.length), 1)[0];
        if (this.fallen[i].length < 16 && !m.across) this.fallen[i].push({ x: m.x, y: m.y, dir: this.rnd() * TAU, hat: m.hat });
      }
      const foe = s.state === "board" && s.grapple !== undefined ? ships[s.grapple] : undefined;
      // Which side the enemy lies on, in this ship's own directions.
      const side = foe && Math.sin(Math.atan2(foe.y - s.y, foe.x - s.x) - s.dir) > 0 ? 1 : -1;
      for (const m of crew) {
        m.blow -= dt;
        m.wait -= dt;
        // The bold go over the rail, the rest hold it.
        const over = foe && m.bold > 0.55 && m.wait < 0 ? 1 : 0;
        m.across += Math.sign(over - m.across) * Math.min(Math.abs(over - m.across), dt / 1.4);
        if (m.wait < 0) {
          if (foe) {
            m.tx = (this.rnd() - 0.5) * long * 0.62;
            m.ty = side * wide * (0.12 + this.rnd() * 0.24);
            m.wait = over ? 0.5 + this.rnd() : 0.7 + this.rnd() * 1.4;
            if (this.rnd() < 0.75) m.blow = 0.32;
          } else {
            [m.tx, m.ty] = this.place(s);
            if (s.state === "sinking") m.ty = (this.rnd() < 0.5 ? -1 : 1) * wide * 0.6;
            m.wait = 1.5 + this.rnd() * 6;
          }
        }
        const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
        if (d > 0.4) {
          const v = Math.min(d, m.pace * (foe ? 1.5 : s.state === "sinking" ? 1.6 : 1) * dt);
          m.x += dx / d * v; m.y += dy / d * v; m.step += v * 1.9;
          m.face += Math.atan2(Math.sin(Math.atan2(dy, dx) - m.face), Math.cos(Math.atan2(dy, dx) - m.face)) * Math.min(1, dt * 9);
        } else if (foe) m.face += Math.atan2(Math.sin(side * Math.PI / 2 - m.face), Math.cos(side * Math.PI / 2 - m.face)) * Math.min(1, dt * 7);
      }
      if (s.state === "sunk" || s.state === "away") return;
      const p = this.at(i), moving = s.state === "fight" || s.state === "flee";
      if (moving && s.look !== "beast") {
        const wake = this.wakes[i], last = wake[wake.length - 1];
        const x = p.x - Math.cos(p.dir) * long * 0.6, y = p.y - Math.sin(p.dir) * long * 0.6;
        if (!last || Math.hypot(last.x - x, last.y - y) > 5) wake.push({ x, y, dir: p.dir });
        if (wake.length > 26) wake.shift();
        if (this.rnd() < dt * s.speed * 0.5) this.puff("foam", p.x + Math.cos(p.dir) * long * 0.62, p.y + Math.sin(p.dir) * long * 0.62, 2.2, 0.8, Math.sin(p.dir) * 7 * (this.rnd() < 0.5 ? 1 : -1), Math.cos(p.dir) * 7, 5, 0.8);
      } else if (this.wakes[i].length && this.rnd() < dt * 5) this.wakes[i].shift();
      const hurt = 1 - s.hull / s.maxHull;
      if (s.look === "ship" && hurt > 0.4 && this.rnd() < dt * hurt * 9) {
        const l = Math.sin(i * 7.3) * long * 0.4, x = p.x + Math.cos(p.dir) * l, y = p.y + Math.sin(p.dir) * l;
        this.puff("dark", x, y, 3, 2.6 + this.rnd() * 2, 6, -5, 5, 0.55 * hurt + 0.2);
        if (hurt > 0.62) this.puff("fire", x + (this.rnd() - 0.5) * 4, y + (this.rnd() - 0.5) * 4, 3.4, 0.45, 2, -3, 3, 0.9);
      }
      if (s.look === "ghost" && this.rnd() < dt * 5) this.puff("mist", p.x + (this.rnd() - 0.5) * 60, p.y + (this.rnd() - 0.5) * 30, 9, 3.4, 2, 0, 5, 0.5);
      if (s.look === "beast" && this.rnd() < dt * 12) this.puff("foam", p.x + (this.rnd() - 0.5) * 62, p.y + (this.rnd() - 0.5) * 50, 3, 1.2, 0, 0, 5, 0.8);
      if (s.state === "sinking" && this.rnd() < dt * 16) { this.puff("foam", p.x + (this.rnd() - 0.5) * 58, p.y + (this.rnd() - 0.5) * 24, 2.5, 1.4, 0, 0, 7); if (this.rnd() < 0.2) this.rings.push({ x: p.x, y: p.y, r: 14, life: 2.4, max: 2.4 }); }
      if (s.state === "board" && this.rnd() < dt * 7) this.puff("smoke", p.x + (this.rnd() - 0.5) * 30, p.y + (this.rnd() - 0.5) * 12, 1.4, 0.7, 2, -2, 4, 0.7);
    });
    for (const p of this.puffs) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 0.9; p.vy *= 1 - dt * 0.9; p.r += p.grow * dt; }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const b of this.bits) { b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.h = Math.max(0, b.h + b.vh * dt); b.vh -= 70 * dt; if (!b.h) (b.vx *= 0.9), (b.vy *= 0.9); }
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const r of this.rings) { r.life -= dt; r.r += dt * 11; }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const d of this.drift) { d.life -= dt; d.x += dt * 1.2; d.dir += dt * 0.05; }
    this.drift = this.drift.filter((d) => d.life > 0);
  }

  /** Follows the fighting ships unless the player moved the picture. */
  frame(dt: number, vw: number, vh: number) {
    const fit = this.fit(vw, vh);
    if (!this.free) {
      const live = this.sim.ships.map((s, i) => ({ s, p: this.at(i) })).filter(({ s }) => s.state !== "sunk" && s.state !== "away");
      // Where the guns are: transports waiting behind the line need not be in the picture.
      const near = live.filter(({ s, p }) => s.state !== "taken" && live.some((o) => o.s.side !== s.side && Math.hypot(o.p.x - p.x, o.p.y - p.y) < 330));
      if (near.length > 1) live.splice(0, live.length, ...near);
      if (live.length) {
        const xs = live.map((e) => e.p.x), ys = live.map((e) => e.p.y);
        const x0 = Math.max(0, Math.min(...xs) - 85), x1 = Math.min(SEA_W, Math.max(...xs) + 85), y0 = Math.max(0, Math.min(...ys) - 85), y1 = Math.min(SEA_H + 40, Math.max(...ys) + 120);
        const z = Math.min(3.1, Math.max(1, Math.min(vw / (x1 - x0), vh / (y1 - y0)) / fit)), k = 1 - Math.exp(-dt * 0.9);
        this.cam.x += ((x0 + x1) / 2 - this.cam.x) * k;
        this.cam.y += ((y0 + y1) / 2 - this.cam.y) * k;
        this.cam.z += (z - this.cam.z) * k;
      }
    }
    this.cam.z = Math.max(0.9, Math.min(6, this.cam.z));
    const s = fit * this.cam.z, mx = vw / 2 / s, my = vh / 2 / s;
    this.cam.x = mx * 2 >= SEA_W + 160 ? SEA_W / 2 : Math.max(mx - 80, Math.min(SEA_W + 80 - mx, this.cam.x));
    this.cam.y = my * 2 >= SEA_H + 160 ? SEA_H / 2 : Math.max(my - 80, Math.min(SEA_H + 80 - my, this.cam.y));
  }

  fit(vw: number, vh: number) {
    return Math.max(vw / (SEA_W + 60), vh / (SEA_H + 60));
  }

  draw(k: CanvasRenderingContext2D, vw: number, vh: number, dpr: number) {
    const s = this.fit(vw, vh) * this.cam.z * dpr;
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.fillStyle = "#123b4c";
    k.fillRect(0, 0, vw * dpr, vh * dpr);
    k.setTransform(s, 0, 0, s, vw * dpr / 2 - this.cam.x * s, vh * dpr / 2 - this.cam.y * s);
    k.drawImage(this.sea, -160, -160, SEA_W + 320, SEA_H + 320);
    this.glints(k);
    const ships = this.sim.ships;
    ships.forEach((_, i) => this.wake(k, i));
    for (const r of this.rings) { k.strokeStyle = `rgba(226,244,242,${0.6 * r.life / r.max})`; k.lineWidth = 0.8; k.beginPath(); k.ellipse(r.x, r.y, r.r, r.r * 0.92, 0, 0, TAU); k.stroke(); }
    for (const p of this.puffs) if (p.kind === "foam") this.cloud(k, p);
    k.globalAlpha = 1;
    for (const d of this.drift) this.flotsam(k, d);
    const places = ships.map((_, i) => this.at(i));
    ships.forEach((x, i) => { if (x.state === "sinking") this.ship(k, x, i, places); });
    ships.forEach((x, i) => { if (x.state !== "sinking" && x.state !== "sunk" && x.state !== "away") this.ship(k, x, i, places); });
    // Those who went over the rail are drawn on top of both ships.
    ships.forEach((x, i) => { if (x.state === "board") this.boarders(k, i, places); });
    for (const p of this.puffs) if (p.kind !== "fire" && p.kind !== "foam") this.cloud(k, p);
    k.globalCompositeOperation = "lighter";
    for (const p of this.puffs) if (p.kind === "fire") this.cloud(k, p);
    k.globalCompositeOperation = "source-over";
    k.globalAlpha = 1;
    for (const shot of this.sim.shots) {
      if (shot.t < 0) continue;
      const t = Math.min(1, (shot.t + (this.sim.result ? 0 : this.acc)) / shot.time), x = lerp(shot.x, shot.tx, t), y = lerp(shot.y, shot.ty, t), h = Math.sin(t * Math.PI) * 9;
      k.fillStyle = "rgba(0,14,22,.35)"; k.beginPath(); k.ellipse(x + h * 0.5, y + h * 0.7, 1.1, 0.8, 0, 0, TAU); k.fill();
      k.fillStyle = "#17191b"; k.beginPath(); k.arc(x, y - h * 0.4, 1.25, 0, TAU); k.fill();
      k.fillStyle = "rgba(255,226,170,.75)"; k.beginPath(); k.arc(x - 0.35, y - h * 0.4 - 0.4, 0.4, 0, TAU); k.fill();
    }
    for (const b of this.bits) {
      k.globalAlpha = Math.min(1, b.life * 2);
      k.strokeStyle = b.color; k.lineWidth = 0.7;
      const a = b.x * 3 + b.life * 9;
      k.beginPath(); k.moveTo(b.x - Math.cos(a) * b.long / 2, b.y - b.h * 0.4 - Math.sin(a) * b.long / 2); k.lineTo(b.x + Math.cos(a) * b.long / 2, b.y - b.h * 0.4 + Math.sin(a) * b.long / 2); k.stroke();
    }
    k.globalAlpha = 1;
    this.shade(k);
  }

  /** Light running over the waves. */
  private glints(k: CanvasRenderingContext2D) {
    k.lineCap = "round";
    for (let i = 0; i < 240; i++) {
      const life = (this.time * (0.16 + (i % 7) * 0.02) + i * 0.618) % 1, n = Math.floor(this.time * (0.16 + (i % 7) * 0.02) + i * 0.618);
      const h = Math.sin((i + 1) * 91.7 + n * 47.3) * 43758.5, g = Math.sin((i + 1) * 17.9 + n * 71.1) * 24634.6;
      const x = (h - Math.floor(h)) * (SEA_W + 200) - 100 + life * 10, y = (g - Math.floor(g)) * (SEA_H + 200) - 100, l = 4 + (i % 9);
      k.strokeStyle = `rgba(206,238,232,${Math.sin(life * Math.PI) * 0.3})`; k.lineWidth = 0.7;
      k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + l / 2, y - 1.6, x + l, y); k.stroke();
    }
  }

  private wake(k: CanvasRenderingContext2D, i: number) {
    const w = this.wakes[i];
    if (w.length < 2) return;
    const wide = HULL_SIZE[this.sim.ships[i].kind].wide;
    k.lineCap = "butt";
    for (const side of [-1, 1]) for (let j = 1; j < w.length; j++) {
      const age = 1 - j / w.length, spread = (p: { x: number; y: number; dir: number }, a: number) => [p.x - Math.sin(p.dir) * side * wide * (0.3 + a * 1.1), p.y + Math.cos(p.dir) * side * wide * (0.3 + a * 1.1)];
      const a = spread(w[j - 1], age + 1 / w.length), b = spread(w[j], age);
      k.strokeStyle = `rgba(224,244,242,${(1 - age) * 0.38})`; k.lineWidth = 1 + age * 1.6;
      k.beginPath(); k.moveTo(a[0], a[1]); k.lineTo(b[0], b[1]); k.stroke();
    }
    for (let j = 1; j < w.length; j++) {
      const age = 1 - j / w.length;
      const p = w[j - 1], q = w[j], a = wide * (0.35 + (age + 1 / w.length) * 0.9), b = wide * (0.35 + age * 0.9);
      k.fillStyle = `rgba(190,228,228,${(1 - age) * 0.15})`;
      k.beginPath(); k.moveTo(p.x - Math.sin(p.dir) * a, p.y + Math.cos(p.dir) * a); k.lineTo(q.x - Math.sin(q.dir) * b, q.y + Math.cos(q.dir) * b);
      k.lineTo(q.x + Math.sin(q.dir) * b, q.y - Math.cos(q.dir) * b); k.lineTo(p.x + Math.sin(p.dir) * a, p.y - Math.cos(p.dir) * a); k.fill();
    }
  }

  private flotsam(k: CanvasRenderingContext2D, d: Drift) {
    k.save();
    k.globalAlpha = Math.min(1, d.life / 5);
    k.translate(d.x, d.y + Math.sin(this.time * 1.7 + d.x) * 0.5);
    k.rotate(d.dir);
    if (d.kind === "plank") { k.fillStyle = "#6e4a26"; k.fillRect(-3.2, -0.6, 6.4, 1.2); }
    else if (d.kind === "barrel") { k.fillStyle = "#8a5d30"; k.beginPath(); k.ellipse(0, 0, 1.8, 1.3, 0, 0, TAU); k.fill(); k.strokeStyle = "#33200f"; k.lineWidth = 0.35; k.stroke(); }
    else {
      k.fillStyle = "rgba(226,246,244,.4)"; k.beginPath(); k.arc(0, 0, 2.1 + Math.sin(this.time * 4 + d.y) * 0.5, 0, TAU); k.fill();
      k.fillStyle = this.colors[d.side]; k.beginPath(); k.ellipse(-0.6, 0, 0.9, 1.3, 0, 0, TAU); k.fill();
      k.fillStyle = "#e0b48c"; k.beginPath(); k.arc(0.4, 0, 0.8, 0, TAU); k.fill();
    }
    k.restore();
  }

  private cloud(k: CanvasRenderingContext2D, p: Puff) {
    k.globalAlpha = Math.min(1, p.life / p.max * 1.4) * p.a;
    k.drawImage(this.art[p.kind], p.x - p.r * 1.6, p.y - p.r * 1.6, p.r * 3.2, p.r * 3.2);
  }

  private ship(k: CanvasRenderingContext2D, s: SeaShip, i: number, places: { x: number; y: number; dir: number }[]) {
    const p = places[i], color = this.colors[s.side], { long, wide } = HULL_SIZE[s.kind];
    const down = s.state === "sinking" ? Math.min(1, s.sinking / 7) : 0;
    k.save();
    k.translate(p.x, p.y + Math.sin(this.time * 1.1 + s.phase) * 0.5);
    k.rotate(p.dir);
    // Glow of the side, as under the soldiers on land.
    if (s.state !== "taken") { k.globalAlpha = (1 - down) * 0.55; k.drawImage(this.glow[s.side], -long * 1.05, -wide * 1.9, long * 2.1, wide * 3.8); }
    k.globalAlpha = 1 - down * 0.96;
    if (s.look === "beast") { this.beast(k, s); k.restore(); return; }
    k.scale(SHIP_DRAW * (1 - down * 0.12), SHIP_DRAW * (1 + Math.sin(this.time * 1.4 + s.phase) * 0.018) * (1 - down * 0.4));
    // Shadow on the water.
    k.save(); k.rotate(-p.dir); k.translate(2.4, 4); k.rotate(p.dir);
    k.fillStyle = "rgba(2,20,30,.38)"; k.beginPath(); k.ellipse(0, 0, long * 0.54, wide * 0.58, 0, 0, TAU); k.fill(); k.restore();
    if (s.look === "ghost") k.globalAlpha *= 0.72 + Math.sin(this.time * 2.2 + s.phase) * 0.12;
    const hull = hullPicture(s.kind, color, s.look);
    k.drawImage(hull, -hull.width / SCALE / 2, -hull.height / SCALE / 2, hull.width / SCALE, hull.height / SCALE);
    for (const f of this.fallen[i]) this.figure(k, f.x, f.y, f.dir, sailorPicture(color, s.look, 3, f.hat), 3.6);
    for (const m of this.crews[i]) if (m.across < 0.08) this.sailor(k, s, m, m.x, m.y, m.face);
    if (down < 0.75) {
      const torn = s.hull < s.maxHull * 0.55 || s.look === "ghost", sail = sailPicture(s.kind, color, s.look, torn);
      const furled = s.state === "taken" ? 0.35 : s.state === "board" ? 0.6 : 0.88 + Math.sin(this.time * 1.9 + s.phase) * 0.06;
      // During hand-to-hand fighting the sails are half lowered and thin, so the deck can be seen.
      k.globalAlpha *= s.state === "board" ? 0.42 : s.state === "taken" ? 0.5 : 0.9;
      k.save(); k.rotate(Math.sin(this.time * 0.6 + s.phase) * 0.05);
      k.scale(1, furled);
      k.drawImage(sail, -sail.width / SCALE / 2, -sail.height / SCALE / 2, sail.width / SCALE, sail.height / SCALE);
      k.restore();
    }
    // The flag at the stern; a taken ship flies the victor's.
    k.globalAlpha = 1 - down;
    const flag = s.state === "taken" ? this.colors[1 - s.side] : color, wave = this.time * 5 + s.phase;
    k.fillStyle = flag; k.strokeStyle = "rgba(250,235,200,.8)"; k.lineWidth = 0.35;
    k.beginPath(); k.moveTo(-long / 2, -1.6); k.quadraticCurveTo(-long / 2 - 3, -1.6 + Math.sin(wave) * 1.4, -long / 2 - 7, -1.6 + Math.sin(wave + 1) * 1.5);
    k.lineTo(-long / 2 - 7, 1.8 + Math.sin(wave + 1) * 1.5); k.quadraticCurveTo(-long / 2 - 3, 1.8 + Math.sin(wave) * 1.4, -long / 2, 1.6); k.closePath(); k.fill(); k.stroke();
    k.restore();
    if (s.state === "fight" || s.state === "board" || s.state === "flee") this.bar(k, s, p);
  }

  private bar(k: CanvasRenderingContext2D, s: SeaShip, p: { x: number; y: number }) {
    const w = 26, y = p.y - 27, hull = s.hull / s.maxHull, crew = s.crew / s.maxCrew;
    k.fillStyle = "rgba(8,14,18,.68)"; k.fillRect(p.x - w / 2 - 0.7, y - 0.7, w + 1.4, 5);
    k.fillStyle = hull > 0.5 ? "#d9b765" : hull > 0.25 ? "#d98a3c" : "#cf4a34"; k.fillRect(p.x - w / 2, y, w * hull, 2);
    k.fillStyle = "#8fc2d8"; k.fillRect(p.x - w / 2, y + 2.6, w * crew, 1);
  }

  private figure(k: CanvasRenderingContext2D, x: number, y: number, dir: number, img: HTMLCanvasElement, size: number) {
    k.save(); k.translate(x, y); k.rotate(dir); k.drawImage(img, -size / 2, -size / 2, size, size); k.restore();
  }

  private sailor(k: CanvasRenderingContext2D, s: SeaShip, m: Man, x: number, y: number, face: number) {
    const a = k.globalAlpha;
    k.globalAlpha = a * 0.7; k.drawImage(this.glow[s.side], x - 2, y - 2, 4, 4); k.globalAlpha = a;
    this.figure(k, x, y, face, sailorPicture(this.colors[s.side], s.look, m.blow > 0 ? 2 : Math.floor(m.step) % 2, m.hat), 3.9);
  }

  private boarders(k: CanvasRenderingContext2D, i: number, places: { x: number; y: number; dir: number }[]) {
    const s = this.sim.ships[i], o = s.grapple;
    if (o === undefined) return;
    const a = places[i], b = places[o], foe = this.sim.ships[o];
    // Planks and ropes between the rails.
    if (i < o && foe.look !== "beast" && s.look !== "beast") for (const l of [-13, -2, 10]) {
      const x = (a.x + b.x) / 2 + Math.cos(a.dir) * l, y = (a.y + b.y) / 2 + Math.sin(a.dir) * l, to = Math.atan2(b.y - a.y, b.x - a.x);
      k.save(); k.translate(x, y); k.rotate(to); k.fillStyle = "#5b3b1c"; k.fillRect(-6.5, -1.1, 13, 2.2); k.fillStyle = "#b08a52"; k.fillRect(-6.3, -0.8, 12.6, 1.6); k.restore();
    }
    for (const m of this.crews[i]) {
      if (m.across < 0.08) continue;
      const own = [a.x + (Math.cos(a.dir) * m.x - Math.sin(a.dir) * m.y) * SHIP_DRAW, a.y + (Math.sin(a.dir) * m.x + Math.cos(a.dir) * m.y) * SHIP_DRAW];
      const there = [b.x + Math.cos(b.dir) * m.x * SHIP_DRAW + Math.sin(m.bold * 90) * 5, b.y + Math.sin(b.dir) * m.x * SHIP_DRAW + Math.cos(m.bold * 90) * 5];
      const t = m.across, x = lerp(own[0], there[0], t), y = lerp(own[1], there[1], t) - Math.sin(t * Math.PI) * 4;
      k.save(); k.translate(x, y); k.scale(SHIP_DRAW, SHIP_DRAW);
      this.sailor(k, s, m, 0, 0, t < 1 ? Math.atan2(there[1] - own[1], there[0] - own[0]) : m.face + m.bold * 6);
      k.restore();
    }
  }

  private beast(k: CanvasRenderingContext2D, s: SeaShip) {
    const color = this.colors[s.side], reach = s.state === "board" ? 1.25 : 0.95;
    for (let i = 0; i < 9; i++) {
      const base = (i / 9) * TAU + 0.3, n = 13;
      let x = Math.cos(base) * 15, y = Math.sin(base) * 8, a = base;
      for (let j = 0; j < n; j++) {
        a += Math.sin(this.time * 1.5 + i * 1.9 + j * 0.42) * 0.24;
        x += Math.cos(a) * 3.1 * reach; y += Math.sin(a) * 3.1 * reach;
        const r = 3.5 * (1 - j / n) + 0.5;
        k.fillStyle = "rgba(3,22,20,.75)"; k.beginPath(); k.arc(x, y, r + 0.6, 0, TAU); k.fill();
        k.fillStyle = color; k.beginPath(); k.arc(x, y, r, 0, TAU); k.fill();
        k.fillStyle = "rgba(226,255,216,.3)"; k.beginPath(); k.arc(x - r * 0.3, y - r * 0.35, r * 0.42, 0, TAU); k.fill();
      }
    }
    const img = beastPicture(color), z = 1.5 + Math.sin(this.time * 1.3) * 0.03;
    k.drawImage(img, -img.width / SCALE / 2 * z, -img.height / SCALE / 2 * z, img.width / SCALE * z, img.height / SCALE * z);
    k.rotate(-this.at(s.id).dir);
    this.bar(k, s, { x: 0, y: -6 });
  }

  private shade(k: CanvasRenderingContext2D) {
    // A slow cloud over the water.
    const x = (this.time * 7) % (SEA_W + 900) - 450;
    const g = k.createRadialGradient(x, SEA_H * 0.4, 40, x, SEA_H * 0.4, 380);
    g.addColorStop(0, "rgba(4,18,28,.2)"); g.addColorStop(1, "rgba(4,18,28,0)");
    k.fillStyle = g; k.fillRect(-160, -160, SEA_W + 320, SEA_H + 320);
  }

  strength(side: 0 | 1) {
    return this.sim.strength(side);
  }

  afloat(side: 0 | 1) {
    return this.sim.ships.filter((s) => s.side === side && (s.state === "fight" || s.state === "board" || s.state === "flee")).length;
  }
}

const fleet = (s: Ships) => [s.warship && `${s.warship} wojenne`, s.transport && `${s.transport} transportowe`].filter(Boolean).join(", ") || "żaden statek";
const remains = (s: Ships) => (countShips(s) ? `Zostały: ${fleet(s)}.` : "Nie ocalał żaden.");
const SPEEDS = [1, 2, 4];

/** Watching a sea battle: nothing to command, the same simulation that decided it plays again. */
export function SeaBattleView({ data, record, onClose }: { data: GameData; record: SeaBattleRecord; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [run, setRun] = useState(0);
  const stage = useMemo(() => new SeaStage(record), [record.id, run]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dev hook for automated checks, like window.__game.
  if (import.meta.env.DEV) (window as unknown as { __stage?: SeaStage }).__stage = stage;
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const live = useRef({ paused, speed });
  live.current = { paused, speed };
  const [, tick] = useState(0);
  const [free, setFree] = useState(false);

  useEffect(() => {
    let id = 0, last = performance.now(), shown = 0;
    const loop = (now: number) => {
      const el = canvas.current, dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (el) {
        const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(h * dpr); }
        if (!live.current.paused) for (let i = 0; i < live.current.speed; i++) stage.advance(dt);
        stage.frame(dt, w, h);
        stage.draw(el.getContext("2d")!, w, h, dpr);
        if (now - shown > 250) { shown = now; tick((n) => n + 1); }
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [stage]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const pointers = new Map<number, [number, number]>();
    let pinch = 0;
    const zoom = (f: number, cx: number, cy: number) => {
      const box = el.getBoundingClientRect(), fit = stage.fit(box.width, box.height), px = cx - box.left - box.width / 2, py = cy - box.top - box.height / 2;
      const a = fit * stage.cam.z;
      stage.cam.z = Math.max(0.9, Math.min(6, stage.cam.z * f));
      const b = fit * stage.cam.z;
      stage.cam.x += px / a - px / b; stage.cam.y += py / a - py / b;
      stage.free = true; setFree(true);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); };
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
    const move = (e: PointerEvent) => {
      const was = pointers.get(e.pointerId);
      if (!was) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 1) {
        const s = stage.fit(el.clientWidth, el.clientHeight) * stage.cam.z;
        stage.cam.x -= (e.clientX - was[0]) / s; stage.cam.y -= (e.clientY - was[1]) / s;
        stage.free = true; setFree(true);
      } else {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d;
      }
    };
    const up = (e: PointerEvent) => { pointers.delete(e.pointerId); pinch = 0; };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [stage]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.code === "Space") setPaused((p) => !p);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);

  const [me, foe] = record.setup.sides, over = stage.sim.result, a = stage.strength(0), b = stage.strength(1);
  const { result } = record;
  return (
    <div className="sea-battle" role="dialog" aria-label={`Bitwa morska: ${me.name} i ${foe.name}`}>
      <canvas ref={canvas} aria-label="Podgląd bitwy morskiej" />
      <header className="sea-head wframe">
        <div className="sea-side"><b><i style={{ background: me.color }} />{me.name}</b><small>statki w walce: {stage.afloat(0)}</small></div>
        <div className="sea-mid">
          <strong>Bitwa morska</strong>
          <div className="sea-balance" aria-hidden="true"><span style={{ flexGrow: Math.max(0.02, a), background: me.color }} /><span style={{ flexGrow: Math.max(0.02, b), background: foe.color }} /></div>
          <small>{record.place} · {formatDate(record.date, data.content.rules.calendar.monthNames)}</small>
        </div>
        <div className="sea-side sea-right"><b>{foe.name}<i style={{ background: foe.color }} /></b><small>statki w walce: {stage.afloat(1)}</small></div>
      </header>
      {over && (
        <section className="sea-result wframe">
          <div className="titlebar">{result.winner === 0 ? "Zwycięstwo" : "Klęska"}</div>
          <div className="parchment">
            <p>Walczyły: {fleet(me.ships)}. {remains(result.left[0])}</p>
            <p>{foe.name}: {foe.look === "beast" ? (result.winner === 0 ? "bestia pokonana." : "bestia odpływa w głębinę.") : `${fleet(foe.ships)}. ${remains(result.left[1])}`}</p>
            {countShips(result.prizes) > 0 && <p>{result.winner === 0 ? "Zdobyte statki" : "Statki w rękach wroga"}: {fleet(result.prizes)}.</p>}
          </div>
        </section>
      )}
      <footer className="sea-controls wframe">
        {!over && <button type="button" className="slot" onClick={() => setPaused(!paused)} aria-label={paused ? "Graj" : "Pauza"} title="Spacja"><Icon name={paused ? "play" : "pause"} size={15} /></button>}
        {!over && SPEEDS.map((s) => <button type="button" key={s} className="btn" aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>)}
        {!over && <button type="button" className="btn" onClick={() => stage.finish()}>Do końca</button>}
        {over && <button type="button" className="btn" onClick={() => { setRun(run + 1); setFree(false); setPaused(false); }}>Obejrzyj jeszcze raz</button>}
        {free && <button type="button" className="btn" onClick={() => { stage.free = false; setFree(false); }}>Śledź bitwę</button>}
        <button type="button" className="btn" onClick={onClose}>Zamknij</button>
      </footer>
    </div>
  );
}

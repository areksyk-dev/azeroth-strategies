import type { Id, Vec2, WorldDef } from "../data/types";
import { generateSite, inPoly, type BattleSiteDef, type Culture, type LandmarkStyle, type SiteFeature } from "./field";
import { walledTown, type WallPlan } from "./towns";

/**
 * Every place on the map gets a battlefield that fits it. The generator lays out the land from
 * the terrain; then the place's kind (farm, mine, quarry, temple, watchtower, port, ruins,
 * crossroads...) and who built it (humans, orcs and ogres, trolls, goblins, dwarves) shape what
 * stands there, and the key places of the map get their own plans: the Dark Portal, Karazhan,
 * Blackrock Mountain, Gurubashi Arena, Zul'Gurub, the sunken temple, Booty Bay and others.
 * All plans are ours; nothing is traced from any game.
 */

const W = 360, H = 248, CX = W / 2, CY = H / 2;

const CULTURE: Record<Id, Culture> = {
  s_stonard: "orc", s_gromgol: "orc", s_blackrock_mountain: "orc", s_blackrock_stronghold: "orc", s_black_tooth_hovel: "orc",
  s_flame_crest: "orc", s_blackrock_crossroads: "orc", s_cinder_crossroads: "orc", s_ember_crossroads: "orc", s_blackrock_altar: "orc",
  s_altar_of_storms: "orc", s_dark_portal: "orc", s_portal_crossroads: "orc",
  s_moshogg: "orc", s_dreadmaul_hold: "orc", s_dreadmaul_post: "orc", s_dreadmaul_rock: "orc", s_dreadmaul_crossroads: "orc",
  s_zul_gurub: "troll", s_zul_gate: "troll", s_nazferiti: "troll", s_nazferiti_crossroads: "troll", s_atal_hakkar: "troll",
  s_booty_bay: "goblin", s_bogpaddle: "goblin",
  s_thaurissan_ruins: "dwarf", s_chiselgrip: "dwarf",
};

/** Walled places (beyond Stormwind and the two keeps in towns.ts). */
const WALLED: Record<Id, WallPlan> = {
  s_stormwind: { rect: [128, 26, 344, 222], chamfer: 20, gates: ["W", "N", "S"], gx: 262, square: true, church: true, hall: true, garden: true, density: 0.93 },
  s_stonewatch_keep: { rect: [214, 74, 322, 174], chamfer: 12, gates: ["W"], density: 0.55 },
  s_nethergarde_keep: { rect: [214, 74, 322, 174], chamfer: 12, gates: ["W"], density: 0.45 },
  // The orc town in the swamp behind a palisade, the great hut at its back.
  s_stonard: { rect: [176, 50, 330, 198], chamfer: 18, gates: ["W", "N"], gx: 250, wood: true, keep: "hut", density: 0.42 },
  s_blackrock_stronghold: { rect: [200, 60, 330, 188], chamfer: 14, gates: ["W"], wood: true, keep: "hut", density: 0.35 },
};

const HOUSES: Record<string, number> = {
  capital: 16, major_site: 16, village: 9, farm: 2, lumber: 4, quarry: 2, mine: 3, temple: 2, watchtower: 2, crossroads: 1, ruins: 0, port: 7,
};

function rng(id: Id) {
  let s = 0;
  for (const c of id) s = (s * 31 + c.charCodeAt(0)) % 100003;
  s += 13;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

const box = (at: Vec2, w: number, h: number): Vec2[] => [[at[0] - w / 2, at[1] - h / 2], [at[0] + w / 2, at[1] - h / 2], [at[0] + w / 2, at[1] + h / 2], [at[0] - w / 2, at[1] + h / 2]];
const ring = (at: Vec2, r: number, ry = r, n = 20, jag = 0, rnd = Math.random): Vec2[] =>
  Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2, f = 1 + (rnd() - 0.5) * jag; return [at[0] + Math.cos(a) * r * f, at[1] + Math.sin(a) * ry * f] as Vec2; });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** A site under construction: helpers to clear ground and add landmarks. */
class Plan {
  features: SiteFeature[];
  constructor(public site: BattleSiteDef, public rnd: () => number) { this.features = [...site.features]; }
  /** Remove houses, farms, woods and hills standing where `inside` says. */
  clear(inside: (p: Vec2) => boolean, what: SiteFeature["kind"][] = ["building", "farm", "forest", "hill"]) {
    this.features = this.features.filter((f) => {
      if (!what.includes(f.kind)) return true;
      if (f.kind === "building") return !inside(f.at);
      if (f.kind === "hill") return !inside(f.at);
      if (f.kind === "farm" || f.kind === "forest") return !f.poly.some(inside);
      return true;
    });
  }
  houses(keep: number) {
    let n = 0;
    this.features = this.features.filter((f) => f.kind !== "building" || !!f.style || n++ < keep);
  }
  add(style: LandmarkStyle, at: Vec2, size: Vec2, rot = 0, label?: string) {
    this.clear((p) => Math.abs(p[0] - at[0]) < size[0] / 2 + 8 && Math.abs(p[1] - at[1]) < size[1] / 2 + 8, ["building", "farm", "forest"]);
    this.features.push({ kind: "building", at, size, rot, style, ...(label ? { label } : {}) });
  }
  /** Small props scattered around a point (graves, stones, logs, braziers), clear of each other. */
  scatter(style: LandmarkStyle, at: Vec2, r: number, n: number, size: Vec2, avoid: (p: Vec2) => boolean = () => false) {
    const put: Vec2[] = [];
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const a = this.rnd() * Math.PI * 2, d = Math.sqrt(this.rnd()) * r;
      const p: Vec2 = [at[0] + Math.cos(a) * d, at[1] + Math.sin(a) * d];
      if (avoid(p) || put.some((q) => dist(p, q) < Math.max(...size) + 2) || this.blocked(p, Math.max(...size))) continue;
      this.features.push({ kind: "building", at: p, size, rot: this.rnd() * Math.PI, style });
      put.push(p);
      i++;
    }
  }
  blocked(p: Vec2, r: number) {
    return this.features.some((f) => (f.kind === "building" && dist(f.at, p) < Math.max(...f.size) / 2 + r)
      || (f.kind === "road" && f.path.some((q, i) => i > 0 && segDist(p, f.path[i - 1], q) < f.width / 2 + r / 2))
      || ((f.kind === "sea") && inPoly(p, f.poly))
      || (f.kind === "river" && f.path.some((q, i) => i > 0 && segDist(p, f.path[i - 1], q) < f.width / 2 + r / 2)));
  }
  /** Open water over `poly`; whatever stood there is gone. */
  sea(poly: Vec2[]) {
    this.clear((p) => inPoly(p, poly), ["building", "farm", "forest", "hill"]);
    this.features = this.features.filter((f) => !(f.kind === "river" && f.path.some((p) => inPoly(p, poly))) && !(f.kind === "ford" && inPoly(f.at, poly)) && !(f.kind === "bridge" && inPoly(f.at, poly)));
    // Water goes first, so piers and bridges drawn later stand on it.
    this.features.unshift({ kind: "sea", poly });
  }
  done(extra: Partial<BattleSiteDef> = {}): BattleSiteDef {
    return { ...this.site, features: this.features, ...extra };
  }
}

function segDist(p: Vec2, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** The battlefield of a place on the map. */
export function placeSite(id: Id, name: string, terrain: Id, kind: Id | undefined, look?: string): BattleSiteDef {
  const culture: Culture = CULTURE[id] ?? (look === "burning steppes" ? "orc" : "human");
  const k = kind ?? "village";
  const base: BattleSiteDef = { ...generateSite(id, name, terrain, true, HOUSES[k] ?? 9, look), ...(look ? { look } : {}), culture };
  const rnd = rng(id);
  const walled = WALLED[id];
  if (walled) return walledTown(base, walled);
  const special = SPECIAL[id];
  if (special) return special(new Plan(base, rnd));
  const kindPlan = KIND[k];
  return kindPlan ? kindPlan(new Plan(base, rnd), culture) : base;
}

/** By kind of place. */
const KIND: Record<string, (p: Plan, c: Culture) => BattleSiteDef> = {
  farm: (p) => {
    for (let i = 0; i < 4; i++) {
      const cx = CX + (p.rnd() < 0.5 ? -1 : 1) * (60 + p.rnd() * 70), cy = CY + (p.rnd() < 0.5 ? -1 : 1) * (40 + p.rnd() * 40);
      const poly = box([cx, cy], 50 + p.rnd() * 30, 34 + p.rnd() * 20);
      if (p.blocked([cx, cy], 30) || p.features.some((f) => f.kind === "farm" && f.poly.some((q) => inPoly(q, poly)))) continue;
      p.features.push({ kind: "farm", poly });
    }
    p.scatter("stones", [CX, CY], 40, 3, [3, 3]);
    return p.done();
  },
  lumber: (p) => {
    // Logging camp: a clearing with log piles and a sawmill in the middle of the woods.
    for (let i = 0; i < 3; i++) {
      const c: Vec2 = [40 + p.rnd() * (W - 80), p.rnd() < 0.5 ? 20 + p.rnd() * 50 : H - 70 + p.rnd() * 50];
      p.features.push({ kind: "forest", poly: ring(c, 34 + p.rnd() * 20, 26 + p.rnd() * 14, 10, 0.4, p.rnd) });
    }
    p.add("hall", [CX + 30, CY - 22], [16, 9], 0, "Tartak");
    p.scatter("logs", [CX, CY + 10], 45, 8, [7, 3]);
    return p.done();
  },
  quarry: (p, c) => {
    // A cut hillside with blocks of stone lying about.
    const at: Vec2 = [CX + 50, CY - 55];
    p.clear((q) => dist(q, at) < 60);
    p.features.push({ kind: "hill", at, r: 46, h: 12 });
    p.scatter("stones", [at[0], at[1] + 30], 40, 10, [4, 4]);
    if (c === "dwarf") p.add("statue", [CX - 30, CY - 20], [6, 6], 0, "Posąg");
    return p.done();
  },
  mine: (p, c) => {
    // A hill with the mine's mouth on its southern side, spoil heaps and carts of ore.
    const at: Vec2 = [CX + 40, CY - 60];
    p.clear((q) => dist(q, at) < 65);
    p.features.push({ kind: "hill", at, r: 58, h: 18 });
    p.add("mine", [at[0], at[1] + 30], [12, 8], 0, "Wejście do kopalni");
    p.scatter("stones", [at[0] - 10, at[1] + 48], 26, 6, [3.5, 3.5]);
    if (c === "orc") p.scatter("hut", [CX - 40, CY + 30], 50, 4, [9, 9]);
    return p.done();
  },
  temple: (p, c) => {
    if (c === "troll") p.add("ziggurat", [CX + 50, CY - 30], [40, 40], 0, "Świątynia");
    else if (c === "orc") altarRing(p, [CX + 40, CY - 30]);
    else p.add("chapel", [CX + 40, CY - 34], [24, 12], 0, "Kaplica");
    return p.done();
  },
  watchtower: (p, c) => {
    // A tower behind a ring of stakes on a rise of ground.
    const at: Vec2 = [CX + 50, CY - 40];
    p.clear((q) => dist(q, at) < 40);
    p.features.push({ kind: "hill", at, r: 40, h: 6 });
    p.features.push({ kind: "walls", poly: ring(at, 24, 24, 14), gates: [[at[0], at[1] + 24]], width: 2, wood: true });
    p.add(c === "orc" ? "hut" : "watchtower", at, [9, 9], 0, "Wieża strażnicza");
    if (c === "orc") p.scatter("brazier", at, 18, 3, [1.5, 1.5]);
    return p.done();
  },
  crossroads: (p) => {
    // A north-south road crosses the east-west one at a signpost.
    p.features.push({ kind: "road", path: [[CX + (p.rnd() - 0.5) * 40, -2], [CX, CY], [CX + (p.rnd() - 0.5) * 40, H + 2]], width: 6 });
    p.clear((q) => dist(q, [CX, CY]) < 30, ["building", "farm"]);
    p.add("post", [CX + 7, CY + 7], [1.5, 1.5], 0.6, "Drogowskaz");
    return p.done();
  },
  ruins: (p) => {
    // Broken walls of what once stood here, overgrown.
    p.houses(0);
    p.scatter("ruin", [CX + 20, CY], 90, 12, [10, 8]);
    p.scatter("stones", [CX, CY], 110, 8, [3, 3]);
    return p.done();
  },
  port: (p) => {
    coast(p, "S");
    return p.done();
  },
};

/** The sea along one edge, with piers out from the shore. */
function coast(p: Plan, side: "S" | "E", depth = 70) {
  const pts: Vec2[] = [];
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    if (side === "S") pts.push([-60 + t * (W + 120), H - depth + Math.sin(t * 6 + p.rnd()) * 10]);
    else pts.push([W - depth + Math.sin(t * 5 + p.rnd()) * 12, -60 + t * (H + 120)]);
  }
  const poly: Vec2[] = side === "S" ? [...pts, [W + 60, H + 80], [-60, H + 80]] : [...pts, [W + 80, H + 60], [W + 80, -60]];
  p.sea(poly);
  // Piers: from the shore out over the water.
  for (let i = 0; i < 3; i++) {
    const t = 0.3 + i * 0.18;
    if (side === "S") {
      const x = W * t, y = H - depth + Math.sin(t * 6) * 10;
      p.features.push({ kind: "building", at: [x, y + 12], size: [5, 26], rot: 0, style: "pier" });
    } else {
      const y = H * t, x = W - depth;
      p.features.push({ kind: "building", at: [x + 12, y], size: [5, 26], rot: Math.PI / 2, style: "pier" });
    }
  }
}

function altarRing(p: Plan, at: Vec2) {
  p.clear((q) => dist(q, at) < 34);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    p.features.push({ kind: "building", at: [at[0] + Math.cos(a) * 18, at[1] + Math.sin(a) * 18], size: [3, 2], rot: a, style: "stones" });
  }
  p.features.push({ kind: "building", at, size: [9, 9], rot: 0, style: "altar", label: "Ołtarz" });
}

/** Key places with their own plans. */
const SPECIAL: Record<Id, (p: Plan) => BattleSiteDef> = {
  // The great gate between worlds: a stepped stone platform with two towering pillars and the
  // rift of green fire between them, braziers along the approach, war camps on either side.
  s_dark_portal: (p) => {
    p.houses(0);
    p.features = p.features.filter((f) => f.kind !== "farm");
    const at: Vec2 = [272, CY];
    p.clear((q) => dist(q, at) < 90);
    p.features = p.features.filter((f) => f.kind !== "road" && f.kind !== "river" && f.kind !== "ford" && f.kind !== "bridge");
    p.features.push({ kind: "road", path: [[-2, CY + 10], [120, CY], [at[0] - 30, CY]], width: 14 });
    p.add("portal", at, [80, 24], Math.PI / 2, "Mroczny Portal");
    for (let x = 140; x < at[0] - 34; x += 22) for (const s of [-1, 1]) p.features.push({ kind: "building", at: [x, CY + s * 13], size: [1.6, 1.6], rot: 0, style: "brazier" });
    p.scatter("tent", [150, CY - 70], 40, 5, [8, 8]);
    p.scatter("tent", [150, CY + 70], 40, 5, [8, 8]);
    p.scatter("stones", [220, CY], 120, 14, [3.5, 3.5]);
    return p.done();
  },
  // The lonely tower of a mad sorcerer: a spire inside a broken wall, its yard full of dead trees.
  s_karazhan: (p) => {
    p.houses(0);
    const at: Vec2 = [262, CY];
    p.clear((q) => dist(q, at) < 70);
    p.features.push({ kind: "walls", poly: ring(at, 52, 46, 16), gates: [[at[0] - 52, at[1]]], width: 4 });
    p.features = p.features.filter((f) => f.kind !== "road" && f.kind !== "river" && f.kind !== "ford" && f.kind !== "bridge");
    p.features.push({ kind: "road", path: [[-2, CY + 16], [100, CY + 4], [at[0] - 52, CY], [at[0] - 18, CY]], width: 8 });
    p.add("spire", at, [22, 22], 0, "Wieża");
    p.add("hall", [at[0] + 2, at[1] + 30], [20, 9], Math.PI, "Stajnie");
    p.scatter("grave", [150, CY - 60], 34, 14, [1.4, 2.4]);
    return p.done();
  },
  s_tower_of_azora: (p) => { p.houses(2); p.add("spire", [CX + 40, CY - 34], [12, 12], 0, "Wieża maga"); return p.done(); },
  s_ilgalar_tower: (p) => { p.houses(0); p.add("spire", [CX + 40, CY - 34], [12, 12], 0, "Wieża"); p.scatter("ruin", [CX + 40, CY - 34], 50, 5, [9, 7]); return p.done(); },
  // The black mountain: a wall of rock along the east, lava pouring from it, the war camp below.
  s_blackrock_mountain: (p) => {
    p.houses(0);
    p.features = p.features.filter((f) => f.kind !== "farm" && f.kind !== "ridge");
    p.features.push({ kind: "ridge", path: [[W - 20, -140], [W - 34, CY - 40], [W - 30, CY + 40], [W - 20, H + 140]], width: 150, h: 64 });
    p.features.push({ kind: "river", path: [[W - 70, -2], [W - 110, CY - 30], [W - 150, CY + 30], [W - 140, H + 2]], width: 10, lava: true });
    p.scatter("hut", [150, CY], 70, 9, [10, 10]);
    p.scatter("brazier", [150, CY], 80, 8, [1.6, 1.6]);
    return p.done();
  },
  // The ring where gladiators fight: a round stone wall with two gates, the floor of sand.
  s_gurubashi_arena: (p) => {
    p.houses(0);
    const at: Vec2 = [CX + 20, CY];
    p.clear((q) => dist(q, at) < 70);
    p.features.push({ kind: "walls", poly: ring(at, 46, 46, 24), gates: [[at[0] - 46, at[1]], [at[0] + 46, at[1]]], width: 7 });
    p.scatter("ruin", at, 110, 6, [10, 8], (q) => dist(q, at) < 60);
    return p.done({ culture: "troll" });
  },
  // A jungle city of stepped temples.
  s_zul_gurub: (p) => {
    p.houses(4);
    p.add("ziggurat", [270, CY], [50, 50], 0, "Wielka świątynia");
    p.add("ziggurat", [200, CY - 70], [26, 26], 0.2, "Świątynia");
    p.add("ziggurat", [200, CY + 70], [26, 26], -0.2, "Świątynia");
    p.scatter("brazier", [235, CY], 40, 6, [1.6, 1.6]);
    return p.done();
  },
  // The temple sunk in a lake of the swamp.
  s_atal_hakkar: (p) => {
    p.houses(0);
    const at: Vec2 = [CX + 30, CY];
    p.sea(ring(at, 90, 70, 22, 0.25, p.rnd));
    p.features.push({ kind: "building", at, size: [44, 44], rot: 0.3, style: "ziggurat", label: "Zatopiona świątynia" });
    p.scatter("ruin", [60, CY], 50, 5, [9, 7]);
    return p.done();
  },
  // A goblin port in a bay: the sea fills the east, shacks crowd the shore, piers out into the water.
  s_booty_bay: (p) => {
    p.clear((q) => q[0] > W - 140);
    coast(p, "E", 130);
    p.add("lighthouse", [W - 140, 30], [8, 8], 0, "Latarnia");
    return p.done();
  },
  s_westfall_lighthouse: (p) => {
    coast(p, "S", 80);
    p.add("lighthouse", [W * 0.7, H - 96], [9, 9], 0, "Latarnia");
    return p.done();
  },
  s_gromgol: (p) => { coast(p, "S", 70); return p.done(); },
  s_southwatch: (p) => { coast(p, "E", 90); return p.done(); },
  // The town by the lake.
  s_lakeshire: (p) => {
    p.sea(ring([CX + 10, 10], 150, 58, 24, 0.2, p.rnd));
    p.add("hall", [CX + 20, CY + 30], [18, 10], Math.PI, "Ratusz");
    return p.done();
  },
  s_everstill_landing: (p) => { coast(p, "S", 80); return p.done(); },
  // The abbey of the valley: a great church, its cloister and gardens.
  s_abbey: (p) => {
    p.houses(3);
    p.add("church", [CX + 40, CY - 40], [40, 18], 0, "Opactwo");
    p.add("hall", [CX + 40, CY - 4], [30, 10], Math.PI, "Krużganek");
    return p.done();
  },
  // A churchyard: rows of graves, the crypt, crooked trees.
  s_raven_cemetery: (p) => {
    p.houses(0);
    const at: Vec2 = [CX + 30, CY - 30];
    p.clear((q) => dist(q, at) < 60);
    for (let r = -3; r <= 3; r++) for (let c = -5; c <= 5; c++) if (p.rnd() < 0.8) p.features.push({ kind: "building", at: [at[0] + c * 6 + (p.rnd() - 0.5), at[1] + r * 7], size: [1.4, 2.4], rot: (p.rnd() - 0.5) * 0.3, style: "grave" });
    p.add("chapel", [at[0], at[1] - 40], [16, 9], 0, "Krypta");
    return p.done();
  },
  // Stone rings where dark rites were held.
  s_altar_of_storms: (p) => { p.houses(0); altarRing(p, [CX + 30, CY - 30]); return p.done(); },
  s_blackrock_altar: (p) => { p.houses(0); altarRing(p, [CX + 30, CY - 30]); p.scatter("hut", [CX - 60, CY + 30], 40, 3, [9, 9]); return p.done(); },
  // The fallen city of the fire dwarves: broken halls and a toppled statue.
  s_thaurissan_ruins: (p) => {
    p.houses(0);
    p.scatter("ruin", [CX + 20, CY], 110, 18, [14, 10]);
    p.add("statue", [CX - 10, CY - 30], [7, 7], 0.4, "Posąg");
    return p.done();
  },
  s_sentinel_hill: (p) => {
    const at: Vec2 = [CX + 40, CY - 40];
    p.clear((q) => dist(q, at) < 50);
    p.features.push({ kind: "hill", at, r: 52, h: 12 });
    p.add("watchtower", at, [10, 10], 0, "Wieża strażnicza");
    return p.done();
  },
};

/** What stands in the halls of a raid, by its look: terrain, props, and the thing behind the boss. */
const RAID_HALLS: Record<string, { terrain: Id; look?: string; culture: Culture; props: [LandmarkStyle, number, number, Vec2][]; heart: LandmarkStyle; size: Vec2 }> = {
  fire: { terrain: "volcanic", look: "burning steppes", culture: "dwarf", props: [["stones", 90, 10, [6, 6]], ["brazier", 80, 8, [1.8, 1.8]]], heart: "altar", size: [18, 18] },
  dragon: { terrain: "volcanic", look: "burning steppes", culture: "orc", props: [["brazier", 90, 12, [1.8, 1.8]], ["ruin", 100, 5, [12, 8]]], heart: "keep", size: [30, 20] },
  jungle: { terrain: "jungle", culture: "troll", props: [["stones", 100, 9, [4, 4]], ["ruin", 100, 6, [11, 9]], ["brazier", 70, 6, [1.6, 1.6]]], heart: "ziggurat", size: [36, 36] },
  temple: { terrain: "forest", culture: "troll", props: [["hut", 100, 5, [9, 9]], ["brazier", 80, 8, [1.6, 1.6]], ["stones", 90, 6, [4, 4]]], heart: "ziggurat", size: [32, 32] },
  sand: { terrain: "barren", culture: "human", props: [["ruin", 110, 10, [12, 9]], ["stones", 90, 10, [5, 5]]], heart: "spire", size: [14, 14] },
  tower: { terrain: "blasted", look: "deadwind pass", culture: "human", props: [["statue", 90, 8, [4, 4]], ["brazier", 80, 8, [1.6, 1.6]], ["grave", 90, 8, [1.4, 2.4]]], heart: "spire", size: [20, 20] },
  sun: { terrain: "plains", culture: "human", props: [["statue", 90, 8, [5, 5]], ["brazier", 90, 10, [1.6, 1.6]]], heart: "church", size: [36, 18] },
  time: { terrain: "forest", culture: "human", props: [["tent", 110, 10, [8, 8]], ["post", 90, 8, [2, 2]], ["logs", 80, 6, [7, 3]]], heart: "altar", size: [16, 16] },
  cave: { terrain: "marsh", culture: "orc", props: [["stones", 110, 16, [6, 5]], ["grave", 80, 8, [1.4, 2.4]]], heart: "ruin", size: [24, 18] },
};

/** The battlefield inside a raid: rock on both sides, the props of the place, and behind the boss the heart of its hall. */
export function raidSite(raid: Id, boss: number, name: string, theme: string): BattleSiteDef {
  const hall = RAID_HALLS[theme] ?? RAID_HALLS.cave, id = `${raid}:${boss}`;
  const p = new Plan({ ...generateSite(id, name, hall.terrain, false, 0, hall.look), ...(hall.look ? { look: hall.look } : {}), culture: hall.culture }, rng(id));
  p.features = p.features.filter((f) => f.kind !== "farm" && f.kind !== "ridge" && f.kind !== "road" && f.kind !== "river" && f.kind !== "ford" && f.kind !== "bridge");
  for (const y of [2, H - 2]) p.features.push({ kind: "ridge", path: Array.from({ length: 7 }, (_, k) => [-140 + k * ((W + 280) / 6), y + (p.rnd() - 0.5) * 22] as Vec2), width: 66, h: 46 });
  if (theme === "fire" || theme === "dragon") for (const x of [100 + p.rnd() * 40, 210 + p.rnd() * 40]) for (const s of [-1, 1])
    p.features.push({ kind: "river", path: [[x, CY + s * 34], [x + (p.rnd() - 0.5) * 40, CY + s * (64 + p.rnd() * 20)]], width: 9 + p.rnd() * 7, lava: true });
  // A free lane down the middle, where the lines meet.
  for (const [style, r, n, size] of hall.props) p.scatter(style, [CX, CY], r, n, size, (q) => Math.abs(q[1] - CY) < 14 || q[0] < 60 || q[0] > W - 60);
  p.add(hall.heart, [W - 24, CY], hall.size, Math.PI / 2, name);
  return p.done();
}

/** A town by size only (tests and old callers): a great town or a village. */
export const townSite = (id: Id, name: string, terrain: Id, major: boolean, look?: string) => placeSite(id, name, terrain, major ? "major_site" : "village", look);

/**
 * The battlefield of a settlement as the game uses it: the hand-made one when there is one, else
 * planned from the map (terrain, kind of place, its zone's look). The campaign and the 3D views
 * both use this, so a battle replays on the very field it was fought on.
 */
export function siteFor(data: { world: WorldDef; battlesites?: Record<Id, BattleSiteDef> }, city: Id): BattleSiteDef {
  const settlement = data.world.settlements.find((s) => s.id === city);
  const region = data.world.regions.find((r) => r.id === settlement?.region);
  const look = data.world.areas?.find((a) => a.id === region?.area)?.name?.toLowerCase();
  const hand = data.battlesites?.[city];
  if (hand) return { ...hand, look: hand.look ?? look };
  return placeSite(city, settlement?.name ?? city, region?.terrain ?? "plains", settlement?.kind, look);
}

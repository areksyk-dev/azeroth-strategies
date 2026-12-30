/**
 * The units standing in a place, man by man. Each walks on his own round houses and water to his
 * spot, goes where the player sends the unit, tours the points of interest while the scouts survey,
 * and gathers round the site the builders work on. This is the picture only: the campaign knows a
 * unit is in the place, not where in it.
 */
import type { Vec2 } from "../../core/data/types";
import type { WalkGrid } from "./walkGrid";

/** What the campaign has the unit doing here. */
export type Task =
  | { type: "idle" }
  | { type: "survey"; points: Vec2[] }
  | { type: "build"; at: Vec2; project: number };

export type Doing = "walk" | "idle" | "search" | "build";

export interface Man {
  p: Vec2; dir: number; path: Vec2[]; wait: number; pace: number;
  /** Speed now, picture pixels a second: men set off and stop gradually. */
  v: number;
  /** Where the man stands in the formation, to search around. */
  spot: Vec2;
  /** Walking a few steps about the point being searched, not marching anywhere. */
  stroll: boolean;
  steps: number;
}

export interface Squad {
  men: Man[];
  task: string;
  /** Where the player sent the unit; cleared when the campaign gives it something new to do. */
  order?: Vec2;
  /** Where the unit is heading or standing. */
  goal: Vec2;
  /** Survey tour: the point being visited and the time spent there. */
  stop: number;
  searched: number;
  doing: Doing;
}

/** A walking pace, picture pixels a second. */
const SPEED = 28;
/** How quickly a man gets up to it and comes to a halt. */
const ACCELERATION = 45;
/** Seconds between one man setting off and the next, so a party walks in file. */
const FILE_GAP = 0.35;
/** How far from his place a searching man wanders. */
const WANDER = 16;
/** Seconds a scout party searches one point before moving on. */
export const SEARCH_SECONDS = 8;

/** Formation offsets: a loose ring for a small party, ranks for a company. */
function formation(n: number): Vec2[] {
  if (n <= 6) return Array.from({ length: n }, (_, k) => {
    const a = (k * Math.PI * 2) / n + 0.4;
    return [Math.cos(a) * 14, Math.sin(a) * 12];
  });
  const cols = Math.ceil(Math.sqrt(n * 1.6)), rows = Math.ceil(n / cols);
  return Array.from({ length: n }, (_, k) => [((k % cols) - (cols - 1) / 2) * 14, (Math.floor(k / cols) - (rows - 1) / 2) * 14]);
}

export class Troops {
  readonly squads = new Map<number, Squad>();

  /** A place for a unit nobody has put anywhere: round the centre, away from the others. */
  private camp(grid: WalkGrid, centre: Vec2): Vec2 {
    const used = [...this.squads.values()].map((s) => s.goal);
    for (let k = 0; k < 200; k++) {
      const a = k * 2.399963 + 1.2, r = 80 + Math.sqrt(k) * 16;
      const p: Vec2 = [centre[0] + Math.cos(a) * r, centre[1] + Math.sin(a) * r * 0.75];
      if (grid.open(p) && grid.open([p[0] + 16, p[1]]) && grid.open([p[0] - 16, p[1]]) && used.every((u) => Math.hypot(u[0] - p[0], u[1] - p[1]) > 55)) return grid.nearest(p, centre);
    }
    return grid.nearest(centre);
  }

  /** The unit's squad; a new one stands at once in camp, or walks there from `from`. */
  squad(id: number, count: number, grid: WalkGrid, centre: Vec2, from?: Vec2): Squad {
    let squad = this.squads.get(id);
    if (squad && squad.men.length === count) return squad;
    const goal = squad?.goal ?? this.camp(grid, centre);
    const spots = this.spots(grid, goal, count, id);
    squad = {
      goal, task: squad?.task ?? "", order: squad?.order, stop: 0, searched: 0, doing: "idle",
      men: spots.map((spot, k) => {
        const p: Vec2 = from ? grid.nearest([from[0] + (k % 3) * 4, from[1] + (k % 2) * 4]) : spot;
        const man: Man = { p, dir: Math.PI / 2, path: [], wait: 0, pace: 0.95 + ((k * 37 + id * 11) % 10) / 100, v: 0, spot, stroll: false, steps: 0 };
        return man;
      }),
    };
    if (from) squad.men.forEach((man, k) => { man.path = grid.path(man.p, spots[k]).slice(1); man.wait = k * FILE_GAP; });
    this.squads.set(id, squad);
    return squad;
  }

  private spots(grid: WalkGrid, goal: Vec2, count: number, id: number): Vec2[] {
    const taken: Vec2[] = [];
    for (const [other, s] of this.squads) if (other !== id) for (const man of s.men) taken.push(man.path.at(-1) ?? man.p);
    return formation(count).map(([dx, dy]) => {
      const spot = grid.nearest([goal[0] + dx, goal[1] + dy], goal, taken, 10);
      taken.push(spot);
      return spot;
    });
  }

  private march(id: number, squad: Squad, grid: WalkGrid, goal: Vec2) {
    squad.goal = goal;
    const spots = this.spots(grid, goal, squad.men.length, id);
    // The man nearest the goal leads and the others follow in his steps, one after another.
    const rank = squad.men.map((man, i) => [Math.hypot(man.p[0] - goal[0], man.p[1] - goal[1]), i]).sort((a, b) => a[0] - b[0]);
    const lead = grid.path(squad.men[rank[0][1]].p, goal).slice(1);
    const way = lead.slice(0, -1);
    rank.forEach(([, i], k) => {
      const man = squad.men[i];
      const follows = way.length > 0 && grid.clear(man.p, way[0]) && grid.clear(way[way.length - 1], spots[i]);
      man.path = follows ? [...way, spots[i]] : grid.path(man.p, spots[i]).slice(1);
      man.spot = spots[i];
      man.stroll = false;
      // A big company sets off a few abreast, or the last man would wait for ever.
      man.wait = Math.floor(k / Math.ceil(rank.length / 6)) * FILE_GAP;
    });
    squad.searched = 0;
  }

  /** Send units to a point; several stand side by side. */
  send(ids: number[], at: Vec2, grid: WalkGrid) {
    const squads = ids.filter((id) => this.squads.has(id));
    squads.forEach((id, k) => {
      const squad = this.squads.get(id)!;
      const offset = (k - (squads.length - 1) / 2) * 64;
      const goal = grid.nearest([at[0] + offset, at[1]], grid.nearest(at, squad.men[0].p));
      squad.order = goal;
      this.march(id, squad, grid, goal);
    });
  }

  /** Move a unit on by `dt` seconds. */
  update(id: number, dt: number, task: Task, grid: WalkGrid, centre: Vec2): Squad {
    const squad = this.squads.get(id)!;
    const key = task.type === "build" ? `build:${task.project}` : task.type;
    if (key !== squad.task) {
      // New work from the campaign overrides where the player had put them; the first look does not.
      if (squad.task && task.type !== "idle") squad.order = undefined;
      const fresh = !squad.task;
      squad.task = key;
      squad.stop = 0;
      squad.searched = 0;
      if (!squad.order) {
        if (task.type === "survey" && task.points.length) this.march(id, squad, grid, grid.nearest(task.points[0], centre));
        else if (task.type === "build") this.march(id, squad, grid, grid.nearest(task.at, centre));
        else if (!fresh) this.march(id, squad, grid, this.camp(grid, centre));
      }
    }
    let walking = false;
    for (const man of squad.men) {
      if (!man.path.length) continue;
      if (!man.stroll) walking = true;
      if (man.wait > 0) { man.wait -= dt; continue; }
      let left = 0;
      for (let i = 0, from = man.p; i < man.path.length; from = man.path[i++]) left += Math.hypot(man.path[i][0] - from[0], man.path[i][1] - from[1]);
      const pace = SPEED * man.pace * (man.stroll ? 0.5 : 1);
      man.v = Math.min(man.v + ACCELERATION * dt, pace, Math.max(6, Math.sqrt(2 * ACCELERATION * left)));
      let go = man.v * dt;
      while (go > 0 && man.path.length) {
        const [x, y] = man.path[0], dx = x - man.p[0], dy = y - man.p[1], d = Math.hypot(dx, dy);
        if (d > 0.01) man.dir = Math.atan2(dy, dx);
        if (d <= go) { man.p = [x, y]; man.path.shift(); go -= d; }
        else { man.p = [man.p[0] + (dx / d) * go, man.p[1] + (dy / d) * go]; go = 0; }
      }
      if (!man.path.length) man.v = 0;
    }
    if (walking) squad.doing = "walk";
    else if (task.type === "survey") {
      squad.doing = "search";
      squad.searched += dt;
      this.look(id, squad, grid, dt);
      if (!squad.order && task.points.length > 1 && squad.searched >= SEARCH_SECONDS) {
        squad.stop = (squad.stop + 1) % task.points.length;
        squad.searched = 0;
        this.march(id, squad, grid, grid.nearest(task.points[squad.stop], centre));
      }
    } else if (task.type === "build" && !squad.order) {
      squad.doing = "build";
      // Work faces the site.
      for (const man of squad.men) man.dir = Math.atan2(squad.goal[1] - man.p[1], squad.goal[0] - man.p[0]);
    } else squad.doing = "idle";
    return squad;
  }

  /** Searching: each man stands and looks, then walks a few steps and looks again. */
  private look(id: number, squad: Squad, grid: WalkGrid, dt: number) {
    squad.men.forEach((man, k) => {
      if (man.path.length) return;
      man.wait -= dt;
      if (man.wait > 0) return;
      const seed = ++man.steps * 2.399963 + k * 1.7 + id;
      man.wait = 1.2 + ((man.steps * 37 + k * 53) % 20) / 10;
      const near: Vec2 = [man.spot[0] + Math.cos(seed) * WANDER, man.spot[1] + Math.sin(seed) * WANDER * 0.8];
      if (!grid.open(near) || !grid.clear(man.p, near)) return;
      man.path = [near];
      man.stroll = true;
    });
  }

  /** Forget units that left the place. */
  keep(ids: ReadonlySet<number>) {
    for (const id of this.squads.keys()) if (!ids.has(id)) this.squads.delete(id);
  }
}

/**
 * The points worth visiting on a map: the given ones (deposits, the survey mark, road ends) and,
 * until there are `count`, open spots far from them and from each other. The same map gives the same
 * points.
 */
export function pointsOfInterest(grid: WalkGrid, size: Vec2, centre: Vec2, given: Vec2[], count = 7): Vec2[] {
  const out: Vec2[] = [];
  const far = (p: Vec2) => Math.min(Math.hypot(p[0] - centre[0], p[1] - centre[1]), ...out.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  for (const p of given) {
    const q = grid.nearest(p, centre);
    if (out.length < count && out.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 90)) out.push(q);
  }
  const spread: Vec2[] = [];
  for (let y = 0.14; y < 0.9; y += 0.125) for (let x = 0.1; x < 0.92; x += 0.1) spread.push([x * size[0], y * size[1]]);
  while (out.length < count) {
    const best = spread.reduce((a, b) => (far(b) > far(a) ? b : a));
    if (far(best) < 90) break;
    spread.splice(spread.indexOf(best), 1);
    const q = grid.nearest(best, centre);
    if (out.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 60)) out.push(q);
  }
  // Visit them in a ring round the centre, so the tour does not criss-cross.
  return out.sort((a, b) => Math.atan2(a[1] - centre[1], a[0] - centre[0]) - Math.atan2(b[1] - centre[1], b[0] - centre[0]));
}

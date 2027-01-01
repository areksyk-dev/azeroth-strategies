/** Shared shapes and formulas for the race sheets (orc.ts, tauren.ts, silver.ts). See build.ts. */
export type Bag = Record<string, number>;
export interface Art { file: string; name: string; prompt: string }
export type Bonus = [target: string, amount: number];
export type Effect = { kind: "bonus"; target: string; amount: number } | { kind: "unit"; id: string; name: string } | { kind: "building"; id: string } | { kind: "gear"; id: string; level: number };

export const bonus = (target: string, amount: number): Effect => ({ kind: "bonus", target, amount });
export const unit = (id: string, name: string): Effect => ({ kind: "unit", id, name });
export const opens = (id: string): Effect => ({ kind: "building", id });
export const bonuses = (list: Bonus[]) => list.map(([target, amount]) => ({ target, amount }));

const TIER_COST = [22, 25, 50, 56, 100, 109, 180, 192, 300, 315, 430, 460, 600, 640, 840, 900];
const GROWTH = [1, 1.5, 2, 2.5, 3, 3, 3.5, 4];
const two = (n: number) => String(n).padStart(2, "0");
const round = (n: number) => Math.round(n * 1000) / 1000;

export interface Branch {
  id: string;
  name: string;
  /** What odd and even cards raise, and by how much on the first tier. */
  odd: Bonus;
  even: Bonus;
  /** A branch elsewhere in the tree that the deepest cards also ask for. */
  cross: [string, string];
  cards: string[];
  extra?: Record<number, Effect[]>;
}

/** Sixteen cards on eight tiers: odd ones form the spine, even ones the side path. */
export function branchCards(b: Branch) {
  if (b.cards.length !== 16) throw new Error(`${b.id}: ${b.cards.length} cards`);
  const field = b.id.split(".")[0];
  return b.cards.map((name, i) => {
    const n = i + 1, tier = Math.ceil(n / 2), extra = b.extra?.[n] ?? [];
    const [target, first] = n % 2 ? b.odd : b.even;
    const opening = extra.some((e) => e.kind === "unit" || e.kind === "building");
    const id = (k: number) => `${b.id}.${two(k)}`;
    const requires = [...(n % 2 && n > 1 ? [id(n - 2)] : []), ...(n === 12 ? [`${b.cross[0]}.07`] : []), ...(n === 15 ? [`${b.cross[1]}.09`] : [])];
    const requiresAny = n % 2 || n < 3 ? [] : [id(n - 3), id(n - 2)];
    return {
      id: id(n), name, field, branch: b.name, tier, cost: TIER_COST[i], weight: opening ? 15 : n % 2 ? 10 : 6,
      ...(requires.length ? { requires } : {}), ...(requiresAny.length ? { requiresAny } : {}),
      effects: [bonus(target, Number.isInteger(first) ? first : round(first * GROWTH[tier - 1])), ...extra],
    };
  });
}

const BREAK_COST: Record<number, number> = { 4: 210, 5: 340, 6: 500, 7: 700, 8: 980 };
export const breakthrough = (id: string, name: string, branch: string, artwork: string, tier: number, requires: string[], list: Bonus[]) =>
  ({ id, name, field: id.split(".")[0], branch, artwork, kind: "breakthrough", tier, cost: BREAK_COST[tier], weight: 3, requires, effects: list.map(([t, a]) => bonus(t, a)) });
export const endless = (id: string, name: string, artwork: string, [target, amount]: Bonus) =>
  ({ id, name, field: id.split(".")[0], branch: "Endless Study", artwork, kind: "repeatable", tier: 8, cost: 900, weight: 4, effects: [bonus(target, amount)] });

/** Cards of the shared tree under this race's own names: sixteen names per branch. */
export function variants(branch: string, name: string, cards: string[], add: Record<number, Effect[]> = {}) {
  if (cards.length !== 16) throw new Error(`${branch}: ${cards.length} names`);
  return Object.fromEntries(cards.map((card, i) => [`${branch}.${two(i + 1)}`, { name: card, branch: name, ...(add[i + 1] ? { add: add[i + 1] } : {}) }]));
}

export interface BuildingSheet {
  id: string; like?: string; name: string; text: string; cost: Bag; days: number; jobs?: number; work?: string; upkeep?: number;
  /** Everything else as in base.json. */
  more?: Record<string, unknown>;
  art: string;
}
export const building = (b: BuildingSheet) => ({
  id: b.id, ...(b.like ? { counterpart: b.like } : {}), name: b.name, description: b.text, cost: b.cost, days: b.days, jobs: b.jobs ?? 0,
  ...(b.work ? { occupation: b.work } : {}), upkeep: b.upkeep ? { gold: b.upkeep } : {}, ...b.more,
});

export interface CompanySheet {
  id: string; name: string; role: string; men: number; hall: number; days: number; cost: Bag; command: number;
  strong: string; weak: string; combat: Record<string, unknown>; style?: string; sapping?: number; art: string;
}
export const company = (c: CompanySheet) => ({
  id: c.id, name: c.name, rankNames: ["Trained", "Veteran", "Elite", "Renowned"].map((rank) => `${rank} ${c.name}`), role: c.role, soldiers: c.men,
  barracksLevel: c.hall, days: c.days, cost: { ...c.cost, manpower: c.men }, commandCost: c.command, tactics: { strength: c.strong, weakness: c.weak },
  combat: c.combat, ...(c.style ? { style: c.style } : {}), ...(c.sapping ? { sapping: c.sapping } : {}),
});

/** Three grades of ordinary heroes and the epic one, priced as everywhere else. */
export type LeaderSheet = [key: string, name: string, career: "scout" | "marshal" | "steward" | "scholar", trait: string, age: number, grade: 0 | 1 | 2 | 3, art: string];
const GOLD = { scout: [25, 43, 65, 230], marshal: [30, 50, 72, 220], steward: [28, 48, 70, 235], scholar: [26, 49, 74, 250] };
export const leader = ([key, name, career, trait, startingAge, grade]: LeaderSheet) => ({
  key, name, career, trait, startingAge, xp: [0, 12, 30, 54][grade],
  cost: { gold: GOLD[career][grade], ...(grade ? { influence: [0, 5, 9, 50][grade] } : {}) }, ...(grade === 3 ? { rarity: "epic" } : {}),
});

/** Decisions: `[label, hint, cost, text, effects]`, or with a risk `[label, hint, cost, text, effects, chance, army, failText, failEffects]`. */
type Fx = Record<string, unknown>;
export type Choice = [string, string, Bag | null, string, Fx[]] | [string, string, Bag | null, string, Fx[], number, number, string, Fx[]];
export const event = (id: string, when: "low" | "high" | null, weight: number, title: string, text: string, options: Choice[], once = false) => ({
  id, title, text, weight, ...(when ? { when } : {}), ...(once ? { once } : {}),
  options: options.map(([label, hint, cost, good, effects, chance, army, bad, worse]) => ({
    label, hint, ...(cost ? { cost } : {}), ...(chance !== undefined ? { risk: { chance, ...(army ? { army } : {}) } } : {}),
    success: { text: good, effects }, ...(bad !== undefined ? { failure: { text: bad, effects: worse } } : {}),
  })),
});
export const res = (bag: Bag): Fx => ({ kind: "resources", bag });
export const lasting = (name: string, income: Bag, months: number): Fx => ({ kind: "modifier", name, income, months });
export const people = (share: number): Fx => ({ kind: "people", share });
export const vein = (bag: Bag): Fx => ({ kind: "deposit", bag });
export const blood = (amount: number): Fx => ({ kind: "blood", amount });
export const glory = (amount: number): Fx => ({ kind: "glory", amount });
export const trophy = (id: string): Fx => ({ kind: "trophy", trophy: id });
export const loaFavor = (amount: number): Fx => ({ kind: "loaFavor", amount });
export const harmony = (amount: number): Fx => ({ kind: "harmony", amount });

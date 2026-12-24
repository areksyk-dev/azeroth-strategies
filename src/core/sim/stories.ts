import type { StoryCheck, StoryChoice, StoryConditions, StoryDef, StoryOutcome } from "../data/stories";
import type { Id } from "../data/types";
import type { Issue } from "../data/validate";

/** Where and for whom a story is told. */
export interface StoryContext {
  scope?: Id;
  tags: readonly Id[];
  numbers?: Readonly<Record<Id, number>>;
  /** Told on this very expedition: not drawn again before it ends. */
  told: readonly Id[];
  finale?: boolean;
}

/** How often each story has been told. Plain JSON: keep one per realm and per set of stories. */
export type StoryMemory = Record<Id, number>;

/** Chance of a check for a party exactly as good as the task expects. */
const EVEN_CHANCE = 0.65;
const MIN_CHANCE = 0.05;
const MAX_CHANCE = 0.97;

/**
 * The shared rules of choice events. Pure: it keeps no state, and the caller passes its random
 * source (`() => nextRandom(state)`), so saves resume identically.
 */
export class StoryBook<E> {
  readonly byId: ReadonlyMap<Id, StoryDef<E>>;

  constructor(readonly stories: readonly StoryDef<E>[]) {
    this.byId = new Map(stories.map((s) => [s.id, s]));
  }

  /** Stories that may be drawn here, whether told on earlier expeditions or not. */
  eligible(ctx: StoryContext): StoryDef<E>[] {
    return this.stories.filter((s) =>
      !s.chained && !ctx.told.includes(s.id) && !!s.finale === !!ctx.finale &&
      (s.scope === undefined || s.scope === ctx.scope) &&
      (!s.tags?.length || s.tags.some((t) => ctx.tags.includes(t))) &&
      holds(s.when, ctx) && s.choices.some((c) => holds(c.when, ctx)));
  }

  /**
   * Draws a story and counts it in `memory`. Those told least often come first, so nothing
   * repeats until everything that fits the place has been told.
   */
  draw(ctx: StoryContext, memory: StoryMemory, random: () => number): StoryDef<E> | undefined {
    const pool = this.eligible(ctx);
    if (!pool.length) return undefined;
    const least = Math.min(...pool.map((s) => memory[s.id] ?? 0));
    const story = pickWeighted(pool.filter((s) => (memory[s.id] ?? 0) === least), random);
    memory[story.id] = (memory[story.id] ?? 0) + 1;
    return story;
  }

  /** The choices open to this expedition, with their place in the data (the index a command sends). */
  choices(story: StoryDef<E>, ctx: Pick<StoryContext, "tags" | "numbers">): { index: number; choice: StoryChoice<E> }[] {
    return story.choices.map((choice, index) => ({ index, choice })).filter(({ choice }) => holds(choice.when, ctx));
  }

  /** Rolls the check and picks the outcome. `chance` is the caller's, usually from `checkChance` or `plainChance`. */
  resolve(choice: StoryChoice<E>, chance: number, random: () => number, numbers: StoryContext["numbers"] = {}): { success: boolean; outcome: StoryOutcome<E> } {
    const success = !choice.check || random() < chance;
    const list = success ? choice.success : choice.failure ?? { text: "Nic z tego nie wyszło." };
    return { success, outcome: Array.isArray(list) ? pickWeighted(list, random, numbers) : list };
  }

  /** A computer realm's answer: the likeliest choice, or undefined (turn back) when even that is under `least`. */
  pick(story: StoryDef<E>, ctx: Pick<StoryContext, "tags" | "numbers">, chanceOf: (choice: StoryChoice<E>) => number, least = 0): number | undefined {
    let best: number | undefined, top = -1;
    for (const { index, choice } of this.choices(story, ctx)) {
      const chance = choice.check ? chanceOf(choice) : 1;
      if (chance >= least && chance > top) (best = index), (top = chance);
    }
    return best;
  }
}

export function holds(c: StoryConditions | undefined, ctx: Pick<StoryContext, "tags" | "numbers">): boolean {
  if (!c) return true;
  if (c.all?.some((t) => !ctx.tags.includes(t)) || c.none?.some((t) => ctx.tags.includes(t))) return false;
  return Object.entries(c.numbers ?? {}).every(([k, r]) => {
    const n = ctx.numbers?.[k] ?? 0;
    return n >= (r.min ?? -Infinity) && n <= (r.max ?? Infinity);
  });
}

const clampChance = (x: number) => Math.max(MIN_CHANCE, Math.min(MAX_CHANCE, x));
const sumPer = (per: Record<Id, number> | undefined, numbers: StoryContext["numbers"]) =>
  Object.entries(per ?? {}).reduce((a, [k, v]) => a + v * (numbers?.[k] ?? 0), 0);

/** Chance of a skill check, from the ratio of what the expedition has to what the task expects. */
export function checkChance(have: number, expected: number, check?: StoryCheck, numbers?: StoryContext["numbers"]): number {
  const ratio = expected > 0 ? have / expected : 1;
  return clampChance(EVEN_CHANCE + (ratio - 1) * 0.9 + (check?.ease ?? 0) + sumPer(check?.per, numbers));
}

/** Chance of a check written as a plain chance. */
export function plainChance(check: StoryCheck, numbers?: StoryContext["numbers"]): number {
  return clampChance((check.chance ?? EVEN_CHANCE) + (check.ease ?? 0) + sumPer(check.per, numbers));
}

export function pickWeighted<T extends { weight?: number; weightPer?: Record<Id, number> }>(list: readonly T[], random: () => number, numbers?: StoryContext["numbers"]): T {
  const weights = list.map((x) => Math.max(0, (x.weight ?? 1) + sumPer(x.weightPer, numbers)));
  let roll = random() * weights.reduce((a, w) => a + w, 0);
  for (let i = 0; i < list.length; i++) if ((roll -= weights[i]) < 0) return list[i];
  return list[list.length - 1];
}

/** Checks a set of stories: ids, chain links, unreachable stories, number of choices, outcomes, known skills. */
export function validateStories<E>(where: string, stories: readonly StoryDef<E>[], skills: readonly Id[] = [], effects: (field: string, list: E[]) => void = () => {}): Issue[] {
  const out: Issue[] = [];
  const err = (id: Id, message: string) => out.push({ severity: "error", file: "content", field: `${where}.${id}`, message });
  const byId = new Map<Id, StoryDef<E>>();
  for (const s of stories) {
    if (byId.has(s.id)) err(s.id, `Zdublowane wydarzenie „${s.id}”.`);
    byId.set(s.id, s);
  }
  const outcomes = (s: StoryDef<E>) => s.choices.flatMap((c) => [c.success ?? [], c.failure ?? []].flat());
  for (const s of stories) {
    if (s.choices.length < 2 || s.choices.length > 4) err(s.id, `Wydarzenie „${s.id}” musi mieć od 2 do 4 wyborów.`);
    if (s.choices.every((c) => c.when)) err(s.id, `Wydarzenie „${s.id}” musi mieć wybór dostępny dla każdego.`);
    for (const c of s.choices) {
      if (![c.success ?? []].flat().length) err(s.id, `Wybór „${c.label}” nie ma skutku.`);
      if (c.check && ![c.failure ?? []].flat().length) err(s.id, `Wybór „${c.label}” nie ma skutku porażki.`);
      if (c.check && c.check.skill === undefined && c.check.chance === undefined) err(s.id, `Wybór „${c.label}” nie mówi, co jest sprawdzane.`);
      if (c.check?.skill !== undefined && !skills.includes(c.check.skill)) err(s.id, `Nieznana umiejętność „${c.check.skill}”.`);
    }
    for (const o of outcomes(s)) {
      if (!o.text) err(s.id, `Wydarzenie „${s.id}” ma skutek bez opisu.`);
      if (o.next !== undefined && !byId.has(o.next)) err(s.id, `Nieznane kolejne wydarzenie „${o.next}”.`);
      effects(`${where}.${s.id}`, o.effects ?? []);
    }
  }
  // Chained stories must be reachable from one that can be drawn.
  const reached = new Set(stories.filter((s) => !s.chained));
  for (const s of reached) for (const o of outcomes(s)) {
    const next = o.next === undefined ? undefined : byId.get(o.next);
    if (next) reached.add(next);
  }
  for (const s of stories) if (!reached.has(s)) err(s.id, `Do wydarzenia „${s.id}” nic nie prowadzi.`);
  return out;
}

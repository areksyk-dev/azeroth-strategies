import type { Issue } from "../data/validate";
import type { StoryChoice, StoryDef, StoryOutcome } from "../data/stories";
import type { Id } from "../data/types";

/** Where and for whom a story is drawn. */
export interface StoryContext {
  scope?: Id;
  tags: readonly Id[];
  level?: number;
  finale?: boolean;
  /** Told on this very expedition: never again before it ends. */
  told: readonly Id[];
}

/** How often each story has been told to a faction. Keep one per system in the faction's state. */
export type StoryMemory = Record<Id, number>;

/** Chance of a check for a party exactly as good as the task expects. */
const EVEN_CHANCE = 0.65;
const MIN_CHANCE = 0.05;
const MAX_CHANCE = 0.97;

/**
 * The shared rules of choice events. Pure: no state of its own, and the caller passes its
 * random source, so saves resume identically.
 */
export class StoryBook<E> {
  readonly byId: ReadonlyMap<Id, StoryDef<E>>;

  constructor(readonly stories: readonly StoryDef<E>[]) {
    this.byId = new Map(stories.map((s) => [s.id, s]));
  }

  /** Stories that may be drawn here, whether told before or not. */
  eligible(ctx: StoryContext): StoryDef<E>[] {
    const told = new Set(ctx.told);
    return this.stories.filter((s) =>
      !s.chained && !told.has(s.id) && !!s.finale === !!ctx.finale &&
      (s.scope === undefined || s.scope === ctx.scope) &&
      (!s.tags?.length || s.tags.some((t) => ctx.tags.includes(t))) &&
      (ctx.level === undefined || (ctx.level >= (s.minLevel ?? 0) && ctx.level <= (s.maxLevel ?? Infinity))));
  }

  /**
   * Draws a story. Those told least often come first, so nothing repeats until everything
   * that fits the place has been told. Marks it in `memory`.
   */
  draw(ctx: StoryContext, memory: StoryMemory, random: () => number): StoryDef<E> | undefined {
    const pool = this.eligible(ctx);
    if (!pool.length) return undefined;
    const least = Math.min(...pool.map((s) => memory[s.id] ?? 0));
    const fresh = pool.filter((s) => (memory[s.id] ?? 0) === least);
    const story = pickWeighted(fresh, random);
    memory[story.id] = (memory[story.id] ?? 0) + 1;
    return story;
  }

  /** The choices open to this expedition, with their place in the data (the index a command sends). */
  choices(story: StoryDef<E>, tags: readonly Id[]): { index: number; choice: StoryChoice<E> }[] {
    return story.choices.map((choice, index) => ({ index, choice }))
      .filter(({ choice }) => !choice.needs?.length || choice.needs.some((t) => tags.includes(t)));
  }

  /** Rolls the check and picks the outcome. `chance` comes from `checkChance` (1 when there is no check). */
  resolve(choice: StoryChoice<E>, chance: number, random: () => number): { success: boolean; outcome: StoryOutcome<E> } {
    const success = !choice.check || random() < chance;
    const list = success ? choice.success : choice.failure ?? { text: "Nic z tego nie wyszło." };
    return { success, outcome: Array.isArray(list) ? pickWeighted(list, random) : list };
  }
}

/** Chance of success from the ratio of what the expedition has to what the task expects. */
export function checkChance(have: number, expected: number, ease = 0): number {
  const ratio = expected > 0 ? have / expected : 1;
  return Math.max(MIN_CHANCE, Math.min(MAX_CHANCE, EVEN_CHANCE + (ratio - 1) * 0.9 + ease));
}

export function pickWeighted<T extends { weight?: number }>(list: readonly T[], random: () => number): T {
  const total = list.reduce((a, x) => a + (x.weight ?? 1), 0);
  let roll = random() * total;
  for (const x of list) if ((roll -= x.weight ?? 1) < 0) return x;
  return list[list.length - 1];
}

/** Checks a set of stories: ids, chain links, number of choices, known skills. */
export function validateStories<E>(where: string, stories: readonly StoryDef<E>[], skills: readonly Id[], effects: (field: string, list: E[]) => void = () => {}): Issue[] {
  const out: Issue[] = [];
  const err = (field: string, message: string) => out.push({ severity: "error", file: "content", field, message });
  const ids = new Set<Id>();
  const linked = new Set<Id>();
  for (const s of stories) {
    if (ids.has(s.id)) err(`${where}.${s.id}`, `Zdublowane wydarzenie „${s.id}”.`);
    ids.add(s.id);
  }
  for (const s of stories) {
    const field = `${where}.${s.id}`;
    if (s.choices.length < 2 || s.choices.length > 4) err(field, `Wydarzenie „${s.id}” musi mieć od 2 do 4 wyborów.`);
    if (s.choices.every((c) => c.needs?.length)) err(field, `Wydarzenie „${s.id}” musi mieć wybór dostępny dla każdego.`);
    for (const c of s.choices) {
      if (c.check && !skills.includes(c.check.skill)) err(field, `Nieznana umiejętność „${c.check.skill}”.`);
      for (const o of [c.success, c.failure ?? []].flat()) {
        effects(field, o.effects ?? []);
        if (o.next === undefined) continue;
        linked.add(o.next);
        if (!ids.has(o.next)) err(field, `Nieznane kolejne wydarzenie „${o.next}”.`);
      }
    }
  }
  for (const s of stories) if (s.chained && !linked.has(s.id)) err(`${where}.${s.id}`, `Do wydarzenia „${s.id}” nic nie prowadzi.`);
  return out;
}

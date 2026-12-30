import forms from "../data/monster-forms.json";
import type { MonsterDef, MonsterKind } from "../data/wilds";

/**
 * How big a monster is drawn, and with which sheet of figures (Arek 2026-12-30: the size follows
 * the threat, dragons big, murlocs and their like small). Looks only: the battle does not change.
 * A form's size is in footmen; its sheet is described in docs/grafiki/23-zolnierze.md.
 */
export interface Figure { sheet: string; size: number }

const FORMS = forms.map((f) => ({ ...f, match: f.words ? new RegExp(f.words) : null }));

/** The two kinds of followers when the monster's own form has no company of its kind. */
const RETINUE: Record<MonsterKind, [string, string]> = {
  beast: ["wolf", "wolf"], humanoid: ["bandit", "bandit"], undead: ["skeleton", "ghost"],
  construct: ["harvester", "golem"], aquatic: ["murloc", "naga"], elemental: ["elemental", "elemental"],
  spider: ["spider", "spider"], dragonkin: ["drakonid", "whelp"], demon: ["satyr", "imp"],
};
/** A boss of its kind when no word picks a form. */
const DEFAULT: Record<MonsterKind, string> = {
  beast: "wolf", humanoid: "bandit", undead: "skeleton", construct: "harvester", aquatic: "serpent",
  elemental: "elemental", spider: "spider", dragonkin: "drake", demon: "doomguard",
};
/** Forms that travel in bands of their own, so their followers look like them. */
const BANDS = new Set(["wolf", "boar", "cat", "raptor", "bird", "scorpion", "silithid", "spider", "kobold", "gnoll", "trogg",
  "troll", "ogre", "harpy", "quilboar", "centaur", "naga", "murloc", "cultist", "bandit", "ghoul", "ghost", "felhound", "imp", "satyr", "whelp"]);

const form = (sheet: string) => FORMS.find((f) => f.sheet === sheet)!;

/** The form of the monster itself: the first one of its kind whose word it carries. */
export function formOf(m: Pick<MonsterDef, "id" | "name" | "kind">): string {
  const words = `${m.id.replace(/^m_/, "")} ${m.name.toLowerCase()}`;
  return FORMS.find((f) => f.kinds.includes(m.kind) && f.match?.test(words))?.sheet ?? DEFAULT[m.kind];
}

/** The figure of the boss (`part` null) or of one of its two kinds of followers. */
export function figureOf(m: Pick<MonsterDef, "id" | "name" | "kind" | "strength">, part: number | null): Figure {
  const own = formOf(m);
  if (part === null) {
    // The boss towers over its own sort, the more the stronger it is.
    const size = form(own).size * (1.35 + 0.65 * Math.min(1, m.strength / 5000));
    return { sheet: own, size: Math.round(Math.min(5.5, Math.max(1.3, size)) * 100) / 100 };
  }
  const sheet = part === 0 && BANDS.has(own) ? own : RETINUE[m.kind][part];
  return { sheet, size: form(sheet).size };
}

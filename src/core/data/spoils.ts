import type { Slot } from "./delves";
import type { StoryDef } from "./stories";
import type { ContentDef, Id, ResourceBag } from "./types";
import type { MonsterDef, MonsterKind, WildEffect } from "./wilds";

/**
 * What comes of beating the monsters of the map: the stories told after a boss falls, the elder
 * bosses that sleep until their region stirs, and the lesser enemies that hold the land between.
 * Data in public/data/content/spoils.json, which `npx tsx scripts/spoils/build.ts` writes from
 * the sheets in scripts/spoils. Logic in core/sim/spoils.ts; rules in docs/systems/BOSSES.md.
 */

/** What an outcome of a boss story does, besides the plain effects of the wilds. */
export type SpoilEffect =
  | WildEffect
  /** Resources that grow with the strength of the beaten monster. */
  | { kind: "loot"; bag: ResourceBag }
  /** A piece of gear for a scout. */
  | { kind: "item"; rarity?: "rare"; slot?: Slot }
  /** One person for the scout parties. */
  | { kind: "scout"; role?: "tank" | "healer" | "dps" }
  /** A relic nobody holds yet: this one, or any of the common pool. */
  | { kind: "relic"; id?: Id }
  /** Another boss of the region wakes: the sleeping elder, or a living boss grows wild. */
  | { kind: "awaken" }
  /** The army loses this share of its soldiers. */
  | { kind: "hurt"; share: number };

export type SpoilStory = StoryDef<SpoilEffect>;

/** A kind of lesser enemy: a pack that attacks every army entering its ground. */
export interface PackDef {
  id: Id;
  name: string;
  kind: MonsterKind;
  description: string;
}

export interface PackPlace {
  pack: Id;
  city: Id;
  strength: number;
}

/** A boss that sleeps until its region (or the whole world) has lost enough of the others. */
export interface ElderDef extends MonsterDef {
  /** The relic it always leaves. */
  relic: Id;
  /** Region whose bosses hold it down. Missing for an ancient. */
  area?: Id;
  /** An ancient: wakes when this many elders of its world are dead. */
  wakesAfter?: number;
}

export interface SpoilRules {
  /** Share of a region's bosses whose death surely wakes its elder. */
  wakeShare: number;
  /** Months between two raids of a waking elder, and how many roads it reaches. */
  menaceMonths: number;
  menaceRange: number;
  /** Months before a beaten pack is back on land nobody has claimed. */
  packReturn: number;
  /** Share of its strength a wounded boss regains each month. */
  heal: number;
  /** Strength of a boss roused by the death of another. */
  roused: number;
  /** Power of an army over the monster's, for a computer realm to dare. */
  aiMargin: number;
  /** What a new campaign draws. Without it every lair is taken, at its listed strength, in the open. */
  spawn?: {
    /** Share of the bosses and of the packs that are out there. */
    boss: number;
    pack: number;
    /** Each one's strength is multiplied by a number between these two. */
    might: [number, number];
    /** Share of the bosses whose strength is a skull until the player has fought them. Elders always. */
    veiled: number;
  };
}

export interface SpoilsDef {
  rules: SpoilRules;
  stories: SpoilStory[];
  packs: PackDef[];
  packPlaces: PackPlace[];
  elders: ElderDef[];
}

/** Lands as the stories know them, from the terrain of the region. */
const LANDS: Record<string, string> = {
  forest: "forest", enchanted: "forest", plains: "fields", farmland: "fields", savanna: "fields",
  hills: "hills", redridge: "hills", mountains: "hills", snow: "snow", desert: "desert", barren: "desert",
  marsh: "marsh", jungle: "jungle", plague: "dead", tainted: "dead", volcanic: "fire", blasted: "fire",
};
export const landOf = (terrain: string | undefined) => LANDS[terrain ?? ""] ?? "hills";

/** 1 = the first hills by the capital … 4 = the ends of the world and the elders. */
export const bossRank = (strength: number) => (strength < 900 ? 1 : strength < 2000 ? 2 : strength < 3400 ? 3 : 4);

/** Everything that lairs on the map: bosses, packs, elders. Packs and elders come as monsters, too. */
export function foesOf(content: ContentDef): readonly MonsterDef[] {
  let foes = FOES.get(content);
  if (!foes) FOES.set(content, (foes = listFoes(content)));
  return foes;
}
const FOES = new WeakMap<ContentDef, readonly MonsterDef[]>();

function listFoes(content: ContentDef): MonsterDef[] {
  const spoils = content.spoils;
  const packs = new Map(spoils?.packs.map((p) => [p.id, p]));
  const placed = (spoils?.packPlaces ?? []).flatMap((x): MonsterDef[] => {
    const p = packs.get(x.pack);
    return p ? [{ id: `pack_${x.city}`, name: p.name, kind: p.kind, city: x.city, hostile: true, pack: true, strength: x.strength, description: p.description, events: [] }] : [];
  });
  return [...(content.wilds?.monsters ?? []), ...placed, ...(spoils?.elders ?? [])];
}

/** The parts of the wilds' state that decide which foes are out there. */
export interface FoeState {
  slain: Id[];
  /** Elders no longer asleep. */
  awake?: Id[];
  /** Bosses grown wild after another one died. */
  roused?: Id[];
  /** Share of its strength a boss has lost in battles so far. */
  wounds?: Record<Id, number>;
  /** Months until a beaten pack is back. */
  beaten?: Record<Id, number>;
  /** What this campaign drew: lairs left empty, the seed of the strengths, the hidden strengths. */
  absent?: Id[];
  roll?: number;
  veiled?: Id[];
  /** Lairs close to a realm's first town: they stand at their listed strength, so a young realm can clear them. */
  soft?: Id[];
  /** Hidden strengths the player has since seen. */
  known?: Id[];
  /** Neutrals that have turned red. */
  angry?: Id[];
}

/** A steady number in 0..1 from a text. */
export function noise(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** True while the player sees a skull instead of this one's strength. */
export const strengthHidden = (state: FoeState | undefined, id: Id) => !!state?.veiled && has(state.veiled, id) && !state.known?.includes(id);

// The drawn lists never change after the start and are long: read them once.
const SETS = new WeakMap<readonly Id[], ReadonlySet<Id>>();
function has(list: readonly Id[], id: Id) {
  let set = SETS.get(list);
  if (!set) SETS.set(list, (set = new Set(list)));
  return set.has(id);
}

/** The foes that stand in their lairs now, as they are now: roused, wounded, awake. */
export function livingFoes(foes: readonly MonsterDef[], state: FoeState | undefined, rules?: SpoilRules): MonsterDef[] {
  if (!state) return foes.filter((m) => !isElder(m));
  const slain = new Set(state.slain), awake = new Set(state.awake), roused = new Set(state.roused);
  const angry = new Set(state.angry), might = state.roll === undefined ? undefined : rules?.spawn?.might;
  return foes.filter((m) => !(state.absent && has(state.absent, m.id)) && !slain.has(m.id) && !state.beaten?.[m.id] && (!isElder(m) || awake.has(m.id))).map((m) => {
    const wound = state.wounds?.[m.id] ?? 0, wild = roused.has(m.id);
    const drawn = might && !isElder(m) && !(state.soft && has(state.soft, m.id)) ? might[0] + (might[1] - might[0]) * noise(`${state.roll}:might:${m.id}`) : 1;
    const red = m.hostile || wild || angry.has(m.id);
    if (!wound && !wild && drawn === 1 && red === m.hostile) return m;
    return { ...m, hostile: red, strength: Math.max(10, Math.round(m.strength * drawn * (wild ? rules?.roused ?? 1.35 : 1) * (1 - wound))) };
  });
}

export const isElder = (m: MonsterDef): m is ElderDef => "relic" in m;

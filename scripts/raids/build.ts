/**
 * Writes public/data/content/raids.json from the sheets in this folder:
 *   npx tsx scripts/raids/build.ts
 *
 * One sheet per raid:
 *   @raid id | name | city | theme | power of the first boss | companies that fit inside
 *   tagline: … / desc: … / guards: A | B
 *   * boss id | name | kind | what the army sees | after its fall
 *   % trophy of the boss above | text | gifts
 *   ! artifact | text | gifts while held | name of its power | gifts while awake | months | cost | cooldown
 *   == n            the way to boss n (0 = to the first one), then its events:
 *   # Title | text
 *   > choice ?chance | what happens | effects | when it fails | effects
 * Gifts: "war=3%" (share), "armyCapacity=1" (number), "g3 rm2" (monthly income; letters below).
 * Effects: the same letters for loot (g30), heal10 hurt5 weak8 strong5 might7 xp10 (percent or points),
 * days+2, item, rare, relic, scout, mod(Name;g2,u1;months).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import type { ArtifactDef, GalleryDef, RaidBonuses, RaidDef, RaidEffect, RaidRules, RaidsDef, RaidStory } from "../../src/core/data/raids";
import type { StoryChoice } from "../../src/core/data/stories";
import type { Id, ResourceBag } from "../../src/core/data/types";
import type { MonsterKind } from "../../src/core/data/wilds";

const here = new URL("./", import.meta.url);
/** Order in the raid window: the first is the easiest. */
const ORDER = ["zul_gurub", "aq_ruins", "karazhan", "zul_aman", "molten_core", "blackwing_lair", "onyxia", "aq_temple", "hyjal", "sunwell"];
const LETTERS: Record<string, Id> = {
  g: "gold", f: "food", w: "wood", s: "stone", o: "ore", a: "alloys", d: "goods", m: "mana",
  rs: "research_society", rm: "research_magic", re: "research_engineering", u: "unity", i: "influence", p: "manpower",
};

const rules: RaidRules = {
  heroic: 1.6, growth: [0.04, 0.14], renewal: [18, 30], passageDays: [9, 18], passageEvents: [2, 3], returnDays: 5,
  reinforce: 2, trophyChance: { normal: 0.35, heroic: 0.6 }, woundedReturn: 0.4, woundsKept: 0.5,
  camp: { days: 6, food: 6, heal: 0.35, limit: 1 }, gallery: [4, 12],
};

/** Scout dungeons these raids stand in place of. The old Naxxramas over Stratholme stays one: the raid is in Northrend. */
const replaces = ["d_depths_of_the_molten_core", "d_lair_of_blackwing", "d_temple_city_of_zulgurub", "d_temple_of_ahnqiraj", "d_lair_of_the_broodmother",
  "d_halls_of_karazhan", "d_paths_of_time", "d_halls_of_zulaman", "d_sunwell_halls"];

const galleries: Record<Id, GalleryDef> = {
  f_crown: { name: "Royal Gallery", place: "Stormwind Keep", text: "Długa sala za tronem, w której królowie Stormwind wieszają to, czym chcą się pochwalić, i to, o czym nie wolno zapomnieć." },
  f_ironforge: { name: "Hall of Explorers", place: "Ironforge", text: "Muzeum Explorers' League. Kości, tablice i trofea stoją tu obok siebie, a kustosz zna historię każdej rysy." },
  f_darnassus: { name: "Temple Gardens", place: "Darnassus", text: "Pod gałęziami w ogrodach Darnassus trofea leżą w trawie, jakby same tam wyrosły." },
  f_exodar: { name: "Vault of Lights", place: "The Exodar", text: "Sala Światła, w której draenei przechowują pamięć o wrogach, żeby nigdy nie pomylić ich z przyjaciółmi." },
  f_theramore: { name: "Foothold Citadel", place: "Theramore Isle", text: "Wielka sala twierdzy z widokiem na morze. Goście zostawiają tu płaszcze i zapominają po nie wrócić." },
  f_orgrimmar: { name: "Hall of Legends", place: "Orgrimmar", text: "Sala, do której wchodzi się w ciszy. Każde trofeum ma pod spodem imiona tych, którzy po nie poszli." },
  f_thunder_bluff: { name: "Hunter Rise", place: "Thunder Bluff", text: "Trofea wiszą na totemach i schną na wietrze. Duchom należy się dobry widok." },
  f_undercity: { name: "Royal Quarter", place: "Undercity", text: "W zielonym świetle wszystko wygląda na bardziej martwe, niż jest. Zwiedzający też." },
  f_silvermoon: { name: "Sunfury Spire", place: "Silvermoon City", text: "Złote półki, aksamit i jeden strażnik, którego jedynym zadaniem jest wzdychać, gdy ktoś czegoś dotknie." },
  default: { name: "Sala trofeów", place: "Stolica", text: "Najdłuższa ściana w stolicy, na której wisi to, co armie przyniosły z rajdów." },
};

const problems: string[] = [];
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

function gifts(text: string): { bonuses?: RaidBonuses; income?: ResourceBag } {
  const bonuses: RaidBonuses = {}, income: ResourceBag = {};
  for (const t of text.split(/\s+/).filter(Boolean)) {
    let m = /^([\w:]+)=(\d+)(%?)$/.exec(t);
    if (m) bonuses[m[1]] = m[3] ? Number(m[2]) / 100 : Number(m[2]);
    else if ((m = /^([a-z]+)(\d+)$/.exec(t)) && LETTERS[m[1]]) income[LETTERS[m[1]]] = Number(m[2]);
    else problems.push(`dar „${t}”`);
  }
  return { ...(Object.keys(bonuses).length ? { bonuses } : {}), ...(Object.keys(income).length ? { income } : {}) };
}

const bag = (text: string) => gifts(text.replace(/,/g, " ")).income ?? {};

function effects(text = ""): RaidEffect[] {
  const out: RaidEffect[] = [], loot: ResourceBag = {};
  for (const t of text.trim().match(/mod\([^)]*\)|\S+/g) ?? []) {
    let m: RegExpExecArray | null;
    if ((m = /^mod\((.*);(.*);(\d+)\)$/.exec(t))) out.push({ kind: "modifier", name: m[1], income: bag(m[2]), months: Number(m[3]) });
    else if ((m = /^(heal|hurt|might|weak|strong)(\d+)$/.exec(t))) {
      const share = Number(m[2]) / 100;
      out.push(m[1] === "weak" || m[1] === "strong" ? { kind: "weaken", share: m[1] === "weak" ? share : -share } : { kind: m[1] as "heal", share });
    } else if ((m = /^days([+-]\d+)$/.exec(t))) out.push({ kind: "days", amount: Number(m[1]) });
    else if ((m = /^xp(\d+)$/.exec(t))) out.push({ kind: "xp", amount: Number(m[1]) });
    else if (t === "item" || t === "relic" || t === "scout") out.push({ kind: t });
    else if (t === "rare") out.push({ kind: "item", rarity: "rare" });
    else if ((m = /^([a-z]+)(-?\d+)$/.exec(t)) && LETTERS[m[1]]) loot[LETTERS[m[1]]] = Number(m[2]);
    else problems.push(`skutek „${t}”`);
  }
  return [...(Object.keys(loot).length ? [{ kind: "loot", bag: loot } as RaidEffect] : []), ...out];
}

const outcome = (text: string, codes?: string) => { const fx = effects(codes); return { text, ...(fx.length ? { effects: fx } : {}) }; };

function choice(line: string): StoryChoice<RaidEffect> {
  const [head, won, gain, lost, pain] = line.slice(1).split("|").map((x) => x.trim());
  const m = /^(.*?)\s*\?(\d+)$/.exec(head);
  if (!won || (m && !lost) || (!m && lost)) problems.push(`wybór: ${line}`);
  // A seasoned general finds the better way out.
  return { label: m ? m[1] : head, ...(m ? { check: { chance: Number(m[2]) / 100, per: { general: 0.03 } } } : {}), success: outcome(won, gain), ...(m ? { failure: outcome(lost, pain) } : {}) };
}

const raids: RaidDef[] = [], stories: RaidStory[] = [];
for (const file of readdirSync(here).filter((f) => f.endsWith(".txt"))) {
  let raid: RaidDef | undefined, way = -1, story: RaidStory | undefined;
  for (const line of readFileSync(new URL(file, here), "utf8").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const cells = (text: string) => text.split("|").map((x) => x.trim());
    let m: RegExpExecArray | null;
    if (line.startsWith("@raid ")) {
      const [id, name, city, theme, power, room] = cells(line.slice(6));
      raids.push((raid = { id, name, city, theme: theme as RaidDef["theme"], tagline: "", description: "", power: Number(power), room: Number(room), guards: ["", ""], bosses: [], artifacts: [] }));
    } else if ((m = /^(tagline|desc|guards): (.*)$/.exec(line))) {
      if (m[1] === "tagline") raid!.tagline = m[2];
      else if (m[1] === "desc") raid!.description = m[2];
      else raid!.guards = cells(m[2]) as [string, string];
    } else if (line.startsWith("* ")) {
      const [id, name, kind, text, fall] = cells(line.slice(2));
      raid!.bosses.push({ id, name, kind: kind as MonsterKind, text, fall });
    } else if (line.startsWith("% ")) {
      const [name, text, g] = cells(line.slice(2)), boss = raid!.bosses.at(-1)!;
      boss.trophy = { id: `t_${boss.id}`, name, text, ...gifts(g) };
    } else if (line.startsWith("! ")) {
      const [name, text, held, power, awake, months, cost, cooldown] = cells(line.slice(2));
      raid!.artifacts.push({ id: `a_${slug(name)}`, name, text, passive: gifts(held), active: { name: power, ...gifts(awake), months: Number(months) }, cost: bag(cost), cooldown: Number(cooldown) } satisfies ArtifactDef);
    } else if (line.startsWith("== ")) way = Number(line.slice(3));
    else if (line.startsWith("# ")) {
      const [title, text] = cells(line.slice(2)), scope = `${raid!.id}:${way}`;
      const n = stories.filter((s) => s.scope === scope).length + 1;
      stories.push((story = { id: `${raid!.id}_${way}_${n}`, title, text, scope, choices: [] }));
    } else if (line.startsWith(">")) story!.choices.push(choice(line));
    else problems.push(`${file}: ${line}`);
  }
}
raids.sort((a, b) => ORDER.findIndex((x) => a.id.startsWith(x)) - ORDER.findIndex((x) => b.id.startsWith(x)));

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const out: RaidsDef = { rules, replaces, raids, stories, galleries };
writeFileSync(new URL("../../public/data/content/raids.json", here), JSON.stringify(out, null, 1) + "\n");
console.log(`${raids.length} rajdów, ${raids.reduce((a, r) => a + r.bosses.length, 0)} bossów, ${stories.length} wydarzeń, ${raids.reduce((a, r) => a + r.artifacts.length, 0)} artefaktów, ${raids.reduce((a, r) => a + r.bosses.filter((b) => b.trophy).length, 0)} trofeów`);

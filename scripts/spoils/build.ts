/**
 * Writes public/data/content/spoils.json and relics.json from the sheets in this folder, and sets
 * the strength of every boss in wilds.json and wilds-places.json from its place on the map:
 *   npx tsx scripts/spoils/build.ts
 * Sheets: kinds-*, lands and any (stories shared by many bosses), bosses-* (the first story of each boss),
 * elders and ancients (the sleeping bosses with their relics and first stories), own-* (the further stories
 * that belong to one boss only), relics, packs.
 */
import { SLOTS, type Slot } from "../../src/core/data/delves";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readCampaign } from "../../src/core/data/compose";
import type { ItemDef } from "../../src/core/data/items";
import { landOf, type ElderDef, type PackDef, type PackPlace, type SpoilEffect, type SpoilsDef, type SpoilStory } from "../../src/core/data/spoils";
import type { StoryChoice, StoryOutcome } from "../../src/core/data/stories";
import type { ContentDef, Id, ResourceBag, WorldDef } from "../../src/core/data/types";
import type { MonsterDef, MonsterKind, WildsDef } from "../../src/core/data/wilds";
import { ensureCities } from "../../src/core/geo/cities";
import { CityGraph } from "../../src/core/geo/cityGraph";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const json = <T>(path: string): T => JSON.parse(read(`public/data/${path}`)) as T;
const sheet = (name: string) => read(`scripts/spoils/${name}.txt`).split("\n").map((l) => l.trimEnd()).filter((l) => l && !l.startsWith("#!"));
const write = (path: string, data: unknown) => writeFileSync(new URL(`public/data/${path}`, root), JSON.stringify(data, null, 2) + "\n");

// ------------------------------------------------------------- the map

const campaign = await readCampaign("azeroth", (p) => json(p));
const world: WorldDef = ensureCities(campaign.world);
const content = json<ContentDef>("content/base.json");
const graph = new CityGraph(world, content);
const cities = new Map(world.settlements.map((s) => [s.id, s]));
const regions = new Map(world.regions.map((r) => [r.id, r]));
const areaOf = (city: Id) => regions.get(cities.get(city)!.region ?? "")?.area ?? "";
const terrainOf = (city: Id) => regions.get(cities.get(city)!.region ?? "")?.terrain;

/** Roads to the nearest realm that settles land, from its capital region. */
const startRegions = new Set(campaign.scenario.factions.filter((f) => !f.nomadic).flatMap((f) => f.regions));
const hops = new Map<Id, number>();
{
  const queue = world.settlements.filter((s) => startRegions.has(s.region ?? "")).map((s) => s.id);
  for (const id of queue) hops.set(id, 0);
  for (const id of queue) for (const e of graph.neighbours(id)) if (!hops.has(e.to)) (hops.set(e.to, hops.get(id)! + 1), queue.push(e.to));
}
/** The same, but a corner reached only the long way round counts as its neighbourhood does. */
const usual = new Map(world.areas.map((a) => {
  const all = world.settlements.filter((s) => regions.get(s.region ?? "")?.area === a.id).map((s) => hops.get(s.id) ?? 25).sort((x, y) => x - y);
  return [a.id, all[all.length >> 1] ?? 0];
}));
/** The strengths were tuned before every land was cut into dense places: far from home a road is shorter now and counts for less. */
const NEAR = 10, LONG = 0.5;
const steps = (h: number) => (h <= NEAR ? h : NEAR + (h - NEAR) * LONG);
const far = (city: Id) => steps(Math.min(hops.get(city) ?? 25, (usual.get(areaOf(city)) ?? 0) + 4));
const round = (n: number) => Math.round(n / 10) * 10;
/** What an army should be worth this many roads from home. */
const expected = (h: number) => 300 + 95 * h + 5.5 * h * h;
/** A steady number in 0..1 from a name, so the map does not change between builds. */
function noise(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------- effects and stories

const LOOT: Record<string, Id> = {
  g: "gold", f: "food", w: "wood", s: "stone", o: "ore", a: "alloys", d: "goods", m: "mana",
  rs: "research_society", rm: "research_magic", re: "research_engineering", u: "unity", i: "influence", p: "manpower",
};
const problems: string[] = [];

function bag(codes: string): ResourceBag {
  const out: ResourceBag = {};
  for (const code of codes.split(/[\s,]+/).filter(Boolean)) {
    const m = /^([a-z]+)(-?\d+)$/.exec(code);
    if (m && m[1] === "xp") continue;
    if (!m || !LOOT[m[1]]) problems.push(`surowiec „${code}”`);
    else out[LOOT[m[1]]] = Number(m[2]);
  }
  return out;
}

const SLOT_WORDS: [RegExp, Slot][] = [
  [/miecz|kusz[aę]|ostrz[ea](?!ż)|\bbroń|oręż|włóczni|porządny nóż|cięciw/i, "weapon"], [/tarcz/i, "offhand"], [/hełm/i, "head"], [/naszyjnik|obroża/i, "amulet"], [/płaszcz|kaftan|zbroj|płatnerz/i, "chest"],
  [/lunet|lampa|\boko\b|kieszen/i, "charm"],
];

/** Wider words for the bosses' further stories, looked for in the outcome, then its choice, then the title; else a charm. */
const OWN_SLOT_WORDS: [RegExp, Slot][] = [
  [/napierśnik|płaszcz|peleryn|kaftan|zbroj|płatnerz|kurtk|fartuch|\bszat[aęy]\b|mundur|pancerz (na|z )/i, "chest"], [/rękawic|napalcz/i, "hands"],
  [/\btarcz/i, "offhand"], [/hełm|kapelusz|kaptur/i, "head"], [/naszyjnik|obroż|kolczyk|medalion/i, "amulet"], [/pierście/i, "ring"],
  [/miecz|kusz[aęy]|ostrz[ea](?!ż)|\bbro[ńn]|oręż|włóczni|cięciw|sztylet|\bnóż|top[oó]r|\bgrot|\bbełt|strzał|\błuk|kling|trójz|\bkij|lask[ai]|różdżk|pałk|berło|szabl|siekier|kilof|\bbicz|młot|kosy?\b|kostur/i, "weapon"],
  [/\bbut(y|ów|ach)\b|łyżwy|podkow|\bpas(a|em)?\b|spodni/i, "legs"],
];
const ownSlot = (...texts: string[]): Slot => {
  for (const text of texts) for (const [words, slot] of OWN_SLOT_WORDS) if (words.test(text)) return slot;
  return "charm";
};

function effects(text: string, relic?: Id): SpoilEffect[] {
  const out: SpoilEffect[] = [];
  const loot: ResourceBag = {};
  for (const token of text.trim().match(/mod\([^)]*\)|dep\([^)]*\)|\S+/g) ?? []) {
    let m: RegExpExecArray | null;
    if ((m = /^mod\((.*);(.*);(\d+)\)$/.exec(token))) out.push({ kind: "modifier", name: m[1], income: bag(m[2]), months: Number(m[3]) });
    else if ((m = /^dep\((.*)\)$/.exec(token))) out.push({ kind: "deposit", bag: bag(m[1]) });
    else if (token === "item") out.push({ kind: "item" });
    else if ((m = /^(item|rare):(\w+)$/.exec(token)) && (SLOTS as readonly string[]).includes(m[2])) out.push({ kind: "item", slot: m[2] as Slot, ...(m[1] === "rare" ? { rarity: "rare" as const } : {}) });
    else if (token === "rare") out.push({ kind: "item", rarity: "rare" });
    else if ((m = /^scout(?::(tank|healer|dps))?$/.exec(token))) out.push({ kind: "scout", ...(m[1] ? { role: m[1] as "tank" } : {}) });
    else if (token === "relic") out.push({ kind: "relic", ...(relic ? { id: relic } : {}) });
    else if (token === "wake") out.push({ kind: "awaken" });
    else if ((m = /^hurt(\d+)$/.exec(token))) out.push({ kind: "hurt", share: Number(m[1]) / 100 });
    else if ((m = /^xp(\d+)$/.exec(token))) out.push({ kind: "xp", amount: Number(m[1]) });
    else Object.assign(loot, bag(token));
  }
  if (Object.keys(loot).length) out.unshift({ kind: "loot", bag: loot });
  return out;
}

const nexts = new Set<Id>();
function outcome(text: string, codes = ""): StoryOutcome<SpoilEffect> {
  const next = /(?:^|\s)next:(\S+)/.exec(codes)?.[1];
  if (next) nexts.add(next);
  const list = effects(codes.replace(/next:\S+/, ""));
  // The story names the thing it leaves: the gear must be of that sort.
  const slot = SLOT_WORDS.find(([words]) => words.test(text))?.[1];
  if (slot) for (const fx of list) if (fx.kind === "item") fx.slot ??= slot;
  return { text, ...(list.length ? { effects: list } : {}), ...(next ? { next } : {}) };
}

function choice(line: string): StoryChoice<SpoilEffect> {
  const [head, won, gain, lost, pain] = line.slice(1).split("|").map((x) => x.trim());
  const m = /^(.*?)\s*\?(\d+)$/.exec(head);
  if (m && !lost) problems.push(`brak porażki: ${line}`);
  if (!m && lost) problems.push(`porażka bez próby: ${line}`);
  if (!won) problems.push(`brak skutku: ${line}`);
  return {
    label: m ? m[1] : head,
    // A stronger army than the task needed makes everything afterwards safer.
    ...(m ? { check: { chance: Number(m[2]) / 100, per: { edge: 0.3 } } } : {}),
    success: outcome(won, gain),
    ...(m ? { failure: outcome(lost, pain) } : {}),
  };
}

const stories: SpoilStory[] = [];
for (const name of ["kinds-1", "kinds-2", "lands", "any"]) {
  let tags: Id[] | undefined, story: SpoilStory | undefined;
  for (const line of sheet(name)) {
    const head = /^@(\w+)(?: (\w+))?$/.exec(line);
    if (head) tags = head[1] === "any" ? undefined : [`${head[1]}:${head[2]}`];
    else if (line.startsWith("# ")) {
      const [id, title] = line.slice(2).split("|").map((x) => x.trim());
      stories.push((story = { id, title, text: "", ...(tags ? { tags } : {}), choices: [] }));
    } else if (line.startsWith(">")) story!.choices.push(choice(line));
    else story!.text += (story!.text ? " " : "") + line;
  }
}
/** With six stories of its own against some fifty shared ones, about nine draws in ten are a boss's own. */
const OWN_WEIGHT = 80;
const own = (scope: Id, title: string, text: string): SpoilStory => ({ id: `own_${scope}`, title, text, scope, weight: OWN_WEIGHT, choices: [] });
for (const name of ["bosses-1", "bosses-2"]) {
  let story: SpoilStory | undefined;
  for (const line of sheet(name)) {
    if (line.startsWith("= ")) {
      const [id, title, text] = line.slice(2).split("|").map((x) => x.trim());
      stories.push((story = own(id, title, text)));
    } else if (line.startsWith(">")) story!.choices.push(choice(line));
  }
}

// ------------------------------------------------------------- the strength of the bosses

const wilds = json<WildsDef>("content/wilds.json");
/** The monsters of the places added when every land was made dense (scripts/places-wilds.ts). */
const places = json<Pick<WildsDef, "monsters">>("content/wilds-places.json");
const placed = new Set(places.monsters.map((m) => m.id));
wilds.monsters.push(...places.monsters);
const lore = JSON.parse(read("scripts/spoils/lore-strength.json")) as Record<Id, number>;
/** Groups rather than single monsters: they attack whoever enters. */
const GROUPS = new Set(["m_riverpaw_mongrels", "m_riverpaw_rim", "m_riverpaw_outrunners", "m_riverpaw_brutes", "m_fargodeep_kobolds", "m_echo_ridge_kobolds",
  "m_defias_cutpurses", "m_defias_thugs", "m_defias_smugglers", "m_defias_pillagers", "m_crystal_lake_murlocs", "m_nightbane"]);
const areaMean = new Map<Id, number>();
for (const area of world.areas) {
  const list = wilds.monsters.filter((m) => cities.has(m.city) && areaOf(m.city) === area.id).map((m) => lore[m.id]);
  areaMean.set(area.id, list.reduce((a, b) => a + b, 0) / Math.max(1, list.length));
}
wilds.monsters = wilds.monsters.map((m): MonsterDef => {
  const s = lore[m.id], pack = GROUPS.has(m.id);
  if (!cities.has(m.city)) return { ...m, strength: round(s * 1.5) };
  // The road from home sets the level, the lore how this one compares with its neighbours and how grim its land is.
  const local = Math.sqrt(s / areaMean.get(areaOf(m.city))!), grim = Math.pow(s / 1000, 0.25);
  const { pack: _old, ...rest } = m;
  return { ...rest, strength: round(Math.max(pack ? 200 : 320, expected(far(m.city)) * 1.15 * local * grim * (pack ? 0.6 : 1))), ...(pack ? { pack, hostile: true } : {}) };
});

// ------------------------------------------------------------- red or yellow

const temper = { red: new Set<Id>(), turns: new Set<Id>() };
{
  let list = temper.red;
  for (const line of sheet("temper")) {
    if (line.startsWith("=")) list = temper[line.slice(1).trim() as "red"];
    else for (const id of line.split(/\s+/)) list.add(`m_${id}`);
  }
  for (const id of [...temper.red, ...temper.turns]) if (!wilds.monsters.some((m) => m.id === id)) problems.push(`temper: nie ma potwora „${id}”`);
}
const CREATURES = new Set<MonsterKind>(["beast", "aquatic", "spider", "elemental", "construct", "dragonkin"]);
wilds.monsters = wilds.monsters.map((m) => {
  if (m.pack || !CREATURES.has(m.kind)) return m;
  const { turns: _old, ...rest } = m, red = temper.red.has(m.id);
  return { ...rest, hostile: red, ...(!red && temper.turns.has(m.id) ? { turns: true } : {}) };
});

// ------------------------------------------------------------- elders

const elders: ElderDef[] = [];
const relics: ItemDef[] = [];
const starts = world.settlements.filter((s) => s.kind === "capital").map((s) => s.id);
const taken = new Set([...wilds.monsters.map((m) => m.city), ...wilds.dungeons.map((d) => d.city), ...starts]);
const lairs = new Map(json<SpoilsDef>("content/spoils.json").elders.map((e) => [e.id, e.city]));
/** Where it lairs already, else the wildest place of an area, as far as possible from the capitals. */
function lair(area: Id, elder: Id) {
  const old = lairs.get(elder);
  if (old && areaOf(old) === area && !taken.has(old)) return taken.add(old), old;
  const wild = new Set(["ruins", "camp", "mine", "quarry", "lumber", "temple", "watchtower"]);
  const places = world.settlements.filter((s) => regions.get(s.region ?? "")?.area === area && !startRegions.has(s.region ?? "") && !taken.has(s.id) && graph.neighbours(s.id).length);
  const best = places.sort((a, b) => Number(wild.has(b.kind)) - Number(wild.has(a.kind)) || far(b.id) - far(a.id) || a.id.localeCompare(b.id))[0];
  if (!best) throw new Error(`Brak miejsca na legowisko: ${area}`);
  taken.add(best.id);
  return best.id;
}
for (const name of ["ancients", "elders"]) {
  let elder: ElderDef | undefined, story: SpoilStory | undefined;
  for (const line of sheet(name)) {
    if (line.startsWith("= ")) {
      const [area, title, kind, description, wakes, strength] = line.slice(2).split("|").map((x) => x.trim());
      if (!world.areas.some((a) => a.id === area)) throw new Error(`Nieznana kraina ${area}`);
      const id = `elder_${title.toLowerCase().split(/[^a-z]+/).filter((w) => w && w !== "the").slice(0, 2).join("_")}`, city = lair(area, id);
      const strongest = Math.max(0, ...wilds.monsters.filter((m) => cities.has(m.city) && areaOf(m.city) === area).map((m) => m.strength));
      elder = {
        id, name: title, kind: kind as MonsterKind, city, hostile: true, description, events: [], relic: id.replace("elder_", "relic_"),
        strength: strength ? Number(strength) : round(Math.max(1500, strongest * 1.3 + 500)),
        ...(wakes ? { wakesAfter: Number(wakes) } : { area }),
      };
      elders.push(elder);
    } else if (line.startsWith("@ ")) {
      const [title, text, income] = line.slice(2).split("|").map((x) => x.trim());
      relics.push({ id: elder!.relic, name: title, text, rarity: "legendary", income: bag(income), unique: true, value: elder!.wakesAfter ? 1200 : 450 });
    } else if (line.startsWith("# ") && line.includes("|") && elder && !line.startsWith("# =")) {
      const [title, text] = line.slice(2).split("|").map((x) => x.trim());
      stories.push((story = own(elder.id, title, text)));
    } else if (line.startsWith(">")) story!.choices.push(choice(line));
  }
}
{
  /** The further stories of each boss: own_<boss>_2, own_<boss>_3 and so on. */
  const count = new Map(wilds.monsters.filter((m) => !m.pack).map((m) => [m.id, 0]));
  for (const s of stories) if (s.scope) count.set(s.scope, 1);
  for (let sheets = 1; existsSync(new URL(`scripts/spoils/own-${sheets}.txt`, root)); sheets++) {
    let boss = "", story: SpoilStory | undefined;
    for (const line of sheet(`own-${sheets}`)) {
      if (line.startsWith("= ")) {
        boss = line.slice(2).trim();
        if (!count.has(boss)) problems.push(`nieznany boss „${boss}”`);
      } else if (line.startsWith("# ")) {
        const [title, text] = line.slice(2).split("|").map((x) => x.trim()), n = (count.get(boss) ?? 0) + 1;
        count.set(boss, n);
        stories.push((story = { ...own(boss, title, text), id: n > 1 ? `own_${boss}_${n}` : `own_${boss}` }));
      } else if (line.startsWith(">")) {
        const made = choice(line);
        for (const o of [made.success, made.failure].flat()) for (const fx of o?.effects ?? []) if (fx.kind === "item") fx.slot ??= ownSlot(o!.text, made.label, story!.title);
        story!.choices.push(made);
      } else problems.push(`niezrozumiały wiersz: ${line}`);
    }
  }
}
for (const line of sheet("relics")) {
  if (line.startsWith("#")) continue;
  const [id, name, text, income, rarity] = line.split("|").map((x) => x.trim());
  relics.push({ id: `relic_${id}`, name, text, rarity: rarity === "r" ? "rare" : "common", income: bag(income), unique: true, value: rarity === "r" ? 160 : 80 });
}

// ------------------------------------------------------------- the lesser enemies

const packs: PackDef[] = [];
const packLand = new Map<string, PackDef[]>();
{
  let land = "";
  for (const line of sheet("packs")) {
    if (line.startsWith("#")) continue;
    if (line.startsWith("@")) { land = line.slice(1); continue; }
    const [id, name, kind, description] = line.split("|").map((x) => x.trim());
    const pack: PackDef = { id: `pack_${id}`, name, kind: kind as MonsterKind, description };
    packs.push(pack);
    (packLand.get(land) ?? packLand.set(land, []).get(land)!).push(pack);
  }
}
const SHARE: Record<string, number> = { camp: 0.7, ruins: 0.65, mine: 0.6, quarry: 0.6, lumber: 0.55, watchtower: 0.45, temple: 0.4, farm: 0.35, crossroads: 0.4, major_site: 0.3, port: 0.2, village: 0.15 };
for (const f of campaign.scenario.factions) if (f.nomadic) taken.add(f.nomadic.camp);
const packPlaces: PackPlace[] = [];
for (const s of [...world.settlements].sort((a, b) => a.id.localeCompare(b.id))) {
  // The first step out of each capital region is always free, so every realm can start.
  if (taken.has(s.id) || far(s.id) < 2 || !graph.neighbours(s.id).length || noise(`place ${s.id}`) >= (SHARE[s.kind] ?? 0)) continue;
  const choices = packLand.get(landOf(terrainOf(s.id)))!;
  packPlaces.push({ pack: choices[Math.floor(noise(`kind ${s.id}`) * choices.length)].id, city: s.id, strength: round(Math.max(200, expected(far(s.id)) * (0.42 + 0.2 * noise(`strength ${s.id}`)))) });
}

// ------------------------------------------------------------- out

const spoils: SpoilsDef = {
  rules: { wakeShare: 0.67, menaceMonths: 6, menaceRange: 2, packReturn: 18, heal: 0.1, roused: 1.35, aiMargin: 1.25, spawn: { boss: 0.45, pack: 0.3, might: [1.25, 1.75], veiled: 0.35 } },
  stories: stories.map((s) => (nexts.has(s.id) ? { ...s, chained: true } : s)), packs, packPlaces, elders,
};
if (problems.length) throw new Error(problems.join("\n"));
// One story per line keeps a file of two thousand of them light and its changes readable.
const lines = JSON.stringify({ ...spoils, stories: [] }, null, 2).replace('"stories": []', () => `"stories": [\n${spoils.stories.map((x) => `    ${JSON.stringify(x)}`).join(",\n")}\n  ]`);
writeFileSync(new URL("public/data/content/spoils.json", root), lines + "\n");
write("content/relics.json", relics);
write("content/wilds.json", { ...wilds, monsters: wilds.monsters.filter((m) => !placed.has(m.id)) });
write("content/wilds-places.json", { monsters: wilds.monsters.filter((m) => placed.has(m.id)) });

const bosses = wilds.monsters.filter((m) => !m.pack);
console.log(`${bosses.length} bossów, ${elders.length} śpiących, ${packPlaces.length + GROUPS.size} miejsc z mniejszymi przeciwnikami, ${stories.length} wydarzeń, ${relics.length} reliktów`);
if (process.argv.includes("--map")) for (const area of world.areas) {
  const here = (city: Id) => cities.has(city) && areaOf(city) === area.id;
  const list = bosses.filter((m) => here(m.city)), p = packPlaces.filter((x) => here(x.city));
  const span = (l: { strength: number; city: Id }[]) => (l.length ? `${Math.min(...l.map((x) => x.strength))}–${Math.max(...l.map((x) => x.strength))}` : "–");
  const dist = world.settlements.filter((s) => here(s.id)).map((s) => far(s.id));
  console.log(`${area.name.padEnd(24)} drogi ${Math.min(...dist)}–${Math.max(...dist)}  bossowie ${list.length} (${span(list)})  mniejsi ${p.length}/${dist.length} (${span(p)})  śpiący ${elders.filter((e) => e.area === area.id).map((e) => e.strength)}`);
}

/**
 * The pictures the orcs, the tauren and the brightsilver still need, with a prompt for each:
 *   npx tsx scripts/races/art.ts <folder>
 * Prompts live next to each sheet; the file names are the ones src/game/ui/raceArt.tsx looks for.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { orcGear, silverGear, taurenGear } from "../../src/core/data/armory";
import * as orc from "./orc";
import * as silver from "./silver";
import * as tauren from "./tauren";

type Row = [file: string, name: string, prompt: string];
interface Race { id: string; title: string; style: string; scenes: Row[]; branches: Record<string, string>; gear: Record<string, string>; sheets: { buildings: { id: string; name: string; art: string }[]; companies: { id: string; name: string; art: string }[]; leaders?: readonly (readonly unknown[])[] }; items: { id: string; name: string }[]; first: string }

const races: Race[] = [
  {
    id: "orc", title: "orków", first: "`or_district_…`",
    style: "Painted fantasy strategy game art, hot red canyon light, rough timber, black iron spikes, bone and hide, red canvas, dust in the air, rich but muted colours, clear silhouette, no text, no logos, no borders. Original orcish design, not based on any existing game.",
    scenes: [
      ["start", "", "orcish fortress city between red canyon walls at dusk, spiked towers, war drums and fires (race choice screen)"],
      ["capital", "", "very wide panorama of a great orcish canyon city with spiked iron towers and red roofs, calm dark sky on the left for a title"],
      ["town", "", "very wide panorama of a small orcish town of round spiked huts behind a palisade, calm dark sky on the left for a title"],
    ],
    branches: {
      warpath: "war drums and red banners above a marching orcish column", glory: "an old orc singer by a fire, shadows of battles on the wall", wolf_kennels: "giant wolves and their riders at the mouth of a den",
      red_forges: "red-hot axe blades in a smoky open forge", palisades: "a palisade of sharpened logs and iron spikes under construction", arena: "two fighters in a sand arena, roaring stands",
      spirit_wolves: "ghostly wolves of blue smoke around an orc shaman", war_paint: "hands grinding red ochre, painted warriors in the background", wreckers: "an orcish demolisher machine breaking a stone gate",
    },
    gear: {
      or_red_axe: "heavy axe of dark red steel", or_boar_spear: "short barbed spear", or_blood_plate: "spiked breastplate of dark red steel", or_barbed_lance: "barbed cavalry lance with wolf fur", or_wolf_harness: "spiked leather harness for a giant wolf",
      or_returning_axe: "balanced throwing axe", or_pit_doctrine: "wrapped fists above arena sand", or_hooked_heads: "hooked axe heads on a cord", or_burning_pitch: "clay pot of burning pitch", or_smoke_censer: "bone bowl with glowing smoke",
      or_spirit_water: "waterskin glowing pale blue", or_wolf_fetish: "small carved grey wolf charm", or_war_drum: "war drum covered in thick hide", or_war_banner: "torn red banner worn on the back", or_road_ration: "strips of dried meat in a cloth",
      or_ember_totem: "hand totem with a glowing ember mouth", or_storm_rattle: "bone rattle crackling with small lightning", or_ashen_brand: "branding iron with green-black flame", or_studded_hide: "studded hide armour",
      or_courage_paint: "bowl of red war paint", or_warding_paint: "bowl of blue-white paint with a rune finger mark",
    },
    sheets: orc, items: orcGear,
  },
  {
    id: "tauren", title: "taurenów", first: "`ta_district_…`",
    style: "Painted fantasy strategy game art, wide golden plains light, tall mesas, pale timber, painted hides, feathers, carved totems, turquoise and ochre accents, rich but muted colours, clear silhouette, no text, no logos, no borders. Original tauren (horned bull people) design, not based on any existing game.",
    scenes: [
      ["start", "", "tent city on top of tall mesas joined by rope bridges, golden morning over green plains (race choice screen)"],
      ["capital", "", "very wide panorama of tent villages on several high mesas joined by rope bridges, soft sky on the left for a title"],
      ["town", "", "very wide panorama of a small camp of large painted tents and totem poles on a green plain, soft sky on the left for a title"],
    ],
    branches: {
      great_circle: "a stone circle showing four seasons, dancers and a fire", totemcraft: "a carver finishing a tall totem with glowing eyes", wildshape: "a tauren druid half turned into a bear, green light", herds: "huge kodo beasts crossing the plains with herders",
      lodge_building: "a great lodge of poles and hides being raised", herbalism: "silver sage, a mortar and healing steam", wandering: "a long caravan crossing hills at dawn", elders: "elders with a speaking staff around a fire", hidework: "painted hides, horn and bone tools on a bench",
    },
    gear: {
      ta_totem_mace: "huge mace carved like a totem", ta_windstone_heads: "pale blue stone arrow points", ta_whisper_chimes: "hanging wind chimes of bone and stone", ta_hide_shield: "very large round hide shield", ta_longhorn_tip: "spearhead made of a long horn",
      ta_horn_bow: "great bow made of horn", ta_horn_caps: "bronze caps for horns", ta_kodo_barding: "armour for a kodo beast", ta_bark_harness: "chest armour of living bark with leaves", ta_owl_mantle: "shoulder mantle of owl feathers",
      ta_sapling_staff: "staff with a living sapling on top", ta_healer_pouch: "herb pouch with bandages", ta_clear_tea: "steaming wooden cup of tea", ta_eagle_feathers: "two eagle feathers on a cord", ta_story_pole: "small carved story pole",
      ta_sky_totem: "small carved eagle totem with blue stone eyes", ta_rain_stick: "painted rain stick with water drops", ta_round_boulders: "three smoothly rounded boulders",
      ta_patient_stance: "heavy hooves planted in grass", ta_prayer_beads: "wooden prayer beads", ta_trail_wraps: "leather wraps for hooves",
    },
    sheets: tauren, items: taurenGear,
  },
  {
    id: "human", title: "ludzi: jasne srebro", first: "nowe budynki",
    style: "Painted fantasy strategy game art, clear daylight, pale glowing silver, white stone, blue and gold cloth, rich but muted colours, clear silhouette, no text, no logos, no borders. Original human kingdom design, not based on any existing game.",
    scenes: [], branches: { silverwork: "a silversmith hammering glowing pale silver" },
    gear: { silver_edge: "longsword with a glowing pale silver edge", silver_mail: "coat of shining pale silver mail", silver_censer: "silver censer with bright smoke" },
    sheets: silver, items: silverGear,
  },
];

const table = (rows: Row[]) => ["| Plik | Prompt (doklej na końcu styl) |", "|---|---|", ...rows.map(([file, name, prompt]) => `| \`${file}.webp\`${name ? ` · ${name}` : ""} | ${prompt} |`)].join("\n");
const out = process.argv[2];
if (!out) throw new Error("Podaj folder.");
mkdirSync(out, { recursive: true });
for (const race of races) {
  const leaders = (race.sheets.leaders ?? []) as [string, string, string, string, number, number, string][];
  const sections: [string, string, Row[]][] = [
    ["Sceny", "Folder `scenes/`, start w formacie 16:9, pozostałe bardzo szerokie, około 7:1.", race.scenes],
    ["Kompanie", "Folder `companies/`, kwadrat, 768 px. Jeden obraz na kompanię wystarczy. Dla osobnych rang dodaj numer od 1 do 5, np. `nazwa-3.webp`.", race.sheets.companies.map((c) => [c.id, c.name, c.art])],
    ["Bohaterowie", "Folder `leaders/`, kwadrat, 512 px, popiersie, twarz w górnej połowie.", leaders.map(([key, name, , , , grade, art]) => [key, "", `${grade === 3 ? "EPIC: " : ""}${name}, ${art}`])],
    ["Budynki i dzielnice", "Folder `buildings/`, kwadrat, 768 px. Jeden obraz na budynek wystarczy. Dla poziomów dodaj numer od 1 do 5, brakujący poziom pokaże najbliższy niższy.", race.sheets.buildings.map((b) => [b.id, b.name, b.art])],
    ["Karty badań", "Folder `research/`, kwadrat, 768 px. Jeden obraz na gałąź.", Object.entries(race.branches).map(([id, art]) => [id, "", art])],
    ["Wyposażenie", "Folder `gear/`, kwadrat, 256 px, przedmiot na ciemnym tle.", race.items.map((g) => [g.id, g.name, race.gear[g.id] ?? g.name.toLowerCase()])],
  ];
  const count = sections.reduce((n, [, , rows]) => n + rows.length, 0);
  const bare = race.items.filter((g) => !race.gear[g.id]).map((g) => g.id);
  if (bare.length) console.log(race.id, "bez opisu:", bare.join(" "));
  writeFileSync(join(out, `grafiki-${race.id === "orc" ? "orkow" : race.id === "tauren" ? "taurenow" : "jasne-srebro"}.md`), [
    `# Grafiki do wygenerowania: ${race.title}`, "",
    `Razem ${count} obrazów. Gra działa bez nich: w ich miejscu są rysowane zastępniki. Wystarczy wrzucić plik o podanej nazwie do folderu \`src/game/art/${race.id}/…\` w repozytorium (albo przysłać mi go tutaj), a gra sama go pokaże. Może być \`.webp\`, \`.png\` lub \`.jpg\`, i można dodawać po jednym.`, "",
    ...(race.scenes.length ? [`**Kolejność, która da najwięcej:** 1) sceny, 2) kompanie, 3) bohaterowie epiccy, 4) dzielnice (${race.first}), 5) reszta.`, ""] : []),
    "**Styl, doklejany do każdego promptu:**", "", `> ${race.style}`, "",
    ...sections.filter(([, , rows]) => rows.length).flatMap(([title, note, rows]) => [`## ${title}`, "", note, "", table(rows), ""]),
  ].join("\n"));
  console.log(race.id, count);
}

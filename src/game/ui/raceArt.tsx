import type { CSSProperties, ReactNode } from "react";
import type { CompanyDef } from "../../core/data/types";
import { HordeBuildingArt, HordeCompanyDrawing, HordeHeroDrawing, HordeTownDrawing, type HordeRace } from "./hordeArt";
import { ICON_PATHS } from "./Icon";

/**
 * Pictures of the other races. A picture dropped into src/game/art/<race>/<group>/ shows up by
 * its file name; until it exists a drawn placeholder stands in (docs/systems/DWARVES.md, ORCS_AND_TAURENS.md).
 *   buildings/<id>-<level>.webp or buildings/<id>.webp
 *   companies/<id>-<rank>.webp or companies/<id>.webp
 *   leaders/<key>.webp
 *   gear/<id>.webp, research/<branch>.webp, scenes/<capital|town>.webp
 * Outposts look the same for every people: shared/outpost/<module id>.webp and level-<1..6>.webp.
 */
const files = import.meta.glob<string>("../art/*/*/*.{webp,png,jpg}", { eager: true, query: "?url", import: "default" });
const pictures = new Map(Object.entries(files).map(([path, url]) => [path.split("/art/")[1].replace(/\.\w+$/, ""), url]));

export type ArtGroup = "buildings" | "companies" | "leaders" | "gear" | "scenes" | "research" | "outpost";

/** The picture for this level, else the nearest lower one, else the general one. */
export function racePicture(race: string, group: ArtGroup, id: string, level = 1): string | undefined {
  for (let l = level; l >= 1; l--) {
    const url = pictures.get(`${race}/${group}/${id}-${l}`);
    if (url) return url;
  }
  return pictures.get(`${race}/${group}/${id}`);
}

const PREFIXES: Record<string, string> = { dw_: "dwarf", or_: "orc", ta_: "tauren", tr_: "troll", gn_: "gnome", hu_: "human" };
/** Whose building, company or hero this is, by its id; undefined for the shared set. */
export const raceOfId = (id: string | undefined): string | undefined => id === undefined ? undefined : PREFIXES[id.slice(0, 3)];
const isHorde = (race: string | undefined): race is HordeRace => race === "orc" || race === "tauren" || race === "troll";

const TONES: [RegExp, string, string, string][] = [
  // id, glyph, light, dark
  [/dwellings/, "people", "#d9a35c", "#4b3526"],
  [/caverns|mushroom|spore|gardens/, "wheat", "#a9bf6a", "#2c3a2c"],
  [/brew|feast/, "flask", "#e0a94a", "#4a2d1c"],
  [/boar/, "helm", "#c08a62", "#3e2a22"],
  [/great_forge|smithy|furnace|foundry|armory|steamworks/, "anvil", "#f08a3c", "#3a1f1a"],
  [/delvings|adit|coal|drift|saltpetre|firesalt/, "ore", "#c9a27a", "#2f2a2a"],
  [/stone|slate|masons|runestone/, "stone", "#b9c0c4", "#33383d"],
  [/district_trade/, "coins", "#e3cf5a", "#352d1e"],
  [/gem|goldsmith/, "crystal", "#8fd3c8", "#23343a"],
  [/elders|council|envoy|oath/, "crown", "#d8bc7a", "#3a2f2a"],
  [/garrison|war_hall|drill|deep_watch/, "shield", "#b56a5a", "#2e2326"],
  [/element|spirit|rune_crypt/, "crystal", "#7fb4e0", "#222c44"],
  [/records|ancestor/, "book", "#cdb38a", "#322b2c"],
  [/gearworks/, "gear", "#cfa56a", "#352c28"],
  [/trail/, "compass", "#a8c0b0", "#26323a"],
];

const glyph = (name: string) => ICON_PATHS[name] ?? ICON_PATHS.stone;

/** A gate cut in the mountainside: each level lights one more lamp. */
export function RaceBuildingArt({ id, level }: { id: string; level: number }) {
  const race = raceOfId(id);
  const url = racePicture(race ?? "", "buildings", id, level);
  if (url) return <div className="building-art" aria-hidden="true"><div style={{ backgroundImage: `url(${url})`, backgroundSize: "cover", backgroundPosition: "center", aspectRatio: 1 }} /></div>;
  if (isHorde(race)) return <HordeBuildingArt race={race} id={id} level={level} />;
  const [, icon, light, dark] = TONES.find(([match]) => match.test(id)) ?? [null, "castle", "#c9b08a", "#332d2b"];
  return <div className="race-art" aria-hidden="true" style={{ "--tone": light, "--deep": dark } as CSSProperties}>
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">
      <rect width="160" height="120" fill={dark} />
      <path d="M0 78 22 46l14 14 24-42 22 26 14-18 30 38 12-10 22 28v38H0Z" fill="#000" opacity=".28" />
      <path d="M-6 120 12 66l26-20 20 6 22-34 22 34 20-6 26 20 18 54Z" fill={light} opacity=".2" />
      <path d="M44 120V74q0-34 36-34t36 34v46Z" fill="#120e0d" opacity=".85" />
      <path d="M50 120V75q0-28 30-28t30 28v45" fill="none" stroke={light} strokeWidth="2.5" opacity=".9" />
      <path d="M38 120V72q0-40 42-40t42 40v48" fill="none" stroke={light} strokeWidth="1.2" strokeDasharray="7 4" opacity=".55" />
      <g transform="translate(59 58) scale(1.75)"><path d={glyph(icon)} fill={light} fillRule="evenodd" /></g>
      {Array.from({ length: 5 }, (_, i) => <circle key={i} cx={56 + i * 12} cy={112} r={i < level ? 3 : 1.8} fill={i < level ? "#ffd98a" : "#5d5048"} />)}
    </svg>
  </div>;
}

function Frame({ url, className, rank, children }: { url?: string; className?: string; rank?: number; children: ReactNode }) {
  return <span aria-hidden="true" className={`leadership-portrait race-portrait${className ? ` ${className}` : ""}`}
    style={url ? { backgroundImage: `url(${url})`, backgroundSize: "cover", backgroundPosition: "50% 20%" } : undefined}>
    {!url && children}
    {rank !== undefined && <span className="company-portrait-rank">{["I", "II", "III", "IV", "V"][rank - 1]}</span>}
  </span>;
}

const BEARDS = ["#b5562c", "#c9964b", "#6b4a34", "#a9a59c", "#8c2f22", "#d8c9a8"];
const CLOTH = ["#4b5d6e", "#6d3b32", "#54613f", "#5a4a6b", "#7a5a2e"];
const WOMEN = /^(Tova|Sigga|Helka|Runa|Gudrun|Embla|Aslaug|Solveig|Morga|Dagna|Torunn|Signe|Ketta|Ingra|Yngvild|Yrsa)\b/;
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const TROLL_SCOUTS = /^(Zuma|Rakwe|Tazi|Nambu|Senji|Kijara|Mezra|Jinwa|Zazu|Bwemba|Hexi|Ungo) /;

/** Scouts carry only a name; it tells their people (lists in content/races/*.json). */
const ORC_SCOUTS = /^(Rikka|Morg|Dreshka|Uglor|Zarga|Hask|Brunna|Gorvak|Nella|Tarkul|Oshka|Vorgan) /;
const TAUREN_SCOUTS = /^(Suni|Orono|Lenmana|Pahana|Kosumi|Wakiza|Tala|Motega|Halona|Nashoba|Chenoa|Elsu) /;
export const raceOfHero = (id: string | undefined, name: string): string =>
  raceOfId(id) ?? (ORC_SCOUTS.test(name) ? "orc" : TAUREN_SCOUTS.test(name) ? "tauren" : TROLL_SCOUTS.test(name) ? "troll" : "dwarf");

/** A bust, bearded or braided, a little different for every name. */
export function RaceHeroArt({ id, name, className }: { id?: string; name: string; className?: string }) {
  const race = raceOfHero(id, name);
  if (isHorde(race)) return <Frame url={id && racePicture(race, "leaders", id)} className={className}><HordeHeroDrawing race={race} name={name} /></Frame>;
  const h = hash(name);
  const beard = BEARDS[h % BEARDS.length], cloth = CLOTH[(h >> 3) % CLOTH.length], braids = (h >> 6) % 3, helm = (h >> 8) % 2 === 0, woman = WOMEN.test(name);
  return <Frame url={id && racePicture("dwarf", "leaders", id)} className={className}>
    <svg viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#2b2523" />
      <path d="M0 40 14 18l10 10L36 8l12 18 16-8v46H0Z" fill="#3c3531" />
      <path d="M8 64q2-18 24-18t24 18Z" fill={cloth} />
      <ellipse cx="32" cy="28" rx="13" ry="14" fill="#cf9d7a" />
      {woman ? <path d="M20 22q-6 14-3 34M44 22q6 14 3 34" fill="none" stroke={beard} strokeWidth="6" strokeLinecap="round" strokeDasharray="5 6.500" />
        : <path d="M17 29q1 26 15 29 14-3 15-29-4 6-9 6l-6-2-6 2q-5 0-9-6Z" fill={beard} />}
      {!woman && braids > 0 && <path d={braids === 1 ? "M32 50v13" : "M26 50v11M38 50v11"} stroke={beard} strokeWidth="5" strokeLinecap="round" />}
      <path d="M28 40h8" stroke="#5b2f25" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M23 25h6M35 25h6" stroke="#4a3022" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="26.500" cy="28.500" r="1.3" fill="#20262b" /><circle cx="37.500" cy="28.500" r="1.3" fill="#20262b" />
      <path d="M32 27v6" stroke="#a9704f" strokeWidth="3.4" strokeLinecap="round" />
      {helm ? <><path d="M17 23q0-15 15-15t15 15l-3 1H20Z" fill="#9a8f84" /><path d="M32 8v16M17 23h30" stroke="#d3a85a" strokeWidth="2.4" /></>
        : <path d="M18 25q-2-17 14-17t14 17q-4-9-14-9t-14 9Z" fill={beard} />}
    </svg>
  </Frame>;
}

const COMPANY_GLYPH: Record<string, string> = {
  dw_clan_levy: "people", dw_shieldwall: "shield", dw_musketeers: "compass", dw_scatterguns: "compass", dw_ironboars: "helm", dw_breakers: "anvil",
  dw_brawlers: "flask", dw_stormspeakers: "crystal", dw_menders: "crystal", dw_kegwardens: "flask", dw_thunderpipes: "gear", dw_grand_bombard: "gear",
  dw_iron_tortoise: "castle", dw_runebound: "shield", dw_sappers: "ore",
};
const ROLE_TONE: Record<CompanyDef["role"], string> = { infantry: "#a9593f", ranged: "#6f8a52", cavalry: "#b5893f", support: "#5c8f9a", siege: "#7b6a96" };

/** A shield with the company's sign. */
export function RaceCompanyArt({ company, className }: { company: CompanyDef & { level?: number }; className?: string }) {
  const level = company.level ?? 1, race = raceOfId(company.id);
  if (isHorde(race)) return <Frame url={racePicture(race, "companies", company.id, level)} rank={level} className={className}><HordeCompanyDrawing race={race} id={company.id} tone={ROLE_TONE[company.role]} /></Frame>;
  return <Frame url={racePicture(race ?? "dwarf", "companies", company.id, level)} rank={level} className={className}>
    <svg viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#282321" />
      <path d="M12 60 46 8M52 60 18 8" stroke="#5a4a3c" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="34" r="22" fill={ROLE_TONE[company.role]} stroke="#c9a15a" strokeWidth="3" />
      <circle cx="32" cy="34" r="16" fill="none" stroke="#000" strokeOpacity=".3" strokeWidth="1.500" />
      <g transform="translate(18 20) scale(1.170)"><path d={glyph(COMPANY_GLYPH[company.id] ?? "sword")} fill="#f3e2bd" fillRule="evenodd" /></g>
    </svg>
  </Frame>;
}

/** The strip above a town: for the dwarves a gate in the mountain under a winter sky. */
export function RaceTownScene({ race, capital }: { race: string; capital: boolean }) {
  const url = racePicture(race, "scenes", capital ? "capital" : "town");
  if (url) return <div className="race-art" aria-hidden="true" style={{ background: `url(${url}) 50% 40% / cover` }} />;
  if (isHorde(race)) return <div className="race-art" aria-hidden="true"><HordeTownDrawing race={race} capital={capital} /></div>;
  return <div className="race-art" aria-hidden="true">
    <svg viewBox="0 0 1150 150" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="dwarf-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b2432" /><stop offset="1" stopColor="#6d4a34" /></linearGradient></defs>
      <rect width="1150" height="150" fill="url(#dwarf-dusk)" />
      <path d="M0 150V96l90-50 70 34 110-70 80 52 90-40 120 66 100-84 90 70 80-34 110 60 90-46 120 64v32Z" fill="#46505c" />
      <path d="m270 10 34 22-22 4-16 14-20-22Zm390-6 38 30-24 2-14 14-26-18ZM940 54l30 17-20 5-14 8-14-15Z" fill="#dfe5e8" opacity=".8" />
      <path d="M0 150v-26l160-34 150 26 140-38 160 20 90-58 100 6 90 54 120-20 140 34v36Z" fill="#2a2a2e" />
      <path d="M690 150V96q0-44 52-44t52 44v54Z" fill="#0f0c0b" /><path d="M704 150v-50q0-34 38-34t38 34v50Z" fill="#e58b3a" opacity=".85" />
      <path d="M682 150V94q0-52 60-52t60 52v56" fill="none" stroke="#c9a15a" strokeWidth="4" />
      {(capital ? [620, 650, 834, 864, 560, 924] : [650, 834]).map((x) => <path key={x} d={`M${x - 3} 118h6v11h-6Z`} fill="#ffc870" />)}
    </svg>
  </div>;
}

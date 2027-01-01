import type { CSSProperties } from "react";
import { ICON_PATHS } from "./Icon";

/** Drawn stand-ins for the orcs and the tauren, until Arek's pictures arrive (raceArt.tsx picks them). */
export type HordeRace = "orc" | "tauren" | "troll";
type Tone = [RegExp, string, string, string];
const TONES: Record<HordeRace, Tone[]> = {
  orc: [
    [/huts/, "people", "#d9a06a", "#4a2419"], [/boar|pastures|smokehouse|feast/, "wheat", "#d98d5c", "#4d2a1a"], [/cactus/, "flask", "#a7b45a", "#36331a"],
    [/forge|furnace|armory|trophy/, "anvil", "#f0793a", "#3d1712"], [/pit$|pits|quarry|breakers|mounds|ochre|bloodiron/, "ore", "#cf7a5a", "#40201a"],
    [/spirit|ancestor|bone|ember/, "flame", "#f2a03c", "#33182a"], [/council|chieftains|envoy/, "crown", "#d8bc7a", "#42221a"],
    [/arena|ring|war_camp|warcamp/, "sword", "#d05a42", "#35130f"], [/wolf/, "paw", "#b9a89a", "#33241f"], [/song|lore|drum/, "horns", "#e0b070", "#44231a"],
    [/tannery|trade|clay/, "crate", "#d39a62", "#46281a"], [/lumber|tar/, "log", "#b98455", "#33231a"], [/demolisher|sky|builders/, "gear", "#cfa56a", "#3a231c"],
  ],
  troll: [
    [/huts|village|stilts/, "people", "#9fd0b8", "#1f3f3a"], [/fish|farm|garden|feast/, "wheat", "#c9d06a", "#2a3f22"], [/brew|mojo|herb|cauldron/, "flask", "#b88ad8", "#30204a"],
    [/forge|armory/, "anvil", "#f0793a", "#2c2018"], [/mine|quarry|stone|pit/, "ore", "#b9b09a", "#33302a"], [/shrine|loa|altar|spirit|voodoo/, "flame", "#d870c0", "#33182a"],
    [/council|elder|envoy|chief/, "crown", "#d8bc7a", "#243a36"], [/war|hunt|raptor|spear/, "sword", "#d0704a", "#2a2a18"], [/wood|lumber|bone/, "log", "#c09a62", "#23331f"],
  ],
  tauren: [
    [/tents|lifts/, "people", "#f0d9a8", "#4b5a34"], [/farm|plains|gardens|pemmican|hives/, "wheat", "#e8cf7a", "#3f5a2e"], [/herb|grove|dream/, "wheat", "#a8d08a", "#274430"],
    [/kodo/, "paw", "#d9b48a", "#4a4530"], [/altar|sky|skies|vision|rain|spring/, "crystal", "#9fdcd2", "#2a4654"], [/totem|memory|pole/, "layers", "#e6a35c", "#4a3a2a"],
    [/wind/, "dove", "#cfeee4", "#35545a"], [/elder|guest|story|scribes/, "scroll", "#efd6a4", "#51412a"], [/brave|wrestling|shield/, "shield", "#d98f5a", "#4a3324"],
    [/mine|quarry|stone|pottery|smoke/, "stone", "#d5bd98", "#54452f"], [/wood|resin/, "log", "#d0a068", "#3c4a2c"], [/forge/, "anvil", "#f0a05a", "#4a3022"], [/hide|trade/, "tent", "#e2bd86", "#4d3f28"],
  ],
};
const glyph = (name: string) => ICON_PATHS[name] ?? ICON_PATHS.tent;

export function HordeBuildingArt({ race, id, level }: { race: HordeRace; id: string; level: number }) {
  const [, icon, light, dark] = TONES[race].find(([match]) => match.test(id)) ?? [null, "tent", "#dcb888", "#433324"];
  return <div className="race-art" aria-hidden="true" style={{ "--tone": light, "--deep": dark } as CSSProperties}>
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">
      <rect width="160" height="120" fill={dark} />
      {race !== "tauren" ? <>
        <path d="M0 74 18 52h26l10-22h30l8 18h26l12-14h30v86H0Z" fill="#000" opacity=".25" />
        <path d="M22 120q2-58 58-74 56 16 58 74Z" fill={light} opacity=".22" />
        <path d="M34 120q4-46 46-62 42 16 46 62Z" fill="#150c09" opacity=".75" />
        <path d="m80 60-4-34 8 10 8-10-4 34M38 92 20 74l22 8M122 92l18-18-22 8M50 72 38 50l18 14M110 72l12-22-18 14" fill={light} opacity=".85" />
        <path d="M58 120q-14-22 0-44-2 24 12 34M102 120q14-22 0-44 2 24-12 34" fill="#eee0be" />
      </> : <>
        <path d="M0 80q30-16 56-8t54-10 50 4v54H0Z" fill="#000" opacity=".2" />
        <path d="M100 74V40l10-12h34l16 12v34Z" fill={light} opacity=".14" />
        <path d="M22 120 74 42l-8-16M138 120 86 42l8-16" fill="none" stroke={light} strokeWidth="3.500" strokeLinecap="round" opacity=".9" />
        <path d="M26 120 80 38l54 82Z" fill={light} opacity=".3" /><path d="M42 120 80 58l38 62Z" fill="#1a1710" opacity=".7" />
        <path d="m36 104 8-7 8 7 8-7 8 7M92 104l8-7 8 7 8-7 8 7" fill="none" stroke="#5fb0a8" strokeWidth="2.500" />
        <path d="M66 26q-10-2-12-14M94 26q10-2 12-14" fill="none" stroke="#f3e8cb" strokeWidth="4" strokeLinecap="round" />
      </>}
      <g transform="translate(60 66) scale(1.65)"><path d={glyph(icon)} fill={light} fillRule="evenodd" /></g>
      {Array.from({ length: 5 }, (_, i) => <circle key={i} cx={56 + i * 12} cy={113} r={i < level ? 3 : 1.8} fill={i < level ? "#ffd98a" : "#5d5048"} />)}
    </svg>
  </div>;
}

const SKIN: Record<HordeRace, string[]> = { orc: ["#6f8f4a", "#587a3d", "#86a05c", "#8a7a4c"], tauren: ["#8a5f3c", "#5a4434", "#b98f62", "#8d8378", "#3f332c"], troll: ["#4f8a9a", "#3f7a8c", "#6aa0a0", "#5a8a6a"] };
const CLOTH: Record<HordeRace, string[]> = { orc: ["#7c2a1f", "#4a3a34", "#8a5a2c", "#35302f"], tauren: ["#b5532c", "#3f7f78", "#a9812f", "#6a4a2c"], troll: ["#7c3a5a", "#3a5a3a", "#8a5a2c", "#4a3a5a"] };
const WOMEN = /^(Shagra|Vekka|Yazra|Dushka|Olgra|Nagrima|Durgha|Rikka|Dreshka|Zarga|Brunna|Nella|Oshka|Ahnola|Wenuma|Maleka|Sehana|Nayeli|Imalaya|Shenandra|Suni|Lenmana|Pahana|Tala|Halona|Chenoa)\b/;
const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function HordeHeroDrawing({ race, name }: { race: HordeRace; name: string }) {
  const h = hash(name), skin = SKIN[race][h % SKIN[race].length], cloth = CLOTH[race][(h >> 3) % CLOTH[race].length], style = (h >> 6) % 3, woman = WOMEN.test(name);
  if (race !== "tauren") return <svg viewBox="0 0 64 64">
    <rect width="64" height="64" fill="#3b1a14" /><path d="M0 44 12 26h12l6-10h14l8 12h12v36H0Z" fill="#5a2a1d" />
    <path d="M4 64q0-17 28-19 28 2 28 19Z" fill={cloth} /><path d="m6 54 2-12 7 9M58 54l-2-12-7 9" fill="#d9ceb4" />
    <path d="M18 27 7 21l9 14ZM46 27l11-6-9 14Z" fill={skin} /><path d="M18 24q0-15 14-15t14 15v12q-1 13-14 13T18 36Z" fill={skin} />
    <path d="M20 38q12-6 24 0v5q-4 6-12 6t-12-6Z" fill="#000" opacity=".14" /><path d="M24 42h16" stroke="#2c1c12" strokeWidth="1.800" strokeLinecap="round" />
    <path d="m25 43 1-7 3 7ZM39 43l-1-7-3 7Z" fill="#f3ead0" /><path d="m21 26 8 3M43 26l-8 3" stroke="#22180f" strokeWidth="2.600" strokeLinecap="round" />
    <circle cx="26" cy="30" r="1.400" fill="#ffcf5c" /><circle cx="38" cy="30" r="1.400" fill="#ffcf5c" /><path d="M29 35q3 2 6 0" stroke="#000" strokeOpacity=".4" strokeWidth="1.600" fill="none" />
    {woman ? <path d="M19 20q13-14 26 0 3 14 7 26M19 20q-3 14-7 26" fill="none" stroke="#1b1411" strokeWidth="5" strokeLinecap="round" />
      : style === 0 ? <path d="M27 12Q32-4 37 12M32 6q12-2 14 10" fill="none" stroke="#1b1411" strokeWidth="4" /> : style === 1 ? <path d="M19 22q0-14 13-14t13 14q-4-8-13-8t-13 8Z" fill="#1b1411" /> : <path d="M18 24q0-16 14-16t14 16l-5-3H23Z" fill="#77706a" stroke="#c9a15a" />}
    {!woman && style === 2 && <path d="m18 20-9-8 2 13M46 20l9-8-2 13" fill="#d9ceb4" />}
  </svg>;
  return <svg viewBox="0 0 64 64">
    <rect width="64" height="64" fill="#46603a" /><path d="M0 40q18-10 34-4t30-6v34H0Z" fill="#6c8a44" /><path d="M42 30V16l6-5h16v20Z" fill="#b08a5c" opacity=".7" />
    <path d="M2 64q2-18 30-20 28 2 30 20Z" fill={cloth} /><path d="m14 56 5-4 5 4 5-4 5 4 5-4 5 4 5-4" fill="none" stroke="#f0d9a8" strokeWidth="1.800" />
    <path d={style === 0 ? "M21 18Q6 18 5 3M43 18Q58 18 59 3" : style === 1 ? "M21 19Q4 22 3 10M43 19q17 3 18-9" : "M22 17Q10 12 14 1M42 17Q54 12 50 1"} fill="none" stroke="#efe4c6" strokeWidth={woman ? 4 : 5.500} strokeLinecap="round" />
    <path d="M19 23 8 27l11 4ZM45 23l11 4-11 4Z" fill={skin} /><path d="M19 22q2-10 13-10t13 10l-3 17q-2 12-10 12t-10-12Z" fill={skin} />
    <ellipse cx="32" cy="42" rx="9" ry="8" fill="#e2c6a0" /><circle cx="28" cy="41" r="1.600" fill="#3c261a" /><circle cx="36" cy="41" r="1.600" fill="#3c261a" />
    {!woman && <path d="M28.500 44.500q3.500 4 7 0" fill="none" stroke="#d9a94a" strokeWidth="1.800" />}<circle cx="25" cy="28" r="1.700" fill="#241812" /><circle cx="39" cy="28" r="1.700" fill="#241812" />
    <path d="M26 15q6-8 12 0l-6 8Z" fill="#2c1e17" />{woman && <path d="M19 26v24M45 26v24" stroke="#2c1e17" strokeWidth="4" strokeDasharray="5 2" strokeLinecap="round" />}
  </svg>;
}

const COMPANY_GLYPH: [RegExp, string][] = [[/rabble|herders/, "people"], [/axethrow|hunters|windsling/, "bow"], [/wolf|kodo|boar|hoof/, "paw"], [/drum/, "horns"], [/ember|coven|storm|earthward|spirit|grove|totem/, "crystal"], [/ogre|iron|braves|longhorn|highbluff|red/, "shield"], [/demol|gate|boulder/, "gear"], [/bear/, "paw"]];
export function HordeCompanyDrawing({ race, id, tone }: { race: HordeRace; id: string; tone: string }) {
  return <svg viewBox="0 0 64 64">
    <rect width="64" height="64" fill={race === "orc" ? "#2e1511" : race === "troll" ? "#16302c" : "#33402a"} />
    {race !== "tauren" ? <><path d="M10 58 50 8M54 58 14 8" stroke="#6a4a34" strokeWidth="4" strokeLinecap="round" /><path d="M6 14 20 4l4 12-10 8ZM58 14 44 4l-4 12 10 8Z" fill="#8b8f93" />
      <path d="M32 10 52 20v18L32 58 12 38V20Z" fill={tone} stroke="#1a0d0a" strokeWidth="3" /><path d="M14 40q-6-10-2-20M50 40q6-10 2-20" fill="none" stroke="#efe2c0" strokeWidth="3.500" strokeLinecap="round" /></>
      : <><path d="M12 6v56M52 6v56" stroke="#8a5f34" strokeWidth="4" strokeLinecap="round" /><circle cx="32" cy="32" r="22" fill="#e0c08e" stroke="#7c4e24" strokeWidth="3" /><circle cx="32" cy="32" r="15" fill={tone} />
        <path d="M20 54v8M32 56v8M44 54v8" stroke="#f3ead0" strokeWidth="3" strokeLinecap="round" /><path d="M32 11v5M32 48v5M11 32h5M48 32h5" stroke="#3f7f78" strokeWidth="3" /></>}
    <g transform="translate(18 18) scale(1.17)"><path d={glyph(COMPANY_GLYPH.find(([m]) => m.test(id))?.[1] ?? "sword")} fill="#fbeccb" fillRule="evenodd" /></g>
  </svg>;
}

/** The strip above a town: red walls between the cliffs of Durotar, or tents on the mesas of Mulgore. */
export function HordeTownDrawing({ race, capital }: { race: HordeRace; capital: boolean }) {
  if (race !== "tauren") return <svg viewBox="0 0 1150 150" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="orc-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4a1f1c" /><stop offset="1" stopColor="#e08a45" /></linearGradient></defs>
    <rect width="1150" height="150" fill="url(#orc-dusk)" /><circle cx="880" cy="84" r="30" fill="#ffd48a" opacity=".8" />
    <path d="M0 150V60l60-22h80l30 40h120l40-46h110l30 50h200l40-30h140l30 28h130l50-36h90v106Z" fill="#8a3d26" opacity=".75" />
    <path d="M0 150v-30l200-10 260 8 330-10 360 12v30Z" fill="#4d2016" />
    {(capital ? [420, 540, 660, 780, 900] : [540, 700]).map((x, i) => <g key={x} transform={`translate(${x} ${i % 2 ? 6 : 0})`}><path d="M-34 130q0-48 34-60 34 12 34 60Z" fill="#2b120d" /><path d="m0 74-4-36 8 10 6-9-4 36M-26 92l-16-16 20 8M26 92l16-16-20 8" fill="#c9a77c" /><path d="M-9 130q-2-24 9-26 11 2 9 26Z" fill="#ffab4a" /></g>)}
    <path d="M0 150v-18l1150 4v14Z" fill="#2a110c" />{Array.from({ length: 46 }, (_, i) => <path key={i} d={`m${i * 25} 136 6-20 6 20Z`} fill="#2a110c" />)}
  </svg>;
  return <svg viewBox="0 0 1150 150" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="tauren-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#5d9fc4" /><stop offset="1" stopColor="#f3dca6" /></linearGradient></defs>
    <rect width="1150" height="150" fill="url(#tauren-sky)" />
    {(capital ? [[300, 26], [560, 12], [840, 30]] : [[700, 60]]).map(([x, y]) => <g key={x}><path d={`M${x - 80} 150l14-${130 - y}q66-16 132 0l14 ${130 - y}Z`} fill="#a9744a" /><path d={`M${x - 68} ${y + 18}q68-18 136 0l-4 10q-64-14-128 0Z`} fill="#7f9a4a" />
      {[-34, 10, 42].map((d) => <path key={d} d={`m${x + d} ${y + 12} 13-26 13 26Z`} fill="#ecd3a0" stroke="#7c4e24" />)}</g>)}
    {capital && <path d="M368 40q96 26 122-6M632 32q104 34 136 10" fill="none" stroke="#5f3c1e" strokeWidth="3" />}
    <path d="M0 150v-26q200-22 420-6t420-8 310 6v34Z" fill="#6d8f3e" /><path d="M0 150v-12q320-14 620 0t530-4v16Z" fill="#4f7030" />
    {[120, 210, 980, 1060].map((x) => <g key={x}><path d={`m${x - 24} 134 24-46 24 46Z`} fill="#e3c48c" stroke="#6d421e" strokeWidth="2" /><path d={`m${x - 12} 118 6-5 6 5 6-5 6 5`} fill="none" stroke="#b5532c" strokeWidth="2" /></g>)}
    <path d="M905 134V70M892 82h26M890 96h30" stroke="#6d421e" strokeWidth="7" />
  </svg>;
}

export function HordeCrest({ race }: { race: HordeRace }) {
  return <HordeTownDrawing race={race} capital />;
}

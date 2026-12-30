import type { ReactNode } from "react";
import { racePicture } from "./raceArt";

/**
 * The picture of an outpost level or of one of its works. A painting dropped into
 * src/game/art/shared/outpost/ (docs/grafiki/24-posterunki.md) replaces the drawn placeholder.
 */
export function OutpostArt({ id, level, wide }: { id: string; level?: number; wide?: boolean }) {
  const url = racePicture("shared", "outpost", id, level);
  const className = wide ? "outpost-art wide" : "outpost-art";
  if (url) return <div className={className} aria-hidden="true" style={{ backgroundImage: `url(${url})` }} />;
  return <div className={className} aria-hidden="true">
    <svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMax slice">
      <rect width="160" height="100" fill={SKY[id] ?? "#2c4258"} />
      <path d="M0 74 34 50l22 16 30-30 36 32 16-10 22 18v24H0Z" fill="#000" opacity=".22" />
      <path d="M0 100V84q40-14 80-8t80 2v22Z" fill="#41562f" />
      {id === "level" ? <Keep level={level ?? 1} /> : DRAWINGS[id]}
    </svg>
  </div>;
}

const STONE = "#a9a294", SHADE = "#777064", WOOD = "#8a6238", ROOF = "#8c3b2c", DARK = "#241c18", GOLD = "#e5bd5c";

const SKY: Record<string, string> = {
  archer_tower: "#4d3b2a", ballista_bastion: "#4a3030", arcane_spire: "#33285a", ramparts: "#3c3a40",
  muster_ground: "#2e4a5a", toll_house: "#4a4a2c", quartermaster: "#35472f",
};

const merlons = (x: number, y: number, width: number) =>
  <path d={Array.from({ length: Math.floor((width + 4) / 8) }, (_, i) => `M${x + i * 8} ${y}h4v-5h-4Z`).join("")} fill={STONE} />;

const banner = (x: number, y: number) => <>
  <path d={`M${x} ${y}v-18`} stroke={DARK} strokeWidth="1.5" />
  <path d={`M${x} ${y - 18}h13l-4 4 4 4h-13Z`} fill="#3f6fb5" />
</>;

/** The keep grows with its level: a watch post, then walls, side towers and a great central tower. */
function Keep({ level }: { level: number }) {
  const height = 20 + level * 7;
  return <>
    {level >= 3 && <><rect x={38} y={86 - height * .7} width={16} height={height * .7} fill={SHADE} />{merlons(38, 86 - height * .7, 16)}
      <rect x={106} y={86 - height * .7} width={16} height={height * .7} fill={SHADE} />{merlons(106, 86 - height * .7, 16)}</>}
    <rect x={68} y={86 - height} width={24} height={height} fill={STONE} />
    {level >= 5 ? <path d={`M64 ${86 - height}l16 -18 16 18Z`} fill={ROOF} /> : merlons(68, 86 - height, 24)}
    {banner(80, level >= 5 ? 68 - height : 81 - height)}
    {level >= 2 && <><rect x={level >= 4 ? 26 : 46} y={72} width={level >= 4 ? 108 : 68} height={16} fill={SHADE} />{merlons(level >= 4 ? 26 : 46, 72, level >= 4 ? 108 : 68)}</>}
    {level >= 6 && <><rect x={22} y={52} width={12} height={36} fill={STONE} /><path d="M20 52l8-12 8 12Z" fill={ROOF} />
      <rect x={126} y={52} width={12} height={36} fill={STONE} /><path d="M124 52l8-12 8 12Z" fill={ROOF} /></>}
    <path d="M74 88v-9q6-8 12 0v9Z" fill={DARK} />
  </>;
}

const DRAWINGS: Record<string, ReactNode> = {
  archer_tower: <>
    <path d="M62 90 70 40h20l8 50Z" fill={WOOD} /><path d="M66 74h28M69 58h22M66 88l26-30M94 88 68 58" stroke={DARK} strokeWidth="2" />
    <rect x="62" y="28" width="36" height="14" fill="#a07a4a" /><path d="M58 28 80 12l22 16Z" fill={ROOF} />
    <path d="M106 22q10 12 0 26M106 22v26M96 35h22" stroke="#f0e0bb" strokeWidth="1.8" fill="none" />
  </>,
  ballista_bastion: <>
    <path d="M38 90 48 54h64l10 36Z" fill={STONE} />{merlons(50, 54, 60)}
    <path d="M58 46h46" stroke={WOOD} strokeWidth="6" /><path d="M94 26q18 20 0 40" stroke={DARK} strokeWidth="4" fill="none" />
    <path d="M94 26 72 46l22 20" stroke="#e8dcc0" strokeWidth="1.2" fill="none" /><path d="M66 46h58l-8-5m8 5-8 5" stroke={GOLD} strokeWidth="2.5" fill="none" />
    <path d="M70 90V74q10-10 20 0v16Z" fill={DARK} />
  </>,
  arcane_spire: <>
    <path d="M66 90 72 34h16l6 56Z" fill="#8d86a8" /><path d="M68 34 80 8l12 26Z" fill="#4c3a8c" />
    <circle cx="80" cy="50" r="7" fill="#9fe2ff" /><circle cx="80" cy="50" r="13" fill="#9fe2ff" opacity=".3" />
    <path d="M52 30l-8-8M108 28l9-9M50 56H36M110 54h14" stroke="#c9b4ff" strokeWidth="2.5" strokeLinecap="round" />
  </>,
  ramparts: <>
    <rect x="14" y="52" width="132" height="30" fill={STONE} />{merlons(16, 52, 128)}
    <rect x="62" y="36" width="36" height="46" fill={SHADE} />{merlons(64, 36, 32)}
    <path d="M70 82V64q10-12 20 0v18Z" fill={DARK} /><path d="M0 84q80 10 160 0v10q-80 10-160 0Z" fill="#3b6c86" />
    <path d="M72 82h16l6 12H66Z" fill={WOOD} />
  </>,
  muster_ground: <>
    <path d="M20 86 48 46l28 40Z" fill="#d8c8a0" /><path d="M40 86 48 66l8 20Z" fill={DARK} />{banner(48, 46)}
    <path d="M94 86V52M106 86V52M118 86V52" stroke={WOOD} strokeWidth="3" /><path d="M94 46l3 8h-6ZM106 46l3 8h-6ZM118 46l3 8h-6Z" fill="#d9dde0" />
    <path d="M88 68h36" stroke={WOOD} strokeWidth="3" /><circle cx="138" cy="72" r="11" fill="#3f6fb5" stroke={GOLD} strokeWidth="2.5" />
  </>,
  toll_house: <>
    <rect x="34" y="52" width="44" height="36" fill="#c8b48c" /><path d="M28 52 56 30l28 22Z" fill={ROOF} /><path d="M50 88V70h14v18Z" fill={DARK} />
    <path d="M96 88V56" stroke={DARK} strokeWidth="4" /><path d="M96 60l48-14" stroke="#e8e0cc" strokeWidth="5" /><path d="M96 60l48-14" stroke={ROOF} strokeWidth="5" strokeDasharray="8 8" />
    <circle cx="116" cy="80" r="8" fill={GOLD} /><circle cx="128" cy="84" r="8" fill={GOLD} stroke="#8a6a20" strokeWidth="1.5" />
  </>,
  quartermaster: <>
    <rect x="30" y="50" width="62" height="38" fill={WOOD} /><path d="M24 50 61 28l37 22Z" fill="#5c4030" /><path d="M50 88V64h22v24M50 64l22 24M72 64 50 88" stroke={DARK} strokeWidth="2" fill="none" />
    <rect x="100" y="68" width="20" height="20" fill="#b08850" stroke={DARK} strokeWidth="1.5" /><rect x="122" y="72" width="16" height="16" fill="#9a7440" stroke={DARK} strokeWidth="1.5" />
    <path d="M108 66q-8-14 6-14t6 14Z" fill="#d8c8a0" />
  </>,
};

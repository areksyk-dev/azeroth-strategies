import type { CompanyDef } from "../../core/data/types";
import { leaderAge } from "../../core/sim/leaders";
import type { Leader } from "../../core/sim/state";

const epicPortraits = [
  "bolvar_fordragon", "khadgar", "varian_wrynn", "mathias_shaw",
  "gryan_stoutmantle", "jaina_proudmoore", "althea_ebonlocke",
];

const regularPortraits = [
  "tamsin", "corren", "maera", "dorian", "isolde", "osric", "edda", "cassian",
  "senna", "mira", "tobias", "aveline",
];

const scoutPortraits: Record<string, number> = {
  "Aldric Voss": 12, "Brenna Hale": 13, "Corwin Ash": 14, "Dara Finch": 15,
  "Edric Thorn": 12, "Fenna Marsh": 15, "Garrick Lowe": 12, "Hilda Crane": 13,
  "Ivor Stone": 14, "Jessa Reed": 13, "Kellan Rook": 14, "Lysa Dunn": 15,
};

function PortraitTile({ atlas, index, columns, rows, className }: {
  atlas: string; index: number; columns: number; rows: number; className?: string;
}) {
  return <span aria-hidden="true" className={`leadership-portrait${className ? ` ${className}` : ""}`} style={{
    backgroundImage: `url(${import.meta.env.BASE_URL}art/${atlas}.png)`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${(index % columns) * 100 / (columns - 1)}% ${Math.floor(index / columns) * 100 / (rows - 1)}%`,
  }} />;
}

export function HeroPortrait({ leader, candidate = leader.candidate, year, className }: {
  leader: Pick<Leader, "name" | "birthYear" | "candidate">; candidate?: string; year: number; className?: string;
}) {
  const age = leaderAge(leader, year);
  const epic = epicPortraits.indexOf(candidate ?? "");
  if (epic >= 0) {
    const elder = age >= (candidate === "khadgar" ? 76 : 60);
    return <PortraitTile atlas={elder ? "epic-leader-portraits-elder" : "epic-leader-portraits"}
      index={epic} columns={4} rows={2} className={className} />;
  }
  const regular = regularPortraits.indexOf(candidate ?? "");
  const scout = scoutPortraits[leader.name] ?? 12;
  return <PortraitTile atlas={age >= 50 ? "leader-portraits-elder" : "leader-portraits"}
    index={regular >= 0 ? regular : scout} columns={4} rows={4} className={className} />;
}

const armyPortraits = { infantry: 0, ranged: 1, cavalry: 2, siege: 3, support: 0 } as const;

export function ArmyPortrait({ companies, className }: { companies: (CompanyDef | undefined)[]; className?: string }) {
  const soldiers = [0, 0, 0, 0];
  for (const company of companies) {
    if (company) soldiers[armyPortraits[company.role]] += company.soldiers;
  }
  return <PortraitTile atlas="army-portraits" index={soldiers.indexOf(Math.max(...soldiers))}
    columns={2} rows={2} className={className} />;
}

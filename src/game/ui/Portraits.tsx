import type { CompanyDef } from "../../core/data/types";
import { leaderAge } from "../../core/sim/leaders";
import type { Leader } from "../../core/sim/state";
import { raceOfId, racePicture, RaceCompanyArt, RaceHeroArt } from "./raceArt";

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

function PortraitTile({ atlas, index, columns, rows, className, rank, format = "png" }: {
  atlas: string; index: number; columns: number; rows: number; className?: string; rank?: number; format?: "png" | "webp" | "svg";
}) {
  return <span aria-hidden="true" className={`leadership-portrait${className ? ` ${className}` : ""}`} style={{
    backgroundImage: `url(${import.meta.env.BASE_URL}art/${atlas}.${format})`,
    backgroundSize: `${columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${(index % columns) * 100 / Math.max(1, columns - 1)}% ${Math.floor(index / columns) * 100 / Math.max(1, rows - 1)}%`,
  }}>{rank !== undefined && <span className="company-portrait-rank">{["I", "II", "III", "IV", "V"][rank - 1]}</span>}</span>;
}

export function HeroPortrait({ leader, candidate = leader.candidate, year, className }: {
  leader: Pick<Leader, "name" | "birthYear" | "candidate">; candidate?: string; year: number; className?: string;
}) {
  // Scouts of the other peoples carry no candidate key, only a name from their own list.
  if (raceOfId(candidate) || (!candidate && !(leader.name in scoutPortraits)))
    return <RaceHeroArt id={candidate} name={leader.name} className={className} />;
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

const companyAtlases = {
  "companies-infantry": ["footmen", "militia", "longbow_company"],
  "companies-specialists": [null, "field_mages", "chaplain_company"],
  "companies-siege": ["bolt_thrower_crew", "trebuchet_company", "royal_guard"],
};
const companyPortraits = new Map(Object.entries(companyAtlases).flatMap(([atlas, ids]) =>
  ids.map((id, row) => [id, { atlas, row }] as const),
));

const specializationPortraits = [
  "ash_pikemen", null, "sunward_oathkeepers", "oak_crossbowmen",
  "cinder_hexers", "rime_invokers", "grove_wardens", "amber_physicians",
  null, "heath_bowriders", "bronze_fieldguns", "ember_mortars",
];

const stormwindPortraits = ["royal_guard", "velvet_duelists", "mounted_patrol", "iron_lancers"];

/** Mercenary companies of the enclaves (content/enclaves.json). */
const hiredPortraits = ["tidecoin_blades", "harbor_arbalests", "powderkeg_crew"];

type PortrayedCompany = CompanyDef & { level?: number };

export function CompanyPortrait({ company, className }: { company: PortrayedCompany; className?: string }) {
  const race = raceOfId(company.id);
  if (race && (race !== "human" || racePicture(race, "companies", company.id, company.level))) return <RaceCompanyArt company={company} className={className} />;
  const level = company.level ?? 1;
  const stormwind = stormwindPortraits.indexOf(company.id);
  if (stormwind >= 0 && (company.id !== "royal_guard" || level < 3))
    return <PortraitTile atlas="companies-stormwind" index={stormwind} columns={2} rows={2}
      className={className} rank={level} format="webp" />;
  if (company.id === "field_priests") return <PortraitTile atlas="companies-priest" index={0} columns={1} rows={1}
    className={className} rank={level} />;
  const specialization = specializationPortraits.indexOf(company.id);
  if (specialization >= 0) return <PortraitTile atlas="companies-specializations" index={specialization} columns={4} rows={3}
    className={className} rank={level} />;
  if (hiredPortraits.includes(company.id))
    return <PortraitTile atlas="companies-hired" index={hiredPortraits.indexOf(company.id)} columns={3} rows={1} className={className} rank={level} format="svg" />;
  const image = companyPortraits.get(company.id);
  if (!image) return <PortraitTile atlas="army-portraits" index={armyPortraits[company.role]} columns={2} rows={2} className={className} />;
  return <PortraitTile atlas={image.atlas} index={image.row * 5 + level - 1} columns={5} rows={3} className={className} />;
}

export function ArmyPortrait({ companies, className }: { companies: (PortrayedCompany | undefined)[]; className?: string }) {
  const byType = new Map<string, { soldiers: number; portrait: PortrayedCompany }>();
  for (const company of companies) {
    if (!company) continue;
    const type = byType.get(company.id);
    if (!type) byType.set(company.id, { soldiers: company.soldiers, portrait: company });
    else {
      type.soldiers += company.soldiers;
      if ((company.level ?? 1) > (type.portrait.level ?? 1)) type.portrait = company;
    }
  }
  const leading = [...byType.values()].sort((a, b) => b.soldiers - a.soldiers)[0];
  return leading ? <CompanyPortrait company={leading.portrait} className={className} /> :
    <PortraitTile atlas="army-portraits" index={0} columns={2} rows={2} className={className} />;
}

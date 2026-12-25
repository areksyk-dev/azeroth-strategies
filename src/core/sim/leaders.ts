import type { ResourceBag } from "../data/types";
import type { GameDate, Leader } from "./state";

export const councilSeats = ["marshal", "steward", "scholar"] as const;
export type CouncilSeat = typeof councilSeats[number];
export type LeaderCareer = "scout" | CouncilSeat;
type LeaderBenefit = "travel" | "discoveries" | "training" | "manpower" | "gold" | "construction" | "magic" | "engineering" | "society"
  | "smithing" | "growth" | "deeps" | "glory" | "rites";

export const leaderTraits = {
  pathfinder: { label: "Tropiciel", benefit: "travel", amount: .12 },
  relic_hunter: { label: "Poszukiwacz", benefit: "discoveries", amount: .15 },
  drillmaster: { label: "Mistrz musztry", benefit: "training", amount: .12 },
  recruiter: { label: "Organizator poboru", benefit: "manpower", amount: .10 },
  quartermaster: { label: "Budowniczy rady", benefit: "construction", amount: .12 },
  treasurer: { label: "Skarbnik", benefit: "gold", amount: .10 },
  arcanist: { label: "Badacz arkanów", benefit: "magic", amount: .15 },
  machinist: { label: "Mistrz mechaniki", benefit: "engineering", amount: .15 },
  chronicler: { label: "Kronikarz", benefit: "society", amount: .15 },
  // Dwarven callings.
  delver: { label: "Mistrz sztolni", benefit: "deeps", amount: .15 },
  forgemaster: { label: "Mistrz kuźni", benefit: "smithing", amount: .12 },
  brewmaster: { label: "Mistrz browaru", benefit: "growth", amount: .15 },
  // Orcish callings.
  warbringer: { label: "Wódz pochodu", benefit: "glory", amount: .15 },
  skald: { label: "Skald", benefit: "society", amount: .15 },
  // Tauren callings.
  earthspeaker: { label: "Mówca ziemi", benefit: "rites", amount: .12 },
  herdsman: { label: "Ojciec stad", benefit: "growth", amount: .15 },
} as const satisfies Record<string, { label: string; benefit: LeaderBenefit; amount: number }>;

export type LeaderTrait = keyof typeof leaderTraits;

export interface LeaderCandidate {
  key: string;
  name: string;
  career: LeaderCareer;
  trait: LeaderTrait;
  startingAge: number;
  xp: number;
  cost: ResourceBag;
  rarity?: "epic";
}

const candidates: LeaderCandidate[] = [
  { key: "tamsin", name: "Tamsin Greenbough", career: "scout", trait: "pathfinder", startingAge: 25, xp: 0, cost: { gold: 25 } },
  { key: "corren", name: "Corren Flintmark", career: "scout", trait: "relic_hunter", startingAge: 33, xp: 12, cost: { gold: 43, influence: 4 } },
  { key: "maera", name: "Maera Ashbrook", career: "scout", trait: "pathfinder", startingAge: 38, xp: 30, cost: { gold: 65, influence: 8 } },
  { key: "dorian", name: "Dorian Harth", career: "marshal", trait: "drillmaster", startingAge: 30, xp: 0, cost: { gold: 30 } },
  { key: "isolde", name: "Isolde Penn", career: "marshal", trait: "recruiter", startingAge: 35, xp: 12, cost: { gold: 50, influence: 5 } },
  { key: "osric", name: "Osric Fenward", career: "marshal", trait: "drillmaster", startingAge: 44, xp: 30, cost: { gold: 72, influence: 9 } },
  { key: "edda", name: "Edda Fairbairn", career: "steward", trait: "treasurer", startingAge: 31, xp: 0, cost: { gold: 28 } },
  { key: "cassian", name: "Cassian Millward", career: "steward", trait: "quartermaster", startingAge: 36, xp: 12, cost: { gold: 46, influence: 5 } },
  { key: "senna", name: "Senna Hartwell", career: "steward", trait: "treasurer", startingAge: 44, xp: 30, cost: { gold: 68, influence: 8 } },
  { key: "mira", name: "Mira Lantern", career: "scholar", trait: "chronicler", startingAge: 26, xp: 0, cost: { gold: 26 } },
  { key: "tobias", name: "Tobias Wain", career: "scholar", trait: "machinist", startingAge: 34, xp: 12, cost: { gold: 49, influence: 5 } },
  { key: "aveline", name: "Aveline Starwell", career: "scholar", trait: "arcanist", startingAge: 43, xp: 30, cost: { gold: 74, influence: 10 } },
];

const epicCandidates: LeaderCandidate[] = [
  { key: "bolvar_fordragon", name: "Bolvar Fordragon", career: "marshal", trait: "drillmaster", startingAge: 52, xp: 54, cost: { gold: 220, influence: 45 }, rarity: "epic" },
  { key: "khadgar", name: "Khadgar", career: "scholar", trait: "arcanist", startingAge: 66, xp: 54, cost: { gold: 250, influence: 55 }, rarity: "epic" },
  { key: "varian_wrynn", name: "Varian Wrynn", career: "steward", trait: "quartermaster", startingAge: 42, xp: 54, cost: { gold: 240, influence: 50 }, rarity: "epic" },
  { key: "mathias_shaw", name: "Mathias Shaw", career: "scout", trait: "relic_hunter", startingAge: 43, xp: 54, cost: { gold: 230, influence: 50 }, rarity: "epic" },
  { key: "gryan_stoutmantle", name: "Gryan Stoutmantle", career: "marshal", trait: "recruiter", startingAge: 47, xp: 54, cost: { gold: 210, influence: 40 }, rarity: "epic" },
  { key: "jaina_proudmoore", name: "Jaina Proudmoore", career: "scholar", trait: "arcanist", startingAge: 38, xp: 54, cost: { gold: 250, influence: 55 }, rarity: "epic" },
  { key: "althea_ebonlocke", name: "Althea Ebonlocke", career: "scout", trait: "pathfinder", startingAge: 47, xp: 54, cost: { gold: 210, influence: 45 }, rarity: "epic" },
];

/** Who offers their service. Races other than humans bring their own (content/races.json). */
export interface LeaderRoster { candidates: LeaderCandidate[]; epic: LeaderCandidate[] }
const humanRoster: LeaderRoster = { candidates, epic: epicCandidates };

const ranks = [0, 12, 30, 54, 84];

export function initialLeaderBirthYear(year: number, candidate?: string) {
  const profile = candidates.find(({ key }) => key === candidate) ?? epicCandidates.find(({ key }) => key === candidate);
  return year - (profile?.startingAge ?? 31);
}

export function leaderAge(leader: Pick<Leader, "birthYear">, year: number) {
  return year - leader.birthYear;
}

export function leaderCareer(leader: Leader): LeaderCareer {
  return leader.career ?? "scout";
}

export function leaderRank(leader: Pick<Leader, "xp">) {
  const xp = leader.xp ?? 0;
  const level = ranks.findIndex((threshold) => threshold > xp);
  return { level: level < 0 ? ranks.length : level, xp, next: ranks[level] };
}

export function leaderEffect(leader: Pick<Leader, "trait" | "xp" | "rarity">) {
  const trait = leader.trait ? leaderTraits[leader.trait] : undefined;
  const level = leaderRank(leader).level;
  if (!trait) return level === 1 ? undefined : { label: "Doświadczony zwiadowca", benefit: "travel" as const, amount: .05 * (level - 1) };
  const rarityMultiplier = leader.rarity === "epic" ? 1.5 : 1;
  return { ...trait, amount: trait.amount * (1 + .25 * (level - 1)) * rarityMultiplier };
}

export function candidatesFor(date: GameDate, leaders: Leader[], startingYear: number, roster = humanRoster) {
  const hired = new Set(leaders.map((leader) => leader.candidate));
  const quarter = ((date.year - 1) * 4 + Math.floor((date.month - 1) / 3)) % 3;
  const offers = (["scout", ...councilSeats] as const).flatMap((career) => {
    const people = roster.candidates.filter((candidate) => candidate.career === career);
    return [...people.slice(quarter), ...people.slice(0, quarter)].filter(({ key }) => !hired.has(key)).slice(0, 2);
  });
  if (date.month >= 4 && date.month <= 6 && roster.epic.length) {
    const epic = roster.epic[(date.year - 1) % roster.epic.length];
    if (!hired.has(epic.key)) offers.push(epic);
  }
  return offers.map(({ startingAge, ...candidate }) => ({ ...candidate, birthYear: startingYear - startingAge }));
}

export function leaderBonus(leader: Leader | undefined, benefit: LeaderBenefit) {
  const effect = leader && leaderEffect(leader);
  return effect?.benefit === benefit ? effect.amount : 0;
}

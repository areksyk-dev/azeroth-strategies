import type { ResourceBag } from "../data/types";
import type { GameDate, Leader } from "./state";

export const councilSeats = ["marshal", "steward", "scholar"] as const;
export type CouncilSeat = typeof councilSeats[number];
export type LeaderCareer = "scout" | CouncilSeat;
type LeaderBenefit = "travel" | "discoveries" | "training" | "manpower" | "gold" | "construction" | "magic" | "engineering" | "society";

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
} as const satisfies Record<string, { label: string; benefit: LeaderBenefit; amount: number }>;

export type LeaderTrait = keyof typeof leaderTraits;

interface Candidate {
  key: string;
  name: string;
  career: LeaderCareer;
  trait: LeaderTrait;
  xp: number;
  cost: ResourceBag;
}

const candidates: Candidate[] = [
  { key: "tamsin", name: "Tamsin Greenbough", career: "scout", trait: "pathfinder", xp: 0, cost: { gold: 25 } },
  { key: "corren", name: "Corren Flintmark", career: "scout", trait: "relic_hunter", xp: 12, cost: { gold: 43, influence: 4 } },
  { key: "maera", name: "Maera Ashbrook", career: "scout", trait: "pathfinder", xp: 30, cost: { gold: 65, influence: 8 } },
  { key: "dorian", name: "Dorian Harth", career: "marshal", trait: "drillmaster", xp: 0, cost: { gold: 30 } },
  { key: "isolde", name: "Isolde Penn", career: "marshal", trait: "recruiter", xp: 12, cost: { gold: 50, influence: 5 } },
  { key: "osric", name: "Osric Fenward", career: "marshal", trait: "drillmaster", xp: 30, cost: { gold: 72, influence: 9 } },
  { key: "edda", name: "Edda Fairbairn", career: "steward", trait: "treasurer", xp: 0, cost: { gold: 28 } },
  { key: "cassian", name: "Cassian Millward", career: "steward", trait: "quartermaster", xp: 12, cost: { gold: 46, influence: 5 } },
  { key: "senna", name: "Senna Hartwell", career: "steward", trait: "treasurer", xp: 30, cost: { gold: 68, influence: 8 } },
  { key: "mira", name: "Mira Lantern", career: "scholar", trait: "chronicler", xp: 0, cost: { gold: 26 } },
  { key: "tobias", name: "Tobias Wain", career: "scholar", trait: "machinist", xp: 12, cost: { gold: 49, influence: 5 } },
  { key: "aveline", name: "Aveline Starwell", career: "scholar", trait: "arcanist", xp: 30, cost: { gold: 74, influence: 10 } },
];

const ranks = [0, 12, 30, 54, 84];

export function leaderCareer(leader: Leader): LeaderCareer {
  return leader.career ?? "scout";
}

export function leaderRank(leader: Pick<Leader, "xp">) {
  const xp = leader.xp ?? 0;
  const level = ranks.findIndex((threshold) => threshold > xp);
  return { level: level < 0 ? ranks.length : level, xp, next: ranks[level] };
}

export function leaderEffect(leader: Pick<Leader, "trait" | "xp">) {
  const trait = leader.trait ? leaderTraits[leader.trait] : undefined;
  const level = leaderRank(leader).level;
  if (!trait) return level === 1 ? undefined : { label: "Doświadczony zwiadowca", benefit: "travel" as const, amount: .05 * (level - 1) };
  return { ...trait, amount: trait.amount * (1 + .25 * (level - 1)) };
}

export function candidatesFor(date: GameDate, leaders: Leader[]) {
  const hired = new Set(leaders.map((leader) => leader.candidate));
  const quarter = ((date.year - 1) * 4 + Math.floor((date.month - 1) / 3)) % 3;
  return (["scout", ...councilSeats] as const).flatMap((career) => {
    const roster = candidates.filter((candidate) => candidate.career === career);
    return [...roster.slice(quarter), ...roster.slice(0, quarter)].filter(({ key }) => !hired.has(key)).slice(0, 2);
  });
}

export function leaderBonus(leader: Leader | undefined, benefit: LeaderBenefit) {
  const effect = leader && leaderEffect(leader);
  return effect?.benefit === benefit ? effect.amount : 0;
}

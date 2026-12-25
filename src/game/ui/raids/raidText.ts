import type { RaidBonuses, RaidBossDef } from "../../../core/data/raids";
import { RESEARCH_FIELDS, type ResearchField } from "../../../core/data/research";
import type { ContentDef, ResourceBag } from "../../../core/data/types";
import type { Engine } from "../../../core/sim/engine";
import type { RaidRun } from "../../../core/sim/raids";
import type { Unit } from "../../../core/sim/state";

const LABELS: Record<string, string> = {
  war: "siła wojsk w bitwie", march: "tempo marszu armii", refill: "tempo uzupełniania strat", raid: "siła wojsk w rajdach", xp: "doświadczenie armii z rajdów",
  training: "tempo werbunku", growth: "wzrost ludności", construction: "tempo budowy", housing: "pojemność mieszkań", claim: "wydajność zakładania posterunków",
  armyCapacity: "pkt limitu dowodzenia armii", militaryCapacity: "pkt limitu wojskowego",
};

const num = (x: number) => x.toLocaleString("pl-PL", { maximumFractionDigits: 1 });

/** What a trophy or an artifact gives, line by line. `mul` is the Heroic share. */
export function giftLines(content: ContentDef, gift: { bonuses?: RaidBonuses; income?: ResourceBag }, mul = 1): string[] {
  const pct = (x: number) => `${Math.round(x * mul * 100)}%`;
  return [
    ...Object.entries(gift.bonuses ?? {}).map(([key, v]) => {
      const [kind, id] = key.split(":");
      if (key === "upkeep") return `−${pct(v)} kosztu utrzymania armii`;
      if (key === "armyCapacity" || key === "militaryCapacity") return `+${num(v * mul)} ${LABELS[key]}`;
      if (kind === "yield") return `+${pct(v)} produkcja: ${content.resources.find((r) => r.id === id)?.name ?? id}`;
      if (kind === "output") return `+${pct(v)} wydajność: ${content.buildings.find((b) => b.id === id)?.name ?? id}`;
      if (kind === "research") return `+${pct(v)} tempo badań: ${RESEARCH_FIELDS[id as ResearchField]?.name ?? id}`;
      return `+${pct(v)} ${LABELS[key] ?? key}`;
    }),
    ...Object.entries(gift.income ?? {}).map(([k, v]) => `+${num((v ?? 0) * mul)} ${content.resources.find((r) => r.id === k)?.name ?? k} co miesiąc`),
  ];
}

export const KIND_ICONS: Record<RaidBossDef["kind"], string> = {
  beast: "paw", humanoid: "helm", undead: "skull", construct: "gear", aquatic: "anchor", elemental: "flame", spider: "spider", dragonkin: "dragon", demon: "horns",
};

export const days = (n: number) => (n === 1 ? "1 dzień" : `${n} dni`);
/** 1 kompania, 3 kompanie, 5 kompanii. */
export const companies = (n: number) => `${n} ${n === 1 ? "kompania" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "kompanie" : "kompanii"}`;

/** Days until the army reaches the boss, counting the stops to come. */
export const daysLeft = (run: RaidRun) => Math.max(0, run.days) + (run.phase === "way" ? run.events * run.gap : 0);

/** What the army is doing, in one line. */
export function runStatus(engine: Engine, run: RaidRun): string {
  const raid = engine.raids.byId.get(run.raid)!, boss = raid.bosses[run.boss];
  if (run.phase === "out") return run.boss >= raid.bosses.length ? "Rajd zdobyty" : `Czeka na powrót: ${boss?.name}`;
  if (run.phase === "leave") return `Droga do wyjścia: ${days(daysLeft(run))}`;
  if (run.report) return run.report.won ? `Pada ${raid.bosses[run.report.boss].name}` : `${raid.bosses[run.report.boss].name} odparł atak`;
  if (run.story) return "Wydarzenie czeka na decyzję";
  if (run.phase === "camp") return `Obóz: jeszcze ${days(daysLeft(run))}`;
  if (run.phase === "door") return `Pod drzwiami: ${boss.name}`;
  return `W drodze: ${boss.name}, około ${days(daysLeft(run))}`;
}

/** Is an order or a reading of the player what the army waits for? */
export const awaitsPlayer = (run: RaidRun) => run.phase !== "out" && (run.phase === "door" || !!run.story || !!run.report || !!run.answer);

/** Soldiers now and at full strength. */
export function manpower(engine: Engine, units: Unit[]): { now: number; full: number } {
  let now = 0, full = 0;
  for (const u of units) (u.companies ?? []).forEach((id, slot) => {
    now += engine.war.men(u, slot);
    full += engine.war.company(id, u.companyLevels?.[slot] ?? 1, u.companyKits?.[slot])?.soldiers ?? 0;
  });
  return { now, full: Math.max(1, full) };
}

/** What the player may know of the power of the boss ahead: the first one is told, the others only once fought. */
export function knownPower(engine: Engine, run: RaidRun): number | undefined {
  return run.boss < run.powers.length && (run.boss === 0 || run.tried) ? engine.raids.bossPower(run) : undefined;
}

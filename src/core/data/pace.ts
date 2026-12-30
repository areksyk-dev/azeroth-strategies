import type { ContentDef } from "./types";

/**
 * How long things take, as multipliers on the numbers written in the content files.
 * The files were written for a quick prototype; `rules.pace` stretches them to
 * Stellaris-like times in one place, generated race content included.
 */
export interface PaceDef {
  /** Buildings, districts and works under the mountains. */
  building: number;
  /** Claiming a town. */
  outpost: number;
  /** A station at a resource site. */
  station: number;
  /** Raising an outpost to the next level. */
  upgrade: number;
  /** Raising a company. */
  company: number;
  /** A new scout or builder party. */
  party: number;
  /** Ships and shipyards. */
  ship: number;
  /** Research points a technology costs. */
  research: number;
  /** Stored research points a study can take in a month, in months of income. */
  storedBoost: number;
}

/** Stretches freshly loaded content by `rules.pace`. Returns new objects, the input is left alone. */
export function applyPace(content: ContentDef): ContentDef {
  const pace = content.rules.pace;
  if (!pace) return content;
  const days = <T extends { days: number }>(item: T, factor: number): T => ({ ...item, days: Math.round(item.days * factor) });
  const study = <T extends { technologies: { cost: number }[] }>(research: T): T =>
    ({ ...research, technologies: research.technologies.map((tech) => ({ ...tech, cost: Math.round(tech.cost * pace.research) })) });
  const { rules } = content;
  return {
    ...content,
    rules: {
      ...rules,
      outpost: days(rules.outpost, pace.outpost),
      station: days(rules.station, pace.station),
      scout: days(rules.scout, pace.party),
      builder: days(rules.builder, pace.party),
      settlers: days(rules.settlers, pace.party),
      outpostLevels: rules.outpostLevels.map((level) => ({ ...level, upgradeDays: Math.round(level.upgradeDays * pace.upgrade) })),
    },
    buildings: content.buildings.map((b) => days(b, pace.building)),
    companies: content.companies?.map((company) => days(company, pace.company)),
    research: content.research && study(content.research),
    races: content.races?.map((race) => ({
      ...race,
      research: race.research && study(race.research),
      deeps: race.deeps && { ...race.deeps, tiers: race.deeps.tiers.map((tier) => days(tier, pace.building)) },
    })),
    naval: content.naval && {
      ...content.naval,
      ships: content.naval.ships?.map((ship) => days(ship, pace.ship)),
      yards: content.naval.yards?.map((yard) => days(yard, pace.ship)),
    },
  };
}

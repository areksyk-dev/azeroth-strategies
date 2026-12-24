import type { Id, ResourceBag, Vec2 } from "./types";

/** The sea: ports and what they give (public/data/content/naval.json). */
export interface HarborDef {
  /** 1 = a fishing or smugglers' port, 2 = a great trade port. */
  size: 1 | 2;
  /** Where ships moor, measured from the settlement: on the shore, or in a bay next to the town. */
  dock: Vec2;
}

export interface NavalDef {
  /** Sea ports by settlement id. River and lake landings are not here. */
  harbors: Record<Id, HarborDef>;
  /** Monthly income of a port's owner by port size, with no building or workers needed. */
  portIncome: Record<"1" | "2", ResourceBag>;
}

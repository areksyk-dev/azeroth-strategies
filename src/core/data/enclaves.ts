import type { ShipRole } from "../battle/shipClasses";
import type { OneSidedAction, TreatyKind } from "./diplomacy";
import type { CompanyDef, Id, ResourceBag } from "./types";

/** A mercenary band: a ready army for hire, always the same companies. */
export interface BandDef {
  id: Id;
  name: string;
  text: string;
  companies: { company: Id; level: number }[];
  /** Paid at once. */
  hire: ResourceBag;
  /** Gold a month, in place of the usual army upkeep. */
  wage: number;
  months: number;
  /** The enclave's opinion of us it takes. */
  minOpinion: number;
}

/** What an enclave sells to everyone and what it does for the realm holding its town. */
export interface EnclaveDef {
  /** Told to the new holder of the town. */
  welcome: string;
  /** With a worse opinion of the host it keeps its services to itself. */
  minOpinion: number;
  /** Ships built in the host's yards, by role (every type of it): multipliers of price and time. */
  ships?: Partial<Record<ShipRole, { cost: number; days: number }>>;
  /** Cut off the host's market fee. */
  marketFee?: number;
  /** What a neutral signs and what can be done to it. Everything else is off the table. */
  treaties: TreatyKind[];
  actions: OneSidedAction[];
  /** Its warehouses fill up to this, by `restock` of what is missing each month. */
  stock: ResourceBag;
  restock: number;
  /** Months before a band that left (or fell) can be hired again. */
  rest: number;
  /** Share of the hire price paid for the next term. */
  renew: number;
  bands: BandDef[];
}

export interface EnclavesDef {
  /** By diplomacy profile of the faction. */
  enclaves: Record<Id, EnclaveDef>;
  /** Mercenary companies: no realm recruits them in its barracks. */
  companies: CompanyDef[];
}

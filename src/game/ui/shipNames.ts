import type { NavalDef, ShipKind, Ships } from "../../core/data/naval";
import { shipClass, shipClasses, type ShipSpecial } from "../../core/battle/shipClasses";

/** Order of ship types on every list: carriers first, then fighting ships, as in shipClasses.ts. */
export const orderedKinds = (ships: Ships): ShipKind[] => shipClasses.map((c) => c.id).filter((id) => ships[id] > 0);

export const shipName = (naval: NavalDef | undefined, kind: ShipKind) => naval?.ships?.find((s) => s.id === kind)?.name ?? kind;

/** "Karawela ×2, Okręt wojenny". */
export const fleetText = (naval: NavalDef | undefined, ships: Ships) =>
  orderedKinds(ships).map((k) => shipName(naval, k) + (ships[k] > 1 ? ` ×${ships[k]}` : "")).join(", ") || "żaden statek";

const SPECIAL: Record<ShipSpecial, string> = {
  fire: "Miota ogień, który przenosi się po pokładzie wroga",
  mortar: "Moździerze biją daleko ponad innymi statkami",
  ram: "Taranuje: uderzenie dziobem, potem abordaż",
  rune: "Runiczne działo: promień, który przebija pancerz",
  hooks: "Haki na łańcuchach: przyciąga wroga i wdziera się na pokład z daleka",
  storm: "Totem burzy: piorun, który potrafi przeskoczyć na sąsiedni statek",
  bombs: "Zrzuca głazy i płonące garnki na pokład pod sobą",
};
export const shipTrait = (kind: ShipKind) => {
  const { special, flies } = shipClass(kind);
  const air = flies ? "Leci: z pokładu trudno w niego trafić, ale sam jest kruchy i łatwo płonie" : undefined;
  return [special && SPECIAL[special], air].filter(Boolean).join(". ") || undefined;
};

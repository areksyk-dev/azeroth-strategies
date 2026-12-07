import type { CombatProfile } from "../battle/profiles";
import type { CompanyDef, Id, ResourceBag } from "./types";

export const gearSlots = {
  weapon: "Broń główna",
  offhand: "Broń dodatkowa",
  armor: "Zbroja",
  ward: "Osłona",
  potion: "Mikstura",
  doctrine: "Doktryna",
  utility: "Wyposażenie polowe",
  talent: "Talent",
};
export type GearSlot = keyof typeof gearSlots;
export const gearSlotIds = Object.keys(gearSlots) as GearSlot[];
export const gearLevels = [1, 2, 3] as const;
export type GearLevel = typeof gearLevels[number];
export type Equipment = Partial<Record<GearSlot, { id: Id; level: GearLevel }>>;
export interface EquippedKit { name: string; gear: Equipment }
export interface CompanyTemplate extends EquippedKit { id: number; company: Id }
type Style = "pike" | "melee" | "rider" | "bow" | "magic" | "healer" | "siege";
type NumericStat = { [K in keyof CombatProfile]-?: NonNullable<CombatProfile[K]> extends number ? K : never }[keyof CombatProfile];
type GearStats = Partial<Record<NumericStat, number>>;
export interface GearDef {
  id: Id;
  slot: GearSlot;
  name: string;
  style?: Style[];
  company?: Id;
  unlock: Id;
  upgrades: [Id, Id];
  load: number;
  price: ResourceBag;
  effects: GearStats;
}

const gear = (id: Id, slot: GearSlot, name: string, unlock: Id, upgrades: [Id, Id], load: number,
  price: ResourceBag, effects: GearStats, style?: Style[]): GearDef => ({ id, slot, name, unlock, upgrades, load, price, effects, style });

const smithing: [Id, Id] = ["engineering.metallurgy.05", "engineering.metallurgy.10"];
const tactics: [Id, Id] = ["society.military.05", "society.military.10"];
const focus: [Id, Id] = ["magic.arcana.05", "magic.arcana.09"];
const wards: [Id, Id] = ["magic.wards.05", "magic.wards.09"];
const alchemy: [Id, Id] = ["magic.alchemy.05", "magic.alchemy.09"];
const artillery: [Id, Id] = ["engineering.siege.05", "engineering.siege.09"];
const cloth: [Id, Id] = ["engineering.textiles.05", "engineering.textiles.09"];
const supply: [Id, Id] = ["society.supply_offices.05", "society.supply_offices.09"];

export const gearCatalogue: GearDef[] = [
  gear("hooked_pikes", "weapon", "Piki hakowe", "society.military.02", tactics, 2, { gold: 8, wood: 3 }, { melee: .14, brace: .07, speed: -.02 }, ["pike"]),
  gear("ash_spears", "weapon", "Krótkie włócznie jesionowe", "engineering.metallurgy.01", smithing, 1, { gold: 8, wood: 4 }, { melee: .08, speed: .04, brace: -.05 }, ["pike"]),
  gear("guard_blades", "weapon", "Miecze straży", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 }, { melee: .14, defense: .05 }, ["melee"]),
  gear("war_hammers", "weapon", "Młoty bojowe", "engineering.metallurgy.03", smithing, 2, { gold: 12, alloys: 4 }, { melee: .22, charge: .10, speed: -.05 }, ["melee"]),
  gear("cavalry_lances", "weapon", "Lance turniejowe", "society.military.05", ["society.military.07", "society.military.10"], 2, { gold: 10, wood: 5, ore: 3 }, { charge: .21, melee: .09, speed: -.03 }, ["rider"]),
  gear("rider_sabres", "weapon", "Szable jeździeckie", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 }, { melee: .14, speed: .035, charge: -.06 }, ["rider"]),
  gear("long_staves", "weapon", "Kostury ogniskujące", "magic.arcana.01", focus, 1, { gold: 8, mana: 4 }, { range: 3, ranged: .14, defense: -.05 }, ["magic"]),
  gear("ember_orbs", "weapon", "Kule żarowe", "magic.battle.03", ["magic.battle.05", "magic.battle.09"], 2, { gold: 12, mana: 6 }, { ranged: .24, splash: .09, range: -2 }, ["magic"]),
  gear("piercing_shots", "weapon", "Amunicja przebijająca", "engineering.metallurgy.01", smithing, 2, { gold: 9, ore: 3 }, { ranged: .12, armorPierce: .12, range: -2 }, ["bow", "siege"]),
  gear("field_bows", "weapon", "Łuki refleksyjne", "society.military.04", tactics, 1, { gold: 7, wood: 5 }, { range: 4, ranged: .11, melee: -.04 }, ["bow"]),
  gear("scatter_charges", "weapon", "Ładunki rozpryskowe", "engineering.siege.01", artillery, 2, { gold: 12, alloys: 5 }, { splash: .11, ranged: .13, range: -3 }, ["siege"]),
  gear("healers_crooks", "weapon", "Pastorały uzdrowicieli", "magic.arcana.01", focus, 1, { gold: 8, mana: 4 }, { heal: .023, defense: -.05 }, ["healer"]),
  gear("mercy_icons", "weapon", "Relikwiarze otuchy", "magic.wards.01", wards, 2, { gold: 12, unity: 3 }, { rally: .06, morale: 4, heal: -.008 }, ["healer"]),

  gear("quilted_robe", "armor", "Przeszywanica", "engineering.textiles.01", cloth, 1, { gold: 6, goods: 3 }, { defense: .08, speed: .02 }),
  gear("sigil_robes", "armor", "Szaty z runicznym splotem", "magic.wards.01", wards, 1, { gold: 9, mana: 4 }, { defense: .1, magicGuard: .09, speed: -.02 }, ["magic", "healer"]),
  gear("riveted_mail", "armor", "Nitowana kolczuga", "engineering.metallurgy.01", smithing, 2, { gold: 8, ore: 4 }, { defense: .18, speed: -.04 }, ["pike", "melee", "rider", "bow", "siege"]),
  gear("field_plate", "armor", "Płyty polowe", "engineering.metallurgy.03", smithing, 3, { gold: 13, alloys: 5 }, { defense: .25, speed: -.07, magicGuard: -.04 }, ["pike", "melee", "rider", "siege"]),

  gear("ward_runes", "ward", "Runy odpychania", "magic.wards.01", wards, 1, { gold: 8, mana: 4 }, { magicGuard: .14, morale: 2 }),
  gear("folding_shields", "ward", "Pawęże polowe", "engineering.siege.01", artillery, 2, { gold: 8, wood: 5 }, { projectileGuard: .13, speed: -.035 }),
  gear("brace_buckles", "ward", "Wzmocnienia przeciw szarży", "society.military.02", tactics, 1, { gold: 7, ore: 3 }, { brace: .08, speed: -.015 }, ["pike", "melee", "rider", "siege"]),

  gear("red_draught", "potion", "Eliksir odnowy", "magic.alchemy.01", alchemy, 1, { gold: 5, goods: 4 }, { potionHeal: .045 }),
  gear("resolve_draught", "potion", "Napar żelaznej woli", "magic.alchemy.02", alchemy, 1, { gold: 6, goods: 3 }, { potionMorale: 6 }),
  gear("mixed_draught", "potion", "Żywica bojowa", "magic.alchemy.03", alchemy, 2, { gold: 8, goods: 5, mana: 2 }, { potionHeal: .032, potionMorale: 4 }),

  gear("hold_line", "doctrine", "Usztywniony szyk", "society.military.02", tactics, 1, { gold: 6, influence: 2 }, { brace: .06, morale: 5, speed: -.025 }),
  gear("fast_advance", "doctrine", "Natarcie z marszu", "society.military.03", tactics, 1, { gold: 6, food: 3 }, { charge: .12, speed: .045, morale: -2 }),
  gear("patient_aim", "doctrine", "Celowanie z osłony", "society.military.04", tactics, 1, { gold: 6, influence: 2 }, { range: 3, ranged: .06, speed: -.025 }, ["bow", "magic", "siege"]),

  gear("light_kit", "utility", "Lekkie rzemienie i juk", "society.supply_offices.01", supply, 1, { gold: 5, goods: 3 }, { speed: .055, defense: -.03 }),
  gear("veteran_banner", "utility", "Sztandar drużyny", "society.military.02", tactics, 1, { gold: 7, unity: 3 }, { morale: 5, rally: .018 }),
  gear("spare_fittings", "utility", "Zapasowe okucia", "engineering.siege.02", artillery, 1, { gold: 6, wood: 4 }, { defense: .09, speed: -.02 }),

  gear("parrying_dagger", "offhand", "Sztylet do parowania", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 },
    { closeShotRelief: .025, melee: .035, range: -.5 }, ["magic", "bow"]),
  gear("duel_wand", "weapon", "Różdżka pojedynkowa", "magic.arcana.03", focus, 1, { gold: 10, mana: 5 },
    { ranged: .19, range: -2, speed: .025 }, ["magic"]),
  gear("arm_buckler", "offhand", "Puklerz na przedramieniu", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 },
    { defense: .055, speed: -.018 }, ["pike", "melee", "rider"]),
  gear("mercy_censer", "offhand", "Kadzielnica polowa", "magic.wards.01", wards, 1, { gold: 8, unity: 3 },
    { heal: .009, speed: -.02 }, ["healer"]),
  { ...gear("resurrection", "talent", "Wskrzeszenie", "magic.wards.06", ["magic.wards.08", "magic.wards.10"], 2, { gold: 13, unity: 6, mana: 4 },
    { resurrectionChance: .01, heal: -.006 }, ["healer"]), company: "field_priests" },
  gear("prayer_of_healing", "talent", "Modlitwa uzdrowienia", "magic.wards.04", wards, 2, { gold: 9, mana: 5 },
    { heal: .019, rally: -.018 }, ["healer"]),
  gear("range_dial", "offhand", "Celownik załogi", "engineering.siege.02", artillery, 1, { gold: 8, alloys: 2 },
    { range: 2, ranged: .055, speed: -.015 }, ["siege"]),
  gear("iron_resolve", "talent", "Żelazna dyscyplina", "society.military.02", tactics, 1, { gold: 8, unity: 3 },
    { morale: 4, speed: -.018 }),
  gear("quick_footwork", "talent", "Lekki krok", "society.military.03", tactics, 1, { gold: 8, goods: 3 },
    { speed: .03, defense: -.05 }),
  gear("astral_silk", "armor", "Szata z astralnego jedwabiu", "engineering.textiles.03", cloth, 2, { gold: 11, goods: 6, mana: 3 },
    { speed: .035, magicGuard: .05, projectileGuard: -.06 }, ["magic", "healer"]),
  gear("ranger_leathers", "armor", "Skórzany kaftan tropiciela", "engineering.textiles.02", cloth, 1, { gold: 7, goods: 4 },
    { defense: .105, speed: .015, magicGuard: -.03 }, ["bow", "rider", "melee"]),
  gear("ready_quiver", "offhand", "Kołczan podręczny", "society.military.04", tactics, 1, { gold: 7, wood: 3 },
    { ranged: .065, melee: -.025, speed: -.01 }, ["bow"]),
  gear("life_charm", "offhand", "Amulet żywotności", "magic.alchemy.03", alchemy, 1, { gold: 9, mana: 3 },
    { heal: .013, rally: -.008 }, ["healer"]),
];

export const gearById = new Map(gearCatalogue.map((item) => [item.id, item]));
export function gearStyle(company: CompanyDef): Style {
  if (company.id === "ash_pikemen") return "pike";
  if (company.role === "siege") return "siege";
  if (company.combat?.magic) return "magic";
  if (company.combat?.heal || company.combat?.rally) return "healer";
  if (company.role === "ranged" || company.combat?.ranged) return "bow";
  return company.role === "cavalry" ? "rider" : "melee";
}

export function acceptsGear(company: CompanyDef, definition: GearDef) {
  return (!definition.company || definition.company === company.id) && (!definition.style || definition.style.includes(gearStyle(company)));
}

export function gearRequirements(definition: GearDef, level: GearLevel) {
  return [definition.unlock, ...definition.upgrades.slice(0, level - 1)];
}


export function gearSlotLabel(company: CompanyDef, slot: GearSlot) {
  if (slot !== "offhand") return gearSlots[slot];
  const style = gearStyle(company);
  return style === "siege" ? "Przyrząd załogi" : style === "healer" ? "Przedmiot rytualny"
    : style === "pike" || style === "melee" || style === "rider" ? "Ochrona przedramienia" : "Broń dodatkowa";
}

import type { CombatProfile, Role } from "../battle/profiles";
import type { CompanyDef, Id, ResourceBag } from "./types";

export const gearSlots = {
  weapon: "Broń główna",
  ammunition: "Amunicja",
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
export type GearStyle = "pike" | "melee" | "rider" | "bow" | "magic" | "warlock" | "healer" | "siege" | "gun" | "shaman";
type Style = GearStyle;
type NumericStat = { [K in keyof CombatProfile]-?: NonNullable<CombatProfile[K]> extends number ? K : never }[keyof CombatProfile];
type GearStats = Partial<Record<NumericStat, number>>;
export interface GearDef {
  id: Id;
  slot: GearSlot;
  name: string;
  style?: Style[];
  company?: Id;
  /** Made only by this race's smiths and casters; missing: anyone may carry it. */
  race?: Id;
  versus?: Partial<Record<Role, number>>;
  grantsMagic?: boolean;
  school?: string;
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
  { ...gear("hooked_pikes", "weapon", "Hooked Pike", "society.military.02", tactics, 2, { gold: 8, wood: 3 }, { melee: .10, brace: .07, speed: -.02 }, ["pike"]), versus: { cavalry: .04 } },
  gear("ash_spears", "weapon", "Ashwood Spear", "engineering.metallurgy.01", smithing, 1, { gold: 8, wood: 4 }, { melee: .08, speed: .04, brace: -.05 }, ["pike"]),
  gear("guard_blades", "weapon", "Guard Sword", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 }, { melee: .14, defense: .05 }, ["melee"]),
  gear("war_hammers", "weapon", "War Hammer", "engineering.metallurgy.03", smithing, 2, { gold: 12, alloys: 4 }, { melee: .14, meleeArmorPierce: .09, speed: -.05 }, ["melee"]),
  gear("cavalry_lances", "weapon", "Tournament Lance", "society.military.05", ["society.military.07", "society.military.10"], 2, { gold: 10, wood: 5, ore: 3 }, { charge: .21, melee: .09, speed: -.03 }, ["rider"]),
  gear("rider_sabres", "weapon", "Cavalry Saber", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 }, { melee: .14, speed: .035, charge: -.06 }, ["rider"]),
  { ...gear("long_staves", "weapon", "Arcane Focus Staff", "magic.arcana.01", focus, 1, { gold: 8, mana: 4 }, { range: 2, ranged: .06, magicWardPierce: .12, defense: -.05 }, ["magic", "warlock"]), school: "Arcane" },
  { ...gear("ember_orbs", "weapon", "Fireball Orb", "magic.battle.03", ["magic.battle.05", "magic.battle.09"], 2, { gold: 12, mana: 6 }, { ranged: .11, splash: .13, range: -2 }, ["magic", "warlock"]), school: "Fire" },
  gear("piercing_shots", "weapon", "Armor-Piercing Crossbow", "engineering.metallurgy.01", smithing, 2, { gold: 9, ore: 3 }, { ranged: .055, armorPierce: .09, range: -2, speed: -.025 }, ["bow", "siege"]),
  gear("field_bows", "weapon", "Reflex Bow", "society.military.04", tactics, 1, { gold: 7, wood: 5 }, { range: 4, ranged: .11, melee: -.04 }, ["bow"]),
  gear("scatter_charges", "weapon", "Scattershot Cannon", "engineering.siege.01", artillery, 2, { gold: 12, alloys: 5 }, { splash: .11, ranged: .13, range: -3 }, ["siege"]),
  gear("healers_crooks", "weapon", "Healer’s Crook", "magic.arcana.01", focus, 1, { gold: 8, mana: 4 }, { heal: .023, defense: -.05 }, ["healer"]),
  gear("mercy_icons", "weapon", "Reliquary of Mercy", "magic.wards.01", wards, 2, { gold: 12, unity: 3 }, { rally: .06, morale: 4, heal: -.008 }, ["healer"]),

  gear("quilted_robe", "armor", "Quilted Gambeson", "engineering.textiles.01", cloth, 1, { gold: 6, goods: 3 }, { defense: .08, speed: .02 }),
  gear("sigil_robes", "armor", "Runewoven Robes", "magic.wards.01", wards, 1, { gold: 9, mana: 4 }, { defense: .1, magicGuard: .09, speed: -.02 }, ["magic", "healer"]),
  gear("riveted_mail", "armor", "Riveted Mail", "engineering.metallurgy.01", smithing, 2, { gold: 8, ore: 4 }, { defense: .18, speed: -.04 }, ["pike", "melee", "rider", "bow", "siege"]),
  gear("field_plate", "armor", "Field Plate", "engineering.metallurgy.03", smithing, 3, { gold: 13, alloys: 5 }, { defense: .25, speed: -.07, magicGuard: -.04 }, ["pike", "melee", "rider", "siege"]),

  gear("ward_runes", "ward", "Rune Ward", "magic.wards.01", wards, 1, { gold: 8, mana: 4 }, { magicGuard: .14, morale: 2 }),
  gear("folding_shields", "ward", "Folding Pavise", "engineering.siege.01", artillery, 2, { gold: 8, wood: 5 }, { projectileGuard: .13, speed: -.035 }),
  gear("brace_buckles", "ward", "Bracing Buckles", "society.military.02", tactics, 1, { gold: 7, ore: 3 }, { brace: .08, speed: -.015 }, ["pike", "melee", "rider", "siege"]),

  gear("red_draught", "potion", "Healing Potion", "magic.alchemy.01", alchemy, 1, { gold: 5, goods: 4 }, { potionHeal: .045 }),
  gear("resolve_draught", "potion", "Iron Will Potion", "magic.alchemy.02", alchemy, 1, { gold: 6, goods: 3 }, { potionMorale: 6 }),
  gear("mixed_draught", "potion", "Battle Resin", "magic.alchemy.03", alchemy, 2, { gold: 8, goods: 5, mana: 2 }, { potionHeal: .032, potionMorale: 4 }),

  gear("hold_line", "doctrine", "Hold the Line", "society.military.02", tactics, 1, { gold: 6, influence: 2 }, { brace: .06, morale: 5, speed: -.025 }),
  { ...gear("fast_advance", "doctrine", "Rapid Advance", "society.military.03", tactics, 1, { gold: 6, food: 3 },
    { charge: .12, speed: .045, morale: -2 }), versus: { support: .04, siege: .04 } },
  { ...gear("patient_aim", "doctrine", "Aimed Shot", "society.military.04", tactics, 1, { gold: 6, influence: 2 },
    { range: 3, ranged: .02, speed: -.025 }, ["bow", "magic", "siege"]), versus: { ranged: .045, siege: .045 } },

  gear("light_kit", "utility", "Light Saddlebags", "society.supply_offices.01", supply, 1, { gold: 5, goods: 3 }, { speed: .055, defense: -.03 }),
  gear("veteran_banner", "utility", "Veteran Banner", "society.military.02", tactics, 1, { gold: 7, unity: 3 }, { morale: 5, rally: .018 }),
  gear("spare_fittings", "utility", "Spare Fittings", "engineering.siege.02", artillery, 1, { gold: 6, wood: 4 }, { defense: .09, speed: -.02 }),

  gear("parrying_dagger", "offhand", "Parrying Dagger", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 },
    { closeShotRelief: .025, melee: .035, range: -.5 }, ["magic", "bow"]),
  { ...gear("duel_wand", "weapon", "Frostbolt Wand", "magic.arcana.03", focus, 1, { gold: 10, mana: 5 },
    { ranged: -.055, range: 1, chill: .055 }, ["magic", "warlock"]), versus: { cavalry: .09 }, school: "Frost" },
  gear("arm_buckler", "offhand", "Arm Buckler", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 3 },
    { defense: .055, speed: -.018 }, ["pike", "melee", "rider"]),
  gear("mercy_censer", "offhand", "Field Censer", "magic.wards.01", wards, 1, { gold: 8, unity: 3 },
    { heal: .009, speed: -.02 }, ["healer"]),
  { ...gear("resurrection", "talent", "Resurrection", "magic.wards.06", ["magic.wards.08", "magic.wards.10"], 2, { gold: 13, unity: 6, mana: 4 },
    { resurrectionChance: .01, heal: -.006 }, ["healer"]), company: "field_priests", school: "Holy" },
  { ...gear("prayer_of_healing", "talent", "Prayer of Healing", "magic.wards.04", wards, 2, { gold: 9, mana: 5 },
    { heal: .019, rally: -.018 }, ["healer"]), school: "Holy" },
  gear("range_dial", "offhand", "Range Dial", "engineering.siege.02", artillery, 1, { gold: 8, alloys: 2 },
    { range: 2, ranged: .055, speed: -.015 }, ["siege"]),
  gear("iron_resolve", "talent", "Iron Discipline", "society.military.02", tactics, 1, { gold: 8, unity: 3 },
    { morale: 4, speed: -.018 }),
  gear("quick_footwork", "talent", "Fleet Footwork", "society.military.03", tactics, 1, { gold: 8, goods: 3 },
    { speed: .03, defense: -.05 }),
  gear("astral_silk", "armor", "Astral Silk Robes", "engineering.textiles.03", cloth, 2, { gold: 11, goods: 6, mana: 3 },
    { speed: .035, magicGuard: .05, projectileGuard: -.06 }, ["magic", "healer"]),
  gear("ranger_leathers", "armor", "Ranger Leathers", "engineering.textiles.02", cloth, 1, { gold: 7, goods: 4 },
    { defense: .105, speed: .015, magicGuard: -.03 }, ["bow", "rider", "melee"]),
  gear("ready_quiver", "offhand", "Ready Quiver", "society.military.04", tactics, 1, { gold: 7, wood: 3 },
    { ranged: .065, melee: -.025, speed: -.01 }, ["bow"]),
  gear("life_charm", "offhand", "Lifebloom Charm", "magic.alchemy.03", alchemy, 1, { gold: 9, mana: 3 },
    { heal: .013, rally: -.008 }, ["healer"]),
  gear("sunder_armor", "doctrine", "Sunder Armor", "engineering.countergear.01", ["engineering.countergear.02", "engineering.countergear.03"],
    2, { gold: 12, alloys: 5 }, { meleeArmorPierce: .22, melee: -.065, speed: -.025 }, ["pike", "melee", "rider"]),
  gear("dispel_magic", "offhand", "Dispel Magic", "magic.counterspell.01", ["magic.counterspell.02", "magic.counterspell.03"],
    2, { gold: 10, mana: 8 }, { magicWardPierce: .18, ranged: -.07, range: -1 }, ["magic", "warlock"]),
  gear("shattering_shot", "ammunition", "Shattering Shot", "engineering.countergear.01", ["engineering.countergear.02", "engineering.countergear.03"],
    2, { gold: 8, alloys: 4 }, { projectileWardPierce: .22, armorPierce: -.15, ranged: -.065 }, ["bow", "siege"]),
  { ...gear("hunters_mark", "doctrine", "Hunter’s Mark", "society.hunting.01", ["society.hunting.02", "society.hunting.03"],
    2, { gold: 10, wood: 4 }, { ranged: -.035, speed: -.02 }, ["bow"]), versus: { cavalry: .12 } },

  gear("yew_longbow", "weapon", "Yew Longbow", "society.hunting.01", ["society.hunting.02", "society.hunting.03"],
    2, { gold: 10, wood: 9 }, { range: 6, ranged: -.055, speed: -.035 }, ["bow"]),
  gear("bodkin_arrows", "ammunition", "Bodkin Arrows", "engineering.countergear.01", ["engineering.countergear.02", "engineering.countergear.03"],
    2, { gold: 8, ore: 5 }, { armorPierce: .24, ranged: -.06, range: -1 }, ["bow"]),
  { ...gear("explosive_shot", "ammunition", "Explosive Shot", "society.hunting.01", ["society.hunting.02", "society.hunting.03"],
    2, { gold: 9, goods: 4, wood: 3 }, { splash: .065, ranged: -.065, range: -2 }, ["bow"]), versus: { infantry: .025 } },
  { ...gear("barbed_shot", "ammunition", "Barbed Shot", "society.hunting.01", ["society.hunting.02", "society.hunting.03"],
    1, { gold: 8, wood: 3, ore: 3 }, { armorPierce: -.08, ranged: -.025 }, ["bow"]), versus: { cavalry: .075 } },

  { ...gear("shadow_bolt", "weapon", "Shadow Bolt Focus", "magic.shadowcraft.01", ["magic.shadowcraft.02", "magic.shadowcraft.03"],
    2, { gold: 10, mana: 7 }, { shock: .11, ranged: -.035, range: 1 }, ["warlock"]), versus: { support: .085 }, school: "Affliction" },
  { ...gear("entangling_roots", "doctrine", "Entangling Roots", "magic.naturecraft.01", ["magic.naturecraft.02", "magic.naturecraft.03"],
    2, { gold: 10, mana: 7 }, { ranged: .16, range: 8, chill: .062, heal: -.006 }, ["healer"]), company: "grove_wardens", grantsMagic: true, versus: { cavalry: .07 }, school: "Balance" },
  { ...gear("power_word_shield", "offhand", "Power Word: Shield", "magic.counterspell.01", ["magic.counterspell.02", "magic.counterspell.03"],
    2, { gold: 12, mana: 7, unity: 3 }, { wardAura: .06, heal: -.013, speed: -.02 }, ["healer"]), company: "field_priests", school: "Discipline" },
  { ...gear("incinerate", "weapon", "Incinerate Scepter", "magic.shadowcraft.01", ["magic.shadowcraft.02", "magic.shadowcraft.03"],
    2, { gold: 12, mana: 9 }, { armorPierce: .14, ranged: .065, range: -2, shock: -.12 }, ["warlock"]), versus: { infantry: .035 }, school: "Destruction" },
  { ...gear("demon_skin", "ward", "Demon Skin", "magic.shadowcraft.01", ["magic.shadowcraft.02", "magic.shadowcraft.03"],
    2, { gold: 9, mana: 7 }, { defense: .12, magicGuard: .04, speed: -.035 }, ["warlock"]), school: "Demonology" },
  { ...gear("moonfire", "doctrine", "Moonfire", "magic.naturecraft.01", ["magic.naturecraft.02", "magic.naturecraft.03"],
    2, { gold: 11, mana: 7 }, { ranged: .24, range: 8, splash: .045, heal: -.01 }, ["healer"]),
    company: "grove_wardens", grantsMagic: true, versus: { infantry: .04 }, school: "Balance" },
  { ...gear("rejuvenation", "weapon", "Rejuvenation", "magic.naturecraft.01", ["magic.naturecraft.02", "magic.naturecraft.03"],
    2, { gold: 8, mana: 8 }, { heal: .022, rally: .02, defense: -.05 }, ["healer"]), company: "grove_wardens", school: "Restoration" },
  { ...gear("mind_blast", "doctrine", "Mind Blast", "magic.shadowcraft.01", ["magic.shadowcraft.02", "magic.shadowcraft.03"],
    2, { gold: 10, mana: 8 }, { ranged: .20, range: 8, shock: .11, heal: -.018 }, ["healer"]),
    company: "field_priests", grantsMagic: true, versus: { support: .05 }, school: "Shadow" },
];

/** Human kit no other race makes. The rest of the catalogue is common ware. */
const humanGear = new Set(["long_staves", "ember_orbs", "duel_wand", "piercing_shots", "field_bows", "healers_crooks", "mercy_icons", "sigil_robes", "astral_silk", "ranger_leathers", "ready_quiver", "hunters_mark", "yew_longbow", "bodkin_arrows", "explosive_shot", "barbed_shot", "shadow_bolt", "incinerate", "demon_skin", "cavalry_lances", "ash_spears", "hooked_pikes", "guard_blades", "mercy_censer", "prayer_of_healing", "entangling_roots", "moonfire", "rejuvenation", "mind_blast", "resurrection", "power_word_shield", "dispel_magic", "shattering_shot"]);
for (const item of gearCatalogue) if (humanGear.has(item.id)) item.race = "human";

const rifling: [Id, Id] = ["engineering.blackpowder.05", "engineering.blackpowder.09"];
const runecraft: [Id, Id] = ["magic.runecraft.05", "magic.runecraft.09"];
const ancestors: [Id, Id] = ["magic.ancestors.05", "magic.ancestors.09"];
const brewing: [Id, Id] = ["society.brewing.05", "society.brewing.09"];
const oaths: [Id, Id] = ["society.clan_moot.05", "society.clan_moot.09"];

/** Dwarven kit: guns, totems, runes and strong drink (docs/systems/DWARVES.md). */
export const dwarfGear: GearDef[] = [
  gear("rifled_barrel", "weapon", "Rifled Long Barrel", "engineering.blackpowder.01", rifling, 1, { gold: 8, ore: 4 }, { range: 4, ranged: .08, melee: -.04 }, ["gun"]),
  gear("breech_loader", "weapon", "Breech Loader", "engineering.blackpowder.03", rifling, 2, { gold: 12, alloys: 4 }, { ranged: .16, range: -2, speed: -.02 }, ["gun"]),
  gear("steelcore_ball", "ammunition", "Steelcore Ball", "engineering.blackpowder.01", rifling, 2, { gold: 8, ore: 5 }, { armorPierce: .16, ranged: -.03 }, ["gun", "siege"]),
  { ...gear("slag_shot", "ammunition", "Slag Shot", "engineering.blackpowder.02", rifling, 2, { gold: 7, ore: 4 }, { splash: .06, range: -2, ranged: .02 }, ["gun", "siege"]), versus: { infantry: .03 } },
  gear("hook_bayonet", "offhand", "Hook Bayonet", "engineering.metallurgy.01", smithing, 1, { gold: 7, ore: 3 }, { closeShotRelief: .03, melee: .07 }, ["gun"]),
  { ...gear("volley_by_ranks", "doctrine", "Volley by Ranks", "society.military.04", tactics, 1, { gold: 7, influence: 2 }, { ranged: .06, speed: -.03 }, ["gun"]), versus: { cavalry: .05 } },

  { ...gear("storm_totem", "weapon", "Storm Totem", "magic.arcana.01", focus, 1, { gold: 9, mana: 4 }, { ranged: .07, shock: .09 }, ["shaman"]), school: "Storm" },
  { ...gear("hearthfire_totem", "weapon", "Hearthfire Totem", "magic.battle.03", ["magic.battle.05", "magic.battle.09"], 2, { gold: 12, mana: 6 }, { ranged: .09, splash: .12, range: -2 }, ["shaman"]), school: "Fire" },
  { ...gear("rime_totem", "weapon", "Rime Totem", "magic.arcana.03", focus, 1, { gold: 10, mana: 5 }, { chill: .06, ranged: -.05, range: 2 }, ["shaman"]), versus: { cavalry: .08 }, school: "Frost" },
  gear("stormglass_lens", "offhand", "Stormglass Lens", "magic.ancestors.01", ancestors, 1, { gold: 9, mana: 5 }, { magicWardPierce: .15, ranged: .02, defense: -.03 }, ["shaman"]),
  gear("ancestor_stone", "offhand", "Ancestor Stone", "magic.ancestors.01", ancestors, 1, { gold: 8, unity: 3 }, { heal: .012, morale: 2 }, ["healer"]),
  gear("earthblood_staff", "weapon", "Earthblood Staff", "magic.arcana.01", focus, 1, { gold: 9, mana: 4 }, { heal: .02, rally: .015, speed: -.03 }, ["healer"]),
  gear("weathered_hides", "armor", "Weathered Hides", "engineering.textiles.02", cloth, 1, { gold: 8, goods: 4 }, { defense: .1, magicGuard: .05 }, ["shaman", "healer", "gun"]),
  { ...gear("renewal_chant", "talent", "Chant of Renewal", "magic.ancestors.03", ancestors, 2, { gold: 10, mana: 5 }, { heal: .022, rally: -.015 }, ["healer"]), school: "Earth" },

  gear("runed_greathammer", "weapon", "Runed Greathammer", "magic.runecraft.01", runecraft, 2, { gold: 12, alloys: 4, mana: 2 }, { melee: .15, meleeArmorPierce: .1, speed: -.04 }, ["melee"]),
  gear("hold_axes", "weapon", "Bearded Hold Axe", "engineering.metallurgy.01", smithing, 1, { gold: 8, ore: 4 }, { melee: .13, charge: .06 }, ["melee"]),
  gear("ironcapped_tusks", "weapon", "Ironcapped Tusks", "engineering.metallurgy.01", smithing, 2, { gold: 9, ore: 5 }, { charge: .2, melee: .08, speed: -.02 }, ["rider"]),
  gear("deepsteel_plate", "armor", "Deepsteel Plate", "magic.runecraft.03", runecraft, 3, { gold: 15, alloys: 6 }, { defense: .3, speed: -.07, magicGuard: .03 }, ["melee", "rider", "siege"]),
  gear("grounding_rune", "ward", "Rune of Grounding", "magic.runecraft.01", runecraft, 1, { gold: 8, mana: 3 }, { magicGuard: .17 }),
  gear("bulwark_rune", "ward", "Rune of the Bulwark", "magic.runecraft.02", runecraft, 2, { gold: 9, alloys: 3 }, { projectileGuard: .11, defense: .04, speed: -.02 }, ["melee", "rider"]),
  gear("courage_stout", "potion", "Stout of Courage", "society.brewing.01", brewing, 1, { gold: 6, food: 5 }, { potionMorale: 7 }),
  gear("ember_brandy", "potion", "Ember Brandy", "society.brewing.02", brewing, 1, { gold: 6, food: 4, goods: 2 }, { potionHeal: .034, potionMorale: 2 }),
  gear("stone_stance", "doctrine", "Stance of Stone", "society.military.02", tactics, 1, { gold: 7, stone: 4 }, { brace: .1, defense: .05, speed: -.03 }, ["melee"]),
  gear("clan_standard", "utility", "Clan Standard", "society.clan_moot.01", oaths, 1, { gold: 8, unity: 3 }, { morale: 6, rally: .02 }),
  gear("oath_of_the_hold", "talent", "Oath of the Hold", "society.clan_moot.02", oaths, 1, { gold: 8, unity: 3 }, { morale: 5, melee: .03 }),
];
for (const item of dwarfGear) item.race = "dwarf";

export const allGear: GearDef[] = [...gearCatalogue, ...dwarfGear];
export const gearById = new Map(allGear.map((item) => [item.id, item]));
export function gearStyle(company: CompanyDef): Style {
  if (company.style) return company.style;
  if (company.id === "ash_pikemen") return "pike";
  if (company.role === "siege") return "siege";
  if (company.id === "cinder_hexers") return "warlock";
  if (company.combat?.magic) return "magic";
  if (company.combat?.heal || company.combat?.rally) return "healer";
  if (company.role === "ranged" || company.combat?.ranged) return "bow";
  return company.role === "cavalry" ? "rider" : "melee";
}

export function acceptsGear(company: CompanyDef, definition: GearDef) {
  if (definition.race && definition.race !== (company.race ?? "human")) return false;
  return (!definition.company || definition.company === company.id) && (!definition.style || definition.style.includes(gearStyle(company)) ||
    (gearStyle(company) === "warlock" && definition.style.includes("magic") && definition.slot !== "weapon"));
}

export function gearRequirements(definition: GearDef, level: GearLevel) {
  return [definition.unlock, ...definition.upgrades.slice(0, level - 1)];
}


export function gearSlotLabel(company: CompanyDef, slot: GearSlot) {
  if (slot !== "offhand") return gearSlots[slot];
  const style = gearStyle(company);
  return style === "siege" ? "Przyrząd załogi" : style === "healer" || style === "shaman" ? "Przedmiot rytualny"
    : style === "pike" || style === "melee" || style === "rider" ? "Ochrona przedramienia" : "Broń dodatkowa";
}

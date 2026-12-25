import { bonus, branchCards, building, company, endless, opens, unit, type BuildingSheet, type CompanySheet } from "./lib";

/** Brightsilver of the human lands: the raw material humans had been missing next to the other races. */

export const buildings: BuildingSheet[] = [
  { id: "hu_silversmiths", name: "Srebrnia", text: "Z jasnego srebra bije klamry, dzwonki i monety, których nikt nie chce wydać.", cost: { gold: 40, wood: 12, stone: 10 }, days: 28, jobs: 3, work: "artisan", upkeep: .7, more: { requiresDistrict: "district_mining", recipe: { inputs: { brightsilver: 1, ore: 1 }, outputs: { gold: 6, goods: 2 } } }, art: "a human silversmith workshop with glowing pale silver, candlesticks and coins" },
  { id: "hu_reliquary", name: "Relikwiarz", text: "Srebro świeci tu nawet wtedy, gdy zgasną świece. Oszczędność jest ogromna.", cost: { gold: 48, wood: 10, stone: 20 }, days: 32, jobs: 3, work: "priest", upkeep: .8, more: { requiresDistrict: "district_administration", recipe: { inputs: { brightsilver: 1 }, outputs: { unity: 5, influence: 1 } } }, art: "a small human shrine full of radiant silver reliquaries and stained glass" },
];

export const companies: CompanySheet[] = [
  { id: "hu_dawnguard", name: "Brightsilver Templars", role: "infantry", men: 18, hall: 4, days: 36, cost: { gold: 72, alloys: 8, brightsilver: 5 }, command: 4, strong: "Srebrne ostrza przecinają pancerze i zaklęcia. Najlepsza ochrona przed magią w ludzkiej armii.", weak: "Mniej liczni niż straż królewska, a zbroję polerują pół dnia.", combat: { melee: 1.85, defense: 1.8, morale: 94, speed: .46, charge: .35, magicGuard: .24, meleeArmorPierce: .25 }, art: "human knights in shining pale silver armour with glowing longswords" },
];

const technologies = [
  ...branchCards({ id: "engineering.silverwork", name: "Brightsilver Craft", odd: ["yield:brightsilver", .04], even: ["yield:unity", .015], cross: ["engineering.metallurgy", "engineering.mining"],
    cards: ["Metal That Glows", "Candlelight Alloy", "The Silversmiths' Row", "Bells of Pale Silver", "Reliquaries", "Coins Worth Keeping", "Thread of Silver", "Lamps Without Oil", "The Templars' Order", "Mirrors for the Crown", "Edges That Hum", "Silvered Gates", "A Choir of Bells", "The Bright Regalia", "Light in the Metal", "The Crown's Own Shine"],
    extra: { 3: [opens("hu_silversmiths")], 5: [opens("hu_reliquary")], 9: [unit("hu_dawnguard", "Brightsilver Templars")], 13: [bonus("yield:influence", .05)] } }),
  endless("engineering.human_endless.01", "Another Polish", "metallurgy", ["yield:brightsilver", .05]),
];

export const human = {
  id: "human",
  buildings: buildings.map(building),
  companies: companies.map(company),
  research: { technologies, buildings: { hu_reliquary: { society: 2 } } },
};

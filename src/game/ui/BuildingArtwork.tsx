import type { CSSProperties } from "react";
import { RaceBuildingArt, raceOfId, racePicture } from "./raceArt";

const atlasRows = {
  resources: ["farmstead", "sawmill", "quarry_works", "mine_works", "forge"],
  civic: ["market", "workshop", "library", "chapel", "barracks"],
  services: ["mage_tower", "embassy", "builders_yard", "scout_lodge", "stormwind_foundry"],
  town: ["eastvale_joinery", "jangolode_assay_office", "saldean_storehouse", "workers_housing", "district_housing"],
  districts: ["district_farm", null, null],
  "resource-civic": ["district_mining", "district_administration"],
};

const buildingImages = new Map(Object.entries(atlasRows).flatMap(([atlas, buildings]) =>
  buildings.flatMap((id, row) => id ? [[id, { atlas, row, rows: buildings.length }] as const] : [])));

const civicArtwork: Record<string, string> = { town_hall: "embassy", civic_archive: "library", portal_keep: "mage_tower", district_trade: "market" };

const districtTiles = [
  "district_military", "district_magic", "grain_barn", "windmill",
  "apiary", "market_gardens", "charcoal_kiln", "resin_works",
  "stonecutters", "lime_kiln", "drill_yard", "armory",
  "arcane_well", "scriptorium", "booty_bay_warehouse", "crossroads_palisade",
];

export function hasLevelArtwork(id: string) {
  return buildingImages.has(civicArtwork[id] ?? id) || !!racePicture(raceOfId(id) ?? "", "buildings", id, 5);
}

export function BuildingArtwork({ id, level, fallback }: { id: string; level: number; fallback: string }) {
  const race = raceOfId(id);
  if (race && (race !== "human" || racePicture(race, "buildings", id, level))) return <RaceBuildingArt id={id} level={level} />;
  // A picture dropped into src/game/art/shared/buildings/ replaces the sheet's tile.
  const own = racePicture("shared", "buildings", id, level);
  if (own) return <div className="building-art" aria-hidden="true"><div style={{ backgroundImage: `url(${own})`, backgroundSize: "cover", backgroundPosition: "center", aspectRatio: 1 }} /></div>;
  const tile = districtTiles.indexOf(id);
  if (tile >= 0) return <div className="building-art" aria-hidden="true"><div style={{
    backgroundImage: `url(${import.meta.env.BASE_URL}art/city-district-buildings.jpg)`,
    backgroundSize: "400% 400%",
    backgroundPosition: `${tile % 4 * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%`,
    aspectRatio: 1,
  }} /></div>;
  const image = buildingImages.get(civicArtwork[id] ?? id);
  if (!image) return <div className={`city-art city-art-${fallback}`} aria-hidden="true"><div /></div>;
  const left = Math.max(0, Math.min(4, level - 1)) * 25;
  const top = 100 * image.row / (image.rows - 1);
  const ratio = image.rows <= 3 ? 1 : 1.25;
  const style: CSSProperties = {
    backgroundImage: `url(${import.meta.env.BASE_URL}art/building-levels-${image.atlas}.jpg)`,
    backgroundSize: `500% ${100 * image.rows}%`,
    backgroundPosition: `${left}% ${top}%`,
    aspectRatio: ratio,
    "--art-ratio": ratio,
  } as CSSProperties;
  return <div className="building-art" aria-hidden="true"><div style={style} /></div>;
}

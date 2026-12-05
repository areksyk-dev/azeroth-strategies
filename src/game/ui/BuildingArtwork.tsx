import type { CSSProperties } from "react";

const atlasRows = {
  resources: ["farmstead", "sawmill", "quarry_works", "mine_works", "forge"],
  civic: ["market", "workshop", "library", "chapel", "barracks"],
  services: ["mage_tower", "embassy", "builders_yard", "scout_lodge", "stormwind_foundry"],
  town: ["eastvale_joinery", "jangolode_assay_office", "saldean_storehouse", "workers_housing", "district_housing"],
  districts: ["district_farm", "district_lumber", "district_mining"],
};

const buildingImages = new Map(Object.entries(atlasRows).flatMap(([atlas, buildings]) =>
  buildings.map((id, row) => [id, { atlas, row, rows: buildings.length }] as const)));

export function BuildingArtwork({ id, level, fallback }: { id: string; level: number; fallback: string }) {
  const image = buildingImages.get(id);
  if (!image) return <div className={`city-art city-art-${fallback}`} aria-hidden="true"><div /></div>;
  const left = Math.max(0, Math.min(4, level - 1)) * 25;
  const top = 100 * image.row / (image.rows - 1);
  const ratio = image.rows === 3 ? 1 : 1.25;
  const style: CSSProperties = {
    backgroundImage: `url(${import.meta.env.BASE_URL}art/building-levels-${image.atlas}.jpg)`,
    backgroundSize: `500% ${100 * image.rows}%`,
    backgroundPosition: `${left}% ${top}%`,
    aspectRatio: ratio,
    width: `min(100%, ${ratio * 100}cqh)`,
  };
  return <div className="building-art" aria-hidden="true"><div style={style} /></div>;
}

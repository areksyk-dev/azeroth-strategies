import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { ContentDef, WorldDef } from "../../src/core/data/types";
import { buildField } from "../../src/core/battle/field";
import { placeSite } from "../../src/core/battle/places";
import { autoDeploy, inZone } from "../../src/core/battle/sim";

const load = <T>(p: string): T => JSON.parse(readFileSync(new URL(`../../public/data/${p}`, import.meta.url), "utf8"));
const ARMY = ["footmen", "footmen", "longbow_company", "mounted_patrol", "field_priests"];
export const PARTS = 4;

/** Every place of both continents gets a field that fits it. Split over files, which Vitest runs side by side. */
export function checkPlaces(part: number) {
  it(`every place on the map gets a field that fits it, and each one can be fought on (${part + 1}/${PARTS})`, () => {
    const companies = ARMY.map((id) => load<ContentDef>("content/base.json").companies!.find((c) => c.id === id)!);
    const worlds = ["continent-1", "kalimdor"].map((id) => load<WorldDef>(`worlds/${id}.json`));
    const places = worlds.flatMap((world) => world.settlements.map((s) => ({ s, world })));
    expect(places.length).toBeGreaterThan(700);
    for (const { s, world } of places.filter((_, i) => i % PARTS === part)) {
      const region = world.regions.find((r) => r.id === s.region)!;
      const look = world.areas.find((a) => a.id === region.area)?.name.toLowerCase();
      const field = buildField(placeSite(s.id, s.name, region.terrain, s.kind, look));
      for (const [edge, defends] of [["W", false], ["E", true]] as const)
        for (const p of autoDeploy(field, edge, companies, defends)) expect(inZone(field, edge, p.x, p.y, defends), `${s.id} ${edge}`).toBe(true);
    }
  }, 180_000);
}

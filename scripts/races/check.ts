/** Lists everything wrong with the race sheets: `npx tsx scripts/races/check.ts`. */
import { validateAll } from "../../src/core/data/validate";
import { fullData } from "../../tests/races.helpers";

const seen = new Set<string>();
for (const [realm, map] of [["f_orgrimmar", "kalimdor"], ["f_thunder_bluff", "kalimdor"], ["f_crown", "continent-1"]]) {
  const d = fullData(realm, map);
  for (const i of validateAll(d.world, d.content, d.scenario)) if (i.severity === "error" && !seen.has(i.field + i.message)) { seen.add(i.field + i.message); console.log(`${i.field}: ${i.message}`); }
}
console.log(`${seen.size} błędów`);

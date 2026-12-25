/**
 * Plays whole raids to tune them (docs/systems/RAIDS.md): how far an army of 1, 1.3, 1.6 and 2 times the
 * suggested power gets, resting and calling reinforcements whenever it may.
 * npx tsx scripts/raids/trials.ts [raid id part] [normal|heroic] [games]
 * CALL=0.5 calls only half of the reinforcements allowed, CALL=0 none; LOG=1 tells every fight.
 */
import { readFileSync } from "node:fs";
import { readCampaign } from "../../src/core/data/compose";
import { ensureCities } from "../../src/core/geo/cities";
import { Engine } from "../../src/core/sim/engine";

const J = (p: string) => JSON.parse(readFileSync(new URL(`../../public/data/${p}`, import.meta.url), "utf8"));
const campaign = await readCampaign("azeroth", (async (p: string) => J(p)) as never);
const content = J("content/base.json");
Object.assign(content, { wilds: J("content/wilds.json"), delves: J("content/delves.json"), spoils: J("content/spoils.json"), raids: J("content/raids.json"), items: [...J("content/items.json"), ...J("content/relics.json")], diplomacy: J("content/diplomacy.json"), research: J("content/technologies.json"), naval: J("content/naval.json") });
const data = { world: ensureCities(campaign.world), content, scenario: { ...campaign.scenario, factions: campaign.scenario.factions.map((f) => ({ ...f, ai: "none" as const })) }, battlesites: {} };
const MIX = ["royal_guard", "footmen", "oak_crossbowmen", "footmen", "field_priests", "iron_lancers", "ember_mortars", "ash_pikemen"];
const [part = "", difficulty = "normal", games = "3"] = process.argv.slice(2);

for (const raid of content.raids.raids.filter((r: { id: string }) => r.id.includes(part))) {
  const line: string[] = [];
  for (const ratio of (process.env.RATIOS ?? "1,1.3,1.6,2").split(",").map(Number)) {
    let fell = 0, cleared = 0, days = 0, lost = 0, sent = 0, fights = 0;
    for (let g = 0; g < Number(games); g++) {
      const e = Engine.newGame(data as never), me = e.state.player;
      e.state.rng = 1000 + g * 77;
      const f = e.state.factions[me];
      const raise = (n: number, level: number) => {
        const u = { id: e.state.nextId++, faction: me, kind: "army" as const, name: "Próba", companies: Array.from({ length: n }, (_, i) => MIX[i % MIX.length]), companyLevels: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, level])), at: raid.city, route: [] as string[] };
        e.state.units.push(u);
        return u;
      };
      const want = e.raids.suggested(e.raids.byId.get(raid.id)!, difficulty as "normal") * ratio;
      let u = raise(1, 3), n = 1, level = 3;
      while (e.armyPower(u) < want && (n < raid.room || level < 5)) { e.state.units = e.state.units.filter((x) => x !== u); if (n < raid.room) n++; else level++; u = raise(n, level); }
      const r = e.apply({ type: "raidEnter", faction: me, raid: raid.id, armies: [u.id], difficulty: difficulty as "normal" });
      if (!r.ok) throw new Error(r.reason);
      let tries = 0;
      for (let d = 0; d < 900; d++) {
        f.resources.food = 5000;
        const run = e.raids.run(me, raid.id);
        if (!run) { cleared++; fell += raid.bosses.length; break; }
        if (run.phase === "out") { fell += run.boss; break; }
        if (run.report || run.answer) e.apply({ type: "raidSeen", faction: me, raid: raid.id });
        const w = e.raids.waiting(me, raid.id);
        if (w) { const best = [...w.choices].sort((a, b) => (b.chance ?? 0.75) - (a.chance ?? 0.75))[0]; e.apply({ type: "raidChoose", faction: me, raid: raid.id, choice: best.index }); continue; }
        if (run.phase === "door") {
          const more = Math.floor(e.raids.reinforcements(run) * Number(process.env.CALL ?? 1));
          if (more > 0) { const x = raise(more, level); e.apply({ type: "raidReinforce", faction: me, raid: raid.id, army: x.id, slots: x.companies.map((_, i) => i) }); sent += more; }
          const missing = e.raids.armies(run).reduce((a, x) => a + Object.keys(x.companyMen ?? {}).length, 0);
          if (missing > 2 && e.apply({ type: "raidCamp", faction: me, raid: raid.id }).ok) continue;
          const boss = run.boss, before = [e.raids.power(run), e.raids.bossPower(run)].map(Math.round);
          if (e.apply({ type: "raidFight", faction: me, raid: raid.id }).ok) {
            e.apply({ type: "fightBattle", faction: me });
            fights++;
            if (process.env.LOG) console.log(ratio, `boss ${boss + 1}: ${before.join(" na ")} → ${run.boss > boss || !e.raids.run(me, raid.id) ? "padł" : "stoi"}, zostało ${Math.round(e.raids.run(me, raid.id) ? e.raids.power(run) : 0)}, oddziałów ${e.raids.armies(run).reduce((a, x) => a + (x.companies?.length ?? 0), 0)}`);
            if (run.boss === boss && ++tries > 6) { fell += run.boss; break; }
            if (run.boss !== boss) tries = 0;
          }
        }
        e.step();
        days++;
      }
      lost += e.raids.run(me, raid.id)?.lost ?? 0;
    }
    line.push(`${ratio}: ${(fell / Number(games)).toFixed(1)}/${raid.bosses.length}${cleared ? ` zdobyty ${cleared}×` : ""} (${Math.round(days / Number(games))} dni, walk ${(fights / Number(games)).toFixed(0)}, posiłki ${(sent / Number(games)).toFixed(0)})`);
  }
  console.log(raid.name, difficulty, raid.power, "|", line.join(" | "));
}

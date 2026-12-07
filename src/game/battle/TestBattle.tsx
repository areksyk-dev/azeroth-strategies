import { useEffect, useMemo, useState } from "react";
import type { GameData } from "../../core/data/types";
import { buildField, type BattleSiteDef, type Field } from "../../core/battle/field";
import { townSite } from "../../core/battle/towns";
import type { Engine } from "../../core/sim/engine";
import { leaderRank } from "../../core/sim/leaders";
import { BattleView, type BattleArmy } from "./BattleView";

const SAMPLE_PLAYER = ["footmen", "footmen", "longbow_company", "mounted_patrol", "field_mages", "field_priests"];
const SAMPLE_ENEMY = ["militia", "militia", "footmen", "footmen", "longbow_company", "mounted_patrol"];

/** Loads a town's battlefield: the hand-made one when it exists, else one generated from its terrain. */
export function useBattleField(data: GameData, city: string): Field | null {
  const [site, setSite] = useState<BattleSiteDef | null>(null);
  useEffect(() => {
    let live = true;
    const settlement = data.world.settlements.find((s) => s.id === city);
    const region = data.world.regions.find((r) => r.id === settlement?.region);
    const terrain = region?.terrain ?? "plains";
    // The land's look (golden Westfall, the burnt Steppes) follows its zone.
    const look = data.world.areas?.find((a) => a.id === region?.area)?.name?.toLowerCase();
    fetch(`${import.meta.env.BASE_URL}data/battlesites/${city}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .catch(() => townSite(city, settlement?.name ?? city, terrain, !!data.content.settlementKinds.find((k) => k.id === settlement?.kind)?.major, look))
      .then((s: BattleSiteDef) => live && setSite({ ...s, look: s.look ?? look }));
    return () => { live = false; };
  }, [data, city]);
  return useMemo(() => (site ? buildField(site) : null), [site]);
}

/**
 * Practice battle in a town (Goldshire by default): the player's first army (or a sample host) from the west
 * attacks a Defias band holding the far bank. Opens from the Armies panel.
 */
export function TestBattle({ data, engine, city = "s_goldshire", onClose }: { data: GameData; engine: Engine; city?: string; onClose: () => void }) {
  const field = useBattleField(data, city);
  const companies = data.content.companies ?? [];
  const byId = (id: string) => companies.find((c) => c.id === id)!;
  const me = data.scenario.factions.find((f) => f.id === engine.state.player)!;
  const foe = data.scenario.factions.find((f) => f.id !== me.id && /bandit|defias/i.test(f.id + f.name)) ?? data.scenario.factions.find((f) => f.id !== me.id)!;
  const armies = engine.unitsOf(me.id).filter((u) => u.kind === "army" && (u.companies?.length ?? 0) > 0);
  // For testing: ?gracz=a,b&wrog=c,d in the address picks both sides' companies.
  const ask = new URLSearchParams(location.search);
  const pick = (k: string) => ask.get(k)?.split(",").map(byId).filter(Boolean);
  const army = pick("gracz") ? undefined : armies.find((u) => u.at === city) ?? armies[0];
  const leader = army?.leader != null ? engine.state.factions[me.id].leaders.find((l) => l.id === army.leader) : undefined;
  const player: BattleArmy = {
    faction: me.id,
    name: me.name,
    color: me.color,
    general: leader ? { name: leader.name, level: leaderRank(leader).level } : undefined,
    companies: army ? engine.armyCompanies(army).filter((company): company is NonNullable<typeof company> => !!company) : pick("gracz") ?? SAMPLE_PLAYER.map(byId).filter(Boolean),
  };
  const enemy: BattleArmy = { faction: foe.id, name: foe.name, color: foe.color, companies: pick("wrog") ?? SAMPLE_ENEMY.map(byId) };
  if (!field) return null;
  return <BattleView field={field} title={`Bitwa pod ${field.site.name}`} player={player} enemy={enemy} edges={["W", "E"]} playerAttacks seed={engine.state.tick + 1} onClose={onClose} />;
}

import { useMemo } from "react";
import type { GameData } from "../../core/data/types";
import type { Placement } from "../../core/battle/sim";
import { formatPower, armyPower } from "../../core/battle/profiles";
import type { Engine } from "../../core/sim/engine";
import type { BattleRecord, BattleSideRecord } from "../../core/sim/war";
import { moodOf } from "../atmosphere";
import { BattleView, type BattleArmy } from "./BattleView";

function army(data: GameData, engine: Engine, side: BattleSideRecord): BattleArmy {
  const f = data.scenario.factions.find((x) => x.id === side.faction);
  return {
    faction: side.faction,
    name: side.name,
    color: f?.color ?? (side.foe ? "#7d3b32" : "#888"),
    general: side.general,
    companies: side.companies.map((c) => engine.war.company(c.id, c.level, c.kit)!),
    men: side.companies.map((c) => c.men),
  };
}

/** A campaign battle in the battle view: deployed and fought now, or watched again from the record. */
export function CampaignBattle({ data, engine, record, onFight, onClose }: {
  data: GameData;
  engine: Engine;
  record: BattleRecord;
  /** Set while the battle waits to be fought. */
  onFight?: (deploy: Placement[]) => void;
  onClose: () => void;
}) {
  // Keyed by the battle: snapshots of the campaign must not rebuild the armies under the view.
  const [player, enemy] = useMemo(() => record.sides.map((s) => army(data, engine, s)), [record.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // The very field it is fought on: the hall of a raid boss, or the town.
  const field = useMemo(() => engine.war.field(record.city, record.raid), [record.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const title = battleName(data, engine, record);
  return (
    <BattleView field={field} mood={record.raid ? null : moodOf(data, record.city)} title={title} player={player} enemy={enemy}
      edges={[record.sides[0].edge, record.sides[1].edge]} playerAttacks={record.sides[0].attacker} seed={record.seed}
      onFight={onFight} replay={onFight ? undefined : record.deploy ?? []} onClose={onClose} />
  );
}

const battleName = (data: GameData, engine: Engine, record: BattleRecord) => {
  const raid = record.raid && engine.raids.byId.get(record.raid.id);
  return raid ? `${raid.name}: ${record.sides[1].name}` : `Bitwa pod ${data.world.settlements.find((s) => s.id === record.city)?.name ?? record.city}`;
};

/** The battle waiting for the player: deploy and fight it, or let it be fought at once. */
export function BattlePrompt({ data, engine, record, onDeploy, onAuto }: {
  data: GameData;
  engine: Engine;
  record: BattleRecord;
  onDeploy: () => void;
  onAuto: () => void;
}) {
  const name = data.world.settlements.find((s) => s.id === record.city)?.name ?? record.city;
  const power = (s: BattleSideRecord) => armyPower(s.companies.map((c) => ({ company: engine.war.company(c.id, c.level, c.kit)!, men: c.men })), s.general?.level ?? 0);
  const [me, foe] = record.sides, title = battleName(data, engine, record);
  // The strength of the deeper bosses is found out by fighting them.
  const run = record.raid && engine.raids.run(engine.state.player, record.raid.id), hidden = !!run && run.boss > 0 && !run.tried;
  const boss = record.raid && engine.raids.byId.get(record.raid.id)?.bosses[record.raid.boss];
  return (
    <div className="wild-event-wrap">
      <div className="wild-event wframe" role="dialog" aria-label={title}>
        <div className="titlebar">{title}</div>
        <div className="wild-event-body parchment">
        <p className="wild-event-text">
          {boss ? boss.text : me.foe || foe.foe ? (foe.attacker ? `${foe.name}: atak, gdy tylko Twoja armia wchodzi do ${name}. Nie ma czasu na odwrót.` : `Twoja armia staje przed legowiskiem. ${foe.name} już czeka.`) : me.attacker ? `Twoja armia dociera do ${name}, gdzie czeka ${foe.name}.` : `${foe.name} uderza na ${name}. Twoje wojska stają do obrony.`}
        </p>
        <ul className="wild-event-lines">
          <li>{me.name}: {me.companies.length} kompanii, {me.companies.reduce((a, c) => a + c.men, 0)} żołnierzy, moc ⚔ {formatPower(power(me))}{me.general ? `, gen. ${me.general.name}` : ""}</li>
          <li>{foe.name}: {foe.companies.length} kompanii, {foe.companies.reduce((a, c) => a + c.men, 0)} żołnierzy, {hidden ? "moc nieznana" : <>moc ⚔ {formatPower(power(foe))}</>}{foe.general ? `, gen. ${foe.general.name}` : ""}</li>
        </ul>
        <p className="muted tiny">Czas stoi, dopóki bitwa się nie rozstrzygnie.</p>
        </div>
        <div className="wild-event-buttons">
          <button type="button" className="btn wild-ghost" onClick={onAuto}>Rozstrzygnij od razu</button>
          <button type="button" className="btn" autoFocus onClick={onDeploy}>Rozstaw wojska</button>
        </div>
      </div>
    </div>
  );
}

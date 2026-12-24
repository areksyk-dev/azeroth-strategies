import { useMemo } from "react";
import type { GameData } from "../../core/data/types";
import type { Placement } from "../../core/battle/sim";
import { formatPower, armyPower } from "../../core/battle/profiles";
import type { Engine } from "../../core/sim/engine";
import type { BattleRecord, BattleSideRecord } from "../../core/sim/war";
import { BattleView, type BattleArmy } from "./BattleView";
import { useBattleField } from "./TestBattle";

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
  const field = useBattleField(data, record.city);
  // Keyed by the battle: snapshots of the campaign must not rebuild the armies under the view.
  const [player, enemy] = useMemo(() => record.sides.map((s) => army(data, engine, s)), [record.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = data.world.settlements.find((s) => s.id === record.city)?.name ?? record.city;
  if (!field) return null;
  return (
    <BattleView field={field} title={`Bitwa pod ${name}`} player={player} enemy={enemy}
      edges={[record.sides[0].edge, record.sides[1].edge]} playerAttacks={record.sides[0].attacker} seed={record.seed}
      onFight={onFight} replay={onFight ? undefined : record.deploy ?? []} onClose={onClose} />
  );
}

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
  const [me, foe] = record.sides;
  return (
    <div className="wild-event-wrap">
      <div className="wild-event wframe" role="dialog" aria-label={`Bitwa pod ${name}`}>
        <div className="titlebar">Bitwa pod {name}</div>
        <div className="wild-event-body parchment">
        <p className="wild-event-text">
          {me.foe || foe.foe ? (foe.attacker ? `${foe.name}: atak, gdy tylko Twoja armia wchodzi do ${name}. Nie ma czasu na odwrót.` : `Twoja armia staje przed legowiskiem. ${foe.name} już czeka.`) : me.attacker ? `Twoja armia dociera do ${name}, gdzie czeka ${foe.name}.` : `${foe.name} uderza na ${name}. Twoje wojska stają do obrony.`}
        </p>
        <ul className="wild-event-lines">
          <li>{me.name}: {me.companies.length} kompanii, {me.companies.reduce((a, c) => a + c.men, 0)} żołnierzy, moc ⚔ {formatPower(power(me))}{me.general ? `, gen. ${me.general.name}` : ""}</li>
          <li>{foe.name}: {foe.companies.length} kompanii, {foe.companies.reduce((a, c) => a + c.men, 0)} żołnierzy, moc ⚔ {formatPower(power(foe))}{foe.general ? `, gen. ${foe.general.name}` : ""}</li>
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

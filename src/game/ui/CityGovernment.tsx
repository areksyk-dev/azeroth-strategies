import type { GameData, Id } from "../../core/data/types";
import { citySpecializations, specializationBonus, type CitySpecialization } from "../../core/sim/cityPolicy";
import type { Command, Engine } from "../../core/sim/engine";
import { leaderCareer, leaderEffect, leaderRank } from "../../core/sim/leaders";
import { TotemSection } from "./EarthPanel";
import { CharterSection } from "./EstatesPanel";
import { TrophySection } from "./WarpathPanel";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { HeroPortrait } from "./Portraits";

type GovernorProfile = Parameters<typeof leaderEffect>[0];

export function GovernorPerk({ leader }: { leader: GovernorProfile }) {
  const perk = leaderEffect(leader);
  if (!perk) return null;
  const effects = {
    construction: "tempo budowy", gold: "produkcja złota", training: "tempo szkolenia",
    manpower: "rezerwy wojskowe", engineering: "badania inżynieryjne", magic: "badania magiczne",
    society: "badania społeczne", travel: "tempo marszu", discoveries: "nagrody z odkryć",
    smithing: "wydajność kuźni", growth: "przyrost ludności", deeps: "wydobycie z Głębi",
    glory: "chwała z czynów", rites: "siła rytuałów",
  };
  return <span className="city-perk">{perk.label} · +{Math.round(perk.amount * 100)}% {effects[perk.benefit]}</span>;
}

export function CityGovernment({ data, engine, city, onCommand }: {
  data: GameData; engine: Engine; city: Id; onCommand: (command: Command) => void;
}) {
  const { player, date, cities, factions } = engine.state;
  const state = cities[city];
  const faction = factions[player];
  const governor = engine.governor(city);
  const specialization = state.specialization ?? "balanced";
  const policy = citySpecializations[specialization];
  const candidates = engine.leaderCandidates(player).filter((candidate) => candidate.career !== "scout");
  const rank = governor && leaderRank(governor);
  const updatePolicy = (next: CitySpecialization, automated: boolean) =>
    onCommand({ type: "cityPolicy", faction: player, city, specialization: next, automated });
  return <div className="city-government">
    <section>
      <h3>Specjalizacja osady</h3>
      <label className="city-policy-label">
        Kierunek rozwoju
        <select value={specialization} onChange={(event) => updatePolicy(event.target.value as CitySpecialization, state.automated ?? false)}>
          {Object.entries(citySpecializations).map(([id, option]) => <option key={id} value={id}>{option.name}</option>)}
        </select>
      </label>
      {policy.resources.length > 0 && <p className="city-perk">+{specializationBonus * 100}% do miejscowej produkcji · {
        policy.resources.map((id) => data.content.resources.find((resource) => resource.id === id)?.name ?? id).join(", ")
      }. Premia obejmuje też wyroby z receptur realizowanych w dzielnicy tej specjalizacji.</p>}
      <label className="city-automation">
        <input type="checkbox" checked={state.automated ?? false} onChange={(event) => updatePolicy(specialization, event.target.checked)} />
        Automatyczna rozbudowa
      </label>
      <p className="muted">Raz w miesiącu osada może zlecić budowę mieszkań lub rozwój specjalizacji. Korzysta ze skarbca i wolnych budowniczych.</p>
    </section>
    <CharterSection data={data} engine={engine} city={city} onCommand={onCommand} />
    <TrophySection data={data} engine={engine} city={city} onCommand={onCommand} />
    <TotemSection data={data} engine={engine} city={city} onCommand={onCommand} />
    <section>
      <h3>Gubernator</h3>
      {governor && rank ? <div className="city-governor-current">
        <HeroPortrait leader={governor} year={date.year} />
        <div><b>{governor.name} · poz. {rank.level}</b>
          <GovernorPerk leader={governor} />
          {rank.next && <label>Doświadczenie {rank.xp} / {rank.next} PD
            <progress max={rank.next} value={rank.xp} />
          </label>}
        </div>
        <button className="city-button" type="button" onClick={() => onCommand({ type: "assignGovernor", faction: player, city, leader: null })}>Odwołaj</button>
      </div> : <p className="muted">Stanowisko jest wolne. Wybierz bohatera lub zatrudnij kandydata.</p>}
      <div className="city-governor-list">
        {faction.leaders.filter((leader) => leader.id !== governor?.id && leaderCareer(leader) !== "scout").map((leader) => {
          const check = engine.canAssignGovernor(player, city, leader.id);
          return <div className="city-candidate" key={leader.id}>
            <HeroPortrait leader={leader} year={date.year} />
            <div><b>{leader.name}</b><GovernorPerk leader={leader} /></div>
            <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
              onClick={() => onCommand({ type: "assignGovernor", faction: player, city, leader: leader.id })}>Mianuj</button>
          </div>;
        })}
        {candidates.map((candidate) => {
          const check = engine.canHire(player, candidate.key);
          return <div className="city-candidate" key={candidate.key}>
            <HeroPortrait leader={candidate} candidate={candidate.key} year={date.year} />
            <div><b>{candidate.name}</b><GovernorPerk leader={candidate} /><Cost bag={candidate.cost} data={data} have={faction.resources} /></div>
            <button type="button" className="city-button" disabled={!check.ok} title={check.reason}
              onClick={() => onCommand({ type: "hire", faction: player, candidate: candidate.key, govern: city })}>Zatrudnij</button>
          </div>;
        })}
      </div>
      {!candidates.length && !governor && <p className="muted"><Icon name="people" /> Nowi kandydaci mogą pojawić się wraz z początkiem kolejnego kwartału.</p>}
    </section>
  </div>;
}

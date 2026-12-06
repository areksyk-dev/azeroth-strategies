import type { GameData } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { councilSeats, leaderCareer, leaderEffect, leaderRank, type LeaderCareer } from "../../core/sim/leaders";
import type { Leader } from "../../core/sim/state";
import { Cost } from "./hud";
import { Icon } from "./Icon";

const careers: Record<LeaderCareer, { name: string; icon: string; office: string }> = {
  scout: { name: "Przywódca zwiadowców", icon: "compass", office: "w oddziale zwiadowców" },
  marshal: { name: "Generał", icon: "sword", office: "Marszałek królestwa" },
  steward: { name: "Zarządca", icon: "coins", office: "Kanclerz gospodarki" },
  scholar: { name: "Uczony", icon: "book", office: "Mistrz badań" },
};

const portraitOrder = [
  "bolvar_fordragon", "khadgar", "varian_wrynn", "mathias_shaw",
  "gryan_stoutmantle", "jaina_proudmoore", "althea_ebonlocke",
];

function HeroPortrait({ candidate, icon }: { candidate?: string; icon: string }) {
  const index = portraitOrder.indexOf(candidate ?? "");
  if (index < 0) return <Icon name={icon} size={19} />;
  return <span className="leadership-portrait" aria-hidden="true" style={{
    backgroundImage: `url(${import.meta.env.BASE_URL}art/epic-leader-portraits.png)`,
    backgroundPosition: `${(index % 4) * 100 / 3}% ${Math.floor(index / 4) * 100}%`,
  }} />;
}

const benefitNames = {
  travel: "tempo podróży zwiadowców",
  discoveries: "nagrody za odkrycia",
  training: "tempo werbunku",
  manpower: "miesięczny dopływ rezerw",
  gold: "produkcja złota",
  construction: "tempo budowy",
  magic: "dochód badań Magic",
  engineering: "dochód badań Engineering",
  society: "dochód badań Social Development",
};

function Trait({ leader }: { leader: Pick<Leader, "xp" | "trait" | "rarity"> }) {
  const effect = leaderEffect(leader);
  return effect ? <p><b>{effect.label}</b> · +{Math.round(effect.amount * 100)}% {benefitNames[effect.benefit]}</p> : null;
}

export function LeadershipPanel({ data, engine, politics, onCommand, onOpen, onClose }: {
  data: GameData;
  engine: Engine;
  politics: boolean;
  onCommand: (command: Command) => void;
  onOpen: (politics: boolean) => void;
  onClose: () => void;
}) {
  const faction = engine.state.factions[engine.state.player];
  const candidates = engine.leaderCandidates(faction.id);
  return <aside className="leadership-panel wframe" aria-label="Bohaterowie i rada">
    <header className="titlebar leadership-head">
      <Icon name="crown" size={18} />
      <h2>{politics ? "Polityka królestwa" : "Bohaterowie"}</h2>
      <button type="button" className="x" aria-label="Zamknij panel przywódców" onClick={onClose}><Icon name="close" size={14} /></button>
    </header>
    <nav className="city-tabs" aria-label="Bohaterowie i polityka">
      <button type="button" aria-pressed={!politics} onClick={() => onOpen(false)}><Icon name="helm" size={16} /> Bohaterowie</button>
      <button type="button" aria-pressed={politics} onClick={() => onOpen(true)}><Icon name="crown" size={16} /> Rada królestwa</button>
    </nav>
    <div className="leadership-body">
      {politics ? <section className="leadership-section">
        <h3>Stanowiska rady</h3>
        <div className="leadership-grid">
          {councilSeats.map((seat) => {
            const role = careers[seat];
            const seated = engine.councillor(faction.id, seat);
            return <article className="leadership-card parchment" key={seat}>
              <h4><HeroPortrait candidate={seated?.candidate} icon={role.icon} /> {role.office}</h4>
              <select aria-label={role.office} value={seated?.id ?? ""} onChange={(event) => onCommand({
                type: "appoint", faction: faction.id, seat, leader: event.currentTarget.value ? Number(event.currentTarget.value) : null,
              })}>
                <option value="">Wakat</option>
                {faction.leaders.filter((leader) => leaderCareer(leader) === seat).map((leader) => (
                  <option value={leader.id} key={leader.id}>{leader.name} · poz. {leaderRank(leader).level}</option>
                ))}
              </select>
              {seated && <Trait leader={seated} />}
            </article>;
          })}
        </div>
      </section> : <>
        <section className="leadership-section">
          <h3>Zatrudnieni bohaterowie</h3>
          <div className="leadership-grid">
            {faction.leaders.map((leader) => {
              const career = leaderCareer(leader);
              const role = careers[career];
              const rank = leaderRank(leader);
              const unit = engine.unitsOf(faction.id).find((item) => item.leader === leader.id);
              const project = faction.projects.some((item) => item.leader === leader.id);
              const council = career !== "scout" && engine.councillor(faction.id, career)?.id === leader.id;
              const recruit = career === "scout" && !unit && !project ? engine.canRecruit(faction.id, "scout", leader.id) : undefined;
              return <article className="leadership-card parchment" key={leader.id}>
                <h4><HeroPortrait candidate={leader.candidate} icon={role.icon} /> {leader.name}</h4>
                <p>{role.name} · Poziom {rank.level}{leader.rarity === "epic" && " · Epicki"}</p>
                <Trait leader={leader} />
                <p>{unit ? unit.name : project ? "Oddział w werbunku" : council ? role.office : "Bez przydziału"}</p>
                {rank.next !== undefined
                  ? <progress aria-label={`Doświadczenie · ${leader.name}`} value={rank.xp} max={rank.next} title={`${rank.xp} / ${rank.next} PD`} />
                  : <p>Maksymalny poziom</p>}
                {recruit && <>
                  <Cost bag={data.content.rules.scout.cost} data={data} have={faction.resources} />
                  <button type="button" className="city-button" disabled={!recruit.ok}
                    onClick={() => onCommand({ type: "scout", faction: faction.id, leader: leader.id })}>Zwerbuj oddział</button>
                  {!recruit.ok && <small>{recruit.reason}</small>}
                </>}
              </article>;
            })}
          </div>
        </section>
        <section className="leadership-section">
          <h3>Kandydaci do zatrudnienia</h3>
          <div className="leadership-grid">
            {candidates.map((candidate) => {
              const role = careers[candidate.career];
              const hire = engine.canHire(faction.id, candidate.key);
              return <article className="leadership-card parchment" key={candidate.key}>
                <h4><HeroPortrait candidate={candidate.key} icon={role.icon} /> {candidate.name}</h4>
                <p>{role.name} · Poziom {leaderRank(candidate).level}{candidate.rarity === "epic" && " · Epicki"}</p>
                <Trait leader={candidate} />
                <p>{candidate.career === "scout" ? "Działa " + role.office : "Stanowisko: " + role.office}</p>
                <Cost bag={candidate.cost} data={data} have={faction.resources} />
                <button type="button" className="city-button" aria-label={`Zatrudnij ${candidate.name}`} disabled={!hire.ok}
                  onClick={() => onCommand({ type: "hire", faction: faction.id, candidate: candidate.key })}>Zatrudnij</button>
                {!hire.ok && <small>{hire.reason}</small>}
              </article>;
            })}
          </div>
          {!candidates.length && <p>Wszyscy kandydaci służą już królestwu.</p>}
        </section>
      </>}
    </div>
  </aside>;
}

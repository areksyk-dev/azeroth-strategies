import { useState, type CSSProperties, type ReactNode } from "react";
import { HUMAN, type RaceDef } from "../../core/data/races";
import type { FactionDef, GameData } from "../../core/data/types";
import { realmNames, type RealmName } from "../../core/data/governments";
import { Icon } from "./Icon";
import { HordeCrest } from "./hordeArt";
import { racePicture } from "./raceArt";
import { bonusText } from "./RaceSection";

export interface Seat { race: RaceDef; faction: FactionDef }

/** One seat per race that has a full set of its own and a capital in this world. */
export function playableSeats({ content, scenario }: GameData): Seat[] {
  return (content.races ?? []).flatMap((race) => {
    const own = scenario.factions.filter((f) => f.playable && (f.race ?? HUMAN) === race.id);
    const faction = own.find((f) => f.id === scenario.playerFaction) ?? own.find((f) => f.id === scenario.originalPlayer) ?? own[0];
    return faction ? [{ race, faction }] : [];
  });
}

function Crest({ race }: { race: RaceDef }) {
  const dwarf = race.id === "dwarf";
  const url = racePicture(race.id, "scenes", "start");
  if (url) return <img className="start-crest" src={url} alt="" />;
  if (race.id === "orc" || race.id === "tauren" || race.id === "troll") return <span className="start-crest"><HordeCrest race={race.id} /></span>;
  return <svg viewBox="0 0 320 150" aria-hidden="true" preserveAspectRatio="xMidYMid slice" className="start-crest">
    <defs><linearGradient id={`sky-${race.id}`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor={dwarf ? "#1d2430" : "#31507c"} /><stop offset="1" stopColor={dwarf ? "#7a4526" : "#d8b27a"} />
    </linearGradient></defs>
    <rect width="320" height="150" fill={`url(#sky-${race.id})`} />
    {dwarf ? <>
      <path d="M0 150 40 70l26 22 46-74 40 48 26-34 44 66 30-22 68 74Z" fill="#2a2827" />
      <path d="M112 18l22 27-14-3-8 10-10-14-10 6ZM178 32l18 27-12-2-8 6-10-18Z" fill="#e4e6e4" opacity=".85" />
      <path d="M132 150v-38q0-26 28-26t28 26v38Z" fill="#120d0b" /><path d="M140 150v-36q0-20 20-20t20 20v36Z" fill="#e98a34" opacity=".85" />
      <path d="M126 150v-40q0-32 34-32t34 32v40" fill="none" stroke="#c9a15a" strokeWidth="3" />
    </> : <>
      <path d="M0 150V108q70-26 150-10t170-6v58Z" fill="#5d7a46" />
      <path d="M104 118V62h12V50h10v12h12V38l12-16 12 16v24h12V50h10v12h12v56Z" fill="#d9d3c4" /><path d="m150 22 12 16h-24Zm-40 28 6-10 6 10Zm70 0 6-10 6 10Z" fill="#33588f" />
      <path d="M0 150v-18q90-14 160-2t160-6v26Z" fill="#c2a552" />
    </>}
  </svg>;
}

function Segment({ title, tone, children }: { title: string; tone?: "good" | "bad"; children: ReactNode }) {
  return <span className="start-seg" data-tone={tone}><span className="start-seg-title">{title}</span>{children}</span>;
}

/** Bonuses as large chips, the number first so the cards compare at a glance. */
function Chips({ items }: { items: { text: string }[] }) {
  return <span className="start-chips">{items.map(({ text }) => {
    const cut = text.indexOf(" ");
    return <span key={text} className="start-chip"><b>{text.slice(0, cut)}</b> {text.slice(cut + 1)}</span>;
  })}</span>;
}

/** "Wybierz rasę": the first thing a new campaign asks. */
export function StartScreen({ data, onStart, onContinue }: { data: GameData; onStart: (faction: string, place?: string, realm?: RealmName) => void; onContinue?: () => void }) {
  const seats = playableSeats(data);
  const [chosen, setChosen] = useState(seats[0]?.faction.id);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const seat = seats.find((s) => s.faction.id === chosen)?.faction;
  const placeOf = (faction: FactionDef) => places[faction.id] ?? faction.capital;
  const governments = data.scenario.realmNames ? data.content.governments : undefined;
  const [government, setGovernment] = useState(governments?.governments[0].id ?? "");
  const [roll, setRoll] = useState(() => Math.floor(Math.random() * 1000));
  const realmOf = (faction: FactionDef) => {
    const names = governments && realmNames(governments, faction, government);
    return names?.[roll % names.length];
  };
  const begin = (faction: FactionDef) => onStart(faction.id, faction.startChoices && placeOf(faction), realmOf(faction));
  return <main className="start-screen">
    <header><h1>Wybierz rasę</h1><p>Każda ma własne budynki, wojska, bohaterów i badania. W trakcie kampanii nie można jej zmienić.</p></header>
    <div className="start-races" role="radiogroup" aria-label="Rasa">
      {seats.map(({ race, faction }) => {
        const bonuses = race.traits.flatMap((t) => t.bonuses).map((bonus) => bonusText(data.content, bonus));
        const terrain = race.terrain;
        const lands = (ids: string[]) => ids.map((id) => data.content.terrains.find((t) => t.id === id)?.name.toLocaleLowerCase("pl") ?? id).join(", ");
        return <button type="button" role="radio" aria-checked={chosen === faction.id} className="start-race wframe" key={race.id}
          style={{ "--race": race.color } as CSSProperties} onClick={() => setChosen(faction.id)} onDoubleClick={() => begin(faction)}>
          <span className="start-banner">
            <Crest race={race} />
            <span className="start-title">
              <span className="start-race-name">{race.name}</span>
              <span className="start-race-seat">{faction.name} · początek: {data.world.settlements.find((s) => s.region === placeOf(faction))?.name}</span>
            </span>
            {chosen === faction.id && <span className="start-chosen">Wybrana</span>}
          </span>
          <span className="start-seg start-intro"><b>{race.tagline}</b><span>{race.description}</span></span>
          <Segment title="Co ich wyróżnia">
            <span className="start-points">{race.highlights.map((h) => <span key={h}>{h}</span>)}</span>
          </Segment>
          <Segment title="Mocne strony" tone="good"><Chips items={bonuses.filter((x) => x.good)} /></Segment>
          <Segment title="Słabe strony" tone="bad"><Chips items={bonuses.filter((x) => !x.good)} /></Segment>
          {terrain && <Segment title="Teren">
            <span className="start-land" data-tone="good"><b>+{Math.round(terrain.bonus * 100)}% produkcji</b><span>{lands(terrain.favoured)}</span></span>
            <span className="start-land" data-tone="bad"><b>−{Math.round(terrain.penalty * 100)}% produkcji</b><span>{lands(terrain.poor)}</span></span>
          </Segment>}
        </button>;
      })}
    </div>
    {seat?.startChoices && <div className="start-places" role="radiogroup" aria-label="Miejsce startu">
      <h2>Gdzie zaczynasz?</h2>
      {seat.startChoices.map((c) => <button type="button" role="radio" aria-checked={placeOf(seat) === c.region} className="start-place wframe" key={c.region}
        onClick={() => setPlaces({ ...places, [seat.id]: c.region })}>
        <b>{c.name}</b><span className="start-difficulty" data-level={c.difficulty}>{c.difficulty}</span><span>{c.blurb}</span>
      </button>)}
    </div>}
    {seat && governments && <>
      <div className="start-places" role="radiogroup" aria-label="Ustrój">
        <h2>Jaki ustrój?</h2>
        {governments.governments.map((g) => <button type="button" role="radio" aria-checked={government === g.id} className="start-place wframe" key={g.id}
          onClick={() => setGovernment(g.id)}>
          <b>{g.name}</b><span>{g.desc}</span><Chips items={g.bonuses.map((b) => bonusText(data.content, b))} />
        </button>)}
      </div>
      <p className="start-realm">Twoje państwo: <b>{realmOf(seat)?.name}</b>{" "}
        <button type="button" className="btn" onClick={() => setRoll(Math.floor(Math.random() * 1000))}>Inna nazwa</button>
      </p>
    </>}
    <footer>
      <button type="button" className="btn start-go" disabled={!chosen} onClick={() => seat && begin(seat)}><Icon name="flag" size={17} /> Rozpocznij kampanię</button>
      {onContinue && <button type="button" className="btn" onClick={onContinue}>Wczytaj ostatni szybki zapis</button>}
    </footer>
  </main>;
}

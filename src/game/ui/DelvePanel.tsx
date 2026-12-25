import { useState } from "react";
import { difficultyOf, DIFFICULTY, HERO_ROLES, PARTY, PARTY_SIZE, RARITIES, SKILLS, SLOTS, STATS, type GearDef, type HeroRole, type Rarity, type Skill, type Slot, type Stat } from "../../core/data/delves";
import type { GameData, Id } from "../../core/data/types";
import type { DungeonDef } from "../../core/data/wilds";
import { ROLE_NAMES, xpToNext } from "../../core/sim/delves";
import type { Command, Engine } from "../../core/sim/engine";
import type { DelveRun, Hero, Unit } from "../../core/sim/state";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { HeroPortrait } from "./Portraits";
import { chanceWord, StoryWindow } from "./StoryWindow";
import "./delve-panel.css";

type Send = (c: Command) => void;
type DelveView = "parties" | "dungeons" | "armoury" | "hire";

export const STAT_NAMES: Record<Stat, string> = { might: "Siła", armor: "Pancerz", vigor: "Wytrzymałość", mending: "Leczenie", cunning: "Spryt", lore: "Wiedza" };
const SKILL_NAMES: Record<Skill, string> = { fight: "walka", guard: "obrona", mend: "leczenie", sneak: "skradanie", lore: "wiedza" };
const SLOT_NAMES: Record<Slot, string> = { weapon: "Broń", offhand: "Druga ręka", head: "Głowa", chest: "Tors", hands: "Dłonie", legs: "Nogi", amulet: "Amulet", ring: "Pierścień", charm: "Talizman" };
const RARITY_NAMES: Record<Rarity, string> = { common: "pospolity", uncommon: "niezwykły", rare: "rzadki", epic: "epicki", legendary: "legendarny" };
const ROLE_ICONS: Record<HeroRole, string> = { tank: "shield", healer: "heart", dps: "sword" };
const CLASS_ICONS: Record<Id, string> = { warrior: "sword", paladin: "hammer", hunter: "bow", rogue: "dagger", priest: "sun", shaman: "bolt", mage: "snow", warlock: "flame", druid: "paw" };
/** Kinds of dungeons, as the player reads them. */
const PLACE_NAMES: Record<Id, string> = { cave: "jaskinie", keep: "twierdze", arcane: "miejsca magii", crypt: "krypty", temple: "świątynie", wild: "dzikie ostępy", water: "wody", fire: "ogień", cult: "siedziby kultów", machine: "maszyny", mine: "kopalnie" };
const percent = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(Math.round(x * 100))}%`;
const SLOT_ICONS: Record<Slot, string> = { weapon: "sword", offhand: "shield", head: "helm", chest: "mail", hands: "glove", legs: "boot", amulet: "amulet", ring: "ring", charm: "crystal" };
/** Slots without an item stay grey. */
const EMPTY = "#8d8375";
const RARITY_COLORS: Record<Rarity, string> = { common: "#d9d2c3", uncommon: "#7fc46b", rare: "#6aa9e6", epic: "#c58ae8", legendary: "#f0a040" };

const dayWord = (n: number) => `${n} ${n === 1 ? "dzień" : "dni"}`;
const people = (n: number) => `${n} z ${PARTY_SIZE} osób`;
const total = (i?: GearDef) => (i ? Object.values(i.stats).reduce((a, v) => a + v, 0) : 0);
const statLine = (stats: Partial<Record<Stat, number>>) => STATS.filter((s) => stats[s]).map((s) => `${STAT_NAMES[s]} +${stats[s]}`).join(", ");
const chance = (x: number) => `${Math.round(x * 100)}% (${chanceWord(x)})`;

/** What a party is doing, in one line. */
export function partyStatus(engine: Engine, u: Unit): string {
  const run = engine.delves.run(u.faction, u.id);
  const d = run && engine.delves.dungeon(run.dungeon);
  if (run && d) {
    if (run.phase === "travel") return `w drodze do dungeonu ${d.name} (${dayWord(engine.travelDaysRemaining(u))})`;
    return run.story ? `${d.name}: czeka na decyzję` : `${d.name}: wydarzenie ${run.step} z ${d.stories}, kondycja ${run.condition}%`;
  }
  if (u.rest) return `leczy rany jeszcze ${dayWord(u.rest)}`;
  const lacks = engine.delves.missing(u.faction, u.id);
  if (lacks.length) return `brakuje: ${lacks.map((r) => ROLE_NAMES[r]).join(", ")}`;
  const to = u.route.at(-1) ?? u.leg?.to;
  const place = engine.world.settlements.find((s) => s.id === (to ?? u.at))?.name ?? "";
  return to ? `w drodze: ${place} (${dayWord(engine.travelDaysRemaining(u))})` : `gotowa, postój: ${place}`;
}

export function DelvePanel({ data, engine, onCommand, onClose, onFocusUnit, onFocusCity, onOpenHeroes }: {
  data: GameData; engine: Engine; onCommand: Send; onClose: () => void;
  onFocusUnit: (id: number) => void; onFocusCity: (id: Id) => void; onOpenHeroes: () => void;
}) {
  const [view, setView] = useState<DelveView>("parties");
  const [heroId, setHeroId] = useState<number | null>(null);
  const me = engine.state.player;
  const own = engine.delves.of(me);
  const hero = heroId === null ? undefined : engine.delves.hero(me, heroId);
  const tabs: { id: DelveView; name: string; icon: string; count?: number }[] = [
    { id: "parties", name: "Drużyny", icon: "people" },
    { id: "dungeons", name: "Dungeony", icon: "gate", count: engine.delves.found(me).length },
    { id: "armoury", name: "Zbrojownia", icon: "mail", count: Object.values(own?.spare ?? {}).reduce((a, n) => a + n, 0) },
    { id: "hire", name: "Werbunek", icon: "coins", count: own?.offers.length },
  ];
  return (
    <aside className="leadership-panel delve-panel wframe" aria-label="Wyprawy do dungeonów">
      <header className="titlebar leadership-head">
        <Icon name="gate" size={18} />
        <h2>Wyprawy do dungeonów</h2>
        <button type="button" className="x" aria-label="Zamknij panel wypraw" onClick={onClose}><Icon name="close" size={14} /></button>
      </header>
      <nav className="city-tabs" aria-label="Części panelu wypraw">
        {tabs.map((t) => (
          <button key={t.id} type="button" aria-pressed={view === t.id} onClick={() => { setView(t.id); setHeroId(null); }}>
            <Icon name={t.icon} size={16} /> {t.name}{t.count !== undefined && <span className="delve-count">{t.count}</span>}
          </button>
        ))}
      </nav>
      <div className="leadership-body">
        {!own ? <p className="muted">Ten świat nie ma dungeonów.</p>
          : view === "parties" ? (hero
            ? <HeroSheet key={hero.id} engine={engine} hero={hero} onCommand={onCommand} onBack={() => setHeroId(null)} />
            : <Parties data={data} engine={engine} onCommand={onCommand} onHero={setHeroId} onHire={() => setView("hire")} onFocusUnit={onFocusUnit} onOpenHeroes={onOpenHeroes} />)
          : view === "dungeons" ? <Dungeons engine={engine} onCommand={onCommand} onFocusCity={onFocusCity} />
          : view === "armoury" ? <Armoury engine={engine} />
          : <Hiring data={data} engine={engine} onCommand={onCommand} />}
      </div>
    </aside>
  );
}

// ------------------------------------------------------------- parties

function Face({ engine, hero, big }: { engine: Engine; hero: Hero; big?: boolean }) {
  const leader = hero.leader === undefined ? undefined : engine.state.factions[engine.state.player].leaders.find((l) => l.id === hero.leader);
  return leader
    ? <HeroPortrait leader={leader} year={engine.state.date.year} className={big ? "delve-face big" : "delve-face"} />
    : <span className={`delve-face${big ? " big" : ""}`}><ClassIcon engine={engine} hero={hero} size={big ? 40 : 28} /></span>;
}

function ClassIcon({ engine, hero, size }: { engine: Engine; hero: Hero; size: number }) {
  const c = engine.delves.classOf(hero);
  return <Icon name={CLASS_ICONS[c?.id ?? ""] ?? ROLE_ICONS[hero.role]} size={size} color={c?.color ?? "#f1d290"} />;
}

/** What the class gives the party and what it costs. */
function ClassNotes({ engine, hero }: { engine: Engine; hero: Hero }) {
  const c = engine.delves.classOf(hero), rules = engine.delves.def!.rules;
  if (!c) return null;
  return (
    <div className="delve-class">
      <p>{c.description}</p>
      <p><b>{c.perk.name}.</b> {c.perk.text}</p>
      <p className="up"><b>Mocne strony:</b> {c.strong.map((s) => SKILL_NAMES[s]).join(" i ")} drużyny +{Math.round(rules.classEdge * 100)}%. Rodzaj dungeonu „{PLACE_NAMES[c.home]}”: szanse +{Math.round(rules.placeEdge * 100)} pkt proc.</p>
      <p className="down"><b>Słabe strony:</b> {c.weak.map((s) => SKILL_NAMES[s]).join(" i ")} drużyny −{Math.round(rules.classEdge * 100)}%. Rodzaj dungeonu „{PLACE_NAMES[c.dread]}”: szanse −{Math.round(rules.placeEdge * 100)} pkt proc.</p>
    </div>
  );
}

function Parties({ data, engine, onCommand, onHero, onHire, onFocusUnit, onOpenHeroes }: { data: GameData; engine: Engine; onCommand: Send; onHero: (id: number) => void; onHire: () => void; onFocusUnit: (id: number) => void; onOpenHeroes: () => void }) {
  const me = engine.state.player;
  const parties = engine.unitsOf(me).filter((u) => u.kind === "scout");
  const reserve = engine.delves.of(me)!.heroes.filter((h) => h.unit === undefined);
  const raise = engine.canRecruit(me, "scout");
  return <>
    <p className="delve-note">Drużyna rusza w drogę tylko w pełnym składzie: obrońca, uzdrowiciel i trzech napastników. Dotyczy to też rozpoznania miast.</p>
    {!parties.length && <p className="muted">Nie masz jeszcze żadnej drużyny zwiadowców.</p>}
    {parties.map((u) => <PartyCard key={u.id} engine={engine} unit={u} onCommand={onCommand} onHero={onHero} onHire={onHire} onFocus={() => onFocusUnit(u.id)} />)}
    <section className="leadership-section">
      <h3>Rezerwa ({reserve.length})</h3>
      {reserve.length ? <div className="delve-members">
        {reserve.map((h) => <HeroTile key={h.id} engine={engine} hero={h} onOpen={() => onHero(h.id)}>
          <Assign engine={engine} hero={h} onCommand={onCommand} />
        </HeroTile>)}
      </div> : <p className="muted">Nikt nie czeka na miejsce w drużynie. Nowych ludzi zatrudnisz w zakładce Werbunek albo spotkasz w dungeonach.</p>}
    </section>
    <section className="leadership-section delve-raise">
      <button type="button" className="btn" disabled={!raise.ok} title={raise.reason} onClick={() => onCommand({ type: "scout", faction: me })}>Utwórz kolejną drużynę</button>
      {!engine.freeLeader(me) && <button type="button" className="delve-small" onClick={onOpenHeroes}>Zatrudnij kapitana</button>}
      <span className="tiny">{raise.ok ? <Cost bag={data.content.rules.scout.cost} data={data} /> : raise.reason}{" "}Nowa drużyna ma na start samego kapitana, resztę trzeba zebrać.</span>
    </section>
  </>;
}

/** Moves a scout between the parties and the reserve. */
function Assign({ engine, hero, onCommand }: { engine: Engine; hero: Hero; onCommand: Send }) {
  const me = engine.state.player;
  const parties = engine.unitsOf(me).filter((u) => u.kind === "scout");
  if (hero.leader !== undefined) return <span className="tiny muted">Kapitan, zostaje ze swoją drużyną</span>;
  if (hero.unit !== undefined) {
    const r = engine.delves.canAssign(me, hero.id, null);
    return <button type="button" className="delve-small" disabled={!r.ok} title={r.reason} onClick={() => onCommand({ type: "assignHero", faction: me, hero: hero.id, unit: null })}>Do rezerwy</button>;
  }
  const open = parties.map((u) => ({ u, r: engine.delves.canAssign(me, hero.id, u.id) }));
  const free = open.filter((o) => o.r.ok);
  if (!free.length) return <span className="tiny muted">{open[0]?.r.reason ?? "Brak drużyny"}</span>;
  return <>{free.map(({ u }) => <button key={u.id} type="button" className="delve-small" onClick={() => onCommand({ type: "assignHero", faction: me, hero: hero.id, unit: u.id })}>Przydziel: {u.name}</button>)}</>;
}

function HeroTile({ engine, hero, onOpen, children }: { engine: Engine; hero: Hero; onOpen?: () => void; children?: React.ReactNode }) {
  const spec = engine.delves.specById.get(hero.spec), heroClass = engine.delves.classOf(hero), race = engine.delves.raceById.get(hero.race ?? "");
  const cap = engine.delves.def!.rules.maxLevel;
  const need = xpToNext(hero.level);
  const upgrades = SLOTS.filter((s) => betterSpare(engine, hero, s)).length;
  return (
    <article className="delve-member parchment">
      <button type="button" className="delve-open" onClick={onOpen} disabled={!onOpen} title={onOpen ? "Pokaż postać i ekwipunek" : undefined}>
        <Face engine={engine} hero={hero} />
        <span><b>{hero.name}</b><strong>{heroClass?.name}</strong><small>{ROLE_NAMES[hero.role]} · {race?.name}</small></span>
      </button>
      <p className="delve-perk" title={heroClass?.perk.text}><b>{heroClass?.perk.name}</b> · {spec?.name}</p>
      {!onOpen && <ClassNotes engine={engine} hero={hero} />}
      <div className="delve-level">
        <span>Poziom {hero.level}</span><span title="Suma statystyk postaci i ekwipunku">siła postaci {engine.delves.heroPower(hero)}</span>
      </div>
      {hero.level < cap && <progress max={need} value={hero.xp} title={`Doświadczenie: ${hero.xp} z ${need}`} />}
      <div className="delve-dots" aria-label="Ekwipunek">
        {SLOTS.map((s) => {
          const item = engine.delves.itemById.get(hero.gear[s] ?? "");
          return <span key={s} className={item ? `gear-slot ${item.rarity}` : "gear-slot none"} title={item ? `${SLOT_NAMES[s]}: ${item.name} (${statLine(item.stats)})` : `${SLOT_NAMES[s]}: puste`}>
            <Icon name={SLOT_ICONS[s]} size={13} flat color={item ? RARITY_COLORS[item.rarity] : EMPTY} />
          </span>;
        })}
      </div>
      {upgrades > 0 && onOpen && <span className="delve-upgrade">Lepszy sprzęt w zbrojowni: {upgrades}</span>}
      {children && <div className="delve-actions">{children}</div>}
    </article>
  );
}

const betterSpare = (engine: Engine, hero: Hero, slot: Slot) => {
  const worn = total(engine.delves.itemById.get(hero.gear[slot] ?? ""));
  return Object.keys(engine.delves.spareItems(engine.state.player)).some((id) => {
    const i = engine.delves.itemById.get(id);
    return i?.slot === slot && i.role === hero.role && total(i) > worn;
  });
};

function PartyCard({ engine, unit, onCommand, onHero, onHire, onFocus }: { engine: Engine; unit: Unit; onCommand: Send; onHero: (id: number) => void; onHire: () => void; onFocus: () => void }) {
  const me = engine.state.player;
  const party = engine.delves.party(me, unit.id);
  const missing = engine.delves.missing(me, unit.id);
  const run = engine.delves.run(me, unit.id);
  const skills = engine.delves.skills(party);
  const better = party.some((h) => SLOTS.some((s) => betterSpare(engine, h, s)));
  const level = party.length ? Math.round(party.reduce((a, h) => a + h.level, 0) / party.length) : 1;
  return (
    <section className="leadership-section delve-party">
      <h3><button type="button" className="delve-name" onClick={onFocus} title="Pokaż na mapie">{unit.name}</button> <small>{people(party.length)} · średni poziom {level} · {partyStatus(engine, unit)}</small></h3>
      {run && <RunLine engine={engine} run={run} onCommand={onCommand} />}
      <div className="delve-members">
        {party.map((h) => <HeroTile key={h.id} engine={engine} hero={h} onOpen={() => onHero(h.id)}><Assign engine={engine} hero={h} onCommand={onCommand} /></HeroTile>)}
        {missing.map((role, i) => (
          <button key={`${role}${i}`} type="button" className="delve-free" onClick={onHire}>
            <Icon name={ROLE_ICONS[role]} size={24} color="#b9a27a" /><b>Wolne miejsce: {ROLE_NAMES[role]}</b><small>Zatrudnij w zakładce Werbunek</small>
          </button>
        ))}
      </div>
      <div className="delve-party-foot">
        <span className="tiny">{SKILLS.map((s) => {
          const edge = engine.delves.classEdge(party, s);
          return <span key={s} className="delve-skill">{SKILL_NAMES[s]} <b>{Math.round(skills[s])}</b>{edge !== 0 && <i className={edge > 0 ? "good" : "bad"} title="Wpływ klas w drużynie"> ({percent(edge)})</i>}</span>;
        })}</span>
        <button type="button" className="delve-small" disabled={!better} title={better ? undefined : "Nic lepszego nie leży w zbrojowni."} onClick={() => onCommand({ type: "equipParty", faction: me, unit: unit.id })}>Załóż najlepszy sprzęt</button>
      </div>
    </section>
  );
}

function RunLine({ engine, run, onCommand }: { engine: Engine; run: DelveRun; onCommand: Send }) {
  const d = engine.delves.dungeon(run.dungeon);
  if (!d) return null;
  return (
    <div className="delve-run">
      <Condition value={run.condition} />
      <AutoToggle engine={engine} run={run} onCommand={onCommand} />
      {run.log.length > 0 && <ol className="tiny">{run.log.map((l, i) => <li key={i} className={l.success ? "good" : "bad"}>{l.title}: {l.success ? "udane" : "nieudane"}</li>)}</ol>}
    </div>
  );
}

function Condition({ value }: { value: number }) {
  return <div className="delve-condition"><span>Kondycja drużyny</span><progress max={100} value={value} /><b>{value}%</b></div>;
}

function AutoToggle({ engine, run, onCommand }: { engine: Engine; run: DelveRun; onCommand: Send }) {
  return <label className="delve-auto"><input type="checkbox" checked={!!run.auto} onChange={(e) => onCommand({ type: "delveAuto", faction: engine.state.player, unit: run.unit, auto: e.currentTarget.checked })} /> Kapitan decyduje sam</label>;
}

// ------------------------------------------------------------- one scout

function HeroSheet({ engine, hero, onCommand, onBack }: { engine: Engine; hero: Hero; onCommand: Send; onBack: () => void }) {
  const [slot, setSlot] = useState<Slot>(() => SLOTS.find((s) => betterSpare(engine, hero, s)) ?? "weapon");
  const me = engine.state.player;
  const spec = engine.delves.specById.get(hero.spec);
  const stats = engine.delves.heroStats(hero);
  const worn = engine.delves.itemById.get(hero.gear[slot] ?? "");
  const spare = engine.delves.spareItems(me);
  const fits = Object.keys(spare).map((id) => engine.delves.itemById.get(id)).filter((i): i is GearDef => i?.slot === slot && i.role === hero.role).sort((a, b) => total(b) - total(a));
  const need = xpToNext(hero.level), cap = engine.delves.def!.rules.maxLevel;
  const equip = (item: Id | null) => onCommand({ type: "equipHero", faction: me, hero: hero.id, slot, item });
  return <>
    <button type="button" className="delve-small" onClick={onBack}>Wróć do drużyn</button>
    <div className="delve-sheet">
      <section className="parchment delve-doll">
        <header><Face engine={engine} hero={hero} big /><div><h3>{hero.name}</h3><p>{engine.delves.classOf(hero)?.name} · {spec?.name}</p><p>{ROLE_NAMES[hero.role]} · {engine.delves.raceById.get(hero.race ?? "")?.name}</p><p>Poziom {hero.level}{hero.level < cap ? ` · doświadczenie ${hero.xp} z ${need}` : " (najwyższy)"}</p></div></header>
        {hero.level < cap && <progress max={need} value={hero.xp} />}
        <ClassNotes engine={engine} hero={hero} />
        <dl>{STATS.map((s) => <div key={s}><dt>{STAT_NAMES[s]}</dt><dd>{stats[s]}</dd></div>)}</dl>
        <div className="delve-slots">
          {SLOTS.map((s) => {
            const item = engine.delves.itemById.get(hero.gear[s] ?? "");
            return <button key={s} type="button" aria-pressed={slot === s} className={`delve-slot ${item?.rarity ?? "none"}`} onClick={() => setSlot(s)}>
              <span className={`gear-slot ${item?.rarity ?? "none"}`}><Icon name={SLOT_ICONS[s]} size={22} color={item ? RARITY_COLORS[item.rarity] : EMPTY} /></span>
              <span><small>{SLOT_NAMES[s]}{betterSpare(engine, hero, s) ? " · jest lepsze" : ""}</small><b>{item?.name ?? "puste"}</b></span>
            </button>;
          })}
        </div>
      </section>
      <section className="delve-choose">
        <h3>{SLOT_NAMES[slot]}</h3>
        {worn ? <ItemCard item={worn} note="założone"><button type="button" className="delve-small" onClick={() => equip(null)}>Zdejmij</button></ItemCard> : <p className="muted">Nic nie jest założone.</p>}
        <h3>W zbrojowni</h3>
        {fits.length ? fits.map((i) => <ItemCard key={i.id} item={i} compare={worn} note={spare[i.id] > 1 ? `sztuk: ${spare[i.id]}` : undefined}><button type="button" className="delve-small" onClick={() => equip(i.id)}>Załóż</button></ItemCard>)
          : <p className="muted">Nie masz na to miejsce nic dla roli: {ROLE_NAMES[hero.role]}. Sprzęt przynoszą wyprawy do dungeonów.</p>}
      </section>
    </div>
  </>;
}

function ItemCard({ item, compare, note, children }: { item: GearDef; compare?: GearDef; note?: string; children?: React.ReactNode }) {
  const stats = STATS.filter((s) => item.stats[s] || compare?.stats[s]);
  return (
    <article className={`parchment delve-item ${item.rarity}`}>
      <span className={`gear-slot ${item.rarity}`}><Icon name={SLOT_ICONS[item.slot]} size={24} color={RARITY_COLORS[item.rarity]} /></span>
      <div>
        <b>{item.name}</b>
        <small>{RARITY_NAMES[item.rarity]} · poziom {item.level} · {SLOT_NAMES[item.slot].toLowerCase()}, {ROLE_NAMES[item.role]}{note ? ` · ${note}` : ""}</small>
        <p>{stats.map((s) => {
          const gain = (item.stats[s] ?? 0) - (compare?.stats[s] ?? 0);
          return <span key={s}>{STAT_NAMES[s]} {item.stats[s] ?? 0}{compare && gain !== 0 && <i className={gain > 0 ? "up" : "down"}> ({gain > 0 ? "+" : "−"}{Math.abs(gain)})</i>}</span>;
        })}</p>
      </div>
      {children}
    </article>
  );
}

// ------------------------------------------------------------- dungeons

function Dungeons({ engine, onCommand, onFocusCity }: { engine: Engine; onCommand: Send; onFocusCity: (id: Id) => void }) {
  const me = engine.state.player;
  const found = engine.delves.found(me);
  const all = engine.wilds.dungeons.length;
  return <>
    <p className="delve-note">Odkryte dungeony: {found.length} z {all}. Kolejne odkryjesz, rozpoznając miasta. Po wyprawie dungeon odpoczywa i dopiero potem można do niego wrócić.</p>
    <div className="delve-dungeons">
      {found.map((d) => <DungeonCard key={d.id} engine={engine} dungeon={d} onCommand={onCommand} onFocus={() => onFocusCity(d.city)} />)}
    </div>
  </>;
}

/** One dungeon: how hard it is, for whom it is open, and the way to send a party. Also shown in a town's panel. */
export function DungeonCard({ engine, dungeon: d, onCommand, onFocus }: { engine: Engine; dungeon: DungeonDef; onCommand: Send; onFocus?: () => void }) {
  const me = engine.state.player;
  const parties = engine.unitsOf(me).filter((u) => u.kind === "scout");
  const [picked, setPicked] = useState<number | undefined>();
  const [auto, setAuto] = useState(false);
  const record = engine.delves.of(me)?.places[d.id];
  const nearest = engine.delves.canDelve(me, d.id);
  const unit = parties.find((u) => u.id === picked) ?? nearest.unit ?? parties[0];
  const can = unit ? engine.delves.canDelve(me, d.id, unit.id) : nearest;
  const party = unit ? engine.delves.party(me, unit.id) : [];
  const run = engine.delves.of(me)?.runs.find((r) => r.dungeon === d.id);
  const march = unit && engine.travelDaysTo(unit, d.city);
  const loan = engine.delves.loan(d.id);
  const band = difficultyOf(d.level);
  const town = engine.world.settlements.find((s) => s.id === d.city)?.name;
  const name = (id: Id) => engine.scenario.factions.find((f) => f.id === id)?.name ?? id;
  const odds = party.length === PARTY_SIZE ? engine.delves.outlook(party, d) : undefined;
  const place = engine.delves.placeEdge(party, d.tags);
  return (
    <article className="wild-card wild-dig delve-dungeon">
      <header>
        <span className={`delve-band band-${band}`}>{d.level}</span>
        <div><b>{d.name}</b><small>{DIFFICULTY[band].name} · poziom {d.level} · wydarzeń: {d.stories}{record?.cleared ? ` · ukończono: ${record.cleared}` : ""}</small></div>
        {onFocus && <button type="button" className="delve-small" onClick={onFocus}>{town}</button>}
      </header>
      <p>{d.description}</p>
      <p className="tiny delve-tags">Rodzaj: {d.tags.map((t) => PLACE_NAMES[t] ?? t).join(", ")}</p>
      {loan && <p className="delve-loan">{loan.from === me ? `Wejścia odstąpiono: ${name(loan.to)}. Do tego czasu nie możesz tu wejść.` : `Kupiony dostęp od: ${name(loan.from)}.`} Zostało wejść: {loan.entries}, najdłużej {loan.monthsLeft} mies.</p>}
      {run ? <>
        <p><b>{partyStatus(engine, engine.state.units.find((u) => u.id === run.unit)!)}</b></p>
        <AutoToggle engine={engine} run={run} onCommand={onCommand} />
      </> : <>
        {parties.length > 1 && <label className="delve-pick">Drużyna <select value={unit?.id} onChange={(e) => setPicked(Number(e.currentTarget.value))}>{parties.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
        {march !== undefined && <p>{march ? <>Marsz drogami na miejsce: <b>{dayWord(march)}</b></> : "Drużyna stoi u wejścia."}</p>}
        {odds !== undefined && <p>Szansa tej drużyny w przeciętnym wydarzeniu: <b>{chance(odds)}</b></p>}
        {(place.home.length > 0 || place.dread.length > 0) && <p className="delve-place">{place.home.length > 0 && <span className="good">U siebie: {place.home.map((c) => c.name).join(", ")}. </span>}{place.dread.length > 0 && <span className="bad">Źle się tu czuje: {place.dread.map((c) => c.name).join(", ")}.</span>}</p>}
        <label className="delve-auto"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.currentTarget.checked)} /> Kapitan decyduje sam</label>
        <button className="action" disabled={!can.ok} onClick={() => onCommand({ type: "delve", faction: me, dungeon: d.id, unit: unit?.id, auto })}>
          <span className="action-label">Wyślij drużynę</span>
          {!can.ok && <span className="action-why">{can.reason}</span>}
        </button>
      </>}
    </article>
  );
}

// ------------------------------------------------------------- armoury

function Armoury({ engine }: { engine: Engine }) {
  const [role, setRole] = useState<HeroRole | "">("");
  const [slot, setSlot] = useState<Slot | "">("");
  const [rarity, setRarity] = useState<Rarity | "">("");
  const spare = engine.delves.spareItems(engine.state.player);
  const all = Object.keys(spare).map((id) => engine.delves.itemById.get(id)).filter((i): i is GearDef => !!i);
  const items = all.filter((i) => (!role || i.role === role) && (!slot || i.slot === slot) && (!rarity || i.rarity === rarity))
    .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || b.level - a.level || a.name.localeCompare(b.name, "pl"));
  return <>
    <p className="delve-note">Sprzęt, którego nikt teraz nie nosi. Nie przepada nawet po przegranej wyprawie. Zakładasz go na karcie postaci w zakładce Drużyny.</p>
    <div className="army-filters">
      <label>Rola<select value={role} onChange={(e) => setRole(e.currentTarget.value as HeroRole | "")}><option value="">wszystkie</option>{HERO_ROLES.map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}</select></label>
      <label>Miejsce<select value={slot} onChange={(e) => setSlot(e.currentTarget.value as Slot | "")}><option value="">wszystkie</option>{SLOTS.map((s) => <option key={s} value={s}>{SLOT_NAMES[s]}</option>)}</select></label>
      <label>Jakość<select value={rarity} onChange={(e) => setRarity(e.currentTarget.value as Rarity | "")}><option value="">wszystkie</option>{RARITIES.map((r) => <option key={r} value={r}>{RARITY_NAMES[r]}</option>)}</select></label>
    </div>
    {items.length ? <div className="delve-items">{items.map((i) => <ItemCard key={i.id} item={i} note={`sztuk: ${spare[i.id]}, warte ok. ${engine.delves.itemValue(i.id)} złota`} />)}</div>
      : <p className="muted">{all.length ? "Żaden przedmiot nie pasuje do filtrów." : "Zbrojownia jest pusta. Sprzęt przynoszą wyprawy do dungeonów."}</p>}
  </>;
}

// ------------------------------------------------------------- hiring

function Hiring({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: Send }) {
  const me = engine.state.player;
  const offers = engine.delves.of(me)!.offers;
  const have = engine.state.factions[me].resources;
  const lacks = engine.unitsOf(me).filter((u) => u.kind === "scout").flatMap((u) => engine.delves.missing(me, u.id));
  const needs = HERO_ROLES.map((r) => ({ r, n: lacks.filter((x) => x === r).length })).filter((x) => x.n);
  return <>
    <p className="delve-note">Lista zmienia się co kwartał. {needs.length ? `Twoim drużynom brakuje: ${needs.map(({ r, n }) => `${ROLE_NAMES[r]}${n > 1 ? ` ×${n}` : ""}`).join(", ")}.` : `Twoje drużyny są pełne (${HERO_ROLES.map((r) => `${ROLE_NAMES[r]} ×${PARTY[r]}`).join(", ")}). Nowe osoby trafią do rezerwy.`}</p>
    {offers.length ? <div className="delve-members">
      {offers.map(({ hero, cost }) => {
        const r = engine.delves.canHire(me, hero.id);
        return <HeroTile key={hero.id} engine={engine} hero={hero}>
          <button type="button" className="delve-small" disabled={!r.ok} title={r.reason} onClick={() => onCommand({ type: "hireHero", faction: me, hero: hero.id })}>Zatrudnij</button>
          <Cost bag={cost} data={data} have={have} />
          {!r.ok && <span className="tiny">{r.reason}</span>}
        </HeroTile>;
      })}
    </div> : <p className="muted">Nikt teraz nie szuka pracy. Zajrzyj w następnym kwartale.</p>}
  </>;
}

// ------------------------------------------------------------- the story on screen

/** The next thing the player has to read or decide in a dungeon, if any. */
export function pendingDelve(engine: Engine): DelveRun | undefined {
  return engine.delves.of(engine.state.player)?.runs.find((r) => !r.auto && (r.story || r.last));
}

export function DelveStoryWindow({ engine, run, onCommand, onLater }: { engine: Engine; run: DelveRun; onCommand: Send; onLater: () => void }) {
  const me = engine.state.player;
  const d = engine.delves.dungeon(run.dungeon);
  const unit = engine.state.units.find((u) => u.id === run.unit);
  if (!d || !unit) return null;
  const seen = () => onCommand({ type: "delveSeen", faction: me, unit: run.unit });
  const meta = `${d.name} · wydarzenie ${run.step} z ${d.stories} · ${unit.name}`;
  // First what came of the last choice, then the next story.
  if (run.last) {
    return <StoryWindow title={run.last.title} meta={meta} text="" result={run.last} options={[{ key: "next", label: run.story ? "Co dalej?" : "Idziemy dalej", onChoose: seen }]}>
      <Condition value={run.condition} />
    </StoryWindow>;
  }
  const w = engine.delves.waiting(me, run.unit);
  if (!w) return null;
  const haul = Object.values(run.haul).some(Boolean) || run.items.length;
  return (
    <StoryWindow title={w.story.title} meta={meta} text={w.story.text}
      options={w.choices.map(({ index, choice, chance: odds }) => ({
        key: `${w.story.id}-${index}`, label: choice.label,
        ...(choice.check ? { chance: odds, hint: SKILL_NAMES[choice.check.skill as Skill] } : {}),
        onChoose: () => onCommand({ type: "delveChoose", faction: me, unit: run.unit, choice: index }),
      }))}
      away={{ label: "Zawrócić do domu", hint: haul ? "z całym dotychczasowym łupem" : "na razie bez łupu", onChoose: () => onCommand({ type: "delveChoose", faction: me, unit: run.unit, choice: null }) }}>
      <Condition value={run.condition} />
      <div className="delve-story-foot">
        <AutoToggle engine={engine} run={run} onCommand={onCommand} />
        <button type="button" className="delve-link" onClick={onLater}>Zdecyduję później</button>
      </div>
    </StoryWindow>
  );
}

import type { GameData, Id } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import type { BossTale } from "../../core/sim/state";
import { itemDef } from "../../core/sim/items";
import { Panel } from "./hud";
import { StoryWindow } from "./StoryWindow";
import { Badge } from "./WildsPanel";
import "./hunt.css";

const RARITY = { common: "zwykły", rare: "rzadki", legendary: "legendarny" } as const;

/** The endgame of the wilds: bosses killed region by region, the lords they wake, the ancients, the relics won. */
export function HuntPanel({ data, engine, onClose, onFocusCity }: { data: GameData; engine: Engine; onClose: () => void; onFocusCity: (city: Id) => void }) {
  const me = engine.state.player, { spoils } = engine;
  const seen = engine.seen(me), slain = new Set(engine.state.wilds?.slain), alive = new Map(spoils.living().map((m) => [m.id, m]));
  const cityName = (id: Id) => engine.cityById.get(id)?.name ?? id;
  const regions = (data.world.areas ?? []).map((a) => ({ area: a, hunt: spoils.hunt(a.id) }))
    .filter(({ hunt }) => hunt.bosses.length)
    // The player sees only regions they have looked into.
    .filter(({ hunt }) => hunt.dead > 0 || hunt.awake || hunt.bosses.some((m) => seen.has(m.city)))
    .sort((a, b) => Number(b.hunt.awake && !b.hunt.elderDead) - Number(a.hunt.awake && !a.hunt.elderDead) || b.hunt.dead / b.hunt.needed - a.hunt.dead / a.hunt.needed || a.area.name.localeCompare(b.area.name));
  const single = spoils.foes.filter((m) => !m.pack && !spoils.elders.some((x) => x.id === m.id));
  const lords = spoils.elders.filter((x) => !x.wakesAfter), ancients = spoils.elders.filter((x) => x.wakesAfter).sort((a, b) => a.wakesAfter! - b.wakesAfter!);
  const lordsDead = lords.filter((x) => slain.has(x.id)).length;
  const relics = engine.state.factions[me].items ?? [];
  return (
    <Panel title="Łowy" onClose={onClose} sub={`Bossowie: ${single.filter((m) => slain.has(m.id)).length} z ${single.length} · Władcy krain: ${lordsDead} z ${lords.length}`}>
      <p className="muted small">Śmierć bossów budzi władcę ich krainy, a śmierć władców budzi pradawnych. Każdy z nich ginie raz na zawsze, bez względu na to, które państwo go pokona.</p>
      <h3>Pradawni</h3>
      <ul className="hunt-list">
        {ancients.map((x) => {
          const m = alive.get(x.id), dead = slain.has(x.id);
          return (
            <li key={x.id} className={dead ? "hunt-dead" : m ? "hunt-awake" : ""}>
              {m && <Badge kind="elder" power={m.strength} />}
              <div>
                <b>{m || dead ? x.name : "Coś śpi głęboko"}</b>
                <small>{dead ? "pokonany" : m ? <>przebudzony · <button type="button" className="hunt-link" onClick={() => onFocusCity(x.city)}>{cityName(x.city)}</button></> : `obudzi się po śmierci ${x.wakesAfter} władców (${lordsDead} z ${x.wakesAfter})`}</small>
              </div>
            </li>
          );
        })}
      </ul>
      <h3>Krainy</h3>
      {!regions.length && <p className="muted small">Nie znasz jeszcze legowiska żadnego bossa. Wyślij zwiadowców dalej.</p>}
      {regions.map(({ area, hunt }) => {
        const elder = hunt.elder, awake = elder && alive.get(elder.id);
        return (
          <details key={area.id} className="hunt-region" open={!!awake}>
            <summary>
              <b>{area.name}</b><small>{hunt.dead} z {hunt.bosses.length}{hunt.elderDead ? " · władca pokonany" : awake ? " · władca nie śpi!" : ""}</small>
              <span className="hunt-bar" role="img" aria-label={`Do przebudzenia władcy: ${Math.min(hunt.dead, hunt.needed)} z ${hunt.needed}`}><span style={{ width: `${Math.min(100, (hunt.dead / hunt.needed) * 100)}%` }} /></span>
            </summary>
            {elder && <p className="small">{hunt.elderDead ? `${elder.name}: pokonany.` : awake
              ? <><b>{elder.name}</b> ⚔ {awake.strength}, <button type="button" className="hunt-link" onClick={() => onFocusCity(elder.city)}>{cityName(elder.city)}</button>. Co {spoils.def?.rules.menaceMonths} miesięcy napada na osady w pobliżu.</>
              : `Władca krainy obudzi się najpóźniej po śmierci ${hunt.needed} bossów. Hałas po walce może go zbudzić wcześniej.`}</p>}
            <ul className="hunt-list">
              {hunt.bosses.filter((m) => slain.has(m.id) || seen.has(m.city)).sort((a, b) => a.strength - b.strength).map((m) => {
                const now = alive.get(m.id);
                return (
                  <li key={m.id} className={now ? "" : "hunt-dead"}>
                    <div><b>{m.name}</b><small>{now ? `⚔ ${now.strength}` : "pokonany"} · <button type="button" className="hunt-link" onClick={() => onFocusCity(m.city)}>{cityName(m.city)}</button></small></div>
                  </li>
                );
              })}
              {(() => { const hidden = hunt.bosses.filter((m) => !slain.has(m.id) && !seen.has(m.city)).length; return hidden > 0 && <li className="hunt-dead"><div><small>Nieodkryci: {hidden}</small></div></li>; })()}
            </ul>
          </details>
        );
      })}
      <h3>Skarbiec reliktów</h3>
      {!relics.length && <p className="muted small">Pusty. Władcy krain zawsze strzegą legendarnego reliktu, zwykli bossowie czasem zostawiają słabszy.</p>}
      <ul className="hunt-list">
        {relics.map((r, i) => {
          const def = itemDef(data.content, r.id);
          return def && (
            <li key={`${r.id}-${i}`} title={r.from}>
              <div><b>{def.name}</b><small>{RARITY[def.rarity]}{def.income ? ` · ${engine.wilds.bagText(def.income).map((t) => `${t}/mies.`).join(", ")}` : ""}</small><small>{def.text}</small></div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** The event after a boss's death: a choice, then what came of it. */
export function TaleWindow({ data, engine, tale, onCommand, onLater }: { data: GameData; engine: Engine; tale: BossTale; onCommand: (c: Command) => void; onLater: () => void }) {
  const me = engine.state.player, story = engine.spoils.book.byId.get(tale.story), m = engine.spoils.foeById.get(tale.monster);
  if (!story) return null;
  const meta = `${m?.name ?? ""} · ${engine.cityById.get(tale.city)?.name ?? ""} · ${formatDate(tale.date, data.content.rules.calendar.monthNames)}`;
  if (tale.result) return <StoryWindow title={story.title} meta={meta} text="" result={tale.result}
    options={[{ key: "end", label: "Zakończ", onChoose: () => onCommand({ type: "closeTale", faction: me, tale: tale.id }) }]} />;
  return (
    <StoryWindow title={story.title} meta={meta} text={story.text}
      options={engine.spoils.choices(tale).map(({ index, choice, chance }) => ({
        key: `${tale.id}-${index}`, label: choice.label, chance, onChoose: () => onCommand({ type: "tellTale", faction: me, tale: tale.id, choice: index }),
      }))}
      away={{ label: "Zdecyduję później", onChoose: onLater }} />
  );
}

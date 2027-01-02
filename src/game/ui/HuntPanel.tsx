import type { GameData, Id } from "../../core/data/types";
import { strengthHidden } from "../../core/data/spoils";
import type { Command, Engine } from "../../core/sim/engine";
import { formatDate } from "../../core/sim/engine";
import type { BossTale } from "../../core/sim/state";
import { itemDef } from "../../core/sim/items";
import { useState } from "react";
import { GameWindow, Module } from "./window/Window";
import { StoryWindow } from "./StoryWindow";
import { Badge } from "./WildsPanel";
import "./hunt.css";
import { Picture } from "./Picture";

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
  const absent = new Set(engine.state.wilds?.absent);
  const single = spoils.foes.filter((m) => !m.pack && !absent.has(m.id) && !spoils.elders.some((x) => x.id === m.id));
  const lords = spoils.elders.filter((x) => !x.wakesAfter), ancients = spoils.elders.filter((x) => x.wakesAfter).sort((a, b) => a.wakesAfter! - b.wakesAfter!);
  const lordsDead = lords.filter((x) => slain.has(x.id)).length;
  const relics = engine.state.factions[me].items ?? [];
  const [chosen, setChosen] = useState("ancients");
  const picked = regions.find((r) => r.area.id === chosen);
  const slainCount = single.filter((m) => slain.has(m.id)).length;
  return (
    <GameWindow kind="Łowy" icon="skull" onClose={onClose} color="#8a3a2a" chosen={picked ? chosen : chosen === "relics" ? "relics" : "ancients"} onChoose={setChosen}
      title={picked ? picked.area.name : chosen === "relics" ? "Skarbiec reliktów" : "Pradawni"}
      sub="Śmierć bossów budzi władcę ich krainy, a śmierć władców budzi pradawnych."
      stats={[
        { label: "Bossowie", value: `${slainCount} z ${single.length}` },
        { label: "Władcy krain", value: `${lordsDead} z ${lords.length}` },
        { label: "Relikty", value: relics.length },
      ]}
      rail={[
        { id: "ancients", title: "Pradawni", note: `${ancients.filter((x) => slain.has(x.id)).length} z ${ancients.length} pokonanych` },
        { id: "relics", title: "Skarbiec reliktów", note: relics.length ? `relikty: ${relics.length}` : "jeszcze pusty" },
        ...regions.map(({ area, hunt }) => ({
          id: area.id, title: area.name,
          note: `${hunt.dead} z ${hunt.bosses.length}${hunt.elderDead ? " · władca pokonany" : hunt.elder && alive.get(hunt.elder.id) ? " · władca nie śpi!" : ""}`,
          progress: hunt.dead / hunt.needed,
        })),
      ]}>
      {!picked && chosen !== "relics" && <Module title="Pradawni" wide>
      <ul className="hunt-list">
        {ancients.map((x) => {
          const m = alive.get(x.id), dead = slain.has(x.id);
          return (
            <li key={x.id} className={dead ? "hunt-dead" : m ? "hunt-awake" : ""}>
              {(m || dead) && <Picture id={x.id} size={56} />}
              {m && <Badge kind="elder" power={strengthHidden(engine.state.wilds, x.id) ? "☠" : m.strength} />}
              <div>
                <b>{m || dead ? x.name : "Coś śpi głęboko"}</b>
                <small>{dead ? "pokonany" : m ? <>przebudzony · <button type="button" className="hunt-link" onClick={() => onFocusCity(x.city)}>{cityName(x.city)}</button></> : `obudzi się po śmierci ${x.wakesAfter} władców (${lordsDead} z ${x.wakesAfter})`}</small>
              </div>
            </li>
          );
        })}
      </ul>
        {!regions.length && <p className="muted small">Nie znasz jeszcze legowiska żadnego bossa. Wyślij zwiadowców dalej.</p>}
      </Module>}
      {picked && (() => {
        const { area, hunt } = picked, elder = hunt.elder, awake = elder && alive.get(elder.id);
        return <Module key={area.id} title="Bossowie i władca" wide>
            {elder && <p className="small">{hunt.elderDead ? `${elder.name}: pokonany.` : awake
              ? <><b>{elder.name}</b> {strengthHidden(engine.state.wilds, elder.id) ? "☠" : `⚔ ${awake.strength}`}, <button type="button" className="hunt-link" onClick={() => onFocusCity(elder.city)}>{cityName(elder.city)}</button>. Co {spoils.def?.rules.menaceMonths} miesięcy napada na osady w pobliżu.</>
              : `Władca krainy obudzi się najpóźniej po śmierci ${hunt.needed} bossów. Hałas po walce może go zbudzić wcześniej.`}</p>}
            <ul className="hunt-list">
              {hunt.bosses.filter((m) => slain.has(m.id) || seen.has(m.city)).sort((a, b) => a.strength - b.strength).map((m) => {
                const now = alive.get(m.id);
                return (
                  <li key={m.id} className={now ? "" : "hunt-dead"}>
                    <Picture id={m.id} size={48} />
                    <div><b>{m.name}</b><small>{now ? (strengthHidden(engine.state.wilds, m.id) ? "moc ☠" : `⚔ ${now.strength}`) : "pokonany"} · <button type="button" className="hunt-link" onClick={() => onFocusCity(m.city)}>{cityName(m.city)}</button></small></div>
                  </li>
                );
              })}
              {(() => { const hidden = hunt.bosses.filter((m) => !slain.has(m.id) && !seen.has(m.city)).length; return hidden > 0 && <li className="hunt-dead"><div><small>Nieodkryci: {hidden}</small></div></li>; })()}
            </ul>
        </Module>;
      })()}
      {chosen === "relics" && <Module title="Relikty" wide>
      {!relics.length && <p className="muted small">Pusty. Władcy krain zawsze strzegą legendarnego reliktu, zwykli bossowie czasem zostawiają słabszy.</p>}
      <ul className="hunt-list">
        {relics.map((r, i) => {
          const def = itemDef(data.content, r.id);
          return def && (
            <li key={`${r.id}-${i}`} title={r.from}>
              <Picture id={r.id} size={48} />
              <div><b>{def.name}</b><small>{RARITY[def.rarity]}{def.income ? ` · ${engine.wilds.bagText(def.income).map((t) => `${t}/mies.`).join(", ")}` : ""}</small><small>{def.text}</small></div>
            </li>
          );
        })}
      </ul>
      </Module>}
    </GameWindow>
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

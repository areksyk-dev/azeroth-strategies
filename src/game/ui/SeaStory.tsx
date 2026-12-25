import { fleetText } from "./shipNames";
import type { GameData } from "../../core/data/types";
import { formatDate, type Command, type Engine } from "../../core/sim/engine";
import { HULL, MAX_STORIES } from "../../core/sim/naval";
import { Cost } from "./hud";
import { StoryWindow } from "./StoryWindow";

/** What an expedition of the player has met: two or three ways to act, and always the way home. */
export function SeaStory({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (c: Command) => void }) {
  const me = engine.state.player, naval = engine.naval;
  const v = naval.voyagesOf(me).find((x) => x.phase === "decision"), story = v?.story ? naval.book.byId.get(v.story) : undefined;
  if (!v || !story) return null;
  const choose = (choice: number | null) => onCommand({ type: "seaChoice", faction: me, voyage: v.id, choice });
  const page = v.told.length;
  return (
    <StoryWindow title={story.title} text={story.text}
      meta={<>Wyprawa „{naval.expedition(v.def)?.name}” · {formatDate(engine.state.date, data.content.rules.calendar.monthNames)}{page > 1 ? ` · wydarzenie ${Math.min(page, MAX_STORIES)}` : ""}</>}
      options={naval.book.choices(story, naval.context(v)).map(({ index, choice }) => ({
        key: index, label: choice.label, chance: choice.check ? naval.chance(v, choice) : undefined, onChoose: () => choose(index),
      }))}
      away={{ label: story.retreat ?? "Zawrócić do portu", hint: "wyprawa kończy się tym, co już ma w ładowniach", onChoose: () => choose(null) }}>
      <p className="sea-story-ships">
        {fleetText(engine.content.naval, v.ships)} · uszkodzenia {Math.round(v.damage / HULL * 100)}% · ładownia {naval.cargo(v)} z {naval.capacity(v.ships)}
        {naval.cargo(v) > 0 && <> (<Cost bag={v.hold} data={data} />)</>}
      </p>
    </StoryWindow>
  );
}

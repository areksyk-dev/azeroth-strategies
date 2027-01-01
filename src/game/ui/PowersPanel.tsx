import { useState } from "react";
import type { GameData, Id, ResourceBag } from "../../core/data/types";
import type { Command, Engine } from "../../core/sim/engine";
import type { PowerAct } from "../../core/sim/powers";
import { Module, RailWindow } from "./window/Window";

/** The sleeping powers: what they think of us, what they offer and what they ask. */
export function PowersPanel({ data, engine, onCommand, onClose }: { data: GameData; engine: Engine; onCommand: (cmd: Command) => void; onClose: () => void }) {
  const known = engine.powers.known(), def = engine.powers.def;
  const [chosen, setChosen] = useState<Id>();
  const id = chosen && known.includes(chosen) ? chosen : known[0];
  if (!def || !id) return null;
  const faction = (f: Id) => data.scenario.factions.find((x) => x.id === f)!;
  const resource = (r: string) => data.content.resources.find((x) => x.id === r)?.name.toLocaleLowerCase("pl") ?? r;
  const bag = (b: ResourceBag) => Object.entries(b).map(([r, n]) => `${n} ${resource(r)}`).join(", ");
  const armies = engine.unitsOf(id).filter((u) => u.kind === "army");
  const state = engine.powers.peek(id), task = engine.powers.task(id), progress = engine.powers.progress(id);
  const { levels } = def.rules;
  const unique = data.content.companies?.find((c) => c.id === def.powers[faction(id).profile!]?.unique);
  const ways = def.rules.succession, great = engine.powers.greatTask(id), greatProgress = engine.powers.greatProgress(id);
  const heir = faction(id).sleeping?.heir === engine.state.player;
  const button = (act: PowerAct, label: string) => {
    const check = engine.powers.can(id, act);
    return <button type="button" className="btn" disabled={!check.ok} title={check.reason}
      onClick={() => onCommand({ type: "power", faction: engine.state.player, power: id, act })}>{label}</button>;
  };
  const woken = engine.awakening.awake(id), titans = engine.awakening.titanWar();
  return <RailWindow className="leadership-panel powers-panel" label="Śpiące potęgi" icon="castle" heading="Potęgi" closeLabel="Zamknij potęgi"
    rail={known.map((f) => ({ id: f, title: faction(f).name, color: faction(f).color, note: `Zaufanie ${engine.powers.peek(f).trust}`, progress: engine.powers.peek(f).trust / 100, attention: !!engine.powers.peek(f).demand }))}
    chosen={id} onChoose={setChosen} title={faction(id).name} sub={woken ? `Przebudzona w roku ${woken.since}.` : "Śpiąca potęga: sama niczego nie zaczyna."} color={faction(id).color}
    stats={[{ label: "Zaufanie", value: state.trust }, { label: "Armie", value: armies.length }, { label: "Moc", value: armies.reduce((a, u) => a + engine.armyPower(u), 0) }]}
    onClose={onClose}>
    {woken?.choice !== undefined && <Module title="Ultimatum" wide>
      <p>Przebudzili się i chcą wiedzieć, po czyjej stronie stoimy. Zostało miesięcy: {woken.choice}. Milczenie to opór.</p>
      {button("submit", "Zostań ich wasalem")} {button("tribute", "Neutralność za daninę")} {button("resist", "Stawiamy opór (wojna)")}
    </Module>}
    {titans && engine.diplomacy.sideOf(titans, id) && <Module title="Wojna tytanów" wide>
      <p>{titans.attackers.map((f) => engine.diplomacy.name(f)).join(", ")} przeciw {titans.defenders.map((f) => engine.diplomacy.name(f)).join(", ")}.</p>
      {button("side", "Stań po ich stronie")}
    </Module>}
    {state.demand && <Module title="Żądanie" wide>
      <p>{state.demand.kind === "tribute" ? `Chcą daniny: ${state.demand.gold} złota.` : `Chcą, byśmy opuścili ${engine.cityById.get(state.demand.city!)?.name}.`} Zostało miesięcy: {state.demand.months}.</p>
      {button("pay", state.demand.kind === "tribute" ? "Zapłać" : "Opuść osadę")} {button("refuse", "Odmów (przyjdzie wyprawa karna)")}
    </Module>}
    {task && <Module title="Zadanie" wide>
      <p><b>{task.title}.</b> {task.text}</p>
      <p>{task.kind === "deliver" ? `Do oddania: ${bag(task.amount as ResourceBag)}.` : progress ? `Postęp: ${progress.have} z ${progress.need}.`
        : { slay: `Do pokonania: ${task.amount}.`, towns: `Nowe osady: ${task.amount}.`, power: `Potrzebna moc armii: ${task.amount}.`, outpost: `Posterunek poziomu ${task.amount}.` }[task.kind]}
        {" "}Nagroda: zaufanie +{task.trust}, {bag(task.reward)}.</p>
      {state.task ? button("complete", task.kind === "deliver" ? "Oddaj" : "Odbierz nagrodę") : button("accept", "Przyjmij zadanie")}
    </Module>}
    <Module title={`Od ${levels.trade} zaufania`}><p>Układ handlowy (panel Dyplomacja).</p></Module>
    <Module title={`Od ${levels.aid} zaufania`}>
      <p>Pożyczka {def.rules.loan.gold} złota, spłata {def.rules.loan.repay} przez {def.rules.loan.months} miesięcy.{state.loan ? ` Zostało rat: ${state.loan}.` : ""}</p>
      {button("loan", "Pożycz")}
      <p>Najemna armia na {def.rules.mercenaries.months} miesiące: {bag(def.rules.mercenaries.cost)} i {def.rules.mercenaries.wage} złota miesięcznie.</p>
      {button("hire", "Wynajmij")}
    </Module>
    <Module title={`Od ${levels.unique} zaufania`}>
      <p>{unique?.name}: {bag(def.rules.unique.cost)}. Najwyżej {def.rules.unique.max} takie oddziały.</p>
      {button("unique", "Przyjmij oddział")}
    </Module>
    <Module title={`Od ${levels.protect} zaufania`}><p>Gdy wróg stanie na naszej ziemi, przyślą armię na rok.</p></Module>
    {heir && <Module title="Dziedzictwo" wide>
      <p>Zaufanie {ways.inherit.trust} i trzy wielkie zadania: stolica, budynki i większość armii przechodzą do nas bez wojny. Wykonane: {state.great ?? 0} z {ways.great.length}.</p>
      {great && <>
        <p><b>{great.title}.</b> {great.text} {great.kind === "deliver" ? `Do oddania: ${bag(great.amount as ResourceBag)}.` : greatProgress ? `Postęp: ${greatProgress.have} z ${greatProgress.need}.` : ""}</p>
        {state.greatTask ? button("greatComplete", great.kind === "deliver" ? "Oddaj" : "Zadanie wykonane") : button("greatAccept", "Przyjmij wielkie zadanie")}
      </>}
      {button("inherit", "Przejmij dziedzictwo")}
    </Module>}
    {heir && <Module title="Przewrót">
      <p>Od {ways.coup.trust} zaufania. Agenci: {bag(ways.coup.cost)}, {ways.coup.months} miesięcy. Potem bramy otworzą się, a połowa wojska przejdzie do nas. Resztę trzeba pobić i zająć miasto.{state.coup ? ` Gotowość za ${state.coup} mies.` : ""}</p>
      {state.coup === 0 ? button("strike", "Rozpocznij przewrót") : button("coup", "Wyślij agentów")}
    </Module>}
    <Module title="Podbój">
      <p>{engine.powers.mayAttack(id).reason ?? "Mamy dość wojska, by wypowiedzieć im wojnę w panelu Dyplomacji."} Zdobycie stolicy daje miasto i łupy, a każda rozbita armia badania.</p>
    </Module>
  </RailWindow>;
}

import { useEffect, useState } from "react";
import {
  acceptsGear, gearById, gearCatalogue, gearLevels, gearRequirements, gearSlotIds, gearSlots,
  type CompanyTemplate, type Equipment, type GearLevel, type GearSlot,
} from "../../core/data/armory";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import { armyPower, formatPower, profileOf } from "../../core/battle/profiles";
import { equippedCompany, kitBudget, kitSummary } from "../../core/sim/armory";
import { companyCommandCost } from "../../core/sim/companies";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { CompanyPortrait } from "./Portraits";

const icons: Record<GearSlot, string> = { weapon: "sword", armor: "shield", ward: "crystal", potion: "flask", doctrine: "book", utility: "gear" };
const ranks = ["", "I", "II", "III"];
const statLabels = {
  melee: "Walka wręcz", ranged: "Obrażenia dystansowe", range: "Zasięg", defense: "Pancerz", morale: "Morale",
  speed: "Tempo w bitwie", charge: "Premia szarży", heal: "Leczenie", rally: "Podnoszenie morale",
  brace: "Tłumienie szarży", armorPierce: "Przebicie pancerza", splash: "Ostrzał obszarowy", shock: "Nacisk na morale",
  magicGuard: "Osłona magiczna", projectileGuard: "Osłona przed pociskami",
  potionHeal: "Mikstura · odzysk liczebności", potionMorale: "Mikstura · odzysk morale",
};
const percentages = new Set(["charge", "brace", "armorPierce", "splash", "shock", "magicGuard", "projectileGuard", "potionHeal"]);
const format = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 3 });
const signed = (n: number) => (n > 0 ? "+" : "−") + format(Math.abs(n));

export function ArmoryPanel({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (command: Command) => void }) {
  const factions = engine.state.factions;
  const faction = factions[engine.state.player];
  const catalogue = [...engine.companyById.values()];
  const [companyId, setCompanyId] = useState<Id>(catalogue[0]?.id ?? "");
  const [templateId, setTemplateId] = useState<number>();
  const [name, setName] = useState("");
  const [gear, setGear] = useState<Equipment>({});
  const [submitted, setSubmitted] = useState<string>();
  const company = engine.companyById.get(companyId);
  const completed = faction.research?.completed ?? [];
  const templates = faction.templates?.filter((item) => item.company === companyId) ?? [];
  const techName = (id: Id) => engine.research.byId.get(id)?.name ?? id;
  useEffect(() => {
    if (!submitted) return;
    const saved = faction.templates?.find((item) => item.company === companyId && item.name === submitted);
    if (saved) {
      setTemplateId(saved.id);
      setSubmitted(undefined);
    }
  }, [submitted, companyId, faction.templates]);
  if (!company) return <p>Brak typów kompanii.</p>;

  const select = (template?: CompanyTemplate) => {
    setTemplateId(template?.id);
    setName(template?.name ?? "");
    setGear(template?.gear ?? {});
    setSubmitted(undefined);
  };
  const { cost, load, extraCommand } = kitSummary(gear);
  const budget = kitBudget(company);
  const check = engine.templateCheck(faction.id, company.id, name, gear, templateId);
  const base = profileOf(company);
  const modified = equippedCompany(company, gear);
  const combat = profileOf(modified);
  const mainStats = [
    { label: "Moc szacowana", value: armyPower([{ company: modified }]), start: armyPower([{ company }]) },
    { label: "Pancerz", value: combat.defense, start: base.defense },
    { label: "Morale", value: combat.morale, start: base.morale },
    { label: "Tempo w bitwie", value: combat.speed, start: base.speed },
    ...(base.range ? [{ label: "Zasięg", value: combat.range, start: base.range }] : []),
  ];

  return <section className="armory" aria-label="Kreator szablonów kompanii">
    <div className="armory-toolbar">
      <label>Typ kompanii<select aria-label="Typ kompanii" value={companyId} onChange={(event) => {
        setCompanyId(event.currentTarget.value);
        select();
      }}>
        {catalogue.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select></label>
      <label>Szablon<select aria-label="Szablon" value={templateId ?? ""} onChange={(event) => select(templates.find((item) => item.id === Number(event.currentTarget.value)))}>
        <option value="">Nowy szablon</option>
        {templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Nazwa szablonu<input value={name} maxLength={48} onChange={(event) => setName(event.currentTarget.value)} placeholder={company.name} /></label>
    </div>

    <div className="armory-workbench">
      <aside className="armory-preview">
        <div className="armory-portrait"><CompanyPortrait company={company} /></div>
        <h3>{company.name}</h3>
        <dl>{mainStats.map(({ label, value, start }) => <div key={label}>
          <dt>{label}</dt><dd>{label === "Moc szacowana" ? formatPower(value) : format(value)}
            {Math.abs(value - start) > .0001 && <span className={value > start ? "gear-good" : "gear-bad"}> {signed(value - start)}</span>}
          </dd>
        </div>)}</dl>
        <div className="armory-load">
          <span>Udźwig</span><strong className={load > budget ? "gear-bad" : ""}>{load} / {budget}</strong>
          <progress aria-label="Udźwig wyposażenia" max={budget} value={load} />
          <span>Punkty dowodzenia</span><strong>{companyCommandCost(company) + extraCommand}{extraCommand > 0 && " (+1 za zestaw)"}</strong>
        </div>
      </aside>

      <div className="armory-slots">
        {gearSlotIds.map((slot) => {
          const selection = gear[slot];
          const item = selection && gearById.get(selection.id);
          const level = selection?.level ?? 1;
          const missing = item && gearRequirements(item, level).find((id) => !completed.includes(id));
          const options = gearCatalogue.filter((entry) => entry.slot === slot && acceptsGear(company, entry));
          return <section className="armory-slot" key={slot}>
            <h4><Icon name={icons[slot]} size={16} />{gearSlots[slot]}</h4>
            <div className="armory-slot-controls">
              <select aria-label={gearSlots[slot]} value={item?.id ?? ""} onChange={(event) => {
                const id = event.currentTarget.value;
                setGear((previous) => {
                  const next = { ...previous };
                  if (id) next[slot] = { id, level: 1 };
                  else delete next[slot];
                  return next;
                });
              }}>
                <option value="">Wyposażenie podstawowe</option>
                {options.map((option) => <option key={option.id} value={option.id}>
                  {option.name}{completed.includes(option.unlock) ? "" : ` · ${techName(option.unlock)}`}
                </option>)}
              </select>
              <select aria-label={`Poziom · ${gearSlots[slot]}`} value={level} disabled={!item} onChange={(event) => {
                const nextLevel = Number(event.currentTarget.value) as GearLevel;
                if (item) setGear((previous) => ({ ...previous, [slot]: { id: item.id, level: nextLevel } }));
              }}>
                {gearLevels.map((rank) => <option key={rank} value={rank}>{ranks[rank]}</option>)}
              </select>
            </div>
            {item ? <>
              <div className="armory-modifiers">{Object.entries(item.effects).map(([field, amount]) => {
                const percent = percentages.has(field);
                return <span key={field} className={amount > 0 ? "gear-good" : "gear-bad"}>
                  {statLabels[field as keyof typeof statLabels]} {signed(amount * level * (percent ? 100 : 1))}{percent && "%"}
                </span>;
              })}</div>
              <small className={missing ? "gear-bad" : "armory-unlock"}>
                {missing ? `Wymaga · ${techName(missing)}` : `Odblokowano · ${gearRequirements(item, level).map(techName).at(-1)}`}
                {slot === "potion" && " · Raz na bitwę"}
              </small>
            </> : <small>Wybierz element, aby sprawdzić jego parametry i wymagania.</small>}
          </section>;
        })}
      </div>
    </div>

    <footer className="armory-footer">
      <div><strong>Dopłata przy werbunku</strong> {Object.keys(cost).length ? <Cost bag={cost} data={data} /> : "Brak"}
        {load > 0 && <small> +{load} dni bazowego szkolenia</small>}
        {check.reason && <small className="gear-bad">{check.reason}</small>}
      </div>
      <div className="armory-actions">
        {templateId !== undefined && <>
          <button type="button" className="city-button" onClick={() => select()}>Nowy</button>
          <button type="button" className="city-button" onClick={() => {
            onCommand({ type: "deleteTemplate", faction: faction.id, template: templateId });
            select();
          }}>Usuń szablon</button>
        </>}
        <button type="button" className="city-button armory-save" disabled={!check.ok} onClick={() => {
          onCommand({ type: "saveTemplate", faction: faction.id, template: templateId, company: company.id, name, gear });
          setSubmitted(name.trim());
        }}>Zapisz szablon</button>
      </div>
    </footer>
  </section>;
}

export function CompanyRefit({ data, engine, army, slot, company, onCommand }: {
  data: GameData; engine: Engine; army: number; slot: number; company: CompanyDef; onCommand: (command: Command) => void;
}) {
  const faction = engine.state.factions[engine.state.player];
  const [choice, setChoice] = useState<number | null>(null);
  const templates = faction.templates?.filter((item) => item.company === company.id) ?? [];
  const fitted = engine.state.units.find((unit) => unit.id === army)?.companyKits?.[slot];
  const target = templates.find((item) => item.id === choice)?.id ?? null;
  if (!templates.length && !fitted) return null;
  const result = engine.refitCompanyCheck(faction.id, army, slot, target);
  return <details className="company-refit">
    <summary>Wyposażenie · {fitted?.name ?? "Podstawowe"}</summary>
    <div className="company-refit-controls">
      <select aria-label={`Przezbrojenie · ${company.name} ${slot + 1}`} value={target ?? ""} onChange={(event) => {
        setChoice(event.currentTarget.value ? Number(event.currentTarget.value) : null);
      }}>
        <option value="">Wyposażenie podstawowe</option>
        {templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <button type="button" className="city-button" title={result.reason} disabled={!result.ok || (target === null && !fitted)}
        onClick={() => onCommand({ type: "refitCompany", faction: faction.id, army, slot, template: target })}>Przezbrój</button>
    </div>
    {result.cost && <Cost bag={result.cost} data={data} have={faction.resources} />}
    {result.reason && <small>{result.reason}</small>}
  </details>;
}

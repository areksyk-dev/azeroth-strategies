import { useEffect, useState } from "react";
import {
  acceptsGear, allGear, gearById, gearLevels, gearRequirements, gearSlotLabel,
  type CompanyTemplate, type Equipment, type GearLevel, type GearSlot,
} from "../../core/data/armory";
import type { CompanyDef, GameData, Id } from "../../core/data/types";
import { armyPower, attackDefense, formatPower, isRanged, profileOf, type CombatProfile, type Role } from "../../core/battle/profiles";
import { equippedCompany, kitBudget, kitSummary } from "../../core/sim/armory";
import { companyCommandCost } from "../../core/sim/companies";
import type { Command, Engine } from "../../core/sim/engine";
import { Cost } from "./hud";
import { Icon } from "./Icon";
import { CompanyPortrait } from "./Portraits";
import { racePicture } from "./raceArt";

const icons: Record<GearSlot, string> = { weapon: "sword", ammunition: "compass", offhand: "sword", armor: "shield", ward: "crystal", potion: "flask", doctrine: "book", utility: "gear", talent: "flag" };
const leftSlots: GearSlot[] = ["weapon", "ammunition", "offhand", "armor", "ward"];
const rightSlots: GearSlot[] = ["potion", "doctrine", "utility", "talent"];
const iconAtlases = [
  { name: "armory-items-1", columns: 4, rows: 3, ids: [
    "hooked_pikes", "ash_spears", "guard_blades", "war_hammers", "cavalry_lances", "rider_sabres",
    "long_staves", "ember_orbs", "piercing_shots", "field_bows", "scatter_charges", "healers_crooks",
  ] },
  { name: "armory-items-2", columns: 4, rows: 3, ids: [
    "mercy_icons", "quilted_robe", "sigil_robes", "riveted_mail", "field_plate", "ward_runes",
    "folding_shields", "brace_buckles", "red_draught", "resolve_draught", "mixed_draught", "hold_line",
  ] },
  { name: "armory-items-3", columns: 4, rows: 3, ids: [
    "fast_advance", "patient_aim", "light_kit", "veteran_banner", "spare_fittings", "parrying_dagger",
    "duel_wand", "arm_buckler", "mercy_censer", "resurrection", "prayer_of_healing", "range_dial",
  ] },
  { name: "armory-talents", columns: 2, rows: 1, ids: ["iron_resolve", "quick_footwork"] },
  { name: "armory-specialists", columns: 2, rows: 2, ids: ["astral_silk", "ranger_leathers", "ready_quiver", "life_charm"] },
  { name: "armory-countermeasures", columns: 2, rows: 2, ids: ["sunder_armor", "dispel_magic", "shattering_shot", "hunters_mark"] },
  { name: "armory-archery", columns: 2, rows: 2, ids: ["yew_longbow", "bodkin_arrows", "explosive_shot", "barbed_shot"] },
  { name: "armory-spellcraft", columns: 2, rows: 2, ids: ["shadow_bolt", "entangling_roots", "power_word_shield", "incinerate"] },
  { name: "armory-specializations", columns: 2, rows: 2, ids: ["demon_skin", "moonfire", "rejuvenation", "mind_blast"] },
];
const gearIcons = new Map(iconAtlases.flatMap(({ ids, ...atlas }) => ids.map((id, tile) => [id, { ...atlas, tile }] as const)));

export function GearIcon({ id, slot }: { id?: Id; slot: GearSlot }) {
  const atlas = id === undefined ? undefined : gearIcons.get(id);
  const picture = id && racePicture(gearById.get(id)?.race ?? "human", "gear", id);
  if (picture) return <span className="gear-icon" aria-hidden="true" style={{ backgroundImage: `url(${picture})`, backgroundSize: "cover" }} />;
  if (!atlas) return <span className="gear-icon gear-icon-empty" aria-hidden="true"><Icon name={icons[slot]} size={26} /></span>;
  const x = (atlas.tile % atlas.columns) * 100 / (atlas.columns - 1);
  const y = Math.floor(atlas.tile / atlas.columns) * 100 / Math.max(1, atlas.rows - 1);
  return <span className="gear-icon" aria-hidden="true" style={{
    backgroundImage: `url(${import.meta.env.BASE_URL}art/${atlas.name}.png)`,
    backgroundSize: `${atlas.columns * 100}% ${atlas.rows * 100}%`, backgroundPosition: `${x}% ${y}%`,
  }} />;
}
const ranks = ["", "I", "II", "III"];
const statLabels = {
  melee: "Walka wręcz", ranged: "Obrażenia dystansowe", range: "Zasięg", defense: "Pancerz", morale: "Morale",
  speed: "Tempo w bitwie", charge: "Premia szarży", heal: "Leczenie", rally: "Podnoszenie morale",
  brace: "Tłumienie szarży", armorPierce: "Przebicie pancerza", splash: "Ostrzał obszarowy", shock: "Nacisk na morale",
  meleeArmorPierce: "Przebicie pancerza w zwarciu", magicWardPierce: "Przebicie osłony magicznej",
  projectileWardPierce: "Przebicie osłony przed pociskami", chill: "Spowolnienie celu", wardAura: "Osłona pobliskich sojuszników",
  magicGuard: "Osłona magiczna", projectileGuard: "Osłona przed pociskami",
  potionHeal: "Mikstura · odzysk liczebności", potionMorale: "Mikstura · odzysk morale",
  closeShotRelief: "Odzysk skuteczności pod presją", resurrectionChance: "Szansa na wskrzeszenie",
};
const percentages = new Set(["charge", "brace", "armorPierce", "splash", "shock", "magicGuard", "projectileGuard", "potionHeal", "closeShotRelief", "resurrectionChance", "meleeArmorPierce", "magicWardPierce", "projectileWardPierce", "chill", "wardAura"]);
const roleLabels: Record<Role, string> = { infantry: "piechota", cavalry: "jazda", ranged: "strzelcy", support: "wsparcie", siege: "załogi" };
const targetExamples: { label: string; role: Role; profile: Partial<CombatProfile> }[] = [
  { label: "Lekka piechota", role: "infantry", profile: { defense: 1 } },
  { label: "Ciężki pancerz", role: "infantry", profile: { defense: 1.65 } },
  { label: "Osłona magiczna", role: "infantry", profile: { defense: 1, magicGuard: .5 } },
  { label: "Osłona przed pociskami", role: "infantry", profile: { defense: 1, projectileGuard: .5 } },
  { label: "Jazda", role: "cavalry", profile: { defense: 1 } },
  { label: "Strzelcy", role: "ranged", profile: { defense: 1 } },
  { label: "Wsparcie", role: "support", profile: { defense: 1 } },
  { label: "Załogi", role: "siege", profile: { defense: 1 } },
];
const format = (n: number) => n.toLocaleString("pl-PL", { maximumFractionDigits: 3 });
const signed = (n: number) => (n > 0 ? "+" : "−") + format(Math.abs(n));

export function ArmoryPanel({ data, engine, onCommand }: { data: GameData; engine: Engine; onCommand: (command: Command) => void }) {
  const factions = engine.state.factions;
  const faction = factions[engine.state.player];
  const legacyCompanies = new Set([
    ...(faction.templates ?? []).map((template) => template.company),
    ...engine.unitsOf(faction.id).flatMap((unit) => unit.companies ?? []),
    ...faction.projects.flatMap((project) => project.kind === "company" && project.company ? [project.company] : []),
  ]);
  const own = new Set(engine.recruitableCompanies(faction.id).map((company) => company.id));
  const catalogue = [...engine.companyById.values()].filter((company) => own.has(company.id) || legacyCompanies.has(company.id));
  const [companyId, setCompanyId] = useState<Id>(catalogue[0]?.id ?? "");
  const [templateId, setTemplateId] = useState<number>();
  const [name, setName] = useState("");
  const [gear, setGear] = useState<Equipment>({});
  const [submitted, setSubmitted] = useState<string>();
  const [openSlot, setOpenSlot] = useState<GearSlot>();
  const company = engine.companyById.get(companyId);
  const completed = faction.research?.completed ?? [];
  const templates = faction.templates?.filter((item) => item.company === companyId) ?? [];
  const techName = (id: Id) => engine.research.technology(faction.id, id)?.name ?? id;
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
    setOpenSlot(undefined);
    setSubmitted(undefined);
  };
  const { cost, load, extraCommand } = kitSummary(gear);
  const budget = kitBudget(company);
  const check = engine.templateCheck(faction.id, company.id, name, gear, templateId);
  const base = profileOf(company);
  const modified = equippedCompany(company, gear);
  const combat = profileOf(modified);
  const compatible = allGear.filter((item) => acceptsGear(company, item));
  const ranged = isRanged(combat);
  const attack = ranged ? combat.ranged : combat.melee;
  const baseline = ranged ? base.ranged : base.melee;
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
      {[leftSlots, rightSlots].map((rail, index) => <div className={`armory-rail armory-rail-${index}`} key={index}>
        {rail.filter((slot) => compatible.some((item) => item.slot === slot)).map((slot) => {
          const choice = gear[slot];
          const item = choice && gearById.get(choice.id);
          const title = gearSlotLabel(company, slot);
          const locked = item && choice && gearRequirements(item, choice.level).some((id) => !completed.includes(id));
          return <button type="button" className="armory-socket" key={slot} aria-label={title} aria-expanded={openSlot === slot}
            aria-controls="armory-gear-picker" onClick={() => setOpenSlot(openSlot === slot ? undefined : slot)}>
            <span className="armory-socket-icon">
              <GearIcon id={item?.id} slot={slot} />
              {choice && <span className="armory-socket-rank">{ranks[choice.level]}</span>}
            </span>
            <span className="armory-socket-text"><strong>{title}</strong><small className={locked ? "gear-bad" : ""}>{item?.name ?? "Podstawowe"}</small></span>
            <span aria-hidden="true" className="armory-chevron">⌄</span>
          </button>;
        })}
      </div>)}
      <figure className="armory-portrait">
        <CompanyPortrait company={company} className="armory-portrait-image" />
        <figcaption>{company.name}</figcaption>
      </figure>
    </div>

    {openSlot && (() => {
      const slot = openSlot;
      const selection = gear[slot];
      const item = selection && gearById.get(selection.id);
      const level = selection?.level ?? 1;
      const missing = item && gearRequirements(item, level).find((id) => !completed.includes(id));
      const options = compatible.filter((entry) => entry.slot === slot);
      return <section id="armory-gear-picker" className="armory-picker" aria-label={`Wybór · ${gearSlotLabel(company, slot)}`}>
        <div className="armory-picker-heading">
          <h4>{gearSlotLabel(company, slot)}</h4>
          <label>Poziom<select aria-label={`Poziom · ${gearSlotLabel(company, slot)}`} value={level} disabled={!item} onChange={(event) => {
            const nextLevel = Number(event.currentTarget.value) as GearLevel;
            if (item) setGear((previous) => ({ ...previous, [slot]: { id: item.id, level: nextLevel } }));
          }}>
            {gearLevels.map((rank) => <option key={rank} value={rank}>{ranks[rank]}</option>)}
          </select></label>
        </div>
        <div className="armory-options">
          <button type="button" aria-pressed={!item} onClick={() => setGear((previous) => {
            const next = { ...previous };
            delete next[slot];
            return next;
          })}><GearIcon slot={slot} /><span className="armory-option-text">Podstawowe</span></button>
          {options.map((option) => <button type="button" key={option.id} aria-pressed={option.id === item?.id}
            onClick={() => setGear((previous) => ({ ...previous, [slot]: { id: option.id, level: option.id === item?.id ? level : 1 } }))}>
            <GearIcon slot={slot} id={option.id} />
            <span className="armory-option-text">{option.name}{option.school && <small>{option.school}</small>}{!completed.includes(option.unlock) && <small className="gear-bad">{techName(option.unlock)}</small>}</span>
          </button>)}
        </div>
        {item && <>
          <div className="armory-modifiers">
          {item.school && <strong>{item.school}</strong>}
          {Object.entries(item.effects).map(([field, amount]) => {
            const percent = percentages.has(field);
            return <span key={field} className={amount > 0 ? "gear-good" : "gear-bad"}>
              {statLabels[field as keyof typeof statLabels]} {signed(amount * level * (percent ? 100 : 1))}{percent && "%"}
            </span>;
          })}
          {Object.entries(item.versus ?? {}).map(([role, damage]) => <span key={role} className={damage > 0 ? "gear-good" : "gear-bad"}>
            {roleLabels[role as Role]} {signed(damage * level * 100)}%
          </span>)}
          </div>
          <small className={missing ? "gear-bad" : "armory-unlock"}>
            {missing ? `Wymaga · ${techName(missing)}` : `Odblokowano · ${gearRequirements(item, level).map(techName).at(-1)}`}
            {slot === "potion" && " · Raz na bitwę"}
            {item.id === "resurrection" && " · Jedna próba na stronę na bitwę, przywraca jednego żołnierza"}
          </small>
        </>}
      </section>;
    })()}

    <div className="armory-summary">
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
    </div>

    <details className="armory-matchups">
      <summary>Porównaj kontry · {ranged ? "ostrzał" : "walka wręcz"}</summary>
      <dl>{targetExamples.map(({ label, role, profile }) => {
        const enemy = { ...base, magicGuard: 0, projectileGuard: 0, ...profile };
        const before = baseline * attackDefense(base, enemy, role, ranged);
        const after = attack * attackDefense(combat, enemy, role, ranged);
        const delta = before > 0 ? Math.round((after / before - 1) * 100) : 0;
        return <div key={label}><dt>{label}</dt><dd>{format(after)}
          {delta !== 0 && <span className={delta > 0 ? "gear-good" : "gear-bad"}> {signed(delta)}%</span>}
        </dd></div>;
      })}</dl>
      <small>Obrażenia na jednostkę przeciw przykładowym celom, bez terenu, szarży i obrażeń obszarowych.</small>
    </details>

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

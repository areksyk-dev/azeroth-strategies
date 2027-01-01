import { existsSync } from "node:fs";
import { gearCatalogue } from "../src/core/data/armory";
import { GearIcon } from "../src/game/ui/ArmoryPanel";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { companyLevels, companyProfile } from "../src/core/sim/companies";
import { Engine } from "../src/core/sim/engine";
import { Recruitment } from "../src/game/ui/Recruitment";
import { ArmyPortrait, CompanyPortrait, HeroPortrait } from "../src/game/ui/Portraits";
import { testData } from "./helpers";

it("keeps a hero's portrait tile when moving to the older atlas", () => {
  const leader = { name: "Tobias Wain", candidate: "tobias", birthYear: -33 };
  const young = renderToStaticMarkup(createElement(HeroPortrait, { leader, year: 16 }));
  const elder = renderToStaticMarkup(createElement(HeroPortrait, { leader, year: 17 }));
  expect(young).toContain("art/leader-portraits.png");
  expect(elder).toBe(young.replace("leader-portraits.png", "leader-portraits-elder.png"));
  const scout = renderToStaticMarkup(createElement(HeroPortrait, { leader: { name: "Brenna Hale", birthYear: -30 }, year: 1 }));
  expect(scout).toContain("art/leader-portraits.png");
  expect(scout).toContain(" 100%");
});

it("uses the illustration for the troop type with the most soldiers", () => {
  const companies = testData().content.companies ?? [];
  const infantry = companies.find(({ role }) => role === "infantry")!;
  const cavalry = companies.find(({ role }) => role === "cavalry")!;
  const art = renderToStaticMarkup(createElement(ArmyPortrait, { companies: [infantry, cavalry, cavalry] }));
  expect(art).toBe(renderToStaticMarkup(createElement(CompanyPortrait, { company: cavalry })));
});

it("gives all five levels of every company unique names and illustrations", () => {
  // The guards of the sleeping powers borrow the figures of ordinary companies.
  const companies = (testData().content.companies ?? []).filter((company) => !company.id.startsWith("pw_"));
  const portraits = companies.flatMap((company) => companyLevels.map((level) =>
    renderToStaticMarkup(createElement(CompanyPortrait, { company: companyProfile(company, level) })),
  ));
  expect(portraits).toHaveLength(100);
  expect(new Set(portraits).size).toBe(100);
  const names = companies.flatMap((company) => companyLevels.map((level) => companyProfile(company, level).name));
  expect(new Set(names).size).toBe(100);
});

it("shows the illustration before the details of every recruitable company", () => {
  const data = testData();
  const engine = Engine.newGame(data);
  const html = renderToStaticMarkup(createElement(Recruitment, {
    data, engine, city: engine.capitalCity(engine.state.player)!, onCommand: () => {},
  }));
  const cards = [...html.matchAll(/<article class="leadership-card parchment army-recruit-card">(.*?)<\/article>/g)];
  const catalogue = engine.recruitableCompanies();
  expect(cards).toHaveLength(catalogue.length);
  expect(cards.length).toBeGreaterThan(0);
  for (const [index, company] of catalogue.entries()) {
    const body = cards[index][1];
    const atlas = body.match(/^<div class="army-recruit-art">.*art\/(companies-[a-z]+\.(?:png|webp)).*<div class="army-recruit-details">/)?.[1];
    expect(atlas).toBeDefined();
    expect(existsSync(new URL(`../public/art/${atlas}`, import.meta.url))).toBe(true);
    expect(body).toContain(`aria-label="Werbuj ${company.name}"`);
    expect(body).toContain(`aria-label="Poziom 5 · ${company.rankNames?.[3]}"`);
  }
});

it("assigns every item variant a separate generated icon tile backed by an asset", () => {
  const icons = gearCatalogue.map(({ id, slot }) => renderToStaticMarkup(createElement(GearIcon, { id, slot })));
  expect(new Set(icons).size).toBe(gearCatalogue.length);
  for (const icon of icons) {
    const file = icon.match(/art\/(armory-[a-z0-9-]+\.png)/)?.[1];
    expect(file).toBeDefined();
    expect(existsSync(new URL(`../public/art/${file}`, import.meta.url))).toBe(true);
  }
});

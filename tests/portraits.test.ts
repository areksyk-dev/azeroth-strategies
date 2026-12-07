import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { companyLevels, companyProfile } from "../src/core/sim/companies";
import { Engine } from "../src/core/sim/engine";
import { ArmyPanel } from "../src/game/ui/ArmyPanel";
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
  const companies = testData().content.companies ?? [];
  const portraits = companies.flatMap((company) => companyLevels.map((level) =>
    renderToStaticMarkup(createElement(CompanyPortrait, { company: companyProfile(company, level) })),
  ));
  expect(portraits).toHaveLength(105);
  expect(new Set(portraits).size).toBe(105);
  const names = companies.flatMap((company) => companyLevels.map((level) => companyProfile(company, level).name));
  expect(new Set(names).size).toBe(105);
});

it("shows the illustration before the details of every recruitable company", () => {
  const data = testData();
  const engine = Engine.newGame(data);
  const html = renderToStaticMarkup(createElement(ArmyPanel, {
    data, engine, preferredCity: null, onCommand: () => {}, onFocus: () => {}, onClose: () => {},
  }));
  const cards = [...html.matchAll(/<article class="leadership-card parchment army-recruit-card">(.*?)<\/article>/g)];
  expect(cards).toHaveLength(engine.companyById.size);
  expect(cards.length).toBeGreaterThan(0);
  for (const [index, company] of [...engine.companyById.values()].entries()) {
    const body = cards[index][1];
    expect(body).toMatch(/^<div class="army-recruit-art">.*art\/companies-[a-z]+\.png.*<div class="army-recruit-details">/);
    expect(body).toContain(`aria-label="Werbuj ${company.name}"`);
    expect(body).toContain(`aria-label="Poziom 5 · ${company.rankNames?.[3]}"`);
  }
});

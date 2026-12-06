import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ArmyPortrait, HeroPortrait } from "../src/game/ui/Portraits";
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
  expect(art).toContain("art/army-portraits.png");
  expect(art).toContain("background-position:0% 100%");
});

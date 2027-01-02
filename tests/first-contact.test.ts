import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Engine } from "../src/core/sim/engine";
import { loadGameData } from "../src/shared/loadData";

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const text = readFileSync(new URL(`../public/data/${url.replace(/^.*?data\//, "")}`, import.meta.url), "utf8");
    return { ok: true, json: async () => JSON.parse(text), text: async () => text };
  });
  vi.stubGlobal("location", { search: "" });
});

const campaign = async (realm = "f_crown") => Engine.newGame(await loadGameData(new URLSearchParams({ realm })));
const month = (e: Engine) => { for (let i = 0; i < 30; i++) e.step(); };
/** Lets the realm see one of the other's towns. */
const show = (e: Engine, who: string, other: string) => e.state.factions[who].surveyed.push(e.owned(other)[0]);

describe("first contact", () => {
  it("starts knowing only the power of one's own people, with no alliance sworn", async () => {
    const e = await campaign();
    expect(e.diplomacy.contacts("f_crown")).toEqual(["p_stormwind"]);
    expect(e.diplomacy.contacts("f_senjin")).toEqual(["p_orgrimmar"]);
    expect(e.diplomacy.contacts("f_gnomeregan")).toEqual(["p_ironforge"]);
    expect(e.diplomacy.fed.all()).toEqual([]);
  });

  it("needs a diplomat once strangers are seen", async () => {
    const e = await campaign();
    const d = e.diplomacy, other = "f_ironforge";
    expect(d.strangers("f_crown").map((x) => x.faction)).not.toContain(other);
    show(e, "f_crown", other);
    expect(d.strangers("f_crown").map((x) => x.faction)).toContain(other);
    expect(d.contact("f_crown", other)).toBe(false);
    expect(d.knownName("f_crown", other)).toBe("Nieznana frakcja");
    expect(e.apply({ type: "diplomacy", faction: "f_crown", act: { kind: "firstContact", target: other, envoy: true, stance: "friendly" } }).ok).toBe(true);
    expect(d.envoysUsed("f_crown")).toBe(1);
    for (let i = 0; i < 9 && !d.contact("f_crown", other); i++) month(e);
    expect(d.contact("f_crown", other)).toBe(true);
    expect(d.contact(other, "f_crown")).toBe(true);
    expect(d.envoysUsed("f_crown")).toBe(0);
    expect(d.opinionLines(other, "f_crown").map((l) => l.label)).toContain("Serdeczne powitanie");
    // Two crowns of one bloc: the player is invited rather than signed up.
    const invite = e.state.diplomacy!.proposals.find((p) => p.to === "f_crown" && p.kind === "fedFound")!;
    expect(e.apply({ type: "diplomacy", faction: "f_crown", act: { kind: "answer", proposal: invite.id, accept: true } }).ok).not.toBe(false);
    expect(d.fed.of("f_crown")?.members.sort()).toEqual(["f_crown", other]);
  });

  it("leaves campaigns without the rule as they were", async () => {
    const e = await campaign();
    delete e.diplomacy.state.met;
    show(e, "f_crown", "f_ironforge");
    expect(e.diplomacy.contact("f_crown", "f_ironforge")).toBe(true);
    expect(e.diplomacy.strangers("f_crown")).toEqual([]);
  });
});

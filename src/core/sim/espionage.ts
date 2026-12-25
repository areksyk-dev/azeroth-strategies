import type { Id } from "../data/types";
import type { CommandResult } from "./engine";
import { nextRandom } from "./engine";
import { addBag, canAfford } from "./state";
import type { DiplomacySystem, Line } from "./diplomacy";

/**
 * Espionage (GDD 20). A diplomat set to "spy network" builds a network inside the target (0–100);
 * without one it decays. Operations need a network, cost gold and influence, take months, and at
 * the end succeed or fail and may be traced back. The target's idle diplomats guard its court
 * (counter-intelligence). Being caught gives the victim a casus belli. Forsaken, SI:7, the Defias
 * and the Cult (trait "Sieć cieni") are better at it.
 */

export interface Operation {
  id: number;
  op: Id;
  by: Id;
  target: Id;
  /** For "frame": who should think worse of the target. */
  third?: Id;
  monthsLeft: number;
}

export class EspionageSystem {
  constructor(private d: DiplomacySystem) {}

  private get e() {
    return this.d.engine;
  }

  network(a: Id, b: Id) {
    return this.d.peek(a, b)?.network ?? 0;
  }

  /** The target's counter-intelligence: idle diplomats guard the court. */
  defenseLines(f: Id): Line[] {
    const idle = Math.max(0, this.d.envoys(f) - this.d.envoysUsed(f));
    const lines: Line[] = [{ label: "Straż dworu", value: 15 }];
    if (idle) lines.push({ label: `Wolni dyplomaci (${idle})`, value: idle * 10 });
    if (this.d.traits(f).includes("shadow_network")) lines.push({ label: "Sieć cieni", value: 15 });
    return lines;
  }

  defense(f: Id) {
    return this.defenseLines(f).reduce((s, l) => s + l.value, 0);
  }

  private mul(f: Id, k: "opsMul" | "detectMul") {
    return this.d.effects(f).reduce((m, x) => m * (x[k] ?? 1), 1);
  }

  /** Chance of success and of being caught, line by line. */
  odds(by: Id, target: Id, op: Id) {
    const def = this.d.def.operations[op];
    const net = this.network(by, target);
    const lines: Line[] = [
      { label: "Podstawa", value: 50 },
      { label: `Sieć (${Math.round(net)})`, value: Math.round(net / 2) },
      { label: "Trudność", value: -def.difficulty },
      { label: "Kontrwywiad celu", value: -Math.round(this.defense(target) / 2) },
    ];
    const raw = lines.reduce((s, l) => s + l.value, 0) * this.mul(by, "opsMul");
    const success = Math.max(5, Math.min(95, Math.round(raw)));
    const detect = Math.max(2, Math.min(90, Math.round(def.detection * 100 * this.mul(by, "detectMul") * (1 + this.defense(target) / 100) * (1 - net / 200))));
    return { success, detect, lines };
  }

  running(by: Id, target?: Id) {
    return (this.e.state.diplomacy?.operations ?? []).filter((o) => o.by === by && (!target || o.target === target));
  }

  canStart(by: Id, target: Id, op: Id, third?: Id): CommandResult {
    const def = this.d.def.operations[op];
    if (!def) return { ok: false, reason: "Nieznana operacja." };
    if (by === target || !this.e.state.factions[target]) return { ok: false, reason: "Nieznana frakcja." };
    if (!this.d.contact(by, target)) return { ok: false, reason: "Nie znamy ich." };
    if (this.d.enclave(target) || (third && this.d.enclave(third))) return { ok: false, reason: "Neutralna enklawa nie ma tajemnic wartych agentów." };
    if (this.running(by, target).length) return { ok: false, reason: "Nasi agenci już działają u nich." };
    if (this.network(by, target) < def.network) return { ok: false, reason: `Za słaba sieć informatorów (${Math.round(this.network(by, target))} z ${def.network}).` };
    if (op === "frame" && (!third || third === target || third === by || !this.d.contact(by, third))) return { ok: false, reason: "Wskaż trzecią stronę, którą znamy." };
    if (!canAfford(this.e.state.factions[by].resources, def.cost)) return { ok: false, reason: "Brak środków." };
    return { ok: true };
  }

  start(by: Id, target: Id, op: Id, third?: Id): CommandResult {
    const r = this.canStart(by, target, op, third);
    if (!r.ok) return r;
    const def = this.d.def.operations[op];
    addBag(this.e.state.factions[by].resources, def.cost, -1);
    (this.d.state.operations ??= []).push({ id: this.e.state.nextId++, op, by, target, ...(third ? { third } : {}), monthsLeft: def.months });
    return { ok: true, reason: `${def.name}: agenci ruszają (${def.months} mies.).` };
  }

  monthly() {
    const s = this.e.state.diplomacy;
    if (!s) return;
    const r = this.d.def.rules;
    // Networks grow where a diplomat works on them, else they wither.
    for (const [k, rel] of Object.entries(s.relations)) {
      const [a] = k.split(">");
      if (rel.envoy === "spy") rel.network = Math.min(100, (rel.network ?? 0) + r.networkGrowth * this.mul(a, "opsMul"));
      else if (rel.network) rel.network = Math.max(0, rel.network - r.networkDecay);
      if (rel.network !== undefined) rel.network = Math.round(rel.network * 10) / 10;
      if (rel.exposed && --rel.exposed <= 0) delete rel.exposed;
    }
    for (const o of [...(s.operations ?? [])]) {
      if (--o.monthsLeft > 0) continue;
      s.operations = s.operations!.filter((x) => x !== o);
      if (!this.e.state.factions[o.by] || !this.e.state.factions[o.target]) continue;
      this.resolve(o);
    }
  }

  private resolve(o: Operation) {
    const { success, detect } = this.odds(o.by, o.target, o.op);
    const def = this.d.def.operations[o.op];
    const won = nextRandom(this.e.state) * 100 < success;
    const caught = nextRandom(this.e.state) * 100 < detect;
    const rel = this.d.rel(o.by, o.target);
    const lines: string[] = [];
    if (won) lines.push(...this.effect(o));
    else rel.network = Math.max(0, (rel.network ?? 0) - 10);
    if (caught) {
      rel.network = Math.max(0, (rel.network ?? 0) - 30);
      this.d.addMod(o.target, o.by, "caughtSpying");
      this.d.addGrievance(o.target, o.by, "espionage", 60);
      this.d.rel(o.target, o.by).trust = Math.max(0, this.d.trust(o.target, o.by) - 15);
      this.d.notify(o.target, `Szpiedzy ${this.d.name(o.by)}`, `Schwytaliśmy agentów (${def.name}). Mamy powód do wojny: Odwet za szpiegów.`, []);
    }
    this.d.notify(o.by, `${def.name}: ${won ? "sukces" : "porażka"}`, `${this.d.name(o.target)}${caught ? ": nasi agenci wpadli." : "."}`, lines.length ? lines : [won ? "Zadanie wykonane" : "Sieć osłabiona"]);
    this.e.log(o.by, `${def.name} u ${this.d.name(o.target)}: ${won ? "sukces" : "porażka"}${caught ? ", agenci schwytani" : ""}.`);
  }

  private effect(o: Operation): string[] {
    const e = this.e;
    const t = e.state.factions[o.target], me = e.state.factions[o.by];
    switch (o.op) {
      case "gatherIntel":
        this.d.rel(o.by, o.target).exposed = 12;
        return ["Pełny wywiad przez 12 mies."];
      case "stealTech": {
        const gained: Record<Id, number> = {};
        for (const [k, v] of Object.entries(t.income)) if (k.startsWith("research") && v > 0) gained[k] = Math.round(v * 0.3 * 6);
        addBag(me.resources, gained);
        return Object.entries(gained).map(([k, v]) => `+${v} ${e.content.resources.find((r) => r.id === k)?.name ?? k}`);
      }
      case "sabotage": {
        const out: string[] = [];
        for (const k of ["wood", "stone", "ore", "alloys"]) {
          const lost = Math.floor((t.resources[k] ?? 0) * 0.2);
          if (lost) { t.resources[k] -= lost; out.push(`${e.content.resources.find((r) => r.id === k)?.name ?? k} −${lost}`); }
        }
        return out;
      }
      case "destabilize": {
        const lost = Math.min(50, Math.floor((t.resources.unity ?? 0) * 0.3));
        t.resources.unity = (t.resources.unity ?? 0) - lost;
        this.d.changeReputation(o.target, -5);
        return [`Jedność celu −${lost}`, "Reputacja celu −5"];
      }
      case "incite": {
        for (const sub of this.d.subjectsOf(o.target)) this.d.addMod(sub, o.target, "incited", -15);
        for (const w of this.d.wars()) if (this.d.sideOf(w, o.target)) w.exhaustion[o.target] = Math.min(100, (w.exhaustion[o.target] ?? 0) + 10);
        return ["Wasale celu burzą się", "Wyczerpanie wojną celu +10"];
      }
      case "frame":
        if (o.third) this.d.addMod(o.third, o.target, "framed");
        return [`${this.d.name(o.third ?? "")} myśli gorzej o ${this.d.name(o.target)}`];
    }
    return [];
  }
}

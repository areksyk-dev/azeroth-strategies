import { useState } from "react";
import type { ContentDef, Vec2, WorldDef } from "../core/data/types";
import { roadDays } from "../core/geo/roads";
import type { Issue } from "../core/data/validate";
import type { Selection } from "./Editor";
import { importImage, type ImportReport } from "./importImage";
import { mergeWorld, slugId, updateRegion } from "./model";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="ed-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Text input that commits on blur/Enter, so typing a name is one undo step. */
function TextInput({ value, onCommit, mono }: { value: string; onCommit: (v: string) => void; mono?: boolean }) {
  const [v, setV] = useState(value);
  const [base, setBase] = useState(value);
  if (base !== value) {
    setBase(value);
    setV(value);
  }
  return (
    <input
      className={mono ? "mono" : ""}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function PropertiesPanel({ world, content, sel, onChange, onSelect, onDelete }: { world: WorldDef; content: ContentDef; sel: NonNullable<Selection>; onChange: (w: WorldDef) => void; onSelect: (s: Selection) => void; onDelete: () => void }) {
  const clone = () => structuredClone(world);

  if (sel.kind === "region") {
    const r = world.regions.find((x) => x.id === sel.id);
    if (!r) return <p className="muted pad">Brak podregionu.</p>;
    const roads = world.roads.filter((l) => l.a === r.id || l.b === r.id);
    const settl = world.settlements.filter((s) => s.region === r.id);
    return (
      <div className="ed-props">
        <h3>Podregion</h3>
        <Field label="Nazwa">
          <TextInput value={r.name} onCommit={(name) => onChange(updateRegion(world, r.id, { name }))} />
        </Field>
        <Field label="Identyfikator">
          <TextInput
            mono
            value={r.id}
            onCommit={(id) => {
              if (!id || world.regions.some((x) => x.id === id)) return;
              onChange(updateRegion(world, r.id, { id }));
              onSelect({ kind: "region", id });
            }}
          />
        </Field>
        <button className="small" onClick={() => {
          const id = slugId("r_", r.name, world.regions.filter((x) => x.id !== r.id).map((x) => x.id));
          onChange(updateRegion(world, r.id, { id }));
          onSelect({ kind: "region", id });
        }}>Identyfikator z nazwy</button>
        <Field label="Teren">
          <select value={r.terrain} onChange={(e) => onChange(updateRegion(world, r.id, { terrain: e.target.value }))}>
            {content.terrains.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Region">
          <select value={r.area ?? ""} onChange={(e) => onChange(updateRegion(world, r.id, { area: e.target.value || undefined }))}>
            <option value="">—</option>
            {world.areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="muted tiny">
          {r.parts.length} {r.parts.length > 1 ? "części" : "część"}, {r.parts.reduce((s, p) => s + p.length, 0)} wierzchołków. Ważne: identyfikator jest trwały – zapisy gier i scenariusze odwołują się do niego.
        </p>
        <h3>Drogi ({roads.length})</h3>
        <ul className="ed-list">
          {roads.map((l) => {
            const other = l.a === r.id ? l.b : l.a;
            return (
              <li key={l.id}>
                <button className="linkbtn" onClick={() => onSelect({ kind: "road", id: l.id })}>
                  → {world.regions.find((x) => x.id === other)?.name ?? other}
                </button>
                <span className="muted tiny">
                  {content.roadKinds.find((k) => k.id === l.kind)?.name ?? l.kind} · {roadDays(world, content, l)} dni
                </span>
              </li>
            );
          })}
        </ul>
        <h3>Osady ({settl.length})</h3>
        <ul className="ed-list">
          {settl.map((s) => (
            <li key={s.id}>
              <button className="linkbtn" onClick={() => onSelect({ kind: "settlement", id: s.id })}>
                {s.name}
              </button>
              <span className="muted tiny">{content.settlementKinds.find((k) => k.id === s.kind)?.name}</span>
            </li>
          ))}
        </ul>
        <button className="danger" onClick={onDelete}>Usuń podregion</button>
      </div>
    );
  }

  if (sel.kind === "settlement") {
    const s = world.settlements.find((x) => x.id === sel.id);
    if (!s) return null;
    const set = (patch: Partial<typeof s>) => {
      const w = clone();
      Object.assign(w.settlements.find((x) => x.id === s.id)!, patch);
      onChange(w);
    };
    return (
      <div className="ed-props">
        <h3>Osada</h3>
        <Field label="Nazwa">
          <TextInput value={s.name} onCommit={(name) => set({ name })} />
        </Field>
        <Field label="Identyfikator">
          <TextInput mono value={s.id} onCommit={(id) => id && !world.settlements.some((x) => x.id === id) && (set({ id }), onSelect({ kind: "settlement", id }))} />
        </Field>
        <Field label="Typ">
          <select value={s.kind} onChange={(e) => set({ kind: e.target.value })}>
            {content.settlementKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Podregion">
          <span className="mono">{world.regions.find((r) => r.id === s.region)?.name ?? s.region}</span>
        </Field>
        <Field label="Rola">
          <select
            value={s.role ?? ""}
            onChange={(e) => {
              const role = (e.target.value || undefined) as typeof s.role;
              const w = clone();
              // Only one main town per subregion: the old one becomes a site.
              if (role === "center") for (const o of w.settlements) if (o.region === s.region && o.id !== s.id && o.role === "center") o.role = "site";
              Object.assign(w.settlements.find((x) => x.id === s.id)!, { role });
              onChange(w);
            }}
          >
            <option value="">(domyślnie)</option>
            <option value="center">Miasto główne podregionu</option>
            <option value="site">Podlokacja (miejsce na podposterunek)</option>
          </select>
        </Field>
        <p className="muted tiny">Posterunek w mieście głównym zajmuje cały podregion. Podlokacje (farmy, kopalnie, obozy) dostają własne podposterunki.</p>
        <p className="muted tiny">Przeciągnij kropkę, by przesunąć osadę. Podregion przypisuje się sam (przycisk „Przypisz osady”).</p>
        <button className="danger" onClick={onDelete}>Usuń osadę</button>
      </div>
    );
  }

  if (sel.kind === "road") {
    const r = world.roads.find((x) => x.id === sel.id);
    if (!r) return null;
    const set = (patch: Partial<typeof r>) => {
      const w = clone();
      Object.assign(w.roads.find((x) => x.id === r.id)!, patch);
      onChange(w);
    };
    return (
      <div className="ed-props">
        <h3>Droga</h3>
        <Field label="Nazwa">
          <TextInput value={r.name ?? ""} onCommit={(name) => set({ name: name || undefined })} />
        </Field>
        <Field label="Rodzaj">
          <select value={r.kind} onChange={(e) => set({ kind: e.target.value })}>
            {content.roadKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name} ({k.speed}/dzień{k.terrainAffected ? ", zależy od terenu" : ""})
              </option>
            ))}
          </select>
        </Field>
        <p>
          <button className="linkbtn" onClick={() => onSelect({ kind: "region", id: r.a })}>{world.regions.find((x) => x.id === r.a)?.name ?? r.a}</button> ↔{" "}
          <button className="linkbtn" onClick={() => onSelect({ kind: "region", id: r.b })}>{world.regions.find((x) => x.id === r.b)?.name ?? r.b}</button>
        </p>
        <p className="muted tiny">Czas przejścia: {roadDays(world, content, r)} dni.</p>
        <p className="muted tiny">{r.points.length} punktów.</p>
        <button className="danger" onClick={onDelete}>Usuń drogę</button>
      </div>
    );
  }

  if (sel.kind === "feature") {
    const f = (world.features ?? []).find((x) => x.id === sel.id);
    if (!f) return null;
    const set = (patch: Partial<typeof f>) => {
      const w = clone();
      Object.assign(w.features!.find((x) => x.id === f.id)!, patch);
      onChange(w);
    };
    return (
      <div className="ed-props">
        <h3>Obiekt terenu</h3>
        <Field label="Rodzaj">
          <select value={f.kind} onChange={(e) => set({ kind: e.target.value as typeof f.kind })}>
            <option value="lake">Jezioro</option>
            <option value="sea">Morze</option>
            <option value="river">Rzeka</option>
            <option value="lava">Lawa</option>
            <option value="mountains">Góry</option>
            <option value="ridge">Skarpa</option>
          </select>
        </Field>
        <Field label="Nazwa">
          <TextInput value={f.name ?? ""} onCommit={(name) => set({ name: name || undefined })} />
        </Field>
        {f.width !== undefined && (
          <Field label={f.kind === "lava" ? "Szerokość potoku lawy" : "Szerokość rzeki"}>
            <input type="number" min={1} max={60} value={f.width} onChange={(e) => set({ width: Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
        )}
        <p className="muted tiny">
          {f.width !== undefined ? `${f.points.length} punktów przebiegu.` : `${f.points.length} punktów obrysu${f.holes?.length ? `, wyspy: ${f.holes.length}` : ""}.`} To tylko wygląd mapy: przejścia wyznaczają drogi.
        </p>
        <button className="danger" onClick={onDelete}>Usuń obiekt</button>
      </div>
    );
  }

  if (sel.kind === "vertex") {
    const v = world.vertices[sel.id];
    if (!v) return null;
    const users = world.regions.filter((r) => r.parts.some((p) => p.includes(sel.id)));
    return (
      <div className="ed-props">
        <h3>Wierzchołek {sel.id}</h3>
        <p className="mono">
          {v[0]}, {v[1]}
        </p>
        <p className="muted tiny">Używany przez: {users.map((u) => u.name).join(", ") || "—"}</p>
        <button className="danger" onClick={onDelete}>Usuń wierzchołek</button>
      </div>
    );
  }

  // World
  return (
    <div className="ed-props">
      <h3>Świat</h3>
      <Field label="Nazwa">
        <TextInput value={world.name} onCommit={(name) => onChange({ ...world, name })} />
      </Field>
      <Field label="Identyfikator">
        <TextInput mono value={world.id} onCommit={(id) => id && onChange({ ...world, id })} />
      </Field>
      <Field label="Szerokość">
        <TextInput mono value={String(world.size[0])} onCommit={(v) => +v > 0 && onChange({ ...world, size: [+v, world.size[1]] })} />
      </Field>
      <Field label="Wysokość">
        <TextInput mono value={String(world.size[1])} onCommit={(v) => +v > 0 && onChange({ ...world, size: [world.size[0], +v] })} />
      </Field>
      <p className="muted tiny">Wersja danych: {world.dataVersion} (rośnie przy każdym eksporcie).</p>
      <h3>Kontynenty</h3>
      <ul className="ed-list">
        {world.continents.map((c, i) => (
          <li key={c.id}>
            <TextInput
              value={c.name}
              onCommit={(name) => {
                const w = clone();
                w.continents[i].name = name;
                onChange(w);
              }}
            />
            <span className="muted tiny mono">{c.id}</span>
          </li>
        ))}
      </ul>
      <button
        className="small"
        onClick={() => {
          const w = clone();
          const n = w.continents.length + 1;
          w.continents.push({ id: slugId("c_", `continent ${n}`, w.continents.map((x) => x.id)), name: `Continent ${n}` });
          onChange(w);
        }}
      >
        + Dodaj kontynent
      </button>
      <h3>Regiony</h3>
      <ul className="ed-list">
        {world.areas.map((a, i) => (
          <li key={a.id}>
            <TextInput
              value={a.name}
              onCommit={(name) => {
                const w = clone();
                w.areas[i].name = name;
                onChange(w);
              }}
            />
            <select
              value={a.continent ?? ""}
              title="Kontynent"
              onChange={(e) => {
                const w = clone();
                w.areas[i].continent = e.target.value || undefined;
                onChange(w);
              }}
            >
              <option value="">—</option>
              {world.continents.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <span className="muted tiny">{world.regions.filter((r) => r.area === a.id).length} podr.</span>
          </li>
        ))}
      </ul>
      <button
        className="small"
        onClick={() => {
          const w = clone();
          const n = w.areas.length + 1;
          w.areas.push({ id: slugId("a_", `region ${n}`, w.areas.map((x) => x.id)), name: `Region ${n}`, continent: w.continents[0]?.id });
          onChange(w);
        }}
      >
        + Dodaj region
      </button>
      <p className="muted tiny">Mapa ma trzy poziomy: kontynent → region → podregion. Kliknij podregion na mapie, aby edytować jego nazwę, teren, region i drogi.</p>
    </div>
  );
}

export function ValidationPanel({ issues, onPick }: { issues: Issue[]; onPick: (i: Issue) => void }) {
  if (!issues.length) return <p className="pad ok">Dane są poprawne. Można eksportować.</p>;
  return (
    <ul className="ed-issues">
      {issues.map((i, n) => (
        <li key={n} className={i.severity} onClick={() => onPick(i)}>
          <b>{i.severity === "error" ? "Błąd" : "Uwaga"}</b> {i.message}
        </li>
      ))}
    </ul>
  );
}

export function ReferenceControls(p: {
  has: boolean;
  visible: boolean;
  onVisible: (v: boolean) => void;
  reference?: WorldDef["reference"];
  onChange: (r: NonNullable<WorldDef["reference"]>) => void;
  onFile: (f: File) => void;
  onFit: () => void;
}) {
  const r = p.reference ?? { x: 0, y: 0, scale: 1, opacity: 0.6 };
  return (
    <div className="ed-ref">
      <div className="ed-ref-title">Podkład</div>
      <label className="filebtn">
        Wczytaj obraz…
        <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && p.onFile(e.target.files[0])} />
      </label>
      {p.has && (
        <>
          <label className="row">
            <input type="checkbox" checked={p.visible} onChange={(e) => p.onVisible(e.target.checked)} /> widoczny
          </label>
          <label>
            Krycie
            <input type="range" min={0} max={1} step={0.05} value={r.opacity} onChange={(e) => p.onChange({ ...r, opacity: +e.target.value })} />
          </label>
          <label>
            Skala
            <input type="number" step={0.01} value={r.scale} onChange={(e) => p.onChange({ ...r, scale: +e.target.value || 1 })} />
          </label>
          <label>
            X
            <input type="number" value={r.x} onChange={(e) => p.onChange({ ...r, x: +e.target.value })} />
          </label>
          <label>
            Y
            <input type="number" value={r.y} onChange={(e) => p.onChange({ ...r, y: +e.target.value })} />
          </label>
          <button className="small" onClick={p.onFit}>Dopasuj do mapy</button>
        </>
      )}
      <p className="tiny muted">Obraz zostaje tylko w tej przeglądarce, nie trafia do danych gry.</p>
    </div>
  );
}

async function decodePng(file: File) {
  const bmp = await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, bmp.width, bmp.height);
}

export function ImportDialog({ world, onClose, onImported }: { world: WorldDef; onClose: () => void; onImported: (w: WorldDef, png: File, replaced: boolean) => void }) {
  const [png, setPng] = useState<File | null>(null);
  const [csv, setCsv] = useState<File | null>(null);
  const [simplify, setSimplify] = useState(1.5);
  const [mode, setMode] = useState<"auto" | "exact" | "legend">("auto");
  const [areaName, setAreaName] = useState("Region 1");
  const [target, setTarget] = useState<"replace" | "add">("replace");
  const [continent, setContinent] = useState<string>(world.continents[0]?.id ?? "");
  const [newContinent, setNewContinent] = useState("Continent 1");
  const [offset, setOffset] = useState<Vec2>([world.size[0] + 40, 0]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ world: WorldDef; report: ImportReport } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!png) return;
    setBusy(true);
    setError(null);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const img = await decodePng(png);
      const contName = target === "add" && continent ? world.continents.find((c) => c.id === continent)?.name : newContinent;
      const r = importImage(img, {
        csv: csv ? await csv.text() : undefined,
        mode,
        simplify,
        areaName,
        continentName: contName,
        worldName: contName,
        worldId: png.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      });
      setResult(r);
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  };

  const accept = () => {
    if (!result || !png) return;
    if (target === "replace") return onImported(result.world, png, true);
    let base = world, cid = continent;
    if (!cid) {
      base = structuredClone(world);
      cid = slugId("c_", newContinent, base.continents.map((c) => c.id));
      base.continents.push({ id: cid, name: newContinent });
    }
    onImported(mergeWorld(base, result.world, offset, cid), png, false);
  };

  return (
    <div className="ed-modal-bg" onClick={onClose}>
      <div className="ed-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Import mapy z obrazka</h2>
        <p className="tiny muted">
          Jeden obrazek = jeden region; jego kolorowe pola to podregiony. Dwa rodzaje obrazków: płaskie kolory (PNG bez wygładzania, drogi w kolorach zarezerwowanych) albo malowana mapa (JPG/PNG z teksturą) z legendą w CSV: wtedy regionami są tylko kolory z legendy, czarne ciągłe linie to trakty, przerywane to drogi. CSV: <code>kolor,nazwa,teren</code>. Szczegóły w docs/MAP_IMAGE_FORMAT.md.
        </p>
        <label className="ed-field">
          <span>Obraz (PNG lub JPG)</span>
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => setPng(e.target.files?.[0] ?? null)} />
        </label>
        <label className="ed-field">
          <span>CSV legendy (kolor,nazwa,teren)</span>
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => setCsv(e.target.files?.[0] ?? null)} />
        </label>
        <label className="ed-field">
          <span>Rodzaj obrazka</span>
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="auto">Rozpoznaj sam</option>
            <option value="exact">Płaskie kolory</option>
            <option value="legend">Malowana mapa + legenda CSV</option>
          </select>
        </label>
        <label className="ed-field">
          <span>Nazwa regionu (cały obrazek)</span>
          <input value={areaName} onChange={(e) => setAreaName(e.target.value)} />
        </label>
        <label className="ed-field">
          <span>Co zrobić</span>
          <select value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
            <option value="replace">Nowa mapa (zastąp obecną)</option>
            <option value="add">Dodaj jako nowy region do obecnej mapy</option>
          </select>
        </label>
        {target === "add" && (
          <>
            <label className="ed-field">
              <span>Kontynent</span>
              <select value={continent} onChange={(e) => setContinent(e.target.value)}>
                {world.continents.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="">+ nowy kontynent</option>
              </select>
            </label>
            <label className="ed-field">
              <span>Położenie na mapie (x, y)</span>
              <span className="row">
                <input type="number" value={offset[0]} onChange={(e) => setOffset([+e.target.value, offset[1]])} />
                <input type="number" value={offset[1]} onChange={(e) => setOffset([offset[0], +e.target.value])} />
              </span>
            </label>
          </>
        )}
        {(target === "replace" || !continent) && (
          <label className="ed-field">
            <span>Nazwa nowego kontynentu</span>
            <input value={newContinent} onChange={(e) => setNewContinent(e.target.value)} />
          </label>
        )}
        <label className="ed-field">
          <span>Wygładzanie granic: {simplify.toFixed(1)} px</span>
          <input type="range" min={0.5} max={4} step={0.1} value={simplify} onChange={(e) => setSimplify(+e.target.value)} />
        </label>
        <div className="row-btns">
          <button className="primary" disabled={!png || busy} onClick={run}>
            {busy ? "Przetwarzanie…" : "Przetwórz"}
          </button>
          <button onClick={onClose}>Anuluj</button>
        </div>
        {error && <p className="err">{error}</p>}
        {result && (
          <div className="ed-report">
            <p>
              Tryb: <b>{result.report.mode === "legend" ? "malowana mapa" : "płaskie kolory"}</b>. Podregiony: <b>{result.report.regions}</b>, morza/nieprzebyte: <b>{result.report.seaRegions}</b>, drogi (odcinki między podregionami): <b>{result.report.roads}</b>, osady: <b>{result.report.settlements}</b>, wierzchołki: <b>{Object.keys(result.world.vertices).length}</b>.
            </p>
            {result.report.mergedSpecks > 0 && <p className="tiny">Scalono {result.report.mergedSpecks} drobnych plam.</p>}
            {result.report.unnamedColors.length > 0 && <p className="tiny">Kolory bez nazwy w CSV ({result.report.unnamedColors.length}): {result.report.unnamedColors.slice(0, 12).join(", ")}{result.report.unnamedColors.length > 12 ? "…" : ""}</p>}
            {result.report.unusedCsv.length > 0 && <p className="tiny">Kolory z CSV, których nie ma na obrazku: {result.report.unusedCsv.join(", ")}</p>}
            {result.report.withHoles.length > 0 && <p className="tiny err">Podregiony z innym podregionem w środku (dziury nie są jeszcze obsługiwane): {result.report.withHoles.join(", ")}</p>}
            <p className="tiny muted">Osady dostają nazwy „Osada N”: zmienisz je w panelu po kliknięciu kropki.</p>
            <button className="primary" onClick={accept}>
              {target === "replace" ? "Zastąp mapę w edytorze" : "Dodaj do mapy"} (Cofnij przywróci poprzednią)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

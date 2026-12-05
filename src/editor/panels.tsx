import { useState } from "react";
import type { ContentDef, LinkKind, RoadKind, WorldDef } from "../core/data/types";
import type { Issue } from "../core/data/validate";
import type { Selection } from "./Editor";
import { importImage, type ImportReport } from "./importImage";
import { slugId, updateRegion } from "./model";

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
    if (!r) return <p className="muted pad">Brak regionu.</p>;
    const neighbours = world.links.filter((l) => l.a === r.id || l.b === r.id);
    const settl = world.settlements.filter((s) => s.region === r.id);
    return (
      <div className="ed-props">
        <h3>Region</h3>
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
        <Field label="Obszar">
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
        <h3>Połączenia ({neighbours.length})</h3>
        <ul className="ed-list">
          {neighbours.map((l) => {
            const other = l.a === r.id ? l.b : l.a;
            return (
              <li key={other}>
                <button className="linkbtn" onClick={() => onSelect({ kind: "region", id: other })}>
                  {world.regions.find((x) => x.id === other)?.name ?? other}
                </button>
                <select
                  value={l.kind}
                  onChange={(e) => {
                    const w = clone();
                    const ll = w.links.find((x) => x.a === l.a && x.b === l.b)!;
                    ll.kind = e.target.value as LinkKind;
                    onChange(w);
                  }}
                >
                  {content.linkKinds.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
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
        <button className="danger" onClick={onDelete}>Usuń region</button>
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
        <Field label="Region">
          <span className="mono">{world.regions.find((r) => r.id === s.region)?.name ?? s.region}</span>
        </Field>
        <p className="muted tiny">Przeciągnij kropkę, by przesunąć osadę. Region przypisuje się sam.</p>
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
          <select value={r.kind} onChange={(e) => set({ kind: e.target.value as RoadKind })}>
            <option value="main">Trakt główny</option>
            <option value="local">Droga lokalna</option>
            <option value="path">Ścieżka</option>
            <option value="pass">Przełęcz</option>
            <option value="bridge">Most</option>
            <option value="tunnel">Tunel</option>
          </select>
        </Field>
        <p className="muted tiny">{r.points.length} punktów.</p>
        <button className="danger" onClick={onDelete}>Usuń drogę</button>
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

  if (sel.kind === "link") {
    const [a, b] = sel.id.split("|");
    const l = world.links.find((x) => x.a === a && x.b === b);
    if (!l) return null;
    return (
      <div className="ed-props">
        <h3>Połączenie</h3>
        <p>
          {world.regions.find((r) => r.id === a)?.name} ↔ {world.regions.find((r) => r.id === b)?.name}
        </p>
        <Field label="Rodzaj">
          <select
            value={l.kind}
            onChange={(e) => {
              const w = clone();
              w.links.find((x) => x.a === a && x.b === b)!.kind = e.target.value as LinkKind;
              onChange(w);
            }}
          >
            {content.linkKinds.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </Field>
        <button className="danger" onClick={onDelete}>Usuń połączenie</button>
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
      <h3>Obszary</h3>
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
            <span className="muted tiny mono">{a.id}</span>
          </li>
        ))}
      </ul>
      <button
        className="small"
        onClick={() => {
          const w = clone();
          const n = w.areas.length + 1;
          w.areas.push({ id: slugId("a_", `obszar ${n}`, w.areas.map((x) => x.id)), name: `Obszar ${n}` });
          onChange(w);
        }}
      >
        + Dodaj obszar
      </button>
      <p className="muted tiny">Kliknij region na mapie, aby edytować jego nazwę, teren i połączenia.</p>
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

export function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (w: WorldDef, png: File) => void }) {
  const [png, setPng] = useState<File | null>(null);
  const [csv, setCsv] = useState<File | null>(null);
  const [simplify, setSimplify] = useState(1.2);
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
      const r = importImage(img, { csv: csv ? await csv.text() : undefined, simplify, worldId: png.name.replace(/\.[^.]+$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-") });
      setResult(r);
    } catch (e) {
      setError(String(e));
    }
    setBusy(false);
  };

  return (
    <div className="ed-modal-bg" onClick={onClose}>
      <div className="ed-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Import mapy z obrazka</h2>
        <p className="tiny muted">
          PNG bez wygładzania krawędzi: każdy region jednym unikalnym kolorem, morze i tereny nieprzebyte #1E3A5F, trakty czarne, drogi lokalne szare #808080, osady białe kropki. Opcjonalny CSV: <code>kolor,nazwa,teren[,obszar]</code>. Szczegóły w docs/MAP_IMAGE_FORMAT.md.
        </p>
        <label className="ed-field">
          <span>Obraz PNG</span>
          <input type="file" accept="image/png" onChange={(e) => setPng(e.target.files?.[0] ?? null)} />
        </label>
        <label className="ed-field">
          <span>CSV nazw (opcjonalnie)</span>
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => setCsv(e.target.files?.[0] ?? null)} />
        </label>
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
              Regiony: <b>{result.report.regions}</b>, morza/nieprzebyte: <b>{result.report.seaRegions}</b>, drogi: <b>{result.report.roads}</b>, osady: <b>{result.report.settlements}</b>, połączenia: <b>{result.world.links.length}</b>, wierzchołki: <b>{Object.keys(result.world.vertices).length}</b>.
            </p>
            {result.report.mergedSpecks > 0 && <p className="tiny">Scalono {result.report.mergedSpecks} drobnych plam (pojedyncze piksele).</p>}
            {result.report.unnamedColors.length > 0 && <p className="tiny">Kolory bez nazwy w CSV ({result.report.unnamedColors.length}): {result.report.unnamedColors.slice(0, 12).join(", ")}{result.report.unnamedColors.length > 12 ? "…" : ""}</p>}
            {result.report.unusedCsv.length > 0 && <p className="tiny">Kolory z CSV, których nie ma na obrazku: {result.report.unusedCsv.join(", ")}</p>}
            {result.report.withHoles.length > 0 && <p className="tiny err">Regiony z innym regionem w środku (dziury nie są jeszcze obsługiwane, podziel otaczający region): {result.report.withHoles.join(", ")}</p>}
            <button
              className="primary"
              onClick={() => {
                onImported(result.world, png!);
                onClose();
              }}
            >
              Zastąp mapę w edytorze (Cofnij przywróci poprzednią)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

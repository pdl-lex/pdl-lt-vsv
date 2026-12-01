/**
 * Modul „Frequenzkontrolle“ — die Schwelle h*, ab der eine Zelle Zielwort ×
 * Zeitscheibe als zuverlässig gilt, und was daraus für alle Module folgt
 * (Pipeline-Readme „Frequency Control“, Abschnitte 5 und 6).
 *
 * Abgrenzung zur Seite „Zielwörter“: die beschreibt die Belegung, diese Seite
 * entscheidet, was als deutbar gilt. Zwei Ebenen:
 * - **Zellen und Paare** folgen allein der Regel (`freq ≥ h*` bzw.
 *   `min(freq_A, freq_B) ≥ h*`); sie werden markiert, auf Wunsch in allen
 *   Ansichten als unbelegt behandelt — eine Liste gibt es dafür nicht.
 * - **Wörter** kommen über eine Ausschlussliste aus allen Ansichten heraus;
 *   die Seite schlägt die Wörter vor, die zu wenige zuverlässige Paare haben.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_MAX_RATIO,
  DEFAULT_MIN_RELIABLE_FREQ,
  MIN_MAX_RATIO,
  THRESHOLD_STEPS,
  coverage,
  exclusionFileText,
  pairRatio,
  parseExclusionText,
  suggestExclusions,
  summarizeThreshold,
} from "../data/frequencyStats";
import { targetStats } from "../data/targetStats";
import { Icon } from "../design/icons";
import { useFrequencyControlPick } from "../state/frequencyControl";
import { useViz, useVizPick } from "../state/store";
import { downloadText } from "../ui/download";
import { Section } from "../ui/Section";
import {
  FreqHeatmapCanvas,
  HEATMAP_LABEL_W,
  type HeatmapHover,
  type HeatmapRow,
  balanceT,
  type HeatmapView,
} from "../viz/FreqHeatmapCanvas";
import { LineChart, type LineSeries } from "../viz/LineChart";
import { MASK, balanceColor, entityColor, neutralColor, sequentialColor } from "../viz/theme";
import { useMode } from "../viz/useMode";

const fmt = (v: number, digits = 0) =>
  v.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (a: number, b: number) => (b > 0 ? `${fmt((100 * a) / b)} %` : "–");

/** Regler auf log-Skala: 0..LOG_STEPS ↔ 1..LOG_MAX. */
const LOG_MAX = 500;
const LOG_STEPS = 200;
const toSlider = (h: number) => Math.round((Math.log(h) / Math.log(LOG_MAX)) * LOG_STEPS);
const fromSlider = (v: number) => Math.max(1, Math.round(Math.exp((v / LOG_STEPS) * Math.log(LOG_MAX))));

// ---------------------------------------------------------------------------
// Konfigurator
// ---------------------------------------------------------------------------

export function FrequenzkontrolleConfig() {
  const indexed = useViz((s) => s.indexed);
  const {
    threshold, measured, maxRatio, minPairs, hideUnreliable,
    setThreshold, resetThreshold, setMaxRatio, setMinPairs, setHideUnreliable,
  } = useFrequencyControlPick(
    "threshold", "measured", "maxRatio", "minPairs", "hideUnreliable",
    "setThreshold", "resetThreshold", "setMaxRatio", "setMinPairs", "setHideUnreliable",
  );
  if (!indexed) return <p className="prose">Erst im Modul „Datenquelle" ein Bundle laden.</p>;
  const reference = measured ?? DEFAULT_MIN_RELIABLE_FREQ;

  return (
    <>
      <Section title="Schwelle h*" icon="filter" badge={threshold}>
        <div className="mode">
          <input
            type="range"
            min={0}
            max={LOG_STEPS}
            value={toSlider(threshold)}
            onChange={(e) => setThreshold(fromSlider(Number(e.target.value)))}
            aria-label="Schwelle h* (logarithmisch)"
          />
          <div className="nf__row">
            <input
              type="number"
              className="picker__select fk__num"
              min={1}
              value={threshold}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1) setThreshold(v);
              }}
              aria-label="Schwelle h*"
            />
            <span className="mode__hint">Belege je Zelle</span>
            <button type="button" className="nf-btn" onClick={resetThreshold} disabled={threshold === reference}>
              <Icon name="reset" size={12} /> {reference}
            </button>
          </div>
          <p className="mode__hint">
            {measured != null
              ? `Gemessen in der Pipeline: h* = ${measured} (meta.min_reliable_freq).`
              : `Das Bundle bringt keinen gemessenen Wert mit. Vorgabe ${DEFAULT_MIN_RELIABLE_FREQ} stammt aus Bundestag PPMI, Halbjahre, und gilt für andere Korpora und Raster nicht.`}
          </p>
        </div>
      </Section>

      <Section title="Verwertbare Paare" icon="target" badge={`≤ ${fmt(maxRatio, 1)} : 1`}>
        <div className="mode">
          <p className="mode__hint">
            Ein Paar sind zwei benachbarte Zeitscheiben desselben Worts. Verwertbar ist es, wenn beide
            Zellen h* erreichen und die größere Frequenz höchstens X-mal so groß ist wie die kleinere.
          </p>
          <input
            type="range"
            min={MIN_MAX_RATIO}
            max={10}
            step={0.1}
            value={Math.min(10, maxRatio)}
            onChange={(e) => setMaxRatio(Number(e.target.value))}
            aria-label="Höchstes Frequenz-Verhältnis X"
          />
          <div className="nf__row">
            <span className="mode__hint">Verhältnis höchstens</span>
            <input
              type="number"
              className="picker__select fk__num"
              min={MIN_MAX_RATIO}
              step={0.1}
              value={maxRatio}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= MIN_MAX_RATIO) setMaxRatio(v);
              }}
              aria-label="Höchstes Frequenz-Verhältnis X"
            />
            <span className="mode__hint">: 1</span>
            <button
              type="button"
              className="nf-btn"
              onClick={() => setMaxRatio(DEFAULT_MAX_RATIO)}
              disabled={maxRatio === DEFAULT_MAX_RATIO}
            >
              <Icon name="reset" size={12} /> {DEFAULT_MAX_RATIO}
            </button>
          </div>
          <p className="mode__hint">
            Nicht gemessen: im Bundestag liegen 90 % der zuverlässigen Paare unter 3,07 : 1. Behelf, bis die
            Pipeline eine je Paar angeglichene Drift liefert.
          </p>
          <div className="nf__row">
            <span className="mode__hint">Ausschluss vorschlagen unter</span>
            <input
              type="number"
              className="picker__select fk__num"
              min={0}
              value={minPairs}
              onChange={(e) => setMinPairs(Number(e.target.value))}
              aria-label="Mindestzahl verwertbarer Paare n"
            />
            <span className="mode__hint">verwertbaren Paaren</span>
          </div>
        </div>
      </Section>

      <Section title="In allen Ansichten" icon="layers">
        <div className="mode">
          <label className="clusters__row">
            <input
              type="checkbox"
              checked={hideUnreliable}
              onChange={(e) => setHideUnreliable(e.target.checked)}
            />
            <span>Zellen unter h* als unbelegt behandeln</span>
          </label>
          <p className="mode__hint">
            Aus: alle Zellen bleiben im Raum (Readme 6.1: markieren, nicht entfernen). An: Zellen
            unter h* erscheinen überall wie unbelegt: Kurven setzen aus, Matrizen schraffieren,
            Drift wird nur noch für zuverlässige Paare berechnet. Nur Aggregate, nicht die Facetten.
          </p>
        </div>
      </Section>

      <Section title="Lesehilfe" icon="info" defaultOpen={false}>
        <dl className="readkey">
          <dt>h* heißt „wiedererkennbar“</dt>
          <dd>nicht „rauschfrei“: bei 30 Belegen ist die Drift ohne Unterschied noch zwei Drittel der beobachteten.</dd>
          <dt>höhere Schwelle</dt>
          <dd>keine Lösung: die Sättigungskurve hat keinen Knick, und die Belegung schrumpft schnell.</dd>
          <dt>ungleich belegte Paare</dt>
          <dd>verzerren die Drift am stärksten; die Pipeline gleicht sie per Teilstichprobe je Paar an.</dd>
          <dt>Häufigkeitswandel</dt>
          <dd>ist selbst ein Befund und bleibt sichtbar; die Kontrolle betrifft nur das semantische Maß.</dd>
        </dl>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Hauptbereich
// ---------------------------------------------------------------------------

type SortKey = "paare" | "label" | "total";

function useWidth(ref: React.RefObject<HTMLElement | null>, fallback = 720) {
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setW(Math.max(360, el.clientWidth));
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

export function FrequenzkontrolleMain() {
  const { indexed, status, excludedEntityIds, activeEntityId } = useVizPick(
    "indexed", "status", "excludedEntityIds", "activeEntityId",
  );
  const { threshold, maxRatio, minPairs } = useFrequencyControlPick("threshold", "maxRatio", "minPairs");

  const stats = useMemo(() => (indexed ? targetStats(indexed) : []), [indexed]);
  const summary = useMemo(
    () => summarizeThreshold(stats, { h: threshold, maxRatio, minPairs }),
    [stats, threshold, maxRatio, minPairs],
  );

  if (!indexed) {
    return (
      <div className="main__placeholder">
        {status === "loading" ? "Lade Bundle…" : "Wähle links einen Datensatz."}
      </div>
    );
  }

  const xLabels = indexed.sortedSlices.map((s) => s.label ?? s.id);

  return (
    <div className="pane">
      <div className="pane__head">
        <div>
          <div className="lt-eyebrow">Daten</div>
          <h2 className="pane__title">Frequenzkontrolle</h2>
          <p className="pane__desc">
            Ein Kontextprofil aus wenigen Belegen ist eine ungenaue Schätzung, und deren Zufallsschwankung
            erscheint im Vektorraum als Abstand. Hier wird festgelegt, ab wie vielen Belegen (<code>freq</code>)
            eine Zelle Zielwort × Zeitscheibe als zuverlässig gilt (h*), wann ein Paar benachbarter
            Zeitscheiben verwertbar ist, und welche Zielwörter mangels verwertbarer Paare aus allen
            Ansichten herausgenommen werden.
          </p>
        </div>
      </div>

      <div className="stats">
        <Stat
          k={`Zellen ≥ ${threshold}`}
          v={`${fmt(summary.reliableCells)} / ${fmt(summary.occupiedCells)} (${pct(summary.reliableCells, summary.occupiedCells)})`}
          hint="zuverlässige von allen belegten Zellen"
        />
        <Stat
          k="Frequenz darin"
          v={pct(summary.reliableHits, summary.totalHits)}
          hint={`${fmt(summary.reliableHits)} von ${fmt(summary.totalHits)} Belegen (Summe freq)`}
        />
        <Stat
          k="zuverlässige Paare"
          v={`${fmt(summary.reliablePairs)} / ${fmt(summary.occupiedPairs)} (${pct(summary.reliablePairs, summary.occupiedPairs)})`}
          hint="benachbarte Zeitscheiben, beide Zellen ≥ h*, von allen Paaren mit zwei belegten Zellen"
        />
        <Stat
          k={`verwertbare Paare (≤ ${fmt(maxRatio, 1)} : 1)`}
          v={`${fmt(summary.usablePairs)} / ${fmt(summary.occupiedPairs)} (${pct(summary.usablePairs, summary.occupiedPairs)})`}
          hint="zuverlässige Paare, die zudem nicht zu ungleich belegt sind"
        />
        <Stat
          k={`Wörter mit ≥ ${minPairs} verwertb. Paar${minPairs === 1 ? "" : "en"}`}
          hint="Wörter darunter werden zum Ausschluss vorgeschlagen"
          v={`${summary.coveredWords} / ${summary.words}`}
        />
        <Stat k="ausgeschlossen" v={excludedEntityIds.size} hint="Wörter auf der Ausschlussliste" />
      </div>

      {(["zellen", "paare"] as const).map((view) => (
        <HeatmapCard
          key={view}
          view={view}
          stats={stats}
          threshold={threshold}
          maxRatio={maxRatio}
          xLabels={xLabels}
          excluded={excludedEntityIds}
          activeId={activeEntityId}
        />
      ))}

      <div className="pane__grid">
        <div className="pane__col">
          <TradeoffCard stats={stats} threshold={threshold} maxRatio={maxRatio} minPairs={minPairs} />
        </div>
        <div className="pane__col">
          <ExclusionCard
            stats={stats}
            threshold={threshold}
            maxRatio={maxRatio}
            minPairs={minPairs}
            excluded={excludedEntityIds}
          />
        </div>
      </div>
      <p className="card__note">
        Der Schwellenwert stammt aus der Split-half-Diagnose der Pipeline (<code>pipeline_emb_ppmi_diagnose.py</code>)
        und hängt an Korpus, Raster und Modell; er ist je Bundle neu zu messen.
      </p>
    </div>
  );
}

/** Kopf und Erläuterung je Grafik; vorsortiert nach dem, was die Grafik zeigt. */
const HEATMAP_TEXT: Record<HeatmapView, { title: string; sort: SortKey }> = {
  zellen: { title: "Frequenz je Zelle", sort: "total" },
  paare: { title: "Verwertbarkeit je Paar", sort: "paare" },
};

function HeatmapCard({
  view, stats, threshold, maxRatio, xLabels, excluded, activeId,
}: {
  view: HeatmapView;
  stats: ReturnType<typeof targetStats>;
  threshold: number;
  maxRatio: number;
  xLabels: string[];
  excluded: Set<string>;
  activeId: string | null;
}) {
  const mode = useMode();
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useWidth(wrapRef);
  const [sort, setSort] = useState<SortKey>(HEATMAP_TEXT[view].sort);
  const [filter, setFilter] = useState("");
  const [hover, setHover] = useState<HeatmapHover | null>(null);
  const { exclude, include } = useFrequencyControlPick("exclude", "include");
  const setActiveEntity = useViz((s) => s.setActiveEntity);

  const maxFreq = useMemo(() => stats.reduce((m, s) => Math.max(m, ...s.freqs), 1), [stats]);
  const rows = useMemo<HeatmapRow[]>(() => {
    const q = filter.trim().toLowerCase();
    const cov = new Map(stats.map((s) => [s.id, coverage(s, threshold, maxRatio)]));
    return stats
      .filter((s) => !q || s.label.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === "label") return a.label.localeCompare(b.label, "de");
        if (sort === "total") return b.total - a.total || a.label.localeCompare(b.label, "de");
        const ca = cov.get(a.id)!;
        const cb = cov.get(b.id)!;
        return (
          cb.usablePairs - ca.usablePairs ||
          cb.reliablePairs - ca.reliablePairs ||
          cb.reliableCells - ca.reliableCells ||
          b.total - a.total ||
          a.label.localeCompare(b.label, "de")
        );
      })
      .map((s) => ({ id: s.id, label: s.label, freqs: s.freqs, excluded: excluded.has(s.id) }));
  }, [stats, threshold, maxRatio, filter, sort, excluded]);

  const T = xLabels.length;
  const colW = T > 0 ? (width - HEATMAP_LABEL_W) / T : 0;
  const every = Math.max(1, Math.ceil(56 / Math.max(1, colW)));

  return (
    <section className="card">
      <div className="nf__head">
        <h3 className="card__title">{HEATMAP_TEXT[view].title}</h3>
        <span className="section__badge lt-mono">{rows.length}</span>
      </div>

      {view === "zellen" ? (
        <p className="prose nf__desc">
          Eine Zelle ist ein Zielwort in einer Zeitscheibe, ihr Wert die Frequenz (<code>freq</code>).
          Zuverlässig ist sie ab h* = {threshold} Belegen; darunter ist ihr Vektor von den anderen
          Zeitscheiben desselben Worts kaum zu unterscheiden.
        </p>
      ) : (
        <p className="prose nf__desc">
          Ein Paar sind zwei benachbarte Zeitscheiben desselben Worts, etwa 2013-H2 → 2014-H1 — die
          Einheit, zwischen der die Drift gemessen wird. Verwertbar ist es, wenn beide Zellen h* erreichen
          und die Frequenzen höchstens im Verhältnis {fmt(maxRatio, 1)} : 1 stehen; je ungleicher, desto
          stärker hängt der gemessene Abstand von der Frequenz statt von der Bedeutung ab. Im Bild sitzt
          jedes Paar zwischen seinen beiden Zeitscheiben.
        </p>
      )}

      <div className="fk__toolbar">
        <select
          className="picker__select fk__select"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sortierung"
        >
          <option value="paare">nach verwertbaren Paaren</option>
          <option value="total">nach Häufigkeit (Summe freq)</option>
          <option value="label">alphabetisch</option>
        </select>
        <input
          type="search"
          className="picker__select fk__search"
          placeholder="Zielwort suchen"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>

      <div className="fk__scroll" ref={wrapRef}>
        <div className="fk__colhead" style={{ paddingLeft: HEATMAP_LABEL_W, gridTemplateColumns: `repeat(${T}, 1fr)` }}>
          {xLabels.map((l, c) => (
            <span key={c} className="fk__collabel lt-mono" title={l}>
              {c % every === 0 ? l : ""}
            </span>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="mode__hint">keine Zielwörter</p>
        ) : (
          <FreqHeatmapCanvas
            rows={rows}
            threshold={threshold}
            maxRatio={maxRatio}
            view={view}
            mode={mode}
            width={width}
            maxFreq={maxFreq}
            activeId={activeId}
            onHover={setHover}
            onRowClick={(r) => setActiveEntity(r.id)}
          />
        )}
      </div>

      {hover && (
        <div className="fk__tip lt-mono" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          <HoverText hover={hover} view={view} threshold={threshold} maxRatio={maxRatio} xLabels={xLabels} />
        </div>
      )}

      {activeId && stats.some((s) => s.id === activeId) && (
        <div className="nf__row fk__active">
          <span className="tbl__word">
            <span
              className="swatch"
              style={{ background: entityColor(stats.findIndex((s) => s.id === activeId), mode) }}
            />
            {stats.find((s) => s.id === activeId)?.label}
          </span>
          {excluded.has(activeId) ? (
            <button type="button" className="nf-btn" onClick={() => include([activeId])}>
              wieder zulassen
            </button>
          ) : (
            <button type="button" className="nf-btn" onClick={() => exclude([activeId])}>
              ausschließen
            </button>
          )}
        </div>
      )}

      <HeatmapLegend view={view} threshold={threshold} maxRatio={maxRatio} />
      <p className="card__note">
        Klick auf eine Zeile macht das Wort aktiv (wie in den anderen Modulen); darunter lässt es sich ausschließen.
      </p>
    </section>
  );
}

function Swatch({ fill, hatched, empty }: { fill?: string; hatched?: boolean; empty?: boolean }) {
  return (
    <span
      className={`fk__sw ${hatched ? "fk__sw--hatch" : ""} ${empty ? "fk__sw--empty" : ""}`}
      style={fill ? { backgroundColor: fill } : undefined}
    />
  );
}

function HeatmapLegend({ view, threshold, maxRatio }: { view: HeatmapView; threshold: number; maxRatio: number }) {
  const mode = useMode();
  if (view === "zellen") {
    return (
      <div className="fk__legend">
        <span><Swatch empty /> kein Beleg</span>
        <span><Swatch fill={neutralColor(0.5, mode)} hatched /> unter h* = {threshold} (heller = weniger)</span>
        <span>
          <Swatch fill={sequentialColor(0.15, mode)} />
          <Swatch fill={sequentialColor(0.55, mode)} />
          <Swatch fill={sequentialColor(1, mode)} /> zuverlässig, von h* bis Maximum (log)
        </span>
      </div>
    );
  }
  return (
    <div className="fk__legend">
      <span><Swatch empty /> eine Zelle ohne Beleg</span>
      <span><Swatch fill={MASK[mode].ground} hatched /> schwächere Zelle unter h* = {threshold}</span>
      <span>
        verwertbar:{" "}
        <Swatch fill={balanceColor(0, mode)} /> 1 : 1 (gut){" "}
        <Swatch fill={balanceColor(balanceT((1 + maxRatio) / 2, maxRatio), mode)} />{" "}
        <Swatch fill={balanceColor(1, mode)} /> {fmt(maxRatio, 1)} : 1
      </span>
      <span><Swatch fill={balanceColor(1, mode)} hatched /> ungleicher als {fmt(maxRatio, 1)} : 1</span>
    </div>
  );
}

function HoverText({
  hover, view, threshold, maxRatio, xLabels,
}: {
  hover: HeatmapHover;
  view: HeatmapView;
  threshold: number;
  maxRatio: number;
  xLabels: string[];
}) {
  const f = hover.row.freqs;
  const c = hover.col;
  if (view === "zellen") {
    const v = f[c];
    return (
      <>
        <strong>{hover.row.label}</strong> · {xLabels[c]}
        <br />
        {v > 0 ? `freq ${fmt(v)} — ${v >= threshold ? "zuverlässig" : "unter h*"}` : "kein Beleg"}
      </>
    );
  }
  const a = f[c];
  const b = f[c + 1];
  const r = pairRatio(a, b);
  return (
    <>
      <strong>{hover.row.label}</strong> · {xLabels[c]} → {xLabels[c + 1]}
      <br />
      freq {fmt(a)} / {fmt(b)}
      {r !== null && ` · Verhältnis ${fmt(r, 1)} : 1`}
      <br />
      {r === null
        ? "eine Zelle ohne Beleg"
        : Math.min(a, b) < threshold
          ? "schwächere Zelle unter h*"
          : r > maxRatio
            ? `nicht verwertbar: ungleicher als ${fmt(maxRatio, 1)} : 1`
            : "verwertbares Paar"}
    </>
  );
}

function TradeoffCard({
  stats, threshold, maxRatio, minPairs,
}: {
  stats: ReturnType<typeof targetStats>;
  threshold: number;
  maxRatio: number;
  minPairs: number;
}) {
  const mode = useMode();
  const steps = useMemo(
    () => [...new Set<number>([...THRESHOLD_STEPS, threshold])].sort((a, b) => a - b),
    [threshold],
  );
  const series = useMemo<LineSeries[]>(() => {
    const rows = steps.map((h) => summarizeThreshold(stats, { h, maxRatio, minPairs }));
    const share = (a: number, b: number) => (b > 0 ? (100 * a) / b : null);
    return [
      { id: "zellen", label: "Zellen", color: entityColor(0, mode), values: rows.map((r) => share(r.reliableCells, r.occupiedCells)) },
      { id: "frequenz", label: "Frequenz", color: entityColor(1, mode), values: rows.map((r) => share(r.reliableHits, r.totalHits)) },
      { id: "paare", label: "verwertb. Paare", color: entityColor(2, mode), values: rows.map((r) => share(r.usablePairs, r.occupiedPairs)) },
      { id: "woerter", label: "Wörter", color: entityColor(3, mode), values: rows.map((r) => share(r.coveredWords, r.words)) },
    ];
  }, [stats, steps, maxRatio, minPairs, mode]);

  return (
    <section className="card">
      <h3 className="card__title">Was eine Schwelle kostet</h3>
      <div className="chart__ylabel">Anteil, der die Schwelle erreicht (%)</div>
      <LineChart
        series={series}
        xLabels={steps.map(String)}
        domain={{ min: 0, max: 100 }}
        mode={mode}
        height={240}
        markIndex={steps.indexOf(threshold)}
        markLabel={`h* = ${threshold}`}
        format={(v) => `${fmt(v)} %`}
      />
      <p className="card__note">
        x-Achse: Schwelle h* (Belege je Zelle, grob logarithmisch); X bleibt bei {fmt(maxRatio, 1)} : 1.
        Zellen und verwertbare Paare: Anteil an den belegten; Frequenz: Anteil der Summe freq in
        zuverlässigen Zellen; Wörter: Anteil mit ≥ {minPairs} verwertbaren Paaren (Kriterium des
        Ausschluss-Vorschlags). Die Kurven fallen ohne Knick — eine höhere Schwelle kostet Belegung.
      </p>
    </section>
  );
}

function ExclusionCard({
  stats, threshold, maxRatio, minPairs, excluded,
}: {
  stats: ReturnType<typeof targetStats>;
  threshold: number;
  maxRatio: number;
  minPairs: number;
  excluded: Set<string>;
}) {
  const { exclude, include, replaceExcluded } = useFrequencyControlPick("exclude", "include", "replaceExcluded");
  const indexed = useViz((s) => s.indexed);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const labelOf = useMemo(() => new Map(stats.map((s) => [s.id, s.label])), [stats]);
  const suggested = useMemo(
    () => suggestExclusions(stats, { h: threshold, maxRatio, minPairs }).filter((id) => !excluded.has(id)),
    [stats, threshold, maxRatio, minPairs, excluded],
  );
  const pairsOf = useMemo(
    () => new Map(stats.map((s) => [s.id, coverage(s, threshold, maxRatio).usablePairs])),
    [stats, threshold, maxRatio],
  );
  const sortByLabel = (ids: Iterable<string>) =>
    [...ids].sort((a, b) => (labelOf.get(a) ?? a).localeCompare(labelOf.get(b) ?? b, "de"));

  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const words = parseExclusionText(await file.text());
      const byKey = new Map<string, string>();
      for (const s of stats) {
        byKey.set(s.id, s.id);
        byKey.set(s.label, s.id);
      }
      const ids = words.map((w) => byKey.get(w)).filter((id): id is string => id !== undefined);
      replaceExcluded(ids);
      const missing = words.length - ids.length;
      setFileError(missing > 0 ? `${missing} Einträge sind keine Zielwörter dieses Bundles und wurden übergangen.` : null);
    } catch (err) {
      setFileError(`„${file.name}“ konnte nicht gelesen werden: ${(err as Error).message}`);
    }
  };

  return (
    <section className="card">
      <div className="nf__head">
        <h3 className="card__title">Ausschlussliste</h3>
        <span className="section__badge lt-mono">{excluded.size}</span>
      </div>
      <p className="prose nf__desc">
        Ausgeschlossene Zielwörter verschwinden aus allen Ansichten und lassen sich dort nicht einblenden.
        Gespeichert je Bundle in diesem Browser.
      </p>

      <div className="nf__stopbox">
        {excluded.size === 0 ? (
          <span className="mode__hint">keine</span>
        ) : (
          sortByLabel(excluded).map((id) => (
            <button key={id} type="button" className="chip" onClick={() => include([id])} title="wieder zulassen">
              {labelOf.get(id) ?? id} <span className="chip__x">×</span>
            </button>
          ))
        )}
      </div>

      <div className="nf__head fk__subhead">
        <h4 className="card__title">Vorschlag: unter {minPairs} verwertbaren Paar{minPairs === 1 ? "" : "en"}</h4>
        <span className="section__badge lt-mono">{suggested.length}</span>
      </div>
      <p className="mode__hint">
        Verwertbar: beide Zellen ≥ {threshold} (h*), Verhältnis höchstens {fmt(maxRatio, 1)} : 1. Einstellbar links.
      </p>
      <div className="nf__stopbox">
        {suggested.length === 0 ? (
          <span className="mode__hint">keine</span>
        ) : (
          sortByLabel(suggested).map((id) => (
            <button
              key={id}
              type="button"
              className="chip nf__chip--unknown"
              onClick={() => exclude([id])}
              title={`${pairsOf.get(id) ?? 0} verwertbare Paare — ausschließen`}
            >
              {labelOf.get(id) ?? id} <span className="chip__x">+</span>
            </button>
          ))
        )}
      </div>

      <div className="nf__btns">
        <button type="button" className="nf-btn" onClick={() => exclude(suggested)} disabled={suggested.length === 0}>
          alle Vorschläge übernehmen
        </button>
        <button type="button" className="nf-btn" onClick={() => replaceExcluded([])} disabled={excluded.size === 0}>
          <Icon name="reset" size={12} /> Liste leeren
        </button>
        <button
          type="button"
          className="nf-btn"
          onClick={() =>
            downloadText(
              exclusionFileText([...excluded].map((id) => labelOf.get(id) ?? id)),
              `frequenz-ausschluss-${(indexed?.bundle.meta.name ?? "bundle").replace(/\W+/g, "_")}.txt`,
              "text/plain;charset=utf-8",
            )
          }
          disabled={excluded.size === 0}
        >
          <Icon name="file" size={12} /> herunterladen
        </button>
        <button type="button" className="nf-btn" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" size={12} /> hochladen
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,text/plain"
          hidden
          onChange={(e) => {
            void upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {fileError && <p className="picker__error">{fileError}</p>}
      <p className="card__note">
        Paare und Zellen haben keine Liste: ob sie zählen, folgt allein aus h* und X. Hochladen ersetzt die Liste
        (ein Zielwort je Zeile, # für Kommentare).
      </p>
    </section>
  );
}

function Stat({ k, v, hint }: { k: string; v: string | number; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <div className="stat__k">{k}</div>
      <div className="stat__v lt-mono">{v}</div>
    </div>
  );
}

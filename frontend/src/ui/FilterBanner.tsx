/**
 * Hinweisbalken über dem Hauptbereich: was die Anzeige gerade filtert, getrennt
 * nach Herkunft — Frequenzkontrolle (Zielwörter, Zellen) und Nächste Nachbarn
 * (Kandidatenfilter, Stoppwörter). Ein Klick auf die Herkunft führt zur Seite,
 * auf der sich die Filter ändern lassen.
 *
 * Zahlen je Nachbarfilter zählen die Kandidaten, die **dieser** Filter allein
 * ausschließt; sie überschneiden sich und ergeben zusammen nicht die Zahl der
 * entfernten Kandidaten. Die steht am Ende als „übrig“.
 *
 * Schließen blendet den Balken aus, bis sich an den Filtern etwas ändert.
 */
import { useMemo, useState } from "react";
import type { NeighborSpaceInfo } from "../data/apiClient";
import { Icon } from "../design/icons";
import { useFrequencyControlPick } from "../state/frequencyControl";
import { useNeighborFiltersPick } from "../state/neighborFilters";
import { useVizPick } from "../state/store";
import { useWorkbench } from "../state/workbench";

const fmt = (v: number) => v.toLocaleString("de-DE");

/** Kandidaten, die ein einzelner Filter mit Wert `v` ausschließt (ohne Wert: bleibt drin). */
export function excludedByFilter(
  filter: NeighborSpaceInfo["filters"][number],
  v: unknown,
  column: unknown[] | undefined,
): number | null {
  if (v === null || v === undefined) return null;
  if (filter.type === "exclude_if_true") return v === true ? (filter.count_true ?? countTrue(column)) : null;
  if (!column) return null;
  let n = 0;
  if (filter.type === "categorical" && Array.isArray(v)) {
    const allowed = new Set(v.map(String));
    for (const x of column) if (x !== null && x !== undefined && !allowed.has(String(x))) n++;
  } else if (filter.type === "minimum" && typeof v === "number") {
    for (const x of column) if (typeof x === "number" && x < v) n++;
  } else {
    return null;
  }
  return n;
}

function countTrue(column: unknown[] | undefined): number | null {
  return column ? column.filter((x) => x === true).length : null;
}

/** Kurzlabel eines Nachbarfilters samt Zahl, z. B. „1.271 Rednernamen“. */
function neighborPart(filter: NeighborSpaceInfo["filters"][number], v: unknown, n: number): string {
  if (filter.type === "exclude_if_true") return `${fmt(n)} ${filter.label.replace(/\s*ausblenden$/i, "")}`;
  if (filter.type === "minimum") return `${fmt(n)} unter ${filter.label} ${fmt(v as number)}`;
  return `${fmt(n)} wegen ${filter.label}`;
}

/** Module, über denen der Balken steht: alles, was Daten zeigt. */
const HIDDEN_ON = new Set(["einfuehrung", "glossar", "info", "daten"]);

export function FilterBanner() {
  const activeId = useWorkbench((s) => s.activeId);
  const setActiveId = useWorkbench((s) => s.setActiveId);
  const { indexed, excludedEntityIds } = useVizPick("indexed", "excludedEntityIds");
  const { hideUnreliable, threshold } = useFrequencyControlPick("hideUnreliable", "threshold");
  const { availability, space, values, stopwords, candidateCount } = useNeighborFiltersPick(
    "availability", "space", "values", "stopwords", "candidateCount",
  );
  const [dismissed, setDismissed] = useState<string | null>(null);

  const maskedCells = useMemo(() => {
    if (!indexed || !hideUnreliable) return 0;
    let n = 0;
    for (const t of indexed.tracks) for (const s of t.samples) if (s?.rawFreq !== undefined) n++;
    return n;
  }, [indexed, hideUnreliable]);

  const freqParts: string[] = [];
  if (excludedEntityIds.size > 0) freqParts.push(`${fmt(excludedEntityIds.size)} Zielwörter`);
  if (maskedCells > 0) freqParts.push(`${fmt(maskedCells)} Zellen unter h* = ${threshold}`);

  const nbParts = useMemo(() => {
    if (availability.kind !== "available" || !space) return [];
    const parts: string[] = [];
    for (const f of space.filters) {
      const v = values[f.column];
      const n = excludedByFilter(f, v, space.candidates.attributes[f.column]);
      if (n !== null && n > 0) parts.push(neighborPart(f, v, n));
    }
    if (stopwords.length > 0) parts.push(`${fmt(stopwords.length)} Stoppwörter`);
    return parts;
  }, [availability, space, values, stopwords]);

  if (!indexed || HIDDEN_ON.has(activeId)) return null;
  if (freqParts.length === 0 && nbParts.length === 0) return null;

  const key = [...freqParts, ...nbParts].join("|");
  if (dismissed === key) return null;

  return (
    <div className="fbanner" role="status">
      <Icon name="filter" size={13} />
      <span className="fbanner__text">
        <strong>Filter aktiv:</strong>{" "}
        {freqParts.length > 0 && (
          <>
            {freqParts.join(", ")}{" "}
            <button type="button" className="fbanner__src" onClick={() => setActiveId("frequenzkontrolle")}>
              Frequenzkontrolle
            </button>
          </>
        )}
        {freqParts.length > 0 && nbParts.length > 0 && <span className="fbanner__sep"> · </span>}
        {nbParts.length > 0 && (
          <>
            {nbParts.join(", ")}
            {candidateCount && ` (${fmt(candidateCount.kept)} von ${fmt(candidateCount.total)} Kandidaten übrig)`}{" "}
            <button type="button" className="fbanner__src" onClick={() => setActiveId("nachbarfilter")}>
              Nächste Nachbarn
            </button>
          </>
        )}
      </span>
      <button
        type="button"
        className="fbanner__close"
        onClick={() => setDismissed(key)}
        aria-label="Hinweis schließen"
        title="Schließen (erscheint wieder, wenn sich die Filter ändern)"
      >
        ×
      </button>
    </div>
  );
}

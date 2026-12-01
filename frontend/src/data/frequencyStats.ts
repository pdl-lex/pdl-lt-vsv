/**
 * Kennzahlen der Frequenzkontrolle (Seite „Frequenzkontrolle“; Pipeline-Readme
 * „Frequency Control“, Abschnitte 2 und 6).
 *
 * Einheit ist die **Zelle** Zielwort × Zeitscheibe mit ihrer Frequenz `freq`.
 * Daraus drei Begriffe:
 * - eine Zelle ist **zuverlässig**, wenn `freq ≥ h*`;
 * - ein **Paar** benachbarter Zeitscheiben eines Worts ist zuverlässig, wenn
 *   beide Zellen es sind: `min(freq_A, freq_B) ≥ h*`;
 * - ein zuverlässiges Paar ist **verwertbar**, wenn es außerdem nicht zu
 *   ungleich belegt ist: `max/min ≤ X` (Readme 5.3: ungleich belegte Paare
 *   verzerren die Drift; ein Behelf, bis die Pipeline eine je Paar
 *   angeglichene Drift liefert).
 *
 * Für Zellen und Paare gibt es bewusst keine Liste: ob sie zählen, folgt aus
 * h* und X. Manuell entschieden wird nur über ganze Wörter (die
 * Ausschlussliste); vorgeschlagen werden Wörter mit weniger als n verwertbaren
 * Paaren.
 */
import type { TargetStat } from "./targetStats";

/** Vorgabe für h*, wenn das Bundle keinen gemessenen Wert mitbringt
 * (Bundestag PPMI, Halbjahre; Readme 4.1). Gilt nicht für andere Korpora. */
export const DEFAULT_MIN_RELIABLE_FREQ = 30;
/** Vorgabe für X (höchstes Verhältnis größere/kleinere Frequenz eines
 * verwertbaren Paars). Nicht gemessen: im Bundestag liegt das 90-%-Quantil der
 * zuverlässigen Paare bei 3,07 (Readme 2). */
export const DEFAULT_MAX_RATIO = 3;
/** Kleinstes zulässiges X (1 hieße: nur exakt gleich belegte Paare). */
export const MIN_MAX_RATIO = 1.1;

/** Schwellen der Abwägungskurve (grob logarithmisch). */
export const THRESHOLD_STEPS = [1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 70, 100, 150, 200] as const;

/** Die drei Regler: h*, X und n. */
export interface Criteria {
  h: number;
  maxRatio: number;
  minPairs: number;
}

export type PairClass = "leer" | "unter-h" | "ungleich" | "verwertbar";

/** Einstufung eines Paars mit den Frequenzen `a`, `b`. */
export function classifyPair(a: number, b: number, h: number, maxRatio: number): PairClass {
  const lo = Math.min(a, b);
  if (lo <= 0) return "leer";
  if (lo < h) return "unter-h";
  return Math.max(a, b) / lo > maxRatio ? "ungleich" : "verwertbar";
}

export interface WordCoverage {
  id: string;
  /** Zellen mit `freq ≥ h`. */
  reliableCells: number;
  /** Belegte Zellen (`freq > 0`). */
  occupiedCells: number;
  /** Paare benachbarter Zeitscheiben, beide Zellen `≥ h`. */
  reliablePairs: number;
  /** Davon mit Verhältnis `≤ maxRatio`. */
  usablePairs: number;
  /** Paare benachbarter Zeitscheiben, beide Zellen belegt. */
  occupiedPairs: number;
}

export function coverage(stat: TargetStat, h: number, maxRatio = Infinity): WordCoverage {
  const f = stat.freqs;
  let reliableCells = 0;
  let occupiedCells = 0;
  let reliablePairs = 0;
  let usablePairs = 0;
  let occupiedPairs = 0;
  for (let i = 0; i < f.length; i++) {
    if (f[i] > 0) occupiedCells++;
    if (f[i] >= h) reliableCells++;
    if (i === 0) continue;
    const k = classifyPair(f[i - 1], f[i], h, maxRatio);
    if (k !== "leer") occupiedPairs++;
    if (k === "ungleich" || k === "verwertbar") reliablePairs++;
    if (k === "verwertbar") usablePairs++;
  }
  return { id: stat.id, reliableCells, occupiedCells, reliablePairs, usablePairs, occupiedPairs };
}

export interface ThresholdSummary {
  h: number;
  occupiedCells: number;
  reliableCells: number;
  totalHits: number;
  reliableHits: number;
  occupiedPairs: number;
  reliablePairs: number;
  usablePairs: number;
  words: number;
  /** Wörter mit mindestens `minPairs` verwertbaren Paaren. */
  coveredWords: number;
}

export function summarizeThreshold(stats: TargetStat[], c: Criteria): ThresholdSummary {
  const out: ThresholdSummary = {
    h: c.h,
    occupiedCells: 0,
    reliableCells: 0,
    totalHits: 0,
    reliableHits: 0,
    occupiedPairs: 0,
    reliablePairs: 0,
    usablePairs: 0,
    words: stats.length,
    coveredWords: 0,
  };
  for (const s of stats) {
    const w = coverage(s, c.h, c.maxRatio);
    out.occupiedCells += w.occupiedCells;
    out.reliableCells += w.reliableCells;
    out.occupiedPairs += w.occupiedPairs;
    out.reliablePairs += w.reliablePairs;
    out.usablePairs += w.usablePairs;
    if (w.usablePairs >= c.minPairs) out.coveredWords++;
    for (const f of s.freqs) {
      out.totalHits += f;
      if (f >= c.h) out.reliableHits += f;
    }
  }
  return out;
}

/** Wörter mit weniger als `minPairs` verwertbaren Paaren (Vorschlag für die Ausschlussliste). */
export function suggestExclusions(stats: TargetStat[], c: Criteria): string[] {
  return stats.filter((s) => coverage(s, c.h, c.maxRatio).usablePairs < c.minPairs).map((s) => s.id);
}

/** Verhältnis größere/kleinere Trefferzahl eines Paars (≥ 1); `null`, wenn eine Zelle leer ist. */
export function pairRatio(a: number, b: number): number | null {
  const lo = Math.min(a, b);
  return lo > 0 ? Math.max(a, b) / lo : null;
}

/** Ausschlussliste als Textdatei (ein Wort je Zeile) — wie die Stoppwörter. */
export function exclusionFileText(ids: Iterable<string>): string {
  return [...ids].sort((a, b) => a.localeCompare(b, "de")).join("\n") + "\n";
}

/** Textdatei lesen: getrennt durch Zeilenumbruch, Komma oder Semikolon; `#` leitet Kommentare ein. */
export function parseExclusionText(text: string): string[] {
  const out = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const content = line.replace(/#.*$/, "");
    for (const w of content.split(/[,;]/)) {
      const t = w.trim();
      if (t) out.add(t);
    }
  }
  return [...out];
}

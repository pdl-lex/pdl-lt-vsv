/**
 * Frequenzkontrolle: Schwelle h*, Verhältnis X, Mindestzahl n verwertbarer Paare, Ausblenden unsicherer
 * Zellen und die Ausschlussliste der Zielwörter (Seite „Frequenzkontrolle“).
 *
 * Wirkung auf alle Module:
 * - **Ausschlussliste** → `useViz.excludedEntityIds`; ausgeschlossene Wörter
 *   verlassen die Auswahl und lassen sich nicht wieder einblenden.
 * - **Zellen unter h* ausblenden** → `withFreqThreshold` setzt deren `freq`
 *   im indizierten Bundle auf 0 („kein Beleg“), den Wert behält `rawFreq`.
 *
 * Gespeichert je Bundle im localStorage, wie die Stoppwörter. Wird ein anderes
 * Bundle geladen, beginnt der Store neu (Abonnement am Dateiende).
 */
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { DEFAULT_MAX_RATIO, DEFAULT_MIN_RELIABLE_FREQ, MIN_MAX_RATIO } from "../data/frequencyStats";
import type { LoadedBundle } from "../data/loader";
import { withFreqThreshold } from "../data/model";
import { pickKeys, useViz } from "./store";

interface Stored {
  threshold: number;
  maxRatio: number;
  minPairs: number;
  hideUnreliable: boolean;
  excluded: string[];
}

interface FrequencyControlState {
  /** Schlüssel des Bundles im Speicher; `null` ohne Bundle. */
  bundleKey: string | null;
  /** h* aus `meta.min_reliable_freq`, sonst `null` (dann gilt die Vorgabe). */
  measured: number | null;
  threshold: number;
  /** X: höchstes Verhältnis größere/kleinere Frequenz eines verwertbaren Paars. */
  maxRatio: number;
  /** n: Mindestzahl verwertbarer Paare; Wörter darunter werden zum Ausschluss vorgeschlagen. */
  minPairs: number;
  hideUnreliable: boolean;

  setThreshold: (h: number) => void;
  resetThreshold: () => void;
  setMaxRatio: (x: number) => void;
  setMinPairs: (n: number) => void;
  setHideUnreliable: (hide: boolean) => void;
  exclude: (ids: string[]) => void;
  include: (ids: string[]) => void;
  replaceExcluded: (ids: string[]) => void;
}

const storageKey = (bundleKey: string) => `vsv.freqControl.${bundleKey}`;

function keyOf(loaded: LoadedBundle): string {
  return loaded.source.kind === "api" ? loaded.source.id : `file:${loaded.source.filename}`;
}

function readStored(bundleKey: string): Partial<Stored> | null {
  try {
    const raw = localStorage.getItem(storageKey(bundleKey));
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Partial<Stored>) : null;
  } catch {
    return null;
  }
}

function persist() {
  const s = useFrequencyControl.getState();
  if (!s.bundleKey) return;
  const excluded = [...useViz.getState().excludedEntityIds];
  const isDefault =
    s.threshold === (s.measured ?? DEFAULT_MIN_RELIABLE_FREQ) &&
    s.maxRatio === DEFAULT_MAX_RATIO &&
    s.minPairs === 1 &&
    !s.hideUnreliable &&
    excluded.length === 0;
  try {
    if (isDefault) localStorage.removeItem(storageKey(s.bundleKey));
    else {
      const out: Stored = {
        threshold: s.threshold,
        maxRatio: s.maxRatio,
        minPairs: s.minPairs,
        hideUnreliable: s.hideUnreliable,
        excluded,
      };
      localStorage.setItem(storageKey(s.bundleKey), JSON.stringify(out));
    }
  } catch {
    /* Speicher nicht verfügbar: gilt nur für diese Sitzung */
  }
}

/** Ausblenden im indizierten Bundle nachziehen. */
function applyMask() {
  const { hideUnreliable, threshold } = useFrequencyControl.getState();
  useViz.setState((s) =>
    s.indexed ? { indexed: withFreqThreshold(s.indexed, hideUnreliable ? threshold : null) } : {},
  );
}

function setExcluded(ids: Set<string>) {
  useViz.getState().setExcludedEntities(ids);
  persist();
}

const num = (v: unknown, fallback: number, min: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min ? v : fallback;

export const useFrequencyControl = create<FrequencyControlState>((set, get) => ({
  bundleKey: null,
  measured: null,
  threshold: DEFAULT_MIN_RELIABLE_FREQ,
  maxRatio: DEFAULT_MAX_RATIO,
  minPairs: 1,
  hideUnreliable: false,

  setThreshold: (h) => {
    set({ threshold: Math.max(1, Math.round(h)) });
    applyMask();
    persist();
  },
  resetThreshold: () => get().setThreshold(get().measured ?? DEFAULT_MIN_RELIABLE_FREQ),
  setMaxRatio: (x) => {
    set({ maxRatio: Math.max(MIN_MAX_RATIO, Math.round(x * 10) / 10) });
    persist();
  },
  setMinPairs: (n) => {
    set({ minPairs: Math.max(0, Math.round(n)) });
    persist();
  },
  setHideUnreliable: (hide) => {
    set({ hideUnreliable: hide });
    applyMask();
    persist();
  },
  exclude: (ids) => setExcluded(new Set([...useViz.getState().excludedEntityIds, ...ids])),
  include: (ids) => {
    const next = new Set(useViz.getState().excludedEntityIds);
    for (const id of ids) next.delete(id);
    setExcluded(next);
  },
  replaceExcluded: (ids) => setExcluded(new Set(ids)),
}));

export function useFrequencyControlPick<K extends keyof FrequencyControlState>(
  ...keys: K[]
): Pick<FrequencyControlState, K> {
  return useFrequencyControl(useShallow((s) => pickKeys(s, keys)));
}

function init(loaded: LoadedBundle | null) {
  if (!loaded) {
    useFrequencyControl.setState({ bundleKey: null, measured: null });
    return;
  }
  const bundleKey = keyOf(loaded);
  const m = (loaded.bundle.meta as Record<string, unknown>).min_reliable_freq;
  const measured = typeof m === "number" && m > 0 ? m : null;
  const stored = readStored(bundleKey);
  const fallback = measured ?? DEFAULT_MIN_RELIABLE_FREQ;
  useFrequencyControl.setState({
    bundleKey,
    measured,
    threshold: num(stored?.threshold, fallback, 1),
    maxRatio: num(stored?.maxRatio, DEFAULT_MAX_RATIO, MIN_MAX_RATIO),
    minPairs: num(stored?.minPairs, 1, 0),
    hideUnreliable: stored?.hideUnreliable === true,
  });
  const known = new Set(useViz.getState().indexed?.tracks.map((t) => t.entity.id) ?? []);
  const excluded = Array.isArray(stored?.excluded)
    ? stored.excluded.filter((id): id is string => typeof id === "string" && known.has(id))
    : [];
  useViz.getState().setExcludedEntities(new Set(excluded));
  applyMask();
}

// Neues Bundle → Einstellungen dieses Bundles laden.
useViz.subscribe((state, prev) => {
  if (state.loaded !== prev.loaded) init(state.loaded);
});

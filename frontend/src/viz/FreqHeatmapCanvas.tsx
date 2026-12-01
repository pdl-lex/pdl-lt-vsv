/**
 * Heatmap Zielwort × Zeitscheibe für die Frequenzkontrolle (2D-Canvas, wie
 * die Ähnlichkeitsmatrix).
 *
 * Beide Ansichten teilen dasselbe Spaltenraster (eine Spalte je Zeitscheibe):
 * - **Zellen**: leere Fläche = kein Beleg; Schraffur über Grau = belegt, aber
 *   unter h* (heller = weniger); Sequential-Rampe = zuverlässig (`freq ≥ h*`),
 *   log-skaliert von h* bis zum Maximum.
 * - **Paare**: je Übergang ein Feld, um eine halbe Spalte versetzt, sodass es
 *   *zwischen* den beiden Zeitscheiben liegt. Leer = eine Zelle ohne Beleg;
 *   Schraffur auf Fläche = die schwächere Zelle unter h*; sonst `balanceColor`
 *   nach dem Verhältnis größere/kleinere Frequenz, von 1 : 1 (grün, gut) bis
 *   X : 1 (orange). Über X: orange mit Schraffur, nicht verwertbar (Readme 5.3:
 *   ungleich belegte Paare verzerren die Drift).
 *
 * Schraffur heißt hier „unter h*, nicht verwertbar“ — dieselbe Lesart wie in
 * den übrigen Ansichten, wenn dort Zellen unter h* ausgeblendet werden.
 */
import { useEffect, useRef, useState } from "react";
import { pairRatio } from "../data/frequencyStats";
import { INK, MASK, balanceColor, neutralColor, sequentialColor, type Mode } from "./theme";

export type HeatmapView = "zellen" | "paare";

export interface HeatmapRow {
  id: string;
  label: string;
  freqs: number[];
  excluded: boolean;
}

export interface HeatmapHover {
  row: HeatmapRow;
  /** Zellen: Index der Zeitscheibe; Paare: Index des Übergangs (i → i+1). */
  col: number;
  x: number;
  y: number;
}

export const HEATMAP_LABEL_W = 140;
const ROW_H = 14;
const FONT_SANS = '11px "Noto Sans", system-ui, sans-serif';

/** Normierter Wert für `balanceColor`: 0 bei 1 : 1, 1 ab X : 1 (log). */
export function balanceT(ratio: number, maxRatio: number): number {
  return Math.min(1, Math.log(ratio) / Math.log(Math.max(1.0001, maxRatio)));
}

/** 45°-Linien ohne Grund, zum Überlagern einer Füllung. */
function hatchLines(ctx: CanvasRenderingContext2D, mode: Mode): CanvasPattern | string {
  const tile = document.createElement("canvas");
  tile.width = 6;
  tile.height = 6;
  const t = tile.getContext("2d");
  if (!t) return "transparent";
  t.strokeStyle = INK[mode].secondary;
  t.globalAlpha = 0.55;
  t.lineWidth = 1;
  t.beginPath();
  t.moveTo(0, 6);
  t.lineTo(6, 0);
  t.moveTo(-2, 2);
  t.lineTo(2, -2);
  t.moveTo(4, 8);
  t.lineTo(8, 4);
  t.stroke();
  return ctx.createPattern(tile, "repeat") ?? "transparent";
}

export function FreqHeatmapCanvas({
  rows,
  threshold,
  maxRatio,
  view,
  mode,
  width,
  maxFreq,
  onRowClick,
  onHover,
  activeId,
}: {
  rows: HeatmapRow[];
  threshold: number;
  /** X: Paare mit größerem Verhältnis sind nicht verwertbar. */
  maxRatio: number;
  view: HeatmapView;
  mode: Mode;
  width: number;
  maxFreq: number;
  onRowClick?: (row: HeatmapRow) => void;
  onHover?: (h: HeatmapHover | null) => void;
  activeId?: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pointer, setPointer] = useState(false);
  const T = rows[0]?.freqs.length ?? 0;
  const colW = T > 0 ? (width - HEATMAP_LABEL_W) / T : 0;
  const height = rows.length * ROW_H;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const ink = INK[mode];
    const lines = hatchLines(ctx, mode);
    const logH = Math.log(Math.max(1, threshold));
    const logMax = Math.log(Math.max(threshold + 1, maxFreq));
    const reliableT = (f: number) => 0.12 + 0.88 * ((Math.log(f) - logH) / (logMax - logH || 1));
    const unreliableT = (f: number) => (threshold > 1 ? 0.15 + 0.6 * (Math.log(f) / logH) : 0.4);

    const box = (x: number, y: number, w: number, fill: string, hatched: boolean) => {
      const bw = Math.max(1, w - 1); // 1px Fuge zwischen den Feldern
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, bw, ROW_H - 1);
      if (hatched) {
        ctx.fillStyle = lines;
        ctx.fillRect(x, y, bw, ROW_H - 1);
      }
    };
    const empty = (x: number, y: number, w: number) => {
      // Kein Beleg: nur ein dünner Rahmen auf der Fläche, keine Farbe.
      ctx.strokeStyle = ink.grid;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 2), ROW_H - 2);
    };

    ctx.font = FONT_SANS;
    ctx.textBaseline = "middle";
    rows.forEach((r, ri) => {
      const y = ri * ROW_H;
      ctx.globalAlpha = r.excluded ? 0.35 : 1;
      if (view === "zellen") {
        for (let c = 0; c < T; c++) {
          const x = HEATMAP_LABEL_W + c * colW;
          const f = r.freqs[c];
          if (f <= 0) empty(x, y, colW);
          else if (f < threshold) box(x, y, colW, neutralColor(unreliableT(f), mode), true);
          else box(x, y, colW, sequentialColor(reliableT(f), mode), false);
        }
      } else {
        for (let c = 0; c < T - 1; c++) {
          const x = HEATMAP_LABEL_W + (c + 0.5) * colW;
          const a = r.freqs[c];
          const b = r.freqs[c + 1];
          const ratio = pairRatio(a, b);
          if (ratio === null) empty(x, y, colW);
          else if (Math.min(a, b) < threshold) box(x, y, colW, MASK[mode].ground, true);
          else box(x, y, colW, balanceColor(balanceT(ratio, maxRatio), mode), ratio > maxRatio);
        }
      }
      ctx.fillStyle = r.id === activeId ? ink.primary : ink.secondary;
      const label = r.label.length > 20 ? `${r.label.slice(0, 19)}…` : r.label;
      ctx.fillText(label, 4, y + ROW_H / 2);
      if (r.excluded) {
        const w = ctx.measureText(label).width;
        ctx.strokeStyle = ink.muted;
        ctx.beginPath();
        ctx.moveTo(4, y + ROW_H / 2);
        ctx.lineTo(4 + w, y + ROW_H / 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (r.id === activeId) {
        ctx.strokeStyle = ink.primary;
        ctx.strokeRect(HEATMAP_LABEL_W + 0.5, y + 0.5, width - HEATMAP_LABEL_W - 1, ROW_H - 2);
      }
    });
  }, [rows, threshold, maxRatio, view, mode, width, height, maxFreq, T, colW, activeId]);

  const locate = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const row = rows[Math.floor(y / ROW_H)];
    if (!row) return null;
    let col = -1;
    if (x >= HEATMAP_LABEL_W && colW > 0) {
      const pos = (x - HEATMAP_LABEL_W) / colW;
      col = view === "zellen" ? Math.min(T - 1, Math.floor(pos)) : Math.floor(pos - 0.5);
      if (view === "paare" && (col < 0 || col > T - 2)) col = -1;
    }
    return { row, col, x: e.clientX, y: e.clientY };
  };

  return (
    <canvas
      ref={canvasRef}
      className="fk__canvas"
      style={{ width, height, cursor: pointer ? "pointer" : "default" }}
      onMouseMove={(e) => {
        const h = locate(e);
        setPointer(h !== null);
        onHover?.(h && h.col >= 0 ? h : null);
      }}
      onMouseLeave={() => {
        setPointer(false);
        onHover?.(null);
      }}
      onClick={(e) => {
        const h = locate(e);
        if (h) onRowClick?.(h.row);
      }}
      role="img"
      aria-label="Heatmap der Frequenz je Zielwort und Zeitscheibe"
    />
  );
}

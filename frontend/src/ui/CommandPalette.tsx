/**
 * Befehlspalette (Strg+K bzw. ⌘K, s. pdl-lib-design/KONVENTIONEN.md §6): alle
 * Module aus der Registry, die Info-Seite und die Einstellungen (Theme, Rail).
 * Vollständig per Tastatur: Tippen filtert, ↑/↓ wählt, ↵ führt aus, Esc schließt.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon, type IconName } from "../design/icons";
import { INFO_MODULE, MODULE_GROUPS, MODULES } from "../modules/registry";
import { useTheme } from "../state/theme";
import { INFO_ID, useWorkbench } from "../state/workbench";

interface Command {
  group: string;
  label: string;
  icon: IconName;
  run: () => void;
}

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Tastenkürzel passend zum Betriebssystem, z.B. „Strg+K“ bzw. „⌘K“. */
export function kc(key: string): string {
  return IS_MAC ? `⌘${key}` : `Strg+${key}`;
}

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { activeId, setActiveId, toggleInfo, railPinned, setRailPinned } = useWorkbench();
  const { mode, toggle } = useTheme();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const commands = useMemo<Command[]>(() => {
    const act = (fn: () => void) => () => {
      fn();
      onClose();
    };
    const modules = MODULE_GROUPS.flatMap((group) =>
      MODULES.filter((m) => m.group === group).map((m) => ({
        group,
        label: m.title,
        icon: m.icon,
        run: act(() => setActiveId(m.id)),
      })),
    );
    return [
      ...modules,
      {
        group: "Einstellungen",
        label: mode === "dark" ? "Heller Modus" : "Dunkler Modus",
        icon: mode === "dark" ? "sun" : "moon",
        run: act(toggle),
      },
      {
        group: "Einstellungen",
        label: railPinned ? "Navigation lösen" : "Navigation anheften",
        icon: "pin",
        run: act(() => setRailPinned(!railPinned)),
      },
      {
        group: "Einstellungen",
        label: activeId === INFO_ID ? "Informationen schließen" : INFO_MODULE.title,
        icon: "info",
        run: act(toggleInfo),
      },
    ];
  }, [activeId, mode, railPinned, onClose, setActiveId, setRailPinned, toggle, toggleInfo]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(q)) : commands;
  }, [commands, query]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, visible.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      visible[cursor]?.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  let lastGroup = "";
  return (
    <div className="cmdk" onClick={onClose}>
      <div
        className="cmdk__panel"
        role="dialog"
        aria-modal="true"
        aria-label="Befehle"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="cmdk__search">
          <Icon name="search" size={14} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Modul oder Befehl suchen…"
          />
          <span className="lt-kbd">Esc</span>
        </div>
        <div className="cmdk__list">
          {visible.length === 0 && <div className="cmdk__empty">Kein Treffer</div>}
          {visible.map((c, i) => {
            const header = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={`${c.group}-${c.label}`}>
                {header && <div className="lt-eyebrow cmdk__group">{header}</div>}
                <button
                  type="button"
                  className={`cmdk__item ${i === cursor ? "cmdk__item--active" : ""}`}
                  onMouseEnter={() => setCursor(i)}
                  onClick={c.run}
                >
                  <Icon name={c.icon} size={14} />
                  <span>{c.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

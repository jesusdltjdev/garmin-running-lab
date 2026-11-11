import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Search,
  Activity,
  Bike,
  Sparkles,
  Footprints,
  HeartPulse,
  TrendingUp,
  Trophy,
  Bot,
  RefreshCw,
  CornerDownLeft,
  Waves
} from "lucide-react";
import { ActivityCatalogItem, ViewId } from "../types/telemetry";
import { formatDateEs, formatSportLabel } from "../lib/formatters";
import { cn } from "../lib/cn";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  activities: ActivityCatalogItem[];
  onNavigate: (view: ViewId) => void;
  onSelectActivity: (activityId: string) => void;
  onTriggerSync: () => void;
}

type PaletteItem =
  | { kind: "sync"; key: string }
  | { kind: "nav"; key: string; id: ViewId; label: string; icon: React.ComponentType<{ className?: string }>; tag: string }
  | { kind: "activity"; key: string; act: ActivityCatalogItem };

const NAV_ACTIONS: Array<{ id: ViewId; label: string; icon: React.ComponentType<{ className?: string }>; tag: string }> = [
  { id: "command", label: "Hoy · Síntesis diaria, palancas y plan", icon: Sparkles, tag: "Inicio" },
  { id: "ai_bridge", label: "Centro IA · Exportador JSON & Servidor MCP", icon: Bot, tag: "IA Bridge" },
  { id: "biomechanics", label: "Biomecánica y técnica (GCT, cadencia, k_leg)", icon: Footprints, tag: "Técnica" },
  { id: "telemetry", label: "Sesiones y GPS (telemetría 1 Hz, mapa, parciales)", icon: Activity, tag: "GPS 1Hz" },
  { id: "cycling", label: "Ciclismo · Potencia, cadencia, zonas Coggan & MMP", icon: Bike, tag: "Ciclismo" },
  { id: "swimming", label: "Natación · Ritmo/100m, SWOLF, brazada & CSS", icon: Waves, tag: "Natación" },
  { id: "autonomic", label: "Recuperación (VFC, sueño, sistema nervioso)", icon: HeartPulse, tag: "Salud" },
  { id: "pmc", label: "Carga y forma (volumen seguro, PMC)", icon: TrendingUp, tag: "Carga" },
  { id: "performance", label: "Rendimiento (Velocidad Crítica, predicción)", icon: Trophy, tag: "Ritmos" }
];

const normalize = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Paleta de comandos accesible (SPEC-06 FR-1.4): diálogo modal con focus trap,
 * patrón combobox/listbox y navegación con flechas + Enter.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  activities,
  onNavigate,
  onSelectActivity,
  onTriggerSync
}) => {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
    }
  }, [open]);

  const q = normalize(query.trim());

  const items = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    if (!q || "sincronizar garmin sync".includes(q)) out.push({ kind: "sync", key: "sync" });
    NAV_ACTIONS.filter((n) => !q || normalize(`${n.label} ${n.tag}`).includes(q)).forEach((n) =>
      out.push({ kind: "nav", key: `nav-${n.id}`, ...n })
    );
    activities
      .filter((a) => {
        if (!q) return true;
        const disc = typeof a.discipline === "string" ? a.discipline : "";
        return (
          normalize(a.name || "").includes(q) ||
          (a.date || "").includes(q) ||
          normalize(a.activity_type || "").includes(q) ||
          normalize(disc).includes(q) ||
          normalize(formatSportLabel(a.activity_type)).includes(q)
        );
      })
      .slice(0, 8)
      .forEach((act) => out.push({ kind: "activity", key: `act-${act.activity_id}`, act }));
    return out;
  }, [q, activities]);

  useEffect(() => {
    setActiveIdx(0);
  }, [q]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIdx]);

  const run = (item: PaletteItem) => {
    if (item.kind === "sync") onTriggerSync();
    else if (item.kind === "nav") onNavigate(item.id);
    else onSelectActivity(item.act.activity_id);
    onClose();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const it = items[activeIdx];
      if (it) run(it);
    }
  };

  const firstActIdx = items.findIndex((i) => i.kind === "activity");
  const firstNavIdx = items.findIndex((i) => i.kind !== "activity");

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[1300] bg-black/70 backdrop-blur-md data-[state=open]:animate-fade-in" />
        <Dialog.Content
          className="fixed left-1/2 top-[12vh] z-[1301] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-[22px] border border-line-strong bg-surface-1/95 shadow-[0_32px_80px_rgba(0,0,0,0.75)] outline-none data-[state=open]:animate-fade-in"
          onKeyDown={onKeyDown}
        >
          <Dialog.Title className="sr-only">Paleta de comandos</Dialog.Title>
          <Dialog.Description className="sr-only">
            Busca vistas, acciones o sesiones. Usa las flechas para moverte y Enter para abrir.
          </Dialog.Description>

          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar carrera, fecha, métrica o vista…"
              className="w-full bg-transparent text-[15px] text-fg placeholder:text-fg-subtle focus:outline-none focus-visible:outline-none"
              role="combobox"
              aria-expanded="true"
              aria-controls="cmdk-list"
              aria-activedescendant={items[activeIdx] ? `cmdk-${items[activeIdx].key}` : undefined}
              aria-autocomplete="list"
            />
            <kbd className="hidden rounded-md border border-line bg-white/[0.05] px-1.5 py-0.5 font-mono-num text-xs text-fg-muted sm:inline">
              Esc
            </kbd>
          </div>

          <div ref={listRef} id="cmdk-list" role="listbox" aria-label="Resultados" className="max-h-[min(460px,60vh)] overflow-y-auto p-2">
            {items.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-fg-muted">Sin resultados para “{query}”.</div>
            )}

            {items.map((item, idx) => {
              const active = idx === activeIdx;
              const header =
                idx === firstNavIdx ? "Vistas y acciones" : idx === firstActIdx ? `Sesiones (${activities.length})` : null;
              const base = cn(
                "flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors",
                active ? "bg-white/[0.08] text-fg" : "text-fg-secondary"
              );
              return (
                <React.Fragment key={item.key}>
                  {header && (
                    <div className={cn("px-3 pb-1.5 text-eyebrow text-fg-subtle", idx > 0 ? "pt-3" : "pt-1")}>{header}</div>
                  )}
                  <div
                    id={`cmdk-${item.key}`}
                    data-idx={idx}
                    role="option"
                    aria-selected={active}
                    onMouseMove={() => setActiveIdx(idx)}
                    onClick={() => run(item)}
                    className={cn(base, "cursor-pointer")}
                  >
                    {item.kind === "sync" && (
                      <>
                        <span className="flex items-center gap-2.5 font-medium text-accent">
                          <RefreshCw className="h-4 w-4" aria-hidden />
                          Sincronizar ahora con Garmin Connect
                        </span>
                        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs text-accent">Incremental</span>
                      </>
                    )}
                    {item.kind === "nav" && (
                      <>
                        <span className="flex min-w-0 items-center gap-2.5">
                          <item.icon className={cn("h-4 w-4 shrink-0", active ? "text-accent" : "text-fg-muted")} />
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="flex items-center gap-2 text-xs text-fg-subtle">
                          {item.tag}
                          {active && <CornerDownLeft className="h-3.5 w-3.5" aria-hidden />}
                        </span>
                      </>
                    )}
                    {item.kind === "activity" && (
                      <>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-fg">{item.act.name}</div>
                          <div className="text-xs text-fg-subtle">
                            {formatDateEs(item.act.date, true)} · {formatSportLabel(item.act.activity_type)}
                            {item.act.has_stream ? " · 1 Hz" : ""}
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono-num text-xs">
                          <div className="text-accent">
                            {item.act.distance_km ? `${item.act.distance_km.toFixed(2)} km` : `${item.act.duration_min} min`}
                          </div>
                          <div className="text-fg-muted">{item.act.avg_pace || "—"}</div>
                        </div>
                      </>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-xs text-fg-subtle">
            <span className="flex items-center gap-3">
              <span><kbd className="font-mono-num">↑↓</kbd> navegar</span>
              <span><kbd className="font-mono-num">↵</kbd> abrir</span>
            </span>
            <span>Cortex Run</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

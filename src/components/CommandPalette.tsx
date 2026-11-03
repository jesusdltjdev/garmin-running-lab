import React, { useEffect, useMemo, useState } from "react";
import {
  Search,
  Activity,
  Sparkles,
  Footprints,
  HeartPulse,
  TrendingUp,
  Trophy,
  Watch,
  FileText,
  Brain,
  RefreshCw,
  X
} from "lucide-react";
import { ActivityCatalogItem, ViewId } from "../types/telemetry";
import { formatDateEs, formatSportLabel } from "../lib/formatters";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  activities: ActivityCatalogItem[];
  onNavigate: (view: ViewId) => void;
  onSelectActivity: (activityId: string) => void;
  onTriggerSync: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  activities,
  onNavigate,
  onSelectActivity,
  onTriggerSync
}) => {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const navActions = useMemo(
    () => [
      { id: "command" as ViewId, label: "Hoy · Síntesis Diaria, Palancas Actuables & Plan", icon: Sparkles, tag: "Inicio" },
      { id: "ai_canvas" as ViewId, label: "Pizarra IA · Visualizador Dinámico In-Situ [BETA]", icon: Brain, tag: "IA Lab" },
      { id: "biomechanics" as ViewId, label: "Biomecánica & Técnica (GCT, Cadencia, Zancada, k_leg)", icon: Footprints, tag: "Técnica" },
      { id: "telemetry" as ViewId, label: "Sesiones & GPS (Telemetría 1Hz, Mapa & Parciales)", icon: Activity, tag: "GPS 1Hz" },
      { id: "autonomic" as ViewId, label: "Recuperación (VFC, Sueño Circadiano & Sistema SNA)", icon: HeartPulse, tag: "Salud" },
      { id: "pmc" as ViewId, label: "Carga & Forma (Presupuesto Semanal Seguro & Banister PMC)", icon: TrendingUp, tag: "Carga" },
      { id: "performance" as ViewId, label: "Rendimiento (Velocidad Crítica CS/D' & Predictor Carrera)", icon: Trophy, tag: "Ritmos" },
      { id: "workouts" as ViewId, label: "Entrenar Reloj (Constructor Garmin Forerunner 265)", icon: Watch, tag: "Reloj" },
      { id: "reports" as ViewId, label: "Ciencia & Notas (Correlación N=1 & Informes Matutinos)", icon: FileText, tag: "Informes" }
    ],
    []
  );

  const q = query.trim().toLowerCase();

  const filteredNav = navActions.filter((n) => !q || n.label.toLowerCase().includes(q));
  const filteredActs = activities
    .filter((a) => {
      if (!q) return true;
      return (
        (a.name || "").toLowerCase().includes(q) ||
        (a.date || "").includes(q) ||
        formatSportLabel(a.activity_type).toLowerCase().includes(q)
      );
    })
    .slice(0, 8);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 px-4 pt-20 backdrop-blur-xl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-[26px] border border-white/12 bg-[#0d1017]/95 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-5 py-4">
          <Search className="h-4 w-4 text-sky-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar carrera, fecha, biomecánica, métrica o vista..."
            className="w-full bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[440px] overflow-y-auto p-2.5">
          <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Vistas & Acciones
          </div>
          <button
            onClick={() => {
              onTriggerSync();
              onClose();
            }}
            className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm text-sky-300 hover:bg-sky-500/10 cursor-pointer"
          >
            <span className="flex items-center gap-2.5 font-medium">
              <RefreshCw className="h-4 w-4 text-sky-400" />
              Sincronizar ahora con Garmin Connect (Incremental Local-First)
            </span>
            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] text-sky-300">Live</span>
          </button>

          {filteredNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-white/[0.06] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 text-slate-400" />
                  {item.label}
                </span>
                <span className="font-mono-num text-[11px] text-slate-500">{item.tag}</span>
              </button>
            );
          })}

          <div className="mt-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Sesiones en Base de Datos ({activities.length})
          </div>
          {filteredActs.map((act) => (
            <button
              key={act.activity_id}
              onClick={() => {
                onSelectActivity(act.activity_id);
                onClose();
              }}
              className="flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm text-slate-200 hover:bg-white/[0.06] cursor-pointer"
            >
              <div>
                <div className="font-medium text-white">{act.name}</div>
                <div className="text-xs text-slate-500">
                  {formatDateEs(act.date, true)} · {formatSportLabel(act.activity_type)}
                  {act.has_stream ? " · Telemetría 1Hz" : ""}
                </div>
              </div>
              <div className="font-mono-num text-right text-xs text-sky-300">
                <div>{act.distance_km ? `${act.distance_km.toFixed(2)} km` : `${act.duration_min} min`}</div>
                <div className="text-slate-400">{act.avg_pace || "—"}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

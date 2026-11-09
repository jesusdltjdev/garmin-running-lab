import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Command,
  FileText,
  Footprints,
  HeartPulse,
  Menu,
  Radio,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Trophy,
  Watch,
  Brain,
  X
} from "lucide-react";
import { BootstrapPayload, ViewId, WorkoutTemplate } from "./types/telemetry";
import { CommandPalette } from "./components/CommandPalette";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { CommandCenterView } from "./views/CommandCenterView";

const BiomechanicsView = lazy(() =>
  import("./views/BiomechanicsView").then((m) => ({ default: m.BiomechanicsView }))
);
const TelemetryLabView = lazy(() =>
  import("./views/TelemetryLabView").then((m) => ({ default: m.TelemetryLabView }))
);
const AutonomicSleepView = lazy(() =>
  import("./views/AutonomicSleepView").then((m) => ({ default: m.AutonomicSleepView }))
);
const LoadPmcView = lazy(() =>
  import("./views/LoadPmcView").then((m) => ({ default: m.LoadPmcView }))
);
const CriticalSpeedRaceView = lazy(() =>
  import("./views/CriticalSpeedRaceView").then((m) => ({ default: m.CriticalSpeedRaceView }))
);
const WorkoutStudioView = lazy(() =>
  import("./views/WorkoutStudioView").then((m) => ({ default: m.WorkoutStudioView }))
);
const ReportsScienceView = lazy(() =>
  import("./views/ReportsScienceView").then((m) => ({ default: m.ReportsScienceView }))
);
const AiCanvasView = lazy(() =>
  import("./views/AiCanvasView").then((m) => ({ default: m.AiCanvasView }))
);

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "command", label: "Hoy", subtitle: "Síntesis & Acción Diaria", icon: Sparkles },
  { id: "ai_canvas", label: "Pizarra IA", subtitle: "Visualizador Dinámico [BETA]", icon: Brain },
  { id: "biomechanics", label: "Biomecánica", subtitle: "GCT, Cadencia & Técnica", icon: Footprints },
  { id: "telemetry", label: "Sesiones & GPS", subtitle: "Mapa 1Hz, GAP & Parciales", icon: Activity },
  { id: "autonomic", label: "Recuperación", subtitle: "VFC, Sueño & Sistema SNA", icon: HeartPulse },
  { id: "pmc", label: "Carga & Forma", subtitle: "Volumen Seguro & PMC", icon: TrendingUp },
  { id: "performance", label: "Rendimiento", subtitle: "Velocidad Crítica & PRs", icon: Trophy },
  { id: "workouts", label: "Entrenar Reloj", subtitle: "Enviar al Forerunner", icon: Watch },
  { id: "reports", label: "Ciencia & Notas", subtitle: "Correlación N=1 & Informes", icon: FileText }
];

export const App: React.FC = () => {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewId>("command");
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [selectedWorkoutTpl, setSelectedWorkoutTpl] = useState<WorkoutTemplate | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ active: boolean; pct: number; message: string }>({
    active: false,
    pct: 0,
    message: ""
  });

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/v2/bootstrap");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: BootstrapPayload = await res.json();
      setData(json);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se pudo conectar al motor local");
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Live SSE Stream for reactive fs.watch reloads & live sync progress
  useEffect(() => {
    const es = new EventSource("/api/live");
    es.addEventListener("connected", () => setSseConnected(true));
    es.addEventListener("reload", () => {
      fetchBootstrap();
    });
    es.addEventListener("sync_progress", (ev: MessageEvent) => {
      try {
        const p = JSON.parse(ev.data);
        if (p.step === "done") {
          setSyncProgress({ active: false, pct: 100, message: "" });
          fetchBootstrap();
        } else if (p.step === "error") {
          setSyncProgress({ active: false, pct: 0, message: p.message || "Error" });
        } else {
          setSyncProgress({ active: true, pct: p.pct ?? 20, message: p.message || "Sincronizando..." });
        }
      } catch {}
    });
    es.onerror = () => setSseConnected(false);
    return () => es.close();
  }, [fetchBootstrap]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const triggerIncrementalSync = async () => {
    if (syncProgress.active) return;
    setSyncProgress({ active: true, pct: 4, message: "Comprobando fecha y detectando huecos en base de datos..." });
    try {
      await fetch("/api/v2/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto_detect: true })
      });
    } catch {
      setSyncProgress({ active: false, pct: 0, message: "" });
    }
  };

  const handleInspectActivity = (aid: string) => {
    setSelectedActivityId(aid);
    setActiveView("telemetry");
  };

  const handleOpenWorkoutTemplate = (tpl: WorkoutTemplate) => {
    setSelectedWorkoutTpl(tpl);
    setActiveView("workouts");
  };

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black p-6 text-center">
        <div className="obs-card max-w-md p-8">
          <h1 className="text-xl font-bold text-rose-400">Error de Conexión Local</h1>
          <p className="mt-2 text-xs text-slate-300">{error}</p>
          <button
            onClick={fetchBootstrap}
            className="mt-5 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black text-slate-300">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
        <p className="mt-4 text-sm font-medium tracking-tight text-slate-400">
          Cargando Cortex Run · Laboratorio Fisiológico...
        </p>
      </div>
    );
  }

  const dev = data.athlete?.profile?.primary_device || { name: "Garmin Watch", image_url: "" };
  const th = data.athlete?.profile?.thresholds || { lthr_bpm: "—", ltp_pace_min_km: "—", rftp_watts: "—" };
  const currentNav = NAV_ITEMS.find((n) => n.id === activeView);

  return (
    <div className="flex min-h-screen bg-black text-slate-100">
      {/* Cupertino Obsidian Frosted Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[264px] shrink-0 flex-col justify-between border-r border-white/[0.07] bg-canvas/95 p-4 backdrop-blur-2xl transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-2.5 py-2">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-emerald-400 text-slate-950 shadow-lg shadow-sky-500/20">
                <Activity className="h-5 w-5 stroke-[2.5]" />
              </div>
              <div>
                <div className="font-display text-[15px] font-bold tracking-tight text-white">Cortex Run</div>
                <div className="text-xs font-medium tracking-wider text-slate-400">Garmin Lab · v2.5</div>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú lateral"
              className="lg:hidden text-slate-400"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="mt-6 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? "bg-white/[0.09] border border-white/[0.12] text-white shadow-sm"
                      : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition ${
                      active ? "bg-sky-400/20 text-sky-300" : "bg-white/[0.03] text-slate-500"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-semibold tracking-tight">{item.label}</div>
                    <div className="truncate text-xs text-slate-500">{item.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Athlete Hardware & Biometric Footer Card */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            {dev.image_url ? (
              <img
                src={dev.image_url}
                alt={dev.name}
                className="h-10 w-10 rounded-xl object-contain bg-white/[0.04] p-1"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] text-sky-300">
                <Watch className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-white">{dev.name}</div>
              <div className="font-mono-num text-xs text-emerald-400">
                {data.meta.total_activities} sesiones · {data.meta.streams_1hz_count} 1Hz
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 border-t border-white/[0.06] pt-2.5 text-center font-mono-num text-xs">
            <div>
              <div className="text-slate-500">LTHR</div>
              <div className="font-semibold text-rose-300">{th.lthr_bpm}</div>
            </div>
            <div>
              <div className="text-slate-500">LTP</div>
              <div className="font-semibold text-sky-300">{String(th.ltp_pace_min_km || "—").replace(" /km", "")}</div>
            </div>
            <div>
              <div className="text-slate-500">rFTP</div>
              <div className="font-semibold text-violet-300">{th.rftp_watts}W</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Frosted Glass Header */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-black/75 px-5 py-3.5 backdrop-blur-2xl sm:px-8">
          <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú de navegación"
                className="rounded-xl border border-white/10 p-2 text-slate-300 lg:hidden cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-[17px] font-bold tracking-tight text-white sm:text-lg">
                    {currentNav?.label}
                  </h1>
                  <span className="hidden sm:inline text-xs text-slate-500">· {currentNav?.subtitle}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Radio className={`h-3 w-3 ${sseConnected ? "text-emerald-400" : "text-slate-600"}`} />
                    Base Local Reactiva
                  </span>
                  <span>· Última sinc.: {data.meta.latest_synced_date}</span>
                  {data.meta.sync_gaps?.daily?.days_behind ? (
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-300 border border-amber-400/30">
                      {data.meta.sync_gaps.daily.days_behind}d pendientes
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white cursor-pointer"
              >
                <Command className="h-3.5 w-3.5 text-sky-400" />
                <span>Buscar carrera o vista...</span>
                <kbd className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono-num text-xs text-slate-300">
                  Ctrl K
                </kbd>
              </button>

              <button
                disabled={syncProgress.active}
                onClick={triggerIncrementalSync}
                className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncProgress.active ? "animate-spin" : ""}`} />
                <span>
                  {syncProgress.active
                    ? `${syncProgress.pct}%`
                    : (data.meta.sync_gaps?.daily?.days_behind ?? 0) > 0
                    ? `Sincronizar (${data.meta.sync_gaps?.daily?.days_behind}d)`
                    : "Sincronizar"}
                </span>
              </button>
            </div>
          </div>

          {syncProgress.active && (
            <div className="mx-auto mt-2.5 max-w-[1520px]">
              <div className="mb-1 flex justify-between text-xs text-sky-300">
                <span>{syncProgress.message}</span>
                <span className="font-mono-num">{syncProgress.pct}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${syncProgress.pct}%` }}
                />
              </div>
            </div>
          )}
        </header>

        {/* Active Scientific View with Generous Apple Breathing Room */}
        <main className="mx-auto w-full max-w-[1520px] flex-1 px-5 py-6 sm:px-8 sm:py-8">
          <ErrorBoundary resetKey={`${activeView}-${selectedActivityId || ""}`}>
            <Suspense
              fallback={
                <div className="flex min-h-[360px] flex-col items-center justify-center text-slate-400">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
                  <p className="mt-3 text-xs font-medium tracking-tight">Cargando módulo científico...</p>
                </div>
              }
            >
              {activeView === "command" && (
                <CommandCenterView
                  data={data}
                  onNavigate={setActiveView}
                  onInspectActivity={handleInspectActivity}
                  onOpenWorkoutTemplate={handleOpenWorkoutTemplate}
                />
              )}
              {activeView === "ai_canvas" && <AiCanvasView data={data} />}
              {activeView === "biomechanics" && (
                <BiomechanicsView data={data} onInspectActivity={handleInspectActivity} />
              )}
              {activeView === "telemetry" && (
                <TelemetryLabView
                  data={data}
                  selectedActivityId={selectedActivityId}
                  onSelectActivityId={setSelectedActivityId}
                />
              )}
              {activeView === "autonomic" && <AutonomicSleepView data={data} />}
              {activeView === "pmc" && <LoadPmcView data={data} />}
              {activeView === "performance" && (
                <CriticalSpeedRaceView data={data} onInspectActivity={handleInspectActivity} />
              )}
              {activeView === "workouts" && (
                <WorkoutStudioView data={data} initialTemplate={selectedWorkoutTpl} />
              )}
              {activeView === "reports" && <ReportsScienceView data={data} />}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        activities={data.activities}
        onNavigate={setActiveView}
        onSelectActivity={handleInspectActivity}
        onTriggerSync={triggerIncrementalSync}
      />
    </div>
  );
};

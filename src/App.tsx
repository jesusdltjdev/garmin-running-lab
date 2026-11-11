import React, { Suspense, lazy, startTransition, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bike,
  Bot,
  Command,
  Footprints,
  HeartPulse,
  KeyRound,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  Watch,
  Waves,
  X
} from "lucide-react";
import { BootstrapPayload, ViewId } from "./types/telemetry";
import { CommandPalette } from "./components/CommandPalette";
import { ApiKeyModal } from "./components/ApiKeyModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { CommandCenterView } from "./views/CommandCenterView";
import { AppBootstrapSkeleton, ViewSkeleton } from "./ui";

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
const AiBridgeView = lazy(() =>
  import("./views/AiBridgeView").then((m) => ({ default: m.AiBridgeView }))
);
const CyclingView = lazy(() =>
  import("./views/CyclingView").then((m) => ({ default: m.CyclingView }))
);
const SwimmingView = lazy(() =>
  import("./views/SwimmingView").then((m) => ({ default: m.SwimmingView }))
);

const NAV_ITEMS: Array<{
  id: ViewId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  mobilePrimary?: boolean;
}> = [
  { id: "command", label: "Hoy", subtitle: "Síntesis & Acción Diaria", icon: Sparkles, mobilePrimary: true },
  { id: "ai_bridge", label: "Centro IA", subtitle: "Exportador & MCP", icon: Bot },
  { id: "biomechanics", label: "Biomecánica", subtitle: "GCT, Cadencia & Técnica", icon: Footprints, mobilePrimary: true },
  { id: "telemetry", label: "Sesiones & GPS", subtitle: "Mapa 1Hz, GAP & Parciales", icon: Activity, mobilePrimary: true },
  { id: "cycling", label: "Ciclismo", subtitle: "Potencia, Cadencia & Zonas", icon: Bike },
  { id: "swimming", label: "Natación", subtitle: "Ritmo/100m, SWOLF & Brazada", icon: Waves },
  { id: "autonomic", label: "Recuperación", subtitle: "VFC, Sueño & Sistema SNA", icon: HeartPulse },
  { id: "pmc", label: "Carga & Forma", subtitle: "Volumen Seguro & PMC", icon: TrendingUp, mobilePrimary: true },
  { id: "performance", label: "Rendimiento", subtitle: "Velocidad Crítica & PRs", icon: Trophy }
];

type DocWithTransition = Document & {
  startViewTransition?: (cb: () => void) => unknown;
};

function runWithViewTransition(fn: () => void) {
  const doc = document as DocWithTransition;
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !reduced) {
    doc.startViewTransition(() => {
      startTransition(fn);
    });
  } else {
    startTransition(fn);
  }
}

export const App: React.FC = () => {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ViewId>("command");
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [hasAutoPromptedOnboarding, setHasAutoPromptedOnboarding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("cortex.sidebarCollapsed") === "1";
    } catch {
      return false;
    }
  });
  const [sseConnected, setSseConnected] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ active: boolean; pct: number; message: string }>({
    active: false,
    pct: 0,
    message: ""
  });

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cortex.sidebarCollapsed", next ? "1" : "0");
      } catch {}
      return next;
    });
  }, []);

  const navigateToView = useCallback((nextView: ViewId) => {
    runWithViewTransition(() => {
      setActiveView(nextView);
      setMobileMenuOpen(false);
    });
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/v2/bootstrap");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: BootstrapPayload = await res.json();
      setData(json);
      setError(null);
      if (json.auth_status?.needsOnboarding && !hasAutoPromptedOnboarding) {
        setHasAutoPromptedOnboarding(true);
        setApiModalOpen(true);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se pudo conectar al motor local");
    }
  }, [hasAutoPromptedOnboarding]);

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

  // Global keyboard shortcuts: Ctrl+K (Command Palette) & Ctrl+B (Toggle Sidebar)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [toggleSidebar]);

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
    const act = data?.activities.find((a) => a.activity_id === aid);
    const disc = act?.discipline || (
      act?.activity_type?.includes("cycl") || act?.activity_type?.includes("bike")
        ? "cycling"
        : act?.activity_type?.includes("swim")
        ? "swimming"
        : "running"
    );
    let targetView: ViewId = "telemetry";
    if (disc === "cycling") targetView = "cycling";
    else if (disc === "swimming") targetView = "swimming";

    runWithViewTransition(() => {
      setSelectedActivityId(aid);
      setActiveView(targetView);
    });
  };

  if (error && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-center">
        <div className="obs-card max-w-md p-8">
          <h1 className="text-xl font-bold text-rose-400">Error de Conexión Local</h1>
          <p className="mt-2 text-xs text-fg-secondary">{error}</p>
          <button
            onClick={fetchBootstrap}
            className="mt-5 rounded-full bg-fg px-5 py-2.5 text-xs font-semibold text-canvas transition hover:opacity-90 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return <AppBootstrapSkeleton />;
  }

  const dev = data.athlete?.profile?.primary_device || { name: "Garmin Watch", image_url: "" };
  const th = data.athlete?.profile?.thresholds || { lthr_bpm: "—", ltp_pace_min_km: "—", rftp_watts: "—" };
  const currentNav = NAV_ITEMS.find((n) => n.id === activeView);
  const mobilePrimaryItems = NAV_ITEMS.filter((n) => n.mobilePrimary);

  return (
    <div className="flex min-h-screen bg-canvas text-fg pb-16 lg:pb-0">
      {/* Mobile Backdrop Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Cupertino Obsidian Frosted Sidebar (Collapsible on Desktop) */}
      <aside
        aria-label="Navegación principal"
        className={`fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col justify-between border-r border-line bg-canvas/95 p-3.5 backdrop-blur-2xl transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarCollapsed ? "lg:w-[78px]" : "lg:w-[264px]"
        } w-[264px] ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div>
          <div className="flex items-center justify-between px-2 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-emerald-400 text-slate-950 shadow-lg shadow-sky-500/20">
                <Activity className="h-5 w-5 stroke-[2.5]" aria-hidden />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="truncate font-display text-[15px] font-bold tracking-tight text-fg">
                    Cortex Endurance
                  </div>
                  <div className="truncate text-xs font-medium tracking-wider text-fg-muted">
                    Multi-Sport Lab · v3.0
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Expandir barra lateral (Ctrl+B)" : "Colapsar barra lateral (Ctrl+B)"}
              title={sidebarCollapsed ? "Expandir barra lateral (Ctrl+B)" : "Colapsar barra lateral (Ctrl+B)"}
              className="hidden lg:inline-flex rounded-xl p-1.5 text-fg-muted transition hover:bg-white/[0.06] hover:text-fg"
            >
              {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú lateral"
              className="lg:hidden rounded-xl p-1.5 text-fg-muted hover:text-fg"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="mt-5 space-y-1" aria-label="Módulos científicos">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigateToView(item.id)}
                  aria-current={active ? "page" : undefined}
                  title={sidebarCollapsed ? `${item.label} — ${item.subtitle}` : undefined}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all cursor-pointer ${
                    sidebarCollapsed ? "lg:justify-center lg:px-0" : ""
                  } ${
                    active
                      ? "bg-white/[0.09] border border-line-strong text-fg shadow-sm"
                      : "border border-transparent text-fg-muted hover:bg-white/[0.04] hover:text-fg-secondary"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition ${
                      active ? "bg-accent/20 text-accent" : "bg-white/[0.03] text-fg-subtle"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                  </div>
                  {!sidebarCollapsed && (
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-semibold tracking-tight">{item.label}</div>
                      <div className="truncate text-xs text-fg-subtle">{item.subtitle}</div>
                    </div>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Athlete Hardware & Biometric Footer Card */}
        {!sidebarCollapsed ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                data.auth_status?.configured
                  ? "border-emerald-400/25 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.12]"
                  : "border-amber-400/35 bg-amber-500/[0.08] hover:bg-amber-500/[0.14]"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    data.auth_status?.configured
                      ? "bg-emerald-400/20 text-emerald-300"
                      : "bg-amber-400/20 text-amber-300"
                  }`}
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-fg">
                    {data.auth_status?.configured ? "API Garmin Conectada" : "Configurar Clave API"}
                  </div>
                  <div className="truncate font-mono-num text-[11px] text-fg-muted">
                    {data.auth_status?.configured
                      ? data.auth_status.maskedKey
                      : "Conectar cuenta de forma segura"}
                  </div>
                </div>
              </div>
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  data.auth_status?.configured ? "text-emerald-400" : "text-amber-400"
                }`}
                aria-hidden
              />
            </button>

            <div className="rounded-2xl border border-line bg-white/[0.025] p-3.5 space-y-3">
              <div className="flex items-center gap-3">
                {dev.image_url ? (
                  <img
                    src={dev.image_url}
                    alt={dev.name}
                    className="h-10 w-10 rounded-xl object-contain bg-white/[0.04] p-1"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] text-accent">
                    <Watch className="h-5 w-5" aria-hidden />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-fg">{dev.name}</div>
                  <div className="font-mono-num text-xs text-emerald-400">
                    {data.meta.total_activities} sesiones · {data.meta.streams_1hz_count} 1Hz
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1 border-t border-line pt-2.5 text-center font-mono-num text-[11px]">
                <div>
                  <div className="text-fg-subtle">LTP</div>
                  <div className="font-semibold text-sky-300">
                    {String(th.ltp_pace_min_km || "—").replace(" /km", "")}
                  </div>
                </div>
                <div>
                  <div className="text-fg-subtle">rFTP</div>
                  <div className="font-semibold text-purple-300">{th.rftp_watts}W</div>
                </div>
                <div>
                  <div className="text-fg-subtle">cFTP</div>
                  <div className="font-semibold text-amber-300">
                    {data.athlete?.profile?.cycling?.ftp_watts ?? th.cycling_ftp_watts ?? 260}W
                  </div>
                </div>
                <div>
                  <div className="text-fg-subtle">CSS</div>
                  <div className="font-semibold text-emerald-300">
                    {data.athlete?.profile?.swimming?.css_pace_100m?.replace(" /100m", "") ?? "1:28"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-col items-center gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              aria-label="Configurar Clave Personal API de Garmin"
              title={
                data.auth_status?.configured
                  ? `API Garmin Conectada (${data.auth_status.maskedKey})`
                  : "Configurar Clave Personal API de Garmin"
              }
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                data.auth_status?.configured
                  ? "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                  : "bg-amber-500/15 text-amber-400 hover:bg-amber-500/25"
              }`}
            >
              <KeyRound className="h-4 w-4" aria-hidden />
            </button>
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] text-accent"
              title={`${dev.name} · LTHR ${th.lthr_bpm} · LTP ${th.ltp_pace_min_km} · rFTP ${th.rftp_watts}W`}
            >
              <Watch className="h-4 w-4" aria-hidden />
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Frosted Glass Header with CSS Scroll-Driven Elevation (FR-2.3) */}
        <header className="sticky-scroll-header sticky top-0 z-20 border-b border-line px-5 py-3.5 sm:px-8">
          <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú de navegación"
                className="rounded-xl border border-line-strong p-2 text-fg-secondary lg:hidden cursor-pointer"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-[17px] font-bold tracking-tight text-fg sm:text-lg">
                    {currentNav?.label}
                  </h1>
                  <span className="hidden sm:inline text-xs text-fg-subtle">· {currentNav?.subtitle}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-xs text-fg-subtle">
                  <span className="inline-flex items-center gap-1.5">
                    <Radio className={`h-3 w-3 ${sseConnected ? "text-emerald-400" : "text-fg-subtle"}`} aria-hidden />
                    Base Local Reactiva
                  </span>
                  <span>· Última sinc.: {data.meta.latest_synced_date}</span>
                  {data.meta.sync_gaps?.daily?.days_behind ? (
                    <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-300 border border-amber-400/30">
                      ▲ {data.meta.sync_gaps.daily.days_behind}d pendientes
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setApiModalOpen(true)}
                aria-label="Abrir configuración de Garmin Personal API Key"
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                  data.auth_status?.configured
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                    : "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/20"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden sm:inline">
                  {data.auth_status?.configured ? "API Garmin" : "Conectar API"}
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    data.auth_status?.configured ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
                  }`}
                  aria-hidden
                />
              </button>

              <button
                onClick={() => setPaletteOpen(true)}
                aria-label="Abrir paleta de comandos (Ctrl+K)"
                className="inline-flex items-center gap-2.5 rounded-full border border-line-strong bg-white/[0.04] px-3.5 py-2 text-xs text-fg-secondary transition hover:border-white/20 hover:bg-white/[0.07] hover:text-fg cursor-pointer"
              >
                <Command className="h-3.5 w-3.5 text-accent" aria-hidden />
                <span className="hidden sm:inline">Buscar carrera o vista...</span>
                <kbd className="rounded-md bg-white/[0.08] px-1.5 py-0.5 font-mono-num text-xs text-fg-secondary">
                  Ctrl K
                </kbd>
              </button>

              <button
                disabled={syncProgress.active}
                onClick={triggerIncrementalSync}
                className="inline-flex items-center gap-2 rounded-full bg-fg px-4 py-2 text-xs font-semibold text-canvas shadow-sm transition hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncProgress.active ? "animate-spin" : ""}`} aria-hidden />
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
            <div className="mx-auto mt-2.5 max-w-[1520px]" role="status" aria-live="polite">
              <div className="mb-1 flex justify-between text-xs text-accent">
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

        {/* Active Scientific View with ViewSkeleton Suspense (zero CLS) */}
        <main className="mx-auto w-full max-w-[1520px] flex-1 px-5 py-6 sm:px-8 sm:py-8">
          {data.auth_status?.needsOnboarding && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-sky-400/35 bg-gradient-to-r from-sky-500/15 via-cyan-500/10 to-emerald-500/15 p-5 shadow-lg">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-400/20 text-sky-300">
                  <KeyRound className="h-5 w-5" aria-hidden />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-fg">
                    ¡Bienvenido a Cortex Endurance Beta! Conecta tu Garmin Personal API Key
                  </h2>
                  <p className="mt-0.5 text-xs text-fg-secondary">
                    Introduce tu clave oficial de Garmin Connect de forma segura (cifrada en tu PC con AES-256-GCM)
                    para descargar tus carreras, rutas GPS 1 Hz, sueño y VFC nocturna.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setApiModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:opacity-95 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 stroke-[2.2]" aria-hidden />
                <span>Configurar Mi API Key Ahora</span>
              </button>
            </div>
          )}

          <ErrorBoundary resetKey={`${activeView}-${selectedActivityId || ""}`}>
            <Suspense fallback={<ViewSkeleton title={currentNav?.label} />}>
              {activeView === "command" && (
                <CommandCenterView
                  data={data}
                  onNavigate={navigateToView}
                  onInspectActivity={handleInspectActivity}
                />
              )}
              {activeView === "ai_bridge" && <AiBridgeView data={data} />}
              {activeView === "biomechanics" && (
                <BiomechanicsView data={data} onInspectActivity={handleInspectActivity} />
              )}
              {activeView === "telemetry" && (
                <TelemetryLabView
                  data={data}
                  selectedActivityId={selectedActivityId}
                  onSelectActivityId={setSelectedActivityId}
                  onNavigate={navigateToView}
                />
              )}
              {activeView === "cycling" && (
                <CyclingView
                  data={data}
                  selectedActivityId={selectedActivityId}
                  onSelectActivityId={setSelectedActivityId}
                />
              )}
              {activeView === "swimming" && (
                <SwimmingView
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
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Ergonomic Mobile Bottom Bar (FR-2.3) */}
      <nav
        aria-label="Navegación rápida móvil"
        className="glass fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line px-2 py-1.5 lg:hidden"
      >
        {mobilePrimaryItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToView(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-xs font-medium transition ${
                active ? "text-accent" : "text-fg-muted hover:text-fg"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              <span>{item.label.split(" ")[0]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-xs font-medium text-fg-muted hover:text-fg"
        >
          <Menu className="h-4 w-4" aria-hidden />
          <span>Más</span>
        </button>
      </nav>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        activities={data.activities}
        onNavigate={navigateToView}
        onSelectActivity={handleInspectActivity}
        onTriggerSync={triggerIncrementalSync}
      />

      <ApiKeyModal
        open={apiModalOpen}
        onClose={() => setApiModalOpen(false)}
        authStatus={data.auth_status}
        onSuccess={fetchBootstrap}
        syncProgress={syncProgress}
      />
    </div>
  );
};

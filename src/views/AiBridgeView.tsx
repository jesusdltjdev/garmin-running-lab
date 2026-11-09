import React, { useState, useEffect } from "react";
import {
  Bot,
  Copy,
  Check,
  Download,
  Cpu,
  Layers,
  Sparkles,
  Zap,
  Activity,
  HeartPulse,
  Database,
  Terminal,
  ExternalLink,
  ShieldCheck,
  AlertTriangle
} from "lucide-react";
import { BootstrapPayload } from "../types/telemetry";

interface AiBridgeViewProps {
  data: BootstrapPayload | null;
}

export const AiBridgeView: React.FC<AiBridgeViewProps> = ({ data }) => {
  const [activeTab, setActiveTab] = useState<"export" | "mcp" | "antigravity">("export");
  const [selectedSport, setSelectedSport] = useState<string>("all");
  const [selectedDateRange, setSelectedDateRange] = useState<string>("30d");
  const [includeSplits, setIncludeSplits] = useState(true);
  const [includeDynamics, setIncludeDynamics] = useState(true);
  const [includeZones, setIncludeZones] = useState(true);
  const [includeHealth, setIncludeHealth] = useState(true);
  const [includeGps, setIncludeGps] = useState(false);

  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedMcpConfig, setCopiedMcpConfig] = useState(false);
  const [estimate, setEstimate] = useState<{
    size_kb: number;
    estimated_tokens: number;
    activities_count: number;
    has_health: boolean;
    llm_compatibility: {
      chatgpt_free: string;
      claude_free: string;
      gemini_free: string;
    };
  } | null>(null);

  // Fetch reactive estimate when filters change
  useEffect(() => {
    const params = new URLSearchParams({
      sport: selectedSport,
      date_range: selectedDateRange,
      include_splits: String(includeSplits),
      include_dynamics: String(includeDynamics),
      include_zones: String(includeZones),
      include_health: String(includeHealth),
      include_gps: String(includeGps)
    });

    fetch(`/api/v2/export/estimate?${params.toString()}`)
      .then((r) => r.json())
      .then((res) => setEstimate(res))
      .catch(() => {});
  }, [selectedSport, selectedDateRange, includeSplits, includeDynamics, includeZones, includeHealth, includeGps]);

  const handleDownload = (preset?: string) => {
    const params = new URLSearchParams({
      sport: selectedSport,
      date_range: selectedDateRange,
      include_splits: String(includeSplits),
      include_dynamics: String(includeDynamics),
      include_zones: String(includeZones),
      include_health: String(includeHealth),
      include_gps: String(includeGps)
    });

    if (preset) {
      params.set("preset", preset);
      if (preset === "all_activities_no_gps") {
        params.set("sport", "all");
        params.set("date_range", "all");
        params.set("include_gps", "false");
        params.set("include_health", "false");
      } else if (preset === "health_recovery") {
        params.set("sport", "all");
        params.set("date_range", "all");
        params.set("include_health", "true");
      } else if (preset === "complete") {
        params.set("sport", "all");
        params.set("date_range", "all");
        params.set("include_health", "true");
        params.set("include_gps", "false");
      }
    }

    window.open(`/api/v2/export/ai-bundle?${params.toString()}`, "_blank");
  };

  const masterPromptText = `Eres un Fisiólogo del Ejercicio y Científico del Deporte de Alto Rendimiento.

Te adjunto mi base de datos de entrenamiento y biometría en formato JSON estructurado, exportada directamente desde Cortex Run v2.5.

### Directrices de Análisis Fisiológico:
1. Perfil y Umbrales: Usa mis umbrales fisiológicos basales (LTHR, LTP, rFTP, Velocidad Crítica CS, VO2max, FTP de ciclismo y CSS de natación) para calibrar el esfuerzo relativo de cada sesión.
2. Carga y Adaptación (PMC): Evalúa la relación entre la carga aguda (ATL), la carga crónica (CTL) y la frescura (TSB). Detecta posibles picos de fatiga o semanas con ratio ACWR desbalanceado (>1.3).
3. Fisiología y Recuperación: Si se incluye biometría, revisa la tendencia de mi VFC nocturna (lnRMSSD) y pulso en reposo (RHR), identificando el estado del sistema nervioso autónomo (SNA).
4. Desglose de Sesiones:
   - En Carrera: Analiza cadencia, tiempo de contacto con el suelo (GCT), oscilación/ratio vertical y desacoplamiento aeróbico.
   - En Ciclismo: Analiza Potencia Normalizada (NP), Factor de Intensidad (IF), TSS y Variabilidad (VI).
   - En Natación: Analiza SWOLF, ritmo por 100m y consistencia de brazadas por largo.
5. Top 3 Palancas Accionables: Concluye con 3 recomendaciones prácticas y cuantificadas para mis próximos entrenamientos.

Responde con rigor científico, tono profesional y números concretos de los datos adjuntos.`;

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        "cortex-run": {
          command: "node",
          args: ["G:\\Mi unidad\\Correr\\scripts\\cortex-mcp-server.mjs"]
        }
      }
    },
    null,
    2
  );

  const copyToClipboard = (text: string, setter: (val: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <Bot className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-base)]">
              Centro IA & Exportador Multideporte
            </h1>
            <span className="px-2 py-0.5 text-xs font-mono font-medium rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              v2.5
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-muted)] max-w-2xl">
            Conecta tu base de datos local precalculada (fisiología, biomecánica 1Hz, ciclismo y natación) con tus propios chatbots de IA (ChatGPT, Claude, Gemini, Cursor o Antigravity).
          </p>
        </div>

        {/* Tab switcher */}
        <div className="flex p-1 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
          <button
            onClick={() => setActiveTab("export")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === "export"
                ? "bg-cyan-500 text-slate-950 font-semibold shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-base)]"
            }`}
          >
            IAs Gratuitas (Web)
          </button>
          <button
            onClick={() => setActiveTab("mcp")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === "mcp"
                ? "bg-cyan-500 text-slate-950 font-semibold shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-base)]"
            }`}
          >
            Servidor Local MCP
          </button>
          <button
            onClick={() => setActiveTab("antigravity")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              activeTab === "antigravity"
                ? "bg-cyan-500 text-slate-950 font-semibold shadow-sm"
                : "text-[var(--text-muted)] hover:text-[var(--text-base)]"
            }`}
          >
            Modo Agente
          </button>
        </div>
      </div>

      {activeTab === "export" && (
        <div className="space-y-6">
          {/* Quick Presets Grid */}
          <div>
            <h2 className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
              Presets Rápidos de 1 Clic (Recomendados para IAs Gratuitas)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-cyan-500/40 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-[var(--text-base)]">
                      Todas las Actividades
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                      Sin GPS (~14k tokens)
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Historial completo con ritmos, potencias, parciales y dinámica. Ideal para que el chatbot analice tu evolución general.
                  </p>
                </div>
                <button
                  onClick={() => handleDownload("all_activities_no_gps")}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-raised)] hover:bg-cyan-500 hover:text-slate-950 text-xs font-medium text-[var(--text-base)] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar JSON
                </button>
              </div>

              <div className="p-5 rounded-xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] hover:border-cyan-500/40 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-[var(--text-base)]">
                      Salud & Recuperación
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
                      ~3k tokens
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Serie temporal de sueño, hipnograma, VFC nocturna, pulso en reposo, estrés y Body Battery de los últimos 30 días.
                  </p>
                </div>
                <button
                  onClick={() => handleDownload("health_recovery")}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[var(--surface-raised)] hover:bg-cyan-500 hover:text-slate-950 text-xs font-medium text-[var(--text-base)] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar JSON
                </button>
              </div>

              <div className="p-5 rounded-xl bg-[var(--surface-panel)] border border-cyan-500/30 bg-cyan-950/10 transition-all flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-cyan-300">
                      Paquete Completo
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                      Salud + Actividades (~18k tokens)
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    Todo unificado: perfil de atleta, 30 días de salud y todas las sesiones sin GPS. Cabe 100% en ChatGPT y Claude gratis.
                  </p>
                </div>
                <button
                  onClick={() => handleDownload("complete")}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar Paquete Completo
                </button>
              </div>
            </div>
          </div>

          {/* Configurator & Live Estimator */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Filter options */}
            <div className="lg:col-span-2 p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-5">
              <h3 className="text-sm font-semibold text-[var(--text-base)] flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400" />
                Configurador Modular Multideporte
              </h3>

              {/* Sport selector */}
              <div>
                <label className="text-xs font-mono uppercase text-[var(--text-muted)] mb-2 block">
                  Disciplina / Deporte
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[
                    { id: "all", label: "Todo", icon: "🌐" },
                    { id: "running", label: "Carrera", icon: "👟" },
                    { id: "cycling", label: "Ciclismo", icon: "🚴" },
                    { id: "swimming", label: "Natación", icon: "🏊" },
                    { id: "strength", label: "Fuerza", icon: "🏋️" }
                  ].map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSelectedSport(s.id)}
                      className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-all ${
                        selectedSport === s.id
                          ? "bg-cyan-500/10 border-cyan-500 text-cyan-300"
                          : "bg-[var(--surface-base)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-base)]"
                      }`}
                    >
                      <span className="text-base mb-1">{s.icon}</span>
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Date range selector */}
              <div>
                <label className="text-xs font-mono uppercase text-[var(--text-muted)] mb-2 block">
                  Ventana Temporal
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: "7d", label: "Últimos 7 días" },
                    { id: "30d", label: "Últimos 30 días" },
                    { id: "90d", label: "Últimos 90 días" },
                    { id: "all", label: "Histórico Completo" }
                  ].map((r) => (
                    <button
                      key={r.id}
                      onClick={() => setSelectedDateRange(r.id)}
                      className={`py-2 px-3 rounded-lg border text-xs font-medium transition-all text-center ${
                        selectedDateRange === r.id
                          ? "bg-cyan-500/10 border-cyan-500 text-cyan-300"
                          : "bg-[var(--surface-base)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-base)]"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Granular field checkboxes */}
              <div>
                <label className="text-xs font-mono uppercase text-[var(--text-muted)] mb-2 block">
                  Parámetros a Incluir
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-base)]">
                    <input
                      type="checkbox"
                      checked={includeSplits}
                      onChange={(e) => setIncludeSplits(e.target.checked)}
                      className="rounded border-[var(--border-subtle)] text-cyan-500 focus:ring-cyan-500"
                    />
                    <span>Parciales y Splits por Km / Largos</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-base)]">
                    <input
                      type="checkbox"
                      checked={includeDynamics}
                      onChange={(e) => setIncludeDynamics(e.target.checked)}
                      className="rounded border-[var(--border-subtle)] text-cyan-500 focus:ring-cyan-500"
                    />
                    <span>Dinámica (GCT, Cadencia, SWOLF, Vatios)</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-base)]">
                    <input
                      type="checkbox"
                      checked={includeZones}
                      onChange={(e) => setIncludeZones(e.target.checked)}
                      className="rounded border-[var(--border-subtle)] text-cyan-500 focus:ring-cyan-500"
                    />
                    <span>Zonas de Frecuencia Cardíaca y Potencia</span>
                  </label>

                  <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-base)]">
                    <input
                      type="checkbox"
                      checked={includeHealth}
                      onChange={(e) => setIncludeHealth(e.target.checked)}
                      className="rounded border-[var(--border-subtle)] text-cyan-500 focus:ring-cyan-500"
                    />
                    <span>Salud y Biometría Diaria (HRV, Sueño)</span>
                  </label>

                  <label className="sm:col-span-2 flex items-center justify-between p-2.5 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)] cursor-pointer text-xs text-[var(--text-base)]">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={includeGps}
                        onChange={(e) => setIncludeGps(e.target.checked)}
                        className="rounded border-[var(--border-subtle)] text-amber-500 focus:ring-amber-500"
                      />
                      <span>Incluir Polilínea GPS (Coordenadas Lat/Lon)</span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-400/80">
                      +85% de peso (solo recomendado para Gemini o Claude Pro)
                    </span>
                  </label>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  onClick={() => handleDownload()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs transition-colors shadow-lg shadow-cyan-500/10"
                >
                  <Download className="w-4 h-4" />
                  Descargar Selección Personalizada
                </button>
              </div>
            </div>

            {/* Live Token & Size Estimator */}
            <div className="p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-base)] flex items-center gap-2 mb-4">
                  <Activity className="w-4 h-4 text-emerald-400" />
                  Estimador de Peso y Tokens
                </h3>

                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                    <span className="text-xs text-[var(--text-muted)] font-mono block">
                      Tamaño Estimado en Disco
                    </span>
                    <span className="text-2xl font-bold font-mono text-[var(--text-base)]">
                      {estimate ? `${estimate.size_kb} KB` : "Calculando..."}
                    </span>
                  </div>

                  <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                    <span className="text-xs text-[var(--text-muted)] font-mono block">
                      Tokens para el Chatbot
                    </span>
                    <span className="text-2xl font-bold font-mono text-cyan-400">
                      {estimate ? `~${estimate.estimated_tokens.toLocaleString()}` : "Calculando..."}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] block mt-1">
                      {estimate ? `${estimate.activities_count} actividades incluidas` : ""}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs font-mono uppercase text-[var(--text-muted)] block mb-2">
                      Compatibilidad con IAs Gratuitas
                    </span>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                        <span>ChatGPT Free (GPT-4o)</span>
                        {estimate?.llm_compatibility?.chatgpt_free === "optimal" ? (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Óptimo
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Elevado
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                        <span>Claude Free (Sonnet)</span>
                        {estimate?.llm_compatibility?.claude_free === "optimal" ? (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Óptimo
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Límite
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                        <span>Gemini 1.5 Flash (Gratis)</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> 1M Tokens
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                💡 Al desactivar el GPS, los archivos son un 85% más ligeros y conservan toda la fisiología y biomecánica intacta.
              </div>
            </div>
          </div>

          {/* Master Sports Prompt Box */}
          <div className="p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-base)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  Prompt Maestro Deportivo (Copiar y Pegar en tu Chatbot)
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Pega este texto en ChatGPT, Claude o Gemini junto al archivo JSON descargado para obtener un análisis deportivo de élite.
                </p>
              </div>

              <button
                onClick={() => copyToClipboard(masterPromptText, setCopiedPrompt)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/20 hover:bg-cyan-500/20 text-cyan-300 text-xs font-medium transition-colors"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>¡Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Prompt Maestro</span>
                  </>
                )}
              </button>
            </div>

            <pre className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
              {masterPromptText}
            </pre>
          </div>
        </div>
      )}

      {activeTab === "mcp" && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-base)]">
                    Servidor MCP Local Integrado en Segundo Plano
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Activo permanentemente en segundo plano mientras corre Cortex Run. Sin terminales extra.
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                MCP Activo
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-cyan-300">
                  Configuración para Claude Desktop o Cursor (1 Clic)
                </span>
                <button
                  onClick={() => copyToClipboard(mcpConfigJson, setCopiedMcpConfig)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--surface-panel)] hover:bg-[var(--surface-hover)] text-xs text-[var(--text-base)] border border-[var(--border-subtle)] transition-colors"
                >
                  {copiedMcpConfig ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copiar JSON</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="text-xs font-mono text-[var(--text-muted)] overflow-x-auto p-2 bg-[var(--surface-panel)] rounded-lg">
                {mcpConfigJson}
              </pre>

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Pega este bloque en tu archivo <code className="text-cyan-300">claude_desktop_config.json</code> (ubicado en <code className="text-cyan-300">%APPDATA%\Claude\claude_desktop_config.json</code>).
              </p>
            </div>

            {/* List of MCP Tools */}
            <div>
              <span className="text-xs font-mono uppercase text-[var(--text-muted)] mb-2 block">
                Herramientas Expuestas a tu Asistente
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  { name: "get_athlete_overview", desc: "Perfil fisiológico, umbrales basales (LTHR, LTP, rFTP, CS, VO2max) y carga." },
                  { name: "get_activities", desc: "Lista de actividades filtrable por deporte (carrera, bici, natación) sin GPS." },
                  { name: "get_activity_details", desc: "Detalle atómico completo de una sesión con splits tipados y dinámica." },
                  { name: "get_daily_recovery", desc: "Recuperación diaria con hipnograma, VFC nocturna y Body Battery." },
                  { name: "get_training_load_pmc", desc: "Curvas Banister PMC: CTL, ATL, TSB, Ramp Rate y ratio ACWR." }
                ].map((t) => (
                  <div key={t.name} className="p-3 rounded-lg bg-[var(--surface-base)] border border-[var(--border-subtle)]">
                    <span className="text-xs font-mono font-semibold text-purple-300 block mb-0.5">
                      {t.name}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {t.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "antigravity" && (
        <div className="p-6 rounded-2xl bg-[var(--surface-panel)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-base)]">
                Modo Nativo para Google Antigravity & Agentes
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Cero configuración. Abre la carpeta del proyecto en Antigravity y opera de inmediato.
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs text-[var(--text-muted)] leading-relaxed">
            <p>
              El proyecto incluye de serie las reglas en <code className="text-cyan-300">AGENTS.md</code> y los skills en <code className="text-cyan-300">.agents/skills/</code>.
            </p>
            <div className="p-4 rounded-xl bg-[var(--surface-base)] border border-[var(--border-subtle)] space-y-2">
              <span className="font-semibold text-[var(--text-base)] block">Comandos y Habilidades Disponibles:</span>
              <ul className="list-disc list-inside space-y-1">
                <li><code className="text-cyan-300">garmin-morning-analyst</code>: Analiza cada mañana sueño, HRV nocturna cada 5 min y prescribe el entreno del día.</li>
                <li><code className="text-cyan-300">garmin-workout-architect</code>: Diseña y programa entrenamientos estructurados en tu Forerunner 265.</li>
                <li><code className="text-cyan-300">/opsx-propose</code>, <code className="text-cyan-300">/opsx-apply</code>, <code className="text-cyan-300">/opsx-archive</code>: Gestión de cambios bajo OpenSpec.</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

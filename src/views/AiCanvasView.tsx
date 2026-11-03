import React, { useState, useMemo, useEffect } from "react";
import {
  Sparkles,
  Search,
  ArrowRight,
  TrendingUp,
  Brain,
  Copy,
  Check,
  RotateCcw,
  Footprints,
  Activity,
  HeartPulse,
  Info,
  Layers,
  HelpCircle,
  Clock
} from "lucide-react";
import { BootstrapPayload, AiCanvasPayload } from "../types/telemetry";
import { EChartBox } from "../components/EChartBox";
import { marked } from "marked";

interface AiCanvasViewProps {
  data: BootstrapPayload;
}

export const AiCanvasView: React.FC<AiCanvasViewProps> = ({ data }) => {
  const [localCanvas, setLocalCanvas] = useState<AiCanvasPayload | null>(data.ai_canvas || null);
  const [queryInput, setQueryInput] = useState("");
  const [isQuerying, setIsQuerying] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Keep in sync with server changes and SSE updates
  useEffect(() => {
    if (data.ai_canvas) {
      setLocalCanvas(data.ai_canvas);
    }
  }, [data.ai_canvas]);

  const canvas = localCanvas || data.ai_canvas || null;

  const handleQuery = async (customQuestion?: string) => {
    const q = customQuestion || queryInput.trim();
    if (!q) return;
    setIsQuerying(true);

    try {
      const res = await fetch("/api/v2/ai-canvas/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q })
      });
      if (res.ok) {
        const json = await res.json();
        if (json.canvas) {
          setLocalCanvas(json.canvas);
        }
      }
    } catch (err) {
      console.error("Error asking AI canvas:", err);
    } finally {
      setIsQuerying(false);
    }
  };

  const handleCopyPrompt = () => {
    const textToCopy = `Actúa como mi científico deportivo y entrenador en Cortex Run v2.5. Responde analíticamente a mi pregunta: "${canvas?.query || queryInput || '¿Cómo han mejorado mis ritmos de umbral en los últimos 3 meses?'}" utilizando los datos de mi base de datos local (telemetría 1 Hz, data/activities, data/daily).`;
    navigator.clipboard.writeText(textToCopy);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2400);
  };

  const colorStyles: Record<string, { bg: string; text: string; border: string }> = {
    sky: { bg: "bg-sky-500/10", text: "text-sky-300", border: "border-sky-500/30" },
    emerald: { bg: "bg-emerald-500/10", text: "text-emerald-300", border: "border-emerald-500/30" },
    violet: { bg: "bg-violet-500/10", text: "text-violet-300", border: "border-violet-500/30" },
    amber: { bg: "bg-amber-500/10", text: "text-amber-300", border: "border-amber-500/30" },
    rose: { bg: "bg-rose-500/10", text: "text-rose-300", border: "border-rose-500/30" },
    slate: { bg: "bg-white/[0.04]", text: "text-slate-300", border: "border-white/10" }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Control Bar */}
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.04] via-black/40 to-sky-950/20 p-5 sm:p-6 backdrop-blur-2xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-500 text-white shadow-lg shadow-sky-500/25">
              <Brain className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                  Visualizador IA Local
                </h2>
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-sky-300 uppercase border border-sky-400/30">
                  Pizarra Dinámica · BETA
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Página en blanco interactiva para renderizar respuestas analíticas, gráficos ECharts in-situ y correlaciones multicanal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyPrompt}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white cursor-pointer"
              title="Copiar prompt para profundizar con el asistente de IA en el chat"
            >
              {copiedPrompt ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-sky-400" />}
              <span>{copiedPrompt ? "Prompt Copiado" : "Copiar Prompt IA"}</span>
            </button>
            <button
              onClick={() => handleQuery("¿Cómo han mejorado mis ritmos de umbral en los últimos 3 meses?")}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/[0.08] hover:text-white cursor-pointer"
              title="Restaurar informe de evolución de umbral"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
              <span>Recargar Consulta</span>
            </button>
          </div>
        </div>

        {/* Live Whiteboard Query Input Bar */}
        <div className="mt-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleQuery();
            }}
            className="flex flex-col gap-2 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Escribe una pregunta para la IA (ej. ¿Cómo han mejorado mis ritmos de umbral en los últimos 3 meses?)..."
                className="w-full rounded-2xl border border-white/15 bg-black/60 pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400 transition"
              />
            </div>
            <button
              type="submit"
              disabled={isQuerying}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-60 cursor-pointer shadow-sm shrink-0"
            >
              <Sparkles className={`h-3.5 w-3.5 text-sky-600 ${isQuerying ? "animate-spin" : ""}`} />
              <span>{isQuerying ? "Generando..." : "Visualizar In Situ"}</span>
            </button>
          </form>

          {/* Quick Preset Exploration Chips */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span className="font-medium text-slate-500 mr-1 flex items-center gap-1">
              <HelpCircle className="h-3 w-3" /> Preguntas Sugeridas:
            </span>
            {(canvas?.suggested_questions || [
              "¿Cómo han mejorado mis ritmos de umbral en los últimos 3 meses?",
              "¿Cómo afecta mi deuda de sueño a la VFC nocturna y al pulso de reposo?"
            ]).map((q, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setQueryInput(q);
                  handleQuery(q);
                }}
                className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-slate-300 transition hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Visualizer Content Canvas */}
      {canvas ? (
        <div className="space-y-6">
          {/* Active Query Hero Card */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 sm:p-6 backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Sparkles className="h-4 w-4" />
                <span>Consulta de la Pizarra Activa:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300 border border-emerald-500/30">
                  {canvas.status_badge}
                </span>
                <span className="text-slate-500">· {canvas.timeframe}</span>
              </div>
            </div>

            <h3 className="mt-4 font-display text-lg font-bold tracking-tight text-white sm:text-2xl">
              "{canvas.query}"
            </h3>

            <div
              className="mt-3 text-xs leading-relaxed text-slate-300 max-w-4xl prose-invert"
              dangerouslySetInnerHTML={{
                __html: marked.parse(canvas.executive_summary, { async: false }) as string
              }}
            />

            <div className="mt-4 flex items-center gap-2 text-[10px] text-slate-500 font-mono-num">
              <Clock className="h-3 w-3" />
              <span>Fuente: {canvas.source} · Sincronizado: {new Date(canvas.last_updated).toLocaleString("es-ES")}</span>
            </div>
          </div>

          {/* Key Metric Highlight Cards (KPIs) */}
          {canvas.kpis && canvas.kpis.length > 0 && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {canvas.kpis.map((kpi, idx) => {
                const style = colorStyles[kpi.color || "slate"] || colorStyles.slate;
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl border ${style.border} ${style.bg} p-4 backdrop-blur-xl transition hover:border-white/20`}
                  >
                    <div className="text-[11px] font-medium text-slate-400">{kpi.label}</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <div className="font-display text-xl font-bold tracking-tight text-white sm:text-2xl">
                        {kpi.value}
                      </div>
                      {kpi.change && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            kpi.change_type === "positive"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : kpi.change_type === "negative"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-white/10 text-slate-300"
                          }`}
                        >
                          {kpi.change}
                        </span>
                      )}
                    </div>
                    {kpi.subtext && <div className="mt-1 text-[11px] text-slate-500">{kpi.subtext}</div>}
                  </div>
                );
              })}
            </div>
          )}

          {/* Render All Charts In-Situ */}
          {canvas.charts && canvas.charts.map((ch) => (
            <div key={ch.id} className="rounded-3xl border border-white/10 bg-white/[0.025] p-5 sm:p-6 backdrop-blur-xl">
              <EChartBox
                option={ch.option}
                height={ch.height || 380}
                title={ch.title}
                subtitle={ch.subtitle}
                actionableTip={ch.tip}
                expandable={true}
              />
            </div>
          ))}

          {/* Deep Scientific Narrative & Findings Sections */}
          {canvas.sections && canvas.sections.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {canvas.sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 backdrop-blur-xl flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                      <h4 className="text-xs font-bold text-white tracking-tight flex items-center gap-2">
                        {sec.icon === "Footprints" ? (
                          <Footprints className="h-4 w-4 text-emerald-400" />
                        ) : sec.icon === "Sparkles" ? (
                          <Sparkles className="h-4 w-4 text-sky-400" />
                        ) : (
                          <Activity className="h-4 w-4 text-violet-400" />
                        )}
                        <span>{sec.title}</span>
                      </h4>
                      {sec.badge && (
                        <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[9px] font-semibold text-slate-400 border border-white/10">
                          {sec.badge}
                        </span>
                      )}
                    </div>
                    <div
                      className="mt-3.5 text-xs leading-relaxed text-slate-300 prose-invert"
                      dangerouslySetInnerHTML={{
                        __html: marked.parse(sec.content, { async: false }) as string
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-white/[0.02] p-12 text-center">
          <Layers className="h-10 w-10 text-slate-500 mb-3" />
          <h3 className="text-base font-bold text-white">Pizarra IA Preparada</h3>
          <p className="mt-1 text-xs text-slate-400 max-w-md">
            Haz una pregunta en la barra superior o en el chat con tu asistente para generar una visualización interactiva in-situ.
          </p>
          <button
            onClick={() => handleQuery("¿Cómo han mejorado mis ritmos de umbral en los últimos 3 meses?")}
            className="mt-4 rounded-xl bg-sky-500/20 px-4 py-2 text-xs font-semibold text-sky-300 border border-sky-400/30 hover:bg-sky-500/30 transition cursor-pointer"
          >
            Cargar Consulta de Umbral
          </button>
        </div>
      )}
    </div>
  );
};

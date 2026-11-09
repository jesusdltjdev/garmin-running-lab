import React, { useMemo, useState } from "react";
import { marked } from "marked";
import { BookOpen, FileDown, FileText, FlaskConical, GitCommitHorizontal, Maximize2 } from "lucide-react";
import { BootstrapPayload } from "../types/telemetry";
import { formatDateEs } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";

interface ReportsScienceViewProps {
  data: BootstrapPayload;
}

const CORR_AXES: Array<{ key: string; label: string }> = [
  { key: "sleep_hours", label: "Horas de Sueño Total" },
  { key: "deep_sleep_min", label: "Sueño Profundo SWS (min)" },
  { key: "rem_sleep_min", label: "Sueño REM (min)" },
  { key: "sleep_debt_14d_h", label: "Deuda de Sueño 14d (h)" },
  { key: "sri_score", label: "Índice Regularidad Circadiana (SRI)" },
  { key: "stress_avg", label: "Estrés Diario Medio (0-100)" },
  { key: "steps", label: "Pasos Diarios (NEAT)" },
  { key: "hrv_avg_ms", label: "VFC Nocturna Media (ms)" },
  { key: "ln_rmssd", label: "lnRMSSD Vagal" },
  { key: "overnight_hrv_slope", label: "Pendiente VFC Intra-Noche (ms/h)" },
  { key: "rhr_bpm", label: "FC en Reposo (bpm)" },
  { key: "body_battery", label: "Body Battery Matutina" },
  { key: "readiness_score", label: "Training Readiness Garmin" },
  { key: "tsb", label: "Frescura Banister (TSB)" },
  { key: "atl", label: "Fatiga Aguda (ATL)" },
  { key: "run_ef_gap", label: "Factor Eficiencia Carrera GAP" },
  { key: "run_k_leg", label: "Rigidez Reactiva Pierna k_leg (kN/m)" }
];

export const ReportsScienceView: React.FC<ReportsScienceViewProps> = ({ data }) => {
  const [xKey, setXKey] = useState("stress_avg");
  const [yKey, setYKey] = useState("hrv_avg_ms");
  const [selectedReportId, setSelectedReportId] = useState<string>(data.reports[0]?.id || "");
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const activeReport = data.reports.find((r) => r.id === selectedReportId) || data.reports[0] || null;

  const renderedReportHtml = useMemo(() => {
    if (!activeReport) return "";
    return marked.parse(activeReport.content, { async: false }) as string;
  }, [activeReport]);

  const handlePrintPdfReport = () => {
    if (!activeReport) return;
    const printWin = window.open("", "_blank", "width=920,height=840");
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${activeReport.title} — Cortex Run</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.6;
      font-size: 13px;
      margin: 0;
      padding: 0;
    }
    .header {
      border-bottom: 2px solid #0284c7;
      padding-bottom: 10px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .brand { font-weight: 800; font-size: 15px; color: #0284c7; letter-spacing: -0.02em; }
    .meta { font-size: 11px; color: #64748b; }
    h1 { font-size: 20px; color: #0f172a; margin: 0 0 12px 0; }
    h2 { font-size: 15px; color: #0369a1; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-top: 20px; }
    h3 { font-size: 13.5px; color: #1e293b; margin-top: 14px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    blockquote { border-left: 3px solid #0284c7; margin: 12px 0; padding: 6px 12px; background: #f8fafc; color: #334155; }
    code { font-family: Consolas, monospace; background: #f1f5f9; padding: 1px 4px; border-radius: 4px; font-size: 11.5px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">CORTEX RUN · GARMIN RUNNING LAB v2.5</div>
    <div class="meta">Informe Clínico & Fisiológico · ${activeReport.date}</div>
  </div>
  ${renderedReportHtml}
  <script>
    window.onload = function() { setTimeout(function() { window.print(); }, 200); };
  </script>
</body>
</html>`);
    printWin.document.close();
  };

  // Compute Pearson r & OLS regression line on selected X and Y
  const corrAnalysis = useMemo(() => {
    const pairs: Array<{ x: number; y: number; date: string }> = [];
    for (const row of data.correlations_dataset) {
      const xv = row[xKey];
      const yv = row[yKey];
      if (typeof xv === "number" && Number.isFinite(xv) && typeof yv === "number" && Number.isFinite(yv)) {
        pairs.push({ x: xv, y: yv, date: String(row.date || "") });
      }
    }

    const n = pairs.length;
    if (n < 3) {
      return { pairs, slope: 0, intercept: 0, r: 0, r2: 0, n, minX: 0, maxX: 1 };
    }

    let sx = 0, sy = 0, sxy = 0, sxx = 0, syy = 0;
    let minX = Infinity, maxX = -Infinity;
    for (const p of pairs) {
      sx += p.x;
      sy += p.y;
      sxy += p.x * p.y;
      sxx += p.x * p.x;
      syy += p.y * p.y;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }

    const denX = n * sxx - sx * sx;
    const denY = n * syy - sy * sy;
    const slope = Math.abs(denX) > 1e-9 ? (n * sxy - sx * sy) / denX : 0;
    const intercept = (sy - slope * sx) / n;
    const r = denX * denY > 1e-9 ? (n * sxy - sx * sy) / Math.sqrt(denX * denY) : 0;

    return {
      pairs,
      slope,
      intercept,
      r: Number(r.toFixed(3)),
      r2: Number((r * r).toFixed(3)),
      n,
      minX,
      maxX
    };
  }, [data.correlations_dataset, xKey, yKey]);

  const xLabel = CORR_AXES.find((a) => a.key === xKey)?.label || xKey;
  const yLabel = CORR_AXES.find((a) => a.key === yKey)?.label || yKey;

  const scatterOption = useMemo(() => {
    const linePts =
      corrAnalysis.n >= 3
        ? [
            [corrAnalysis.minX, Number((corrAnalysis.slope * corrAnalysis.minX + corrAnalysis.intercept).toFixed(2))],
            [corrAnalysis.maxX, Number((corrAnalysis.slope * corrAnalysis.maxX + corrAnalysis.intercept).toFixed(2))]
          ]
        : [];

    return {
      tooltip: {
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 },
        formatter: (p: { data: { value?: [number, number]; date?: string } }) => {
          if (!p.data?.date) return "";
          return `<strong>${formatDateEs(p.data.date, true)}</strong><br/>${xLabel}: <b>${p.data.value?.[0]}</b><br/>${yLabel}: <b>${p.data.value?.[1]}</b>`;
        }
      },
      grid: { top: 26, right: 24, bottom: 42, left: 52 },
      xAxis: {
        type: "value",
        name: xLabel,
        nameLocation: "middle",
        nameGap: 26,
        nameTextStyle: { color: C.fgMuted, fontSize: 11 },
        scale: true,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: {
        type: "value",
        name: yLabel,
        scale: true,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      series: [
        {
          name: "Observaciones Diarias",
          type: "scatter",
          symbolSize: 10,
          data: corrAnalysis.pairs.map((p) => ({ value: [p.x, p.y], date: p.date })),
          itemStyle: { color: C.accent, borderColor: C.ink, borderWidth: 1 }
        },
        ...(linePts.length
          ? [
              {
                name: "Tendencia OLS",
                type: "line",
                symbol: "none",
                data: linePts,
                lineStyle: { color: C.recovery, width: 2.2, type: "dashed" }
              }
            ]
          : [])
      ]
    };
  }, [corrAnalysis, xLabel, yLabel]);

  return (
    <div className="space-y-8">
      {/* Row 1: Interactive X-vs-Y Physiological Correlation Matrix */}
      <div className="obs-card p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <FlaskConical className="h-3.5 w-3.5" />
              Inferencia Personal N=1 · Correlación Fisiológica
            </div>
            <h2 className="mt-1 text-lg font-bold text-white">
              Descubre qué hábitos predicen mejor tu recuperación y eficiencia reales
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Eje X:</span>
              <select
                value={xKey}
                onChange={(e) => setXKey(e.target.value)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-white"
              >
                {CORR_AXES.map((a) => (
                  <option key={a.key} value={a.key} className="bg-surface-1">
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
            <GitCommitHorizontal className="h-4 w-4 text-slate-500" />
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Eje Y:</span>
              <select
                value={yKey}
                onChange={(e) => setYKey(e.target.value)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-white"
              >
                {CORR_AXES.map((a) => (
                  <option key={a.key} value={a.key} className="bg-surface-1">
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-7 lg:grid-cols-12 items-center">
          <div className="lg:col-span-8">
            <EChartBox
              option={scatterOption}
              height={300}
              title={`${xLabel} vs ${yLabel}`}
              subtitle={`Regresión lineal OLS sobre ${corrAnalysis.n} jornadas reales (r = ${corrAnalysis.r})`}
              actionableTip="Cruza Estrés Diario Medio vs VFC Nocturna o Deuda de Sueño vs Readiness para cuantificar cuánto te penaliza el estrés laboral fuera del entrenamiento."
            />
          </div>

          <div className="lg:col-span-4 space-y-3.5 rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Estadísticos de Regresión
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Pearson (r)</div>
                <div className="mt-0.5 font-mono-num text-2xl font-extrabold text-sky-300">{corrAnalysis.r}</div>
              </div>
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3.5">
                <div className="text-xs text-slate-400">Varianza (R²)</div>
                <div className="mt-0.5 font-mono-num text-2xl font-extrabold text-emerald-300">
                  {Math.round(corrAnalysis.r2 * 100)}%
                </div>
              </div>
            </div>
            <div className="text-xs text-slate-300 leading-relaxed pt-1">
              Muestra analizada: <strong className="font-mono-num text-white">{corrAnalysis.n}</strong> jornadas.{" "}
              {Math.abs(corrAnalysis.r) >= 0.45
                ? "Se observa una asociación lineal moderada-fuerte en tu fisiología individual."
                : Math.abs(corrAnalysis.r) >= 0.25
                ? "Existe una tendencia apreciable, modulada por variables secundarias de carga."
                : "Relación débil o no lineal en la ventana actual; prueba cruzar Estrés vs VFC o Sueño vs Readiness."}
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Editorial Markdown Reports + Literature Reference */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 sm:p-7 lg:col-span-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-sky-400" />
              <h3 className="text-base font-bold text-white">Informes Fisiológicos Matutinos</h3>
            </div>
            <div className="flex items-center gap-2">
              {data.reports.length > 0 && (
                <select
                  value={activeReport?.id || ""}
                  onChange={(e) => setSelectedReportId(e.target.value)}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 font-mono-num text-xs text-white"
                >
                  {data.reports.map((r) => (
                    <option key={r.id} value={r.id} className="bg-surface-1">
                      {r.date} — {r.title.slice(0, 38)}
                    </option>
                  ))}
                </select>
              )}
              {activeReport && (
                <>
                  <button
                    onClick={handlePrintPdfReport}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-400/20 hover:text-white cursor-pointer"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Exportar PDF
                  </button>
                  <button
                    onClick={() => setReportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09] hover:text-white cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3 text-sky-400" />
                    Modo lectura
                  </button>
                </>
              )}
            </div>
          </div>

          {activeReport ? (
            <div
              className="markdown-body max-h-[560px] overflow-y-auto pr-2"
              dangerouslySetInnerHTML={{ __html: renderedReportHtml }}
            />
          ) : (
            <p className="text-xs text-slate-400">
              No hay informes en `reports/*.md` todavía. Pide al asistente ejecutar el análisis matutino para generar nuevos reportes clínicos.
            </p>
          )}
        </div>

        {/* Peer-Reviewed Science Stack */}
        <div className="obs-card p-6 sm:p-7 lg:col-span-4 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
            <BookOpen className="h-3.5 w-3.5" />
            Fundamento Científico v2.5
          </div>
          <h3 className="text-base font-bold text-white">Motores Matemáticos Activos</h3>

          <div className="space-y-2.5 text-xs">
            {[
              {
                title: "Moore (2016) & Morin (2005) Biomechanics",
                desc: "Estratificación de GCT, cadencia, ratio vertical y rigidez de pierna (k_leg) normalizada por velocidad en llano, pendiente y fatiga Q1→Q4."
              },
              {
                title: "Plews (2013) & Nuuttila (2022) Autonomic",
                desc: "lnRMSSD 7d, coeficiente de variación CV%, corredor individual SWC (±0.5 SD) y plano de fase SNA de 4 cuadrantes."
              },
              {
                title: "Minetti (2002) & Maunder/Zanini (2021–2025)",
                desc: "Coste energético polinómico en pendiente (GAP), ritmo Iso-FC a 150 bpm y durabilidad por cuartiles de trabajo mecánico (kJ)."
              },
              {
                title: "Smyth & Muniz-Pumares (2020–2025) + Skiba",
                desc: "Velocidad Crítica hiperbólica (CS y D'), vaciado/reconstitución 1Hz de D'bal y predicción de carrera en 4 modelos."
              },
              {
                title: "Banister (1975), Impellizzeri (2020) & Gabbett",
                desc: "Impulso-respuesta continuo, ACWR desacoplado, presupuesto semanal seguro de km y tope de tirada larga."
              }
            ].map((item) => (
              <div key={item.title} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                <div className="font-bold text-sky-300">{item.title}</div>
                <div className="mt-1 text-xs leading-relaxed text-slate-400">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {activeReport && (
        <FullscreenModal
          open={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          title={activeReport.title}
          subtitle={`Informe Clínico Matutino · ${activeReport.date}`}
        >
          <div className="mx-auto max-w-4xl py-2">
            <div className="markdown-body" dangerouslySetInnerHTML={{ __html: renderedReportHtml }} />
          </div>
        </FullscreenModal>
      )}
    </div>
  );
};

import React, { useMemo, useState } from "react";
import { Compass, ShieldCheck, Sliders, TrendingUp } from "lucide-react";
import { BootstrapPayload } from "../types/telemetry";
import { formatDateEs } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { C } from "../design/tokens";

interface LoadPmcViewProps {
  data: BootstrapPayload;
}

export const LoadPmcView: React.FC<LoadPmcViewProps> = ({ data }) => {
  const [simMode, setSimMode] = useState<"none" | "taper" | "maintain" | "build">("taper");
  const [tidWin, setTidWin] = useState<"d7" | "d28" | "d90" | "all">("d28");
  const [secondaryTab, setSecondaryTab] = useState<"acwr" | "efficiency">("acwr");

  const pmcSeries = data.pmc.series;
  const latestPmc = pmcSeries[pmcSeries.length - 1];
  const activeTid = data.pmc.tid_windows[tidWin];
  const env = data.actionable_insights?.weekly_envelope;
  const pacing = data.actionable_insights?.pacing_discipline;

  // 1. True Banister PMC + 14-Day Projection Simulator
  const pmcChartOption = useMemo(() => {
    const hist = pmcSeries.slice(-60);
    const proj = simMode !== "none" && data.pmc.projections ? data.pmc.projections[simMode] : [];

    const allDates = [
      ...hist.map((d) => formatDateEs(d.date)),
      ...proj.map((p) => `${formatDateEs(p.date)} *`)
    ];

    const ctlHist = hist.map((d) => d.ctl);
    const atlHist = hist.map((d) => d.atl);
    const tsbHist = hist.map((d) => d.tsb);
    const tssBars = [
      ...hist.map((d) => ({ value: d.daily_tss, itemStyle: { color: "rgba(148,163,184,0.22)" } })),
      ...proj.map((p) => ({ value: p.projected_tss, itemStyle: { color: "rgba(56,189,248,0.18)" } }))
    ];

    const ctlFull = [...ctlHist, ...proj.map((p) => p.ctl)];
    const atlFull = [...atlHist, ...proj.map((p) => p.atl)];
    const tsbFull = [...tsbHist, ...proj.map((p) => p.tsb)];

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
      grid: { top: 36, right: 44, bottom: 28, left: 44 },
      xAxis: {
        type: "category",
        data: allDates,
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: [
        {
          type: "value",
          name: "CTL / ATL / TSS",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.fgMuted, fontSize: 10 }
        },
        {
          type: "value",
          name: "TSB (Frescura)",
          splitLine: { show: false },
          axisLabel: { color: C.recovery, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Impulso Diario (TSS)",
          type: "bar",
          barWidth: "48%",
          data: tssBars
        },
        {
          name: "● Fitness Crónico CTL (42d)",
          type: "line",
          smooth: true,
          symbol: "circle",
          showSymbol: false,
          data: ctlFull,
          lineStyle: { color: C.accent, width: 2.8, type: "solid" },
          areaStyle: { color: "rgba(56,189,248,0.10)" },
          itemStyle: { color: C.accent },
          markLine:
            proj.length > 0
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: C.threshold, type: "dashed" },
                  data: [{ xAxis: hist.length - 1, label: { formatter: "HOY → Simulación", color: C.threshold, fontSize: 10 } }]
                }
              : undefined
        },
        {
          name: "◆ Fatiga Aguda ATL (7d)",
          type: "line",
          smooth: true,
          symbol: "diamond",
          showSymbol: false,
          data: atlFull,
          lineStyle: { color: C.strain, width: 2.2, type: "dashed" },
          itemStyle: { color: C.strain }
        },
        {
          name: "▲ Equilibrio Forma TSB",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbol: "triangle",
          showSymbol: false,
          data: tsbFull,
          lineStyle: { color: C.recovery, width: 2.2, type: "dotted" },
          itemStyle: { color: C.recovery }
        }
      ]
    };
  }, [pmcSeries, simMode, data.pmc.projections]);

  // 2. Uncoupled ACWR + Foster Strain
  const acwrOption = useMemo(() => {
    const hist = pmcSeries.slice(-45);
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
      grid: { top: 34, right: 44, bottom: 26, left: 42 },
      xAxis: {
        type: "category",
        data: hist.map((d) => formatDateEs(d.date)),
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: [
        {
          type: "value",
          name: "ACWR",
          min: 0,
          max: 2.0,
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.recovery, fontSize: 10 }
        },
        {
          type: "value",
          name: "Foster Strain",
          splitLine: { show: false },
          axisLabel: { color: C.neuro, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "ACWR Desacoplado (Impellizzeri)",
          type: "line",
          smooth: true,
          showSymbol: false,
          data: hist.map((d) => d.acwr_uncoupled),
          lineStyle: { color: C.recovery, width: 2.4 },
          itemStyle: { color: C.recovery },
          markArea: {
            silent: true,
            itemStyle: { color: "rgba(52,211,153,0.09)" },
            data: [[{ yAxis: 0.8 }, { yAxis: 1.3 }]]
          }
        },
        {
          name: "Foster Strain (7d)",
          type: "bar",
          yAxisIndex: 1,
          barWidth: "36%",
          data: hist.map((d) => d.foster_strain),
          itemStyle: { color: "rgba(192,132,252,0.4)", borderRadius: [5, 5, 0, 0] }
        }
      ]
    };
  }, [pmcSeries]);

  // 3. Longitudinal Efficiency & Stiffness Trend
  const efficiencyOption = useMemo(() => {
    const runs = data.pmc.longitudinal_efficiency;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
      grid: { top: 34, right: 44, bottom: 26, left: 42 },
      xAxis: {
        type: "category",
        data: runs.map((r) => formatDateEs(r.date)),
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: [
        {
          type: "value",
          name: "EF GAP (m/lat)",
          min: (v: { min: number }) => Math.max(0.7, Number((v.min * 0.92).toFixed(2))),
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.accent, fontSize: 10 }
        },
        {
          type: "value",
          name: "k_leg (kN/m)",
          min: (v: { min: number }) => Math.max(5, Number((v.min * 0.9).toFixed(1))),
          splitLine: { show: false },
          axisLabel: { color: C.threshold, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Factor Eficiencia GAP",
          type: "line",
          smooth: 0.25,
          symbolSize: 6,
          data: runs.map((r) => r.ef_gap),
          lineStyle: { color: C.accent, width: 2.3 },
          itemStyle: { color: C.accent }
        },
        {
          name: "Rigidez Pierna k_leg (kN/m)",
          type: "line",
          yAxisIndex: 1,
          smooth: 0.25,
          symbolSize: 5,
          data: runs.map((r) => r.k_leg_kn_m),
          lineStyle: { color: C.threshold, width: 2 },
          itemStyle: { color: C.threshold }
        }
      ]
    };
  }, [data.pmc.longitudinal_efficiency]);

  const pctEnvelope = env ? Math.min(100, Math.round((env.current_7d_km / Math.max(1, env.max_safe_km)) * 100)) : 0;
  const remainingSweetKm = env ? Math.max(0, Number((env.optimal_target_km - env.current_7d_km).toFixed(1))) : 0;

  return (
    <div className="space-y-8">
      {/* Row 1: Actionable Weekly Volume Budget & Pacing Discipline */}
      {env && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="obs-card-hero p-7 lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  Presupuesto Semanal Antilesión (ACWR Seguro)
                </div>
                <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-0.5 text-xs font-semibold text-emerald-300">
                  {env.status}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline gap-3">
                <div className="font-mono-num text-4xl font-extrabold tracking-tight text-white">
                  {env.current_7d_km} km
                </div>
                <div className="text-sm text-slate-400">
                  en los últimos 7 días · Zona verde:{" "}
                  <span className="font-mono-num font-semibold text-emerald-300">
                    {env.min_safe_km}–{env.max_safe_km} km
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs text-slate-400 font-mono-num">
                  <span>0 km</span>
                  <span className="text-emerald-300">Óptimo: {env.optimal_target_km} km</span>
                  <span>Tope seguro: {env.max_safe_km} km</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
                    style={{ width: `${pctEnvelope}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/[0.07] pt-4 text-xs">
              <div>
                <div className="text-xs text-slate-400">Base Crónica 4 sem</div>
                <div className="mt-0.5 font-mono-num font-bold text-white">{env.chronic_weekly_km} km/sem</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Tirada Larga Segura</div>
                <div className="mt-0.5 font-mono-num font-bold text-sky-300">≤ {env.safe_long_run_km} km</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Margen Restante</div>
                <div className="mt-0.5 font-mono-num font-bold text-emerald-300">+{remainingSweetKm} km</div>
              </div>
            </div>
          </div>

          {pacing && (
            <div className="obs-card p-7 lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
                  <Compass className="h-4 w-4" />
                  Disciplina de Ritmo (1ª vs 2ª Mitad)
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-white">
                  {pacing.avg_second_half_slowdown_sec_km <= 5 ? "Control de Ritmo Sólido" : "Oportunidad en Salida"}
                </h3>
                <div className="mt-3 flex items-baseline gap-3">
                  <div className="shrink-0 whitespace-nowrap font-mono-num text-3xl font-extrabold text-sky-300">
                    {pacing.avg_second_half_slowdown_sec_km > 0
                      ? `+${pacing.avg_second_half_slowdown_sec_km}`
                      : pacing.avg_second_half_slowdown_sec_km}{" "}
                    s/km
                  </div>
                  <span className="text-xs text-slate-400">
                    cambio medio en 2ª mitad ({pacing.even_or_negative_split_pct}% negative/even split)
                  </span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-300">{pacing.verdict}</p>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-white/[0.07] pt-4 text-center font-mono-num text-xs">
                <div className="rounded-xl bg-white/[0.03] p-2.5">
                  <div className="text-xs text-slate-500">Fitness CTL</div>
                  <div className="font-bold text-sky-300">{latestPmc?.ctl ?? "—"}</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] p-2.5">
                  <div className="text-xs text-slate-500">Fatiga ATL</div>
                  <div className="font-bold text-rose-300">{latestPmc?.atl ?? "—"}</div>
                </div>
                <div className="rounded-xl bg-white/[0.03] p-2.5">
                  <div className="text-xs text-slate-500">Frescura TSB</div>
                  <div className="font-bold text-emerald-300">
                    {(latestPmc?.tsb || 0) > 0 ? `+${latestPmc?.tsb}` : latestPmc?.tsb}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Row 2: True Banister PMC + 14d Simulator */}
      <div className="obs-card p-6 sm:p-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <TrendingUp className="h-3.5 w-3.5" />
              Modelo Impulso-Respuesta de Banister
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-white">
              Curva PMC Continua + Simulador Predictivo a 14 Días
            </h2>
          </div>

          <div className="apple-segmented">
            <Sliders className="ml-2 mr-1 h-3.5 w-3.5 self-center text-sky-400" />
            {(
              [
                ["taper", "Taper Competición"],
                ["maintain", "Mantener"],
                ["build", "Bloque +Carga"],
                ["none", "Histórico"]
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setSimMode(k)}
                className={`apple-segmented-btn ${simMode === k ? "apple-segmented-btn-active" : ""}`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <EChartBox
          option={pmcChartOption}
          height={330}
          title="Evolución de Forma (CTL), Fatiga (ATL) y Frescura (TSB)"
          subtitle="Proyección interactiva a 14 días según escenario de carga elegido"
          actionableTip="Para llegar en pico de forma a un 5K o 10K, busca un TSB entre +6 y +16 mediante 8-10 días de Taper reduciendo volumen un 35% sin perder toques de ritmo."
        />
      </div>

      {/* Row 3: Polarization Index TID + Segmented Secondary Analytics (Progressive Disclosure) */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                Polarización de Intensidades (Treff PI)
              </div>
              <div className="apple-segmented">
                {(
                  [
                    ["d7", "7d"],
                    ["d28", "28d"],
                    ["d90", "90d"],
                    ["all", "Total"]
                  ] as const
                ).map(([w, lbl]) => (
                  <button
                    key={w}
                    onClick={() => setTidWin(w)}
                    className={`apple-segmented-btn !px-2.5 !py-1 !text-xs ${
                      tidWin === w ? "apple-segmented-btn-active" : ""
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <h3 className="mt-2 text-lg font-bold text-white">{activeTid.tid_classification}</h3>
            <p className="text-xs text-slate-400">
              PI = <span className="font-mono-num font-bold text-emerald-300">{activeTid.polarization_index}</span>{" "}
              (Óptimo &gt; 2.00) · {activeTid.sessions_count} carreras · {activeTid.total_hours} h
            </p>
          </div>

          <div className="my-5 space-y-3.5">
            {[
              { lbl: "Baja Intensidad (<LT1 · Z1+Z2)", pct: activeTid.pctLow, target: "~80%", color: "bg-emerald-400" },
              { lbl: "Zona Gris / Tempo (Z3)", pct: activeTid.pctMid, target: "<10%", color: "bg-amber-400" },
              { lbl: "Alta Calidad (≥LT2 · Z4+Z5)", pct: activeTid.pctHigh, target: "~15-20%", color: "bg-rose-500" }
            ].map((z) => (
              <div key={z.lbl}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">{z.lbl}</span>
                  <span className="font-mono-num font-bold text-white">
                    {z.pct}% <span className="text-xs font-normal text-slate-500">(Meta {z.target})</span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div className={`h-full rounded-full ${z.color}`} style={{ width: `${z.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-1.5 pt-3 border-t border-white/[0.07] text-center font-mono-num text-xs">
            {activeTid.five_zones_pct.map((p, idx) => (
              <div key={idx} className="rounded-xl bg-white/[0.03] py-1.5 border border-white/[0.06]">
                <div className="text-xs text-slate-500">Z{idx + 1}</div>
                <div className="font-bold text-slate-200">{p}%</div>
              </div>
            ))}
          </div>
        </div>

        <div className="obs-card p-6 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Control de Riesgo & Eficiencia Longitudinal
            </span>
            <div className="apple-segmented">
              <button
                onClick={() => setSecondaryTab("acwr")}
                className={`apple-segmented-btn !px-3 !py-1 ${
                  secondaryTab === "acwr" ? "apple-segmented-btn-active" : ""
                }`}
              >
                ACWR & Strain
              </button>
              <button
                onClick={() => setSecondaryTab("efficiency")}
                className={`apple-segmented-btn !px-3 !py-1 ${
                  secondaryTab === "efficiency" ? "apple-segmented-btn-active" : ""
                }`}
              >
                Eficiencia EF_GAP
              </button>
            </div>
          </div>

          {secondaryTab === "acwr" ? (
            <EChartBox
              option={acwrOption}
              height={275}
              title="Ratio Carga Aguda:Crónica Desacoplado (ACWR) & Strain"
              subtitle={`ACWR actual: ${latestPmc?.acwr_uncoupled ?? "—"} · Monotonía Foster: ${latestPmc?.foster_monotony ?? "—"}`}
              actionableTip="Mantener el ACWR dentro de la franja esmeralda (0.80–1.30) minimiza picos abruptos de estrés tendinoso."
            />
          ) : (
            <EChartBox
              option={efficiencyOption}
              height={275}
              title="Evolución de Eficiencia Aeróbica (EF_GAP) y Rigidez k_leg"
              subtitle="Metros avanzados por cada latido cardíaco a igualdad de pendiente"
              actionableTip="Cuando la línea azul (EF_GAP) sube a lo largo de las semanas, corres más rápido con el mismo coste cardiovascular."
            />
          )}
        </div>
      </div>
    </div>
  );
};

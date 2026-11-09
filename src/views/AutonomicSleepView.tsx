import React, { useEffect, useMemo, useState } from "react";
import { Activity, Brain, Calendar, HeartPulse, Moon, ShieldAlert, Sparkles } from "lucide-react";
import { BootstrapPayload, DailyFullDetail } from "../types/telemetry";
import { formatDateEs } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { C } from "../design/tokens";

interface AutonomicSleepViewProps {
  data: BootstrapPayload;
}

export const AutonomicSleepView: React.FC<AutonomicSleepViewProps> = ({ data }) => {
  const series = data.autonomic_series;
  const latest = series[series.length - 1] || null;
  const [selectedNight, setSelectedNight] = useState<string>(latest?.date || "");
  const [nightDetail, setNightDetail] = useState<DailyFullDetail | null>(null);

  useEffect(() => {
    if (!selectedNight) return;
    let cancelled = false;
    fetch(`/api/v2/daily/${selectedNight}`)
      .then((r) => r.json())
      .then((doc) => {
        if (!cancelled) setNightDetail(doc);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedNight]);

  // 1. Plews HRV + Dynamic SWC Corridor + CV%
  const hrvSwcOption = useMemo(() => {
    const dates = series.map((r) => formatDateEs(r.date));
    const swcBandBase = series.map((r) => r.swc_low_ms);
    const swcBandSpan = series.map((r) => Number((r.swc_high_ms - r.swc_low_ms).toFixed(1)));

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: {
        top: 0,
        textStyle: { color: C.fgMuted, fontSize: 11 }
      },
      grid: { top: 36, right: 46, bottom: 28, left: 44 },
      xAxis: {
        type: "category",
        data: dates,
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: [
        {
          type: "value",
          name: "VFC (ms)",
          min: (v: { min: number }) => Math.max(40, Math.floor(v.min - 10)),
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.recovery, fontSize: 10 }
        },
        {
          type: "value",
          name: "CV 7d (%)",
          min: 0,
          max: 8,
          splitLine: { show: false },
          axisLabel: { color: C.threshold, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "SWC Base",
          type: "line",
          stack: "swc",
          symbol: "none",
          lineStyle: { opacity: 0 },
          tooltip: { show: false },
          data: swcBandBase
        },
        {
          name: "Corredor Óptimo SWC (±0.5 SD)",
          type: "line",
          stack: "swc",
          symbol: "none",
          lineStyle: { opacity: 0 },
          areaStyle: { color: "rgba(52,211,153,0.14)" },
          tooltip: { show: false },
          data: swcBandSpan
        },
        {
          name: "VFC Nocturna (ms)",
          type: "bar",
          barWidth: "42%",
          data: series.map((r) => ({
            value: r.hrv_avg_ms,
            itemStyle: {
              borderRadius: [5, 5, 0, 0],
              color:
                r.hrv_avg_ms !== null && r.hrv_avg_ms < r.swc_low_ms
                  ? C.strain
                  : r.hrv_avg_ms !== null && r.hrv_avg_ms > r.swc_high_ms
                  ? C.accent
                  : "rgba(52,211,153,0.7)"
            }
          }))
        },
        {
          name: "Media Geométrica 7d (exp lnRMSSD)",
          type: "line",
          smooth: true,
          symbolSize: 5,
          data: series.map((r) => r.hrv_7d_mean_ms),
          lineStyle: { color: C.accent, width: 2.5 },
          itemStyle: { color: C.accent }
        },
        {
          name: "CV lnRMSSD 7d (%)",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbol: "none",
          data: series.map((r) => r.ln_rmssd_cv_7d_pct),
          lineStyle: { color: C.threshold, width: 1.8, type: "dashed" },
          itemStyle: { color: C.threshold }
        }
      ]
    };
  }, [series]);

  // 2. 4-Quadrant ANS Phase Plane (Z_RHR vs Z_HRV)
  const phasePlaneOption = useMemo(() => {
    const pts = series.map((r, idx) => ({
      value: [r.rhr_z_score, r.hrv_z_score],
      date: r.date,
      quadrant: r.ans_label,
      hrv: r.hrv_avg_ms,
      rhr: r.rhr_bpm,
      isLatest: idx === series.length - 1
    }));

    return {
      tooltip: {
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 11 },
        formatter: (p: { data: { date: string; quadrant: string; hrv: number; rhr: number; value: [number, number] } }) => {
          const d = p.data;
          if (!d?.date) return "";
          return `<div><strong>${formatDateEs(d.date, true)}</strong><br/>${d.quadrant}<br/>VFC: <b>${d.hrv} ms</b> (Z=${d.value[1]}) · RHR: <b>${d.rhr} bpm</b> (Z=${d.value[0]})</div>`;
        }
      },
      grid: { top: 28, right: 24, bottom: 38, left: 46 },
      xAxis: {
        type: "value",
        name: "Z-Score FC Reposo (← Bradicardia | Estrés →)",
        nameLocation: "middle",
        nameGap: 24,
        nameTextStyle: { color: C.fgMuted, fontSize: 10 },
        min: -2.8,
        max: 3.2,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: {
        type: "value",
        name: "Z-Score lnRMSSD",
        min: -2.8,
        max: 2.8,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      series: [
        {
          name: "Trayectoria últimos 7 días",
          type: "line",
          data: pts.slice(-7).map((p) => p.value),
          symbol: "none",
          lineStyle: { color: "rgba(56,189,248,0.45)", width: 1.6, type: "dashed" }
        },
        {
          name: "Estado Diario SNA",
          type: "scatter",
          data: pts.map((p) => ({
            ...p,
            symbolSize: p.isLatest ? 16 : 9,
            itemStyle: {
              color: p.isLatest
                ? C.strain
                : p.value[1] >= -0.5 && p.value[0] <= 0.6
                ? C.recovery
                : p.value[1] < -0.55 && p.value[0] > 0.55
                ? C.strainStrong
                : C.threshold,
              borderColor: p.isLatest ? C.white : "transparent",
              borderWidth: p.isLatest ? 2.5 : 0
            }
          })),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "rgba(255,255,255,0.18)", type: "solid" },
            data: [{ xAxis: 0 }, { yAxis: 0 }]
          }
        }
      ]
    };
  }, [series]);

  // 3. Intra-Night 5-Min HRV Kinetics Curve
  const overnightOption = useMemo(() => {
    const curve = nightDetail?.sleep_kinetics?.hrv_5min_curve || [];
    if (curve.length < 4) return null;
    const xs = curve.map((c) => `${(c.offset_min / 60).toFixed(1)}h`);
    const ys = curve.map((c) => c.hrv_ms);

    const kin = nightDetail?.overnight_kinetics_summary;
    const regLine = kin
      ? curve.map((c) => {
          const h = c.offset_min / 60;
          const midH = curve[Math.floor(curve.length / 2)].offset_min / 60;
          const avg = (kin.first_half_avg_ms + kin.second_half_avg_ms) / 2;
          return Number((avg + kin.slope_ms_per_hour * (h - midH)).toFixed(1));
        })
      : [];

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      grid: { top: 24, right: 20, bottom: 28, left: 42 },
      xAxis: {
        type: "category",
        data: xs,
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: {
        type: "value",
        name: "RMSSD 5m (ms)",
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      series: [
        {
          name: "VFC Ventanas 5 min",
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: ys,
          lineStyle: { color: C.accent, width: 2 },
          areaStyle: { color: "rgba(56,189,248,0.12)" },
          itemStyle: { color: C.accent }
        },
        ...(regLine.length
          ? [
              {
                name: "Pendiente Cinética Vagal",
                type: "line",
                symbol: "none",
                data: regLine,
                lineStyle: { color: C.recovery, width: 2, type: "dashed" },
                itemStyle: { color: C.recovery }
              }
            ]
          : [])
      ]
    };
  }, [nightDetail]);

  // 4. Sleep Architecture + 14d Sleep Debt
  const sleepOption = useMemo(() => {
    const recent = series.slice(-21);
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
        data: recent.map((r) => formatDateEs(r.date)),
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      yAxis: [
        {
          type: "value",
          name: "Horas",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.fgMuted, fontSize: 10 }
        },
        {
          type: "value",
          name: "Deuda (h)",
          splitLine: { show: false },
          axisLabel: { color: C.strain, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Profundo (h)",
          type: "bar",
          stack: "sleep",
          data: recent.map((r) => Number((r.deep_sleep_min / 60).toFixed(2))),
          itemStyle: { color: C.indigo }
        },
        {
          name: "REM (h)",
          type: "bar",
          stack: "sleep",
          data: recent.map((r) => Number((r.rem_sleep_min / 60).toFixed(2))),
          itemStyle: { color: C.neuro }
        },
        {
          name: "Ligero (h)",
          type: "bar",
          stack: "sleep",
          data: recent.map((r) => Number((r.light_sleep_min / 60).toFixed(2))),
          itemStyle: { color: "rgba(56,189,248,0.45)", borderRadius: [5, 5, 0, 0] }
        },
        {
          name: "Deuda Sueño 14d (h)",
          type: "line",
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 5,
          data: recent.map((r) => r.sleep_debt_14d_h),
          lineStyle: { color: C.strain, width: 2.2 },
          itemStyle: { color: C.strain }
        }
      ]
    };
  }, [series]);

  return (
    <div className="space-y-8">
      {/* Apple Clean 4-Pillar Recovery Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="obs-card p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>lnRMSSD Actual / Media 7d</span>
            <HeartPulse className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-white">
            {latest?.ln_rmssd ?? "—"}{" "}
            <span className="text-sm font-normal text-slate-500">/ {latest?.ln_rmssd_7d_mean ?? "—"}</span>
          </div>
          <div className="mt-1.5 text-xs text-emerald-300">
            Corredor SWC: {latest?.swc_low_ms}–{latest?.swc_high_ms} ms
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Estabilidad Vagal CV 7d</span>
            <Activity className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-white">
            {latest?.ln_rmssd_cv_7d_pct ?? "—"}%
          </div>
          <div className="mt-1.5 text-xs text-slate-400">
            {(latest?.ln_rmssd_cv_7d_pct || 0) < 2.2
              ? "Alta estabilidad parasimpática"
              : "Fluctuación elevada ante estrés/carga"}
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Regularidad Circadiana (SRI)</span>
            <Moon className="h-4 w-4 text-indigo-400" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-white">
            {latest?.sri_score ?? "—"} <span className="text-sm font-normal text-slate-500">/ 100</span>
          </div>
          <div className="mt-1.5 text-xs text-indigo-300">
            Sueño Restaurador (Deep+REM): {latest?.restorative_sleep_pct ?? "—"}%
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span>Cuadrante Autonómico SNA</span>
            <ShieldAlert className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-lg font-bold text-white leading-snug">{latest?.ans_label}</div>
          <div className="mt-1.5 font-mono-num text-xs text-slate-400">
            Z_HRV: {latest?.hrv_z_score} · Z_RHR: {latest?.rhr_z_score}
          </div>
        </div>
      </div>

      {/* Plews lnRMSSD Corridor + 4-Quadrant ANS Phase Plane */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-7">
          <EChartBox
            option={hrvSwcOption}
            height={310}
            title="Dinámica Vagal VFC + Corredor Individual SWC (±0.5 SD)"
            subtitle="Barras rojas señalan caída clínicamente significativa bajo tu umbral basal (Plews et al., 2013)"
            actionableTip="Si 2 mañanas seguidas caen en rojo bajo tu banda SWC y el CV% sube, sustituye las series intensas por rodaje regenerativo Z1-Z2."
          />
        </div>

        <div className="obs-card p-6 lg:col-span-5">
          <EChartBox
            option={phasePlaneOption}
            height={310}
            title="Plano de Fase Autonómico (4 Cuadrantes)"
            subtitle="Cruza Z-Score de FC en reposo frente a Z-Score de lnRMSSD nocturno"
            actionableTip="El cuadrante superior izquierdo indica supercompensación óptima para competir o hacer series; el inferior derecho alerta de fatiga simpática aguda."
          />
        </div>
      </div>

      {/* Intra-Night 5-Min HRV Kinetics + Longitudinal Sleep Architecture */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
                <Sparkles className="h-3.5 w-3.5" />
                Cinética Vagal Intra-Noche (5 min)
              </div>
              <h3 className="mt-0.5 text-base font-bold text-white">
                {nightDetail?.overnight_kinetics_summary?.kinetics_status || "Curva Nocturna RMSSD"}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={selectedNight}
                onChange={(e) => setSelectedNight(e.target.value)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono-num text-xs text-white focus:outline-none"
              >
                {[...series].reverse().map((s) => (
                  <option key={s.date} value={s.date} className="bg-surface-1">
                    {s.date} ({s.hrv_avg_ms} ms)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {nightDetail?.overnight_kinetics_summary && (
            <div className="mb-4 grid grid-cols-3 gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3 text-center text-xs">
              <div>
                <div className="text-xs text-slate-500">Pendiente Nocturna</div>
                <div className="mt-0.5 font-mono-num font-bold text-emerald-300">
                  {nightDetail.overnight_kinetics_summary.slope_ms_per_hour > 0 ? "+" : ""}
                  {nightDetail.overnight_kinetics_summary.slope_ms_per_hour} ms/h
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">1ª Mitad → 2ª Mitad</div>
                <div className="mt-0.5 font-mono-num font-bold text-sky-300">
                  {nightDetail.overnight_kinetics_summary.first_half_avg_ms} →{" "}
                  {nightDetail.overnight_kinetics_summary.second_half_avg_ms} ms
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Rango 5 min</div>
                <div className="mt-0.5 font-mono-num font-bold text-white">
                  {nightDetail.overnight_kinetics_summary.min_5m_ms}–{nightDetail.overnight_kinetics_summary.max_5m_ms} ms
                </div>
              </div>
            </div>
          )}

          {overnightOption ? (
            <EChartBox
              option={overnightOption}
              height={235}
              title={`Curva RMSSD 5 min (${selectedNight})`}
              subtitle="Evolución hora a hora del tono parasimpático durante el sueño"
              actionableTip="Una pendiente positiva (+ms/h) indica restauración completa antes de despertar; una primera mitad hundida suele deberse a cenas tardías o sesiones intensas vespertinas."
            />
          ) : (
            <div className="flex h-[235px] items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.02] text-xs text-slate-400">
              Selecciona una noche sincronizada en v2 para inspeccionar su curva vagal de 5 minutos.
            </div>
          )}
        </div>

        <div className="obs-card p-6 lg:col-span-6">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-400">
            <Brain className="h-3.5 w-3.5" />
            Arquitectura de Fases & Deuda Ponderada 14d
          </div>
          <EChartBox
            option={sleepOption}
            height={305}
            title="Sueño Profundo (SWS), REM y Deuda 14 Días"
            subtitle="Últimas 3 semanas de arquitectura de sueño y balance acumulado"
            actionableTip="Mantener la deuda ponderada por debajo de 3 horas protege tanto la rigidez tendinosa como la síntesis de glucógeno muscular."
          />
        </div>
      </div>
    </div>
  );
};

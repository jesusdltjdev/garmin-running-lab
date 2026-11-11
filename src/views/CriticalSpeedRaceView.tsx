import React, { useEffect, useMemo, useState } from "react";
import { Award, Maximize2, Thermometer, Trophy } from "lucide-react";
import { BootstrapPayload } from "../types/telemetry";
import { formatDateEs, formatSecToPace } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";

interface CriticalSpeedRaceViewProps {
  data: BootstrapPayload;
  onInspectActivity: (activityId: string) => void;
}

interface PacingEvalResult {
  target_pace_min_km: string;
  effective_metabolic_pace: string;
  pct_of_cs: number;
  ceiling_pct_cs: number;
  thermal_penalty_pct: number;
  elevation_penalty_pct: number;
  recommended_first_half_pace: string;
  recommended_second_half_pace: string;
  target_power_cap_w: number;
  blow_up_risk_pct: number;
  risk_category: string;
}

export const CriticalSpeedRaceView: React.FC<CriticalSpeedRaceViewProps> = ({ data, onInspectActivity }) => {
  const perf = data.performance;
  const cs = perf.critical_speed;
  const cp = perf.critical_power;

  // Interactive Pacing Calculator State
  const [raceDist, setRaceDist] = useState(10000);
  const [targetMin, setTargetMin] = useState(47);
  const [tempC, setTempC] = useState(16);
  const [humidity, setHumidity] = useState(55);
  const [elevGain, setElevGain] = useState(45);
  const [evalRes, setEvalRes] = useState<PacingEvalResult | null>(null);
  const [prModalOpen, setPrModalOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetch("/api/v2/pacing-eval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          distance_m: raceDist,
          target_duration_s: targetMin * 60,
          temp_c: tempC,
          humidity_pct: humidity,
          elevation_gain_m: elevGain
        })
      })
        .then((r) => r.json())
        .then(setEvalRes)
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [raceDist, targetMin, tempC, humidity, elevGain]);

  // Hyperbolic Speed-Duration Chart
  const hyperbolicOption = useMemo(() => {
    const curve = perf.hyperbolic_curve;
    const realPts = perf.mmp_pace_curve.map((m) => ({
      value: [m.duration_s, m.speed_mps],
      label: m.key.toUpperCase(),
      pace: m.pace_min_km,
      source: m.source
    }));

    return {
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 },
        formatter: (p: { seriesName: string; data: { label?: string; pace?: string; source?: string; value?: [number, number] } }) => {
          if (p.data?.pace) {
            return `<strong>Mejor ${p.data.label} (${p.data.source})</strong><br/>Ritmo: <b>${p.data.pace}</b> (${p.data.value?.[1]} m/s)`;
          }
          const v = p.data?.value || (p.data as unknown as [number, number]);
          if (Array.isArray(v)) {
            return `${p.seriesName}<br/>Duración: ${Math.round(v[0] / 60)} min · Ritmo: <b>${formatSecToPace(1000 / v[1], true)}</b>`;
          }
          return "";
        }
      },
      legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
      grid: { top: 36, right: 24, bottom: 36, left: 48 },
      xAxis: {
        type: "value",
        name: "Duración (segundos)",
        nameLocation: "middle",
        nameGap: 22,
        nameTextStyle: { color: C.fgMuted, fontSize: 10 },
        min: 50,
        max: 3700,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: {
          color: C.fgMuted,
          fontSize: 10,
          formatter: (v: number) => (v < 120 ? `${v}s` : `${Math.round(v / 60)}m`)
        }
      },
      yAxis: {
        type: "value",
        name: "Velocidad (m/s)",
        min: 2.6,
        max: 6.4,
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.fgMuted, fontSize: 10 }
      },
      series: [
        {
          name: "Curva Hiperbólica v(t) = CS + D'/t",
          type: "line",
          smooth: true,
          showSymbol: false,
          data: curve.map((c) => [c.duration_s, c.model_speed_mps]),
          lineStyle: { color: C.accent, width: 2.5 },
          areaStyle: { color: "rgba(56,189,248,0.08)" },
          itemStyle: { color: C.accent },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: C.recovery, type: "dashed", width: 1.8 },
            data: [
              {
                yAxis: cs.cs_mps,
                label: {
                  position: "insideEndTop",
                  formatter: `Asíntota CS (${cs.cs_pace_min_km})`,
                  color: C.recovery,
                  fontSize: 10
                }
              }
            ]
          }
        },
        {
          name: "Mejores Esfuerzos Reales (MMP / PRs)",
          type: "scatter",
          symbolSize: 11,
          data: realPts,
          itemStyle: { color: C.threshold, borderColor: C.white, borderWidth: 1.5 }
        }
      ]
    };
  }, [perf, cs]);

  // Power Duration MMP Chart
  const powerCurveOption = useMemo(() => {
    const pts = perf.mmp_power_curve;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      grid: { top: 28, right: 20, bottom: 28, left: 46 },
      xAxis: {
        type: "category",
        data: pts.map((p) => p.label),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        name: "Watts",
        min: (v: { min: number }) => Math.max(150, Math.floor(v.min - 30)),
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.neuro, fontSize: 10 }
      },
      series: [
        {
          name: "Potencia Máxima Media (1Hz MMP)",
          type: "bar",
          barWidth: "45%",
          data: pts.map((p) => p.watts),
          itemStyle: {
            borderRadius: [8, 8, 0, 0],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: C.neuro },
                { offset: 1, color: "rgba(192,132,252,0.22)" }
              ]
            }
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: C.accent, type: "dashed" },
            data: [{ yAxis: cp.cp_watts, label: { formatter: `CP ${cp.cp_watts}W`, color: C.accent, fontSize: 10 } }]
          }
        }
      ]
    };
  }, [perf.mmp_power_curve, cp.cp_watts]);

  const renderPrGrid = (modal = false) => (
    <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${modal ? "lg:grid-cols-3" : "max-h-[320px] overflow-y-auto pr-1"}`}>
      {perf.personal_records.map((pr, idx) => (
        <div
          key={`${pr.type_id}-${idx}`}
          onClick={() => {
            if (pr.activity_id) {
              setPrModalOpen(false);
              onInspectActivity(pr.activity_id);
            }
          }}
          className={`rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 flex items-center justify-between transition ${
            pr.activity_id ? "cursor-pointer hover:border-sky-400/40 hover:bg-white/[0.05]" : ""
          }`}
        >
          <div>
            <div className="text-xs font-semibold text-white">{pr.label}</div>
            <div className="mt-0.5 text-xs text-slate-400">
              {pr.record_date ? formatDateEs(pr.record_date, true) : "Histórico Garmin"}
              {pr.activity_name ? ` · ${pr.activity_name}` : ""}
            </div>
          </div>
          <div className="font-mono-num text-lg font-extrabold text-amber-300">{pr.formatted}</div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Apple Clean 4-Pillar Physiological Anchors */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="obs-card p-6">
          <div className="text-xs font-medium text-slate-400">Velocidad Crítica (CS)</div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-emerald-300">
            {cs.cs_pace_min_km}
          </div>
          <div className="mt-1 font-mono-num text-xs text-slate-400">
            {cs.cs_mps} m/s · Reserva D' {cs.d_prime_m} m (R²={cs.r2})
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="text-xs font-medium text-slate-400">Umbral de Lactato Garmin</div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-sky-300">
            {cs.ltp_pace_min_km}
          </div>
          <div className="mt-1 font-mono-num text-xs text-slate-400">
            Pulso umbral LTHR: {cs.lthr_bpm} bpm
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="text-xs font-medium text-slate-400">Potencia Crítica / rFTP</div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-violet-300">
            {cp.cp_watts} <span className="text-base font-normal text-slate-500">/ {cp.rftp_watts} W</span>
          </div>
          <div className="mt-1 font-mono-num text-xs text-slate-400">
            {cp.rftp_w_per_kg} W/kg · Reserva W' {cp.w_prime_kj} kJ
          </div>
        </div>

        <div className="obs-card p-6">
          <div className="text-xs font-medium text-slate-400">VDOT Efectivo & Fatiga Riegel</div>
          <div className="mt-2 font-mono-num text-3xl font-bold tracking-tight text-white">
            {perf.effective_vdot}{" "}
            <span className="text-sm font-normal text-slate-500">(VO2 {data.athlete.profile.vo2_max_running})</span>
          </div>
          <div className="mt-1 font-mono-num text-xs text-rose-300">
            Exponente b={perf.riegel_exponent} · Tirada máx {perf.longest_run_km} km
          </div>
        </div>
      </div>

      {/* Multi-Sport & Triathlon Thresholds + Race Time Estimator */}
      <div className="obs-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-sky-400">
              Perfil Fisiológico Multideporte & Proyección Triatlón
            </div>
            <h3 className="mt-0.5 text-lg font-bold text-white">
              Umbrales por Disciplina (Carrera · Ciclismo · Natación)
            </h3>
          </div>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 font-mono-num text-xs font-semibold text-emerald-300">
            Preparación Triatlón Activa
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">Ciclismo (Coggan FTP)</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-white">
              {data.athlete.profile.cycling?.ftp_watts ?? data.athlete.profile.thresholds.cycling_ftp_watts ?? 260} W{" "}
              <span className="text-sm font-normal text-slate-400">
                ({data.athlete.profile.cycling?.ftp_w_per_kg ?? data.athlete.profile.thresholds.cycling_ftp_w_per_kg ?? 3.56} W/kg)
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Potencia objetivo Olímpico (83% FTP):{" "}
              <strong className="font-mono-num text-amber-200">
                {Math.round((data.athlete.profile.cycling?.ftp_watts ?? 260) * 0.83)} W
              </strong>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Natación (Umbral CSS)</div>
            <div className="mt-1 font-mono-num text-2xl font-bold text-white">
              {data.athlete.profile.swimming?.css_pace_100m ?? "1:28 /100m"}{" "}
              <span className="text-sm font-normal text-slate-400">
                ({data.athlete.profile.swimming?.css_mps ?? 1.14} m/s)
              </span>
            </div>
            <div className="mt-1 text-xs text-slate-400">
              Proyección 750m Sprint:{" "}
              <strong className="font-mono-num text-cyan-200">
                {formatSecToPace(Math.round((data.athlete.profile.swimming?.css_sec_100m ?? 88) * 7.65), true).replace(" /km", "")}
              </strong>{" "}
              · 1500m:{" "}
              <strong className="font-mono-num text-cyan-200">
                {formatSecToPace(Math.round((data.athlete.profile.swimming?.css_sec_100m ?? 88) * 15.6), true).replace(" /km", "")}
              </strong>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
              Estimación Triatlón (Sprint vs Olímpico)
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-2 font-mono-num text-xs">
              <div className="rounded-xl bg-white/[0.03] p-2">
                <div className="text-slate-400">Sprint (750m/20k/5k)</div>
                <div className="mt-0.5 text-base font-extrabold text-emerald-300">~1h 11m</div>
              </div>
              <div className="rounded-xl bg-white/[0.03] p-2">
                <div className="text-slate-400">Olímpico (1.5k/40k/10k)</div>
                <div className="mt-0.5 text-base font-extrabold text-sky-300">~2h 26m</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hyperbolic CS/D' Curve + MMP Power Curve */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-7">
          <EChartBox
            option={hyperbolicOption}
            height={300}
            title="Frontera Hiperbólica Velocidad–Duración (CS + D')"
            subtitle={`Convergencia entre Velocidad Crítica (${cs.cs_pace_min_km}) y LTP Garmin (${cs.ltp_pace_min_km})`}
            actionableTip="Por encima de la línea discontinua verde (CS), cada segundo consume tu batería finita D' (154 m). Úsalo para calibrar series de 1000m y ritmo de 5K/10K."
          />
        </div>

        <div className="obs-card p-6 lg:col-span-5">
          <EChartBox
            option={powerCurveOption}
            height={300}
            title="Curva de Potencia Máxima Media (1Hz MMP)"
            subtitle="Extraída por ventana deslizante exacta sobre tus streams de 1 Hz"
            actionableTip="En recorridos con repechos o viento, regula tu esfuerzo manteniendo los vatios justo bajo tu CP en lugar de forzar el ritmo por kilómetro."
          />
        </div>
      </div>

      {/* 4-Model Ensemble Race Predictor Matrix */}
      <div className="obs-card p-7">
        <div className="mb-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
            <Trophy className="h-3.5 w-3.5" />
            Predicción de Competición · Consenso de 4 Modelos
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">
            Garmin Firstbeat · Daniels VDOT · Riegel Individual · Critical Speed + Durabilidad
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {perf.race_predictions.map((rp) => (
            <div
              key={rp.key}
              className="rounded-3xl border border-white/[0.08] bg-white/[0.025] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-sky-400">{rp.label}</span>
                  <span className="font-mono-num rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                    {rp.pct_of_cs}% CS
                  </span>
                </div>

                <div className="mt-2.5 font-mono-num text-3xl font-extrabold tracking-tight text-white">
                  {rp.consensus_formatted}
                </div>
                <div className="mt-0.5 font-mono-num text-xs text-slate-400">
                  Rango: {rp.optimistic_formatted} – {rp.conservative_formatted}
                </div>

                <div className="mt-3.5 flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2 text-xs">
                  <span className="text-slate-400">Objetivo:</span>
                  <span className="font-mono-num font-bold text-sky-300">
                    {rp.target_pace_min_km} · {rp.target_power_w} W
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Garmin Firstbeat</span>
                    <span className="font-mono-num text-slate-200">{rp.models.garmin_firstbeat.formatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Daniels VDOT</span>
                    <span className="font-mono-num text-slate-200">{rp.models.daniels_vdot.formatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Riegel Individual</span>
                    <span className="font-mono-num text-slate-200">{rp.models.riegel_individual.formatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">CS + Durabilidad</span>
                    <span className="font-mono-num font-semibold text-emerald-300">{rp.models.cs_durability.formatted}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-white/[0.06] text-xs text-amber-300/90">
                {rp.readiness_limiting_factor}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Race Pacing & Blow-Up Risk Simulator + Official Garmin PR Cabinet */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Thermometer className="h-3.5 w-3.5" />
            Simulador de Estrategia Térmica & Riesgo de Muro
          </div>
          <h3 className="mt-1 text-base font-bold text-white">
            Evalúa tu ritmo objetivo frente a CS, calor y desnivel
          </h3>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            <label className="space-y-1">
              <span className="text-slate-400">Distancia</span>
              <select
                value={raceDist}
                onChange={(e) => {
                  const d = Number(e.target.value);
                  setRaceDist(d);
                  if (d === 5000) setTargetMin(22.5);
                  if (d === 10000) setTargetMin(47);
                  if (d === 21097.5) setTargetMin(108);
                  if (d === 42195) setTargetMin(238);
                }}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-white"
              >
                <option value={5000} className="bg-surface-1">5K (5.000 m)</option>
                <option value={10000} className="bg-surface-1">10K (10.000 m)</option>
                <option value={21097.5} className="bg-surface-1">Media Maratón</option>
                <option value={42195} className="bg-surface-1">Maratón</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Tiempo Objetivo (min)</span>
              <input
                type="number"
                step="0.5"
                value={targetMin}
                onChange={(e) => setTargetMin(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono-num text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Temperatura (°C)</span>
              <input
                type="number"
                value={tempC}
                onChange={(e) => setTempC(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono-num text-white"
              />
            </label>

            <label className="space-y-1">
              <span className="text-slate-400">Humedad (%)</span>
              <input
                type="number"
                value={humidity}
                onChange={(e) => setHumidity(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono-num text-white"
              />
            </label>

            <label className="space-y-1 col-span-2">
              <span className="text-slate-400">Desnivel Positivo Acumulado (m)</span>
              <input
                type="number"
                value={elevGain}
                onChange={(e) => setElevGain(Number(e.target.value))}
                className="w-full rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono-num text-white"
              />
            </label>
          </div>

          {evalRes && (
            <div className="mt-5 rounded-3xl border border-white/[0.08] bg-white/[0.025] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-400">Riesgo de Vaciado Prematuro de D'</div>
                  <div className="text-sm font-bold text-white">{evalRes.risk_category}</div>
                </div>
                <div
                  className={`font-mono-num text-2xl font-extrabold ${
                    evalRes.blow_up_risk_pct >= 65
                      ? "text-rose-400"
                      : evalRes.blow_up_risk_pct >= 38
                      ? "text-amber-300"
                      : "text-emerald-400"
                  }`}
                >
                  {evalRes.blow_up_risk_pct}%
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <div className="text-xs text-slate-500">Ritmo Objetivo / Met.</div>
                  <div className="font-mono-num font-bold text-sky-300">{evalRes.target_pace_min_km}</div>
                  <div className="font-mono-num text-xs text-slate-400">Coste: {evalRes.effective_metabolic_pace}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Demanda %CS (Tope {evalRes.ceiling_pct_cs}%)</div>
                  <div className="font-mono-num font-bold text-white">{evalRes.pct_of_cs}% CS</div>
                  <div className="font-mono-num text-xs text-amber-300">Calor +{evalRes.thermal_penalty_pct}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Negative Split Ideal</div>
                  <div className="font-mono-num font-bold text-emerald-300">{evalRes.recommended_first_half_pace}</div>
                  <div className="font-mono-num text-xs text-slate-300">2ª mitad: {evalRes.recommended_second_half_pace}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Official Garmin PR Cabinet */}
        <div className="obs-card p-6 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                <Award className="h-3.5 w-3.5" />
                Récords Personales Garmin Connect
              </div>
              <h3 className="mt-1 text-base font-bold text-white">
                Hitos Oficiales Verificados ({perf.personal_records.length})
              </h3>
            </div>
            <button
              onClick={() => setPrModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09] hover:text-white cursor-pointer"
            >
              <Maximize2 className="h-3 w-3 text-sky-400" />
              Ampliar
            </button>
          </div>

          {renderPrGrid(false)}
        </div>
      </div>

      <FullscreenModal
        open={prModalOpen}
        onClose={() => setPrModalOpen(false)}
        title="Vitrina Oficial de Récords Personales Garmin Connect"
        subtitle="Haz clic en cualquier récord vinculado para abrir su telemetría 1Hz y ruta GPS"
        actionableTip="Tus récords cortos (1K y Milla) alimentan la capacidad anaeróbica D', mientras que 5K y 10K anclan tu Velocidad Crítica sostenible."
      >
        {renderPrGrid(true)}
      </FullscreenModal>
    </div>
  );
};

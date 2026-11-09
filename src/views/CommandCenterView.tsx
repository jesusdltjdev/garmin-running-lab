import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Footprints,
  Gauge,
  HeartPulse,
  Maximize2,
  Moon,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap
} from "lucide-react";
import { BootstrapPayload, ViewId, WorkoutTemplate } from "../types/telemetry";
import { formatDateEs, formatSecToPace, trafficLightColors } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { InteractiveRunMap, MapColorMode } from "../components/InteractiveRunMap";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";

interface CommandCenterViewProps {
  data: BootstrapPayload;
  onNavigate: (view: ViewId) => void;
  onInspectActivity: (activityId: string) => void;
  onOpenWorkoutTemplate: (template: WorkoutTemplate) => void;
}

const SmoothSparkline: React.FC<{ values: Array<number | null>; color: string; invert?: boolean }> = ({
  values,
  color,
  invert = false
}) => {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length < 2) return <div className="h-11" />;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(1e-4, max - min);
  const w = 136;
  const h = 42;

  const coords = nums.map((val, idx) => {
    const x = (idx / (nums.length - 1)) * w;
    const norm = invert ? 1 - (val - min) / span : (val - min) / span;
    const y = h - 5 - norm * (h - 10);
    return [x, y] as const;
  });

  const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPts = `0,${h} ${linePts} ${w},${h}`;
  const gradId = `spark-${color.replace(/[^a-z0-9]/gi, "")}-${invert ? "i" : "n"}`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePts}
      />
    </svg>
  );
};

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  data,
  onNavigate,
  onInspectActivity,
  onOpenWorkoutTemplate
}) => {
  const { coach, today_snapshot, athlete, latest_run, biomechanics_lab, actionable_insights } = data;
  const auto = today_snapshot.autonomic;
  const pmc = today_snapshot.pmc;
  const tl = trafficLightColors(coach.traffic_light);

  const [whyModalOpen, setWhyModalOpen] = useState(false);
  const [isoModalOpen, setIsoModalOpen] = useState(false);
  const [homeMapMode, setHomeMapMode] = useState<MapColorMode>("pace");

  const iso = actionable_insights.iso_hr_progression;
  const env = actionable_insights.weekly_envelope;

  const humanVerdict = useMemo(() => {
    if (coach.traffic_light === "ROJO") {
      return {
        eyebrow: "Estado de hoy · Priorizar recuperación",
        title: "Toca bajar revoluciones.",
        summary: `Tu VFC nocturna bajó a ${auto?.hrv_avg_ms ?? "—"} ms y tu pulso en reposo subió +${auto?.rhr_delta ?? 0} bpm. Un rodaje regenerativo o descanso hoy protegerá tu próxima sesión de calidad.`
      };
    }
    if (coach.traffic_light === "AMARILLO") {
      return {
        eyebrow: "Estado de hoy · Asimilación moderada",
        title: "Día ideal para sumar base suave.",
        summary: `Tu cuerpo está asimilando carga previa (VFC ${auto?.hrv_avg_ms ?? "—"} ms, sueño ${auto?.sleep_hours ?? "—"} h). Mantén un esfuerzo conversacional sin tocar ritmos de umbral.`
      };
    }
    return {
      eyebrow: "Estado de hoy · Máxima disponibilidad",
      title: "Luz verde para entrenar fuerte.",
      summary: `Sistema nervioso equilibrado (VFC ${auto?.hrv_avg_ms ?? "—"} ms en rango óptimo) y frescura muscular lista para una sesión clave.`
    };
  }, [coach.traffic_light, auto]);

  const isoChartOption = useMemo(() => {
    const s = iso.series;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(11,15,23,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 },
        formatter: (params: Array<{ dataIndex: number; value: number }>) => {
          if (!params.length) return "";
          const row = s[params[0].dataIndex];
          if (!row) return "";
          return `<strong>${formatDateEs(row.date, true)}</strong><br/>${row.name}<br/>Ritmo GAP a ${iso.reference_hr_bpm} bpm: <b>${row.pace_formatted}</b>`;
        }
      },
      grid: { top: 28, right: 24, bottom: 32, left: 52 },
      xAxis: {
        type: "category",
        data: s.map((r) => formatDateEs(r.date)),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        name: "Ritmo (más arriba = más rápido)",
        inverse: true,
        min: (v: { min: number }) => Math.max(240, Math.floor(v.min - 18)),
        max: (v: { max: number }) => Math.ceil(v.max + 15),
        axisLabel: {
          color: C.recoveryStrong,
          fontSize: 11,
          formatter: (val: number) => formatSecToPace(val)
        }
      },
      series: [
        {
          name: `Ritmo a ${iso.reference_hr_bpm} bpm`,
          type: "line",
          smooth: 0.35,
          symbolSize: 7,
          data: s.map((r) => r.pace_sec_km),
          lineStyle: { color: C.recoveryStrong, width: 3 },
          itemStyle: { color: C.recoveryStrong },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(16,185,129,0.28)" },
                { offset: 1, color: "rgba(16,185,129,0.01)" }
              ]
            }
          }
        }
      ]
    };
  }, [iso]);

  const accentStyles = {
    rose: "border-rose-500/25 bg-rose-500/[0.06] text-rose-300",
    emerald: "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-300",
    sky: "border-sky-500/25 bg-sky-500/[0.06] text-sky-300",
    violet: "border-violet-500/25 bg-violet-500/[0.06] text-violet-300"
  };

  return (
    <div className="space-y-8 pb-6">
      {/* 1. APPLE HERO SPOTLIGHT: Today's State + Recommended Workout */}
      <section className="obs-card-hero p-7 sm:p-9">
        <div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-12">
          {/* Left: Sculpted Readiness Ring + Clear Human Verdict */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center xl:col-span-7">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center self-center sm:self-auto">
              <svg className="h-40 w-40 -rotate-90" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r="58" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="11" />
                <circle
                  cx="70"
                  cy="70"
                  r="58"
                  fill="none"
                  stroke={tl.hex}
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray={`${(coach.scientific_readiness_score / 100) * 364.4} 364.4`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-semibold text-slate-400">Disposición</span>
                <span className="font-display text-5xl font-extrabold tracking-tight text-white">
                  {coach.scientific_readiness_score}
                </span>
                <span className={`mt-0.5 text-xs font-bold ${tl.text}`}>
                  Garmin {coach.garmin_readiness_score}
                </span>
              </div>
            </div>

            <div className="space-y-3.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300">
                <span className={`h-2 w-2 rounded-full ${tl.dot}`} />
                <span>{humanVerdict.eyebrow}</span>
              </div>

              <h2 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {humanVerdict.title}
              </h2>

              <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-[15px]">
                {humanVerdict.summary}
              </p>

              {/* Calm Vitals Strip */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.08] cursor-pointer"
                >
                  <HeartPulse className="h-3.5 w-3.5 text-emerald-400" />
                  <span>VFC</span>
                  <strong className="font-mono-num">{auto?.hrv_avg_ms ?? "—"} ms</strong>
                </button>

                <button
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.08] cursor-pointer"
                >
                  <Activity className="h-3.5 w-3.5 text-rose-400" />
                  <span>Reposo</span>
                  <strong className="font-mono-num">{auto?.rhr_bpm ?? "—"} bpm</strong>
                </button>

                <button
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs text-slate-200 transition hover:bg-white/[0.08] cursor-pointer"
                >
                  <Moon className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Sueño</span>
                  <strong className="font-mono-num">{auto?.sleep_hours ?? "—"} h</strong>
                </button>

                <button
                  onClick={() => setWhyModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3.5 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-400/20 cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Por qué esta decisión</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Clean Spotlight Card for Today's Workout */}
          <div className="rounded-[24px] border border-white/10 bg-white/[0.035] p-6 backdrop-blur-xl xl:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-400">Entrenamiento recomendado hoy</span>
              <span className="font-mono-num rounded-full bg-white/[0.07] px-2.5 py-0.5 text-xs font-medium text-slate-200">
                {coach.recommended_workout.estimated_duration_min} min · ~{coach.recommended_workout.estimated_tss} TSS
              </span>
            </div>

            <h3 className="mt-2 font-display text-xl font-bold text-white sm:text-2xl">
              {coach.recommended_workout.garmin_payload.name}
            </h3>

            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              {coach.recommended_workout.rationale}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onOpenWorkoutTemplate(coach.recommended_workout)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-slate-200 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Enviar al Forerunner 265</span>
              </button>
              <button
                onClick={() => onNavigate("workouts")}
                className="inline-flex items-center justify-center rounded-full border border-white/12 bg-white/[0.05] px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-white/10 cursor-pointer"
              >
                Ver 6 sesiones
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. LOS 4 PILARES ESENCIALES (Apple Health Bento — Clean, High Visual Impact) */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: "Mismo Pulso, Más Rápido" (Iso-HR Aerobic Speed) */}
        <div
          onClick={() => setIsoModalOpen(true)}
          className="obs-card obs-card-interactive flex flex-col justify-between p-6 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400">Mejora Aeróbica Real</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] px-2 py-0.5 text-xs text-slate-300">
              <Maximize2 className="h-2.5 w-2.5 text-emerald-400" />
              Ampliar
            </span>
          </div>

          <div className="my-4 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-4xl font-extrabold tracking-tight text-white">
                {iso.seconds_faster_per_km > 0 ? `-${iso.seconds_faster_per_km}s` : `${Math.abs(iso.seconds_faster_per_km)}s`}
                <span className="ml-1 text-base font-medium text-slate-400">/km</span>
              </div>
              <div className="mt-1 text-xs text-emerald-300">
                Más rápido a {iso.reference_hr_bpm} bpm
              </div>
            </div>
            <SmoothSparkline values={iso.series.slice(-14).map((x) => x.pace_sec_km)} color={C.recoveryStrong} invert />
          </div>

          <div className="text-xs text-slate-400">
            Pasaste de <span className="font-mono-num text-slate-200">{iso.initial_pace_formatted}</span> a{" "}
            <span className="font-mono-num font-semibold text-white">{iso.current_pace_formatted}</span> al mismo esfuerzo
          </div>
        </div>

        {/* Card 2: Safe Weekly Volume Budget */}
        <div
          onClick={() => onNavigate("pmc")}
          className="obs-card obs-card-interactive flex flex-col justify-between p-6 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-400">Presupuesto Semanal</span>
            <TrendingUp className="h-4 w-4 text-sky-400" />
          </div>

          <div className="my-4">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-extrabold tracking-tight text-white">
                {env.current_7d_km}
              </span>
              <span className="text-sm font-medium text-slate-400">/ {env.optimal_target_km} km ideales</span>
            </div>

            <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${Math.min(100, env.completion_pct)}%` }}
              />
            </div>
          </div>

          <div className="text-xs text-slate-400">
            Zona segura: <span className="font-mono-num text-slate-200">{env.min_safe_km}–{env.max_safe_km} km</span> · Tirada máx{" "}
            <span className="font-mono-num text-sky-300">{env.safe_long_run_km} km</span>
          </div>
        </div>

        {/* Card 3: Dedicated Biomechanics & Technique Score */}
        <div
          onClick={() => onNavigate("biomechanics")}
          className="obs-card obs-card-interactive flex flex-col justify-between p-6 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-violet-400">Biomecánica & Técnica</span>
            <Footprints className="h-4 w-4 text-violet-400" />
          </div>

          <div className="my-4 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-4xl font-extrabold tracking-tight text-white">
                {biomechanics_lab.overall_score}
                <span className="ml-1 text-base font-medium text-slate-400">/100</span>
              </div>
              <div className="mt-1 text-xs text-violet-300">
                Contacto {biomechanics_lab.easy_baseline.gct_ms} ms · {biomechanics_lab.easy_baseline.cadence_spm} spm
              </div>
            </div>
            <SmoothSparkline
              values={biomechanics_lab.easy_pace_runs.slice(-12).map((r) => r.gct_ms)}
              color={C.neuroStrong}
              invert
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Ratio vertical {biomechanics_lab.easy_baseline.vert_ratio_pct}%</span>
            <span className="inline-flex items-center gap-1 font-semibold text-violet-300">
              Abrir estudio <ArrowRight className="h-3 w-3" />
            </span>
          </div>
        </div>

        {/* Card 4: Sustainable Threshold & 10K Potential */}
        <div
          onClick={() => onNavigate("performance")}
          className="obs-card obs-card-interactive flex flex-col justify-between p-6 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-400">Ritmo Umbral & Nivel</span>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>

          <div className="my-4">
            <div className="font-display text-4xl font-extrabold tracking-tight text-white">
              {data.performance.critical_speed.cs_pace_min_km.replace(" /km", "")}
              <span className="ml-1.5 text-base font-medium text-slate-400">/km</span>
            </div>
            <div className="mt-1 text-xs text-amber-300">
              VO2máx {athlete.profile.vo2_max_running} · Potencia umbral {athlete.profile.thresholds.rftp_watts} W
            </div>
          </div>

          <div className="text-xs text-slate-400">
            10K estimado:{" "}
            <span className="font-mono-num font-semibold text-white">
              {data.performance.race_predictions.find((r) => r.key === "10k")?.consensus_formatted || "—"}
            </span>{" "}
            · Forma TSB <span className="font-mono-num text-emerald-300">{(pmc?.tsb || 0) >= 0 ? `+${pmc?.tsb}` : pmc?.tsb}</span>
          </div>
        </div>
      </section>

      {/* 3. ACTIONABLE LEVERS + LATEST RUN WITH EXPANDABLE GPS THEATRE */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Top 3 Actionable Levers */}
        <div className="obs-card flex flex-col justify-between p-7 xl:col-span-7">
          <div>
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-sky-400">Dónde ganar más rendimiento ahora</span>
                <h3 className="mt-1 font-display text-2xl font-bold text-white">
                  Tus 3 Palancas Actuables Esta Semana
                </h3>
              </div>
              <ShieldCheck className="h-5 w-5 text-slate-500" />
            </div>

            <div className="mt-6 space-y-4">
              {actionable_insights.top_action_levers.map((lev) => (
                <div
                  key={lev.rank}
                  onClick={() => onNavigate(lev.target_view)}
                  className="group rounded-[22px] border border-white/[0.07] bg-white/[0.02] p-5 transition hover:border-white/15 hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${accentStyles[lev.accent]}`}>
                      {lev.tag}
                    </span>
                    <span className="font-mono-num text-xs text-slate-400">{lev.metric_badge}</span>
                  </div>

                  <h4 className="mt-2.5 text-base font-bold text-white group-hover:text-sky-200 transition">
                    {lev.title}
                  </h4>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {lev.action}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-400">
                      Impacto: <strong className="font-medium text-slate-200">{lev.impact}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-sky-400 group-hover:translate-x-0.5 transition">
                      {lev.cta_label}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Latest Run Clean Spotlight with Expandable Interactive GPS Map */}
        {latest_run && (
          <div className="obs-card flex flex-col justify-between p-7 xl:col-span-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-emerald-400">
                    Última carrera · {formatDateEs(latest_run.date, true)}
                  </span>
                  <h3 className="mt-1 font-display text-2xl font-bold text-white">{latest_run.name}</h3>
                </div>
                <button
                  onClick={() => onInspectActivity(latest_run.activity_id)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 cursor-pointer"
                >
                  <span>Osciloscopio 1Hz</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-sky-400" />
                </button>
              </div>

              {/* Clean 4-Metric Summary Strip */}
              <div className="my-5 grid grid-cols-4 gap-2 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3.5 text-center">
                <div>
                  <div className="text-xs text-slate-400">Distancia</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-white">
                    {Number(latest_run.distance_km ?? (latest_run.distance_meters || 0) / 1000).toFixed(2)} km
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Ritmo GAP</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-sky-300">
                    {latest_run.avg_gap_pace || latest_run.avg_pace}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Pulso</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-rose-300">
                    {latest_run.avg_heart_rate || "—"} bpm
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Contacto</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-violet-300">
                    {latest_run.running_dynamics?.avg_ground_contact_time_ms
                      ? `${Math.round(latest_run.running_dynamics.avg_ground_contact_time_ms)} ms`
                      : `${latest_run.avg_power || "—"} W`}
                  </div>
                </div>
              </div>

              {/* Interactive Map Directly Expandable to Fullscreen */}
              <InteractiveRunMap
                activity={latest_run}
                colorMode={homeMapMode}
                onColorModeChange={setHomeMapMode}
                hoverSampleIndex={null}
                height={275}
                expandable={true}
              />
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-slate-400">
              <span>{latest_run.analytics?.decoupling_status || "Carrera aeróbica consolidada"}</span>
              <span className="font-mono-num text-slate-300">Carga {latest_run.loads?.unified_tss} TSS</span>
            </div>
          </div>
        )}
      </section>

      {/* Expandable Modal 1: Clinical Breakdown of Today's Readiness */}
      <FullscreenModal
        open={whyModalOpen}
        onClose={() => setWhyModalOpen(false)}
        title="Fundamento Fisiológico de tu Estado Hoy"
        subtitle={`Lectura consolidada del ${formatDateEs(data.meta.latest_synced_date, true)} · Comparativa Algoritmo Científico (${coach.scientific_readiness_score}) vs Garmin (${coach.garmin_readiness_score})`}
        actionableTip="Cuando el pulso en reposo sube y la VFC cae bajo tu banda habitual, sustituir series intensas por rodaje suave previene el sobreentrenamiento simpático y mejora la adaptación a medio plazo (Nuuttila et al., 2022)."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {[
              { label: "Equilibrio Autonómico (VFC lnRMSSD + Pulso)", val: coach.components.autonomic, color: "bg-emerald-400" },
              { label: "Restauración del Sueño & Ritmo Circadiano", val: coach.components.sleep_circadian, color: "bg-sky-400" },
              { label: "Frescura Muscular y Carga Reciente (TSB / ACWR)", val: coach.components.load_freshness, color: "bg-violet-400" }
            ].map((p) => (
              <div key={p.label} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-5">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-slate-200">{p.label}</span>
                  <span className="font-mono-num font-bold text-white">{p.val} / 100</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div className={`h-full rounded-full ${p.color}`} style={{ width: `${p.val}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-6 lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Gauge className="h-4 w-4" />
              Evidencia detectada en tus sensores
            </div>
            <h3 className="text-xl font-bold text-white">{coach.headline}</h3>
            <div className="mt-4 space-y-3">
              {coach.reasons.map((r, i) => (
                <div key={i} className="flex items-start gap-3 text-sm leading-relaxed text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>{r}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </FullscreenModal>

      {/* Expandable Modal 2: Iso-HR Aerobic Speed Evolution */}
      <FullscreenModal
        open={isoModalOpen}
        onClose={() => setIsoModalOpen(false)}
        title={`Evolución "Mismo Pulso, Más Rápido" (Ritmo GAP a ${iso.reference_hr_bpm} bpm)`}
        subtitle={`${iso.headline} · Calculado sobre ${iso.series.length} sesiones filtrando pendientes (Minetti GAP) y calentamiento`}
        actionableTip="Esta es la prueba más limpia de mejora aeróbica real: correr más rápido con exactamente las mismas pulsaciones significa mayor volumen sistólico y mayor densidad mitocondrial."
      >
        <EChartBox option={isoChartOption} height="60vh" expandable={false} />
      </FullscreenModal>
    </div>
  );
};

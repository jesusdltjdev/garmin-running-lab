import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BatteryCharging,
  CheckCircle2,
  Footprints,
  Gauge,
  HeartPulse,
  Layers,
  Maximize2,
  Moon,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap
} from "lucide-react";
import { BootstrapPayload, ViewId, WorkoutTemplate } from "../types/telemetry";
import { formatDateEs, formatSecToPace, trafficLightColors } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { InteractiveRunMap, MapColorMode } from "../components/InteractiveRunMap";
import { hasValidGpsTrack } from "../lib/geo-utils";
import { FullscreenModal } from "../components/FullscreenModal";
import { DisciplineSelector } from "../components/DisciplineSelector";
import { DISCIPLINE_OPTIONS, DisciplineFilter, matchesDiscipline, resolveDiscipline } from "../lib/discipline";
import { C } from "../design/tokens";
import {
  Card,
  Disclosure,
  ReadinessRing,
  SectionHeader,
  SegmentedControl,
  StatTile,
  StatusPill
} from "../ui";

interface CommandCenterViewProps {
  data: BootstrapPayload;
  onNavigate: (view: ViewId) => void;
  onInspectActivity: (activityId: string) => void;
}

type TrendWindow = "7d" | "14d" | "28d";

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
  const w = 132;
  const h = 40;

  const coords = nums.map((val, idx) => {
    const x = (idx / (nums.length - 1)) * w;
    const norm = invert ? 1 - (val - min) / span : (val - min) / span;
    const y = h - 5 - norm * (h - 10);
    return [x, y] as const;
  });

  const linePts = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaPts = `0,${h} ${linePts} ${w},${h}`;
  const gradId = `spark-${color.replace(/[^a-z0-9]/gi, "")}-${invert ? "i" : "n"}-${nums.length}`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.26" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <polygon points={areaPts} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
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
  onInspectActivity
}) => {
  const { coach, today_snapshot, athlete, latest_run, biomechanics_lab, actionable_insights } = data;
  const auto = today_snapshot.autonomic;
  const pmc = today_snapshot.pmc;
  const tl = trafficLightColors(coach.traffic_light);

  const [whyModalOpen, setWhyModalOpen] = useState(false);
  const [isoModalOpen, setIsoModalOpen] = useState(false);
  const [homeMapMode, setHomeMapMode] = useState<MapColorMode>("pace");
  const [trendWindow, setTrendWindow] = useState<TrendWindow>("14d");
  const [discipline, setDiscipline] = useState<DisciplineFilter>("all");
  const [calendarSpan, setCalendarSpan] = useState<"7d" | "14d">("7d");

  const disciplineKey = discipline === "all" ? "triathlon_total" : discipline;
  const disciplineVolume = data.volume.by_discipline?.[disciplineKey] ?? null;
  const lastDisciplineSession = useMemo(
    () => data.activities.find((a) => matchesDiscipline(a, discipline)) ?? null,
    [data.activities, discipline]
  );
  const disciplineView: ViewId | null =
    discipline === "cycling" ? "cycling" : discipline === "swimming" ? "swimming" : null;
  const disciplineLabel = DISCIPLINE_OPTIONS.find((o) => o.value === discipline)?.label ?? "";

  // Calendario por días naturales (00:00 a 23:59 local) incluyendo el día natural de inicio completo
  const naturalCalendar = useMemo(() => {
    const rawRef = (data.meta.latest_synced_date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const [y, m, d] = rawRef.split("-").map(Number);
    const refUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
    // "7d" abarca desde hace 7 días naturales completos hasta hoy (ej. Mar 03 Nov -> Mar 10 Nov)
    const spanDays = calendarSpan === "7d" ? 8 : 15;
    const weekdayShort = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const monthShort = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

    const days: Array<{
      dateIso: string;
      weekday: string;
      dayLabel: string;
      isToday: boolean;
      isWeekend: boolean;
      sessions: typeof data.activities;
      totalKm: number;
      totalMin: number;
      totalTss: number;
    }> = [];

    for (let offset = spanDays - 1; offset >= 0; offset--) {
      const dt = new Date(refUtc.getTime() - offset * 86400000);
      const iso = dt.toISOString().slice(0, 10);
      const wd = dt.getUTCDay();
      const daySessions = data.activities.filter((act) => {
        const actDate = String(act.date || act.start_time || "").slice(0, 10);
        if (actDate !== iso) return false;
        if (!matchesDiscipline(act, discipline)) return false;
        // Si está en "all" o "running", mostrar sesiones deportivas reales (o con distancia/carga)
        return (act.distance_km ?? 0) > 0 || (act.loads?.unified_tss ?? 0) > 1;
      });

      const totalKm = Math.round(daySessions.reduce((acc, s) => acc + (Number(s.distance_km) || 0), 0) * 100) / 100;
      const totalMin = Math.round(daySessions.reduce((acc, s) => acc + (Number(s.duration_min) || 0), 0) * 10) / 10;
      const totalTss = Math.round(
        daySessions.reduce((acc, s) => acc + (Number(s.loads?.unified_tss) || 0), 0) * 10
      ) / 10;

      days.push({
        dateIso: iso,
        weekday: weekdayShort[wd],
        dayLabel: `${String(dt.getUTCDate()).padStart(2, "0")} ${monthShort[dt.getUTCMonth()]}`,
        isToday: offset === 0,
        isWeekend: wd === 0 || wd === 6,
        sessions: daySessions,
        totalKm,
        totalMin,
        totalTss
      });
    }

    const allSessions = days.flatMap((day) => day.sessions);
    const sumKm = Math.round(days.reduce((acc, day) => acc + day.totalKm, 0) * 100) / 100;
    const sumMin = Math.round(days.reduce((acc, day) => acc + day.totalMin, 0));
    const sumTss = Math.round(days.reduce((acc, day) => acc + day.totalTss, 0) * 10) / 10;

    return {
      days,
      allSessions,
      sumKm,
      sumMin,
      sumTss,
      sessionsCount: allSessions.length,
      startLabel: days[0]?.dayLabel ?? "",
      endLabel: days[days.length - 1]?.dayLabel ?? ""
    };
  }, [data.activities, data.meta.latest_synced_date, discipline, calendarSpan]);

  const windowCount = trendWindow === "7d" ? 7 : trendWindow === "14d" ? 14 : 28;
  const recentAuto = useMemo(
    () => data.autonomic_series.slice(-windowCount),
    [data.autonomic_series, windowCount]
  );
  const recentPmc = useMemo(
    () => data.pmc.series.slice(-windowCount),
    [data.pmc.series, windowCount]
  );

  const iso = actionable_insights.iso_hr_progression;
  const env = actionable_insights.weekly_envelope;
  const lf = athlete.profile.load_focus_4w;

  const humanVerdict = useMemo(() => {
    if (coach.traffic_light === "ROJO") {
      return {
        tone: "strain" as const,
        eyebrow: "Estado de hoy · Priorizar recuperación",
        title: "Toca bajar revoluciones.",
        summary: `Tu VFC nocturna bajó a ${auto?.hrv_avg_ms ?? "—"} ms y tu pulso en reposo varió ${
          (auto?.rhr_delta ?? 0) >= 0 ? `+${auto?.rhr_delta ?? 0}` : auto?.rhr_delta
        } bpm respecto a tu basal. Un rodaje regenerativo o descanso hoy protegerá tu próxima sesión de calidad.`
      };
    }
    if (coach.traffic_light === "AMARILLO") {
      return {
        tone: "threshold" as const,
        eyebrow: "Estado de hoy · Asimilación moderada",
        title: "Día ideal para sumar base suave.",
        summary: `Tu cuerpo está asimilando carga previa (VFC ${auto?.hrv_avg_ms ?? "—"} ms, sueño ${
          auto?.sleep_hours ?? "—"
        } h). Mantén un esfuerzo conversacional Z2 sin tocar ritmos de umbral.`
      };
    }
    return {
      tone: "recovery" as const,
      eyebrow: "Estado de hoy · Máxima disponibilidad",
      title: "Luz verde para entrenar fuerte.",
      summary: `Sistema nervioso equilibrado (VFC ${
        auto?.hrv_avg_ms ?? "—"
      } ms dentro de tu corredor óptimo) y frescura muscular lista para una sesión clave.`
    };
  }, [coach.traffic_light, auto]);

  const isoChartOption = useMemo(() => {
    const s = iso.series;
    return {
      tooltip: {
        trigger: "axis",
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
        data: s.map((r) => formatDateEs(r.date))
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

  return (
    <div className="space-y-8 pb-6">
      {/* ====================================================================
          NIVEL 1 (EL VISTAZO / THE GLANCE): Decisión inmediata + Sesión de hoy
          ==================================================================== */}
      <Card
        as="section"
        variant="hero"
        padding="lg"
        className="animate-fade-up"
        style={{ animationDelay: "0ms" }}
      >
        <div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-12">
          {/* Left: GPU @property Readiness Ring + Proactive Plain-Language Coaching */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center xl:col-span-7">
            <ReadinessRing
              score={coach.scientific_readiness_score}
              size={160}
              strokeWidth={11}
              color={tl.hex}
              label="Disposición"
              sublabel={<span className={tl.text}>Garmin {coach.garmin_readiness_score}</span>}
            />

            <div className="space-y-3.5">
              <StatusPill tone={humanVerdict.tone} pulse>
                {humanVerdict.eyebrow}
              </StatusPill>

              <h2 className="font-display text-3xl font-extrabold tracking-tight text-fg sm:text-4xl">
                {humanVerdict.title}
              </h2>

              <p className="max-w-xl text-sm leading-relaxed text-fg-secondary sm:text-[15px]">
                {humanVerdict.summary}
              </p>

              {/* Calm Vitals Strip (Single Brand Accent Discipline — FR-4.2) */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 text-xs text-fg-secondary transition hover:border-line-strong hover:bg-white/[0.07] hover:text-fg"
                >
                  <HeartPulse className="h-3.5 w-3.5 text-accent" aria-hidden />
                  <span>VFC</span>
                  <strong className="font-mono-num text-fg">{auto?.hrv_avg_ms ?? "—"} ms</strong>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 text-xs text-fg-secondary transition hover:border-line-strong hover:bg-white/[0.07] hover:text-fg"
                >
                  <Activity className="h-3.5 w-3.5 text-accent" aria-hidden />
                  <span>Reposo</span>
                  <strong className="font-mono-num text-fg">{auto?.rhr_bpm ?? "—"} bpm</strong>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate("autonomic")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.03] px-3.5 py-1.5 text-xs text-fg-secondary transition hover:border-line-strong hover:bg-white/[0.07] hover:text-fg"
                >
                  <Moon className="h-3.5 w-3.5 text-accent" aria-hidden />
                  <span>Sueño</span>
                  <strong className="font-mono-num text-fg">{auto?.sleep_hours ?? "—"} h</strong>
                </button>

                <button
                  type="button"
                  onClick={() => setWhyModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/10 px-3.5 py-1.5 text-xs font-semibold text-accent transition hover:bg-sky-400/20"
                >
                  <Maximize2 className="h-3 w-3" aria-hidden />
                  <span>Por qué esta decisión</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Spotlight Card for Today's Workout */}
          <Card variant="inset" padding="lg" className="xl:col-span-5 border-line-strong bg-surface-2/85">
            <div className="flex items-center justify-between gap-2">
              <StatusPill tone="accent" icon={Sparkles}>
                Entrenamiento recomendado hoy
              </StatusPill>
              <span className="font-mono-num rounded-full bg-white/[0.07] px-2.5 py-0.5 text-xs font-medium text-fg-secondary">
                {coach.recommended_workout.estimated_duration_min} min · ~{coach.recommended_workout.estimated_tss} TSS
              </span>
            </div>

            <h3 className="mt-3 font-display text-xl font-bold text-fg sm:text-2xl">
              {coach.recommended_workout.garmin_payload.name}
            </h3>

            <p className="mt-2 text-xs leading-relaxed text-fg-secondary sm:text-sm">
              {coach.recommended_workout.rationale}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-line text-xs text-fg-subtle">
              <span className="rounded-md bg-white/[0.04] px-2 py-0.5 font-medium text-fg-secondary">
                {coach.recommended_workout.category}
              </span>
              <span>·</span>
              <span>Foco: {coach.recommended_workout.target_load_focus}</span>
            </div>
          </Card>
        </div>
      </Card>

      {/* ====================================================================
          NIVEL 1.5 (MULTIDEPORTE): Calendario de Días Naturales y Sesiones
          ==================================================================== */}
      <Card as="section" padding="md" className="animate-fade-up" aria-label="Carga semanal por días naturales">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
              Calendario por Días Naturales ({naturalCalendar.startLabel} – {naturalCalendar.endLabel}) · {disciplineLabel}
            </div>
            <p className="mt-0.5 text-xs text-fg-subtle">
              Todas las sesiones agrupadas por día natural completo (00:00–23:59) · Pulsa cualquier actividad para abrir su análisis
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              ariaLabel="Rango de días naturales"
              size="sm"
              value={calendarSpan}
              onChange={setCalendarSpan}
              options={[
                { value: "7d", label: "7 días naturales" },
                { value: "14d", label: "14 días naturales" }
              ]}
            />
            <DisciplineSelector value={discipline} onChange={setDiscipline} />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile
            label="Distancia Total"
            value={naturalCalendar.sumKm}
            unit="km"
            delta={
              disciplineVolume?.rolling_7d.delta_pct !== null && disciplineVolume?.rolling_7d.delta_pct !== undefined
                ? `${disciplineVolume.rolling_7d.delta_pct > 0 ? "+" : ""}${disciplineVolume.rolling_7d.delta_pct}% vs sem. previa`
                : undefined
            }
          />
          <StatTile
            label="Tiempo Activo"
            value={naturalCalendar.sumMin}
            unit="min"
          />
          <StatTile label="Carga Acumulada" value={naturalCalendar.sumTss} unit="TSS" />
          <StatTile
            label="Sesiones"
            value={naturalCalendar.sessionsCount}
          />
        </div>

        {/* Grid de Días Naturales */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
          {naturalCalendar.days.map((day) => {
            const hasAct = day.sessions.length > 0;
            return (
              <div
                key={day.dateIso}
                className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                  hasAct
                    ? "border-accent/40 bg-accent/[0.06]"
                    : day.isToday
                    ? "border-line-strong bg-white/[0.04]"
                    : "border-line bg-white/[0.015]"
                }`}
              >
                <div className="flex items-center justify-between gap-1 border-b border-white/[0.06] pb-1.5">
                  <span className={`text-[11px] font-bold uppercase ${day.isWeekend ? "text-amber-300" : "text-fg-secondary"}`}>
                    {day.weekday}
                  </span>
                  <span className="font-mono-num text-[11px] text-fg-muted">
                    {day.dayLabel}
                  </span>
                </div>

                {hasAct ? (
                  <div className="mt-2 space-y-1.5">
                    {day.sessions.map((sess) => {
                      const disc = resolveDiscipline(sess);
                      const badgeColor =
                        disc === "running"
                          ? "text-emerald-300"
                          : disc === "cycling"
                          ? "text-amber-300"
                          : disc === "swimming"
                          ? "text-sky-300"
                          : "text-fg-secondary";
                      return (
                        <button
                          key={sess.activity_id}
                          type="button"
                          onClick={() => onInspectActivity(sess.activity_id)}
                          className="w-full rounded-xl border border-white/10 bg-white/[0.05] p-2 text-left transition hover:border-accent/60 hover:bg-white/[0.10] cursor-pointer"
                        >
                          <div className="truncate text-xs font-bold text-fg">{sess.name}</div>
                          <div className="mt-0.5 flex items-center justify-between font-mono-num text-[11px]">
                            <span className={`font-semibold ${badgeColor}`}>
                              {Number(sess.distance_km || 0).toFixed(2)} km
                            </span>
                            <span className="text-fg-muted">
                              {sess.avg_pace || `${Math.round(sess.duration_min || 0)}m`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="my-3 text-center text-[11px] text-fg-subtle">
                    {day.isToday ? "Hoy · Sin sesión" : "Descanso"}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between border-t border-white/[0.05] pt-1.5 font-mono-num text-[10px] text-fg-muted">
                  <span>{hasAct ? `${Math.round(day.totalMin)} min` : "0 min"}</span>
                  <span>{hasAct ? `${Math.round(day.totalTss)} TSS` : "—"}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lista rápida de todas las sesiones del periodo natural */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {naturalCalendar.allSessions.map((sess) => (
            <button
              key={sess.activity_id}
              type="button"
              onClick={() => onInspectActivity(sess.activity_id)}
              className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-fg-secondary transition hover:border-accent/50 hover:bg-white/10 hover:text-fg cursor-pointer"
            >
              <span className="font-mono-num text-accent">{formatDateEs(sess.date || sess.start_time)}</span>
              <span>·</span>
              <span className="font-bold text-fg">{sess.name}</span>
              <span className="font-mono-num text-fg-muted">({Number(sess.distance_km || 0).toFixed(2)} km)</span>
              <ArrowRight className="h-3.5 w-3.5 text-accent" aria-hidden />
            </button>
          ))}
          {disciplineView && (
            <button
              type="button"
              onClick={() => onNavigate(disciplineView)}
              className="inline-flex items-center gap-2 rounded-full bg-fg px-4 py-1.5 text-xs font-bold text-canvas transition hover:opacity-90"
            >
              Abrir {disciplineLabel}
            </button>
          )}
        </div>
      </Card>

      {/* ====================================================================
          NIVEL 2 (EL CONTEXTO / THE CONTEXT): 4 Tarjetas Maestras + Desplegable
          de 6 Pilares Vitales y Foco de Carga con selector 7d / 14d / 28d
          ==================================================================== */}
      <section
        aria-label="Indicadores clave de evolución"
        className="space-y-4 animate-fade-up"
        style={{ animationDelay: "60ms" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
            Pulso de Rendimiento y Asimilación · Ventana de tendencia ({trendWindow})
          </div>
          <SegmentedControl
            ariaLabel="Ventana temporal de sparklines"
            size="sm"
            value={trendWindow}
            onChange={setTrendWindow}
            options={[
              { value: "7d", label: "7 días" },
              { value: "14d", label: "14 días" },
              { value: "28d", label: "28 días" }
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="Mejora Aeróbica Real"
            icon={TrendingUp}
            tone="recovery"
            delta={`a ${iso.reference_hr_bpm} bpm`}
            deltaTone="recovery"
            value={
              iso.seconds_faster_per_km > 0
                ? `-${iso.seconds_faster_per_km}s`
                : `${Math.abs(iso.seconds_faster_per_km)}s`
            }
            unit="/km"
            subtitle={`De ${iso.initial_pace_formatted} a ${iso.current_pace_formatted} al mismo pulso`}
            sparkline={
              <SmoothSparkline
                values={iso.series.slice(-windowCount).map((x) => x.pace_sec_km)}
                color={C.recoveryStrong}
                invert
              />
            }
            onClick={() => setIsoModalOpen(true)}
            actionLabel="Ampliar curva Iso-FC"
          />

          <StatTile
            label="Presupuesto Semanal"
            icon={Activity}
            tone="accent"
            delta={`${Math.min(100, env.completion_pct)}%`}
            deltaTone="accent"
            value={env.current_7d_km}
            unit={`/ ${env.optimal_target_km} km`}
            subtitle={`Zona segura: ${env.min_safe_km}–${env.max_safe_km} km · Tirada máx ${env.safe_long_run_km} km`}
            sparkline={
              <SmoothSparkline
                values={recentPmc.map((d) => d.ctl)}
                color={C.accent}
              />
            }
            onClick={() => onNavigate("pmc")}
            actionLabel="Abrir Carga & PMC"
          />

          <StatTile
            label="Biomecánica & Técnica"
            icon={Footprints}
            tone="accent"
            delta={`${biomechanics_lab.easy_baseline.cadence_spm} spm`}
            deltaTone="neutral"
            value={biomechanics_lab.overall_score}
            unit="/ 100"
            subtitle={`Contacto Z2 ${biomechanics_lab.easy_baseline.gct_ms} ms · RV ${biomechanics_lab.easy_baseline.vert_ratio_pct}%`}
            sparkline={
              <SmoothSparkline
                values={biomechanics_lab.easy_pace_runs.slice(-windowCount).map((r) => r.gct_ms)}
                color={C.accent}
                invert
              />
            }
            onClick={() => onNavigate("biomechanics")}
            actionLabel="Abrir laboratorio 1Hz"
          />

          <StatTile
            label="Ritmo Umbral & Nivel"
            icon={Zap}
            tone="accent"
            delta={`VO2 ${athlete.profile.vo2_max_running}`}
            deltaTone="neutral"
            value={data.performance.critical_speed.cs_pace_min_km.replace(" /km", "")}
            unit="/km"
            subtitle={`10K est. ${
              data.performance.race_predictions.find((r) => r.key === "10k")?.consensus_formatted || "—"
            } · rFTP ${athlete.profile.thresholds.rftp_watts} W`}
            onClick={() => onNavigate("performance")}
            actionLabel="Ver predicciones y PRs"
          />
        </div>

        {/* Progressive Disclosure Tier 2: 6 Biometric Pillars + 4-Week Load Focus Inline */}
        <Disclosure
          title="Explorar contexto fisiológico completo (6 pilares vitales + Foco de Carga 4 semanas)"
          subtitle="Despliega las series temporales de VFC, sueño, Body Battery, pulso basal y balance aeróbico/anaeróbico sin salir de Hoy"
          badge={<StatusPill tone="accent" icon={Layers}>Nivel 2 · Contexto</StatusPill>}
        >
          <div className="space-y-6">
            {/* 6 Vital Pillars Grid with Sparklines */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">VFC Nocturna (SWC)</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    {auto?.hrv_avg_ms ?? "—"} ms
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    Media 7d: {auto?.hrv_7d_mean_ms ?? "—"} ms · CV {auto?.ln_rmssd_cv_7d_pct ?? "—"}%
                  </div>
                </div>
                <SmoothSparkline values={recentAuto.map((r) => r.hrv_avg_ms)} color={C.recoveryStrong} />
              </div>

              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">Arquitectura Sueño</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    {auto?.sleep_hours ?? "—"} h · Score {auto?.sleep_score ?? "—"}
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    Deuda 14d: {auto?.sleep_debt_14d_h ?? 0} h · SRI {auto?.sri_score ?? "—"}
                  </div>
                </div>
                <SmoothSparkline values={recentAuto.map((r) => r.sleep_hours)} color={C.accent} />
              </div>

              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">Body Battery & Estrés</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    <BatteryCharging className="mr-1 inline h-4 w-4 text-accent" aria-hidden />
                    {auto?.body_battery ?? "—"}/100
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    Recarga +{auto?.body_battery_recharge ?? "—"} · Estrés {auto?.stress_avg ?? "—"}
                  </div>
                </div>
                <SmoothSparkline values={recentAuto.map((r) => r.body_battery)} color={C.accent} />
              </div>

              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">FC Reposo (RHR)</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    {auto?.rhr_bpm ?? "—"} bpm
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    Basal 28d: {auto?.rhr_baseline_28d ?? "—"} bpm (Z={auto?.rhr_z_score ?? 0})
                  </div>
                </div>
                <SmoothSparkline values={recentAuto.map((r) => r.rhr_bpm)} color={C.strain} invert />
              </div>

              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">Impulso-Respuesta PMC</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    CTL {pmc?.ctl ?? "—"} · TSB {(pmc?.tsb ?? 0) >= 0 ? `+${pmc?.tsb}` : pmc?.tsb}
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    ATL {pmc?.atl ?? "—"} · ACWR {pmc?.acwr_uncoupled ?? "—"}
                  </div>
                </div>
                <SmoothSparkline values={recentPmc.map((r) => r.tsb)} color={C.recovery} />
              </div>

              <div className="rounded-2xl border border-line bg-white/[0.02] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-eyebrow text-fg-muted">Umbrales Fisiológicos</div>
                  <div className="mt-1 font-mono-num text-xl font-bold text-fg">
                    LTP {athlete.profile.thresholds.ltp_pace_min_km}
                  </div>
                  <div className="mt-0.5 text-xs text-fg-muted">
                    LTHR {athlete.profile.thresholds.lthr_bpm} bpm · {athlete.profile.thresholds.rftp_w_per_kg} W/kg
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("performance")}
                  className="rounded-full border border-line bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-accent hover:bg-white/[0.08]"
                >
                  CS / D&apos; →
                </button>
              </div>
            </div>

            {/* 4-Week Load Focus Bars */}
            {lf && (
              <div className="rounded-2xl border border-line bg-white/[0.02] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-eyebrow text-accent">Foco de Carga de 4 Semanas · Garmin Firstbeat</div>
                    <div className="mt-0.5 text-sm font-bold text-fg">{coach.load_focus_insight}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate("pmc")}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    Abrir simulador de carga →
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {[
                    {
                      label: "Aeróbico Bajo (Z1–Z2)",
                      val: lf.aerobic_low,
                      min: lf.aerobic_low_target_min,
                      max: lf.aerobic_low_target_max,
                      bar: "bg-sky-400"
                    },
                    {
                      label: "Aeróbico Alto (Umbral / Z3–Z4)",
                      val: lf.aerobic_high,
                      min: lf.aerobic_high_target_min,
                      max: lf.aerobic_high_target_max,
                      bar: "bg-amber-400"
                    },
                    {
                      label: "Anaeróbico (VO2 / Capacidad D')",
                      val: lf.anaerobic,
                      min: lf.anaerobic_target_min,
                      max: lf.anaerobic_target_max,
                      bar: "bg-purple-400"
                    }
                  ].map((row) => {
                    const pct = Math.min(100, Math.round((row.val / Math.max(1, row.max * 1.25)) * 100));
                    return (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-fg-secondary">{row.label}</span>
                          <span className="font-mono-num text-fg">
                            <strong>{Math.round(row.val)}</strong>{" "}
                            <span className="text-fg-subtle">
                              (óptimo {row.min}–{row.max})
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Disclosure>
      </section>

      {/* ====================================================================
          NIVEL 3 (EL LABORATORIO FORENSE / THE FORENSIC LAYER): Palancas
          Actuables + Última Carrera con Telemetría 1Hz y Mapa Ampliable
          ==================================================================== */}
      <section
        className="grid grid-cols-1 gap-6 xl:grid-cols-12 animate-fade-up"
        style={{ animationDelay: "120ms" }}
      >
        {/* Left: Top 3 Actionable Levers (Brand Accent Discipline — FR-4.2) */}
        <Card padding="lg" className="flex flex-col justify-between xl:col-span-7">
          <div>
            <SectionHeader
              eyebrow="Dónde ganar más rendimiento ahora"
              icon={ShieldCheck}
              title="Tus 3 Palancas Actuables Esta Semana"
            />

            <div className="mt-6 space-y-4">
              {actionable_insights.top_action_levers.map((lev) => (
                <div
                  key={lev.rank}
                  onClick={() => onNavigate(lev.target_view)}
                  className="group rounded-[22px] border border-line bg-white/[0.02] p-5 transition hover:border-line-strong hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusPill tone={lev.rank === 1 ? "accent" : "neutral"}>{lev.tag}</StatusPill>
                    <span className="font-mono-num text-xs text-fg-muted">{lev.metric_badge}</span>
                  </div>

                  <h4 className="mt-2.5 text-base font-bold text-fg group-hover:text-accent transition">
                    {lev.title}
                  </h4>

                  <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary sm:text-sm">{lev.action}</p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-fg-muted">
                      Impacto: <strong className="font-medium text-fg-secondary">{lev.impact}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-accent group-hover:translate-x-0.5 transition">
                      {lev.cta_label}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* Right: Latest Run Clean Spotlight with Expandable Interactive GPS Map */}
        {latest_run && (
          <Card padding="lg" className="flex flex-col justify-between xl:col-span-5">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-eyebrow text-accent">
                    Última carrera · {formatDateEs(latest_run.date, true)}
                  </span>
                  <h3 className="mt-1 font-display text-2xl font-bold text-fg">{latest_run.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectActivity(latest_run.activity_id)}
                  className="inline-flex items-center gap-1 rounded-full border border-line-strong bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-fg-secondary transition hover:bg-white/10 hover:text-fg"
                >
                  <span>Osciloscopio 1Hz</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-accent" aria-hidden />
                </button>
              </div>

              {/* Clean 4-Metric Summary Strip */}
              <div className="my-5 grid grid-cols-4 gap-2 rounded-2xl border border-line bg-white/[0.025] p-3.5 text-center">
                <div>
                  <div className="text-xs text-fg-muted">Distancia</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-fg">
                    {Number(latest_run.distance_km ?? (latest_run.distance_meters || 0) / 1000).toFixed(2)} km
                  </div>
                </div>
                <div>
                  <div className="text-xs text-fg-muted">Ritmo GAP</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-accent">
                    {latest_run.avg_gap_pace || latest_run.avg_pace}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-fg-muted">Pulso</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-fg">
                    {latest_run.avg_heart_rate || "—"} bpm
                  </div>
                </div>
                <div>
                  <div className="text-xs text-fg-muted">Contacto</div>
                  <div className="mt-0.5 font-mono-num text-base font-bold text-fg">
                    {latest_run.running_dynamics?.avg_ground_contact_time_ms
                      ? `${Math.round(latest_run.running_dynamics.avg_ground_contact_time_ms)} ms`
                      : `${latest_run.avg_power || "—"} W`}
                  </div>
                </div>
              </div>

              {/* Interactive Map Directly Expandable to Fullscreen (only shown if activity has GPS) */}
              {hasValidGpsTrack(latest_run) && (
                <InteractiveRunMap
                  activity={latest_run}
                  colorMode={homeMapMode}
                  onColorModeChange={setHomeMapMode}
                  hoverSampleIndex={null}
                  height={275}
                  expandable={true}
                />
              )}
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-fg-muted">
              <span>{latest_run.analytics?.decoupling_status || "Carrera aeróbica consolidada"}</span>
              <span className="font-mono-num text-fg-secondary">Carga {latest_run.loads?.unified_tss} TSS</span>
            </div>
          </Card>
        )}
      </section>

      {/* Expandable Modal 1: Clinical Breakdown of Today's Readiness */}
      <FullscreenModal
        open={whyModalOpen}
        onClose={() => setWhyModalOpen(false)}
        title="Fundamento Fisiológico de tu Estado Hoy"
        subtitle={`Lectura consolidada del ${formatDateEs(
          data.meta.latest_synced_date,
          true
        )} · Comparativa Algoritmo Científico (${coach.scientific_readiness_score}) vs Garmin (${
          coach.garmin_readiness_score
        })`}
        actionableTip="Cuando el pulso en reposo sube y la VFC cae bajo tu banda habitual, sustituir series intensas por rodaje suave previene el sobreentrenamiento simpático y mejora la adaptación a medio plazo (Nuuttila et al., 2022)."
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            {[
              {
                label: "Equilibrio Autonómico (VFC lnRMSSD + Pulso)",
                val: coach.components.autonomic,
                color: "bg-emerald-400"
              },
              {
                label: "Restauración del Sueño & Ritmo Circadiano",
                val: coach.components.sleep_circadian,
                color: "bg-sky-400"
              },
              {
                label: "Frescura Muscular y Carga Reciente (TSB / ACWR)",
                val: coach.components.load_freshness,
                color: "bg-purple-400"
              }
            ].map((p) => (
              <div key={p.label} className="rounded-2xl border border-line bg-white/[0.03] p-5">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-fg-secondary">{p.label}</span>
                  <span className="font-mono-num font-bold text-fg">{p.val} / 100</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div className={`h-full rounded-full ${p.color}`} style={{ width: `${p.val}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3 rounded-2xl border border-line bg-white/[0.03] p-6 lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent">
              <Gauge className="h-4 w-4" aria-hidden />
              Evidencia detectada en tus sensores
            </div>
            <h3 className="text-xl font-bold text-fg">{coach.headline}</h3>
            <div className="mt-4 space-y-3">
              {coach.reasons.map((r, i) => (
                <div key={i} className="flex items-start gap-3 text-sm leading-relaxed text-fg-secondary">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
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

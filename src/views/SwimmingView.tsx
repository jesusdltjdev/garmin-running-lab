import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Droplets,
  Flame,
  Gauge,
  Info,
  Layers,
  MapPin,
  Maximize2,
  Search,
  ShieldCheck,
  Target,
  Thermometer,
  Timer,
  TrendingUp,
  Waves,
  Zap
} from "lucide-react";
import {
  ActivityCatalogItem,
  ActivityFullDetail,
  BootstrapPayload,
  SwimLengthSplit,
  SwimmingMetrics
} from "../types/telemetry";
import {
  formatDateEs,
  formatDurationSec,
  formatSportLabel
} from "../lib/formatters";
import { InteractiveRunMap, MapColorMode } from "../components/InteractiveRunMap";
import { hasValidGpsTrack } from "../lib/geo-utils";
import { EChartBox } from "../components/EChartBox";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";
import {
  Card,
  SectionHeader,
  SegmentedControl,
  Skeleton,
  StatTile,
  StatusPill
} from "../ui";

export interface SwimmingViewProps {
  data: BootstrapPayload;
  selectedActivityId?: string | null;
  onSelectActivityId?: (id: string) => void;
}

export function formatSwimPaceSec(secPer100m: number | null | undefined, withUnit = true): string {
  if (!secPer100m || !Number.isFinite(secPer100m) || secPer100m <= 0) return "—";
  let mins = Math.floor(secPer100m / 60);
  let secs = Math.round(secPer100m % 60);
  if (secs === 60) {
    mins += 1;
    secs = 0;
  }
  return `${mins}:${String(secs).padStart(2, "0")}${withUnit ? " /100m" : ""}`;
}

export function parseSwimPaceToSeconds(paceStr: string | null | undefined): number | null {
  if (!paceStr) return null;
  const match = paceStr.match(/(\d+):(\d+)/);
  if (!match) return null;
  const m = parseInt(match[1], 10);
  const s = parseInt(match[2], 10);
  return m * 60 + s;
}

export function formatStrokeLabel(stroke?: string | null): string {
  if (!stroke) return "Crol";
  const key = stroke.toUpperCase();
  if (key.includes("FREE")) return "Crol";
  if (key.includes("BREAST")) return "Braza";
  if (key.includes("BACK")) return "Espalda";
  if (key.includes("FLY") || key.includes("BUTTER")) return "Mariposa";
  if (key.includes("DRILL")) return "Técnica";
  if (key.includes("MIX") || key.includes("IM")) return "Estilos / Mixto";
  return stroke;
}

export interface SwimTrainingZone {
  zone: string;
  name: string;
  pctCssRange: string;
  minPaceSec: number;
  maxPaceSec: number;
  paceRangeFormatted: string;
  hrTarget: string;
  application: string;
  tone: "recovery" | "accent" | "chronic" | "threshold" | "strain" | "neuro";
}

export function computeSwimTrainingZones(cssSec100m: number): SwimTrainingZone[] {
  return [
    {
      zone: "Z1",
      name: "Recuperación Activa",
      pctCssRange: "< 85%",
      minPaceSec: cssSec100m / 0.85,
      maxPaceSec: cssSec100m / 0.70,
      paceRangeFormatted: `> ${formatSwimPaceSec(cssSec100m / 0.85)}`,
      hrTarget: "< 70% LTHR",
      application: "Calentamiento, vuelta a la calma, nado regenerativo y drills técnicos.",
      tone: "recovery"
    },
    {
      zone: "Z2",
      name: "Resistencia Aeróbica / Fondo",
      pctCssRange: "85% - 92%",
      minPaceSec: cssSec100m / 0.92,
      maxPaceSec: cssSec100m / 0.85,
      paceRangeFormatted: `${formatSwimPaceSec(cssSec100m / 0.85, false)} - ${formatSwimPaceSec(cssSec100m / 0.92)}`,
      hrTarget: "70% - 82% LTHR",
      application: "Tiradas largas continuas, base mitocondrial y volumen aeróbico Ironman.",
      tone: "chronic"
    },
    {
      zone: "Z3",
      name: "Ritmo de Crucero / Tempo",
      pctCssRange: "93% - 97%",
      minPaceSec: cssSec100m / 0.97,
      maxPaceSec: cssSec100m / 0.93,
      paceRangeFormatted: `${formatSwimPaceSec(cssSec100m / 0.93, false)} - ${formatSwimPaceSec(cssSec100m / 0.97)}`,
      hrTarget: "83% - 90% LTHR",
      application: "Ritmo específico Half Ironman (70.3) y maratón de aguas abiertas.",
      tone: "accent"
    },
    {
      zone: "Z4",
      name: "Umbral CSS (Critical Swim Speed)",
      pctCssRange: "98% - 102%",
      minPaceSec: cssSec100m / 1.02,
      maxPaceSec: cssSec100m / 0.98,
      paceRangeFormatted: `${formatSwimPaceSec(cssSec100m / 0.98, false)} - ${formatSwimPaceSec(cssSec100m / 1.02)}`,
      hrTarget: "91% - 100% LTHR",
      application: "Series 100m-400m con pausas breves (10-20s), umbral de lactato.",
      tone: "threshold"
    },
    {
      zone: "Z5",
      name: "VO2 Max / Potencia Aeróbica",
      pctCssRange: "103% - 110%",
      minPaceSec: cssSec100m / 1.10,
      maxPaceSec: cssSec100m / 1.03,
      paceRangeFormatted: `${formatSwimPaceSec(cssSec100m / 1.03, false)} - ${formatSwimPaceSec(cssSec100m / 1.10)}`,
      hrTarget: "101% - 106% LTHR",
      application: "Series 50m-100m a máxima absorción de O2 con pausas medias (30-45s).",
      tone: "strain"
    },
    {
      zone: "Z6",
      name: "Capacidad Anaeróbica / Sprint",
      pctCssRange: "> 110%",
      minPaceSec: cssSec100m / 1.30,
      maxPaceSec: cssSec100m / 1.10,
      paceRangeFormatted: `< ${formatSwimPaceSec(cssSec100m / 1.10)}`,
      hrTarget: "Máxima / Aláctico",
      application: "Velocidad pura, virajes, salidas explosivas (25m-50m all-out).",
      tone: "neuro"
    }
  ];
}

export const SwimmingView: React.FC<SwimmingViewProps> = ({
  data,
  selectedActivityId,
  onSelectActivityId
}) => {
  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState<"all" | "open_water" | "lap">("all");
  const [detail, setDetail] = useState<ActivityFullDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [colorMode, setColorMode] = useState<MapColorMode>("pace");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [splitsModalOpen, setSplitsModalOpen] = useState(false);
  const [poolTableMode, setPoolTableMode] = useState<"lengths" | "sets">("lengths");

  // Athlete swimming calibration
  const athleteSwim = data?.athlete?.profile?.swimming;
  const athleteThresholds = data?.athlete?.profile?.thresholds;

  const cssSec100m = athleteSwim?.css_sec_100m ?? athleteThresholds?.swimming_css_sec_100m ?? 88;
  const cssPaceFormatted = athleteSwim?.css_pace_100m ?? athleteThresholds?.swimming_css_pace_100m ?? formatSwimPaceSec(cssSec100m);
  const cssMps = athleteSwim?.css_mps ?? athleteThresholds?.swimming_css_mps ?? +(100 / cssSec100m).toFixed(3);
  const poolLengthM = athleteSwim?.pool_length_m ?? 25;
  const cssTestDate = athleteSwim?.css_test_date ?? "15 Oct 2026";
  const swimLthr = athleteSwim?.lthr_bpm ?? 172;

  // Filter swimming activities safely
  const swimmingActivities = useMemo(() => {
    return (data?.activities || []).filter((a) => {
      if (a.discipline === "swimming") return true;
      const t = (a.activity_type || "").toLowerCase();
      return (
        t.includes("swim") ||
        t.includes("natacion") ||
        t.includes("lap_swimming") ||
        t.includes("open_water")
      );
    });
  }, [data?.activities]);

  const activeId = useMemo(() => {
    if (selectedActivityId && swimmingActivities.some((a) => a.activity_id === selectedActivityId)) {
      return selectedActivityId;
    }
    return swimmingActivities[0]?.activity_id || "";
  }, [selectedActivityId, swimmingActivities]);

  // Load activity detail
  useEffect(() => {
    if (!activeId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setHoverIdx(null);
    fetch(`/api/v2/activity/${activeId}`)
      .then((r) => r.json())
      .then((doc) => {
        if (!cancelled) {
          setDetail(doc);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const filteredActivities = useMemo(() => {
    return swimmingActivities.filter((a) => {
      const isLap = a.activity_type?.includes("lap") || (a.swimming_metrics && !a.swimming_metrics.is_open_water);
      if (sportFilter === "open_water" && isLap) return false;
      if (sportFilter === "lap" && !isLap) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        a.name.toLowerCase().includes(q) ||
        a.date.toLowerCase().includes(q) ||
        (a.activity_type && a.activity_type.toLowerCase().includes(q))
      );
    });
  }, [swimmingActivities, sportFilter, search]);

  const currentSummary = useMemo(() => {
    return swimmingActivities.find((a) => a.activity_id === activeId) || null;
  }, [swimmingActivities, activeId]);

  const isOpenWater = Boolean(
    detail?.activity_type?.includes("open_water") ||
    detail?.swimming_metrics?.is_open_water ||
    (!detail?.activity_type?.includes("lap") && (detail as any)?.start_lat && (detail as any)?.start_lon)
  );

  // Compute or format swimming metrics
  const avgPace100m = useMemo(() => {
    if (detail?.swimming_metrics?.avg_pace_100m) return detail.swimming_metrics.avg_pace_100m;
    if (detail?.duration_seconds && detail?.distance_meters && detail.distance_meters > 0) {
      const secPer100 = detail.duration_seconds / (detail.distance_meters / 100);
      return formatSwimPaceSec(secPer100);
    }
    return "—";
  }, [detail]);

  const sessionPaceSec = useMemo(() => {
    if (detail?.swimming_metrics?.avg_pace_100m) {
      return parseSwimPaceToSeconds(detail.swimming_metrics.avg_pace_100m);
    }
    if (detail?.duration_seconds && detail?.distance_meters && detail.distance_meters > 0) {
      return detail.duration_seconds / (detail.distance_meters / 100);
    }
    return null;
  }, [detail]);

  const swolfAvg = detail?.swimming_metrics?.average_swolf ?? detail?.swimming_metrics?.swolf_metrics?.average_swolf ?? null;
  const dpsM = detail?.swimming_metrics?.distance_per_stroke_m ?? detail?.swimming_metrics?.average_stroke_distance_m ?? null;
  const strokeCadence = detail?.swimming_metrics?.average_swim_cadence_spm ?? detail?.running_dynamics?.avg_cadence_spm ?? null;
  const stss = detail?.swimming_metrics?.s_tss ?? detail?.loads?.s_tss ?? detail?.loads?.unified_tss ?? null;
  const totalStrokes = detail?.swimming_metrics?.total_strokes ?? (detail?.running_dynamics as any)?.steps ?? null;
  const swimIf = detail?.swimming_metrics?.swim_intensity_factor ?? (sessionPaceSec && cssSec100m ? +(cssSec100m / sessionPaceSec).toFixed(2) : null);

  // Training zones
  const trainingZones = useMemo(() => computeSwimTrainingZones(cssSec100m), [cssSec100m]);

  const currentZone = useMemo(() => {
    if (!sessionPaceSec) return null;
    return trainingZones.find((z) => sessionPaceSec >= z.minPaceSec && sessionPaceSec < z.maxPaceSec) ||
      (sessionPaceSec < trainingZones[trainingZones.length - 1].minPaceSec ? trainingZones[trainingZones.length - 1] : trainingZones[0]);
  }, [sessionPaceSec, trainingZones]);

  // Adapted activity for map (only when real GPS coordinates exist)
  const mapActivity = useMemo(() => {
    if (!detail) return null;
    let polyline = detail.gps_polyline;
    const rawDetail = detail as any;
    if (
      (!polyline || polyline.length < 2) &&
      rawDetail.start_lat &&
      rawDetail.start_lon &&
      rawDetail.end_lat &&
      rawDetail.end_lon &&
      (rawDetail.start_lat !== rawDetail.end_lat || rawDetail.start_lon !== rawDetail.end_lon)
    ) {
      polyline = [
        [rawDetail.start_lat, rawDetail.start_lon],
        [rawDetail.end_lat, rawDetail.end_lon]
      ];
    }
    const candidate = {
      ...detail,
      gps_polyline: polyline,
      route_preview: polyline || detail.route_preview
    };
    return hasValidGpsTrack(candidate) ? candidate : null;
  }, [detail]);

  // Pacing & SWOLF Hydrodynamic Chart Option
  const hydroChartOption = useMemo(() => {
    if (isOpenWater) {
      const splits = detail?.splits || [];
      if (!splits.length) return null;

      const splitLabels = splits.map((s) => `Parcial ${s.split_index} (${Math.round(s.distance_meters)}m)`);
      const pacesSec = splits.map((s) => {
        if (s.duration_seconds && s.distance_meters > 0) {
          return +(s.duration_seconds / (s.distance_meters / 100)).toFixed(1);
        }
        return null;
      });
      const hrs = splits.map((s) => (s.avg_heart_rate ? Math.round(s.avg_heart_rate) : null));

      return {
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(12,15,22,0.96)",
          borderColor: "rgba(255,255,255,0.12)",
          textStyle: { color: C.fg, fontSize: 11 },
          formatter: (params: any[]) => {
            if (!params.length) return "";
            const idx = params[0].dataIndex;
            const split = splits[idx];
            const pSec = pacesSec[idx];
            const paceFmt = formatSwimPaceSec(pSec);
            let html = `<div style="font-weight:700;margin-bottom:6px;color:#38bdf8">Parcial #${split.split_index} · ${Math.round(split.distance_meters)} m</div>`;
            html += `<div style="font-size:11px;color:${C.fgMuted}">Tiempo: <strong style="color:#fff">${formatDurationSec(split.duration_seconds)}</strong></div>`;
            html += `<div style="font-size:11px;color:${C.accent}">Ritmo: <strong style="font-family:JetBrains Mono,monospace">${paceFmt}</strong></div>`;
            if (split.avg_heart_rate) {
              html += `<div style="font-size:11px;color:${C.strain}">Pulso Medio: <strong style="font-family:JetBrains Mono,monospace">${Math.round(split.avg_heart_rate)} bpm</strong></div>`;
            }
            if (split.avg_speed_mps) {
              html += `<div style="font-size:11px;color:${C.fgSecondary}">Velocidad: <strong>${split.avg_speed_mps.toFixed(3)} m/s</strong></div>`;
            }
            return html;
          }
        },
        legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
        grid: { top: 36, right: 48, bottom: 28, left: 56 },
        xAxis: {
          type: "category",
          data: splitLabels,
          axisLabel: { color: C.fgMuted, fontSize: 11 }
        },
        yAxis: [
          {
            type: "value",
            name: "Ritmo (s/100m)",
            inverse: true,
            splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
            axisLabel: {
              color: C.accent,
              fontSize: 10,
              formatter: (v: number) => formatSwimPaceSec(v, false)
            }
          },
          {
            type: "value",
            name: "Pulso (bpm)",
            position: "right",
            splitLine: { show: false },
            axisLabel: { color: C.strain, fontSize: 10 }
          }
        ],
        series: [
          {
            name: "Ritmo /100m",
            type: "line",
            yAxisIndex: 0,
            smooth: true,
            data: pacesSec,
            lineStyle: { color: C.accent, width: 2.2 },
            itemStyle: { color: C.accent },
            areaStyle: { color: "rgba(56,189,248,0.12)" },
            markLine: {
              silent: true,
              symbol: ["none", "none"],
              data: [
                {
                  yAxis: cssSec100m,
                  label: {
                    formatter: `CSS ${cssPaceFormatted}`,
                    position: "insideEndTop",
                    color: C.threshold,
                    fontSize: 10
                  },
                  lineStyle: { color: C.threshold, type: "dashed", width: 1.5 }
                }
              ]
            }
          },
          {
            name: "FC Media (bpm)",
            type: "line",
            yAxisIndex: 1,
            smooth: true,
            data: hrs,
            lineStyle: { color: C.strain, width: 1.8 },
            itemStyle: { color: C.strain }
          }
        ]
      };
    }

    // Pool Lap Swimming Model
    const splits: SwimLengthSplit[] = detail?.swimming_metrics?.length_splits || [];
    const labels =
      splits.length > 0
        ? splits.map((s, idx) => `Largo ${s.length_index ?? idx + 1}`)
        : ["Largo 1", "Largo 2", "Largo 3", "Largo 4"];
    const paces =
      splits.length > 0
        ? splits.map((s) => s.pace_100m_sec ?? (s.duration_seconds && s.distance_meters ? +(s.duration_seconds / (s.distance_meters / 100)).toFixed(1) : cssSec100m))
        : [cssSec100m, cssSec100m + 2, cssSec100m - 1, cssSec100m];
    const swolfs =
      splits.length > 0
        ? splits.map((s) => s.swolf ?? (s.duration_seconds && s.stroke_count ? Math.round(s.duration_seconds + s.stroke_count) : null))
        : [38, 41, 39, 42];

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,15,22,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 11 },
        formatter: (params: any[]) => {
          if (!params.length) return "";
          const idx = params[0].dataIndex;
          const sp = splits[idx];
          if (!sp) return "";
          const lNum = sp.length_index ?? idx + 1;
          const paceFmt = sp.pace_100m_formatted || formatSwimPaceSec(paces[idx]);
          let html = `<div style="font-weight:700;margin-bottom:6px;color:#38bdf8">Largo #${lNum} · ${Math.round(sp.distance_meters || poolLengthM)} m (${formatStrokeLabel(sp.stroke_type)})</div>`;
          html += `<div style="font-size:11px;color:${C.fgMuted}">Tiempo: <strong style="color:#fff">${sp.duration_seconds ? `${sp.duration_seconds.toFixed(1)}s` : "—"}</strong></div>`;
          html += `<div style="font-size:11px;color:${C.accent}">Ritmo: <strong style="font-family:JetBrains Mono,monospace">${paceFmt}</strong></div>`;
          if (sp.swolf) {
            html += `<div style="font-size:11px;color:${C.threshold}">SWOLF: <strong style="font-family:JetBrains Mono,monospace">${sp.swolf}</strong> (${sp.stroke_count ?? "—"} brazadas)</div>`;
          }
          if (sp.avg_cadence_spm) {
            html += `<div style="font-size:11px;color:${C.fgSecondary}">Cadencia: <strong>${Math.round(sp.avg_cadence_spm)} spm</strong></div>`;
          }
          return html;
        }
      },
      legend: { top: 0, textStyle: { color: C.fgMuted, fontSize: 11 } },
      grid: { top: 36, right: 48, bottom: 28, left: 56 },
      xAxis: {
        type: "category",
        data: labels,
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: [
        {
          type: "value",
          name: "Ritmo (s/100m)",
          inverse: true,
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.accent, fontSize: 10, formatter: (v: number) => formatSwimPaceSec(v, false) }
        },
        {
          type: "value",
          name: "SWOLF Score",
          position: "right",
          splitLine: { show: false },
          axisLabel: { color: C.threshold, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Ritmo /100m",
          type: "line",
          smooth: true,
          data: paces,
          lineStyle: { color: C.accent, width: 2.2 },
          itemStyle: { color: C.accent },
          markLine: {
            silent: true,
            symbol: ["none", "none"],
            data: [
              {
                yAxis: cssSec100m,
                label: { formatter: `CSS ${cssPaceFormatted}`, position: "insideEndTop", color: C.threshold, fontSize: 10 },
                lineStyle: { color: C.threshold, type: "dashed", width: 1.5 }
              }
            ]
          }
        },
        {
          name: "SWOLF Score",
          type: "bar",
          yAxisIndex: 1,
          barWidth: "40%",
          data: swolfs,
          itemStyle: { color: "rgba(251,191,36,0.5)" }
        }
      ]
    };
  }, [detail, isOpenWater, cssSec100m, cssPaceFormatted]);

  return (
    <div className="space-y-6">
      {/* SECTION 1: HERO HEADER & CSS STATUS BANNER */}
      <Card variant="hero" padding="md" className="relative overflow-hidden">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400 shadow-inner">
              <Waves className="h-6 w-6" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                  Observatorio de Natación & Eficiencia Hidrodinámica
                </h1>
                <StatusPill tone="accent" icon={Target}>
                  CSS {cssPaceFormatted} ({cssMps} m/s)
                </StatusPill>
              </div>
              <p className="mt-1 text-xs text-fg-muted sm:text-sm">
                Ritmo /100m, puntuación SWOLF, distancia por brazada (DPS), trazados GPS en aguas abiertas y carga sTSS
              </p>
            </div>
          </div>

          {/* Profile Calibrated Badges */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">CSS (Umbral Nado)</div>
              <div className="font-mono-num text-sm font-bold text-sky-300">
                {cssPaceFormatted} <span className="text-xs font-normal text-fg-muted">({cssSec100m}s)</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">Velocidad CSS</div>
              <div className="font-mono-num text-sm font-bold text-amber-300">
                {cssMps} <span className="text-xs font-normal text-fg-muted">m/s</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">Piscina Base</div>
              <div className="font-mono-num text-sm font-bold text-emerald-300">
                {poolLengthM} <span className="text-xs font-normal text-fg-muted">metros</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">Sesiones</div>
              <div className="font-mono-num text-sm font-bold text-purple-300">
                {swimmingActivities.length}
              </div>
            </div>
          </div>
        </div>

        {/* Activity Selector & Filter Strip */}
        {swimmingActivities.length > 0 && (
          <div className="mt-5 border-t border-line/60 pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Sesiones:
                </span>
                <SegmentedControl
                  options={[
                    { value: "all", label: "Todas" },
                    { value: "open_water", label: "Aguas Abiertas" },
                    { value: "lap", label: "Piscina" }
                  ]}
                  ariaLabel="Filtro de sesiones de natación"
                  value={sportFilter}
                  onChange={(v) => setSportFilter(v)}
                />
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-fg-muted" />
                <input
                  type="text"
                  placeholder="Buscar por nombre, fecha..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-1 px-8 py-1.5 text-xs text-fg placeholder:text-fg-muted focus:border-sky-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
              {filteredActivities.map((act) => {
                const isSelected = act.activity_id === activeId;
                const isActOpenWater = act.activity_type?.includes("open_water") || (act.swimming_metrics && act.swimming_metrics.is_open_water);
                const actPace = act.swimming_metrics?.avg_pace_100m;
                const actTss = act.loads?.s_tss ?? act.loads?.unified_tss;
                return (
                  <button
                    key={act.activity_id}
                    onClick={() => onSelectActivityId?.(act.activity_id)}
                    className={`flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-sky-400/60 bg-sky-500/10 text-fg shadow-sm"
                        : "border-line bg-surface-1/50 text-fg-secondary hover:border-line-strong hover:bg-surface-1 hover:text-fg"
                    }`}
                  >
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isSelected ? "bg-sky-400/20 text-sky-300" : "bg-white/[0.04] text-fg-muted"}`}>
                      <Waves className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">
                        {act.name || formatSportLabel(act.activity_type)}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-fg-muted font-mono-num">
                        <span>{formatDateEs(act.date)}</span>
                        <span>·</span>
                        <span>{act.distance_km.toFixed(2)} km</span>
                        {actPace ? (
                          <>
                            <span>·</span>
                            <span className="text-sky-300 font-semibold">{actPace}</span>
                          </>
                        ) : null}
                        {actTss ? (
                          <>
                            <span>·</span>
                            <span className="text-amber-300">{actTss} sTSS</span>
                          </>
                        ) : null}
                        <span className="rounded bg-white/[0.05] px-1.5 py-0.2 text-[9px] text-fg-muted">
                          {isActOpenWater ? "Aguas Abiertas" : "Piscina"}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {/* EMPTY STATE (when 0 swimming activities exist) */}
      {swimmingActivities.length === 0 && (
        <Card variant="default" padding="md" className="border-sky-500/20 bg-sky-500/[0.03]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <Info className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-fg">
                  Sin Actividades de Natación Registradas
                </h3>
                <p className="mt-1 text-xs text-fg-secondary leading-relaxed max-w-2xl">
                  No se han registrado sesiones de natación en la base de datos local aún. A continuación se presentan las zonas de entrenamiento de natación calibradas según el test CSS del atleta ({cssPaceFormatted}).
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface-1 px-3 py-2 text-xs text-fg-muted">
              <span className="font-mono text-[11px] text-sky-300">node scripts/sync-incremental.mjs</span>
            </div>
          </div>
        </Card>
      )}

      {/* ACTIVE OBSERVATORY */}
      {swimmingActivities.length > 0 && (
        <div className="space-y-6">
          {/* Weather Pill for Open Water */}
          {detail?.weather && isOpenWater && (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-1/40 px-4 py-2 text-xs text-fg-secondary">
              <Thermometer className="h-4 w-4 text-sky-400" />
              <span>Condición Marina: <strong className="text-fg">{detail.weather.condition || "Despejado"}</strong></span>
              <span>·</span>
              <span>Temp: <strong className="text-fg">{detail.weather.temp_c}°C</strong></span>
              <span>·</span>
              <span>Viento: <strong className="text-fg">{detail.weather.wind_speed_kmh} km/h {(detail.weather as any).wind_dir ? (detail.weather as any).wind_dir.toUpperCase() : ""}</strong></span>
              {(detail.weather as any).station_name && (
                <>
                  <span>·</span>
                  <span>Estación: <strong className="text-fg-muted">{(detail.weather as any).station_name}</strong></span>
                </>
              )}
            </div>
          )}

          {/* SECTION 2: CORE SWIMMING KINETICS STRIP (6 StatTiles) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatTile
              label="Ritmo Medio /100m"
              value={avgPace100m}
              subtitle={swimIf ? `IF ${swimIf} · CSS ${cssPaceFormatted}` : `CSS ${cssPaceFormatted}`}
              tone="accent"
              icon={Timer}
            />
            <StatTile
              label="SWOLF Medio"
              value={swolfAvg ? Math.round(swolfAvg) : "—"}
              subtitle={
                detail?.swimming_metrics?.best_swolf
                  ? `Mejor largo: ${detail.swimming_metrics.best_swolf} · ${swolfAvg && swolfAvg <= 42 ? "Buena eficiencia" : "Eficiencia media"}`
                  : swolfAvg
                  ? swolfAvg <= 40
                    ? "Excelente eficiencia"
                    : "Eficiencia hidrodinámica"
                  : isOpenWater
                  ? "N/A en aguas abiertas"
                  : "Sin datos SWOLF"
              }
              tone="threshold"
              icon={Gauge}
            />
            <StatTile
              label="Distancia / Brazada (DPS)"
              value={dpsM ? `${dpsM.toFixed(2)}` : "—"}
              unit={dpsM ? "m" : ""}
              subtitle={
                detail?.swimming_metrics?.average_strokes_per_length
                  ? `${detail.swimming_metrics.average_strokes_per_length} brazadas/largo`
                  : dpsM && dpsM >= 1.5
                  ? "Deslizamiento eficiente"
                  : "Frecuencia sobre agarre"
              }
              tone="chronic"
              icon={Compass}
            />
            <StatTile
              label="Cadencia de Nado"
              value={strokeCadence ? Math.round(strokeCadence) : "—"}
              unit="spm"
              subtitle={strokeCadence ? `${strokeCadence} brazadas/min` : "Brazadas por minuto"}
              tone="recovery"
              icon={Clock}
            />
            <StatTile
              label="Carga de Nado (sTSS)"
              value={stss ? Math.round(stss) : "—"}
              unit="sTSS"
              subtitle="Cálculo hidrodinámico cúbico"
              tone="strain"
              icon={TrendingUp}
            />
            <StatTile
              label="Brazadas Totales"
              value={totalStrokes ? `${totalStrokes.toLocaleString("es-ES")}` : "—"}
              subtitle={
                detail?.swimming_metrics?.active_lengths
                  ? `${detail.swimming_metrics.active_lengths} largos · ${((detail?.distance_meters || 0) / 1000).toFixed(2)} km`
                  : detail?.distance_meters
                  ? `${(detail.distance_meters / 1000).toFixed(2)} km nadados`
                  : ""
              }
              tone="neutral"
              icon={Activity}
            />
          </div>

          {/* SECTION 3: PACING & SWOLF HYDRODYNAMIC CHART */}
          <Card variant="default" padding="md">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Waves className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-bold text-fg">
                  {isOpenWater ? "Evolución de Ritmo y Frecuencia Cardíaca por Parcial" : "Eficiencia SWOLF y Ritmo por Largo"}
                </h3>
              </div>
              <StatusPill tone="accent">
                {isOpenWater ? "Aguas Abiertas (Splits 500m)" : "Piscina (Por Largo)"}
              </StatusPill>
            </div>

            <div className="mt-4">
              {hydroChartOption ? (
                <EChartBox
                  option={hydroChartOption}
                  height={320}
                  title={isOpenWater ? "Ritmo /100m vs FC Media" : "Ritmo /100m vs SWOLF"}
                  subtitle={`Línea de referencia CSS fijada en ${cssPaceFormatted}`}
                  expandable
                />
              ) : (
                <div className="flex h-[320px] items-center justify-center text-xs text-fg-muted">
                  Cargando métricas de parciales de natación...
                </div>
              )}
            </div>
          </Card>

          {/* SECTION 4: CSS BENCHMARK & TRAINING PACES GUIDE TABLE */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold text-fg">
                  Guía de Zonas Fisiológicas de Nado (Test CSS {cssPaceFormatted} · {cssTestDate})
                </h3>
              </div>
              {currentZone && (
                <StatusPill tone={currentZone.tone}>
                  Sesión Actual en {currentZone.zone} ({currentZone.name})
                </StatusPill>
              )}
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                    <th className="pb-2">Zona</th>
                    <th className="pb-2">Intensidad (% CSS)</th>
                    <th className="pb-2">Ritmo Objetivo /100m</th>
                    <th className="pb-2">FC Cardíaca Objetivo</th>
                    <th className="pb-2">Aplicación en Entrenamiento</th>
                    <th className="pb-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/40">
                  {trainingZones.map((z) => {
                    const isSessionZone = currentZone?.zone === z.zone;
                    return (
                      <tr
                        key={z.zone}
                        className={`transition ${isSessionZone ? "bg-sky-500/10 font-medium" : "hover:bg-white/[0.02]"}`}
                      >
                        <td className="py-2.5 font-bold text-fg">
                          <span className="font-mono">{z.zone}</span> · {z.name}
                        </td>
                        <td className="py-2.5 font-mono-num text-fg-secondary">
                          {z.pctCssRange}
                        </td>
                        <td className="py-2.5 font-mono-num font-bold text-sky-300">
                          {z.paceRangeFormatted}
                        </td>
                        <td className="py-2.5 font-mono-num text-rose-300">
                          {z.hrTarget}
                        </td>
                        <td className="py-2.5 text-fg-secondary text-[11px] leading-tight">
                          {z.application}
                        </td>
                        <td className="py-2.5 text-right">
                          {isSessionZone ? (
                            <StatusPill tone={z.tone} symbol="✓">
                              Actual
                            </StatusPill>
                          ) : (
                            <span className="text-[10px] text-fg-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* SECTION 5: ADAPTIVE VIEW (OPEN WATER GPS MAP & SPLITS vs POOL LENGTHS) */}
          {isOpenWater ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Coastline GPS Map (only rendered when valid GPS exists) */}
              {mapActivity && (
                <div className="lg:col-span-5">
                  <Card variant="default" padding="md" className="h-full">
                    <div className="flex items-center justify-between border-b border-line pb-3">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-sky-400" />
                        <h3 className="text-sm font-bold text-fg">
                          Trazado GPS Aguas Abiertas
                        </h3>
                      </div>
                      <StatusPill tone="accent">GPS Marino</StatusPill>
                    </div>

                    <div className="mt-4">
                      <InteractiveRunMap
                        activity={mapActivity}
                        colorMode={colorMode}
                        onColorModeChange={setColorMode}
                        hoverSampleIndex={hoverIdx}
                        height={340}
                        expandable
                      />
                    </div>
                  </Card>
                </div>
              )}

              {/* 500m Splits Breakdown Table */}
              <div className={mapActivity ? "lg:col-span-7" : "lg:col-span-12"}>
                <Card variant="default" padding="md" className="h-full">
                  <div className="flex items-center justify-between border-b border-line pb-3">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-amber-400" />
                      <h3 className="text-sm font-bold text-fg">
                        Parciales de Nado ({detail?.splits?.length || 0} intervalos)
                      </h3>
                    </div>
                    <button
                      onClick={() => setSplitsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-1 px-3 py-1.5 text-xs font-semibold text-fg-secondary hover:border-line-strong hover:text-fg transition cursor-pointer"
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span>Ampliar</span>
                    </button>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono-num">
                      <thead>
                        <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                          <th className="pb-2">Parcial</th>
                          <th className="pb-2">Distancia</th>
                          <th className="pb-2">Tiempo</th>
                          <th className="pb-2">Ritmo /100m</th>
                          <th className="pb-2">SWOLF</th>
                          <th className="pb-2">Brazadas / DPS</th>
                          <th className="pb-2">Cadencia</th>
                          <th className="pb-2">FC Media</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/40">
                        {(detail?.splits || []).map((s: any, idx: number) => {
                          const paceSec = s.duration_seconds && s.distance_meters > 0
                            ? s.duration_seconds / (s.distance_meters / 100)
                            : null;
                          return (
                            <tr key={s.split_index ?? idx} className="hover:bg-white/[0.02]">
                              <td className="py-2.5 font-bold text-fg">#{s.split_index ?? idx + 1}</td>
                              <td className="py-2.5 text-fg-secondary">{Math.round(s.distance_meters)} m</td>
                              <td className="py-2.5 text-fg-secondary">{formatDurationSec(s.duration_seconds)}</td>
                              <td className="py-2.5 font-bold text-sky-300">{formatSwimPaceSec(paceSec)}</td>
                              <td className="py-2.5 font-bold text-emerald-300">{s.swolf ?? "—"}</td>
                              <td className="py-2.5 text-amber-300">
                                {s.stroke_count ? `${s.stroke_count}${s.dps_m ? ` (${s.dps_m}m)` : ""}` : "—"}
                              </td>
                              <td className="py-2.5 text-fg-muted">{s.avg_cadence_spm ? `${Math.round(s.avg_cadence_spm)} spm` : "—"}</td>
                              <td className="py-2.5 text-rose-300 font-semibold">{s.avg_heart_rate ? `${Math.round(s.avg_heart_rate)} bpm` : "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            /* Pool Lengths & Sets Table for Lap Swimming */
            <Card variant="default" padding="md">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-fg">
                    {poolTableMode === "lengths"
                      ? `Desglose de Largos de Piscina (${(detail?.swimming_metrics?.length_splits || []).length} largos activos de ${poolLengthM}m)`
                      : `Series Nadadas y Pausas en Pared (${(detail?.splits || []).filter((s: any) => (s.distance_meters || 0) > 0).length} series · ${(detail?.splits || []).filter((s: any) => !s.distance_meters || s.distance_meters === 0).length} descansos)`}
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <SegmentedControl
                    size="sm"
                    ariaLabel="Vista de tabla de piscina"
                    value={poolTableMode}
                    onChange={(v) => setPoolTableMode(v as "lengths" | "sets")}
                    options={[
                      { value: "lengths", label: `Largos ${poolLengthM}m (${(detail?.swimming_metrics?.length_splits || []).length})` },
                      { value: "sets", label: `Series y Pausas (${(detail?.splits || []).length})` }
                    ]}
                  />
                  <StatusPill tone="accent">Piscina {poolLengthM}m</StatusPill>
                </div>
              </div>

              <div className="mt-4 max-h-[460px] overflow-y-auto overflow-x-auto scrollbar-thin">
                {poolTableMode === "lengths" ? (
                  <table className="w-full text-left text-xs font-mono-num">
                    <thead className="sticky top-0 bg-surface-1/95 backdrop-blur">
                      <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                        <th className="pb-2">Largo</th>
                        <th className="pb-2">Serie</th>
                        <th className="pb-2">Distancia</th>
                        <th className="pb-2">Tiempo</th>
                        <th className="pb-2">Estilo</th>
                        <th className="pb-2">Brazadas</th>
                        <th className="pb-2">SWOLF</th>
                        <th className="pb-2">Ritmo Equiv. /100m</th>
                        <th className="pb-2">Cadencia</th>
                        <th className="pb-2">FC Media</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/40">
                      {(detail?.swimming_metrics?.length_splits || []).map((l: any, idx: number) => (
                        <tr key={l.length_index ?? idx} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 font-bold text-fg">#{l.length_index ?? idx + 1}</td>
                          <td className="py-2.5 text-fg-muted">{l.lap_index ? `S${l.lap_index}` : "—"}</td>
                          <td className="py-2.5 text-fg-secondary">{Math.round(l.distance_meters ?? poolLengthM)} m</td>
                          <td className="py-2.5 text-fg-secondary">
                            {l.duration_seconds ? `${Number(l.duration_seconds).toFixed(1)}s` : "—"}
                          </td>
                          <td className="py-2.5 text-fg">{formatStrokeLabel(l.stroke_type)}</td>
                          <td className="py-2.5 text-amber-300">{l.stroke_count ?? "Técnica/Pies"}</td>
                          <td className="py-2.5 font-bold text-emerald-300">{l.swolf ?? "—"}</td>
                          <td className="py-2.5 font-bold text-sky-300">
                            {l.pace_100m_formatted || formatSwimPaceSec(l.pace_100m_sec)}
                          </td>
                          <td className="py-2.5 text-fg-muted">
                            {l.avg_cadence_spm ? `${Math.round(l.avg_cadence_spm)} spm` : "—"}
                          </td>
                          <td className="py-2.5 text-rose-300">
                            {l.avg_heart_rate ? `${Math.round(l.avg_heart_rate)} bpm` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs font-mono-num">
                    <thead className="sticky top-0 bg-surface-1/95 backdrop-blur">
                      <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                        <th className="pb-2">Bloque</th>
                        <th className="pb-2">Tipo</th>
                        <th className="pb-2">Distancia</th>
                        <th className="pb-2">Tiempo</th>
                        <th className="pb-2">Estilo</th>
                        <th className="pb-2">Brazadas</th>
                        <th className="pb-2">SWOLF Medio</th>
                        <th className="pb-2">Ritmo /100m</th>
                        <th className="pb-2">Cadencia</th>
                        <th className="pb-2">FC Media</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/40">
                      {(detail?.splits || []).map((s: any, idx: number) => {
                        const distM = Number(s.distance_meters) || 0;
                        const isRest = distM <= 0;
                        const paceSec = !isRest && s.duration_seconds ? s.duration_seconds / (distM / 100) : null;
                        return (
                          <tr
                            key={s.split_index ?? idx}
                            className={isRest ? "bg-white/[0.015] text-fg-muted" : "hover:bg-white/[0.02]"}
                          >
                            <td className="py-2.5 font-bold text-fg">#{s.split_index ?? idx + 1}</td>
                            <td className="py-2.5">
                              {isRest ? (
                                <span className="inline-flex items-center rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-fg-muted">
                                  ⏸ Pausa en pared
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                                  Serie ({Math.round(distM / poolLengthM)} largos)
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-fg-secondary">{isRest ? "0 m (Descanso)" : `${Math.round(distM)} m`}</td>
                            <td className="py-2.5 text-fg-secondary">{formatDurationSec(s.duration_seconds)}</td>
                            <td className="py-2.5 text-fg">{isRest ? "—" : formatStrokeLabel(s.stroke_type)}</td>
                            <td className="py-2.5 text-amber-300">{!isRest && s.stroke_count ? s.stroke_count : "—"}</td>
                            <td className="py-2.5 font-bold text-emerald-300">{!isRest && s.swolf ? s.swolf : "—"}</td>
                            <td className="py-2.5 font-bold text-sky-300">{!isRest ? formatSwimPaceSec(paceSec) : "—"}</td>
                            <td className="py-2.5 text-fg-muted">
                              {!isRest && s.avg_cadence_spm ? `${Math.round(s.avg_cadence_spm)} spm` : "—"}
                            </td>
                            <td className="py-2.5 text-rose-300">
                              {s.avg_heart_rate ? `${Math.round(s.avg_heart_rate)} bpm` : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>
          )}

          {/* Fullscreen Modal for Splits */}
          {detail?.splits && (
            <FullscreenModal
              open={splitsModalOpen}
              onClose={() => setSplitsModalOpen(false)}
              title="Desglose Completo de Parciales de Natación"
              subtitle={`${detail.name || "Sesión de Natación"} · ${formatDateEs(detail.start_time)}`}
            >
              <div className="overflow-x-auto p-4">
                <table className="w-full text-left text-sm font-mono-num">
                  <thead>
                    <tr className="border-b border-line text-xs font-semibold text-fg-muted">
                      <th className="pb-3">Parcial</th>
                      <th className="pb-3">Distancia (m)</th>
                      <th className="pb-3">Tiempo</th>
                      <th className="pb-3">Ritmo /100m</th>
                      <th className="pb-3">Velocidad (m/s)</th>
                      <th className="pb-3">FC Media (bpm)</th>
                      <th className="pb-3">FC Máx (bpm)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/40">
                    {detail.splits.map((s) => {
                      const paceSec = s.duration_seconds && s.distance_meters > 0
                        ? s.duration_seconds / (s.distance_meters / 100)
                        : null;
                      return (
                        <tr key={s.split_index} className="hover:bg-white/[0.02]">
                          <td className="py-3 font-bold text-fg">#{s.split_index}</td>
                          <td className="py-3 text-fg-secondary">{Math.round(s.distance_meters)}</td>
                          <td className="py-3 text-fg-secondary">{formatDurationSec(s.duration_seconds)}</td>
                          <td className="py-3 font-bold text-sky-300">{formatSwimPaceSec(paceSec)}</td>
                          <td className="py-3 text-fg-muted">{s.avg_speed_mps ? s.avg_speed_mps.toFixed(3) : "—"}</td>
                          <td className="py-3 text-rose-300 font-semibold">{s.avg_heart_rate ? Math.round(s.avg_heart_rate) : "—"}</td>
                          <td className="py-3 text-rose-400">{s.max_heart_rate ? Math.round(s.max_heart_rate) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </FullscreenModal>
          )}
        </div>
      )}
    </div>
  );
};

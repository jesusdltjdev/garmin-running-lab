import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bike,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Cpu,
  Flame,
  Gauge,
  Info,
  Layers,
  MapPin,
  Maximize2,
  Percent,
  Search,
  Sparkles,
  Timer,
  TrendingUp,
  Trophy,
  Zap
} from "lucide-react";
import {
  ActivityFullDetail,
  ActivityCatalogItem,
  BootstrapPayload,
  CogganZone,
  PowerDurationPoint
} from "../types/telemetry";
import {
  formatDateEs,
  formatDurationSec,
  formatSportLabel
} from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { InteractiveRunMap, MapColorMode } from "../components/InteractiveRunMap";
import { hasValidGpsTrack } from "../lib/geo-utils";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";
import {
  Card,
  StatTile,
  StatusPill,
  SegmentedControl,
  Skeleton
} from "../ui";

export interface CyclingViewProps {
  data: BootstrapPayload;
  selectedActivityId?: string | null;
  onSelectActivityId?: (id: string) => void;
}

const COGGAN_ZONE_COLORS = [
  "#94a3b8", // Z1 Active Recovery (slate)
  "#38bdf8", // Z2 Endurance (sky)
  "#34d399", // Z3 Tempo (emerald)
  "#fbbf24", // Z4 Lactate Threshold (amber)
  "#f97316", // Z5 VO2 Max (orange)
  "#fb7185", // Z6 Anaerobic Capacity (rose)
  "#c084fc"  // Z7 Neuromuscular Power (purple)
];

const COGGAN_ZONE_DESCRIPTIONS: Record<number, { name: string; rangePct: string; adaptation: string; minWFactor: number; maxWFactor: number | null }> = {
  1: {
    name: "Active Recovery",
    rangePct: "< 55% FTP",
    adaptation: "Recuperación activa, aclaramiento de lactato y aumento del flujo sanguíneo capilar.",
    minWFactor: 0,
    maxWFactor: 0.55
  },
  2: {
    name: "Endurance",
    rangePct: "55% - 75% FTP",
    adaptation: "Biogénesis mitocondrial, oxidación lipídica, volumen vascular y capacidad de fondo.",
    minWFactor: 0.55,
    maxWFactor: 0.75
  },
  3: {
    name: "Tempo",
    rangePct: "76% - 90% FTP",
    adaptation: "Eficiencia glucolítica aeróbica, almacenamiento de glucógeno y ritmo de crucero sostenido.",
    minWFactor: 0.76,
    maxWFactor: 0.90
  },
  4: {
    name: "Lactate Threshold",
    rangePct: "91% - 105% FTP",
    adaptation: "Umbral anaeróbico/funcional, tolerancia al lactato y capacidad de contrarreloj sostenida.",
    minWFactor: 0.91,
    maxWFactor: 1.05
  },
  5: {
    name: "VO2 Max",
    rangePct: "106% - 120% FTP",
    adaptation: "Gasto cardíaco máximo, volumen de eyección sistólico y consumo máximo de oxígeno (VO2max).",
    minWFactor: 1.06,
    maxWFactor: 1.20
  },
  6: {
    name: "Anaerobic Capacity",
    rangePct: "121% - 150% FTP",
    adaptation: "Capacidad buffer intracelular, glucólisis anaeróbica rápida y tolerancia a acidemia láctica.",
    minWFactor: 1.21,
    maxWFactor: 1.50
  },
  7: {
    name: "Neuromuscular Power",
    rangePct: "> 150% FTP",
    adaptation: "Reclutamiento de unidades motoras tipo IIx, potencia neuromuscular pura y aceleraciones explosivas.",
    minWFactor: 1.51,
    maxWFactor: null
  }
};

function buildFallbackCogganZones(ftp: number): CogganZone[] {
  return [1, 2, 3, 4, 5, 6, 7].map((z) => {
    const def = COGGAN_ZONE_DESCRIPTIONS[z];
    const minW = Math.round(ftp * def.minWFactor);
    const maxW = def.maxWFactor !== null ? Math.round(ftp * def.maxWFactor) : null;
    return {
      zone: z,
      name: def.name,
      min_watts: minW,
      max_watts: maxW,
      seconds_in_zone: 0,
      pct_time: 0,
      color: COGGAN_ZONE_COLORS[z - 1]
    };
  });
}

export const CyclingView: React.FC<CyclingViewProps> = ({
  data,
  selectedActivityId,
  onSelectActivityId
}) => {
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<ActivityFullDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [colorMode, setColorMode] = useState<MapColorMode>("power");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [lapsModalOpen, setLapsModalOpen] = useState(false);

  // Athlete profile calibration
  const athleteCycling = data?.athlete?.profile?.cycling;
  const athleteThresholds = data?.athlete?.profile?.thresholds;
  const weightKg = data?.athlete?.profile?.weight_kg ?? 73.0;

  const cyclingFtp = athleteCycling?.ftp_watts ?? athleteThresholds?.cycling_ftp_watts ?? 260;
  const cyclingFtpWkg = athleteCycling?.ftp_w_per_kg ?? athleteThresholds?.cycling_ftp_w_per_kg ?? +(cyclingFtp / weightKg).toFixed(2);
  const cyclingLthr = athleteCycling?.lthr_bpm ?? athleteThresholds?.lthr_bpm ?? 176;
  const cyclingMaxHr = athleteCycling?.max_hr_bpm ?? athleteThresholds?.max_hr_bpm ?? 196;

  // Filter cycling activities safely
  const cyclingActivities = useMemo(() => {
    return (data?.activities || []).filter((a) => {
      if (a.discipline === "cycling") return true;
      const t = (a.activity_type || "").toLowerCase();
      return (
        t.includes("cycl") ||
        t.includes("bike") ||
        t.includes("ride") ||
        t.includes("spin") ||
        t.includes("gravel")
      );
    });
  }, [data?.activities]);

  const activeId = useMemo(() => {
    if (selectedActivityId && cyclingActivities.some((a) => a.activity_id === selectedActivityId)) {
      return selectedActivityId;
    }
    return cyclingActivities[0]?.activity_id || "";
  }, [selectedActivityId, cyclingActivities]);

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
    if (!search.trim()) return cyclingActivities;
    const q = search.toLowerCase();
    return cyclingActivities.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.date.toLowerCase().includes(q) ||
        (a.activity_type && a.activity_type.toLowerCase().includes(q))
    );
  }, [cyclingActivities, search]);

  const currentSummary = useMemo(() => {
    return cyclingActivities.find((a) => a.activity_id === activeId) || null;
  }, [cyclingActivities, activeId]);

  // Telemetry indicators
  const hasPower = Boolean(
    detail?.avg_power ||
    detail?.cycling_metrics?.normalized_power_w ||
    (detail?.stream?.channels?.power_w && detail.stream.channels.power_w.some((p) => p !== null && p > 0))
  );

  const hasGps = hasValidGpsTrack(detail);

  // Core KPIs
  const np = detail?.cycling_metrics?.normalized_power_w ?? detail?.normalised_power ?? null;
  const ifactor = detail?.cycling_metrics?.intensity_factor ?? (np && cyclingFtp ? +(np / cyclingFtp).toFixed(2) : null);
  const ctss = detail?.cycling_metrics?.training_stress_score ?? detail?.loads?.c_tss ?? detail?.loads?.unified_tss ?? null;
  const vi = detail?.cycling_metrics?.variability_index ?? (np && detail?.avg_power && detail.avg_power > 0 ? +(np / detail.avg_power).toFixed(2) : null);
  const avgCadence = detail?.cycling_metrics?.avg_cadence_rpm ?? detail?.running_dynamics?.avg_cadence_spm ?? null;
  const avgSpeedKmh = detail?.cycling_metrics?.speed_kmh ?? (detail?.avg_speed_mps ? +(detail.avg_speed_mps * 3.6).toFixed(1) : null);
  const totalKj = detail?.cycling_metrics?.total_work_kj ?? detail?.total_work_kj ?? null;

  // Coggan 7-Zone Power Distribution Chart Options
  const cogganChartOption = useMemo(() => {
    const rawZones = detail?.cycling_metrics?.coggan_zones;
    let zones: CogganZone[] = [];

    if (Array.isArray(rawZones) && rawZones.length > 0) {
      zones = rawZones;
    } else if (athleteCycling?.power_zones && Array.isArray((athleteCycling.power_zones as any).zones)) {
      zones = (athleteCycling.power_zones as any).zones;
    } else {
      zones = buildFallbackCogganZones(cyclingFtp);
    }

    const zoneNames = zones.map((z) => `Z${z.zone} ${z.name}`);
    const pcts = zones.map((z) => {
      if (typeof z.pct_time === "number") return z.pct_time;
      if (typeof (z as any).pct === "number") return (z as any).pct;
      return 0;
    });

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: "rgba(12,15,22,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 },
        formatter: (params: any) => {
          if (!params || !params.length) return "";
          const idx = params[0].dataIndex;
          const z = zones[idx];
          if (!z) return "";
          const sec = z.seconds_in_zone ?? 0;
          const color = COGGAN_ZONE_COLORS[idx % COGGAN_ZONE_COLORS.length];
          const def = COGGAN_ZONE_DESCRIPTIONS[z.zone] || { adaptation: "" };
          return `<div style="font-weight:700;color:${color}">Z${z.zone}: ${z.name}</div>
            <div style="margin-top:4px;font-size:11px;color:${C.fgMuted}">
              Rango: <strong style="color:#fff">${z.min_watts} W - ${z.max_watts ? `${z.max_watts} W` : "+"}</strong>
            </div>
            <div style="font-size:11px;color:${C.fgMuted}">
              Tiempo: <strong style="color:#38bdf8">${formatDurationSec(sec)}</strong> (${z.pct_time ?? 0}%)
            </div>
            ${def.adaptation ? `<div style="margin-top:4px;font-size:10px;color:#94a3b8;max-width:240px">${def.adaptation}</div>` : ""}`;
        }
      },
      grid: { top: 12, right: 36, bottom: 20, left: 140 },
      xAxis: {
        type: "value",
        axisLabel: { color: C.fgMuted, fontSize: 10, formatter: "{value}%" },
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } }
      },
      yAxis: {
        type: "category",
        data: zoneNames,
        inverse: true,
        axisLabel: { color: C.fgSecondary, fontSize: 11 }
      },
      series: [
        {
          name: "% de Tiempo",
          type: "bar",
          barWidth: "55%",
          data: pcts.map((pct, idx) => ({
            value: pct,
            itemStyle: {
              color: COGGAN_ZONE_COLORS[idx % COGGAN_ZONE_COLORS.length],
              borderRadius: [0, 6, 6, 0]
            }
          })),
          label: {
            show: true,
            position: "right",
            formatter: "{c}%",
            color: C.fgMuted,
            fontSize: 10
          }
        }
      ]
    };
  }, [detail, athleteCycling, cyclingFtp]);

  // Mean Maximal Power (MMP) Power Duration Curve Chart Options
  const mmpChartOption = useMemo(() => {
    const sessionCurve: PowerDurationPoint[] =
      detail?.cycling_metrics?.power_duration_curve ||
      detail?.cycling_metrics?.power_duration_points ||
      [];

    const baselineRecords = athleteCycling?.power_duration_records;
    let baselineCurve: Array<{ duration_sec: number; label: string; watts: number; w_per_kg?: number }> = [];

    if (baselineRecords && Array.isArray((baselineRecords as any).curve)) {
      baselineCurve = (baselineRecords as any).curve;
    } else {
      baselineCurve = [
        { duration_sec: 5, label: "5s", watts: 850, w_per_kg: 11.64 },
        { duration_sec: 60, label: "1m", watts: 480, w_per_kg: 6.58 },
        { duration_sec: 300, label: "5m", watts: 310, w_per_kg: 4.25 },
        { duration_sec: 1200, label: "20m", watts: 270, w_per_kg: 3.70 },
        { duration_sec: 3600, label: "60m", watts: 260, w_per_kg: 3.56 }
      ];
    }

    const standardLabels = ["5s", "15s", "30s", "1m", "2m", "5m", "10m", "20m", "60m"];
    const standardDurations = [5, 15, 30, 60, 120, 300, 600, 1200, 3600];

    const sessionWattsMap = new Map<number, number>();
    sessionCurve.forEach((p) => {
      const dur = p.duration_s || p.duration_seconds || 0;
      if (dur > 0 && p.watts > 0) sessionWattsMap.set(dur, p.watts);
    });

    const baselineWattsMap = new Map<number, number>();
    baselineCurve.forEach((p) => {
      if (p.duration_sec > 0 && p.watts > 0) baselineWattsMap.set(p.duration_sec, p.watts);
    });

    const sessionData = standardDurations.map((d) => sessionWattsMap.get(d) ?? null);
    const baselineData = standardDurations.map((d) => baselineWattsMap.get(d) ?? null);

    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(12,15,22,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 },
        formatter: (params: any[]) => {
          if (!params || !params.length) return "";
          const durLabel = standardLabels[params[0].dataIndex];
          let html = `<div style="font-weight:700;margin-bottom:6px;color:#38bdf8">Duración: ${durLabel}</div>`;
          for (const p of params) {
            if (p.value === null || p.value === undefined) continue;
            const wkg = weightKg ? (p.value / weightKg).toFixed(2) : "";
            html += `<div style="display:flex;justify-content:space-between;gap:16px;margin-top:2px">
              <span style="color:${p.color}">${p.seriesName}:</span>
              <strong style="font-family:JetBrains Mono,monospace">${p.value} W ${wkg ? `(${wkg} W/kg)` : ""}</strong>
            </div>`;
          }
          return html;
        }
      },
      legend: {
        top: 0,
        textStyle: { color: C.fgMuted, fontSize: 11 },
        itemGap: 16
      },
      grid: { top: 36, right: 36, bottom: 28, left: 54 },
      xAxis: {
        type: "category",
        data: standardLabels,
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        name: "Potencia (W)",
        splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
        axisLabel: { color: C.neuro, fontSize: 10 }
      },
      series: [
        {
          name: "Sesión Actual",
          type: "line",
          smooth: true,
          data: sessionData,
          lineStyle: { color: C.accent, width: 2.2 },
          itemStyle: { color: C.accent },
          areaStyle: { color: "rgba(56,189,248,0.12)" },
          connectNulls: true
        },
        {
          name: "Récord Atleta (Baseline)",
          type: "line",
          smooth: true,
          data: baselineData,
          lineStyle: { color: C.threshold, width: 2, type: "dashed" },
          itemStyle: { color: C.threshold },
          connectNulls: true,
          markLine: {
            silent: true,
            symbol: ["none", "none"],
            data: [
              {
                yAxis: cyclingFtp,
                label: {
                  formatter: `FTP ${cyclingFtp} W`,
                  position: "insideEndTop",
                  color: C.threshold,
                  fontSize: 10
                },
                lineStyle: { color: C.threshold, type: "dotted", width: 1.5 }
              }
            ]
          }
        }
      ]
    };
  }, [detail, athleteCycling, cyclingFtp, weightKg]);

  // 1 Hz Multi-Channel Oscilloscope Option
  const oscilloscopeOption = useMemo(() => {
    const ch = detail?.stream?.channels;
    if (!ch || !ch.elapsed_s?.length) return null;

    const hasDistance = ch.distance_m && ch.distance_m.some((d) => d !== null && d > 0);
    const xLabels = ch.elapsed_s.map((s, idx) => {
      if (hasDistance && ch.distance_m[idx] !== null && (ch.distance_m[idx] as number) > 0) {
        return `${((ch.distance_m[idx] as number) / 1000).toFixed(2)} km`;
      }
      return formatDurationSec(s);
    });

    const rawCadence = (ch as any).cadence_rpm || ch.cadence_spm || [];
    const cadenceValues = rawCadence.map((c: any) => (c && c > 0 ? c : null));

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross", lineStyle: { color: C.accent, width: 1 } },
        backgroundColor: "rgba(12,15,22,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 11 },
        formatter: (params: any[]) => {
          if (!params || !params.length) return "";
          const idx = params[0].dataIndex;
          const distKm = ch.distance_m?.[idx] ? `${((ch.distance_m[idx] as number) / 1000).toFixed(2)} km` : "";
          const timeS = formatDurationSec(ch.elapsed_s[idx]);
          let html = `<div style="font-weight:700;margin-bottom:4px;color:#38bdf8">${distKm ? `${distKm} · ` : ""}${timeS}</div>`;
          for (const p of params) {
            if (p.value === null || p.value === undefined) continue;
            let formattedVal = `${p.value}`;
            if (p.seriesName.includes("Potencia")) formattedVal = `${p.value} W`;
            else if (p.seriesName.includes("Cadencia")) formattedVal = `${p.value} rpm`;
            else if (p.seriesName.includes("Pulso")) formattedVal = `${p.value} bpm`;
            else if (p.seriesName.includes("Altitud")) formattedVal = `${Math.round(p.value)} m`;

            html += `<div style="display:flex;justify-content:space-between;gap:14px;margin-top:2px">
              <span style="color:${p.color}">${p.seriesName}:</span>
              <strong style="font-family:JetBrains Mono,monospace">${formattedVal}</strong>
            </div>`;
          }
          return html;
        }
      },
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      dataZoom: [
        { type: "inside", xAxisIndex: [0, 1], start: 0, end: 100 },
        {
          type: "slider",
          xAxisIndex: [0, 1],
          height: 18,
          bottom: 4,
          borderColor: "rgba(255,255,255,0.08)",
          fillerColor: "rgba(56,189,248,0.15)",
          textStyle: { color: C.fgMuted, fontSize: 10 }
        }
      ],
      grid: [
        { left: 52, right: 48, top: "8%", height: "38%" },
        { left: 52, right: 48, top: "54%", height: "36%" }
      ],
      xAxis: [
        { type: "category", gridIndex: 0, data: xLabels, axisLabel: { show: false }, axisTick: { show: false } },
        { type: "category", gridIndex: 1, data: xLabels, axisLabel: { color: C.fgMuted, fontSize: 10 } }
      ],
      yAxis: [
        {
          type: "value",
          gridIndex: 0,
          name: "Potencia (W)",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.neuro, fontSize: 10 }
        },
        {
          type: "value",
          gridIndex: 0,
          name: "Cadencia (rpm)",
          position: "right",
          min: 40,
          max: 130,
          splitLine: { show: false },
          axisLabel: { color: C.recovery, fontSize: 10 }
        },
        {
          type: "value",
          gridIndex: 1,
          name: "Pulso (bpm)",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.strain, fontSize: 10 }
        },
        {
          type: "value",
          gridIndex: 1,
          name: "Altitud (m)",
          position: "right",
          splitLine: { show: false },
          axisLabel: { color: C.accent, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Potencia (W)",
          type: "line",
          xAxisIndex: 0,
          yAxisIndex: 0,
          showSymbol: false,
          smooth: 0.15,
          data: ch.power_w,
          lineStyle: { color: C.neuro, width: 1.8 },
          areaStyle: { color: "rgba(192,132,252,0.10)" },
          itemStyle: { color: C.neuro }
        },
        {
          name: "Cadencia (rpm)",
          type: "line",
          xAxisIndex: 0,
          yAxisIndex: 1,
          showSymbol: false,
          smooth: 0.2,
          data: cadenceValues,
          lineStyle: { color: C.recovery, width: 1.4 },
          itemStyle: { color: C.recovery }
        },
        {
          name: "Pulso (bpm)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 2,
          showSymbol: false,
          data: ch.hr_bpm,
          lineStyle: { color: C.strain, width: 1.8 },
          itemStyle: { color: C.strain }
        },
        {
          name: "Altitud (m)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 3,
          showSymbol: false,
          data: ch.elevation_m,
          lineStyle: { color: C.accent, width: 1.4 },
          areaStyle: { color: "rgba(56,189,248,0.08)" },
          itemStyle: { color: C.accent }
        }
      ]
    };
  }, [detail]);

  // Fallback Coggan reference table data
  const fallbackCogganTable = useMemo(() => {
    return buildFallbackCogganZones(cyclingFtp).map((z) => {
      const def = COGGAN_ZONE_DESCRIPTIONS[z.zone];
      const minWkg = (z.min_watts / weightKg).toFixed(2);
      const maxWkg = z.max_watts ? (z.max_watts / weightKg).toFixed(2) : "+";
      return {
        ...z,
        rangePct: def.rangePct,
        adaptation: def.adaptation,
        wkgRange: `${minWkg} - ${maxWkg} W/kg`
      };
    });
  }, [cyclingFtp, weightKg]);

  return (
    <div className="space-y-6">
      {/* SECTION 1: HERO HEADER & CYCLING FTP BANNER */}
      <Card variant="hero" padding="md" className="relative overflow-hidden">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 shadow-inner">
              <Bike className="h-6 w-6" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-fg sm:text-3xl">
                  Observatorio de Ciclismo & Potencia Coggan
                </h1>
                <StatusPill tone="threshold" icon={Zap}>
                  FTP {cyclingFtp} W · {cyclingFtpWkg} W/kg
                </StatusPill>
              </div>
              <p className="mt-1 text-xs text-fg-muted sm:text-sm">
                Cinemática de potencia, zonas Dr. Andrew Coggan, curva de potencia-duración MMP y carga cTSS
              </p>
            </div>
          </div>

          {/* Profile Calibrated Badges */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">FTP Calibrado</div>
              <div className="font-mono-num text-sm font-bold text-amber-300">
                {cyclingFtp} <span className="text-xs font-normal text-fg-muted">W ({cyclingFtpWkg} W/kg)</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">LTHR Ciclismo</div>
              <div className="font-mono-num text-sm font-bold text-rose-300">
                {cyclingLthr} <span className="text-xs font-normal text-fg-muted">bpm</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">FC Máx Ciclismo</div>
              <div className="font-mono-num text-sm font-bold text-purple-300">
                {cyclingMaxHr} <span className="text-xs font-normal text-fg-muted">bpm</span>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-surface-1/60 px-3.5 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-muted">Sesiones</div>
              <div className="font-mono-num text-sm font-bold text-sky-300">
                {cyclingActivities.length}
              </div>
            </div>
          </div>
        </div>

        {/* Activity Selector Strip (when cycling activities exist) */}
        {cyclingActivities.length > 0 && (
          <div className="mt-5 border-t border-line/60 pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                  Seleccionar Sesión:
                </span>
                <span className="text-xs text-fg-secondary font-mono-num">
                  ({filteredActivities.length} de {cyclingActivities.length})
                </span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-fg-muted" />
                <input
                  type="text"
                  placeholder="Buscar por nombre, fecha..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-1 px-8 py-1.5 text-xs text-fg placeholder:text-fg-muted focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1 scrollbar-thin">
              {filteredActivities.map((act) => {
                const isSelected = act.activity_id === activeId;
                const actWatts = act.cycling_metrics?.normalized_power_w ?? act.cycling_metrics?.avg_power_w;
                const actTss = act.loads?.c_tss ?? act.loads?.unified_tss;
                return (
                  <button
                    key={act.activity_id}
                    onClick={() => onSelectActivityId?.(act.activity_id)}
                    className={`flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-amber-400/60 bg-amber-500/10 text-fg shadow-sm"
                        : "border-line bg-surface-1/50 text-fg-secondary hover:border-line-strong hover:bg-surface-1 hover:text-fg"
                    }`}
                  >
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${isSelected ? "bg-amber-400/20 text-amber-300" : "bg-white/[0.04] text-fg-muted"}`}>
                      <Bike className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">
                        {act.name || formatSportLabel(act.activity_type)}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-fg-muted font-mono-num">
                        <span>{formatDateEs(act.date)}</span>
                        <span>·</span>
                        <span>{act.distance_km.toFixed(1)} km</span>
                        {actWatts ? (
                          <>
                            <span>·</span>
                            <span className="text-amber-300 font-semibold">{actWatts} W</span>
                          </>
                        ) : null}
                        {actTss ? (
                          <>
                            <span>·</span>
                            <span className="text-sky-300">{actTss} TSS</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      {/* BRANCH A: RESILIENT EMPTY STATE HUB (when 0 cycling activities exist) */}
      {cyclingActivities.length === 0 && (
        <div className="space-y-6">
          <Card variant="default" padding="md" className="border-amber-500/20 bg-amber-500/[0.03]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                  <Info className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-fg">
                      Catálogo Local sin Sesiones de Ciclismo Registradas
                    </h3>
                    <StatusPill tone="threshold">0 Actividades</StatusPill>
                  </div>
                  <p className="mt-1 text-xs text-fg-secondary leading-relaxed max-w-2xl">
                    No se han detectado actividades con disciplina de ciclismo en la base de datos local.
                    A continuación se presenta el perfil fisiológico calibrado del atleta (FTP {cyclingFtp} W),
                    la tabla de referencia de las 7 Zonas de Coggan y la curva de potencia-duración récord.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 rounded-xl border border-line bg-surface-1 px-3 py-2 text-xs text-fg-muted">
                <span className="font-mono text-[11px] text-amber-300">node scripts/sync-incremental.mjs</span>
              </div>
            </div>
          </Card>

          {/* Reference Coggan 7-Zone Table & Baseline MMP Curve in 2-Column Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Coggan 7-Zone Reference Table (7 cols) */}
            <div className="lg:col-span-7">
              <Card variant="default" padding="md" className="h-full">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-fg">
                      Zonas de Potencia Dr. Andrew Coggan (FTP {cyclingFtp} W)
                    </h3>
                  </div>
                  <StatusPill tone="accent">Modelo 7 Zonas</StatusPill>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                        <th className="pb-2">Zona</th>
                        <th className="pb-2">Rango (% FTP)</th>
                        <th className="pb-2">Potencia (W)</th>
                        <th className="pb-2">Vatios/kg</th>
                        <th className="pb-2">Adaptación Fisiológica</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/40">
                      {fallbackCogganTable.map((z) => (
                        <tr key={z.zone} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 font-semibold" style={{ color: z.color }}>
                            Z{z.zone} {z.name}
                          </td>
                          <td className="py-2.5 font-mono-num text-fg-secondary">
                            {z.rangePct}
                          </td>
                          <td className="py-2.5 font-mono-num font-bold text-fg">
                            {z.min_watts} - {z.max_watts ? `${z.max_watts} W` : "+ W"}
                          </td>
                          <td className="py-2.5 font-mono-num text-fg-muted">
                            {z.wkgRange}
                          </td>
                          <td className="py-2.5 text-fg-secondary text-[11px] leading-tight">
                            {z.adaptation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Baseline MMP Curve Chart (5 cols) */}
            <div className="lg:col-span-5">
              <Card variant="default" padding="md" className="h-full">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-fg">
                      Curva Potencia-Duración Récord (Atleta)
                    </h3>
                  </div>
                  <StatusPill tone="threshold">MMP Benchmark</StatusPill>
                </div>
                <div className="mt-4">
                  <EChartBox
                    option={mmpChartOption}
                    height={320}
                    title="MMP Benchmark Atleta"
                    subtitle="5s, 1m, 5m, 20m y 60m calibrados"
                  />
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* BRANCH B: ACTIVE OBSERVATORY (when cycling activities exist) */}
      {cyclingActivities.length > 0 && (
        <div className="space-y-6">
          {/* Missing Power Meter Warning Banner (if HR-only session) */}
          {!hasPower && (
            <Card variant="default" padding="sm" className="border-amber-500/20 bg-amber-500/[0.04]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Sesión sin potenciómetro directo. La carga se calcula mediante modelo metabólico TRIMP / hrTSS ({ctss ?? "—"}).
                  </span>
                </div>
                <StatusPill tone="threshold">hrTSS Activo</StatusPill>
              </div>
            </Card>
          )}

          {/* SECTION 2: CORE POWER KPIS STRIP (7 StatTiles) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <StatTile
              label="Potencia Normalizada (NP)"
              value={np ? `${Math.round(np)}` : "—"}
              unit={np ? "W" : ""}
              subtitle={np && cyclingFtp ? `${Math.round((np / cyclingFtp) * 100)}% FTP` : "hrTSS"}
              tone="threshold"
              icon={Zap}
            />
            <StatTile
              label="Factor Intensidad (IF)"
              value={ifactor ? ifactor.toFixed(2) : "—"}
              subtitle={ifactor && ifactor >= 1.05 ? "Supramáximo" : ifactor && ifactor >= 0.85 ? "Tempo / Umbral" : "Aeróbico"}
              tone="accent"
              icon={Gauge}
            />
            <StatTile
              label="Carga Ciclista (cTSS)"
              value={ctss ? Math.round(ctss) : "—"}
              unit="TSS"
              subtitle={hasPower ? "Coggan cTSS" : "hrTSS Fisiológico"}
              tone="chronic"
              icon={TrendingUp}
            />
            <StatTile
              label="Variabilidad (VI)"
              value={vi ? vi.toFixed(2) : "—"}
              subtitle={vi && vi <= 1.05 ? "Contrarreloj / Rodillo" : "Ruta / Cambios ritmo"}
              tone="neutral"
              icon={Activity}
            />
            <StatTile
              label="Cadencia Media"
              value={avgCadence ? Math.round(avgCadence) : "—"}
              unit="rpm"
              subtitle={avgCadence && avgCadence >= 85 ? "Óptima" : "Baja cadencia"}
              tone="recovery"
              icon={Clock}
            />
            <StatTile
              label="Velocidad Media"
              value={avgSpeedKmh ? avgSpeedKmh.toFixed(1) : "—"}
              unit="km/h"
              subtitle={currentSummary ? `${currentSummary.distance_km.toFixed(1)} km` : ""}
              tone="accent"
              icon={Compass}
            />
            <StatTile
              label="Trabajo Mecánico"
              value={totalKj ? Math.round(totalKj) : "—"}
              unit="kJ"
              subtitle={totalKj ? `~${Math.round(totalKj * 1.05)} kcal quemadas` : ""}
              tone="strain"
              icon={Flame}
            />
          </div>

          {/* SECTION 3: SCIENTIFIC POWER ANALYTICS (2-Column Grid) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Coggan 7-Zone Power Distribution Chart (5 cols) */}
            <div className="lg:col-span-5">
              <Card variant="default" padding="md" className="h-full">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-fg">
                      Distribución por Zonas Coggan
                    </h3>
                  </div>
                  <StatusPill tone="threshold">7 Zonas</StatusPill>
                </div>
                <div className="mt-4">
                  <EChartBox
                    option={cogganChartOption}
                    height={320}
                    title="Distribución de Tiempo en Zonas"
                    subtitle="Z1 a Z7 de potencia respecto al FTP"
                  />
                </div>
              </Card>
            </div>

            {/* Mean Maximal Power (MMP) Power Duration Curve (7 cols) */}
            <div className="lg:col-span-7">
              <Card variant="default" padding="md" className="h-full">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-fg">
                      Curva de Potencia-Duración (MMP vs Baseline)
                    </h3>
                  </div>
                  <StatusPill tone="accent">Power-Duration</StatusPill>
                </div>
                <div className="mt-4">
                  <EChartBox
                    option={mmpChartOption}
                    height={320}
                    title="MMP Sesión vs Récord Atleta"
                    subtitle="Potencia máxima sostenible de 5s a 60m"
                  />
                </div>
              </Card>
            </div>
          </div>

          {/* SECTION 4: 1 HZ MULTI-CHANNEL OSCILLOSCOPE & INTERACTIVE RUN MAP */}
          {(hasGps || oscilloscopeOption) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Map Column (only rendered when valid GPS exists) */}
              {hasGps && detail && (
                <div className="lg:col-span-5">
                  <Card variant="default" padding="md" className="h-full">
                    <div className="flex items-center justify-between border-b border-line pb-3">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-sky-400" />
                        <h3 className="text-sm font-bold text-fg">
                          Ruta & Gradiente Telemetría
                        </h3>
                      </div>
                      <SegmentedControl
                        options={[
                          { value: "power", label: "Potencia" },
                          { value: "cadence", label: "Cadencia" },
                          { value: "hr", label: "Pulso" },
                          { value: "elevation", label: "Altitud" }
                        ]}
                        ariaLabel="Modo de color de mapa para ciclismo"
                        value={colorMode}
                        onChange={(m) => setColorMode(m)}
                      />
                    </div>

                    <div className="mt-4">
                      <InteractiveRunMap
                        activity={detail}
                        colorMode={colorMode}
                        onColorModeChange={setColorMode}
                        hoverSampleIndex={hoverIdx}
                        height={360}
                        expandable
                      />
                    </div>
                  </Card>
                </div>
              )}

              {/* Synchronized 1Hz Multi-Channel Oscilloscope */}
              {oscilloscopeOption && (
                <div className={hasGps ? "lg:col-span-7" : "lg:col-span-12"}>
                  <Card variant="default" padding="md" className="h-full">
                    <div className="flex items-center justify-between border-b border-line pb-3">
                      <div className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-purple-400" />
                        <h3 className="text-sm font-bold text-fg">
                          Osciloscopio Multicanal 1 Hz Sincronizado
                        </h3>
                      </div>
                      <StatusPill tone="neuro">Potencia · Cadencia · Pulso · Altitud</StatusPill>
                    </div>

                    <div className="mt-4">
                      <EChartBox
                        option={oscilloscopeOption}
                        height={360}
                        title="Flujo Multicanal 1 Hz"
                        subtitle="Potencia + Cadencia (arriba) y Pulso + Altitud (abajo)"
                        onAxisHoverIndex={(idx) => setHoverIdx(idx)}
                        expandable
                      />
                    </div>
                  </Card>
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: LAPS & SPLITS TABLE */}
          {detail?.splits && detail.splits.length > 0 && (
            <Card variant="default" padding="md">
              <div className="flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-fg">
                    Desglose de Parciales y Vueltas ({detail.splits.length} splits)
                  </h3>
                </div>
                <button
                  onClick={() => setLapsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-1 px-3 py-1.5 text-xs font-semibold text-fg-secondary hover:border-line-strong hover:text-fg transition cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Ampliar Tabla</span>
                </button>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs font-mono-num">
                  <thead>
                    <tr className="border-b border-line text-[11px] font-semibold text-fg-muted">
                      <th className="pb-2">Vuelta</th>
                      <th className="pb-2">Distancia</th>
                      <th className="pb-2">Tiempo</th>
                      <th className="pb-2">Velocidad</th>
                      <th className="pb-2">Potencia Media</th>
                      <th className="pb-2">Potencia Norm.</th>
                      <th className="pb-2">FC Media</th>
                      <th className="pb-2">Cadencia</th>
                      <th className="pb-2">Desnivel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/40">
                    {detail.splits.map((s) => {
                      const km = (s.distance_meters / 1000).toFixed(2);
                      const speedKmh = s.avg_speed_mps ? (s.avg_speed_mps * 3.6).toFixed(1) : "—";
                      return (
                        <tr key={s.split_index} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 font-bold text-fg">#{s.split_index}</td>
                          <td className="py-2.5 text-fg-secondary">{km} km</td>
                          <td className="py-2.5 text-fg-secondary">{formatDurationSec(s.duration_seconds)}</td>
                          <td className="py-2.5 text-sky-300 font-semibold">{speedKmh} km/h</td>
                          <td className="py-2.5 font-bold text-amber-300">{s.avg_power ? `${Math.round(s.avg_power)} W` : "—"}</td>
                          <td className="py-2.5 text-amber-400">{s.normalised_power ? `${Math.round(s.normalised_power)} W` : "—"}</td>
                          <td className="py-2.5 text-rose-300">{s.avg_heart_rate ? `${Math.round(s.avg_heart_rate)} bpm` : "—"}</td>
                          <td className="py-2.5 text-emerald-300">{s.avg_cadence_spm ? `${Math.round(s.avg_cadence_spm)} rpm` : "—"}</td>
                          <td className="py-2.5 text-fg-muted">+{Math.round(s.elevation_gain_meters)} m</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Fullscreen Modal for Laps */}
          {detail?.splits && (
            <FullscreenModal
              open={lapsModalOpen}
              onClose={() => setLapsModalOpen(false)}
              title="Desglose Completo de Parciales de Ciclismo"
              subtitle={`${detail.name || "Sesión de Ciclismo"} · ${formatDateEs(detail.start_time)}`}
            >
              <div className="overflow-x-auto p-4">
                <table className="w-full text-left text-sm font-mono-num">
                  <thead>
                    <tr className="border-b border-line text-xs font-semibold text-fg-muted">
                      <th className="pb-3">Vuelta</th>
                      <th className="pb-3">Distancia (km)</th>
                      <th className="pb-3">Tiempo</th>
                      <th className="pb-3">Velocidad (km/h)</th>
                      <th className="pb-3">Potencia Media (W)</th>
                      <th className="pb-3">NP (W)</th>
                      <th className="pb-3">FC Media (bpm)</th>
                      <th className="pb-3">Cadencia (rpm)</th>
                      <th className="pb-3">Desnivel (+m)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/40">
                    {detail.splits.map((s) => (
                      <tr key={s.split_index} className="hover:bg-white/[0.02]">
                        <td className="py-3 font-bold text-fg">#{s.split_index}</td>
                        <td className="py-3 text-fg-secondary">{(s.distance_meters / 1000).toFixed(2)}</td>
                        <td className="py-3 text-fg-secondary">{formatDurationSec(s.duration_seconds)}</td>
                        <td className="py-3 text-sky-300 font-semibold">{s.avg_speed_mps ? (s.avg_speed_mps * 3.6).toFixed(1) : "—"}</td>
                        <td className="py-3 font-bold text-amber-300">{s.avg_power ? `${Math.round(s.avg_power)}` : "—"}</td>
                        <td className="py-3 text-amber-400">{s.normalised_power ? `${Math.round(s.normalised_power)}` : "—"}</td>
                        <td className="py-3 text-rose-300">{s.avg_heart_rate ? `${Math.round(s.avg_heart_rate)}` : "—"}</td>
                        <td className="py-3 text-emerald-300">{s.avg_cadence_spm ? `${Math.round(s.avg_cadence_spm)}` : "—"}</td>
                        <td className="py-3 text-fg-muted">+{Math.round(s.elevation_gain_meters)}</td>
                      </tr>
                    ))}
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

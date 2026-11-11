import React, { useEffect, useMemo, useState } from "react";
import {
  CloudSun,
  Compass,
  Cpu,
  Flame,
  Gauge,
  Maximize2,
  Search,
  Timer,
  Zap
} from "lucide-react";
import { ActivityFullDetail, BootstrapPayload, ViewId } from "../types/telemetry";
import { formatDateEs, formatDurationSec, formatSecToPace, formatSportLabel } from "../lib/formatters";
import { InteractiveRunMap, MapColorMode } from "../components/InteractiveRunMap";
import { hasValidGpsTrack } from "../lib/geo-utils";
import { EChartBox } from "../components/EChartBox";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";
import { DisciplineSelector } from "../components/DisciplineSelector";
import { DisciplineFilter, matchesDiscipline, resolveDiscipline } from "../lib/discipline";
import { Card, Skeleton, StatTile, StatusPill } from "../ui";

interface TelemetryLabViewProps {
  data: BootstrapPayload;
  selectedActivityId: string | null;
  onSelectActivityId: (id: string) => void;
  onNavigate?: (view: ViewId) => void;
}

export const TelemetryLabView: React.FC<TelemetryLabViewProps> = ({
  data,
  selectedActivityId,
  onSelectActivityId,
  onNavigate
}) => {
  const [search, setSearch] = useState("");
  const [sportFilter, setSportFilter] = useState<DisciplineFilter>("running");
  const [detail, setDetail] = useState<ActivityFullDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [colorMode, setColorMode] = useState<MapColorMode>("pace");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [splitTab, setSplitTab] = useState<"km" | "typed">("km");
  const [splitsModalOpen, setSplitsModalOpen] = useState(false);

  const activeId = useMemo(() => {
    if (selectedActivityId) return selectedActivityId;
    const firstRun = data.activities.find((a) => matchesDiscipline(a, sportFilter) && a.distance_km > 0.5);
    return firstRun?.activity_id || data.activities[0]?.activity_id || "";
  }, [selectedActivityId, data.activities, sportFilter]);

  useEffect(() => {
    if (!activeId) return;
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
    return data.activities.filter((a) => {
      if (!matchesDiscipline(a, sportFilter)) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (a.name || "").toLowerCase().includes(q) || (a.date || "").includes(q);
    });
  }, [data.activities, sportFilter, search]);

  // Multi-channel synchronized 1Hz Oscilloscope Option
  const streamChartOption = useMemo(() => {
    const ch = detail?.stream?.channels;
    if (!ch || !ch.elapsed_s?.length) return null;

    const xLabels = ch.distance_m.map((d, idx) =>
      d !== null && d > 0 ? `${(d / 1000).toFixed(2)} km` : `${Math.round((ch.elapsed_s[idx] || 0) / 60)}m`
    );

    return {
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross", lineStyle: { color: C.accent, width: 1 } },
        backgroundColor: "rgba(12,13,18,0.95)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 11 },
        formatter: (params: Array<{ seriesName: string; value: number | null; color: string; dataIndex: number }>) => {
          if (!params.length) return "";
          const idx = params[0].dataIndex;
          const distKm = ch.distance_m[idx] ? `${(ch.distance_m[idx]! / 1000).toFixed(2)} km` : "";
          const timeS = formatDurationSec(ch.elapsed_s[idx]);
          let html = `<div style="font-weight:700;margin-bottom:4px;color:#38bdf8">${distKm} · ${timeS}</div>`;
          for (const p of params) {
            if (p.value === null || p.value === undefined) continue;
            const formattedVal = p.seriesName.includes("Ritmo")
              ? formatSecToPace(p.value, true)
              : p.seriesName.includes("D'")
              ? `${p.value} m`
              : `${p.value}`;
            html += `<div style="display:flex;justify-content:space-between;gap:14px">
              <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color};margin-right:6px"></span>${p.seriesName}</span>
              <strong style="font-family:JetBrains Mono,monospace">${formattedVal}</strong>
            </div>`;
          }
          return html;
        }
      },
      axisPointer: { link: [{ xAxisIndex: "all" }] },
      dataZoom: [
        { type: "inside", xAxisIndex: [0, 1, 2], start: 0, end: 100 },
        {
          type: "slider",
          xAxisIndex: [0, 1, 2],
          height: 18,
          bottom: 4,
          borderColor: "rgba(255,255,255,0.08)",
          fillerColor: "rgba(56,189,248,0.15)",
          textStyle: { color: C.fgMuted, fontSize: 10 }
        }
      ],
      grid: [
        { left: 48, right: 46, top: "6%", height: "22%" },
        { left: 48, right: 46, top: "38%", height: "22%" },
        { left: 48, right: 46, top: "70%", height: "20%" }
      ],
      xAxis: [
        { type: "category", gridIndex: 0, data: xLabels, axisLabel: { show: false }, axisTick: { show: false } },
        { type: "category", gridIndex: 1, data: xLabels, axisLabel: { show: false }, axisTick: { show: false } },
        {
          type: "category",
          gridIndex: 2,
          data: xLabels,
          axisLabel: { color: C.fgMuted, fontSize: 10 }
        }
      ],
      yAxis: [
        {
          type: "value",
          gridIndex: 0,
          name: "FC / GAP",
          inverse: false,
          min: "dataMin",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.strain, fontSize: 10 }
        },
        {
          type: "value",
          gridIndex: 0,
          position: "right",
          inverse: true,
          min: 180,
          max: 520,
          splitLine: { show: false },
          axisLabel: {
            color: C.accent,
            fontSize: 10,
            formatter: (v: number) => formatSecToPace(v)
          }
        },
        {
          type: "value",
          gridIndex: 1,
          name: "Potencia (W) / GCT (ms)",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.neuro, fontSize: 10 }
        },
        {
          type: "value",
          gridIndex: 2,
          name: "Reserva D' (m)",
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.recovery, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "FC (bpm)",
          type: "line",
          xAxisIndex: 0,
          yAxisIndex: 0,
          showSymbol: false,
          data: ch.hr_bpm,
          lineStyle: { color: C.strain, width: 1.8 },
          itemStyle: { color: C.strain }
        },
        {
          name: "Ritmo GAP (min/km)",
          type: "line",
          xAxisIndex: 0,
          yAxisIndex: 1,
          showSymbol: false,
          smooth: 0.2,
          data: ch.gap_pace_sec_km?.map((v) => (v && v < 540 ? v : null)),
          lineStyle: { color: C.accent, width: 1.8 },
          itemStyle: { color: C.accent }
        },
        {
          name: "Potencia (W)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 2,
          showSymbol: false,
          smooth: 0.15,
          data: ch.power_w,
          lineStyle: { color: C.neuro, width: 1.6 },
          areaStyle: { color: "rgba(192,132,252,0.10)" },
          itemStyle: { color: C.neuro }
        },
        {
          name: "Tiempo Contacto GCT (ms)",
          type: "line",
          xAxisIndex: 1,
          yAxisIndex: 2,
          showSymbol: false,
          data: ch.gct_ms,
          lineStyle: { color: C.threshold, width: 1.3, type: "dashed" },
          itemStyle: { color: C.threshold }
        },
        {
          name: "Tanque Anaeróbico Skiba D'bal",
          type: "line",
          xAxisIndex: 2,
          yAxisIndex: 3,
          showSymbol: false,
          data: ch.d_prime_bal_m,
          lineStyle: { color: C.recovery, width: 2 },
          areaStyle: { color: "rgba(52,211,153,0.12)" },
          itemStyle: { color: C.recovery }
        }
      ]
    };
  }, [detail]);

  // Work-Quartiles Durability Chart
  const quartilesOption = useMemo(() => {
    const qs = detail?.analytics?.work_quartiles || [];
    if (qs.length === 0) return null;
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
      grid: { top: 34, right: 44, bottom: 26, left: 44 },
      xAxis: {
        type: "category",
        data: qs.map((q) => `${q.quartile} (${q.work_range_kj})`),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: [
        {
          type: "value",
          name: "EF GAP",
          min: (val: { min: number }) => Math.max(0, Number((val.min * 0.92).toFixed(2))),
          splitLine: { lineStyle: { color: "rgba(255,255,255,0.06)" } },
          axisLabel: { color: C.accent, fontSize: 10 }
        },
        {
          type: "value",
          name: "k_leg (kN/m)",
          min: (val: { min: number }) => Math.max(0, Number((val.min * 0.9).toFixed(1))),
          splitLine: { show: false },
          axisLabel: { color: C.recovery, fontSize: 10 }
        }
      ],
      series: [
        {
          name: "Eficiencia Aeróbica GAP (m/latido)",
          type: "bar",
          barWidth: "36%",
          data: qs.map((q) => q.ef_gap),
          itemStyle: { color: C.accent, borderRadius: [8, 8, 0, 0] }
        },
        {
          name: "Rigidez Reactiva k_leg (kN/m)",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 8,
          data: qs.map((q) => q.avg_k_leg_kn_m),
          lineStyle: { color: C.recovery, width: 2.5 },
          itemStyle: { color: C.recovery }
        }
      ]
    };
  }, [detail]);

  const sm = detail?.analytics?.spring_mass;
  const pm = detail?.analytics?.power_metrics;
  const th = detail?.analytics?.thermal;

  const renderSplitsTable = (fullHeight = false) => {
    if (!detail) return null;
    return (
      <div className={fullHeight ? "overflow-x-auto" : "max-h-72 overflow-y-auto"}>
        {splitTab === "km" ? (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-surface-2 text-eyebrow uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2.5 px-2.5">#</th>
                <th className="py-2.5 px-2.5">Dist</th>
                <th className="py-2.5 px-2.5">Ritmo</th>
                <th className="py-2.5 px-2.5">GAP</th>
                <th className="py-2.5 px-2.5">FC</th>
                <th className="py-2.5 px-2.5">Watts</th>
                <th className="py-2.5 px-2.5">GCT</th>
                <th className="py-2.5 px-2.5">Cadencia</th>
                <th className="py-2.5 px-2.5">Desnivel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono-num">
              {(detail.splits || []).map((sp) => (
                <tr key={sp.split_index} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-2.5 text-slate-400">{sp.split_index}</td>
                  <td className="py-2.5 px-2.5 text-slate-200">{(sp.distance_meters / 1000).toFixed(2)}k</td>
                  <td className="py-2.5 px-2.5 font-semibold text-sky-300">{sp.pace_min_km || "—"}</td>
                  <td className="py-2.5 px-2.5 text-emerald-300">{sp.gap_pace_min_km || sp.pace_min_km || "—"}</td>
                  <td className="py-2.5 px-2.5 text-rose-300">{sp.avg_heart_rate ? Math.round(sp.avg_heart_rate) : "—"}</td>
                  <td className="py-2.5 px-2.5 text-violet-300">{sp.avg_power ? `${Math.round(sp.avg_power)}W` : "—"}</td>
                  <td className="py-2.5 px-2.5 text-amber-300">{sp.avg_gct_ms ? `${Math.round(sp.avg_gct_ms)}ms` : "—"}</td>
                  <td className="py-2.5 px-2.5 text-slate-300">{sp.avg_cadence_spm ? `${Math.round(sp.avg_cadence_spm)}` : "—"}</td>
                  <td className="py-2.5 px-2.5 text-slate-400">
                    +{Math.round(sp.elevation_gain_meters || 0)}/-{Math.round(sp.elevation_loss_meters || 0)}m
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-surface-2 text-eyebrow uppercase tracking-wider text-slate-400">
              <tr>
                <th className="py-2.5 px-2.5">#</th>
                <th className="py-2.5 px-2.5">Fase</th>
                <th className="py-2.5 px-2.5">Dist</th>
                <th className="py-2.5 px-2.5">Ritmo</th>
                <th className="py-2.5 px-2.5">FC</th>
                <th className="py-2.5 px-2.5">Watts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono-num">
              {(detail.typed_splits || []).map((ts) => (
                <tr key={ts.index} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-2.5 text-slate-400">{ts.index}</td>
                  <td className="py-2.5 px-2.5 font-sans font-semibold text-white">{ts.type}</td>
                  <td className="py-2.5 px-2.5">{ts.distance_meters ? `${(ts.distance_meters / 1000).toFixed(2)}k` : "—"}</td>
                  <td className="py-2.5 px-2.5 text-sky-300">{ts.pace_min_km || "—"}</td>
                  <td className="py-2.5 px-2.5 text-rose-300">{ts.avg_hr ? Math.round(ts.avg_hr) : "—"}</td>
                  <td className="py-2.5 px-2.5 text-violet-300">{ts.avg_power ? `${Math.round(ts.avg_power)}W` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
      {/* Left Sidebar: Clean Activity Catalog */}
      <Card padding="md" className="xl:col-span-3 flex flex-col max-h-[920px]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-secondary">
            Sesiones ({filteredActivities.length})
          </h2>
          <DisciplineSelector value={sportFilter} onChange={setSportFilter} />
        </div>

        <div className="relative mt-3.5">
          <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-fg-subtle" aria-hidden />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar carrera o fecha..."
            aria-label="Filtrar sesiones por nombre o fecha"
            className="w-full rounded-2xl border border-line bg-white/[0.03] py-2 pl-9 pr-3 text-xs text-fg placeholder:text-fg-subtle focus:border-sky-400/50 focus:outline-none"
          />
        </div>

        <div className="mt-3.5 flex-1 space-y-2 overflow-y-auto pr-1">
          {filteredActivities.map((act) => {
            const active = act.activity_id === activeId;
            return (
              <button
                key={act.activity_id}
                onClick={() => onSelectActivityId(act.activity_id)}
                className={`w-full rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? "border-sky-400/50 bg-sky-400/10 shadow-sm"
                    : "border-line bg-white/[0.02] hover:border-line-strong hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="truncate text-xs font-semibold text-fg">{act.name}</div>
                  {act.has_stream && <StatusPill tone="recovery">1Hz</StatusPill>}
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-fg-muted">
                  <span>{formatDateEs(act.date, true)}</span>
                  <span className="font-mono-num font-semibold text-sky-300">
                    {act.distance_km > 0 ? `${act.distance_km.toFixed(2)} km` : `${act.duration_min} min`}
                  </span>
                </div>
                {act.avg_pace && (
                  <div className="mt-1 flex items-center justify-between font-mono-num text-xs text-fg-subtle">
                    <span>{act.avg_pace}</span>
                    <span>{act.avg_heart_rate ? `${act.avg_heart_rate} bpm` : ""}</span>
                    <span>{act.loads?.unified_tss ? `${act.loads.unified_tss} TSS` : ""}</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main Telemetry Workspace */}
      <div className="space-y-7 xl:col-span-9">
        {loading || !detail ? (
          <div className="space-y-6" role="status" aria-live="polite">
            <Card variant="hero" padding="lg" className="space-y-5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-8 w-80" />
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-2xl" />
                ))}
              </div>
            </Card>
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
              <Skeleton className="h-[430px] rounded-3xl lg:col-span-5" />
              <Skeleton className="h-[430px] rounded-3xl lg:col-span-7" />
            </div>
          </div>
        ) : (
          <>
            {/* Apple-Clean Session Hero Banner (4 Spacious Pillars using StatTile) */}
            <Card variant="hero" padding="lg">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
                    <Compass className="h-3.5 w-3.5" aria-hidden />
                    {formatSportLabel(detail.activity_type)} · {detail.start_time}
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                    {detail.name}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {onNavigate && resolveDiscipline(detail) === "cycling" && (
                    <button
                      type="button"
                      onClick={() => onNavigate("cycling")}
                      className="rounded-full bg-fg px-4 py-2 text-xs font-bold text-canvas transition hover:opacity-90 cursor-pointer"
                    >
                      Abrir en Laboratorio de Ciclismo →
                    </button>
                  )}
                  {onNavigate && resolveDiscipline(detail) === "swimming" && (
                    <button
                      type="button"
                      onClick={() => onNavigate("swimming")}
                      className="rounded-full bg-fg px-4 py-2 text-xs font-bold text-canvas transition hover:opacity-90 cursor-pointer"
                    >
                      Abrir en Laboratorio de Natación →
                    </button>
                  )}
                  {th && (
                    <div className="flex items-center gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/10 px-4 py-2.5 text-xs">
                      <CloudSun className="h-4 w-4 text-amber-300" aria-hidden />
                      <div>
                        <div className="font-mono-num font-semibold text-fg">
                          {th.temp_c}°C · Rocío {th.dew_point_c}°C · HR {th.humidity_pct ?? "—"}%
                        </div>
                        <div className="text-xs text-amber-200/90">
                          {th.stress_band}{" "}
                          {th.ideal_12c_pace_min_km ? `(Equiv. 12°C: ${th.ideal_12c_pace_min_km})` : ""}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatTile
                  label="Distancia & Duración"
                  value={
                    resolveDiscipline(detail) === "swimming"
                      ? `${Math.round(detail.distance_meters || (detail.distance_km || 0) * 1000)}`
                      : Number(detail.distance_km ?? (detail.distance_meters || 0) / 1000).toFixed(2)
                  }
                  unit={resolveDiscipline(detail) === "swimming" ? "m" : "km"}
                  subtitle={`Tiempo: ${formatDurationSec(detail.duration_seconds)}`}
                  tone="accent"
                />
                {resolveDiscipline(detail) === "cycling" ? (
                  <StatTile
                    label="Velocidad & Cadencia"
                    value={
                      detail.cycling_metrics?.speed_kmh
                        ? `${detail.cycling_metrics.speed_kmh.toFixed(1)}`
                        : detail.avg_speed_mps
                        ? `${(detail.avg_speed_mps * 3.6).toFixed(1)}`
                        : "—"
                    }
                    unit="km/h"
                    subtitle={`Cadencia: ${detail.cycling_metrics?.avg_cadence_rpm ?? "—"} rpm · IF ${
                      detail.cycling_metrics?.intensity_factor?.toFixed(2) ?? "—"
                    }`}
                    tone="recovery"
                  />
                ) : resolveDiscipline(detail) === "swimming" ? (
                  <StatTile
                    label="Ritmo /100m & SWOLF"
                    value={detail.swimming_metrics?.avg_pace_100m || detail.avg_pace || "—"}
                    subtitle={`SWOLF: ${detail.swimming_metrics?.average_swolf ?? "—"} · DPS ${
                      detail.swimming_metrics?.distance_per_stroke_m?.toFixed(2) ?? "—"
                    } m`}
                    tone="recovery"
                  />
                ) : (
                  <StatTile
                    label="Ritmo Real & GAP"
                    value={detail.avg_pace || "—"}
                    subtitle={`GAP llano: ${detail.avg_gap_pace || detail.avg_pace || "—"}`}
                    tone="recovery"
                  />
                )}
                <StatTile
                  label="Pulso & Potencia"
                  value={detail.avg_heart_rate ? `${detail.avg_heart_rate}` : "—"}
                  unit={detail.avg_heart_rate ? "bpm" : undefined}
                  subtitle={`Máx ${detail.max_heart_rate || "—"} · ${
                    detail.avg_power || detail.cycling_metrics?.avg_power_w
                      ? `${detail.avg_power ?? detail.cycling_metrics?.avg_power_w}W (NP ${
                          detail.normalised_power ?? detail.cycling_metrics?.normalized_power_w ?? detail.avg_power
                        }W)`
                      : "Sin potencia"
                  }`}
                  tone="strain"
                />
                <StatTile
                  label="Carga & Desnivel"
                  value={`${
                    detail.loads?.unified_tss ??
                    detail.cycling_metrics?.training_stress_score ??
                    detail.swimming_metrics?.s_tss ??
                    "—"
                  }`}
                  unit="TSS"
                  subtitle={`+${Math.round(detail.elevation_gain_meters || 0)} m · TRIMP ${detail.loads?.banister_trimp}`}
                  tone="threshold"
                />
              </div>
            </Card>

            {/* GPS Interactive Map + Synchronized 1Hz Multi-Channel Oscilloscope */}
            {(hasValidGpsTrack(detail) || streamChartOption) && (
              <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
                {hasValidGpsTrack(detail) && (
                  <div className="obs-card p-6 lg:col-span-5 flex flex-col justify-between">
                    <div className="mb-3">
                      <h3 className="text-base font-bold text-white">Ruta GPS & Biomecánica Espacial</h3>
                      <p className="text-xs text-slate-400">
                        Colorea por ritmo, pulso, potencia o GCT · Pulsa Ampliar para vista teatro
                      </p>
                    </div>

                    <InteractiveRunMap
                      activity={detail}
                      colorMode={colorMode}
                      onColorModeChange={setColorMode}
                      hoverSampleIndex={hoverIdx}
                    />
                  </div>
                )}

                {streamChartOption && (
                  <div className={`obs-card p-6 ${hasValidGpsTrack(detail) ? "lg:col-span-7" : "lg:col-span-12"}`}>
                    <EChartBox
                      option={streamChartOption}
                      height={395}
                      onAxisHoverIndex={setHoverIdx}
                      title="Osciloscopio Multicanal 1Hz + Reserva D'bal"
                      subtitle={`${detail.stream?.sample_count.toLocaleString("es-ES")} muestras${
                        hasValidGpsTrack(detail) ? " sincronizadas con el mapa GPS" : ""
                      }`}
                      actionableTip="Usa la rueda del ratón para hacer zoom sobre cualquier intervalo: vigila si el GCT (línea ámbar) sube cuando el tanque anaeróbico D'bal (verde) cae."
                    />
                  </div>
                )}
              </div>
            )}

            {/* Morin Spring-Mass Biomechanics + Work-Indexed Durability Q1..Q4 */}
            {sm && (
              <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
                <div className="obs-card p-6 lg:col-span-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    <Cpu className="h-3.5 w-3.5" />
                    Modelo Masa-Resorte (Morin 2005)
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-white">{sm.stiffness_rating}</h3>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                      <div className="text-xs text-slate-400">Rigidez Pierna (k_leg)</div>
                      <div className="mt-1 font-mono-num text-lg font-bold text-emerald-300">{sm.k_leg_kn_m} kN/m</div>
                      <div className="text-xs text-slate-500">Adimensional: {sm.k_leg_dimensionless}</div>
                    </div>
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                      <div className="text-xs text-slate-400">Rigidez Vertical (k_vert)</div>
                      <div className="mt-1 font-mono-num text-lg font-bold text-sky-300">{sm.k_vert_kn_m} kN/m</div>
                      <div className="text-xs text-slate-500">Compresión ΔL: {sm.leg_compression_cm} cm</div>
                    </div>
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                      <div className="text-xs text-slate-400">Pico Fuerza vGRF</div>
                      <div className="mt-1 font-mono-num text-lg font-bold text-amber-300">{sm.peak_vgrf_kn} kN</div>
                      <div className="text-xs text-slate-500">{sm.peak_vgrf_bw}x Peso Corporal</div>
                    </div>
                    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                      <div className="text-xs text-slate-400">Duty Factor / Vuelo</div>
                      <div className="mt-1 font-mono-num text-lg font-bold text-violet-300">{sm.duty_factor_pct}%</div>
                      <div className="text-xs text-slate-500">Fase Aérea: {sm.flight_time_ms} ms</div>
                    </div>
                    {pm && (
                      <>
                        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                          <div className="text-xs text-slate-400">Running Effectiveness</div>
                          <div className="mt-1 font-mono-num text-lg font-bold text-sky-200">{pm.running_effectiveness}</div>
                          <div className="text-xs text-slate-500">GAP RE: {pm.gap_effectiveness}</div>
                        </div>
                        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5">
                          <div className="text-xs text-slate-400">Coste Energético ECOR</div>
                          <div className="mt-1 font-mono-num text-lg font-bold text-white">{pm.ecor_kj_kg_km}</div>
                          <div className="text-xs text-slate-500">kJ/kg/km · VI {pm.variability_index}</div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="obs-card p-6 lg:col-span-7">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
                    <Gauge className="h-3.5 w-3.5" />
                    Durabilidad por Cuartiles de Trabajo (Q1 → Q4)
                  </div>
                  {quartilesOption ? (
                    <EChartBox
                      option={quartilesOption}
                      height={260}
                      title={`Deriva GAP ${detail.analytics.decoupling_gap_pct ?? "—"}% · Retención k_leg ${detail.analytics.k_leg_retention_pct ?? "—"}%`}
                      subtitle={`Score de Durabilidad Mecánica: ${detail.analytics.durability_score ?? "—"}/100`}
                      actionableTip="Una deriva aeróbica GAP menor al 5% entre Q1 y Q4 confirma que tu base mitocondrial soporta esta distancia sin desacople cardíaco."
                    />
                  ) : (
                    <p className="mt-6 text-xs text-slate-400">{detail.analytics.decoupling_status}</p>
                  )}
                </div>
              </div>
            )}

            {/* Splits / Typed Intervals + HR & Power Zones */}
            <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
              <div className="obs-card p-6 lg:col-span-7">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                    <Timer className="h-4 w-4 text-sky-400" />
                    Parciales & Dinámica por Km
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="apple-segmented">
                      <button
                        onClick={() => setSplitTab("km")}
                        className={`apple-segmented-btn !px-2.5 !py-1 !text-xs ${
                          splitTab === "km" ? "apple-segmented-btn-active" : ""
                        }`}
                      >
                        1 km ({detail.splits?.length || 0})
                      </button>
                      {detail.typed_splits && detail.typed_splits.length > 0 && (
                        <button
                          onClick={() => setSplitTab("typed")}
                          className={`apple-segmented-btn !px-2.5 !py-1 !text-xs ${
                            splitTab === "typed" ? "apple-segmented-btn-active" : ""
                          }`}
                        >
                          Fases ({detail.typed_splits.length})
                        </button>
                      )}
                    </div>
                    <button
                      onClick={() => setSplitsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09] hover:text-white cursor-pointer"
                    >
                      <Maximize2 className="h-3 w-3 text-sky-400" />
                      Ampliar
                    </button>
                  </div>
                </div>

                {renderSplitsTable(false)}
              </div>

              {/* Dual HR & Power Zone Distribution */}
              <div className="obs-card p-6 lg:col-span-5 space-y-5">
                <div>
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-rose-400">
                    <Flame className="h-3.5 w-3.5" />
                    Zonas de Frecuencia Cardíaca
                  </div>
                  <div className="space-y-2.5">
                    {(() => {
                      const tot = (detail.hr_zones || []).reduce((s, z) => s + z.seconds_in_zone, 0) || 1;
                      const colors = ["bg-sky-400", "bg-emerald-400", "bg-amber-400", "bg-orange-500", "bg-rose-500"];
                      return (detail.hr_zones || []).map((z, i) => {
                        const pct = Math.round((z.seconds_in_zone / tot) * 100);
                        return (
                          <div key={z.zone_number}>
                            <div className="mb-1 flex justify-between text-xs">
                              <span className="text-slate-300">
                                Z{z.zone_number} · {z.zone_name}{" "}
                                {z.zone_low_boundary ? `(>${z.zone_low_boundary} bpm)` : ""}
                              </span>
                              <span className="font-mono-num text-slate-200">
                                {formatDurationSec(z.seconds_in_zone)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                              <div className={`h-full rounded-full ${colors[i % colors.length]}`} style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                {detail.power_zones && detail.power_zones.length > 0 && (
                  <div className="pt-3 border-t border-white/[0.07]">
                    <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-400">
                      <Zap className="h-3.5 w-3.5" />
                      Zonas de Potencia en Muñeca (Watts)
                    </div>
                    <div className="space-y-2">
                      {(() => {
                        const tot = detail.power_zones.reduce((s, z) => s + z.seconds_in_zone, 0) || 1;
                        return detail.power_zones.map((pz) => {
                          const pct = Math.round((pz.seconds_in_zone / tot) * 100);
                          return (
                            <div key={pz.zone_number} className="flex items-center gap-3 text-xs">
                              <span className="w-24 shrink-0 text-slate-400 font-mono-num">
                                Z{pz.zone_number} {pz.zone_low_watts ? `>${pz.zone_low_watts}W` : ""}
                              </span>
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                                <div className="h-full rounded-full bg-violet-400" style={{ width: `${pct}%` }} />
                              </div>
                              <span className="w-12 text-right font-mono-num text-slate-200">{pct}%</span>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Fullscreen Splits Lightbox */}
      <FullscreenModal
        open={splitsModalOpen}
        onClose={() => setSplitsModalOpen(false)}
        title={detail ? `Desglose Completo de Parciales · ${detail.name}` : "Parciales"}
        subtitle={detail ? `${detail.start_time} · Distancia ${Number(detail.distance_km || 0).toFixed(2)} km · GAP Medio ${detail.avg_gap_pace || detail.avg_pace}` : ""}
        actionableTip="Compara la primera mitad frente a la segunda mitad en ritmo GAP y tiempo de contacto (GCT): los parciales donde el GAP empeora mientras el pulso y el GCT suben revelan el punto exacto de fatiga neuromuscular."
      >
        {renderSplitsTable(true)}
      </FullscreenModal>
    </div>
  );
};

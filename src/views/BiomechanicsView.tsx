import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Footprints,
  Gauge,
  Maximize2,
  Mountain,
  Sparkles,
  TrendingUp,
  Zap
} from "lucide-react";
import { BootstrapPayload } from "../types/telemetry";
import { formatDateEs } from "../lib/formatters";
import { EChartBox } from "../components/EChartBox";
import { FullscreenModal } from "../components/FullscreenModal";
import { C } from "../design/tokens";
import { Card, ReadinessRing, SegmentedControl, SectionHeader, StatusPill } from "../ui";

interface BiomechanicsViewProps {
  data: BootstrapPayload;
  onInspectActivity: (activityId: string) => void;
}

type StudioTab = "speed" | "evolution" | "fatigue" | "terrain";

export const BiomechanicsView: React.FC<BiomechanicsViewProps> = ({ data, onInspectActivity }) => {
  const bio = data.biomechanics_lab;
  const [activeTab, setActiveTab] = useState<StudioTab>("speed");
  const [speedMetricPair, setSpeedMetricPair] = useState<"gct_cad" | "stride_vr" | "stiffness_power">("gct_cad");
  const [tableExpanded, setTableExpanded] = useState(false);

  // 1. Speed-Stratified Biomechanics Option (24,500+ 1Hz samples)
  const speedChartOption = useMemo(() => {
    const bands = bio.speed_profile;
    const xLabels = bands.map((b) => `${b.label}\n(${b.avg_pace})`);

    if (speedMetricPair === "stride_vr") {
      return {
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(11,15,23,0.96)",
          borderColor: "rgba(255,255,255,0.12)",
          textStyle: { color: C.fg, fontSize: 12 }
        },
        legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
        grid: { top: 44, right: 54, bottom: 42, left: 54 },
        xAxis: {
          type: "category",
          data: xLabels,
          axisLabel: { color: C.fgMuted, fontSize: 11, lineHeight: 15 }
        },
        yAxis: [
          {
            type: "value",
            name: "Longitud Zancada (m)",
            min: 0.65,
            max: 1.5,
            axisLabel: { color: C.accent, fontSize: 11 }
          },
          {
            type: "value",
            name: "Ratio Vertical (%)",
            position: "right",
            min: 5.5,
            max: 11,
            splitLine: { show: false },
            axisLabel: { color: C.neuroStrong, fontSize: 11, formatter: "{value}%" }
          }
        ],
        series: [
          {
            name: "Longitud de Zancada (m)",
            type: "bar",
            barWidth: "38%",
            data: bands.map((b) => b.stride_m),
            itemStyle: {
              borderRadius: [10, 10, 0, 0],
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: C.accent },
                  { offset: 1, color: "rgba(56,189,248,0.22)" }
                ]
              }
            }
          },
          {
            name: "Ratio Vertical (% coste rebote)",
            type: "line",
            yAxisIndex: 1,
            smooth: 0.3,
            symbolSize: 9,
            data: bands.map((b) => b.vert_ratio_pct),
            lineStyle: { color: C.neuroStrong, width: 3 },
            itemStyle: { color: C.neuroStrong }
          }
        ]
      };
    }

    if (speedMetricPair === "stiffness_power") {
      return {
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(11,15,23,0.96)",
          borderColor: "rgba(255,255,255,0.12)",
          textStyle: { color: C.fg, fontSize: 12 }
        },
        legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
        grid: { top: 44, right: 54, bottom: 42, left: 54 },
        xAxis: {
          type: "category",
          data: xLabels,
          axisLabel: { color: C.fgMuted, fontSize: 11, lineHeight: 15 }
        },
        yAxis: [
          {
            type: "value",
            name: "Potencia Media (W)",
            min: 180,
            axisLabel: { color: C.thresholdStrong, fontSize: 11 }
          },
          {
            type: "value",
            name: "Duty Factor (% apoyo)",
            position: "right",
            min: 28,
            max: 44,
            splitLine: { show: false },
            axisLabel: { color: C.recoveryStrong, fontSize: 11, formatter: "{value}%" }
          }
        ],
        series: [
          {
            name: "Potencia Generada (W)",
            type: "bar",
            barWidth: "38%",
            data: bands.map((b) => b.power_w),
            itemStyle: {
              borderRadius: [10, 10, 0, 0],
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: C.thresholdStrong },
                  { offset: 1, color: "rgba(245,158,11,0.22)" }
                ]
              }
            }
          },
          {
            name: "Duty Factor (% ciclo en suelo)",
            type: "line",
            yAxisIndex: 1,
            smooth: 0.3,
            symbolSize: 9,
            data: bands.map((b) => b.duty_factor_pct),
            lineStyle: { color: C.recoveryStrong, width: 3 },
            itemStyle: { color: C.recoveryStrong }
          }
        ]
      };
    }

    // Default: Ground Contact Time (ms) + Cadence (spm)
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(11,15,23,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
      grid: { top: 44, right: 54, bottom: 42, left: 54 },
      xAxis: {
        type: "category",
        data: xLabels,
        axisLabel: { color: C.fgMuted, fontSize: 11, lineHeight: 15 }
      },
      yAxis: [
        {
          type: "value",
          name: "Contacto GCT (ms)",
          min: 190,
          max: 300,
          axisLabel: { color: C.accent, fontSize: 11 }
        },
        {
          type: "value",
          name: "Cadencia (spm)",
          position: "right",
          min: 160,
          max: 192,
          splitLine: { show: false },
          axisLabel: { color: C.recoveryStrong, fontSize: 11 }
        }
      ],
      series: [
        {
          name: "Tiempo Contacto con el Suelo (ms)",
          type: "bar",
          barWidth: "38%",
          data: bands.map((b) => b.gct_ms),
          itemStyle: {
            borderRadius: [10, 10, 0, 0],
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: C.accent },
                { offset: 1, color: "rgba(56,189,248,0.2)" }
              ]
            }
          }
        },
        {
          name: "Cadencia (pasos/min)",
          type: "line",
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 9,
          data: bands.map((b) => b.cadence_spm),
          lineStyle: { color: C.recoveryStrong, width: 3 },
          itemStyle: { color: C.recoveryStrong }
        }
      ]
    };
  }, [bio.speed_profile, speedMetricPair]);

  // 2. Standardized Easy-Pace Longitudinal Evolution
  const easyEvolutionOption = useMemo(() => {
    const runs = bio.easy_pace_runs.length >= 4 ? bio.easy_pace_runs : bio.longitudinal_runs;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(11,15,23,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
      grid: { top: 44, right: 54, bottom: 34, left: 54 },
      xAxis: {
        type: "category",
        data: runs.map((r) => formatDateEs(r.date)),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: [
        {
          type: "value",
          name: "Contacto GCT (ms)",
          min: (v: { min: number }) => Math.max(200, Math.floor(v.min - 12)),
          axisLabel: { color: C.accent, fontSize: 11 }
        },
        {
          type: "value",
          name: "Cadencia (spm)",
          position: "right",
          min: (v: { min: number }) => Math.max(145, Math.floor(v.min - 6)),
          splitLine: { show: false },
          axisLabel: { color: C.recoveryStrong, fontSize: 11 }
        }
      ],
      series: [
        {
          name: "Tiempo de Contacto GCT (ms)",
          type: "line",
          smooth: 0.3,
          symbolSize: 7,
          data: runs.map((r) => r.gct_ms),
          lineStyle: { color: C.accent, width: 2.8 },
          itemStyle: { color: C.accent },
          areaStyle: { color: "rgba(56,189,248,0.08)" }
        },
        {
          name: "Cadencia Aeróbica (spm)",
          type: "line",
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 7,
          data: runs.map((r) => r.cadence_spm),
          lineStyle: { color: C.recoveryStrong, width: 2.6 },
          itemStyle: { color: C.recoveryStrong }
        }
      ]
    };
  }, [bio.easy_pace_runs, bio.longitudinal_runs]);

  // 3. Fatigue Drift Q1 vs Q4 Chart
  const fatigueChartOption = useMemo(() => {
    const runs = bio.fatigue_drift.runs;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(11,15,23,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
      grid: { top: 44, right: 32, bottom: 34, left: 54 },
      xAxis: {
        type: "category",
        data: runs.map((r) => formatDateEs(r.date)),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        name: "Cambio GCT Final vs Inicio (ms)",
        axisLabel: { color: C.fgMuted, fontSize: 11, formatter: "{value} ms" }
      },
      series: [
        {
          name: "Deriva de Contacto bajo Fatiga (Δ ms)",
          type: "bar",
          barWidth: "44%",
          data: runs.map((r) => ({
            value: r.delta_gct_ms,
            itemStyle: {
              borderRadius: r.delta_gct_ms >= 0 ? [8, 8, 0, 0] : [0, 0, 8, 8],
              color: r.delta_gct_ms > 8 ? C.strainStrong : r.delta_gct_ms > 3 ? C.thresholdStrong : C.recoveryStrong
            }
          })),
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: "rgba(255,255,255,0.25)", type: "dashed" },
            data: [{ yAxis: 0 }]
          }
        }
      ]
    };
  }, [bio.fatigue_drift.runs]);

  // 4. Terrain Adaptation Chart
  const terrainChartOption = useMemo(() => {
    const t = bio.terrain_profile;
    return {
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(11,15,23,0.96)",
        borderColor: "rgba(255,255,255,0.12)",
        textStyle: { color: C.fg, fontSize: 12 }
      },
      legend: { top: 0, textStyle: { color: C.fgSecondary, fontSize: 12 } },
      grid: { top: 44, right: 54, bottom: 34, left: 54 },
      xAxis: {
        type: "category",
        data: t.map((x) => `${x.label} · ${x.avg_pace}`),
        axisLabel: { color: C.fgMuted, fontSize: 11 }
      },
      yAxis: [
        {
          type: "value",
          name: "Contacto GCT (ms)",
          min: 220,
          axisLabel: { color: C.accent, fontSize: 11 }
        },
        {
          type: "value",
          name: "Potencia (W)",
          position: "right",
          min: 200,
          splitLine: { show: false },
          axisLabel: { color: C.thresholdStrong, fontSize: 11 }
        }
      ],
      series: [
        {
          name: "Tiempo de Contacto (ms)",
          type: "bar",
          barWidth: "34%",
          data: t.map((x) => x.gct_ms),
          itemStyle: { color: C.accent, borderRadius: [10, 10, 0, 0] }
        },
        {
          name: "Potencia Mecánica (W)",
          type: "line",
          yAxisIndex: 1,
          symbolSize: 10,
          data: t.map((x) => x.power_w),
          lineStyle: { color: C.thresholdStrong, width: 3 },
          itemStyle: { color: C.thresholdStrong }
        }
      ]
    };
  }, [bio.terrain_profile]);

  const totalSamples = bio.speed_profile.reduce((acc, b) => acc + b.samples, 0);

  return (
    <div className="space-y-8 pb-6">
      {/* 1. HERO SCORE & 4 BIOMECHANICAL PILLARS */}
      <section className="obs-card-hero p-7 sm:p-9">
        <div className="grid grid-cols-1 items-center gap-8 xl:grid-cols-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center xl:col-span-5">
            <ReadinessRing
              score={bio.overall_score}
              size={144}
              strokeWidth={10}
              color={C.accent}
              label="Técnica"
              sublabel={<span className="text-sky-400">/ 100</span>}
            />

            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
                <Footprints className="h-3.5 w-3.5" />
                <span>{totalSamples.toLocaleString("es-ES")} zancadas 1Hz analizadas</span>
              </div>
              <h2 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {bio.rating}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{bio.summary_headline}</p>
            </div>
          </div>

          {/* 4 Clean Pillar Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-7">
            {bio.pillars.map((p) => (
              <div
                key={p.id}
                className="rounded-[22px] border border-white/[0.08] bg-white/[0.03] p-5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">{p.label}</span>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: `${p.color}1f`, color: p.color }}
                  >
                    {p.status}
                  </span>
                </div>

                <div className="my-2.5 flex items-baseline justify-between">
                  <span className="font-display text-3xl font-extrabold tracking-tight text-white">
                    {p.value_formatted}
                  </span>
                  <span className="font-mono-num text-xs font-semibold text-slate-400">{p.score}/100</span>
                </div>

                <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div className="h-full rounded-full" style={{ width: `${p.score}%`, backgroundColor: p.color }} />
                </div>

                <div className="text-xs text-slate-400">{p.subvalue}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. INTERACTIVE BIOMECHANICS THEATRE (Apple Segmented Progressive Disclosure) */}
      <Card as="section" padding="lg">
        <div className="border-b border-line pb-5">
          <SectionHeader
            eyebrow="Explorador Dinámico 1Hz · Pulsa «Ampliar» para pantalla completa"
            title={
              activeTab === "speed"
                ? "Cómo cambia tu técnica cuando aceleras"
                : activeTab === "evolution"
                ? "Evolución de tu pisada a ritmo suave constante"
                : activeTab === "fatigue"
                ? "Resistencia de tu técnica en el último cuarto de carrera"
                : "Adaptación biomecánica en subidas, llano y bajadas"
            }
            actions={
              <SegmentedControl
                ariaLabel="Dimensión biomecánica"
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { value: "speed", label: "Por Velocidad" },
                  { value: "evolution", label: "Evolución Z2" },
                  { value: "fatigue", label: "Fatiga Final" },
                  { value: "terrain", label: "Pendientes" }
                ]}
              />
            }
          />
        </div>

        {/* Sub-controls & Active Spacious Chart */}
        <div className="mt-6">
          {activeTab === "speed" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-fg-secondary">
                  El tiempo de contacto y la cadencia dependen directamente del ritmo: compáralos siempre dentro de cada zona de velocidad.
                </p>
                <SegmentedControl
                  ariaLabel="Métricas por velocidad"
                  size="sm"
                  value={speedMetricPair}
                  onChange={setSpeedMetricPair}
                  options={[
                    { value: "gct_cad", label: "Contacto & Cadencia" },
                    { value: "stride_vr", label: "Zancada & Ratio Vertical" },
                    { value: "stiffness_power", label: "Potencia & Duty Factor" }
                  ]}
                />
              </div>

              <EChartBox
                option={speedChartOption}
                height={370}
                title="Curva Biomecánica Personal por Velocidad (Z1 a VO2máx)"
                subtitle={`Construida sobre ${totalSamples.toLocaleString("es-ES")} muestras en terreno llano (-3% a +3%)`}
                actionableTip="Observa cómo a ritmo Umbral tu tiempo de contacto baja a 240 ms y tu Ratio Vertical mejora al 7.67%. El mayor margen de mejora económica está en acercar ligeramente la fluidez de Z2 (171 spm / 266 ms) sin aumentar el pulso."
              />

              {/* Small Multiples Faceted Strip: Identical Scales Across Speed Bands (SPEC-06 FR-3.6) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {bio.speed_profile.map((b) => {
                  const gctPct = Math.max(15, Math.min(100, ((310 - (b.gct_ms ?? 260)) / 120) * 100));
                  const cadPct = Math.max(15, Math.min(100, (((b.cadence_spm ?? 170) - 150) / 42) * 100));
                  const vrPct = Math.max(15, Math.min(100, ((11.5 - (b.vert_ratio_pct ?? 8.5)) / 6) * 100));
                  return (
                    <div
                      key={`sm-${b.id}`}
                      className="rounded-2xl border border-line bg-white/[0.025] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-fg">{b.label}</span>
                        <span className="font-mono-num text-xs text-accent">{b.avg_pace}</span>
                      </div>
                      <div className="space-y-1.5 font-mono-num text-xs">
                        <div>
                          <div className="flex justify-between text-fg-muted">
                            <span>Reactividad GCT</span>
                            <span className="text-fg">{b.gct_ms} ms</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div className="h-full rounded-full bg-sky-400" style={{ width: `${gctPct}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-fg-muted">
                            <span>Cadencia</span>
                            <span className="text-emerald-300">{b.cadence_spm} spm</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div className="h-full rounded-full bg-emerald-400" style={{ width: `${cadPct}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-fg-muted">
                            <span>Eficiencia RV</span>
                            <span className="text-purple-300">{b.vert_ratio_pct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div className="h-full rounded-full bg-purple-400" style={{ width: `${vrPct}%` }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Clean Speed Matrix Summary Strip */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-semibold text-slate-400">Tabla de referencia personal por ritmo</span>
                <button
                  onClick={() => setTableExpanded(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-sky-300 hover:bg-white/[0.08] cursor-pointer"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Ampliar matriz completa</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/[0.06] bg-white/[0.02]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] text-xs text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Zona</th>
                      <th className="px-4 py-3">Ritmo Medio</th>
                      <th className="px-4 py-3">Contacto (GCT)</th>
                      <th className="px-4 py-3">Cadencia</th>
                      <th className="px-4 py-3">Zancada</th>
                      <th className="px-4 py-3">Ratio Vertical</th>
                      <th className="px-4 py-3">Potencia</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono-num text-slate-200">
                    {bio.speed_profile.map((b) => (
                      <tr key={b.id} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3 font-sans font-semibold text-white">{b.label}</td>
                        <td className="px-4 py-3 text-sky-300">{b.avg_pace}</td>
                        <td className="px-4 py-3 font-bold text-white">{b.gct_ms} ms</td>
                        <td className="px-4 py-3 text-emerald-300">{b.cadence_spm} spm</td>
                        <td className="px-4 py-3">{b.stride_m} m ({b.stride_height_pct}% alt.)</td>
                        <td className="px-4 py-3 text-violet-300">{b.vert_ratio_pct}%</td>
                        <td className="px-4 py-3 text-amber-300">{b.power_w} W</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "evolution" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                Filtramos únicamente tus rodajes aeróbicos suaves para medir mejoras reales en eficiencia técnica sin que los días de series distorsionen la media.
              </p>
              <EChartBox
                option={easyEvolutionOption}
                height={370}
                title="Evolución Longitudinal de Contacto (GCT) y Cadencia en Rodaje Suave"
                subtitle="Comparativa homogénea a intensidad aeróbica Z2"
                actionableTip="Una tendencia descendente en GCT (ms) acompañada de cadencia estable o ligeramente superior al mismo ritmo suave confirma adaptaciones reales en rigidez tendinosa y economía de carrera."
              />
            </div>
          )}

          {activeTab === "fatigue" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] px-5 py-3.5 text-sm text-slate-200">
                <span>{bio.fatigue_drift.verdict}</span>
                <span className="font-mono-num font-bold text-emerald-300">
                  Media ΔGCT: {bio.fatigue_drift.avg_delta_gct_ms >= 0 ? "+" : ""}
                  {bio.fatigue_drift.avg_delta_gct_ms} ms · ΔCadencia: {bio.fatigue_drift.avg_delta_cadence_spm} spm
                </span>
              </div>
              <EChartBox
                option={fatigueChartOption}
                height={360}
                title="Degradación de Tiempo de Contacto bajo Fatiga (Último 25% vs Primer 25%)"
                subtitle={`${bio.fatigue_drift.analyzed_runs_count} carreras continuas analizadas a 1Hz`}
                actionableTip="Valores cercanos a 0 ms (barras verdes) indican que tus gemelos, sóleo y glúteo medio sostienen el rebote elástico sin desplomarse al final de la sesión."
              />
            </div>
          )}

          {activeTab === "terrain" && (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                En subida acortas zancada a <strong className="font-mono-num text-white">{bio.terrain_profile.find((t) => t.id === "uphill")?.stride_m ?? "0.88"} m</strong> manteniendo{" "}
                <strong className="font-mono-num text-emerald-300">{bio.terrain_profile.find((t) => t.id === "uphill")?.cadence_spm ?? "172"} spm</strong>: excelente gesto escalador para no disparar el lactato.
              </p>
              <EChartBox
                option={terrainChartOption}
                height={360}
                title="Adaptación Biomecánica en Subidas (>+2.5%), Llano y Bajadas (<-2.5%)"
                subtitle="Extraído de la pendiente instantánea GPS/barométrica y sensores de muñeca"
                actionableTip="Mantener la cadencia viva en subidas evita picos de torque rotuliano; en bajadas, busca inclinar ligeramente el cuerpo para no frenar con el talón."
              />
            </div>
          )}
        </div>
      </Card>

      {/* 3. ACTIONABLE CORRECTIVE DRILLS & RECENT SESSIONS */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Personalized Drills */}
        <Card padding="lg" className="xl:col-span-7">
          <SectionHeader
            eyebrow="Plan técnico actuable · Basado en tus datos reales"
            tone="recovery"
            title="Ejercicios Clave para Mejorar tu Economía"
          />

          <div className="mt-6 space-y-4">
            {bio.drills.map((d) => (
              <div
                key={d.id}
                className="rounded-[22px] border border-line bg-white/[0.025] p-5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill tone="recovery">{d.priority}</StatusPill>
                  <span className="font-mono-num text-xs text-sky-300">{d.metric_focus}</span>
                </div>
                <h4 className="text-base font-bold text-fg">{d.title}</h4>
                <p className="text-xs leading-relaxed text-fg-secondary sm:text-sm">{d.why}</p>
                <div className="rounded-xl border border-line bg-black/30 px-3.5 py-2.5 text-xs text-fg-secondary">
                  <strong className="text-sky-300">Cómo aplicarlo: </strong>
                  {d.protocol}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Runs Biomechanics Quick-Inspect */}
        <Card padding="lg" className="xl:col-span-5 flex flex-col justify-between">
          <div>
            <SectionHeader
              eyebrow="Inspección sesión a sesión"
              tone="neuro"
              title="Últimas Carreras Registradas"
              subtitle="Pulsa cualquier sesión para abrir su mapa coloreado por Contacto GCT o Cadencia."
            />

            <div className="mt-5 space-y-2.5 max-h-[430px] overflow-y-auto pr-1">
              {[...bio.longitudinal_runs]
                .reverse()
                .slice(0, 10)
                .map((r) => (
                  <button
                    key={r.activity_id}
                    onClick={() => onInspectActivity(r.activity_id)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-white/[0.02] p-3.5 text-left transition hover:border-sky-400/35 hover:bg-white/[0.05] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-fg">{r.name}</div>
                      <div className="mt-0.5 text-xs text-fg-muted">
                        {formatDateEs(r.date, true)} · {r.distance_km} km · {r.avg_pace}
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono-num text-xs">
                      <div className="font-bold text-sky-300">{r.gct_ms ?? "—"} ms</div>
                      <div className="text-xs text-fg-muted">
                        {r.cadence_spm ?? "—"} spm · RV {r.vert_ratio_pct ?? "—"}%
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </Card>
      </section>

      {/* Fullscreen Matrix Modal */}
      <FullscreenModal
        open={tableExpanded}
        onClose={() => setTableExpanded(false)}
        title="Matriz Biomecánica Personal Completa por Zona de Velocidad"
        subtitle={`Estatura atleta: ${data.athlete.profile.height_cm} cm · Peso: ${data.athlete.profile.weight_kg} kg · Reloj: ${data.athlete.profile.primary_device.name}`}
        actionableTip="Usa esta tabla como tu huella dactilar biomecánica: si en el futuro a 6:05 /km tu contacto baja de 266 ms a 256 ms y tu Ratio Vertical cae del 8.89% al 8.3%, habrás mejorado tu economía mecánica sin necesidad de test de laboratorio."
      >
        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 bg-white/[0.04] text-xs uppercase text-slate-300">
              <tr>
                <th className="px-5 py-4">Banda de Intensidad</th>
                <th className="px-5 py-4">Rango Ritmo</th>
                <th className="px-5 py-4">Muestras 1Hz</th>
                <th className="px-5 py-4">Contacto GCT</th>
                <th className="px-5 py-4">Cadencia</th>
                <th className="px-5 py-4">Zancada (% Altura)</th>
                <th className="px-5 py-4">Osc. Vertical</th>
                <th className="px-5 py-4">Ratio Vertical</th>
                <th className="px-5 py-4">Rigidez k_leg</th>
                <th className="px-5 py-4">Duty Factor</th>
                <th className="px-5 py-4">Potencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono-num text-slate-200">
              {bio.speed_profile.map((b) => (
                <tr key={b.id} className="hover:bg-white/[0.04]">
                  <td className="px-5 py-4 font-sans font-bold text-white">{b.label}</td>
                  <td className="px-5 py-4 text-sky-300">{b.pace_range} ({b.avg_pace})</td>
                  <td className="px-5 py-4 text-slate-400">{b.samples.toLocaleString("es-ES")}</td>
                  <td className="px-5 py-4 font-bold text-white">{b.gct_ms} ms</td>
                  <td className="px-5 py-4 text-emerald-300">{b.cadence_spm} spm</td>
                  <td className="px-5 py-4">{b.stride_m} m ({b.stride_height_pct}%)</td>
                  <td className="px-5 py-4">{b.vert_osc_cm} cm</td>
                  <td className="px-5 py-4 text-violet-300">{b.vert_ratio_pct}%</td>
                  <td className="px-5 py-4 text-amber-300">{b.k_leg_kn_m} kN/m</td>
                  <td className="px-5 py-4">{b.duty_factor_pct}%</td>
                  <td className="px-5 py-4 font-bold text-amber-200">{b.power_w} W</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FullscreenModal>
    </div>
  );
};

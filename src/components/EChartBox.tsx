import React, { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import { Download, Maximize2 } from "lucide-react";
import { FullscreenModal } from "./FullscreenModal";
import { C } from "../design/tokens";
import {
  applyHighDensityOptimization,
  CORTEX_THEME_NAME,
  ensureCortexEChartsTheme
} from "../design/echarts-theme";

interface EChartBoxProps {
  option: echarts.EChartsCoreOption;
  height?: number | string;
  className?: string;
  onAxisHoverIndex?: (dataIndex: number | null) => void;
  title?: string;
  subtitle?: string;
  actionableTip?: string;
  expandable?: boolean;
}

function normalizeChartOption(option: echarts.EChartsCoreOption, isExpanded = false): echarts.EChartsCoreOption {
  const rawObj = option as Record<string, unknown>;
  const rawY = rawObj.yAxis;

  const fixYAxis = (ax: Record<string, unknown>) => {
    if (!ax || typeof ax !== "object") return ax;
    const isRight = ax.position === "right";
    return {
      ...ax,
      ...(ax.name
        ? {
            nameTextStyle: {
              fontSize: isExpanded ? 11 : 10,
              color: C.fgMuted,
              align: isRight ? "right" : "left",
              padding: isRight ? [0, 0, 0, 0] : [0, 0, 0, -24],
              ...((ax.nameTextStyle as Record<string, unknown>) || {})
            }
          }
        : {}),
      splitLine: {
        lineStyle: { color: "rgba(255,255,255,0.055)" },
        ...((ax.splitLine as Record<string, unknown>) || {})
      }
    };
  };

  const normalizedYAxis = Array.isArray(rawY)
    ? rawY.map((a) => fixYAxis(a as Record<string, unknown>))
    : rawY
    ? fixYAxis(rawY as Record<string, unknown>)
    : undefined;

  const hasDataZoom = Boolean(rawObj.dataZoom);
  const rawX = rawObj.xAxis as Record<string, unknown> | Array<Record<string, unknown>> | undefined;
  const isSingleCategoryX =
    rawX && !Array.isArray(rawX) && (rawX.type === "category" || rawX.type === "value");
  const optimizedSeries = applyHighDensityOptimization(rawObj.series);

  return {
    backgroundColor: "transparent",
    textStyle: {
      fontFamily: "-apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif",
      color: C.fgMuted
    },
    ...option,
    ...(optimizedSeries ? { series: optimizedSeries } : {}),
    ...(normalizedYAxis ? { yAxis: normalizedYAxis } : {}),
    ...(isExpanded && !hasDataZoom && isSingleCategoryX
      ? {
          dataZoom: [
            { type: "inside", start: 0, end: 100 },
            {
              type: "slider",
              height: 20,
              bottom: 2,
              borderColor: "rgba(255,255,255,0.08)",
              fillerColor: "rgba(56,189,248,0.16)",
              textStyle: { color: C.fgMuted, fontSize: 10 }
            }
          ]
        }
      : {})
  };
}

const RawEChartCanvas: React.FC<{
  option: echarts.EChartsCoreOption;
  height: number | string;
  onAxisHoverIndex?: (dataIndex: number | null) => void;
  instanceOutRef?: React.MutableRefObject<echarts.ECharts | null>;
}> = ({ option, height, onAxisHoverIndex, instanceOutRef }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const hoverCbRef = useRef(onAxisHoverIndex);
  hoverCbRef.current = onAxisHoverIndex;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    ensureCortexEChartsTheme();
    const instance = echarts.init(el, CORTEX_THEME_NAME, { renderer: "canvas" });
    chartRef.current = instance;
    if (instanceOutRef) instanceOutRef.current = instance;

    instance.on("updateAxisPointer", (event: unknown) => {
      if (!hoverCbRef.current) return;
      const ev = event as { axesInfo?: Array<{ value?: number }> };
      if (ev.axesInfo && ev.axesInfo.length > 0) {
        const val = ev.axesInfo[0].value;
        if (typeof val === "number" && Number.isFinite(val)) {
          hoverCbRef.current(Math.round(val));
          return;
        }
      }
      hoverCbRef.current(null);
    });

    const handleGlobalOut = () => {
      if (hoverCbRef.current) hoverCbRef.current(null);
    };
    instance.on("globalout", handleGlobalOut);
    instance.on("datazoom", () => {
      // Al arrastrar sliders de dataZoom, limpiar hover si el puntero queda fuera
      if (hoverCbRef.current) hoverCbRef.current(null);
    });

    const ro = new ResizeObserver(() => {
      instance.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      instance.off("globalout", handleGlobalOut);
      instance.dispose();
      chartRef.current = null;
      if (instanceOutRef) instanceOutRef.current = null;
    };
  }, [instanceOutRef]);

  useEffect(() => {
    if (chartRef.current && option) {
      chartRef.current.setOption(option, { notMerge: true, lazyUpdate: true });
    }
  }, [option]);

  return (
    <div
      ref={containerRef}
      style={{ height: typeof height === "number" ? `${height}px` : height, width: "100%" }}
    />
  );
};

export const EChartBox: React.FC<EChartBoxProps> = ({
  option,
  height = 300,
  className = "",
  onAxisHoverIndex,
  title,
  subtitle,
  actionableTip,
  expandable = true
}) => {
  const [expanded, setExpanded] = useState(false);
  const modalChartRef = useRef<echarts.ECharts | null>(null);

  const modalTitle = title || "Vista Detallada del Gráfico";
  const modalSubtitle =
    subtitle || "Usa la rueda del ratón o el control inferior para hacer zoom sobre cualquier tramo";

  const inlineOption = useMemo(() => normalizeChartOption(option, false), [option]);
  const expandedOption = useMemo(() => normalizeChartOption(option, true), [option]);

  const handleDownloadPng = () => {
    const inst = modalChartRef.current;
    if (!inst) return;
    const url = inst.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: C.surface1
    });
    const a = document.createElement("a");
    a.href = url;
    a.download = `${modalTitle.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}.png`;
    a.click();
  };

  return (
    <div className={`relative ${className}`}>
      {(title || expandable) && (
        <div className="mb-3 flex items-start justify-between gap-3">
          {title ? (
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold tracking-tight text-white">{title}</h3>
              {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
            </div>
          ) : (
            <div />
          )}

          {expandable && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-white/[0.09] hover:text-white cursor-pointer"
              title="Ampliar gráfico a pantalla completa"
            >
              <Maximize2 className="h-3 w-3 text-sky-400" />
              <span>Ampliar</span>
            </button>
          )}
        </div>
      )}

      <RawEChartCanvas
        option={inlineOption}
        height={height}
        onAxisHoverIndex={onAxisHoverIndex}
      />

      {expandable && (
        <FullscreenModal
          open={expanded}
          onClose={() => setExpanded(false)}
          title={modalTitle}
          subtitle={modalSubtitle}
          actionableTip={actionableTip}
          headerActions={
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/12 px-3.5 py-2 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/22 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar PNG</span>
            </button>
          }
        >
          <RawEChartCanvas
            option={expandedOption}
            height="64vh"
            onAxisHoverIndex={onAxisHoverIndex}
            instanceOutRef={modalChartRef}
          />
        </FullscreenModal>
      )}
    </div>
  );
};

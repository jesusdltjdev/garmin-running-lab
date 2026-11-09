import * as echarts from "echarts";
import { C, CATEGORICAL, FONT } from "./tokens";

export const CORTEX_THEME_NAME = "cortex-dark";

let registered = false;

/**
 * Registra el tema global "cortex-dark" en ECharts (SPEC-06 FR-3.1):
 * - Paleta por defecto apta para daltonismo (Okabe-Ito adaptada a oscuro).
 * - Tipografía unificada con los tokens CSS (`Inter Variable` / `JetBrains Mono`).
 * - Tooltips oscuros con elevación sutil y bordes de 1px.
 * - Rejillas y ejes tenues coherentes en las 19 gráficas.
 */
export function ensureCortexEChartsTheme(): void {
  if (registered) return;
  registered = true;

  echarts.registerTheme(CORTEX_THEME_NAME, {
    color: [...CATEGORICAL],
    backgroundColor: "transparent",
    textStyle: {
      fontFamily: FONT.sans,
      color: C.fgMuted,
      fontSize: 12
    },
    title: {
      textStyle: {
        fontFamily: FONT.display,
        color: C.fg,
        fontWeight: 700,
        fontSize: 14
      },
      subtextStyle: {
        fontFamily: FONT.sans,
        color: C.fgMuted,
        fontSize: 12
      }
    },
    legend: {
      textStyle: {
        color: C.fgSecondary,
        fontSize: 12
      },
      itemGap: 16,
      icon: "roundRect"
    },
    tooltip: {
      backgroundColor: C.tooltip,
      borderColor: C.lineStrong,
      borderWidth: 1,
      borderRadius: 14,
      padding: [10, 14],
      textStyle: {
        color: C.fg,
        fontSize: 12,
        fontFamily: FONT.sans
      },
      extraCssText:
        "box-shadow: 0 20px 44px -12px rgba(0,0,0,0.75); font-variant-numeric: tabular-nums;",
      axisPointer: {
        lineStyle: {
          color: "rgba(56, 189, 248, 0.45)",
          width: 1,
          type: "dashed"
        },
        crossStyle: {
          color: "rgba(56, 189, 248, 0.45)"
        }
      }
    },
    grid: {
      borderColor: C.line,
      containLabel: false
    },
    categoryAxis: {
      axisLine: {
        show: true,
        lineStyle: { color: C.line }
      },
      axisTick: {
        show: false
      },
      axisLabel: {
        color: C.fgMuted,
        fontSize: 11,
        fontFamily: FONT.sans
      },
      splitLine: {
        show: false
      }
    },
    valueAxis: {
      axisLine: {
        show: false
      },
      axisTick: {
        show: false
      },
      axisLabel: {
        color: C.fgMuted,
        fontSize: 11,
        fontFamily: FONT.mono
      },
      splitLine: {
        show: true,
        lineStyle: {
          color: C.gridLine,
          type: "solid"
        }
      }
    },
    line: {
      smooth: false,
      symbol: "circle",
      symbolSize: 5
    },
    bar: {
      itemStyle: {
        borderRadius: [6, 6, 0, 0]
      }
    }
  });
}

/**
 * Aplica muestreo LTTB (Largest-Triangle-Three-Buckets) y renderizado progresivo
 * a series de línea de alta frecuencia (>300 puntos, ej. streams 1 Hz) sin perder
 * los picos fisiológicos relevantes (SPEC-06 FR-3.2).
 */
export function applyHighDensityOptimization(
  seriesInput: unknown
): unknown {
  if (!Array.isArray(seriesInput)) return seriesInput;
  return seriesInput.map((raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const s = raw as Record<string, unknown>;
    const data = s.data;
    const isLargeLine =
      s.type === "line" && Array.isArray(data) && data.length > 300;
    if (!isLargeLine) return s;
    return {
      sampling: "lttb",
      progressive: 1500,
      progressiveThreshold: 2500,
      animation: false,
      ...s
    };
  });
}

/**
 * Cortex Run — Design Tokens (SPEC-06 · FR-1.1)
 *
 * Fuente única de verdad de la paleta para contextos que NO pueden leer
 * variables CSS (canvas de ECharts, Leaflet, SVG generados en JS).
 *
 * Los mismos valores existen como tokens CSS en `src/index.css` (`@theme`)
 * expresados en OKLCH. Si cambias un color aquí, cámbialo también allí.
 *
 * Jerarquía semántica fisiológica (SPEC-03 §1, conservada):
 *   accent    → marca / interacción (azul cielo)
 *   recovery  → parasimpático, Z1–Z2, estado verde
 *   chronic   → CTL, Velocidad Crítica, eficiencia aeróbica
 *   threshold → umbral de lactato Z3–Z4, precaución
 *   strain    → ATL, fatiga aguda, Z5, estado rojo
 *   neuro     → potencia (W), rigidez k_leg, REM
 */
export const C = {
  // Superficies (escalera de elevación, casi-negro con matiz azul frío)
  canvas: "#05070b",
  surface1: "#0c0f16",
  surface2: "#121722",
  surface3: "#1a2130",
  tooltip: "rgba(12,15,22,0.96)",

  // Texto
  white: "#ffffff",
  fg: "#f8fafc",
  fgSoft: "#e2e8f0",
  fgSecondary: "#cbd5e1",
  fgMuted: "#94a3b8",
  fgSubtle: "#64748b",
  ink: "#0f172a",

  // Líneas
  line: "rgba(255,255,255,0.07)",
  lineStrong: "rgba(255,255,255,0.13)",
  gridLine: "rgba(255,255,255,0.055)",
  lineSolid: "#334155",

  // Marca
  accent: "#38bdf8",
  accentStrong: "#0284c7",
  accentDeep: "#0369a1",

  // Semánticos fisiológicos
  recovery: "#34d399",
  recoveryStrong: "#10b981",
  chronic: "#22d3ee",
  threshold: "#fbbf24",
  thresholdStrong: "#f59e0b",
  strain: "#fb7185",
  strainStrong: "#f43f5e",
  neuro: "#c084fc",
  neuroStrong: "#a855f7",
  indigo: "#818cf8"
} as const;

export type ColorToken = keyof typeof C;

/** Añade transparencia a un color hex de 6 dígitos. */
export function alpha(hex: string, a: number): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

/**
 * Paleta categórica apta para daltonismo (derivada de Okabe-Ito, ajustada
 * a fondo oscuro). Usar para series sin significado fisiológico propio.
 */
export const CATEGORICAL = [
  "#56b4e9", // azul cielo
  "#e69f00", // naranja
  "#009e73", // verde azulado
  "#f0e442", // amarillo
  "#cc79a7", // púrpura rojizo
  "#d55e00", // bermellón
  "#0072b2" // azul
] as const;

/** Tipografía compartida con canvas. */
export const FONT = {
  sans: '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  display: '"Plus Jakarta Sans Variable", "Inter Variable", -apple-system, system-ui, sans-serif',
  mono: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, monospace'
} as const;

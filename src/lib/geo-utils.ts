/**
 * geo-utils.ts — Utilidades robustas de validación y extracción de coordenadas GPS / Leaflet
 * Previene excepciones tipo "Invalid LatLng object: (undefined, undefined)" al interactuar
 * con gráficas y sliders en bordes o puntos con saltos satelitales.
 */

/**
 * Valida de forma estricta que latitud y longitud sean números finitos y dentro de rango geográfico real
 */
export function isValidLatLng(lat: unknown, lon: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Predicado TypeScript que asegura que lat y lon son números geográficamente válidos
 */
export function areValidCoords(lat: unknown, lon: unknown): lat is number {
  return isValidLatLng(lat, lon);
}

/**
 * Resuelve de manera 100% segura la coordenada de previsualización para el hoverMarker de Leaflet.
 * Soporta números flotantes emitidos por ECharts al arrastrar sliders al final, desbordamientos de índice,
 * y muestras finales donde el reloj haya detenido el GPS.
 */
export function resolveSafeHoverCoord(
  channels?: { lat?: (number | null | undefined)[]; lon?: (number | null | undefined)[] } | null,
  hoverSampleIndex?: number | null
): [number, number] | null {
  if (!channels || !Array.isArray(channels.lat) || !Array.isArray(channels.lon)) return null;
  const len = channels.lat.length;
  if (len === 0 || channels.lon.length !== len) return null;

  if (
    hoverSampleIndex === null ||
    hoverSampleIndex === undefined ||
    typeof hoverSampleIndex !== "number" ||
    !Number.isFinite(hoverSampleIndex)
  ) {
    return null;
  }

  // Redondear flotantes de ECharts y clampear estrictamente dentro del rango de muestras válidas
  const idx = Math.max(0, Math.min(len - 1, Math.round(hoverSampleIndex)));
  const lat = channels.lat[idx];
  const lon = channels.lon[idx];

  if (typeof lat === "number" && typeof lon === "number" && isValidLatLng(lat, lon)) {
    return [lat, lon];
  }

  // Si la muestra exacta no tiene GPS (ej. apagado de sensor o indoor al final de sesión),
  // buscar la coordenada válida más cercana en un radio de +/- 12 muestras
  for (let offset = 1; offset <= 12; offset++) {
    const prevIdx = idx - offset;
    if (prevIdx >= 0) {
      const pLat = channels.lat[prevIdx];
      const pLon = channels.lon[prevIdx];
      if (typeof pLat === "number" && typeof pLon === "number" && isValidLatLng(pLat, pLon)) {
        return [pLat, pLon];
      }
    }
    const nextIdx = idx + offset;
    if (nextIdx < len) {
      const nLat = channels.lat[nextIdx];
      const nLon = channels.lon[nextIdx];
      if (typeof nLat === "number" && typeof nLon === "number" && isValidLatLng(nLat, nLon)) {
        return [nLat, nLon];
      }
    }
  }

  return null;
}

/**
 * Filtra una lista de pares de coordenadas (polyline/route_preview) descartando undefined, null o NaN
 */
export function sanitizeCoordinates(coords: unknown): [number, number][] {
  if (!Array.isArray(coords)) return [];
  const result: [number, number][] = [];
  for (const pt of coords) {
    if (Array.isArray(pt) && pt.length >= 2) {
      const lat = pt[0];
      const lon = pt[1];
      if (typeof lat === "number" && typeof lon === "number" && isValidLatLng(lat, lon)) {
        result.push([lat, lon]);
      }
    }
  }
  return result;
}

/**
 * Extrae y valida todos los puntos con señal GPS real de los canales a 1 Hz
 */
export function filterStreamGpsPoints(
  channels?: { lat?: (number | null | undefined)[]; lon?: (number | null | undefined)[] } | null
): Array<{ lat: number; lon: number; index: number }> {
  if (!channels || !Array.isArray(channels.lat) || !Array.isArray(channels.lon)) return [];
  const n = Math.min(channels.lat.length, channels.lon.length);
  const pts: Array<{ lat: number; lon: number; index: number }> = [];
  for (let i = 0; i < n; i++) {
    const lat = channels.lat[i];
    const lon = channels.lon[i];
    if (typeof lat === "number" && typeof lon === "number" && isValidLatLng(lat, lon)) {
      pts.push({ lat, lon, index: i });
    }
  }
  return pts;
}

/**
 * Determina si una actividad o detalle contiene una traza GPS válida (>= 2 coordenadas reales)
 * ya sea en su stream 1Hz (lat/lon), en gps_polyline o en route_preview.
 */
export function hasValidGpsTrack(
  activity?: {
    stream?: { channels?: { lat?: (number | null | undefined)[]; lon?: (number | null | undefined)[] } | null } | null;
    gps_polyline?: unknown;
    route_preview?: unknown;
  } | null
): boolean {
  if (!activity) return false;
  if (filterStreamGpsPoints(activity.stream?.channels).length >= 2) return true;
  if (sanitizeCoordinates(activity.gps_polyline).length >= 2) return true;
  if (sanitizeCoordinates(activity.route_preview).length >= 2) return true;
  return false;
}

export type MapColorMode = "pace" | "hr" | "power" | "gct" | "cadence" | "vert_ratio" | "elevation";

export interface TelemetryPoint {
  lat: number;
  lon: number;
  val: number | null;
}

/**
 * Interpola un gradiente de color suave (emerald -> sky -> amber -> rose)
 * para representar visualmente la intensidad fisiológica o biomecánica a lo largo de la ruta.
 */
export function interpolateHexColor(t: number): string {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const stops = [
    [16, 185, 129],  // #10b981 emerald
    [56, 189, 248],  // #38bdf8 sky
    [245, 158, 11],  // #f59e0b amber
    [244, 63, 94]    // #f43f5e rose
  ];
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const c1 = stops[idx];
  const c2 = stops[idx + 1];
  const r = Math.round(c1[0] + (c2[0] - c1[0]) * frac);
  const g = Math.round(c1[1] + (c2[1] - c1[1]) * frac);
  const b = Math.round(c1[2] + (c2[2] - c1[2]) * frac);
  return `rgb(${r},${g},${b})`;
}

/**
 * Extrae puntos de telemetría válidos con coordenadas geográficas y el valor
 * métrico correspondiente al modo de color seleccionado (pulso, cadencia, potencia, etc.).
 * Soporta streams crudos (calculando pace desde speed_mps si falta) y huecos de señal.
 */
export function extractTelemetryTrackPoints(
  channels: Record<string, (number | null | undefined)[]> | null | undefined,
  colorMode: MapColorMode
): TelemetryPoint[] {
  if (!channels || !Array.isArray(channels.lat) || !Array.isArray(channels.lon)) return [];
  const n = Math.min(channels.lat.length, channels.lon.length);
  if (n < 2) return [];

  const pts: TelemetryPoint[] = [];

  for (let i = 0; i < n; i++) {
    const lat = channels.lat[i];
    const lon = channels.lon[i];
    if (typeof lat !== "number" || typeof lon !== "number" || !isValidLatLng(lat, lon)) continue;

    let val: number | null = null;
    if (colorMode === "pace") {
      const p = channels.pace_sec_km?.[i] ?? (channels.speed_mps?.[i] && (channels.speed_mps[i] as number) > 0.5 ? 1000 / (channels.speed_mps[i] as number) : null);
      val = typeof p === "number" && Number.isFinite(p) ? -p : null;
    } else if (colorMode === "hr") {
      const h = channels.hr_bpm?.[i];
      val = typeof h === "number" && Number.isFinite(h) && h > 0 ? h : null;
    } else if (colorMode === "power") {
      const p = channels.power_w?.[i];
      val = typeof p === "number" && Number.isFinite(p) && p >= 0 ? p : null;
    } else if (colorMode === "gct") {
      const g = channels.gct_ms?.[i];
      val = typeof g === "number" && Number.isFinite(g) && g > 0 ? g : null;
    } else if (colorMode === "cadence") {
      const c = channels.cadence_spm?.[i];
      val = typeof c === "number" && Number.isFinite(c) && c > 0 ? c : null;
    } else if (colorMode === "vert_ratio") {
      const v = channels.vert_ratio_pct?.[i];
      val = typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
    } else {
      const e = channels.elevation_m?.[i];
      val = typeof e === "number" && Number.isFinite(e) ? e : null;
    }

    pts.push({ lat, lon, val });
  }

  return pts;
}

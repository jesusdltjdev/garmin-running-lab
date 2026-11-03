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

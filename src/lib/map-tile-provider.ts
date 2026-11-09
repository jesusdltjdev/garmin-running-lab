/**
 * map-tile-provider.ts — Proveedor y resolutor de capas de teselas cartográficas (Leaflet)
 * Resuelve el problema del modo oscuro con marca de agua "API KEY REQUIRED" de CARTO.
 *
 * Diagnóstico de causa raíz:
 * CARTO actualizó sus políticas de servicio para su CDN (basemaps.cartocdn.com), requiriendo
 * una API key obligatoria. Para peticiones sin clave, no devuelve un error HTTP (401/403)
 * sino un HTTP 200 OK con la imagen de la tesela sobreimpresa con el texto "API KEY REQUIRED".
 * Debido a esto, los eventos 'tileerror' de Leaflet nunca se disparan.
 *
 * Este módulo garantiza:
 * 1. Zero-Watermark por defecto: Si no hay API key, utiliza OpenStreetMap con filtro CSS
 *    de inversión (.osm-dark-tiles) o Esri Dark Gray, evitando llamadas anónimas a Carto.
 * 2. Soporte nativo de Carto si el usuario suministra una API key (VITE_CARTO_API_KEY).
 * 3. Integridad para capas Satélite (Esri) y Relieve (OpenTopoMap).
 */

export type BaseMapLayer = "dark" | "satellite" | "topo";

export interface TileLayerConfig {
  id: BaseMapLayer;
  provider: "osm-dark" | "carto-dark" | "esri-dark" | "esri-satellite" | "opentopomap";
  url: string;
  options: {
    attribution: string;
    maxZoom: number;
    maxNativeZoom?: number;
    subdomains?: string;
    className?: string;
  };
}

export interface MapTileProviderOptions {
  cartoApiKey?: string | null;
  preferEsriDark?: boolean;
}

/**
 * Obtiene la API key de CARTO configurada en el entorno si existe.
 */
function getEnvCartoApiKey(): string | undefined {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string> })?.env;
    if (metaEnv?.VITE_CARTO_API_KEY) {
      return metaEnv.VITE_CARTO_API_KEY;
    }
  } catch {
    // Entorno no Vite / Node nativo
  }

  try {
    const proc = (globalThis as unknown as { process?: { env?: Record<string, string> } }).process;
    if (proc?.env?.VITE_CARTO_API_KEY || proc?.env?.CARTO_API_KEY) {
      return proc.env.VITE_CARTO_API_KEY || proc.env.CARTO_API_KEY;
    }
  } catch {
    // Fallback seguro
  }

  return undefined;
}

/**
 * Resuelve la configuración de capas de teselas para Leaflet de forma determinista y segura.
 */
export function resolveTileLayerConfig(
  mapStyle: BaseMapLayer,
  options: MapTileProviderOptions = {}
): TileLayerConfig {
  if (mapStyle === "satellite") {
    return {
      id: "satellite",
      provider: "esri-satellite",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      options: {
        attribution: "&copy; Esri World Imagery",
        maxZoom: 19
      }
    };
  }

  if (mapStyle === "topo") {
    return {
      id: "topo",
      provider: "opentopomap",
      url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
      options: {
        attribution: "&copy; OpenTopoMap",
        maxZoom: 17
      }
    };
  }

  // mapStyle === "dark"
  const candidateKey = options.cartoApiKey !== undefined ? options.cartoApiKey : getEnvCartoApiKey();
  const cleanApiKey = typeof candidateKey === "string" ? candidateKey.trim() : "";

  // Si el usuario configuró una clave de CARTO válida, utilizamos CARTO Dark Matter sin marca de agua
  if (cleanApiKey.length > 0) {
    return {
      id: "dark",
      provider: "carto-dark",
      url: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cleanApiKey)}`,
      options: {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        subdomains: "abcd",
        maxZoom: 20
      }
    };
  }

  // Si se prefiere Esri Dark Gray como mapa oscuro base
  if (options.preferEsriDark) {
    return {
      id: "dark",
      provider: "esri-dark",
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      options: {
        attribution: "&copy; Esri World Dark Gray",
        maxZoom: 19,
        maxNativeZoom: 16
      }
    };
  }

  // Solución Zero-Auth / Zero-Watermark por defecto:
  // OpenStreetMap estándar con clase CSS .osm-dark-tiles (inversión de matiz adaptada a la estética Cortex)
  return {
    id: "dark",
    provider: "osm-dark",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    options: {
      attribution: "&copy; OpenStreetMap contributors",
      className: "osm-dark-tiles",
      maxZoom: 19
    }
  };
}

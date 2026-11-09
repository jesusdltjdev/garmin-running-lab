import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Maximize2 } from "lucide-react";
import { ActivityFullDetail } from "../types/telemetry";
import { FullscreenModal } from "./FullscreenModal";
import {
  isValidLatLng,
  resolveSafeHoverCoord,
  sanitizeCoordinates,
  extractTelemetryTrackPoints,
  interpolateHexColor,
  MapColorMode
} from "../lib/geo-utils";
import { resolveTileLayerConfig, BaseMapLayer } from "../lib/map-tile-provider";
import { C } from "../design/tokens";

export type { MapColorMode };

interface InteractiveRunMapProps {
  activity: ActivityFullDetail;
  colorMode: MapColorMode;
  onColorModeChange?: (mode: MapColorMode) => void;
  hoverSampleIndex: number | null;
  height?: number | string;
  expandable?: boolean;
}

const COLOR_MODE_LABELS: Array<{ id: MapColorMode; label: string }> = [
  { id: "pace", label: "Ritmo" },
  { id: "hr", label: "Pulso" },
  { id: "power", label: "Potencia" },
  { id: "gct", label: "Contacto GCT" },
  { id: "cadence", label: "Cadencia" },
  { id: "vert_ratio", label: "Ratio Vert." },
  { id: "elevation", label: "Altitud" }
];

const LeafletMapCanvas: React.FC<{
  activity: ActivityFullDetail;
  colorMode: MapColorMode;
  hoverSampleIndex: number | null;
  mapStyle: BaseMapLayer;
  onMapStyleChange: (s: BaseMapLayer) => void;
  height: number | string;
  onExpandClick?: () => void;
}> = ({
  activity,
  colorMode,
  hoverSampleIndex,
  mapStyle,
  onMapStyleChange,
  height,
  onExpandClick
}) => {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const layersRef = useRef<L.LayerGroup | null>(null);
  const hoverMarkerRef = useRef<L.CircleMarker | null>(null);
  const lastActivityIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!mapElRef.current) return;
    const map = L.map(mapElRef.current, {
      zoomControl: false,
      attributionControl: true
    }).setView([37.15, -3.60], 14);
    L.control.zoom({ position: "bottomright" }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layersRef.current = group;

    const timer = setTimeout(() => map.invalidateSize(), 150);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      layersRef.current = null;
      hoverMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }

    const config = resolveTileLayerConfig(mapStyle);
    const tile = L.tileLayer(config.url, config.options);

    tile.addTo(map);
    tile.bringToBack();
    baseLayerRef.current = tile;
  }, [mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layersRef.current;
    if (!map || !group) return;

    group.clearLayers();
    hoverMarkerRef.current = null;

    const ch = activity.stream?.channels;
    const pts = extractTelemetryTrackPoints(ch, colorMode);

    if (pts.length >= 2) {
      const validVals = pts.map((p) => p.val).filter((v): v is number => v !== null && Number.isFinite(v));
      validVals.sort((a, b) => a - b);
      const p05 = validVals.length > 5 ? validVals[Math.floor(validVals.length * 0.05)] : (validVals[0] ?? 0);
      const p95 = validVals.length > 5 ? validVals[Math.floor(validVals.length * 0.95)] : (validVals[validVals.length - 1] ?? 1);
      const span = Math.max(1e-5, p95 - p05);

      const chunkSize = Math.max(2, Math.floor(pts.length / 110));
      for (let i = 0; i < pts.length - 1; i += chunkSize) {
        const slice = pts.slice(i, Math.min(pts.length, i + chunkSize + 1));
        const midVal = slice[Math.floor(slice.length / 2)].val;
        const norm = midVal !== null ? (midVal - p05) / span : 0.35;
        const color = interpolateHexColor(norm);
        L.polyline(
          slice.map((s) => [s.lat, s.lon] as [number, number]),
          { color, weight: 4.8, opacity: 0.95, lineCap: "round", lineJoin: "round" }
        ).addTo(group);
      }

      if (isValidLatLng(pts[0].lat, pts[0].lon)) {
        L.circleMarker([pts[0].lat, pts[0].lon], {
          radius: 6.5,
          color: C.canvas,
          weight: 2,
          fillColor: C.recoveryStrong,
          fillOpacity: 1
        })
          .bindTooltip("Inicio", { direction: "top" })
          .addTo(group);
      }

      const lastPt = pts[pts.length - 1];
      if (isValidLatLng(lastPt.lat, lastPt.lon)) {
        L.circleMarker([lastPt.lat, lastPt.lon], {
          radius: 6.5,
          color: C.canvas,
          weight: 2,
          fillColor: C.strainStrong,
          fillOpacity: 1
        })
          .bindTooltip("Meta", { direction: "top" })
          .addTo(group);
      }

      const bounds = L.latLngBounds(pts.map((p) => [p.lat, p.lon] as [number, number]));
      if (lastActivityIdRef.current !== activity.activity_id) {
        lastActivityIdRef.current = activity.activity_id;
        map.fitBounds(bounds, { padding: [26, 26] });
      }
      return;
    }

    const rawFallback = activity.gps_polyline?.length ? activity.gps_polyline : activity.route_preview;
    const fallbackCoords = sanitizeCoordinates(rawFallback);
    if (fallbackCoords.length >= 2) {
      L.polyline(fallbackCoords, { color: C.accent, weight: 4.5, opacity: 0.92 }).addTo(group);
      const bounds = L.latLngBounds(fallbackCoords);
      if (lastActivityIdRef.current !== activity.activity_id) {
        lastActivityIdRef.current = activity.activity_id;
        map.fitBounds(bounds, { padding: [26, 26] });
      }
    }
  }, [activity, colorMode]);

  useEffect(() => {
    const group = layersRef.current;
    const ch = activity.stream?.channels;
    if (!group || !ch) return;

    const safeCoord = resolveSafeHoverCoord(ch, hoverSampleIndex);

    if (!safeCoord) {
      if (hoverMarkerRef.current) {
        try {
          group.removeLayer(hoverMarkerRef.current);
        } catch {}
        hoverMarkerRef.current = null;
      }
      return;
    }

    try {
      if (!hoverMarkerRef.current) {
        hoverMarkerRef.current = L.circleMarker(safeCoord, {
          radius: 8,
          color: C.white,
          weight: 2.5,
          fillColor: C.accent,
          fillOpacity: 1
        }).addTo(group);
      } else {
        hoverMarkerRef.current.setLatLng(safeCoord);
      }
    } catch (err) {
      console.warn("[InteractiveRunMap] Fallo no crítico al actualizar marcador de hover:", err);
    }
  }, [hoverSampleIndex, activity]);

  return (
    <div
      className="relative w-full overflow-hidden rounded-[22px] border border-white/[0.08]"
      style={{ height: typeof height === "number" ? `${height}px` : height }}
    >
      <div ref={mapElRef} className="h-full w-full" />

      {/* Top-Right Controls: Layer Switcher + Fullscreen Expand */}
      <div className="absolute right-3 top-3 z-[500] flex items-center gap-1.5">
        <div className="flex gap-0.5 rounded-full border border-white/10 bg-surface-1/95 p-0.5 text-xs shadow-lg">
          {(
            [
              ["dark", "Oscuro"],
              ["satellite", "Satélite"],
              ["topo", "Relieve"]
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => onMapStyleChange(id)}
              className={`rounded-full px-2.5 py-1 font-semibold transition cursor-pointer ${
                mapStyle === id ? "bg-white text-slate-950" : "text-slate-300 hover:text-white"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {onExpandClick && (
          <button
            type="button"
            onClick={onExpandClick}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-surface-1/95 px-3 py-1.5 text-xs font-semibold text-slate-200 shadow-lg transition hover:border-sky-400/50 hover:text-white cursor-pointer"
            title="Ampliar mapa GPS a pantalla completa"
          >
            <Maximize2 className="h-3.5 w-3.5 text-sky-400" />
            <span>Ampliar</span>
          </button>
        )}
      </div>

      {/* Bottom-Left Gradient Scale */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex items-center gap-2 rounded-full border border-white/10 bg-surface-1/95 px-3 py-1.5 text-xs text-slate-300 shadow-lg">
        <span className="inline-block h-2 w-14 rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 via-amber-400 to-rose-500" />
        <span>Menor → Mayor intensidad ({COLOR_MODE_LABELS.find((c) => c.id === colorMode)?.label})</span>
      </div>
    </div>
  );
};

export const InteractiveRunMap: React.FC<InteractiveRunMapProps> = ({
  activity,
  colorMode,
  onColorModeChange,
  hoverSampleIndex,
  height = 380,
  expandable = true
}) => {
  const [mapStyle, setMapStyle] = useState<BaseMapLayer>("dark");
  const [expanded, setExpanded] = useState(false);
  const [internalColorMode, setInternalColorMode] = useState<MapColorMode>(colorMode);
  const [currentActivity, setCurrentActivity] = useState<ActivityFullDetail>(activity);

  useEffect(() => {
    setInternalColorMode(colorMode);
  }, [colorMode]);

  useEffect(() => {
    setCurrentActivity(activity);

    // Auto-recuperación de telemetría: si la actividad no trae stream.channels
    // (ej. llamada optimizada o payload parcial en home), se descarga el stream 1Hz en segundo plano
    if (!activity.stream?.channels && activity.activity_id) {
      let cancelled = false;
      fetch(`/api/v2/activity/${activity.activity_id}`)
        .then((r) => r.json())
        .then((doc) => {
          if (!cancelled && doc?.stream?.channels) {
            setCurrentActivity(doc);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [activity]);

  const handleColorModeChange = (mode: MapColorMode) => {
    setInternalColorMode(mode);
    onColorModeChange?.(mode);
  };

  const hasAnyGps =
    Boolean(currentActivity.stream?.channels?.lat?.some((v) => v !== null)) ||
    Boolean(currentActivity.gps_polyline?.length) ||
    Boolean(currentActivity.route_preview?.length);

  if (!hasAnyGps) {
    return (
      <div
        className="flex w-full flex-col items-center justify-center rounded-[22px] border border-white/[0.08] bg-canvas p-6 text-center"
        style={{ height: typeof height === "number" ? `${height}px` : height }}
      >
        <p className="text-sm font-semibold text-slate-200">Sesión Indoor / Sin Traza GPS</p>
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          Registrada sin señal satelital, manteniendo todos los canales internos de pulso, potencia y dinámica de carrera.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-2.5 flex flex-wrap gap-1">
        {COLOR_MODE_LABELS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => handleColorModeChange(m.id)}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
              internalColorMode === m.id
                ? "bg-white text-slate-950 font-semibold"
                : "border border-white/[0.08] bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <LeafletMapCanvas
        activity={currentActivity}
        colorMode={internalColorMode}
        hoverSampleIndex={hoverSampleIndex}
        mapStyle={mapStyle}
        onMapStyleChange={setMapStyle}
        height={height}
        onExpandClick={expandable ? () => setExpanded(true) : undefined}
      />

      {expandable && (
        <FullscreenModal
          open={expanded}
          onClose={() => setExpanded(false)}
          title={`${currentActivity.name} · Cartografía Biométrica Interactiva`}
          subtitle={`${Number(currentActivity.distance_km || 0).toFixed(2)} km · Ritmo ${currentActivity.avg_pace || "—"} (GAP ${currentActivity.avg_gap_pace || currentActivity.avg_pace || "—"}) · FC ${currentActivity.avg_heart_rate || "—"} bpm · ${currentActivity.avg_power ? `${currentActivity.avg_power} W` : ""}`}
          actionableTip="Colorea el recorrido por Contacto GCT o Ratio Vertical para localizar exactamente en qué calles, giros o repechos pierdes eficiencia mecánica."
          headerActions={
            <div className="apple-segmented">
              {COLOR_MODE_LABELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleColorModeChange(m.id)}
                  className={`apple-segmented-btn ${internalColorMode === m.id ? "apple-segmented-btn-active" : ""}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          }
        >
          <LeafletMapCanvas
            activity={currentActivity}
            colorMode={internalColorMode}
            hoverSampleIndex={hoverSampleIndex}
            mapStyle={mapStyle}
            onMapStyleChange={setMapStyle}
            height="72vh"
          />
        </FullscreenModal>
      )}
    </>
  );
};

import React from "react";
import { buildSvgPathFromCoords } from "../lib/formatters";
import { C } from "../design/tokens";

interface RouteMiniMapProps {
  coords: Array<[number, number]>;
  width?: number;
  height?: number;
  stroke?: string;
}

export const RouteMiniMap: React.FC<RouteMiniMapProps> = ({
  coords,
  width = 160,
  height = 84,
  stroke = C.accent
}) => {
  const d = buildSvgPathFromCoords(coords, width, height, 8);
  if (!d) {
    return (
      <div
        style={{ width, height }}
        className="flex items-center justify-center rounded-xl border border-slate-800/70 bg-slate-950/60 text-xs text-slate-600"
      >
        Sin traza GPS
      </div>
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="rounded-xl border border-slate-800/80 bg-canvas"
    >
      <defs>
        <filter id="routeGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#routeGlow)"
      />
    </svg>
  );
};

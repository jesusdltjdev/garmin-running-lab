import React from "react";
import { buildSvgPathFromCoords } from "../lib/formatters";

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
  stroke = "#38bdf8"
}) => {
  const d = buildSvgPathFromCoords(coords, width, height, 8);
  if (!d) {
    return (
      <div
        style={{ width, height }}
        className="flex items-center justify-center rounded-xl border border-slate-800/70 bg-slate-950/60 text-[11px] text-slate-600"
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
      className="rounded-xl border border-slate-800/80 bg-[#080c14]"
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

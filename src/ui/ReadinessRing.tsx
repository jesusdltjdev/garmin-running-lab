import React, { useEffect, useState } from "react";

export interface ReadinessRingProps {
  score: number;
  size?: number;
  strokeWidth?: number;
  color: string;
  label: string;
  sublabel?: React.ReactNode;
  ariaLabel?: string;
}

/**
 * Anillo de disposición con interpolación GPU mediante `@property --ring-progress`
 * y contador numérico tabular (SPEC-06 FR-3.5). Respeta `prefers-reduced-motion`.
 */
export const ReadinessRing: React.FC<ReadinessRingProps> = ({
  score,
  size = 160,
  strokeWidth = 11,
  color,
  label,
  sublabel,
  ariaLabel
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const id = requestAnimationFrame(() => setProgress(clamped / 100));
    return () => cancelAnimationFrame(id);
  }, [clamped]);

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-label={ariaLabel || `${label}: ${clamped} sobre 100`}
      className="relative flex shrink-0 items-center justify-center self-center sm:self-auto"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.07)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className="readiness-ring-arc"
          style={
            {
              "--ring-progress": progress,
              "--ring-circumference": circumference
            } as React.CSSProperties
          }
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-eyebrow text-fg-muted">{label}</span>
        <span className="font-display font-mono-num text-4xl font-extrabold tracking-tight text-fg sm:text-5xl">
          {clamped}
        </span>
        {sublabel && <div className="mt-0.5 text-xs font-semibold">{sublabel}</div>}
      </div>
    </div>
  );
};

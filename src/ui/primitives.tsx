import React, { useId, useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { cn } from "../lib/cn";

export type SemanticTone =
  | "accent"
  | "recovery"
  | "chronic"
  | "threshold"
  | "strain"
  | "neuro"
  | "neutral";

const TONE_STYLES: Record<
  SemanticTone,
  {
    pillBg: string;
    pillBorder: string;
    text: string;
    dot: string;
    iconBg: string;
    glow: string;
  }
> = {
  accent: {
    pillBg: "bg-sky-500/12",
    pillBorder: "border-sky-400/30",
    text: "text-sky-300",
    dot: "bg-sky-400",
    iconBg: "bg-sky-500/15 text-sky-300",
    glow: "from-sky-500/12"
  },
  recovery: {
    pillBg: "bg-emerald-500/12",
    pillBorder: "border-emerald-400/30",
    text: "text-emerald-300",
    dot: "bg-emerald-400",
    iconBg: "bg-emerald-500/15 text-emerald-300",
    glow: "from-emerald-500/12"
  },
  chronic: {
    pillBg: "bg-cyan-500/12",
    pillBorder: "border-cyan-400/30",
    text: "text-cyan-300",
    dot: "bg-cyan-400",
    iconBg: "bg-cyan-500/15 text-cyan-300",
    glow: "from-cyan-500/12"
  },
  threshold: {
    pillBg: "bg-amber-500/12",
    pillBorder: "border-amber-400/30",
    text: "text-amber-300",
    dot: "bg-amber-400",
    iconBg: "bg-amber-500/15 text-amber-300",
    glow: "from-amber-500/12"
  },
  strain: {
    pillBg: "bg-rose-500/12",
    pillBorder: "border-rose-400/30",
    text: "text-rose-300",
    dot: "bg-rose-400",
    iconBg: "bg-rose-500/15 text-rose-300",
    glow: "from-rose-500/12"
  },
  neuro: {
    pillBg: "bg-purple-500/12",
    pillBorder: "border-purple-400/30",
    text: "text-purple-300",
    dot: "bg-purple-400",
    iconBg: "bg-purple-500/15 text-purple-300",
    glow: "from-purple-500/12"
  },
  neutral: {
    pillBg: "bg-white/[0.05]",
    pillBorder: "border-white/12",
    text: "text-fg-secondary",
    dot: "bg-slate-400",
    iconBg: "bg-white/[0.06] text-fg-secondary",
    glow: "from-white/[0.04]"
  }
};

/* ==========================================================================
   1. Card — Superficie Obsidian con Container Queries (FR-2.1, FR-2.4, FR-2.5)
   ========================================================================== */
export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "hero" | "inset";
  interactive?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
  as?: "div" | "section" | "article";
}

const PADDING_MAP = {
  none: "",
  sm: "p-4 sm:p-5",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8"
};

export const Card: React.FC<CardProps> = ({
  variant = "default",
  interactive = false,
  padding = "md",
  as: Tag = "div",
  className,
  children,
  ...rest
}) => {
  const baseClass =
    variant === "hero"
      ? "obs-card-hero"
      : variant === "inset"
      ? "rounded-2xl border border-line bg-white/[0.025]"
      : "obs-card";

  return (
    <Tag
      className={cn(
        baseClass,
        interactive && "obs-card-interactive",
        PADDING_MAP[padding],
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
};

/* ==========================================================================
   2. StatusPill / Badge — Nunca depende solo del color (FR-2.1, FR-3.3)
   ========================================================================== */
export interface StatusPillProps {
  tone?: SemanticTone;
  icon?: React.ComponentType<{ className?: string }>;
  pulse?: boolean;
  symbol?: string;
  children: React.ReactNode;
  className?: string;
}

const DEFAULT_SYMBOLS: Record<SemanticTone, string> = {
  recovery: "●",
  accent: "◆",
  chronic: "◈",
  threshold: "▲",
  strain: "■",
  neuro: "✦",
  neutral: "•"
};

export const StatusPill: React.FC<StatusPillProps> = ({
  tone = "neutral",
  icon: Icon,
  pulse = false,
  symbol,
  children,
  className
}) => {
  const st = TONE_STYLES[tone];
  const sym = symbol ?? DEFAULT_SYMBOLS[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight",
        st.pillBg,
        st.pillBorder,
        st.text,
        className
      )}
    >
      {Icon ? (
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      ) : pulse ? (
        <span className={cn("h-2 w-2 rounded-full animate-pulse", st.dot)} aria-hidden />
      ) : (
        <span className="font-mono-num text-[10px] leading-none opacity-85" aria-hidden>
          {sym}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
};

/* ==========================================================================
   3. StatTile — Tarjeta KPI con Container Queries + Sparkline (FR-2.1, FR-2.4)
   ========================================================================== */
export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  delta?: string;
  deltaTone?: SemanticTone;
  subtitle?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: SemanticTone;
  sparkline?: React.ReactNode;
  onClick?: () => void;
  actionLabel?: string;
  className?: string;
}

export const StatTile: React.FC<StatTileProps> = ({
  label,
  value,
  unit,
  delta,
  deltaTone = "neutral",
  subtitle,
  icon: Icon,
  tone = "accent",
  sparkline,
  onClick,
  actionLabel,
  className
}) => {
  const st = TONE_STYLES[tone];
  const interactive = Boolean(onClick);

  const content = (
    <>
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {Icon && (
            <span
              className={cn(
                "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl",
                st.iconBg
              )}
              aria-hidden
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
          <span className="truncate text-eyebrow text-fg-muted">{label}</span>
        </div>
        {delta && <StatusPill tone={deltaTone}>{delta}</StatusPill>}
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 font-mono-num">
            <span className="text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
              {value}
            </span>
            {unit && <span className="text-xs font-medium text-fg-muted">{unit}</span>}
          </div>
          {subtitle && (
            <div className="mt-1.5 text-xs leading-relaxed text-fg-muted">{subtitle}</div>
          )}
        </div>
        {sparkline && <div className="stat-tile-sparkline shrink-0">{sparkline}</div>}
      </div>

      {actionLabel && (
        <div className="mt-3 border-t border-line pt-2.5 text-xs font-semibold text-accent">
          {actionLabel} →
        </div>
      )}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "obs-card obs-card-interactive w-full p-5 text-left cursor-pointer",
          className
        )}
      >
        {content}
      </button>
    );
  }

  return <div className={cn("obs-card p-5", className)}>{content}</div>;
};

/* ==========================================================================
   4. SegmentedControl — Control segmentado accesible con teclado (FR-2.1)
   ========================================================================== */
export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ComponentType<{ className?: string }>;
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "md",
  className
}: SegmentedControlProps<T>) {
  const onKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const next = options[(idx + 1) % options.length];
      if (next) onChange(next.value);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const prev = options[(idx - 1 + options.length) % options.length];
      if (prev) onChange(prev.value);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn("apple-segmented flex-wrap", className)}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, idx)}
            className={cn(
              "apple-segmented-btn inline-flex items-center gap-1.5",
              size === "sm" && "px-2.5 py-1 text-xs",
              active && "apple-segmented-btn-active"
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 font-mono-num text-[11px]",
                  active ? "bg-black/15 text-canvas" : "bg-white/10 text-fg-secondary"
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   5. SectionHeader — Cabecera editorial consistente (FR-2.1)
   ========================================================================== */
export interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: SemanticTone;
  actions?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  tone = "accent",
  actions,
  className
}) => {
  const st = TONE_STYLES[tone];
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow && (
          <div className={cn("flex items-center gap-1.5 text-eyebrow", st.text)}>
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
            <span>{eyebrow}</span>
          </div>
        )}
        <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight text-fg sm:text-2xl">
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-xs text-fg-muted sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
};

/* ==========================================================================
   6. Disclosure — Divulgación Progresiva accesible (FR-2.1, FR-4.1)
   ========================================================================== */
export interface DisclosureProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Disclosure: React.FC<DisclosureProps> = ({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
  className
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <div className={cn("obs-card overflow-hidden", className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-white/[0.025] sm:px-6 cursor-pointer"
      >
        <div className="min-w-0">
          <div className="font-display text-sm font-bold text-fg sm:text-base">{title}</div>
          {subtitle && <div className="mt-0.5 text-xs text-fg-muted">{subtitle}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          {badge}
          <span
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full border border-line bg-white/[0.04] text-fg-muted transition-transform duration-200",
              open && "rotate-180 text-fg"
            )}
            aria-hidden
          >
            <ChevronDown className="h-4 w-4" />
          </span>
        </div>
      </button>

      {open && (
        <div
          id={panelId}
          className="border-t border-line px-5 py-5 animate-fade-in sm:px-6"
        >
          {children}
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   7. Tooltip — Explicación contextual accesible por hover/foco (FR-2.1)
   ========================================================================== */
export interface InfoTooltipProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({ label, children, className }) => {
  const id = useId();
  return (
    <span className={cn("group relative inline-flex items-center", className)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-fg-muted transition hover:bg-white/10 hover:text-fg"
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-xl border border-line-strong bg-surface-1/95 p-2.5 text-xs leading-relaxed text-fg-secondary opacity-0 shadow-xl transition group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
      >
        {children}
      </span>
    </span>
  );
};

import React from "react";
import { cn } from "../lib/cn";

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn("skeleton", className)} aria-hidden="true" />
);

/**
 * Skeleton con la forma exacta de una vista científica para `Suspense`
 * (SPEC-06 FR-2.2: evita saltos de layout, CLS ≈ 0).
 */
export const ViewSkeleton: React.FC<{ title?: string }> = ({ title }) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={title ? `Cargando ${title}` : "Cargando módulo científico"}
    className="space-y-6 animate-fade-in"
  >
    {/* Hero Banner Skeleton */}
    <div className="obs-card-hero p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-3">
          <Skeleton className="h-3.5 w-36 rounded-full" />
          <Skeleton className="h-8 w-72 sm:w-96" />
          <Skeleton className="h-4 w-64 sm:w-80" />
        </div>
        <div className="flex gap-2.5">
          <Skeleton className="h-9 w-28 rounded-full" />
          <Skeleton className="h-9 w-32 rounded-full" />
        </div>
      </div>
    </div>

    {/* 4 KPI Tiles Row */}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="obs-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-3.5 w-40" />
        </div>
      ))}
    </div>

    {/* Main Chart + Side Panel */}
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="obs-card p-6 lg:col-span-2 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <Skeleton className="h-[290px] w-full rounded-2xl" />
      </div>
      <div className="obs-card p-6 space-y-4">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    </div>
    <span className="sr-only">Cargando datos de la base local…</span>
  </div>
);

/**
 * Skeleton de arranque inicial de toda la aplicación (sustituye al spinner
 * sobre fondo negro en `App.tsx`).
 */
export const AppBootstrapSkeleton: React.FC = () => (
  <div className="flex min-h-screen bg-canvas text-fg">
    <aside className="hidden w-[264px] shrink-0 flex-col justify-between border-r border-line bg-surface-1/60 p-4 lg:flex">
      <div className="space-y-6">
        <div className="flex items-center gap-3 px-2 py-1">
          <Skeleton className="h-9 w-9 rounded-2xl" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-2.5 w-20" />
          </div>
        </div>
        <div className="space-y-2">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-11 w-full rounded-2xl" />
          ))}
        </div>
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
    </aside>
    <div className="flex flex-1 flex-col">
      <div className="border-b border-line px-6 py-4">
        <div className="mx-auto flex max-w-[1520px] items-center justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <div className="flex gap-2.5">
            <Skeleton className="h-9 w-44 rounded-full" />
            <Skeleton className="h-9 w-28 rounded-full" />
          </div>
        </div>
      </div>
      <main className="mx-auto w-full max-w-[1520px] flex-1 px-5 py-6 sm:px-8 sm:py-8">
        <ViewSkeleton />
      </main>
    </div>
  </div>
);

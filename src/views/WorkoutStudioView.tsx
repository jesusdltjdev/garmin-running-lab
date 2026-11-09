import React, { useEffect, useState } from "react";
import {
  Calendar,
  Eye,
  Maximize2,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  Watch,
  Zap
} from "lucide-react";
import {
  BootstrapPayload,
  RunningWorkoutPayload,
  SavedWorkoutItem,
  StrengthWorkoutPayload,
  WorkoutTemplate
} from "../types/telemetry";
import { FullscreenModal } from "../components/FullscreenModal";

interface WorkoutStudioViewProps {
  data: BootstrapPayload;
  initialTemplate: WorkoutTemplate | null;
}

interface PreviewResponse {
  name: string;
  summary: string;
  estimated_duration_seconds?: number;
  warnings: string[];
  confirmation_token: string;
  exercises?: Array<{ query: string; matched_label: string; confidence: string }>;
}

export const WorkoutStudioView: React.FC<WorkoutStudioViewProps> = ({ data, initialTemplate }) => {
  const catalog = data.coach.workout_catalog;
  const zones = data.coach.physiological_zones;

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    initialTemplate?.id || data.coach.recommended_workout.id
  );
  const [sport, setSport] = useState<"running" | "strength">(
    initialTemplate?.sport || data.coach.recommended_workout.sport
  );
  const [jsonEditorText, setJsonEditorText] = useState<string>("");
  const [scheduleDate, setScheduleDate] = useState<string>(new Date().toISOString().slice(0, 10));

  const [previewData, setPreviewData] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [editorModalOpen, setEditorModalOpen] = useState(false);

  const [library, setLibrary] = useState<SavedWorkoutItem[]>(data.athlete.saved_workouts || []);
  const [deleteConfirmMap, setDeleteConfirmMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const tpl = initialTemplate || catalog.find((c) => c.id === selectedTemplateId) || catalog[0];
    if (tpl) {
      setSelectedTemplateId(tpl.id);
      setSport(tpl.sport);
      setJsonEditorText(JSON.stringify(tpl.garmin_payload, null, 2));
      setPreviewData(null);
      setFeedback(null);
    }
  }, [initialTemplate]);

  const handleSelectTemplate = (tpl: WorkoutTemplate) => {
    setSelectedTemplateId(tpl.id);
    setSport(tpl.sport);
    setJsonEditorText(JSON.stringify(tpl.garmin_payload, null, 2));
    setPreviewData(null);
    setFeedback(null);
  };

  const handlePreview = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const parsed: RunningWorkoutPayload | StrengthWorkoutPayload = JSON.parse(jsonEditorText);
      const res = await fetch("/api/v2/workouts/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sport, workout: parsed })
      });
      const out = await res.json();
      if (!res.ok || out.error) throw new Error(out.error || "Fallo en previsualización");
      setPreviewData(out);
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "JSON de sesión inválido" });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndSchedule = async (withSchedule: boolean) => {
    if (!previewData?.confirmation_token) return;
    setBusy(true);
    setFeedback(null);
    try {
      const parsed = JSON.parse(jsonEditorText);
      const res = await fetch("/api/v2/workouts/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sport,
          workout: parsed,
          confirmation_token: previewData.confirmation_token,
          confirm: true,
          schedule_date: withSchedule ? scheduleDate : null
        })
      });
      const out = await res.json();
      if (!res.ok || out.error) throw new Error(out.error || "Fallo al crear sesión en Garmin Connect");
      setFeedback({
        type: "ok",
        text: withSchedule
          ? `¡Sesión '${out.name}' creada (ID ${out.workout_id}) y programada el ${scheduleDate}! Se enviará automáticamente a tu Forerunner 265 al sincronizar.`
          : `¡Sesión '${out.name}' guardada en tu biblioteca de Garmin Connect (ID ${out.workout_id})!`
      });
      setPreviewData(null);
      await refreshLibraryLive();
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Error de red con Garmin Connect" });
    } finally {
      setBusy(false);
    }
  };

  const refreshLibraryLive = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/v2/workouts?live=1");
      const out = await res.json();
      if (out.workouts) setLibrary(out.workouts);
    } catch {}
    setBusy(false);
  };

  const handleScheduleExisting = async (workoutId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v2/workouts/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workout_id: workoutId, date: scheduleDate })
      });
      const out = await res.json();
      if (!res.ok || out.error) throw new Error(out.error || "No se pudo agendar");
      setFeedback({ type: "ok", text: out.status || `Entrenamiento ${workoutId} agendado para ${scheduleDate}.` });
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Error al agendar" });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteStep = async (workoutId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const existingToken = deleteConfirmMap[workoutId] || "";
      const res = await fetch("/api/v2/workouts/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workout_id: workoutId,
          confirmation_token: existingToken,
          confirm: Boolean(existingToken)
        })
      });
      const out = await res.json();
      if (!res.ok || out.error) throw new Error(out.error || "No se pudo eliminar");
      if (!out.deleted && out.confirmation_token) {
        setDeleteConfirmMap((prev) => ({ ...prev, [workoutId]: out.confirmation_token }));
        setFeedback({
          type: "ok",
          text: `Confirmación lista para '${out.name}'. Pulsa de nuevo Eliminar para borrar definitivamente.`
        });
      } else if (out.deleted) {
        setDeleteConfirmMap((prev) => {
          const next = { ...prev };
          delete next[workoutId];
          return next;
        });
        setLibrary((prev) => prev.filter((w) => w.workout_id !== workoutId));
        setFeedback({ type: "ok", text: out.status });
      }
    } catch (e: unknown) {
      setFeedback({ type: "err", text: e instanceof Error ? e.message : "Error al eliminar" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top Banner + Personalized Zones Table */}
      <div className="grid grid-cols-1 gap-7 xl:grid-cols-12">
        <div className="obs-card p-6 xl:col-span-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
            <Watch className="h-3.5 w-3.5" />
            Zonas Calibradas · {data.athlete.profile.primary_device.name}
          </div>
          <h2 className="mt-1 text-lg font-bold text-white">
            CS ({data.performance.critical_speed.cs_pace_min_km}) & LTHR ({data.athlete.profile.thresholds.lthr_bpm} bpm)
          </h2>

          <div className="mt-4 space-y-2.5">
            {zones.map((z) => (
              <div
                key={z.zone}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: z.color }} />
                  <div>
                    <span className="font-bold text-white">{z.zone}</span> ·{" "}
                    <span className="text-slate-300">{z.name}</span>
                  </div>
                </div>
                <div className="font-mono-num text-xs text-sky-300">
                  {z.pace_range} · <span className="text-rose-300">{z.hr_range}</span> ·{" "}
                  <span className="text-violet-300">{z.power_range}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI Calibrated Workout Templates */}
        <div className="obs-card p-6 xl:col-span-7">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Zap className="h-3.5 w-3.5" />
            Catálogo Científico Pre-Calibrado (6 Protocolos)
          </div>
          <h2 className="mt-1 mb-4 text-lg font-bold text-white">
            Elige una sesión estructurada para validar y enviar al reloj
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {catalog.map((tpl) => {
              const active = tpl.id === selectedTemplateId;
              return (
                <button
                  key={tpl.id}
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                    active
                      ? "border-sky-400/60 bg-sky-400/10 shadow-sm"
                      : "border-white/[0.07] bg-white/[0.02] hover:border-white/[0.15] hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-eyebrow font-bold uppercase tracking-wider text-sky-400">{tpl.category}</span>
                    <span className="font-mono-num text-xs text-slate-400">
                      {tpl.estimated_duration_min}m · ~{tpl.estimated_tss} TSS
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-bold text-white">{tpl.garmin_payload.name}</div>
                  <div className="mt-1 text-xs text-emerald-300/90 line-clamp-1">{tpl.badge}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Two-Step Safe Builder + Garmin Connect Library */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <div className="obs-card p-6 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Constructor Estructurado ({sport === "running" ? "Carrera" : "Fuerza"})
              </h3>
              <p className="text-xs text-slate-400">
                Flujo seguro en 2 pasos: 1) Previsualizar estructura → 2) Subir y programar en tu reloj
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Calendar className="h-3.5 w-3.5 text-sky-400" />
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 font-mono-num text-xs text-white"
              />
              <button
                onClick={() => setEditorModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/[0.09] hover:text-white cursor-pointer"
              >
                <Maximize2 className="h-3 w-3 text-sky-400" />
                Ampliar
              </button>
            </div>
          </div>

          <textarea
            value={jsonEditorText}
            onChange={(e) => {
              setJsonEditorText(e.target.value);
              setPreviewData(null);
            }}
            rows={13}
            spellCheck={false}
            className="w-full rounded-2xl border border-white/[0.08] bg-black/70 p-4 font-mono-num text-xs leading-relaxed text-sky-100 focus:border-sky-400/50 focus:outline-none"
          />

          {feedback && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs ${
                feedback.type === "ok"
                  ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-200"
                  : "border-rose-500/40 bg-rose-500/12 text-rose-200"
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              disabled={busy}
              onClick={handlePreview}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              1. Previsualizar & Validar
            </button>

            {previewData && (
              <>
                <button
                  disabled={busy}
                  onClick={() => handleCreateAndSchedule(true)}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-400 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-300 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  2. Subir y Programar ({scheduleDate})
                </button>
                <button
                  disabled={busy}
                  onClick={() => handleCreateAndSchedule(false)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/[0.12] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Solo Guardar
                </button>
              </>
            )}
          </div>

          {previewData && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  Validación Oficial Garmin Superada
                </span>
                <span className="font-mono-num text-xs text-slate-400">
                  HMAC: {previewData.confirmation_token}
                </span>
              </div>
              <pre className="whitespace-pre-wrap font-mono-num text-xs text-slate-200 bg-black/60 p-3.5 rounded-2xl border border-white/[0.07]">
                {previewData.summary}
              </pre>
              {previewData.warnings?.length > 0 && (
                <div className="text-xs text-amber-300">Avisos: {previewData.warnings.join(" | ")}</div>
              )}
            </div>
          )}
        </div>

        {/* Saved Workouts in Garmin Connect Account */}
        <div className="obs-card p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Biblioteca en Garmin Connect ({library.length})</h3>
                <p className="text-xs text-slate-400">Listas para sincronizar con tu Forerunner 265</p>
              </div>
              <button
                disabled={busy}
                onClick={refreshLibraryLive}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.08] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
                Refrescar
              </button>
            </div>

            {library.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-400">
                Tu biblioteca de entrenamientos estructurados está vacía. Selecciona una plantilla arriba y envíala en dos clics a tu reloj.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {library.map((w) => (
                  <div
                    key={w.workout_id}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{w.name}</div>
                      <div className="font-mono-num text-xs text-slate-500">
                        ID {w.workout_id} · {w.sport}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        disabled={busy}
                        onClick={() => handleScheduleExisting(w.workout_id)}
                        className="rounded-full bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                      >
                        Agendar {scheduleDate.slice(5)}
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => handleDeleteStep(w.workout_id)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                          deleteConfirmMap[w.workout_id]
                            ? "bg-rose-500 text-white"
                            : "bg-rose-500/12 text-rose-400 hover:bg-rose-500/25"
                        }`}
                        title="Eliminar de Garmin Connect"
                        aria-label={`Eliminar entrenamiento ${w.name} de Garmin Connect`}
                      >
                        {deleteConfirmMap[w.workout_id] ? "Confirmar" : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 text-xs text-slate-400">
            <strong className="text-white">Sincronización directa:</strong> Al programar una sesión en una fecha, Garmin Connect la transfiere automáticamente a tu Forerunner 265 y aparece al pulsar el botón Run esa mañana.
          </div>
        </div>
      </div>

      <FullscreenModal
        open={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        title="Editor JSON a Pantalla Completa · Garmin Workout Studio"
        subtitle="Edita pasos, repeticiones, cadencia objetivo o bandas de ritmo/FC con total amplitud"
      >
        <textarea
          value={jsonEditorText}
          onChange={(e) => {
            setJsonEditorText(e.target.value);
            setPreviewData(null);
          }}
          rows={24}
          spellCheck={false}
          className="w-full rounded-2xl border border-white/10 bg-black/80 p-5 font-mono-num text-xs leading-relaxed text-sky-100 focus:border-sky-400/50 focus:outline-none"
        />
      </FullscreenModal>
    </div>
  );
};

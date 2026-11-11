import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  AlertTriangle,
  X
} from "lucide-react";
import { PersonalAuthStatus } from "../types/telemetry";

interface ApiKeyModalProps {
  open: boolean;
  onClose: () => void;
  authStatus?: PersonalAuthStatus;
  onSuccess: () => void;
  syncProgress?: { active: boolean; pct: number; message: string };
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  open,
  onClose,
  authStatus,
  onSuccess,
  syncProgress
}) => {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    title: string;
    detail?: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setFeedback(null);
      setApiKeyInput("");
      setShowKey(false);
    }
  }, [open]);

  const isConfigured = Boolean(authStatus?.configured);
  const isOnboarding = Boolean(authStatus?.needsOnboarding);

  const handleTestKey = async () => {
    const candidate = apiKeyInput.trim();
    if (!candidate && !isConfigured) {
      setFeedback({
        type: "error",
        title: "Introduce tu clave API",
        detail: "Pega tu Garmin Connect Personal API Key en el campo antes de probar la conexión."
      });
      return;
    }

    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v2/auth/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(candidate ? { apiKey: candidate } : {})
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      const actInfo = json.latestActivity
        ? ` · Última sesión detectada: "${json.latestActivity.name}" (${json.latestActivity.distanceKm} km)`
        : "";
      setFeedback({
        type: "success",
        title: `Conexión verificada con Garmin Connect (${json.athleteName || "Atleta"})`,
        detail: `Token Bearer oficial de 24h emitido correctamente${actInfo}.`
      });
    } catch (e: unknown) {
      setFeedback({
        type: "error",
        title: "No se pudo validar la clave API",
        detail: e instanceof Error ? e.message : "Error desconocido al conectar con Garmin Connect."
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveAndSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = apiKeyInput.trim();
    if (!candidate) {
      setFeedback({
        type: "error",
        title: "Campo vacío",
        detail: "Por favor, pega tu clave Personal API de Garmin Connect para guardarla."
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v2/auth/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: candidate,
          verify: true,
          autoSync: true
        })
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      setApiKeyInput("");
      setFeedback({
        type: "success",
        title: `¡Clave cifrada y guardada! (${json.maskedKey})`,
        detail: `Atleta conectado: ${json.athleteName}. Sincronizando tus carreras, telemetría 1 Hz y salud diaria en segundo plano...`
      });
      onSuccess();
    } catch (e: unknown) {
      setFeedback({
        type: "error",
        title: "Error al guardar la clave API",
        detail: e instanceof Error ? e.message : "No se pudo guardar la clave."
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setRemoving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/v2/auth/api-key", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "No se pudo eliminar la clave");
      }
      setFeedback({
        type: "info",
        title: "Clave API desconectada y eliminada del almacén local",
        detail: "Puedes introducir una nueva clave cuando quieras."
      });
      onSuccess();
    } catch (e: unknown) {
      setFeedback({
        type: "error",
        title: "Error al desconectar",
        detail: e instanceof Error ? e.message : "Error inesperado."
      });
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md animate-fadeIn" />
        <Dialog.Content
          aria-describedby="api-key-modal-description"
          className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 max-h-[90vh] overflow-y-auto rounded-3xl border border-line-strong bg-canvas/95 p-6 sm:p-8 text-fg shadow-2xl backdrop-blur-2xl focus:outline-none"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-emerald-400 text-slate-950 shadow-lg shadow-sky-500/20">
                <KeyRound className="h-6 w-6 stroke-[2.2]" aria-hidden />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 border border-accent/30 px-2.5 py-0.5 text-xs font-semibold text-accent mb-1">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  <span>{isOnboarding ? "Bienvenida Beta · Acceso Local Seguro" : "Bóveda Cifrada AES-256-GCM"}</span>
                </div>
                <Dialog.Title className="font-display text-xl font-bold tracking-tight text-fg">
                  {isOnboarding
                    ? "Conecta tu Garmin Connect Personal API"
                    : "Configuración Segura de API Garmin"}
                </Dialog.Title>
              </div>
            </div>

            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Cerrar ventana de configuración de API"
                className="rounded-xl border border-line p-2 text-fg-muted transition hover:bg-white/[0.06] hover:text-fg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <p id="api-key-modal-description" className="mt-3 text-xs leading-relaxed text-fg-secondary">
            Introduce tu clave oficial de <strong>Garmin Connect Personal API</strong> para desbloquear y sincronizar
            automáticamente todas tus sesiones de carrera, ciclismo, natación, rutas GPS 1 Hz, sueño y VFC nocturna.
            Tu clave se cifra localmente en tu ordenador (<code className="text-sky-300">AES-256-GCM</code>) y nunca
            se envía a ningún servidor externo.
          </p>

          {/* Current Status Card */}
          <div className="mt-5 rounded-2xl border border-line bg-white/[0.03] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`h-2.5 w-2.5 rounded-full ${
                    isConfigured
                      ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.7)]"
                      : authStatus?.hasOAuthTokens
                      ? "bg-sky-400"
                      : "bg-amber-400"
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold text-fg">
                    {isConfigured
                      ? `Clave Personal API Activa (${authStatus?.maskedKey})`
                      : authStatus?.hasOAuthTokens
                      ? "Sesión OAuth Activa (Sin clave Personal API registrada)"
                      : "Sin clave API configurada"}
                  </div>
                  <div className="text-xs text-fg-muted">
                    {isConfigured
                      ? `Almacenamiento cifrado en reposo · ${authStatus?.totalActivities ?? 0} actividades en base de datos local`
                      : "Pega tu clave abajo para sincronizar todos tus datos de Garmin Connect en 1 clic."}
                  </div>
                </div>
              </div>

              {isConfigured && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={testing}
                    onClick={handleTestKey}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-fg-secondary transition hover:bg-white/[0.1] hover:text-fg disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
                    <span>Verificar estado</span>
                  </button>
                  <button
                    type="button"
                    disabled={removing}
                    onClick={handleDisconnect}
                    title="Eliminar clave guardada de este equipo"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Desconectar</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Step-by-step instructions to get the key */}
          <div className="mt-5 rounded-2xl border border-sky-400/20 bg-sky-500/[0.05] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>¿Cómo obtener tu Garmin Personal API Key gratis en 30 segundos?</span>
              </div>
              <a
                href="https://developer.garmin.com/gc-developer-program/personal/personal-api/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-sky-400/15 px-2.5 py-1 text-xs font-semibold text-sky-300 transition hover:bg-sky-400/25"
              >
                <span>Abrir portal Garmin</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="mt-2.5 space-y-1.5 text-xs text-fg-secondary list-decimal list-inside">
              <li>
                Entra en el portal oficial de{" "}
                <a
                  href="https://developer.garmin.com/gc-developer-program/personal/personal-api/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-300 underline hover:text-sky-200"
                >
                  Garmin Connect Personal API
                </a>{" "}
                e inicia sesión con tu cuenta de Garmin.
              </li>
              <li>
                Pulsa en <strong>Generate API Key</strong> (marca los permisos de lectura <em>Fitness</em>,{" "}
                <em>Wellness</em> y <em>User</em>).
              </li>
              <li>Copia la clave generada y pégala en el cuadro seguro de abajo.</li>
            </ol>
          </div>

          {/* Form */}
          <form onSubmit={handleSaveAndSync} className="mt-5 space-y-4">
            <div>
              <label htmlFor="garmin-personal-api-key-input" className="block text-xs font-semibold text-fg mb-1.5">
                {isConfigured ? "Actualizar o reemplazar Garmin Personal API Key" : "Tu Garmin Personal API Key"}
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-fg-muted" aria-hidden />
                <input
                  id="garmin-personal-api-key-input"
                  type={showKey ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    isConfigured
                      ? `Clave actual guardada (${authStatus?.maskedKey}) — pega otra para reemplazarla`
                      : "Pega aquí tu Personal API Key de Garmin Connect..."
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full rounded-2xl border border-line-strong bg-white/[0.04] pl-10 pr-11 py-3 font-mono-num text-xs text-fg placeholder:text-fg-subtle focus:border-accent focus:bg-white/[0.07] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? "Ocultar clave API" : "Mostrar clave API"}
                  className="absolute right-3 rounded-lg p-1.5 text-fg-muted transition hover:bg-white/[0.08] hover:text-fg cursor-pointer"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Live Sync Progress inside Modal if syncing */}
            {syncProgress?.active && (
              <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3.5">
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-sky-300">
                  <span className="flex items-center gap-2">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    {syncProgress.message}
                  </span>
                  <span className="font-mono-num font-bold">{syncProgress.pct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                    style={{ width: `${syncProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            {/* Feedback Banner */}
            {feedback && (
              <div
                role="status"
                className={`rounded-2xl border p-3.5 text-xs ${
                  feedback.type === "success"
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    : feedback.type === "error"
                    ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
                    : "border-sky-400/30 bg-sky-500/10 text-sky-200"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                  ) : feedback.type === "error" ? (
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold">{feedback.title}</div>
                    {feedback.detail && <div className="mt-0.5 opacity-90 leading-relaxed">{feedback.detail}</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={testing || saving || !apiKeyInput.trim()}
                onClick={handleTestKey}
                className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-fg-secondary transition hover:bg-white/[0.09] hover:text-fg disabled:opacity-45 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? "animate-spin" : ""}`} />
                <span>{testing ? "Probando con Garmin..." : "Probar Clave"}</span>
              </button>

              <button
                type="submit"
                disabled={saving || !apiKeyInput.trim()}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-400 px-5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:opacity-95 disabled:opacity-45 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 stroke-[2.2]" />
                <span>
                  {saving
                    ? "Cifrando y Conectando..."
                    : "Guardar de Forma Segura y Sincronizar Todo"}
                </span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getBootstrapV2,
  getActivityFullV2,
  getDailyFullV2,
  loadMarkdownReports,
  invalidateRepositoryCache,
  evaluateRacePacingStrategy
} from "./server/data-repository.mjs";
import { invokeGarminWorkoutCli, refreshLocalWorkoutsCache } from "./server/mcp-workout-bridge.mjs";
import { syncIncremental } from "./scripts/sync-incremental.mjs";
import { detectSyncGaps } from "./server/sync-gap-detector.mjs";
import { formatDuration } from "./server/analytics/math-utils.mjs";
import { buildAiExportBundle, estimateAiExportBundle, getMasterSportsPrompt } from "./server/ai-export.mjs";
import { MCP_TOOLS, handleMcpToolCall } from "./server/mcp-server-handler.mjs";
import { GarminPersonalClient, getPersonalAuthStatus, resolvePersonalApiKey } from "./server/garmin-personal-client.mjs";
import { savePersonalApiKey, clearPersonalApiKey, isValidApiKeyFormat } from "./server/api-key-vault.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3333;
const dataDir = path.join(__dirname, "data");
const reportsDir = path.join(__dirname, "reports");
const distDir = path.join(__dirname, "dist");
const publicDir = path.join(__dirname, "public");

// SSE Clients for reactive reload & live sync progress
const sseClients = new Set();
let isSyncRunning = false;

function broadcastEvent(eventName, dataObj) {
  const payload = JSON.stringify(dataObj);
  for (const client of sseClients) {
    try {
      client.write(`event: ${eventName}\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Watch data/ and reports/ for changes with debouncing
let debounceTimer = null;
for (const watchTarget of [dataDir, reportsDir]) {
  if (fs.existsSync(watchTarget)) {
    try {
      fs.watch(watchTarget, { recursive: true }, (eventType, filename) => {
        if (!filename || filename.endsWith(".tmp")) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          invalidateRepositoryCache();
          broadcastEvent("reload", { timestamp: Date.now(), file: filename, eventType });
        }, 280);
      });
    } catch (err) {
      console.warn(`[Watcher] No se pudo observar ${watchTarget}:`, err.message);
    }
  }
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk.toString("utf-8");
      if (raw.length > 2_000_000) {
        reject(new Error("Payload demasiado grande"));
      }
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error(`JSON inválido: ${e.message}`));
      }
    });
    req.on("error", reject);
  });
}

// --- HTTP Server ---

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // 1. Live SSE stream
    if (pathname === "/api/live") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive"
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ syncing: isSyncRunning })}\n\n`);
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if ((pathname === "/api/ping" || pathname === "/healthz") && req.method === "GET") {
      sendJson(res, 200, { status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() });
      return;
    }

    // =========================================================================
    // V2 SCIENTIFIC API ENDPOINTS
    // =========================================================================

    if (pathname === "/api/v2/bootstrap" && req.method === "GET") {
      const boot = getBootstrapV2();
      const authStatus = getPersonalAuthStatus();
      sendJson(res, 200, { ...boot, auth_status: authStatus, syncing: isSyncRunning });
      return;
    }

    if (pathname === "/api/v2/auth/status" && req.method === "GET") {
      sendJson(res, 200, { ...getPersonalAuthStatus(), syncing: isSyncRunning });
      return;
    }

    if (pathname === "/api/v2/auth/test" && req.method === "POST") {
      const body = await readRequestBody(req);
      const candidateKey = body.apiKey ? String(body.apiKey).trim() : resolvePersonalApiKey();
      if (!candidateKey) {
        return sendJson(res, 400, {
          ok: false,
          error: "No se proporcionó ni existe ninguna clave API configurada."
        });
      }
      if (!isValidApiKeyFormat(candidateKey)) {
        return sendJson(res, 400, {
          ok: false,
          error: "El formato de la clave API no es válido (revisa que no contenga espacios y esté completa)."
        });
      }

      try {
        const client = new GarminPersonalClient({ apiKey: candidateKey });
        await client.getBearerToken(true);
        let displayName = null;
        try {
          const prof = await client.getUserProfileSettings();
          displayName = prof?.userData?.displayName || prof?.displayName || null;
        } catch {}
        let latestActivity = null;
        let athleteFullName = null;
        try {
          const acts = await client.getActivities({ start: 0, limit: 1 });
          if (Array.isArray(acts) && acts[0]) {
            athleteFullName = acts[0].ownerFullName || null;
            latestActivity = {
              activityId: acts[0].activityId,
              name: acts[0].activityName || "Actividad",
              startTime: acts[0].startTimeLocal || acts[0].startTimeGMT || null,
              distanceKm: acts[0].distance ? Number((acts[0].distance / 1000).toFixed(2)) : 0
            };
          }
        } catch {}

        return sendJson(res, 200, {
          ok: true,
          valid: true,
          athleteName: athleteFullName || displayName || "Atleta Garmin",
          latestActivity,
          status: getPersonalAuthStatus()
        });
      } catch (e) {
        return sendJson(res, 401, {
          ok: false,
          valid: false,
          error: `Garmin Connect rechazó la clave API: ${e.message}`
        });
      }
    }

    if (pathname === "/api/v2/auth/api-key" && req.method === "POST") {
      const body = await readRequestBody(req);
      const rawKey = String(body.apiKey || "").trim();
      const shouldVerify = body.verify !== false;
      const shouldAutoSync = Boolean(body.autoSync);

      if (!isValidApiKeyFormat(rawKey)) {
        return sendJson(res, 400, {
          ok: false,
          error: "La clave Personal API no tiene un formato válido. Cópiala completa desde Garmin Connect."
        });
      }

      let athleteName = "Atleta Garmin";
      let latestActivity = null;

      if (shouldVerify) {
        try {
          const client = new GarminPersonalClient({ apiKey: rawKey });
          await client.getBearerToken(true);
          try {
            const acts = await client.getActivities({ start: 0, limit: 1 });
            if (Array.isArray(acts) && acts[0]) {
              athleteName = acts[0].ownerFullName || athleteName;
              latestActivity = {
                activityId: acts[0].activityId,
                name: acts[0].activityName || "Actividad",
                startTime: acts[0].startTimeLocal || acts[0].startTimeGMT || null
              };
            }
          } catch {}
        } catch (e) {
          return sendJson(res, 401, {
            ok: false,
            error: `No se pudo verificar la clave en Garmin Connect: ${e.message}`
          });
        }
      }

      const savedInfo = savePersonalApiKey(rawKey);
      let syncStarted = false;

      if (shouldAutoSync && !isSyncRunning) {
        syncStarted = true;
        isSyncRunning = true;
        const gaps = detectSyncGaps();
        broadcastEvent("sync_progress", {
          step: "api_key_connected",
          pct: 4,
          message: `Clave verificada (${athleteName}). Iniciando sincronización con Garmin Connect...`
        });

        syncIncremental({
          limit: gaps.recommended_params.limit || 40,
          enrichActivities: gaps.recommended_params.enrich_activities || 25,
          streamLimit: gaps.recommended_params.stream_limit || 25,
          enrichDays: gaps.recommended_params.enrich_days || 21,
          preferPersonalApi: true,
          autoDetectGaps: false,
          onProgress: (prog) => broadcastEvent("sync_progress", prog)
        })
          .then((result) => {
            isSyncRunning = false;
            invalidateRepositoryCache();
            broadcastEvent("sync_progress", {
              step: "done",
              pct: 100,
              message: "Sincronización inicial completada con éxito.",
              result
            });
            broadcastEvent("reload", { timestamp: Date.now(), reason: "api_key_sync_complete" });
          })
          .catch((err) => {
            isSyncRunning = false;
            broadcastEvent("sync_progress", {
              step: "error",
              pct: 0,
              error: err.message,
              message: `Error de sincronización: ${err.message}`
            });
          });
      } else {
        broadcastEvent("reload", { timestamp: Date.now(), reason: "api_key_saved" });
      }

      return sendJson(res, 200, {
        ok: true,
        saved: true,
        maskedKey: savedInfo.maskedKey,
        athleteName,
        latestActivity,
        syncStarted,
        status: getPersonalAuthStatus()
      });
    }

    if (
      (pathname === "/api/v2/auth/api-key" && req.method === "DELETE") ||
      (pathname === "/api/v2/auth/disconnect" && req.method === "POST")
    ) {
      clearPersonalApiKey();
      broadcastEvent("reload", { timestamp: Date.now(), reason: "api_key_cleared" });
      return sendJson(res, 200, {
        ok: true,
        cleared: true,
        status: getPersonalAuthStatus()
      });
    }

    if (pathname.startsWith("/api/v2/activity/") && req.method === "GET") {
      const aid = pathname.replace("/api/v2/activity/", "").trim();
      const full = getActivityFullV2(aid);
      if (!full) return sendJson(res, 404, { error: "Actividad no encontrada en la base de datos local" });
      sendJson(res, 200, full);
      return;
    }

    if (pathname.startsWith("/api/v2/daily/") && req.method === "GET") {
      const dateStr = pathname.replace("/api/v2/daily/", "").trim();
      const fullDay = getDailyFullV2(dateStr);
      if (!fullDay) return sendJson(res, 404, { error: "Registro diario no encontrado" });
      sendJson(res, 200, fullDay);
      return;
    }

    if (pathname === "/api/v2/reports" && req.method === "GET") {
      sendJson(res, 200, loadMarkdownReports());
      return;
    }

    // AI Export & Chatbot Bridge Endpoints (Free LLMs / Local MCP)
    if (pathname === "/api/v2/export/ai-bundle" && req.method === "GET") {
      const options = Object.fromEntries(url.searchParams.entries());
      options.include_gps = options.include_gps === "true" || options.include_gps === "1";
      options.include_splits = options.include_splits !== "false";
      options.include_dynamics = options.include_dynamics !== "false";
      options.include_zones = options.include_zones !== "false";
      options.include_health = options.include_health === "true" || options.include_health === "1";
      const bundle = buildAiExportBundle(options);
      res.setHeader("Content-Disposition", `attachment; filename="cortex-run-ai-export-${options.sport || "all"}.json"`);
      sendJson(res, 200, bundle);
      return;
    }

    if (pathname === "/api/v2/export/estimate" && req.method === "GET") {
      const options = Object.fromEntries(url.searchParams.entries());
      options.include_gps = options.include_gps === "true" || options.include_gps === "1";
      options.include_splits = options.include_splits !== "false";
      options.include_dynamics = options.include_dynamics !== "false";
      options.include_zones = options.include_zones !== "false";
      options.include_health = options.include_health === "true" || options.include_health === "1";
      const estimate = estimateAiExportBundle(options);
      sendJson(res, 200, estimate);
      return;
    }

    if (pathname === "/api/v2/export/prompt" && req.method === "GET") {
      const sport = url.searchParams.get("sport") || "all";
      sendJson(res, 200, { sport, prompt: getMasterSportsPrompt(sport) });
      return;
    }

    // Local Background MCP Endpoint (JSON-RPC 2.0 over HTTP)
    if (pathname === "/mcp" || pathname === "/api/mcp") {
      if (req.method === "GET") {
        sendJson(res, 200, {
          name: "cortex-run-mcp",
          version: "2.5.0",
          status: "active",
          tools: MCP_TOOLS
        });
        return;
      }
      if (req.method === "POST") {
        const body = await readRequestBody(req);
        const { id, method, params } = body;
        if (method === "tools/list") {
          sendJson(res, 200, { jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
          return;
        }
        if (method === "tools/call") {
          const result = await handleMcpToolCall(params?.name, params?.arguments || {});
          sendJson(res, 200, { jsonrpc: "2.0", id, result });
          return;
        }
        sendJson(res, 200, { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
        return;
      }
    }

    if (pathname === "/api/v2/pacing-eval" && (req.method === "POST" || req.method === "GET")) {
      const body = req.method === "POST" ? await readRequestBody(req) : Object.fromEntries(url.searchParams.entries());
      const boot = getBootstrapV2();
      const result = evaluateRacePacingStrategy({
        distanceM: Number(body.distance_m) || 10000,
        targetDurationS: Number(body.target_duration_s ?? body.target_sec) || 2800,
        tempC: Number(body.temp_c ?? 16),
        humidityPct: Number(body.humidity_pct ?? 55),
        elevationGainM: Number(body.elevation_gain_m ?? 50),
        csMps: boot.performance.critical_speed.cs_mps,
        dPrimeM: boot.performance.critical_speed.d_prime_m,
        cpWatts: boot.performance.critical_power.cp_watts
      });
      sendJson(res, 200, result);
      return;
    }

    if ((pathname === "/api/v2/sync-gaps" || pathname === "/api/v2/sync/gaps") && req.method === "GET") {
      const gaps = detectSyncGaps();
      sendJson(res, 200, gaps);
      return;
    }

    if (pathname === "/api/v2/sync" && req.method === "POST") {
      if (isSyncRunning) {
        return sendJson(res, 202, { ok: true, already_running: true, message: "Sincronización ya en curso..." });
      }
      const body = await readRequestBody(req);
      const gaps = detectSyncGaps();

      // Calibrar automáticamente los límites según los huecos detectados
      const finalLimit = Number(body.limit) || gaps.recommended_params.limit;
      const finalEnrichActivities = Number(body.enrich_activities) || gaps.recommended_params.enrich_activities;
      const finalStreamLimit = Number(body.stream_limit) || gaps.recommended_params.stream_limit;
      const finalEnrichDays = Number(body.enrich_days) || gaps.recommended_params.enrich_days;

      isSyncRunning = true;
      broadcastEvent("sync_progress", {
        step: "gaps_detected",
        pct: 2,
        message: gaps.summary,
        gaps
      });

      syncIncremental({
        limit: finalLimit,
        enrichActivities: finalEnrichActivities,
        streamLimit: finalStreamLimit,
        enrichDays: finalEnrichDays,
        force: Boolean(body.force),
        autoDetectGaps: false,
        onProgress: (prog) => {
          broadcastEvent("sync_progress", prog);
        }
      })
        .then((result) => {
          isSyncRunning = false;
          invalidateRepositoryCache();
          broadcastEvent("sync_progress", { step: "done", pct: 100, message: "Base de datos local sincronizada y huecos rellenados.", result });
          broadcastEvent("reload", { timestamp: Date.now(), reason: "sync_complete" });
        })
        .catch((err) => {
          isSyncRunning = false;
          broadcastEvent("sync_progress", { step: "error", pct: 0, error: err.message, message: `Error de sincronización: ${err.message}` });
        });

      sendJson(res, 202, { ok: true, started: true, gaps_detected: gaps });
      return;
    }

    // Garmin Workout Studio Endpoints (Preview -> Create -> Schedule -> Delete)
    if (pathname === "/api/v2/workouts" && req.method === "GET") {
      if (url.searchParams.get("live") === "1") {
        const refreshed = await refreshLocalWorkoutsCache();
        invalidateRepositoryCache();
        return sendJson(res, 200, { workouts: refreshed, source: "garmin_live" });
      }
      const boot = getBootstrapV2();
      sendJson(res, 200, { workouts: boot.athlete.saved_workouts || [], source: "local_cache" });
      return;
    }

    if (pathname === "/api/v2/workouts/preview" && req.method === "POST") {
      const body = await readRequestBody(req);
      const sport = body.sport === "strength" ? "strength" : "running";
      const data = await invokeGarminWorkoutCli({
        action: sport === "strength" ? "preview_strength" : "preview_running",
        workout: body.workout
      });
      sendJson(res, 200, data);
      return;
    }

    if (pathname === "/api/v2/workouts/create" && req.method === "POST") {
      const body = await readRequestBody(req);
      const sport = body.sport === "strength" ? "strength" : "running";
      const data = await invokeGarminWorkoutCli({
        action: sport === "strength" ? "create_strength" : "create_running",
        workout: body.workout,
        confirmation_token: body.confirmation_token || "",
        confirm: Boolean(body.confirm),
        schedule_date: body.schedule_date || null
      });
      await refreshLocalWorkoutsCache().catch(() => {});
      invalidateRepositoryCache();
      broadcastEvent("reload", { timestamp: Date.now(), reason: "workout_created" });
      sendJson(res, 200, data);
      return;
    }

    if (pathname === "/api/v2/workouts/schedule" && req.method === "POST") {
      const body = await readRequestBody(req);
      const data = await invokeGarminWorkoutCli({
        action: "schedule",
        workout_id: body.workout_id,
        date: body.date
      });
      sendJson(res, 200, data);
      return;
    }

    if (pathname === "/api/v2/workouts/delete" && req.method === "POST") {
      const body = await readRequestBody(req);
      const data = await invokeGarminWorkoutCli({
        action: "delete",
        workout_id: body.workout_id,
        confirmation_token: body.confirmation_token || "",
        confirm: Boolean(body.confirm)
      });
      if (data.deleted) {
        await refreshLocalWorkoutsCache().catch(() => {});
        invalidateRepositoryCache();
        broadcastEvent("reload", { timestamp: Date.now(), reason: "workout_deleted" });
      }
      sendJson(res, 200, data);
      return;
    }

    // =========================================================================
    // LEGACY V1 ENDPOINTS (100% Backward Compatibility, Upgraded Math)
    // =========================================================================

    if (pathname === "/api/summary" && req.method === "GET") {
      const boot = getBootstrapV2();
      sendJson(res, 200, {
        timestamp: boot.meta.generated_at,
        daily: boot.today_snapshot.daily_raw,
        latest_metrics: boot.today_snapshot.autonomic,
        weekly_volume: {
          currentWeekKm: boot.volume.rolling_7d.current_km,
          prevWeekKm: boot.volume.rolling_7d.prev_km,
          runsThisWeek: boot.volume.rolling_7d.runs_count
        },
        last_activity: boot.latest_run || boot.activities[0] || null,
        total_activities: boot.meta.total_activities,
        polarized: boot.pmc.tid_windows.all
      });
      return;
    }

    if (pathname === "/api/health" && req.method === "GET") {
      const boot = getBootstrapV2();
      sendJson(res, 200, boot.autonomic_series);
      return;
    }

    if (pathname === "/api/activities" && req.method === "GET") {
      const boot = getBootstrapV2();
      sendJson(res, 200, boot.activities);
      return;
    }

    if (pathname.startsWith("/api/activity/") && req.method === "GET") {
      const aid = pathname.replace("/api/activity/", "").trim();
      const full = getActivityFullV2(aid, { skipStreamChannels: true });
      if (!full) return sendJson(res, 404, { error: "Actividad no encontrada" });
      sendJson(res, 200, full);
      return;
    }

    if (pathname === "/api/pmc" && req.method === "GET") {
      const boot = getBootstrapV2();
      sendJson(res, 200, {
        pmc: boot.pmc.series,
        polarized: boot.pmc.tid_windows.all
      });
      return;
    }

    if (pathname === "/api/bests" && req.method === "GET") {
      const boot = getBootstrapV2();
      const mmp = boot.performance.mmp_pace_curve;
      const b1k = mmp.find((x) => x.key === "1k");
      const b5k = mmp.find((x) => x.key === "5k");
      const rp = boot.performance.race_predictions;
      const maxElevAct = boot.activities.reduce(
        (best, a) => ((a.elevation_gain_meters || 0) > best.gain ? { gain: a.elevation_gain_meters, date: a.start_time, activityName: a.name } : best),
        { gain: 0, date: "", activityName: "" }
      );

      sendJson(res, 200, {
        best1k: b1k
          ? { paceSeconds: b1k.duration_s, paceStr: b1k.pace_min_km, date: b1k.date, activityName: b1k.activity_name }
          : { paceSeconds: 9999, paceStr: "N/A", date: "", activityName: "" },
        best5k: b5k
          ? { durationSeconds: b5k.duration_s, timeStr: b5k.duration_formatted, date: b5k.date, activityName: b5k.activity_name }
          : { durationSeconds: 999999, timeStr: "N/A", date: "", activityName: "" },
        longestRun: {
          km: boot.performance.longest_run_km,
          date: "",
          activityName: "Récord Personal"
        },
        maxElevation: maxElevAct,
        predictions: {
          vo2_max: boot.athlete.profile?.vo2_max_running || 52.5,
          fitness_age: boot.today_snapshot.daily_raw?.running_fitness?.fitness_age || 18,
          predicted_5k: formatDuration(rp.find((x) => x.key === "5k")?.consensus_seconds),
          predicted_10k: formatDuration(rp.find((x) => x.key === "10k")?.consensus_seconds),
          predicted_half: formatDuration(rp.find((x) => x.key === "half_marathon")?.consensus_seconds),
          predicted_marathon: formatDuration(rp.find((x) => x.key === "marathon")?.consensus_seconds)
        }
      });
      return;
    }

    if (pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: `Endpoint API no encontrado: ${pathname}` });
      return;
    }

    // =========================================================================
    // STATIC ASSETS (Compiled React SPA in dist/ -> fallback to public/)
    // =========================================================================
    const webRoot = fs.existsSync(path.join(distDir, "index.html")) ? distDir : publicDir;
    const safeRel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    let filePath = path.join(webRoot, safeRel);

    // SPA fallback for client-side routes
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(webRoot, "index.html");
    }

    if (fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      const mimeTypes = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".woff2": "font/woff2",
        ".ico": "image/x-icon"
      };
      const contentType = mimeTypes[ext] || "application/octet-stream";
      const headers = { "Content-Type": contentType };
      if (ext === ".html") {
        headers["Cache-Control"] = "no-store, no-cache, must-revalidate";
      }
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404);
      res.end("Not Found");
    }
  } catch (err) {
    console.error(`[API Error] ${req.method} ${pathname}:`, err);
    sendJson(res, 500, { error: err.message || "Internal Server Error" });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`==================================================================`);
  console.log(`🚀 Cortex Run — Garmin Running Lab v2.0 activo en: http://localhost:${PORT}`);
  console.log(`🧬 Motor Científico Local-First + Telemetría 1Hz + Workout Studio`);
  console.log(`==================================================================`);
});

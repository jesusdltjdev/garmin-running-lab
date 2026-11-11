import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { updateHistory } from "./update-history.mjs";
import { detectSyncGaps } from "../server/sync-gap-detector.mjs";
import { resolveTokenDir } from "../server/token-resolver.mjs";
import { getPersonalAuthStatus, resolvePersonalApiKey } from "../server/garmin-personal-client.mjs";
import { syncViaPersonalApi } from "../server/personal-api-sync.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const collectorScript = path.join(__dirname, "garmin_collector.py");

function resolveGarminPython() {
  if (process.env.GARMIN_PYTHON_PATH && fs.existsSync(process.env.GARMIN_PYTHON_PATH)) {
    return process.env.GARMIN_PYTHON_PATH;
  }
  const directPys = [
    "C:\\Python314\\python.exe",
    "C:\\Python313\\python.exe",
    "C:\\Python312\\python.exe",
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python314", "python.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python313", "python.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python312", "python.exe")
  ];
  for (const p of directPys) {
    if (fs.existsSync(p)) return p;
  }

  const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming");
  const uvToolPyWin = path.join(appData, "uv", "tools", "garmin-mcp", "Scripts", "python.exe");
  if (fs.existsSync(uvToolPyWin)) return uvToolPyWin;

  const uvToolPyUnix = path.join(process.env.HOME || "", ".local", "share", "uv", "tools", "garmin-mcp", "bin", "python");
  if (fs.existsSync(uvToolPyUnix)) return uvToolPyUnix;

  return "python";
}

export async function syncIncremental({
  limit = null,
  enrichActivities = null,
  streamLimit = null,
  enrichDays = null,
  force = false,
  autoDetectGaps = true,
  preferPersonalApi = false,
  onProgress = null
} = {}) {
  // Si los parámetros no se especificaron rígidamente, detectar los huecos según la fecha
  if (autoDetectGaps && (limit === null || enrichDays === null)) {
    const gaps = detectSyncGaps();
    if (limit === null) limit = gaps.recommended_params.limit;
    if (enrichActivities === null) enrichActivities = gaps.recommended_params.enrich_activities;
    if (streamLimit === null) streamLimit = gaps.recommended_params.stream_limit;
    if (enrichDays === null) enrichDays = gaps.recommended_params.enrich_days;

    if (onProgress) {
      onProgress({
        step: "detect_gaps",
        pct: 3,
        message: gaps.summary,
        gaps
      });
    }
  }

  // Fallbacks seguros por defecto
  limit = limit || 40;
  enrichActivities = enrichActivities || 20;
  streamLimit = streamLimit || 25;
  enrichDays = enrichDays || 14;

  const authStatus = getPersonalAuthStatus();
  const personalKey = resolvePersonalApiKey();

  // Si el usuario usa clave Personal API sin tokens OAuth clásicos (ej. Beta web onboarding)
  // o solicita explícitamente Personal API, sincronizar directamente en Node.js
  if ((preferPersonalApi || !authStatus.hasOAuthTokens) && personalKey) {
    return syncViaPersonalApi({
      apiKey: personalKey,
      limit,
      enrichActivities,
      streamLimit,
      enrichDays,
      force,
      onProgress
    });
  }

  const pyExe = resolveGarminPython();
  const tokenDir = resolveTokenDir();

  const args = [
    collectorScript,
    "--limit", String(limit),
    "--enrich-activities", String(enrichActivities),
    "--stream-limit", String(streamLimit),
    "--enrich-days", String(enrichDays)
  ];
  if (force) args.push("--force");

  return new Promise((resolve, reject) => {
    const child = spawn(pyExe, args, {
      cwd: rootDir,
      env: {
        ...process.env,
        GARMIN_TOKEN_DIR: tokenDir,
        PYTHONIOENCODING: "utf-8"
      },
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdoutBuf = "";
    let finalResult = null;
    let stderrLog = "";

    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf-8");
      const lines = stdoutBuf.split("\n");
      stdoutBuf = lines.pop() || "";
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (line.startsWith("[PROGRESS] ")) {
          try {
            const p = JSON.parse(line.slice(11));
            if (onProgress) onProgress(p);
            else console.log(`[${p.pct ?? "--"}%] ${p.message}`);
          } catch {}
        } else if (line.startsWith("[RESULT] ")) {
          try {
            finalResult = JSON.parse(line.slice(9));
          } catch {}
        } else {
          console.log(line);
        }
      }
    });

    child.stderr.on("data", (chunk) => {
      const msg = chunk.toString("utf-8");
      stderrLog += msg;
      if (msg.trim()) process.stderr.write(msg);
    });

    child.on("error", async (err) => {
      if (personalKey) {
        try {
          const fallbackRes = await syncViaPersonalApi({
            apiKey: personalKey,
            limit,
            enrichActivities,
            streamLimit,
            enrichDays,
            force,
            onProgress
          });
          return resolve(fallbackRes);
        } catch (fallbackErr) {
          return reject(fallbackErr);
        }
      }
      reject(err);
    });

    child.on("close", async (code) => {
      try {
        updateHistory();
      } catch (e) {
        console.error("Error actualizando history.csv:", e.message);
      }
      if (code === 0) {
        resolve(finalResult || { ok: true });
      } else if (personalKey) {
        // Fallback automático a Personal API en Node.js si falló OAuth o Python
        try {
          const fallbackRes = await syncViaPersonalApi({
            apiKey: personalKey,
            limit,
            enrichActivities,
            streamLimit,
            enrichDays,
            force,
            onProgress
          });
          resolve(fallbackRes);
        } catch (fallbackErr) {
          reject(new Error(`Error en sincronización (${fallbackErr.message})`));
        }
      } else {
        reject(new Error(`garmin_collector.py exited with code ${code}: ${stderrLog.slice(-400)}`));
      }
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hasExplicitLimit = process.argv[2] && !process.argv[2].startsWith("--");
  const limitArg = hasExplicitLimit ? parseInt(process.argv[2], 10) : null;
  const isBackfill = process.argv.includes("--backfill");
  const isForce = process.argv.includes("--force");

  const gaps = detectSyncGaps();
  console.log("------------------------------------------------------------------");
  console.log(`[FECHA ACTUAL] ${gaps.today}`);
  console.log(`[ANÁLISIS HUECOS] ${gaps.summary}`);
  console.log("------------------------------------------------------------------");

  syncIncremental({
    limit: limitArg ?? (isBackfill ? 70 : gaps.recommended_params.limit),
    enrichActivities: isBackfill ? 55 : gaps.recommended_params.enrich_activities,
    streamLimit: isBackfill ? 35 : gaps.recommended_params.stream_limit,
    enrichDays: isBackfill ? 45 : gaps.recommended_params.enrich_days,
    force: isForce,
    autoDetectGaps: !hasExplicitLimit
  })
    .then((res) => {
      console.log("[SYNC OK]", JSON.stringify(res));
      process.exit(0);
    })
    .catch((err) => {
      console.error("[SYNC ERROR]", err.message);
      process.exit(1);
    });
}

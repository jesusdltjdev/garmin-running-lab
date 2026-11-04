/**
 * Garmin Running Lab v2.0 — Node.js Bridge to Garmin MCP Workout Tools
 * Supports 2-step preview -> create (+ optional calendar schedule) & local cache sync.
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const cliPath = path.join(rootDir, "scripts", "garmin_workout_cli.py");
const workoutsCachePath = path.join(rootDir, "data", "athlete", "workouts.json");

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

function resolveTokenDir() {
  if (process.env.GARMIN_TOKEN_DIR && fs.existsSync(process.env.GARMIN_TOKEN_DIR)) {
    return process.env.GARMIN_TOKEN_DIR;
  }
  if (process.env.GARMINTOKENS && fs.existsSync(process.env.GARMINTOKENS)) {
    return process.env.GARMINTOKENS;
  }
  const userHome = process.env.USERPROFILE || process.env.HOME || "";
  const candidates = [
    path.join(userHome, ".garminconnect"),
    path.join(userHome, ".garmin_mcp_tokens"),
    path.join(userHome, ".garmin")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      try {
        const files = fs.readdirSync(c);
        if (files.length > 0) return c;
      } catch {}
    }
  }
  return path.join(userHome, ".garminconnect");
}

export function invokeGarminWorkoutCli(payloadObj) {
  const pyExe = resolveGarminPython();
  const tokenDir = resolveTokenDir();

  return new Promise((resolve, reject) => {
    const child = spawn(pyExe, [cliPath], {
      cwd: rootDir,
      env: {
        ...process.env,
        GARMIN_TOKEN_DIR: tokenDir,
        GARMIN_WRITE_ENABLED: "1",
        JWT_SECRET: "cortex-run-local-workout-studio-hmac-v2",
        PYTHONIOENCODING: "utf-8"
      },
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (d) => {
      stdout += d.toString("utf-8");
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf-8");
    });
    child.on("error", (err) => reject(err));
    child.on("close", () => {
      try {
        const parsed = JSON.parse(stdout.trim());
        if (parsed.ok) {
          resolve(parsed.data);
        } else {
          reject(new Error(parsed.error || stderr || "Error en Garmin Workout Bridge"));
        }
      } catch {
        reject(new Error(stderr.slice(-400) || stdout.slice(-400) || "Respuesta inválida del bridge de entrenamientos"));
      }
    });

    child.stdin.write(JSON.stringify(payloadObj));
    child.stdin.end();
  });
}

export async function refreshLocalWorkoutsCache() {
  const listRes = await invokeGarminWorkoutCli({ action: "list", limit: 60 });
  const mapped = (listRes.workouts || []).map((w) => ({
    workout_id: w.workout_id,
    name: w.name,
    sport: w.sport || "running",
    updated_at: w.updated
  }));
  fs.mkdirSync(path.dirname(workoutsCachePath), { recursive: true });
  fs.writeFileSync(workoutsCachePath, JSON.stringify(mapped, null, 2), "utf-8");
  return mapped;
}

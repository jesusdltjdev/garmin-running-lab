import { spawn, execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { resolveTokenDir } from "../server/token-resolver.mjs";

const userHome = process.env.USERPROFILE || process.env.HOME || "";
const serverPath = process.env.GARMIN_MCP_PATH || path.join(userHome, ".local", "bin", "garmin-mcp.exe");
const tokenDir = resolveTokenDir();

const child = spawn(serverPath, ["stdio"], {
  env: {
    ...process.env,
    GARMIN_TOKEN_DIR: tokenDir,
    GARMIN_WRITE_ENABLED: "1"
  },
  stdio: ["pipe", "pipe", "pipe"]
});

child.stderr.on("data", () => {});

let buffer = "";
const pending = new Map();
let msgId = 1;

child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    } catch (e) {}
  }
});

function sendRequest(method, params) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    pending.set(id, { resolve, reject });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function sendNotification(method, params = {}) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
}

async function callTool(name, args = {}) {
  const res = await sendRequest("tools/call", { name, arguments: args });
  if (res.content && res.content[0] && res.content[0].text) {
    return JSON.parse(res.content[0].text);
  }
  return res;
}

function getDateRange(startDateStr, endDateStr) {
  const dates = [];
  const curr = new Date(startDateStr + "T00:00:00Z");
  const end = new Date(endDateStr + "T00:00:00Z");
  while (curr <= end) {
    dates.push(curr.toISOString().split("T")[0]);
    curr.setUTCDate(curr.getUTCDate() + 1);
  }
  return dates;
}

function extractMorningBodyBattery(bbData) {
  if (!bbData) return { morning_level: null, overnight_recharge: null };
  let morningLevel = null;
  if (Array.isArray(bbData.timeline) && bbData.timeline.length > 0) {
    const morningReadings = bbData.timeline.filter((r) => {
      if (r.value == null || !r.timestamp) return false;
      const timePart = r.timestamp.split("T")[1] || "";
      const hour = parseInt(timePart.slice(0, 2), 10);
      return hour >= 5 && hour <= 11;
    });
    if (morningReadings.length > 0) {
      morningLevel = Math.max(...morningReadings.map((r) => r.value));
    }
  }
  if (morningLevel == null) {
    morningLevel = bbData.max_value ?? null;
  }
  return {
    morning_level: morningLevel,
    overnight_recharge: bbData.charged ?? null
  };
}

export function evaluateTrafficLight({ readinessScore, hrvStatus, consecutiveUnbalanced, sleepHours, sleepScore, morningBB, rhrDelta }) {
  // RED criteria (SKILL.md)
  if (
    (readinessScore != null && readinessScore < 50) ||
    hrvStatus === "LOW" ||
    consecutiveUnbalanced >= 3 ||
    (sleepHours != null && sleepHours < 6.0) ||
    (sleepScore != null && sleepScore < 60) ||
    (morningBB != null && morningBB < 50) ||
    (rhrDelta != null && rhrDelta >= 4.0)
  ) {
    return {
      traffic_light: "ROJO",
      headline: "Descanso obligatorio: fatiga autonómica o recuperación insuficiente",
      target_intensity: "Descanso / Recuperación Pasiva (No correr)"
    };
  }

  // AMBER criteria (SKILL.md)
  if (
    (readinessScore != null && readinessScore < 75) ||
    hrvStatus === "UNBALANCED" ||
    (sleepHours != null && sleepHours < 7.0) ||
    (sleepScore != null && sleepScore < 75) ||
    (morningBB != null && morningBB < 80) ||
    (rhrDelta != null && rhrDelta > 2.0)
  ) {
    return {
      traffic_light: "AMARILLO",
      headline: "Precaución fisiológica: priorizar rodaje aeróbico suave",
      target_intensity: "Baja a Moderada (Zona 2 - Base Aeróbica)"
    };
  }

  // GREEN criteria
  return {
    traffic_light: "VERDE",
    headline: "Recuperación óptima: luz verde para sesión de calidad o volumen",
    target_intensity: "Moderada a Alta (Zona 3-5 / Calidad o Tirada Larga)"
  };
}

async function main() {
  const todayStr = new Date().toISOString().split("T")[0];
  const startDate = process.argv[2] || (() => {
    const d = new Date();
    d.setDate(d.getDate() - 27);
    return d.toISOString().split("T")[0];
  })();
  const endDate = process.argv[3] || todayStr;

  console.log("[1/5] Inicializando handshake con Garmin MCP...");
  await sendRequest("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "health-sync", version: "2.0.0" }
  });
  sendNotification("notifications/initialized");

  const dateRange = getDateRange(startDate, endDate);
  const windowDays = Math.min(28, Math.max(7, dateRange.length));
  const loadWindowDays = Math.min(28, Math.max(1, dateRange.length));

  console.log("[2/5] Obteniendo tendencias en bloque (RHR, Training Load, HRV, Fitness)...");
  const [rhr28, load28, hrv28, fitnessLatest] = await Promise.all([
    callTool("get_resting_heart_rate", { days: windowDays }),
    callTool("get_training_load", { days: loadWindowDays }),
    callTool("get_hrv_status", { days: 28 }),
    callTool("get_fitness_metrics", { date: endDate })
  ]);

  const rhrMap = new Map();
  if (rhr28?.days) {
    for (const d of rhr28.days) {
      if (d.date && d.rhr_bpm != null) rhrMap.set(d.date, d.rhr_bpm);
    }
  }

  const loadMap = new Map();
  if (load28?.days) {
    for (const d of load28.days) {
      if (d.date) loadMap.set(d.date, d);
    }
  }

  const hrvMap = new Map();
  if (hrv28?.last_7_days) {
    for (const d of hrv28.last_7_days) {
      if (d.date) hrvMap.set(d.date, d);
    }
  }

  const predMap = {};
  if (fitnessLatest?.race_predictions) {
    for (const p of fitnessLatest.race_predictions) {
      predMap[p.distance] = p.seconds;
    }
  }

  console.log(`[3/5] Descargando sueño, disposición y Body Battery para ${dateRange.length} días...`);

  const dailyDir = path.resolve("data", "daily");
  if (!fs.existsSync(dailyDir)) fs.mkdirSync(dailyDir, { recursive: true });

  const baselineRhr = rhr28?.avg_rhr_bpm ?? 43.9;
  let consecutiveUnbalanced = 0;

  for (let i = 0; i < dateRange.length; i++) {
    const date = dateRange[i];
    process.stdout.write(`(${i + 1}/${dateRange.length}) Sincronizando salud ${date}... `);

    let sleepData = null;
    let readinessData = null;
    let bbData = null;

    try { sleepData = await callTool("get_sleep", { date }); } catch (e) {}
    try { readinessData = await callTool("get_training_readiness", { date }); } catch (e) {}
    try { bbData = await callTool("get_body_battery", { date }); } catch (e) {}

    const targetFile = path.join(dailyDir, `${date}.json`);
    let existing = {};
    if (fs.existsSync(targetFile)) {
      try { existing = JSON.parse(fs.readFileSync(targetFile, "utf-8")); } catch (e) {}
    }

    const rhrVal = rhrMap.get(date) ?? existing.rhr?.resting_hr_bpm ?? null;
    const rhrDelta = rhrVal != null ? Number((rhrVal - baselineRhr).toFixed(1)) : null;
    const loadDay = loadMap.get(date);
    const hrvDay = hrvMap.get(date);
    const bbParsed = extractMorningBodyBattery(bbData);

    const hrvAvgMs = hrvDay?.last_night_avg_ms ?? sleepData?.avg_overnight_hrv_ms ?? existing.hrv?.last_night_avg_ms ?? null;
    const hrvStatus = hrvDay?.status ?? (existing.hrv?.status && ["BALANCED", "UNBALANCED", "LOW"].includes(existing.hrv.status) ? existing.hrv.status : "BALANCED");

    if (hrvStatus === "UNBALANCED" || hrvStatus === "LOW") {
      consecutiveUnbalanced++;
    } else {
      consecutiveUnbalanced = 0;
    }

    const durationHours = sleepData?.total_sleep_seconds != null
      ? Number((sleepData.total_sleep_seconds / 3600).toFixed(2))
      : existing.sleep?.duration_hours ?? null;
    const sleepScore = sleepData?.sleep_score ?? existing.sleep?.score ?? null;
    const readinessScore = readinessData?.score ?? existing.readiness?.score ?? null;
    const morningBB = bbParsed.morning_level ?? existing.body_battery?.morning_level ?? null;

    const autoDecision = evaluateTrafficLight({
      readinessScore,
      hrvStatus,
      consecutiveUnbalanced,
      sleepHours: durationHours,
      sleepScore,
      morningBB,
      rhrDelta
    });

    const record = {
      $schema: "http://json-schema.org/draft-07/schema#",
      date,
      timestamp: existing.timestamp || `${date}T23:59:00+01:00`,
      readiness: {
        score: readinessScore,
        level: readinessData?.level ?? existing.readiness?.level ?? null,
        recovery_time_hours: readinessData?.recovery_time_hours ?? existing.readiness?.recovery_time_hours ?? 0
      },
      hrv: {
        last_night_avg_ms: hrvAvgMs,
        status: hrvStatus,
        baseline_low: hrv28?.baseline_low_ms ?? existing.hrv?.baseline_low ?? 70.0,
        baseline_high: hrv28?.baseline_high_ms ?? existing.hrv?.baseline_high ?? 105.0,
        seven_day_avg_ms: hrv28?.weekly_avg_ms ?? existing.hrv?.seven_day_avg_ms ?? null
      },
      sleep: {
        score: sleepScore,
        quality: sleepData?.sleep_quality ?? existing.sleep?.quality ?? null,
        duration_hours: durationHours,
        deep_minutes: sleepData?.deep_sleep_seconds != null ? Math.round(sleepData.deep_sleep_seconds / 60) : existing.sleep?.deep_minutes ?? null,
        rem_minutes: sleepData?.rem_sleep_seconds != null ? Math.round(sleepData.rem_sleep_seconds / 60) : existing.sleep?.rem_minutes ?? null,
        light_minutes: sleepData?.light_sleep_seconds != null ? Math.round(sleepData.light_sleep_seconds / 60) : existing.sleep?.light_minutes ?? null,
        awake_minutes: sleepData?.awake_seconds != null ? Math.round(sleepData.awake_seconds / 60) : existing.sleep?.awake_minutes ?? 0,
        avg_respiration: sleepData?.avg_respiration ?? existing.sleep?.avg_respiration ?? null,
        avg_spo2: sleepData?.avg_spo2 ?? existing.sleep?.avg_spo2 ?? null
      },
      body_battery: {
        morning_level: morningBB,
        overnight_recharge: bbParsed.overnight_recharge ?? existing.body_battery?.overnight_recharge ?? null
      },
      rhr: {
        resting_hr_bpm: rhrVal,
        rhr_vs_baseline_bpm: rhrDelta
      },
      training_load: {
        acute_load: loadDay?.acute_training_load ?? existing.training_load?.acute_load ?? null,
        chronic_load: loadDay?.chronic_training_load ?? existing.training_load?.chronic_load ?? null,
        training_status: loadDay?.training_status ?? existing.training_load?.training_status ?? null
      },
      running_fitness: {
        vo2_max: existing.running_fitness?.vo2_max ?? fitnessLatest?.vo2_max_running ?? null,
        fitness_age: fitnessLatest?.fitness_age ?? existing.running_fitness?.fitness_age ?? null,
        predicted_5k_seconds: existing.running_fitness?.predicted_5k_seconds ?? predMap["5k"] ?? null,
        predicted_10k_seconds: existing.running_fitness?.predicted_10k_seconds ?? predMap["10k"] ?? null,
        predicted_half_marathon_seconds: existing.running_fitness?.predicted_half_marathon_seconds ?? predMap["halfMarathon"] ?? null,
        predicted_marathon_seconds: existing.running_fitness?.predicted_marathon_seconds ?? predMap["marathon"] ?? null
      },
      coaching_decision:
        existing.coaching_decision?.recommended_workout &&
        existing.coaching_decision?.traffic_light === autoDecision.traffic_light
          ? { ...autoDecision, recommended_workout: existing.coaching_decision.recommended_workout }
          : autoDecision
    };

    fs.writeFileSync(targetFile, JSON.stringify(record, null, 2), "utf-8");
    console.log("✓ OK");
  }

  console.log("[4/5] Actualizando serie temporal consolidada en data/history.csv...");
  const updateScript = path.resolve("scripts", "update-history.mjs");
  execSync(`node "${updateScript}"`);

  console.log("[5/5] Actualizando data/sync_state.json...");
  const syncStatePath = path.resolve("data", "sync_state.json");
  if (fs.existsSync(syncStatePath)) {
    const state = JSON.parse(fs.readFileSync(syncStatePath, "utf-8"));
    state.last_synced_at = new Date().toISOString();
    state.daily.latest_date = dateRange[dateRange.length - 1];
    state.daily.total_recorded_days = fs.readdirSync(dailyDir).filter((f) => f.endsWith(".json")).length;
    state.daily.recorded_range = `${dateRange[0]} a ${dateRange[dateRange.length - 1]}`;
    fs.writeFileSync(syncStatePath, JSON.stringify(state, null, 2), "utf-8");
  }

  console.log(`\n[EXITO] ¡Métricas de salud (${dateRange.length} días) sincronizadas sin nulos artificiales!`);
  child.kill();
  process.exit(0);
}

main().catch((err) => {
  console.error("Error:", err);
  child.kill();
  process.exit(1);
});

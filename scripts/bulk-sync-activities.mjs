import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { resolveTokenDir } from "../server/token-resolver.mjs";

const userHome = process.env.USERPROFILE || process.env.HOME || "";
const serverPath = process.env.GARMIN_MCP_PATH || path.join(userHome, ".local", "bin", "garmin-mcp.exe");
const tokenDir = resolveTokenDir();

const ZONE_NAMES = {
  1: "Z1 Recuperación",
  2: "Z2 Base Aeróbica",
  3: "Z3 Tempo",
  4: "Z4 Umbral",
  5: "Z5 Anaeróbico"
};

function formatPace(distanceMeters, durationSeconds) {
  if (!distanceMeters || distanceMeters <= 0 || !durationSeconds || durationSeconds <= 0) {
    return null;
  }
  const paceSecondsPerKm = durationSeconds / (distanceMeters / 1000);
  const minutes = Math.floor(paceSecondsPerKm / 60);
  const seconds = Math.round(paceSecondsPerKm % 60);
  if (seconds === 60) {
    return `${minutes + 1}:00 /km`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")} /km`;
}

function enrichActivityDetails(details) {
  const isSwim = details.activity_type && details.activity_type.includes("swimming");
  if (!isSwim && details.distance_meters && details.duration_seconds) {
    details.avg_pace_min_km = formatPace(details.distance_meters, details.duration_seconds);
  } else if (details.avg_pace_min_km === undefined) {
    details.avg_pace_min_km = null;
  }

  if (Array.isArray(details.splits)) {
    details.splits = details.splits.map((s) => ({
      ...s,
      pace_min_km: !isSwim ? formatPace(s.distance_meters, s.duration_seconds) : null
    }));
  }

  if (Array.isArray(details.hr_zones)) {
    details.hr_zones = details.hr_zones.map((z) => ({
      zone_number: z.zone_number,
      zone_name: z.zone_name || ZONE_NAMES[z.zone_number] || `Z${z.zone_number}`,
      seconds_in_zone: z.seconds_in_zone ?? 0,
      zone_low_boundary: z.zone_low_boundary
    }));
  }

  return details;
}

const child = spawn(serverPath, ["stdio"], {
  env: {
    ...process.env,
    GARMIN_TOKEN_DIR: tokenDir,
    GARMIN_WRITE_ENABLED: "1"
  },
  stdio: ["pipe", "pipe", "pipe"]
});

child.stderr.on("data", () => {});

const activitiesDir = path.resolve("data", "activities");
const indexPath = path.join(activitiesDir, "_index.json");
const index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));

const forceRefresh = process.argv.includes("--force");

const missing = index.filter((a) => {
  if (forceRefresh) return true;
  const fpath = path.join(activitiesDir, `${a.activity_id}.json`);
  if (!fs.existsSync(fpath)) return true;
  try {
    const data = JSON.parse(fs.readFileSync(fpath, "utf-8"));
    if (!Array.isArray(data.splits) || data.splits.length === 0) return true;
    if (data.training_effect_anaerobic === null || data.training_effect_anaerobic === undefined) return true;
    return false;
  } catch {
    return true;
  }
});

console.log(`[INFO] Actividades en catálogo: ${index.length}. Pendientes de sincronizar/reparar: ${missing.length}`);

let currentIndex = 0;
let msgId = 1;
const callIdToAct = new Map();

function send(obj) {
  child.stdin.write(JSON.stringify(obj) + "\n");
}

let buffer = "";
child.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  const lines = buffer.split("\n");
  buffer = lines.pop();
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      handleMessage(msg);
    } catch (e) {}
  }
});

function handleMessage(msg) {
  if (msg.id === 1) {
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    console.log("[CONECTADO] Servidor Garmin MCP listo. Iniciando descarga...");
    downloadNext();
  } else if (callIdToAct.has(msg.id)) {
    const act = callIdToAct.get(msg.id);
    callIdToAct.delete(msg.id);
    if (msg.error) {
      console.log(`✗ Error ${act.activity_id}: ${JSON.stringify(msg.error)}`);
    } else {
      try {
        let details = msg.result;
        if (details.content && details.content[0] && details.content[0].text) {
          details = JSON.parse(details.content[0].text);
        }
        details = enrichActivityDetails(details);
        const targetPath = path.join(activitiesDir, `${act.activity_id}.json`);
        fs.writeFileSync(targetPath, JSON.stringify(details, null, 2), "utf-8");

        act.has_full_details = true;
        act.file_path = `data/activities/${act.activity_id}.json`;
        if (details.avg_pace_min_km !== undefined) act.avg_pace = details.avg_pace_min_km;
        if (details.training_effect_aerobic !== undefined) act.training_effect_aerobic = details.training_effect_aerobic;
        if (details.training_effect_anaerobic !== undefined) act.training_effect_anaerobic = details.training_effect_anaerobic;

        console.log(`(${currentIndex}/${missing.length}) Guardada: ${act.activity_id} | ${act.start_time} | ${act.name}`);
      } catch (err) {
        console.log(`✗ Error parseando ${act.activity_id}: ${err.message}`);
      }
    }

    if (currentIndex % 5 === 0) {
      fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf-8");
    }

    downloadNext();
  }
}

function downloadNext() {
  if (currentIndex >= missing.length) {
    fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf-8");
    console.log(`\n[COMPLETADO] ¡Las ${missing.length} actividades han sido descargadas y enriquecidas!`);

    const syncStatePath = path.resolve("data", "sync_state.json");
    if (fs.existsSync(syncStatePath)) {
      const state = JSON.parse(fs.readFileSync(syncStatePath, "utf-8"));
      state.last_synced_at = new Date().toISOString();
      state.activities.detailed_count = fs.readdirSync(activitiesDir).filter((f) => f.endsWith(".json") && f !== "_index.json").length;
      fs.writeFileSync(syncStatePath, JSON.stringify(state, null, 2), "utf-8");
    }

    child.kill();
    process.exit(0);
    return;
  }

  const act = missing[currentIndex++];
  const thisId = msgId++;
  callIdToAct.set(thisId, act);
  send({
    jsonrpc: "2.0",
    id: thisId,
    method: "tools/call",
    params: {
      name: "get_activity_details",
      arguments: { activity_id: String(act.activity_id) }
    }
  });
}

// Inicializar handshake
send({
  jsonrpc: "2.0",
  id: msgId++,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "bulk-sync", version: "1.0.0" }
  }
});

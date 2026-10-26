import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const activitiesDir = path.join(dataDir, "activities");
const indexPath = path.join(activitiesDir, "_index.json");
const syncStatePath = path.join(dataDir, "sync_state.json");
const userHome = process.env.USERPROFILE || process.env.HOME || "";
const serverPath = process.env.GARMIN_MCP_PATH || path.join(userHome, ".local", "bin", "garmin-mcp.exe");
const tokenDir = process.env.GARMIN_TOKEN_DIR || path.join(userHome, ".garmin_mcp_tokens");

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

export async function syncIncremental({ limit = 10 } = {}) {
  if (!fs.existsSync(activitiesDir)) {
    fs.mkdirSync(activitiesDir, { recursive: true });
  }

  let index = [];
  if (fs.existsSync(indexPath)) {
    try {
      index = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
    } catch {
      index = [];
    }
  }

  const existingIds = new Set(index.map((a) => String(a.activity_id)));

  return new Promise((resolve, reject) => {
    const child = spawn(serverPath, ["stdio"], {
      env: {
        ...process.env,
        GARMIN_TOKEN_DIR: tokenDir,
        GARMIN_WRITE_ENABLED: "1"
      },
      stdio: ["pipe", "pipe", "pipe"]
    });

    let msgId = 1;
    let pendingCalls = new Map();
    let buffer = "";
    let newActivitiesToFetch = [];
    let fetchedCount = 0;

    function send(obj) {
      child.stdin.write(JSON.stringify(obj) + "\n");
    }

    function callTool(name, args, callback) {
      const id = msgId++;
      pendingCalls.set(id, callback);
      send({
        jsonrpc: "2.0",
        id,
        method: "tools/call",
        params: { name, arguments: args }
      });
    }

    child.stdout.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === 1) {
            send({ jsonrpc: "2.0", method: "notifications/initialized" });
            // Step 1: Check recent activities
            callTool("get_recent_activities", { limit }, handleRecentActivities);
          } else if (pendingCalls.has(msg.id)) {
            const cb = pendingCalls.get(msg.id);
            pendingCalls.delete(msg.id);
            cb(msg.error, msg.result);
          }
        } catch (e) {
          console.error("Error parseando respuesta MCP:", e);
        }
      }
    });

    child.on("error", (err) => {
      reject(err);
    });

    function handleRecentActivities(err, result) {
      if (err) {
        console.error("Error al obtener actividades recientes:", err);
        child.kill();
        resolve({ updated: 0, error: err });
        return;
      }

      let payload = result;
      if (payload && payload.content && payload.content[0] && payload.content[0].text) {
        payload = JSON.parse(payload.content[0].text);
      }
      const activities = payload.activities || [];
      console.log(`[SYNC] Se obtuvieron ${activities.length} actividades recientes desde Garmin.`);

      newActivitiesToFetch = activities.filter((act) => {
        const idStr = String(act.activity_id);
        const fileExists = fs.existsSync(path.join(activitiesDir, `${idStr}.json`));
        return !existingIds.has(idStr) || !fileExists;
      });

      if (newActivitiesToFetch.length === 0) {
        console.log("[SYNC] La base de datos local ya está al día. No hay carreras nuevas.");
        child.kill();
        resolve({ updated: 0, total_indexed: index.length });
        return;
      }

      console.log(`[SYNC] Detectadas ${newActivitiesToFetch.length} carreras faltantes. Descargando detalles...`);
      fetchNextDetail();
    }

    function fetchNextDetail() {
      if (fetchedCount >= newActivitiesToFetch.length) {
        finishSync();
        return;
      }

      const rawAct = newActivitiesToFetch[fetchedCount++];
      const idStr = String(rawAct.activity_id);

      callTool("get_activity_details", { activity_id: idStr }, (err, result) => {
        if (err) {
          console.error(`✗ Error obteniendo detalles para ${idStr}:`, err);
        } else {
          try {
            let details = result;
            if (details.content && details.content[0] && details.content[0].text) {
              details = JSON.parse(details.content[0].text);
            }
            details = enrichActivityDetails(details);

            // Save individual JSON
            const actPath = path.join(activitiesDir, `${idStr}.json`);
            fs.writeFileSync(actPath, JSON.stringify(details, null, 2), "utf-8");

            // Format entry for _index.json
            const durationMin = details.duration_seconds ? Number((details.duration_seconds / 60).toFixed(1)) : null;
            const distanceKm = details.distance_meters ? Number((details.distance_meters / 1000).toFixed(2)) : null;

            const indexEntry = {
              activity_id: idStr,
              name: details.name || rawAct.name || "Actividad",
              activity_type: details.activity_type || rawAct.activity_type || "running",
              start_time: details.start_time ? details.start_time.replace("T", " ").substring(0, 19) : (rawAct.start_time || ""),
              distance_km: distanceKm,
              duration_min: durationMin,
              avg_pace: details.avg_pace_min_km || formatPace(details.distance_meters, details.duration_seconds),
              avg_heart_rate: details.avg_heart_rate ? Math.round(details.avg_heart_rate) : null,
              max_heart_rate: details.max_heart_rate ? Math.round(details.max_heart_rate) : null,
              calories: details.calories ? Math.round(details.calories) : null,
              training_effect_aerobic: details.training_effect_aerobic ?? null,
              training_effect_anaerobic: details.training_effect_anaerobic ?? null,
              has_full_details: true,
              file_path: `data/activities/${idStr}.json`,
              avg_pace_min_km: details.avg_pace_min_km || null
            };

            // Remove existing index entry if any (e.g. if was partial)
            index = index.filter((item) => String(item.activity_id) !== idStr);
            index.push(indexEntry);

            console.log(`✓ [NUEVA CARRERA GUARDADA] ID: ${idStr} - ${indexEntry.name} (${indexEntry.start_time})`);
          } catch (e) {
            console.error(`✗ Error procesando actividad ${idStr}:`, e);
          }
        }
        fetchNextDetail();
      });
    }

    function finishSync() {
      // Sort index descending by start_time
      index.sort((a, b) => new Date(b.start_time) - new Date(a.start_time));
      fs.writeFileSync(indexPath, JSON.stringify(index, null, 2), "utf-8");

      // Update sync_state.json
      if (fs.existsSync(syncStatePath)) {
        try {
          const syncState = JSON.parse(fs.readFileSync(syncStatePath, "utf-8"));
          syncState.last_synced_at = new Date().toISOString();
          if (index.length > 0) {
            syncState.activities.last_activity_id = index[0].activity_id;
            syncState.activities.last_activity_timestamp = index[0].start_time;
            syncState.activities.total_indexed = index.length;
            const detailedFiles = fs.readdirSync(activitiesDir).filter((f) => f.endsWith(".json") && f !== "_index.json");
            syncState.activities.detailed_count = detailedFiles.length;
          }
          fs.writeFileSync(syncStatePath, JSON.stringify(syncState, null, 2), "utf-8");
        } catch (e) {
          console.error("Error actualizando sync_state.json:", e);
        }
      }

      console.log(`[SYNC COMPLETADO] Total actividades en catálogo: ${index.length}. Nuevas sincronizadas: ${newActivitiesToFetch.length}`);
      child.kill();
      resolve({ updated: newActivitiesToFetch.length, total_indexed: index.length });
    }

    // Handshake
    send({
      jsonrpc: "2.0",
      id: msgId++,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "incremental-sync", version: "1.0.0" }
      }
    });
  });
}

// Allow direct CLI execution
if (process.argv[1] && process.argv[1].endsWith("sync-incremental.mjs")) {
  const limitArg = process.argv[2] ? parseInt(process.argv[2], 10) : 10;
  syncIncremental({ limit: limitArg })
    .then((res) => {
      console.log("Resultado:", res);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Fallo:", err);
      process.exit(1);
    });
}

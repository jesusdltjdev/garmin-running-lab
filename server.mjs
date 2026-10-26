import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3333;
const dataDir = path.join(__dirname, "data");
const activitiesDir = path.join(dataDir, "activities");
const dailyDir = path.join(dataDir, "daily");
const historyCsvPath = path.join(dataDir, "history.csv");
const activitiesIndexPath = path.join(activitiesDir, "_index.json");
const publicDir = path.join(__dirname, "public");

// SSE Clients for live reloading
const sseClients = new Set();

function broadcastReload() {
  const payload = JSON.stringify({ timestamp: Date.now() });
  for (const client of sseClients) {
    try {
      client.write(`event: reload\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Watch data folder for changes with debouncing
let debounceTimer = null;
if (fs.existsSync(dataDir)) {
  try {
    fs.watch(dataDir, { recursive: true }, (eventType, filename) => {
      if (!filename || filename.endsWith(".tmp")) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        console.log(`[Watcher] Cambio detectado en ${filename} (${eventType}). Notificando a la web...`);
        broadcastReload();
      }, 300);
    });
    console.log(`[Watcher] Observando cambios en tiempo real en ${dataDir}`);
  } catch (err) {
    console.warn("[Watcher] No se pudo inicializar fs.watch recursivo:", err.message);
  }
}

// --- Analytical Data Engine ---

function parseHistoryCsv() {
  if (!fs.existsSync(historyCsvPath)) return [];
  const content = fs.readFileSync(historyCsvPath, "utf-8").trim();
  const lines = content.split("\n");
  if (lines.length < 2) return [];
  
  const headers = lines[0].split(",").map(h => h.trim());
  const rows = lines.slice(1).map(line => {
    const parts = line.split(",").map(p => p.trim());
    const row = {};
    headers.forEach((h, i) => {
      row[h] = parts[i] || "";
    });
    return {
      date: row.date,
      readiness_score: Number(row.readiness_score) || 0,
      hrv_avg_ms: Number(row.hrv_avg_ms) || 0,
      hrv_status: row.hrv_status || "BALANCED",
      sleep_score: Number(row.sleep_score) || 0,
      sleep_hours: Number(row.sleep_hours) || 0,
      deep_sleep_min: Number(row.deep_sleep_min) || 0,
      rem_sleep_min: Number(row.rem_sleep_min) || 0,
      body_battery: Number(row.body_battery) || 0,
      rhr_bpm: Number(row.rhr_bpm) || 0,
      rhr_delta: Number(row.rhr_delta) || 0,
      acute_load: Number(row.acute_load) || 0,
      vo2_max: Number(row.vo2_max) || 0,
      traffic_light: row.traffic_light || "VERDE"
    };
  });

  // Calculate Banister PMC (CTL, ATL, TSB, ACWR)
  if (rows.length > 0) {
    let ctl = rows[0].acute_load || 100;
    let atl = rows[0].acute_load || 100;
    for (let i = 0; i < rows.length; i++) {
      const load = rows[i].acute_load;
      ctl = ctl + (load - ctl) * (1 - Math.exp(-1 / 42));
      atl = atl + (load - atl) * (1 - Math.exp(-1 / 7));
      const tsb = ctl - atl;
      const acwr = ctl > 0 ? atl / ctl : 1.0;
      rows[i].ctl = Math.round(ctl);
      rows[i].atl = Math.round(atl);
      rows[i].tsb = Math.round(tsb);
      rows[i].acwr = Number(acwr.toFixed(2));

      // Calculate HRV Rolling Baseline (30-day window) & Z-Score
      const startIdx = Math.max(0, i - 29);
      const windowHrv = rows.slice(startIdx, i + 1).map(r => r.hrv_avg_ms).filter(v => v > 0);
      if (windowHrv.length > 0) {
        const mean = windowHrv.reduce((a, b) => a + b, 0) / windowHrv.length;
        const variance = windowHrv.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / windowHrv.length;
        const stdDev = Math.sqrt(variance);
        rows[i].hrv_baseline_mean = Math.round(mean);
        rows[i].hrv_z_score = stdDev > 0 ? Number(((rows[i].hrv_avg_ms - mean) / stdDev).toFixed(2)) : 0;
      } else {
        rows[i].hrv_baseline_mean = rows[i].hrv_avg_ms;
        rows[i].hrv_z_score = 0;
      }
    }
  }

  return rows;
}

function getLatestDaily() {
  const history = parseHistoryCsv();
  if (history.length === 0) return null;
  const latestDate = history[history.length - 1].date;
  const filePath = path.join(dailyDir, `${latestDate}.json`);
  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    } catch {
      return null;
    }
  }
  return null;
}

function getActivitiesIndex() {
  if (!fs.existsSync(activitiesIndexPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(activitiesIndexPath, "utf-8"));
  } catch {
    return [];
  }
}

function calculateActivityAnalytics(act) {
  const splits = act.splits || [];
  let decoupling_pct = null;
  let decoupling_status = "Datos insuficientes";

  if (splits.length >= 2) {
    const mid = Math.floor(splits.length / 2);
    const h1 = splits.slice(0, mid);
    const h2 = splits.slice(mid);
    const r1 = h1.reduce((s, sp) => s + (sp.avg_speed_mps / (sp.avg_heart_rate || 140)), 0) / h1.length;
    const r2 = h2.reduce((s, sp) => s + (sp.avg_speed_mps / (sp.avg_heart_rate || 140)), 0) / h2.length;
    
    if (r1 > 0) {
      decoupling_pct = Number((((r1 - r2) / r1) * 100).toFixed(2));
      if (decoupling_pct < 0) {
        decoupling_status = "Negativo / Progresivo (Aceleración y mayor eficiencia final)";
      } else if (decoupling_pct <= 5) {
        decoupling_status = "Excelente (Base aeróbica sólida, sin deriva cardíaca)";
      } else if (decoupling_pct <= 8) {
        decoupling_status = "Aceptable (Ligera fatiga o deriva cardiovascular normal)";
      } else {
        decoupling_status = "Elevado (Deriva cardíaca notable por calor, deshidratación o falta de fondo)";
      }
    }
  }

  // Efficiency factor: meters / heartbeat
  let efficiency_factor = null;
  if (act.avg_speed_mps && act.avg_heart_rate) {
    efficiency_factor = Number(((act.avg_speed_mps * 60) / act.avg_heart_rate).toFixed(2));
  }

  return {
    decoupling_pct,
    decoupling_status,
    efficiency_factor
  };
}

function getWeeklyVolume() {
  const activities = getActivitiesIndex();
  // Assume latest activity date as reference point
  if (activities.length === 0) return { currentWeekKm: 0, prevWeekKm: 0, runsThisWeek: 0 };
  
  const latestDate = new Date(activities[0].start_time);
  const sevenDaysAgo = new Date(latestDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(latestDate.getTime() - 14 * 24 * 60 * 60 * 1000);

  let currentWeekKm = 0;
  let prevWeekKm = 0;
  let runsThisWeek = 0;

  for (const act of activities) {
    const actDate = new Date(act.start_time);
    if (actDate >= sevenDaysAgo && actDate <= latestDate) {
      currentWeekKm += act.distance_km || 0;
      runsThisWeek++;
    } else if (actDate >= fourteenDaysAgo && actDate < sevenDaysAgo) {
      prevWeekKm += act.distance_km || 0;
    }
  }

  return {
    currentWeekKm: Number(currentWeekKm.toFixed(1)),
    prevWeekKm: Number(prevWeekKm.toFixed(1)),
    runsThisWeek
  };
}

function getPolarizedDistribution() {
  const activities = getActivitiesIndex();
  let z1_2 = 0;
  let z3 = 0;
  let z4_5 = 0;
  let totalTime = 0;

  for (const item of activities) {
    const actPath = path.join(activitiesDir, `${item.activity_id}.json`);
    if (fs.existsSync(actPath)) {
      try {
        const act = JSON.parse(fs.readFileSync(actPath, "utf-8"));
        if (act.hr_zones && act.hr_zones.length > 0) {
          for (const z of act.hr_zones) {
            const secs = z.seconds_in_zone || 0;
            totalTime += secs;
            if (z.zone_number <= 2) z1_2 += secs;
            else if (z.zone_number === 3) z3 += secs;
            else z4_5 += secs;
          }
        }
      } catch {}
    }
  }

  const pctLow = totalTime > 0 ? Number(((z1_2 / totalTime) * 100).toFixed(1)) : 80;
  const pctMid = totalTime > 0 ? Number(((z3 / totalTime) * 100).toFixed(1)) : 10;
  const pctHigh = totalTime > 0 ? Number(((z4_5 / totalTime) * 100).toFixed(1)) : 10;

  return {
    pctLow,
    pctMid,
    pctHigh,
    totalHours: Number((totalTime / 3600).toFixed(1)),
    isPolarized: pctLow >= 75
  };
}

function getBestEfforts() {
  const index = getActivitiesIndex();
  let best1k = { paceSeconds: 9999, paceStr: "N/A", date: "", activityName: "" };
  let best5k = { durationSeconds: 999999, timeStr: "N/A", date: "", activityName: "" };
  let longestRun = { km: 0, date: "", activityName: "" };
  let maxElevation = { gain: 0, date: "", activityName: "" };

  for (const item of index) {
    if ((item.distance_km || 0) > longestRun.km) {
      longestRun = { km: item.distance_km, date: item.start_time, activityName: item.name };
    }
    const actPath = path.join(activitiesDir, `${item.activity_id}.json`);
    if (fs.existsSync(actPath)) {
      try {
        const act = JSON.parse(fs.readFileSync(actPath, "utf-8"));
        if ((act.elevation_gain_meters || 0) > maxElevation.gain) {
          maxElevation = { gain: act.elevation_gain_meters, date: act.start_time, activityName: act.name };
        }
        (act.splits || []).forEach(sp => {
          if (sp.distance_meters >= 950 && sp.distance_meters <= 1050) {
            if (sp.duration_seconds < best1k.paceSeconds) {
              best1k = {
                paceSeconds: sp.duration_seconds,
                paceStr: sp.pace_min_km,
                date: act.start_time,
                activityName: act.name
              };
            }
          }
        });
        if (act.distance_meters >= 4800 && act.distance_meters <= 5500) {
          if (act.duration_seconds < best5k.durationSeconds) {
            const mins = Math.floor(act.duration_seconds / 60);
            const secs = Math.floor(act.duration_seconds % 60);
            best5k = {
              durationSeconds: act.duration_seconds,
              timeStr: `${mins}:${secs < 10 ? "0" : ""}${secs}`,
              date: act.start_time,
              activityName: act.name
            };
          }
        }
      } catch {}
    }
  }

  const latestDaily = getLatestDaily();
  const predictions = latestDaily?.running_fitness ? {
    vo2_max: latestDaily.running_fitness.vo2_max,
    fitness_age: latestDaily.running_fitness.fitness_age,
    predicted_5k: formatSeconds(latestDaily.running_fitness.predicted_5k_seconds),
    predicted_10k: formatSeconds(latestDaily.running_fitness.predicted_10k_seconds),
    predicted_half: formatSeconds(latestDaily.running_fitness.predicted_half_marathon_seconds),
    predicted_marathon: formatSeconds(latestDaily.running_fitness.predicted_marathon_seconds)
  } : null;

  return {
    best1k,
    best5k,
    longestRun,
    maxElevation,
    predictions
  };
}

function formatSeconds(secs) {
  if (!secs) return "N/A";
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const seconds = Math.floor(secs % 60);
  if (hours > 0) {
    return `${hours}h ${minutes < 10 ? "0" : ""}${minutes}m ${seconds < 10 ? "0" : ""}${seconds}s`;
  }
  return `${minutes}m ${seconds < 10 ? "0" : ""}${seconds}s`;
}

// --- HTTP Server ---

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname;

  // Set CORS headers
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // Live SSE stream
  if (pathname === "/api/live") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    });
    res.write("event: connected\ndata: {}\n\n");
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  // API Endpoints
  if (pathname === "/api/summary") {
    const history = parseHistoryCsv();
    const latestDaily = getLatestDaily();
    const latestHistory = history.length > 0 ? history[history.length - 1] : null;
    const activities = getActivitiesIndex();
    const weeklyVolume = getWeeklyVolume();
    const polarized = getPolarizedDistribution();

    const payload = {
      timestamp: new Date().toISOString(),
      daily: latestDaily,
      latest_metrics: latestHistory,
      weekly_volume: weeklyVolume,
      last_activity: activities.length > 0 ? activities[0] : null,
      total_activities: activities.length,
      polarized
    };

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(payload));
    return;
  }

  if (pathname === "/api/health") {
    const history = parseHistoryCsv();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(history));
    return;
  }

  if (pathname === "/api/activities") {
    const index = getActivitiesIndex();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(index));
    return;
  }

  if (pathname.startsWith("/api/activity/")) {
    const activityId = pathname.replace("/api/activity/", "").trim();
    const actPath = path.join(activitiesDir, `${activityId}.json`);
    if (fs.existsSync(actPath)) {
      try {
        const act = JSON.parse(fs.readFileSync(actPath, "utf-8"));
        const analytics = calculateActivityAnalytics(act);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ...act, analytics }));
        return;
      } catch (e) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
        return;
      }
    } else {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Actividad no encontrada" }));
      return;
    }
  }

  if (pathname === "/api/pmc") {
    const history = parseHistoryCsv();
    const polarized = getPolarizedDistribution();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ pmc: history, polarized }));
    return;
  }

  if (pathname === "/api/bests") {
    const bests = getBestEfforts();
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(bests));
    return;
  }

  // Serve static files
  let filePath = path.join(publicDir, pathname === "/" ? "index.html" : pathname);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(publicDir, "index.html");
  }

  if (fs.existsSync(filePath)) {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      ".html": "text/html",
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".svg": "image/svg+xml",
      ".png": "image/png"
    };
    const contentType = mimeTypes[ext] || "text/plain";
    res.writeHead(200, { "Content-Type": contentType });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end("Not Found");
  }
});

server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 Garmin Running Dashboard activo en: http://localhost:${PORT}`);
  console.log(`📡 Sincronización reactiva en tiempo real activada`);
  console.log(`=======================================================`);
});

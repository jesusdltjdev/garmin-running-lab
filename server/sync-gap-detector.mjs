import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const dailyDir = path.join(dataDir, "daily");
const activitiesDir = path.join(dataDir, "activities");
const indexJsonPath = path.join(activitiesDir, "_index.json");
const syncStatePath = path.join(dataDir, "sync_state.json");

/**
 * Obtiene la fecha local en formato ISO YYYY-MM-DD
 */
export function getLocalTodayIso() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Calcula la diferencia en días enteros entre dos fechas YYYY-MM-DD
 */
export function diffDaysBetween(earlierIso, laterIso) {
  if (!earlierIso || !laterIso) return 0;
  const d1 = new Date(earlierIso);
  const d2 = new Date(laterIso);
  const diffMs = d2.getTime() - d1.getTime();
  return Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));
}

function isEnduranceType(type) {
  const s = String(type || "").toLowerCase();
  return s.includes("run") || s.includes("cycl") || s.includes("bik") || s.includes("swim");
}

/**
 * Analiza la base de datos local comparándola con la fecha actual
 * y determina con precisión los "huecos" existentes en biometría y actividades,
 * calculando los parámetros óptimos para solicitar a la API de Garmin.
 */
export function detectSyncGaps() {
  const today = getLocalTodayIso();

  // 1. Análisis de Biometría Diaria (data/daily/)
  let existingDates = [];
  if (fs.existsSync(dailyDir)) {
    try {
      existingDates = fs
        .readdirSync(dailyDir)
        .filter((f) => f.endsWith(".json") && f.length === 15)
        .map((f) => f.slice(0, 10))
        .sort();
    } catch {
      existingDates = [];
    }
  }

  const latestDailyDate = existingDates.length > 0 ? existingDates[existingDates.length - 1] : null;
  const earliestDailyDate = existingDates.length > 0 ? existingDates[0] : null;
  const daysBehindDaily = latestDailyDate ? diffDaysBetween(latestDailyDate, today) : 30;

  // Encontrar todas las fechas intermedias faltantes en el historial
  const missingDailyDates = [];
  if (existingDates.length > 0) {
    const existingSet = new Set(existingDates);
    const startScan = new Date(earliestDailyDate);
    const endScan = new Date(today);

    let cur = new Date(startScan);
    while (cur <= endScan) {
      const curIso = cur.toISOString().slice(0, 10);
      if (!existingSet.has(curIso)) {
        missingDailyDates.push(curIso);
      }
      cur.setDate(cur.getDate() + 1);
    }
  } else {
    // Sin archivos previos: cubrir los últimos 30 días
    missingDailyDates.push(today);
  }

  const hasDailyGap = daysBehindDaily > 0 || missingDailyDates.length > 0;

  // 2. Análisis de Actividades (data/activities/_index.json)
  let activities = [];
  if (fs.existsSync(indexJsonPath)) {
    try {
      activities = JSON.parse(fs.readFileSync(indexJsonPath, "utf-8"));
    } catch {
      activities = [];
    }
  }

  let latestActivityDate = null;
  let latestActivityId = null;
  let missingDetailsCount = 0;
  let missingStreamsCount = 0;

  if (activities.length > 0) {
    const top = activities[0];
    latestActivityId = top.activity_id ? String(top.activity_id) : null;
    if (top.start_time) {
      latestActivityDate = top.start_time.slice(0, 10);
    }

    for (const a of activities) {
      if (!a.has_full_details) missingDetailsCount++;
      if (isEnduranceType(a.activity_type) && !a.has_stream) missingStreamsCount++;
    }
  }

  const daysBehindActivities = latestActivityDate ? diffDaysBetween(latestActivityDate, today) : 30;
  const hasActivityGap = daysBehindActivities > 1 || activities.length === 0;

  // 3. Cálculo adaptativo de parámetros para la API
  // enrich_days: debe cubrir el salto hasta hoy + días de buffer para asentar HRV/sueño
  const recommendedEnrichDays = Math.max(
    daysBehindDaily + 3,
    missingDailyDates.length + 3,
    7
  );

  // limit: estimar actividades potenciales desde la última registrada (2 a 4 por día de salto)
  const estimatedNewActivities = Math.max(15, daysBehindActivities * 3);
  const recommendedLimit = Math.max(30, Math.min(150, estimatedNewActivities));

  const recommendedEnrichActivities = Math.max(
    15,
    Math.min(60, Math.max(daysBehindActivities * 2, missingDetailsCount + 5))
  );

  const recommendedStreamLimit = Math.max(
    25,
    Math.min(50, Math.max(daysBehindActivities * 2, 25))
  );

  // Mensaje descriptivo para el usuario y SSE
  const summaryParts = [];
  if (daysBehindDaily > 0) {
    summaryParts.push(
      `${daysBehindDaily} día${daysBehindDaily > 1 ? "s" : ""} de biometría diaria (${missingDailyDates.slice(0, 3).join(", ")}${missingDailyDates.length > 3 ? ` y ${missingDailyDates.length - 3} más` : ""})`
    );
  } else {
    summaryParts.push("biometría de hoy pendiente de actualización");
  }

  if (daysBehindActivities > 0 && latestActivityDate) {
    summaryParts.push(`${daysBehindActivities} día${daysBehindActivities > 1 ? "s" : ""} desde última carrera (${latestActivityDate})`);
  }

  const summary = `Huecos detectados: ${summaryParts.join(" y ")}. Solicitando ventana de ${recommendedEnrichDays} días y hasta ${recommendedLimit} actividades a Garmin Connect.`;

  return {
    today,
    daily: {
      latest_date: latestDailyDate,
      earliest_date: earliestDailyDate,
      days_behind: daysBehindDaily,
      missing_dates_count: missingDailyDates.length,
      missing_dates: missingDailyDates,
      has_gap: hasDailyGap
    },
    activities: {
      latest_activity_date: latestActivityDate,
      latest_activity_id: latestActivityId,
      days_behind: daysBehindActivities,
      missing_details_count: missingDetailsCount,
      missing_streams_count: missingStreamsCount,
      has_gap: hasActivityGap
    },
    recommended_params: {
      limit: recommendedLimit,
      enrich_activities: recommendedEnrichActivities,
      stream_limit: recommendedStreamLimit,
      enrich_days: recommendedEnrichDays
    },
    summary
  };
}

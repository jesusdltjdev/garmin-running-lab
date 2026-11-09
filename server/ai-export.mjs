import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");

function readJsonSafe(filepath, fallback = null) {
  try {
    if (!fs.existsSync(filepath)) return fallback;
    return JSON.parse(fs.readFileSync(filepath, "utf8"));
  } catch {
    return fallback;
  }
}

export function getMasterSportsPrompt(sport = "all") {
  const sportContext =
    sport === "running"
      ? "Especialidad principal: Carrera a pie (fisiología, ritmos, economía de carrera, dinámica de zancada y umbral de lactato)."
      : sport === "cycling"
      ? "Especialidad principal: Ciclismo (potencia normalizada NP, FTP, TSS, cadencia RPM, factor de intensidad IF y balance de pedaleo)."
      : sport === "swimming"
      ? "Especialidad principal: Natación (eficiencia SWOLF, frecuencia de brazada, ritmo por 100m y ritmo sostenido CSS)."
      : "Especialidad: Triatlón y Multideporte de Resistencia (carrera, ciclismo, natación y recuperación fisiológica longitudinal).";

  return `Eres un Científico del Deporte, Fisiólogo y Entrenador de Rendimiento de Élite (nivel WKO5, Stryd, Whoop e Intervals.icu).

${sportContext}

A continuación te adjunto mi base de datos personal en formato JSON estructurado, exportada directamente desde Cortex Run v2.5.

### INSTRUCCIONES PARA EL ANÁLISIS:
1. **Perfil y Umbrales:** Revisa mis umbrales fisiológicos basales (LTHR, LTP, rFTP, Velocidad Crítica CS, VO2max) para contextualizar el esfuerzo en cada sesión.
2. **Carga y Estado de Forma:** Analiza la relación entre carga aguda (ATL), carga crónica (CTL) y frescura (TSB), advirtiendo si existe riesgo de sobreentrenamiento o pico de fatiga.
3. **Fisiología y Recuperación:** Si se incluye salud, analiza mi tendencia de VFC/HRV nocturno (lnRMSSD) y pulso en reposo (RHR), detectando si mi sistema nervioso autónomo está en dominio parasimpático óptimo o en fatiga simpática.
4. **Desglose de Sesiones:** Evalúa la consistencia de los ritmos, el desacoplamiento cardíaco (deriva aeróbica) y la técnica deportiva (cadencia, tiempo de contacto, SWOLF o vatios según el deporte).
5. **Palancas Accionables (Top 3):** Concluye siempre con 3 recomendaciones prácticas y concretas para mis próximos entrenamientos (ritmos sugeridos, descanso o corrección técnica).

Sé analítico, riguroso, habla con tono profesional y directo, y utiliza números exactos de los datos adjuntos.`;
}

export function buildAiExportBundle(options = {}, bootstrapData = null) {
  const preset = options.preset || "custom";
  const sport = options.sport || "all";
  const dateRange = options.date_range || "all";
  const includeGps = Boolean(options.include_gps);
  const includeSplits = options.include_splits !== false;
  const includeDynamics = options.include_dynamics !== false;
  const includeZones = options.include_zones !== false;

  const profile = readJsonSafe(path.join(dataDir, "athlete", "profile.json"), {});
  const records = readJsonSafe(path.join(dataDir, "athlete", "records.json"), []);
  const historyRaw = fs.existsSync(path.join(dataDir, "history.csv"))
    ? fs.readFileSync(path.join(dataDir, "history.csv"), "utf8")
    : "";

  let catalog = readJsonSafe(path.join(dataDir, "activities", "_index.json"), []);

  // Filter by date range
  const nowMs = Date.now();
  let minDateMs = 0;
  if (dateRange === "7d") minDateMs = nowMs - 7 * 86400000;
  else if (dateRange === "30d") minDateMs = nowMs - 30 * 86400000;
  else if (dateRange === "90d") minDateMs = nowMs - 90 * 86400000;
  else if (options.start_date) minDateMs = new Date(options.start_date).getTime();

  let maxDateMs = Infinity;
  if (options.end_date) maxDateMs = new Date(options.end_date).getTime();

  catalog = catalog.filter((act) => {
    const actTime = new Date(String(act.start_time || "").replace(" ", "T")).getTime();
    if (Number.isFinite(actTime)) {
      if (actTime < minDateMs || actTime > maxDateMs) return false;
    }
    // Filter by sport
    const type = String(act.activity_type || "").toLowerCase();
    if (sport === "running" && !type.includes("run")) return false;
    if (sport === "cycling" && !(type.includes("cycl") || type.includes("bik"))) return false;
    if (sport === "swimming" && !type.includes("swim")) return false;
    if (sport === "strength" && !type.includes("strength")) return false;
    return true;
  });

  // Clean and map activities
  const sanitizedActivities = catalog.map((act) => {
    const actFile = readJsonSafe(path.join(dataDir, "activities", `${act.activity_id}.json`), act);

    const cleanAct = {
      activity_id: actFile.activity_id || act.activity_id,
      name: actFile.name || act.name,
      activity_type: actFile.activity_type || act.activity_type,
      start_time: actFile.start_time || act.start_time,
      distance_km: actFile.distance_meters ? round(actFile.distance_meters / 1000, 2) : act.distance_km || 0,
      duration_min: actFile.duration_seconds ? round(actFile.duration_seconds / 60, 1) : act.duration_min || 0,
      avg_heart_rate: actFile.avg_heart_rate || null,
      max_heart_rate: actFile.max_heart_rate || null,
      avg_pace_min_km: actFile.avg_pace_min_km || act.avg_pace || null,
      avg_power_w: actFile.avg_power || null,
      normalized_power_w: actFile.normalised_power || null,
      elevation_gain_m: actFile.elevation_gain_meters || 0,
      calories: actFile.calories || null,
      training_effect_aerobic: actFile.training_effect_aerobic || null,
      training_effect_anaerobic: actFile.training_effect_anaerobic || null
    };

    if (includeDynamics && actFile.running_dynamics) {
      cleanAct.running_dynamics = {
        avg_cadence_spm: actFile.running_dynamics.avg_cadence_spm ?? null,
        avg_gct_ms: actFile.running_dynamics.avg_ground_contact_time_ms ?? null,
        avg_stride_cm: actFile.running_dynamics.avg_stride_length_cm ?? null,
        avg_vert_osc_cm: actFile.running_dynamics.avg_vertical_oscillation_cm ?? null,
        avg_vert_ratio_pct: actFile.running_dynamics.avg_vertical_ratio_pct ?? null
      };
    }

    if (includeDynamics && actFile.cycling_metrics) {
      cleanAct.cycling_metrics = actFile.cycling_metrics;
    }

    if (includeDynamics && actFile.swimming_metrics) {
      cleanAct.swimming_metrics = actFile.swimming_metrics;
    }

    if (includeZones) {
      if (actFile.hr_zones && actFile.hr_zones.length > 0) {
        cleanAct.hr_zones = actFile.hr_zones.map((z) => ({
          zone: z.zone_name,
          seconds: z.seconds_in_zone
        }));
      }
      if (actFile.power_zones && actFile.power_zones.length > 0) {
        cleanAct.power_zones = actFile.power_zones.map((z) => ({
          zone: z.zone_name,
          seconds: z.seconds_in_zone
        }));
      }
    }

    if (includeSplits && actFile.splits && actFile.splits.length > 0) {
      cleanAct.splits = actFile.splits.map((s) => ({
        split: s.split_index,
        dist_m: s.distance_meters,
        dur_s: s.duration_seconds,
        pace: s.pace_min_km,
        hr: s.avg_heart_rate,
        power: s.avg_power,
        elev_gain: s.elevation_gain_meters
      }));
    }

    if (includeGps && actFile.route_preview) {
      cleanAct.gps_polyline = actFile.route_preview;
    }

    return cleanAct;
  });

  // Include health history if preset calls for it
  let healthSummary = null;
  if (preset === "health_recovery" || preset === "complete" || options.include_health) {
    const dailyFiles = fs.readdirSync(path.join(dataDir, "daily"))
      .filter((f) => f.endsWith(".json"))
      .sort()
      .reverse();

    const recentDaily = dailyFiles.slice(0, 30).map((f) => {
      const doc = readJsonSafe(path.join(dataDir, "daily", f), {});
      return {
        date: doc.date || f.replace(".json", ""),
        sleep_score: doc.sleep?.sleep_score ?? null,
        sleep_duration_hours: doc.sleep?.total_sleep_seconds ? round(doc.sleep.total_sleep_seconds / 3600, 1) : null,
        hrv_nightly_avg: doc.hrv?.nightly_avg ?? null,
        hrv_status: doc.hrv?.status ?? null,
        rhr_bpm: doc.resting_heart_rate?.resting_hr_bpm ?? null,
        body_battery_max: doc.body_battery?.max_level ?? null,
        stress_avg: doc.stress?.average_stress ?? null,
        readiness_score: doc.readiness?.score ?? null
      };
    });
    healthSummary = recentDaily;
  }

  const bundle = {
    cortex_version: "2.5.0",
    export_preset: preset,
    sport_filter: sport,
    date_range: dateRange,
    exported_at: new Date().toISOString(),
    athlete_profile: {
      lthr_bpm: profile.thresholds?.lthr_bpm,
      ltp_pace: profile.thresholds?.ltp_pace_min_km,
      rftp_watts: profile.thresholds?.rftp_watts,
      critical_speed: profile.critical_speed?.cs_pace_min_km,
      vo2_max: profile.vo2_max?.running,
      cycling_ftp: profile.cycling?.ftp_watts ?? 250,
      swim_css: profile.swimming?.css_pace_100m ?? "1:45 /100m"
    },
    total_activities_count: sanitizedActivities.length,
    activities: sanitizedActivities
  };

  if (healthSummary) {
    bundle.health_longitudinal = healthSummary;
  }

  return bundle;
}

export function estimateAiExportBundle(options = {}) {
  const bundle = buildAiExportBundle(options);
  const serialized = JSON.stringify(bundle);
  const chars = serialized.length;
  const sizeKb = round(chars / 1024, 1);
  const estimatedTokens = Math.round(chars / 3.8);

  return {
    size_kb: sizeKb,
    estimated_tokens: estimatedTokens,
    activities_count: bundle.total_activities_count,
    has_health: Boolean(bundle.health_longitudinal),
    llm_compatibility: {
      chatgpt_free: estimatedTokens < 30000 ? "optimal" : "warning",
      claude_free: estimatedTokens < 25000 ? "optimal" : "warning",
      gemini_free: "optimal" // 1M token window
    }
  };
}

function round(val, ndigits = 1) {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  const factor = Math.pow(10, ndigits);
  return Math.round(val * factor) / factor;
}

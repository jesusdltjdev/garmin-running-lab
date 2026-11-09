/**
 * Garmin Running Lab v2.0 — Local-First Data Repository & Cached Scientific Aggregator
 * Reads exclusively from local `data/` and `reports/` directories, invalidating on fs.watch.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { round } from "./analytics/math-utils.mjs";
import { analyzeActivityDurability, computeDPrimeBalanceStream } from "./analytics/biomechanics-durability.mjs";
import { computeActivityLoads, buildTruePmcSeries, simulateFuturePmc, computeIntensityDistribution } from "./analytics/load-pmc.mjs";
import { buildAutonomicAndSleepSeries, analyzeOvernightHrvKinetics } from "./analytics/autonomic-sleep.mjs";
import { buildCriticalSpeedAndRaceModels, evaluateRacePacingStrategy } from "./analytics/critical-speed-race.mjs";
import { buildDailyCoachPrescription } from "./analytics/coach-prescriber.mjs";
import { buildBiomechanicsLab } from "./analytics/biomechanics-lab.mjs";
import { buildActionableInsights } from "./analytics/actionable-insights.mjs";
import {
  getOrCreateAiCanvasPayload,
  saveAiCanvasPayload,
  buildThresholdProgressionCanvas,
  buildSleepHrvCorrelationCanvas,
  buildBiomechanicsCanvas,
  buildIsoHrProgressionCanvas,
  buildPmcLoadCanvas
} from "./analytics/ai-canvas-engine.mjs";
import { detectSyncGaps } from "./sync-gap-detector.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const activitiesDir = path.join(dataDir, "activities");
const streamsDir = path.join(dataDir, "streams");
const dailyDir = path.join(dataDir, "daily");
const athleteDir = path.join(dataDir, "athlete");
const reportsDir = path.join(rootDir, "reports");

let cachedBootstrap = null;
let cachedStreamsMap = null;
let cachedDetailedActivities = null;

export function invalidateRepositoryCache() {
  cachedBootstrap = null;
  cachedStreamsMap = null;
  cachedDetailedActivities = null;
}

function readJsonSafe(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return fallback;
  }
}

function hasBiometricData(rec) {
  if (!rec || typeof rec !== "object") return false;
  return (
    (rec.readiness?.score !== null && rec.readiness?.score !== undefined) ||
    (rec.hrv?.last_night_avg_ms !== null && rec.hrv?.last_night_avg_ms !== undefined) ||
    (rec.sleep?.score !== null && rec.sleep?.score !== undefined) ||
    (rec.rhr?.resting_hr_bpm !== null && rec.rhr?.resting_hr_bpm !== undefined)
  );
}

function downsampleCoordinates(coords, maxPts = 48) {
  if (!Array.isArray(coords) || coords.length < 2) return [];
  if (coords.length <= maxPts) return coords;
  const out = [];
  const step = (coords.length - 1) / (maxPts - 1);
  for (let i = 0; i < maxPts; i++) {
    const pt = coords[Math.round(i * step)];
    if (Array.isArray(pt) && pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1])) {
      out.push([round(pt[0], 5), round(pt[1], 5)]);
    }
  }
  return out;
}

function getIsoMonday(dateStr) {
  const d = new Date(`${dateStr.slice(0, 10)}T12:00:00Z`);
  const day = d.getUTCDay(); // 0=Sun, 1=Mon...
  const diff = (day === 0 ? -6 : 1) - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function loadStreamsMap() {
  if (cachedStreamsMap) return cachedStreamsMap;
  const map = new Map();
  if (fs.existsSync(streamsDir)) {
    for (const f of fs.readdirSync(streamsDir)) {
      if (!f.endsWith(".json")) continue;
      const aid = f.replace(".json", "");
      const doc = readJsonSafe(path.join(streamsDir, f));
      if (doc) map.set(aid, doc);
    }
  }
  cachedStreamsMap = map;
  return map;
}

function loadDetailedActivities() {
  if (cachedDetailedActivities) return cachedDetailedActivities;
  const index = readJsonSafe(path.join(activitiesDir, "_index.json"), []);
  const out = [];
  const seen = new Set();

  for (const item of index) {
    const aid = String(item.activity_id);
    seen.add(aid);
    const full = readJsonSafe(path.join(activitiesDir, `${aid}.json`));
    out.push(full ? { ...item, ...full } : item);
  }

  if (fs.existsSync(activitiesDir)) {
    for (const f of fs.readdirSync(activitiesDir)) {
      if (!f.endsWith(".json") || f === "_index.json") continue;
      const aid = f.replace(".json", "");
      if (!seen.has(aid)) {
        const full = readJsonSafe(path.join(activitiesDir, f));
        if (full) out.push(full);
      }
    }
  }

  out.sort((a, b) => String(b.start_time || "").localeCompare(String(a.start_time || "")));
  cachedDetailedActivities = out;
  return out;
}

function loadDailyRecords() {
  if (!fs.existsSync(dailyDir)) return { all: [], synced: [] };
  const files = fs
    .readdirSync(dailyDir)
    .filter((f) => f.endsWith(".json") && f.length === 15)
    .sort();
  const all = [];
  const synced = [];
  for (const f of files) {
    const doc = readJsonSafe(path.join(dailyDir, f));
    if (doc) {
      all.push(doc);
      if (hasBiometricData(doc)) synced.push(doc);
    }
  }
  return { all, synced };
}

export function loadMarkdownReports() {
  if (!fs.existsSync(reportsDir)) return [];
  const files = fs
    .readdirSync(reportsDir)
    .filter((f) => f.endsWith(".md"))
    .sort()
    .reverse();

  return files.map((fname) => {
    const fullPath = path.join(reportsDir, fname);
    const content = fs.readFileSync(fullPath, "utf-8");
    const firstHeading = content.split("\n").find((l) => l.startsWith("# "))?.replace(/^#\s+/, "").trim();
    const stat = fs.statSync(fullPath);
    return {
      id: fname.replace(".md", ""),
      filename: fname,
      date: fname.slice(0, 10),
      title: firstHeading || `Informe Fisiológico ${fname.replace(".md", "")}`,
      updated_at: stat.mtime.toISOString(),
      content
    };
  });
}

export function getBootstrapV2() {
  if (cachedBootstrap) return cachedBootstrap;

  const syncState = readJsonSafe(path.join(dataDir, "sync_state.json"), {});
  const athleteProfile = readJsonSafe(path.join(athleteDir, "profile.json"), {});
  const personalRecords = readJsonSafe(path.join(athleteDir, "records.json"), []);
  const savedWorkouts = readJsonSafe(path.join(athleteDir, "workouts.json"), []);

  const streamsById = loadStreamsMap();
  const detailedActivities = loadDetailedActivities();
  const { all: allDaily, synced: syncedDaily } = loadDailyRecords();

  const todayIso = new Date().toISOString().slice(0, 10);
  const latestDailyRaw = syncedDaily.length > 0 ? syncedDaily[syncedDaily.length - 1] : (allDaily[allDaily.length - 1] || null);
  const latestSyncedDate = latestDailyRaw?.date || todayIso;
  const pendingWatchSyncToday = latestSyncedDate < todayIso;

  // 1. Build True Banister PMC Series anchored up to latestSyncedDate (or today if activity happened today)
  const latestActDate = String(detailedActivities[0]?.start_time || "").slice(0, 10);
  const refDate = latestActDate > latestSyncedDate ? latestActDate : latestSyncedDate;

  const pmcSeries = buildTruePmcSeries(detailedActivities, syncedDaily, athleteProfile, refDate);
  const pmcByDate = new Map(pmcSeries.map((r) => [r.date, r]));
  const pmcLatest = pmcSeries.length > 0 ? pmcSeries[pmcSeries.length - 1] : null;
  const pmcProjections = simulateFuturePmc(pmcSeries, 14);

  // 2. Build Autonomic & Circadian Sleep Series
  const autonomicSeries = buildAutonomicAndSleepSeries(syncedDaily, pmcByDate);
  const latestAutonomic = autonomicSeries.length > 0 ? autonomicSeries[autonomicSeries.length - 1] : null;

  // 3. Analyze Durability & Biomechanics across all activities
  const enrichedCatalog = [];
  const longitudinalEfficiency = [];
  const runMetricsByDate = new Map();

  for (const act of detailedActivities) {
    const aid = String(act.activity_id);
    const stream = streamsById.get(aid) || null;
    const isRun = String(act.activity_type || "").includes("run");
    const loads = computeActivityLoads(act, athleteProfile);
    const dur = isRun ? analyzeActivityDurability(act, stream, athleteProfile) : null;

    // Extract lightweight route silhouette for UI cards
    let previewCoords = [];
    if (Array.isArray(act.gps_polyline) && act.gps_polyline.length >= 2) {
      previewCoords = downsampleCoordinates(act.gps_polyline, 48);
    } else if (stream?.channels?.lat?.length >= 2) {
      const pts = [];
      for (let i = 0; i < stream.channels.lat.length; i++) {
        if (stream.channels.lat[i] !== null && stream.channels.lon[i] !== null) {
          pts.push([stream.channels.lat[i], stream.channels.lon[i]]);
        }
      }
      previewCoords = downsampleCoordinates(pts, 48);
    }

    const distKm = act.distance_km ?? (act.distance_meters ? round(act.distance_meters / 1000, 2) : 0);
    const durMin = act.duration_min ?? (act.duration_seconds ? round(act.duration_seconds / 60, 1) : 0);

    const catalogEntry = {
      activity_id: aid,
      name: act.name,
      location_name: act.location_name || null,
      activity_type: act.activity_type || "running",
      start_time: act.start_time,
      date: String(act.start_time || "").slice(0, 10),
      distance_km: distKm,
      distance_meters: act.distance_meters || Math.round(distKm * 1000),
      duration_min: durMin,
      duration_seconds: act.duration_seconds || Math.round(durMin * 60),
      avg_pace: act.avg_pace_min_km || act.avg_pace || null,
      avg_gap_pace: act.avg_gap_pace_min_km || null,
      avg_speed_mps: act.avg_speed_mps || null,
      avg_gap_speed_mps: act.avg_gap_speed_mps || null,
      avg_heart_rate: act.avg_heart_rate || null,
      max_heart_rate: act.max_heart_rate || null,
      avg_power: act.avg_power || null,
      normalised_power: act.normalised_power || null,
      elevation_gain_meters: act.elevation_gain_meters || 0,
      calories: act.calories || null,
      training_effect_aerobic: act.physiological_impact?.aerobic_training_effect ?? act.training_effect_aerobic ?? null,
      training_effect_anaerobic: act.physiological_impact?.anaerobic_training_effect ?? act.training_effect_anaerobic ?? null,
      training_effect_label: act.physiological_impact?.training_effect_label ?? act.training_effect_label ?? null,
      total_work_kj: act.physiological_impact?.total_work_kj ?? null,
      recovery_hr_2min_bpm: act.physiological_impact?.recovery_heart_rate_2min ?? null,
      running_dynamics: act.running_dynamics || null,
      weather: act.weather || null,
      loads,
      durability_summary: dur
        ? {
            decoupling_pct: dur.decoupling_gap_pct,
            decoupling_band: dur.decoupling_band,
            durability_score: dur.durability_score,
            efficiency_factor: dur.efficiency_factor,
            efficiency_factor_power: dur.efficiency_factor_power,
            k_leg_kn_m: dur.spring_mass?.k_leg_kn_m ?? null,
            k_vert_kn_m: dur.spring_mass?.k_vert_kn_m ?? null,
            duty_factor_pct: dur.spring_mass?.duty_factor_pct ?? null,
            peak_vgrf_bw: dur.spring_mass?.peak_vgrf_bw ?? null,
            running_effectiveness: dur.power_metrics?.running_effectiveness ?? null,
            ecor_kj_kg_km: dur.power_metrics?.ecor_kj_kg_km ?? null,
            thermal_penalty_pct: dur.thermal?.pace_penalty_pct ?? null
          }
        : null,
      has_stream: Boolean(stream),
      route_preview: previewCoords,
      splits_count: Array.isArray(act.splits) ? act.splits.length : 0
    };

    enrichedCatalog.push(catalogEntry);

    if (isRun && distKm >= 1.5) {
      const dKey = catalogEntry.date;
      longitudinalEfficiency.push({
        activity_id: aid,
        date: dKey,
        name: act.name,
        distance_km: distKm,
        avg_pace: catalogEntry.avg_pace,
        avg_hr: act.avg_heart_rate,
        avg_power: act.avg_power,
        ef_gap: dur?.efficiency_factor ?? null,
        ef_power: dur?.efficiency_factor_power ?? null,
        decoupling_pct: dur?.decoupling_gap_pct ?? null,
        durability_score: dur?.durability_score ?? null,
        k_leg_kn_m: dur?.spring_mass?.k_leg_kn_m ?? null,
        duty_factor_pct: dur?.spring_mass?.duty_factor_pct ?? null,
        gct_ms: act.running_dynamics?.avg_ground_contact_time_ms ?? null,
        cadence_spm: act.running_dynamics?.avg_cadence_spm ?? null,
        vert_osc_cm: act.running_dynamics?.avg_vertical_oscillation_cm ?? null,
        running_effectiveness: dur?.power_metrics?.running_effectiveness ?? null,
        ecor_kj_kg_km: dur?.power_metrics?.ecor_kj_kg_km ?? null,
        vo2_max: act.physiological_impact?.vo2_max_activity ?? null
      });

      if (!runMetricsByDate.has(dKey)) {
        runMetricsByDate.set(dKey, catalogEntry);
      }
    }
  }

  longitudinalEfficiency.reverse(); // chronological order for trend charts

  // Average durability score for Race Predictor
  const validDurScores = longitudinalEfficiency.map((x) => x.durability_score).filter((v) => Number.isFinite(v));
  const avgDurabilityScore = validDurScores.length > 0
    ? validDurScores.reduce((a, b) => a + b, 0) / validDurScores.length
    : 84;

  // 4. Critical Speed, Critical Power & 4-Model Race Predictions
  const performance = buildCriticalSpeedAndRaceModels({
    activities: detailedActivities,
    streamsById,
    personalRecords,
    athleteProfile,
    pmcLatest,
    avgDurabilityScore
  });

  // 5. AI Coach Prescription & Personalized Zones
  const coach = buildDailyCoachPrescription({
    latestAutonomic,
    pmcLatest,
    athleteProfile,
    csModel: performance,
    pendingWatchSyncToday
  });

  // 6. Training Intensity Distribution across 4 windows (7d, 28d, 90d, All)
  const runningDetailed = detailedActivities.filter((a) => String(a.activity_type || "").includes("run"));
  const tidWindows = {
    d7: computeIntensityDistribution(runningDetailed, 7, refDate),
    d28: computeIntensityDistribution(runningDetailed, 28, refDate),
    d90: computeIntensityDistribution(runningDetailed, 90, refDate),
    all: computeIntensityDistribution(runningDetailed, null, refDate)
  };

  // 7. Rolling 7d & 12-Week ISO Volume Breakdown (running activities)
  const refMs = new Date(`${refDate}T23:59:59Z`).getTime();
  const d7Ms = refMs - 7 * 86400000;
  const d14Ms = refMs - 14 * 86400000;
  let roll7Km = 0;
  let prev7Km = 0;
  let roll7Runs = 0;
  let roll7Min = 0;
  let roll7Elev = 0;

  const isoMap = new Map();
  for (const entry of enrichedCatalog) {
    if (!String(entry.activity_type || "").includes("run")) continue;
    const t = new Date(String(entry.start_time || "").replace(" ", "T")).getTime();
    if (Number.isFinite(t)) {
      if (t > d7Ms && t <= refMs) {
        roll7Km += entry.distance_km || 0;
        roll7Runs += 1;
        roll7Min += entry.duration_min || 0;
        roll7Elev += entry.elevation_gain_meters || 0;
      } else if (t > d14Ms && t <= d7Ms) {
        prev7Km += entry.distance_km || 0;
      }
    }

    if (entry.date && entry.date.length === 10) {
      const monday = getIsoMonday(entry.date);
      const bucket = isoMap.get(monday) || {
        week_start: monday,
        label: monday.slice(5),
        distance_km: 0,
        duration_min: 0,
        elevation_m: 0,
        tss: 0,
        runs_count: 0
      };
      bucket.distance_km = round(bucket.distance_km + (entry.distance_km || 0), 2);
      bucket.duration_min = round(bucket.duration_min + (entry.duration_min || 0), 1);
      bucket.elevation_m = Math.round(bucket.elevation_m + (entry.elevation_gain_meters || 0));
      bucket.tss = round(bucket.tss + (entry.loads?.unified_tss || 0), 1);
      bucket.runs_count += 1;
      isoMap.set(monday, bucket);
    }
  }

  const isoWeeks = Array.from(isoMap.values())
    .sort((a, b) => a.week_start.localeCompare(b.week_start))
    .slice(-12);

  // 8. Latest Run Full Summary (incluye telemetría 1Hz para coloreado dinámico GPS por pulso/cadencia/ritmo en home)
  const latestRunCatalog = enrichedCatalog.find((a) => String(a.activity_type || "").includes("run") && a.distance_km > 0.5) || enrichedCatalog[0] || null;
  const latestRunFull = latestRunCatalog ? getActivityFullV2(latestRunCatalog.activity_id, { skipStreamChannels: false, preloadedPerf: performance, preloadedProfile: athleteProfile }) : null;

  // 9. Correlation Explorer Dataset (Autonomic + Sleep + PMC + Same-day Run)
  const correlationsDataset = autonomicSeries.map((dayRow) => {
    const run = runMetricsByDate.get(dayRow.date);
    return {
      date: dayRow.date,
      readiness_score: dayRow.readiness_score,
      hrv_avg_ms: dayRow.hrv_avg_ms,
      ln_rmssd: dayRow.ln_rmssd,
      ln_rmssd_cv_7d_pct: dayRow.ln_rmssd_cv_7d_pct,
      overnight_hrv_slope: dayRow.overnight_hrv_slope,
      rhr_bpm: dayRow.rhr_bpm,
      sleep_score: dayRow.sleep_score,
      sleep_hours: dayRow.sleep_hours,
      deep_sleep_min: dayRow.deep_sleep_min,
      rem_sleep_min: dayRow.rem_sleep_min,
      sleep_debt_14d_h: dayRow.sleep_debt_14d_h,
      sri_score: dayRow.sri_score,
      body_battery: dayRow.body_battery,
      stress_avg: dayRow.stress_avg,
      steps: dayRow.steps,
      ctl: dayRow.ctl,
      atl: dayRow.atl,
      tsb: dayRow.tsb,
      acwr: dayRow.acwr,
      run_ef_gap: run?.durability_summary?.efficiency_factor ?? null,
      run_decoupling_pct: run?.durability_summary?.decoupling_pct ?? null,
      run_k_leg: run?.durability_summary?.k_leg_kn_m ?? null,
      run_effectiveness: run?.durability_summary?.running_effectiveness ?? null
    };
  });

  const volumePayload = {
    rolling_7d: {
      current_km: round(roll7Km, 1),
      prev_km: round(prev7Km, 1),
      delta_pct: prev7Km > 0 ? round(((roll7Km - prev7Km) / prev7Km) * 100, 1) : null,
      runs_count: roll7Runs,
      duration_min: round(roll7Min, 0),
      elevation_m: Math.round(roll7Elev)
    },
    iso_weeks: isoWeeks
  };

  // 10. Dedicated Running Biomechanics Lab & Actionable Runner Insights
  const biomechanicsLab = buildBiomechanicsLab(detailedActivities, streamsById, athleteProfile);
  const actionableInsights = buildActionableInsights({
    activities: detailedActivities,
    streamsById,
    athleteProfile,
    autonomicLatest: latestAutonomic,
    pmcLatest,
    volume: volumePayload,
    biomechanics: biomechanicsLab,
    coach
  });

  const reports = loadMarkdownReports();

  cachedBootstrap = {
    meta: {
      generated_at: new Date().toISOString(),
      sync_state: syncState,
      today_date: todayIso,
      latest_synced_date: latestSyncedDate,
      pending_watch_sync_today: pendingWatchSyncToday,
      sync_gaps: detectSyncGaps(),
      total_activities: enrichedCatalog.length,
      total_running_activities: runningDetailed.length,
      streams_1hz_count: streamsById.size
    },
    athlete: {
      profile: athleteProfile,
      personal_records: personalRecords,
      saved_workouts: savedWorkouts
    },
    coach,
    today_snapshot: {
      daily_raw: latestDailyRaw,
      autonomic: latestAutonomic,
      pmc: pmcLatest
    },
    volume: volumePayload,
    biomechanics_lab: biomechanicsLab,
    actionable_insights: actionableInsights,
    latest_run: latestRunFull,
    activities: enrichedCatalog,
    autonomic_series: autonomicSeries,
    pmc: {
      series: pmcSeries,
      projections: pmcProjections,
      tid_windows: tidWindows,
      longitudinal_efficiency: longitudinalEfficiency
    },
    performance,
    correlations_dataset: correlationsDataset,
    reports,
    ai_canvas: getOrCreateAiCanvasPayload(enrichedCatalog, athleteProfile, performance)
  };

  return cachedBootstrap;
}

export function getActivityFullV2(activityId, opts = {}) {
  const aid = String(activityId).trim();
  const act = readJsonSafe(path.join(activitiesDir, `${aid}.json`));
  if (!act) return null;

  const athleteProfile = opts.preloadedProfile || readJsonSafe(path.join(athleteDir, "profile.json"), {});
  const stream = readJsonSafe(path.join(streamsDir, `${aid}.json`), null);
  const loads = computeActivityLoads(act, athleteProfile);
  const durability = analyzeActivityDurability(act, stream, athleteProfile);

  let previewCoords = [];
  if (Array.isArray(act.gps_polyline) && act.gps_polyline.length >= 2) {
    previewCoords = downsampleCoordinates(act.gps_polyline, 48);
  } else if (stream?.channels?.lat?.length >= 2) {
    const pts = [];
    for (let i = 0; i < stream.channels.lat.length; i++) {
      if (stream.channels.lat[i] !== null && stream.channels.lon[i] !== null) {
        pts.push([stream.channels.lat[i], stream.channels.lon[i]]);
      }
    }
    previewCoords = downsampleCoordinates(pts, 48);
  }

  const distKm = act.distance_km ?? (act.distance_meters ? round(act.distance_meters / 1000, 2) : 0);
  const durMin = act.duration_min ?? (act.duration_seconds ? round(act.duration_seconds / 60, 1) : 0);

  let enrichedStream = null;
  if (stream && !opts.skipStreamChannels) {
    const perf = opts.preloadedPerf || (cachedBootstrap ? cachedBootstrap.performance : null);
    const csMps = perf?.critical_speed?.cs_mps || athleteProfile?.thresholds?.ltp_speed_mps || 3.55;
    const dPrimeM = perf?.critical_speed?.d_prime_m || 175;
    const dBal = computeDPrimeBalanceStream(stream, csMps, dPrimeM);
    const paceSecKm = (stream.channels?.speed_mps || []).map((v) =>
      v && v > 0.9 ? round(1000 / v, 1) : null
    );
    const gapPaceSecKm = (stream.channels?.gap_speed_mps || []).map((v) =>
      v && v > 0.9 ? round(1000 / v, 1) : null
    );

    enrichedStream = {
      activity_id: aid,
      sample_count: stream.sample_count,
      cs_mps: csMps,
      d_prime_m: dPrimeM,
      channels: {
        ...stream.channels,
        pace_sec_km: paceSecKm,
        gap_pace_sec_km: gapPaceSecKm,
        d_prime_bal_m: dBal
      }
    };
  }

  const normalizedTypedSplits = Array.isArray(act.typed_splits)
    ? act.typed_splits.map((ts) => ({
        ...ts,
        avg_hr: ts.avg_hr ?? ts.avg_heart_rate ?? null
      }))
    : [];

  const normalizedPowerZones = Array.isArray(act.power_zones)
    ? act.power_zones.map((pz) => ({
        ...pz,
        zone_low_watts: pz.zone_low_watts ?? pz.zone_low_boundary ?? null
      }))
    : [];

  return {
    ...act,
    activity_id: aid,
    date: String(act.start_time || "").slice(0, 10),
    distance_km: distKm,
    distance_meters: act.distance_meters || Math.round(distKm * 1000),
    duration_min: durMin,
    duration_seconds: act.duration_seconds || Math.round(durMin * 60),
    avg_pace: act.avg_pace_min_km || act.avg_pace || null,
    avg_gap_pace: act.avg_gap_pace_min_km || act.avg_gap_pace || null,
    training_effect_aerobic: act.physiological_impact?.aerobic_training_effect ?? act.training_effect_aerobic ?? null,
    training_effect_anaerobic: act.physiological_impact?.anaerobic_training_effect ?? act.training_effect_anaerobic ?? null,
    training_effect_label: act.physiological_impact?.training_effect_label ?? act.training_effect_label ?? null,
    total_work_kj: act.physiological_impact?.total_work_kj ?? act.total_work_kj ?? null,
    recovery_hr_2min_bpm: act.physiological_impact?.recovery_hr_2min_bpm ?? act.physiological_impact?.recovery_heart_rate_2min ?? null,
    route_preview: previewCoords,
    typed_splits: normalizedTypedSplits,
    power_zones: normalizedPowerZones,
    loads,
    analytics: durability,
    has_stream: Boolean(stream),
    stream: enrichedStream
  };
}

export function getDailyFullV2(dateStr) {
  const cleanDate = String(dateStr || "").slice(0, 10);
  const raw = readJsonSafe(path.join(dailyDir, `${cleanDate}.json`));
  if (!raw) return null;

  const boot = getBootstrapV2();
  const autoRow = boot.autonomic_series.find((r) => r.date === cleanDate) || null;
  const kinetics = analyzeOvernightHrvKinetics(raw.sleep_kinetics?.hrv_5min_curve || []);

  return {
    ...raw,
    autonomic: autoRow,
    overnight_kinetics_summary: kinetics
  };
}

export {
  evaluateRacePacingStrategy,
  getOrCreateAiCanvasPayload,
  saveAiCanvasPayload,
  buildThresholdProgressionCanvas,
  buildSleepHrvCorrelationCanvas,
  buildBiomechanicsCanvas,
  buildIsoHrProgressionCanvas,
  buildPmcLoadCanvas
};

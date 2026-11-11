/**
 * Cortex Run v2.5 — Pure Node.js Sync Engine via Garmin Connect Personal API
 * Allows any user with a Garmin Personal API Key to synchronize their full
 * activities, 1Hz streams + GPS, 1km splits, HR/Power zones, athlete profile,
 * overnight 5-min HRV, sleep architecture, Body Battery, and daily health
 * directly from Node.js without requiring OAuth browser login or Python.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GarminPersonalClient, resolvePersonalApiKey } from "./garmin-personal-client.mjs";
import { updateHistory } from "../scripts/update-history.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const ZONE_NAMES = {
  1: "Z1 Recuperación",
  2: "Z2 Base Aeróbica",
  3: "Z3 Tempo",
  4: "Z4 Umbral",
  5: "Z5 Anaeróbico"
};

const POWER_ZONE_NAMES = {
  1: "PZ1 Recuperación Activa",
  2: "PZ2 Resistencia Aeróbica",
  3: "PZ3 Tempo / Maratón",
  4: "PZ4 Umbral rFTP",
  5: "PZ5 Supra-Umbral / VO2max"
};

function optFloat(val, digits = null) {
  if (val === null || val === undefined || val === "") return null;
  const f = Number(val);
  if (!Number.isFinite(f)) return null;
  return digits !== null ? Number(f.toFixed(digits)) : f;
}

function optInt(val) {
  if (val === null || val === undefined || val === "") return null;
  const f = Number(val);
  if (!Number.isFinite(f)) return null;
  return Math.round(f);
}

function formatPace(distanceM, durationS) {
  if (!distanceM || distanceM <= 0 || !durationS || durationS <= 0) return null;
  const secPerKm = durationS / (distanceM / 1000.0);
  let mins = Math.floor(secPerKm / 60);
  let secs = Math.round(secPerKm % 60);
  if (secs === 60) {
    mins += 1;
    secs = 0;
  }
  return `${mins}:${String(secs).padStart(2, "0")} /km`;
}

function formatSpeedPace(speedMps) {
  if (!speedMps || speedMps <= 0) return null;
  return formatPace(1000.0, 1000.0 / speedMps);
}

function formatSwimPace(distanceM, durationS) {
  if (!distanceM || distanceM <= 0 || !durationS || durationS <= 0) return null;
  const secPer100m = durationS / (distanceM / 100.0);
  let mins = Math.floor(secPer100m / 60);
  let secs = Math.round(secPer100m % 60);
  if (secs === 60) {
    mins += 1;
    secs = 0;
  }
  return `${mins}:${String(secs).padStart(2, "0")} /100m`;
}

function isMyFitnessPalActivity(docOrItem) {
  if (!docOrItem || typeof docOrItem !== "object") return false;
  const name = String(docOrItem.activityName || docOrItem.name || "").toLowerCase();
  const desc = String(docOrItem.description || "").toLowerCase();
  return name.includes("myfitnesspal") || desc.includes("myfitnesspal");
}

export function extract1HzStreamFromDetails(detailsRaw, activityId) {
  const descriptors = detailsRaw?.metricDescriptors || [];
  const metricsRows = detailsRaw?.activityDetailMetrics || [];
  if (!Array.isArray(descriptors) || !descriptors.length || !Array.isArray(metricsRows) || !metricsRows.length) {
    return null;
  }

  const idxByKey = {};
  for (const d of descriptors) {
    if (d && typeof d === "object" && d.key !== undefined) {
      idxByKey[d.key] = d.metricsIndex;
    }
  }

  const getVal = (arr, key) => {
    const idx = idxByKey[key];
    if (idx === undefined || idx === null || idx >= arr.length) return null;
    return optFloat(arr[idx]);
  };

  const channels = {
    elapsed_s: [],
    distance_m: [],
    lat: [],
    lon: [],
    elevation_m: [],
    hr_bpm: [],
    speed_mps: [],
    gap_speed_mps: [],
    power_w: [],
    work_kj: [],
    cadence_spm: [],
    gct_ms: [],
    vert_osc_cm: [],
    vert_ratio_pct: [],
    stride_cm: [],
    perf_cond: [],
    body_battery: [],
    temp_c: []
  };

  for (const row of metricsRows) {
    const arr = row?.metrics;
    if (!Array.isArray(arr)) continue;

    let elapsed = getVal(arr, "sumElapsedDuration");
    if (elapsed === null) elapsed = getVal(arr, "sumDuration");
    const dist = getVal(arr, "sumDistance");
    const lat = getVal(arr, "directLatitude");
    const lon = getVal(arr, "directLongitude");
    const ele = getVal(arr, "directElevation");
    const hr = getVal(arr, "directHeartRate");
    const spd = getVal(arr, "directSpeed");
    const gap = getVal(arr, "directGradeAdjustedSpeed");
    const pwr = getVal(arr, "directPower");
    const accPwr = getVal(arr, "sumAccumulatedPower");
    const dblCad = getVal(arr, "directDoubleCadence");
    const fracCad = getVal(arr, "directFractionalCadence") || 0.0;
    const runCad = getVal(arr, "directRunCadence");
    const cad =
      dblCad !== null
        ? optFloat(dblCad + fracCad * 2.0, 1)
        : runCad !== null
        ? optFloat(runCad * 2.0, 1)
        : null;
    const gct = getVal(arr, "directGroundContactTime");
    const vo = getVal(arr, "directVerticalOscillation");
    const vr = getVal(arr, "directVerticalRatio");
    const stride = getVal(arr, "directStrideLength");
    const pc = getVal(arr, "directPerformanceCondition");
    const bb = getVal(arr, "directBodyBattery");
    const tmp = getVal(arr, "directAirTemperature");

    channels.elapsed_s.push(elapsed !== null ? optFloat(elapsed, 1) : null);
    channels.distance_m.push(dist !== null ? optFloat(dist, 1) : null);
    channels.lat.push(lat !== null ? optFloat(lat, 6) : null);
    channels.lon.push(lon !== null ? optFloat(lon, 6) : null);
    channels.elevation_m.push(ele !== null ? optFloat(ele, 1) : null);
    channels.hr_bpm.push(hr !== null ? optInt(hr) : null);
    channels.speed_mps.push(spd !== null ? optFloat(spd, 3) : null);
    channels.gap_speed_mps.push(gap !== null ? optFloat(gap, 3) : null);
    channels.power_w.push(pwr !== null ? optInt(pwr) : null);
    channels.work_kj.push(accPwr !== null ? optFloat(accPwr / 1000.0, 2) : null);
    channels.cadence_spm.push(cad);
    channels.gct_ms.push(gct !== null ? optFloat(gct, 1) : null);
    channels.vert_osc_cm.push(vo !== null ? optFloat(vo, 2) : null);
    channels.vert_ratio_pct.push(vr !== null ? optFloat(vr, 2) : null);
    channels.stride_cm.push(stride !== null ? optFloat(stride, 1) : null);
    channels.perf_cond.push(pc !== null ? optInt(pc) : null);
    channels.body_battery.push(bb !== null ? optInt(bb) : null);
    channels.temp_c.push(tmp !== null ? optFloat(tmp, 1) : null);
  }

  return {
    activity_id: String(activityId),
    sample_count: channels.elapsed_s.length,
    channels
  };
}

/**
 * Synthesizes 1 km splits and HR/Power zone distributions from the 1 Hz stream
 * when the Personal API does not expose /splits or /hrTimeInZones directly.
 */
export function synthesizeSplitsAndZonesFromStream(streamDoc, hrZonesCfg = {}, rftpW = 350, isSwim = false) {
  if (!streamDoc?.channels) {
    return { splits: [], hrZones: [], powerZones: [] };
  }

  const ch = streamDoc.channels;
  const n = streamDoc.sample_count || ch.elapsed_s?.length || 0;
  if (n < 5) return { splits: [], hrZones: [], powerZones: [] };

  const zFloors = [
    hrZonesCfg.z1_floor || 117,
    hrZonesCfg.z2_floor || 145,
    hrZonesCfg.z3_floor || 161,
    hrZonesCfg.z4_floor || 169,
    hrZonesCfg.z5_floor || 181
  ];
  const hrZoneSecs = [0, 0, 0, 0, 0];

  const pFloors = [
    Math.round(rftpW * 0.55),
    Math.round(rftpW * 0.75),
    Math.round(rftpW * 0.90),
    Math.round(rftpW * 1.05),
    Math.round(rftpW * 1.20)
  ];
  const pwrZoneSecs = [0, 0, 0, 0, 0];

  const splits = [];
  const splitStepM = isSwim ? 100.0 : 1000.0;
  let splitIdx = 1;
  let bucketStartDist = ch.distance_m[0] || 0;
  let bucketStartTime = ch.elapsed_s[0] || 0;
  let hrs = [];
  let pwrs = [];
  let cads = [];
  let gcts = [];
  let strides = [];
  let vos = [];
  let gaps = [];
  let elevGain = 0;
  let elevLoss = 0;
  let prevEle = ch.elevation_m[0];

  const flushSplit = (endDist, endTime) => {
    const distM = optFloat(endDist - bucketStartDist, 2);
    const durS = optFloat(endTime - bucketStartTime, 2);
    if (!distM || distM < 25 || !durS || durS <= 0) return;

    const avg = (arr, d = 1) => (arr.length ? optFloat(arr.reduce((a, b) => a + b, 0) / arr.length, d) : null);
    const spd = optFloat(distM / durS, 4);
    const gapSpd = avg(gaps, 4) || spd;

    splits.push({
      split_index: splitIdx++,
      distance_meters: distM,
      duration_seconds: durS,
      avg_heart_rate: avg(hrs, 1),
      max_heart_rate: hrs.length ? Math.max(...hrs) : null,
      avg_speed_mps: spd,
      avg_gap_speed_mps: gapSpd,
      pace_min_km: !isSwim ? formatPace(distM, durS) : null,
      gap_pace_min_km: !isSwim && gapSpd ? formatSpeedPace(gapSpd) : null,
      elevation_gain_meters: optFloat(elevGain, 1) || 0.0,
      elevation_loss_meters: optFloat(elevLoss, 1) || 0.0,
      avg_power: avg(pwrs, 1),
      normalised_power: avg(pwrs, 1),
      avg_cadence_spm: avg(cads, 1),
      avg_gct_ms: avg(gcts, 1),
      avg_stride_cm: avg(strides, 1),
      avg_vert_osc_cm: avg(vos, 2),
      stroke_count: null,
      swolf: null,
      dps_m: null,
      stroke_type: null
    });

    bucketStartDist = endDist;
    bucketStartTime = endTime;
    hrs = [];
    pwrs = [];
    cads = [];
    gcts = [];
    strides = [];
    vos = [];
    gaps = [];
    elevGain = 0;
    elevLoss = 0;
  };

  for (let i = 0; i < n; i++) {
    const t = ch.elapsed_s[i];
    const prevT = i > 0 ? ch.elapsed_s[i - 1] : t;
    const dt = t !== null && prevT !== null && t >= prevT ? Math.min(10, t - prevT) : 1.0;

    const hr = ch.hr_bpm[i];
    if (hr !== null && hr > 40) {
      hrs.push(hr);
      if (hr >= zFloors[4]) hrZoneSecs[4] += dt;
      else if (hr >= zFloors[3]) hrZoneSecs[3] += dt;
      else if (hr >= zFloors[2]) hrZoneSecs[2] += dt;
      else if (hr >= zFloors[1]) hrZoneSecs[1] += dt;
      else hrZoneSecs[0] += dt;
    }

    const pwr = ch.power_w[i];
    if (pwr !== null && pwr > 0) {
      pwrs.push(pwr);
      if (pwr >= pFloors[3]) pwrZoneSecs[4] += dt;
      else if (pwr >= pFloors[2]) pwrZoneSecs[3] += dt;
      else if (pwr >= pFloors[1]) pwrZoneSecs[2] += dt;
      else if (pwr >= pFloors[0]) pwrZoneSecs[1] += dt;
      else pwrZoneSecs[0] += dt;
    }

    if (ch.cadence_spm[i] !== null) cads.push(ch.cadence_spm[i]);
    if (ch.gct_ms[i] !== null) gcts.push(ch.gct_ms[i]);
    if (ch.stride_cm[i] !== null) strides.push(ch.stride_cm[i]);
    if (ch.vert_osc_cm[i] !== null) vos.push(ch.vert_osc_cm[i]);
    if (ch.gap_speed_mps[i] !== null) gaps.push(ch.gap_speed_mps[i]);

    const ele = ch.elevation_m[i];
    if (ele !== null && prevEle !== null) {
      const diff = ele - prevEle;
      if (diff > 0.15) elevGain += diff;
      else if (diff < -0.15) elevLoss += Math.abs(diff);
    }
    if (ele !== null) prevEle = ele;

    const d = ch.distance_m[i];
    if (d !== null && t !== null && d - bucketStartDist >= splitStepM) {
      flushSplit(d, t);
    }
  }

  const lastD = ch.distance_m[n - 1];
  const lastT = ch.elapsed_s[n - 1];
  if (lastD !== null && lastT !== null && lastD - bucketStartDist >= 50) {
    flushSplit(lastD, lastT);
  }

  const hrZones = hrZoneSecs.some((s) => s > 0)
    ? hrZoneSecs.map((secs, idx) => ({
        zone_number: idx + 1,
        zone_name: ZONE_NAMES[idx + 1],
        seconds_in_zone: optFloat(secs, 1),
        zone_low_boundary: zFloors[idx]
      }))
    : [];

  const powerZones = pwrZoneSecs.some((s) => s > 0)
    ? pwrZoneSecs.map((secs, idx) => ({
        zone_number: idx + 1,
        zone_name: POWER_ZONE_NAMES[idx + 1],
        seconds_in_zone: optFloat(secs, 1),
        zone_low_boundary: pFloors[idx]
      }))
    : [];

  return { splits, hrZones, powerZones };
}

function evaluateTrafficLight({ readinessScore, hrvStatus, consecutiveUnbalanced, sleepHours, sleepScore, morningBb, rhrDelta }) {
  if (
    (readinessScore !== null && readinessScore < 50) ||
    hrvStatus === "LOW" ||
    consecutiveUnbalanced >= 3 ||
    (sleepHours !== null && sleepHours < 6.0) ||
    (sleepScore !== null && sleepScore < 60) ||
    (morningBb !== null && morningBb < 50) ||
    (rhrDelta !== null && rhrDelta >= 4.0)
  ) {
    return {
      traffic_light: "ROJO",
      headline: "Descanso obligatorio: fatiga autonómica o recuperación insuficiente",
      target_intensity: "Descanso / Recuperación Pasiva (No correr)"
    };
  }
  if (
    (readinessScore !== null && readinessScore < 75) ||
    hrvStatus === "UNBALANCED" ||
    (sleepHours !== null && sleepHours < 7.0) ||
    (sleepScore !== null && sleepScore < 75) ||
    (morningBb !== null && morningBb < 80) ||
    (rhrDelta !== null && rhrDelta > 2.0)
  ) {
    return {
      traffic_light: "AMARILLO",
      headline: "Precaución fisiológica: priorizar rodaje aeróbico suave",
      target_intensity: "Baja a Moderada (Zona 2 - Base Aeróbica)"
    };
  }
  return {
    traffic_light: "VERDE",
    headline: "Recuperación óptima: luz verde para sesión de calidad o volumen",
    target_intensity: "Moderada a Alta (Zona 3-5 / Calidad o Tirada Larga)"
  };
}

/**
 * Executes a complete incremental synchronization using Garmin's official Personal API.
 */
export async function syncViaPersonalApi({
  apiKey = null,
  baseDir = rootDir,
  limit = 40,
  enrichActivities = 25,
  streamLimit = 25,
  enrichDays = 14,
  force = false,
  onProgress = null
} = {}) {
  const resolvedKey = apiKey || resolvePersonalApiKey({ baseDir });
  if (!resolvedKey) {
    throw new Error("No hay ninguna clave de Garmin Connect Personal API configurada.");
  }

  const emit = (step, message, pct) => {
    if (onProgress) onProgress({ step, message, pct, ts: new Date().toISOString() });
  };

  const client = new GarminPersonalClient({
    apiKey: resolvedKey,
    tokenCacheDir: path.join(baseDir, ".garmin_tokens")
  });

  const dataDir = path.join(baseDir, "data");
  const activitiesDir = path.join(dataDir, "activities");
  const streamsDir = path.join(dataDir, "streams");
  const dailyDir = path.join(dataDir, "daily");
  const athleteDir = path.join(dataDir, "athlete");

  for (const d of [activitiesDir, streamsDir, dailyDir, athleteDir]) {
    fs.mkdirSync(d, { recursive: true });
  }

  emit("init", "Validando clave Personal API con Garmin Connect...", 5);
  await client.getBearerToken();

  // 1. Athlete Profile & Heart Rate Zones
  emit("athlete", "Sincronizando perfil fisiológico y zonas de frecuencia cardíaca...", 10);
  const profilePath = path.join(athleteDir, "profile.json");
  let existingProfile = {};
  if (fs.existsSync(profilePath)) {
    try {
      existingProfile = JSON.parse(fs.readFileSync(profilePath, "utf-8"));
    } catch {}
  }

  let userSettings = {};
  try {
    userSettings = (await client.getUserProfileSettings()) || {};
  } catch {}

  let hrZonesRaw = [];
  try {
    hrZonesRaw = (await client.getHeartRateZones()) || [];
  } catch {}

  let runHrCfg = null;
  if (Array.isArray(hrZonesRaw)) {
    runHrCfg = hrZonesRaw.find((z) => z && z.sport === "RUNNING") || hrZonesRaw[0] || null;
  }

  const lthrBpm =
    optInt(runHrCfg?.lactateThresholdHeartRateUsed) ||
    existingProfile?.thresholds?.lthr_bpm ||
    178;
  const maxHr = optInt(runHrCfg?.maxHeartRateUsed) || existingProfile?.thresholds?.max_hr_bpm || 195;
  const restHr = optInt(runHrCfg?.restingHeartRateUsed) || existingProfile?.thresholds?.resting_hr_bpm || 48;
  const heightCm = existingProfile?.height_cm || 172.0;
  const weightKg = existingProfile?.weight_kg || 70.0;
  const rftpW = existingProfile?.thresholds?.rftp_watts || 340;
  const ltpMps = existingProfile?.thresholds?.ltp_speed_mps || 3.58;

  const profileDoc = {
    ...existingProfile,
    updated_at: new Date().toISOString(),
    user_id: existingProfile.user_id || userSettings.displayName || null,
    height_cm: heightCm,
    leg_length_m: Number((0.53 * (heightCm / 100.0)).toFixed(4)),
    weight_kg: weightKg,
    thresholds: {
      ...(existingProfile.thresholds || {}),
      lthr_bpm: lthrBpm,
      ltp_speed_mps: ltpMps,
      ltp_pace_min_km: formatSpeedPace(ltpMps),
      rftp_watts: rftpW,
      rftp_w_per_kg: weightKg ? Number((rftpW / weightKg).toFixed(2)) : null,
      max_hr_bpm: maxHr,
      resting_hr_bpm: restHr
    },
    hr_zones_config: {
      method: runHrCfg?.trainingMethod || "LACTATE_THRESHOLD",
      z1_floor: runHrCfg?.zone1Floor || 117,
      z2_floor: runHrCfg?.zone2Floor || 145,
      z3_floor: runHrCfg?.zone3Floor || 161,
      z4_floor: runHrCfg?.zone4Floor || 169,
      z5_floor: runHrCfg?.zone5Floor || 181,
      max_hr: maxHr
    },
    primary_device: existingProfile.primary_device || {
      device_id: null,
      name: "Garmin Watch (Personal API)",
      image_url: null
    }
  };
  fs.writeFileSync(profilePath, JSON.stringify(profileDoc, null, 2), "utf-8");

  // 2. Sync Activities + 1Hz Streams
  emit("activities_list", "Descargando catálogo de actividades de Garmin Connect...", 18);
  const indexPath = path.join(activitiesDir, "_index.json");
  let existingIndex = [];
  if (fs.existsSync(indexPath)) {
    try {
      existingIndex = JSON.parse(fs.readFileSync(indexPath, "utf-8")).filter((x) => !isMyFitnessPalActivity(x));
    } catch {}
  }
  const existingIdSet = new Set(existingIndex.map((x) => String(x.activity_id)));

  const rawList = [];
  const batchSize = 50;
  let startIdx = 0;
  const maxToFetch = Math.max(limit, 25);

  while (startIdx < maxToFetch) {
    const curBatch = Math.min(batchSize, maxToFetch - startIdx);
    const batch = (await client.getActivities({ start: startIdx, limit: curBatch })) || [];
    if (!Array.isArray(batch) || !batch.length) break;
    for (const item of batch) {
      if (item && typeof item === "object" && !isMyFitnessPalActivity(item)) {
        rawList.push(item);
      }
    }
    startIdx += batch.length;
    const foundExisting = batch.some((item) => existingIdSet.has(String(item?.activityId)));
    if (foundExisting && limit <= 100 && startIdx >= limit) break;
    if (batch.length < curBatch) break;
  }

  const orderedIds = [];
  const seenIds = new Set();
  for (const item of rawList) {
    const aid = String(item.activityId);
    if (aid && !seenIds.has(aid)) {
      seenIds.add(aid);
      orderedIds.push(aid);
    }
  }
  for (const item of existingIndex) {
    const aid = String(item.activity_id);
    if (aid && !seenIds.has(aid)) {
      seenIds.add(aid);
      orderedIds.push(aid);
    }
  }

  let updatedCount = 0;
  let streamedCount = 0;

  for (let rank = 0; rank < orderedIds.length; rank++) {
    const aid = orderedIds[rank];
    const actPath = path.join(activitiesDir, `${aid}.json`);
    const streamPath = path.join(streamsDir, `${aid}.json`);

    let existingDoc = {};
    if (fs.existsSync(actPath)) {
      try {
        existingDoc = JSON.parse(fs.readFileSync(actPath, "utf-8"));
      } catch {}
    }

    const isNew = !existingIdSet.has(aid);
    const wantEnrich = isNew || rank < enrichActivities;
    const wantStream = isNew || rank < streamLimit;

    const needActFetch = force || !fs.existsSync(actPath) || (wantEnrich && existingDoc.schema_version !== 2);
    const needStreamFetch = wantStream && (force || !fs.existsSync(streamPath));

    if (!needActFetch && !needStreamFetch) continue;

    const pct = Math.min(68, 22 + Math.round((rank / Math.max(1, orderedIds.length)) * 46));
    emit("activity_detail", `Sincronizando actividad ${aid} (${rank + 1}/${orderedIds.length})...`, pct);

    let streamDoc = null;
    if (needStreamFetch || (needActFetch && (!existingDoc.splits || !existingDoc.splits.length))) {
      try {
        const detailsRaw = await client.getActivityDetails(aid, { maxChartSize: 1800, maxPolylineSize: 1800 });
        streamDoc = extract1HzStreamFromDetails(detailsRaw, aid);
        if (streamDoc && streamDoc.sample_count > 5) {
          fs.writeFileSync(streamPath, JSON.stringify(streamDoc), "utf-8");
          streamedCount++;
        }
      } catch {}
    } else if (fs.existsSync(streamPath)) {
      try {
        streamDoc = JSON.parse(fs.readFileSync(streamPath, "utf-8"));
      } catch {}
    }

    if (needActFetch) {
      try {
        const actFull = await client.getActivity(aid);
        if (actFull && typeof actFull === "object") {
          const summary = actFull.summaryDTO || {};
          const actTypeDto = actFull.activityTypeDTO || {};
          const actType = actTypeDto.typeKey || existingDoc.activity_type || "running";
          const actTypeLower = String(actType).toLowerCase();
          const isSwim = actTypeLower.includes("swim");
          const isCycling = actTypeLower.includes("cycl") || actTypeLower.includes("bik");

          const distMeters = optFloat(summary.distance, 2) ?? existingDoc.distance_meters ?? 0;
          const durSeconds = optFloat(summary.duration, 3) ?? existingDoc.duration_seconds ?? 0;
          const gapMps = optFloat(summary.avgGradeAdjustedSpeed, 4);
          const avgPwr = optFloat(summary.averagePower, 1);
          const totalWorkKcal = optFloat(summary.totalWork, 2);
          const workKj =
            avgPwr && durSeconds
              ? optFloat((avgPwr * durSeconds) / 1000.0, 1)
              : totalWorkKcal
              ? optFloat(totalWorkKcal * 4.184, 1)
              : null;

          const synth = synthesizeSplitsAndZonesFromStream(
            streamDoc,
            profileDoc.hr_zones_config,
            profileDoc.thresholds?.rftp_watts || 340,
            isSwim
          );

          const parsedSplits = existingDoc.splits?.length ? existingDoc.splits : synth.splits;
          const parsedHrZones = existingDoc.hr_zones?.length ? existingDoc.hr_zones : synth.hrZones;
          const parsedPowerZones = existingDoc.power_zones?.length ? existingDoc.power_zones : synth.powerZones;

          const bikeCad = optFloat(summary.averageBikingCadenceInRPM) || optFloat(summary.averageCadence);
          const npPwr = optFloat(summary.normalizedPower);
          const spdMps = optFloat(summary.averageSpeed, 4);

          const cyclingDoc =
            isCycling || bikeCad !== null
              ? {
                  avg_cadence_rpm: bikeCad,
                  max_cadence_rpm: optFloat(summary.maxBikingCadenceInRPM) || optFloat(summary.maxCadence),
                  avg_power_w: avgPwr,
                  max_power_w: optFloat(summary.maxPower, 1),
                  normalized_power_w: npPwr,
                  functional_threshold_power: optInt(summary.functionalThresholdPower),
                  training_stress_score: optFloat(summary.trainingStressScore, 1),
                  intensity_factor: optFloat(summary.intensityFactor, 3),
                  variability_index: npPwr && avgPwr ? optFloat(npPwr / avgPwr, 2) : null,
                  total_work_kj: workKj,
                  left_right_balance: summary.leftRightBalance || null,
                  speed_kmh: spdMps ? optFloat(spdMps * 3.6, 2) : null
                }
              : existingDoc.cycling_metrics || null;

          let swimmingDoc = existingDoc.swimming_metrics || null;
          if (isSwim || summary.averageSWOLF !== undefined || summary.poolLength !== undefined) {
            const poolLenM = optFloat(summary.poolLength, 1);
            const totStrokes = optInt(summary.totalNumberOfStrokes ?? summary.totalStrokes);
            const rawDps = optFloat(summary.averageStrokeDistance, 2);
            const dpsM =
              rawDps && rawDps > 0
                ? rawDps
                : distMeters && totStrokes && totStrokes > 0
                ? optFloat(distMeters / totStrokes, 2)
                : null;
            const movDur = optFloat(summary.movingDuration, 3) || durSeconds;
            swimmingDoc = {
              pool_length_meters: poolLenM,
              total_lengths: optInt(summary.totalLengths ?? summary.numberOfActiveLengths),
              active_lengths: optInt(summary.numberOfActiveLengths ?? summary.activeLengths),
              average_swolf: optInt(summary.averageSWOLF),
              best_swolf: optInt(summary.bestSWOLF),
              total_strokes: totStrokes,
              average_strokes_per_length: optFloat(summary.averageStrokes, 1),
              average_stroke_distance_m: dpsM,
              distance_per_stroke_m: dpsM,
              average_swim_cadence_spm: optFloat(summary.averageSwimCadence ?? summary.averageSwimCadenceInStrokesPerMinute, 1),
              max_swim_cadence_spm: optFloat(summary.maxSwimCadence, 1),
              avg_pace_100m: formatSwimPace(distMeters, movDur),
              stroke_type: summary.strokeType || "FREESTYLE",
              length_splits: existingDoc.swimming_metrics?.length_splits || null
            };
          }

          const enrichedDoc = {
            schema_version: 2,
            activity_id: aid,
            name: actFull.activityName || existingDoc.name || "Actividad",
            location_name: actFull.locationName || null,
            activity_type: actType,
            start_time: summary.startTimeLocal || existingDoc.start_time,
            start_lat: optFloat(summary.startLatitude, 6),
            start_lon: optFloat(summary.startLongitude, 6),
            end_lat: optFloat(summary.endLatitude, 6),
            end_lon: optFloat(summary.endLongitude, 6),
            duration_seconds: durSeconds,
            moving_duration_seconds: optFloat(summary.movingDuration, 3),
            distance_meters: distMeters,
            avg_heart_rate: optFloat(summary.averageHR, 1) ?? existingDoc.avg_heart_rate,
            max_heart_rate: optFloat(summary.maxHR, 1) ?? existingDoc.max_heart_rate,
            min_heart_rate: optFloat(summary.minHR, 1),
            avg_power: avgPwr,
            max_power: optFloat(summary.maxPower, 1),
            normalised_power: npPwr,
            calories: optFloat(summary.calories, 1),
            bmr_calories: optFloat(summary.bmrCalories, 1),
            elevation_gain_meters: optFloat(summary.elevationGain, 1) || 0.0,
            elevation_loss_meters: optFloat(summary.elevationLoss, 1) || 0.0,
            min_elevation_meters: optFloat(summary.minElevation, 1),
            max_elevation_meters: optFloat(summary.maxElevation, 1),
            avg_speed_mps: spdMps,
            max_speed_mps: optFloat(summary.maxSpeed, 4),
            avg_gap_speed_mps: gapMps,
            avg_pace_min_km: !isSwim ? formatPace(distMeters, durSeconds) : null,
            avg_gap_pace_min_km: !isSwim && gapMps ? formatSpeedPace(gapMps) : null,
            training_effect_aerobic: optFloat(summary.trainingEffect, 2),
            training_effect_anaerobic: optFloat(summary.anaerobicTrainingEffect, 2) || 0.0,
            running_dynamics: {
              avg_cadence_spm: optFloat(summary.averageRunCadence, 1),
              max_cadence_spm: optFloat(summary.maxRunCadence, 1),
              avg_ground_contact_time_ms: optFloat(summary.groundContactTime, 1),
              avg_stride_length_cm: optFloat(summary.strideLength, 1),
              avg_vertical_oscillation_cm: optFloat(summary.verticalOscillation, 2),
              avg_vertical_ratio_pct: optFloat(summary.verticalRatio, 2),
              steps: optInt(summary.steps)
            },
            physiological_impact: {
              garmin_training_load: optFloat(summary.activityTrainingLoad, 2),
              training_effect_label: summary.trainingEffectLabel || null,
              aerobic_te_message: summary.aerobicTrainingEffectMessage || null,
              anaerobic_te_message: summary.anaerobicTrainingEffectMessage || null,
              total_work_kj: workKj,
              recovery_hr_2min_bpm: optInt(summary.recoveryHeartRate),
              water_estimated_ml: optInt(summary.waterEstimated),
              body_battery_delta: optInt(summary.differenceBodyBattery),
              workout_rpe: summary.directWorkoutRpe ? optFloat(summary.directWorkoutRpe / 10, 1) : null,
              workout_feel: optInt(summary.directWorkoutFeel),
              moderate_intensity_min: optInt(summary.moderateIntensityMinutes),
              vigorous_intensity_min: optInt(summary.vigorousIntensityMinutes)
            },
            weather: existingDoc.weather || null,
            cycling_metrics: cyclingDoc,
            swimming_metrics: swimmingDoc,
            splits: parsedSplits,
            typed_splits: existingDoc.typed_splits || [],
            hr_zones: parsedHrZones,
            power_zones: parsedPowerZones,
            strength_sets: existingDoc.strength_sets || null,
            has_stream: fs.existsSync(streamPath)
          };

          fs.writeFileSync(actPath, JSON.stringify(enrichedDoc, null, 2), "utf-8");
          updatedCount++;
        }
      } catch {}
    }
  }

  // Rebuild _index.json
  const newIndex = [];
  for (const fname of fs.readdirSync(activitiesDir)) {
    if (!fname.endsWith(".json") || fname === "_index.json") continue;
    const fpath = path.join(activitiesDir, fname);
    try {
      const doc = JSON.parse(fs.readFileSync(fpath, "utf-8"));
      if (isMyFitnessPalActivity(doc)) continue;
      const aid = String(doc.activity_id || path.basename(fname, ".json"));
      const distM = optFloat(doc.distance_meters);
      const durS = optFloat(doc.duration_seconds);
      const stRaw = String(doc.start_time || "").replace("T", " ").slice(0, 19);
      const rd = doc.running_dynamics || {};
      const pi = doc.physiological_impact || {};
      const wdoc = doc.weather || {};

      newIndex.push({
        activity_id: aid,
        name: doc.name || "Actividad",
        location_name: doc.location_name || null,
        activity_type: doc.activity_type || "running",
        start_time: stRaw,
        distance_km: distM ? optFloat(distM / 1000.0, 2) : 0.0,
        duration_min: durS ? optFloat(durS / 60.0, 1) : 0.0,
        duration_seconds: durS,
        avg_pace: doc.avg_pace_min_km,
        avg_pace_min_km: doc.avg_pace_min_km,
        avg_gap_pace_min_km: doc.avg_gap_pace_min_km,
        avg_speed_mps: doc.avg_speed_mps,
        avg_gap_speed_mps: doc.avg_gap_speed_mps,
        avg_heart_rate: optInt(doc.avg_heart_rate),
        max_heart_rate: optInt(doc.max_heart_rate),
        avg_power: optInt(doc.avg_power),
        normalised_power: optInt(doc.normalised_power),
        elevation_gain_meters: optFloat(doc.elevation_gain_meters, 1) || 0.0,
        calories: optInt(doc.calories),
        training_effect_aerobic: optFloat(doc.training_effect_aerobic, 1),
        training_effect_anaerobic: optFloat(doc.training_effect_anaerobic, 1),
        garmin_training_load: optFloat(pi.garmin_training_load, 1),
        training_effect_label: pi.training_effect_label || null,
        total_work_kj: optFloat(pi.total_work_kj, 1),
        recovery_hr_2min_bpm: optInt(pi.recovery_hr_2min_bpm),
        avg_cadence_spm: optFloat(rd.avg_cadence_spm, 1),
        avg_gct_ms: optFloat(rd.avg_ground_contact_time_ms, 1),
        avg_stride_cm: optFloat(rd.avg_stride_length_cm, 1),
        avg_vert_osc_cm: optFloat(rd.avg_vertical_oscillation_cm, 2),
        avg_vert_ratio_pct: optFloat(rd.avg_vertical_ratio_pct, 2),
        temp_c: optFloat(wdoc.temp_c, 1),
        humidity_pct: optFloat(wdoc.humidity_pct, 0),
        has_full_details: true,
        has_stream: fs.existsSync(path.join(streamsDir, `${aid}.json`)),
        schema_version: doc.schema_version || 2,
        file_path: `data/activities/${aid}.json`
      });
    } catch {}
  }

  newIndex.sort((a, b) => String(b.start_time || "").localeCompare(String(a.start_time || "")));
  fs.writeFileSync(indexPath, JSON.stringify(newIndex, null, 2), "utf-8");

  // 3. Sync Daily Health (Sleep, 5-min HRV, Body Battery, RHR, Stress, Steps)
  const todayStr = new Date().toISOString().slice(0, 10);
  const daysToSync = Math.max(3, Math.min(45, enrichDays || 14));
  const targetDates = [];
  for (let i = daysToSync - 1; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    targetDates.push(d.toISOString().slice(0, 10));
  }

  emit("health_range", `Sincronizando salud diaria y curva VFC para ${targetDates.length} días...`, 74);

  let hrvByDate = {};
  try {
    const hrvRange = await client.getDailyHrvRange(targetDates[0], todayStr);
    for (const s of hrvRange?.hrvSummaries || []) {
      if (s?.calendarDate) hrvByDate[s.calendarDate] = s;
    }
  } catch {}

  let consecutiveUnbalanced = 0;
  for (let idx = 0; idx < targetDates.length; idx++) {
    const dStr = targetDates[idx];
    const fpath = path.join(dailyDir, `${dStr}.json`);
    let existing = {};
    if (fs.existsSync(fpath)) {
      try {
        existing = JSON.parse(fs.readFileSync(fpath, "utf-8"));
      } catch {}
    }

    const pct = Math.min(96, 75 + Math.round(((idx + 1) / targetDates.length) * 20));
    emit("health_day", `Sincronizando biometría ${dStr} (${idx + 1}/${targetDates.length})...`, pct);

    let sleepDto = {};
    try {
      const sRaw = await client.getDailySleep(dStr);
      sleepDto = sRaw?.dailySleepDTO || sRaw || {};
    } catch {}

    let hrvDetail = {};
    try {
      hrvDetail = (await client.getHrv(dStr)) || {};
    } catch {}

    let userSum = {};
    try {
      userSum = (await client.getUserSummary(dStr)) || {};
    } catch {}

    let bbEntry = {};
    try {
      const bbRaw = await client.getBodyBattery(dStr, dStr);
      bbEntry = Array.isArray(bbRaw) && bbRaw[0] ? bbRaw[0] : bbRaw || {};
    } catch {}

    // 5-min HRV curve from hrvDetail.hrvReadings
    const hrvReadings = hrvDetail.hrvReadings || [];
    const hrvTimeline = [];
    if (Array.isArray(hrvReadings) && hrvReadings.length > 0) {
      const t0 = Date.parse(hrvReadings[0].readingTimeGMT || "") || 0;
      for (const pt of hrvReadings) {
        if (!pt || pt.hrvValue === null || pt.hrvValue === undefined) continue;
        const tg = Date.parse(pt.readingTimeGMT || "") || t0;
        const offsetMin = t0 ? optFloat((tg - t0) / 60000.0, 1) : 0.0;
        hrvTimeline.push({ offset_min: offsetMin, hrv_ms: optFloat(pt.hrvValue, 1) });
      }
    }

    const sleepScores = sleepDto.sleepScores || {};
    const overallSleepScore =
      optInt(sleepScores.overall?.value) ?? optInt(existing.sleep?.score);
    const sleepQuality =
      sleepScores.overall?.qualifierKey || existing.sleep?.quality || null;
    const sleepSec = optInt(sleepDto.sleepTimeSeconds);
    const durHours = sleepSec !== null ? optFloat(sleepSec / 3600.0, 2) : existing.sleep?.duration_hours ?? null;

    const hrvSum = hrvDetail.hrvSummary || hrvByDate[dStr] || {};
    const baselineObj = hrvSum.baseline || {};
    const hrvAvgMs = optFloat(hrvSum.lastNightAvg, 1) ?? existing.hrv?.last_night_avg_ms ?? null;
    const hrv5mHigh = optFloat(hrvSum.lastNight5MinHigh, 1) ?? existing.hrv?.last_night_5min_high_ms ?? null;
    const hrvStatus = hrvSum.status || existing.hrv?.status || "BALANCED";

    if (hrvStatus === "UNBALANCED" || hrvStatus === "LOW") consecutiveUnbalanced++;
    else consecutiveUnbalanced = 0;

    const bbCharged = optInt(bbEntry.charged) ?? optInt(userSum.bodyBatteryChargedValue) ?? existing.body_battery?.overnight_recharge ?? null;
    const bbDrained = optInt(bbEntry.drained) ?? optInt(userSum.bodyBatteryDrainedValue) ?? null;
    const bbHigh = optInt(userSum.bodyBatteryHighestValue) ?? existing.body_battery?.morning_level ?? null;
    const bbLow = optInt(userSum.bodyBatteryLowestValue) ?? null;

    const rhrVal = optInt(userSum.restingHeartRate) ?? existing.rhr?.resting_hr_bpm ?? null;
    const rhrDelta = rhrVal !== null ? optFloat(rhrVal - (profileDoc.thresholds?.resting_hr_bpm || 45), 1) : null;

    const readinessScore =
      existing.readiness?.score ??
      (overallSleepScore && bbHigh ? Math.round(overallSleepScore * 0.55 + bbHigh * 0.45) : overallSleepScore || bbHigh || null);

    const decision = evaluateTrafficLight({
      readinessScore,
      hrvStatus,
      consecutiveUnbalanced,
      sleepHours: durHours,
      sleepScore: overallSleepScore,
      morningBb: bbHigh,
      rhrDelta
    });

    const record = {
      $schema: "http://json-schema.org/draft-07/schema#",
      schema_version: 2,
      date: dStr,
      timestamp: dStr === todayStr ? new Date().toISOString() : `${dStr}T23:59:00+01:00`,
      readiness: {
        score: readinessScore,
        level: readinessScore >= 75 ? "HIGH" : readinessScore >= 50 ? "MODERATE" : "LOW",
        recovery_time_hours: existing.readiness?.recovery_time_hours || 0,
        feedback_short: existing.readiness?.feedback_short || null
      },
      hrv: {
        last_night_avg_ms: hrvAvgMs,
        last_night_5min_high_ms: hrv5mHigh,
        status: hrvStatus,
        baseline_low: optFloat(baselineObj.balancedLow, 1) || existing.hrv?.baseline_low || 75.0,
        baseline_high: optFloat(baselineObj.balancedUpper, 1) || existing.hrv?.baseline_high || 105.0,
        seven_day_avg_ms: optFloat(hrvSum.weeklyAvg, 1) || existing.hrv?.seven_day_avg_ms || hrvAvgMs
      },
      sleep: {
        score: overallSleepScore,
        quality: sleepQuality,
        duration_hours: durHours,
        deep_minutes: sleepDto.deepSleepSeconds !== undefined ? Math.round(sleepDto.deepSleepSeconds / 60) : existing.sleep?.deep_minutes ?? null,
        rem_minutes: sleepDto.remSleepSeconds !== undefined ? Math.round(sleepDto.remSleepSeconds / 60) : existing.sleep?.rem_minutes ?? null,
        light_minutes: sleepDto.lightSleepSeconds !== undefined ? Math.round(sleepDto.lightSleepSeconds / 60) : existing.sleep?.light_minutes ?? null,
        awake_minutes: sleepDto.awakeSleepSeconds !== undefined ? Math.round(sleepDto.awakeSleepSeconds / 60) : existing.sleep?.awake_minutes ?? 0,
        nap_minutes: Math.round((optInt(sleepDto.napTimeSeconds) || 0) / 60),
        sleep_need_minutes: optInt(sleepDto.sleepNeed?.actual) ?? null,
        restless_moments: existing.sleep?.restless_moments ?? null,
        avg_sleep_stress: optFloat(sleepDto.avgSleepStress, 1),
        avg_respiration: optFloat(sleepDto.averageRespirationValue, 1),
        avg_spo2: optFloat(sleepDto.averageSpO2Value, 1),
        lowest_spo2: optInt(sleepDto.lowestSpO2Value),
        bedtime_timestamp_local: optInt(sleepDto.sleepStartTimestampLocal),
        waketime_timestamp_local: optInt(sleepDto.sleepEndTimestampLocal),
        insight: sleepDto.sleepScoreFeedback || null
      },
      sleep_kinetics: {
        hrv_5min_curve: hrvTimeline.length ? hrvTimeline : existing.sleep_kinetics?.hrv_5min_curve || [],
        hypnogram: existing.sleep_kinetics?.hypnogram || []
      },
      body_battery: {
        morning_level: bbHigh,
        lowest_level: bbLow,
        overnight_recharge: bbCharged,
        daily_drain: bbDrained
      },
      rhr: {
        resting_hr_bpm: rhrVal,
        rhr_vs_baseline_bpm: rhrDelta,
        max_hr_day_bpm: optInt(userSum.maxHeartRate),
        min_hr_day_bpm: optInt(userSum.minHeartRate)
      },
      stress: {
        avg_stress: optInt(userSum.averageStressLevel),
        max_stress: optInt(userSum.maxStressLevel),
        rest_minutes: userSum.restStressDuration ? Math.round(userSum.restStressDuration / 60) : null,
        low_minutes: userSum.lowStressDuration ? Math.round(userSum.lowStressDuration / 60) : null,
        medium_minutes: userSum.mediumStressDuration ? Math.round(userSum.mediumStressDuration / 60) : null,
        high_minutes: userSum.highStressDuration ? Math.round(userSum.highStressDuration / 60) : null
      },
      respiration: {
        avg_sleep_brpm: optFloat(sleepDto.averageRespirationValue, 1),
        avg_waking_brpm: existing.respiration?.avg_waking_brpm ?? null,
        lowest_brpm: optFloat(sleepDto.lowestRespirationValue, 1),
        highest_brpm: optFloat(sleepDto.highestRespirationValue, 1)
      },
      steps_neat: {
        total_steps: optInt(userSum.totalSteps),
        step_goal: optInt(userSum.dailyStepGoal),
        total_calories: optInt(userSum.totalKilocalories),
        active_calories: optInt(userSum.activeKilocalories),
        bmr_calories: optInt(userSum.bmrKilocalories),
        floors_climbed: optFloat(userSum.floorsAscended, 1),
        moderate_intensity_min: optInt(userSum.moderateIntensityMinutes),
        vigorous_intensity_min: optInt(userSum.vigorousIntensityMinutes)
      },
      training_load: existing.training_load || {
        acute_load: null,
        chronic_load: null,
        garmin_acwr: null,
        training_status: null
      },
      running_fitness: existing.running_fitness || {
        vo2_max: profileDoc.vo2_max_running || 50.0,
        fitness_age: 20,
        predicted_5k_seconds: null,
        predicted_10k_seconds: null,
        predicted_half_marathon_seconds: null,
        predicted_marathon_seconds: null
      },
      coaching_decision: decision
    };

    fs.writeFileSync(fpath, JSON.stringify(record, null, 2), "utf-8");
  }

  // Update sync_state.json and history.csv
  const allDailyFiles = fs
    .readdirSync(dailyDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .map((f) => f.slice(0, 10))
    .sort();
  const streamCount = fs.readdirSync(streamsDir).filter((f) => f.endsWith(".json")).length;
  const latestAct = newIndex[0] || {};

  const syncState = {
    schema_version: 2,
    last_synced_at: new Date().toISOString(),
    sync_source: "garmin_personal_api",
    activities: {
      last_activity_id: latestAct.activity_id || null,
      last_activity_timestamp: latestAct.start_time || null,
      total_indexed: newIndex.length,
      detailed_count: newIndex.length,
      streams_1hz_count: streamCount
    },
    daily: {
      latest_date: allDailyFiles[allDailyFiles.length - 1] || todayStr,
      total_recorded_days: allDailyFiles.length,
      recorded_range: allDailyFiles.length ? `${allDailyFiles[0]} a ${allDailyFiles[allDailyFiles.length - 1]}` : todayStr
    },
    athlete_profile_synced: true
  };
  fs.writeFileSync(path.join(dataDir, "sync_state.json"), JSON.stringify(syncState, null, 2), "utf-8");

  try {
    updateHistory();
  } catch {}

  emit("done", "Sincronización mediante Garmin Personal API completada con éxito.", 100);

  return {
    ok: true,
    source: "personal_api",
    activities: {
      updated_activities: updatedCount,
      streamed_activities: streamedCount,
      total_indexed: newIndex.length,
      latest_activity: latestAct
    },
    daily: {
      updated_days: targetDates.length,
      total_days: allDailyFiles.length,
      latest_date: allDailyFiles[allDailyFiles.length - 1] || todayStr
    }
  };
}

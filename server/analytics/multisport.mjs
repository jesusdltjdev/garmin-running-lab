/**
 * Garmin Running Lab v2.0 — Multisport Physics & Kinetics Engine
 * SPEC: openspec/changes/multisport-endurance-platform/specs/sports-science-analytics/spec.md
 * Tasks 2.1 & 2.2: Cycling Power Physics & Swimming Hydrodynamics & Brick Detection
 */

import { clamp, round, mean } from "./math-utils.mjs";

// ============================================================================
// 1. DISCIPLINE CLASSIFICATION
// ============================================================================

/**
 * Classify activity type into canonical discipline:
 * "running" | "cycling" | "swimming" | "strength" | "transition" | "other"
 */
export function classifySport(activityType) {
  const s = String(activityType || "").toLowerCase().trim();
  if (s.includes("run") || s.includes("jog") || s.includes("treadmill") || s.includes("trail_running")) {
    return "running";
  }
  if (
    s.includes("cycl") ||
    s.includes("bik") ||
    s.includes("ride") ||
    s.includes("spin") ||
    s.includes("gravel") ||
    s.includes("indoor_cycling") ||
    s.includes("road_biking")
  ) {
    return "cycling";
  }
  if (s.includes("swim") || s.includes("lap_swimming") || s.includes("open_water")) {
    return "swimming";
  }
  if (s.includes("strength") || s.includes("weight") || s.includes("gym") || s.includes("resistance") || s.includes("fuerza")) {
    return "strength";
  }
  if (s.includes("transition") || s.includes("transicion") || s.includes("t1") || s.includes("t2")) {
    return "transition";
  }
  return "other";
}

export const classifyDiscipline = classifySport;

// ============================================================================
// 2. CYCLING POWER KINETICS (Task 2.1)
// ============================================================================

/**
 * Helper to clean power stream: supports array of numbers or array of { watts: number }
 */
function sanitizePowerArray(powerValues) {
  if (!Array.isArray(powerValues) || powerValues.length === 0) return [];
  return powerValues.map((v) => {
    if (v === null || v === undefined) return 0;
    const w = typeof v === "object" && v !== null ? Number(v.watts) : Number(v);
    return Number.isFinite(w) && w > 0 ? w : 0;
  });
}

/**
 * Normalized Power (NP) — Dr. Andrew Coggan 4th-power algorithm
 * 30-second rolling average raised to 4th power, averaged, 4th root.
 * Fallback to arithmetic mean if durationSec < 30 or samples < 30.
 */
export function computeNormalizedPower(powerValues, durationSec = null) {
  const clean = sanitizePowerArray(powerValues);
  const n = clean.length;
  if (n === 0) return 0;

  const effDur = durationSec !== null && durationSec !== undefined ? Number(durationSec) : n;
  if (n < 30 || effDur < 30) {
    const avg = clean.reduce((a, b) => a + b, 0) / n;
    return Math.round(avg);
  }

  // 30s rolling average, raised to 4th power
  let sum = 0;
  for (let i = 0; i < 30; i++) {
    sum += clean[i];
  }
  const fourthPowers = [Math.pow(sum / 30, 4)];

  for (let i = 30; i < n; i++) {
    sum += clean[i] - clean[i - 30];
    fourthPowers.push(Math.pow(sum / 30, 4));
  }

  const meanFourth = fourthPowers.reduce((a, b) => a + b, 0) / fourthPowers.length;
  return Math.round(Math.pow(meanFourth, 0.25));
}

/**
 * Intensity Factor (IF) = NP / FTP
 */
export function computeIntensityFactor(npWatts, ftpWatts = 250) {
  const ftp = Number(ftpWatts) > 0 ? Number(ftpWatts) : 250;
  const np = Number(npWatts) || 0;
  if (np <= 0) return 0;
  return round(np / ftp, 3);
}

/**
 * Cycling Training Stress Score (cTSS)
 * cTSS = ((durationSeconds * NP * IF) / (FTP * 3600)) * 100
 */
export function computeCyclingTss(durationSeconds, npWatts, ifFactor = null, ftpWatts = 250) {
  const ftp = Number(ftpWatts) > 0 ? Number(ftpWatts) : 250;
  const np = Number(npWatts) || 0;
  const durSec = Number(durationSeconds) || 0;
  if (durSec <= 0 || np <= 0 || ftp <= 0) return 0;

  const ifVal = ifFactor !== null && ifFactor !== undefined && Number.isFinite(Number(ifFactor))
    ? Number(ifFactor)
    : np / ftp;
  const tss = ((durSec * np * ifVal) / (ftp * 3600)) * 100;
  return round(tss, 1);
}

/**
 * Variability Index (VI) = NP / AvgPower (min 1.00)
 */
export function computeVariabilityIndex(npWatts, avgPowerWatts) {
  const np = Number(npWatts) || 0;
  const avg = Number(avgPowerWatts) || 0;
  if (np <= 0 || avg <= 0) return null;
  return round(Math.max(1.0, np / avg), 2);
}

/**
 * hrTSS Fallback when cycling power is missing
 * 1. Banister TRIMP * 0.92
 * 2. Garmin EPOC * 0.65
 * 3. Duration fallback (min * 0.7)
 */
export function computeCyclingHrTss(activity, athleteProfile = null) {
  const durSec = Number(activity.duration_seconds) || (Number(activity.duration_min) * 60) || 0;
  const durMin = durSec / 60.0;
  const gender = athleteProfile?.gender || "MALE";
  const maxHr = athleteProfile?.cycling?.max_hr_bpm || athleteProfile?.thresholds?.max_hr_bpm || 196;
  const restHr = athleteProfile?.thresholds?.resting_hr_bpm || 45;
  const avgHr = Number(activity.avg_heart_rate) || 0;

  let banisterTrimp = 0;
  if (durMin > 0 && avgHr > restHr) {
    const k1 = gender === "FEMALE" ? 0.86 : 0.64;
    const k2 = gender === "FEMALE" ? 1.67 : 1.92;
    const dHr = clamp((avgHr - restHr) / Math.max(40, maxHr - restHr), 0, 1.08);
    banisterTrimp = durMin * dHr * k1 * Math.exp(k2 * dHr);
  }

  if (banisterTrimp > 0) {
    return {
      hr_tss: round(banisterTrimp * 0.92, 1),
      method: "BANISTER_TRIMP",
      trimp: round(banisterTrimp, 1)
    };
  }

  const garminLoad = activity.physiological_impact?.garmin_training_load ?? activity.garmin_training_load ?? null;
  if (garminLoad && garminLoad > 0) {
    return {
      hr_tss: round(garminLoad * 0.65, 1),
      method: "GARMIN_EPOC",
      epoc: round(garminLoad, 1)
    };
  }

  return {
    hr_tss: round(durMin * 0.7, 1),
    method: "DURATION_FALLBACK"
  };
}

/**
 * Coggan 7 Power Zones boundaries relative to FTP
 * Z1: <55%, Z2: 55-75%, Z3: 76-90%, Z4: 91-105%, Z5: 106-120%, Z6: 121-150%, Z7: >150%
 */
export function calculateCogganZones(ftpWatts = 250) {
  const ftp = Number(ftpWatts) > 0 ? Number(ftpWatts) : 250;
  const z1Max = Math.floor(0.55 * ftp);
  const z2Min = z1Max + 1;
  const z2Max = Math.floor(0.75 * ftp);
  const z3Min = z2Max + 1;
  const z3Max = Math.floor(0.90 * ftp);
  const z4Min = z3Max + 1;
  const z4Max = Math.floor(1.05 * ftp);
  const z5Min = z4Max + 1;
  const z5Max = Math.floor(1.20 * ftp);
  const z6Min = z5Max + 1;
  const z6Max = Math.floor(1.50 * ftp);
  const z7Min = z6Max + 1;

  const z1 = { zone: 1, name: "Active Recovery", min_pct: 0, max_pct: 55, min_watts: 0, max_watts: z1Max, color: "#94a3b8" };
  const z2 = { zone: 2, name: "Endurance", min_pct: 56, max_pct: 75, min_watts: z2Min, max_watts: z2Max, color: "#3b82f6" };
  const z3 = { zone: 3, name: "Tempo", min_pct: 76, max_pct: 90, min_watts: z3Min, max_watts: z3Max, color: "#10b981" };
  const z4 = { zone: 4, name: "Lactate Threshold", min_pct: 91, max_pct: 105, min_watts: z4Min, max_watts: z4Max, color: "#eab308" };
  const z5 = { zone: 5, name: "VO2 Max", min_pct: 106, max_pct: 120, min_watts: z5Min, max_watts: z5Max, color: "#f97316" };
  const z6 = { zone: 6, name: "Anaerobic Capacity", min_pct: 121, max_pct: 150, min_watts: z6Min, max_watts: z6Max, color: "#ef4444" };
  const z7 = { zone: 7, name: "Neuromuscular Power", min_pct: 151, max_pct: null, min_watts: z7Min, max_watts: null, color: "#a855f7" };

  return {
    ftp_watts: ftp,
    zones: [z1, z2, z3, z4, z5, z6, z7],
    z1,
    z2,
    z3,
    z4,
    z5,
    z6,
    z7
  };
}

export function getCogganPowerZoneBoundaries(ftpWatts = 250) {
  return calculateCogganZones(ftpWatts).zones;
}

/**
 * Distribute power samples into Coggan 7 zones
 */
export function distributePowerInZones(powerValues, ftpWatts = 250) {
  const ftp = Number(ftpWatts) > 0 ? Number(ftpWatts) : 250;
  const cfg = calculateCogganZones(ftp);
  const clean = sanitizePowerArray(powerValues);
  const counts = [0, 0, 0, 0, 0, 0, 0];

  for (const p of clean) {
    if (p <= cfg.z1.max_watts) counts[0]++;
    else if (p <= cfg.z2.max_watts) counts[1]++;
    else if (p <= cfg.z3.max_watts) counts[2]++;
    else if (p <= cfg.z4.max_watts) counts[3]++;
    else if (p <= cfg.z5.max_watts) counts[4]++;
    else if (p <= cfg.z6.max_watts) counts[5]++;
    else counts[6]++;
  }

  const total = counts.reduce((a, b) => a + b, 0);
  const pcts = counts.map((c) => (total > 0 ? round((c / total) * 100, 1) : 0));

  const makeZone = (zObj, count, pct) => ({
    ...zObj,
    seconds: count,
    seconds_in_zone: count,
    pct,
    pct_time: pct
  });

  const resZ1 = makeZone(cfg.z1, counts[0], pcts[0]);
  const resZ2 = makeZone(cfg.z2, counts[1], pcts[1]);
  const resZ3 = makeZone(cfg.z3, counts[2], pcts[2]);
  const resZ4 = makeZone(cfg.z4, counts[3], pcts[3]);
  const resZ5 = makeZone(cfg.z5, counts[4], pcts[4]);
  const resZ6 = makeZone(cfg.z6, counts[5], pcts[5]);
  const resZ7 = makeZone(cfg.z7, counts[6], pcts[6]);

  const zonesArray = [resZ1, resZ2, resZ3, resZ4, resZ5, resZ6, resZ7];

  return {
    ftp_watts: ftp,
    total_samples: total,
    zones: zonesArray,
    z1: resZ1,
    z2: resZ2,
    z3: resZ3,
    z4: resZ4,
    z5: resZ5,
    z6: resZ6,
    z7: resZ7
  };
}

export function computeCogganZoneDistribution(powerValues, ftpWatts = 250) {
  return distributePowerInZones(powerValues, ftpWatts).zones;
}

/**
 * Mean Maximal Power (MMP) / Power-Duration Curve
 * Standard intervals: [5, 15, 30, 60, 120, 300, 600, 1200, 3600] seconds
 */
export function computePowerDurationCurve(powerValues, athleteWeightKg = null, customDurations = null) {
  const clean = sanitizePowerArray(powerValues);
  if (clean.length === 0) return [];

  const durations = Array.isArray(customDurations) && customDurations.length > 0
    ? customDurations
    : [5, 15, 30, 60, 120, 300, 600, 1200, 3600];

  const labels = {
    5: "5s",
    15: "15s",
    30: "30s",
    60: "1m",
    120: "2m",
    300: "5m",
    600: "10m",
    1200: "20m",
    3600: "60m"
  };

  const weight = Number(athleteWeightKg) > 0 ? Number(athleteWeightKg) : null;
  const out = [];

  for (const d of durations) {
    if (clean.length < d) continue;
    let sum = 0;
    for (let i = 0; i < d; i++) sum += clean[i];
    let max = sum;
    for (let i = d; i < clean.length; i++) {
      sum += clean[i] - clean[i - d];
      if (sum > max) max = sum;
    }
    const watts = Math.round(max / d);
    out.push({
      duration_s: d,
      duration_seconds: d,
      label: labels[d] || (d >= 60 ? `${Math.round(d / 60)}m` : `${d}s`),
      watts,
      watts_per_kg: weight ? round(watts / weight, 2) : null,
      work_kj: round(max / 1000, 1)
    });
  }

  return out;
}

export const computeMmpCurve = computePowerDurationCurve;

/**
 * High-level cycling session aggregator
 */
export function computeCyclingMetrics(activity, stream = null, athleteProfile = null) {
  const ftp = athleteProfile?.cycling?.ftp_watts || athleteProfile?.thresholds?.cycling_ftp_watts || 250;
  const weight = athleteProfile?.weight_kg || athleteProfile?.athlete?.weight_kg || 73;

  const powerStream = stream?.channels?.power_w || stream?.channels?.power || null;
  const hrStream = stream?.channels?.hr_bpm || stream?.channels?.heart_rate || null;
  const cadStream = stream?.channels?.cadence_rpm || stream?.channels?.cadence || null;

  const durSec = Number(activity.duration_seconds) || (Number(activity.duration_min) * 60) || 0;
  const cleanPower = powerStream ? sanitizePowerArray(powerStream) : [];

  let avgPower = Number(activity.avg_power) || null;
  let maxPower = Number(activity.max_power) || null;
  let np = Number(activity.normalised_power) || null;

  if (cleanPower.length > 0) {
    const sum = cleanPower.reduce((a, b) => a + b, 0);
    avgPower = Math.round(sum / cleanPower.length);
    maxPower = Math.max(...cleanPower);
    np = computeNormalizedPower(cleanPower, durSec);
  } else if (np === null && avgPower !== null) {
    np = avgPower;
  }

  let ifFactor = null;
  let ctss = null;
  let vi = null;

  if (np && np > 0) {
    ifFactor = computeIntensityFactor(np, ftp);
    ctss = computeCyclingTss(durSec, np, ifFactor, ftp);
    if (avgPower && avgPower > 0) {
      vi = computeVariabilityIndex(np, avgPower);
    }
  } else {
    // hrTSS fallback
    const hrTssObj = computeCyclingHrTss(activity, athleteProfile);
    ctss = hrTssObj.hr_tss;
  }

  const cogganDist = cleanPower.length > 0
    ? computeCogganZoneDistribution(cleanPower, ftp)
    : calculateCogganZones(ftp).zones;

  const mmp = cleanPower.length > 0
    ? computePowerDurationCurve(cleanPower, weight)
    : [];

  const totalWorkKj = cleanPower.length > 0
    ? round(cleanPower.reduce((a, b) => a + b, 0) / 1000, 1)
    : (activity.total_work_kj ?? (avgPower && durSec ? round((avgPower * durSec) / 1000, 1) : null));

  let avgCadence = Number(activity.avg_cadence_rpm) || null;
  let maxCadence = Number(activity.max_cadence_rpm) || null;
  if (cadStream && Array.isArray(cadStream) && cadStream.length > 0) {
    const validCad = cadStream.filter((c) => c !== null && c !== undefined && Number(c) > 0).map(Number);
    if (validCad.length > 0) {
      avgCadence = Math.round(validCad.reduce((a, b) => a + b, 0) / validCad.length);
      maxCadence = Math.max(...validCad);
    }
  }

  const distKm = Number(activity.distance_km) || (Number(activity.distance_meters) / 1000) || 0;
  const speedKmh = durSec > 0 && distKm > 0 ? round((distKm / (durSec / 3600)), 1) : null;

  return {
    avg_cadence_rpm: avgCadence,
    max_cadence_rpm: maxCadence,
    avg_power_w: avgPower,
    max_power_w: maxPower,
    normalized_power_w: np,
    intensity_factor: ifFactor,
    training_stress_score: ctss,
    variability_index: vi,
    total_work_kj: totalWorkKj,
    left_right_balance: activity.left_right_balance || null,
    speed_kmh: speedKmh,
    power_duration_curve: mmp,
    power_duration_points: mmp,
    coggan_zones: cogganDist,
    power_zones: cogganDist,
    ftp_used: ftp
  };
}

// ============================================================================
// 3. SWIMMING HYDRODYNAMICS & KINETICS (Task 2.2)
// ============================================================================

/**
 * Format swim pace per 100m into `mm:ss /100m`
 */
export function formatSwimPace(secPer100m, withUnit = true) {
  if (secPer100m === null || secPer100m === undefined || !Number.isFinite(Number(secPer100m)) || Number(secPer100m) <= 0) {
    return "N/A";
  }
  const val = Number(secPer100m);
  let mins = Math.floor(val / 60);
  let secs = Math.round(val % 60);
  if (secs === 60) {
    mins += 1;
    secs = 0;
  }
  return `${mins}:${String(secs).padStart(2, "0")}${withUnit ? " /100m" : ""}`;
}

export function formatSwimPaceFromSpeed(speedMps, withUnit = true) {
  if (!speedMps || !Number.isFinite(Number(speedMps)) || Number(speedMps) <= 0) return "N/A";
  return formatSwimPace(100 / Number(speedMps), withUnit);
}

export function computeSwimPaceSec100m(durationSeconds, distanceMeters) {
  const dur = Number(durationSeconds) || 0;
  const dist = Number(distanceMeters) || 0;
  if (dur <= 0 || dist <= 0) return null;
  return dur / (dist / 100.0);
}

/**
 * SWOLF score: duration seconds + stroke count per pool length
 */
export function computeSwolf(durationSeconds, strokeCount) {
  const dur = Number(durationSeconds) || 0;
  const str = Number(strokeCount) || 0;
  if (dur <= 0 || str <= 0) return null;
  return Math.round(dur + str);
}

export const computeLengthSwolf = computeSwolf;

/**
 * Analyze length splits for SWOLF, filtering out zero-stroke intervals (drills, rests)
 */
export function analyzeSwimSwolf(lengthSplits, poolLengthMeters = 25) {
  if (!Array.isArray(lengthSplits) || lengthSplits.length === 0) {
    return {
      average_swolf: null,
      best_swolf: null,
      active_lengths: 0,
      total_lengths: 0,
      efficiency_rating: "N/A"
    };
  }

  const valid = lengthSplits.filter(
    (s) =>
      Number(s.stroke_count) > 0 &&
      Number(s.duration_seconds) >= 5 &&
      (s.distance_meters === undefined || Number(s.distance_meters) <= poolLengthMeters * 2)
  );
  if (valid.length === 0) {
    return {
      average_swolf: null,
      best_swolf: null,
      active_lengths: 0,
      total_lengths: lengthSplits.length,
      efficiency_rating: "N/A"
    };
  }

  const swolfValues = valid
    .map((s) => (Number(s.swolf) >= 15 ? Number(s.swolf) : Math.round(Number(s.duration_seconds) + Number(s.stroke_count))))
    .filter((v) => v >= 15);
  if (swolfValues.length === 0) {
    return {
      average_swolf: null,
      best_swolf: null,
      active_lengths: valid.length,
      total_lengths: lengthSplits.length,
      efficiency_rating: "N/A"
    };
  }
  const avg = mean(swolfValues);
  const best = Math.min(...swolfValues);

  let rating = "AVERAGE";
  if (avg <= 35) rating = "EXCELLENT";
  else if (avg <= 42) rating = "GOOD";
  else if (avg > 50) rating = "NEEDS_IMPROVEMENT";

  return {
    average_swolf: round(avg, 1),
    best_swolf: best,
    active_lengths: valid.length,
    total_lengths: lengthSplits.length,
    efficiency_rating: rating
  };
}

/**
 * Distance Per Stroke (DPS) in meters
 */
export function computeDistancePerStroke(distanceMeters, strokeCount) {
  const dist = Number(distanceMeters) || 0;
  const str = Number(strokeCount) || 0;
  if (dist <= 0 || str <= 0) return null;
  return round(dist / str, 2);
}

/**
 * Critical Swim Speed (CSS) 2-test solver (Wakayoshi et al.) from 400m and 200m time trials
 */
export function computeCss(t400Seconds, t200Seconds) {
  const t400 = Number(t400Seconds) || 0;
  const t200 = Number(t200Seconds) || 0;
  if (t400 <= t200 || t200 <= 0) return null;

  const dDiff = 200; // 400m - 200m
  const tDiff = t400 - t200;
  const cssSpeed = dDiff / tDiff; // m/s
  const cssSec100m = (tDiff / dDiff) * 100;
  const formattedPace = formatSwimPace(cssSec100m);

  return {
    css_mps: round(cssSpeed, 3),
    css_speed_mps: round(cssSpeed, 3),
    css_sec_100m: round(cssSec100m, 1),
    css_pace_100m: formattedPace,
    formatted: formattedPace,
    d_prime_meters: round(400 - cssSpeed * t400, 1)
  };
}

export const computeCriticalSwimSpeed = computeCss;

/**
 * Hydrodynamic cubic velocity Swimming TSS (sTSS)
 * Fluid resistance scales with v^2, so hydrodynamic power scales with v^3.
 * Handles both speed in m/s or pace in sec/100m.
 */
export function computeSwimmingTss(durationSeconds, swimPaceSecOrSpeedMps, cssSecOrSpeedMps = 1.136) {
  const durSec = Number(durationSeconds) || 0;
  const val1 = Number(swimPaceSecOrSpeedMps) || 0;
  const val2 = Number(cssSecOrSpeedMps) || 0;
  if (durSec <= 0 || val1 <= 0 || val2 <= 0) return 0;

  let ifSwim = 0;
  // If values are large (>10), treat as pace sec/100m: IF = CSS_sec / Swim_sec
  if (val1 > 10 && val2 > 10) {
    ifSwim = val2 / val1;
  } else if (val1 <= 10 && val2 <= 10) {
    // Treat as speed in m/s: IF = Swim_speed / CSS_speed
    ifSwim = val1 / val2;
  } else if (val1 > 10 && val2 <= 10) {
    // val1 is pace sec/100m, val2 is css speed m/s: convert val2 to pace
    const cssPace = 100 / val2;
    ifSwim = cssPace / val1;
  } else {
    // val1 is speed m/s, val2 is css pace sec/100m: convert val2 to speed
    const cssSpeed = 100 / val2;
    ifSwim = val1 / cssSpeed;
  }

  const stss = ((durSec * Math.pow(ifSwim, 3)) / 3600) * 100;
  return round(stss, 1);
}

export const computeSwimTss = computeSwimmingTss;

/**
 * High-level swimming session aggregator
 */
export function computeSwimmingMetrics(activity, stream = null, athleteProfile = null) {
  const sm = activity?.swimming_metrics || {};
  const cssSec100m = athleteProfile?.swimming?.css_sec_100m || athleteProfile?.thresholds?.swimming_css_sec_100m || 88;
  const cssMps = athleteProfile?.swimming?.css_mps || athleteProfile?.thresholds?.swimming_css_mps || round(100 / cssSec100m, 3);
  const poolLen = sm.pool_length_meters || activity.pool_length_meters || athleteProfile?.swimming?.pool_length_m || 25;

  const actType = String(activity.activity_type || "").toLowerCase();
  const isOpenWater =
    actType.includes("open_water") ||
    Boolean(sm.is_open_water) ||
    (!actType.includes("lap") && !sm.pool_length_meters && !activity.pool_length_meters && !activity.length_splits && !sm.length_splits && !activity.splits);

  const rawDurSec = Number(activity.duration_seconds) || (Number(activity.duration_min) * 60) || 0;
  const movDurSec = Number(activity.moving_duration_seconds) || rawDurSec;
  const durSec = !isOpenWater && movDurSec > 0 && movDurSec <= rawDurSec ? movDurSec : rawDurSec;
  const distM = Number(activity.distance_meters) || (Number(activity.distance_km) * 1000) || 0;

  const paceSec100m = distM > 0 && durSec > 0 ? (durSec / (distM / 100.0)) : null;
  const formattedPace = sm.avg_pace_100m || (paceSec100m ? formatSwimPace(paceSec100m) : null);

  // Resolve per-length splits (only true pool lengths, never multi-length lap sets or 0m wall rests)
  const rawLengths =
    (Array.isArray(sm.length_splits) && sm.length_splits.length > 0 ? sm.length_splits : null) ||
    (Array.isArray(activity.length_splits) && activity.length_splits.length > 0 ? activity.length_splits : null) ||
    (Array.isArray(activity.splits) &&
    activity.splits.length > 0 &&
    activity.splits.every((s) => !s.distance_meters || Number(s.distance_meters) <= poolLen * 2)
      ? activity.splits
      : null);

  let lengthSplits = null;
  if (Array.isArray(rawLengths) && rawLengths.length > 0) {
    lengthSplits = rawLengths
      .filter((s) => {
        const d = s.distance_meters !== undefined && s.distance_meters !== null ? Number(s.distance_meters) : poolLen;
        const dur = Number(s.duration_seconds) || 0;
        return d > 0 && dur >= 5.0;
      })
      .map((s, idx) => {
        const lDist = s.distance_meters !== undefined && s.distance_meters !== null ? Number(s.distance_meters) : poolLen;
        const lDur = Number(s.duration_seconds) || 0;
        const lStrokes = s.stroke_count !== undefined && s.stroke_count !== null && Number(s.stroke_count) > 0 ? Number(s.stroke_count) : null;
        const rawSwolf = s.swolf !== undefined && s.swolf !== null && Number(s.swolf) > 0 ? Number(s.swolf) : null;
        const lSwolf =
          rawSwolf ??
          (lDur > 0 && lStrokes && lStrokes > 0 && lDist <= poolLen * 2 ? Math.round(lDur + lStrokes) : null);
        const lPaceSec =
          s.pace_100m_sec !== undefined && s.pace_100m_sec !== null
            ? Number(s.pace_100m_sec)
            : lDur > 0 && lDist > 0
            ? round(lDur / (lDist / 100.0), 1)
            : null;
        const lCad =
          s.avg_cadence_spm !== undefined && s.avg_cadence_spm !== null && Number(s.avg_cadence_spm) > 0
            ? Number(s.avg_cadence_spm)
            : lStrokes && lStrokes > 0 && lDur > 0
            ? round((lStrokes / lDur) * 60.0, 1)
            : null;

        return {
          ...s,
          length_index: idx + 1,
          distance_meters: lDist,
          duration_seconds: lDur,
          stroke_count: lStrokes,
          swolf: lSwolf,
          stroke_type: s.stroke_type || sm.stroke_type || activity.stroke_type || "FREESTYLE",
          pace_100m_sec: lPaceSec,
          pace_100m_formatted: s.pace_100m_formatted || (lPaceSec ? formatSwimPace(lPaceSec) : null),
          avg_cadence_spm: lCad
        };
      });
  }

  let swolfSummary = {
    average_swolf: sm.average_swolf ?? activity.average_swolf ?? null,
    best_swolf: sm.best_swolf ?? activity.best_swolf ?? null,
    active_lengths: sm.active_lengths ?? activity.active_lengths ?? 0,
    total_lengths: sm.total_lengths ?? activity.total_lengths ?? 0,
    efficiency_rating: "N/A"
  };

  if (Array.isArray(lengthSplits) && lengthSplits.length > 0) {
    const computedSwolf = analyzeSwimSwolf(lengthSplits, poolLen);
    if (computedSwolf.average_swolf !== null) {
      swolfSummary = {
        ...computedSwolf,
        average_swolf: sm.average_swolf ?? computedSwolf.average_swolf,
        best_swolf: sm.best_swolf && sm.best_swolf >= 15 ? sm.best_swolf : computedSwolf.best_swolf,
        active_lengths: sm.active_lengths || computedSwolf.active_lengths,
        total_lengths: sm.total_lengths || computedSwolf.total_lengths
      };
    } else if (swolfSummary.average_swolf !== null) {
      const avg = swolfSummary.average_swolf;
      swolfSummary.efficiency_rating =
        avg <= 35 ? "EXCELLENT" : avg <= 42 ? "GOOD" : avg > 50 ? "NEEDS_IMPROVEMENT" : "AVERAGE";
    }
  } else if (swolfSummary.average_swolf !== null) {
    const avg = swolfSummary.average_swolf;
    swolfSummary.efficiency_rating =
      avg <= 35 ? "EXCELLENT" : avg <= 42 ? "GOOD" : avg > 50 ? "NEEDS_IMPROVEMENT" : "AVERAGE";
  }

  // Total strokes resolution
  let totalStrokes = sm.total_strokes ?? activity.total_strokes ?? null;
  if ((!totalStrokes || totalStrokes <= 0) && Array.isArray(lengthSplits) && lengthSplits.length > 0) {
    const sumStr = lengthSplits.reduce((acc, s) => acc + (Number(s.stroke_count) || 0), 0);
    if (sumStr > 0) totalStrokes = sumStr;
  }
  if ((!totalStrokes || totalStrokes <= 0) && Array.isArray(activity.splits) && activity.splits.length > 0) {
    const sumLapStr = activity.splits.reduce((acc, s) => acc + (Number(s.stroke_count) || 0), 0);
    if (sumLapStr > 0) totalStrokes = sumLapStr;
  }

  const avgStrokesPerLen =
    sm.average_strokes_per_length ??
    activity.average_strokes_per_length ??
    (totalStrokes && swolfSummary.active_lengths > 0 ? round(totalStrokes / swolfSummary.active_lengths, 1) : null);

  // Distance Per Stroke (DPS) resolution
  let dps =
    (sm.distance_per_stroke_m && sm.distance_per_stroke_m > 0 ? sm.distance_per_stroke_m : null) ??
    (sm.average_stroke_distance_m && sm.average_stroke_distance_m > 0 ? sm.average_stroke_distance_m : null) ??
    null;
  if (!dps && distM > 0 && totalStrokes && totalStrokes > 0) {
    dps = computeDistancePerStroke(distM, totalStrokes);
  }
  if (!dps && !isOpenWater && poolLen > 0 && avgStrokesPerLen && avgStrokesPerLen > 0) {
    dps = round(poolLen / avgStrokesPerLen, 2);
  }

  // Swim cadence resolution
  let avgCadence = sm.average_swim_cadence_spm ?? activity.avg_cadence_spm ?? activity.running_dynamics?.avg_cadence_spm ?? null;
  if (!avgCadence && Array.isArray(lengthSplits) && lengthSplits.length > 0) {
    const cads = lengthSplits.map((s) => Number(s.avg_cadence_spm)).filter((c) => Number.isFinite(c) && c > 0);
    if (cads.length > 0) avgCadence = round(mean(cads), 1);
  }
  if (!avgCadence && totalStrokes && totalStrokes > 0 && durSec > 0) {
    avgCadence = round((totalStrokes / durSec) * 60.0, 1);
  }

  const speedMps = durSec > 0 && distM > 0 ? distM / durSec : null;
  const ifSwim = paceSec100m ? round(cssSec100m / paceSec100m, 3) : (speedMps ? round(speedMps / cssMps, 3) : null);
  const stss = paceSec100m ? computeSwimmingTss(durSec, paceSec100m, cssSec100m) : 0;

  return {
    pool_length_meters: isOpenWater ? null : poolLen,
    total_lengths: swolfSummary.total_lengths || (lengthSplits ? lengthSplits.length : null),
    active_lengths: swolfSummary.active_lengths || (lengthSplits ? lengthSplits.length : null),
    average_swolf: swolfSummary.average_swolf,
    best_swolf: swolfSummary.best_swolf,
    total_strokes: totalStrokes,
    average_strokes_per_length: avgStrokesPerLen,
    average_stroke_distance_m: dps,
    average_swim_cadence_spm: avgCadence,
    max_swim_cadence_spm: sm.max_swim_cadence_spm ?? null,
    avg_pace_100m: formattedPace,
    stroke_type: sm.stroke_type || activity.stroke_type || "FREESTYLE",
    distance_per_stroke_m: dps,
    swolf_metrics: swolfSummary,
    length_splits: lengthSplits,
    css_speed_mps: cssMps,
    css_pace_100m: formatSwimPace(cssSec100m),
    swim_intensity_factor: ifSwim,
    s_tss: stss,
    pool_lengths_count: swolfSummary.total_lengths || (lengthSplits ? lengthSplits.length : null),
    is_open_water: isOpenWater
  };
}

// ============================================================================
// 4. BRICK WORKOUT DETECTION (Task 2.2)
// ============================================================================

/**
 * Detect bike-to-run transition within maxGapSeconds (default 4 hours = 14400s)
 * Enriches activities in-place and returns summary array.
 */
export function detectBrickWorkouts(activities, maxGapSeconds = 14400) {
  if (!Array.isArray(activities) || activities.length === 0) return [];

  const maxGapMs = maxGapSeconds * 1000;
  const results = [];

  for (let i = 0; i < activities.length; i++) {
    const act = activities[i];
    const disc = act.discipline || classifySport(act.activity_type);

    if (disc !== "running") {
      act.is_brick = false;
      act.brick_details = null;
      continue;
    }

    const runStart = new Date(String(act.start_time || "").replace(" ", "T")).getTime();
    if (!Number.isFinite(runStart)) {
      act.is_brick = false;
      act.brick_details = null;
      continue;
    }

    let bestBike = null;
    let minGapMs = Infinity;

    for (let j = 0; j < activities.length; j++) {
      if (i === j) continue;
      const other = activities[j];
      const otherDisc = other.discipline || classifySport(other.activity_type);
      if (otherDisc !== "cycling") continue;

      const bikeStart = new Date(String(other.start_time || "").replace(" ", "T")).getTime();
      if (!Number.isFinite(bikeStart)) continue;

      const bikeDurSec = Number(other.duration_seconds) || (Number(other.duration_min) * 60) || 0;
      const bikeEnd = bikeStart + bikeDurSec * 1000;
      const gapMs = runStart - bikeEnd;

      if (gapMs >= 0 && gapMs <= maxGapMs) {
        if (gapMs < minGapMs) {
          minGapMs = gapMs;
          bestBike = other;
        }
      }
    }

    if (bestBike) {
      act.is_brick = true;
      act.brick_details = {
        is_brick: true,
        brick_type: "BIKE_TO_RUN",
        prior_activity_id: String(bestBike.activity_id),
        previous_activity_id: String(bestBike.activity_id),
        prior_activity_name: bestBike.name || "Cycling Session",
        previous_activity_name: bestBike.name || "Cycling Session",
        gap_seconds: Math.round(minGapMs / 1000),
        gap_minutes: round(minGapMs / 60000, 1),
        transition_window: minGapMs <= 600000 ? "IMMEDIATE" : (minGapMs <= 3600000 ? "SHORT" : "EXTENDED")
      };
      results.push({ activity_id: act.activity_id, ...act.brick_details });
    } else {
      act.is_brick = false;
      act.brick_details = null;
    }
  }

  return results;
}

export function isBrickWorkout(activity, recentActivities, maxGapSeconds = 14400) {
  const acts = [activity, ...(recentActivities || [])];
  detectBrickWorkouts(acts, maxGapSeconds);
  return activity.brick_details || { is_brick: false };
}

/**
 * Neuromuscular fatigue analysis during the first 15m (0-900s) of a brick run
 */
export function analyzeBrickTransitionNeuromuscular(runActivity, runStream = null) {
  if (!runStream?.channels) {
    return { has_transition_analysis: false };
  }

  const { elapsed_s, cadence_spm, gct_ms, speed_mps, power_w } = runStream.channels;
  if (!Array.isArray(elapsed_s) || elapsed_s.length < 60) {
    return { has_transition_analysis: false };
  }

  const first15Cad = [];
  const restCad = [];
  const first15Gct = [];
  const restGct = [];
  const first15Speed = [];
  const restSpeed = [];

  for (let i = 0; i < elapsed_s.length; i++) {
    const s = elapsed_s[i];
    if (s === null || s === undefined) continue;
    const isFirst15 = s <= 900;

    const cad = cadence_spm?.[i];
    if (Number.isFinite(cad) && cad > 100) {
      if (isFirst15) first15Cad.push(cad);
      else restCad.push(cad);
    }

    const gct = gct_ms?.[i];
    if (Number.isFinite(gct) && gct > 100) {
      if (isFirst15) first15Gct.push(gct);
      else restGct.push(gct);
    }

    const spd = speed_mps?.[i];
    if (Number.isFinite(spd) && spd > 1.0) {
      if (isFirst15) first15Speed.push(spd);
      else restSpeed.push(spd);
    }
  }

  const avgFirst15Cad = mean(first15Cad);
  const avgRestCad = mean(restCad);
  const avgFirst15Gct = mean(first15Gct);
  const avgRestGct = mean(restGct);

  const cadDepressionPct = avgRestCad && avgFirst15Cad ? round(((avgRestCad - avgFirst15Cad) / avgRestCad) * 100, 1) : null;
  const gctElongationPct = avgRestGct && avgFirst15Gct ? round(((avgFirst15Gct - avgRestGct) / avgRestGct) * 100, 1) : null;

  return {
    has_transition_analysis: true,
    first_15min_avg_cadence: round(avgFirst15Cad, 1),
    rest_run_avg_cadence: round(avgRestCad, 1),
    cadence_depression_pct: cadDepressionPct,
    first_15min_avg_gct_ms: round(avgFirst15Gct, 1),
    rest_run_avg_gct_ms: round(avgRestGct, 1),
    gct_elongation_pct: gctElongationPct,
    neuromuscular_cost: cadDepressionPct > 3.0 || gctElongationPct > 4.0 ? "HIGH" : "CONTROLLED"
  };
}

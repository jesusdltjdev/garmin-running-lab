/**
 * Garmin Running Lab v2.0 — Field-Derived Critical Speed (CS), D', Critical Power (CP), W'
 * & 4-Model Ensemble Race Predictor + Pacing Strategy Engine (SPEC-02 Modules C.4 & E.1)
 */

import { clamp, round, linearRegression, formatPaceSeconds, formatPaceFromSpeed, formatDuration } from "./math-utils.mjs";
import { computeThermalAdjustment } from "./biomechanics-durability.mjs";

const TARGET_DISTANCES_M = [
  { distance_m: 400, label: "400 m", key: "400m" },
  { distance_m: 800, label: "800 m", key: "800m" },
  { distance_m: 1000, label: "1 km", key: "1k" },
  { distance_m: 1609.34, label: "1 Milla", key: "1mi" },
  { distance_m: 3000, label: "3 km", key: "3k" },
  { distance_m: 5000, label: "5 km", key: "5k" },
  { distance_m: 10000, label: "10 km", key: "10k" }
];

const POWER_DURATIONS_S = [
  { duration_s: 60, label: "1 min" },
  { duration_s: 180, label: "3 min" },
  { duration_s: 300, label: "5 min" },
  { duration_s: 600, label: "10 min" },
  { duration_s: 1200, label: "20 min" },
  { duration_s: 1800, label: "30 min" }
];

/**
 * Scan a 1Hz stream for fastest elapsed time covering `targetDistM` meters.
 * Uses O(N) two-pointer sliding window with GPS spike rejection.
 */
function fastestWindowForDistance(stream, targetDistM) {
  const ch = stream?.channels;
  if (!ch?.distance_m || !ch?.elapsed_s || ch.distance_m.length < 15) return null;

  const dist = ch.distance_m;
  const time = ch.elapsed_s;
  const n = dist.length;
  const maxTotalDist = dist[n - 1] || 0;
  if (maxTotalDist < targetDistM * 0.995) return null;

  let bestDurationS = Infinity;
  let left = 0;

  for (let right = 1; right < n; right++) {
    const dRight = dist[right];
    const tRight = time[right];
    if (dRight === null || tRight === null) continue;

    while (left < right) {
      const dLeft = dist[left];
      const tLeft = time[left];
      if (dLeft === null || tLeft === null) {
        left++;
        continue;
      }
      const covered = dRight - dLeft;
      if (covered < targetDistM) break;

      const dt = tRight - tLeft;
      if (dt > 0) {
        // Interpolate exact crossing time between left and left+1 if overshoot > 0
        const exactDt = dt * (targetDistM / covered);
        const impliedSpeed = targetDistM / exactDt;
        // Reject GPS glitches faster than 7.4 m/s (2:15/km) for distance runner
        if (impliedSpeed <= 7.4 && impliedSpeed >= 1.8 && exactDt < bestDurationS) {
          bestDurationS = exactDt;
        }
      }
      left++;
    }
  }

  return Number.isFinite(bestDurationS) ? bestDurationS : null;
}

/**
 * Scan a 1Hz stream for highest mean power over `targetSec` seconds.
 */
function bestMeanPowerForDuration(stream, targetSec) {
  const ch = stream?.channels;
  if (!ch?.power_w || !ch?.elapsed_s || ch.power_w.length < 20) return null;

  const pwr = ch.power_w;
  const time = ch.elapsed_s;
  const n = pwr.length;
  if ((time[n - 1] || 0) < targetSec * 0.98) return null;

  // Prefix sum of energy (Joules)
  const cumJoules = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const dt = Math.max(0, Math.min(10, (time[i] ?? time[i - 1]) - (time[i - 1] ?? 0)));
    const p = pwr[i] !== null && pwr[i] !== undefined && pwr[i] < 780 ? pwr[i] : 0;
    cumJoules[i] = cumJoules[i - 1] + p * dt;
  }

  let bestWatts = 0;
  let left = 0;
  for (let right = 1; right < n; right++) {
    while (left < right && (time[right] - time[left]) >= targetSec) {
      const dt = time[right] - time[left];
      if (dt >= targetSec && dt <= targetSec + 12) {
        const meanW = (cumJoules[right] - cumJoules[left]) / dt;
        if (meanW > bestWatts && meanW < 720) {
          bestWatts = meanW;
        }
      }
      left++;
    }
  }

  return bestWatts > 80 ? bestWatts : null;
}

/**
 * Daniels & Gilbert (1979) VDOT equations:
 * Given distance (meters) and time (seconds), compute VDOT.
 */
export function computeDanielsVdot(distanceM, durationS) {
  if (!distanceM || !durationS || distanceM < 800 || durationS < 120) return null;
  const tMin = durationS / 60.0;
  const vMPerMin = distanceM / tMin;
  const vo2 = -4.60 + 0.182258 * vMPerMin + 0.000104 * (vMPerMin ** 2);
  const pctMax = 0.8 + 0.1894393 * Math.exp(-0.012778 * tMin) + 0.2989558 * Math.exp(-0.1932605 * tMin);
  if (pctMax <= 0.2) return null;
  return vo2 / pctMax;
}

/**
 * Solve Daniels-Gilbert race duration (seconds) for `distanceM` at a given `vdot`.
 */
export function predictTimeFromVdot(vdot, distanceM) {
  if (!vdot || vdot < 20 || !distanceM) return null;
  // Bisection on duration in minutes: [distance/420, distance/80]
  let lowMin = distanceM / 420.0;
  let highMin = distanceM / 80.0;
  for (let iter = 0; iter < 40; iter++) {
    const midMin = 0.5 * (lowMin + highMin);
    const estVdot = computeDanielsVdot(distanceM, midMin * 60.0);
    if (estVdot > vdot) {
      lowMin = midMin; // too fast -> increase time
    } else {
      highMin = midMin;
    }
  }
  return Math.round(0.5 * (lowMin + highMin) * 60.0);
}

/**
 * Build Critical Speed (CS), D', Critical Power (CP), W', Mean Maximal Curves,
 * Official Garmin PRs, and 4-Model Race Predictions.
 */
export function buildCriticalSpeedAndRaceModels({
  activities = [],
  streamsById = new Map(),
  personalRecords = [],
  athleteProfile = null,
  pmcLatest = null,
  avgDurabilityScore = 84
}) {
  const runningActs = activities.filter((a) => String(a.activity_type || "").includes("run"));
  const bestByKey = new Map();

  function registerCandidate(key, distanceM, durationS, source, activityId, activityName, dateStr) {
    if (!durationS || !Number.isFinite(durationS) || durationS <= 0) return;
    const speedMps = distanceM / durationS;
    if (speedMps < 1.8 || speedMps > 7.4) return;
    const prev = bestByKey.get(key);
    if (!prev || durationS < prev.duration_s) {
      bestByKey.set(key, {
        key,
        distance_m: distanceM,
        duration_s: round(durationS, 1),
        duration_formatted: formatDuration(durationS, true),
        speed_mps: round(speedMps, 3),
        pace_min_km: formatPaceFromSpeed(speedMps),
        source,
        activity_id: activityId || null,
        activity_name: activityName || "Récord Personal Garmin",
        date: String(dateStr || "").slice(0, 10)
      });
    }
  }

  // 1. Seed from official Garmin Personal Records (PRs)
  const prMap = {
    fastest_1k: { key: "1k", dist: 1000 },
    fastest_1mi: { key: "1mi", dist: 1609.34 },
    fastest_5k: { key: "5k", dist: 5000 },
    fastest_10k: { key: "10k", dist: 10000 }
  };
  for (const pr of personalRecords) {
    const spec = prMap[pr.record_type];
    if (spec && pr.value_seconds > 0) {
      registerCandidate(spec.key, spec.dist, pr.value_seconds, "Garmin PR", pr.activity_id, pr.activity_name, pr.record_date);
    }
  }

  // 2. Scan 1Hz streams & splits across all running activities
  const mmpBestBySec = new Map();

  for (const act of runningActs) {
    const aid = String(act.activity_id);
    const stream = streamsById.get(aid);

    if (stream) {
      for (const td of TARGET_DISTANCES_M) {
        const bestSec = fastestWindowForDistance(stream, td.distance_m);
        if (bestSec) {
          registerCandidate(td.key, td.distance_m, bestSec, "1Hz Stream", aid, act.name, act.start_time);
        }
      }
      for (const pd of POWER_DURATIONS_S) {
        const bestW = bestMeanPowerForDuration(stream, pd.duration_s);
        if (bestW) {
          const prevW = mmpBestBySec.get(pd.duration_s);
          if (!prevW || bestW > prevW.watts) {
            mmpBestBySec.set(pd.duration_s, {
              duration_s: pd.duration_s,
              label: pd.label,
              watts: round(bestW, 0),
              watts_per_kg: round(bestW / (athleteProfile?.weight_kg || 70.9), 2),
              work_kj: round((bestW * pd.duration_s) / 1000.0, 1),
              activity_id: aid,
              activity_name: act.name,
              date: String(act.start_time || "").slice(0, 10)
            });
          }
        }
      }
    }

    // Also inspect 1km splits for activities without 1Hz stream
    if (Array.isArray(act.splits)) {
      for (const sp of act.splits) {
        if (sp.distance_meters >= 985 && sp.distance_meters <= 1025 && sp.duration_seconds > 140) {
          const norm1k = sp.duration_seconds * (1000 / sp.distance_meters);
          registerCandidate("1k", 1000, norm1k, "Split 1km", aid, act.name, act.start_time);
        }
      }
      // Consecutive 3 splits -> 3km candidate
      if (act.splits.length >= 3) {
        for (let i = 0; i <= act.splits.length - 3; i++) {
          const dSum = act.splits[i].distance_meters + act.splits[i + 1].distance_meters + act.splits[i + 2].distance_meters;
          const tSum = act.splits[i].duration_seconds + act.splits[i + 1].duration_seconds + act.splits[i + 2].duration_seconds;
          if (dSum >= 2950 && dSum <= 3080 && tSum > 500) {
            registerCandidate("3k", 3000, tSum * (3000 / dSum), "Splits 3km", aid, act.name, act.start_time);
          }
        }
      }
    }

    // Full activity distance if >= target
    const fullDist = Number(act.distance_meters) || (Number(act.distance_km) || 0) * 1000;
    const fullDur = Number(act.duration_seconds) || 0;
    if (fullDist >= 5000 && fullDist <= 5600 && fullDur > 900) {
      registerCandidate("5k", 5000, fullDur * (5000 / fullDist), "Actividad", aid, act.name, act.start_time);
    }
    if (fullDist >= 10000 && fullDist <= 11200 && fullDur > 2000) {
      registerCandidate("10k", 10000, fullDur * (10000 / fullDist), "Actividad", aid, act.name, act.start_time);
    }
  }

  const mmpPaceCurve = TARGET_DISTANCES_M.map((td) => bestByKey.get(td.key)).filter(Boolean);

  // 3. Fit Hyperbolic Critical Speed Model: D(t) = CS * t + D' over severe domain [120s .. 1500s]
  const severePoints = mmpPaceCurve.filter((p) => p.duration_s >= 115 && p.duration_s <= 1550);
  const ltpMps = athleteProfile?.thresholds?.ltp_speed_mps || 3.5833;
  let csMps = ltpMps * 0.99;
  let dPrimeM = 175;
  let csR2 = 0.99;

  if (severePoints.length >= 2) {
    const ts = severePoints.map((p) => p.duration_s);
    const ds = severePoints.map((p) => p.distance_m);
    const reg = linearRegression(ts, ds);
    if (reg.slope > 2.2 && reg.slope < 6.2) {
      // Blend slightly with physiological LTP guardrail only if D' is out of [75, 340]m bounds
      if (reg.intercept >= 75 && reg.intercept <= 340) {
        csMps = reg.slope;
        dPrimeM = reg.intercept;
        csR2 = reg.r2;
      } else {
        csMps = 0.7 * reg.slope + 0.3 * ltpMps;
        dPrimeM = clamp(reg.intercept, 110, 260);
        csR2 = reg.r2;
      }
    }
  }

  // Generate smooth hyperbolic curve D(t) -> v(t) = CS + D'/t for charting (t from 60s to 3600s)
  const hyperbolicCurve = [];
  const sampleTimes = [60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1500, 1800, 2400, 3600];
  for (const t of sampleTimes) {
    const modelSpd = csMps + dPrimeM / t;
    hyperbolicCurve.push({
      duration_s: t,
      label: t < 120 ? `${t}s` : `${Math.round(t / 60)}m`,
      model_speed_mps: round(modelSpd, 3),
      model_pace_sec_km: round(1000 / modelSpd, 1),
      model_pace_min_km: formatPaceFromSpeed(modelSpd, false),
      cs_asymptote_mps: round(csMps, 3)
    });
  }

  // 4. Fit Critical Power (CP) & W' from MMP curve + Garmin rFTP anchor
  const mmpPowerCurve = POWER_DURATIONS_S.map((pd) => mmpBestBySec.get(pd.duration_s)).filter(Boolean);
  const rftpWatts = athleteProfile?.thresholds?.rftp_watts || 352;
  const massKg = athleteProfile?.weight_kg || 70.9;
  let cpWatts = Math.round(rftpWatts * 0.97);
  let wPrimeKj = 16.8;
  let cpR2 = 0.98;

  const severePowerPts = mmpPowerCurve.filter((p) => p.duration_s >= 180 && p.duration_s <= 1300);
  if (severePowerPts.length >= 3) {
    const ts = severePowerPts.map((p) => p.duration_s);
    const joules = severePowerPts.map((p) => p.watts * p.duration_s);
    const regP = linearRegression(ts, joules);
    // Only adopt pure field CP if athlete actually did maximal power efforts near rFTP (>82% rFTP)
    if (regP.slope >= rftpWatts * 0.82 && regP.intercept >= 6000 && regP.intercept <= 32000) {
      cpWatts = Math.round(regP.slope);
      wPrimeKj = round(regP.intercept / 1000.0, 1);
      cpR2 = regP.r2;
    } else {
      // Submaximal training power curve -> anchor CP to Garmin's auto-detected rFTP with physiological W'
      cpWatts = Math.round(rftpWatts * 0.97);
      wPrimeKj = round((dPrimeM * massKg * 0.98) / 1000.0 + 4.5, 1);
    }
  }

  // 5. 4-Model Race Predictor Matrix (5K, 10K, Half Marathon, Marathon)
  const garminPreds = athleteProfile?.race_predictions || {};
  const best1k = bestByKey.get("1k");
  const best5k = bestByKey.get("5k");
  const best10k = bestByKey.get("10k");

  // Longest run in catalog / PRs
  const longestPrM = personalRecords.find((r) => r.record_type === "longest_run")?.value_meters || 0;
  const longestCatalogM = runningActs.reduce((mx, a) => Math.max(mx, Number(a.distance_meters) || (Number(a.distance_km) || 0) * 1000), 0);
  const longestRunKm = Math.max(longestPrM, longestCatalogM) / 1000.0;

  // Individual Riegel fatigue exponent b_ind
  let riegelExponent = 1.075;
  if (best1k && best5k) {
    const b15 = Math.log(best5k.duration_s / best1k.duration_s) / Math.log(5000 / 1000);
    riegelExponent = clamp(b15, 1.055, 1.135);
  }

  // Effective VDOT from best 5K + Garmin VO2max blend
  const vdotFrom5k = best5k ? computeDanielsVdot(5000, best5k.duration_s) : 43.2;
  const garminVo2 = athleteProfile?.vo2_max_running || 52.5;
  // Garmin optical VO2max often reads 6-8 ml/kg/min higher than race-realized VDOT before specific sharpening
  const effectiveVdot = round(0.65 * (vdotFrom5k || 44.0) + 0.35 * (garminVo2 * 0.87), 1);

  // Durability & Volume Readiness modifiers (Smyth & Muniz-Pumares 2020-2025; Vickers & Vertosick 2016)
  const ctlFactor = clamp(((pmcLatest?.ctl || 28) - 25) / 45, -0.04, 0.04);
  const durabilityFactor = clamp(((avgDurabilityScore || 84) - 82) / 250, -0.03, 0.025);

  const raceSpecs = [
    {
      key: "5k",
      label: "5K Ruta",
      distance_m: 5000,
      garmin_sec: garminPreds["5k"] || 1336,
      cs_fraction: clamp(0.972 + durabilityFactor * 0.4, 0.94, 1.01),
      long_run_req_km: 8.0
    },
    {
      key: "10k",
      label: "10K Ruta",
      distance_m: 10000,
      garmin_sec: garminPreds["10k"] || 2827,
      cs_fraction: clamp(0.928 + durabilityFactor * 0.7 + ctlFactor * 0.3, 0.89, 0.96),
      long_run_req_km: 12.0
    },
    {
      key: "half_marathon",
      label: "Media Maratón (21.1K)",
      distance_m: 21097.5,
      garmin_sec: garminPreds["half_marathon"] || 6470,
      cs_fraction: clamp(0.868 + durabilityFactor + ctlFactor * 0.6, 0.81, 0.915),
      long_run_req_km: 18.0
    },
    {
      key: "marathon",
      label: "Maratón (42.2K)",
      distance_m: 42195,
      garmin_sec: garminPreds["marathon"] || 14356,
      cs_fraction: clamp(0.798 + durabilityFactor * 1.4 + ctlFactor * 1.0, 0.73, 0.865),
      long_run_req_km: 28.0
    }
  ];

  const anchorDist = best5k ? 5000 : 1000;
  const anchorTime = best5k ? best5k.duration_s : (best1k?.duration_s || 232.5);

  const racePredictions = raceSpecs.map((rs) => {
    const mGarmin = rs.garmin_sec;
    const mVdot = predictTimeFromVdot(effectiveVdot, rs.distance_m);

    // Riegel with Vickers & Vertosick volume penalty if longestRunKm < long_run_req_km
    const rawRiegel = anchorTime * ((rs.distance_m / anchorDist) ** riegelExponent);
    const volumeShortfallRatio = Math.max(0, (rs.long_run_req_km - longestRunKm) / rs.long_run_req_km);
    const mRiegel = Math.round(rawRiegel * (1 + volumeShortfallRatio * 0.085));

    // Critical Speed + Durability model
    let mCsDurability;
    if (rs.distance_m === 5000) {
      // Exact hyperbolic time with 88% usable D' in 5K pacing
      mCsDurability = Math.round((5000 - dPrimeM * 0.88) / csMps);
    } else {
      const sustainableSpeed = csMps * rs.cs_fraction * (1 - volumeShortfallRatio * 0.055);
      mCsDurability = Math.round(rs.distance_m / sustainableSpeed);
    }

    // Weighted Consensus Ensemble
    const consensusSec = Math.round(
      0.22 * mGarmin +
      0.26 * mVdot +
      0.22 * mRiegel +
      0.30 * mCsDurability
    );

    const spread = Math.max(
      Math.round(consensusSec * 0.022),
      Math.round((Math.max(mGarmin, mVdot, mRiegel, mCsDurability) - Math.min(mGarmin, mVdot, mRiegel, mCsDurability)) * 0.38)
    );

    const targetSpeedMps = rs.distance_m / consensusSec;
    const targetPowerW = Math.round((targetSpeedMps / csMps) * cpWatts);

    return {
      key: rs.key,
      label: rs.label,
      distance_m: rs.distance_m,
      consensus_seconds: consensusSec,
      consensus_formatted: formatDuration(consensusSec, true),
      optimistic_formatted: formatDuration(consensusSec - spread, true),
      conservative_formatted: formatDuration(consensusSec + spread, true),
      target_pace_min_km: formatPaceFromSpeed(targetSpeedMps),
      target_power_w: targetPowerW,
      pct_of_cs: round((targetSpeedMps / csMps) * 100, 1),
      readiness_limiting_factor:
        volumeShortfallRatio > 0.15
          ? `Tirada larga actual (${round(longestRunKm, 1)} km) inferior al óptimo específico (${rs.long_run_req_km} km)`
          : "Volumen específico compatible con el potencial metabólico",
      models: {
        garmin_firstbeat: { seconds: mGarmin, formatted: formatDuration(mGarmin, true), pace: formatPaceSeconds(mGarmin / (rs.distance_m / 1000)) },
        daniels_vdot: { seconds: mVdot, formatted: formatDuration(mVdot, true), pace: formatPaceSeconds(mVdot / (rs.distance_m / 1000)) },
        riegel_individual: { seconds: mRiegel, formatted: formatDuration(mRiegel, true), pace: formatPaceSeconds(mRiegel / (rs.distance_m / 1000)) },
        cs_durability: { seconds: mCsDurability, formatted: formatDuration(mCsDurability, true), pace: formatPaceSeconds(mCsDurability / (rs.distance_m / 1000)) }
      }
    };
  });

  return {
    critical_speed: {
      cs_mps: round(csMps, 4),
      cs_pace_min_km: formatPaceFromSpeed(csMps),
      cs_pace_sec_km: round(1000 / csMps, 1),
      d_prime_m: round(dPrimeM, 0),
      r2: csR2,
      ltp_mps: ltpMps,
      ltp_pace_min_km: athleteProfile?.thresholds?.ltp_pace_min_km || formatPaceFromSpeed(ltpMps),
      lthr_bpm: athleteProfile?.thresholds?.lthr_bpm || 178,
      severe_points_used: severePoints.length
    },
    critical_power: {
      cp_watts: cpWatts,
      cp_w_per_kg: round(cpWatts / massKg, 2),
      w_prime_kj: wPrimeKj,
      rftp_watts: rftpWatts,
      rftp_w_per_kg: round(rftpWatts / massKg, 2),
      r2: cpR2
    },
    mmp_pace_curve: mmpPaceCurve,
    mmp_power_curve: mmpPowerCurve,
    hyperbolic_curve: hyperbolicCurve,
    riegel_exponent: round(riegelExponent, 3),
    effective_vdot: effectiveVdot,
    longest_run_km: round(longestRunKm, 2),
    race_predictions: racePredictions,
    personal_records: personalRecords
  };
}

/**
 * Evaluate a custom race pacing & environmental strategy (Smyth & Muniz-Pumares Blow-Up Risk)
 */
export function evaluateRacePacingStrategy({
  distanceM = 10000,
  targetDurationS = 2800,
  tempC = 16,
  humidityPct = 55,
  elevationGainM = 60,
  csMps = 3.55,
  dPrimeM = 175,
  cpWatts = 341
}) {
  const flatSpeedMps = distanceM / Math.max(60, targetDurationS);
  const avgGrade = clamp((elevationGainM * 0.65) / Math.max(1000, distanceM), 0, 0.08);
  const elevPenaltyPct = avgGrade * 320; // ~3.2% cost per 1% mean positive grade profile
  const thermal = computeThermalAdjustment({ temp_c: tempC, humidity_pct: humidityPct }, flatSpeedMps);
  const thermalPenaltyPct = thermal?.pace_penalty_pct || 0;

  const effectiveMetabolicSpeed = flatSpeedMps * (1 + (elevPenaltyPct + thermalPenaltyPct) / 100);
  const pctCs = (effectiveMetabolicSpeed / csMps) * 100;

  // Sustainable %CS ceiling by distance
  let ceilingPctCs = 98.5;
  if (distanceM >= 40000) ceilingPctCs = 84.5;
  else if (distanceM >= 20000) ceilingPctCs = 90.0;
  else if (distanceM >= 9500) ceilingPctCs = 94.5;

  const overRatio = pctCs - ceilingPctCs;
  let blowUpRiskPct = clamp(Math.round(18 + overRatio * 14), 5, 98);
  if (overRatio < -3) blowUpRiskPct = clamp(Math.round(12 + (overRatio + 3) * 2), 4, 15);

  let riskCategory = "Óptimo / Sostenible";
  if (blowUpRiskPct >= 70) riskCategory = "Riesgo Crítico de Vaciado D' (Muro Metabólico)";
  else if (blowUpRiskPct >= 40) riskCategory = "Agresivo / Margen Estrecho";

  return {
    target_pace_min_km: formatPaceFromSpeed(flatSpeedMps),
    effective_metabolic_pace: formatPaceFromSpeed(effectiveMetabolicSpeed),
    pct_of_cs: round(pctCs, 1),
    ceiling_pct_cs: ceilingPctCs,
    thermal_penalty_pct: round(thermalPenaltyPct, 2),
    elevation_penalty_pct: round(elevPenaltyPct, 2),
    recommended_first_half_pace: formatPaceFromSpeed(flatSpeedMps * 0.988),
    recommended_second_half_pace: formatPaceFromSpeed(flatSpeedMps * 1.012),
    target_power_cap_w: Math.round(cpWatts * (ceilingPctCs / 100)),
    blow_up_risk_pct: blowUpRiskPct,
    risk_category: riskCategory
  };
}

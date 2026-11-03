/**
 * Garmin Running Lab v2.0 — Autonomic Nervous System (lnRMSSD, CV, SWC, 4-Quadrant Phase Plane)
 * & Circadian Sleep Intelligence (5-min Vagal Slope, SRI, 14d Sleep Debt) (SPEC-02 Module B)
 */

import { clamp, round, mean, stdDev, linearRegression } from "./math-utils.mjs";

/**
 * Compute Overnight 5-min HRV Recovery Kinetics (slope in ms/hour across sleep)
 */
export function analyzeOvernightHrvKinetics(hrvCurve = []) {
  if (!Array.isArray(hrvCurve) || hrvCurve.length < 8) {
    return null;
  }
  const xsHours = hrvCurve.map((p) => (Number(p.offset_min) || 0) / 60.0);
  const ysMs = hrvCurve.map((p) => Number(p.hrv_ms) || 0).filter((v) => v > 0);
  if (ysMs.length < 8) return null;

  const reg = linearRegression(xsHours.slice(0, ysMs.length), ysMs);
  const half = Math.floor(ysMs.length / 2);
  const firstHalfMean = mean(ysMs.slice(0, half));
  const secondHalfMean = mean(ysMs.slice(half));

  let kineticsStatus = "Estable";
  if (reg.slope >= 1.8) {
    kineticsStatus = "Restauración Vagal Progresiva Óptima (+pendiente nocturna)";
  } else if (reg.slope <= -2.0) {
    kineticsStatus = "Caída Vagal Tardía (Posible sueño fragmentado o estrés REM)";
  } else if (firstHalfMean < secondHalfMean * 0.88) {
    kineticsStatus = "Inicio Suprimido con Rebote Matutino (Digestión/carga tardía superada)";
  }

  return {
    samples_count: ysMs.length,
    slope_ms_per_hour: round(reg.slope, 2),
    r: reg.r,
    first_half_avg_ms: round(firstHalfMean, 1),
    second_half_avg_ms: round(secondHalfMean, 1),
    min_5m_ms: round(Math.min(...ysMs), 1),
    max_5m_ms: round(Math.max(...ysMs), 1),
    kinetics_status: kineticsStatus
  };
}

/**
 * Compute Sleep Regularity Index proxy (SRI, Windred et al., 2024) from bedtime/waketime timestamps
 */
function extractClockHourFromLocalEpoch(epochMs) {
  if (!epochMs || !Number.isFinite(Number(epochMs))) return null;
  const d = new Date(Number(epochMs));
  let h = d.getUTCHours() + d.getUTCMinutes() / 60.0;
  // Unwrap bedtime around midnight (e.g. 23:30 -> -0.5, 01:00 -> +1.0)
  if (h > 16) h -= 24;
  return h;
}

/**
 * Enrich longitudinal daily health records with Plews/Nuuttila HRV metrics,
 * 4-Quadrant Autonomic Phase Plane, 14-day Sleep Debt, and Circadian SRI.
 */
export function buildAutonomicAndSleepSeries(dailyRecords = [], pmcByDate = new Map()) {
  const sorted = [...dailyRecords].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const out = [];

  for (let i = 0; i < sorted.length; i++) {
    const rec = sorted[i];
    const hrvMs = Number(rec.hrv?.last_night_avg_ms ?? rec.hrv_avg_ms) || null;
    const lnRmssd = hrvMs && hrvMs > 5 ? Math.log(hrvMs) : null;
    const rhrBpm = Number(rec.rhr?.resting_hr_bpm ?? rec.rhr_bpm) || null;

    // 7-day rolling window for lnRMSSD mean & CV (Plews "Variation in Variability")
    const win7 = sorted
      .slice(Math.max(0, i - 6), i + 1)
      .map((r) => Number(r.hrv?.last_night_avg_ms ?? r.hrv_avg_ms))
      .filter((v) => v > 5)
      .map((v) => Math.log(v));

    const lnRmssd7dMean = mean(win7);
    const lnRmssd7dSd = stdDev(win7);
    const lnRmssdCvPct = lnRmssd7dMean && lnRmssd7dMean > 0 ? (lnRmssd7dSd / lnRmssd7dMean) * 100 : null;

    // 28-day baseline window for Smallest Worthwhile Change (SWC = +/- 0.5 * SD) & Z-scores
    const win28Hrv = sorted
      .slice(Math.max(0, i - 27), i + 1)
      .map((r) => Number(r.hrv?.last_night_avg_ms ?? r.hrv_avg_ms))
      .filter((v) => v > 5)
      .map((v) => Math.log(v));

    const muLn28 = mean(win28Hrv) ?? lnRmssd ?? Math.log(88);
    const sdLn28 = Math.max(0.05, stdDev(win28Hrv) || 0.11);
    const swcLowLn = muLn28 - 0.5 * sdLn28;
    const swcHighLn = muLn28 + 0.5 * sdLn28;
    const swcLowMs = Math.exp(swcLowLn);
    const swcHighMs = Math.exp(swcHighLn);
    const zHrv = lnRmssd !== null ? (lnRmssd - muLn28) / sdLn28 : 0;

    // RHR 28-day Z-score
    const win28Rhr = sorted
      .slice(Math.max(0, i - 27), i + 1)
      .map((r) => Number(r.rhr?.resting_hr_bpm ?? r.rhr_bpm))
      .filter((v) => v > 25);

    const muRhr28 = mean(win28Rhr) ?? rhrBpm ?? 44.5;
    const sdRhr28 = Math.max(1.0, stdDev(win28Rhr) || 1.8);
    const zRhr = rhrBpm !== null ? (rhrBpm - muRhr28) / sdRhr28 : 0;

    // 4-Quadrant Autonomic Phase Plane (Plews / Le Meur / Buchheit)
    const pmcDay = pmcByDate.get(rec.date);
    const highFatigue = (pmcDay?.atl || 0) > (pmcDay?.ctl || 25) * 1.15;

    let ansQuadrant = "Q1_OPTIMAL";
    let ansLabel = "Asimilación Parasimpática Óptima";
    if (zHrv > 0.75 && zRhr < -0.65 && (highFatigue || (lnRmssdCvPct !== null && lnRmssdCvPct < 1.2))) {
      ansQuadrant = "Q3_PARASYMPATHETIC_SATURATION";
      ansLabel = "Hiperactividad Vagal / Posible Sobrecarga Funcional (FOR)";
    } else if (zHrv < -0.55 && zRhr > 0.55) {
      ansQuadrant = "Q2_SYMPATHETIC_STRESS";
      ansLabel = "Estrés Simpático Agudo / Alerta Inmunológica";
    } else if (zHrv < -0.5) {
      ansQuadrant = "Q4_ACCUMULATED_FATIGUE";
      ansLabel = "Fatiga Autonómica Acumulada / Recuperación Incompleta";
    } else {
      ansQuadrant = "Q1_OPTIMAL";
      ansLabel = "Equilibrio Autonómico Óptimo (Homeostasis)";
    }

    // 14-day exponentially weighted Sleep Debt
    let weightedSleepDebtH = 0;
    for (let k = Math.max(0, i - 13); k <= i; k++) {
      const r = sorted[k];
      const sleptH = (Number(r.sleep?.duration_hours ?? r.sleep_hours) || 7.6) + ((Number(r.sleep?.nap_minutes) || 0) / 60.0);
      const needH = r.sleep?.sleep_need_minutes ? Number(r.sleep.sleep_need_minutes) / 60.0 : 8.0;
      const deficit = needH - sleptH; // positive = debt, negative = surplus payback
      const decay = 0.85 ** (i - k);
      weightedSleepDebtH += deficit * decay;
    }
    weightedSleepDebtH = Math.max(0, weightedSleepDebtH);

    // Circadian Sleep Regularity Index (SRI, 10-day window of mid-sleep hours)
    const midSleepHours = [];
    const bedHours = [];
    const wakeHours = [];
    for (let k = Math.max(0, i - 9); k <= i; k++) {
      const sl = sorted[k].sleep;
      const bh = extractClockHourFromLocalEpoch(sl?.bedtime_timestamp_local);
      const wh = extractClockHourFromLocalEpoch(sl?.waketime_timestamp_local);
      if (bh !== null && wh !== null) {
        const wakeUnwrapped = wh < bh ? wh + 24 : wh;
        bedHours.push(bh);
        wakeHours.push(wakeUnwrapped);
        midSleepHours.push((bh + wakeUnwrapped) / 2.0);
      }
    }
    const midSd = midSleepHours.length >= 3 ? stdDev(midSleepHours) : null;
    const sriScore = midSd !== null ? round(clamp(100 - 22 * midSd, 35, 99), 0) : null;

    // Overnight 5-min HRV slope
    const nightKinetics = analyzeOvernightHrvKinetics(rec.sleep_kinetics?.hrv_5min_curve || []);

    const sleepHours = Number(rec.sleep?.duration_hours ?? rec.sleep_hours) || 0;
    const deepMin = Number(rec.sleep?.deep_minutes ?? rec.deep_sleep_min) || 0;
    const remMin = Number(rec.sleep?.rem_minutes ?? rec.rem_sleep_min) || 0;
    const lightMin = rec.sleep?.light_minutes ?? Math.max(0, Math.round(sleepHours * 60 - deepMin - remMin));
    const restorativeRatioPct = sleepHours > 0 ? round(((deepMin + remMin) / (sleepHours * 60)) * 100, 1) : null;

    out.push({
      date: rec.date,
      readiness_score: Number(rec.readiness?.score ?? rec.readiness_score) || null,
      recovery_time_hours: Number(rec.readiness?.recovery_time_hours) || 0,
      hrv_avg_ms: hrvMs,
      hrv_5min_high_ms: rec.hrv?.last_night_5min_high_ms ?? null,
      hrv_status: rec.hrv?.status ?? rec.hrv_status ?? "BALANCED",
      ln_rmssd: round(lnRmssd, 3),
      ln_rmssd_7d_mean: round(lnRmssd7dMean, 3),
      hrv_7d_mean_ms: lnRmssd7dMean ? round(Math.exp(lnRmssd7dMean), 1) : null,
      ln_rmssd_cv_7d_pct: round(lnRmssdCvPct, 2),
      swc_low_ln: round(swcLowLn, 3),
      swc_high_ln: round(swcHighLn, 3),
      swc_low_ms: round(swcLowMs, 1),
      swc_high_ms: round(swcHighMs, 1),
      garmin_baseline_low_ms: rec.hrv?.baseline_low ?? 80,
      garmin_baseline_high_ms: rec.hrv?.baseline_high ?? 108,
      hrv_z_score: round(zHrv, 2),
      rhr_bpm: rhrBpm,
      rhr_baseline_28d: round(muRhr28, 1),
      rhr_delta: round(rhrBpm !== null ? rhrBpm - muRhr28 : 0, 1),
      rhr_z_score: round(zRhr, 2),
      ans_quadrant: ansQuadrant,
      ans_label: ansLabel,
      sleep_score: Number(rec.sleep?.score ?? rec.sleep_score) || null,
      sleep_hours: round(sleepHours, 2),
      deep_sleep_min: deepMin,
      rem_sleep_min: remMin,
      light_sleep_min: lightMin,
      awake_min: Number(rec.sleep?.awake_minutes) || 0,
      nap_min: Number(rec.sleep?.nap_minutes) || 0,
      restorative_sleep_pct: restorativeRatioPct,
      sleep_debt_14d_h: round(weightedSleepDebtH, 2),
      sri_score: sriScore,
      overnight_hrv_slope: nightKinetics?.slope_ms_per_hour ?? null,
      overnight_kinetics: nightKinetics,
      body_battery: Number(rec.body_battery?.morning_level ?? rec.body_battery) || null,
      body_battery_recharge: Number(rec.body_battery?.overnight_recharge) || null,
      body_battery_drain: Number(rec.body_battery?.daily_drain) || null,
      stress_avg: rec.stress?.avg_stress ?? null,
      stress_high_min: rec.stress?.high_minutes ?? null,
      respiration_sleep_brpm: rec.respiration?.avg_sleep_brpm ?? rec.sleep?.avg_respiration ?? null,
      spo2_avg_pct: rec.sleep?.avg_spo2 ?? null,
      steps: rec.steps_neat?.total_steps ?? null,
      active_calories: rec.steps_neat?.active_calories ?? null,
      vo2_max: Number(rec.running_fitness?.vo2_max ?? rec.vo2_max) || null,
      traffic_light: rec.coaching_decision?.traffic_light ?? rec.traffic_light ?? "VERDE",
      ctl: pmcDay?.ctl ?? null,
      atl: pmcDay?.atl ?? null,
      tsb: pmcDay?.tsb ?? null,
      acwr: pmcDay?.acwr_uncoupled ?? null
    });
  }

  return out;
}

/**
 * Garmin Running Lab v2.0 — Internal/External Load, True Banister PMC,
 * Uncoupled EWMA ACWR, Foster Monotony/Strain, Treff Polarization Index & Multisport Composite PMC
 * (SPEC-02 Module A & E.2 and Multisport Platform Spec)
 */

import { clamp, round, mean, stdDev, generateDateSeries } from "./math-utils.mjs";
import { classifySport } from "./multisport.mjs";

/**
 * Detect activity discipline helper
 */
export function detectActivityDiscipline(activity) {
  if (activity?.discipline) return activity.discipline;
  return classifySport(activity?.activity_type);
}

/**
 * Compute multi-metric physiological load for a single activity across running, cycling, swimming, and strength.
 */
export function computeActivityLoads(activity, athleteProfile = null) {
  const durSec = Number(activity.duration_seconds) || (Number(activity.duration_min) * 60) || 0;
  const durMin = durSec / 60.0;
  const gender = athleteProfile?.gender || "MALE";
  const maxHr = athleteProfile?.thresholds?.max_hr_bpm || 199;
  const restHr = athleteProfile?.thresholds?.resting_hr_bpm || 45;
  const ltpMps = athleteProfile?.thresholds?.ltp_speed_mps || 3.5833;
  const rftpWatts = athleteProfile?.thresholds?.rftp_watts || 352;
  const cyclingFtp = athleteProfile?.cycling?.ftp_watts || athleteProfile?.thresholds?.cycling_ftp_watts || 250;
  const swimmingCssMps = athleteProfile?.swimming?.css_mps ||
    athleteProfile?.thresholds?.swimming_css_mps ||
    (athleteProfile?.swimming?.css_sec_100m ? 100 / athleteProfile.swimming.css_sec_100m : 1.136);

  const discipline = detectActivityDiscipline(activity);
  activity.discipline = discipline;

  // 1. Banister Exponential TRIMP (heart rate based, valid across disciplines)
  let banisterTrimp = 0;
  const k1 = gender === "FEMALE" ? 0.86 : 0.64;
  const k2 = gender === "FEMALE" ? 1.67 : 1.92;
  const avgHr = Number(activity.avg_heart_rate) || 0;
  if (durMin > 0 && avgHr > restHr) {
    const dHr = clamp((avgHr - restHr) / Math.max(40, maxHr - restHr), 0, 1.08);
    banisterTrimp = durMin * dHr * k1 * Math.exp(k2 * dHr);
  }

  // 2. Lucia 3-Zone Physiological TRIMP (luTRIMP)
  let luciaTrimp = 0;
  if (Array.isArray(activity.hr_zones) && activity.hr_zones.length > 0) {
    let zLowMin = 0;
    let zModMin = 0;
    let zHighMin = 0;
    for (const z of activity.hr_zones) {
      const m = (Number(z.seconds_in_zone) || 0) / 60.0;
      if (z.zone_number <= 2) zLowMin += m;
      else if (z.zone_number <= 4) zModMin += m;
      else zHighMin += m;
    }
    luciaTrimp = 1 * zLowMin + 2 * zModMin + 3 * zHighMin;
  } else if (durMin > 0) {
    luciaTrimp = durMin * 1.4;
  }

  // Common fallbacks
  const garminLoad = activity.physiological_impact?.garmin_training_load ?? activity.garmin_training_load ?? null;
  const rpe = activity.physiological_impact?.workout_rpe ?? null;
  const sRpeLoad = rpe && durMin > 0 ? durMin * rpe : null;

  // Discipline-specific calculations
  if (discipline === "running") {
    // Power Running Stress Score (RSS_Power)
    let powerRss = null;
    const np = Number(activity.normalised_power) || Number(activity.avg_power) || 0;
    if (durSec > 0 && np > 50 && rftpWatts > 100) {
      const ifPower = np / rftpWatts;
      powerRss = (durSec / 36.0) * (ifPower ** 2);
    }

    // Grade-Adjusted Pace rTSS
    let rTss = null;
    const gapSpd = Number(activity.avg_gap_speed_mps) || Number(activity.avg_speed_mps) || 0;
    if (durSec > 0 && gapSpd > 0.8 && ltpMps > 1.5) {
      const ifPace = gapSpd / ltpMps;
      rTss = (durSec / 36.0) * (ifPace ** 2);
    }

    const runImpulse = powerRss ?? rTss ?? (banisterTrimp > 0 ? banisterTrimp * 0.92 : (garminLoad ? garminLoad * 0.65 : durMin * 0.8));

    return {
      discipline: "running",
      banister_trimp: round(banisterTrimp, 1),
      lucia_trimp: round(luciaTrimp, 1),
      power_rss: round(powerRss, 1),
      r_tss: round(runImpulse, 1),
      c_tss: null,
      s_tss: null,
      garmin_epoc_load: round(garminLoad, 1),
      session_rpe_load: round(sRpeLoad, 0),
      unified_tss: round(runImpulse, 1)
    };
  }

  if (discipline === "cycling") {
    // Cycling cTSS from power
    let cTss = null;
    const npBike = Number(activity.normalised_power) || Number(activity.avg_power) || 0;
    if (durSec > 0 && npBike > 30 && cyclingFtp > 50) {
      const ifPower = npBike / cyclingFtp;
      cTss = (durSec / 36.0) * (ifPower ** 2);
    }

    // hrTSS fallback when cycling power is absent
    const bikeImpulse = cTss ?? (banisterTrimp > 0 ? banisterTrimp * 0.92 : (garminLoad ? garminLoad * 0.65 : durMin * 0.7));

    return {
      discipline: "cycling",
      banister_trimp: round(banisterTrimp, 1),
      lucia_trimp: round(luciaTrimp, 1),
      power_rss: null,
      r_tss: null,
      c_tss: round(bikeImpulse, 1),
      s_tss: null,
      garmin_epoc_load: round(garminLoad, 1),
      session_rpe_load: round(sRpeLoad, 0),
      unified_tss: round(bikeImpulse, 1)
    };
  }

  if (discipline === "swimming") {
    // Swimming sTSS from hydrodynamic cubic velocity model
    let sTss = null;
    const swimSpd = Number(activity.avg_speed_mps) || (activity.distance_meters && durSec > 0 ? activity.distance_meters / durSec : 0);
    if (durSec > 0 && swimSpd > 0.2 && swimmingCssMps > 0) {
      const ifSwim = swimSpd / swimmingCssMps;
      sTss = (durSec / 36.0) * (ifSwim ** 3);
    }

    const swimImpulse = sTss ?? (banisterTrimp > 0 ? banisterTrimp * 0.92 : (garminLoad ? garminLoad * 0.65 : durMin * 0.8));

    return {
      discipline: "swimming",
      banister_trimp: round(banisterTrimp, 1),
      lucia_trimp: round(luciaTrimp, 1),
      power_rss: null,
      r_tss: null,
      c_tss: null,
      s_tss: round(swimImpulse, 1),
      garmin_epoc_load: round(garminLoad, 1),
      session_rpe_load: round(sRpeLoad, 0),
      unified_tss: round(swimImpulse, 1)
    };
  }

  // Strength / Transition / Other
  const otherImpulse = garminLoad ? garminLoad * 0.65 : (banisterTrimp > 0 ? banisterTrimp * 0.92 : (sRpeLoad ? sRpeLoad * 0.8 : durMin * 0.7));
  return {
    discipline,
    banister_trimp: round(banisterTrimp, 1),
    lucia_trimp: round(luciaTrimp, 1),
    power_rss: null,
    r_tss: null,
    c_tss: null,
    s_tss: null,
    garmin_epoc_load: round(garminLoad, 1),
    session_rpe_load: round(sRpeLoad, 0),
    unified_tss: round(otherImpulse, 1)
  };
}

/**
 * Compute True Continuous Composite Banister Impulse-Response PMC across all calendar days
 * Aggregates multi-session daily stress TL_d = rTSS + cTSS + sTSS + other
 * Decoupled parallel EWMA tracking for impact_ctl (running) and non_impact_ctl (bike + swim).
 */
export function buildTruePmcSeries(activities, dailyRecords = [], athleteProfile = null, todayStr = null) {
  const today = todayStr || new Date().toISOString().slice(0, 10);

  // Aggregate true daily impulse by date from activities
  const loadByDate = new Map();
  let earliestActDate = today;

  for (const act of activities) {
    const dStr = String(act.start_time || "").slice(0, 10);
    if (!dStr || dStr.length !== 10) continue;
    if (dStr < earliestActDate) earliestActDate = dStr;

    const loads = act.loads || computeActivityLoads(act, athleteProfile);
    const disc = loads.discipline || act.discipline || detectActivityDiscipline(act);

    const prev = loadByDate.get(dStr) || {
      tss: 0,
      trimp: 0,
      garmin_epoc: 0,
      distance_km: 0,
      duration_min: 0,
      running_tss: 0,
      cycling_tss: 0,
      swimming_tss: 0,
      running_km: 0,
      cycling_km: 0,
      swimming_km: 0,
      activities_count: 0,
      activity_names: []
    };

    const actTss = Number(loads.unified_tss) || 0;
    prev.tss += actTss;
    prev.trimp += Number(loads.banister_trimp) || 0;
    prev.garmin_epoc += Number(loads.garmin_epoc_load) || 0;

    const distKm = Number(act.distance_km ?? (act.distance_meters ? act.distance_meters / 1000 : 0)) || 0;
    const durMin = Number(act.duration_min ?? (act.duration_seconds ? act.duration_seconds / 60 : 0)) || 0;

    prev.distance_km += distKm;
    prev.duration_min += durMin;

    if (disc === "running") {
      prev.running_tss += Number(loads.r_tss ?? actTss) || 0;
      prev.running_km += distKm;
    } else if (disc === "cycling") {
      prev.cycling_tss += Number(loads.c_tss ?? actTss) || 0;
      prev.cycling_km += distKm;
    } else if (disc === "swimming") {
      prev.swimming_tss += Number(loads.s_tss ?? actTss) || 0;
      prev.swimming_km += distKm;
    }

    prev.activities_count += 1;
    prev.activity_names.push(act.name || (disc ? `${disc} session` : "Entrenamiento"));
    loadByDate.set(dStr, prev);
  }

  const dailyByDate = new Map();
  for (const rec of dailyRecords) {
    if (rec.date) {
      dailyByDate.set(rec.date, rec);
      if (rec.date < earliestActDate) earliestActDate = rec.date;
    }
  }

  const allDates = generateDateSeries(earliestActDate, today);
  const alphaCtl = 1 - Math.exp(-1 / 42);
  const alphaAtl = 1 - Math.exp(-1 / 7);

  // Seed initial CTL with modest baseline (22.0 TSS/day = 18.0 impact + 4.0 non-impact)
  let ctl = 22.0;
  let atl = 22.0;
  let impactCtl = 18.0;
  let nonImpactCtl = 4.0;
  const series = [];

  for (let i = 0; i < allDates.length; i++) {
    const date = allDates[i];
    const dayAct = loadByDate.get(date);
    const dailyLoad = dayAct ? dayAct.tss : 0;
    const dailyRunningTss = dayAct ? dayAct.running_tss : 0;
    const dailyNonImpactTss = dayAct ? (dayAct.cycling_tss + dayAct.swimming_tss) : 0;

    // Morning TSB is yesterday's CTL - yesterday's ATL (freshness entering today)
    const morningTsb = ctl - atl;

    ctl = ctl + (dailyLoad - ctl) * alphaCtl;
    atl = atl + (dailyLoad - atl) * alphaAtl;
    impactCtl = impactCtl + (dailyRunningTss - impactCtl) * alphaCtl;
    nonImpactCtl = nonImpactCtl + (dailyNonImpactTss - nonImpactCtl) * alphaCtl;
    const endOfDayTsb = ctl - atl;

    // Uncoupled ACWR (Impellizzeri / Lolli: [d-6..d] mean vs prior uncoupled [d-27..d-7] mean)
    const acuteSlice = [];
    for (let k = Math.max(0, i - 6); k <= i; k++) {
      acuteSlice.push(loadByDate.get(allDates[k])?.tss || 0);
    }
    const priorChronicSlice = [];
    for (let k = Math.max(0, i - 27); k <= Math.max(0, i - 7); k++) {
      priorChronicSlice.push(loadByDate.get(allDates[k])?.tss || 0);
    }

    const acuteMean7d = mean(acuteSlice) || 0;
    const uncoupledChronicMean = Math.max(8, mean(priorChronicSlice) || ctl);
    const uncoupledAcwr = acuteMean7d / uncoupledChronicMean;
    const ewmaAcwr = atl / Math.max(8, ctl);

    // Foster's Training Monotony & Strain (7d window)
    const sd7d = stdDev(acuteSlice);
    const weeklyLoadSum = acuteSlice.reduce((a, b) => a + b, 0);
    const monotony = acuteMean7d > 0 ? acuteMean7d / Math.max(sd7d, 6.0) : 0;
    const strain = weeklyLoadSum * monotony;

    const ctl7dAgo = i >= 7 ? series[i - 7].ctl : ctl;
    const rampRate7d = ctl - ctl7dAgo;

    const dRec = dailyByDate.get(date);

    series.push({
      date,
      daily_tss: round(dailyLoad, 1),
      daily_trimp: round(dayAct?.trimp || 0, 1),
      distance_km: round(dayAct?.distance_km || 0, 2),
      duration_min: round(dayAct?.duration_min || 0, 1),
      activities_count: dayAct?.activities_count || 0,
      activity_names: dayAct?.activity_names || [],
      ctl: round(ctl, 1),
      atl: round(atl, 1),
      tsb: round(morningTsb, 1),
      tsb_eod: round(endOfDayTsb, 1),
      ramp_rate_7d: round(rampRate7d, 1),
      acwr_uncoupled: round(uncoupledAcwr, 2),
      acwr_ewma: round(ewmaAcwr, 2),
      foster_monotony: round(monotony, 2),
      foster_strain: round(strain, 0),
      weekly_tss_7d: round(weeklyLoadSum, 0),
      garmin_acute_load: dRec?.training_load?.acute_load ?? dRec?.acute_load ?? null,
      garmin_chronic_load: dRec?.training_load?.chronic_load ?? dRec?.chronic_load ?? null,
      running_tss: round(dayAct?.running_tss || 0, 1),
      cycling_tss: round(dayAct?.cycling_tss || 0, 1),
      swimming_tss: round(dayAct?.swimming_tss || 0, 1),
      running_km: round(dayAct?.running_km || 0, 2),
      cycling_km: round(dayAct?.cycling_km || 0, 2),
      swimming_km: round(dayAct?.swimming_km || 0, 2),
      impact_ctl: round(impactCtl, 1),
      non_impact_ctl: round(nonImpactCtl, 1)
    });
  }

  return series;
}

/**
 * Simulate 14 days forward of PMC under 3 scenarios: Taper, Maintenance, Build.
 */
export function simulateFuturePmc(pmcSeries, daysForward = 14) {
  if (!pmcSeries || pmcSeries.length === 0) return null;
  const last = pmcSeries[pmcSeries.length - 1];
  const baseDate = new Date(`${last.date}T00:00:00Z`);
  const alphaCtl = 1 - Math.exp(-1 / 42);
  const alphaAtl = 1 - Math.exp(-1 / 7);

  const scenarios = {
    taper: [0, 22, 0, 18, 0, 28, 0, 15, 0, 20, 0, 12, 0, 0], // Race taper
    maintain: [0, 38, 0, 42, 0, 55, 25, 0, 38, 0, 45, 0, 58, 20],
    build: [0, 48, 30, 55, 0, 75, 30, 0, 52, 32, 60, 0, 82, 30]
  };

  const result = {};
  for (const [key, pattern] of Object.entries(scenarios)) {
    let ctl = last.ctl;
    let atl = last.atl;
    const pts = [];
    for (let d = 1; d <= daysForward; d++) {
      const dt = new Date(baseDate.getTime() + d * 86400000).toISOString().slice(0, 10);
      const load = pattern[(d - 1) % pattern.length];
      const tsb = ctl - atl;
      ctl = ctl + (load - ctl) * alphaCtl;
      atl = atl + (load - atl) * alphaAtl;
      pts.push({
        date: dt,
        projected_tss: load,
        ctl: round(ctl, 1),
        atl: round(atl, 1),
        tsb: round(tsb, 1)
      });
    }
    result[key] = pts;
  }
  return result;
}

/**
 * Treff et al. (2019) Polarization Index & 3-Zone Physiological TID across windows
 */
export function computeIntensityDistribution(detailedActivities, windowDays = null, refDateStr = null) {
  const refTime = refDateStr ? new Date(`${refDateStr}T23:59:59Z`).getTime() : Date.now();
  const cutoffTime = windowDays ? refTime - windowDays * 86400000 : 0;

  let z1Sec = 0; // Garmin Z1+Z2 (< LT1)
  let z2Sec = 0; // Garmin Z3 (Heavy / Grey / Tempo)
  let z3Sec = 0; // Garmin Z4+Z5 (>= LT2 / Severe)
  const fiveZonesSec = [0, 0, 0, 0, 0];
  let sessionsCount = 0;

  for (const act of detailedActivities) {
    const tAct = new Date(String(act.start_time || "").replace(" ", "T")).getTime();
    if (windowDays && (!Number.isFinite(tAct) || tAct < cutoffTime || tAct > refTime)) continue;
    if (!Array.isArray(act.hr_zones) || act.hr_zones.length === 0) continue;

    sessionsCount++;
    for (const z of act.hr_zones) {
      const s = Number(z.seconds_in_zone) || 0;
      const zn = Number(z.zone_number) || 1;
      if (zn >= 1 && zn <= 5) fiveZonesSec[zn - 1] += s;
      if (zn <= 2) z1Sec += s;
      else if (zn === 3) z2Sec += s;
      else z3Sec += s;
    }
  }

  const totalSec = z1Sec + z2Sec + z3Sec;
  if (totalSec <= 0) {
    return {
      window_days: windowDays,
      sessions_count: 0,
      total_hours: 0,
      pctLow: 80,
      pctMid: 10,
      pctHigh: 10,
      five_zones_pct: [40, 40, 10, 7, 3],
      polarization_index: 2.0,
      tid_classification: "Sin Datos en Ventana",
      isPolarized: true
    };
  }

  const p1 = z1Sec / totalSec;
  const p2 = z2Sec / totalSec;
  const p3 = z3Sec / totalSec;

  // Treff et al. (2019): PI = log10( p1 / (p2 * p3) ) for proportions p in [0, 1]
  let pi = 0;
  if (p3 >= 0.005) {
    const p2Reg = Math.max(p2, 0.01);
    pi = Math.log10(Math.max(0.01, p1) / (p2Reg * p3));
  }

  let classification = "Piramidal";
  if (p1 >= 0.88 && p3 < 0.03) {
    classification = "Base Aeróbica Pura";
  } else if (p1 > p3 && p3 > p2 && pi > 2.0) {
    classification = "Polarizado Élite (Seiler/Treff)";
  } else if (p1 >= 0.72 && pi > 1.85) {
    classification = "Cuasi-Polarizado";
  } else if (p2 > 0.25 && p2 > p3) {
    classification = "Orientado a Umbral / Tempo";
  } else if (p3 > 0.25) {
    classification = "Dominancia HIIT / Severa";
  } else {
    classification = "Piramidal (p1 > p2 > p3)";
  }

  return {
    window_days: windowDays,
    sessions_count: sessionsCount,
    total_hours: round(totalSec / 3600, 1),
    pctLow: round(p1 * 100, 1),
    pctMid: round(p2 * 100, 1),
    pctHigh: round(p3 * 100, 1),
    five_zones_pct: fiveZonesSec.map((s) => round((s / totalSec) * 100, 1)),
    polarization_index: round(pi, 2),
    tid_classification: classification,
    isPolarized: p1 >= 0.75
  };
}

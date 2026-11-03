/**
 * Garmin Running Lab v2.0 — Spring-Mass Biomechanics, Minetti GAP,
 * Thermal Adjustment & Work-Indexed Durability (SPEC-02 Modules C & D)
 */

import { clamp, round, mean, formatPaceFromSpeed, formatPaceSeconds } from "./math-utils.mjs";

const GRAVITY = 9.81;

/**
 * Minetti et al. (2002) polynomial energy cost of running on gradients (J / kg / m).
 * Flat ground Cr(0) = 3.6 J/kg/m.
 */
export function minettiEnergyCost(gradeFraction) {
  const i = clamp(Number(gradeFraction) || 0, -0.35, 0.35);
  return (
    155.4 * i ** 5 -
    30.4 * i ** 4 -
    43.3 * i ** 3 +
    46.3 * i ** 2 +
    19.5 * i +
    3.6
  );
}

export function computeGapSpeed(speedMps, gradeFraction) {
  if (!speedMps || speedMps <= 0) return null;
  const cr = minettiEnergyCost(gradeFraction);
  return speedMps * (cr / 3.6);
}

/**
 * Dew-Point & Temperature Metabolic Pace Adjustment (Magnus-Tetens + Hanson/Ely thermal model).
 */
export function computeThermalAdjustment(weather, baseSpeedMps) {
  if (!weather || weather.temp_c === null || weather.temp_c === undefined) {
    return null;
  }
  const tempC = Number(weather.temp_c);
  let dewC = weather.dew_point_c !== null && weather.dew_point_c !== undefined ? Number(weather.dew_point_c) : null;

  if (dewC === null && weather.humidity_pct !== null && weather.humidity_pct !== undefined) {
    const rh = clamp(Number(weather.humidity_pct), 5, 100);
    const a = 17.27;
    const b = 237.7;
    const alpha = (a * tempC) / (b + tempC) + Math.log(rh / 100);
    dewC = (b * alpha) / (a - alpha);
  }
  if (dewC === null) dewC = tempC - 8;

  const tempF = tempC * 1.8 + 32;
  const dewF = dewC * 1.8 + 32;
  const thermalSum = tempF + dewF;

  let penaltyPct = 0;
  let stressBand = "Óptimo / Fresco";
  if (thermalSum <= 100) {
    penaltyPct = 0;
    stressBand = "Condiciones Ideales (<15°C efectivo)";
  } else if (thermalSum <= 110) {
    penaltyPct = ((thermalSum - 100) / 10) * 0.5;
    stressBand = "Templado (Impacto mínimo)";
  } else if (thermalSum <= 120) {
    penaltyPct = 0.5 + ((thermalSum - 110) / 10) * 0.7;
    stressBand = "Cálido Moderado (+0.5–1.2% coste)";
  } else if (thermalSum <= 130) {
    penaltyPct = 1.2 + ((thermalSum - 120) / 10) * 1.0;
    stressBand = "Calor Notable (+1.2–2.2% deriva térmica)";
  } else if (thermalSum <= 140) {
    penaltyPct = 2.2 + ((thermalSum - 130) / 10) * 1.3;
    stressBand = "Estrés Térmico Alto (+2.2–3.5%)";
  } else if (thermalSum <= 155) {
    penaltyPct = 3.5 + ((thermalSum - 140) / 15) * 2.5;
    stressBand = "Estrés Térmico Severo (+3.5–6.0%)";
  } else {
    penaltyPct = clamp(6.0 + (thermalSum - 155) * 0.2, 6.0, 12.0);
    stressBand = "Calor Extremo (>6% penalización)";
  }

  // Cold penalty below 2°C
  if (tempC < 2) {
    penaltyPct += clamp((2 - tempC) * 0.15, 0, 1.5);
    stressBand = "Frío Intenso (Mayor coste neuromuscular)";
  }

  const idealEquivalentSpeed = baseSpeedMps ? baseSpeedMps * (1 + penaltyPct / 100) : null;

  return {
    temp_c: round(tempC, 1),
    dew_point_c: round(dewC, 1),
    humidity_pct: weather.humidity_pct ?? null,
    wind_speed_kmh: weather.wind_speed_kmh ?? null,
    thermal_sum_index: round(thermalSum, 0),
    pace_penalty_pct: round(penaltyPct, 2),
    stress_band: stressBand,
    ideal_12c_pace_min_km: idealEquivalentSpeed ? formatPaceFromSpeed(idealEquivalentSpeed) : null
  };
}

/**
 * Morin et al. (2005) Sine-Wave Spring-Mass Biomechanics from Garmin Running Dynamics.
 * Inputs:
 *  - speedMps (m/s)
 *  - cadenceSpm (total steps/min, e.g. 165)
 *  - gctMs (ground contact time in ms, e.g. 270)
 *  - massKg (athlete mass in kg, e.g. 70.9)
 *  - heightCm (athlete height in cm, e.g. 172 -> L0 = 0.53 * H)
 */
export function computeMorinSpringMass({
  speedMps,
  cadenceSpm,
  gctMs,
  massKg = 70.9,
  heightCm = 172.0,
  vertOscCm = null
}) {
  if (!speedMps || speedMps <= 0.8 || !cadenceSpm || cadenceSpm < 110 || !gctMs || gctMs < 120 || gctMs > 500) {
    return null;
  }

  const m = Number(massKg) || 70.9;
  const L0 = 0.53 * ((Number(heightCm) || 172.0) / 100.0);
  const tc = Number(gctMs) / 1000.0;
  const stepPeriodS = 60.0 / Number(cadenceSpm);

  // During slow jogging/race-walk transition, tc can approach stepPeriodS; clamp minimal aerial phase
  const tf = Math.max(stepPeriodS - tc, 0.015);
  const dutyFactorPct = (tc / (2.0 * (tc + tf))) * 100.0;

  // Peak Vertical Ground Reaction Force Fmax (Newtons)
  const fMaxN = m * GRAVITY * (Math.PI / 2.0) * (tf / tc + 1.0);
  const fMaxKn = fMaxN / 1000.0;
  const fMaxBw = fMaxN / (m * GRAVITY);

  // CoM vertical displacement during stance (Morin eq. 7)
  const deltaYcM = Math.max(0.025, (fMaxN * tc * tc) / (m * Math.PI * Math.PI) - (GRAVITY * tc * tc) / 8.0);
  const kVertKnM = (fMaxN / deltaYcM) / 1000.0;

  // Leg spring compression Delta L (Morin eq. 5)
  const halfStanceDist = (speedMps * tc) / 2.0;
  const radicand = Math.max(0.05, L0 * L0 - halfStanceDist * halfStanceDist);
  const deltaLM = Math.max(0.03, L0 - Math.sqrt(radicand) + deltaYcM);
  const kLegKnM = (fMaxN / deltaLM) / 1000.0;
  const kLegRel = (kLegKnM * 1000.0 * L0) / (m * GRAVITY); // Dimensionless leg stiffness

  let stiffnessLabel = "Equilibrada";
  if (kLegKnM >= 11.5) stiffnessLabel = "Alta Reactividad Elástica";
  else if (kLegKnM >= 9.0) stiffnessLabel = "Retorno Elástico Sólido";
  else stiffnessLabel = "Zancada Amortiguada / Baja Rigidez";

  return {
    flight_time_ms: round(tf * 1000, 1),
    duty_factor_pct: round(dutyFactorPct, 1),
    peak_vgrf_kn: round(fMaxKn, 2),
    peak_vgrf_bw: round(fMaxBw, 2),
    com_stance_excursion_cm: round(deltaYcM * 100, 2),
    garmin_vert_osc_cm: vertOscCm ? round(vertOscCm, 2) : null,
    k_vert_kn_m: round(kVertKnM, 2),
    leg_compression_cm: round(deltaLM * 100, 2),
    k_leg_kn_m: round(kLegKnM, 2),
    k_leg_dimensionless: round(kLegRel, 1),
    stiffness_rating: stiffnessLabel
  };
}

/**
 * Running Power & Effectiveness Metrics (Palladino / Barnes & Kilding)
 */
export function computeRunningPowerMetrics({ avgPower, normPower, speedMps, gapSpeedMps, massKg = 70.9, rftpWatts = 352 }) {
  if (!avgPower || avgPower <= 0 || !speedMps || speedMps <= 0) {
    return null;
  }
  const m = Number(massKg) || 70.9;
  const np = Number(normPower) || Number(avgPower);
  const wPerKg = avgPower / m;
  const npPerKg = np / m;
  const runningEffectiveness = speedMps / wPerKg; // (m/s) / (W/kg)
  const gapEffectiveness = gapSpeedMps ? gapSpeedMps / wPerKg : runningEffectiveness;
  const ecor = 1.0 / runningEffectiveness; // kJ / kg / km
  const vi = np / avgPower;
  const intensityFactor = rftpWatts > 0 ? np / rftpWatts : null;

  return {
    watts_per_kg: round(wPerKg, 2),
    np_watts_per_kg: round(npPerKg, 2),
    running_effectiveness: round(runningEffectiveness, 3),
    gap_effectiveness: round(gapEffectiveness, 3),
    ecor_kj_kg_km: round(ecor, 3),
    variability_index: round(vi, 3),
    intensity_factor: intensityFactor ? round(intensityFactor, 2) : null
  };
}

/**
 * Work-Indexed Physiological & Biomechanical Durability + Skiba D'_bal
 * (Maunder et al., 2021; Zanini et al., 2025)
 */
export function analyzeActivityDurability(activity, stream = null, athleteProfile = null) {
  const massKg = athleteProfile?.weight_kg || 70.9;
  const heightCm = athleteProfile?.height_cm || 172.0;
  const rftpWatts = athleteProfile?.thresholds?.rftp_watts || 352;

  const rd = activity.running_dynamics || {};
  const springMass = computeMorinSpringMass({
    speedMps: activity.avg_speed_mps,
    cadenceSpm: rd.avg_cadence_spm,
    gctMs: rd.avg_ground_contact_time_ms,
    massKg,
    heightCm,
    vertOscCm: rd.avg_vertical_oscillation_cm
  });

  const powerMetrics = computeRunningPowerMetrics({
    avgPower: activity.avg_power,
    normPower: activity.normalised_power,
    speedMps: activity.avg_speed_mps,
    gapSpeedMps: activity.avg_gap_speed_mps,
    massKg,
    rftpWatts
  });

  const thermal = computeThermalAdjustment(activity.weather, activity.avg_gap_speed_mps || activity.avg_speed_mps);

  // Efficiency Factors (overall)
  const effSpeed = activity.avg_gap_speed_mps || activity.avg_speed_mps;
  const efGap = effSpeed && activity.avg_heart_rate ? round((effSpeed * 60) / activity.avg_heart_rate, 3) : null;
  const efPower = activity.avg_power && activity.avg_heart_rate ? round(activity.avg_power / activity.avg_heart_rate, 3) : null;

  let decouplingGapPct = null;
  let decouplingPowerPct = null;
  let gctDriftPct = null;
  let kLegRetentionPct = null;
  let quartiles = [];

  // Path 1: High-resolution 1Hz stream analysis (excludes initial cardiac lag!)
  if (stream?.channels?.elapsed_s?.length >= 40) {
    const ch = stream.channels;
    const n = ch.elapsed_s.length;
    const totalDur = ch.elapsed_s[n - 1] || activity.duration_seconds || 0;
    // Exclude first 480s (8 min) if run >= 24 min, else first 18%
    const warmupCutoff = totalDur >= 1440 ? 480 : totalDur * 0.18;

    const validSamples = [];
    for (let i = 0; i < n; i++) {
      const t = ch.elapsed_s[i];
      const hr = ch.hr_bpm[i];
      const spd = ch.speed_mps[i];
      const gap = ch.gap_speed_mps?.[i] || spd;
      const pwr = ch.power_w?.[i];
      const cad = ch.cadence_spm?.[i];
      const gct = ch.gct_ms?.[i];
      const wkj = ch.work_kj?.[i];
      if (t !== null && t >= warmupCutoff && hr && hr > 90 && spd && spd > 1.2) {
        const sm = cad && gct ? computeMorinSpringMass({ speedMps: spd, cadenceSpm: cad, gctMs: gct, massKg, heightCm }) : null;
        validSamples.push({
          t,
          hr,
          spd,
          gap: gap || spd,
          pwr,
          cad,
          gct,
          wkj: wkj ?? (t * (activity.avg_power || 250)) / 1000,
          kLeg: sm?.k_leg_kn_m ?? null
        });
      }
    }

    if (validSamples.length >= 20) {
      const half = Math.floor(validSamples.length / 2);
      const h1 = validSamples.slice(0, half);
      const h2 = validSamples.slice(half);

      const efGap1 = mean(h1.map((s) => (s.gap * 60) / s.hr));
      const efGap2 = mean(h2.map((s) => (s.gap * 60) / s.hr));
      if (efGap1 && efGap2) {
        decouplingGapPct = round(((efGap1 - efGap2) / efGap1) * 100, 2);
      }

      const efPwr1 = mean(h1.filter((s) => s.pwr > 50).map((s) => s.pwr / s.hr));
      const efPwr2 = mean(h2.filter((s) => s.pwr > 50).map((s) => s.pwr / s.hr));
      if (efPwr1 && efPwr2) {
        decouplingPowerPct = round(((efPwr1 - efPwr2) / efPwr1) * 100, 2);
      }

      // 4 Work Quartiles (Q1..Q4) for Zanini/Maunder Durability Profile
      const qSize = Math.floor(validSamples.length / 4);
      if (qSize >= 5) {
        for (let q = 0; q < 4; q++) {
          const slice = q === 3 ? validSamples.slice(3 * qSize) : validSamples.slice(q * qSize, (q + 1) * qSize);
          const avgGap = mean(slice.map((s) => s.gap));
          const avgHr = mean(slice.map((s) => s.hr));
          const avgPwr = mean(slice.map((s) => s.pwr));
          const avgGct = mean(slice.map((s) => s.gct));
          const avgKLeg = mean(slice.map((s) => s.kLeg));
          const startKj = slice[0].wkj ?? 0;
          const endKj = slice[slice.length - 1].wkj ?? 0;

          quartiles.push({
            quartile: `Q${q + 1}`,
            work_range_kj: `${Math.round(startKj)}–${Math.round(endKj)} kJ`,
            work_mid_kj: round((startKj + endKj) / 2, 0),
            avg_gap_pace: formatPaceFromSpeed(avgGap),
            avg_hr_bpm: round(avgHr, 0),
            avg_power_w: round(avgPwr, 0),
            ef_gap: avgGap && avgHr ? round((avgGap * 60) / avgHr, 3) : null,
            ef_power: avgPwr && avgHr ? round(avgPwr / avgHr, 3) : null,
            avg_gct_ms: round(avgGct, 1),
            avg_k_leg_kn_m: round(avgKLeg, 2)
          });
        }

        if (quartiles[0].avg_gct_ms && quartiles[3].avg_gct_ms) {
          gctDriftPct = round(((quartiles[3].avg_gct_ms - quartiles[0].avg_gct_ms) / quartiles[0].avg_gct_ms) * 100, 2);
        }
        if (quartiles[0].avg_k_leg_kn_m && quartiles[3].avg_k_leg_kn_m) {
          kLegRetentionPct = round((quartiles[3].avg_k_leg_kn_m / quartiles[0].avg_k_leg_kn_m) * 100, 1);
        }
      }
    }
  }

  // Path 2: Fallback to GAP-adjusted splits (fixes v1's elevation blindness!)
  if (decouplingGapPct === null && Array.isArray(activity.splits) && activity.splits.length >= 2) {
    const enrichedSplits = activity.splits
      .filter((s) => s.distance_meters >= 300 && s.avg_speed_mps > 0 && s.avg_heart_rate > 80)
      .map((s) => {
        const netElev = (s.elevation_gain_meters || 0) - (s.elevation_loss_meters || 0);
        const grade = s.distance_meters > 0 ? netElev / s.distance_meters : 0;
        const gapSpd = s.avg_gap_speed_mps || computeGapSpeed(s.avg_speed_mps, grade);
        return { ...s, gapSpd };
      });

    if (enrichedSplits.length >= 2) {
      const mid = Math.floor(enrichedSplits.length / 2);
      const s1 = enrichedSplits.slice(0, mid);
      const s2 = enrichedSplits.slice(mid);
      const r1 = mean(s1.map((s) => (s.gapSpd * 60) / s.avg_heart_rate));
      const r2 = mean(s2.map((s) => (s.gapSpd * 60) / s.avg_heart_rate));
      if (r1 && r2) {
        decouplingGapPct = round(((r1 - r2) / r1) * 100, 2);
      }
    }
  }

  // Decoupling interpretation
  let decouplingStatus = "Datos insuficientes (<2 splits)";
  let decouplingBand = "NEUTRAL";
  if (decouplingGapPct !== null) {
    if (decouplingGapPct < 0) {
      decouplingStatus = "Negativo / Progresivo (Mayor eficiencia aeróbica en la 2ª mitad)";
      decouplingBand = "OPTIMAL";
    } else if (decouplingGapPct <= 3.5) {
      decouplingStatus = "Durabilidad Élite (<3.5% deriva ajustada por pendiente)";
      decouplingBand = "OPTIMAL";
    } else if (decouplingGapPct <= 5.5) {
      decouplingStatus = "Base Aeróbica Sólida (3.5–5.5% deriva controlada)";
      decouplingBand = "GOOD";
    } else if (decouplingGapPct <= 8.5) {
      decouplingStatus = "Deriva Moderada (Fatiga progresiva o impacto térmico)";
      decouplingBand = "MODERATE";
    } else {
      decouplingStatus = "Desacoplamiento Elevado (>8.5% deriva cardiovascular)";
      decouplingBand = "HIGH_DRIFT";
    }
  }

  // Composite Durability Score (0-100)
  let durabilityScore = null;
  if (decouplingGapPct !== null) {
    const cardioPenalty = Math.max(0, decouplingGapPct) * 3.5;
    const mechPenalty = gctDriftPct !== null ? Math.max(0, gctDriftPct) * 2.5 : 0;
    const durationBonus = Math.min(8, ((activity.duration_seconds || 0) / 3600) * 6);
    durabilityScore = Math.round(clamp(92 - cardioPenalty - mechPenalty + durationBonus, 35, 99));
  }

  return {
    decoupling_pct: decouplingGapPct, // Backward compatible key (now GAP-corrected!)
    decoupling_gap_pct: decouplingGapPct,
    decoupling_power_pct: decouplingPowerPct,
    decoupling_status: decouplingStatus,
    decoupling_band: decouplingBand,
    efficiency_factor: efGap, // m/min per beat (GAP-adjusted)
    efficiency_factor_power: efPower, // Watts per beat
    gct_drift_pct: gctDriftPct,
    k_leg_retention_pct: kLegRetentionPct,
    durability_score: durabilityScore,
    work_quartiles: quartiles,
    spring_mass: springMass,
    power_metrics: powerMetrics,
    thermal
  };
}

/**
 * Skiba et al. (2012) D'_balance reconstitution/depletion curve over 1Hz stream
 */
export function computeDPrimeBalanceStream(stream, csMps, dPrimeMeters) {
  if (!stream?.channels?.elapsed_s || !csMps || csMps <= 0 || !dPrimeMeters || dPrimeMeters <= 0) {
    return null;
  }
  const tArr = stream.channels.elapsed_s;
  const spdArr = stream.channels.gap_speed_mps || stream.channels.speed_mps;
  if (!spdArr || tArr.length < 5) return null;

  const dBal = [];
  let currentBal = dPrimeMeters;

  for (let i = 0; i < tArr.length; i++) {
    const dt = i === 0 ? 1 : Math.max(0.5, Math.min(10, (tArr[i] ?? i) - (tArr[i - 1] ?? i - 1)));
    const v = spdArr[i] ?? 0;
    if (v > csMps) {
      // Depletion above Critical Speed
      currentBal = Math.max(0, currentBal - (v - csMps) * dt);
    } else {
      // Exponential reconstitution below Critical Speed (Skiba tau_D')
      const dcp = csMps - v;
      const tau = 546 * Math.exp(-0.01 * dcp * 60) + 316;
      currentBal = dPrimeMeters - (dPrimeMeters - currentBal) * Math.exp(-dt / clamp(tau, 90, 900));
    }
    dBal.push(round(currentBal, 1));
  }

  return dBal;
}

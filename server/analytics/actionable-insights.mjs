/**
 * Garmin Running Lab v2.5 — Actionable Runner Insights Engine
 * Synthesizes high-demand runner metrics into plain-language, directly actionable levers:
 * 1. "Mismo Pulso, Más Rápido" (Iso-HR GAP Pace progression at ~152 bpm)
 * 2. Safe Weekly Volume Envelope & Long-Run Cap (Injury-prevention km budget)
 * 3. Pacing Discipline (1st half vs 2nd half split control + Km 1 euphoria check)
 * 4. Top 3 Quantified Weekly Action Levers
 */

import { clamp, mean, round, formatPaceMinKm } from "./math-utils.mjs";

export function buildActionableInsights({
  activities = [],
  streamsById = new Map(),
  athleteProfile = {},
  autonomicLatest = null,
  pmcLatest = null,
  volume = null,
  biomechanics = null,
  coach = null
}) {
  const lthr = athleteProfile?.thresholds?.lthr_bpm || 178;
  // Reference aerobic heart rate (~84% LTHR = ~150 bpm for LTHR 178)
  const targetAerobicHr = Math.round(lthr * 0.845);
  const hrLow = targetAerobicHr - 7;
  const hrHigh = targetAerobicHr + 7;

  const runningActs = [...activities]
    .filter((a) => String(a.activity_type || "").includes("run") && ((a.distance_meters || 0) >= 2000 || (a.distance_km || 0) >= 2.0))
    .sort((a, b) => String(a.start_time || "").localeCompare(String(b.start_time || "")));

  // 1. "Mismo Pulso, Más Rápido" — Iso-HR Pace Progression (using steady aerobic 1Hz samples after minute 5, or steady splits)
  const isoHrSeries = [];
  const splitDiffsSec = [];
  const km1OverpaceSec = [];

  for (const act of runningActs) {
    const aid = String(act.activity_id);
    const stream = streamsById.get(aid);
    const date = String(act.start_time || "").slice(0, 10);

    // Iso-HR extraction
    const matchedGapSpeeds = [];
    if (stream?.channels?.hr_bpm?.length > 360) {
      const ch = stream.channels;
      for (let i = 300; i < ch.hr_bpm.length; i++) {
        const hr = ch.hr_bpm[i];
        const vGap = ch.gap_speed_mps?.[i] ?? ch.speed_mps?.[i];
        if (hr && hr >= hrLow && hr <= hrHigh && vGap && vGap > 1.95 && vGap < 4.5) {
          // Normalize linearly to exact targetAerobicHr so 146 bpm vs 154 bpm within the band is even fairer
          const normalizedV = vGap * (targetAerobicHr / hr);
          matchedGapSpeeds.push(normalizedV);
        }
      }
    } else if (Array.isArray(act.splits) && act.splits.length >= 2) {
      for (let idx = 1; idx < act.splits.length; idx++) {
        const sp = act.splits[idx];
        const hr = sp.avg_heart_rate;
        const vGap = sp.avg_gap_speed_mps || sp.avg_speed_mps;
        if (hr && hr >= hrLow - 4 && hr <= hrHigh + 4 && vGap && vGap > 1.95) {
          matchedGapSpeeds.push(vGap * (targetAerobicHr / hr));
        }
      }
    }

    if (matchedGapSpeeds.length >= 3) {
      const avgIsoSpeed = mean(matchedGapSpeeds);
      const secPerKm = 1000 / avgIsoSpeed;
      isoHrSeries.push({
        activity_id: aid,
        date,
        name: act.name,
        pace_sec_km: round(secPerKm, 1),
        pace_formatted: formatPaceMinKm(secPerKm),
        speed_mps: round(avgIsoSpeed, 3)
      });
    }

    // Pacing Discipline on non-interval runs >= 4 km
    const isInterval = (act.training_effect_anaerobic ?? act.physiological_impact?.anaerobic_training_effect ?? 0) >= 2.0;
    if (!isInterval && Array.isArray(act.splits) && act.splits.length >= 4) {
      const fullSplits = act.splits.filter((s) => (s.distance_meters || 0) >= 800 && (s.avg_gap_speed_mps || s.avg_speed_mps));
      if (fullSplits.length >= 4) {
        const half = Math.floor(fullSplits.length / 2);
        const vFirst = mean(fullSplits.slice(0, half).map((s) => s.avg_gap_speed_mps || s.avg_speed_mps));
        const vSecond = mean(fullSplits.slice(half).map((s) => s.avg_gap_speed_mps || s.avg_speed_mps));
        if (vFirst > 0 && vSecond > 0) {
          // Positive value = slowed down in 2nd half (+s/km); Negative value = negative split!
          splitDiffsSec.push(1000 / vSecond - 1000 / vFirst);
        }
        const vKm1 = fullSplits[0].avg_gap_speed_mps || fullSplits[0].avg_speed_mps;
        const vRest = mean(fullSplits.slice(1).map((s) => s.avg_gap_speed_mps || s.avg_speed_mps));
        if (vKm1 > 0 && vRest > 0) {
          // Positive = Km 1 was faster than the rest of the run by X sec/km
          km1OverpaceSec.push(1000 / vRest - 1000 / vKm1);
        }
      }
    }
  }

  const firstIsoGroup = isoHrSeries.slice(0, Math.min(5, Math.max(1, Math.floor(isoHrSeries.length / 2))));
  const recentIsoGroup = isoHrSeries.slice(-Math.min(5, Math.max(1, Math.ceil(isoHrSeries.length / 2))));
  const initialIsoSec = firstIsoGroup.length ? mean(firstIsoGroup.map((x) => x.pace_sec_km)) : null;
  const currentIsoSec = recentIsoGroup.length ? mean(recentIsoGroup.map((x) => x.pace_sec_km)) : null;
  // Positive sec_faster_per_km = improvement (faster now than before!)
  const secFasterPerKm = initialIsoSec && currentIsoSec ? Math.round(initialIsoSec - currentIsoSec) : 0;

  // 2. Safe Weekly Volume Envelope (Presupuesto Semanal Antilesión)
  const isoWeeks = volume?.iso_weeks || [];
  const last4Completed = isoWeeks.length > 1 ? isoWeeks.slice(-5, -1) : isoWeeks.slice(-4);
  const chronicWeeklyKm = last4Completed.length
    ? mean(last4Completed.map((w) => w.distance_km || 0))
    : 18;
  const baseAnchorKm = Math.max(14, chronicWeeklyKm);
  const minSafeKm = round(baseAnchorKm * 0.88, 1);
  const optimalTargetKm = round(baseAnchorKm * 1.08, 1);
  const maxSafeKm = round(baseAnchorKm * 1.22, 1);
  const safeLongRunKm = round(clamp(optimalTargetKm * 0.42, 7.5, 22), 1);
  const current7dKm = volume?.rolling_7d?.current_km ?? 0;

  // 3. Pacing Discipline Summary
  const avgSecondHalfSlowdownSec = splitDiffsSec.length ? Math.round(mean(splitDiffsSec)) : 0;
  const negativeOrEvenPct = splitDiffsSec.length
    ? Math.round((splitDiffsSec.filter((d) => d <= 4).length / splitDiffsSec.length) * 100)
    : 65;
  const avgKm1HotSec = km1OverpaceSec.length ? Math.round(mean(km1OverpaceSec)) : 0;

  // 4. Consistency & Habit Streak
  const activeWeeksCount = isoWeeks.filter((w) => (w.runs_count || 0) >= 2).length;
  const consistencyPct = isoWeeks.length ? Math.round((activeWeeksCount / isoWeeks.length) * 100) : 85;

  // 5. Top 3 High-Impact Actionable Levers (personalized & prioritized)
  const levers = [];

  // Lever 1: Immediate Recovery or Key Deficit Session
  const loadFocusPhrase = athleteProfile?.load_focus_4w?.feedback_phrase || "";
  if (coach?.traffic_light === "ROJO") {
    levers.push({
      rank: 1,
      tag: "Hoy · Sistema Nervioso",
      title: "Protege hoy tu recuperación antes de volver a meter intensidad",
      metric_badge: `VFC ${autonomicLatest?.hrv_avg_ms ?? "—"} ms · RHR +${autonomicLatest?.rhr_delta ?? 0} bpm`,
      impact: "Evita fatiga acumulada y acelera rebote vagal en 24–48 h",
      action: "Cambia series intensas por descanso o 30–35 min regenerativos (<145 bpm) y adelanta tu hora de dormir 30 min.",
      cta_label: "Ver sueño y VFC",
      target_view: "autonomic",
      accent: "rose"
    });
  } else if (loadFocusPhrase === "AEROBIC_HIGH_SHORTAGE") {
    levers.push({
      rank: 1,
      tag: "Fisiología · Mayor Retorno",
      title: "1 sesión semanal de Umbral Sub-CS desbloqueará tu marca de 10K",
      metric_badge: `Déficit Aeróbico Alto (${athleteProfile?.load_focus_4w?.aerobic_high ?? 290}/341)`,
      impact: "+3% a +5% en velocidad de umbral sin vaciar tu reserva anaeróbica",
      action: `Programa el protocolo 'Umbral Noruego 4×6 min' entre ${coach?.physiological_zones?.[3]?.pace_range || "4:40–4:58 /km"} en tu próximo día en verde.`,
      cta_label: "Abrir en Workout Studio",
      target_view: "workouts",
      accent: "emerald"
    });
  }

  // Lever 2: Safe Weekly Volume & Pacing Control
  const remainingKm = Math.max(0, round(optimalTargetKm - current7dKm, 1));
  levers.push({
    rank: levers.length + 1,
    tag: "Volumen & Consistencia",
    title:
      remainingKm > 2
        ? `Tu punto dulce esta semana está en ${minSafeKm}–${maxSafeKm} km totales`
        : `Volumen semanal en rango óptimo (${current7dKm} km en 7 días)`,
    metric_badge: `Objetivo ideal: ${optimalTargetKm} km · Tirada máx ${safeLongRunKm} km`,
    impact:
      avgSecondHalfSlowdownSec > 8
        ? `Salir 10 s/km más suave el primer km evitará perder +${avgSecondHalfSlowdownSec} s/km en la 2ª mitad`
        : `Mantiene tu ACWR en zona segura (${pmcLatest?.acwr_uncoupled ?? 0.85}) sin picos lesivos`,
    action:
      remainingKm > 2
        ? `Suma ~${remainingKm} km adicionales repartidos en rodajes suaves Z2 sin superar ${safeLongRunKm} km en una sola sesión.`
        : "Asimila la carga actual manteniendo el 80% del tiempo bajo 158 bpm.",
    cta_label: "Explorar Carga & PMC",
    target_view: "pmc",
    accent: "sky"
  });

  // Lever 3: Biomechanical Economy Opportunity
  if (biomechanics) {
    const easyCad = biomechanics.easy_baseline.cadence_spm;
    const easyVr = biomechanics.easy_baseline.vert_ratio_pct;
    levers.push({
      rank: levers.length + 1,
      tag: "Biomecánica & Economía",
      title:
        easyCad < 167
          ? `Subir tu cadencia suave de ${easyCad} a ~${Math.round(easyCad + 6)} spm reducirá tu tiempo en el suelo`
          : `Afinar tu Ratio Vertical (${easyVr}%) te dará velocidad 'gratis' al mismo pulso`,
      metric_badge: `GCT ${biomechanics.easy_baseline.gct_ms} ms · Ratio Vert. ${easyVr}%`,
      impact: "Ahorra un 2%–4% de coste energético mecánico y descarga rodilla/tibia",
      action:
        biomechanics.drills?.[0]?.protocol ||
        "Añade 4×60 m de progresivos técnicos al terminar 2 rodajes suaves por semana.",
      cta_label: "Ir a Biomecánica",
      target_view: "biomechanics",
      accent: "violet"
    });
  }

  return {
    iso_hr_progression: {
      reference_hr_bpm: targetAerobicHr,
      current_pace_formatted: currentIsoSec ? formatPaceMinKm(currentIsoSec) : "—",
      initial_pace_formatted: initialIsoSec ? formatPaceMinKm(initialIsoSec) : "—",
      seconds_faster_per_km: secFasterPerKm,
      headline:
        secFasterPerKm > 3
          ? `${secFasterPerKm} s/km más rápido al mismo pulso (${targetAerobicHr} bpm)`
          : secFasterPerKm < -3
          ? `+${Math.abs(secFasterPerKm)} s/km más lento a ${targetAerobicHr} bpm (fase de descarga/calor)`
          : `Economía aeróbica estable a ${targetAerobicHr} bpm`,
      series: isoHrSeries
    },
    weekly_envelope: {
      current_7d_km: current7dKm,
      chronic_weekly_km: round(chronicWeeklyKm, 1),
      min_safe_km: minSafeKm,
      optimal_target_km: optimalTargetKm,
      max_safe_km: maxSafeKm,
      safe_long_run_km: safeLongRunKm,
      completion_pct: clamp(Math.round((current7dKm / Math.max(1, optimalTargetKm)) * 100), 0, 140),
      status:
        current7dKm < minSafeKm
          ? "Por debajo de carga de mantenimiento"
          : current7dKm <= maxSafeKm
          ? "En corredor óptimo de progresión"
          : "Por encima del techo prudente (+riesgo sobrecarga)"
    },
    pacing_discipline: {
      avg_second_half_slowdown_sec_km: avgSecondHalfSlowdownSec,
      even_or_negative_split_pct: negativeOrEvenPct,
      km1_overpace_sec_km: avgKm1HotSec,
      verdict:
        avgSecondHalfSlowdownSec <= 5
          ? `Gran control de ritmo: el ${negativeOrEvenPct}% de tus rodajes mantienen o mejoran el ritmo en la 2ª mitad.`
          : `Tiendes a salir ${Math.max(4, avgKm1HotSec)} s/km rápido en el Km 1 y ceder +${avgSecondHalfSlowdownSec} s/km en la segunda mitad.`
    },
    consistency: {
      active_weeks_pct: consistencyPct,
      active_weeks_count: activeWeeksCount,
      total_weeks_analyzed: isoWeeks.length
    },
    top_action_levers: levers.slice(0, 3)
  };
}

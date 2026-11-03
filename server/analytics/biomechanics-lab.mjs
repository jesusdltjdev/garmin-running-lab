/**
 * Garmin Running Lab v2.5 — Dedicated Running Biomechanics & Neuromuscular Technique Engine
 * Exploits 1Hz sensor streams (gct_ms, cadence_spm, stride_cm, vert_osc_cm, vert_ratio_pct, elevation_m, power_w)
 * and activity Running Dynamics to produce speed-normalized biomechanics, terrain adaptation, fatigue drift,
 * overstriding detection, and actionable corrective drills.
 */

import { clamp, mean, round, formatPaceMinKm } from "./math-utils.mjs";
import { computeMorinSpringMass } from "./biomechanics-durability.mjs";

const PACE_BANDS = [
  {
    id: "z1_recovery",
    label: "Regenerativo",
    pace_range: "> 6:30 /km",
    min_mps: 1.85,
    max_mps: 2.564
  },
  {
    id: "z2_easy",
    label: "Base Aeróbica Z2",
    pace_range: "5:45 – 6:30 /km",
    min_mps: 2.564,
    max_mps: 2.899
  },
  {
    id: "z3_tempo",
    label: "Maratón / Tempo",
    pace_range: "5:00 – 5:45 /km",
    min_mps: 2.899,
    max_mps: 3.333
  },
  {
    id: "z4_threshold",
    label: "Umbral / CS",
    pace_range: "4:30 – 5:00 /km",
    min_mps: 3.333,
    max_mps: 3.704
  },
  {
    id: "z5_fast",
    label: "VO2máx / Rápido",
    pace_range: "< 4:30 /km",
    min_mps: 3.704,
    max_mps: 7.5
  }
];

export function buildBiomechanicsLab(activities = [], streamsById = new Map(), athleteProfile = {}) {
  const heightCm = athleteProfile?.height_cm || 172;
  const weightKg = athleteProfile?.weight_kg || 70.9;

  // Buckets for 1Hz + split speed stratification
  const bandAccum = PACE_BANDS.map((b) => ({
    ...b,
    speeds: [],
    gcts: [],
    cadences: [],
    stridesCm: [],
    vertOscs: [],
    vertRatios: [],
    powers: []
  }));

  // Terrain buckets from 1Hz grade
  const terrainAccum = {
    uphill: { id: "uphill", label: "Subida (> +2.5%)", speeds: [], gcts: [], cadences: [], stridesCm: [], vertRatios: [], powers: [] },
    flat: { id: "flat", label: "Llano (-2.5% a +2.5%)", speeds: [], gcts: [], cadences: [], stridesCm: [], vertRatios: [], powers: [] },
    downhill: { id: "downhill", label: "Bajada (< -2.5%)", speeds: [], gcts: [], cadences: [], stridesCm: [], vertRatios: [], powers: [] }
  };

  // Run-level biomechanics catalog (chronological)
  const runBiomechSeries = [];
  const fatigueRuns = [];

  const runningActs = [...activities]
    .filter((a) => String(a.activity_type || "").includes("run") && ((a.distance_meters || 0) >= 1500 || (a.distance_km || 0) >= 1.5))
    .sort((a, b) => String(a.start_time || "").localeCompare(String(b.start_time || "")));

  for (const act of runningActs) {
    const aid = String(act.activity_id);
    const stream = streamsById.get(aid);
    const rd = act.running_dynamics || {};
    const avgSpeed = act.avg_speed_mps || (act.distance_meters && act.duration_seconds ? act.distance_meters / act.duration_seconds : null);
    const date = String(act.start_time || "").slice(0, 10);

    const gct = rd.avg_ground_contact_time_ms ?? null;
    const cad = rd.avg_cadence_spm ?? null;
    const strideCm = rd.avg_stride_length_cm ?? (avgSpeed && cad ? (avgSpeed * 60 * 100) / cad : null);
    const voCm = rd.avg_vertical_oscillation_cm ?? null;
    const vrPct = rd.avg_vertical_ratio_pct ?? (voCm && strideCm ? (voCm / strideCm) * 100 : null);

    const morin = avgSpeed && cad && gct
      ? computeMorinSpringMass({
          speedMps: avgSpeed,
          cadenceSpm: cad,
          gctMs: gct,
          massKg: weightKg,
          heightCm,
          vertOscCm: voCm
        })
      : null;

    const isEasyAerobic =
      avgSpeed !== null &&
      avgSpeed >= 2.35 &&
      avgSpeed <= 3.05 &&
      (act.training_effect_anaerobic ?? act.physiological_impact?.anaerobic_training_effect ?? 0) < 1.5;

    if (gct || cad || voCm) {
      runBiomechSeries.push({
        activity_id: aid,
        date,
        name: act.name,
        distance_km: round((act.distance_meters || (act.distance_km || 0) * 1000) / 1000, 2),
        avg_pace: act.avg_pace_min_km || act.avg_pace || (avgSpeed ? formatPaceMinKm(1000 / avgSpeed) : null),
        avg_speed_mps: avgSpeed ? round(avgSpeed, 3) : null,
        avg_hr: act.avg_heart_rate ? Math.round(act.avg_heart_rate) : null,
        avg_power: act.avg_power ? Math.round(act.avg_power) : null,
        gct_ms: gct ? round(gct, 1) : null,
        cadence_spm: cad ? round(cad, 1) : null,
        stride_m: strideCm ? round(strideCm / 100, 2) : null,
        stride_height_pct: strideCm ? round((strideCm / heightCm) * 100, 1) : null,
        vert_osc_cm: voCm ? round(voCm, 2) : null,
        vert_ratio_pct: vrPct ? round(vrPct, 2) : null,
        k_leg_kn_m: morin?.k_leg_kn_m ?? null,
        k_vert_kn_m: morin?.k_vert_kn_m ?? null,
        duty_factor_pct: morin?.duty_factor_pct ?? null,
        peak_vgrf_bw: morin?.peak_vgrf_bw ?? null,
        flight_time_ms: morin?.flight_time_ms ?? null,
        is_easy_aerobic: isEasyAerobic
      });
    }

    // Extract 1Hz biomechanics if stream exists
    if (stream?.channels?.speed_mps?.length > 40) {
      const ch = stream.channels;
      const n = ch.speed_mps.length;
      const q1Samples = [];
      const q4Samples = [];

      for (let i = 0; i < n; i++) {
        const v = ch.speed_mps[i];
        const sGct = ch.gct_ms?.[i] ?? null;
        const sCad = ch.cadence_spm?.[i] ?? null;
        if (!v || v < 1.85 || !sCad || sCad < 130 || (sGct !== null && (sGct < 140 || sGct > 380))) continue;

        const sVo = ch.vert_osc_cm?.[i] ?? null;
        const sStride = ch.stride_cm?.[i] ?? ((v * 60 * 100) / sCad);
        const sVr = ch.vert_ratio_pct?.[i] ?? (sVo && sStride > 30 ? (sVo / sStride) * 100 : null);
        const sPow = ch.power_w?.[i] ?? null;

        // Compute local grade over ~12 samples window
        let gradePct = 0;
        const backIdx = Math.max(0, i - 8);
        const dDist = (ch.distance_m?.[i] ?? 0) - (ch.distance_m?.[backIdx] ?? 0);
        const dElev = (ch.elevation_m?.[i] ?? 0) - (ch.elevation_m?.[backIdx] ?? 0);
        if (dDist > 12 && ch.elevation_m?.[i] !== null && ch.elevation_m?.[backIdx] !== null) {
          gradePct = clamp((dElev / dDist) * 100, -22, 22);
        }

        const tBucket =
          gradePct > 2.5 ? terrainAccum.uphill : gradePct < -2.5 ? terrainAccum.downhill : terrainAccum.flat;
        tBucket.speeds.push(v);
        if (sGct) tBucket.gcts.push(sGct);
        if (sCad) tBucket.cadences.push(sCad);
        if (sStride) tBucket.stridesCm.push(sStride);
        if (sVr && sVr < 18) tBucket.vertRatios.push(sVr);
        if (sPow) tBucket.powers.push(sPow);

        // Speed stratification on near-level terrain (-3% to +3%) to avoid hill confounding
        if (Math.abs(gradePct) <= 3.0) {
          const band = bandAccum.find((b) => v >= b.min_mps && v < b.max_mps);
          if (band) {
            band.speeds.push(v);
            if (sGct) band.gcts.push(sGct);
            if (sCad) band.cadences.push(sCad);
            if (sStride) band.stridesCm.push(sStride);
            if (sVo) band.vertOscs.push(sVo);
            if (sVr && sVr < 18) band.vertRatios.push(sVr);
            if (sPow) band.powers.push(sPow);
          }
        }

        // First 25% (after 3 min warmup) vs Last 25% for mechanical fatigue analysis
        const frac = i / n;
        if (frac >= 0.08 && frac <= 0.33) {
          q1Samples.push({ v, sGct, sCad, sVo, sVr });
        } else if (frac >= 0.75 && frac <= 0.98) {
          q4Samples.push({ v, sGct, sCad, sVo, sVr });
        }
      }

      // Evaluate intra-run mechanical fatigue on steady runs >= 22 min
      const durSec = act.duration_seconds || (act.duration_min || 0) * 60;
      if (durSec >= 1320 && q1Samples.length >= 40 && q4Samples.length >= 40) {
        const v1 = mean(q1Samples.map((x) => x.v));
        const v4 = mean(q4Samples.map((x) => x.v));
        // Ensure comparable steady speeds (within 15%) so interval cooldowns don't skew fatigue drift
        if (v1 > 2.0 && Math.abs(v4 - v1) / v1 <= 0.16) {
          const gct1 = mean(q1Samples.map((x) => x.sGct).filter(Boolean));
          const gct4 = mean(q4Samples.map((x) => x.sGct).filter(Boolean));
          const cad1 = mean(q1Samples.map((x) => x.sCad).filter(Boolean));
          const cad4 = mean(q4Samples.map((x) => x.sCad).filter(Boolean));
          const vr1 = mean(q1Samples.map((x) => x.sVr).filter(Boolean));
          const vr4 = mean(q4Samples.map((x) => x.sVr).filter(Boolean));

          const m1 = computeMorinSpringMass({ speedMps: v1, cadenceSpm: cad1, gctMs: gct1, massKg: weightKg, heightCm });
          const m4 = computeMorinSpringMass({ speedMps: v4, cadenceSpm: cad4, gctMs: gct4, massKg: weightKg, heightCm });

          if (gct1 && gct4) {
            fatigueRuns.push({
              activity_id: aid,
              date,
              name: act.name,
              distance_km: round((act.distance_meters || 0) / 1000, 2),
              q1_gct_ms: round(gct1, 1),
              q4_gct_ms: round(gct4, 1),
              delta_gct_ms: round(gct4 - gct1, 1),
              q1_cadence_spm: round(cad1, 1),
              q4_cadence_spm: round(cad4, 1),
              delta_cadence_spm: round(cad4 - cad1, 1),
              q1_vert_ratio_pct: vr1 ? round(vr1, 2) : null,
              q4_vert_ratio_pct: vr4 ? round(vr4, 2) : null,
              delta_vert_ratio_pct: vr1 && vr4 ? round(vr4 - vr1, 2) : null,
              k_leg_change_pct:
                m1?.k_leg_kn_m && m4?.k_leg_kn_m ? round(((m4.k_leg_kn_m - m1.k_leg_kn_m) / m1.k_leg_kn_m) * 100, 1) : null
            });
          }
        }
      }
    } else if (Array.isArray(act.splits)) {
      // Fallback to km splits for older activities without 1Hz streams
      for (const sp of act.splits) {
        const v = sp.avg_speed_mps;
        if (!v || v < 1.85 || !sp.avg_cadence_spm) continue;
        const band = bandAccum.find((b) => v >= b.min_mps && v < b.max_mps);
        if (band) {
          band.speeds.push(v);
          if (sp.avg_gct_ms) band.gcts.push(sp.avg_gct_ms);
          if (sp.avg_cadence_spm) band.cadences.push(sp.avg_cadence_spm);
          if (sp.avg_stride_cm) band.stridesCm.push(sp.avg_stride_cm);
          if (sp.avg_vert_osc_cm) band.vertOscs.push(sp.avg_vert_osc_cm);
          if (sp.avg_vert_osc_cm && sp.avg_stride_cm) band.vertRatios.push((sp.avg_vert_osc_cm / sp.avg_stride_cm) * 100);
          if (sp.avg_power) band.powers.push(sp.avg_power);
        }
      }
    }
  }

  // Summarize speed bands
  const speedProfile = bandAccum
    .filter((b) => b.speeds.length >= 8)
    .map((b) => {
      const v = mean(b.speeds);
      const gct = b.gcts.length ? mean(b.gcts) : null;
      const cad = b.cadences.length ? mean(b.cadences) : null;
      const stCm = b.stridesCm.length ? mean(b.stridesCm) : null;
      const vo = b.vertOscs.length ? mean(b.vertOscs) : null;
      const vr = b.vertRatios.length ? mean(b.vertRatios) : null;
      const pw = b.powers.length ? mean(b.powers) : null;
      const morin = v && cad && gct ? computeMorinSpringMass({ speedMps: v, cadenceSpm: cad, gctMs: gct, massKg: weightKg, heightCm, vertOscCm: vo }) : null;

      return {
        id: b.id,
        label: b.label,
        pace_range: b.pace_range,
        samples: b.speeds.length,
        avg_pace: formatPaceMinKm(1000 / v),
        avg_speed_mps: round(v, 2),
        gct_ms: gct ? round(gct, 0) : null,
        cadence_spm: cad ? round(cad, 1) : null,
        stride_m: stCm ? round(stCm / 100, 2) : null,
        stride_height_pct: stCm ? round((stCm / heightCm) * 100, 1) : null,
        vert_osc_cm: vo ? round(vo, 2) : null,
        vert_ratio_pct: vr ? round(vr, 2) : null,
        power_w: pw ? Math.round(pw) : null,
        k_leg_kn_m: morin?.k_leg_kn_m ?? null,
        duty_factor_pct: morin?.duty_factor_pct ?? null
      };
    });

  // Summarize terrain adaptation
  const terrainProfile = Object.values(terrainAccum)
    .filter((t) => t.speeds.length >= 15)
    .map((t) => {
      const v = mean(t.speeds);
      const gct = t.gcts.length ? round(mean(t.gcts), 0) : null;
      const cad = t.cadences.length ? round(mean(t.cadences), 1) : null;
      const stM = t.stridesCm.length ? round(mean(t.stridesCm) / 100, 2) : null;
      const vr = t.vertRatios.length ? round(mean(t.vertRatios), 2) : null;
      const pw = t.powers.length ? Math.round(mean(t.powers)) : null;
      return {
        id: t.id,
        label: t.label,
        samples: t.speeds.length,
        avg_pace: formatPaceMinKm(1000 / v),
        gct_ms: gct,
        cadence_spm: cad,
        stride_m: stM,
        vert_ratio_pct: vr,
        power_w: pw
      };
    });

  // Compute Easy-Pace Baseline & Recent Change
  const easyRuns = runBiomechSeries.filter((r) => r.is_easy_aerobic && r.gct_ms !== null);
  const recentEasy = easyRuns.slice(-6);
  const earlyEasy = easyRuns.slice(0, Math.min(6, Math.max(1, easyRuns.length - 6)));

  const easyGct = recentEasy.length ? round(mean(recentEasy.map((r) => r.gct_ms).filter(Boolean)), 0) : 272;
  const easyCad = recentEasy.length ? round(mean(recentEasy.map((r) => r.cadence_spm).filter(Boolean)), 1) : 164;
  const easyVo = recentEasy.length ? round(mean(recentEasy.map((r) => r.vert_osc_cm).filter(Boolean)), 2) : 8.8;
  const easyVr = recentEasy.length ? round(mean(recentEasy.map((r) => r.vert_ratio_pct).filter(Boolean)), 2) : 9.1;
  const easyStrideM = recentEasy.length ? round(mean(recentEasy.map((r) => r.stride_m).filter(Boolean)), 2) : 0.98;
  const easyKLeg = recentEasy.length ? round(mean(recentEasy.map((r) => r.k_leg_kn_m).filter(Boolean)), 2) : 10.2;

  const earlyGct = earlyEasy.length ? round(mean(earlyEasy.map((r) => r.gct_ms).filter(Boolean)), 0) : easyGct;
  const earlyVr = earlyEasy.length ? round(mean(earlyEasy.map((r) => r.vert_ratio_pct).filter(Boolean)), 2) : easyVr;

  const fastBand = speedProfile.find((b) => b.id === "z4_threshold") || speedProfile[speedProfile.length - 1] || null;

  // 4-Pillar Biomechanical Form Score (0-100)
  // 1. Ground Contact Reactivity (normalized for ~6:05/km easy & ~4:40/km threshold)
  const gctScoreEasy = clamp(Math.round(100 - Math.max(0, easyGct - 238) * 0.72), 45, 98);
  const gctScoreFast = fastBand?.gct_ms ? clamp(Math.round(100 - Math.max(0, fastBand.gct_ms - 205) * 0.8), 50, 99) : gctScoreEasy;
  const scoreGct = Math.round(gctScoreEasy * 0.6 + gctScoreFast * 0.4);

  // 2. Cadence & Overstride Protection (at easy pace, <160 spm with high stride/height indicates overstriding)
  const strideHeightEasyPct = round((easyStrideM * 100 / heightCm) * 100, 1);
  const cadScore = clamp(Math.round(62 + (easyCad - 156) * 2.1), 45, 97);
  const overstrideRisk =
    easyCad < 160 && strideHeightEasyPct > 60
      ? "ALTO"
      : easyCad < 165
      ? "MODERADO"
      : "BAJO";

  // 3. Vertical Economy (Garmin/Stryd benchmarks: <7.0% elite, 7.5-8.6% good, >9.2% excessive bounce)
  const scoreVertical = clamp(Math.round(100 - Math.max(0, easyVr - 6.6) * 11.5), 45, 98);

  // 4. Spring Stiffness Return (Morin k_leg around 10-13 kN/m for 71 kg recreational/sub-elite)
  const scoreStiffness = clamp(Math.round(58 + (easyKLeg - 8.5) * 11.5), 48, 97);

  const overallFormScore = Math.round(
    scoreGct * 0.28 + cadScore * 0.26 + scoreVertical * 0.26 + scoreStiffness * 0.20
  );

  const formRating =
    overallFormScore >= 85
      ? "Mecánica Reactiva de Alto Nivel"
      : overallFormScore >= 74
      ? "Técnica Sólida con Margen en Economía"
      : "Oportunidad Clara de Mejora Mecánica";

  // Fatigue Drift Summary
  const avgDeltaGct = fatigueRuns.length ? round(mean(fatigueRuns.map((f) => f.delta_gct_ms)), 1) : 0;
  const avgDeltaCad = fatigueRuns.length ? round(mean(fatigueRuns.map((f) => f.delta_cadence_spm)), 1) : 0;
  const avgDeltaVr = fatigueRuns.length
    ? round(mean(fatigueRuns.map((f) => f.delta_vert_ratio_pct).filter((v) => v !== null)), 2)
    : 0;

  // Personalized Actionable Biomechanical Drills (sorted by biggest opportunity)
  const drills = [];
  if (easyCad < 168) {
    const targetCad = Math.round(easyCad * 1.04);
    drills.push({
      id: "metronome_cadence",
      priority: "Prioridad #1 · Antilesión & Fluidez",
      metric_focus: `Cadencia Z2: ${easyCad} → ${targetCad} spm`,
      title: "Micro-Ajuste +4% de Cadencia con Metrónomo",
      why: `En tus rodajes suaves promedias ${easyCad} spm y ${easyGct} ms de contacto. Subir solo +5 a +6 pasos/min acerca el apoyo bajo tu centro de masas y reduce el pico de frenado tibial hasta un 14%.`,
      protocol: "3 bloques de 3 min con metrónomo a " + targetCad + " bpm dentro de tu próximo rodaje suave, manteniendo el mismo esfuerzo respiratorio."
    });
  }

  if (easyVr > 8.6 || easyVo > 8.7) {
    drills.push({
      id: "vertical_ratio_lean",
      priority: "Prioridad #2 · Ahorro de Energía",
      metric_focus: `Ratio Vertical: ${easyVr}% → <8.3%`,
      title: "Proyección Horizontal & Extensión de Cadera",
      why: `Tu Ratio Vertical en rodaje es del ${easyVr}% (${easyVo} cm de oscilación). Bajarlo por debajo del 8.3% redirige energía de saltar hacia arriba hacia avanzar más metros por latido.`,
      protocol: "4×60 m de progresivos (Strides) post-rodaje pensando en 'deslizar rasante sobre el asfalto' + inclinación ligera desde los tobillos."
    });
  }

  drills.push({
    id: "tendon_stiffness_pogos",
    priority: "Reactividad Tendón de Aquiles",
    metric_focus: `Contacto GCT: ${easyGct} ms · k_leg ${easyKLeg} kN/m`,
    title: "Pliometría Corta de Tobillo (Pogo Hops & Soleo)",
    why: `Cuando aceleras a ritmo umbral tu GCT baja a ${fastBand?.gct_ms || 232} ms, y al final de los rodajes tu contacto cambia ${avgDeltaGct >= 0 ? "+" : ""}${avgDeltaGct} ms. Mejorar la rigidez reactiva del complejo sóleo-Aquiles sostiene tu zancada cuando aparece la fatiga.`,
    protocol: "2×20 Pogo Hops reactivos (contacto mínimo con talón en el aire) + 3×12 elevaciones lentas de sóleo sentado 2 veces por semana."
  });

  return {
    overall_score: overallFormScore,
    rating: formRating,
    summary_headline:
      easyVr > 8.8 || easyCad < 166
        ? `Buena reactividad a ritmos vivos (${fastBand?.gct_ms || 232} ms), con ganancia fácil subiendo cadencia suave a ~${Math.round(easyCad + 6)} spm.`
        : `Zancada estable y elástica (${easyKLeg} kN/m) con excelente control de impacto en fatiga.`,
    easy_baseline: {
      gct_ms: easyGct,
      gct_delta_vs_initial_ms: round(easyGct - earlyGct, 1),
      cadence_spm: easyCad,
      stride_m: easyStrideM,
      stride_height_pct: strideHeightEasyPct,
      vert_osc_cm: easyVo,
      vert_ratio_pct: easyVr,
      vr_delta_vs_initial_pct: round(easyVr - earlyVr, 2),
      k_leg_kn_m: easyKLeg,
      overstride_risk: overstrideRisk
    },
    pillars: [
      {
        id: "gct",
        label: "Tiempo de Contacto (GCT)",
        score: scoreGct,
        value_formatted: `${easyGct} ms`,
        subvalue: fastBand?.gct_ms ? `${fastBand.gct_ms} ms a ritmo umbral` : "En rodaje aeróbico",
        status: easyGct <= 258 ? "Rápido" : easyGct <= 278 ? "Normal Z2" : "Prolongado",
        color: "#38bdf8"
      },
      {
        id: "cadence",
        label: "Cadencia & Antilesión",
        score: cadScore,
        value_formatted: `${easyCad} spm`,
        subvalue: `Riesgo sobrezancada: ${overstrideRisk}`,
        status: easyCad >= 168 ? "Óptima" : "Subir +4%",
        color: "#10b981"
      },
      {
        id: "vertical",
        label: "Ratio Vertical & Rebote",
        score: scoreVertical,
        value_formatted: `${easyVr}%`,
        subvalue: `Oscilación ${easyVo} cm · Zancada ${easyStrideM} m`,
        status: easyVr <= 8.2 ? "Muy económico" : easyVr <= 9.2 ? "Moderado" : "Rebote alto",
        color: "#a855f7"
      },
      {
        id: "stiffness",
        label: "Rigidez Elástica (k_leg)",
        score: scoreStiffness,
        value_formatted: `${easyKLeg} kN/m`,
        subvalue: "Retorno elástico tendinoso (Morin)",
        status: easyKLeg >= 10.2 ? "Sólida" : "Desarrollable",
        color: "#f59e0b"
      }
    ],
    speed_profile: speedProfile,
    terrain_profile: terrainProfile,
    fatigue_drift: {
      analyzed_runs_count: fatigueRuns.length,
      avg_delta_gct_ms: avgDeltaGct,
      avg_delta_cadence_spm: avgDeltaCad,
      avg_delta_vert_ratio_pct: avgDeltaVr,
      verdict:
        avgDeltaGct <= 4
          ? "Excelente estabilidad neuromuscular: apenas pierdes reactividad en el último cuarto de tus carreras."
          : `Tu tiempo de contacto sube +${avgDeltaGct} ms en el tramo final; fortalecer sóleo y core mantendrá tu economía en distancias largas.`,
      runs: fatigueRuns.slice(-16)
    },
    longitudinal_runs: runBiomechSeries,
    easy_pace_runs: easyRuns,
    drills
  };
}

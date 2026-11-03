/**
 * Garmin Running Lab v2.0 — Closed-Loop AI Coach Prescriber & Garmin Workout Synthesizer
 * Generates multimodal readiness verdicts, personalized physiological zones,
 * and watch-ready RunningWorkoutInput / StrengthWorkoutInput payloads (SPEC-02 Module F).
 */

import { clamp, round, formatPaceFromSpeed } from "./math-utils.mjs";

function paceStr(speedMps) {
  return formatPaceFromSpeed(speedMps, false);
}

/**
 * Compute personalized 6-zone physiological table from CS, LTHR, and CP/rFTP.
 */
export function buildPhysiologicalZones(athleteProfile = null, csModel = null) {
  const csMps = csModel?.critical_speed?.cs_mps || athleteProfile?.thresholds?.ltp_speed_mps || 3.55;
  const cpW = csModel?.critical_power?.cp_watts || athleteProfile?.thresholds?.rftp_watts || 342;
  const hrCfg = athleteProfile?.hr_zones_config || {};
  const lthr = athleteProfile?.thresholds?.lthr_bpm || 178;
  const maxHr = athleteProfile?.thresholds?.max_hr_bpm || 199;

  return [
    {
      zone: "Z1",
      name: "Recuperación Parasimpática",
      domain: "Moderado Bajo (<LT1)",
      pace_range: `${paceStr(csMps * 0.76)} – ${paceStr(csMps * 0.67)} /km`,
      hr_range: `${hrCfg.z1_floor || 117} – ${(hrCfg.z2_floor || 145) - 1} bpm`,
      power_range: `${Math.round(cpW * 0.58)} – ${Math.round(cpW * 0.72)} W`,
      color: "#38bdf8"
    },
    {
      zone: "Z2",
      name: "Base Aeróbica Mitocondrial (LT1)",
      domain: "Moderado (LT1)",
      pace_range: `${paceStr(csMps * 0.85)} – ${paceStr(csMps * 0.76)} /km`,
      hr_range: `${hrCfg.z2_floor || 145} – ${(hrCfg.z3_floor || 161) - 1} bpm`,
      power_range: `${Math.round(cpW * 0.73)} – ${Math.round(cpW * 0.84)} W`,
      color: "#10b981"
    },
    {
      zone: "Z3",
      name: "Tempo / Ritmo Maratón-Media",
      domain: "Pesado (Heavy / Entre LT1–LT2)",
      pace_range: `${paceStr(csMps * 0.93)} – ${paceStr(csMps * 0.86)} /km`,
      hr_range: `${hrCfg.z3_floor || 161} – ${(hrCfg.z4_floor || 169) - 1} bpm`,
      power_range: `${Math.round(cpW * 0.85)} – ${Math.round(cpW * 0.93)} W`,
      color: "#f59e0b"
    },
    {
      zone: "Z4",
      name: "Sub-Umbral / Critical Speed (LT2)",
      domain: "Umbral Metabólico Máximo (MLSS/CS)",
      pace_range: `${paceStr(csMps * 1.00)} – ${paceStr(csMps * 0.94)} /km`,
      hr_range: `${hrCfg.z4_floor || 169} – ${lthr} bpm`,
      power_range: `${Math.round(cpW * 0.94)} – ${Math.round(cpW * 1.02)} W`,
      color: "#f97316"
    },
    {
      zone: "Z5",
      name: "Potencia Aeróbica VO2max (>CS)",
      domain: "Severo ( Vaciado controlado de D' )",
      pace_range: `${paceStr(csMps * 1.10)} – ${paceStr(csMps * 1.02)} /km`,
      hr_range: `${lthr + 1} – ${maxHr - 4} bpm`,
      power_range: `${Math.round(cpW * 1.03)} – ${Math.round(cpW * 1.16)} W`,
      color: "#ef4444"
    },
    {
      zone: "Z6",
      name: "Capacidad Anaeróbica & Rigidez k_leg",
      domain: "Extremo / Neuromuscular",
      pace_range: `< ${paceStr(csMps * 1.12)} /km`,
      hr_range: `Neuromuscular (Potencia/Ritmo)`,
      power_range: `> ${Math.round(cpW * 1.18)} W`,
      color: "#a855f7"
    }
  ];
}

/**
 * Build catalog of Garmin-compatible structured workouts calibrated to athlete's CS & Load Focus.
 */
export function buildWorkoutTemplates(athleteProfile = null, csModel = null) {
  const csMps = csModel?.critical_speed?.cs_mps || athleteProfile?.thresholds?.ltp_speed_mps || 3.55;
  const lthr = athleteProfile?.thresholds?.lthr_bpm || 178;
  const cpW = csModel?.critical_power?.cp_watts || athleteProfile?.thresholds?.rftp_watts || 342;

  const z1Fast = paceStr(csMps * 0.77);
  const z1Slow = paceStr(csMps * 0.68);
  const z2Fast = paceStr(csMps * 0.85);
  const z2Slow = paceStr(csMps * 0.77);
  const z3Fast = paceStr(csMps * 0.92);
  const z3Slow = paceStr(csMps * 0.86);
  const subCsFast = paceStr(csMps * 0.99);
  const subCsSlow = paceStr(csMps * 0.94);
  const vo2Fast = paceStr(csMps * 1.08);
  const vo2Slow = paceStr(csMps * 1.02);
  const strideFast = paceStr(csMps * 1.20);
  const strideSlow = paceStr(csMps * 1.10);

  return [
    {
      id: "recovery_z1",
      sport: "running",
      category: "Recuperación Autonómica",
      badge: "Ideal en Semáforo ROJO / Estrés Simpático",
      estimated_duration_min: 35,
      estimated_tss: 24,
      target_load_focus: "Aeróbico Bajo (Restauración Vagal)",
      rationale: "Estimula la perfusión capilar y reactivación parasimpática sin elevar catecolaminas ni vaciar glucógeno.",
      garmin_payload: {
        name: "Cortex Z1 — Regenerativo Vagal 35m",
        description: `Rodaje suave estrictamente <145 bpm (${Math.round(cpW * 0.65)}W). Respira nasal y relaja hombros.`,
        steps: [
          {
            type: "warmup",
            duration_seconds: 480,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "Entrada suave progresiva Z1"
          },
          {
            type: "active",
            duration_seconds: 1320,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "Mantener FC < 145 bpm sin forzar en cuestas"
          },
          {
            type: "cooldown",
            duration_seconds: 300,
            note: "Trote muy ligero de vuelta a la calma"
          }
        ]
      }
    },
    {
      id: "aerobic_z2_strides",
      sport: "running",
      category: "Base Aeróbica + Economía",
      badge: "Ideal en Semáforo AMARILLO / Mantenimiento",
      estimated_duration_min: 48,
      estimated_tss: 44,
      target_load_focus: "Aeróbico Bajo + Estímulo Elástico k_leg",
      rationale: "Consolida densidad mitocondrial en LT1 e incorpora 4 aceleraciones alácticas de 20s para reclutar fibras rápidas y mejorar rigidez reactiva sin acidosis.",
      garmin_payload: {
        name: "Cortex Z2 — Base Aeróbica + 4x20s Strides",
        description: `38m Z2 (${z2Fast}-${z2Slow}/km) + 4x20s rectas reactivas para economía de carrera.`,
        steps: [
          {
            type: "warmup",
            duration_seconds: 600,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "Calentamiento progresivo Z1"
          },
          {
            type: "active",
            duration_seconds: 1680,
            pace_min_per_km: z2Fast,
            pace_max_per_km: z2Slow,
            note: `Crucero Z2 fluido (FC 145-159 bpm | ~${Math.round(cpW * 0.78)}W)`
          },
          {
            iterations: 4,
            steps: [
              {
                type: "interval",
                duration_seconds: 20,
                pace_min_per_km: strideFast,
                pace_max_per_km: strideSlow,
                note: "Recta fluida con cadencia alta (>180 spm) y contacto breve"
              },
              {
                type: "recovery",
                duration_seconds: 60,
                note: "Caminar o trote muy suave (recuperación completa PCr)"
              }
            ]
          },
          {
            type: "cooldown",
            duration_seconds: 300,
            note: "Enfriamiento suave Z1"
          }
        ]
      }
    },
    {
      id: "norwegian_threshold",
      sport: "running",
      category: "Sub-Umbral / Critical Speed",
      badge: "Corrige Déficit Garmin: AEROBIC_HIGH_SHORTAGE",
      estimated_duration_min: 54,
      estimated_tss: 68,
      target_load_focus: "Aeróbico Alto (Sub-LT2 / CS)",
      rationale: `Ataca directamente tu déficit actual de Carga Aeróbica Alta (290 vs objetivo 341-669) acumulando 24 min justo debajo de tu Critical Speed (${paceStr(csMps)}/km, LTHR ${lthr} bpm) con lactato controlado (~2.5-3.5 mmol/L).`,
      garmin_payload: {
        name: "Cortex CS — Umbral Noruego 4x6m",
        description: `4x6 min Sub-Umbral (${subCsFast}-${subCsSlow}/km, Tope ${lthr} bpm) rec 90s trote.`,
        steps: [
          {
            type: "warmup",
            duration_seconds: 720,
            pace_min_per_km: z2Fast,
            pace_max_per_km: z1Slow,
            note: "Calentamiento 12 min Z1-Z2 + movilidad"
          },
          {
            iterations: 4,
            steps: [
              {
                type: "interval",
                duration_seconds: 360,
                pace_min_per_km: subCsFast,
                pace_max_per_km: subCsSlow,
                note: `Sub-CS controlado (~${Math.round(cpW * 0.97)}W | No superar ${lthr} bpm)`
              },
              {
                type: "recovery",
                duration_seconds: 90,
                pace_min_per_km: z1Fast,
                pace_max_per_km: z1Slow,
                note: "Trote regenerativo activo"
              }
            ]
          },
          {
            type: "cooldown",
            duration_seconds: 600,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "Enfriamiento 10 min Z1"
          }
        ]
      }
    },
    {
      id: "vo2_severe_intervals",
      sport: "running",
      category: "Potencia VO2max & Capacidad D'",
      badge: "Impulsa VO2max y Carga Anaeróbica",
      estimated_duration_min: 48,
      estimated_tss: 66,
      target_load_focus: "Aeróbico Alto + Anaeróbico",
      rationale: "Bloque 5x3 min al 104-108% de Critical Speed para maximizar el tiempo a >95% VO2max y estimular la cinética de reconstitución de D'.",
      garmin_payload: {
        name: "Cortex VO2 — 5x3m Dominio Severo",
        description: `5x3 min a ${vo2Fast}-${vo2Slow}/km con 2 min recuperación suave.`,
        steps: [
          {
            type: "warmup",
            duration_seconds: 780,
            pace_min_per_km: z2Fast,
            pace_max_per_km: z1Slow,
            note: "Calentamiento 13 min progresivo"
          },
          {
            iterations: 5,
            steps: [
              {
                type: "interval",
                duration_seconds: 180,
                pace_min_per_km: vo2Fast,
                pace_max_per_km: vo2Slow,
                note: `Potencia VO2max (~${Math.round(cpW * 1.07)}W) cadencia reactiva`
              },
              {
                type: "recovery",
                duration_seconds: 120,
                note: "Trote muy suave para recargar D'"
              }
            ]
          },
          {
            type: "cooldown",
            duration_seconds: 600,
            note: "Enfriamiento 10 min suave"
          }
        ]
      }
    },
    {
      id: "progressive_durability_long",
      sport: "running",
      category: "Durabilidad & Resistencia a la Fatiga",
      badge: "Ideal Jueves/Sábado — Extiende Tirada Larga",
      estimated_duration_min: 72,
      estimated_tss: 74,
      target_load_focus: "Aeróbico Bajo + Transición Heavy Z3",
      rationale: "Diseñada según Maunder (2021) y Zanini (2025) para minimizar la deriva de GCT y pérdida de rigidez k_leg tras >700 kJ de trabajo mecánico acumulado.",
      garmin_payload: {
        name: "Cortex Durabilidad — Progresivo 72m",
        description: "45 min Z2 estable + 17 min Tempo Z3 en fatiga previa + 10 min enfriamiento.",
        steps: [
          {
            type: "warmup",
            duration_seconds: 600,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "Primeros 10 min muy cómodos"
          },
          {
            type: "active",
            duration_seconds: 2100,
            pace_min_per_km: z2Fast,
            pace_max_per_km: z2Slow,
            note: "35 min crucero aeróbico Z2 eficiente"
          },
          {
            type: "interval",
            duration_seconds: 1020,
            pace_min_per_km: z3Fast,
            pace_max_per_km: z3Slow,
            note: "17 min Tempo Z3 sosteniendo postura y cadencia bajo fatiga"
          },
          {
            type: "cooldown",
            duration_seconds: 600,
            pace_min_per_km: z1Fast,
            pace_max_per_km: z1Slow,
            note: "10 min vuelta a la calma"
          }
        ]
      }
    },
    {
      id: "runner_reactive_strength",
      sport: "strength",
      category: "Fuerza & Economía Neuromuscular",
      badge: "Mejora Rigidez Tendinosa k_leg (+4% RE)",
      estimated_duration_min: 40,
      estimated_tss: 32,
      target_load_focus: "Economía de Carrera & Prevención Lesiones",
      rationale: "Cargas pesadas/controladas sin llegar al fallo mejoran la rigidez del tendón de Aquiles y la Economía de Carrera (RE) en un 3–5% (Blagrove et al., 2018).",
      garmin_payload: {
        name: "Cortex Fuerza — Reactividad & Tendón Running",
        include_warmup: true,
        blocks: [
          {
            sets: 3,
            exercises: [
              { name: "Goblet Squat", reps: 8, note: "Fase concéntrica explosiva (RIR 2)" },
              { name: "Romanian Deadlift", reps: 8, note: "Control excéntrico 3s cadena posterior" }
            ]
          },
          {
            sets: 3,
            exercises: [
              { name: "Bulgarian Split Squat", reps: 8, note: "Estabilidad pélvica monopodal (8 por pierna)" },
              { name: "Standing Calf Raise", reps: 12, note: "Pausa 1s arriba — rigidez sóleo/Aquiles" }
            ]
          },
          {
            sets: 3,
            exercises: [
              { name: "Plank", seconds: 45, note: "Transferencia lumbopélvica anti-extensión" }
            ]
          }
        ]
      }
    }
  ];
}

/**
 * Synthesize today's Closed-Loop AI Coach Prescription from latest Autonomic, Sleep, PMC & Load Focus state.
 */
export function buildDailyCoachPrescription({
  latestAutonomic = null,
  pmcLatest = null,
  athleteProfile = null,
  csModel = null,
  pendingWatchSyncToday = false
}) {
  const templates = buildWorkoutTemplates(athleteProfile, csModel);
  const zones = buildPhysiologicalZones(athleteProfile, csModel);

  const garminReadiness = latestAutonomic?.readiness_score ?? 78;
  const hrvZ = latestAutonomic?.hrv_z_score ?? 0;
  const rhrDelta = latestAutonomic?.rhr_delta ?? 0;
  const sleepScore = latestAutonomic?.sleep_score ?? 82;
  const sleepDebt = latestAutonomic?.sleep_debt_14d_h ?? 1.5;
  const ansQuad = latestAutonomic?.ans_quadrant || "Q1_OPTIMAL";
  const hrvStatus = latestAutonomic?.hrv_status || "BALANCED";
  const acwr = pmcLatest?.acwr_uncoupled ?? 1.0;
  const tsb = pmcLatest?.tsb ?? 0;
  const loadFocusPhrase = athleteProfile?.load_focus_4w?.feedback_phrase || "BALANCED";

  // Multimodal Scientific Readiness Score (0-100)
  const ansComponent = clamp(75 + hrvZ * 14 - Math.max(0, rhrDelta) * 4.5, 25, 99);
  const sleepComponent = clamp(sleepScore - sleepDebt * 2.5, 30, 99);
  const loadComponent = clamp(82 + clamp(tsb, -20, 12) * 0.9 - Math.max(0, acwr - 1.25) * 45, 30, 98);

  const scientificScore = Math.round(
    0.38 * ansComponent +
    0.27 * sleepComponent +
    0.20 * loadComponent +
    0.15 * garminReadiness
  );

  let trafficLight = "VERDE";
  let headline = "Luz Verde Fisiológica — Ventana Óptima para Calidad";
  let recommendedId = "norwegian_threshold";
  const reasons = [];

  if (
    ansQuad === "Q2_SYMPATHETIC_STRESS" ||
    hrvStatus === "LOW" ||
    rhrDelta >= 4 ||
    scientificScore < 62 ||
    acwr > 1.45
  ) {
    trafficLight = "ROJO";
    headline = "Alerta Autonómica Simpática — Priorizar Regeneración o Descanso";
    recommendedId = "recovery_z1";
    if (hrvStatus === "LOW" || hrvZ < -0.6) {
      reasons.push(`VFC nocturna deprimida (${latestAutonomic?.hrv_avg_ms ?? "--"} ms, Z=${hrvZ}, estado ${hrvStatus}) respecto a tu banda SWC personal (${latestAutonomic?.swc_low_ms}–${latestAutonomic?.swc_high_ms} ms).`);
    }
    if (rhrDelta >= 3) {
      reasons.push(`Elevación aguda de FC en reposo (${latestAutonomic?.rhr_bpm} bpm, +${rhrDelta} bpm sobre basal 28d), signo clásico de activación simpática o estrés sistémico.`);
    }
    reasons.push("El protocolo guiado por VFC (Nuuttila et al., 2022) prescribe sustituir series intensas por descanso o Z1 regenerativo (<145 bpm) hasta normalizar el tono vagal.");
  } else if (
    ansQuad === "Q4_ACCUMULATED_FATIGUE" ||
    ansQuad === "Q3_PARASYMPATHETIC_SATURATION" ||
    hrvStatus === "UNBALANCED" ||
    scientificScore < 76 ||
    sleepDebt > 4.5
  ) {
    trafficLight = "AMARILLO";
    headline = "Asimilación Parcial — Consolidar Base Aeróbica Z2 + Economía";
    recommendedId = "aerobic_z2_strides";
    reasons.push(`Estado autonómico en ${latestAutonomic?.ans_label || "transición"} (Score Científico ${scientificScore}/100).`);
    if (sleepDebt > 2.5) {
      reasons.push(`Deuda de sueño ponderada 14d de ${sleepDebt} h: conviene evitar vaciado glicolítico severo hoy.`);
    }
    reasons.push("Una sesión Z2 controlada con 4 rectas alácticas mantiene la rigidez reactiva sin comprometer la recuperación.");
  } else {
    trafficLight = "VERDE";
    if (loadFocusPhrase === "AEROBIC_HIGH_SHORTAGE") {
      headline = "Homeostasis Óptima — Atacar Déficit de Carga Aeróbica Alta (Sub-CS)";
      recommendedId = "norwegian_threshold";
      reasons.push(`Equilibrio vagal óptimo (${latestAutonomic?.hrv_avg_ms} ms dentro del corredor SWC) y frescura mecánica (TSB ${tsb >= 0 ? "+" : ""}${tsb}).`);
      reasons.push("Garmin Load Focus detecta déficit de Carga Aeróbica Alta (291 vs rango óptimo 341–669): hoy es ideal para 4x6 min Sub-Umbral.");
    } else {
      headline = "Ventana de Supercompensación — Calidad Específica o Tirada Progresiva";
      recommendedId = "progressive_durability_long";
      reasons.push(`Sistemas autonómico, circadiano y muscular alineados (Score ${scientificScore}/100, ACWR ${acwr}).`);
    }
  }

  if (pendingWatchSyncToday) {
    reasons.unshift("Nota en vivo: Tu Forerunner 265 aún no ha sincronizado el sueño/VFC de esta mañana; prescripción calculada sobre la última lectura consolidada.");
  }

  const primaryWorkout = templates.find((t) => t.id === recommendedId) || templates[0];

  return {
    scientific_readiness_score: scientificScore,
    garmin_readiness_score: garminReadiness,
    components: {
      autonomic: Math.round(ansComponent),
      sleep_circadian: Math.round(sleepComponent),
      load_freshness: Math.round(loadComponent)
    },
    traffic_light: trafficLight,
    headline,
    reasons,
    load_focus_insight: loadFocusPhrase,
    recommended_workout: primaryWorkout,
    workout_catalog: templates,
    physiological_zones: zones
  };
}

/**
 * EMPIRICAL ADVERSARIAL STRESS-TEST HARNESS FOR MILESTONE 1 TYPES
 *
 * Self-contained type system verification harness for `src/types/telemetry.ts`:
 * 1. ViewId exhaustiveness and compatibility with components
 * 2. Strict typing of Discipline and negative assignment testing
 * 3. Partial vs full instances of CyclingMetrics, SwimmingMetrics, AthleteProfile, PmcDayRow
 * 4. Verification that legacy instances without cycling/swimming properties compile cleanly
 * 5. Type-level negative assertions using @ts-expect-error
 */

import type {
  ViewId,
  Discipline,
  PowerDurationPoint,
  PowerDurationCurve,
  CogganZone,
  CogganPowerZones,
  CyclingMetrics,
  SwimLengthSplit,
  SwolfMetrics,
  SwimmingMetrics,
  AthleteThresholds,
  AthleteCyclingProfile,
  AthleteSwimmingProfile,
  AthleteProfile,
  PmcDayRow,
  ActivityCatalogItem,
  BootstrapPayload,
  ActionableInsightsPayload,
} from "../src/types/telemetry.ts";

function assert(condition: unknown, msg: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${msg}`);
  }
}

// ============================================================================
// 1. VIEWID EXHAUSTIVENESS & COMPATIBILITY
// ============================================================================

const allViewIds: ViewId[] = [
  "command",
  "ai_bridge",
  "biomechanics",
  "telemetry",
  "cycling",
  "swimming",
  "autonomic",
  "pmc",
  "performance",
];

// Exhaustiveness verification: fails at compile time if any ViewId is unhandled
function exhaustView(view: ViewId): string {
  switch (view) {
    case "command":
      return "HOY";
    case "ai_bridge":
      return "IA";
    case "biomechanics":
      return "BIOMEC";
    case "telemetry":
      return "GPS";
    case "cycling":
      return "BIKE";
    case "swimming":
      return "SWIM";
    case "autonomic":
      return "RECOVERY";
    case "pmc":
      return "PMC";
    case "performance":
      return "PERF";
    default: {
      const _exhaustive: never = view;
      return _exhaustive;
    }
  }
}

for (const v of allViewIds) {
  assert(exhaustView(v).length > 0, `ViewId ${v} should resolve`);
}

// Test ActionableInsightsPayload target_view compatibility
const bikeAction: ActionableInsightsPayload["top_action_levers"][0] = {
  rank: 1,
  tag: "BIKE_EFFICIENCY",
  title: "Optimizar cadencia en rodillo",
  metric_badge: "NP 240W",
  impact: "ALTO",
  action: "Mantener 88 rpm",
  cta_label: "Ver Ciclismo",
  target_view: "cycling", // Testing 'cycling' as target_view
  accent: "sky",
};
assert(bikeAction.target_view === "cycling", "bikeAction target_view mismatch");

const swimAction: ActionableInsightsPayload["top_action_levers"][0] = {
  rank: 2,
  tag: "SWIM_SWOLF",
  title: "Reducir SWOLF en series de 100m",
  metric_badge: "SWOLF 36",
  impact: "MEDIO",
  action: "Alargar deslizamiento DPS > 1.6m",
  cta_label: "Ver Natación",
  target_view: "swimming", // Testing 'swimming' as target_view
  accent: "emerald",
};
assert(swimAction.target_view === "swimming", "swimAction target_view mismatch");

// Negative ViewId check
// @ts-expect-error ViewId must not accept arbitrary strings
const invalidView: ViewId = "triathlon_view";
assert((invalidView as unknown) === "triathlon_view", "invalidView should hold value");

// ============================================================================
// 2. DISCIPLINE STRICT TYPING & SUBTYPING
// ============================================================================

const validDisciplines: Discipline[] = [
  "running",
  "cycling",
  "swimming",
  "strength",
  "transition",
  "other",
];

function exhaustDiscipline(d: Discipline): string {
  switch (d) {
    case "running":
      return "RUN";
    case "cycling":
      return "BIKE";
    case "swimming":
      return "SWIM";
    case "strength":
      return "STRENGTH";
    case "transition":
      return "BRICK";
    case "other":
      return "OTHER";
    default: {
      const _exhaustive: never = d;
      return _exhaustive;
    }
  }
}

for (const d of validDisciplines) {
  assert(exhaustDiscipline(d).length > 0, `Discipline ${d} should resolve`);
}

// Negative Discipline checks
// @ts-expect-error Discipline must reject unknown sports
const invalidDiscipline1: Discipline = "rowing";
// @ts-expect-error Discipline must reject empty string
const invalidDiscipline2: Discipline = "";
// @ts-expect-error Discipline must reject numbers
const invalidDiscipline3: Discipline = 42;
assert((invalidDiscipline1 as unknown) === "rowing", "inv1");
assert((invalidDiscipline2 as unknown) === "", "inv2");
assert((invalidDiscipline3 as unknown) === 42, "inv3");

// ============================================================================
// 3. PARTIAL VS FULL INSTANCES (OPTIONALITY & NULLABILITY)
// ============================================================================

// 3.1 CyclingMetrics
const emptyCycling: CyclingMetrics = {};
const minimalCycling: CyclingMetrics = {
  normalized_power_w: 250,
  intensity_factor: 0.96,
};
const nullableCycling: CyclingMetrics = {
  avg_cadence_rpm: null,
  normalized_power_w: null,
  power_duration_curve: null,
  coggan_zones: null,
  power_zones: null,
};

const fullCycling: CyclingMetrics = {
  avg_cadence_rpm: 88,
  max_cadence_rpm: 110,
  avg_power_w: 235,
  max_power_w: 750,
  normalized_power_w: 252,
  intensity_factor: 0.969,
  training_stress_score: 145.2,
  variability_index: 1.072,
  total_work_kj: 1240,
  left_right_balance: "50/50",
  speed_kmh: 34.2,
  ftp_used: 260,
  power_duration_curve: [
    { duration_s: 5, label: "5s", watts: 850, watts_per_kg: 11.64 },
    { duration_s: 60, label: "1m", watts: 480, watts_per_kg: 6.57 },
    { duration_s: 300, label: "5m", watts: 310, watts_per_kg: 4.24 },
    { duration_s: 1200, label: "20m", watts: 270, watts_per_kg: 3.69 },
    { duration_s: 3600, label: "60m", watts: 260, watts_per_kg: 3.56 },
  ],
  power_duration_points: [
    { duration_s: 5, duration_seconds: 5, label: "5s", watts: 850, work_kj: 4.25, activity_id: "act-1", date: "2026-10-10" },
  ],
  coggan_zones: [
    { zone: 1, name: "Recuperación Activa", min_watts: 0, max_watts: 142, seconds_in_zone: 300, pct_time: 0.1, color: "#94a3b8" },
    { zone: 2, name: "Resistencia Aeróbica", min_watts: 143, max_watts: 195, seconds_in_zone: 1800, pct_time: 0.6, color: "#38bdf8" },
  ],
  power_zones: {
    ftp_watts: 260,
    zones: [
      { zone: 1, name: "Z1", min_watts: 0, max_watts: 142 },
      { zone: 2, name: "Z2", min_watts: 143, max_watts: 195 },
      { zone: 3, name: "Z3", min_watts: 196, max_watts: 234 },
      { zone: 4, name: "Z4", min_watts: 235, max_watts: 273 },
      { zone: 5, name: "Z5", min_watts: 274, max_watts: 312 },
      { zone: 6, name: "Z6", min_watts: 313, max_watts: 390 },
      { zone: 7, name: "Z7", min_watts: 391, max_watts: null },
    ],
  },
};

assert(emptyCycling.normalized_power_w === undefined, "emptyCycling.normalized_power_w");
assert(minimalCycling.normalized_power_w === 250, "minimalCycling.normalized_power_w");
assert(nullableCycling.normalized_power_w === null, "nullableCycling.normalized_power_w");
assert(fullCycling.ftp_used === 260, "fullCycling.ftp_used");

// 3.2 SwimmingMetrics
const emptySwim: SwimmingMetrics = {};
const minimalSwim: SwimmingMetrics = {
  average_swolf: 38,
  avg_pace_100m: "1:32",
};
const fullSwim: SwimmingMetrics = {
  pool_length_meters: 25,
  total_lengths: 60,
  active_lengths: 60,
  average_swolf: 36,
  best_swolf: 32,
  total_strokes: 720,
  average_strokes_per_length: 12,
  average_stroke_distance_m: 1.85,
  average_swim_cadence_spm: 32,
  avg_pace_100m: "1:28",
  stroke_type: "FREESTYLE",
  distance_per_stroke_m: 1.85,
  swolf_metrics: {
    average_swolf: 36,
    best_swolf: 32,
    efficiency_rating: "EXCELLENT",
    distance_per_stroke_m: 1.85,
    stroke_count_avg: 12,
  },
  length_splits: [
    { length_index: 1, duration_seconds: 22.0, stroke_count: 12, stroke_type: "FREESTYLE", swolf: 34, pace_100m_sec: 88, pace_100m_formatted: "1:28", distance_meters: 25, avg_cadence_spm: 32 },
  ],
  css_speed_mps: 1.136,
  css_pace_100m: "1:28 /100m",
  swim_intensity_factor: 1.0,
  s_tss: 45.2,
  pool_lengths_count: 60,
  is_open_water: false,
};

assert(emptySwim.average_swolf === undefined, "emptySwim");
assert(minimalSwim.average_swolf === 38, "minimalSwim");
assert(fullSwim.is_open_water === false, "fullSwim");

// 3.3 AthleteThresholds
const legacyThresholds: AthleteThresholds = {
  lthr_bpm: 181,
  ltp_speed_mps: 4.02,
  ltp_pace_min_km: "4:09",
  rftp_watts: 357,
  rftp_w_per_kg: 4.89,
  max_hr_bpm: 196,
  resting_hr_bpm: 48,
};

const multisportThresholds: AthleteThresholds = {
  ...legacyThresholds,
  cycling_ftp_watts: 260,
  cycling_ftp_w_per_kg: 3.56,
  swimming_css_sec_100m: 88,
  swimming_css_mps: 1.136,
  swimming_css_pace_100m: "1:28 /100m",
};

assert(legacyThresholds.cycling_ftp_watts === undefined, "legacyThresholds cycling");
assert(multisportThresholds.cycling_ftp_watts === 260, "multisportThresholds cycling");

// 3.4 PmcDayRow
const legacyPmcRow: PmcDayRow = {
  date: "2026-11-08",
  daily_tss: 85.5,
  daily_trimp: 110,
  distance_km: 10.08,
  duration_min: 52,
  activities_count: 1,
  activity_names: ["Rodaje Z2"],
  ctl: 65.4,
  atl: 72.1,
  tsb: -6.7,
  tsb_eod: -6.7,
  ramp_rate_7d: 1.2,
  acwr_uncoupled: 1.05,
  acwr_ewma: 1.02,
  foster_monotony: 1.4,
  foster_strain: 119.7,
  weekly_tss_7d: 354.1,
  garmin_acute_load: 450,
  garmin_chronic_load: 480,
};

const multisportPmcRow: PmcDayRow = {
  ...legacyPmcRow,
  running_tss: 85.5,
  cycling_tss: 65.0,
  swimming_tss: 35.0,
  running_km: 10.08,
  cycling_km: 32.5,
  swimming_km: 2.0,
  impact_ctl: 45.2,
  non_impact_ctl: 20.2,
};

assert(legacyPmcRow.running_tss === undefined, "legacyPmcRow running_tss");
assert(multisportPmcRow.running_tss === 85.5, "multisportPmcRow running_tss");
assert(multisportPmcRow.non_impact_ctl === 20.2, "multisportPmcRow non_impact_ctl");

// ============================================================================
// 4. LEGACY BACKWARDS COMPATIBILITY VERIFICATION
// ============================================================================

const legacyAthleteProfile: AthleteProfile = {
  gender: "MALE",
  height_cm: 180,
  leg_length_m: 0.85,
  weight_kg: 73.0,
  vo2_max_running: 58.5,
  thresholds: legacyThresholds,
  hr_zones_config: {
    method: "KARVONEN",
    z1_floor: 130,
    z2_floor: 145,
    z3_floor: 160,
    z4_floor: 175,
    z5_floor: 185,
    max_hr: 196,
  },
  schedule_preferences: {
    available_days: ["mon", "wed", "fri", "sat", "sun"],
    preferred_long_days: ["sun"],
  },
  primary_device: {
    name: "Forerunner 265",
  },
  load_focus_4w: null,
};

assert(legacyAthleteProfile.cycling === undefined, "legacy profile cycling");
assert(legacyAthleteProfile.swimming === undefined, "legacy profile swimming");
assert(legacyAthleteProfile.vo2_max_cycling === undefined, "legacy profile vo2_max_cycling");

const legacyActivityItem: ActivityCatalogItem = {
  activity_id: "20261108-legacy-run",
  name: "Rodaje Continuo",
  location_name: "Madrid",
  activity_type: "running",
  start_time: "2026-11-08T08:00:00Z",
  date: "2026-11-08",
  distance_km: 10.0,
  distance_meters: 10000,
  duration_min: 50,
  duration_seconds: 3000,
  avg_pace: "5:00",
  avg_gap_pace: "4:58",
  avg_speed_mps: 3.33,
  avg_gap_speed_mps: 3.35,
  avg_heart_rate: 152,
  max_heart_rate: 168,
  avg_power: 280,
  normalised_power: 285,
  elevation_gain_meters: 65,
  calories: 720,
  training_effect_aerobic: 3.8,
  training_effect_anaerobic: 0.2,
  training_effect_label: "AEROBIC_BASE",
  total_work_kj: 840,
  recovery_hr_2min_bpm: 38,
  running_dynamics: null,
  weather: null,
  loads: {
    banister_trimp: 95.0,
    lucia_trimp: 90.0,
    power_rss: 85.0,
    r_tss: 88.0,
    garmin_epoc_load: 120,
    unified_tss: 88.0,
  },
  durability_summary: null,
  has_stream: false,
  route_preview: [],
  splits_count: 10,
};

assert(legacyActivityItem.discipline === undefined, "legacy item discipline");
assert(legacyActivityItem.cycling_metrics === undefined, "legacy item cycling_metrics");
assert(legacyActivityItem.swimming_metrics === undefined, "legacy item swimming_metrics");
assert(legacyActivityItem.c_tss === undefined, "legacy item c_tss");

// ============================================================================
// 5. NEGATIVE COMPILATION ASSERTIONS (@ts-expect-error)
// ============================================================================

// @ts-expect-error PowerDurationPoint must require duration_s
const badPdp1: PowerDurationPoint = { label: "5s", watts: 800 };

// @ts-expect-error PowerDurationPoint must require watts
const badPdp2: PowerDurationPoint = { duration_s: 5, label: "5s" };

// @ts-expect-error CogganZone must require zone number
const badCoggan1: CogganZone = { name: "Z1", min_watts: 0 };

// @ts-expect-error CogganZone must require min_watts
const badCoggan2: CogganZone = { zone: 1, name: "Z1" };

// @ts-expect-error AthleteCyclingProfile must require ftp_watts
const badCyclingProf1: AthleteCyclingProfile = { ftp_w_per_kg: 3.56 };

// @ts-expect-error AthleteCyclingProfile must require ftp_w_per_kg
const badCyclingProf2: AthleteCyclingProfile = { ftp_watts: 260 };

// @ts-expect-error AthleteSwimmingProfile must require css_sec_100m
const badSwimProf1: AthleteSwimmingProfile = { css_pace_100m: "1:28", css_mps: 1.136, pool_length_m: 25 };

// @ts-expect-error AthleteSwimmingProfile must require pool_length_m
const badSwimProf2: AthleteSwimmingProfile = { css_sec_100m: 88, css_pace_100m: "1:28", css_mps: 1.136 };

assert(badPdp1 !== undefined, "badPdp1");
assert(badPdp2 !== undefined, "badPdp2");
assert(badCoggan1 !== undefined, "badCoggan1");
assert(badCoggan2 !== undefined, "badCoggan2");
assert(badCyclingProf1 !== undefined, "badCyclingProf1");
assert(badCyclingProf2 !== undefined, "badCyclingProf2");
assert(badSwimProf1 !== undefined, "badSwimProf1");
assert(badSwimProf2 !== undefined, "badSwimProf2");

// Probing index signature constraint: data/athlete/profile.json embeds curve array inside power_duration_records
const profileFromJson: AthleteProfile = {
  gender: "MALE",
  height_cm: 180,
  leg_length_m: 0.85,
  weight_kg: 73.0,
  vo2_max_running: 58.5,
  thresholds: legacyThresholds,
  hr_zones_config: {
    method: "KARVONEN",
    z1_floor: 130,
    z2_floor: 145,
    z3_floor: 160,
    z4_floor: 175,
    z5_floor: 185,
    max_hr: 196,
  },
  schedule_preferences: {
    available_days: ["mon"],
    preferred_long_days: ["sun"],
  },
  primary_device: {
    name: "Forerunner 265",
  },
  load_focus_4w: null,
  cycling: {
    ftp_watts: 260,
    ftp_w_per_kg: 3.56,
    // @ts-expect-error AthleteCyclingProfile index signature [key: string]: number | undefined rejects curve array
    power_duration_records: {
      p5s: 850,
      p1m: 480,
      p5m: 310,
      p20m: 270,
      p60m: 260,
      curve: [
        { duration_sec: 5, label: "5s", watts: 850, w_per_kg: 11.64 },
      ],
    },
  },
};
assert(profileFromJson !== undefined, "profileFromJson");

export const EMPIRICAL_TYPE_VERIFICATION = "ALL_PASSED";

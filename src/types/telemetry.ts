export type ViewId =
  | "command"
  | "ai_bridge"
  | "biomechanics"
  | "telemetry"
  | "cycling"
  | "swimming"
  | "autonomic"
  | "pmc"
  | "performance";

export type Discipline =
  | "running"
  | "cycling"
  | "swimming"
  | "strength"
  | "transition"
  | "other";

export interface PowerDurationPoint {
  duration_s: number;
  duration_seconds?: number;
  label: string;
  watts: number;
  watts_per_kg?: number | null;
  work_kj?: number | null;
  activity_id?: string | null;
  date?: string | null;
}

export type PowerDurationCurve = PowerDurationPoint[];

export interface CogganZone {
  zone: number;
  name: string;
  min_pct?: number;
  max_pct?: number | null;
  min_watts: number;
  max_watts?: number | null;
  seconds_in_zone?: number;
  pct_time?: number;
  color?: string;
}

export interface CogganPowerZones {
  ftp_watts?: number;
  zones: CogganZone[];
  z1?: CogganZone;
  z2?: CogganZone;
  z3?: CogganZone;
  z4?: CogganZone;
  z5?: CogganZone;
  z6?: CogganZone;
  z7?: CogganZone;
}

export interface CyclingMetrics {
  avg_cadence_rpm?: number | null;
  max_cadence_rpm?: number | null;
  avg_power_w?: number | null;
  max_power_w?: number | null;
  normalized_power_w?: number | null;
  intensity_factor?: number | null;
  training_stress_score?: number | null;
  variability_index?: number | null;
  total_work_kj?: number | null;
  left_right_balance?: string | null;
  speed_kmh?: number | null;
  power_duration_curve?: PowerDurationPoint[] | null;
  power_duration_points?: PowerDurationPoint[] | null;
  coggan_zones?: CogganZone[] | null;
  power_zones?: CogganZone[] | CogganPowerZones | null;
  ftp_used?: number | null;
}

export interface SwimLengthSplit {
  length_index: number;
  duration_seconds: number;
  stroke_count?: number | null;
  stroke_type?: string | null;
  swolf?: number | null;
  pace_100m_sec?: number | null;
  pace_100m_formatted?: string | null;
  distance_meters?: number | null;
  avg_cadence_spm?: number | null;
}

export interface SwolfMetrics {
  average_swolf: number | null;
  best_swolf?: number | null;
  efficiency_rating?: string | null;
  distance_per_stroke_m?: number | null;
  stroke_count_avg?: number | null;
}

export interface SwimmingMetrics {
  pool_length_meters?: number | null;
  total_lengths?: number | null;
  active_lengths?: number | null;
  average_swolf?: number | null;
  best_swolf?: number | null;
  total_strokes?: number | null;
  average_strokes_per_length?: number | null;
  average_stroke_distance_m?: number | null;
  average_swim_cadence_spm?: number | null;
  avg_pace_100m?: string | null;
  stroke_type?: string | null;
  distance_per_stroke_m?: number | null;
  swolf_metrics?: SwolfMetrics | null;
  length_splits?: SwimLengthSplit[] | null;
  css_speed_mps?: number | null;
  css_pace_100m?: string | null;
  swim_intensity_factor?: number | null;
  s_tss?: number | null;
  pool_lengths_count?: number | null;
  is_open_water?: boolean;
}

export interface AthleteThresholds {
  lthr_bpm: number;
  ltp_speed_mps: number;
  ltp_pace_min_km: string;
  rftp_watts: number;
  rftp_w_per_kg: number;
  max_hr_bpm: number;
  resting_hr_bpm: number;
  lt_detected_at?: string;
  cycling_ftp_watts?: number;
  cycling_ftp_w_per_kg?: number;
  swimming_css_sec_100m?: number;
  swimming_css_mps?: number;
  swimming_css_pace_100m?: string;
}

export interface AthleteCyclingProfile {
  ftp_watts: number;
  ftp_w_per_kg: number;
  lthr_bpm?: number;
  max_hr_bpm?: number;
  power_duration_records?: {
    "5s"?: number;
    "1m"?: number;
    "5m"?: number;
    "20m"?: number;
    "60m"?: number;
    [key: string]: number | undefined;
  } | PowerDurationPoint[];
  power_zones?: CogganZone[] | CogganPowerZones;
  coggan_zones?: CogganZone[];
}

export interface AthleteSwimmingProfile {
  css_sec_100m: number;
  css_pace_100m: string;
  css_mps: number;
  pool_length_m: number;
  preferred_pool_lengths?: number[];
  css_test_date?: string | null;
  lthr_bpm?: number;
  max_hr_bpm?: number;
}

export interface LoadFocus4W {
  calendar_date: string;
  aerobic_low: number;
  aerobic_low_target_min: number;
  aerobic_low_target_max: number;
  aerobic_high: number;
  aerobic_high_target_min: number;
  aerobic_high_target_max: number;
  anaerobic: number;
  anaerobic_target_min: number;
  anaerobic_target_max: number;
  feedback_phrase: string;
}

export interface AthleteProfile {
  user_id?: number;
  gender: string;
  birth_date?: string;
  height_cm: number;
  leg_length_m: number;
  weight_kg: number;
  vo2_max_running: number;
  vo2_max_cycling?: number | null;
  thresholds: AthleteThresholds;
  hr_zones_config: {
    method: string;
    z1_floor: number;
    z2_floor: number;
    z3_floor: number;
    z4_floor: number;
    z5_floor: number;
    max_hr: number;
  };
  schedule_preferences: {
    available_days: string[];
    preferred_long_days: string[];
  };
  primary_device: {
    device_id?: number | null;
    name: string;
    image_url?: string | null;
  };
  load_focus_4w: LoadFocus4W | null;
  cycling?: AthleteCyclingProfile | null;
  swimming?: AthleteSwimmingProfile | null;
  race_predictions?: Record<string, number | string>;
  endurance_score?: number | null;
  hill_score?: number | null;
  body_composition_history?: Array<{
    date: string;
    weight_kg: number;
    body_fat_pct?: number | null;
    body_water_pct?: number | null;
    muscle_mass_kg?: number | null;
    bmi?: number | null;
  }>;
  gear?: any[];
}

export interface PersonalRecord {
  type_id: number;
  record_type: string;
  label: string;
  unit: string;
  raw_value: number;
  value_seconds: number | null;
  value_meters: number | null;
  formatted: string;
  activity_id: string | null;
  activity_name: string | null;
  activity_type: string | null;
  record_date: string;
}

export interface SavedWorkoutItem {
  workout_id: string;
  name: string;
  description?: string | null;
  sport: string;
  estimated_duration_sec?: number | null;
  updated_at?: string | null;
}

export interface PhysiologicalZoneRow {
  zone: string;
  name: string;
  domain: string;
  pace_range: string;
  hr_range: string;
  power_range: string;
  color: string;
}

export interface RunningStepInput {
  type: "warmup" | "cooldown" | "interval" | "recovery" | "rest" | "active";
  duration_seconds?: number | null;
  distance_meters?: number | null;
  pace_min_per_km?: string | null;
  pace_max_per_km?: string | null;
  note?: string | null;
}

export interface RunningRepeatInput {
  iterations: number;
  steps: RunningStepInput[];
}

export interface RunningWorkoutPayload {
  name: string;
  description?: string | null;
  steps: Array<RunningStepInput | RunningRepeatInput>;
}

export interface StrengthExerciseInput {
  name: string;
  reps?: number | null;
  seconds?: number | null;
  weight?: number | null;
  weight_unit?: string;
  note?: string | null;
}

export interface StrengthWorkoutPayload {
  name: string;
  include_warmup?: boolean;
  blocks: Array<{
    sets: number;
    exercises: StrengthExerciseInput[];
  }>;
}

export interface WorkoutTemplate {
  id: string;
  sport: "running" | "strength";
  category: string;
  badge: string;
  estimated_duration_min: number;
  estimated_tss: number;
  target_load_focus: string;
  rationale: string;
  garmin_payload: RunningWorkoutPayload | StrengthWorkoutPayload;
}

export interface CoachPrescription {
  scientific_readiness_score: number;
  garmin_readiness_score: number;
  components: {
    autonomic: number;
    sleep_circadian: number;
    load_freshness: number;
  };
  traffic_light: "VERDE" | "AMARILLO" | "ROJO";
  headline: string;
  reasons: string[];
  load_focus_insight: string;
  recommended_workout: WorkoutTemplate;
  workout_catalog: WorkoutTemplate[];
  physiological_zones: PhysiologicalZoneRow[];
}

export interface AutonomicDayRow {
  date: string;
  readiness_score: number | null;
  recovery_time_hours: number;
  hrv_avg_ms: number | null;
  hrv_5min_high_ms: number | null;
  hrv_status: string;
  ln_rmssd: number | null;
  ln_rmssd_7d_mean: number | null;
  hrv_7d_mean_ms: number | null;
  ln_rmssd_cv_7d_pct: number | null;
  swc_low_ln: number;
  swc_high_ln: number;
  swc_low_ms: number;
  swc_high_ms: number;
  garmin_baseline_low_ms: number;
  garmin_baseline_high_ms: number;
  hrv_z_score: number;
  rhr_bpm: number | null;
  rhr_baseline_28d: number;
  rhr_delta: number;
  rhr_z_score: number;
  ans_quadrant: string;
  ans_label: string;
  sleep_score: number | null;
  sleep_hours: number;
  deep_sleep_min: number;
  rem_sleep_min: number;
  light_sleep_min: number;
  awake_min: number;
  nap_min: number;
  restorative_sleep_pct: number | null;
  sleep_debt_14d_h: number;
  sri_score: number | null;
  overnight_hrv_slope: number | null;
  body_battery: number | null;
  body_battery_recharge: number | null;
  body_battery_drain: number | null;
  stress_avg: number | null;
  stress_high_min: number | null;
  respiration_sleep_brpm: number | null;
  spo2_avg_pct: number | null;
  steps: number | null;
  active_calories: number | null;
  vo2_max: number | null;
  traffic_light: string;
  ctl: number | null;
  atl: number | null;
  tsb: number | null;
  acwr: number | null;
}

export interface PmcDayRow {
  date: string;
  daily_tss: number;
  daily_trimp: number;
  distance_km: number;
  duration_min: number;
  activities_count: number;
  activity_names: string[];
  ctl: number;
  atl: number;
  tsb: number;
  tsb_eod: number;
  ramp_rate_7d: number;
  acwr_uncoupled: number;
  acwr_ewma: number;
  foster_monotony: number;
  foster_strain: number;
  weekly_tss_7d: number;
  garmin_acute_load: number | null;
  garmin_chronic_load: number | null;
  running_tss?: number;
  cycling_tss?: number;
  swimming_tss?: number;
  running_km?: number;
  cycling_km?: number;
  swimming_km?: number;
  impact_ctl?: number;
  non_impact_ctl?: number;
}

export interface PmcProjectionPoint {
  date: string;
  projected_tss: number;
  ctl: number;
  atl: number;
  tsb: number;
}

export interface TidWindowSummary {
  window_days: number | null;
  sessions_count: number;
  total_hours: number;
  pctLow: number;
  pctMid: number;
  pctHigh: number;
  five_zones_pct: number[];
  polarization_index: number;
  tid_classification: string;
  isPolarized: boolean;
}

export interface ActivityCatalogItem {
  activity_id: string;
  name: string;
  location_name: string | null;
  activity_type: string;
  discipline?: Discipline | string;
  start_time: string;
  date: string;
  distance_km: number;
  distance_meters: number;
  duration_min: number;
  duration_seconds: number;
  avg_pace: string | null;
  avg_gap_pace: string | null;
  avg_speed_mps: number | null;
  avg_gap_speed_mps: number | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  avg_power: number | null;
  normalised_power: number | null;
  elevation_gain_meters: number;
  calories: number | null;
  training_effect_aerobic: number | null;
  training_effect_anaerobic: number | null;
  training_effect_label: string | null;
  total_work_kj: number | null;
  recovery_hr_2min_bpm: number | null;
  running_dynamics: {
    avg_cadence_spm?: number | null;
    max_cadence_spm?: number | null;
    avg_stride_length_cm?: number | null;
    avg_ground_contact_time_ms?: number | null;
    avg_vertical_oscillation_cm?: number | null;
    avg_vertical_ratio_pct?: number | null;
  } | null;
  cycling_metrics?: CyclingMetrics | null;
  swimming_metrics?: SwimmingMetrics | null;
  weather: {
    temp_c?: number | null;
    apparent_temp_c?: number | null;
    dew_point_c?: number | null;
    humidity_pct?: number | null;
    wind_speed_kmh?: number | null;
    condition?: string | null;
  } | null;
  loads: {
    banister_trimp: number;
    lucia_trimp: number;
    power_rss: number | null;
    r_tss: number | null;
    c_tss?: number | null;
    s_tss?: number | null;
    garmin_epoc_load: number | null;
    unified_tss: number;
  };
  c_tss?: number | null;
  s_tss?: number | null;
  durability_summary: {
    decoupling_pct: number | null;
    decoupling_band: string;
    durability_score: number | null;
    efficiency_factor: number | null;
    efficiency_factor_power: number | null;
    k_leg_kn_m: number | null;
    k_vert_kn_m: number | null;
    duty_factor_pct: number | null;
    peak_vgrf_bw: number | null;
    running_effectiveness: number | null;
    ecor_kj_kg_km: number | null;
    thermal_penalty_pct: number | null;
  } | null;
  has_stream: boolean;
  route_preview: Array<[number, number]>;
  splits_count: number;
}

export interface ActivityFullDetail extends ActivityCatalogItem {
  splits: Array<{
    split_index: number;
    distance_meters: number;
    duration_seconds: number;
    avg_heart_rate: number | null;
    max_heart_rate: number | null;
    avg_speed_mps: number | null;
    avg_gap_speed_mps: number | null;
    pace_min_km: string | null;
    gap_pace_min_km: string | null;
    elevation_gain_meters: number;
    elevation_loss_meters: number;
    avg_power: number | null;
    normalised_power: number | null;
    avg_cadence_spm: number | null;
    avg_gct_ms: number | null;
    avg_stride_cm: number | null;
    avg_vert_osc_cm: number | null;
  }>;
  typed_splits?: Array<{
    index: number;
    type: string;
    distance_meters: number | null;
    duration_seconds: number | null;
    pace_min_km: string | null;
    avg_hr: number | null;
    avg_power: number | null;
    avg_cadence_spm: number | null;
    avg_gct_ms: number | null;
  }>;
  hr_zones: Array<{
    zone_number: number;
    zone_name: string;
    seconds_in_zone: number;
    zone_low_boundary?: number | null;
  }>;
  power_zones?: Array<{
    zone_number: number;
    seconds_in_zone: number;
    zone_low_watts?: number | null;
  }>;
  gps_polyline?: Array<[number, number]>;
  analytics: {
    decoupling_pct: number | null;
    decoupling_gap_pct: number | null;
    decoupling_power_pct: number | null;
    decoupling_status: string;
    decoupling_band: string;
    efficiency_factor: number | null;
    efficiency_factor_power: number | null;
    gct_drift_pct: number | null;
    k_leg_retention_pct: number | null;
    durability_score: number | null;
    work_quartiles: Array<{
      quartile: string;
      work_range_kj: string;
      work_mid_kj: number;
      avg_gap_pace: string;
      avg_hr_bpm: number;
      avg_power_w: number | null;
      ef_gap: number | null;
      ef_power: number | null;
      avg_gct_ms: number | null;
      avg_k_leg_kn_m: number | null;
    }>;
    spring_mass: {
      flight_time_ms: number;
      duty_factor_pct: number;
      peak_vgrf_kn: number;
      peak_vgrf_bw: number;
      com_stance_excursion_cm: number;
      garmin_vert_osc_cm: number | null;
      k_vert_kn_m: number;
      leg_compression_cm: number;
      k_leg_kn_m: number;
      k_leg_dimensionless: number;
      stiffness_rating: string;
    } | null;
    power_metrics: {
      watts_per_kg: number;
      np_watts_per_kg: number;
      running_effectiveness: number;
      gap_effectiveness: number;
      ecor_kj_kg_km: number;
      variability_index: number;
      intensity_factor: number | null;
    } | null;
    thermal: {
      temp_c: number;
      dew_point_c: number;
      humidity_pct: number | null;
      wind_speed_kmh: number | null;
      thermal_sum_index: number;
      pace_penalty_pct: number;
      stress_band: string;
      ideal_12c_pace_min_km: string | null;
    } | null;
  };
  stream?: {
    activity_id: string;
    sample_count: number;
    cs_mps: number;
    d_prime_m: number;
    channels: {
      elapsed_s: Array<number | null>;
      distance_m: Array<number | null>;
      lat: Array<number | null>;
      lon: Array<number | null>;
      elevation_m: Array<number | null>;
      hr_bpm: Array<number | null>;
      speed_mps: Array<number | null>;
      gap_speed_mps: Array<number | null>;
      pace_sec_km: Array<number | null>;
      gap_pace_sec_km: Array<number | null>;
      power_w: Array<number | null>;
      work_kj: Array<number | null>;
      cadence_spm: Array<number | null>;
      gct_ms: Array<number | null>;
      vert_osc_cm: Array<number | null>;
      vert_ratio_pct?: Array<number | null>;
      stride_cm: Array<number | null>;
      perf_cond?: Array<number | null>;
      d_prime_bal_m: Array<number | null>;
    };
  } | null;
}

export interface BiomechanicsPillar {
  id: string;
  label: string;
  score: number;
  value_formatted: string;
  subvalue: string;
  status: string;
  color: string;
}

export interface SpeedBiomechBand {
  id: string;
  label: string;
  pace_range: string;
  samples: number;
  avg_pace: string;
  avg_speed_mps: number;
  gct_ms: number | null;
  cadence_spm: number | null;
  stride_m: number | null;
  stride_height_pct: number | null;
  vert_osc_cm: number | null;
  vert_ratio_pct: number | null;
  power_w: number | null;
  k_leg_kn_m: number | null;
  duty_factor_pct: number | null;
}

export interface BiomechanicsLabPayload {
  overall_score: number;
  rating: string;
  summary_headline: string;
  easy_baseline: {
    gct_ms: number;
    gct_delta_vs_initial_ms: number;
    cadence_spm: number;
    stride_m: number;
    stride_height_pct: number;
    vert_osc_cm: number;
    vert_ratio_pct: number;
    vr_delta_vs_initial_pct: number;
    k_leg_kn_m: number;
    overstride_risk: "BAJO" | "MODERADO" | "ALTO";
  };
  pillars: BiomechanicsPillar[];
  speed_profile: SpeedBiomechBand[];
  terrain_profile: Array<{
    id: string;
    label: string;
    samples: number;
    avg_pace: string;
    gct_ms: number | null;
    cadence_spm: number | null;
    stride_m: number | null;
    vert_ratio_pct: number | null;
    power_w: number | null;
  }>;
  fatigue_drift: {
    analyzed_runs_count: number;
    avg_delta_gct_ms: number;
    avg_delta_cadence_spm: number;
    avg_delta_vert_ratio_pct: number;
    verdict: string;
    runs: Array<{
      activity_id: string;
      date: string;
      name: string;
      distance_km: number;
      q1_gct_ms: number;
      q4_gct_ms: number;
      delta_gct_ms: number;
      q1_cadence_spm: number;
      q4_cadence_spm: number;
      delta_cadence_spm: number;
      q1_vert_ratio_pct: number | null;
      q4_vert_ratio_pct: number | null;
      delta_vert_ratio_pct: number | null;
      k_leg_change_pct: number | null;
    }>;
  };
  longitudinal_runs: Array<{
    activity_id: string;
    date: string;
    name: string;
    distance_km: number;
    avg_pace: string | null;
    avg_speed_mps: number | null;
    avg_hr: number | null;
    avg_power: number | null;
    gct_ms: number | null;
    cadence_spm: number | null;
    stride_m: number | null;
    stride_height_pct: number | null;
    vert_osc_cm: number | null;
    vert_ratio_pct: number | null;
    k_leg_kn_m: number | null;
    k_vert_kn_m: number | null;
    duty_factor_pct: number | null;
    peak_vgrf_bw: number | null;
    flight_time_ms: number | null;
    is_easy_aerobic: boolean;
  }>;
  easy_pace_runs: Array<{
    activity_id: string;
    date: string;
    name: string;
    avg_pace: string | null;
    gct_ms: number | null;
    cadence_spm: number | null;
    stride_m: number | null;
    vert_osc_cm: number | null;
    vert_ratio_pct: number | null;
    k_leg_kn_m: number | null;
  }>;
  drills: Array<{
    id: string;
    priority: string;
    metric_focus: string;
    title: string;
    why: string;
    protocol: string;
  }>;
}

export interface ActionableInsightsPayload {
  iso_hr_progression: {
    reference_hr_bpm: number;
    current_pace_formatted: string;
    initial_pace_formatted: string;
    seconds_faster_per_km: number;
    headline: string;
    series: Array<{
      activity_id: string;
      date: string;
      name: string;
      pace_sec_km: number;
      pace_formatted: string;
      speed_mps: number;
    }>;
  };
  weekly_envelope: {
    current_7d_km: number;
    chronic_weekly_km: number;
    min_safe_km: number;
    optimal_target_km: number;
    max_safe_km: number;
    safe_long_run_km: number;
    completion_pct: number;
    status: string;
  };
  pacing_discipline: {
    avg_second_half_slowdown_sec_km: number;
    even_or_negative_split_pct: number;
    km1_overpace_sec_km: number;
    verdict: string;
  };
  consistency: {
    active_weeks_pct: number;
    active_weeks_count: number;
    total_weeks_analyzed: number;
  };
  top_action_levers: Array<{
    rank: number;
    tag: string;
    title: string;
    metric_badge: string;
    impact: string;
    action: string;
    cta_label: string;
    target_view: ViewId;
    accent: "rose" | "emerald" | "sky" | "violet";
  }>;
}

export interface DailyFullDetail {
  date: string;
  sleep_kinetics?: {
    hrv_5min_curve: Array<{ offset_min: number; timestamp_gmt?: string; hrv_ms: number }>;
    hypnogram: Array<{ start_gmt: string; end_gmt: string; stage_code: number; stage: string }>;
  };
  autonomic?: AutonomicDayRow | null;
  overnight_kinetics_summary?: {
    samples_count: number;
    slope_ms_per_hour: number;
    r: number;
    first_half_avg_ms: number;
    second_half_avg_ms: number;
    min_5m_ms: number;
    max_5m_ms: number;
    kinetics_status: string;
  } | null;
}

export interface RacePredictionEntry {
  key: string;
  label: string;
  distance_m: number;
  consensus_seconds: number;
  consensus_formatted: string;
  optimistic_formatted: string;
  conservative_formatted: string;
  target_pace_min_km: string;
  target_power_w: number;
  pct_of_cs: number;
  readiness_limiting_factor: string;
  models: {
    garmin_firstbeat: { seconds: number; formatted: string; pace: string };
    daniels_vdot: { seconds: number; formatted: string; pace: string };
    riegel_individual: { seconds: number; formatted: string; pace: string };
    cs_durability: { seconds: number; formatted: string; pace: string };
  };
}

export interface BootstrapPayload {
  syncing?: boolean;
  meta: {
    generated_at: string;
    today_date: string;
    latest_synced_date: string;
    pending_watch_sync_today: boolean;
    sync_gaps?: {
      today: string;
      daily: {
        latest_date: string | null;
        earliest_date: string | null;
        days_behind: number;
        missing_dates_count: number;
        missing_dates: string[];
        has_gap: boolean;
      };
      activities: {
        latest_activity_date: string | null;
        latest_activity_id: string | null;
        days_behind: number;
        missing_details_count: number;
        missing_streams_count: number;
        has_gap: boolean;
      };
      recommended_params: {
        limit: number;
        enrich_activities: number;
        stream_limit: number;
        enrich_days: number;
      };
      summary: string;
    };
    total_activities: number;
    total_running_activities: number;
    streams_1hz_count: number;
    sync_state: {
      last_synced_at?: string;
    };
  };
  athlete: {
    profile: AthleteProfile;
    personal_records: PersonalRecord[];
    saved_workouts: SavedWorkoutItem[];
  };
  coach: CoachPrescription;
  today_snapshot: {
    autonomic: AutonomicDayRow | null;
    pmc: PmcDayRow | null;
  };
  volume: {
    rolling_7d: {
      current_km: number;
      prev_km: number;
      delta_pct: number | null;
      runs_count: number;
      duration_min: number;
      elevation_m: number;
    };
    iso_weeks: Array<{
      week_start: string;
      label: string;
      distance_km: number;
      duration_min: number;
      elevation_m: number;
      tss: number;
      runs_count: number;
    }>;
    by_discipline?: Record<
      "running" | "cycling" | "swimming" | "triathlon_total",
      {
        rolling_7d: {
          current_km: number;
          prev_km: number;
          delta_pct: number | null;
          runs_count?: number;
          sessions_count?: number;
          duration_min: number;
          elevation_m: number;
          tss: number;
        };
        iso_weeks: Array<{
          week_start: string;
          label: string;
          distance_km: number;
          duration_min: number;
          elevation_m: number;
          tss: number;
          sessions_count: number;
        }>;
      }
    >;
  };
  biomechanics_lab: BiomechanicsLabPayload;
  actionable_insights: ActionableInsightsPayload;
  latest_run: ActivityFullDetail | null;
  activities: Array<ActivityCatalogItem>;
  autonomic_series: AutonomicDayRow[];
  pmc: {
    series: PmcDayRow[];
    projections: {
      taper: PmcProjectionPoint[];
      maintain: PmcProjectionPoint[];
      build: PmcProjectionPoint[];
    } | null;
    tid_windows: {
      d7: TidWindowSummary;
      d28: TidWindowSummary;
      d90: TidWindowSummary;
      all: TidWindowSummary;
    };
    longitudinal_efficiency: Array<{
      activity_id: string;
      date: string;
      name: string;
      distance_km: number;
      avg_pace: string | null;
      avg_hr: number | null;
      avg_power: number | null;
      ef_gap: number | null;
      ef_power: number | null;
      decoupling_pct: number | null;
      durability_score: number | null;
      k_leg_kn_m: number | null;
      duty_factor_pct: number | null;
      gct_ms: number | null;
      cadence_spm: number | null;
      running_effectiveness: number | null;
      ecor_kj_kg_km: number | null;
      vo2_max: number | null;
    }>;
  };
  performance: {
    critical_speed: {
      cs_mps: number;
      cs_pace_min_km: string;
      cs_pace_sec_km: number;
      d_prime_m: number;
      r2: number;
      ltp_mps: number;
      ltp_pace_min_km: string;
      lthr_bpm: number;
      severe_points_used: number;
    };
    critical_power: {
      cp_watts: number;
      cp_w_per_kg: number;
      w_prime_kj: number;
      rftp_watts: number;
      rftp_w_per_kg: number;
      r2: number;
    };
    mmp_pace_curve: Array<{
      key: string;
      distance_m: number;
      duration_s: number;
      duration_formatted: string;
      speed_mps: number;
      pace_min_km: string;
      source: string;
      activity_id: string | null;
      activity_name: string;
      date: string;
    }>;
    mmp_power_curve: Array<{
      duration_s: number;
      label: string;
      watts: number;
      watts_per_kg: number;
      work_kj: number;
      activity_id: string;
      activity_name: string;
      date: string;
    }>;
    hyperbolic_curve: Array<{
      duration_s: number;
      label: string;
      model_speed_mps: number;
      model_pace_sec_km: number;
      model_pace_min_km: string;
      cs_asymptote_mps: number;
    }>;
    riegel_exponent: number;
    effective_vdot: number;
    longest_run_km: number;
    race_predictions: RacePredictionEntry[];
    personal_records: PersonalRecord[];
  };
  correlations_dataset: Array<Record<string, number | string | null>>;
  reports: Array<{
    id: string;
    filename: string;
    date: string;
    title: string;
    updated_at: string;
    content: string;
  }>;
  auth_status?: PersonalAuthStatus;
}

export interface PersonalAuthStatus {
  configured: boolean;
  maskedKey: string | null;
  encryptedAtRest: boolean;
  bearerCached: boolean;
  bearerExpiresAt: string | null;
  hasOAuthTokens: boolean;
  totalActivities: number;
  needsOnboarding: boolean;
}

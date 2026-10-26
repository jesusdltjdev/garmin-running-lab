import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const activitiesDir = path.join(dataDir, "activities");
const dailyDir = path.join(dataDir, "daily");

if (!fs.existsSync(activitiesDir)) {
  fs.mkdirSync(activitiesDir, { recursive: true });
}
if (!fs.existsSync(dailyDir)) {
  fs.mkdirSync(dailyDir, { recursive: true });
}

// 1. All 50 activities catalog (legacy seed reference)
let allActivitiesRaw = [];
const seedPath1 = path.join(__dirname, "seed-activities.json");
if (fs.existsSync(seedPath1)) {
  allActivitiesRaw = JSON.parse(fs.readFileSync(seedPath1, "utf-8")).activities || [];
}

// Format pace helper (min/km)
function formatPace(distanceMeters, durationSeconds) {
  if (!distanceMeters || distanceMeters <= 0) return null;
  const paceSecondsPerKm = durationSeconds / (distanceMeters / 1000);
  const minutes = Math.floor(paceSecondsPerKm / 60);
  const seconds = Math.round(paceSecondsPerKm % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds} /km`;
}

// 2. Save detailed activities
const act24838312621 = {
  activity_id: "24838312621",
  name: "Villa de Otura Carrera",
  activity_type: "running",
  start_time: "2026-10-24T18:17:01.0",
  duration_seconds: 1457.822,
  distance_meters: 2912.21,
  avg_heart_rate: 139.0,
  max_heart_rate: 157.0,
  avg_power: 211.0,
  max_power: 312.0,
  normalised_power: 214.0,
  calories: 217.0,
  elevation_gain_meters: 37.0,
  elevation_loss_meters: 41.0,
  avg_speed_mps: 1.998,
  max_speed_mps: 3.135,
  avg_pace_min_km: formatPace(2912.21, 1457.822),
  training_effect_aerobic: 1.9,
  training_effect_anaerobic: null,
  splits: [
    { split_index: 1, distance_meters: 1000.0, duration_seconds: 481.848, avg_heart_rate: 137.0, avg_speed_mps: 2.075, pace_min_km: "8:01 /km", elevation_gain_meters: 14.0 },
    { split_index: 2, distance_meters: 1000.0, duration_seconds: 497.180, avg_heart_rate: 138.0, avg_speed_mps: 2.011, pace_min_km: "8:17 /km", elevation_gain_meters: 0.0 },
    { split_index: 3, distance_meters: 912.21, duration_seconds: 478.794, avg_heart_rate: 143.0, avg_speed_mps: 1.905, pace_min_km: "8:44 /km", elevation_gain_meters: 23.0 }
  ],
  hr_zones: [
    { zone_number: 1, zone_name: "Z1 Recuperación", seconds_in_zone: 1074.98, zone_low_boundary: 117 },
    { zone_number: 2, zone_name: "Z2 Base Aeróbica", seconds_in_zone: 352.31, zone_low_boundary: 144 },
    { zone_number: 3, zone_name: "Z3 Tempo", seconds_in_zone: 0.0, zone_low_boundary: 160 },
    { zone_number: 4, zone_name: "Z4 Umbral", seconds_in_zone: 0.0, zone_low_boundary: 169 },
    { zone_number: 5, zone_name: "Z5 Anaeróbico", seconds_in_zone: 0.0, zone_low_boundary: 180 }
  ]
};

const act24752613357 = {
  activity_id: "24752613357",
  name: "Las Gabias Carrera",
  activity_type: "running",
  start_time: "2026-10-17T08:45:52.0",
  duration_seconds: 3938.099,
  distance_meters: 8805.13,
  avg_heart_rate: 136.0,
  max_heart_rate: 159.0,
  avg_power: 228.0,
  max_power: 304.0,
  normalised_power: 230.0,
  calories: 608.0,
  elevation_gain_meters: 50.0,
  elevation_loss_meters: 47.0,
  avg_speed_mps: 2.236,
  max_speed_mps: 2.893,
  avg_pace_min_km: formatPace(8805.13, 3938.099),
  training_effect_aerobic: 2.5,
  training_effect_anaerobic: null,
  splits: [
    { split_index: 1, distance_meters: 1000.0, duration_seconds: 465.154, avg_heart_rate: 129.0, avg_speed_mps: 2.15, pace_min_km: "7:45 /km", elevation_gain_meters: 12.0 },
    { split_index: 2, distance_meters: 1000.0, duration_seconds: 495.921, avg_heart_rate: 135.0, avg_speed_mps: 2.016, pace_min_km: "8:15 /km", elevation_gain_meters: 16.0 },
    { split_index: 3, distance_meters: 1000.0, duration_seconds: 491.231, avg_heart_rate: 134.0, avg_speed_mps: 2.036, pace_min_km: "8:11 /km", elevation_gain_meters: 13.0 },
    { split_index: 4, distance_meters: 1000.0, duration_seconds: 451.293, avg_heart_rate: 137.0, avg_speed_mps: 2.216, pace_min_km: "7:31 /km", elevation_gain_meters: 6.0 },
    { split_index: 5, distance_meters: 1000.0, duration_seconds: 449.396, avg_heart_rate: 133.0, avg_speed_mps: 2.225, pace_min_km: "7:29 /km", elevation_gain_meters: 0.0 },
    { split_index: 6, distance_meters: 1000.0, duration_seconds: 434.810, avg_heart_rate: 133.0, avg_speed_mps: 2.300, pace_min_km: "7:14 /km", elevation_gain_meters: 0.0 },
    { split_index: 7, distance_meters: 1000.0, duration_seconds: 423.261, avg_heart_rate: 139.0, avg_speed_mps: 2.363, pace_min_km: "7:03 /km", elevation_gain_meters: 1.0 },
    { split_index: 8, distance_meters: 1000.0, duration_seconds: 413.003, avg_heart_rate: 143.0, avg_speed_mps: 2.421, pace_min_km: "6:53 /km", elevation_gain_meters: 1.0 },
    { split_index: 9, distance_meters: 805.13, duration_seconds: 314.030, avg_heart_rate: 150.0, avg_speed_mps: 2.564, pace_min_km: "6:29 /km", elevation_gain_meters: 1.0 }
  ],
  hr_zones: [
    { zone_number: 1, zone_name: "Z1 Recuperación", seconds_in_zone: 3416.62, zone_low_boundary: 117 },
    { zone_number: 2, zone_name: "Z2 Base Aeróbica", seconds_in_zone: 475.17, zone_low_boundary: 144 },
    { zone_number: 3, zone_name: "Z3 Tempo", seconds_in_zone: 0.0, zone_low_boundary: 160 },
    { zone_number: 4, zone_name: "Z4 Umbral", seconds_in_zone: 0.0, zone_low_boundary: 169 },
    { zone_number: 5, zone_name: "Z5 Anaeróbico", seconds_in_zone: 0.0, zone_low_boundary: 180 }
  ]
};

let act24730600645 = null;
const seedActPath = path.join(__dirname, "seed-activity-24730600645.json");
if (fs.existsSync(seedActPath)) {
  act24730600645 = JSON.parse(fs.readFileSync(seedActPath, "utf-8"));
  act24730600645.avg_pace_min_km = formatPace(act24730600645.distance_meters, act24730600645.duration_seconds);
}

const act24694435176 = {
  activity_id: "24694435176",
  name: "Ogíjares Carrera",
  activity_type: "running",
  start_time: "2026-10-12T10:10:44.0",
  duration_seconds: 4521.906,
  distance_meters: 12004.5,
  avg_heart_rate: 152.0,
  max_heart_rate: 161.0,
  avg_power: 268.0,
  max_power: 344.0,
  normalised_power: 268.0,
  calories: 888.0,
  elevation_gain_meters: 74.0,
  elevation_loss_meters: 79.0,
  avg_speed_mps: 2.655,
  max_speed_mps: 2.958,
  avg_pace_min_km: formatPace(12004.5, 4521.906),
  training_effect_aerobic: 3.7,
  training_effect_anaerobic: null,
  hr_zones: [
    { zone_number: 1, zone_name: "Z1 Recuperación", seconds_in_zone: 507.0, zone_low_boundary: 119 },
    { zone_number: 2, zone_name: "Z2 Base Aeróbica", seconds_in_zone: 4002.69, zone_low_boundary: 147 },
    { zone_number: 3, zone_name: "Z3 Tempo", seconds_in_zone: 0.0, zone_low_boundary: 162 },
    { zone_number: 4, zone_name: "Z4 Umbral", seconds_in_zone: 0.0, zone_low_boundary: 172 },
    { zone_number: 5, zone_name: "Z5 Anaeróbico", seconds_in_zone: 0.0, zone_low_boundary: 182 }
  ]
};

const act24671222023 = {
  activity_id: "24671222023",
  name: "Las Gabias Carrera",
  activity_type: "running",
  start_time: "2026-10-10T10:06:43.0",
  duration_seconds: 2622.344,
  distance_meters: 8010.89,
  avg_heart_rate: 165.0,
  max_heart_rate: 186.0,
  avg_power: 301.0,
  max_power: 437.0,
  normalised_power: 313.0,
  calories: 570.0,
  elevation_gain_meters: 6.0,
  elevation_loss_meters: 8.0,
  avg_speed_mps: 3.055,
  max_speed_mps: 4.189,
  avg_pace_min_km: formatPace(8010.89, 2622.344),
  training_effect_aerobic: 4.1,
  training_effect_anaerobic: 0.2,
  hr_zones: [
    { zone_number: 1, zone_name: "Z1 Recuperación", seconds_in_zone: 143.65, zone_low_boundary: 119 },
    { zone_number: 2, zone_name: "Z2 Base Aeróbica", seconds_in_zone: 834.96, zone_low_boundary: 147 },
    { zone_number: 3, zone_name: "Z3 Tempo", seconds_in_zone: 286.97, zone_low_boundary: 162 },
    { zone_number: 4, zone_name: "Z4 Umbral", seconds_in_zone: 1186.59, zone_low_boundary: 172 },
    { zone_number: 5, zone_name: "Z5 Anaeróbico", seconds_in_zone: 118.0, zone_low_boundary: 182 }
  ]
};

const act24631587631 = {
  activity_id: "24631587631",
  name: "Las Gabias Carrera",
  activity_type: "running",
  start_time: "2026-10-06T12:04:48.0",
  duration_seconds: 2722.629,
  distance_meters: 7139.05,
  avg_heart_rate: 152.0,
  max_heart_rate: 167.0,
  avg_power: 270.0,
  max_power: 375.0,
  normalised_power: 272.0,
  calories: 535.0,
  elevation_gain_meters: 75.0,
  elevation_loss_meters: 69.0,
  avg_speed_mps: 2.622,
  max_speed_mps: 3.583,
  avg_pace_min_km: formatPace(7139.05, 2722.629),
  training_effect_aerobic: 3.2,
  training_effect_anaerobic: null,
  hr_zones: [
    { zone_number: 1, zone_name: "Z1 Recuperación", seconds_in_zone: 16.0, zone_low_boundary: 118 },
    { zone_number: 2, zone_name: "Z2 Base Aeróbica", seconds_in_zone: 2651.57, zone_low_boundary: 145 },
    { zone_number: 3, zone_name: "Z3 Tempo", seconds_in_zone: 37.0, zone_low_boundary: 161 },
    { zone_number: 4, zone_name: "Z4 Umbral", seconds_in_zone: 0.0, zone_low_boundary: 172 },
    { zone_number: 5, zone_name: "Z5 Anaeróbico", seconds_in_zone: 0.0, zone_low_boundary: 181 }
  ]
};

const detailedMap = new Map([
  ["24838312621", act24838312621],
  ["24752613357", act24752613357],
  ["24730600645", act24730600645],
  ["24694435176", act24694435176],
  ["24671222023", act24671222023],
  ["24631587631", act24631587631]
]);

// Write each detailed activity file
for (const [id, act] of detailedMap.entries()) {
  fs.writeFileSync(path.join(activitiesDir, `${id}.json`), JSON.stringify(act, null, 2), "utf-8");
  console.log(`Saved detailed activity: ${id}`);
}

// 3. Build index
const indexEntries = allActivitiesRaw.map((a) => {
  const isDetailed = detailedMap.has(a.activity_id);
  const det = detailedMap.get(a.activity_id);
  return {
    activity_id: a.activity_id,
    name: a.name,
    activity_type: a.activity_type,
    start_time: a.start_time,
    distance_km: Number((a.distance_meters / 1000).toFixed(2)),
    duration_min: Number((a.duration_seconds / 60).toFixed(1)),
    avg_pace: formatPace(a.distance_meters, a.duration_seconds),
    avg_heart_rate: a.avg_heart_rate,
    max_heart_rate: a.max_heart_rate,
    calories: a.calories,
    training_effect_aerobic: det?.training_effect_aerobic ?? null,
    training_effect_anaerobic: det?.training_effect_anaerobic ?? null,
    has_full_details: isDetailed,
    file_path: isDetailed ? `data/activities/${a.activity_id}.json` : null
  };
});

fs.writeFileSync(path.join(activitiesDir, "_index.json"), JSON.stringify(indexEntries, null, 2), "utf-8");
console.log(`Indexed ${indexEntries.length} activities to _index.json`);

// 4. Daily snapshots for 2026-10-24 and 2026-10-25
const daily20261024 = {
  $schema: "http://json-schema.org/draft-07/schema#",
  date: "2026-10-24",
  timestamp: "2026-10-24T23:59:00+01:00",
  readiness: {
    score: 81,
    level: "HIGH",
    recovery_time_hours: 11
  },
  hrv: {
    last_night_avg_ms: 80.0,
    status: "BALANCED",
    baseline_low: 70.0,
    baseline_high: 105.0,
    seven_day_avg_ms: 88.0
  },
  sleep: {
    score: 80,
    duration_hours: 6.28,
    deep_minutes: 76,
    rem_minutes: 65,
    light_minutes: 236,
    awake_minutes: 2,
    restless_moments: 0
  },
  body_battery: {
    morning_level: 77,
    overnight_recharge: 59
  },
  rhr: {
    resting_hr_bpm: 45,
    rhr_vs_baseline_bpm: 0.2
  },
  training_load: {
    acute_load: 72.0,
    optimal_low: 150.0,
    optimal_high: 350.0,
    training_status: "RECOVERY_2"
  },
  running_fitness: {
    vo2_max: 51.0,
    predicted_5k_seconds: 1329,
    predicted_10k_seconds: 2812,
    predicted_half_marathon_seconds: 6421,
    predicted_marathon_seconds: 14284
  },
  coaching_decision: {
    traffic_light: "VERDE",
    headline: "Recuperación sólida: Capacidad para asimilar entrenamiento aeróbico",
    target_intensity: "Zona 1 - Zona 2",
    recommended_workout: "Rodaje regenerativo de 30-40 minutos"
  }
};

const daily20261025 = {
  $schema: "http://json-schema.org/draft-07/schema#",
  date: "2026-10-25",
  timestamp: "2026-10-25T23:59:00+01:00",
  readiness: {
    score: 97,
    level: "PRIME",
    recovery_time_hours: 0
  },
  hrv: {
    last_night_avg_ms: 73.0,
    status: "BALANCED",
    baseline_low: 70.0,
    baseline_high: 105.0,
    seven_day_avg_ms: 86.0
  },
  sleep: {
    score: 92,
    duration_hours: 8.97,
    deep_minutes: 116,
    rem_minutes: 125,
    light_minutes: 297,
    awake_minutes: 12,
    restless_moments: 0
  },
  body_battery: {
    morning_level: 90,
    overnight_recharge: 63
  },
  rhr: {
    resting_hr_bpm: 47,
    rhr_vs_baseline_bpm: 2.2
  },
  training_load: {
    acute_load: 34.0,
    optimal_low: 150.0,
    optimal_high: 350.0,
    training_status: "RECOVERY_2"
  },
  running_fitness: {
    vo2_max: 51.0,
    predicted_5k_seconds: 1329,
    predicted_10k_seconds: 2812,
    predicted_half_marathon_seconds: 6421,
    predicted_marathon_seconds: 14284
  },
  coaching_decision: {
    traffic_light: "VERDE",
    headline: "Disposición Máxima (Prime): Organismo 100% regenerado",
    target_intensity: "Cualquier zona",
    recommended_workout: "Día óptimo para intensidad o fondo largo"
  }
};

fs.writeFileSync(path.join(dailyDir, "2026-10-24.json"), JSON.stringify(daily20261024, null, 2), "utf-8");
fs.writeFileSync(path.join(dailyDir, "2026-10-25.json"), JSON.stringify(daily20261025, null, 2), "utf-8");
console.log("Saved daily snapshots for 2026-10-24 and 2026-10-25");

// 5. Update sync_state.json
const syncState = {
  last_synced_at: new Date().toISOString(),
  activities: {
    last_activity_id: "24838312621",
    last_activity_timestamp: "2026-10-24 18:17:01",
    total_indexed: indexEntries.length,
    detailed_count: detailedMap.size
  },
  daily: {
    latest_date: "2026-10-26",
    recorded_dates: ["2026-10-24", "2026-10-25", "2026-10-26"]
  }
};
fs.writeFileSync(path.join(dataDir, "sync_state.json"), JSON.stringify(syncState, null, 2), "utf-8");
console.log("Saved data/sync_state.json");

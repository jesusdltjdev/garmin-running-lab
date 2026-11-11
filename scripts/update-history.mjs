import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const dailyDir = path.join(dataDir, "daily");
const activitiesDir = path.join(dataDir, "activities");
const historyCsvPath = path.join(dataDir, "history.csv");

const CSV_HEADERS = [
  "date",
  "readiness_score",
  "hrv_avg_ms",
  "hrv_status",
  "sleep_score",
  "sleep_hours",
  "deep_sleep_min",
  "rem_sleep_min",
  "body_battery",
  "rhr_bpm",
  "rhr_delta",
  "acute_load",
  "chronic_load",
  "stress_avg",
  "steps",
  "vo2_max",
  "traffic_light",
  "running_tss",
  "running_km",
  "cycling_tss",
  "cycling_km",
  "swimming_tss",
  "swimming_km"
];

function loadActivityDailyAggregates() {
  const indexPath = path.join(activitiesDir, "_index.json");
  if (!fs.existsSync(indexPath)) return new Map();
  try {
    const activities = JSON.parse(fs.readFileSync(indexPath, "utf-8"));
    const byDate = new Map();
    for (const act of activities) {
      const nameStr = String(act.name || act.activityName || "").toLowerCase();
      if (nameStr.includes("myfitnesspal")) continue;
      const d = String(act.start_time || "").slice(0, 10);
      if (!d || d.length !== 10) continue;
      if (!byDate.has(d)) {
        byDate.set(d, {
          running_tss: 0,
          running_km: 0,
          cycling_tss: 0,
          cycling_km: 0,
          swimming_tss: 0,
          swimming_km: 0
        });
      }
      const agg = byDate.get(d);
      const type = String(act.activity_type || "").toLowerCase();
      const disc = act.discipline || (
        type.includes("run") ? "running" :
        (type.includes("cycl") || type.includes("bik")) ? "cycling" :
        type.includes("swim") ? "swimming" : "other"
      );
      const km = Number(act.distance_km) || 0;
      const tss = Number(act.garmin_training_load ?? act.training_load ?? 0) || 0;

      if (disc === "running") {
        agg.running_km = Math.round((agg.running_km + km) * 100) / 100;
        agg.running_tss = Math.round((agg.running_tss + tss) * 10) / 10;
      } else if (disc === "cycling") {
        agg.cycling_km = Math.round((agg.cycling_km + km) * 100) / 100;
        agg.cycling_tss = Math.round((agg.cycling_tss + tss) * 10) / 10;
      } else if (disc === "swimming") {
        agg.swimming_km = Math.round((agg.swimming_km + km) * 100) / 100;
        agg.swimming_tss = Math.round((agg.swimming_tss + tss) * 10) / 10;
      }
    }
    return byDate;
  } catch {
    return new Map();
  }
}

export function updateHistory(targetDate) {
  if (!fs.existsSync(dailyDir)) {
    fs.mkdirSync(dailyDir, { recursive: true });
  }

  let datesToProcess = [];
  if (targetDate) {
    datesToProcess = [targetDate];
  } else {
    datesToProcess = fs
      .readdirSync(dailyDir)
      .filter((f) => f.endsWith(".json") && f.length === 15)
      .map((f) => f.replace(".json", ""))
      .sort();
  }

  if (datesToProcess.length === 0) {
    return;
  }

  const rowsByDate = new Map();
  if (fs.existsSync(historyCsvPath)) {
    const content = fs.readFileSync(historyCsvPath, "utf-8").trim();
    if (content) {
      const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
      const [headerLine, ...dataLines] = lines;
      const headers = headerLine.split(",").map((h) => h.trim());
      for (const line of dataLines) {
        const parts = line.split(",").map((p) => p.trim());
        const row = {};
        headers.forEach((h, i) => {
          row[h] = parts[i] ?? "";
        });
        if (row.date) {
          rowsByDate.set(row.date, row);
        }
      }
    }
  }

  const activityAggregates = loadActivityDailyAggregates();

  for (const date of datesToProcess) {
    const jsonPath = path.join(dailyDir, `${date}.json`);
    if (!fs.existsSync(jsonPath)) continue;

    try {
      const json = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
      const hasPhysioData =
        json.readiness?.score !== null && json.readiness?.score !== undefined ||
        json.hrv?.last_night_avg_ms !== null && json.hrv?.last_night_avg_ms !== undefined ||
        json.sleep?.score !== null && json.sleep?.score !== undefined ||
        json.rhr?.resting_hr_bpm !== null && json.rhr?.resting_hr_bpm !== undefined;

      if (!hasPhysioData) {
        rowsByDate.delete(json.date || date);
        continue;
      }

      const actAgg = activityAggregates.get(json.date || date) || {
        running_tss: 0,
        running_km: 0,
        cycling_tss: 0,
        cycling_km: 0,
        swimming_tss: 0,
        swimming_km: 0
      };

      const row = {
        date: json.date || date,
        readiness_score: json.readiness?.score ?? "",
        hrv_avg_ms: json.hrv?.last_night_avg_ms ?? "",
        hrv_status: json.hrv?.status ?? "BALANCED",
        sleep_score: json.sleep?.score ?? "",
        sleep_hours: json.sleep?.duration_hours ?? "",
        deep_sleep_min: json.sleep?.deep_minutes ?? "",
        rem_sleep_min: json.sleep?.rem_minutes ?? "",
        body_battery: json.body_battery?.morning_level ?? "",
        rhr_bpm: json.rhr?.resting_hr_bpm ?? "",
        rhr_delta: json.rhr?.rhr_vs_baseline_bpm ?? "",
        acute_load: json.training_load?.acute_load ?? "",
        chronic_load: json.training_load?.chronic_load ?? "",
        stress_avg: json.stress?.avg_stress ?? "",
        steps: json.steps_neat?.total_steps ?? "",
        vo2_max: json.running_fitness?.vo2_max ?? "",
        traffic_light: json.coaching_decision?.traffic_light ?? "",
        running_tss: actAgg.running_tss,
        running_km: actAgg.running_km,
        cycling_tss: actAgg.cycling_tss,
        cycling_km: actAgg.cycling_km,
        swimming_tss: actAgg.swimming_tss,
        swimming_km: actAgg.swimming_km
      };
      rowsByDate.set(row.date, row);
    } catch (err) {
      console.error(`Error parsing ${jsonPath}:`, err.message);
    }
  }

  const sortedDates = Array.from(rowsByDate.keys()).sort();
  const outLines = [CSV_HEADERS.join(",")];
  for (const d of sortedDates) {
    const row = rowsByDate.get(d);
    const line = CSV_HEADERS.map((h) => (row[h] !== undefined && row[h] !== null ? row[h] : "")).join(",");
    outLines.push(line);
  }

  fs.writeFileSync(historyCsvPath, outLines.join("\n") + "\n", "utf-8");
  console.log(`[History] Consolidados ${sortedDates.length} días en data/history.csv`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  updateHistory(process.argv[2]);
}

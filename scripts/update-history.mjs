import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const dailyDir = path.join(dataDir, "daily");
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
  "vo2_max",
  "traffic_light"
];

export function updateHistory(targetDate) {
  if (!fs.existsSync(dailyDir)) {
    fs.mkdirSync(dailyDir, { recursive: true });
  }

  // Determine which JSON files to process
  let datesToProcess = [];
  if (targetDate) {
    datesToProcess = [targetDate];
  } else {
    // Process all JSON files in dailyDir
    datesToProcess = fs
      .readdirSync(dailyDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(".json", ""))
      .sort();
  }

  if (datesToProcess.length === 0) {
    console.log("No daily JSON files found to update history.");
    return;
  }

  // Read existing CSV rows if file exists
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

  // Process target daily files
  for (const date of datesToProcess) {
    const jsonPath = path.join(dailyDir, `${date}.json`);
    if (!fs.existsSync(jsonPath)) {
      console.warn(`File not found: ${jsonPath}`);
      continue;
    }

    try {
      const json = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));
      const row = {
        date: json.date || date,
        readiness_score: json.readiness?.score ?? "",
        hrv_avg_ms: json.hrv?.last_night_avg_ms ?? "",
        hrv_status: json.hrv?.status ?? "UNKNOWN",
        sleep_score: json.sleep?.score ?? "",
        sleep_hours: json.sleep?.duration_hours ?? "",
        deep_sleep_min: json.sleep?.deep_minutes ?? "",
        rem_sleep_min: json.sleep?.rem_minutes ?? "",
        body_battery: json.body_battery?.morning_level ?? "",
        rhr_bpm: json.rhr?.resting_hr_bpm ?? "",
        rhr_delta: json.rhr?.rhr_vs_baseline_bpm ?? "",
        acute_load: json.training_load?.acute_load ?? "",
        vo2_max: json.running_fitness?.vo2_max ?? "",
        traffic_light: json.coaching_decision?.traffic_light ?? ""
      };
      rowsByDate.set(row.date, row);
      console.log(`Updated row for ${row.date}`);
    } catch (err) {
      console.error(`Error parsing ${jsonPath}:`, err.message);
    }
  }

  // Sort rows ascending by date
  const sortedDates = Array.from(rowsByDate.keys()).sort();
  const outLines = [CSV_HEADERS.join(",")];
  for (const d of sortedDates) {
    const row = rowsByDate.get(d);
    const line = CSV_HEADERS.map((h) => (row[h] !== undefined && row[h] !== null ? row[h] : "")).join(",");
    outLines.push(line);
  }

  fs.writeFileSync(historyCsvPath, outLines.join("\n") + "\n", "utf-8");
  console.log(`Wrote ${sortedDates.length} entries to ${historyCsvPath}`);
}

// Allow CLI execution: node update-history.mjs [YYYY-MM-DD]
const argDate = process.argv[2];
updateHistory(argDate);

/**
 * EMPIRICAL RUNTIME DATA SCHEMA STRESS TEST FOR MILESTONE 1
 *
 * Validates real local database files against multi-sport schema requirements:
 * 1. Athlete physiological profile has valid cycling & swimming models
 * 2. Activity catalog has 74 normalized activities with valid disciplines
 * 3. History CSV has 23 columns and preserves existing columns
 * 4. Bootstrap loader cleanly serves multi-sport profile and activities
 */

import assert from "node:assert/strict";
import fs from "node:fs";

console.log("=== EMPIRICAL RUNTIME DATA SCHEMA VERIFICATION ===");

// 1. data/athlete/profile.json
console.log("\n[1] Checking data/athlete/profile.json...");
const profile = JSON.parse(fs.readFileSync("data/athlete/profile.json", "utf8"));

// Cycling profile checks
assert.equal(typeof profile.cycling, "object", "profile.cycling must be an object");
assert.equal(profile.cycling.ftp_watts, 260, "cycling FTP watts must be 260");
assert.equal(profile.cycling.ftp_w_per_kg, 3.56, "cycling FTP W/kg must be 3.56");
assert.equal(profile.cycling.lthr_bpm, 176, "cycling LTHR must be 176 bpm");
assert.equal(profile.cycling.max_hr_bpm, 196, "cycling Max HR must be 196 bpm");

// Power duration records
assert.ok(profile.cycling.power_duration_records, "power_duration_records must exist");
assert.equal(profile.cycling.power_duration_records["p5s"], 850);
assert.equal(profile.cycling.power_duration_records["p1m"], 480);
assert.equal(profile.cycling.power_duration_records["p5m"], 310);
assert.equal(profile.cycling.power_duration_records["p20m"], 270);
assert.equal(profile.cycling.power_duration_records["p60m"], 260);
assert.ok(Array.isArray(profile.cycling.power_duration_records.curve), "power duration curve array must exist");
assert.equal(profile.cycling.power_duration_records.curve.length, 5);

// Coggan 7 zones under power_zones
const zones = profile.cycling.power_zones?.zones || profile.cycling.coggan_zones;
assert.ok(Array.isArray(zones), "zones must be an array");
assert.equal(zones.length, 7, "must have 7 Coggan zones (Z1-Z7)");
for (let z = 1; z <= 7; z++) {
  const zone = zones.find(item => item.zone === z);
  assert.ok(zone, `Coggan zone ${z} must exist`);
  assert.equal(typeof zone.min_watts, "number");
}

// Swimming profile checks
assert.equal(typeof profile.swimming, "object", "profile.swimming must be an object");
assert.equal(profile.swimming.css_sec_100m, 88, "CSS sec/100m must be 88");
assert.equal(profile.swimming.css_pace_100m, "1:28 /100m");
assert.equal(profile.swimming.css_mps, 1.136);
assert.equal(profile.swimming.pool_length_m, 25);
assert.deepEqual(profile.swimming.preferred_pool_lengths, [25, 50]);

// Threshold shortcuts
assert.equal(profile.thresholds.cycling_ftp_watts, 260);
assert.equal(profile.thresholds.cycling_ftp_w_per_kg, 3.56);
assert.equal(profile.thresholds.swimming_css_sec_100m, 88);
assert.equal(profile.thresholds.swimming_css_mps, 1.136);
console.log("✓ data/athlete/profile.json verified");

// 2. data/activities/_index.json
console.log("\n[2] Checking data/activities/_index.json...");
const activities = JSON.parse(fs.readFileSync("data/activities/_index.json", "utf8"));
assert.equal(activities.length, 74, "Must have exactly 74 activities");

const disciplineCounts = {};
const validDisciplines = new Set(["running", "cycling", "swimming", "walking", "breathwork", "other"]);
for (const act of activities) {
  assert.ok(validDisciplines.has(act.discipline), `Activity ${act.activity_id} has invalid discipline: ${act.discipline}`);
  disciplineCounts[act.discipline] = (disciplineCounts[act.discipline] || 0) + 1;
}
console.log("  Discipline breakdown:", disciplineCounts);
assert.equal(disciplineCounts.running, 67);
assert.equal(disciplineCounts.swimming, 2);
assert.equal(disciplineCounts.walking, 1);
assert.equal(disciplineCounts.breathwork, 2);
assert.equal(disciplineCounts.other, 2);
console.log("✓ data/activities/_index.json verified");

// 3. data/history.csv
console.log("\n[3] Checking data/history.csv...");
const csvLines = fs.readFileSync("data/history.csv", "utf8").trim().split("\n");
assert.equal(csvLines.length, 44, "Must have 44 lines (1 header + 43 daily records)");

const header = csvLines[0].split(",");
assert.equal(header.length, 23, "Must have exactly 23 columns");
const expectedHeaders = [
  "date", "readiness_score", "hrv_avg_ms", "hrv_status", "sleep_score",
  "sleep_hours", "deep_sleep_min", "rem_sleep_min", "body_battery", "rhr_bpm",
  "rhr_delta", "acute_load", "chronic_load", "stress_avg", "steps",
  "vo2_max", "traffic_light",
  "running_tss", "running_km", "cycling_tss", "cycling_km", "swimming_tss", "swimming_km"
];
assert.deepEqual(header, expectedHeaders, "Headers must exactly match expected 23 columns in correct order");

// Check daily row numbers
for (let i = 1; i < csvLines.length; i++) {
  const cols = csvLines[i].split(",");
  assert.equal(cols.length, 23, `Row ${i} must have 23 columns`);
  // Date must be YYYY-MM-DD
  assert.match(cols[0], /^\d{4}-\d{2}-\d{2}$/);
  // Multi-sport numeric checks
  for (let c = 17; c < 23; c++) {
    const val = parseFloat(cols[c]);
    assert.ok(!isNaN(val), `Row ${i} col ${expectedHeaders[c]} must be numeric, got: ${cols[c]}`);
    assert.ok(val >= 0, `Row ${i} col ${expectedHeaders[c]} must be >= 0`);
  }
}
console.log("✓ data/history.csv 23-column schema verified");

// 4. Server bootstrap compatibility
console.log("\n[4] Checking server/data-repository.mjs & server/bootstrap-v2.mjs...");
const { getBootstrapV2 } = await import("../server/data-repository.mjs");
const bootstrap = getBootstrapV2();

assert.ok(bootstrap.athlete.profile.cycling, "bootstrap athlete profile must have cycling");
assert.equal(bootstrap.athlete.profile.cycling.ftp_watts, 260);
assert.ok(bootstrap.athlete.profile.swimming, "bootstrap athlete profile must have swimming");
assert.equal(bootstrap.athlete.profile.swimming.css_sec_100m, 88);
assert.equal(bootstrap.activities.length, 74, "bootstrap must return 74 activities");
console.log("✓ getBootstrapV2() returns multi-sport profile and normalized activities");

const bootstrapV2Module = await import("../server/bootstrap-v2.mjs");
assert.equal(typeof bootstrapV2Module.getBootstrapV2, "function", "bootstrap-v2 must export getBootstrapV2");
assert.equal(bootstrapV2Module.getBootstrapV2().athlete.profile.cycling.ftp_watts, 260);
console.log("✓ server/bootstrap-v2.mjs re-exports getBootstrapV2 cleanly");

console.log("\n=== ALL RUNTIME DATA SCHEMA TESTS PASSED ===");

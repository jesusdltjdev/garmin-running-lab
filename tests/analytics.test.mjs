import test from "node:test";
import assert from "node:assert/strict";

import { minettiEnergyCost, computeGapSpeed, computeMorinSpringMass, computeRunningPowerMetrics } from "../server/analytics/biomechanics-durability.mjs";
import { computeActivityLoads, buildTruePmcSeries, computeIntensityDistribution } from "../server/analytics/load-pmc.mjs";
import { analyzeOvernightHrvKinetics, buildAutonomicAndSleepSeries } from "../server/analytics/autonomic-sleep.mjs";
import { computeDanielsVdot, predictTimeFromVdot, evaluateRacePacingStrategy } from "../server/analytics/critical-speed-race.mjs";
import { getBootstrapV2, getActivityFullV2, getDailyFullV2 } from "../server/data-repository.mjs";
import { invokeGarminWorkoutCli } from "../server/mcp-workout-bridge.mjs";

test("Minetti GAP energy cost & grade-adjusted speed physics", () => {
  assert.equal(minettiEnergyCost(0), 3.6);
  // +8% uphill costs significantly more than flat 3.6 J/kg/m
  const uphillCr = minettiEnergyCost(0.08);
  assert.ok(uphillCr > 5.2, `Expected uphill Cr > 5.2, got ${uphillCr}`);
  const gapSpeed = computeGapSpeed(3.0, 0.08);
  assert.ok(gapSpeed > 4.2, `Expected GAP speed > 4.2 m/s on 8% grade, got ${gapSpeed}`);

  // Gentle -5% downhill reduces metabolic cost below flat
  const gentleDownCr = minettiEnergyCost(-0.05);
  assert.ok(gentleDownCr < 3.6, `Expected -5% downhill Cr < 3.6, got ${gentleDownCr}`);
});

test("Morin (2005) sine-wave spring-mass biomechanics & Running Effectiveness", () => {
  const sm = computeMorinSpringMass({
    speedMps: 3.55,
    cadenceSpm: 174,
    gctMs: 238,
    massKg: 70.9,
    heightCm: 172.0,
    vertOscCm: 8.6
  });
  assert.ok(sm !== null);
  assert.ok(sm.flight_time_ms > 90 && sm.flight_time_ms < 140);
  assert.ok(sm.k_leg_kn_m >= 7.5 && sm.k_leg_kn_m <= 18.0, `k_leg out of physiological bounds: ${sm.k_leg_kn_m}`);
  assert.ok(sm.k_vert_kn_m > sm.k_leg_kn_m, "Vertical stiffness should exceed leg stiffness");
  assert.ok(sm.peak_vgrf_bw > 2.0 && sm.peak_vgrf_bw < 3.4);

  const pm = computeRunningPowerMetrics({
    avgPower: 280,
    normPower: 292,
    speedMps: 3.55,
    gapSpeedMps: 3.60,
    massKg: 70.9,
    rftpWatts: 352
  });
  assert.ok(pm.running_effectiveness > 0.82 && pm.running_effectiveness < 1.05);
  assert.ok(pm.ecor_kj_kg_km > 0.95 && pm.ecor_kj_kg_km < 1.25);
});

test("True Banister PMC impulse-response & Treff Polarization Index", () => {
  const sampleActs = [
    {
      activity_id: "1",
      activity_type: "running",
      start_time: "2026-10-01 09:00:00",
      duration_seconds: 3600,
      avg_heart_rate: 150,
      avg_power: 265,
      normalised_power: 270,
      hr_zones: [
        { zone_number: 1, seconds_in_zone: 600 },
        { zone_number: 2, seconds_in_zone: 2400 },
        { zone_number: 3, seconds_in_zone: 200 },
        { zone_number: 4, seconds_in_zone: 300 },
        { zone_number: 5, seconds_in_zone: 100 }
      ]
    }
  ];
  const loads = computeActivityLoads(sampleActs[0]);
  assert.ok(loads.banister_trimp > 60);
  assert.ok(loads.power_rss > 40 && loads.power_rss < 90);

  const pmc = buildTruePmcSeries(sampleActs, [], null, "2026-10-05");
  assert.equal(pmc.length, 5);
  assert.ok(pmc[0].atl > pmc[0].ctl, "ATL must respond faster than CTL to an acute impulse");
  assert.equal(pmc[1].daily_tss, 0, "Rest day must inject 0 daily TSS (no double-smoothing)");

  const tid = computeIntensityDistribution(sampleActs, null, "2026-10-05");
  assert.ok(tid.pctLow > 80);
  assert.ok(tid.polarization_index > 1.8);
});

test("Daniels VDOT closed-form solver & Race Pacing Blow-Up Risk", () => {
  const vdot = computeDanielsVdot(5000, 1358.85); // 22:39 5K
  assert.ok(vdot > 42.5 && vdot < 44.2, `Unexpected VDOT for 22:39 5K: ${vdot}`);
  const roundTrip5k = predictTimeFromVdot(vdot, 5000);
  assert.ok(Math.abs(roundTrip5k - 1359) <= 2, `VDOT roundtrip mismatch: ${roundTrip5k}`);

  const riskyPacing = evaluateRacePacingStrategy({
    distanceM: 10000,
    targetDurationS: 2550, // 4:15/km > CS!
    tempC: 27,
    humidityPct: 75,
    elevationGainM: 120,
    csMps: 3.55,
    dPrimeM: 175,
    cpWatts: 341
  });
  assert.ok(riskyPacing.blow_up_risk_pct >= 75, "Running >CS in 27°C heat for 10K must flag critical blow-up risk");
});

test("Real Local Database Integration: Bootstrap v2, 1Hz Stream D'_bal & Overnight HRV", () => {
  const boot = getBootstrapV2();
  assert.ok(boot.meta.total_activities >= 53);
  assert.ok(boot.meta.streams_1hz_count >= 30);
  assert.equal(boot.athlete.profile.primary_device.name, "Forerunner 265");
  assert.ok(["AEROBIC_HIGH_SHORTAGE", "BALANCED", "AEROBIC_HIGH_FOCUS"].includes(boot.athlete.profile.load_focus_4w.feedback_phrase));

  // Physiological day checks (2026-10-29 detected sympathetic stress Q2)
  assert.ok(boot.today_snapshot.autonomic.date);
  const oct29 = getDailyFullV2("2026-10-29");
  assert.equal(oct29.date, "2026-10-29");
  assert.equal(oct29.hrv.last_night_avg_ms, 79);

  // Critical Speed must closely match physiological threshold (~3.55 m/s, D' ~170-180 m)
  const cs = boot.performance.critical_speed;
  assert.ok(cs.cs_mps > 3.40 && cs.cs_mps < 3.70, `CS out of expected range: ${cs.cs_mps}`);
  assert.ok(cs.d_prime_m >= 120 && cs.d_prime_m <= 240, `D' out of expected range: ${cs.d_prime_m}`);

  // 1Hz Stream + D'_bal on latest running activity
  const fullRun = getActivityFullV2("24866582078");
  assert.ok(fullRun.has_stream);
  assert.equal(fullRun.stream.sample_count, 1063);
  assert.equal(fullRun.stream.channels.d_prime_bal_m.length, 1063);
  assert.ok(fullRun.analytics.work_quartiles.length === 4);

  // Overnight 5-min HRV curve on 2026-10-29
  const fullDay = getDailyFullV2("2026-10-29");
  assert.ok(fullDay.sleep_kinetics.hrv_5min_curve.length > 40);
  assert.ok(fullDay.overnight_kinetics_summary !== null);
});

test("Garmin MCP Workout Bridge: preview running & strength workouts locally with HMAC token", async () => {
  const boot = getBootstrapV2();
  const runTemplate = boot.coach.workout_catalog.find((t) => t.id === "norwegian_threshold");
  const previewRun = await invokeGarminWorkoutCli({
    action: "preview_running",
    workout: runTemplate.garmin_payload
  });
  assert.equal(previewRun.name, runTemplate.garmin_payload.name);
  assert.ok(previewRun.confirmation_token && previewRun.confirmation_token.length === 16);
  assert.equal(previewRun.warnings.length, 0, `Unexpected pace warnings: ${JSON.stringify(previewRun.warnings)}`);

  const strTemplate = boot.coach.workout_catalog.find((t) => t.id === "runner_reactive_strength");
  const previewStr = await invokeGarminWorkoutCli({
    action: "preview_strength",
    workout: strTemplate.garmin_payload
  });
  assert.equal(previewStr.name, strTemplate.garmin_payload.name);
  assert.ok(previewStr.confirmation_token && previewStr.confirmation_token.length === 16);
  assert.equal(previewStr.warnings.length, 0, `Unresolved exercises: ${JSON.stringify(previewStr.warnings)}`);
});

test("v2.5 Biomechanics Lab & Actionable Insights Engine on real 1Hz database", () => {
  const boot = getBootstrapV2();
  const bio = boot.biomechanics_lab;
  assert.ok(bio && bio.overall_score >= 40 && bio.overall_score <= 100);
  assert.equal(bio.speed_profile.length, 5);
  assert.equal(bio.terrain_profile.length, 3);
  assert.ok(bio.drills.length >= 2);
  // Higher speed band (VO2max) must show shorter GCT than easy Z2 band
  const easyBand = bio.speed_profile.find((b) => b.id === "z2_easy");
  const fastBand = bio.speed_profile.find((b) => b.id === "z5_fast");
  assert.ok(easyBand && fastBand && easyBand.gct_ms > fastBand.gct_ms, "GCT must decrease with running speed");

  const act = boot.actionable_insights;
  assert.ok(act && act.top_action_levers.length >= 2);
  assert.ok(act.iso_hr_progression.series.length >= 15);
  assert.ok(act.weekly_envelope.max_safe_km > act.weekly_envelope.min_safe_km);
  assert.ok(act.weekly_envelope.safe_long_run_km > 3);

  // Verify normalized activity fields for TelemetryLabView & InteractiveRunMap
  const fullRun = getActivityFullV2("24866582078");
  assert.equal(typeof fullRun.distance_km, "number");
  assert.ok(fullRun.distance_km > 2);
  assert.equal(typeof fullRun.avg_pace, "string");
  assert.ok(Array.isArray(fullRun.route_preview) && fullRun.route_preview.length > 10);
});

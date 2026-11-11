import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  classifySport,
  classifyDiscipline,
  computeNormalizedPower,
  computeIntensityFactor,
  computeCyclingTss,
  computeCyclingHrTss,
  computeVariabilityIndex,
  calculateCogganZones,
  getCogganPowerZoneBoundaries,
  distributePowerInZones,
  computeCogganZoneDistribution,
  computePowerDurationCurve,
  computeMmpCurve,
  computeCyclingMetrics,
  formatSwimPace,
  formatSwimPaceFromSpeed,
  computeSwimPaceSec100m,
  computeSwolf,
  computeLengthSwolf,
  analyzeSwimSwolf,
  computeDistancePerStroke,
  computeCss,
  computeCriticalSwimSpeed,
  computeSwimmingTss,
  computeSwimTss,
  computeSwimmingMetrics,
  detectBrickWorkouts,
  isBrickWorkout,
  analyzeBrickTransitionNeuromuscular
} from "../server/analytics/multisport.mjs";

import {
  computeActivityLoads,
  buildTruePmcSeries,
  simulateFuturePmc,
  computeIntensityDistribution,
  detectActivityDiscipline
} from "../server/analytics/pmc.mjs";

import {
  computeVolumePayload,
  invalidateRepositoryCache,
  getBootstrapV2,
  getActivityFullV2
} from "../server/data-repository.mjs";

describe("Multi-Sport Physics & Analytics Test Suite", () => {

  // ==========================================================================
  // Suite 1: Cycling Power Physics Engine (Task 2.1)
  // ==========================================================================
  describe("1. Cycling Power Physics Engine (Task 2.1)", () => {
    it("computes exact Normalized Power for constant power stream (VI = 1.00)", () => {
      const stream = new Array(120).fill(200);
      const np = computeNormalizedPower(stream, 120);
      assert.ok(Math.abs(np - 200) < 0.5, `Expected NP ~200, got ${np}`);
      const vi = computeVariabilityIndex(np, 200);
      assert.equal(vi, 1.0);
    });

    it("weights high-intensity spikes with 4th power algorithm (NP > AvgPower, VI > 1.0)", () => {
      // 300s alternating 30s @ 100W, 30s @ 300W -> AvgPower = 200W
      const stream = [];
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 30; j++) stream.push(100);
        for (let j = 0; j < 30; j++) stream.push(300);
      }
      const np = computeNormalizedPower(stream, 300);
      assert.ok(np > 220, `NP ${np} must exceed arithmetic mean 200W`);
      const vi = computeVariabilityIndex(np, 200);
      assert.ok(vi > 1.10, `VI ${vi} must reflect high variability`);
    });

    it("handles object array stream format { watts: number } cleanly", () => {
      const objStream = new Array(60).fill(null).map(() => ({ watts: 250 }));
      const np = computeNormalizedPower(objStream, 60);
      assert.equal(np, 250);
    });

    it("falls back to mean power when duration < 30 seconds or samples < 30", () => {
      const shortStream = [250, 260, 270, 280, 290]; // 5 samples
      const np = computeNormalizedPower(shortStream, 5);
      assert.equal(np, 270);
    });

    it("handles empty stream or zero duration cleanly", () => {
      assert.equal(computeNormalizedPower([], 0), 0);
      assert.equal(computeNormalizedPower(null, 0), 0);
      assert.equal(computeNormalizedPower([NaN, -10, null], 3), 0);
    });

    it("computes Intensity Factor (IF) and Cycling TSS (cTSS) relative to FTP", () => {
      const ftp = 250;
      const np = 225;
      const durSec = 3600;

      const ifFactor = computeIntensityFactor(np, ftp);
      assert.equal(ifFactor, 0.90);

      const ctss = computeCyclingTss(durSec, np, ifFactor, ftp);
      assert.equal(Math.round(ctss * 10) / 10, 81.0);

      // 1 hour at FTP = exactly 100 TSS
      const ctssThreshold = computeCyclingTss(3600, 250, 1.0, 250);
      assert.equal(Math.round(ctssThreshold), 100);

      // Edge cases
      assert.equal(computeIntensityFactor(0, 250), 0);
      assert.equal(computeCyclingTss(0, 200, 0.8, 250), 0);
    });

    it("computes Coggan 7 power zones boundaries correctly", () => {
      const zones = calculateCogganZones(250);
      assert.equal(zones.z1.max_watts, 137);
      assert.equal(zones.z2.min_watts, 138);
      assert.equal(zones.z4.min_watts, 226);
      assert.equal(zones.z4.max_watts, 262);
      assert.equal(zones.z7.min_watts, 376);

      const boundaries = getCogganPowerZoneBoundaries(250);
      assert.equal(boundaries.length, 7);
      assert.equal(boundaries[0].zone, 1);
      assert.equal(boundaries[6].zone, 7);
    });

    it("distributes power samples into Coggan zones proportionally", () => {
      // 60s @ 100W (Z1), 120s @ 160W (Z2), 60s @ 240W (Z4) -> total 240s
      const samples = [
        ...new Array(60).fill(100),
        ...new Array(120).fill(160),
        ...new Array(60).fill(240)
      ];
      const dist = distributePowerInZones(samples, 250);
      assert.equal(dist.z1.seconds, 60);
      assert.equal(dist.z1.pct, 25);
      assert.equal(dist.z2.seconds, 120);
      assert.equal(dist.z2.pct, 50);
      assert.equal(dist.z4.seconds, 60);
      assert.equal(dist.z4.pct, 25);

      const distArray = computeCogganZoneDistribution(samples, 250);
      assert.equal(distArray.length, 7);
      assert.equal(distArray[0].seconds_in_zone, 60);
    });

    it("computes Mean Maximal Power (MMP) curve with monotonic decay", () => {
      // 1800s stream with 5s sprint at 600W, 60s hill at 400W, base at 200W
      const stream = new Array(1800).fill(200);
      for (let i = 100; i < 105; i++) stream[i] = 600;
      for (let i = 500; i < 560; i++) stream[i] = 400;

      const mmp = computePowerDurationCurve(stream, 70);
      assert.ok(mmp.length >= 6);
      const p5s = mmp.find((p) => p.duration_s === 5)?.watts;
      const p1m = mmp.find((p) => p.duration_s === 60)?.watts;
      const p20m = mmp.find((p) => p.duration_s === 1200)?.watts;
      assert.ok(p5s >= p1m, "5s MMP must be >= 1m MMP");
      assert.ok(p1m >= p20m, "1m MMP must be >= 20m MMP");
      assert.ok(p5s >= 600, `5s MMP expected >= 600, got ${p5s}`);
    });

    it("activates hrTSS fallback when cycling power is missing", () => {
      const actNoPower = {
        activity_type: "road_biking",
        duration_seconds: 3600,
        avg_heart_rate: 152,
        avg_power: null,
        normalised_power: null
      };
      const profile = { thresholds: { resting_hr_bpm: 45, max_hr_bpm: 199 } };
      const loads = computeActivityLoads(actNoPower, profile);
      assert.ok(loads.c_tss > 0, "c_tss must be positive via hrTSS fallback");
      assert.equal(loads.unified_tss, loads.c_tss);
      assert.equal(loads.discipline, "cycling");

      // Verify computeCyclingHrTss helper
      const hrTssRes = computeCyclingHrTss(actNoPower, profile);
      assert.ok(hrTssRes.hr_tss > 0);
      assert.equal(hrTssRes.method, "BANISTER_TRIMP");
    });

    it("aggregates full cycling session metrics cleanly via computeCyclingMetrics", () => {
      const act = {
        activity_type: "road_biking",
        duration_seconds: 3600,
        distance_meters: 30000,
        avg_power: 210,
        avg_cadence_rpm: 88
      };
      const stream = {
        channels: {
          power_w: new Array(3600).fill(210),
          cadence_rpm: new Array(3600).fill(88)
        }
      };
      const profile = { cycling: { ftp_watts: 250 }, weight_kg: 70 };
      const metrics = computeCyclingMetrics(act, stream, profile);
      assert.equal(metrics.avg_power_w, 210);
      assert.equal(metrics.normalized_power_w, 210);
      assert.equal(metrics.intensity_factor, 0.84);
      assert.equal(metrics.speed_kmh, 30.0);
      assert.ok(metrics.power_duration_curve.length > 0);
    });
  });

  // ==========================================================================
  // Suite 2: Swimming Hydrodynamics & Kinetics (Task 2.2)
  // ==========================================================================
  describe("2. Swimming Hydrodynamics & Kinetics (Task 2.2)", () => {
    it("formats swim pace per 100m with zero padding", () => {
      assert.equal(formatSwimPace(120), "2:00 /100m");
      assert.equal(formatSwimPace(125), "2:05 /100m");
      assert.equal(formatSwimPace(82), "1:22 /100m");
      assert.equal(formatSwimPace(82, false), "1:22");
      assert.equal(formatSwimPace(null), "N/A");
      assert.equal(formatSwimPace(-5), "N/A");
      assert.equal(formatSwimPaceFromSpeed(1.0), "1:40 /100m");
      assert.equal(computeSwimPaceSec100m(1800, 1500), 120);
    });

    it("calculates SWOLF score and Distance Per Stroke (DPS)", () => {
      const swolf = computeSwolf(24.5, 16);
      assert.equal(swolf, 41); // round(24.5 + 16) = 41
      assert.equal(computeLengthSwolf(25.5, 17), 43);

      const dps = computeDistancePerStroke(25, 17);
      assert.equal(dps, 1.47);
      assert.equal(computeDistancePerStroke(25, 0), null);
    });

    it("filters zero-stroke intervals in length splits", () => {
      const splits = [
        { duration_seconds: 24, stroke_count: 16 },
        { duration_seconds: 40, stroke_count: 0 }, // kickboard or drill
        { duration_seconds: 25, stroke_count: 17 }
      ];
      const summary = analyzeSwimSwolf(splits, 25);
      assert.equal(summary.active_lengths, 2);
      assert.equal(summary.total_lengths, 3);
      assert.equal(summary.average_swolf, 41); // (40 + 42) / 2 = 41
      assert.equal(summary.best_swolf, 40);
      assert.equal(summary.efficiency_rating, "GOOD");
    });

    it("calculates Critical Swim Speed (CSS) from 400m and 200m time trials", () => {
      // 400m in 360s (6:00), 200m in 160s (2:40)
      const css = computeCss(360, 160);
      assert.equal(css.css_mps, 1.0);
      assert.equal(css.css_sec_100m, 100);
      assert.equal(css.formatted, "1:40 /100m");
      assert.equal(css.css_pace_100m, "1:40 /100m");

      // Verify alias computeCriticalSwimSpeed
      const aliasCss = computeCriticalSwimSpeed(360, 160);
      assert.equal(aliasCss.css_mps, 1.0);

      // Guard non-positive
      assert.equal(computeCss(100, 200), null);
    });

    it("calculates hydrodynamic cubic swimming TSS (sTSS)", () => {
      // 1 hour at CSS (IF=1.0) -> exactly 100 sTSS
      const stss100 = computeSwimmingTss(3600, 100, 100);
      assert.equal(Math.round(stss100), 100);

      // 1800s at IF=0.9 (pace 111.11s vs CSS 100s) -> 1800 * 0.9^3 / 3600 * 100 = 36.45
      const stssSub = computeSwimmingTss(1800, 111.11, 100);
      assert.ok(Math.abs(stssSub - 36.5) < 0.5);

      // Speed format input (m/s)
      const stssSpeed = computeSwimTss(3600, 1.136, 1.136);
      assert.equal(Math.round(stssSpeed), 100);

      // Guard zero
      assert.equal(computeSwimmingTss(0, 100, 100), 0);
    });

    it("aggregates swimming metrics for pool and open water", () => {
      const poolAct = {
        activity_type: "lap_swimming",
        duration_seconds: 1800,
        distance_meters: 1500,
        splits: [
          { duration_seconds: 25, stroke_count: 16 },
          { duration_seconds: 26, stroke_count: 17 }
        ]
      };
      const poolMetrics = computeSwimmingMetrics(poolAct);
      assert.equal(poolMetrics.is_open_water, false);
      assert.equal(poolMetrics.active_lengths, 2);
      assert.ok(poolMetrics.s_tss > 0);

      const owAct = {
        activity_type: "open_water_swimming",
        duration_seconds: 1800,
        distance_meters: 1500
      };
      const owMetrics = computeSwimmingMetrics(owAct);
      assert.equal(owMetrics.is_open_water, true);
      assert.equal(owMetrics.pool_length_meters, null);
      assert.ok(owMetrics.s_tss > 0);
    });

    it("preserves nested swimming_metrics and derives DPS, cadence, and length_index cleanly", () => {
      const nestedPoolAct = {
        activity_type: "lap_swimming",
        duration_seconds: 3685.2,
        moving_duration_seconds: 3003.3,
        distance_meters: 2400,
        swimming_metrics: {
          pool_length_meters: 25,
          average_swolf: 47,
          average_strokes_per_length: 15.8,
          average_stroke_distance_m: 0.0,
          total_strokes: 1513,
          average_swim_cadence_spm: 30,
          active_lengths: 96,
          length_splits: [
            { distance_meters: 25, duration_seconds: 22.25, stroke_count: 8, swolf: 30, stroke_type: "FREESTYLE" },
            { distance_meters: 25, duration_seconds: 20.125, stroke_count: 10, swolf: 30, stroke_type: "FREESTYLE" }
          ]
        },
        splits: [
          { split_index: 1, distance_meters: 325, duration_seconds: 384.7 }
        ]
      };

      const res = computeSwimmingMetrics(nestedPoolAct);
      assert.equal(res.average_swolf, 47);
      assert.equal(res.best_swolf, 30);
      assert.equal(res.total_strokes, 1513);
      assert.equal(res.average_swim_cadence_spm, 30);
      assert.equal(res.distance_per_stroke_m, 1.59); // 2400 / 1513 = 1.59 m
      assert.equal(res.length_splits.length, 2);
      assert.equal(res.length_splits[0].length_index, 1);
      assert.equal(res.length_splits[1].length_index, 2);
      assert.ok(res.length_splits[0].pace_100m_sec > 0);
      assert.ok(res.length_splits[0].avg_cadence_spm > 0);
    });

    it("loads real Garmin pool and open-water swimming activities from local DB with full metrics", () => {
      const poolFull = getActivityFullV2("23583852706");
      assert.ok(poolFull, "Pool swim 23583852706 should exist in local DB");
      const pm = poolFull.swimming_metrics;
      assert.ok(pm, "swimming_metrics must be present");
      assert.equal(pm.average_swolf, 47);
      assert.equal(pm.total_strokes, 1513);
      assert.equal(pm.average_swim_cadence_spm, 30);
      assert.equal(pm.distance_per_stroke_m, 1.59);
      assert.equal(pm.active_lengths, 96);
      assert.ok(Array.isArray(pm.length_splits) && pm.length_splits.length === 96, "Must have all 96 pool lengths");
      assert.equal(pm.length_splits[0].length_index, 1);
      assert.equal(pm.length_splits[0].swolf, 30);
      assert.equal(pm.length_splits[0].stroke_count, 8);
      assert.ok(pm.length_splits[0].pace_100m_sec > 0);
      assert.ok(pm.length_splits[0].avg_cadence_spm > 0);

      const owFull = getActivityFullV2("23865577538");
      assert.ok(owFull, "Open water swim 23865577538 should exist in local DB");
      const owm = owFull.swimming_metrics;
      assert.ok(owm, "open water swimming_metrics must be present");
      assert.equal(owm.average_swolf, 49);
      assert.equal(owm.total_strokes, 980);
      assert.equal(owm.average_swim_cadence_spm, 33);
      assert.equal(owm.distance_per_stroke_m, 1.45);
    });
  });

  // ==========================================================================
  // Suite 3: Brick Workout Transition Detection (Task 2.2 & Spec)
  // ==========================================================================
  describe("3. Brick Workout Transition Detection (Task 2.2 & Spec)", () => {
    it("detects bike-to-run transition within 4 hours as a brick workout", () => {
      const acts = [
        {
          activity_id: "bike_1",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10 08:00:00",
          duration_seconds: 7200 // ends at 10:00:00
        },
        {
          activity_id: "run_1",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10 10:15:00", // gap = 15m (900s <= 14400s)
          duration_seconds: 2400
        }
      ];
      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true);
      assert.equal(acts[1].brick_details.prior_activity_id, "bike_1");
      assert.equal(acts[1].brick_details.gap_minutes, 15);
      assert.equal(acts[1].brick_details.transition_window, "SHORT");

      // Verify isBrickWorkout single-activity checker
      const singleRes = isBrickWorkout(acts[1], [acts[0]]);
      assert.equal(singleRes.is_brick, true);
    });

    it("rejects run starting after 4 hours (> 14400s) as a brick workout", () => {
      const acts = [
        {
          activity_id: "bike_2",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10 08:00:00",
          duration_seconds: 7200 // ends at 10:00:00
        },
        {
          activity_id: "run_2",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10 14:30:00", // gap = 4h30m (16200s > 14400s)
          duration_seconds: 2400
        }
      ];
      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, false);
      assert.equal(acts[1].brick_details, null);
    });

    it("does not flag run-to-bike or run-to-run as bike brick", () => {
      const acts = [
        {
          activity_id: "run_a",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10 08:00:00",
          duration_seconds: 3600
        },
        {
          activity_id: "bike_a",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10 09:10:00",
          duration_seconds: 3600
        }
      ];
      detectBrickWorkouts(acts);
      assert.equal(acts[0].is_brick, false);
      assert.equal(acts[1].is_brick, false);
    });

    it("analyzes neuromuscular fatigue during first 15 min of brick run", () => {
      // 1800s stream where first 900s has depressed cadence (165 spm) and elongated GCT (260 ms)
      const elapsed = [];
      const cad = [];
      const gct = [];
      const spd = [];
      for (let s = 1; s <= 1800; s++) {
        elapsed.push(s);
        cad.push(s <= 900 ? 165 : 178);
        gct.push(s <= 900 ? 260 : 235);
        spd.push(3.5);
      }
      const stream = { channels: { elapsed_s: elapsed, cadence_spm: cad, gct_ms: gct, speed_mps: spd } };
      const analysis = analyzeBrickTransitionNeuromuscular({ duration_seconds: 1800 }, stream);
      assert.equal(analysis.has_transition_analysis, true);
      assert.ok(analysis.cadence_depression_pct > 5.0);
      assert.ok(analysis.gct_elongation_pct > 8.0);
      assert.equal(analysis.neuromuscular_cost, "HIGH");
    });
  });

  // ==========================================================================
  // Suite 4: Composite Banister PMC & Decoupled Impact Tracking (Task 2.3)
  // ==========================================================================
  describe("4. Composite Banister PMC & Decoupled Impact Tracking (Task 2.3)", () => {
    it("aggregates same-day multi-session stress into TL_d = rTSS + cTSS + sTSS", () => {
      const multiDay = [
        {
          activity_id: "swim_m",
          activity_type: "lap_swimming",
          discipline: "swimming",
          start_time: "2026-09-01 07:00:00",
          duration_seconds: 2400,
          loads: { unified_tss: 35, s_tss: 35, discipline: "swimming" }
        },
        {
          activity_id: "bike_m",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-09-01 10:30:00",
          duration_seconds: 5400,
          loads: { unified_tss: 80, c_tss: 80, discipline: "cycling" }
        },
        {
          activity_id: "run_m",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-09-01 17:00:00",
          duration_seconds: 2400,
          loads: { unified_tss: 55, r_tss: 55, discipline: "running" }
        }
      ];

      const pmc = buildTruePmcSeries(multiDay, [], null, "2026-09-02");
      const day1 = pmc.find((r) => r.date === "2026-09-01");
      assert.ok(day1);
      assert.equal(day1.daily_tss, 170); // 35 + 80 + 55
      assert.equal(day1.running_tss, 55);
      assert.equal(day1.cycling_tss, 80);
      assert.equal(day1.swimming_tss, 35);
      assert.equal(day1.activities_count, 3);
    });

    it("decouples impact_ctl from non_impact_ctl over discipline blocks", () => {
      // 7 days running followed by 14 days cycling
      const activities = [];
      for (let d = 1; d <= 7; d++) {
        const dd = String(d).padStart(2, "0");
        activities.push({
          activity_id: `r_${d}`,
          activity_type: "running",
          discipline: "running",
          start_time: `2026-09-${dd} 09:00:00`,
          duration_seconds: 3600,
          loads: { unified_tss: 60, r_tss: 60, discipline: "running" }
        });
      }
      for (let d = 8; d <= 21; d++) {
        const dd = String(d).padStart(2, "0");
        activities.push({
          activity_id: `b_${d}`,
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: `2026-09-${dd} 09:00:00`,
          duration_seconds: 5400,
          loads: { unified_tss: 100, c_tss: 100, discipline: "cycling" }
        });
      }

      const pmc = buildTruePmcSeries(activities, [], null, "2026-09-21");
      const day7 = pmc.find((r) => r.date === "2026-09-07");
      const day21 = pmc.find((r) => r.date === "2026-09-21");

      assert.ok(day7.impact_ctl > day7.non_impact_ctl, "Day 7 impact_ctl must exceed non_impact_ctl");
      assert.ok(day21.non_impact_ctl > day21.impact_ctl, "Day 21 non_impact_ctl must exceed decaying impact_ctl");
      assert.ok(day21.non_impact_ctl > day7.non_impact_ctl, "non_impact_ctl must rise during cycling block");
      assert.ok(day21.impact_ctl < day7.impact_ctl, "impact_ctl must decay during cycling block");
      assert.ok(Math.abs((day21.impact_ctl + day21.non_impact_ctl) - day21.ctl) < 2.0, "Composite sum must match CTL");
    });

    it("correctly computes discipline loads and assigns discipline tag", () => {
      const runAct = { activity_type: "running", duration_seconds: 3600, avg_heart_rate: 155, normalised_power: 260 };
      const bikeAct = { activity_type: "road_biking", duration_seconds: 3600, normalised_power: 220 };
      const swimAct = { activity_type: "lap_swimming", duration_seconds: 1800, distance_meters: 1500, avg_speed_mps: 0.833 };

      const rLoad = computeActivityLoads(runAct);
      assert.equal(rLoad.discipline, "running");
      assert.ok(rLoad.r_tss > 0);
      assert.equal(rLoad.c_tss, null);
      assert.equal(rLoad.s_tss, null);

      const bLoad = computeActivityLoads(bikeAct);
      assert.equal(bLoad.discipline, "cycling");
      assert.ok(bLoad.c_tss > 0);
      assert.equal(bLoad.r_tss, null);
      assert.equal(bLoad.s_tss, null);

      const sLoad = computeActivityLoads(swimAct);
      assert.equal(sLoad.discipline, "swimming");
      assert.ok(sLoad.s_tss > 0);
      assert.equal(sLoad.r_tss, null);
      assert.equal(sLoad.c_tss, null);
    });
  });

  // ==========================================================================
  // Suite 5: Data Repository & Segregated Volume Integration (Task 2.4)
  // ==========================================================================
  describe("5. Data Repository & Segregated Volume Integration (Task 2.4)", () => {
    it("segregates rolling 7d volume and ISO weeks by discipline while preserving root fields", () => {
      const catalog = [
        {
          activity_type: "running",
          discipline: "running",
          start_time: "2026-10-10 09:00:00",
          date: "2026-10-10",
          distance_km: 10,
          duration_min: 50,
          elevation_gain_meters: 60,
          loads: { unified_tss: 50 }
        },
        {
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-10-11 10:00:00",
          date: "2026-10-11",
          distance_km: 40,
          duration_min: 90,
          elevation_gain_meters: 350,
          loads: { unified_tss: 80 }
        },
        {
          activity_type: "open_water_swimming",
          discipline: "swimming",
          start_time: "2026-10-11 17:00:00",
          date: "2026-10-11",
          distance_km: 2,
          duration_min: 40,
          elevation_gain_meters: 0,
          loads: { unified_tss: 35 }
        }
      ];

      const vol = computeVolumePayload(catalog, "2026-10-12");

      // Backward compatible root fields reflect running
      assert.equal(vol.rolling_7d.current_km, 10);
      assert.equal(vol.rolling_7d.runs_count, 1);
      assert.equal(vol.iso_weeks.length, 1);
      assert.equal(vol.iso_weeks[0].distance_km, 10);

      // Segregated by_discipline summaries
      assert.equal(vol.by_discipline.running.rolling_7d.current_km, 10);
      assert.equal(vol.by_discipline.cycling.rolling_7d.current_km, 40);
      assert.equal(vol.by_discipline.swimming.rolling_7d.current_km, 2);
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.current_km, 52);
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.tss, 165);
    });

    it("resets internal cache when invalidateRepositoryCache() is invoked", () => {
      invalidateRepositoryCache();
      assert.doesNotThrow(() => invalidateRepositoryCache());
    });

    it("correctly classifies sports activities by activity_type string", () => {
      assert.equal(classifySport("trail_running"), "running");
      assert.equal(classifySport("treadmill_running"), "running");
      assert.equal(classifySport("road_biking"), "cycling");
      assert.equal(classifySport("gravel_cycling"), "cycling");
      assert.equal(classifySport("indoor_cycling"), "cycling");
      assert.equal(classifySport("lap_swimming"), "swimming");
      assert.equal(classifySport("open_water_swimming"), "swimming");
      assert.equal(classifySport("strength_training"), "strength");
      assert.equal(classifySport("transition"), "transition");
      assert.equal(classifySport("walking"), "other");
      assert.equal(classifyDiscipline("running"), "running");
    });
  });
});

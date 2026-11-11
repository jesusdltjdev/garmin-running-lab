/**
 * Garmin Running Lab v2.0 — Multisport Adversarial Stress Test Suite
 * Empirical Challenger: Stress-testing cycling power physics and swimming kinetics
 * Target: server/analytics/multisport.mjs
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  classifySport,
  computeNormalizedPower,
  computeIntensityFactor,
  computeCyclingTss,
  computeVariabilityIndex,
  computeCyclingHrTss,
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

describe("Adversarial Stress Test: Multisport Physics & Kinetics", () => {

  // ==========================================================================
  // AREA 1: EXTREMES IN POWER STREAMS
  // ==========================================================================
  describe("1. Extremes in Power Streams", () => {

    it("1.1 Empty and invalid inputs produce 0 NP without throwing", () => {
      assert.equal(computeNormalizedPower([]), 0);
      assert.equal(computeNormalizedPower(null), 0);
      assert.equal(computeNormalizedPower(undefined), 0);
      assert.equal(computeNormalizedPower("invalid"), 0);
      assert.equal(computeNormalizedPower(12345), 0);
      assert.equal(computeNormalizedPower({}), 0);
      assert.equal(computeNormalizedPower([null, undefined, NaN]), 0);
    });

    it("1.2 Power streams shorter than 30s fall back strictly to arithmetic mean", () => {
      // 1 sample
      assert.equal(computeNormalizedPower([250]), 250);
      assert.equal(computeNormalizedPower([250], 1), 250);

      // 10 samples
      const tenSamples = [100, 200, 300, 400, 100, 200, 300, 400, 100, 200];
      const expectedMean10 = Math.round(tenSamples.reduce((a, b) => a + b, 0) / 10);
      assert.equal(computeNormalizedPower(tenSamples), expectedMean10);

      // 29 samples
      const twentyNine = Array.from({ length: 29 }, (_, i) => 150 + i * 5);
      const expectedMean29 = Math.round(twentyNine.reduce((a, b) => a + b, 0) / 29);
      assert.equal(computeNormalizedPower(twentyNine), expectedMean29);

      // 60 samples but durationSec < 30 explicitly passed
      const sixty = Array.from({ length: 60 }, () => 200);
      assert.equal(computeNormalizedPower(sixty, 25), 200);
    });

    it("1.3 Hostile values: NaNs, nulls, negative power, infinities, malformed objects", () => {
      const hostileStream = [
        NaN,
        null,
        undefined,
        -50,
        -9999,
        0,
        Infinity,
        -Infinity,
        "invalid",
        { watts: NaN },
        { watts: -100 },
        { watts: null },
        { watts: 300 },
        200,
        "250",
        {}
      ];

      // Sanitizer should extract only valid positive numbers (300, 200, 250 = 750 / 16 = 47)
      const np = computeNormalizedPower(hostileStream);
      assert.ok(Number.isFinite(np), `NP should be finite, got ${np}`);
      assert.ok(np >= 0, `NP should be non-negative, got ${np}`);

      // All hostile / zero stream of length 50
      const allHostile = Array.from({ length: 50 }, () => NaN);
      assert.equal(computeNormalizedPower(allHostile), 0);

      const allNegative = Array.from({ length: 50 }, () => -150);
      assert.equal(computeNormalizedPower(allNegative), 0);
    });

    it("1.4 Extreme 2500W track sprints without float overflow or precision loss", () => {
      // 5s sprint at 2500W at midpoint of a 60s stream (25s @ 100W, 5s @ 2500W, 30s @ 100W)
      const sprintStream = [
        ...Array.from({ length: 25 }, () => 100),
        ...Array.from({ length: 5 }, () => 2500),
        ...Array.from({ length: 30 }, () => 100)
      ];
      const np = computeNormalizedPower(sprintStream);
      const avg = Math.round(sprintStream.reduce((a, b) => a + b, 0) / 60);

      assert.ok(Number.isFinite(np), `NP should be finite, got ${np}`);
      assert.ok(np > avg, `NP (${np}) must weight the 2500W spike significantly above AvgPower (${avg})`);
      assert.equal(np, 482);
      assert.equal(avg, 300);

      // Boundary effect at start of short ride (seconds 0-4):
      // Coggan rolling window startup underweights beginning spikes on short rides
      const sprintStartStream = [
        ...Array.from({ length: 5 }, () => 2500),
        ...Array.from({ length: 55 }, () => 100)
      ];
      const npStart = computeNormalizedPower(sprintStartStream);
      const avgStart = Math.round(sprintStartStream.reduce((a, b) => a + b, 0) / 60);
      assert.equal(npStart, 247);
      assert.equal(avgStart, 300);
      // Variability Index clamps to 1.00 when NP < AvgPower due to short ride boundary effect
      const viClamped = computeVariabilityIndex(npStart, avgStart);
      assert.equal(viClamped, 1.0, "VI must clamp to 1.00 when NP < AvgPower");

      // 1 hour sustained at 2500W (extreme track test)
      const sustained2500 = Array.from({ length: 3600 }, () => 2500);
      const npSustained = computeNormalizedPower(sustained2500);
      assert.equal(npSustained, 2500);

      const ifFactor = computeIntensityFactor(npSustained, 250);
      assert.equal(ifFactor, 10.0);

      const ctss = computeCyclingTss(3600, npSustained, ifFactor, 250);
      assert.equal(ctss, 10000.0); // (3600 * 2500 * 10 / (250 * 3600)) * 100 = 10000
    });

    it("1.5 All-zero coasting (3600s of 0W)", () => {
      const coasting = Array.from({ length: 3600 }, () => 0);
      const np = computeNormalizedPower(coasting);
      assert.equal(np, 0);

      const ifFactor = computeIntensityFactor(np, 250);
      assert.equal(ifFactor, 0);

      const ctss = computeCyclingTss(3600, np, ifFactor, 250);
      assert.equal(ctss, 0);

      const vi = computeVariabilityIndex(np, 0);
      assert.equal(vi, null, "VI must be null when average power is 0 to prevent 0/0 division");

      const mmp = computeMmpCurve(coasting);
      assert.ok(mmp.length > 0);
      for (const pt of mmp) {
        assert.equal(pt.watts, 0);
        assert.equal(pt.work_kj, 0);
      }
    });

    it("1.6 Extreme intermittent intervals and coasting (variability index > 1.0)", () => {
      // 5 blocks of 60s at 0W, 60s at 1500W (total 600s)
      const intermittent = [];
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 60; j++) intermittent.push(0);
        for (let j = 0; j < 60; j++) intermittent.push(1500);
      }
      const np = computeNormalizedPower(intermittent);
      const avg = Math.round(intermittent.reduce((a, b) => a + b, 0) / intermittent.length);
      const vi = computeVariabilityIndex(np, avg);

      assert.equal(avg, 750);
      assert.ok(np > avg, `NP (${np}) must be greater than AvgPower (${avg})`);
      assert.ok(vi >= 1.5, `VI (${vi}) must be substantially above 1.0 for extreme 60s on/off effort`);
    });
  });

  // ==========================================================================
  // AREA 2: COGGAN 7 ZONES: EXACT BOUNDARIES & PERCENTAGE SUMMATION
  // ==========================================================================
  describe("2. Coggan 7 Zones: Exact Boundaries & Summation", () => {

    it("2.1 Exact boundary placement across multiple FTP baselines", () => {
      const testFtps = [200, 250, 300, 333];

      for (const ftp of testFtps) {
        const cfg = calculateCogganZones(ftp);

        // Z1: <= 0.55 * ftp
        assert.equal(cfg.z1.max_watts, Math.floor(0.55 * ftp));
        assert.equal(cfg.z2.min_watts, cfg.z1.max_watts + 1);

        // Z2: <= 0.75 * ftp
        assert.equal(cfg.z2.max_watts, Math.floor(0.75 * ftp));
        assert.equal(cfg.z3.min_watts, cfg.z2.max_watts + 1);

        // Z3: <= 0.90 * ftp
        assert.equal(cfg.z3.max_watts, Math.floor(0.90 * ftp));
        assert.equal(cfg.z4.min_watts, cfg.z3.max_watts + 1);

        // Z4: <= 1.05 * ftp
        assert.equal(cfg.z4.max_watts, Math.floor(1.05 * ftp));
        assert.equal(cfg.z5.min_watts, cfg.z4.max_watts + 1);

        // Z5: <= 1.20 * ftp
        assert.equal(cfg.z5.max_watts, Math.floor(1.20 * ftp));
        assert.equal(cfg.z6.min_watts, cfg.z5.max_watts + 1);

        // Z6: <= 1.50 * ftp
        assert.equal(cfg.z6.max_watts, Math.floor(1.50 * ftp));
        assert.equal(cfg.z7.min_watts, cfg.z6.max_watts + 1);

        // Test boundary values in distributePowerInZones
        const boundaryStream = [
          0,
          cfg.z1.max_watts,
          cfg.z2.min_watts,
          cfg.z2.max_watts,
          cfg.z3.min_watts,
          cfg.z3.max_watts,
          cfg.z4.min_watts,
          cfg.z4.max_watts,
          cfg.z5.min_watts,
          cfg.z5.max_watts,
          cfg.z6.min_watts,
          cfg.z6.max_watts,
          cfg.z7.min_watts,
          cfg.z7.min_watts + 100
        ];

        const dist = distributePowerInZones(boundaryStream, ftp);
        assert.equal(dist.z1.seconds, 2, `Z1 must contain 0 and z1Max for FTP=${ftp}`);
        assert.equal(dist.z2.seconds, 2, `Z2 must contain z2Min and z2Max for FTP=${ftp}`);
        assert.equal(dist.z3.seconds, 2, `Z3 must contain z3Min and z3Max for FTP=${ftp}`);
        assert.equal(dist.z4.seconds, 2, `Z4 must contain z4Min and z4Max for FTP=${ftp}`);
        assert.equal(dist.z5.seconds, 2, `Z5 must contain z5Min and z5Max for FTP=${ftp}`);
        assert.equal(dist.z6.seconds, 2, `Z6 must contain z6Min and z6Max for FTP=${ftp}`);
        assert.equal(dist.z7.seconds, 2, `Z7 must contain z7Min and above for FTP=${ftp}`);
      }
    });

    it("2.2 Percentage summation oracle across 200 randomized power distributions", () => {
      const ftp = 250;

      for (let run = 0; run < 200; run++) {
        // Generate random power array of length 50 to 500
        const len = 50 + Math.floor(Math.random() * 450);
        const stream = Array.from({ length: len }, () => Math.floor(Math.random() * 500));

        const res = distributePowerInZones(stream, ftp);

        // Oracle 1: Total seconds equals clean length
        const totalSec = res.zones.reduce((acc, z) => acc + z.seconds, 0);
        assert.equal(totalSec, len, `Sum of zone seconds (${totalSec}) must equal sample length (${len})`);
        assert.equal(res.total_samples, len);

        // Oracle 2: Sum of percentages equals 100% within rounding tolerance (+-0.4%)
        const totalPct = res.zones.reduce((acc, z) => acc + z.pct, 0);
        const roundedTotalPct = Math.round(totalPct * 10) / 10;
        assert.ok(
          roundedTotalPct >= 99.6 && roundedTotalPct <= 100.4,
          `Sum of zone percentages (${roundedTotalPct}%) must be within [99.6%, 100.4%] for run ${run}`
        );
      }
    });

    it("2.3 Fallback for non-positive or missing FTP defaults safely to 250W", () => {
      const distZero = distributePowerInZones([100, 200], 0);
      assert.equal(distZero.ftp_watts, 250);

      const distNeg = distributePowerInZones([100, 200], -150);
      assert.equal(distNeg.ftp_watts, 250);

      const distNull = distributePowerInZones([100, 200], null);
      assert.equal(distNull.ftp_watts, 250);
    });

    it("2.4 Empty stream in distributePowerInZones produces zero counts and zero pcts", () => {
      const emptyRes = distributePowerInZones([], 250);
      assert.equal(emptyRes.total_samples, 0);
      for (const z of emptyRes.zones) {
        assert.equal(z.seconds, 0);
        assert.equal(z.pct, 0);
      }
    });
  });

  // ==========================================================================
  // AREA 3: MMP CURVE: STRICT MONOTONIC NON-INCREASING PROPERTY
  // ==========================================================================
  describe("3. MMP Curve: Strict Monotonic Non-Increasing Property", () => {

    it("3.1 Mathematical Oracle: MMP(5s) >= MMP(15s) >= ... >= MMP(3600s) on diverse profiles", () => {
      const profiles = [
        // 1. Constant power
        { name: "Constant 250W", data: Array.from({ length: 4000 }, () => 250) },
        // 2. All zero
        { name: "All Zero", data: Array.from({ length: 4000 }, () => 0) },
        // 3. Track sprint spike at beginning
        {
          name: "Sprint Start",
          data: [...Array.from({ length: 15 }, () => 2000), ...Array.from({ length: 3985 }, () => 150)]
        },
        // 4. Track sprint spike in middle
        {
          name: "Sprint Middle",
          data: [
            ...Array.from({ length: 2000 }, () => 150),
            ...Array.from({ length: 10 }, () => 2200),
            ...Array.from({ length: 1990 }, () => 150)
          ]
        },
        // 5. Ramp test (increasing)
        { name: "Ramp Test", data: Array.from({ length: 4000 }, (_, i) => 100 + (i / 4000) * 400) },
        // 6. Inverted ramp (decreasing)
        { name: "Inverted Ramp", data: Array.from({ length: 4000 }, (_, i) => 500 - (i / 4000) * 400) },
        // 7. Interval workout (e.g., 30s ON, 30s OFF)
        {
          name: "30/30 Intervals",
          data: Array.from({ length: 4000 }, (_, i) => (Math.floor(i / 30) % 2 === 0 ? 450 : 100))
        },
        // 8. Floating-point power values (tests sliding window float stability)
        {
          name: "Floating-Point Drift Test",
          data: Array.from({ length: 4000 }, (_, i) => 200.333 + Math.sin(i) * 50.123)
        }
      ];

      for (const prof of profiles) {
        const mmp = computeMmpCurve(prof.data, 70);
        assert.ok(mmp.length === 9, `Profile ${prof.name} should yield all 9 standard durations`);

        for (let i = 0; i < mmp.length - 1; i++) {
          const shorter = mmp[i];
          const longer = mmp[i + 1];

          assert.ok(
            shorter.watts >= longer.watts,
            `Monotonicity violation in '${prof.name}': MMP(${shorter.label}) = ${shorter.watts}W < MMP(${longer.label}) = ${longer.watts}W`
          );

          // Work (kJ) over the maximal interval must be strictly non-decreasing with duration
          assert.ok(
            longer.work_kj >= shorter.work_kj,
            `Work monotonicity violation in '${prof.name}': Work(${longer.label}) = ${longer.work_kj}kJ < Work(${shorter.label}) = ${shorter.work_kj}kJ`
          );
        }
      }
    });

    it("3.2 Randomized Fuzzing: 100 synthetic stochastic power streams verify monotonicity", () => {
      for (let run = 0; run < 100; run++) {
        const len = 3600 + Math.floor(Math.random() * 500);
        // Random bursts and drops
        const stream = new Float64Array(len);
        let cur = 150 + Math.random() * 150;
        for (let i = 0; i < len; i++) {
          cur += (Math.random() - 0.5) * 40;
          if (cur < 0) cur = 0;
          if (cur > 1500) cur = 1500;
          stream[i] = cur;
        }

        const mmp = computeMmpCurve(Array.from(stream), 72);
        for (let i = 0; i < mmp.length - 1; i++) {
          assert.ok(
            mmp[i].watts >= mmp[i + 1].watts,
            `Fuzz run ${run}: MMP(${mmp[i].label}) [${mmp[i].watts}] < MMP(${mmp[i + 1].label}) [${mmp[i + 1].watts}]`
          );
        }
      }
    });

    it("3.3 Truncated streams: lengths shorter than 3600s omit longer intervals gracefully", () => {
      // 20s stream: only 5s and 15s should be produced
      const stream20 = Array.from({ length: 20 }, () => 300);
      const mmp20 = computeMmpCurve(stream20);
      assert.equal(mmp20.length, 2);
      assert.equal(mmp20[0].duration_s, 5);
      assert.equal(mmp20[1].duration_s, 15);
      assert.ok(mmp20[0].watts >= mmp20[1].watts);

      // 45s stream: 5s, 15s, 30s produced
      const stream45 = Array.from({ length: 45 }, () => 280);
      const mmp45 = computeMmpCurve(stream45);
      assert.equal(mmp45.length, 3);
      assert.equal(mmp45[2].duration_s, 30);
    });
  });

  // ==========================================================================
  // AREA 4: SWIMMING KINETICS: SWOLF, CSS, AND CUBIC SCALING
  // ==========================================================================
  describe("4. Swimming Kinetics & Hydrodynamics", () => {

    it("4.1 SWOLF score handles 0 strokes, zero duration, and negative values cleanly", () => {
      // Zero strokes (e.g., kick drill or wall rest)
      assert.equal(computeSwolf(25, 0), null);
      assert.equal(computeSwolf(25, -2), null);
      assert.equal(computeSwolf(0, 15), null);
      assert.equal(computeSwolf(-10, 15), null);
      assert.equal(computeSwolf(null, 15), null);
      assert.equal(computeSwolf(25, null), null);

      // Valid SWOLF
      assert.equal(computeSwolf(22, 14), 36);
    });

    it("4.2 analyzeSwimSwolf filters out zero-stroke intervals and handles all-zero splits", () => {
      const splitsWithDrills = [
        { stroke_count: 15, duration_seconds: 22 }, // SWOLF 37
        { stroke_count: 0, duration_seconds: 35 },  // Kick drill (filtered out)
        { stroke_count: 17, duration_seconds: 24 }, // SWOLF 41
        { stroke_count: null, duration_seconds: 30 }, // Malformed drill (filtered out)
        { stroke_count: -1, duration_seconds: 20 }  // Malformed drill (filtered out)
      ];

      const res = analyzeSwimSwolf(splitsWithDrills, 25);
      assert.equal(res.active_lengths, 2);
      assert.equal(res.total_lengths, 5);
      assert.equal(res.average_swolf, 39.0); // (37 + 41) / 2
      assert.equal(res.best_swolf, 37);

      // All drills (0 strokes)
      const allDrills = [
        { stroke_count: 0, duration_seconds: 30 },
        { stroke_count: 0, duration_seconds: 32 }
      ];
      const resAllDrills = analyzeSwimSwolf(allDrills, 25);
      assert.equal(resAllDrills.active_lengths, 0);
      assert.equal(resAllDrills.average_swolf, null);
      assert.equal(resAllDrills.best_swolf, null);
      assert.equal(resAllDrills.efficiency_rating, "N/A");
    });

    it("4.3 CSS solver handles negative, zero, equal, and inverted test times safely", () => {
      // Zero and negative times
      assert.equal(computeCss(0, 0), null);
      assert.equal(computeCss(-300, 140), null);
      assert.equal(computeCss(300, -140), null);
      assert.equal(computeCss(null, 140), null);

      // Equal times (division by zero guard: t400 == t200)
      assert.equal(computeCss(150, 150), null);

      // Inverted times (swimming 400m faster than 200m is physical impossibility)
      assert.equal(computeCss(120, 140), null);

      // Valid Wakayoshi test: 400m in 300s (5:00), 200m in 140s (2:20)
      // dDiff = 200m, tDiff = 160s => css = 200/160 = 1.25 m/s => 80 s/100m => 1:20 /100m
      const validCss = computeCss(300, 140);
      assert.ok(validCss !== null);
      assert.equal(validCss.css_mps, 1.25);
      assert.equal(validCss.css_sec_100m, 80.0);
      assert.equal(validCss.css_pace_100m, "1:20 /100m");
      assert.equal(validCss.d_prime_meters, 25.0); // 400 - 1.25 * 300 = 25m
    });

    it("4.4 Hydrodynamic cubic scaling: verifies sTSS proportional to v^3 from 0.1 m/s to 3.0 m/s", () => {
      const cssSpeed = 1.0; // CSS = 1.0 m/s (100 sec/100m)
      const durationSec = 3600; // 1 hour

      // Test speeds from 0.1 m/s to 3.0 m/s in steps of 0.1 m/s
      for (let i = 1; i <= 30; i++) {
        const v = Math.round(i * 0.1 * 10) / 10;
        const stssSpeed = computeSwimmingTss(durationSec, v, cssSpeed);

        // Theoretical sTSS: (3600 * (v / css)^3 / 3600) * 100 = 100 * v^3
        const expectedStss = Math.round(100 * Math.pow(v, 3) * 10) / 10;
        assert.equal(
          stssSpeed,
          expectedStss,
          `sTSS for speed ${v} m/s (${stssSpeed}) must match cubic model (${expectedStss})`
        );

        // Check equivalence when passing pace sec/100m instead of speed m/s
        // Pace for speed v: 100 / v
        const paceSec100 = 100 / v;
        const cssPaceSec100 = 100 / cssSpeed;
        const stssPace = computeSwimmingTss(durationSec, paceSec100, cssPaceSec100);

        // Due to rounding in 100/v, stssPace should match stssSpeed within +-0.2
        assert.ok(
          Math.abs(stssPace - stssSpeed) <= 0.2,
          `Pace-derived sTSS (${stssPace}) must match speed-derived sTSS (${stssSpeed}) for v=${v} m/s`
        );
      }

      // Exact ratios: doubling speed must increase sTSS by factor of 2^3 = 8
      const stss1 = computeSwimmingTss(3600, 1.0, 1.0); // 100.0
      const stss2 = computeSwimmingTss(3600, 2.0, 1.0); // 800.0
      assert.equal(stss1, 100.0);
      assert.equal(stss2, 800.0);
      assert.equal(stss2 / stss1, 8.0);

      // Tripling speed must increase sTSS by factor of 3^3 = 27
      const stss3 = computeSwimmingTss(3600, 3.0, 1.0); // 2700.0
      assert.equal(stss3, 2700.0);
      assert.equal(stss3 / stss1, 27.0);
    });

    it("4.5 Pace formatting avoids the 1:60 bug across fractional boundary values", () => {
      assert.equal(formatSwimPace(59.99), "1:00 /100m");
      assert.equal(formatSwimPace(60.0), "1:00 /100m");
      assert.equal(formatSwimPace(60.49), "1:00 /100m");
      assert.equal(formatSwimPace(60.51), "1:01 /100m");
      assert.equal(formatSwimPace(119.8), "2:00 /100m");
      assert.equal(formatSwimPace(120.0), "2:00 /100m");
      assert.equal(formatSwimPace(0), "N/A");
      assert.equal(formatSwimPace(-50), "N/A");
      assert.equal(formatSwimPace(null), "N/A");
      assert.equal(formatSwimPace(NaN), "N/A");
    });
  });

  // ==========================================================================
  // AREA 5: HIGH-LEVEL AGGREGATORS & BRICK STRESS TESTING
  // ==========================================================================
  describe("5. High-Level Aggregators & Brick Robustness", () => {

    it("5.1 computeCyclingMetrics handles zero/empty activity gracefully", () => {
      const emptyRes = computeCyclingMetrics({});
      assert.ok(emptyRes !== null);
      assert.equal(emptyRes.normalized_power_w, null);
      assert.equal(emptyRes.intensity_factor, null);
      assert.equal(emptyRes.training_stress_score, 0);
      assert.equal(emptyRes.power_duration_curve.length, 0);
      assert.equal(emptyRes.coggan_zones.length, 7);
    });

    it("5.2 computeSwimmingMetrics handles zero/empty activity gracefully", () => {
      const emptyRes = computeSwimmingMetrics({});
      assert.ok(emptyRes !== null);
      assert.equal(emptyRes.avg_pace_100m, null);
      assert.equal(emptyRes.s_tss, 0);
      assert.equal(emptyRes.swim_intensity_factor, null);
      assert.equal(emptyRes.distance_per_stroke_m, null);
      assert.equal(emptyRes.is_open_water, true);
    });

    it("5.3 detectBrickWorkouts handles corrupt start_times and non-array inputs cleanly", () => {
      assert.deepEqual(detectBrickWorkouts(null), []);
      assert.deepEqual(detectBrickWorkouts([]), []);
      assert.deepEqual(detectBrickWorkouts("string"), []);

      const corruptActs = [
        { activity_id: 1, activity_type: "cycling", start_time: "invalid-date", duration_seconds: 3600 },
        { activity_id: 2, activity_type: "running", start_time: "also-invalid", duration_seconds: 1800 }
      ];
      const bricks = detectBrickWorkouts(corruptActs);
      assert.equal(bricks.length, 0);
      assert.equal(corruptActs[1].is_brick, false);
    });

    it("5.4 analyzeBrickTransitionNeuromuscular handles short, empty or null telemetry streams", () => {
      assert.equal(analyzeBrickTransitionNeuromuscular({}, null).has_transition_analysis, false);
      assert.equal(analyzeBrickTransitionNeuromuscular({}, {}).has_transition_analysis, false);
      assert.equal(analyzeBrickTransitionNeuromuscular({}, { channels: { elapsed_s: [1, 2] } }).has_transition_analysis, false);
    });
  });
});

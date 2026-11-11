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
  computeMmpCurve,
  computeSwimPaceSec100m,
  computeSwolf,
  computeCss,
  computeSwimmingTss,
  detectBrickWorkouts,
  isBrickWorkout,
  analyzeBrickTransitionNeuromuscular
} from "../server/analytics/multisport.mjs";

import {
  computeActivityLoads,
  buildTruePmcSeries,
  simulateFuturePmc,
  detectActivityDiscipline
} from "../server/analytics/pmc.mjs";

import {
  computeVolumePayload
} from "../server/data-repository.mjs";

describe("Empirical Challenger 2 — Milestone 2 Adversarial Stress Test Harness", () => {

  // ==========================================================================
  // AREA 1: BRICK TRANSITION BOUNDARY CONDITIONS
  // ==========================================================================
  describe("1. Brick Transition Boundary Conditions", () => {

    it("STRESS 1.1: Exactly 14,400s (4h 00m 00s) boundary MUST be flagged as brick", () => {
      // Bike ends at 10:00:00, Run starts at 14:00:00 -> exact 14,400s
      const bikeEnd = new Date("2026-08-10T10:00:00Z").getTime();
      const bikeStart = new Date("2026-08-10T08:00:00Z").toISOString();
      const runStart = new Date(bikeEnd + 14400 * 1000).toISOString();

      const acts = [
        {
          activity_id: "bike_exact_14400",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: bikeStart,
          duration_seconds: 7200
        },
        {
          activity_id: "run_exact_14400",
          activity_type: "running",
          discipline: "running",
          start_time: runStart,
          duration_seconds: 1800
        }
      ];

      const res = detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true, "Run at exact 14,400s gap must be flagged as brick");
      assert.equal(acts[1].brick_details?.gap_seconds, 14400, "Gap seconds must be exactly 14,400");
      assert.equal(acts[1].brick_details?.transition_window, "EXTENDED");
      assert.equal(res.length, 1);
    });

    it("STRESS 1.2: Exactly 14,401s (4h 00m 01s) boundary MUST NOT be flagged as brick", () => {
      // Bike ends at 10:00:00, Run starts at 14:00:01 -> 14,401s
      const bikeEnd = new Date("2026-08-10T10:00:00Z").getTime();
      const bikeStart = new Date("2026-08-10T08:00:00Z").toISOString();
      const runStart = new Date(bikeEnd + 14401 * 1000).toISOString();

      const acts = [
        {
          activity_id: "bike_over_14401",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: bikeStart,
          duration_seconds: 7200
        },
        {
          activity_id: "run_over_14401",
          activity_type: "running",
          discipline: "running",
          start_time: runStart,
          duration_seconds: 1800
        }
      ];

      const res = detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, false, "Run at 14,401s gap must NOT be flagged as brick");
      assert.equal(acts[1].brick_details, null, "brick_details must be null when not a brick");
      assert.equal(res.length, 0);
    });

    it("STRESS 1.3: Negative gap (run starts before bike ends) MUST NOT be flagged as brick", () => {
      // Bike: 08:00:00 to 10:00:00 (ends 10:00:00)
      // Run: starts at 09:30:00 (gap = -1800s, negative)
      const acts = [
        {
          activity_id: "bike_overlap",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T08:00:00Z",
          duration_seconds: 7200
        },
        {
          activity_id: "run_overlap",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T09:30:00Z",
          duration_seconds: 1800
        }
      ];

      const res = detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, false, "Negative gap must not be flagged");
      assert.equal(acts[1].brick_details, null);
      assert.equal(res.length, 0);
    });

    it("STRESS 1.4: Zero gap (immediate transition at 0s) MUST be flagged as IMMEDIATE brick", () => {
      // Bike ends at 10:00:00, Run starts at 10:00:00 -> 0s gap
      const acts = [
        {
          activity_id: "bike_t2",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T08:00:00Z",
          duration_seconds: 7200 // ends 10:00:00
        },
        {
          activity_id: "run_t2",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T10:00:00Z",
          duration_seconds: 1800
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true);
      assert.equal(acts[1].brick_details?.gap_seconds, 0);
      assert.equal(acts[1].brick_details?.transition_window, "IMMEDIATE");
    });

    it("STRESS 1.5: Out-of-order & reverse array indexing does not affect detection", () => {
      // Array has RUN first, BIKE second, plus random noise activities
      const acts = [
        {
          activity_id: "run_second_in_time",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T10:15:00Z", // gap = 15m
          duration_seconds: 1800
        },
        {
          activity_id: "unrelated_swim",
          activity_type: "lap_swimming",
          discipline: "swimming",
          start_time: "2026-08-10T06:00:00Z",
          duration_seconds: 2400
        },
        {
          activity_id: "bike_first_in_time",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T08:00:00Z",
          duration_seconds: 7200 // ends 10:00:00
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[0].is_brick, true);
      assert.equal(acts[0].brick_details?.prior_activity_id, "bike_first_in_time");
      assert.equal(acts[0].brick_details?.gap_seconds, 900);
      assert.equal(acts[1].is_brick, false);
      assert.equal(acts[2].is_brick, false);
    });

    it("STRESS 1.6: Multiple bike sessions selects the CLOSEST prior bike", () => {
      // Bike 1: ends 3h before run
      // Bike 2: ends 10m before run
      const acts = [
        {
          activity_id: "bike_early",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T06:00:00Z",
          duration_seconds: 3600 // ends 07:00:00
        },
        {
          activity_id: "bike_recent",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T09:00:00Z",
          duration_seconds: 3600 // ends 10:00:00
        },
        {
          activity_id: "run_target",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T10:10:00Z", // gap to bike_recent = 600s, to bike_early = 11400s
          duration_seconds: 1800
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[2].is_brick, true);
      assert.equal(acts[2].brick_details?.prior_activity_id, "bike_recent");
      assert.equal(acts[2].brick_details?.gap_seconds, 600);
      assert.equal(acts[2].brick_details?.transition_window, "IMMEDIATE");
    });

    it("STRESS 1.7: Same-day multiple runs with separate bike sessions link to correct respective bikes", () => {
      // Morning brick: Bike 1 -> Run 1 (15m gap)
      // Afternoon brick: Bike 2 -> Run 2 (10m gap)
      const acts = [
        {
          activity_id: "bike_morning",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T08:00:00Z",
          duration_seconds: 3600 // ends 09:00:00
        },
        {
          activity_id: "run_morning",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T09:15:00Z", // gap = 900s from bike_morning
          duration_seconds: 1800
        },
        {
          activity_id: "bike_afternoon",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T16:00:00Z",
          duration_seconds: 3600 // ends 17:00:00
        },
        {
          activity_id: "run_afternoon",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T17:10:00Z", // gap = 600s from bike_afternoon
          duration_seconds: 1800
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true);
      assert.equal(acts[1].brick_details?.prior_activity_id, "bike_morning");
      assert.equal(acts[1].brick_details?.gap_seconds, 900);

      assert.equal(acts[3].is_brick, true);
      assert.equal(acts[3].brick_details?.prior_activity_id, "bike_afternoon");
      assert.equal(acts[3].brick_details?.gap_seconds, 600);
    });

    it("STRESS 1.8: Midnight crossing transition (ends 23:50, run starts 00:20 next day) correctly flagged", () => {
      const acts = [
        {
          activity_id: "bike_night",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10T22:50:00Z",
          duration_seconds: 3600 // ends 2026-08-10 23:50:00Z
        },
        {
          activity_id: "run_midnight",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-11T00:20:00Z", // gap = 30m = 1800s <= 14400s
          duration_seconds: 1800
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true, "Midnight transition must be detected as brick");
      assert.equal(acts[1].brick_details?.gap_seconds, 1800);
      assert.equal(acts[1].brick_details?.transition_window, "SHORT");
    });

    it("STRESS 1.9: Timezone offsets (+02:00 vs Z) correctly aligned to absolute instants", () => {
      // Bike: 10:00:00+02:00 (= 08:00:00Z), duration 3600s -> ends 09:00:00Z
      // Run: 09:15:00Z -> gap = 15 min = 900s
      const acts = [
        {
          activity_id: "bike_tz",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-08-10 10:00:00+02:00",
          duration_seconds: 3600
        },
        {
          activity_id: "run_tz",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-08-10T09:15:00Z",
          duration_seconds: 1800
        }
      ];

      detectBrickWorkouts(acts);
      assert.equal(acts[1].is_brick, true);
      assert.equal(acts[1].brick_details?.gap_seconds, 900);
    });

    it("STRESS 1.10: Corrupted timestamp or missing fields handled without throwing", () => {
      const corrupted = [
        { activity_id: "c1", activity_type: "running" }, // missing start_time
        { activity_id: "c2", activity_type: "running", start_time: "invalid-date" },
        { activity_id: "c3", activity_type: "road_biking", start_time: null, duration_seconds: -50 },
        { activity_id: "c4", activity_type: null, start_time: "2026-08-10T10:00:00Z" }
      ];

      assert.doesNotThrow(() => {
        const res = detectBrickWorkouts(corrupted);
        assert.equal(res.length, 0);
      });
      assert.doesNotThrow(() => {
        detectBrickWorkouts([]);
        detectBrickWorkouts(null);
        detectBrickWorkouts(undefined);
      });
    });
  });

  // ==========================================================================
  // AREA 2: MULTI-SESSION DAILY SUMMATION (TL_d = rTSS + cTSS + sTSS)
  // ==========================================================================
  describe("2. Multi-Session Daily Summation (TL_d = rTSS + cTSS + sTSS)", () => {

    it("STRESS 2.1: 4 sessions on same date aggregate TL_d exactly", () => {
      const sameDayActivities = [
        {
          activity_id: "swim_morning",
          activity_type: "lap_swimming",
          discipline: "swimming",
          start_time: "2026-07-15T06:30:00Z",
          duration_seconds: 2400,
          distance_meters: 2000,
          loads: { unified_tss: 45.2, s_tss: 45.2, banister_trimp: 38.0, discipline: "swimming" }
        },
        {
          activity_id: "bike_midday",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-07-15T11:00:00Z",
          duration_seconds: 5400,
          distance_meters: 45000,
          loads: { unified_tss: 88.5, c_tss: 88.5, banister_trimp: 75.0, discipline: "cycling" }
        },
        {
          activity_id: "run_evening",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-07-15T18:00:00Z",
          duration_seconds: 2700,
          distance_meters: 8000,
          loads: { unified_tss: 62.3, r_tss: 62.3, banister_trimp: 55.0, discipline: "running" }
        },
        {
          activity_id: "run_shakeout",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-07-15T21:00:00Z",
          duration_seconds: 1200,
          distance_meters: 3000,
          loads: { unified_tss: 20.0, r_tss: 20.0, banister_trimp: 15.0, discipline: "running" }
        }
      ];

      const pmc = buildTruePmcSeries(sameDayActivities, [], null, "2026-07-16");
      const targetDay = pmc.find((r) => r.date === "2026-07-15");

      assert.ok(targetDay, "Day 2026-07-15 must exist in PMC series");

      const expectedDailyTss = Math.round((45.2 + 88.5 + 62.3 + 20.0) * 10) / 10; // 216.0
      assert.equal(targetDay.daily_tss, expectedDailyTss, "daily_tss must match exact sum of unified_tss");

      const expectedRunningTss = Math.round((62.3 + 20.0) * 10) / 10; // 82.3
      assert.equal(targetDay.running_tss, expectedRunningTss, "running_tss must sum both running sessions");
      assert.equal(targetDay.cycling_tss, 88.5, "cycling_tss must match bike session");
      assert.equal(targetDay.swimming_tss, 45.2, "swimming_tss must match swim session");

      assert.equal(targetDay.activities_count, 4, "activities_count must be 4");
      assert.equal(targetDay.distance_km, 58.0, "total distance must sum 2 + 45 + 8 + 3 = 58 km");
      assert.equal(targetDay.running_km, 11.0, "running distance must sum 8 + 3 = 11 km");
      assert.equal(targetDay.cycling_km, 45.0, "cycling distance must be 45 km");
      assert.equal(targetDay.swimming_km, 2.0, "swimming distance must be 2 km");
      assert.equal(targetDay.duration_min, 195.0, "duration_min must sum (2400+5400+2700+1200)/60 = 195 min");
    });

    it("STRESS 2.2: Disordered and scrambled chronological timestamps yield identical daily aggregation", () => {
      const baseActs = [
        {
          activity_id: "s1",
          activity_type: "running",
          start_time: "2026-07-15T21:00:00Z",
          duration_seconds: 1800,
          loads: { unified_tss: 30, r_tss: 30, discipline: "running" }
        },
        {
          activity_id: "s2",
          activity_type: "lap_swimming",
          start_time: "2026-07-15T07:00:00Z",
          duration_seconds: 1800,
          loads: { unified_tss: 25, s_tss: 25, discipline: "swimming" }
        },
        {
          activity_id: "s3",
          activity_type: "road_biking",
          start_time: "2026-07-15T12:00:00Z",
          duration_seconds: 3600,
          loads: { unified_tss: 50, c_tss: 50, discipline: "cycling" }
        }
      ];

      // Scrambled order
      const reversedActs = [...baseActs].reverse();
      const pmc1 = buildTruePmcSeries(baseActs, [], null, "2026-07-16");
      const pmc2 = buildTruePmcSeries(reversedActs, [], null, "2026-07-16");

      const day1 = pmc1.find((r) => r.date === "2026-07-15");
      const day2 = pmc2.find((r) => r.date === "2026-07-15");

      assert.equal(day1.daily_tss, day2.daily_tss);
      assert.equal(day1.running_tss, day2.running_tss);
      assert.equal(day1.cycling_tss, day2.cycling_tss);
      assert.equal(day1.swimming_tss, day2.swimming_tss);
      assert.equal(day1.ctl, day2.ctl);
      assert.equal(day1.atl, day2.atl);
      assert.equal(day1.impact_ctl, day2.impact_ctl);
      assert.equal(day1.non_impact_ctl, day2.non_impact_ctl);
    });

    it("STRESS 2.3: Multi-sport days with raw activities (computeActivityLoads internally)", () => {
      const profile = {
        thresholds: { rftp_watts: 350, max_hr_bpm: 195, resting_hr_bpm: 45 },
        cycling: { ftp_watts: 250 },
        swimming: { css_sec_100m: 100 }
      };

      const rawActs = [
        {
          activity_id: "raw_run",
          activity_type: "running",
          start_time: "2026-08-01T07:00:00Z",
          duration_seconds: 3600,
          avg_power: 280,
          normalised_power: 280
        },
        {
          activity_id: "raw_bike",
          activity_type: "road_biking",
          start_time: "2026-08-01T10:00:00Z",
          duration_seconds: 3600,
          avg_power: 200,
          normalised_power: 200
        },
        {
          activity_id: "raw_swim",
          activity_type: "lap_swimming",
          start_time: "2026-08-01T16:00:00Z",
          duration_seconds: 1800,
          distance_meters: 1500 // pace = 120s/100m -> IF = 100/120 = 0.8333
        }
      ];

      const pmc = buildTruePmcSeries(rawActs, [], profile, "2026-08-02");
      const d = pmc.find((r) => r.date === "2026-08-01");

      assert.ok(d);
      assert.ok(d.running_tss > 0, `Expected running_tss > 0, got ${d.running_tss}`);
      assert.ok(d.cycling_tss > 0, `Expected cycling_tss > 0, got ${d.cycling_tss}`);
      assert.ok(d.swimming_tss > 0, `Expected swimming_tss > 0, got ${d.swimming_tss}`);

      // Verify that daily_tss = running_tss + cycling_tss + swimming_tss
      const expectedTotal = Math.round((d.running_tss + d.cycling_tss + d.swimming_tss) * 10) / 10;
      assert.ok(
        Math.abs(d.daily_tss - expectedTotal) <= 0.2,
        `daily_tss ${d.daily_tss} must equal sum of discipline TSS ${expectedTotal}`
      );
    });

    it("STRESS 2.4: Days with 0 duration or empty TSS handled gracefully without NaN", () => {
      const zeroActs = [
        {
          activity_id: "z1",
          activity_type: "running",
          start_time: "2026-07-15T08:00:00Z",
          duration_seconds: 0,
          distance_meters: 0
        },
        {
          activity_id: "z2",
          activity_type: "road_biking",
          start_time: "2026-07-15T12:00:00Z",
          duration_seconds: null,
          normalised_power: null
        }
      ];

      const pmc = buildTruePmcSeries(zeroActs, [], null, "2026-07-16");
      const d = pmc.find((r) => r.date === "2026-07-15");
      assert.ok(d);
      assert.equal(d.daily_tss, 0);
      assert.equal(d.running_tss, 0);
      assert.equal(d.cycling_tss, 0);
      assert.ok(Number.isFinite(d.ctl));
      assert.ok(Number.isFinite(d.atl));
    });
  });

  // ==========================================================================
  // AREA 3: DECOUPLED PARALLEL EWMA TRACKING (60-DAY SIMULATION & REST GAPS)
  // ==========================================================================
  describe("3. Decoupled Parallel EWMA Tracking (60-Day Simulation & Rest Gaps)", () => {

    it("STRESS 3.1: 60-Day simulation strictly verifies linear decomposition (impact_ctl + non_impact_ctl ≈ CTL)", () => {
      // 60-day calendar:
      // Days 1-20: Running block (daily 50-70 rTSS)
      // Days 21-40: Cycling block (daily 70-100 cTSS)
      // Days 41-60: Tri-training block (Run 35 + Bike 45 + Swim 20 = 100 TSS)
      const acts = [];
      const baseDate = new Date("2026-05-01T00:00:00Z");

      for (let day = 0; day < 60; day++) {
        const d = new Date(baseDate.getTime() + day * 86400000);
        const dStr = d.toISOString().slice(0, 10);

        if (day < 20) {
          // Pure running
          const rTss = 50 + (day % 4) * 6; // 50, 56, 62, 68
          acts.push({
            activity_id: `run_${day}`,
            activity_type: "running",
            discipline: "running",
            start_time: `${dStr}T08:00:00Z`,
            duration_seconds: 3600,
            loads: { unified_tss: rTss, r_tss: rTss, discipline: "running" }
          });
        } else if (day < 40) {
          // Pure cycling
          const cTss = 70 + (day % 5) * 8; // 70, 78, 86, 94, 102
          acts.push({
            activity_id: `bike_${day}`,
            activity_type: "road_biking",
            discipline: "cycling",
            start_time: `${dStr}T09:00:00Z`,
            duration_seconds: 5400,
            loads: { unified_tss: cTss, c_tss: cTss, discipline: "cycling" }
          });
        } else {
          // Tri-training block (multi-session daily)
          acts.push({
            activity_id: `swim_${day}`,
            activity_type: "lap_swimming",
            discipline: "swimming",
            start_time: `${dStr}T06:30:00Z`,
            duration_seconds: 1800,
            loads: { unified_tss: 20, s_tss: 20, discipline: "swimming" }
          });
          acts.push({
            activity_id: `bike_${day}`,
            activity_type: "road_biking",
            discipline: "cycling",
            start_time: `${dStr}T12:00:00Z`,
            duration_seconds: 3600,
            loads: { unified_tss: 45, c_tss: 45, discipline: "cycling" }
          });
          acts.push({
            activity_id: `run_${day}`,
            activity_type: "running",
            discipline: "running",
            start_time: `${dStr}T18:00:00Z`,
            duration_seconds: 2400,
            loads: { unified_tss: 35, r_tss: 35, discipline: "running" }
          });
        }
      }

      const endDateStr = new Date(baseDate.getTime() + 59 * 86400000).toISOString().slice(0, 10);
      const pmc = buildTruePmcSeries(acts, [], null, endDateStr);

      assert.equal(pmc.length, 60, "Series must span exactly 60 days");

      // Verify linear decomposition on every single day
      for (let i = 0; i < pmc.length; i++) {
        const row = pmc[i];
        const sumCtl = Math.round((row.impact_ctl + row.non_impact_ctl) * 10) / 10;
        const diff = Math.abs(sumCtl - row.ctl);
        assert.ok(
          diff <= 0.2,
          `Day ${row.date} (${i}): impact_ctl (${row.impact_ctl}) + non_impact_ctl (${row.non_impact_ctl}) = ${sumCtl} vs ctl (${row.ctl}), diff ${diff} exceeds 0.2`
        );
      }
    });

    it("STRESS 3.2: Asymptotic decay during discipline blocks follows e^(-t/42)", () => {
      // 30 days of pure cycling after an established running CTL
      const acts = [];
      const baseDate = new Date("2026-06-01T00:00:00Z");

      // Establish initial running CTL with 10 days of running
      for (let day = 0; day < 10; day++) {
        const dStr = new Date(baseDate.getTime() + day * 86400000).toISOString().slice(0, 10);
        acts.push({
          activity_id: `init_run_${day}`,
          activity_type: "running",
          discipline: "running",
          start_time: `${dStr}T08:00:00Z`,
          loads: { unified_tss: 70, r_tss: 70, discipline: "running" }
        });
      }

      // Next 30 days: PURE CYCLING (zero running)
      for (let day = 10; day < 40; day++) {
        const dStr = new Date(baseDate.getTime() + day * 86400000).toISOString().slice(0, 10);
        acts.push({
          activity_id: `bike_block_${day}`,
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: `${dStr}T08:00:00Z`,
          loads: { unified_tss: 80, c_tss: 80, discipline: "cycling" }
        });
      }

      const endDateStr = new Date(baseDate.getTime() + 39 * 86400000).toISOString().slice(0, 10);
      const pmc = buildTruePmcSeries(acts, [], null, endDateStr);

      const day9 = pmc[9]; // Last day of running block
      const day39 = pmc[39]; // 30 days of cycling later

      // 1. impact_ctl must strictly decay during the cycling block
      let prevImpact = day9.impact_ctl;
      for (let i = 10; i < 40; i++) {
        const curImpact = pmc[i].impact_ctl;
        assert.ok(
          curImpact <= prevImpact,
          `Day ${pmc[i].date}: impact_ctl (${curImpact}) must be <= prev (${prevImpact}) during 0-running block`
        );
        prevImpact = curImpact;
      }

      // 2. non_impact_ctl must monotonically increase during cycling block
      let prevNonImpact = day9.non_impact_ctl;
      for (let i = 10; i < 40; i++) {
        const curNonImpact = pmc[i].non_impact_ctl;
        assert.ok(
          curNonImpact >= prevNonImpact,
          `Day ${pmc[i].date}: non_impact_ctl (${curNonImpact}) must be >= prev (${prevNonImpact}) during cycling block`
        );
        prevNonImpact = curNonImpact;
      }

      // 3. Quantitative theoretical decay: after 30 days of 0 TSS, decay factor is e^(-30/42) = 0.4895
      const theoreticalDecay = day9.impact_ctl * Math.exp(-30 / 42);
      assert.ok(
        Math.abs(day39.impact_ctl - theoreticalDecay) < 1.0,
        `Day 39 impact_ctl (${day39.impact_ctl}) should match theoretical decay (${theoreticalDecay.toFixed(1)})`
      );
    });

    it("STRESS 3.3: 30-Day complete rest period decays both CTLs while maintaining linear equality", () => {
      // 15 days of training, then 30 days of complete rest
      const acts = [];
      const baseDate = new Date("2026-03-01T00:00:00Z");

      for (let day = 0; day < 15; day++) {
        const dStr = new Date(baseDate.getTime() + day * 86400000).toISOString().slice(0, 10);
        acts.push({
          activity_id: `run_${day}`,
          activity_type: "running",
          discipline: "running",
          start_time: `${dStr}T08:00:00Z`,
          loads: { unified_tss: 60, r_tss: 60, discipline: "running" }
        });
        acts.push({
          activity_id: `bike_${day}`,
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: `${dStr}T17:00:00Z`,
          loads: { unified_tss: 40, c_tss: 40, discipline: "cycling" }
        });
      }

      // Days 15 to 44: NO activities (30 days rest)
      const endDateStr = new Date(baseDate.getTime() + 44 * 86400000).toISOString().slice(0, 10);
      const pmc = buildTruePmcSeries(acts, [], null, endDateStr);

      assert.equal(pmc.length, 45);

      for (let i = 15; i < 45; i++) {
        const row = pmc[i];
        assert.equal(row.daily_tss, 0, `Day ${row.date} must have 0 TSS`);
        const sumCtl = Math.round((row.impact_ctl + row.non_impact_ctl) * 10) / 10;
        assert.ok(
          Math.abs(sumCtl - row.ctl) <= 0.2,
          `Rest day ${row.date}: impact (${row.impact_ctl}) + non-impact (${row.non_impact_ctl}) = ${sumCtl} vs ctl (${row.ctl})`
        );
      }
    });

    it("STRESS 3.4: Extreme load spike (1000 TSS in a day) does not produce NaN or break invariants", () => {
      const acts = [
        {
          activity_id: "epic_ironman",
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-06-01T07:00:00Z",
          duration_seconds: 36000,
          loads: { unified_tss: 650, c_tss: 650, discipline: "cycling" }
        },
        {
          activity_id: "epic_marathon",
          activity_type: "running",
          discipline: "running",
          start_time: "2026-06-01T17:00:00Z",
          duration_seconds: 14400,
          loads: { unified_tss: 350, r_tss: 350, discipline: "running" }
        }
      ];

      const pmc = buildTruePmcSeries(acts, [], null, "2026-06-02");
      const d = pmc.find((r) => r.date === "2026-06-01");

      assert.equal(d.daily_tss, 1000);
      assert.ok(Number.isFinite(d.ctl) && d.ctl > 0);
      assert.ok(Number.isFinite(d.atl) && d.atl > 0);
      assert.ok(Number.isFinite(d.impact_ctl) && d.impact_ctl > 0);
      assert.ok(Number.isFinite(d.non_impact_ctl) && d.non_impact_ctl > 0);
      assert.ok(Math.abs((d.impact_ctl + d.non_impact_ctl) - d.ctl) <= 0.2);
    });
  });

  // ==========================================================================
  // AREA 4: DATA REPOSITORY VOLUME PAYLOAD CONSISTENCY
  // ==========================================================================
  describe("4. Data Repository Volume Payload Consistency", () => {

    it("STRESS 4.1: Root rolling_7d and iso_weeks contain ONLY running, segregated has all disciplines", () => {
      const refDate = "2026-10-15"; // Ref date

      // Activities within 7-day window (2026-10-09 to 2026-10-15):
      // Running: 12 km (Oct 10), 8 km (Oct 12) -> total 20 km running
      // Cycling: 40 km (Oct 11), 60 km (Oct 14) -> total 100 km cycling
      // Swimming: 2.5 km (Oct 13) -> total 2.5 km swimming
      // Strength: 0 km (Oct 14)
      const catalog = [
        {
          activity_type: "running",
          discipline: "running",
          start_time: "2026-10-10T08:00:00Z",
          date: "2026-10-10",
          distance_km: 12.0,
          duration_min: 60,
          elevation_gain_meters: 80,
          loads: { unified_tss: 65 }
        },
        {
          activity_type: "running",
          discipline: "running",
          start_time: "2026-10-12T08:00:00Z",
          date: "2026-10-12",
          distance_km: 8.0,
          duration_min: 40,
          elevation_gain_meters: 40,
          loads: { unified_tss: 45 }
        },
        {
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-10-11T09:00:00Z",
          date: "2026-10-11",
          distance_km: 40.0,
          duration_min: 90,
          elevation_gain_meters: 300,
          loads: { unified_tss: 80 }
        },
        {
          activity_type: "road_biking",
          discipline: "cycling",
          start_time: "2026-10-14T09:00:00Z",
          date: "2026-10-14",
          distance_km: 60.0,
          duration_min: 130,
          elevation_gain_meters: 500,
          loads: { unified_tss: 110 }
        },
        {
          activity_type: "lap_swimming",
          discipline: "swimming",
          start_time: "2026-10-13T07:00:00Z",
          date: "2026-10-13",
          distance_km: 2.5,
          duration_min: 50,
          elevation_gain_meters: 0,
          loads: { unified_tss: 35 }
        },
        {
          activity_type: "strength_training",
          discipline: "strength",
          start_time: "2026-10-14T17:00:00Z",
          date: "2026-10-14",
          distance_km: 0,
          duration_min: 45,
          elevation_gain_meters: 0,
          loads: { unified_tss: 25 }
        }
      ];

      const vol = computeVolumePayload(catalog, refDate);

      // 1. Root rolling_7d MUST strictly reflect RUNNING ONLY
      assert.equal(vol.rolling_7d.current_km, 20.0, "Root rolling_7d current_km must be 20.0 km (running only)");
      assert.equal(vol.rolling_7d.runs_count, 2, "Root rolling_7d runs_count must be 2");
      assert.equal(vol.rolling_7d.duration_min, 100, "Root rolling_7d duration_min must be 100 min (60 + 40)");
      assert.equal(vol.rolling_7d.elevation_m, 120, "Root rolling_7d elevation_m must be 120 m (80 + 40)");

      // 2. by_discipline running matches root rolling_7d
      assert.equal(vol.by_discipline.running.rolling_7d.current_km, 20.0);
      assert.equal(vol.by_discipline.running.rolling_7d.runs_count, 2);
      assert.equal(vol.by_discipline.running.rolling_7d.elevation_m, 120);

      // 3. by_discipline cycling
      assert.equal(vol.by_discipline.cycling.rolling_7d.current_km, 100.0);
      assert.equal(vol.by_discipline.cycling.rolling_7d.sessions_count, 2);
      assert.equal(vol.by_discipline.cycling.rolling_7d.duration_min, 220.0);
      assert.equal(vol.by_discipline.cycling.rolling_7d.elevation_m, 800);
      assert.equal(vol.by_discipline.cycling.rolling_7d.tss, 190.0);

      // 4. by_discipline swimming
      assert.equal(vol.by_discipline.swimming.rolling_7d.current_km, 2.5);
      assert.equal(vol.by_discipline.swimming.rolling_7d.sessions_count, 1);
      assert.equal(vol.by_discipline.swimming.rolling_7d.duration_min, 50.0);
      assert.equal(vol.by_discipline.swimming.rolling_7d.tss, 35.0);

      // 5. by_discipline triathlon_total sums run + bike + swim
      const expectedTotalKm = 20.0 + 100.0 + 2.5; // 122.5
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.current_km, expectedTotalKm);

      const expectedTotalDur = 100.0 + 220.0 + 50.0; // 370.0
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.duration_min, expectedTotalDur);

      const expectedTotalElev = 120 + 800 + 0; // 920
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.elevation_m, expectedTotalElev);

      const expectedTotalTss = (65 + 45) + 190.0 + 35.0; // 335.0
      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.tss, expectedTotalTss);

      assert.equal(vol.by_discipline.triathlon_total.rolling_7d.sessions_count, 5); // 2 run + 2 bike + 1 swim
    });

    it("STRESS 4.2: Boundary window handling (d7, d14, and beyond 14 days)", () => {
      const refDate = "2026-10-15";
      // refMs = 2026-10-15T23:59:59Z
      // d7Ms = refMs - 7 * 86400000 = 2026-10-08T23:59:59Z
      // d14Ms = refMs - 14 * 86400000 = 2026-10-01T23:59:59Z
      const catalog = [
        // Activity exactly within 7d: 2026-10-15T23:59:00Z -> current_km
        {
          activity_type: "running",
          start_time: "2026-10-15T23:59:00Z",
          distance_km: 10,
          loads: { unified_tss: 50 }
        },
        // Activity in previous 7d window: 2026-10-05T10:00:00Z -> prev_km
        {
          activity_type: "running",
          start_time: "2026-10-05T10:00:00Z",
          distance_km: 15,
          loads: { unified_tss: 70 }
        },
        // Activity older than 14d: 2026-09-25T10:00:00Z -> excluded from rolling_7d
        {
          activity_type: "running",
          start_time: "2026-09-25T10:00:00Z",
          distance_km: 25,
          loads: { unified_tss: 120 }
        }
      ];

      const vol = computeVolumePayload(catalog, refDate);

      assert.equal(vol.rolling_7d.current_km, 10);
      assert.equal(vol.rolling_7d.prev_km, 15);
      // delta_pct = ((10 - 15) / 15) * 100 = -33.3%
      assert.equal(vol.rolling_7d.delta_pct, -33.3);
    });

    it("STRESS 4.3: Empty catalog and null activities do not crash", () => {
      assert.doesNotThrow(() => {
        const vol = computeVolumePayload([], "2026-10-15");
        assert.equal(vol.rolling_7d.current_km, 0);
        assert.equal(vol.rolling_7d.prev_km, 0);
        assert.equal(vol.rolling_7d.delta_pct, null);
        assert.equal(vol.rolling_7d.runs_count, 0);
        assert.equal(vol.iso_weeks.length, 0);
        assert.equal(vol.by_discipline.running.rolling_7d.current_km, 0);
        assert.equal(vol.by_discipline.cycling.rolling_7d.current_km, 0);
        assert.equal(vol.by_discipline.swimming.rolling_7d.current_km, 0);
        assert.equal(vol.by_discipline.triathlon_total.rolling_7d.current_km, 0);
      });
    });
  });
});

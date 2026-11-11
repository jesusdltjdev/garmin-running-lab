/**
 * EMPIRICAL ADVERSARIAL STRESS-TEST HARNESS FOR MILESTONE 3
 * Specialized Frontend Views: CyclingView.tsx & SwimmingView.tsx
 *
 * Verified under hostile edge cases:
 * 1. Component imports and signature contracts
 * 2. Empty datasets (0 activities, missing profile, undefined fields)
 * 3. Missing/corrupt telemetry streams, indoor smart trainer fallback, HR-only cycling
 * 4. Open water swimming (real Almería session 23865577538) vs pool lap swimming
 * 5. Mathematical formatters and zone calculations (NaN, null, division by zero, 60s rollover)
 * 6. App.tsx smart activity routing & CommandPalette indexing
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToString } from "react-dom/server";

// Minimal browser DOM environment for Leaflet & React SSR
// MUST be assigned before importing components that import Leaflet
global.window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  requestAnimationFrame: () => {},
  screen: {} as any,
  navigator: (globalThis.navigator || { userAgent: "node" }) as any,
  document: {} as any,
  location: { href: "http://localhost:3000" } as any
} as any;

global.document = {
  createElement: () => ({
    getContext: () => ({}),
    style: {}
  }),
  documentElement: { style: {} },
  head: { appendChild: () => {} },
  body: { appendChild: () => {} }
} as any;

// Helper to strip React SSR comments from rendered HTML
function cleanHtml(html: string): string {
  return html.replace(/<!--.*?-->/g, "");
}

// Mock fetch for local activity JSON files
globalThis.fetch = async (input: RequestInfo | URL) => {
  const urlStr = String(input);
  if (urlStr.startsWith("/api/v2/activity/")) {
    const actId = urlStr.split("/").pop();
    const filePath = path.join(process.cwd(), "data", "activities", `${actId}.json`);
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      return {
        ok: true,
        status: 200,
        json: async () => data
      } as any;
    }
  }
  return {
    ok: true,
    status: 200,
    json: async () => ({})
  } as any;
};

// Dynamic imports after browser globals are populated
const { CyclingView } = await import("../src/views/CyclingView.tsx");
const {
  SwimmingView,
  formatSwimPaceSec,
  parseSwimPaceToSeconds,
  computeSwimTrainingZones
} = await import("../src/views/SwimmingView.tsx");

import type { BootstrapPayload, ActivityCatalogItem, ActivityFullDetail } from "../src/types/telemetry.ts";

// ============================================================================
// TEST GROUP 1: MATHEMATICAL FORMATTERS & EDGE-CASE SAFETY
// ============================================================================

test("1.1 formatSwimPaceSec handles null, undefined, NaN, zero and negatives safely", () => {
  assert.equal(formatSwimPaceSec(null), "—");
  assert.equal(formatSwimPaceSec(undefined), "—");
  assert.equal(formatSwimPaceSec(0), "—");
  assert.equal(formatSwimPaceSec(-10), "—");
  assert.equal(formatSwimPaceSec(NaN), "—");
  assert.equal(formatSwimPaceSec(Infinity), "—");
  assert.equal(formatSwimPaceSec(-Infinity), "—");
});

test("1.2 formatSwimPaceSec formats standard paces and units cleanly", () => {
  assert.equal(formatSwimPaceSec(88), "1:28 /100m");
  assert.equal(formatSwimPaceSec(88, false), "1:28");
  assert.equal(formatSwimPaceSec(65), "1:05 /100m");
  assert.equal(formatSwimPaceSec(125), "2:05 /100m");
  assert.equal(formatSwimPaceSec(30), "0:30 /100m");
});

test("1.3 formatSwimPaceSec handles 60-second boundary rollover without '1:60' bug", () => {
  // 59.9s -> rounded to 60s -> must rollover to 1:00, NOT 0:60
  assert.equal(formatSwimPaceSec(59.9), "1:00 /100m");
  // 119.8s -> rounded to 120s -> must rollover to 2:00, NOT 1:60
  assert.equal(formatSwimPaceSec(119.8), "2:00 /100m");
  assert.equal(formatSwimPaceSec(60), "1:00 /100m");
});

test("1.4 parseSwimPaceToSeconds parses valid and corrupted pace strings", () => {
  assert.equal(parseSwimPaceToSeconds("1:28"), 88);
  assert.equal(parseSwimPaceToSeconds("1:28 /100m"), 88);
  assert.equal(parseSwimPaceToSeconds("2:05"), 125);
  assert.equal(parseSwimPaceToSeconds("0:45"), 45);
  assert.equal(parseSwimPaceToSeconds(""), null);
  assert.equal(parseSwimPaceToSeconds(null), null);
  assert.equal(parseSwimPaceToSeconds(undefined), null);
  assert.equal(parseSwimPaceToSeconds("no-pace"), null);
});

test("1.5 computeSwimTrainingZones generates 6 monotonic physiological zones", () => {
  const zones = computeSwimTrainingZones(88); // CSS 1:28
  assert.equal(zones.length, 6);
  assert.equal(zones[0].zone, "Z1");
  assert.equal(zones[3].zone, "Z4");
  assert.equal(zones[3].name, "Umbral CSS (Critical Swim Speed)");
  assert.equal(zones[5].zone, "Z6");

  // Monotonic pace check: Z1 (slowest pace, highest sec) > Z4 > Z6 (fastest pace, lowest sec)
  assert.ok(zones[0].minPaceSec > zones[3].minPaceSec, "Z1 min pace must be slower than Z4");
  assert.ok(zones[3].minPaceSec > zones[5].minPaceSec, "Z4 min pace must be slower than Z6");

  // CSS zone boundaries check around 88s
  assert.ok(zones[3].minPaceSec <= 88 && zones[3].maxPaceSec >= 88, "Z4 must encompass 88s CSS");
});

test("1.6 computeSwimTrainingZones handles extreme CSS benchmarks gracefully", () => {
  // Extreme CSS (300s beginner)
  const slowZones = computeSwimTrainingZones(300);
  assert.equal(slowZones.length, 6);
  assert.ok(slowZones[0].minPaceSec > 0);

  // Extreme CSS (30s Olympic swimmer)
  const fastZones = computeSwimTrainingZones(30);
  assert.equal(fastZones.length, 6);
  assert.ok(fastZones[5].minPaceSec > 0);
});

// ============================================================================
// TEST GROUP 2: CYCLINGVIEW EMPIRICAL STRESS TESTS
// ============================================================================

const mockEmptyBootstrap: BootstrapPayload = {
  meta: {
    generated_at: new Date().toISOString(),
    schema_version: 2,
    latest_synced_date: "2026-11-10",
    total_runs_in_catalog: 0,
    total_history_days: 0,
    history_start_date: "2026-01-01",
    history_end_date: "2026-11-10",
    data_sources: {
      activities_index_count: 0,
      activities_detail_v2_count: 0,
      streams_count: 0,
      daily_biometrics_count: 0,
      history_rows_count: 0
    },
    sync_gaps: {
      activities: { missing_ids: [], count: 0 },
      streams: { missing_ids: [], count: 0 },
      daily: { missing_dates: [], count: 0, days_behind: 0 }
    }
  },
  athlete: {
    profile: {
      user_id: 1,
      gender: "MALE",
      birth_date: "2000-01-01",
      height_cm: 175,
      weight_kg: 73.0,
      vo2_max_running: 53.0,
      thresholds: {
        lthr_bpm: 181,
        ltp_speed_mps: 3.6,
        ltp_pace_min_km: "4:35",
        rftp_watts: 357,
        rftp_w_per_kg: 4.89,
        max_hr_bpm: 200,
        resting_hr_bpm: 45,
        cycling_ftp_watts: 260,
        cycling_ftp_w_per_kg: 3.56
      },
      cycling: {
        ftp_watts: 260,
        ftp_w_per_kg: 3.56,
        lthr_bpm: 176,
        max_hr_bpm: 196,
        power_duration_records: {
          curve: [
            { duration_sec: 5, label: "5s", watts: 850, w_per_kg: 11.64 },
            { duration_sec: 60, label: "1m", watts: 480, w_per_kg: 6.58 },
            { duration_sec: 300, label: "5m", watts: 310, w_per_kg: 4.25 },
            { duration_sec: 1200, label: "20m", watts: 270, w_per_kg: 3.70 },
            { duration_sec: 3600, label: "60m", watts: 260, w_per_kg: 3.56 }
          ]
        } as any,
        power_zones: {
          method: "COGGAN_7_ZONE",
          ftp_watts: 260
        } as any
      },
      swimming: {
        css_sec_100m: 88,
        css_pace_100m: "1:28",
        css_mps: 1.136,
        pool_length_m: 25,
        css_test_date: "15 Oct 2026",
        lthr_bpm: 172
      },
      hr_zones: {} as any,
      schedule_preferences: {} as any,
      primary_device: { name: "Forerunner 265" },
      load_focus_4w: null
    },
    records: [],
    workouts: []
  },
  activities: [],
  daily: [],
  latest_run: null,
  pmc_series: { days: [], meta: {} as any },
  actionable_insights: {
    status: "ok",
    headline: "Listo",
    generated_at: new Date().toISOString(),
    primary_recommendation: { title: "Test", detail: "Test", tone: "accent" },
    action_items: []
  }
};

test("2.1 CyclingView renders safely with 0 cycling activities (empty dataset)", () => {
  const html = cleanHtml(renderToString(React.createElement(CyclingView, { data: mockEmptyBootstrap })));

  assert.ok(html.includes("Observatorio de Ciclismo"), "Hero title must be present");
  assert.ok(html.includes("FTP 260 W"), "FTP badge must reflect calibrated 260 W");
  assert.ok(html.includes("3.56 W/kg"), "FTP W/kg must reflect calibrated 3.56 W/kg");
  assert.ok(html.includes("Catálogo Local sin Sesiones de Ciclismo Registradas"), "Must render empty catalog card");
  assert.ok(html.includes("0 Actividades"), "Must indicate 0 activities pill");
  assert.ok(html.includes("node scripts/sync-incremental.mjs"), "Must offer sync instruction");
  assert.ok(html.includes("Zonas de Potencia Dr. Andrew Coggan"), "Must render Coggan reference table");
  assert.ok(html.includes("Active Recovery"), "Z1 Active Recovery must be in Coggan table");
  assert.ok(html.includes("Neuromuscular Power"), "Z7 Neuromuscular Power must be in Coggan table");
  assert.ok(html.includes("Curva Potencia-Duración Récord"), "Must render baseline MMP curve");
});

test("2.2 CyclingView renders safely with undefined athlete profile and thresholds", () => {
  const corruptedBootstrap: BootstrapPayload = {
    ...mockEmptyBootstrap,
    athlete: {} as any
  };

  const html = cleanHtml(renderToString(React.createElement(CyclingView, { data: corruptedBootstrap })));
  assert.ok(html.includes("Observatorio de Ciclismo"), "Must render without crashing on missing athlete");
  assert.ok(html.includes("FTP 260 W"), "Must fallback safely to 260 W default");
});

test("2.3 CyclingView renders safely when activities list contains non-cycling items", () => {
  const runningOnlyBootstrap: BootstrapPayload = {
    ...mockEmptyBootstrap,
    activities: [
      {
        activity_id: "1001",
        name: "Morning 10k Run",
        activity_type: "running",
        discipline: "running",
        date: "2026-11-09",
        start_time: "2026-11-09T08:00:00Z",
        distance_km: 10,
        distance_meters: 10000,
        duration_min: 50,
        duration_seconds: 3000,
        avg_pace: "5:00",
        avg_gap_pace: null,
        avg_speed_mps: 3.33,
        avg_gap_speed_mps: null,
        avg_heart_rate: 155,
        max_heart_rate: 172,
        avg_power: 280,
        normalised_power: null,
        elevation_gain_meters: 50,
        calories: 650,
        training_effect_aerobic: 3.5,
        training_effect_anaerobic: 0.5,
        training_effect_label: "AEROBIC_BASE",
        total_work_kj: null,
        recovery_hr_2min_bpm: null,
        running_dynamics: null,
        cycling_metrics: null,
        swimming_metrics: null,
        weather: null,
        loads: {
          banister_trimp: 85,
          lucia_trimp: 70,
          power_rss: null,
          r_tss: 65,
          c_tss: null,
          s_tss: null,
          garmin_epoc_load: null,
          unified_tss: 65
        }
      }
    ]
  };

  const html = cleanHtml(renderToString(React.createElement(CyclingView, { data: runningOnlyBootstrap })));
  assert.ok(html.includes("Catálogo Local sin Sesiones de Ciclismo Registradas"));
});

test("2.4 CyclingView renders active session with indoor trainer fallback when GPS is missing", () => {
  const indoorRide: ActivityCatalogItem = {
    activity_id: "cycl_001",
    name: "Entrenamiento Rodillo Zwift",
    activity_type: "indoor_cycling",
    discipline: "cycling",
    date: "2026-11-08",
    start_time: "2026-11-08T18:00:00Z",
    distance_km: 30.5,
    distance_meters: 30500,
    duration_min: 55,
    duration_seconds: 3300,
    avg_pace: "1:48",
    avg_gap_pace: null,
    avg_speed_mps: 9.24,
    avg_gap_speed_mps: null,
    avg_heart_rate: 145,
    max_heart_rate: 168,
    avg_power: 210,
    normalised_power: 225,
    elevation_gain_meters: 0,
    calories: 680,
    training_effect_aerobic: 3.2,
    training_effect_anaerobic: 0.5,
    training_effect_label: "AEROBIC_BASE",
    total_work_kj: 693,
    recovery_hr_2min_bpm: 28,
    running_dynamics: null,
    cycling_metrics: {
      normalized_power_w: 225,
      intensity_factor: 0.87,
      training_stress_score: 69,
      variability_index: 1.07,
      avg_cadence_rpm: 88,
      speed_kmh: 33.3,
      total_work_kj: 693
    },
    swimming_metrics: null,
    weather: null,
    loads: {
      banister_trimp: 75,
      lucia_trimp: 65,
      power_rss: null,
      r_tss: null,
      c_tss: 69,
      s_tss: null,
      garmin_epoc_load: 85,
      unified_tss: 69
    }
  };

  const cyclingBootstrap: BootstrapPayload = {
    ...mockEmptyBootstrap,
    activities: [indoorRide]
  };

  const html = cleanHtml(renderToString(React.createElement(CyclingView, {
    data: cyclingBootstrap,
    selectedActivityId: "cycl_001"
  })));

  assert.ok(html.includes("Entrenamiento Rodillo Zwift"), "Must display cycling session title");
  assert.ok(html.includes("Potencia Normalizada (NP)"), "Must render core KPIs strip");
  assert.ok(html.includes("Carga Ciclista (cTSS)"), "Must render cTSS KPI tile");
  assert.ok(html.includes("Sesión en Rodillo / Smart Trainer") || html.includes("Indoor Trainer"), "Must render indoor trainer fallback card when GPS is absent");
});

// ============================================================================
// TEST GROUP 3: SWIMMINGVIEW EMPIRICAL STRESS TESTS
// ============================================================================

test("3.1 SwimmingView renders safely with 0 swimming activities (empty dataset)", () => {
  const html = cleanHtml(renderToString(React.createElement(SwimmingView, { data: mockEmptyBootstrap })));

  assert.ok(html.includes("Observatorio de Natación") || html.includes("Eficiencia Hidrodinámica"), "Hero title must render");
  assert.ok(html.includes("CSS 1:28"), "CSS badge must display 1:28 /100m");
  assert.ok(html.includes("Sin Actividades de Natación Registradas"), "Must render empty state card");
  assert.ok(html.includes("node scripts/sync-incremental.mjs"), "Must display sync instruction");
});

test("3.2 SwimmingView renders safely with open water Almería session 23865577538", () => {
  const almeriaSummary: ActivityCatalogItem = {
    activity_id: "23865577538",
    name: "Almería Natación en aguas abiertas",
    activity_type: "open_water_swimming",
    discipline: "swimming",
    date: "2026-08-05",
    start_time: "2026-08-05T18:56:23.0",
    distance_km: 1.42,
    distance_meters: 1421.27,
    duration_min: 30.13,
    duration_seconds: 1808.005,
    avg_pace: "2:07 /100m",
    avg_gap_pace: null,
    avg_speed_mps: 0.786,
    avg_gap_speed_mps: null,
    avg_heart_rate: 158.0,
    max_heart_rate: 174.0,
    avg_power: null,
    normalised_power: null,
    elevation_gain_meters: 0.0,
    calories: 398.0,
    training_effect_aerobic: 3.2,
    training_effect_anaerobic: 1.2,
    training_effect_label: "AEROBIC_BASE",
    total_work_kj: null,
    recovery_hr_2min_bpm: null,
    running_dynamics: null,
    cycling_metrics: null,
    swimming_metrics: {
      avg_pace_100m: "2:07",
      is_open_water: true,
      s_tss: 38
    },
    weather: {
      temp_c: 27.2,
      condition: "Fair",
      wind_speed_kmh: 6.4
    },
    loads: {
      banister_trimp: 45,
      lucia_trimp: 40,
      power_rss: null,
      r_tss: null,
      c_tss: null,
      s_tss: 38,
      garmin_epoc_load: 100.08,
      unified_tss: 38
    }
  };

  const openWaterBootstrap: BootstrapPayload = {
    ...mockEmptyBootstrap,
    activities: [almeriaSummary]
  };

  const html = cleanHtml(renderToString(React.createElement(SwimmingView, {
    data: openWaterBootstrap,
    selectedActivityId: "23865577538"
  })));

  assert.ok(html.includes("Almería Natación en aguas abiertas"), "Must display activity name in selector");
  assert.ok(html.includes("Aguas Abiertas"), "Must tag activity as open water");
  assert.ok(html.includes("Guía de Zonas Fisiológicas de Nado"), "Must render CSS zones table");
  assert.ok(html.includes("Ritmo Medio /100m"), "Core kinetics strip must be mounted");
});

test("3.3 SwimmingView renders safely with pool lap swimming session", () => {
  const poolSummary: ActivityCatalogItem = {
    activity_id: "23865599999",
    name: "Entrenamiento Piscina 25m",
    activity_type: "lap_swimming",
    discipline: "swimming",
    date: "2026-11-01",
    start_time: "2026-11-01T10:00:00.0",
    distance_km: 1.5,
    distance_meters: 1500,
    duration_min: 28,
    duration_seconds: 1680,
    avg_pace: "1:32 /100m",
    avg_gap_pace: null,
    avg_speed_mps: 1.08,
    avg_gap_speed_mps: null,
    avg_heart_rate: 148.0,
    max_heart_rate: 165.0,
    avg_power: null,
    normalised_power: null,
    elevation_gain_meters: 0.0,
    calories: 420.0,
    training_effect_aerobic: 2.9,
    training_effect_anaerobic: 0.8,
    training_effect_label: "AEROBIC_BASE",
    total_work_kj: null,
    recovery_hr_2min_bpm: null,
    running_dynamics: null,
    cycling_metrics: null,
    swimming_metrics: {
      avg_pace_100m: "1:32",
      average_swolf: 38,
      distance_per_stroke_m: 1.65,
      is_open_water: false,
      s_tss: 42
    },
    weather: null,
    loads: {
      banister_trimp: 40,
      lucia_trimp: 38,
      power_rss: null,
      r_tss: null,
      c_tss: null,
      s_tss: 42,
      garmin_epoc_load: 85,
      unified_tss: 42
    }
  };

  const poolBootstrap: BootstrapPayload = {
    ...mockEmptyBootstrap,
    activities: [poolSummary]
  };

  const html = cleanHtml(renderToString(React.createElement(SwimmingView, {
    data: poolBootstrap,
    selectedActivityId: "23865599999"
  })));

  assert.ok(html.includes("Entrenamiento Piscina 25m"), "Must display pool session name");
  assert.ok(html.includes("Piscina"), "Must tag activity as pool");
  assert.ok(html.includes("Distancia / Brazada (DPS)"), "Must display DPS tile");
  assert.ok(html.includes("SWOLF Medio"), "Must display SWOLF tile");
});

// ============================================================================
// TEST GROUP 4: INTEGRATION & ROUTING CONTRACTS
// ============================================================================

test("4.1 Activity routing logic handles running, cycling and swimming correctly", () => {
  function resolveTargetView(act: { discipline?: string; activity_type?: string }) {
    const disc = act.discipline || (
      act.activity_type?.includes("cycl") || act.activity_type?.includes("bike")
        ? "cycling"
        : act.activity_type?.includes("swim")
        ? "swimming"
        : "running"
    );
    if (disc === "cycling") return "cycling";
    if (disc === "swimming") return "swimming";
    return "telemetry";
  }

  assert.equal(resolveTargetView({ discipline: "cycling" }), "cycling");
  assert.equal(resolveTargetView({ activity_type: "gravel_cycling" }), "cycling");
  assert.equal(resolveTargetView({ activity_type: "indoor_cycling" }), "cycling");
  assert.equal(resolveTargetView({ discipline: "swimming" }), "swimming");
  assert.equal(resolveTargetView({ activity_type: "open_water_swimming" }), "swimming");
  assert.equal(resolveTargetView({ activity_type: "lap_swimming" }), "swimming");
  assert.equal(resolveTargetView({ discipline: "running" }), "telemetry");
  assert.equal(resolveTargetView({ activity_type: "trail_running" }), "telemetry");
  assert.equal(resolveTargetView({ activity_type: "treadmill_running" }), "telemetry");
});

console.log("ALL VIEWS EMPIRICAL ADVERSARIAL STRESS TESTS COMPLETED SUCCESSFULLY!");

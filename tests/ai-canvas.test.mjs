import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildThresholdProgressionCanvas,
  buildSleepHrvCorrelationCanvas,
  buildBiomechanicsCanvas,
  buildIsoHrProgressionCanvas,
  buildPmcLoadCanvas,
  getOrCreateAiCanvasPayload
} from "../server/analytics/ai-canvas-engine.mjs";
import { getBootstrapV2 } from "../server/data-repository.mjs";

test("AI Canvas Engine: buildThresholdProgressionCanvas returns complete structured payload", () => {
  const boot = getBootstrapV2();
  const canvas = buildThresholdProgressionCanvas(boot.activities, boot.athlete.profile, boot.performance);

  assert.ok(canvas, "Canvas payload must exist");
  assert.equal(canvas.version, "2.5.0-beta");
  assert.ok(canvas.query.includes("ritmos de umbral"), "Query matches threshold question");
  assert.ok(canvas.kpis.length >= 4, "Must have at least 4 KPI cards");
  assert.ok(canvas.charts.length >= 1, "Must contain at least 1 interactive EChart");
  assert.ok(canvas.sections.length >= 3, "Must contain at least 3 deep scientific narrative sections");
  assert.ok(canvas.suggested_questions.length >= 2, "Must contain suggested follow-up questions");

  // Verify chart options
  const chart = canvas.charts[0];
  assert.equal(chart.id, "threshold_pace_hr_evolution");
  assert.ok(chart.option.series.length >= 2, "Must have pace and HR series");
  assert.ok(chart.option.yAxis[0].inverse, "Pace Y-axis must be inverted (faster is higher)");
});

test("AI Canvas Engine: buildSleepHrvCorrelationCanvas returns valid sleep debt correlation", () => {
  const boot = getBootstrapV2();
  const canvas = buildSleepHrvCorrelationCanvas(boot.autonomic_series, boot.correlations_dataset);

  assert.ok(canvas);
  assert.ok(canvas.query.includes("deuda de sueño"));
  assert.ok(canvas.charts.length >= 1);
  assert.ok(canvas.kpis.length >= 3);
});

test("AI Canvas Engine: buildBiomechanicsCanvas returns spring-mass k_leg & GCT options", () => {
  const boot = getBootstrapV2();
  const canvas = buildBiomechanicsCanvas(boot.biomechanics_lab);
  assert.ok(canvas);
  assert.ok(canvas.query.includes("k_leg"));
  assert.ok(canvas.charts.length >= 1);
  assert.ok(canvas.kpis.length >= 4);
});

test("AI Canvas Engine: buildIsoHrProgressionCanvas returns Iso-HR progression", () => {
  const boot = getBootstrapV2();
  const canvas = buildIsoHrProgressionCanvas(boot.actionable_insights);
  assert.ok(canvas);
  assert.ok(canvas.query.includes("Iso-FC"));
  assert.ok(canvas.charts.length >= 1);
});

test("Data Repository Integration: Bootstrap v2 includes populated ai_canvas", () => {
  const boot = getBootstrapV2();
  assert.ok(boot.ai_canvas, "Bootstrap must contain ai_canvas");
  assert.equal(typeof boot.ai_canvas.query, "string");
  assert.ok(Array.isArray(boot.ai_canvas.kpis));
  assert.ok(Array.isArray(boot.ai_canvas.charts));
});

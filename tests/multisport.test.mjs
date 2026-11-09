import { describe, it } from "node:test";
import assert from "node:assert/strict";

describe("Multi-Sport Engine: Cycling and Swimming Metrics", () => {
  it("computes cycling Intensity Factor (IF) and Training Stress Score (TSS) correctly", () => {
    const ftp = 250; // Watts
    const np = 225;  // Normalized Power
    const durationSeconds = 3600; // 1 hour

    const ifFactor = np / ftp;
    assert.equal(ifFactor, 0.9);

    // TSS = (t * NP * IF) / (FTP * 3600) * 100 = (3600 * 225 * 0.9) / (250 * 3600) * 100
    const tss = ((durationSeconds * np * ifFactor) / (ftp * 3600)) * 100;
    assert.equal(Math.round(tss * 10) / 10, 81.0);

    // Variability Index = NP / AvgPower
    const avgPower = 200;
    const vi = np / avgPower;
    assert.equal(Math.round(vi * 100) / 100, 1.13);
  });

  it("calculates swimming pace per 100m and SWOLF score accurately", () => {
    const distanceMeters = 1500;
    const durationSeconds = 1800; // 30 minutes = 1:12/100m
    const poolLength = 25; // meters
    const timePerLength = 25.5; // seconds
    const strokesPerLength = 17; // strokes

    // Pace mm:ss /100m
    const sec100m = durationSeconds / (distanceMeters / 100.0);
    const mins = Math.floor(sec100m / 60);
    const secs = Math.round(sec100m % 60);
    const formattedPace = `${mins}:${secs.toString().padStart(2, "0")} /100m`;
    assert.equal(formattedPace, "2:00 /100m");

    // SWOLF = seconds + strokes per length
    const swolf = Math.round(timePerLength + strokesPerLength);
    assert.equal(swolf, 43);

    // Distance per stroke = poolLength / strokes
    const distancePerStroke = Math.round((poolLength / strokesPerLength) * 100) / 100;
    assert.equal(distancePerStroke, 1.47);
  });

  it("correctly classifies sports activities by activity_type string", () => {
    const classify = (type) => {
      const s = String(type || "").toLowerCase();
      if (s.includes("run")) return "running";
      if (s.includes("cycl") || s.includes("bik")) return "cycling";
      if (s.includes("swim")) return "swimming";
      if (s.includes("strength")) return "strength";
      return "other";
    };

    assert.equal(classify("trail_running"), "running");
    assert.equal(classify("treadmill_running"), "running");
    assert.equal(classify("road_biking"), "cycling");
    assert.equal(classify("gravel_cycling"), "cycling");
    assert.equal(classify("indoor_cycling"), "cycling");
    assert.equal(classify("lap_swimming"), "swimming");
    assert.equal(classify("open_water_swimming"), "swimming");
    assert.equal(classify("strength_training"), "strength");
  });
});

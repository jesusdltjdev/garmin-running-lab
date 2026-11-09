import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildAiExportBundle, estimateAiExportBundle, getMasterSportsPrompt } from "../server/ai-export.mjs";
import { MCP_TOOLS, handleMcpToolCall } from "../server/mcp-server-handler.mjs";

describe("AI Bridge Engine: Multi-Sport Export & MCP Server", () => {
  it("buildAiExportBundle generates clean payload excluding GPS by default", () => {
    const bundle = buildAiExportBundle({ sport: "running", include_gps: false });
    assert.ok(bundle);
    assert.equal(bundle.cortex_version, "2.5.0");
    assert.ok(Array.isArray(bundle.activities));
    assert.ok(bundle.athlete_profile);

    if (bundle.activities.length > 0) {
      const first = bundle.activities[0];
      assert.equal(first.gps_polyline, undefined, "GPS polyline must be excluded by default");
      assert.ok(first.distance_km >= 0);
      assert.ok(first.activity_type);
    }
  });

  it("estimateAiExportBundle computes realistic tokens and reports LLM compatibility", () => {
    const estimate = estimateAiExportBundle({ sport: "running", date_range: "30d" });
    assert.ok(estimate.size_kb > 0);
    assert.ok(estimate.estimated_tokens > 0);
    assert.ok(estimate.activities_count >= 0);
    assert.equal(estimate.llm_compatibility.gemini_free, "optimal");
    assert.ok(["optimal", "warning"].includes(estimate.llm_compatibility.chatgpt_free));
  });

  it("getMasterSportsPrompt generates discipline-tailored instructions", () => {
    const runPrompt = getMasterSportsPrompt("running");
    assert.ok(runPrompt.includes("Carrera a pie"));
    assert.ok(runPrompt.includes("LTHR"));

    const bikePrompt = getMasterSportsPrompt("cycling");
    assert.ok(bikePrompt.includes("Ciclismo"));
    assert.ok(bikePrompt.includes("FTP"));

    const swimPrompt = getMasterSportsPrompt("swimming");
    assert.ok(swimPrompt.includes("Natación"));
    assert.ok(swimPrompt.includes("SWOLF"));
  });

  it("handleMcpToolCall processes get_athlete_overview and get_activities correctly", async () => {
    const overview = await handleMcpToolCall("get_athlete_overview");
    assert.ok(overview.content);
    assert.equal(overview.content[0].type, "text");
    const parsedOverview = JSON.parse(overview.content[0].text);
    assert.ok(parsedOverview.profile);

    const activities = await handleMcpToolCall("get_activities", { limit: 5, sport: "all" });
    assert.ok(activities.content);
    const parsedActs = JSON.parse(activities.content[0].text);
    assert.ok(Array.isArray(parsedActs.activities));

    const unknown = await handleMcpToolCall("non_existent_tool");
    assert.equal(unknown.isError, true);
  });
});

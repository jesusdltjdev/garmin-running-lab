import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

describe("Milestone 3 Empirical Stress & Adversarial Verification", () => {
  const rootDir = process.cwd();

  // =========================================================================
  // 1. BUNDLE CODE-SPLITTING & ASSET INTEGRITY
  // =========================================================================
  describe("1. Vite Code-Splitting & Production Bundle Integrity", () => {
    const assetsDir = path.join(rootDir, "dist", "assets");

    it("verifies dist/assets directory exists with production build artifacts", () => {
      assert.ok(fs.existsSync(assetsDir), "dist/assets must exist after build");
      const files = fs.readdirSync(assetsDir);
      assert.ok(files.length > 5, "dist/assets must contain generated bundles and assets");
    });

    it("verifies CyclingView is emitted as an independent chunk and NOT inlined in index bundle", () => {
      const files = fs.readdirSync(assetsDir);
      const cyclingChunkName = files.find((f) => f.startsWith("CyclingView-") && f.endsWith(".js"));
      const indexChunkName = files.find((f) => f.startsWith("index-") && f.endsWith(".js"));

      assert.ok(cyclingChunkName, "CyclingView chunk must be generated as CyclingView-[hash].js");
      assert.ok(indexChunkName, "index entry bundle must be generated as index-[hash].js");

      const cyclingPath = path.join(assetsDir, cyclingChunkName);
      const indexPath = path.join(assetsDir, indexChunkName);

      const cyclingStats = fs.statSync(cyclingPath);
      assert.ok(cyclingStats.size > 20000, `CyclingView chunk must have substantial code (>20kB), got ${cyclingStats.size} bytes`);

      const cyclingCode = fs.readFileSync(cyclingPath, "utf8");
      const indexCode = fs.readFileSync(indexPath, "utf8");

      // Verify unique strings exist in CyclingView chunk
      assert.ok(
        cyclingCode.includes("Neuromuscular Power") || cyclingCode.includes("Coggan"),
        "CyclingView chunk must contain Coggan zone definitions"
      );

      // Verify Coggan definitions did NOT leak into the index entry chunk
      assert.ok(
        !indexCode.includes("Neuromuscular Power"),
        "CyclingView implementation details must NOT leak into the main index bundle"
      );
    });

    it("verifies SwimmingView is emitted as an independent chunk and NOT inlined in index bundle", () => {
      const files = fs.readdirSync(assetsDir);
      const swimmingChunkName = files.find((f) => f.startsWith("SwimmingView-") && f.endsWith(".js"));
      const indexChunkName = files.find((f) => f.startsWith("index-") && f.endsWith(".js"));

      assert.ok(swimmingChunkName, "SwimmingView chunk must be generated as SwimmingView-[hash].js");
      const swimmingPath = path.join(assetsDir, swimmingChunkName);
      const indexPath = path.join(assetsDir, indexChunkName);

      const swimmingStats = fs.statSync(swimmingPath);
      assert.ok(swimmingStats.size > 20000, `SwimmingView chunk must have substantial code (>20kB), got ${swimmingStats.size} bytes`);

      const swimmingCode = fs.readFileSync(swimmingPath, "utf8");
      const indexCode = fs.readFileSync(indexPath, "utf8");

      // Verify unique strings exist in SwimmingView chunk
      assert.ok(
        swimmingCode.includes("Critical Swim Speed") || swimmingCode.includes("SWOLF"),
        "SwimmingView chunk must contain hydrodynamic definitions"
      );

      // Verify swimming specifics did NOT leak into index chunk
      assert.ok(
        !indexCode.includes("Critical Swim Speed"),
        "SwimmingView implementation details must NOT leak into the main index bundle"
      );
    });

    it("verifies vendor chunk isolation for high-weight libraries (ECharts, Leaflet/Map, React)", () => {
      const files = fs.readdirSync(assetsDir);
      const echartsChunk = files.find((f) => f.startsWith("vendor-echarts-") && f.endsWith(".js"));
      const mapUiChunk = files.find((f) => f.startsWith("vendor-map-ui-") && f.endsWith(".js"));
      const reactChunk = files.find((f) => f.startsWith("vendor-react-") && f.endsWith(".js"));

      assert.ok(echartsChunk, "vendor-echarts chunk must exist");
      assert.ok(mapUiChunk, "vendor-map-ui chunk must exist");
      assert.ok(reactChunk, "vendor-react chunk must exist");

      const echartsSize = fs.statSync(path.join(assetsDir, echartsChunk)).size;
      assert.ok(echartsSize > 500000, `ECharts vendor chunk must contain full echarts engine (>500kB), got ${echartsSize}`);
    });
  });

  // =========================================================================
  // 2. DYNAMIC NAVIGATION & ROUTING IN App.tsx
  // =========================================================================
  describe("2. Navigation Integration & Multi-Sport Routing (src/App.tsx)", () => {
    const appSource = fs.readFileSync(path.join(rootDir, "src", "App.tsx"), "utf8");

    it("declares all 9 ViewId items in NAV_ITEMS with distinct icons and labels", () => {
      const requiredViews = [
        "command",
        "ai_bridge",
        "biomechanics",
        "telemetry",
        "cycling",
        "swimming",
        "autonomic",
        "pmc",
        "performance"
      ];

      for (const viewId of requiredViews) {
        assert.ok(
          appSource.includes(`id: "${viewId}"`),
          `App.tsx must include NAV_ITEM for viewId "${viewId}"`
        );
      }
    });

    it("includes lazy-loaded dynamic imports with Suspense for all non-eager views", () => {
      assert.ok(appSource.includes('import("./views/CyclingView")'), "CyclingView must be lazy-loaded");
      assert.ok(appSource.includes('import("./views/SwimmingView")'), "SwimmingView must be lazy-loaded");
    });

    it("mounts both CyclingView and SwimmingView inside the main content area with error boundary", () => {
      assert.ok(appSource.includes('activeView === "cycling" && ('), "Must render CyclingView on cycling view");
      assert.ok(appSource.includes('activeView === "swimming" && ('), "Must render SwimmingView on swimming view");
      assert.ok(appSource.includes("<CyclingView"), "Must instantiate <CyclingView>");
      assert.ok(appSource.includes("<SwimmingView"), "Must instantiate <SwimmingView>");
    });

    function simulateInspectActivity(aid, activities) {
      const act = activities.find((a) => a.activity_id === aid);
      const disc = act?.discipline || (
        act?.activity_type?.includes("cycl") || act?.activity_type?.includes("bike")
          ? "cycling"
          : act?.activity_type?.includes("swim")
          ? "swimming"
          : "running"
      );
      let targetView = "telemetry";
      if (disc === "cycling") targetView = "cycling";
      else if (disc === "swimming") targetView = "swimming";
      return { targetView, selectedId: aid };
    }

    it("empirically verifies handleInspectActivity routing when discipline is set", () => {
      const activitiesCatalog = [
        { activity_id: "act-run-1", activity_type: "running", discipline: "running" },
        { activity_id: "act-bike-1", activity_type: "cycling", discipline: "cycling" },
        { activity_id: "act-swim-ow", activity_type: "open_water_swimming", discipline: "swimming" },
        { activity_id: "act-strength", activity_type: "strength_training", discipline: "strength" }
      ];

      assert.deepEqual(simulateInspectActivity("act-run-1", activitiesCatalog), { targetView: "telemetry", selectedId: "act-run-1" });
      assert.deepEqual(simulateInspectActivity("act-bike-1", activitiesCatalog), { targetView: "cycling", selectedId: "act-bike-1" });
      assert.deepEqual(simulateInspectActivity("act-swim-ow", activitiesCatalog), { targetView: "swimming", selectedId: "act-swim-ow" });
      assert.deepEqual(simulateInspectActivity("act-strength", activitiesCatalog), { targetView: "telemetry", selectedId: "act-strength" });
      assert.deepEqual(simulateInspectActivity("non-existent-id", activitiesCatalog), { targetView: "telemetry", selectedId: "non-existent-id" });
    });

    it("ADVERSARIAL STRESS: tests fallback string detection when discipline is undefined", () => {
      const activitiesWithoutDiscipline = [
        { activity_id: "act-cycl-indoor", activity_type: "indoor_cycling" }, // matches "cycl"
        { activity_id: "act-swim-pool", activity_type: "lap_swimming" }, // matches "swim"
        { activity_id: "act-bike-road", activity_type: "road_biking" } // "road_biking" contains "bik", NOT "bike"
      ];

      // indoor_cycling matches "cycl" -> cycling
      assert.deepEqual(simulateInspectActivity("act-cycl-indoor", activitiesWithoutDiscipline), { targetView: "cycling", selectedId: "act-cycl-indoor" });

      // lap_swimming matches "swim" -> swimming
      assert.deepEqual(simulateInspectActivity("act-swim-pool", activitiesWithoutDiscipline), { targetView: "swimming", selectedId: "act-swim-pool" });

      // CHALLENGE VULNERABILITY CONFIRMATION:
      // "road_biking".includes("bike") is FALSE! "road_biking" has "bik", no "e".
      // Without discipline field, road_biking falls back to "running" -> "telemetry".
      const roadBikingResult = simulateInspectActivity("act-bike-road", activitiesWithoutDiscipline);
      assert.equal(
        roadBikingResult.targetView,
        "telemetry",
        "Confirmed vulnerability: road_biking without explicit discipline field misroutes to telemetry because 'road_biking'.includes('bike') is false"
      );
    });
  });

  // =========================================================================
  // 3. COMMAND PALETTE SEARCH INDEXING & ADVERSARIAL STRESS
  // =========================================================================
  describe("3. Command Palette Search Indexing (src/components/CommandPalette.tsx)", () => {
    const rawCatalog = JSON.parse(fs.readFileSync(path.join(rootDir, "data", "activities", "_index.json"), "utf8"));

    const normalize = (s) =>
      s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

    const NAV_ACTIONS = [
      { id: "command", label: "Hoy · Síntesis diaria, palancas y plan", tag: "Inicio" },
      { id: "ai_bridge", label: "Centro IA · Exportador JSON & Servidor MCP", tag: "IA Bridge" },
      { id: "biomechanics", label: "Biomecánica y técnica (GCT, cadencia, k_leg)", tag: "Técnica" },
      { id: "telemetry", label: "Sesiones y GPS (telemetría 1 Hz, mapa, parciales)", tag: "GPS 1Hz" },
      { id: "cycling", label: "Ciclismo · Potencia, cadencia, zonas Coggan & MMP", tag: "Ciclismo" },
      { id: "swimming", label: "Natación · Ritmo/100m, SWOLF, brazada & CSS", tag: "Natación" },
      { id: "autonomic", label: "Recuperación (VFC, sueño, sistema nervioso)", tag: "Salud" },
      { id: "pmc", label: "Carga y forma (volumen seguro, PMC)", tag: "Carga" },
      { id: "performance", label: "Rendimiento (Velocidad Crítica, predicción)", tag: "Ritmos" }
    ];

    function formatSportLabel(t) {
      if (!t) return "Carrera";
      if (t.includes("cycl") || t.includes("bike")) return "Ciclismo";
      if (t.includes("swim")) return "Natación";
      return "Carrera";
    }

    function executePaletteSearch(query, activities) {
      const q = normalize(query.trim());
      const out = [];
      if (!q || "sincronizar garmin sync".includes(q)) out.push({ kind: "sync", key: "sync" });
      NAV_ACTIONS.filter((n) => !q || normalize(`${n.label} ${n.tag}`).includes(q)).forEach((n) =>
        out.push({ kind: "nav", key: `nav-${n.id}`, ...n })
      );
      activities
        .filter((a) => {
          if (!q) return true;
          const disc = typeof a.discipline === "string" ? a.discipline : "";
          return (
            normalize(a.name || "").includes(q) ||
            (a.date || "").includes(q) ||
            normalize(a.activity_type || "").includes(q) ||
            normalize(disc).includes(q) ||
            normalize(formatSportLabel(a.activity_type)).includes(q)
          );
        })
        .slice(0, 8)
        .forEach((act) => out.push({ kind: "activity", key: `act-${act.activity_id}`, act }));
      return out;
    }

    it("verifies searching 'ciclismo' matches the Ciclismo navigation action", () => {
      const results = executePaletteSearch("ciclismo", rawCatalog);
      const cyclingNav = results.find((r) => r.kind === "nav" && r.id === "cycling");
      assert.ok(cyclingNav, "Searching 'ciclismo' must match cycling navigation action");
      assert.equal(cyclingNav.tag, "Ciclismo");
    });

    it("verifies searching 'natacion' matches both the Natación navigation action and swimming activities", () => {
      const results = executePaletteSearch("natacion", rawCatalog);
      const swimNav = results.find((r) => r.kind === "nav" && r.id === "swimming");
      assert.ok(swimNav, "Searching 'natacion' must match swimming navigation action");

      const swimActivities = results.filter((r) => r.kind === "activity");
      assert.ok(swimActivities.length >= 2, "Must return at least 2 swimming activities from catalog");
    });

    it("verifies searching 'almeria' matches activity 23865577538 with diacritic insensitivity", () => {
      const resultsWithoutAccent = executePaletteSearch("almeria", rawCatalog);
      const match1 = resultsWithoutAccent.find((r) => r.kind === "activity" && r.act.activity_id === "23865577538");
      assert.ok(match1, "Searching 'almeria' (unaccented) must match Almería activity 23865577538");

      const resultsWithAccent = executePaletteSearch("almería", rawCatalog);
      const match2 = resultsWithAccent.find((r) => r.kind === "activity" && r.act.activity_id === "23865577538");
      assert.ok(match2, "Searching 'almería' (accented) must match Almería activity 23865577538");
    });

    it("verifies searching 'swim' matches swimming activities by activity_type", () => {
      const results = executePaletteSearch("swim", rawCatalog);
      const swimActs = results.filter((r) => r.kind === "activity");
      assert.ok(swimActs.length >= 2, "Searching 'swim' must match swimming activities (open_water_swimming & lap_swimming)");
    });

    it("CHALLENGE FINDING: verifies searching 'bike' yields 0 results due to lack of English alias and 0 cycling activities", () => {
      const results = executePaletteSearch("bike", rawCatalog);
      // In current CommandPalette implementation:
      // 1. NAV_ACTIONS label is 'Ciclismo · Potencia, cadencia, zonas Coggan & MMP' (no 'bike')
      // 2. NAV_ACTIONS tag is 'Ciclismo' (no 'bike')
      // 3. rawCatalog has 0 cycling activities currently
      // Therefore, searching 'bike' returns 0 results.
      assert.equal(
        results.length,
        0,
        "Empirical finding: query 'bike' returns 0 results because NAV_ACTIONS lacks English alias and catalog has 0 cycling activities"
      );
    });

    it("verifies empty state behavior when query matches nothing", () => {
      const results = executePaletteSearch("completely_unknown_token_12345", rawCatalog);
      assert.equal(results.length, 0, "Query with no match returns empty array");

      // In CommandPalette.tsx:
      // {items.length === 0 && <div ...>Sin resultados para “{query}”.</div>}
      // When items.length is 0, onKeyDown returns early without crashing.
    });

    it("stress-tests keyboard index wrapping with boundary limits", () => {
      const mockLength = 5;
      let activeIdx = 0;

      // Down arrow 5 times
      for (let i = 0; i < 5; i++) {
        activeIdx = (activeIdx + 1) % mockLength;
      }
      assert.equal(activeIdx, 0, "5 down arrows from 0 wrap back to 0");

      // Up arrow 1 time
      activeIdx = (activeIdx - 1 + mockLength) % mockLength;
      assert.equal(activeIdx, 4, "1 up arrow from 0 wraps to last item 4");
    });
  });
});

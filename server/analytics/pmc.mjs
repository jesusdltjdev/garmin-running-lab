/**
 * Garmin Running Lab v2.0 — Banister Composite PMC API
 * SPEC: openspec/changes/multisport-endurance-platform/specs/sports-science-analytics/spec.md
 * Task 2.3: Re-export the complete PMC engine
 */

export {
  computeActivityLoads,
  buildTruePmcSeries,
  simulateFuturePmc,
  computeIntensityDistribution,
  detectActivityDiscipline
} from "./load-pmc.mjs";

export {
  classifySport,
  classifyDiscipline
} from "./multisport.mjs";

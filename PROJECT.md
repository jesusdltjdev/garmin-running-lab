# Project: Multisport Endurance Platform Transformation

## Architecture
- **Layer 1: Types & Data Foundation**: Extends domain telemetry types, athlete physiological thresholds (cycling FTP, Coggan zones, swimming CSS), activity catalogs, and historical CSV time-series.
- **Layer 2: Multisport Physics & Analytics Engine**: Deterministic calculation of cycling power kinetics (30s NP, IF, cTSS, VI, MMP curve), swimming hydrodynamics (pace/100m, SWOLF, DPS, CSS, cubic sTSS), brick workout detection (bike-to-run transition <= 4h), and composite Banister PMC ($TL_d = rTSS + cTSS + sTSS$) with decoupled impact vs non-impact CTL tracking.
- **Layer 3: Specialized Frontend Views & Navigation**: Scientific React views (`CyclingView.tsx`, `SwimmingView.tsx`) lazy-loaded in `App.tsx` with Lucide icons (`Bike`, `Waves`), navigation actions indexed in `CommandPalette.tsx`.
- **Layer 4: Cross-Discipline Integration Hub**: Unified discipline switcher in `CommandCenterView.tsx`, sport filtering in `TelemetryLabView.tsx`, and stacked daily load bars in `LoadPmcView.tsx`.
- **Layer 5: Verification & OpenSpec Certification**: Comprehensive unit test suite (`tests/multisport.test.mjs`), clean production Vite build, and strict OpenSpec validation (17 tasks completed).

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | `ViewId` Extension | Extend `ViewId` union type with `"cycling"` and `"swimming"` | M1 | `tasks.md:1.1` |
| 2 | Cycling Metric Types | `CyclingMetrics`, `PowerDurationCurve`, `PowerDurationPoint` | M1 | `tasks.md:1.1` |
| 3 | Coggan Power Zone Types | `CogganPowerZones`, `CogganZone` (7 zones) | M1 | `tasks.md:1.1` |
| 4 | Swimming Metric Types | `SwimmingMetrics`, `SwimLengthSplit`, `SwolfMetrics` | M1 | `tasks.md:1.1` |
| 5 | Athlete Profile Multisport Thresholds | Extend `data/athlete/profile.json` with cycling FTP and swimming CSS | M1 | `tasks.md:1.2` |
| 6 | Activity Discipline Classification | Standardize discipline tags in `data/activities/_index.json` | M1 | `tasks.md:1.3` |
| 7 | Multi-Sport History CSV Time Series | Extend `data/history.csv` with discrete load/km columns | M1 | `tasks.md:1.3` |
| 8 | Normalized Power (NP) Algorithm | 30s rolling 4th-power average algorithm in `server/analytics/multisport.mjs` | M2 | `tasks.md:2.1` |
| 9 | Cycling IF & cTSS Engine | Intensity Factor and Cycling TSS relative to FTP | M2 | `tasks.md:2.1` |
| 10 | Cycling VI & MMP Curve | Variability Index and Mean Maximal Power (5s to 60m) | M2 | `tasks.md:2.1` |
| 11 | Swimming Pace /100m & SWOLF Engine | Standard swim pace formatting and SWOLF efficiency score | M2 | `tasks.md:2.2` |
| 12 | CSS & Cubic sTSS Engine | Critical Swim Speed and cubic velocity sTSS | M2 | `tasks.md:2.2` |
| 13 | Brick Workout Detection | Detect run starting <= 4h after bike ride completion | M2 | `specs/multisport-discipline-hub/spec.md` |
| 14 | Composite Banister PMC | Daily load summation ($TL_d = rTSS + cTSS + sTSS$) in `server/analytics/pmc.mjs` | M2 | `tasks.md:2.3` |
| 15 | Decoupled Impact Tracking | Musculoskeletal impact CTL ($\text{CTL}_{\text{run}}$) vs low-impact CTL | M2 | `design.md:30-34` |
| 16 | Segregated Bootstrap Payload | Update `getBootstrapV2()` to serve segregated discipline data | M2 | `tasks.md:2.4` |
| 17 | Multisport Unit Test Suite | Comprehensive unit tests in `tests/multisport.test.mjs` | M2 | `tasks.md:5.1` |
| 18 | `CyclingView.tsx` Specialized Dashboard | Interactive dashboard for cycling (KPIs, Coggan chart, MMP, 1Hz map) | M3 | `tasks.md:3.1` |
| 19 | `SwimmingView.tsx` Specialized Dashboard | Interactive dashboard for swimming (pace/100m, SWOLF, DPS, lengths, GPS) | M3 | `tasks.md:3.2` |
| 20 | Lazy Loading & Navigation in `App.tsx` | Lazy load views, add `NAV_ITEMS` with Lucide `Bike` and `Waves` | M3 | `tasks.md:3.3` |
| 21 | Command Palette Navigation Indexing | Index cycling and swimming views and activity filtering in `CommandPalette.tsx` | M3 | `tasks.md:3.4` |
| 22 | Command Center Discipline Switcher | SegmentedControl (Todas, Carrera, Ciclismo, Natación) & brick alert in `CommandCenterView.tsx` | M4 | `tasks.md:4.1` |
| 23 | Telemetry Lab Sport Filter | Extend sportFilter in `TelemetryLabView.tsx` for cycling & swimming | M4 | `tasks.md:4.2` |
| 24 | Composite PMC Stacked Visualization | Stacked TSS bars (rTSS, cTSS, sTSS) and impact CTL toggle in `LoadPmcView.tsx` | M4 | `tasks.md:4.3` |
| 25 | Production Vite Build Verification | TypeScript compilation and optimized Vite asset bundling | M4 | `tasks.md:5.2` |
| 26 | OpenSpec Strict Compliance Certification | Certify all 17 tasks in `tasks.md` and pass `npm run openspec -- validate --specs --strict` | M4 | `tasks.md:5.3` |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Data Models & Types Foundation | Tasks 1.1, 1.2, 1.3 (`src/types/telemetry.ts`, `data/athlete/profile.json`, `data/activities/_index.json`, `data/history.csv`) | none | DONE |
| M2 | Multisport Physics & Composite PMC | Tasks 2.1, 2.2, 2.3, 2.4, 5.1 (`server/analytics/multisport.mjs`, `server/analytics/load-pmc.mjs`, `server/analytics/pmc.mjs`, `server/data-repository.mjs`, `tests/multisport.test.mjs`) | M1 | DONE |
| M3 | Specialized Views & Navigation | Tasks 3.1, 3.2, 3.3, 3.4 (`src/views/CyclingView.tsx`, `src/views/SwimmingView.tsx`, `src/App.tsx`, `src/components/CommandPalette.tsx`) | M1, M2 | DONE |
| M4 | Cross-Discipline Integration & Certification | Tasks 4.1, 4.2, 4.3, 5.2, 5.3 (`src/views/CommandCenterView.tsx`, `src/views/TelemetryLabView.tsx`, `src/views/LoadPmcView.tsx`, `openspec/changes/multisport-endurance-platform/tasks.md`) | M2, M3 | IN_PROGRESS |

## Interface Contracts

### `src/types/telemetry.ts` ↔ Frontend Views & Server
- `ViewId`: `"command" | "ai_bridge" | "biomechanics" | "telemetry" | "autonomic" | "pmc" | "performance" | "cycling" | "swimming"`
- `Discipline`: `"running" | "cycling" | "swimming" | "strength" | "transition" | "other"`
- `CyclingMetrics`: contains `normalized_power_w`, `intensity_factor`, `training_stress_score`, `variability_index`, `power_duration_curve`, `coggan_zones`.
- `SwimmingMetrics`: contains `avg_pace_100m`, `average_swolf`, `average_stroke_distance_m`, `swimming_training_stress_score`, `splits`.
- `PmcDayRow`: includes `running_tss`, `cycling_tss`, `swimming_tss`, `impact_ctl`, `non_impact_ctl`.

### `server/analytics/multisport.mjs` ↔ Server & PMC
- `classifySport(activityType: string): Discipline`
- `computeNormalizedPower(powerStream: number[] | { watts: number }[], durationSec: number): number`
- `computeVariabilityIndex(np: number, avgPower: number): number`
- `computeCyclingTss(durationSec: number, np: number, ifFactor: number, ftpWatts: number): number`
- `calculateCogganZones(ftpWatts: number): CogganPowerZones`
- `distributePowerInZones(powerSamples: number[], ftpWatts: number): { [zone: string]: { seconds: number; pct: number } }`
- `computePowerDurationCurve(powerStream: number[]): Array<{ duration_s: number; label: string; watts: number; watts_per_kg: number }>`
- `formatSwimPace(paceSec100m: number): string`
- `computeSwolf(durationSec: number, strokeCount: number): number`
- `computeDistancePerStroke(distanceM: number, strokeCount: number): number`
- `computeCss(time400s: number, time200s: number): { css_sec_100m: number; css_mps: number; formatted: string }`
- `computeSwimmingTss(durationSec: number, paceSec100m: number, cssSec100m: number): number`
- `detectBrickWorkouts(activities: ActivityItem[]): ActivityItem[]`

### `server/analytics/load-pmc.mjs` / `server/analytics/pmc.mjs` ↔ `server/data-repository.mjs`
- `computeActivityLoads(activity: ActivityItem, athleteProfile: AthleteProfile): ActivityItem`
  - Computes `r_tss`, `c_tss`, `s_tss`, `unified_tss` based on activity discipline.
- `buildTruePmcSeries(activities: ActivityItem[], dailyMap: Map, options: object): PmcSeriesResult`
  - Daily impulse: $TL_d = rTSS + cTSS + sTSS$.
  - Parallel EWMA tracking of `impact_ctl` ($\text{CTL}_{\text{run}}$) and `non_impact_ctl` ($\text{CTL}_{\text{bike}} + \text{CTL}_{\text{swim}}$).

## Code Layout
- `src/types/telemetry.ts` — Type definitions for telemetry, athlete thresholds, PMC, and views
- `data/athlete/profile.json` — Athlete threshold parameters and zones
- `data/activities/_index.json` — Activity master catalog
- `data/history.csv` — Daily consolidated biometric and load series
- `server/analytics/multisport.mjs` — Pure mathematical engine for cycling & swimming kinetics
- `server/analytics/load-pmc.mjs` & `server/analytics/pmc.mjs` — Banister impulse-response PMC engine
- `server/data-repository.mjs` — Bootstrap aggregation and activity data loader
- `src/views/CyclingView.tsx` — Specialized cycling observatory
- `src/views/SwimmingView.tsx` — Specialized swimming observatory
- `src/App.tsx` — Navigation and top-level view routing
- `src/components/CommandPalette.tsx` — Quick navigation and activity search
- `src/views/CommandCenterView.tsx` — "Hoy" dashboard with multi-sport focus
- `src/views/TelemetryLabView.tsx` — "Sesiones & GPS" with sport-tailored oscilloscope
- `src/views/LoadPmcView.tsx` — "Carga & Forma" with stacked discipline volume
- `tests/multisport.test.mjs` — Multisport unit and integration test suite
- `openspec/changes/multisport-endurance-platform/tasks.md` — 17 OpenSpec traceable tasks checklist

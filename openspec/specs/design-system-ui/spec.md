# Design System UI Specification

## Purpose
Specifies the Design System 3.0 user interface architecture ("Precision Bio-Telemetry Observatory"), responsive layouts, accessible Radix UI modal expansion, synchronized 1 Hz telemetry visualization, and OKLCH color token hierarchy.

## Requirements

### Requirement: OKLCH Semantic Token System
The user interface SHALL define all surface elevations, borders, text contrasts, and state colors using semantic design tokens in OKLCH color space.

#### Scenario: Surface elevation hierarchy
- **WHEN** rendering interface containers
- **THEN** the system SHALL apply `--surface-base` (`#030508`), `--surface-panel`, `--surface-raised`, and `--surface-hover` with 1 px specular borders (`rgba(255, 255, 255, 0.07)`).

#### Scenario: Semantic physiological color mapping
- **WHEN** rendering physiological status indicators
- **THEN** the system SHALL use Bio-Emerald for parasympathetic/prime states, Aero-Cyan for chronic fitness and critical speed, Threshold-Amber for threshold/caution states, Strain-Coral for fatigue, and Neuro-Violet for power.

### Requirement: Tabular High-Precision Typography
The interface SHALL format all numeric values, paces, heart rates, power readings, and split tables using tabular numerals.

#### Scenario: Formatting metric digits
- **WHEN** displaying metrics in dashboards or tables
- **THEN** the system SHALL use `font-variant-numeric: tabular-nums` or `JetBrains Mono` to prevent layout shifts.

### Requirement: Synchronized 1 Hz Oscillograph and GPS Map
The system SHALL synchronize cursor hover positions between the 1 Hz telemetry chart and the Leaflet GPS route map.

#### Scenario: Hovering chart data points
- **WHEN** the user hovers over a timestamp in the 1 Hz ECharts oscillograph
- **THEN** the system SHALL update the map marker to the corresponding GPS coordinate and display instantaneous pace, GAP, heart rate, power, and elevation.

#### Scenario: Edge index safety
- **WHEN** zoom sliders or hovering reach fractional boundary indices
- **THEN** coordinate resolvers SHALL sanitize `undefined` coordinates to prevent Leaflet runtime exceptions.

### Requirement: Universal Modal Fullscreen Expansion
The interface SHALL allow expanding charts, maps, and detailed analytics cards into accessible modal overlays.

#### Scenario: Expanding card to full view
- **WHEN** the user clicks the expand button on any supported telemetry or analytics card
- **THEN** the system SHALL render the card within an accessible Radix UI dialog overlay with backdrop blur, focus trapping, and keyboard dismissal.

### Requirement: Command Palette Navigation (Ctrl+K)
The interface SHALL provide a keyboard-accessible command palette for global search and navigation.

#### Scenario: Invoking command palette
- **WHEN** the user presses `Ctrl+K` (or `Cmd+K` on macOS)
- **THEN** the palette SHALL open, allowing instant fuzzy search across activities, health metrics, and views.

### Requirement: Real-Time SSE Reactivity
The interface SHALL update dynamically upon receiving Server-Sent Events from the backend.

#### Scenario: Receiving database change notification
- **WHEN** an SSE event (`sync_completed`, `ai_canvas_updated`) is received on `/api/live`
- **THEN** the client SHALL update reactive queries and refresh visual state without requiring a full page reload.

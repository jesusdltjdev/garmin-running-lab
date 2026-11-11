# Spec Delta: design-system-ui

## ADDED Requirements

### Requirement: Dedicated Cycling Dashboard View
The interface SHALL provide a dedicated Ciclismo observatory view displaying power distribution, Normalized Power, Intensity Factor, cadence, elevation, and power duration curves.

#### Scenario: Displaying cycling power telemetry
- **WHEN** the user selects the Ciclismo view or an activity classified as cycling
- **THEN** the system SHALL render power duration benchmarks, Coggan power zones, cadence histograms, and gradient profiles using tabular numerals.

### Requirement: Dedicated Swimming Analytics View
The interface SHALL provide a dedicated Natación observatory view displaying pool lengths, open water GPS tracks, SWOLF efficiency curves, pace per 100 meters, and stroke distributions.

#### Scenario: Displaying swimming metrics and efficiency
- **WHEN** the user selects the Natación view or an activity classified as swimming
- **THEN** the system SHALL render split tables per 100 meters, average SWOLF scores per interval, and distance per stroke calculations.

### Requirement: Global Multi-Sport Discipline Filter
The interface SHALL provide an accessible discipline switcher across navigation and overview views allowing athletes to view all sports combined or filter by running, cycling, or swimming.

#### Scenario: Filtering multi-sport activities
- **WHEN** the user selects a specific sport filter from the dashboard
- **THEN** the activity catalog, PMC trendlines, and calendar summaries SHALL update dynamically to isolate the chosen discipline or present combined triathlon load.

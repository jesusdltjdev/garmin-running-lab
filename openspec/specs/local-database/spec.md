# Local Database Specification

## Purpose
Provides a decoupled, local-first data storage engine based on structured JSON documents and CSV time series, allowing deterministic sports science analytics without runtime dependency on Garmin cloud services.

## Requirements

### Requirement: Master Activity Index
The database SHALL maintain an atomic catalog index of all running and fitness activities for fast filtering and retrieval.

#### Scenario: Catalog lookup
- **WHEN** the application queries available running sessions
- **THEN** it SHALL read `data/activities/_index.json` to filter by date, distance, pace, or duration without opening individual session files.

### Requirement: Atomic Activity Detail Storage
The system SHALL persist complete session analytics, typed splits, heart rate zones, power zones, running dynamics, cycling metrics, swimming metrics, and weather in dedicated per-activity JSON files.

#### Scenario: Fetching activity details
- **WHEN** an activity is selected by ID
- **THEN** the system SHALL load `data/activities/{activity_id}.json` containing typed splits (`RWD_RUN`, `RWD_WALK`, `SWIM_LENGTH`), time-in-zones for heart rate and power, and discipline-specific dynamics (running gait, cycling power/cadence, or swimming SWOLF/strokes).

### Requirement: High-Frequency 1 Hz Telemetry Storage
The system SHALL store 1 Hz sensor channels and polyline coordinates in dedicated stream files.

#### Scenario: Telemetry stream retrieval
- **WHEN** the interactive 1 Hz oscillograph or GPS route visualizer is opened for a session
- **THEN** the system SHALL load `data/streams/{activity_id}.json` containing synchronized arrays for timestamps, coordinates, heart rate, power, speed, GAP, cadence, and vertical oscillation.

### Requirement: Daily Biometric Snapshot Persistence
The database SHALL store daily autonomic recovery, sleep architecture, and stress metrics in discrete daily JSON files.

#### Scenario: Daily health review
- **WHEN** requesting health analytics for date `YYYY-MM-DD`
- **THEN** the system SHALL read `data/daily/{YYYY-MM-DD}.json` containing sleep scores, stage hypnograms, ~97 nocturnal 5-minute HRV readings, Body Battery timeline, and resting heart rate.

### Requirement: Consolidated Historical Time Series
The database SHALL maintain a normalized CSV file consolidating daily metrics for longitudinal regression and performance modeling.

#### Scenario: Longitudinal trend analysis
- **WHEN** calculating multi-week or multi-month fitness trends
- **THEN** the system SHALL read `data/history.csv` containing date-indexed rows of sleep duration, HRV, RHR, acute load, chronic load, and daily running distance.

### Requirement: Athlete Profile and Threshold Configuration
The database SHALL maintain the athlete's validated physiological thresholds and antropometric parameters.

#### Scenario: Threshold parameters loading
- **WHEN** the analytics engine computes stress scores or pacing zones
- **THEN** it SHALL read `data/athlete/profile.json` to obtain `LTHR`, `LTP`, `rFTP`, `CS`, `D'`, `VO2max`, and baseline anthropometrics.

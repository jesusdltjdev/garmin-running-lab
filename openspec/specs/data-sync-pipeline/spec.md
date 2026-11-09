# Data Sync Pipeline Specification

## Purpose
Provides reliable, authenticated, and incremental data extraction from Garmin Connect Cloud and the Garmin MCP server, persisting telemetry, biometrics, and activity records into the local database without redundant network calls.

## Requirements

### Requirement: Cascade OAuth Token Resolution
The sync pipeline SHALL resolve Garmin Connect OAuth authentication tokens via a cascading directory search to ensure operation across different local environments.

#### Scenario: Token directory resolution order
- **WHEN** the sync script initializes
- **THEN** it SHALL search for `garmin_tokens.json` in `~/.garminconnect`, falling back to `.garmin_mcp_tokens`, and finally `./tokens` before throwing an authentication error.

### Requirement: Smart Gap Detection
The sync system SHALL identify date gaps between the local database and the current date to perform targeted incremental syncs.

#### Scenario: Existing records detection
- **WHEN** a sync is triggered via CLI or `/api/sync`
- **THEN** the system SHALL inspect `data/sync_state.json` and `data/daily/`, calculate missing calendar dates up to the current day, and download only the missing activities and daily biometrics.

#### Scenario: Up-to-date database
- **WHEN** all daily snapshots and activities match the current date
- **THEN** the system SHALL report zero missing days and avoid redundant API requests to Garmin Connect.

### Requirement: Deep Multichannel Telemetry Extraction
The ingestion engine SHALL extract 1 Hz telemetry and GPS tracks for all running activities recorded by the Garmin Forerunner 265.

#### Scenario: 1 Hz telemetry availability
- **WHEN** an activity is downloaded from Garmin Connect
- **THEN** the system SHALL fetch the 1 Hz sensor stream including latitude, longitude, heart rate, speed, GAP, power, cadence, ground contact time, and elevation, saving it to `data/streams/{activity_id}.json`.

### Requirement: Sync Progress Broadcasting
The server SHALL broadcast synchronization progress events in real-time to the web client.

#### Scenario: SSE event emission during sync
- **WHEN** incremental synchronization is actively fetching or writing activities
- **THEN** the server SHALL stream status updates and completion payloads over Server-Sent Events (SSE) via `/api/live`.

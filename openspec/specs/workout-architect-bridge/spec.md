# Workout Architect Bridge Specification

## Purpose
Provides automated design, target calibration, and safe two-step creation and calendar scheduling of structured running and strength workouts directly on the Garmin Forerunner 265 watch.

## Requirements

### Requirement: Physiological Target Calibration
The workout engine SHALL calibrate all interval paces, target heart rates, and power zones using the athlete's current physiological profile.

#### Scenario: Calibrating interval targets
- **WHEN** constructing a threshold or VO2max workout
- **THEN** target paces SHALL be derived from `LTP` and `CS`, heart rate targets from `LTHR`, and power targets from `rFTP` stored in `data/athlete/profile.json`.

### Requirement: Two-Step Safe Creation Flow
The system SHALL require an explicit preview and confirmation step before dispatching workout creation requests to Garmin Connect.

#### Scenario: Previewing workout structure
- **WHEN** a workout prescription is generated
- **THEN** the system SHALL call `preview_running_workout` or `preview_strength_workout` to obtain a structured representation and validation token.

#### Scenario: Creating confirmed workout
- **WHEN** the user approves the previewed workout
- **THEN** the system SHALL execute `create_running_workout` or `create_strength_workout` using the validated payload.

### Requirement: Watch Calendar Scheduling
The bridge SHALL support scheduling created workouts onto specific calendar dates for automatic download to the Garmin watch.

#### Scenario: Scheduling workout on race or training day
- **WHEN** a workout ID and date `YYYY-MM-DD` are confirmed
- **THEN** the system SHALL call `schedule_workout` to place the session on the athlete's Garmin Connect training calendar.

### Requirement: Workout Library Persistence
The system SHALL record created and scheduled workouts in the local athlete directory.

#### Scenario: Updating local workout index
- **WHEN** a workout is created or scheduled
- **THEN** the system SHALL append the workout metadata and identifier into `data/athlete/workouts.json`.

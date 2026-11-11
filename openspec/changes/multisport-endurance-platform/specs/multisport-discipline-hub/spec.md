# Spec Delta: multisport-discipline-hub

## Purpose
Provee la orquestación integral multideporte para triatlón y resistencia cruzada, gestionando la clasificación de disciplinas, la agregación de carga de entrenamiento no lineal y la preparación fisiológica para carreras combinadas.

## ADDED Requirements

### Requirement: Multi-Sport Activity Classification
The system SHALL classify all recorded activities into standardized endurance disciplines: running, cycling, swimming, strength, transition, or other.

#### Scenario: Classifying cycling activity variants
- **WHEN** an activity has a sport type containing road_biking, gravel_cycling, or indoor_cycling
- **THEN** the system SHALL assign its primary discipline to cycling and compute sport-specific mechanical stress.

#### Scenario: Classifying swimming activity variants
- **WHEN** an activity has a sport type containing lap_swimming or open_water_swimming
- **THEN** the system SHALL assign its primary discipline to swimming and activate stroke and pacing models.

### Requirement: Cross-Discipline Athlete Thresholds
The system SHALL maintain discipline-specific functional thresholds independently for each endurance sport.

#### Scenario: Deriving intensity relative to sport threshold
- **WHEN** processing power or pace data for an activity
- **THEN** the system SHALL calculate relative intensity using Cycling FTP for bike sessions, Swimming CSS for swim sessions, and Running LTP/CS for run sessions.

### Requirement: Triathlete Combined Training Load
The system SHALL aggregate training stress from running, cycling, and swimming into a composite impulse-response model while tracking per-discipline fatigue.

#### Scenario: Calculating multi-sport daily stress
- **WHEN** an athlete completes multiple sessions across different disciplines on the same calendar day
- **THEN** the system SHALL sum the normalized stress scores into the daily composite impulse and update the multi-sport PMC.

### Requirement: Brick Workout and Transition Modeling
The system SHALL detect multi-session brick workouts performed within a four-hour window and analyze neuromuscular fatigue transfer.

#### Scenario: Detecting bike-to-run brick workout
- **WHEN** a running activity starts within four hours of completing a cycling activity
- **THEN** the system SHALL flag the run as a transition brick session and evaluate stride efficiency changes during the first fifteen minutes.

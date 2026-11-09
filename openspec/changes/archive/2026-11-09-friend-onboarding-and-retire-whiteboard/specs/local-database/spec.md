# Spec Delta

## MODIFIED Requirements

### Requirement: Atomic Activity Detail Storage
The system SHALL persist complete session analytics, typed splits, heart rate zones, power zones, running dynamics, cycling metrics, swimming metrics, and weather in dedicated per-activity JSON files.

#### Scenario: Fetching activity details
- **WHEN** an activity is selected by ID
- **THEN** the system SHALL load `data/activities/{activity_id}.json` containing typed splits (`RWD_RUN`, `RWD_WALK`, `SWIM_LENGTH`), time-in-zones for heart rate and power, and discipline-specific dynamics (running gait, cycling power/cadence, or swimming SWOLF/strokes).

# Spec Delta: local-database

## ADDED Requirements

### Requirement: Multi-Sport Thresholds in Athlete Profile
The database SHALL persist discipline-specific thresholds for cycling and swimming alongside running thresholds in the athlete profile.

#### Scenario: Persisting cycling and swimming thresholds
- **WHEN** athlete parameters are updated
- **THEN** `data/athlete/profile.json` SHALL store cycling FTP, power-to-weight ratio, swimming Critical Swim Speed (CSS), and standard pool length configuration.

### Requirement: Multi-Sport Breakdown in Consolidated History
The database SHALL record daily load, duration, and distance broken down by discipline in the historical time series.

#### Scenario: Reading multi-sport historical metrics
- **WHEN** loading `data/history.csv` for longitudinal multi-sport trend analysis
- **THEN** each daily row SHALL provide discrete columns for running TSS/distance, cycling TSS/distance, and swimming TSS/distance.

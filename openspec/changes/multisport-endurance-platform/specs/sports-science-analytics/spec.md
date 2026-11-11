# Spec Delta: sports-science-analytics

## ADDED Requirements

### Requirement: Cycling Coggan Power Analytics
The system SHALL compute Normalized Power (NP), Intensity Factor (IF), Cycling Training Stress Score (cTSS), and Variability Index (VI) from 1 Hz cycling power channels.

#### Scenario: Computing Normalized Power and Variability Index
- **WHEN** analyzing a cycling power stream with active pedal samples
- **THEN** the system SHALL calculate the 30-second rolling fourth-power average to derive NP and evaluate $\text{VI} = \text{NP} / P_{\text{avg}}$.

#### Scenario: Computing cycling TSS and intensity factor
- **WHEN** cycling power and athlete cycling FTP are available
- **THEN** the system SHALL compute $\text{IF} = \text{NP} / \text{FTP}$ and $\text{cTSS} = (T_{\text{sec}} \times \text{NP} \times \text{IF}) / (\text{FTP} \times 3600) \times 100$.

### Requirement: Swimming Efficiency and SWOLF Analytics
The system SHALL compute swimming pace per 100 meters, SWOLF efficiency index, distance per stroke, and Swimming Training Stress Score (sTSS).

#### Scenario: Calculating pool swimming SWOLF and pace
- **WHEN** processing swimming intervals with split duration and stroke count per length
- **THEN** the system SHALL compute SWOLF by adding length seconds to stroke count and calculate standardized pace in minutes and seconds per 100 meters.

#### Scenario: Evaluating Critical Swim Speed pacing stress
- **WHEN** athlete Critical Swim Speed (CSS) and swimming duration are recorded
- **THEN** the system SHALL calculate intensity factor relative to CSS velocity and derive sTSS for load integration.

### Requirement: Multi-Sport Composite Impulse Aggregation
The system SHALL combine mechanical and physiological training impulses across running, cycling, and swimming into a consolidated Performance Management series.

#### Scenario: Aggregating multi-discipline daily stress
- **WHEN** calculating the total day's training impulse $TL_d$ for an athlete
- **THEN** the system SHALL sum $rTSS$, $cTSS$, and $sTSS$ into the daily impulse used by the Banister EWMA impulse-response engine.

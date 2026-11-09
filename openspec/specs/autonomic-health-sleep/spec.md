# Autonomic Health and Sleep Specification

## Purpose
Monitors athlete autonomic nervous system (ANS) status, cardiac parasympathetic modulation, nocturnal recovery kinetics, and sleep architecture to detect functional overreaching, maladaptation, and daily training readiness.

## Requirements

### Requirement: Natural Log RMSSD Transformation and Rolling Baseline
The system SHALL compute natural log transformed root mean square of successive differences ($\ln\text{RMSSD}$) and 7-day rolling averages from overnight HRV data.

#### Scenario: Processing daily overnight HRV
- **WHEN** recording nocturnal HRV in milliseconds
- **THEN** the system SHALL compute $\ln\text{RMSSD} = \ln(\text{HRV}_{\text{ms}})$, update the 7-day rolling mean $\ln\text{RMSSD}_{7d}$, and calculate the rolling coefficient of variation $\text{CV}_{\ln\text{RMSSD}}$.

### Requirement: Dynamic Smallest Worthwhile Change (SWC) Corridor
The system SHALL evaluate a dynamic individual reference corridor for HRV to distinguish true physiological shifts from normal biological variance.

#### Scenario: Computing individual SWC band
- **WHEN** evaluating the athlete's 28-day baseline standard deviation $\text{SD}_{28d}$
- **THEN** the system SHALL construct the dynamic bounds as $\text{Baseline}_{28d} \pm 0.5 \times \text{SD}_{28d}$.

#### Scenario: Out-of-bounds HRV detection
- **WHEN** daily $\ln\text{RMSSD}$ drops below or exceeds the SWC bounds
- **THEN** the system SHALL flag sympathetic dominance (if depressed) or potential parasympathetic hyperactivity (if elevated with elevated resting heart rate).

### Requirement: Four-Quadrant Autonomic Phase Plane
The system SHALL map daily autonomic status onto a 4-quadrant phase plane comparing standardized HRV against standardized resting heart rate ($Z_{\text{HRV}}$ vs $-Z_{\text{RHR}}$).

#### Scenario: Quadrant assignment
- **WHEN** plotting the athlete's standardized daily recovery metrics
- **THEN** the system SHALL classify the state into Quadrant 1 (Optimal/Coped), Quadrant 2 (Parasympathetic Hyperactivity), Quadrant 3 (Fatigued/Sympathetic), or Quadrant 4 (Acute Overload).

### Requirement: Nocturnal 5-Minute Vagal Slope
The system SHALL calculate the linear regression slope across the series of ~97 nocturnal 5-minute HRV readings.

#### Scenario: Nocturnal HRV trajectory calculation
- **WHEN** inspecting the overnight 5-minute HRV dataset
- **THEN** the system SHALL fit a linear regression across sleep hours to assess whether vagal tone rises, stabilizes, or decays toward morning.

### Requirement: Sleep Architecture and Sleep Regularity Index (SRI)
The system SHALL analyze sleep duration, stage breakdown (Deep, REM, Light, Awake), and Sleep Regularity Index across consecutive nights.

#### Scenario: Calculating sleep regularity
- **WHEN** comparing bedtime and wake-up timestamps across consecutive days
- **THEN** the system SHALL calculate the percentage concordance of sleep/wake status at identical minute intervals to quantify circadian rhythm stability.

### Requirement: Body Battery Timeline Tracking
The system SHALL monitor daily Body Battery charge during sleep and discharge throughout waking hours and physical activities.

#### Scenario: Overnight recharge evaluation
- **WHEN** recording sleep end
- **THEN** the system SHALL determine the overnight recharge delta, morning peak value, and remaining energy reserve.

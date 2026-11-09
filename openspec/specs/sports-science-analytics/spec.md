# Sports Science Analytics Specification

## Purpose
Implements peer-reviewed sports science models and deterministic physiological equations (2002–2026) for internal/external training load quantification, performance management, aerobic decoupling, and critical speed modeling.

## Requirements

### Requirement: Internal Training Impulse Quantification
The system SHALL compute internal training load using Banister exponential TRIMP and Lucia 3-zone luTRIMP based on athlete heart rate reserve and ventilatory thresholds.

#### Scenario: Computing session TRIMP
- **WHEN** processing an activity with heart rate telemetry
- **THEN** the system SHALL compute fractional heart rate reserve $\Delta HR_r$ and apply Banister's exponential weighting ($k_1=0.64, k_2=1.92$) over active minutes.

#### Scenario: Computing 3-zone luTRIMP
- **WHEN** evaluating time spent in metabolic zones relative to $VT_1$ and $VT_2$
- **THEN** the system SHALL weight Zone 1 ($< VT_1$) by 1, Zone 2 ($VT_1$ to $VT_2$) by 2, and Zone 3 ($> VT_2$) by 3.

### Requirement: External Stress Scores (Power RSS and GAP rTSS)
The system SHALL compute external mechanical stress scores based on Normalized Power and Grade-Adjusted Pace relative to functional thresholds.

#### Scenario: Running power stress calculation
- **WHEN** running power data is available
- **THEN** the system SHALL calculate the Intensity Factor $IF_{\text{power}} = NP / \text{rFTP}$ and compute $\text{RSS}_{\text{Power}} = (T_{\text{sec}} / 36) \times IF_{\text{power}}^2$.

#### Scenario: Grade-adjusted pace stress calculation
- **WHEN** grade-adjusted pace is available
- **THEN** the system SHALL calculate $IF_{\text{pace}} = v_{\text{GAP}} / \text{LTP}$ and compute $\text{rTSS} = (T_{\text{sec}} / 36) \times IF_{\text{pace}}^2$.

### Requirement: Banister Performance Management Chart (True PMC)
The system SHALL calculate daily Chronic Training Load (CTL), Acute Training Load (ATL), Training Stress Balance (TSB), and weekly Ramp Rate using true daily impulse values.

#### Scenario: Daily impulse processing
- **WHEN** computing the PMC series across consecutive calendar days
- **THEN** the system SHALL assign the day's training impulse (or 0 for rest days) and update CTL with time constant $\tau_f = 42\text{ days}$ and ATL with $\tau_a = 7\text{ days}$.

#### Scenario: Morning TSB readiness calculation
- **WHEN** evaluating athlete freshness on day $d$
- **THEN** the system SHALL evaluate $\text{TSB}_d = \text{CTL}_{d-1} - \text{ATL}_{d-1}$ reflecting wake-up status before new training.

### Requirement: Uncoupled ACWR and Foster Monotony / Strain
The system SHALL calculate uncoupled Acute-to-Chronic Workload Ratio using Exponential Weighted Moving Averages (EWMA) to avoid mathematical coupling, alongside Foster monotony and strain.

#### Scenario: Computing EWMA ACWR
- **WHEN** evaluating acute load relative to chronic load
- **THEN** the system SHALL compute $\text{ACWR}_{\text{EWMA}} = \text{ATL}_d / \max(\text{CTL}_{d-7}, 10)$.

#### Scenario: Computing Foster monotony and strain
- **WHEN** calculating weekly load variance
- **THEN** the system SHALL divide mean 7-day load by load standard deviation ($\text{Monotony}_{7d}$) and multiply by total weekly load ($\text{Strain}_{7d}$).

### Requirement: Critical Speed and Dynamic D-prime Balance
The system SHALL model anaerobic work capacity and critical speed, tracking 1 Hz battery depletion ($D'_{\text{bal}}$) during running sessions.

#### Scenario: Critical speed thresholding
- **WHEN** running speed exceeds Critical Speed ($v > CS$)
- **THEN** the system SHALL deplete $D'_{\text{bal}}$ proportionally to $(v - CS) \times \Delta t$ down to minimum anaerobic reserves.

#### Scenario: Aerobic recovery of D-prime balance
- **WHEN** running speed drops below Critical Speed ($v < CS$)
- **THEN** the system SHALL recharge $D'_{\text{bal}}$ following an exponential or linear reconstitution model up to $D'_{\max}$.

### Requirement: Minetti Grade-Adjusted Pace (GAP)
The system SHALL convert running velocity on slopes to equivalent flat-ground velocity using Minetti's metabolic cost polynomial.

#### Scenario: Calculating GAP on gradients
- **WHEN** computing speed for an incline or decline gradient $i$
- **THEN** the system SHALL evaluate energy cost $C_r(i) = 155.4 i^5 - 30.4 i^4 - 43.3 i^3 + 46.3 i^2 + 19.5 i + 3.6$ and normalize by flat running cost $C_r(0) = 3.6\text{ J/(kg}\cdot\text{m)}$.

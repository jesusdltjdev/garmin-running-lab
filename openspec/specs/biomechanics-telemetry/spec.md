# Biomechanics Telemetry Specification

## Purpose
Quantifies running gait dynamics, elastic energy recoil, mechanical fatigue degradation, and stride efficiency using 1 Hz sensor streams and Morin spring-mass modeling.

## Requirements

### Requirement: Morin Spring-Mass Elastic Leg Stiffness
The system SHALL calculate vertical stiffness ($k_{\text{vert}}$), leg stiffness ($k_{\text{leg}}$), and peak vertical ground reaction force ($F_{\max}$) using Morin's spring-mass formulation.

#### Scenario: Computing stiffness metrics from 1 Hz telemetry
- **WHEN** ground contact time ($t_c$), flight time ($t_f$), running velocity ($v$), and leg length ($L_0$) are available
- **THEN** the system SHALL compute center-of-mass vertical displacement $\Delta z$, leg compression $\Delta L = L_0 - \sqrt{L_0^2 - (v \cdot t_c / 2)^2} + \Delta z$, and leg stiffness $k_{\text{leg}} = F_{\max} / \Delta L$.

### Requirement: Ground Contact Time and Vertical Ratio Optimization
The system SHALL measure ground contact time (GCT), vertical oscillation, and vertical ratio percentage to assess running economy.

#### Scenario: Vertical ratio assessment
- **WHEN** analyzing vertical oscillation relative to stride length
- **THEN** the system SHALL compute $\text{Vertical Ratio} = (\text{Vertical Oscillation} / \text{Stride Length}) \times 100$ to detect wasted vertical displacement.

### Requirement: Overstriding Detection at Aerobic Paces
The system SHALL evaluate overstriding risk during steady-state aerobic running using cadence and stride-to-height proportions.

#### Scenario: Overstriding flag
- **WHEN** running at aerobic pace with cadence below 165 spm and stride length exceeding $0.70 \times \text{body height}$
- **THEN** the system SHALL flag high overstriding risk and recommend cadence cue adjustments.

### Requirement: Speed-Stratified Running Dynamics
The system SHALL segment and analyze biomechanical parameters across defined velocity bands.

#### Scenario: Pace-band stratification
- **WHEN** evaluating running dynamics across multiple sessions
- **THEN** the system SHALL aggregate GCT, cadence, and vertical ratio into pace bins: Easy ($>6:00\text{ /km}$), Moderate ($5:15\text{--}6:00\text{ /km}$), Threshold ($4:35\text{--}5:15\text{ /km}$), and Fast ($<4:35\text{ /km}$).

### Requirement: Mechanical Durability and Fatigue Degradation (Q1 vs Q4)
The system SHALL evaluate gait degradation by comparing biomechanical metrics between the first quartile (Q1) and final quartile (Q4) of mechanical work in kJ.

#### Scenario: Work-indexed fatigue analysis
- **WHEN** dividing an activity into four equal mechanical work segments ($25\%$ kJ segments)
- **THEN** the system SHALL compute the drift in GCT ($\Delta\text{GCT}$), cadence drop ($\Delta\text{Cadence}$), and vertical ratio increase ($\Delta\text{VR}$) from Q1 to Q4.

### Requirement: Running Effectiveness (RE)
The system SHALL compute Running Effectiveness as the ratio of running speed to gross mechanical power.

#### Scenario: Calculating RE
- **WHEN** speed in m/s and power in W/kg are measured
- **THEN** the system SHALL evaluate $\text{RE} = v\text{ (m/s)} / (\text{Power} / \text{Weight})$ with baseline expectations between $0.90$ and $1.05\text{ kg}\cdot\text{m/J}$.

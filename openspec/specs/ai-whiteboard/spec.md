# AI Whiteboard Specification

## Purpose
Provides an in-situ dynamic canvas and whiteboard where AI agents can generate interactive ECharts visualizations and structured insights on demand to answer athlete-specific physiological questions.

## Requirements

### Requirement: Dynamic Widget Generation
The AI whiteboard engine SHALL support on-demand generation of interactive ECharts option objects and HTML widgets representing custom analytical queries.

#### Scenario: Creating a custom trend chart
- **WHEN** the athlete requests an analysis of threshold pace progression or sleep debt correlation
- **THEN** the system SHALL construct an interactive ECharts payload with dark theme styling, tooltip formatters, and responsive layout.

### Requirement: State Persistence and Schema Validation
The whiteboard state SHALL be persisted in structured JSON format and validated before rendering.

#### Scenario: Updating whiteboard payload
- **WHEN** a new visualization is generated
- **THEN** the system SHALL validate the payload against the required schema (title, description, timestamp, chart type, and option object) and save it to `data/ai_whiteboard.json`.

### Requirement: Real-Time SSE Notification
The server SHALL notify connected web clients immediately upon whiteboard updates.

#### Scenario: Broadcasting whiteboard update
- **WHEN** `data/ai_whiteboard.json` is modified
- **THEN** the server SHALL emit an `ai_canvas_updated` SSE event over `/api/live` to trigger automatic client re-render without page refresh.

### Requirement: Standard Analytical Template Catalog
The whiteboard system SHALL support predefined analytical templates covering core athletic inquiries.

#### Scenario: Template availability
- **WHEN** standard physiological queries are requested
- **THEN** the system SHALL support templates for Threshold Pace Evolution, Sleep Debt Correlation, Morin Leg Stiffness vs Fatigue, Iso-Heart Rate Aerobic Progress, and Banister PMC Loading.

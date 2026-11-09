# ai-chatbot-bridge Specification

## Purpose
Provides a comprehensive multi-sport AI workspace and data bridge allowing athletes to connect their local database, pre-calculated biomechanics, cycling dynamics, swim metrics, and physiological data to their own AI chatbots (ChatGPT, Claude, Gemini, Cursor, or Antigravity) via a flexible web export engine with token estimation, an integrated background MCP server, and native agent skills.

## Requirements

### Requirement: Flexible Multi-Sport JSON Export Engine
The system SHALL provide an export engine allowing users to select presets or customize date ranges, sports disciplines (running, cycling, swimming, strength), and metric categories, with GPS polyline exclusion disabled by default to minimize token footprint.

#### Scenario: Exporting all activities without GPS
- **WHEN** the user selects the "All Activities Consolidated (No GPS)" preset
- **THEN** the system SHALL generate a JSON payload containing all running, cycling, and swimming activities with discipline metrics, while stripping latitude/longitude polyline streams to reduce payload size by over 85%.

#### Scenario: Custom multi-sport and date filtering
- **WHEN** the user applies custom filters for date ranges and sport types (running, cycling, swimming, strength)
- **THEN** the export engine SHALL filter matching sessions and return only the selected metric subsets (running dynamics, cycling power/RPM, swimming SWOLF/strokes, or heart rate zones).

#### Scenario: Real-time token and size estimation
- **WHEN** the user toggles inclusion checkboxes or changes sport filters
- **THEN** the system SHALL compute and display estimated payload size in kilobytes and estimated token count for target LLM contexts.

### Requirement: Background-Integrated Local MCP Server
The system SHALL run an embedded Model Context Protocol (MCP) server within the primary backend process, allowing local AI assistants to query multi-sport athlete data directly over stdio and HTTP.

#### Scenario: Querying athlete overview via MCP
- **WHEN** an MCP client (such as Claude Desktop or Cursor) calls `get_athlete_overview`
- **THEN** the embedded server SHALL return current thresholds (LTHR, LTP, rFTP, cycling FTP, CS, VO2max) and recent recovery metrics without contacting cloud APIs.

#### Scenario: Querying multi-sport activities via MCP
- **WHEN** an MCP client calls `get_activities` with optional sport filter (`running`, `cycling`, `swimming`)
- **THEN** the server SHALL return matched sessions with discipline-specific metrics.

### Requirement: Master Sports-Science Prompt Generation
The system SHALL generate an authoritative, copy-pasteable sports science system prompt tailored to the selected sport and exported dataset for use in external chat models.

#### Scenario: Copying the multi-sport master prompt
- **WHEN** the user clicks "Copiar Prompt Maestro" in the AI Center
- **THEN** the system SHALL copy a structured prompt instructing the external LLM on physiological thresholds, cycling power metrics (NP, TSS, IF), swim efficiency (SWOLF, CSS), and running mechanics.

### Requirement: Dedicated AI Center View in UI
The user interface SHALL render a first-class workspace ("Centro IA & Exportación") providing access to presets, custom multi-sport filters, live token counters, and MCP configuration snippets.

#### Scenario: Navigating to the AI Center
- **WHEN** the user selects "Centro IA" in the primary navigation
- **THEN** the system SHALL display the multi-sport export configurator, preset action cards, and 1-click configuration for Claude Desktop (`claude_desktop_config.json`).

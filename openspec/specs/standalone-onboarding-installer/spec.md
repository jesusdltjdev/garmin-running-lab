# standalone-onboarding-installer Specification

## Purpose
Provides an automated, secure onboarding wizard and standalone installer for new runners, allowing friends to set up their local environment, authenticate with Garmin Connect, provision a clean local database, and launch Cortex Run without technical setup friction.

## Requirements

### Requirement: Interactive Secure Credential Prompt
The onboarding installer SHALL prompt the user interactively for Garmin Connect account email and password, enmasking sensitive characters in the console without persisting plaintext passwords to disk.

#### Scenario: User provides valid credentials
- **WHEN** the runner inputs their Garmin email and enters their password
- **THEN** characters SHALL be enmasked (or hidden) in the terminal, and the system SHALL exchange credentials in-memory for OAuth session tokens.

#### Scenario: Two-factor authentication (MFA) required
- **WHEN** Garmin Connect challenges the login with a one-time passcode (MFA)
- **THEN** the installer SHALL prompt the runner for the 6-digit verification code and complete token generation.

### Requirement: Runtime Dependency Verification
The onboarding installer SHALL verify that required runtime engines are installed and accessible in the system environment.

#### Scenario: Prerequisites check
- **WHEN** the installer begins execution
- **THEN** it SHALL check for Python 3.10+ and Node.js 18+, reporting clear instructions if any component is missing.

### Requirement: Clean Local Database Scaffolding
The onboarding system SHALL scaffold an isolated local database structure before executing the initial synchronization.

#### Scenario: Directory provisioning
- **WHEN** setting up a new athlete instance
- **THEN** the system SHALL create `data/activities/`, `data/streams/`, `data/daily/`, and `data/athlete/`, initializing `data/sync_state.json` and empty catalog files without retaining previous user data.

### Requirement: Initial Bootstrap Synchronization
The onboarding wizard SHALL trigger an initial historical synchronization to populate baseline athlete records, biometrics, and recent running activities.

#### Scenario: First-run sync execution
- **WHEN** authentication tokens are stored in the local user directory
- **THEN** the installer SHALL download the athlete profile, personal records, recent running sessions (including 1 Hz streams), and recent daily health metrics.

### Requirement: Automated Server Startup and Browser Launch
The onboarding installer SHALL start the Cortex Run local server and open the web observatory in the default browser upon completing setup.

#### Scenario: Launching the application
- **WHEN** initial bootstrap synchronization finishes successfully
- **THEN** the installer SHALL start the Node.js server on port 3333 and open `http://localhost:3333` in the default web browser.

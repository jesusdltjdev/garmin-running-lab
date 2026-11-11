# standalone-onboarding-installer Specification

## Purpose
Provides an automated, secure onboarding wizard, in-app encrypted Garmin Connect Personal API Key vault, and single-file self-extracting Beta installer (`Cortex-Run-Beta-Setup.exe`) for new athletes, allowing friends to install Cortex Run, configure their Personal API Key directly inside the web application without console friction, and synchronize all multi-sport telemetry locally.

## Requirements

### Requirement: In-App Encrypted Personal API Key Vault
The application SHALL provide an in-app onboarding and settings modal allowing the athlete to input, verify, encrypt at rest (`AES-256-GCM`), and manage their Garmin Connect Personal API Key directly from the browser UI without exposing plaintext secrets over HTTP responses.

#### Scenario: User saves and verifies a valid Garmin Personal API Key in the web UI
- **WHEN** the athlete pastes their Garmin Connect Personal API Key in the web modal and triggers save
- **THEN** the server SHALL validate the key against `https://personal.connectapi.garmin.com`, encrypt the key at rest using `AES-256-GCM` in `.garmin_tokens/personal_api_key.enc.json`, return only a masked representation (`abcd••••••••1234`), and optionally trigger initial synchronization.

#### Scenario: Automatic onboarding modal on empty unconfigured instance
- **WHEN** a new user opens the web application for the first time and no API key, OAuth token, or local activity exists
- **THEN** the web application SHALL automatically open the Personal API Key onboarding modal and display a permanent access button in both the top header and sidebar.

### Requirement: Pure Node.js Personal API Synchronization Engine
The synchronization pipeline SHALL support downloading athlete profile settings, heart rate zones, multi-sport activities, 1 Hz telemetry streams with GPS polylines, synthesized 1 km splits, overnight 5-minute HRV curves, sleep architecture, and Body Battery directly via the official Garmin Connect Personal API without requiring Python or OAuth console login.

#### Scenario: Synchronizing with Personal API Key only
- **WHEN** an athlete triggers synchronization with a configured Garmin Personal API Key and no classic OAuth tokens
- **THEN** the Node.js Personal API sync engine SHALL populate `data/activities/`, `data/streams/`, `data/daily/`, `data/athlete/profile.json`, `data/history.csv`, and `data/sync_state.json` while emitting live SSE progress updates.

### Requirement: Single-File Self-Extracting Beta Installer and Sanitized Distribution
The packaging system SHALL generate zero-credential, cross-platform distribution bundles for Windows (`Cortex-Run-Beta-Setup.exe` and `.zip`) and Linux (`Cortex-Run-Beta-Linux.run` and `.tar.gz`) containing native platform launchers and standard desktop integrations.

#### Scenario: Extracting and installing from Cortex-Run-Beta-Setup.exe on Windows
- **WHEN** a new user executes `Cortex-Run-Beta-Setup.exe`
- **THEN** the installer SHALL extract the application files, preserve any pre-existing user database files on upgrade, create a Desktop shortcut, and launch the local observatory with an empty, sanitized database skeleton.

#### Scenario: Executing Cortex-Run-Beta-Linux.run on Linux
- **WHEN** a Linux user executes `chmod +x Cortex-Run-Beta-Linux.run && ./Cortex-Run-Beta-Linux.run`
- **THEN** the installer SHALL extract the application to `~/.local/share/cortex-run` (or custom prefix), preserve existing user data on upgrade, register an XDG application menu and Desktop entry (`cortex-run.desktop`), create a symlink in `~/.local/bin/cortex-run`, and launch the web observatory in the default browser.

### Requirement: Interactive Secure Credential Prompt
The onboarding installer SHALL prompt the user interactively for Garmin Connect account email and password when console OAuth mode is used, enmasking sensitive characters in the console without persisting plaintext passwords to disk.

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
- **THEN** it SHALL check for Node.js 18+ (and Python 3.10+ when using CLI tools), reporting clear instructions if any component is missing.

### Requirement: Clean Local Database Scaffolding
The onboarding system SHALL scaffold an isolated local database structure before executing the initial synchronization.

#### Scenario: Directory provisioning
- **WHEN** setting up a new athlete instance
- **THEN** the system SHALL create `data/activities/`, `data/streams/`, `data/daily/`, and `data/athlete/`, initializing `data/sync_state.json` and empty catalog files without retaining previous user data.

### Requirement: Initial Bootstrap Synchronization
The onboarding wizard SHALL trigger an initial historical synchronization to populate baseline athlete records, biometrics, and recent activities.

#### Scenario: First-run sync execution
- **WHEN** authentication credentials or Personal API Key are stored in the local user directory
- **THEN** the system SHALL download the athlete profile, recent sessions (including 1 Hz streams), and recent daily health metrics.

### Requirement: Automated Server Startup and Browser Launch
The onboarding installer SHALL start the Cortex Run local server and open the web observatory in the default browser upon completing setup.

#### Scenario: Launching the application
- **WHEN** initial setup finishes successfully
- **THEN** the installer SHALL start the Node.js server on port 3333 and open `http://localhost:3333` in the default web browser.

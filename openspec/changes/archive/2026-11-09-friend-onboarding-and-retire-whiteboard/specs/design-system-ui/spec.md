# Spec Delta

## MODIFIED Requirements

### Requirement: Real-Time SSE Reactivity
The interface SHALL update dynamically upon receiving Server-Sent Events from the backend.

#### Scenario: Receiving database change notification
- **WHEN** an SSE event (`sync_completed`) is received on `/api/live`
- **THEN** the client SHALL update reactive queries and refresh visual state without requiring a full page reload.

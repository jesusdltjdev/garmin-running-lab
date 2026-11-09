# Spec Delta

## REMOVED Requirements

### Requirement: Dynamic Widget Generation
- **Reason**: Retirada la pizarra experimental de IA para simplificar la aplicación hacia un observatorio 100% determinista y portable para distribución.
- **Migration**: Las consultas analíticas se visualizan a través de las 7 vistas nativas fijas de telemetría, biomecánica y fisiología.

### Requirement: State Persistence and Schema Validation
- **Reason**: Supresión de la persistencia de `data/ai_whiteboard.json` y del acoplamiento con estados temporales de IA.
- **Migration**: Ninguna necesaria; el archivo `data/ai_whiteboard.json` y su carga se retiran del repositorio.

### Requirement: Real-Time SSE Notification
- **Reason**: El evento SSE `ai_canvas_updated` queda obsoleto al no existir la vista de pizarra.
- **Migration**: El stream SSE `/api/live` se reserva exclusivamente para eventos de sincronización (`sync_completed`) y estado de la base de datos local.

### Requirement: Standard Analytical Template Catalog
- **Reason**: Las plantillas analíticas en memoria se integran como componentes fijos en las vistas dedicadas.
- **Migration**: Consultar el Laboratorio de Biomecánica (`BiomechanicsView`), Análisis de Carga (`LoadPmcView`) y Telemetría (`TelemetryLabView`).

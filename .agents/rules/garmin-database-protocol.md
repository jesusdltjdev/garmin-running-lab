# Protocolo Local Database First — Garmin Running Lab v2.0 ("Cortex Run")

En este espacio de trabajo, la IA debe seguir estrictamente estas pautas en cada turno:

0. **Continuidad y Memoria Histórica Obligatoria (`HANDOFF.md`)**:
   - Al iniciar cualquier interacción o sesión nueva (en este u otro equipo), leer SIEMPRE `HANDOFF.md` antes de actuar.
   - Confirmar en la respuesta al usuario que se ha leído `HANDOFF.md`, resumiendo el estado actual y los últimos cambios reconocidos.
   - Ante cualquier cambio en código, scripts, ejecutables o base de datos, actualizar obligatoriamente `HANDOFF.md`.
   - Ejecutar `npm test` y verificar que la suite pase al 100%.

1. **Mirar siempre primero la base de datos local**:
   - `data/activities/_index.json` y `data/activities/{id}.json` (detalle v2 con Running Dynamics, zonas de potencia/FC, splits tipados y clima).
   - `data/streams/{id}.json` (telemetría 1 Hz de 24 canales + polilínea GPS).
   - `data/daily/{YYYY-MM-DD}.json` y `data/history.csv` (biometría diaria v2 con curvas nocturnas HRV cada 5 min, hipnograma, Readiness, estrés, respiración y NEAT).
   - `data/athlete/profile.json`, `data/athlete/records.json`, `data/athlete/workouts.json` y `data/sync_state.json`.
   - Especificaciones técnicas y fórmulas en `specs/00-MASTER-SDD-ROADMAP.md` .. `specs/04-SYSTEM-ARCHITECTURE-SPEC.md`.
2. **Si todos los datos requeridos existen**, usarlos directamente sin llamar al MCP de Garmin (**Zero-MCP Redundancy**).
3. **Si falta alguna carrera, stream 1 Hz o métrica diaria solicitada**:
   - Ejecutar `node scripts/sync-incremental.mjs [limit]` (o llamar al MCP de Garmin y ejecutar `node scripts/update-history.mjs YYYY-MM-DD`).
   - Verificar que los datos quedan persistidos en `data/` y `data/sync_state.json`.
4. Proceder con el análisis fisiológico y biomecánico empleando los datos locales consolidados.

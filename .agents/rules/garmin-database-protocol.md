---
description: Protocolo Database-First para Garmin Running en este workspace
trigger: always_on
---

# Protocolo Local Database First (Garmin Running)

En este espacio de trabajo, la IA debe seguir estas pautas:
1. **Mirar siempre primero la base de datos local** (`data/activities/_index.json`, `data/activities/{id}.json`, `data/daily/`, `data/history.csv`, `data/sync_state.json`).
2. **Si todos los datos requeridos existen**, usarlos directamente sin llamar al MCP de Garmin.
3. **Si falta alguna carrera o métrica solicitada**:
   - Llamar al MCP de Garmin (o ejecutar `node scripts/sync-incremental.mjs`).
   - Persistir de inmediato los datos descargados en la base de datos (`data/activities/{id}.json`, `data/activities/_index.json`, `data/sync_state.json`).
4. Proceder con el análisis solicitado empleando los datos locales consolidados.

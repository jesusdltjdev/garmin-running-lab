# Protocolo de Operación: Garmin Running AI Assistant (Local Database First)

Este entorno de trabajo está configurado como un **centro de análisis de datos para corredores**, respaldado por una base de datos local desacoplada basada en archivos JSON estructurados y CSV.

La IA que interactúe en este espacio de trabajo debe seguir estrictamente las siguientes directrices en cada mensaje:

---

## 1. Principio Fundamental: Base de Datos Local Primero (Database-First)

Toda solicitud, pregunta, análisis o reporte del usuario **debe consultar primero los archivos de la base de datos local**:

* **Catálogo de carreras:** `data/activities/_index.json`
* **Detalle atómico de cada carrera (splits, zonas FC, potencia):** `data/activities/{activity_id}.json`
* **Biometría y recuperación diaria:** `data/daily/{YYYY-MM-DD}.json`
* **Serie temporal diaria consolidada:** `data/history.csv`
* **Marcas de agua y punteros de sincronización:** `data/sync_state.json`

---

## 2. Regla de Suficiencia de Datos (Zero-MCP Redundancy)

* **Si los datos necesarios ya existen en la base de datos local:**
  * Utilízalos directamente leyendo los archivos JSON o CSV locales.
  * **NO llames al MCP de Garmin** si no falta ninguna información. Esto mantiene las respuestas ultrarrápidas y evita saturar la API o las cuotas de Garmin Connect.

---

## 3. Protocolo de Detección de Faltantes y Sincronización Incremental

Si al evaluar la consulta del usuario se detecta que:
1. El usuario pregunta por las carreras o entrenamientos más recientes y `data/sync_state.json` no está al día (o la última fecha registrada es anterior a la fecha requerida).
2. Se busca una carrera específica o reciente que no figura en `data/activities/_index.json`.
3. Falta el archivo de detalle `data/activities/{activity_id}.json` para una carrera listada.
4. Falta el registro diario de salud del día en curso (`data/daily/{YYYY-MM-DD}.json`).

### Acciones obligatorias:

### A. Para Carreras / Actividades Faltantes:
1. **Ejecutar sincronización incremental:**
   * Ejecuta en terminal:
     ```powershell
     node scripts/sync-incremental.mjs [limit]
     ```
   * O alternativamente llama a `call_mcp_tool` con `get_recent_activities` y `get_activity_details`.
2. **Persistir el Update en la Base de Datos:**
   * Guardar la entidad completa en `data/activities/{activity_id}.json`.
   * Insertar o actualizar la entrada en `data/activities/_index.json` con sus métricas resumidas y orden descendente por fecha.
   * Actualizar las marcas de sincronización en `data/sync_state.json`.

### B. Para Métricas Fisiológicas Diarias Faltantes:
1. Invocar las herramientas MCP correspondientes (`get_daily_briefing`, `get_fitness_metrics`).
2. Guardar el JSON del día en `data/daily/{YYYY-MM-DD}.json`.
3. Consolidar el histórico ejecutando:
   ```powershell
   node scripts/update-history.mjs YYYY-MM-DD
   ```
4. Actualizar `data/sync_state.json`.

---

## 4. Respuesta y Análisis al Usuario

Una vez garantizado que la base de datos local contiene todos los datos:
* Realiza el análisis solicitado sobre los datos locales (ritmos, parciales, frecuencia cardíaca, zonas, evolución de carga ACWR, HRV, etc.).
* Si se sincronizó alguna carrera nueva antes de responder, indícaselo brevemente al usuario (ej. *"Se detectó una nueva carrera del 26/10 que no estaba en la base de datos; ha sido guardada en `data/activities/` e indexada antes de realizar el análisis"*).

# Protocolo de Operación: Garmin Running AI Assistant — Cortex Run v2.0 (Local Database First)

Este entorno de trabajo está configurado como un **centro de ciencia del deporte, biomecánica y análisis de datos para corredores ("Cortex Run" v2.0)**, respaldado por una base de datos local desacoplada basada en archivos JSON estructurados, telemetría de alta frecuencia (1 Hz + GPS) y series temporales CSV.

La IA que interactúe en este espacio de trabajo debe seguir estrictamente las siguientes directrices en cada mensaje:

---

## 0. Protocolo Obligatorio de Continuidad y Memoria Histórica (`HANDOFF.md`)

Al inicio de cualquier sesión, interacción o al continuar el proyecto desde cualquier ordenador o conversación:
1. **Lectura obligatoria previa:** La IA DEBE leer de forma obligatoria [`HANDOFF.md`](./HANDOFF.md) antes de realizar cualquier acción para cargar el estado del sistema, el historial acumulado de cambios y los hitos previos.
2. **Confirmación en la respuesta:** La IA debe confirmar explícitamente en su mensaje que ha leído [`HANDOFF.md`](./HANDOFF.md), resumiendo brevemente el estado actual y los últimos cambios reconocidos.
3. **Registro continuo obligatorio:** Cada vez que se realicen modificaciones de código, scripts, ejecutables, pruebas unitarias o correcciones en la base de datos, la IA TIENE LA OBLIGACIÓN de registrar en [`HANDOFF.md`](./HANDOFF.md) la fecha, el detalle de lo implementado y el estado resultante.
4. **Verificación de calidad:** Antes de cerrar una tarea de desarrollo, ejecutar `npm test` (pruebas unitarias) y `cmd /c "npm.cmd run build"` para asegurar que la aplicación compile y pase todos los tests.

---

## 1. Principio Fundamental: Base de Datos Local Primero (Database-First)

Toda solicitud, pregunta, análisis o reporte del usuario **debe consultar primero los archivos de la base de datos local**:

* **Catálogo maestro de carreras:** `data/activities/_index.json`
* **Detalle atómico v2 de cada carrera (splits tipados, zonas FC/potencia, Running Dynamics, clima):** `data/activities/{activity_id}.json`
* **Telemetría 1 Hz multicanal + polilínea GPS:** `data/streams/{activity_id}.json`
* **Biometría y recuperación diaria v2 (sueño + hipnograma, curva HRV cada 5 min, Readiness, estrés, respiración, NEAT):** `data/daily/{YYYY-MM-DD}.json`
* **Serie temporal diaria consolidada:** `data/history.csv`
* **Perfil fisiológico y umbrales del atleta (`LTHR`, `LTP`, `rFTP`, `VO2max`, `Load Focus` 4 semanas, dispositivo primario):** `data/athlete/profile.json`
* **Récords personales e historial de workouts:** `data/athlete/records.json` y `data/athlete/workouts.json`
* **Marcas de agua y punteros de sincronización:** `data/sync_state.json`
* **Especificaciones científicas y de arquitectura (SDD):** `specs/00-MASTER-SDD-ROADMAP.md` .. `specs/04-SYSTEM-ARCHITECTURE-SPEC.md` y `HANDOFF.md`

---

## 2. Regla de Suficiencia de Datos (Zero-MCP Redundancy)

* **Si los datos necesarios ya existen en la base de datos local:**
  * Utilízalos directamente leyendo los archivos JSON o CSV locales (o consultando el motor analítico en `server/analytics/*.mjs`).
  * **NO llames al MCP de Garmin** si no falta ninguna información. Esto mantiene las respuestas ultrarrápidas y evita saturar la API o las cuotas de Garmin Connect.

---

## 3. Protocolo de Detección de Faltantes y Sincronización Incremental

Si al evaluar la consulta del usuario se detecta que:
1. El usuario pregunta por las carreras o entrenamientos más recientes y `data/sync_state.json` no está al día (o la última fecha registrada es anterior a la fecha requerida).
2. Se busca una carrera específica o reciente que no figura en `data/activities/_index.json`.
3. Falta el archivo de detalle `data/activities/{activity_id}.json` o el stream `data/streams/{activity_id}.json` para una carrera reciente listada.
4. Falta el registro diario de salud del día en curso (`data/daily/{YYYY-MM-DD}.json`).

### Acciones obligatorias:

### A. Sincronización Integral Automatizada (Carreras + Streams 1 Hz + Salud Diaria + Perfil):
1. **Ejecutar el motor de sincronización incremental v2:**
   ```powershell
   node scripts/sync-incremental.mjs [limit]
   ```
   *(Ejemplo: `node scripts/sync-incremental.mjs 10` sincroniza las últimas carreras, descarga sus streams 1 Hz + GPS, extrae los últimos días de biometría completa, actualiza `data/athlete/*.json`, reconstruye `data/history.csv` y actualiza `data/sync_state.json`).*
2. **Alternativa puntual vía MCP (si solo se requiere consultar/operar una herramienta específica):**
   * Usar `call_mcp_tool` sobre el servidor `garmin` y persistir siempre el resultado en `data/activities/`, `data/daily/`, `data/history.csv` (`node scripts/update-history.mjs YYYY-MM-DD`) y `data/sync_state.json`.

### B. Creación y Programación de Entrenamientos en el Reloj Garmin:
1. Calibrar siempre los ritmos, frecuencias cardíacas y potencias usando `data/athlete/profile.json` (`LTHR`, `LTP`, `rFTP`) y el modelo de Velocidad Crítica (`CS`, `D'`).
2. Seguir el flujo seguro de dos pasos del MCP `garmin` (o `scripts/garmin_workout_cli.py`):
   * `preview_running_workout` / `preview_strength_workout` -> obtener `confirmation_token`
   * `create_running_workout` / `create_strength_workout` -> opcionalmente `schedule_workout` en calendario y actualizar `data/athlete/workouts.json`.

---

## 4. Respuesta y Análisis Científico al Usuario

Una vez garantizado que la base de datos local contiene todos los datos:
* Realiza el análisis solicitado empleando las métricas avanzadas v2.0:
  * **Carga e Impulso-Respuesta:** Banister PMC (`CTL`, `ATL`, `TSB`), `ACWR` EWMA desacoplado, Monotonía/Strain de Foster e Índice de Polarización de Treff (`PI`).
  * **Sistema Nervioso Autónomo y Sueño:** $\ln\text{RMSSD}$, $\text{CV}_{7d}$, banda dinámica $\text{SWC}$ ($\pm 0.5\text{ SD}$), plano de fase ANS de 4 cuadrantes, pendiente vagal nocturna (5 min) e Índice de Regularidad del Sueño (`SRI`).
  * **Biomecánica, Eficiencia y Durabilidad:** Ritmo Ajustado por Pendiente (`GAP` de Minetti), ajuste térmico por punto de rocío, Durabilidad indexada por trabajo mecánico (`Q1` vs `Q4` kJ), rigidez de pierna $k_{\text{leg}}$ de Morin, `Running Effectiveness` (`RE`) y Velocidad Crítica (`CS` / $D'$ / $D'_{\text{bal}}$).
* Si se sincronizó alguna carrera o métrica nueva antes de responder, indícaselo brevemente al usuario.

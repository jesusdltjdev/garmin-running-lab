# SPEC-01: Auditoría Técnica Forense (v1.0) y Catálogo Completo de Capacidades API Garmin

---

## 1. Auditoría Forense del Sistema Actual (v1.0)

Tras inspeccionar línea por línea `server.mjs`, `public/index.html`, `scripts/*.mjs`, `SPEC-GARMIN-DATA-ENGINE.md` y los datos en `data/`, se identificaron **12 deficiencias críticas** agrupadas en errores matemáticos, pérdida masiva de datos, limitaciones arquitectónicas y deuda visual:

### 1.1. Errores Matemáticos y Fisiológicos Críticos
1. **Doble Suavizado Erróneo en el Modelo Banister PMC (`server.mjs`, líneas 85–93):**
   * *Fallo:* El código alimenta `rows[i].acute_load` dentro de las medias móviles exponenciales de 42 días (`CTL`) y 7 días (`ATL`). Sin embargo, `acute_load` de Garmin **ya es la suma ponderada de EPOC de 7 días** (~100–500), **no** el impulso diario de entrenamiento. Aplicar una EWMA de 7 y 42 días sobre una suma móvil de 7 días distorsiona por completo la magnitud y fase de `CTL`, `ATL` y `TSB` (mostrando `CTL = 289, TSB = +118` con apenas 11 km semanales).
   * *Solución v2:* Calcular el **Impulso Diario Real** a partir de las actividades de cada fecha (TRIMP exponencial de Banister, luTRIMP de Lucía, rTSS por GAP y Power RSS por potencia normalizada, además de `activityTrainingLoad` nativo de Garmin) con carga `0` en días de descanso, y mantener en paralelo el túnel oficial de Carga Aguda/Crónica de Garmin (`dailyTrainingLoadAcute` vs `dailyTrainingLoadChronic`).
2. **Desacoplamiento Aeróbico Ciego al Desnivel (`server.mjs`, líneas 143–162):**
   * *Fallo:* Calcula `avg_speed_mps / avg_heart_rate` dividiendo la carrera en dos mitades crudas de splits kilométricos sin ajustar por pendiente ni excluir la fase inicial de inercia cardíaca (primeros 8–10 min de cinética de $\dot{V}\text{O}_2$). En carreras con subida en la segunda mitad (ej. `24866582078`, donde el Km 4 sube `+30 m`), diagnostica falsamente una deriva cardíaca grave cuando en realidad el corredor reguló perfectamente su esfuerzo en cuesta.
   * *Solución v2:* Utilizar **Velocidad Ajustada por Pendiente (GAP)** de Minetti (2002) y `directGradeAdjustedSpeed` 1 Hz + **Desacoplamiento Potencia:FC ($Pw:HR$)** excluyendo el calentamiento inicial.
3. **HRV en Escala Lineal y Bandas Hardcodeadas (`public/index.html`, línea 929; `server.mjs`, línea 96):**
   * *Fallo:* La interfaz dibuja una banda fija `80–108 ms` codificada en duro en el HTML, y el backend usa RMSSD crudo sin transformación logarítmica ni Coeficiente de Variación ($\text{CV}$). En fisiología autonómica, RMSSD sigue una distribución log-normal sesgada; además, no distingue entre recuperación parasimpática genuina e **hiperactividad parasimpática por sobrecarga funcional (FOR)**.
   * *Solución v2:* Implementar $\ln(\text{RMSSD})$, media móvil de 7 días $\ln\text{RMSSD}_{7d}$, $\text{CV}_{\ln\text{RMSSD}}$ (%) y corredor dinámico individual **SWC** ($\pm 0.5 \times \text{SD}_{28d}$), junto al plano de fase autonómico de 4 cuadrantes ($\ln\text{RMSSD}$ vs $\text{RHR}$).
4. **Volumen Semanal Anclado a la Última Carrera en Lugar del Calendario Real (`server.mjs`, línea 182):**
   * *Fallo:* `latestDate = new Date(activities[0].start_time)`. Si el corredor lleva 6 días descansando, el panel sigue diciendo que esta semana corrió los kilómetros de hace 6–13 días atrás.
   * *Solución v2:* Anclar a la fecha real del sistema/calendario ISO (Lunes–Domingo) y ventana móvil de 7/28/90 días.
5. **Ejes Truncados y Clasificación Polarizada Histórica Estática (`public/index.html`, línea 1255; `server.mjs`, línea 207):**
   * *Fallo:* El eje Y de $\dot{V}\text{O}_2\max$ está fijado a `min: 50, max: 56` (ocultando cualquier valor fuera de ese rango). La distribución polarizada suma todas las carreras históricas sin ventana temporal (4/8/12 semanas) ni Índice de Polarización de Treff.

### 1.2. Pérdida del ~85% de los Datos del Garmin Forerunner 265
El sondeo empírico sobre la cuenta y el reloj **Forerunner 265** demostró que el sistema v1.0 ignoraba:
* **21 de las 28 herramientas del servidor MCP `garmin`** (clima de actividad, estrés diario, respiración, pasos/NEAT, composición corporal, Endurance Score, Hill Score, récords oficiales, series de fuerza y las **8 herramientas de creación/previsualización/programación de entrenamientos en el reloj**).
* **Dinámica de Carrera avanzada en cada actividad:** Cadencia (`averageRunCadence`), Tiempo de Contacto con el Suelo (`groundContactTime` ms), Longitud de Zancada (`strideLength` cm), Oscilación Vertical (`verticalOscillation` cm), Ratio Vertical (`verticalRatio` %), Trabajo Mecánico Total (`totalWork` / `sumAccumulatedPower`), Velocidad Ajustada en Pendiente (`avgGradeAdjustedSpeed`), FC de Recuperación a 2 min (`recoveryHeartRate` bpm), Pérdida Hídrica Estimada (`waterEstimated` ml), Percepción Subjetiva de Esfuerzo (`directWorkoutRpe` y `directWorkoutFeel`), Impacto en Body Battery (`differenceBodyBattery`) y Carga EPOC exacta de la sesión (`activityTrainingLoad`).
* **Telemetría 1 Hz (24 canales) y Polilínea GPS:** Ruta exacta lat/lon, velocidad, GAP, FC, potencia (W), energía acumulada, cadencia, GCT, oscilación vertical, altitud, temperatura y Performance Condition segundo a segundo.
* **Zonas de Potencia en Carrera (`power_zones`) y Splits Tipados (`typed_splits`):** Separación exacta entre tramos `RWD_RUN`, `RWD_WALK` e intervalos estructurados.
* **Umbrales Fisiológicos Autodetectados (`lactate_threshold` & `hr_zones`):** LTHR (`178 bpm`), Velocidad de Umbral (`4:39 /km`), Potencia Funcional en Carrera rFTP (`352 W`, `4.96 W/kg`) y zonas reales configuradas por `%LTHR`.
* **Balance de Carga de 4 Semanas (`mostRecentTrainingLoadBalance`):** Foco Aeróbico Bajo (`341` vs meta `258–586`), Aeróbico Alto (`290` vs meta `341–669` $\rightarrow$ `AEROBIC_HIGH_SHORTAGE`) y Anaeróbico (`89` vs meta `109–327`).
* **Cinética Nocturna del Sueño (`hrvData` + `sleepLevels`):** ~97 lecturas de HRV cada 5 minutos durante la noche, hipnograma exacto, horarios de inicio/fin para calcular regularidad circadiana (SRI) y necesidad dinámica de sueño (`sleepNeed`).

### 1.3. Deuda Arquitectónica y Estética en el Frontend
* Monolito HTML de 1.276 líneas usando `cdn.tailwindcss.com` en tiempo de ejecución (no apto para producción, lento al pintar, sin tipado TypeScript ni modularización).
* Estética genérica de tarjetas planas sin jerarquía tipográfica tabular, sin mapas GPS, sin explorador de correlaciones, sin simulador de carga/tapering, sin lector de informes Markdown y sin estudio interactivo de entrenamientos para el reloj.

---

## 2. Catálogo Exhaustivo de Capacidades API (Garmin MCP + Garmin Connect)

Nuestra arquitectura v2.0 explota dos canales sancionados y complementarios sobre la misma sesión OAuth (`~/.garmin_mcp_tokens`):

### 2.1. Las 28 Herramientas Nativas del Servidor `garmin-mcp` (Lectura + Escritura Segura)

| Categoría | Herramienta MCP | Uso en Garmin Running Lab v2.0 |
| :--- | :--- | :--- |
| **Matutino / Salud** | `get_daily_briefing` | Snapshot matutino unificado (sueño, HRV, Body Battery, Readiness, carga, RHR). |
| | `get_sleep` | Duración, puntuación, fases profundo/REM/ligero/despierto, HRV nocturno, SpO2, respiración. |
| | `get_hrv_status` | Serie de hasta 90 días de HRV nocturno, pico de 5 min, media 7d y banda basal Garmin. |
| | `get_body_battery` | Curva intradía completa (`timeline`), máximo matutino, mínimo, carga y drenaje. |
| | `get_training_readiness` | Score 0–100, nivel (`PRIME`, `HIGH`, `MODERATE`, `LOW`), horas de recuperación y factores. |
| | `get_resting_heart_rate` | Tendencia de 28 días de FC basal y media móvil. |
| | `get_stress` | Estrés autonómico medio/máximo, minutos en descanso/bajo/medio/alto y serie temporal. |
| | `get_respiration` | Frecuencia respiratoria en sueño vs vigilia (alerta temprana respiratoria/metabólica). |
| | `get_steps_and_calories` | Pasos diarios (NEAT), gasto calórico activo y basal (BMR), pisos y minutos de intensidad. |
| | `get_body_composition` | Peso corporal (`kg`), % grasa, % agua, masa muscular (`kg`) y masa ósea (ventana 90d). |
| | `get_weekly_summary` | Agregados de 12 semanas para `steps`, `stress` e `intensity_minutes`. |
| **Rendimiento** | `get_training_load` | Carga diaria, ATL, CTL, ratio ACWR % y estado Garmin (`PRODUCTIVE`, `RECOVERY`, etc.). |
| | `get_fitness_metrics` | $\dot{V}\text{O}_2\max$ carrera/ciclismo, Fitness Age y predicciones 5K, 10K, 21K y 42K. |
| | `get_endurance_score` | Puntuación de resistencia aeróbica acumulada y desglose por deporte. |
| | `get_hill_score` | Puntuación en subida: fuerza en cuesta + resistencia en cuesta. |
| | `get_personal_records` | Los 12 récords oficiales registrados en Garmin Connect (1K, Milla, 5K, 10K, tirada más larga). |
| **Actividades** | `get_recent_activities` | Listado rápido de hasta 50 actividades recientes (carrera, fuerza, ciclismo, caminata). |
| | `get_activity_details` | Resumen de actividad, splits kilométricos y zonas de frecuencia cardíaca. |
| | `get_activity_weather` | Temperatura real, sensación térmica, punto de rocío (`dew_point`), humedad % y viento. |
| | `get_strength_sets` | Desglose serie por serie de sesiones de fuerza: ejercicios, repeticiones, kg y tonelaje total. |
| **Reloj / Workouts (WRITE)** | `list_workouts` | Catálogo de plantillas estructuradas guardadas en Garmin Connect. |
| | `preview_running_workout` | Validación en seco + resumen + `confirmation_token` criptográfico para sesiones de carrera. |
| | `create_running_workout` | Sube el entrenamiento estructurado (calentamiento, bloques repetidos, ritmos objetivo) a Garmin. |
| | `preview_strength_workout` | Resolución de ejercicios al catálogo oficial de Garmin + `confirmation_token`. |
| | `create_strength_workout` | Sube rutinas de fuerza específica para corredores al catálogo de Garmin Connect. |
| | `schedule_workout` | Programa cualquier entrenamiento en una fecha `YYYY-MM-DD` (sincronización automática al reloj). |
| | `unschedule_workout` | Retira un entrenamiento programado del calendario sin borrar la plantilla. |
| | `delete_workout` | Flujo seguro en dos pasos (preview $\rightarrow$ confirm) para limpiar plantillas antiguas. |

### 2.2. Enriquecimiento Profundo de Telemetría Forerunner 265 (`garmin_collector.py`)
Usando el cliente `garminconnect` instalado en el mismo entorno aislado de `garmin-mcp`, el sincronizador local extrae y persiste en disco (`data/`):
1. **`data/athlete/profile.json`**: Altura (`172 cm`), peso (`70.9 kg`), fecha de nacimiento, sexo, umbrales de lactato (`LTHR = 178 bpm`, `LTP = 4:39 /km`, `rFTP = 352 W`), zonas reales de FC/Potencia, días disponibles de entreno, dispositivo primario (`Forerunner 265`), foco de carga de 4 semanas (`Low Aerobic`, `High Aerobic`, `Anaerobic`), récords personales oficiales y zapatillas (`gear`).
2. **`data/activities/{id}.json` (Enriquecido y 100% retrocompatible)**: Conserva todos los campos v1 y añade `running_dynamics` (cadencia, GCT, zancada, oscilación vertical, ratio vertical), `power_zones`, `typed_splits`, `weather` (temperatura, punto de rocío, humedad, viento), `physiological_impact` (`activity_training_load`, `total_work_kj`, `recovery_hr_bpm`, `water_estimated_ml`, `body_battery_impact`, `rpe`, `workout_feel`, `gap_speed_mps`, `aerobic_te_message`), y coordenadas de inicio/fin + ubicación.
3. **`data/streams/{id}.json` (Telemetría 1 Hz compactada + Polilínea GPS)**: Serie temporal sincronizada (`t`, `dist`, `lat`, `lon`, `ele`, `hr`, `speed`, `gap_speed`, `power`, `work_kj`, `cadence`, `gct`, `vert_osc`, `vert_ratio`, `stride_len`, `perf_cond`, `body_battery`, `temp`) para análisis de durabilidad intra-sesión, cálculo exacto de mejores esfuerzos ($CS/D'$) y renderizado del oscilógrafo interactivo + mapa GPS coloreado.
4. **`data/daily/{YYYY-MM-DD}.json` (Enriquecido y 100% retrocompatible)**: Añade a los campos v1: `stress` (medio, máx, minutos por estado), `respiration` (sueño/vigilia), `steps_neat` (pasos, calorías activas/BMR, minutos vigorosos), `body_composition` (peso kg, % grasa, músculo kg), `sleep_kinetics` (horarios exactos inicio/fin, `sleep_need_min`, `restless_moments`, curva nocturna de HRV de 5 min e hipnograma resumido) y `load_balance` (túnel crónico y foco 4 semanas).

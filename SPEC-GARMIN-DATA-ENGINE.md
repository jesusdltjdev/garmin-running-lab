# SPEC-002: Garmin Running & Health Data Engine (Spec-Driven Architecture)

## 1. Visión y Objetivo
Transformar este entorno en un **centro de análisis de datos para corredores**, respaldado por una base de datos local desacoplada basada en archivos JSON estructurados y CSV. 

El sistema garantiza:
1. **Desacoplamiento de la API:** Todo análisis estadístico, correlación o reporte se realiza consultando los archivos locales, sin realizar peticiones redundantes a Garmin Connect.
2. **Sincronización Incremental (Watermarking):** Al solicitar un análisis, el motor detecta la última fecha/actividad registrada y extrae únicamente los datos faltantes hasta la fecha actual.
3. **Entidades Atómicas e Indexadas:** Cada actividad física se almacena en su propio archivo independiente (`data/activities/{activity_id}.json`), acompañado de un índice ligero (`_index.json`) para consultas de alta velocidad.
4. **Métricas Fisiológicas Diarias:** El estado de recuperación (sueño, HRV, Body Battery, carga aguda/crónica) se guarda por día (`data/daily/{YYYY-MM-DD}.json`) y se consolida en una serie temporal (`data/history.csv`).

---

## 2. Estructura de Directorios y Base de Datos Local

```
./
├── data/
│   ├── sync_state.json                 # Estado del puntero de sincronización (marcas de agua)
│   ├── history.csv                     # Serie temporal diaria consolidada (tabular)
│   ├── activities/
│   │   ├── _index.json                 # Catálogo indexado de todas las actividades
│   │   ├── {activity_id}.json          # Entidad atómica con detalles completos, splits y zonas FC
│   │   └── ...
│   └── daily/
│       ├── {YYYY-MM-DD}.json           # Snapshot fisiológico diario (sueño, HRV, carga, VO2max)
│       └── ...
├── scripts/
│   └── update-history.mjs              # Utilidad de actualización de CSV
├── reports/                            # Informes generados de análisis
└── SPEC-GARMIN-DATA-ENGINE.md          # Esta especificación
```

---

## 3. Esquemas de Datos (Data Schemas)

### 3.1. Estado de Sincronización (`data/sync_state.json`)
```json
{
  "last_synced_at": "2026-10-26T18:15:00+01:00",
  "activities": {
    "last_activity_id": "24838312621",
    "last_activity_timestamp": "2026-10-24T18:17:01.0",
    "total_count": 3
  },
  "daily": {
    "last_date": "2026-10-26",
    "total_days": 1
  }
}
```

### 3.2. Catálogo de Actividades (`data/activities/_index.json`)
Permite filtrar y seleccionar sesiones por fecha, distancia o tipo sin abrir cientos de archivos.
```json
[
  {
    "activity_id": "24838312621",
    "name": "Villa de Otura Carrera",
    "activity_type": "running",
    "start_time": "2026-10-24 18:17:01",
    "distance_km": 2.91,
    "duration_min": 24.3,
    "avg_pace_min_km": "8:21",
    "avg_heart_rate": 139,
    "max_heart_rate": 157,
    "training_effect_aerobic": 1.9,
    "calories": 217,
    "file_path": "data/activities/24838312621.json"
  }
]
```

### 3.3. Entidad Atómica de Actividad (`data/activities/{activity_id}.json`)
Almacena el desglose técnico y metabólico de la carrera:
* **Metadatos:** ID, nombre, tipo, fecha/hora de inicio.
* **Métricas globales:** Distancia, duración, velocidad media/máx, ritmo medio, calorías.
* **Métricas cardíacas y potencia:** FC media, FC máx, potencia media, normalizada y máxima.
* **Impacto fisiológico:** Training Effect Aeróbico y Anaeróbico (EPOC).
* **Altimetría:** Ganancia y pérdida de elevación en metros.
* **Splits kilométricos (`splits`):** Tiempo, ritmo, FC media y ganancia por kilómetro.
* **Distribución de Zonas de FC (`hr_zones`):** Segundos en Zona 1 (recuperación), Zona 2 (base aeróbica), Zona 3 (tempo), Zona 4 (umbral lactato), Zona 5 (anaeróbico).

### 3.4. Entidad Diaria de Salud y Fisiología (`data/daily/{YYYY-MM-DD}.json`)
Almacena el estado biológico del corredor:
* **Sueño (`sleep`):**
  * Puntuación de sueño (0–100) y calidad cualitativa.
  * Duración total, desglose de sueño profundo, ligero, REM y tiempo despierto.
  * Frecuencia respiratoria nocturna y eventos de inquietud.
* **Variabilidad de la Frecuencia Cardíaca (`hrv`):**
  * RMSSD medio nocturno (ms).
  * Estado (`BALANCED`, `UNBALANCED`, `LOW`).
  * Rango basal individual (baseline_low - baseline_high) y media móvil de 7 días.
* **Body Battery (`body_battery`):**
  * Nivel al despertar, recarga durante el sueño, drenaje diurno.
* **Frecuencia Cardíaca en Reposo (`rhr`):**
  * Pulso mínimo en reposo del día.
  * Desviación respecto a la media móvil histórica (`rhr_vs_baseline_bpm`).
* **Disposición al Entrenamiento (`training_readiness`):**
  * Score (0–100) y tiempo de recuperación requerido en horas.
* **Carga de Entrenamiento (`training_load`):**
  * Carga Aguda (ATL - últimos 7 días EPOC).
  * Carga Crónica (CTL - últimos 28 días).
  * Ratio Carga Aguda / Crónica (ACWR: zona óptima 0.8 - 1.3).
  * Estado actual (Recuperación, Productivo, Mantenimiento, Sobrecarga).
* **Rendimiento de Carrera (`running_fitness`):**
  * VO2 Máx para carrera.
  * Predicciones de carrera (5K, 10K, Media Maratón, Maratón).

---

## 4. Algoritmo de Sincronización Incremental (Incremental Sync)

Cuando se solicita un análisis:

```mermaid
flowchart TD
    A[Inicio: Solicitud de Análisis] --> B[Leer data/sync_state.json]
    B --> C{¿Existen registros?}
    C -->|No| D[Inicializar con fecha más antigua disponible]
    C -->|Sí| E[Obtener last_activity_timestamp y last_daily_date]
    D --> E
    E --> F[Consultar Garmin MCP: get_recent_activities]
    F --> G[Filtrar actividades con start_time > last_activity_timestamp]
    G --> H[Para cada nueva actividad: get_activity_details]
    H --> I[Guardar data/activities/ID.json y actualizar _index.json]
    I --> J[Identificar días faltantes entre last_daily_date y Hoy]
    J --> K[Para cada día: get_daily_briefing y get_fitness_metrics]
    K --> L[Guardar data/daily/YYYY-MM-DD.json y actualizar history.csv]
    L --> M[Actualizar data/sync_state.json]
    M --> N[Ejecutar Análisis localmente sobre archivos JSON/CSV]
    N --> O[Presentar Respuesta / Reporte al Usuario]
```

### Reglas de Sincronización:
1. **Evitar duplicaciones:** Si el archivo `data/activities/{id}.json` ya existe, se omite.
2. **Preservar el índice:** El archivo `_index.json` se mantiene siempre ordenado cronológicamente de forma descendente.
3. **Resiliencia de métricas diarias:** Si el día actual aún está en curso (por ejemplo, por la tarde), se registran los valores consolidados hasta el momento, marcando si el sueño corresponde a la noche previa.

---

## 5. Capacidades Analíticas Locales (Data Science para el Corredor)

Con la base de datos desacoplada en JSON, el asistente puede resolver preguntas analíticas avanzadas sin llamar a la API:
1. **Eficiencia Aeróbica (Pace:HR Ratio):** Evolución del ritmo en carrera a igualdad de pulsaciones en Zona 2 a lo largo de las semanas.
2. **Impacto del Sueño y HRV en el Rendimiento:** Correlación entre la calidad de sueño profundo/REM y la asimilación de entrenamientos exigentes.
3. **Control del Riesgo de Lesión (ACWR):** Detección de picos de carga aguda (spikes > 1.4) antes de que deriven en molestias o sobrentrenamiento.
4. **Evolución del Umbral y Proyecciones:** Análisis de tendencia de tiempos estimados de carrera en 5K y 10K cruzados con el volumen semanal.
5. **Análisis Pormenorizado de Sesiones:** Comparativa de parciales (splits) entre repeticiones de series o ritmos tempo.

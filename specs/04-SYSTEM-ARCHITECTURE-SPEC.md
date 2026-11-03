# SPEC-04: Arquitectura del Sistema Local-First v2.0, Esquemas de Datos y Contratos API

---

## 1. Visión Arquitectónica General

```mermaid
flowchart TB
    subgraph GarminCloud["Garmin Connect Cloud"]
        GC["Garmin API / OAuth Session (~/.garmin_mcp_tokens)"]
    end

    subgraph SyncLayer["Capa de Ingesta & Escritura Sancionada"]
        MCP["garmin-mcp v0.5.0 (stdio JSON-RPC: 28 Tools + Workouts Write)"]
        PY["scripts/garmin_collector.py (Enriquecimiento 1Hz, Biomecánica, Sueño 5min)"]
        SYNC["scripts/sync-incremental.mjs (Orquestador CLI & API)"]
    end

    subgraph LocalDB["Base de Datos Desacoplada Local-First (data/)"]
        IDX["data/activities/_index.json"]
        ACT["data/activities/{id}.json (Resumen + Splits + Zonas FC/Potencia + Biomecánica)"]
        STR["data/streams/{id}.json (Telemetría 1Hz 24 canales + Ruta GPS)"]
        DLY["data/daily/{YYYY-MM-DD}.json (Sueño + Curva HRV 5m + Estrés + NEAT + Readiness)"]
        CSV["data/history.csv (Serie consolidada diaria)"]
        ATH["data/athlete/profile.json & records.json & workouts.json"]
        ST["data/sync_state.json (Marcas de agua)"]
    end

    subgraph Backend["Servidor Node.js 24 (server.mjs + server/*)"]
        WATCH["Live fs.watch + Debounced SSE (/api/live)"]
        SCI["Motor Científico Puro (server/analytics/*.mjs)"]
        API["REST API (/api/v2/* + /api/summary retrocompatible)"]
        WB["Workout Bridge (Preview -> Create -> Schedule en Reloj)"]
    end

    subgraph Frontend["Aplicación Web React 19 + TS + Vite + Tailwind v4 (src/ -> dist/)"]
        UI["7 Vistas Bio-Telemetría + Mapa GPS + Oscilógrafo 1Hz + Workout Studio + Ctrl+K"]
    end

    GC <--> MCP
    GC <-- Lectura Profunda --> PY
    SYNC --> PY
    SYNC --> MCP
    PY --> LocalDB
    MCP <--> WB
    LocalDB --> SCI
    LocalDB -. fs.watch .-> WATCH
    SCI --> API
    WATCH --> UI
    API <--> UI
    WB <--> UI
```

---

## 2. Estructura del Proyecto en Disco

```text
c:\Users\Jesus\Desktop\Correr\
├── specs/                                  # Documentación Spec-Driven Development (SDD)
│   ├── 00-MASTER-SDD-ROADMAP.md
│   ├── 01-AUDIT-AND-API-CAPABILITIES.md
│   ├── 02-SPORTS-SCIENCE-ANALYTICS-SPEC.md
│   ├── 03-UX-UI-DESIGN-SYSTEM-SPEC.md
│   └── 04-SYSTEM-ARCHITECTURE-SPEC.md
├── HANDOFF.md                              # Ledger de continuidad para agentes IA
├── AGENTS.md / GEMINI.md                   # Reglas Local-Database-First actualizadas a v2
├── .agents/
│   ├── rules/garmin-database-protocol.md
│   └── skills/
│       ├── garmin-morning-analyst/SKILL.md # Analista matutino v2 (lnRMSSD, CV, SWC, Load Focus)
│       └── garmin-workout-architect/SKILL.md # Creación y programación de entrenos en el reloj
├── data/                                   # Base de datos Local-First (100% retrocompatible)
│   ├── sync_state.json
│   ├── history.csv
│   ├── athlete/
│   │   ├── profile.json                    # Biometría, LTHR, LTP, rFTP, zonas, Forerunner 265
│   │   ├── records.json                    # 12 Récords oficiales Garmin Connect
│   │   └── workouts.json                   # Caché local de biblioteca de entrenamientos Garmin
│   ├── activities/
│   │   ├── _index.json                     # Catálogo enriquecido ordenado desc
│   │   └── {activity_id}.json              # Entidad atómica v2 (retrocompatible con v1)
│   ├── streams/
│   │   └── {activity_id}.json              # Serie 1Hz compactada + Polilínea GPS
│   └── daily/
│       └── {YYYY-MM-DD}.json               # Snapshot diario v2 + Curva HRV nocturna 5min
├── reports/                                # Informes Markdown matutinos y longitudinales
├── scripts/
│   ├── garmin_collector.py                 # Colector profundo usando venv oficial garmin-mcp
│   ├── sync-incremental.mjs                # Sincronización incremental unificada (CLI + módulo)
│   ├── update-history.mjs                  # Consolidador tabular history.csv v2
│   └── ... (scripts existentes preservados)
├── server/
│   ├── analytics/
│   │   ├── math-utils.mjs                  # Regresión, percentiles, EWMA, Z-scores
│   │   ├── load-pmc.mjs                    # TRIMP, luTRIMP, rTSS, Power RSS, PMC real, Foster, ACWR
│   │   ├── autonomic-sleep.mjs             # lnRMSSD, CV, SWC, 4 Cuadrantes SNA, SRI, Pendiente HRV
│   │   ├── biomechanics-durability.mjs     # Morin k_leg/k_vert/DF/Fmax, Minetti GAP, RE, Durabilidad kJ
│   │   ├── critical-speed-race.mjs         # MMP 1Hz, CS & D', Treff PI, 4 Modelos Predicción, Clima
│   │   └── coach-prescriber.mjs            # Diagnóstico multimodal + Generador Workouts Garmin
│   ├── mcp-workout-bridge.mjs              # Cliente JSON-RPC seguro para preview/create/schedule
│   └── data-repository.mjs                 # Lectura en memoria con caché invalidada por fs.watch
├── server.mjs                              # Punto de entrada HTTP + SSE + estáticos dist/ (Puerto 3333)
├── src/                                    # Código fuente Frontend (React 19 + TypeScript + Tailwind v4)
│   ├── types/                              # Contratos TypeScript espejo de la API v2
│   ├── hooks/                              # useLiveGarminData (SSE + fetch reactivo)
│   ├── components/
│   │   ├── layout/                         # Sidebar, Topbar, CommandPalette (Ctrl+K), SyncModal
│   │   ├── charts/                         # Wrappers ECharts de alta precisión y temas
│   │   └── map/                            # GpsRouteMap (Leaflet Dark + Gradiente Dinámico + Cursor)
│   ├── views/
│   │   ├── CommandCenterView.tsx           # Vista 1: Centro de Mando 360°
│   │   ├── TelemetryLabView.tsx            # Vista 2: Telemetría 1Hz, GPS, Morin & Durabilidad
│   │   ├── AutonomicSleepView.tsx          # Vista 3: SNA, lnRMSSD, Hipnograma 5min & SRI
│   │   ├── LoadPmcView.tsx                 # Vista 4: PMC Real, Simulador Taper, Foster & Polarización
│   │   ├── CriticalSpeedRaceView.tsx       # Vista 5: CS/D', 4 Predictores & Calculadora Estrategia
│   │   ├── WorkoutStudioView.tsx           # Vista 6: Constructor & Push al Forerunner 265
│   │   └── ReportsScienceView.tsx          # Vista 7: Informes Markdown & Matriz Correlaciones X-Y
│   ├── App.tsx
│   └── main.tsx
├── dist/                                   # Build optimizado servido instantáneamente por server.mjs
├── tests/
│   └── analytics.test.mjs                  # Suite de pruebas científicas con node:test
└── package.json
```

---

## 3. Esquemas Extendidos de Datos (Retrocompatibles)

### 3.1. `data/activities/{activity_id}.json` (v2)
Mantiene intactas todas las claves de v1 (`activity_id`, `name`, `activity_type`, `start_time`, `duration_seconds`, `distance_meters`, `avg_heart_rate`, `max_heart_rate`, `avg_power`, `max_power`, `normalised_power`, `calories`, `elevation_gain_meters`, `elevation_loss_meters`, `avg_speed_mps`, `max_speed_mps`, `avg_pace_min_km`, `training_effect_aerobic`, `training_effect_anaerobic`, `splits`, `hr_zones`) y añade:
```json
{
  "schema_version": 2,
  "location_name": "Villa de Otura",
  "start_lat": 37.079358,
  "start_lon": -3.633345,
  "moving_duration_seconds": 2097.9,
  "avg_gap_speed_mps": 2.599,
  "min_elevation_meters": 781.2,
  "max_elevation_meters": 818.8,
  "running_dynamics": {
    "avg_cadence_spm": 163.2,
    "max_cadence_spm": 187.0,
    "avg_ground_contact_time_ms": 279.8,
    "avg_stride_length_cm": 94.35,
    "avg_vertical_oscillation_cm": 8.81,
    "avg_vertical_ratio_pct": 9.41,
    "total_steps": 5692
  },
  "physiological_impact": {
    "garmin_training_load": 73.07,
    "aerobic_te_label": "AEROBIC_BASE",
    "aerobic_te_message": "IMPROVING_AEROBIC_BASE_8",
    "anaerobic_te_message": "NO_ANAEROBIC_BENEFIT_0",
    "total_work_kj": 561.2,
    "recovery_hr_2min_bpm": 42,
    "water_estimated_ml": 583,
    "body_battery_Beginning_end_delta": -12,
    "workout_rpe": 3,
    "workout_feel": 75
  },
  "weather": {
    "temp_c": 26.4,
    "apparent_temp_c": 27.1,
    "dew_point_c": 14.2,
    "humidity_pct": 48,
    "wind_speed_kmh": 11.2,
    "condition": "Fair"
  },
  "power_zones": [
    { "zone_number": 1, "seconds_in_zone": 1593.9, "zone_low_boundary": 228 }
  ],
  "typed_splits": [
    { "type": "RWD_RUN", "distance_meters": 3570.5, "duration_seconds": 1342.0, "avg_hr": 156, "avg_power": 270, "avg_gct_ms": 278.1 }
  ],
  "has_stream": true
}
```

### 3.2. `data/streams/{activity_id}.json` (Formato Columnar Ultraligero)
Para minimizar tamaño en disco y acelerar la transferencia JSON al navegador (~15–35 KB por carrera en lugar de 500 KB verbosos), los canales 1 Hz se almacenan como arrays paralelos indexados:
```json
{
  "activity_id": "24866582078",
  "sample_count": 525,
  "channels": {
    "elapsed_s": [0, 4, 8],
    "distance_m": [0, 10.4, 21.1],
    "lat": [37.07935, 37.07941, 37.07949],
    "lon": [-3.63334, -3.63329, -3.63322],
    "elevation_m": [810.6, 810.8, 811.0],
    "hr_bpm": [112, 118, 124],
    "speed_mps": [2.61, 2.74, 2.82],
    "gap_speed_mps": [2.63, 2.76, 2.84],
    "power_w": [248, 265, 274],
    "work_kj": [0.0, 1.02, 2.11],
    "cadence_spm": [160, 162, 164],
    "gct_ms": [284, 280, 277],
    "vert_osc_cm": [8.9, 8.8, 8.7],
    "vert_ratio_pct": [9.5, 9.3, 9.2],
    "stride_cm": [97.8, 101.4, 103.1],
    "perf_cond": [0, 0, 2],
    "body_battery": [87, 87, 87],
    "temp_c": [24.0, 24.0, 24.0]
  }
}
```

---

## 4. Contratos de la API REST + SSE (`server.mjs`)

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/live` | Stream SSE en tiempo real (`connected`, `reload`, `sync_progress`). |
| `GET` | `/api/summary` | Endpoint v1 retrocompatible (usado por `abrir-visualizador.bat` y `launch.vbs`). |
| `GET` | `/api/v2/bootstrap` | Payload maestro instantáneo: perfil atleta, umbrales, estado diario, serie salud enriquecida ($\ln\text{RMSSD}$, CV, SWC, cuadrantes SNA, SRI), PMC corregido, modelo $CS/D'$, 4 predictores de carrera, foco de carga, récords, índice de carreras y prescripción IA del día. |
| `GET` | `/api/v2/activity/:id` | Detalle completo de una actividad + biomecánica Morin + durabilidad por cuartiles kJ + ajuste térmico + stream 1 Hz/GPS bajo demanda. |
| `GET` | `/api/v2/daily/:date` | Detalle profundo de una jornada específica incluyendo curva HRV de 5 min e hipnograma nocturno. |
| `GET` | `/api/v2/reports` | Lista todos los informes Markdown en `reports/` y su contenido para el lector editorial. |
| `POST` | `/api/v2/sync` | Ejecuta sincronización incremental en segundo plano con eventos SSE de progreso. |
| `GET` | `/api/v2/workouts` | Lista la biblioteca de entrenamientos de Garmin Connect (`list_workouts`). |
| `POST` | `/api/v2/workouts/preview` | Ejecuta `preview_running_workout` o `preview_strength_workout` vía MCP y devuelve resumen + `confirmation_token`. |
| `POST` | `/api/v2/workouts/create` | Crea el entrenamiento confirmado con `confirmation_token` y opcionalmente lo programa en `schedule_date` (`schedule_workout`). |
| `POST` | `/api/v2/workouts/schedule` | Programa un `workout_id` existente en una fecha `YYYY-MM-DD`. |
| `POST` | `/api/v2/workouts/delete` | Flujo seguro en dos pasos para eliminar una plantilla de entrenamiento. |

---

## 5. Estrategia de Verificación y Calidad

1. **Tests Unitarios Científicos (`tests/analytics.test.mjs`):** Ejecutados con el test runner nativo de Node 24 (`node --test`), verificando numéricamente:
   * Modelo Banister PMC (impulsos diarios vs días de descanso, ausencia de doble suavizado).
   * Polinomio de Minetti GAP (llano = ritmo idéntico, subida $+5\%$ = GAP más rápido, bajada suave $-5\%$ = ajuste fisiológico).
   * Biomecánica Masa-Resorte de Morin ($k_{\text{leg}}$, $k_{\text{vert}}$, $F_{\max}$, Duty Factor dentro de rangos biomecánicos humanos publicados: $k_{\text{leg}} \approx 8\text{–}16\text{ kN/m}$, $F_{\max} \approx 2.2\text{–}3.0\text{ BW}$).
   * Regresión lineal $CS$ y $D'$ sobre marcas conocidas ($R^2 > 0.98$).
   * $\ln\text{RMSSD}$, $\text{CV}_{7d}$, banda $\text{SWC}$ y clasificación en los 4 cuadrantes autonómicos.
   * Índice de Polarización de Treff ($\text{PI} > 2.00$ para 80/5/15 vs Piramidal 75/18/7).
2. **Compilación Estricta TypeScript + Vite (`npm run build`):** Cero errores de tipos (`tsc --noEmit`) y empaquetado limpio en `dist/`.
3. **Prueba End-to-End del Servidor (`http://localhost:3333`):** Verificación real con peticiones HTTP a `/api/summary`, `/api/v2/bootstrap`, `/api/v2/activity/24866582078` y `/api/v2/reports`.

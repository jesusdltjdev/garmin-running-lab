---
name: garmin-morning-analyst
description: Extrae cada mañana las métricas fisiológicas y de entrenamiento de Garmin Connect (sueño, HRV/VCF, Body Battery, pulso en reposo, carga de entrenamiento y VO2 máx) mediante el MCP de Garmin, evalúa el estado de recuperación para correr, genera un informe detallado con prescripción de entrenamiento y almacena los datos en JSON y CSV.
metadata:
  icon: directions_run
---

# Garmin Morning Runner Analyst Skill

Esta skill automatiza el análisis matutino integral para corredores a partir de los datos biométricos de Garmin Connect, basándose en la especificación [SPEC-001](../../../spec-garmin-morning-analyst.md).

## Flujo de Ejecución (Runbook)

Cuando se invoque esta skill (manualmente o mediante la automatización programada diaria), el agente debe ejecutar estrictamente los siguientes pasos:

### 1. Obtención de Datos de Garmin Connect
Utiliza las herramientas del servidor MCP `garmin`:

1. **Llamada Principal:** Invoca `get_daily_briefing(date=null)`.
   * Esta llamada obtiene en paralelo:
     * `sleep`: Duración, puntuación de sueño, fases (profundo, REM, ligero, despierto).
     * `hrv`: Estado actual (BALANCED / UNBALANCED / LOW), RMSSD nocturno, media de 7 días y banda basal.
     * `body_battery`: Nivel actual al despertar y recarga durante el sueño.
     * `training_readiness`: Puntuación de disposición (0-100) y tiempo de recuperación en horas.
     * `resting_heart_rate`: Frecuencia cardíaca en reposo y desviación respecto a la media móvil (`rhr_vs_baseline_bpm`).
     * `training_load`: Carga aguda actual (7 días EPOC) y rango óptimo.
   * *Manejo de contingencias:* Si alguna sección viene marcada en `sections_unavailable` (por ejemplo, si el sueño aún no cerró), utiliza las herramientas individuales específicas como respaldo (`get_sleep`, `get_hrv_status` o `get_training_load`).

2. **Llamada de Rendimiento:** Invoca `get_fitness_metrics(date=null)`.
   * Extrae el VO2 Máx para carrera y las predicciones de tiempo de carrera para 5K, 10K, Media Maratón y Maratón.

3. **Llamada de Contexto Reciente:** Invoca `get_recent_activities(limit=5)`.
   * Revisa los últimos entrenamientos completados (distancia, ritmo, FC media, Training Effect) para contextualizar la fatiga muscular acumulada.

---

### 2. Evaluación Fisiológica y Reglas de Decisión (Semáforo del Corredor)

Aplica el siguiente algoritmo de decisión para clasificar la jornada y generar la recomendación de carrera:

#### 🟢 SEMÁFORO VERDE: Día de Calidad / Ritmos Exigentes
* **Criterios (deben cumplirse todos o la gran mayoría):**
  * `readiness.score >= 75`
  * `hrv.status == "BALANCED"`
  * `body_battery.morning_level >= 80`
  * `rhr_vs_baseline_bpm <= +2.0`
* **Prescripción recomendada:**
  * Sesión principal de calidad: Series en pista, intervalos en subida, tempo run a ritmo de umbral o rodaje largo progresivo.
  * Zonas objetivo: Zona 3, Zona 4 o Zona 5.

#### 🟡 SEMÁFORO ÁMBAR: Base Aeróbica / Precaución
* **Criterios (se cumple al menos una de estas condiciones):**
  * `readiness.score` entre 50 y 74.
  * `hrv.status` en `UNBALANCED` durante 1 o 2 días solamente.
  * Sueño total entre 6h y 7h, o puntuación de sueño moderada (60–74).
  * `body_battery.morning_level` entre 50 y 79.
  * Desviación de `rhr_vs_baseline_bpm` entre +2.1 y +4.0 ppm.
* **Prescripción recomendada:**
  * Rodaje suave de acumulación estrictamente en **Zona 2** (conversacional, ritmo regenerativo).
  * Trabajo de fuerza preventiva, movilidad articular o descanso activo.
  * Prohibido superar el umbral de lactato o meter picos de alta intensidad.

#### 🔴 SEMÁFORO ROJO: Descanso Obligatorio / Recuperación Pasiva
* **Criterios (se cumple cualquiera de las siguientes):**
  * `readiness.score < 50`.
  * `hrv.status == "LOW"` o en `UNBALANCED` durante **3 o más días consecutivos**.
  * Sueño < 6 horas con alta inquietud o puntuación < 60.
  * `body_battery.morning_level < 50`.
  * Desviación de `rhr_vs_baseline_bpm >= +4.0 ppm` (alerta de infección incipiente o sobrentrenamiento).
* **Prescripción recomendada:**
  * Descanso total o caminata ligera (<30 min) / estiramientos suaves.
  * Priorizar hidratación, alimentación antiinflamatoria y descanso nocturno temprano.
  * No correr.

---

### 3. Registro Estructurado de Datos

#### A. Guardar JSON Diario
Escribe el archivo con todos los datos procesados en:
`data/daily/YYYY-MM-DD.json`
Siguiendo exactamente la estructura de `GarminDailyRecord` definida en [SPEC-001](../../../spec-garmin-morning-analyst.md#41-formato-de-almacenamiento-diario-datadailyyyyy-mm-ddjson).

#### B. Actualizar Histórico CSV
Ejecuta el script de sincronización con PowerShell o Node:
```powershell
node scripts/update-history.mjs YYYY-MM-DD
```
Esto asegurará que `data/history.csv` mantenga la serie temporal ordenada sin duplicados.

---

### 4. Generación del Informe Markdown Matutino

Crea el archivo legible en:
`reports/YYYY-MM-DD.md`

Utiliza la estructura completa definida en la plantilla:
1. **Encabezado & Semáforo:** Titular con el semáforo asignado y mensaje central.
2. **Cuadro de Mando:** Tabla con Readiness, HRV (RMSSD y baseline), Sueño (horas y desglose profundo/REM), Body Battery, FCR (con delta) y Carga Aguda.
3. **Análisis Fisiológico:** Explicación clínica clara y comprensible sobre la respuesta del sistema nervioso autónomo y la asimilación del entrenamiento.
4. **Prescripción de la Sesión:** Detalle estructurado de la sesión del día (calentamiento, parte principal y vuelta a la calma).
5. **Progreso Longitudinal:** VO2 Máx actual, tiempos predictivos (5K, 10K, 21K, 42K) y comentarios sobre la tendencia de la semana.

---

### 5. Salida en el Chat para el Usuario

El agente debe concluir la ejecución presentando un resumen ejecutivo y claro directamente en el chat:
* Semáforo asignado con un emoji visible (`🟢`, `🟡`, `🔴`).
* Métricas clave resumidas en 3 o 4 viñetas (Readiness, HRV nocturno vs basal, horas de sueño y Body Battery).
* Recomendación directa para hoy (ej. "Hoy toca rodaje suave de 45 min en Zona 2" o "Luz verde para sesión de series").
* Enlace en formato Markdown para abrir el informe completo:
  `[Ver informe completo de hoy](reports/YYYY-MM-DD.md)`

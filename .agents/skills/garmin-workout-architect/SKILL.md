---
name: garmin-workout-architect
description: Diseña, valida, previsualiza, crea y programa entrenamientos estructurados de carrera (intervalos, umbral noruego, VO2max, tiradas progresivas, zonas de ritmo/FC/potencia) y de fuerza específica para corredores directamente en el reloj Garmin Forerunner 265 mediante el flujo seguro de dos pasos del MCP de Garmin o el puente local.
metadata:
  icon: fitness_center
---

# Garmin Structured Workout Architect Skill ("Cortex Run" v2.0)

Esta skill permite al agente diseñar sesiones de carrera y fuerza científicamente calibradas a los umbrales reales del atleta y enviarlas directamente a **Garmin Connect** y al calendario del **Garmin Forerunner 265**.

## 1. Calibración Fisiológica Obligatoria (Local-First)

Antes de diseñar cualquier entrenamiento, lee siempre:
1. `data/athlete/profile.json`:
   * `lactate_threshold.lthr_bpm` (FC de umbral de lactato, ej. `178 bpm`).
   * `lactate_threshold.ltp_pace_min_km` y `ltp_speed_mps` (ritmo/velocidad de umbral óptico, ej. `4:39 /km` = `3.583 m/s`).
   * `lactate_threshold.rftp_watts` (potencia funcional en carrera, ej. `352 W`).
   * `load_focus_4w.feedback` (ej. `AEROBIC_HIGH_SHORTAGE` para priorizar sesiones de umbral sub-máximo).
   * `training_schedule` (días disponibles y días preferidos de tirada larga).
2. Último registro en `data/daily/YYYY-MM-DD.json`:
   * Verifica que el estado autonómico (`hrv.status`, `resting_hr.delta_7d_bpm`, `readiness_score`) sea compatible con la intensidad solicitada. Si el atleta está en **Semáforo Rojo** (`Q2_SYMPATHETIC_STRESS`), adviértele y ofrece adaptar la sesión a regenerativo o movilidad/fuerza ligera.

---

## 2. Reglas de Diseño Fisiológico de Sesiones

* **Base Aeróbica Z1–Z2 (Polarizada):**
  * Ritmo objetivo: `74% – 81%` de `CS`/`LTP` (aprox. `5:40 – 6:15 /km`), o FC `< 82% LTHR` (`132 – 146 bpm`).
* **Umbral Noruego Sub-CS (`AEROBIC_HIGH_SHORTAGE`):**
  * Bloques largos con recuperación corta para acumular tiempo en estado estable máximo de lactato sin vaciar $D'$: ej. `4 x 6 min` o `3 x 8 min` al `96% – 99% LTP` (`4:40 – 4:50 /km` / `168 – 176 bpm`), con `90 s` de trote suave entre bloques.
* **Intervalos $\dot{V}\text{O}_2\max$ / Capacidad $D'$:**
  * Bloques al `104% – 108% CS` (ej. `5 x 3 min` a `4:15 – 4:25 /km`), con recuperación `2 min` trote para recargar $D'_{\text{bal}}$ exponencialmente (Skiba et al., 2012).
* **Fuerza Específica para Corredores (Economía de Carrera & Rigidez $k_{\text{leg}}$):**
  * Prioriza ejercicios multiarticulares pesados/explosivos y sóleo/aquiles (` Bulgarian Split Squat`, `Romanian Deadlift`, `Single-Leg Calf Raise`, `Pogo Hops` pliométricos) evitando fallo muscular excéntrico antes de días clave.

---

## 3. Flujo Seguro en Dos Pasos hacia Garmin Connect

El servidor MCP `garmin` exige validación previa mediante un `confirmation_token` criptográfico antes de escribir en la cuenta de Garmin:

### Paso A: Previsualización y Validación
1. Lee el esquema de la herramienta MCP si vas a invocar `call_mcp_tool` directamente:
   * Carrera: `preview_running_workout`
   * Fuerza: `preview_strength_workout`
   *(Nota: En `preview_running_workout`, los ritmos objetivo se pasan en **segundos por kilómetro**, donde `pace_min_sec_per_km` es el límite más rápido/menor s/km y `pace_max_sec_per_km` es el límite más lento/mayor s/km).*
2. Muestra al usuario el resumen estructurado de pasos, duración estimada, zonas y el `confirmation_token` generado, y confirma si desea subirlo y en qué fecha desea agendarlo (si aún no lo indicó).

### Paso B: Creación y Programación en Calendario
1. Con confirmación del usuario, invoca:
   * `create_running_workout` o `create_strength_workout` pasando exactamente el mismo payload más `confirmation_token`.
2. Si el usuario indicó una fecha (`YYYY-MM-DD`), invoca `schedule_workout(workout_id, calendar_date)`.
3. Actualiza `data/athlete/workouts.json` (o ejecuta `node scripts/sync-incremental.mjs 3`) para mantener sincronizada la biblioteca local de entrenamientos que muestra el **Workout Studio** en `http://localhost:3333`.

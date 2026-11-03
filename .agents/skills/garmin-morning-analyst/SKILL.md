---
name: garmin-morning-analyst
description: Extrae y analiza cada mañana las métricas fisiológicas y de entrenamiento de Garmin Connect (sueño + SRI, lnRMSSD + CV + banda SWC, curva vagal nocturna cada 5 min, Body Battery, pulso en reposo, plano ANS de 4 cuadrantes, Banister PMC, ACWR desacoplado, foco de carga de 4 semanas y Velocidad Crítica CS/D'), genera un informe científico en Markdown y prescribe el entrenamiento óptimo.
metadata:
  icon: directions_run
---

# Garmin Morning Runner Analyst Skill v2.0 ("Cortex Run")

Esta skill automatiza el análisis matutino de precisión para corredores combinando la base de datos **Local-First** (`data/`) con los modelos fisiológicos de vanguardia documentados en [`specs/02-SPORTS-SCIENCE-ANALYTICS-SPEC.md`](../../../specs/02-SPORTS-SCIENCE-ANALYTICS-SPEC.md).

## Flujo de Ejecución (Runbook)

Cuando se invoque esta skill (manualmente o mediante automatización matutina), el agente debe ejecutar estrictamente los siguientes pasos:

### 1. Verificación Local-First y Sincronización Incremental
1. Comprueba `data/sync_state.json` y verifica si ya existe `data/daily/YYYY-MM-DD.json` (con datos de sueño y HRV cerrados para hoy) y las últimas carreras en `data/activities/_index.json`.
2. **Si falta el día de hoy o está incompleto (sin sueño/HRV cerrado):**
   * Ejecuta primero el colector profundo:
     ```powershell
     node scripts/sync-incremental.mjs 5
     ```
   * Si tras la sincronización alguna sección puntual siguiese pendiente, puedes consultar de respaldo el MCP `garmin` (`get_daily_briefing`, `get_fitness_metrics`) y consolidar con `node scripts/update-history.mjs YYYY-MM-DD`.
3. Lee también `data/athlete/profile.json` (`LTHR`, `LTP`, `rFTP`, `load_focus_4w`) para contextualizar umbrales y déficits de carga.

---

### 2. Evaluación Científica Multimodal (Semáforo ANS + Carga v2.0)

Evalúa la disposición del corredor combinando el **Plano de Fase Autonómico de 4 Cuadrantes (Plews 2013; Nuuttila 2022)** con las métricas de sueño y carga mecánica:

1. **Métricas Autonómicas Clave:**
   * Transformación logarítmica $\ln\text{RMSSD} = \ln(\text{HRV}_{\text{nocturno}})$, media móvil de 7 días $\ln\text{RMSSD}_{7d}$ y Coeficiente de Variación $\text{CV}_{7d}$ (menor CV = mayor estabilidad homeostática).
   * **Banda Dinámica de Cambio Mínimo Significativo ($\text{SWC}$):** media de 28 días $\pm 0.5 \times \text{SD}_{28d}$ (calculando $Z_{\text{HRV}}$ y $Z_{\text{RHR}}$).
   * **Pendiente Vagal Nocturna (`overnight_hrv_slope`):** regresión lineal sobre los bloques de 5 min de HRV durante la noche ($\text{ms/h}$); una pendiente positiva confirma restauración parasimpática progresiva antes de despertar.
   * **Higiene Circadiana:** Deuda de sueño acumulada de 14 días e **Índice de Regularidad del Sueño (`SRI`)** (Windred et al., 2024).

2. **Clasificación en los 4 Cuadrantes ANS y Semáforo:**

#### 🟢 SEMÁFORO VERDE (`Q1_PARASYMPATHETIC_SATURATION` / Óptimo)
* **Criterios:**
  * $\ln\text{RMSSD}$ dentro o por encima de la banda $\text{SWC}$ ($Z_{\text{HRV}} \ge -0.5$) y `hrv.status == "BALANCED"`.
  * Pulso en reposo estable o reducido ($Z_{\text{RHR}} \le +0.75$ o `delta_7d <= +2.0 bpm`).
  * `readiness_score >= 70`, sueño $\ge 6.8\text{ h}$ y `ACWR` desacoplado $< 1.35$.
* **Prescripción:**
  * Sesión de calidad orientada a corregir el déficit actual en `profile.load_focus_4w`:
    * Si `AEROBIC_HIGH_SHORTAGE`: **Umbral Noruego Sub-CS** (ej. `4 x 6 min` al `96–99% CS` / `LTHR - 4 bpm`, rec `90 s` trote).
    * Si `ANAEROBIC_SHORTAGE`: **Intervalos $\dot{V}\text{O}_2\max$ / $D'$** (ej. `5 x 3 min` al `104–108% CS`) o repeticiones neuromusculares de 200m/400m.
    * Si equilibrado o día de tirada larga: **Progresivo Aeróbico / Tempo**.

#### 🟡 SEMÁFORO ÁMBAR (`Q3_PARASYMPATHETIC_HYPERACTIVITY` o fatiga moderada)
* **Criterios:**
  * `readiness_score` entre `50` y `74`, o `hrv.status == "UNBALANCED"` (1–2 días), o $\text{CV}_{7d}$ elevado, o deuda de sueño moderada (`6.0–6.7 h`), o `TSB < -18` / `ACWR` en `1.30–1.49`.
* **Prescripción:**
  * **Base Aeróbica Estricta en Zona 1–2** (`72–79% CS`, `< 82% LTHR`) para preservar el Índice de Polarización de Treff ($\text{PI} > 2.0$) sin añadir estrés simpático.

#### 🔴 SEMÁFORO ROJO (`Q2_SYMPATHETIC_STRESS` / `Q4_ACUTE_FATIGUE`)
* **Criterios (cualquiera de ellos activa bloqueo de intensidad, incluso si el Readiness comercial de Garmin parece alto):**
  * `hrv.status == "LOW"` o $Z_{\text{HRV}} < -1.0$ acompañado de elevación de FC en reposo (`delta >= +3.5 bpm` o $Z_{\text{RHR}} > +1.0$).
  * `readiness_score < 50`, `body_battery < 50`, o sueño `< 5.8 h` / `sleep_score < 60`.
  * `ACWR` desacoplado $\ge 1.50$ con `TSB < -25`.
* **Prescripción:**
  * **Descanso total o Regenerativo Z1 puro** (`25–30 min` caminata o trote muy suave `< 72% LTHR`), hidratación, carbohidratos de reposición y adelanto de hora de sueño para mejorar el `SRI`.

---

### 3. Generación del Informe Markdown Matutino (`reports/YYYY-MM-DD.md`)

Guarda el informe completo en `reports/YYYY-MM-DD.md` con las siguientes secciones:
1. **Encabezado & Semáforo Clínico:** Estado (`🟢`/`🟡`/`🔴`), cuadrante ANS detectado y titular ejecutivo.
2. **Cuadro Biométrico de Precisión:** Tabla con `Readiness`, `HRV` (`ms`, `lnRMSSD`, `CV 7d`, banda `SWC` y pendiente nocturna `ms/h`), `FCR` (`bpm` y delta), `Sueño` (horas, fases REM/Profundo, `SRI` y deuda 14d), `Body Battery` y `Carga` (`CTL`, `ATL`, `TSB`, `ACWR` desacoplado y `Load Focus`).
3. **Diagnóstico Fisiológico y Autonómico:** Interpretación integrada de la respuesta vagal/simpática y asimilación mecánica de las últimas carreras (mencionando durabilidad `Q1-Q4` o rigidez $k_{\text{leg}}$ si hubo carrera ayer).
4. **Prescripción Exacta del Día:** Calentamiento, bloque principal con ritmos exactos calibrados a `CS`/`LTP`, pulso (`LTHR`) y potencia (`rFTP`), y enfriamiento. *(Indica al usuario que puede enviarlo en 1 clic a su Forerunner 265 desde el **Workout Studio** de la app web o pidiéndolo en el chat).*
5. **Rendimiento y Proyección:** $\dot{V}\text{O}_2\max$, Velocidad Crítica ($CS$ y $D'$) y tiempos ensemble (5K, 10K, 21K, 42K).

---

### 4. Respuesta Concisa en el Chat
Presenta un resumen directo con:
* Semáforo + Cuadrante ANS (`🟢` / `🟡` / `🔴`).
* 4 viñetas de alta densidad (`HRV + lnRMSSD + pendiente nocturna`, `FCR vs basal`, `Sueño + SRI`, `PMC TSB + Foco de Carga`).
* Sesión prescrita con ritmos y zonas exactos.
* Enlace clicable al reporte generado (`[reports/YYYY-MM-DD.md](file:///c:/Users/Jesus/Desktop/Correr/reports/YYYY-MM-DD.md)`) y recordatorio de que el panel interactivo está disponible en `http://localhost:3333`.

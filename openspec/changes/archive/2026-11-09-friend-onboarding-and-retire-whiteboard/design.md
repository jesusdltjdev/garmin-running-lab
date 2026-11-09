# Design

## Context

Cortex Run v2.5 opera con una arquitectura Local-First basada en JSON/CSV en `data/` y un colector Python (`garminconnect`). Para compartir la aplicación con amigos corredores, ciclistas o triatletas y permitirles usar sus propios modelos de inteligencia artificial (ChatGPT, Claude, Gemini, Cursor, Antigravity) de forma gratuita o avanzada, se requiere diseñar un centro integral de IA en la web con soporte multideporte (carrera, ciclismo, natación), un servidor local MCP integrado en segundo plano en `server.mjs`, un instalador ejecutable de onboarding seguro y retirar la pizarra experimental de IA.

---

## Estudio Empírico de Tamaños de Datos y Viabilidad para IAs Gratuitas

Se realizaron mediciones directas sobre la base de datos real del atleta (56 actividades, 33 streams 1 Hz, 42 días de biometría, carrera oficial 10K):

### Mediciones Reales en Disco y Estimación de Tokens

| Archivo / Conjunto de Datos | Tamaño en Disco | Caracteres | Tokens Aprox. (GPT/Claude/Gemini) | Viabilidad en IA Gratuita |
| :--- | :--- | :--- | :--- | :--- |
| **`data/history.csv` (42 días continuos)** | `3.4 KB` | 3.459 | **~910 tokens** | 🟢 **100% óptimo** (entra en cualquier prompt). |
| **`data/athlete/profile.json`** | `2.1 KB` | 2.182 | **~574 tokens** | 🟢 **100% óptimo**. |
| **`data/daily/{fecha}.json` (1 día)** | `12.8 KB` | 13.062 | **~3.437 tokens** | 🟢 **Excelente** (incluye curva HRV 5 min y fases). |
| **`data/activities/{id}.json` (sin GPS)** | `10.4 KB` | 10.610 | **~2.792 tokens** | 🟢 **Excelente** (splits, dinámica, potencia, zonas). |
| **`data/streams/{id}.json` (1 Hz con GPS)** | `146.6 KB` | 150.074 | **~39.493 tokens** | 🟡 **Pesado para cuentas gratis** (las polilíneas GPS triplican el peso). |
| **56 Actividades Consolidadas (SIN GPS)** | **`~55 KB`** | **~58.000** | **~14.500 tokens** | 🟢 **100% manejable en cuentas gratis:** Permite enviar **meses enteros de entrenamientos juntos**. |

### Hallazgos Clave de las Pruebas

1. **El GPS representa más del 85% del peso innecesario para un chatbot:**
   * Un modelo de lenguaje no interpreta matrices de latitud/longitud de 3.000 puntos para evaluar la fisiología del atleta.
   * Al excluir la polilínea GPS, una sesión completa con todos sus splits, potencia por zonas, cadencia y dinámica pasa de **~40.000 tokens a solo ~2.700 tokens**.
   * Esto permite agrupar **todas las carreras, salidas en bici o sesiones de piscina de varios meses** en un solo archivo de menos de 15.000 tokens, 100% compatible con los límites de ChatGPT Free, Claude Free y Gemini Free.

---

## Modelado Científico Multideporte: Ciclismo y Natación

Aun cuando el autor no tenga actualmente actividades de ciclismo registradas, la arquitectura y los esquemas quedan preparados y estandarizados para que cualquier amigo con rodillo, potenciómetro, ciclocomputador Edge o reloj en piscina tenga métricas profesionales:

### 1. Ciclismo (`cycling`, `road_biking`, `gravel_cycling`, `mountain_biking`, `indoor_cycling`)
* **Esquema `cycling_metrics` en `data/activities/{id}.json`:**
  * `avg_cadence_rpm` / `max_cadence_rpm`: Cadencia de pedaleo en Revolutions Per Minute.
  * `avg_power_w` / `max_power_w`: Potencia bruta en vatios.
  * `normalized_power_w` (`NP`): Algoritmo de Coggan de 4ª potencia ponderado en ventana móvil de 30 segundos.
  * `intensity_factor` (`IF`): $IF = NP / \text{FTP}_{\text{cycling}}$.
  * `training_stress_score` (`TSS`): $TSS = \frac{T_{\text{sec}} \cdot NP \cdot IF}{\text{FTP} \cdot 3600} \times 100$.
  * `variability_index` (`VI`): $VI = NP / \text{AvgPower}$ (evaluación de ritmo constante vs irregular).
  * `total_work_kj`: Trabajo mecánico acumulado en kilojulios.
  * `left_right_balance`: Balance porcentual de pedaleo (ej. `49/51`).
  * `speed_kmh`: Conversión de velocidad m/s a km/h.

### 2. Natación (`swimming`, `lap_swimming`, `open_water_swimming`)
* **Esquema `swimming_metrics` en `data/activities/{id}.json`:**
  * `pool_length_meters`: Longitud configurada de piscina (ej. `25` o `50`).
  * `total_lengths` / `active_lengths`: Conteo de largos y vueltas.
  * `average_swolf` / `best_swolf`: Suma de segundos por largo + número de brazadas (índice de eficiencia de nado).
  * `total_strokes` / `avg_strokes_per_length`: Conteo de brazadas y promedio por largo.
  * `avg_stroke_distance_m`: Distancia recorrida por cada ciclo de brazada.
  * `avg_swim_cadence_spm`: Frecuencia de brazada por minuto.
  * `avg_pace_100m`: Formato estándar de natación `mm:ss /100m` ($T_{\text{sec}} / (D_{\text{m}} / 100)$).
  * `stroke_type`: Estilo dominante (`FREESTYLE`, `BACKSTROKE`, `BREASTSTROKE`, `BUTTERFLY`, `MIXED`).

---

## Goals / Non-Goals

**Goals:**
* Crear una nueva página en la interfaz ("Centro IA & Exportación") con presets inmediatos y un configurador modular multideporte (carrera, ciclismo, natación, fuerza).
* Proveer un asistente interactivo y seguro (`Instalador Cortex Run.exe` + `scripts/onboarding_wizard.py`) que guíe a cualquier nuevo corredor en menos de 2 minutos.
* Integrar el servidor local Model Context Protocol (MCP) en segundo plano dentro del mismo proceso de `Garmin Running Lab.exe` (`server.mjs`).
* Generar snippets de configuración de 1 clic para Claude Desktop (`claude_desktop_config.json`) y Cursor.
* Mantener la compatibilidad nativa zero-config para Google Antigravity y entornos de agentes.
* Retirar de raíz la Pizarra de IA en frontend, backend y pruebas.
* Generar un script de empaquetado reproducible (`scripts/package-distribution.mjs`) que ensamble un `.zip` portátil con `Instalador Cortex Run.exe` y la guía `LEEME_AMIGOS.txt`.

**Non-Goals:**
* No enviar datos biométricos a APIs cloud de pago; el usuario descarga sus JSONs para su propio ChatGPT/Claude o usa el MCP local en su ordenador.
* No almacenar contraseñas en texto plano: las credenciales se usan en memoria y se descartan tras generar tokens OAuth en `~/.garminconnect`.

---

## Decisions

### Decisión 1: Nueva Página "Centro IA & Exportación" (`src/views/AiBridgeView.tsx`)
* **Ubicación:** Sustituye la pestaña de la Pizarra IA en la navegación principal.
* **Componentes:**
  * *Tarjetas de Presets Rápidos:* (1) "Todas las Carreras (sin GPS)", (2) "Salud & Recuperación Longitudinal", (3) "Paquete Completo (Salud + Carreras)".
  * *Configurador Flexible:* Selector de fechas (7d, 30d, 90d, Todo, Personalizado), selector de deportes (Carrera, Ciclismo, Natación, Fuerza), checkboxes de campos (Resumen, Splits, Dinámica, Zonas, Telemetría, GPS) y contador reactivo en vivo de KB y tokens.
  * *Copia de Prompt Maestro:* Botón para copiar un prompt estructurado de ciencia del deporte optimizado para ChatGPT, Claude o Gemini según la disciplina elegida.
  * *Instrucciones MCP:* Pestaña interactiva con el JSON para `claude_desktop_config.json` y estado del servidor local.

### Decisión 2: Servidor MCP Integrado en Segundo Plano (`server.mjs`)
* **Elección:** El servidor web local `server.mjs` expone directamente el servicio MCP en segundo plano, complementado con un puente ligero stdio `scripts/cortex-mcp-server.mjs` para clientes de escritorio (Claude Desktop, Cursor).
* **Herramientas expuestas:**
  * `get_athlete_overview`: Perfil y umbrales (LTHR, LTP, rFTP, cycling FTP, CS, VO2max).
  * `get_activities`: Historial filtrable por deporte (carrera, bici, nado) sin GPS.
  * `get_activity_details`: Detalle atómico de una sesión con métricas específicas.
  * `get_daily_recovery`: Biometría, HRV y sueño de una fecha.
  * `get_training_load_pmc`: Curvas de CTL, ATL, TSB y ACWR.

### Decisión 3: Asistente de Onboarding Híbrido C# (`csc.exe`) + Python Wizard
* Launcher autónomo Windows en `launcher_src/InstaladorCortexRun.cs` que ejecuta `scripts/onboarding_wizard.py`.
* Verificación de `node` y `python`, solicitud de credenciales con `getpass`, soporte MFA interactivo, creación de carpetas vacías en `data/`, sincronización inicial y apertura de `http://localhost:3333`.

### Decisión 4: Supresión Completa de `ai-whiteboard`
* Eliminación de `src/views/AiCanvasView.tsx`, actualización del enrutamiento y navegación en `App.tsx`, supresión de `data/ai_whiteboard.json` y de la suite de pruebas `tests/ai-canvas.test.mjs`.

### Decisión 5: Empaquetado Portátil Limpio para Amigos
* `scripts/package-distribution.mjs` ensambla la carpeta `distribucion-amigos/` conteniendo `dist/`, ejecutables compilados `.exe`, `scripts/`, `package.json`, `server.mjs` y una plantilla limpia de `data/` sin ninguna actividad ni biometría del autor, junto al archivo `LEEME_AMIGOS.txt`.

---

## Risks / Trade-offs

* **[Riesgo: Amigo sin Node o Python instalado]** $\rightarrow$ *Mitigación:* El asistente detecta la falta del runtime y muestra los enlaces directos oficiales con instrucciones claras antes de continuar.
* **[Riesgo: Fuga accidental de datos privados del autor al compartir]** $\rightarrow$ *Mitigación:* El script de empaquetado solo copia plantillas vacías de `data/` y comprueba que ningún archivo de actividad o token esté presente en el paquete final.
* **[Riesgo: Bloqueo de límite de tokens en ChatGPT/Claude gratuito]** $\rightarrow$ *Mitigación:* Exclusión de coordenadas GPS por defecto y presets calibrados con contador dinámico de tokens en pantalla.

---

## Migration Plan

1. **Fase 1 (Limpieza de Pizarra IA):** Retirar `AiCanvasView`, endpoints de pizarra y tests obsoletos.
2. **Fase 2 (Motor Multideporte y Exportación):** Estandarizar métricas de Ciclismo y Natación en `scripts/garmin_collector.py`, `server/data-repository.mjs` y desarrollar `server/ai-export.mjs`.
3. **Fase 3 (Nueva Página Centro IA):** Construir `src/views/AiBridgeView.tsx` con selector multideporte, filtros, contador de tokens y prompt maestro.
4. **Fase 4 (Servidor MCP Integrado):** Implementar el puente MCP en `server.mjs` y `scripts/cortex-mcp-server.mjs` con soporte para Claude Desktop y Cursor.
5. **Fase 5 (Asistente de Onboarding y Ejecutables):** Crear `scripts/onboarding_wizard.py` y compilar `Instalador Cortex Run.exe`.
6. **Fase 6 (Empaquetado y Guía de Uso):** Generar `scripts/package-distribution.mjs` y `LEEME_AMIGOS.txt`.
7. **Fase 7 (Validación):** Verificar con `npm test`, `npm run build` y `npm run openspec -- validate --changes --strict`.

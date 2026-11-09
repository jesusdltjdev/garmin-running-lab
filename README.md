# ⚡ Cortex Run — Garmin Running Lab v2.5

> **Observatorio de Bio-Telemetría, Biomecánica 1 Hz, Métricas Actuables y Ciencia del Deporte Local-First para Garmin Forerunner 265**, diseñado con estética **Cupertino Obsidian & Liquid Glass** e impulsado por Inteligencia Artificial (**Antigravity**).
> 
> 🧭 **Continuidad Multi-Agente & Multi-Equipo:** Consulta [`HANDOFF.md`](./HANDOFF.md) para conocer el estado actual de la aplicación, el historial cronológico de cambios de todas las conversaciones y el protocolo obligatorio que debe seguir toda IA al iniciar sesión en cualquier ordenador.

---

## 🌟 Novedades de la Evolución v2.5 ("Apple Clarity + Biomechanics Lab + Actionable Levers")

1. **Home Principal Sintetizada ("Hoy") con Estética Apple Health / Fitness+:**
   * **Menos densidad, máximo impacto visual:** Lienzo negro puro `#000000`, tarjetas Bento esculpidas con cristal esmerilado (`obs-card` / `obs-card-hero`), controles segmentados estilo Cupertino y revelación progresiva.
   * **Foco inmediato en acción:** Anillo de disposición diaria + prescripción directa al reloj + 4 pilares esenciales (*Mejora Aeróbica Real Iso-FC*, *Presupuesto Semanal Antilesión*, *Score Biomecánico* y *Ritmo Umbral*) + **Tus 3 Palancas Actuables Esta Semana** + última carrera con mapa interactivo ampliable.

2. **Ampliación Universal a Pantalla Completa (`FullscreenModal`):**
   * **Todos los gráficos (`EChartBox`)**, **mapas GPS (`InteractiveRunMap`)**, **tablas biomecánicas/parciales**, **vitrina de récords**, **constructor JSON** e **informes clínicos Markdown** incluyen modo teatro interactivo (`Ampliar` / `Esc`), zoom dinámico, exportación a PNG de alta resolución (`2x`) y pie con **Lectura actuable**.

3. **Laboratorio Dedicado de Biomecánica & Técnica (`BiomechanicsView` + `biomechanics-lab.mjs`):**
   * Explota **>24.500 muestras reales a 1 Hz** (`gct_ms`, `cadence_spm`, `stride_cm`, `vert_osc_cm`, `vert_ratio_pct`, `power_w`, `elevation_m`) para calcular:
     * **Form Score Global (`0–100`)** desglosado en 4 pilares (*Tiempo de Contacto GCT*, *Cadencia & Antilesión*, *Ratio Vertical & Rebote*, *Rigidez Elástica $k_{\text{leg}}$ de Morin*).
     * **Estratificación por Velocidad en Llano (`Z1` → `VO2máx`)**: elimina el sesgo de ritmo comparando técnica a igualdad de velocidad.
     * **Adaptación Mecánica a Pendientes (`Subida >+2.5%` / `Llano` / `Bajada <-2.5%`)** y **Deriva Mecánica Intra-Sesión (`Q1` vs `Q4`)**.
     * **Detección de Sobrezancada** (`% estatura`) y **Protocolos Correctivos Personalizados**.

4. **Métricas Actuables de Alta Demanda (`actionable-insights.mjs`):**
   * **"Mismo Pulso, Más Rápido" (Progresión GAP Iso-FC a 150 bpm):** Cuantifica en segundos/km reales cuánto más rápido corres hoy con el mismo coste cardíaco.
   * **Presupuesto Semanal Antilesión & Tope de Tirada Larga:** Traduce el ACWR desacoplado en una horquilla clara de kilómetros seguros para esta semana.
   * **Disciplina de Ritmo (1ª vs 2ª Mitad & Control del Km 1):** Detecta salidas eufóricas y cuantifica cuánto ritmo cedes en la segunda mitad.

5. **Motor Científico Completo (`server/analytics/`):**
   * **Carga e Impulso-Respuesta:** Banister PMC continuo + simulador de 14 días, ACWR desacoplado, Monotonía/Strain de Foster e Índice de Polarización de Treff (`PI`).
   * **Sistema Nervioso Autónomo y Sueño:** $\ln\text{RMSSD}$, $\text{CV}_{7d}$, corredor individual $\text{SWC}$ ($\pm 0.5\text{ SD}$), Plano de Fase SNA de 4 Cuadrantes, cinética vagal intra-noche cada 5 min e Índice de Regularidad Circadiana (`SRI`).
   * **Velocidad Crítica y Competición:** Frontera hiperbólica $CS / D'$, batería anaeróbica $D'_{\text{bal}}(t)$ de Skiba a 1 Hz, consenso de 4 modelos predictores y simulador térmico de riesgo de *blow-up*.

---

## 🚀 Inicio Rápido con Ejecutables de Windows

El proyecto incluye ejecutables nativos independientes (`.exe`) compilados con icono oficial para usarse directamente sin necesidad de abrir la consola ni lidiar con políticas de PowerShell:

* **`Garmin Running Lab.exe`** (o acceso directo en el **Escritorio**):
  * Comprueba si el servidor local ya está activo. Si no lo está, lo levanta en segundo plano de manera 100% invisible y abre automáticamente tu navegador en **[http://localhost:3333](http://localhost:3333)**.
* **`Sincronizar Garmin.exe`**:
  * Ejecuta la sincronización incremental de Garmin Connect (descarga de actividades recientes, telemetría 1 Hz, biometría diaria completa y actualización de `history.csv`) mostrando el progreso en tiempo real y manteniendo la ventana abierta al finalizar para revisar los resultados.
* **`Detener Servidor.exe`**:
  * Detiene limpiamente cualquier proceso del servidor local activo en el puerto 3333 y muestra un aviso emergente de confirmación.
* **`Probar Conexion Garmin.exe`**:
  * Valida las credenciales y tokens de sesión con Garmin Connect.

> **Acceso directo en el Escritorio:** Ya se ha generado un acceso directo oficial en tu Escritorio (`Garmin Running Lab.lnk`) con el icono del proyecto.

---

## 💻 Inicio Alternativo (Scripts / Terminal)

### 1. Abrir el Observatorio Web
* **Doble clic en:** `iniciar-lab.bat` o `abrir-visualizador.bat`.
* **Desde la terminal:**
  ```powershell
  npm start
  ```
La aplicación se abrirá en **[http://localhost:3333](http://localhost:3333)**.

### 2. Comandos de Desarrollo, Sincronización y Pruebas
```powershell
# Sincronizar nuevas carreras, streams 1 Hz, biometría diaria y perfil desde Garmin Connect
npm run sync

# Ejecutar la suite de pruebas científicas automatizadas (7 suites integrales)
npm test

# Modo desarrollo con HMR (Vite + API local)
npm run dev

# Compilar bundle optimizado de producción hacia dist/
npm run build
```

---

## 📐 Framework OpenSpec (Spec-Driven Development)

El proyecto utiliza el framework oficial **[OpenSpec](https://github.com/Fission-AI/OpenSpec)** (`openspec/`) para regir toda evolución arquitectónica y de software mediante especificaciones formales y contratos verificables (`RFC 2119`):

### Catálogo de Capacidades del Sistema (`openspec/specs/`)
* [`openspec/specs/data-sync-pipeline/spec.md`](./openspec/specs/data-sync-pipeline/spec.md) — Ingesta incremental, detección de huecos, watermarking y puente OAuth Garmin MCP.
* [`openspec/specs/local-database/spec.md`](./openspec/specs/local-database/spec.md) — Base de datos local desacoplada JSON/CSV (actividades atómicas, streams 1 Hz, salud diaria, perfil de atleta).
* [`openspec/specs/sports-science-analytics/spec.md`](./openspec/specs/sports-science-analytics/spec.md) — Ecuaciones científicas deterministas (Banister PMC, TRIMP/luTRIMP, rTSS/RSS, ACWR desacoplado, Critical Speed CS/D', Minetti GAP).
* [`openspec/specs/autonomic-health-sleep/spec.md`](./openspec/specs/autonomic-health-sleep/spec.md) — Fisiología del SNA (lnRMSSD, CV, banda dinámica SWC, plano de 4 cuadrantes, pendiente vagal nocturna 5 min, SRI de sueño).
* [`openspec/specs/biomechanics-telemetry/spec.md`](./openspec/specs/biomechanics-telemetry/spec.md) — Dinámica de carrera 1 Hz, modelo masa-resorte de Morin (k_leg, k_vert), GCT, ratio vertical, detector de sobrezancada y durabilidad Q1 vs Q4.
* [`openspec/specs/design-system-ui/spec.md`](./openspec/specs/design-system-ui/spec.md) — Design System 3.0 (tokens semánticos OKLCH, tipografía tabular variable, oscilógrafo 1 Hz enlazado con mapas GPS, modales Radix UI accesibles y Ctrl+K).
* [`openspec/specs/workout-architect-bridge/spec.md`](./openspec/specs/workout-architect-bridge/spec.md) — Calibración fisiológica, flujo seguro de 2 pasos (preview/create) y programación en el reloj Forerunner 265.
* [`openspec/specs/ai-whiteboard/spec.md`](./openspec/specs/ai-whiteboard/spec.md) — Pizarra analítica dinámica in-situ con generación de widgets ECharts y reactividad SSE instantánea.

### Flujo de Trabajo OpenSpec CLI & Slash Commands
```bash
# Validar todas las especificaciones y contratos
npm run openspec -- validate --specs --strict

# Listar especificaciones activas y número de requisitos
npm run openspec -- list --specs

# Panel interactivo dashboard de especificaciones
npm run openspec -- view
```

Comandos disponibles para asistentes IA (Antigravity & Gemini CLI):
* `/opsx-propose "idea o cambio"`: Propone un cambio estructurado (`proposal.md`, `specs/`, `tasks.md`).
* `/opsx-apply [cambio]`: Implementa las tareas guiándose por las especificaciones.
* `/opsx-archive [cambio]`: Archiva el cambio e integra los deltas en las especificaciones maestras (`openspec/specs/`).

* [`HANDOFF.md`](./HANDOFF.md) — Guía rápida de estado, histórico de hitos y continuidad para agentes de IA.

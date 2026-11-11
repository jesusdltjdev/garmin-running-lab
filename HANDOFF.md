# 🧭 HANDOFF & CONTINUIDAD MULTI-AGENTE — Garmin Running Lab v2.5 ("Cortex Run")

> **Propósito de este documento:**
> Este archivo es la **fuente única de verdad (Single Source of Truth)** sobre el estado del proyecto, el contexto acumulado de todas las conversaciones, los cambios realizados y la hoja de ruta.
> 
> ⚠️ **CONDICIÓN DE ACTIVACIÓN Y AGILIDAD (LEER ANTES DE ACTUAR):**
> * **¿Cuándo aplicar este protocolo?:** ÚNICAMENTE si la petición del usuario implica **MODIFICAR CÓDIGO, DESARROLLAR LA WEB, EDITAR SCRIPTS O TOCAR EL SOFTWARE/SISTEMA**.
> * **¿Cuándo IGNORAR este archivo?:** Si el usuario hace preguntas de **ciencia deportiva, fisiología, ritmos, análisis de entrenamientos/carreras, nutrición o conversación general**, la IA debe **RESPONDER DIRECTAMENTE AL PROMPT Y NO TOCAR ESTE ARCHIVO**, garantizando respuestas ultrarrápidas y sin preámbulos protocolarios.
> 
> **PROTOCOLO PARA DESARROLLO DE SOFTWARE (SOLO SI SE MODIFICA EL CÓDIGO):**
> 1. **Paso 1 (Lectura previa):** Cargar el estado técnico antes de refactorizar o añadir funciones.
> 2. **Paso 2 (Registro de Cambios):** Registrar en este archivo la fecha y el detalle de lo implementado.
> 3. **Paso 3 (Calidad):** Ejecutar `npm test` y `cmd /c "npm.cmd run build"` antes de cerrar la tarea.

---

## 📌 1. Estado Actual de la Aplicación y del Sistema

* **Fecha de corte y última verificación:** `2026-11-11`
* **Estado de la suite de pruebas:** ✅ **66 / 66 tests unitarios en verde (`npm test`)**
  * `tests/analytics.test.mjs`: 7 tests de física biomecánica (Minetti GAP, Morin spring-mass, Banister PMC, Daniels VDOT, D'_bal 1Hz, Garmin Workout Bridge, Biomechanics Lab v2.5).
  * `tests/gps-map-bounds.test.mjs`: 12 tests de coordenadas GPS, detección de ruta GPS válida, prevención de excepciones Leaflet y coloreado multicanal 1Hz.
  * `tests/map-tiles.test.mjs`: 6 tests de resolución de capas cartográficas Leaflet.
  * `tests/multisport.test.mjs`: 29 tests de física multideporte (ciclismo Coggan/MMP, natación SWOLF/CSS/DPS/sTSS/largos piscina + integración real BD, transiciones brick, PMC compuesto e integración de volumen por disciplina).
  * `tests/ai-bridge.test.mjs`: 4 tests del motor de IA y servidor MCP local.
  * `tests/garmin-personal-api.test.mjs`: 8 tests del cliente oficial Garmin Connect Personal API, bóveda cifrada `AES-256-GCM`, motor de sincronización Node.js Personal API y auditoría de extracción de instaladores Windows (`Cortex-Run-Beta-Setup.exe`) y Linux (`Cortex-Run-Beta-Linux.run`).
* **Framework de Especificaciones:** ✅ **OpenSpec v1.16+ (`openspec/`)** configurado como metodología oficial de Spec-Driven Development con 9 capacidades modulares principales y validación estricta al 100% (`npm run openspec -- validate --specs --strict`). Capacidades: `ai-chatbot-bridge`, `autonomic-health-sleep`, `biomechanics-telemetry`, `data-sync-pipeline`, `design-system-ui`, `local-database`, `sports-science-analytics`, `standalone-onboarding-installer`, `workout-architect-bridge` (retirada `ai-whiteboard`). Integración total con slash commands de Antigravity (`/opsx-*`) y Gemini CLI (`.gemini/`).
* **Estado del Frontend:** ✅ **Design System 3.0 compilado y empaquetado al 100% con Code-Splitting** en `dist/` vía `tsc -b && vite build`. Simplificación de arquitectura con 7 vistas activas (`Hoy`, `Centro IA`, `Biomecánica`, `Sesiones & GPS`, `Recuperación`, `Carga & Forma`, `Rendimiento`). Retiradas limpiamente las secciones secundarias "Entrenar Reloj" (`WorkoutStudioView`) y "Ciencia & Notas" (`ReportsScienceView`), optimizando la navegación y aligerando los bundles de Vite.
* **Estado del Servidor Local:** ✅ Servidor Node.js nativo en `server.mjs` escuchando en el puerto `3333` (`http://localhost:3333`) con daemon activo, Live Reload mediante Server-Sent Events (SSE), endpoints de exportación para IA (`/api/v2/export/ai-bundle`, `/api/v2/export/estimate`, `/api/v2/export/prompt`) y servidor local Model Context Protocol (MCP) en `/mcp` embebido en segundo plano.
* **Estado de Git / GitHub:** ✅ Sincronizado con repositorio remoto `origin/main` (`https://github.com/jesusdltjdev/garmin-running-lab.git`).
  * `Instalador Cortex Run.exe`: Asistente de bienvenida y onboarding interactivo para nuevos usuarios/amigos (pide email, contraseña enmascarada, 2FA, crea base de datos limpia y sincroniza 30 días).
  * `Garmin Running Lab.exe`: Lanza el servidor en segundo plano, comprueba el puerto 3333 y abre el navegador por defecto.
  * `Sincronizar Garmin.exe`: Ejecuta la sincronización incremental en consola interactiva.
  * `Sincronizar Entre PCs.exe`: Verifica dependencias locales (`node_modules`), descarga cambios del otro PC (`git pull --rebase --autostash`) y sube datos nuevos a GitHub automáticamente.
  * `Detener Servidor.exe`: Cierra de forma limpia los procesos de Node en el puerto 3333.
  * `Probar Conexion Garmin.exe`: Verifica tokens y conectividad con Garmin Connect.
* **Estado de la Base de Datos Local (`data/`):**
  * `70` actividades históricas reales enriquecidas en `data/activities/` (`0` entradas de MyFitnessPal).
  * `70` streams multicanal de 1 Hz + polilíneas GPS en `data/streams/` (`100%` de cobertura histórica sobre todas las actividades registradas en Garmin Connect).
  * `43` registros diarios completos en `data/daily/` hasta `2026-11-10` con hipnograma, Readiness, Body Battery y curvas HRV nocturnas cada 5 minutos.
  * Serie temporal consolidada `data/history.csv` actualizada hasta `2026-11-10`.
  * Perfil del atleta y umbrales en `data/athlete/profile.json`, `data/athlete/records.json` y `data/athlete/workouts.json`. Nuevo récord 10K: **46:48** (paso 10.00 km) y **47:12** en meta (10.08 km con +104 m de desnivel).

---

## 🧬 2. Fisiología y Biomecánica del Atleta (Datos Reales Verificados)

* **Dispositivo Primario:** Garmin Forerunner 265 (`deviceId: 3529528726`).
* **Datos Antropométricos:** Hombre, 21 años, estatura `172 cm` ($L_0 = 0.9116\text{ m}$), peso `70.9 kg`.
* **Umbrales Fisiológicos:**
  * Frecuencia Cardíaca Umbral (`LTHR`): `181 bpm` *(actualizado tras 10K UGR)*.
  * Ritmo Umbral Lactato (`LTP`): `4:35 /km` *(actualizado tras 10K UGR)*.
  * Velocidad Crítica (`CS`): `4:40 /km` ($D' = 178\text{ m}$).
  * Potencia Umbral de Carrera (`rFTP`): `357 W` (`5.04 W/kg`, barrera >5 W/kg superada).
  * $\dot{V}\text{O}_2\max$: `53.0 ml/kg/min`.
* **Firma Biomecánica (analizada en >25.000 muestras 1 Hz en llano):**
  * Rodaje suave Z2: `GCT 271 ms` · `Cadencia 166.9 spm` · `Ratio Vertical 9.15%` · $k_{\text{leg}} = 10.67\text{ kN/m}$ (Riesgo sobrezancada: `BAJO`).
  * Ritmo Umbral / VO2máx: `GCT 240 ms → 218 ms` · `Cadencia 176.6 → 183.4 spm` · `Ratio Vertical 7.67% → 6.81%`.
* **Progreso Aeróbico Real Iso-FC (150 bpm):**
  * Ganancia de **`35 s/km`** (`7:28 /km` → `6:52 /km`) demostrada en el motor analítico `server/analytics/actionable-insights.mjs`.

---

## 📜 3. Historial Cronológico de Conversaciones y Cambios Realizados

### Hito 1: Creación de Ejecutables para Windows (.exe)
* **Petición del usuario:** Crear ejecutables en la carpeta para poder usar la aplicación directamente con doble clic.
* **Problema resuelto:** PowerShell tenía restringida la ejecución de scripts (`.ps1`).
* **Solución implementada:** Se utilizó el compilador nativo de Windows `csc.exe` (`C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`) para crear ejecutables autónomos en C# con iconos e interfaz amigable en consola/segundo plano:
  * `Garmin Running Lab.exe`
  * `Sincronizar Garmin.exe`
  * `Detener Servidor.exe`
  * `Probar Conexion Garmin.exe`
  * Código fuente de los launchers preservado en `launcher_src/` y script de recompilación en `scripts/build-executables.bat`.

### Hito 2: Detección Inteligente de Huecos al Sincronizar (Gap Detector)
* **Petición del usuario:** Que el botón de sincronizar compruebe las fechas faltantes y pida a la API de Garmin únicamente los huecos necesarios.
* **Solución implementada:**
  * Creación del módulo `server/sync-gap-detector.mjs`: calcula la diferencia entre la fecha del último registro en `data/sync_state.json` / `data/daily/` y la fecha de hoy, identificando qué días y carreras faltan.
  * Integración en el endpoint `/api/sync` de `server.mjs`. Al pulsar "Sincronizar" en la web o lanzar `Sincronizar Garmin.exe`, se calculan y descargan exactamente las jornadas y carreras pendientes sin llamadas innecesarias ni cuotas excedidas.

### Hito 3: Diagnóstico y Corrección de Autenticación Garmin Connect
* **Petición del usuario:** "No me está funcionando actualmente investiga por qué".
* **Diagnóstico:** `scripts/garmin_collector.py` y `scripts/sync-incremental.mjs` buscaban tokens únicamente en el subdirectorio local `.garmin_mcp_tokens`, mientras que los tokens válidos y activos del usuario estaban en `~/.garminconnect/garmin_tokens.json`.
* **Solución implementada:**
  * Se implementó `resolveTokenDir()` en ambos scripts, con búsqueda en cascada (`~/.garminconnect` -> `.garmin_mcp_tokens` -> `./tokens`).
  * Se sincronizaron con éxito los días faltantes (2026-10-27 a 2026-11-03) y nuevas actividades, incluyendo "Ogíjares Carrera".

### Hito 4: Recreación y Corrección TDD del Bug en Sesión GPS (`Invalid LatLng object: (undefined, undefined)`)
* **Petición del usuario:** "En sesión gps me da este error Error al renderizar este módulo: Invalid LatLng object: (undefined, undefined) cuando arrastro las gráficas hasta el final, este bug ocurre con las gráficas y los sliders, quiero que intentes recrear el bug, hacer pruebas unitarias y corregirlas a través de esa metodología".
* **Investigación de causa raíz:**
  * Al arrastrar sliders (`dataZoom`) o desplazar el cursor al borde derecho (`end = 100%`), ECharts emite índices de muestra fraccionarios (ej. `1311.834`).
  * En JavaScript, `channels.lat[1311.834]` devuelve `undefined`.
  * La condición anterior `if (lat === null || lon === null)` fallaba porque `undefined === null` es `false`.
  * El array `[undefined, undefined]` llegaba a `L.circleMarker` o `setLatLng` de Leaflet, el cual lanzaba una excepción no capturada que activaba el `ErrorBoundary` de React.
* **Metodología TDD aplicada:**
  1. **Suite de pruebas unitarias:** Creado `tests/gps-map-bounds.test.mjs` reproduciendo el fallo con mocks de Leaflet y probando los casos límite.
  2. **Módulo de saneamiento:** Creación de `src/lib/geo-utils.ts` (`isValidLatLng`, `resolveSafeHoverCoord`, `sanitizeCoordinates`, `filterStreamGpsPoints`).
  3. **Corrección de componentes:** Actualización de `src/components/InteractiveRunMap.tsx` y `src/components/EChartBox.tsx`.
  4. **Verificación:** Los 14 tests de la suite (`npm test`) pasaron en verde y la compilación `npm run build` (`tsc -b && vite build`) finalizó sin advertencias ni errores.

### Hito 5: Creación del Visualizador IA Local (Pizarra Dinámica Beta) & Sincronización GitHub
* **Petición del usuario:** Crear una sección llamada "Visualizador IA local" (beta) como whiteboard dinámico donde la IA pueda crear in-situ gráficos interactivos para preguntas del usuario (ej. mejora de ritmos de umbral en los últimos 3 meses). Investigar la mejor implementación, aplicarla, reportar los cambios y sincronizar el repositorio con GitHub con commits estructurados periódicos.
* **Investigación y Diseño Arquitectónico:**
  * Se diseñó un contrato de datos extensible `AiCanvasPayload` con soporte para métricas KPI con deltas, gráficos interactivos ECharts multieje, secciones narrativas con renderizado Markdown/LaTeX y sugerencias dinámicas.
  * Se integró con la persistencia local en `data/ai_whiteboard.json` y los endpoints `/api/v2/ai-canvas` y `/api/v2/ai-canvas/ask` en `server.mjs`.
  * Mediante el sistema de Server-Sent Events (SSE) y `fs.watch`, cualquier actualización generada por la IA o por la API se refleja instantáneamente en el navegador del usuario en vivo sin recargas forzadas.
* **Implementación:**
  1. **Motor analítico:** `server/analytics/ai-canvas-engine.mjs` calculando la evolución real de umbral (+87 s/km en 90 días, pasando de 6:06/km a 4:39/km y rFTP 352W) y correlaciones biometría-sueño.
  2. **Frontend UI:** `src/views/AiCanvasView.tsx` con barra de consulta interactiva, selector de preguntas preset, tarjetas de KPI con estilo glassmorphism Obsidian, gráficos ECharts con zoom y botón de copiar prompt para el chat.
  3. **Integración global:** Añadida pestaña "Pizarra IA" en `App.tsx` y navegación rápida en `CommandPalette.tsx` (`Ctrl+K`).
  4. **Pruebas unitarias:** Creado `tests/ai-canvas.test.mjs` elevando la suite a **17/17 tests en verde**.
  5. **Control de versiones:** Sincronizado el historial completo con GitHub (`origin/main`) mediante commits convencionales estructurados.

### Hito 6: Prueba en Vivo del Visualizador IA — Análisis Comparado VO2max (Garmin) vs VDOT (Jack Daniels)
* **Petición del usuario:** "Vamos a hacer una prueba, mide el cambio de mi vo2 max al principio y ahora y mi vdot y explicamelos de manera visual tambien."
* **Implementación:**
  * Se extrajeron los registros históricos de VO2max desde `data/history.csv` (54.2 ml/kg/min inicial -> 53.1 ml/kg/min actual) y los tiempos de calidad para calcular el VDOT de Daniels-Gilbert (36.5 inicial -> 45.1 actual, +23.5% de ganancia).
  * Se inyectó en vivo el payload en `data/ai_whiteboard.json` con gráfico interactivo multieje ECharts (VDOT en eje verde izquierdo vs VO2max en eje azul derecho), tarjetas de deltas e interpretación fisiológica de la disociación entre capacidad pulmonar y economía de zancada.
  * El navegador del usuario recibe la actualización en vivo al instante mediante Server-Sent Events (SSE).

### Hito 7: Arquitectura Multi-PC, Code-Splitting Vite, Soporte Python 3.14 & Exportación PDF (2026-11-04)
* **Petición del usuario:** "¿Está funcionando en este PC el código? Lo estoy haciendo en dos ordenadores así que la estructura debe permitir esto. ¿Alguna mejora rápida más que puedas hacer?"
* **Mejoras implementadas:**
  1. **Soporte Multi-PC y Python 3.14 en Bridges:**
     * Se añadió `resolveTokenDir()` con cascada (`~/.garminconnect` -> `~/.garmin_mcp_tokens` -> `~/.garmin`) en `server/mcp-workout-bridge.mjs` (que antes apuntaba de forma fija a `.garmin_mcp_tokens`).
     * Se añadió detección explícita de `Python314` en `scripts/sync-incremental.mjs`, `server/mcp-workout-bridge.mjs` y `garmin-login.mjs`.
  2. **Ejecutable `Sincronizar Entre PCs.exe` (`launcher_src/CambiarDePC.cs`):**
     * Comprueba e instala `node_modules` si falta en el ordenador actual, descarga cambios del otro PC (`git pull --rebase --autostash`), hace commit/push de las nuevas sesiones o biometría locales y verifica los tokens OAuth de Garmin del usuario.
  3. **Optimización de Chunks Vite (`React.lazy` + `manualChunks`):**
     * Carga diferida (`Suspense` + `lazy`) para las 8 vistas secundarias en `src/App.tsx` y separación de chunks en `vite.config.ts`. El bundle principal pasó de `1,648 KB` a `267 KB` (`82.5 KB` gzip) y el tiempo de build bajó a ~19s.
  4. **Exportación Directa de Informes en PDF:**
     * Añadido botón `"Exportar PDF"` en la vista *Ciencia & Notas* (`src/views/ReportsScienceView.tsx`) con hoja de estilos editorial A4 lista para imprimir/guardar como PDF.
  5. **Consolidación Git:**
     * Sincronizados e integrados en GitHub (`origin/main`) todos los registros diarios hasta `2026-11-04` y la carrera `24956430062`.

### Hito 8: Recompilación y Verificación de Ejecutables Nativos Windows (.exe) (2026-11-04)
* **Petición del usuario:** "Hazme el ejecutable".
* **Acciones ejecutadas:**
  1. Validación completa de la suite de pruebas unitarias (`npm test`): 19/19 tests pasando al 100%.
  2. Recompilación y empaquetado del frontend (`tsc -b && vite build`), actualizando el directorio `dist/` con chunks optimizados (bundle principal 267 KB).
  3. Compilación nativa de los 5 binarios para Windows con Microsoft .NET C# Compiler (`csc.exe`):
     * `Garmin Running Lab.exe`: Lanzador principal sin consola que levanta `server.mjs` en segundo plano y abre la interfaz web en `http://localhost:3333`.
     * `Sincronizar Garmin.exe`: Ejecutable interactivo para descarga incremental de nuevas sesiones, streams 1 Hz y salud diaria.
     * `Sincronizar Entre PCs.exe`: Herramienta de sincronización Git y verificación de dependencias/tokens entre múltiples puestos de trabajo.
     * `Detener Servidor.exe`: Cierre seguro del servidor Node en el puerto 3333.
     * `Probar Conexion Garmin.exe`: Test de credenciales y conectividad con Garmin Connect.
  4. Ajuste cosmético de etiquetas en `scripts/build-executables.bat` (`[1/5]` a `[5/5]`).

### Hito 9: Lanzador Autónomo para el Escritorio y Resolución Dinámica de Ruta (2026-11-04)
* **Petición del usuario:** "Hazme un ejecutable en el escritorio."
* **Problema resuelto:** Al ubicar el ejecutable en el Escritorio u otra carpeta fuera del repositorio, el launcher anterior no encontraba `server.mjs` porque utilizaba `BaseDirectory`.
* **Solución implementada:**
  1. **Resolución dinámica de proyecto (`ResolveProjectDir`):** Implementado en `launcher_src/GarminRunningLab.cs` un algoritmo de búsqueda en cascada que evalúa:
     - El directorio local del ejecutable.
     - La ruta predeterminada `G:\Mi unidad\Correr`.
     - Todas las unidades de disco montadas en el sistema (detección automática de la letra asignada a Google Drive en cualquiera de los dos PCs).
     - Carpetas estándar del perfil de usuario (`UserProfile`).
  2. **Compatibilidad IPv4/IPv6 en Windows:** `server.mjs` configurado para escuchar en `'0.0.0.0'`, garantizando conexión inmediata tanto por `localhost` como por `127.0.0.1`.
  3. **Despliegue directo al Escritorio:** Actualizado `scripts/build-executables.bat` para que, tras compilar, copie e instale automáticamente el binario final en `C:\Users\Jesus\Desktop\Garmin Running Lab.exe`.
  4. **Verificación:** Ejecución y respuesta HTTP 200 comprobada con el ejecutable arrancado desde el Escritorio, y 19/19 tests unitarios en verde (`npm test`).

### Hito 10: Estrategia y Generador Gráfico de Infografías de Carrera (10K UGR Granada) (2026-11-04)
* **Petición del usuario:** Análisis de viabilidad de 10K Sub-48' con 118 m de desnivel considerando la carrera a tope del día anterior (Las Gabias) y generación de una infografía en formato imagen para compartirla fácilmente.
* **Solución implementada:**
  1. **Análisis Fisiológico Minetti:** Modelado del coste energético de subida a Cartuja (+4% desnivel = 24% más de sobrecoste metabólico) y ahorro en la bajada por Elvira.
  2. **Motor Generador de Infografías (`scripts/generate_race_card.py`):** Script en Python + Pillow que compone una tarjeta gráfica de alta resolución (1400x1850 px) en modo oscuro Obsidian con métricas KPI (Objetivo 48:04, LTHR 178 bpm, rFTP 352 W, D' 178 m), 4 fases de carrera, desglose kilómetro a kilómetro y reglas de oro de pacing.
  3. **Exportación dual:** Guardada en `estrategia_10k_ugr_granada.png` en la raíz del proyecto para acceso directo y en el directorio de artefactos para renderizado inline en la conversación.

### Hito 11: Sincronización, Cumplimiento de Promesa y Análisis Biomecánico 10K UGR (2026-11-08)
* **Petición del usuario:** "Analiza la carrera, cogela de la base de datos y veamos la carrera 10k de la ugr".
* **Sincronización:** Ejecutado `scripts/sync-incremental.mjs 5` descargando la actividad `25006762700`, stream de 1 Hz, y biometría diaria hasta el 8 de noviembre.
* **Resultado del Atleta:**
  * **Objetivo prometido:** Sub-48 (48:00).
  * **Tiempo oficial en meta (10.08 km con +104 m de desnivel):** **47:12** (Ritmo medio: **4:41 /km**).
  * **Nuevo Récord Personal Oficial 10K:** **46:48** (paso por 10.00 km, recortando 7 minutos y 42 segundos al récord anterior de 54:30).
  * **Carga Fisiológica:** Potencia media de **357 W** (superior al rFTP previo de 352 W), frecuencia cardíaca media de **187 bpm** (máxima 197 bpm), y **43 minutos y 57 segundos en Zona 5 (>181 bpm)** con Training Effect 5.0 (*Overreaching productivo*).
* **Mantenimiento del Sistema:** Actualizada aserción en `tests/analytics.test.mjs` para acomodar el nuevo estado del perfil `AEROBIC_HIGH_FOCUS`. 19/19 tests unitarios pasando en verde y build de producción validado al 100%.

### Hito 12: Rediseño Visual Front-End bajo Spec-Driven Development — Design System 3.0 (`SPEC-06`) (2026-11-09)
* **Petición del usuario:** Mejorar al máximo la parte visual de la aplicación investigando cómo construyen su front-end las compañías punteras (Linear, Vercel, Stripe, WHOOP, Oura, Apple Fitness, Intervals.icu, WKO5), redactar la especificación primero y ejecutar por fases con commits estructurados.
* **Especificación Creada:** `specs/06-FRONTEND-VISUAL-EXCELLENCE-SPEC.md`.
* **Implementación en 4 Fases con Commits Individuales:**
  1. **Fase 1 (`eb5f4dc`) — Tokens OKLCH, Tipografía, Fuentes Locales y Accesibilidad:**
     * Creación de `src/design/tokens.ts` y definición `@theme` en `src/index.css` con colores perceptuales OKLCH, eliminando >92% de literales hex dispersos en las vistas y 100% de textos sub-12px (`text-[9|10|11px]`).
     * Autoalojamiento offline de fuentes variables (`@fontsource-variable/inter`, `plus-jakarta-sans`, `jetbrains-mono`) eliminando la dependencia externa de Google Fonts.
     * Migración de `FullscreenModal` y `CommandPalette` a `@radix-ui/react-dialog` con `focus trap`, navegación por flechas (`combobox`/`listbox`) y soporte global `prefers-reduced-motion`.
  2. **Fase 2 (`9ea70ea`) — Primitivos UI (`src/ui/`), Skeletons sin CLS y Navegación Fluida:**
     * Creación de librería interna `src/ui/` (`Card` con `@container`, `StatTile`, `SegmentedControl`, `StatusPill` con símbolos no dependientes solo del color, `SectionHeader`, `Disclosure`, `InfoTooltip`, `ViewSkeleton`, `AppBootstrapSkeleton`).
     * Navegación con **View Transitions API** (`document.startViewTransition` + fallback), barra lateral colapsable a iconos en escritorio (`Ctrl+B` con persistencia en `localStorage`), barra inferior ergonómica en móvil y cabecera con elevación al hacer scroll mediante CSS `animation-timeline: scroll()`.
  3. **Fase 3 (`ac83c44`) — Tema Global ECharts `cortex-dark`, Muestreo LTTB 1Hz, CartoDB Dark Matter y Anillo GPU:**
     * Creación de `src/design/echarts-theme.ts` registrando `cortex-dark` con paleta Okabe-Ito apta para daltonismo, diferenciación por patrón de línea/símbolo en PMC y muestreo automático `sampling: "lttb"` en series >300 puntos.
     * Teselas oscuras nativas **CartoDB Dark Matter** en `InteractiveRunMap.tsx` con fallback automático a OpenStreetMap si no hay red.
     * Creación de `src/ui/ReadinessRing.tsx` interpolado en GPU mediante `@property --ring-progress`.
  4. **Fase 4 — Vista "Hoy" con Divulgación Progresiva en 3 Niveles (`CommandCenterView.tsx`):**
     * **Nivel 1 (Vistazo):** Anillo GPU + veredicto en lenguaje natural + tarjeta de sesión lista para enviar al Forerunner 265.
     * **Nivel 2 (Contexto):** 4 `StatTile` con selector temporal interactivo (`7d` / `14d` / `28d`) + panel desplegable en sitio (`Disclosure`) con los 6 pilares vitales y las barras de Foco de Carga de 4 semanas Garmin.
     * **Nivel 3 (Forense):** Palancas actuables con disciplina de acento único y tarjeta de última carrera con mapa interactivo ampliable.

### Hito 13: Resolución Universal y Replicación Multi-PC de Tokens OAuth Garmin (2026-11-09)
* **Petición del usuario:** "No me esta funcionando al darle a recarga para que haga lo de la base de datos, puede ser porque ahora estoy en el otro ordenador, necesitamos hacer que funcione independientemente de donde este el oath y los datos guardados de los token de garmin."
* **Diagnóstico de causa raíz:**
  * Al cambiar de ordenador o usar Antigravity Garmin MCP, los tokens se guardan en `~/.garmin_mcp_tokens`, mientras que en el otro equipo estaban en `~/.garminconnect`.
  * La lógica anterior evaluaba una lista estática `[~/.garminconnect, ~/.garmin_mcp_tokens]` y devolvía la primera carpeta que existiese con algún archivo, ignorando si el token estaba expirado (ej. token de septiembre en `.garminconnect` fallando con `Failed to retrieve social profile` mientras que `.garmin_mcp_tokens` tenía sesión activa de hoy).
  * Además, las rutas `C:\Users\Jesus\...` residen en discos locales y no se sincronizaban entre los dos ordenadores.
* **Arquitectura de Solución Implementada:**
  1. **Carpeta Compartida en la Nube (`.garmin_tokens`):** Se habilitó el directorio `.garmin_tokens/` en la raíz del proyecto (sincronizado automáticamente entre ambos PCs a través de Google Drive e ignorado por Git en `.gitignore`).
  2. **Motor de Resolución Inteligente (`server/token-resolver.mjs`):**
     * Escanea todos los almacenes posibles (variables de entorno, `.garmin_tokens`, `~/.garmin_mcp_tokens`, `~/.garminconnect`, `~/.garmin`, `%APPDATA%`, `%LOCALAPPDATA%`).
     * Compara los timestamps de modificación (`mtime`) de `garmin_tokens.json` y prioriza automáticamente el token **más reciente**.
     * Espeja (`mirrorTokenFile`) de forma transparente el token activo a `.garmin_tokens`, `~/.garmin_mcp_tokens` y `~/.garminconnect`.
  3. **Autenticación con Tolerancia a Fallos en Python (`scripts/garmin_collector.py`):**
     * Clase `PoliteGarmin` mejorada: recorre la lista de candidatos por frescura y, si un token antiguo arroja error de expiración, prueba automáticamente con el siguiente sin abortar la sincronización.
     * Al validar sesión exitosa, llama a `mirror_tokens()` garantizando persistencia en caliente en todas las rutas.
  4. **Adaptación de Scripts de Soporte:** Actualizados `garmin-login.mjs`, `scripts/sync-incremental.mjs`, `server/mcp-workout-bridge.mjs`, `scripts/bulk-sync-activities.mjs` y `scripts/bulk-sync-health.mjs`.
  5. **Sincronizador C# Multi-PC (`launcher_src/CambiarDePC.cs`):** Actualizado para propagar automáticamente tokens entre Google Drive y los perfiles locales de Windows al ejecutar `Sincronizar Entre PCs.exe`.
* **Verificación:**
  * Sincronización real ejecutada con éxito (`node scripts/sync-incremental.mjs 5`): 42 días consolidados en `data/history.csv` con datos de hoy 2026-11-09.
  * Suite de pruebas unitarias: **19 / 19 tests en verde (`npm test`)**.
  * Compilación de producción: **`npm run build` completado sin errores (28.28s)**.
  * Ejecutables Windows recompilados con `scripts/build-executables.bat`.

### Hito 14: Diagnóstico y Resolución del Watermark "API KEY REQUIRED" en Mapas Oscuros (2026-11-09)
* **Petición del usuario:** "Para los mapas me pone api key required en el modo oscuro, investiga el problema si encuentras solucion facil haz casos de pruebas unitarias para comprobar que funcione y si es por la naturaleza de la api que hemos elegido vamos a barajar opciones."
* **Diagnóstico de causa raíz (Naturaleza del proveedor CARTO):**
  * La capa oscura estaba configurada con el CDN de CARTO Basemaps (`https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png`).
  * CARTO introdujo una política que exige API Key obligatoria en peticiones anónimas para frenar abusos.
  * En lugar de rechazar con `401 Unauthorized` o `403 Forbidden` (lo que hubiera activado el evento `tileerror` de Leaflet hacia el fallback preparado), CARTO responde con **HTTP 200 OK** y estampa diagonalmente una marca de agua `"API KEY REQUIRED"` sobre la imagen de la tesela. Como el código HTTP es 200, Leaflet nunca ejecuta el fallback y el mapa queda cubierto de marcas de agua.
* **Solución Implementada:**
  1. **Módulo Desacoplado `src/lib/map-tile-provider.ts`:**
     * **Zero-Auth por defecto (sin marcas de agua):** Utiliza de forma nativa OpenStreetMap (`tile.openstreetmap.org`) con la clase CSS `.osm-dark-tiles` (`invert(100%) hue-rotate(180deg) brightness(86%) contrast(96%) saturate(72%)`) ya definida en `src/index.css`. Cero registros, sin límites y con cobertura nativa hasta zoom 19.
     * **Soporte opcional para CARTO con API Key:** Si el usuario suministra `VITE_CARTO_API_KEY` (disponible gratis para proyectos personales en `carto.com/basemaps/apikey/`), la URL se construye automáticamente con `?key=...`, restaurando la estética Dark Matter sin marcas de agua.
     * **Soporte para Esri Dark Gray:** Alternativa raster nativa sin clave con `maxNativeZoom: 16`.
  2. **Refactorización de `InteractiveRunMap.tsx`:** Delegación limpia y tipada a `resolveTileLayerConfig(mapStyle)`, eliminando lógica hardcodeada y dependencias de listeners `tileerror` ineficaces.
  3. **Suite de Pruebas Unitarias (`tests/map-tiles.test.mjs`):**
     * 6 nuevos tests exhaustivos que verifican: prevención activa del watermark de Carto en capa oscura por defecto, inyección de clave `?key=` cuando existe, descarte de claves vacías/blancas, compatibilidad con Esri Dark Gray, preservación de capas satélite y relieve, e instanciación sin errores en Leaflet.
     * Total de la suite elevado a **25 / 25 tests pasando en verde**.
  4. **Compilación de Producción:** Ejecutado `cmd /c "npm.cmd run build"` (`tsc -b && vite build`) completando al 100% sin advertencias ni errores.

### Hito 15: Corrección Integral del Coloreado Biométrico GPS por Pulso, Cadencia, Potencia y Ritmo (2026-11-09)
* **Petición del usuario:** "Tras el cambio no está funcionando el coloreado segun pulso o cadencia etc verifica procedimiento y arregla."
* **Diagnóstico de causa raíz:**
  1. En `server/data-repository.mjs` línea 402, `latestRunFull` tenía configurado `{ skipStreamChannels: true }`. Esto hacía que la actividad mostrada en la pantalla principal ("Hoy" / `CommandCenterView`) careciera de canales de telemetría a 1 Hz (`latest_run.stream` era `null`).
  2. Al no existir canales (`lat`, `lon`, `hr_bpm`, `cadence_spm`), `InteractiveRunMap` caía de forma invariable en la ruta de contingencia (`fallbackCoords`), dibujando una única línea monocroma fija en color cian (`C.accent`) independientemente del botón seleccionado.
  3. En actividades con streams crudos que no tenían precalculado `pace_sec_km`, no existía fallback derivando el ritmo desde `speed_mps`.
  4. En `InteractiveRunMap`, no existía auto-recuperación asíncrona de telemetría si una vista pasaba un objeto de actividad parcial, y la pulsación de filtros reseteaba el encuadre espacial (`fitBounds`) molestando la inspección de curvas.
* **Solución Implementada:**
  1. **Repositorio de Datos:** Habilitado `skipStreamChannels: false` en `server/data-repository.mjs` para `latestRunFull`, enviando la telemetría 1 Hz en el bootstrap inicial.
  2. **Motor de Extracción y Degradado ([geo-utils.ts](file:///g:/Mi%20unidad/Correr/src/lib/geo-utils.ts)):**
     * Implementadas y exportadas las funciones puras `extractTelemetryTrackPoints` (con soporte para `hr`, `cadence`, `power`, `gct`, `vert_ratio`, `elevation` y derivación automática de `pace` desde `speed_mps`) e `interpolateHexColor` (gradiente continuo esmeralda -> cielo -> ámbar -> rosa).
  3. **Componente [InteractiveRunMap.tsx](file:///g:/Mi%20unidad/Correr/src/components/InteractiveRunMap.tsx):**
     * Auto-recuperación en segundo plano (`fetch('/api/v2/activity/:id')`) si la actividad carece de `stream.channels`.
     * Control de estado autónomo reactivo (`internalColorMode`) y sincronización bidireccional de props.
     * Preservación del zoom y posición del usuario al conmutar entre métricas (solo llama a `map.fitBounds` si cambia de actividad `activity_id`).
  4. **Suite de Pruebas Unitarias (`tests/gps-map-bounds.test.mjs`):**
     * 4 nuevos tests añadidos (tests 8, 9, 10 y 11) verificando la extracción de métricas, fallback de ritmo, gradiente de color cromático y presencia de telemetría 1 Hz en `getBootstrapV2()`. Total de la suite elevado a **29 / 29 tests en verde (`npm test`)**.
  5. **Verificación:** `npm test` (29/29 verde) y `cmd /c "npm.cmd run build"` (0 errores).

### Hito 14: Migración Integral al Framework OpenSpec — Spec-Driven Development (2026-11-09)
* **Petición del usuario:** *"Vamos a mirgrar todo el projecto para usar un framework llamado open spec. https://github.com/Fission-AI/OpenSpec desde ahora en adelante vamos a usar esta metodologia, los archivos ya preecho .md vamos a qquitarlos o migrarlos."*
* **Acciones y Solución Implementada:**
  1. **Inicialización y Configuración de OpenSpec (`openspec/`):**
     * Desplegado OpenSpec mediante `openspec init --tools antigravity,gemini --language es`.
     * Creados e integrados los skills y workflows oficiales para Antigravity (`.agents/skills/openspec-*`, `.agents/workflows/opsx-*.md`) y Gemini CLI (`.gemini/commands/opsx/`, `.gemini/skills/`).
     * Configurado `openspec/config.yaml` definiendo el contexto de Cortex Run v2.5 (Local-First, React 19, TypeScript, ECharts, Leaflet, Node 24 SSE, Python 3.12, Forerunner 265), reglas para propuestas/specs/tareas y directrices de aplicación/archivo.
  2. **Migración Completa de las Especificaciones Preexistentes:**
     * Se migraron de forma exhaustiva los 7 documentos legacy de `specs/00` a `specs/06` y `SPEC-GARMIN-DATA-ENGINE.md` hacia 8 especificaciones atómicas de capacidad según la sintaxis RFC 2119 en `openspec/specs/`:
       * `openspec/specs/data-sync-pipeline/spec.md`: 4 requisitos (resolución en cascada de tokens OAuth, detección de huecos, telemetría 1 Hz profunda y emisión de eventos SSE).
       * `openspec/specs/local-database/spec.md`: 6 requisitos (índice maestro, detalle atómico JSON, streams 1 Hz, snapshots diarios, serie temporal CSV y perfil de atleta).
       * `openspec/specs/sports-science-analytics/spec.md`: 6 requisitos (Banister TRIMP/luTRIMP, Power RSS/rTSS, Banister PMC verdadero, ACWR desacoplado EWMA con Foster monotony/strain, Critical Speed CS/D' y Minetti GAP).
       * `openspec/specs/autonomic-health-sleep/spec.md`: 6 requisitos (lnRMSSD con media 7d y CV, banda dinámica SWC individual, plano de fase autonómico 4Q, pendiente vagal nocturna 5 min, arquitectura de sueño/SRI y curva Body Battery).
       * `openspec/specs/biomechanics-telemetry/spec.md`: 6 requisitos (rigidez k_leg/k_vert y F_max de Morin, optimización GCT/ratio vertical, detector de sobrezancada, dinámica estratificada por bandas de ritmo, durabilidad mecánica Q1 vs Q4 y Running Effectiveness).
       * `openspec/specs/design-system-ui/spec.md`: 6 requisitos (sistema de tokens OKLCH, tipografía tabular variable, oscilógrafo 1 Hz sincronizado con mapa GPS y desbordamiento saneado, modales Radix UI accesibles, paleta Ctrl+K y reactividad SSE).
       * `openspec/specs/workout-architect-bridge/spec.md`: 4 requisitos (calibración fisiológica de objetivos, flujo seguro de 2 pasos preview/create, programación en calendario Garmin y persistencia en biblioteca local).
       * `openspec/specs/ai-whiteboard/spec.md`: 4 requisitos (generación de widgets ECharts dinámicos, validación de esquema en ai_whiteboard.json, notificación reactiva SSE y catálogo de plantillas analíticas).
     * Eliminación de archivos legacy sustituidos: `specs/` (7 archivos) y `SPEC-GARMIN-DATA-ENGINE.md`.
  3. **Actualización de Protocolos y Herramientas del Proyecto:**
     * Actualizados `AGENTS.md`, `GEMINI.md`, `README.md` y `.agents/rules/garmin-database-protocol.md` referenciando el nuevo catálogo de capacidades `openspec/specs/`.
     * Añadido script `"openspec": "npx --yes @fission-ai/openspec"` en `package.json`.
  4. **Verificación y Calidad:**
     * `npm run openspec -- validate --specs --strict`: **8 / 8 especificaciones aprobadas en modo estricto (0 errores)**.
     * `npm run openspec -- doctor`: Raíz de OpenSpec validada y en perfecto estado.
     * `npm test`: **29 / 29 tests unitarios aprobados al 100%**.
     * `npm run build`: Compilación de producción `tsc -b && vite build` finalizada sin errores.

### Hito 15: Distribución Portable para Amigos, Centro IA (Exportador Multi-Sport + MCP), Soporte de Ciclismo y Natación, y Retiro de Pizarra IA (OpenSpec `friend-onboarding-and-retire-whiteboard`)
* **Petición del usuario:**
  1. Retirar la Pizarra IA experimental tanto de la aplicación compartida como de la del autor.
  2. Implementar soporte completo de Ciclismo y Natación como disciplinas de primer orden junto a la carrera a pie.
  3. Crear un Centro IA en la web para que amigos analicen sus datos con su propia IA en 3 modalidades:
     - Web Gratuito (ChatGPT, Claude, Gemini) con exportador JSON optimizado en peso/tokens y System Prompt Maestro.
     - Servidor Local MCP activo en segundo plano en la app para Claude Desktop y Cursor.
     - Antigravity / Gemini CLI nativo sin configuración adicional.
  4. Crear un instalador ejecutable autónomo y seguro que solicite credenciales de Garmin Connect (enmascaradas y con 2FA), monte un entorno de base de datos local limpia y descargue 30 días de datos.
  5. Empaquetar todo en una distribución portable `.zip` lista para enviar a amigos con instrucciones paso a paso.
* **Solución técnica implementada:**
  1. **Retiro de Pizarra IA:**
     - Eliminados `src/views/AiCanvasView.tsx`, `server/analytics/ai-canvas-engine.mjs`, `data/ai_whiteboard.json` y `tests/ai-canvas.test.mjs`.
     - Depurados tipos en `src/types/telemetry.ts`, navegación en `src/App.tsx` y `src/components/CommandPalette.tsx`, y rutas en `server.mjs`.
  2. **Motor Multideporte (Ciclismo y Natación):**
     - En `scripts/garmin_collector.py` y `server/data-repository.mjs`: extracción y enriquecimiento de métricas de ciclismo (`normalizedPower`, `averageBikingCadenceInRPM`, `functionalThresholdPower`, `trainingStressScore`, `intensityFactor`, `totalWork`, `leftRightBalance`) y natación (`poolLength`, `totalLengths`, `averageSWOLF`, `totalStrokes`, `averageStrokes`, `averageSwimCadenceInStrokesPerMinute`, `strokeType`, ritmo `/100m`).
     - Creada suite `tests/multisport.test.mjs` (3 tests de física de ciclismo y natación).
  3. **Centro IA & Exportador Multi-Sport:**
     - Creado `server/ai-export.mjs` con endpoints `/api/v2/export/ai-bundle`, `/api/v2/export/estimate` y `/api/v2/export/prompt`.
     - La exclusión de GPS por defecto reduce el tamaño de los datos en **>85%** (56 actividades pasan de >150 KB a ~55 KB, <15k tokens), haciéndolos 100% compatibles con modelos gratuitos como GPT-4o y Claude Sonnet.
     - Redactado `server/prompts/master-sports-prompt.md` con System Prompt Maestro adaptativo a la disciplina deportiva.
     - Creada vista `src/views/AiBridgeView.tsx` con presets rápidos, filtros por deporte, selector de granularidad, estimador en tiempo real de tokens/KB, botón de copia de prompt y pestaña MCP.
  4. **Servidor Local MCP Embebido:**
     - Creado `server/mcp-server-handler.mjs` integrado en `server.mjs` con 5 herramientas deportivas (`get_athlete_overview`, `get_activities`, `get_activity_details`, `get_daily_recovery`, `get_training_load_pmc`).
     - Creado puente stdio `scripts/cortex-mcp-server.mjs` para integración con Claude Desktop y Cursor.
     - Creada suite `tests/ai-bridge.test.mjs` (4 tests de validación del exportador y MCP).
  5. **Asistente Seguro de Onboarding y Ejecutable de Windows:**
     - Creado script interactivo `scripts/onboarding_wizard.py` con entrada de contraseña enmascarada (`getpass`), desafío 2FA de 6 dígitos, almacenamiento seguro de tokens OAuth en `~/.garminconnect` y replicación local, inicialización de base de datos vacía (`data/activities/`, `data/streams/`, `data/daily/`, `data/athlete/`, `data/history.csv`, `data/sync_state.json`) y sincronización bootstrap de 30 días.
     - Creado lanzador C# `launcher_src/InstaladorCortexRun.cs` y compilado con `csc.exe` a `Instalador Cortex Run.exe` en la raíz.
  6. **Empaquetador de Distribución Portable:**
     - Creado `scripts/package-distribution.mjs` (`npm run package:friends`) que genera `distribucion-amigos/` y `Cortex-Run-v2.0-Amigos.zip` (1.12 MB), con esqueleto limpio de base de datos, ejecutables nativos, guía de inicio rápido `LEEME_AMIGOS.txt` y estricta auditoría de seguridad que garantiza CERO tokens o actividades personales en el paquete.
* **Verificación de Calidad:**
  - `npm test`: **31 / 31 tests unitarios en verde**.
  - `cmd /c "npm.cmd run build"`: Bundle Vite compilado limpiamente sin errores ni chunks de la pizarra antigua.
  - `npm run openspec -- validate --specs --strict`: **9 / 9 especificaciones principales válidas al 100%**.
  - Cambio OpenSpec `friend-onboarding-and-retire-whiteboard` archivado con éxito.

### Hito 16: Integración del Cliente Oficial Garmin Connect Personal API (2026-11-10)
* **Petición del usuario:** Transicionar la recepción de datos hacia la nueva Personal API oficial de Garmin mediante clave API personal (`https://developer.garmin.com/gc-developer-program/personal/personal-api/`).
* **Investigación e Implementación de Arquitectura:**
  1. **Investigación de Capacidades y Restricciones:**
     - Se verificó que la Personal API oficial es 100% gratuita y opera en `https://personal.connectapi.garmin.com`.
     - Autenticación segura mediante canje de `ApiKey` por token `Bearer` con validez de 24 horas.
     - Cobertura completa de lectura (actividades, archivos `.FIT` originales, sueño, HRV diario, Body Battery, zonas cardíacas).
     - Se determinó que la API es estrictamente de solo lectura (*Pull-Only*), manteniendo el script de Python exclusivamente como puente de escritura para la subida de entrenamientos al Forerunner 265.
  2. **Cliente Oficial Nativo en Node.js ([garmin-personal-client.mjs](file:///g:/Mi%20unidad/Correr/server/garmin-personal-client.mjs)):**
     - Resolución automática de clave en orden: `process.env.GARMIN_PERSONAL_API_KEY`, `.env`, y directorios compartidos (`.garmin_tokens`, `~/.garminconnect`).
     - Gestión del ciclo de vida del token Bearer con caché en disco/memoria y renovación anticipada.
     - Auto-recuperación transparente ante códigos 401 Unauthorized.
     - Métodos tipados para actividades, descarga de telemetría `.FIT`, biometría de sueño, VFC nocturna, estrés y pulsaciones.
  3. **Script de Verificación y Diagnóstico ([test-personal-api.mjs](file:///g:/Mi%20unidad/Correr/scripts/test-personal-api.mjs)):**
     - Permite probar al instante la validez de la clave y obtener datos de perfil y últimas actividades desde la terminal.
  4. **Suite de Pruebas Unitarias TDD ([garmin-personal-api.test.mjs](file:///g:/Mi%20unidad/Correr/tests/garmin-personal-api.test.mjs)):**
     - 4 nuevos tests cubriendo resolución de variables, canje de token Bearer, peticiones autenticadas y reintentos automáticos tras 401.
     - Suite total elevada a **35 / 35 tests unitarios en verde (`npm test`)**.
  5. **Configuración y Validación en Vivo con la Clave del Atleta:**
     - Clave guardada de forma segura en `.env` y `.garmin_tokens/personal_api_key.txt` (ignorada por Git en `.gitignore`).
     - Test en vivo ejecutado con éxito total (`node scripts/test-personal-api.mjs`): token Bearer generado (JWT de 24h con scopes `CONNECT_READ`, `PERSONAL_API_FITNESS_READ`, `PERSONAL_API_WELLNESS_READ`), descarga de actividades (incluyendo 10K UGR Granada `25006762700`), métricas VFC/HRV nocturnas y descarga de archivo original `.FIT` (109.7 KB).

### Hito 17: Retirada de Vistas "Entrenar Reloj" y "Ciencia & Notas" (2026-11-10)
* **Petición del usuario:** "Vamos a quitar entrenar reloj y ciencia y notas."
* **Acciones de Refactorización y Limpieza:**
  1. **Tipado Central (`src/types/telemetry.ts`):** Estrechamiento de `ViewId` eliminando `"workouts"` y `"reports"`.
  2. **Navegación y Paleta (`src/App.tsx`, `src/components/CommandPalette.tsx`):**
     - Retirados los elementos de navegación en la barra lateral Obsidian y en la barra móvil.
     - Eliminadas las acciones de acceso rápido en el Command Palette (Ctrl+K).
     - Eliminadas las importaciones diferidas (`lazy`), manejadores `handleOpenWorkoutTemplate` y estados redundantes.
  3. **Tarjeta de Spotlight Diaria (`src/views/CommandCenterView.tsx`):**
     - Preservada la recomendación científica diaria del entrenador (duración, TSS, categoría, foco fisiológico y justificación).
     - Eliminados los botones que enlazaban a las vistas retiradas.
  4. **Eliminación de Vistas Huérfanas:** Supresión de `src/views/WorkoutStudioView.tsx` y `src/views/ReportsScienceView.tsx` para evitar código muerto y aligerar el empaquetado de producción.
  5. **Verificación de Calidad:**
     - Tests unitarios: **35 / 35 tests en verde (`npm test`)**.
     - Compilación TypeScript y Vite: **Compilación 100% limpia sin errores ni advertencias (`npm run build`)**.
     - OpenSpec: **9 / 9 especificaciones válidas (`npm run openspec -- validate --specs --strict`)**.

### Hito 18: Plataforma Integral Multideporte (OpenSpec `multisport-endurance-platform`) (2026-11-10)
* **Petición:** Reformar la app a plataforma completa de salud, carrera, ciclismo, natación y triatlón. Ejecutado por Teamwork (Hitos 1-3) y completado manualmente (Hito 4) tras agotarse la cuota.
* **Backend:** `server/analytics/multisport.mjs` (NP, IF, cTSS, VI, zonas Coggan, MMP, SWOLF, CSS, DPS, sTSS, brick), `pmc.mjs`/`load-pmc.mjs` (PMC compuesto rTSS+cTSS+sTSS), `data-repository.mjs` (`volume.by_discipline`), `bootstrap-v2.mjs`.
* **Frontend:** `CyclingView.tsx`, `SwimmingView.tsx`, navegación y paleta; nuevo `src/lib/discipline.ts` + `DisciplineSelector.tsx` integrado en Hoy (carga 7d por disciplina), Sesiones & GPS (filtro) y Carga & Forma (barras TSS apiladas, CTL/ATL/TSB por disciplina, CTL impacto vs bajo impacto).
* **Verificación:** 60/60 tests, `npm run build` limpio, OpenSpec 9/9 estricto. 17/17 tareas marcadas.

### Hito 19: Bloqueo/Purga de MyFitnessPal, Calendario por Días Naturales, Ocultación de Mapa sin GPS y Sincronización Histórica Absoluta (2026-11-10)
* **Petición del usuario:**
  1. Eliminar y bloquear por completo cualquier actividad procedente de MyFitnessPal en la base de datos.
  2. Mostrar en la vista `Hoy` las sesiones de los últimos 7 / 14 días agrupadas por **días naturales completos (`00:00–23:59`)**, listando todas las carreras y actividades de cada día natural.
  3. Ocultar por completo la sección del mapa GPS en cualquier actividad de cualquier deporte cuando no existan coordenadas GPS reales.
  4. Recuperar de Garmin Connect todos los datos históricos absolutos junto con sus streams de 1 Hz y trazados GPS.
* **Solución implementada:**
  1. **Purga y Bloqueo de MyFitnessPal (`scripts/garmin_collector.py`, `server/data-repository.mjs`, `scripts/update-history.mjs`):**
     - Añadido predicado `is_myfitnesspal_activity` que bloquea la ingesta desde la API, elimina automáticamente de disco (`data/activities/` y `data/streams/`) los 18 archivos legacy de MyFitnessPal y filtra en memoria y en `history.csv`.
  2. **Calendario por Días Naturales en `Hoy` (`src/views/CommandCenterView.tsx`, `server/data-repository.mjs`):**
     - Anclaje de ventanas rodantes al inicio del día natural (`00:00:00Z`) en `computeVolumePayload`.
     - Nuevo bloque interactivo **Calendario por Días Naturales** con selector `7 días naturales` / `14 días naturales` y filtro por disciplina (`Todo`, `Carrera`, `Ciclismo`, `Natación`), mostrando día a día (`Lun`, `Mar`... con fecha) todas las sesiones realizadas (ej. `Las Gabias Carrera`, `Granada Carrera`, `Ogíjares Carrera`) y acceso directo con un clic a su análisis.
  3. **Eliminación Condicional de Sección GPS sin Coordenadas (`src/lib/geo-utils.ts`, `CommandCenterView.tsx`, `TelemetryLabView.tsx`, `CyclingView.tsx`, `SwimmingView.tsx`):**
     - Creada función `hasValidGpsTrack(activity)` que comprueba si existen al menos 2 coordenadas geográficas reales en `stream.channels`, `gps_polyline` o `route_preview`.
     - Cuando una actividad no tiene GPS, se suprime por completo la tarjeta del mapa y el osciloscopio/tabla adyacente se expande a `lg:col-span-12`.
  4. **Sincronización Histórica Absoluta Garmin Connect:**
     - Ejecutado barrido completo (`--limit 1000 --enrich-activities 1000 --stream-limit 1000`), almacenando **70 / 70 actividades reales** y **70 / 70 streams 1 Hz + GPS** (`0` actividades de MyFitnessPal) y consolidando 43 días en `data/history.csv`.

### Hito 20: Diagnóstico y Corrección TDD del Observatorio de Natación (SWOLF, DPS, Cadencia, Brazadas y Desglose de Largos) (2026-11-11)
* **Petición del usuario:** "Vamos a arreglar la seccion de natacion, si lo ves bien un monton de los datos no salen, ni el swolf ni la destancia ni cadencia. Haz el protocolo correcto para verificar el problema, plantear solucion y pruebas unitarias y resolverlo."
* **Diagnóstico de Causa Raíz (3 eslabones):**
  1. **Mapeo de claves API Garmin Connect (`scripts/garmin_collector.py`):** Garmin devuelve en `summaryDTO` las claves `totalNumberOfStrokes`, `averageSwimCadence`, `numberOfActiveLengths` y `averageStrokeDistance: 0.0` (en piscina), mientras que el colector buscaba únicamente `totalStrokes`, `averageSwimCadenceInStrokesPerMinute` y `activeLengths` (que venían a `null`). Además, el desglose individual por largo de 25m (`lengthIndex`, `totalNumberOfStrokes`, `averageSWOLF`, `swimStroke`, `duration`) viene anidado dentro de `lapDTOs[*].lengthDTOs` y no se estaba extrayendo.
  2. **Sobreescritura destructiva en `computeSwimmingMetrics` (`server/analytics/multisport.mjs`):** La función leía `activity.splits` (series/laps sin `stroke_count` ni `length_index`) en lugar de `activity.swimming_metrics` y `length_splits`, provocando que `analyzeSwimSwolf` devolviera `average_swolf: null` (machacando el SWOLF real `47` del JSON) y que la gráfica y tabla mostraran `Largo undefined` y `#`.
  3. **Renderizado en `src/views/SwimmingView.tsx`:** Mostraba el subtítulo `"N/A en aguas abiertas"` siempre que `swolfAvg` era nulo, incluso en sesiones de piscina, y no traducía los estilos (`FREESTYLE` → `Crol`, `BREASTSTROKE` → `Braza`).
* **Solución Implementada y Verificación TDD:**
  - Actualizado `scripts/garmin_collector.py` para extraer `totalNumberOfStrokes`, `averageSwimCadence`, `numberOfActiveLengths`, calcular el DPS real (`distance_meters / total_strokes` = `1.59 m` en piscina) y extraer los largos individuales desde `lapDTOs[*].lengthDTOs` (`96` largos en `23583852706`). Re-enriquecidas las 5 actividades de natación en `data/activities/`.
  - Refactorizado `computeSwimmingMetrics` en `server/analytics/multisport.mjs` para preservar y fusionar `activity.swimming_metrics`, calcular DPS, cadencia por largo, ritmo `/100m` sobre `moving_duration_seconds` y numerar `length_index` sin valores `undefined`.
  - Actualizado `src/views/SwimmingView.tsx` con traducción de estilos, tooltips completos por largo y columnas de SWOLF/Brazadas/DPS/Cadencia tanto en piscina como en aguas abiertas.
  - Añadidos tests unitarios y de integración con base de datos real en `tests/multisport.test.mjs` (**62 / 62 tests en verde** y `npm run build` limpio).
* **Pendiente:** archivar el cambio (`/opsx-archive`), revisión visual en navegador y que Sesiones & GPS use paneles específicos de bici/nado para actividades no-carrera.
---

### Hito 21: Instalador Beta Autoextraíble (`Cortex-Run-Beta-Setup.exe`) y Bóveda Segura In-App de Garmin Personal API Key (`AES-256-GCM`) (2026-11-11)
* **Petición del usuario:** Crear una Beta como archivo de instalación para otras personas (`Cortex-Run-Beta-Setup.exe` + `.zip` portable) e implementar dentro de la propia aplicación web el sistema seguro para que cada usuario introduzca su `Garmin Connect Personal API Key` sin usar consola y acceda a toda la aplicación.
* **Solución Implementada:**
  1. **Bóveda Cifrada en Reposo (`server/api-key-vault.mjs`):**
     - Cifrado simétrico autenticado `AES-256-GCM` con clave derivada vinculada a la máquina local (`crypto.scryptSync` + salt aleatorio de 16 bytes + IV de 12 bytes + AuthTag) persistida en `.garmin_tokens/personal_api_key.enc.json` (permisos `0600`).
     - Enmascaramiento seguro (`95e2••••••••cf33`) para no exponer jamás la clave en texto plano en respuestas HTTP.
  2. **Motor de Sincronización Puro en Node.js para Garmin Personal API (`server/personal-api-sync.mjs`, `scripts/sync-incremental.mjs`):**
     - Permite que cualquier usuario que instale la Beta y configure únicamente su `Garmin Connect Personal API Key` desde la web (sin tokens OAuth clásicos ni necesidad de Python) sincronice su perfil, zonas cardíacas, actividades multideporte (carrera, ciclismo, natación), telemetría 1 Hz + GPS, parciales de 1 km y zonas sintetizadas desde el stream 1 Hz, sueño, curva VFC nocturna cada 5 min, Body Battery, pulso en reposo, `data/history.csv` y `data/sync_state.json`.
  3. **Endpoints de Autenticación y Onboarding en `server.mjs`:**
     - `GET /api/v2/auth/status` (e inyección de `auth_status` en `GET /api/v2/bootstrap`).
     - `POST /api/v2/auth/test`: valida la clave en vivo contra `https://personal.connectapi.garmin.com` devolviendo el nombre del atleta y su última sesión.
     - `POST /api/v2/auth/api-key`: verifica, cifra y guarda la clave localmente y lanza automáticamente la sincronización inicial con progreso en tiempo real vía SSE.
     - `DELETE /api/v2/auth/api-key`: desconecta y purga de forma segura la clave y el caché de token Bearer.
  4. **Experiencia en la Interfaz Web (`src/components/ApiKeyModal.tsx`, `src/App.tsx`):**
     - Apertura automática de la pantalla/modal de bienvenida cuando un usuario nuevo abre la Beta por primera vez (`needsOnboarding === true`) más banner destacado en el área principal.
     - Botón permanente **"API Garmin" / "Conectar API"** tanto en la barra superior como en el pie de la barra lateral con indicador luminoso de estado, campo de clave enmascarado con conmutador mostrar/ocultar, guía paso a paso con enlace directo al portal oficial de Garmin y barra de progreso en vivo.
  5. **Instalador Beta Autoextraíble Único (`launcher_src/InstaladorBetaSetup.cs`, `scripts/package-distribution.mjs`):**
     - Compilado `Cortex-Run-Beta-Setup.exe` (1.50 MB) con interfaz gráfica oscura Windows Forms que extrae la aplicación limpia en `%LOCALAPPDATA%\CortexRun`, preserva datos previos si se actualiza, crea el acceso directo en el Escritorio (`Cortex Run.lnk`) e inicia el servidor abriendo `http://localhost:3333`.
     - Generado también el paquete portable `Cortex-Run-v2.0-Amigos.zip` (1.49 MB) con auditoría estricta de seguridad (cero claves, cero tokens y cero actividades personales).
  6. **Verificación de Calidad:**
     - `npm test`: **65 / 65 tests unitarios en verde** (incluyendo cifrado `AES-256-GCM`, detección de manipulación, síntesis 1 Hz y extracción real de `Cortex-Run-Beta-Setup.exe --extract-only`).
     - `cmd /c "npm.cmd run build"`: compilación limpia de TypeScript + Vite en 11.44s.
     - `npm run openspec -- validate --specs --strict`: **9 / 9 especificaciones válidas al 100%**.

### Hito 22: Distribución Multiplataforma para Linux con Instalador Autónomo .run y Scripts Nativos (2026-11-11)
* **Petición del usuario:** "Vamos a hacerlo ahora para linux con la misma funcionalidad."
* **Solución Implementada:**
  1. **Scripts Ejecutables Nativos para Linux (`cortex-run.sh`, `stop.sh`, `sync.sh`):**
     - [cortex-run.sh](file:///g:/Mi%20unidad/Correr/cortex-run.sh): comprueba Node.js 18+, levanta el servidor Node en segundo plano en el puerto 3333 y abre el navegador por defecto del sistema mediante `xdg-open` / `sensible-browser`.
     - [stop.sh](file:///g:/Mi%20unidad/Correr/stop.sh): cierre limpio de procesos escuchando en el puerto 3333 (`lsof` / `fuser` / `pkill`).
     - [sync.sh](file:///g:/Mi%20unidad/Correr/sync.sh): lanzador de sincronización en consola.
  2. **Instalador Autónomo Autoextraíble para Linux (`Cortex-Run-Beta-Linux.run` — 1.31 MB):**
     - Script autoextraíble tipo *shar/tar.gz* ([launcher_src/installer-header.sh](file:///g:/Mi%20unidad/Correr/launcher_src/installer-header.sh)):
       - Extrae la aplicación en `~/.local/share/cortex-run` (o directorio indicado mediante `--prefix`).
       - Preserva la base de datos local y tokens si se actualiza sobre una instalación previa.
       - Registra el lanzador en el menú de aplicaciones de Linux y en el Escritorio (`~/.local/share/applications/cortex-run.desktop`).
       - Crea el comando global `cortex-run` en `~/.local/bin/`.
       - Lanza la aplicación automáticamente en el navegador para conectar la clave Personal API.
  3. **Generador Multiplataforma Integrado ([package-distribution.mjs](file:///g:/Mi%20unidad/Correr/scripts/package-distribution.mjs)):**
     - Genera simultáneamente:
       - Linux: `Cortex-Run-Beta-Linux.run` (1.31 MB) y `Cortex-Run-v2.0-Linux.tar.gz` (1.31 MB).
       - Windows: `Cortex-Run-Beta-Setup.exe` (1.51 MB) y `Cortex-Run-v2.0-Amigos.zip` (1.49 MB).
       - Guía unificada `LEEME_AMIGOS.txt` con instrucciones para ambos sistemas operativos.
  4. **Calidad y Verificación:**
     - `npm test`: **66 / 66 tests unitarios en verde** (añadido test de extracción de `Cortex-Run-Beta-Linux.run` y tarball).
     - `npm run openspec -- validate --specs --strict`: 9/9 especificaciones válidas.
     - `npm run build`: compilación de producción limpia.

---

## 🛠️ 4. Protocolo Obligatorio para Próximas Sesiones y Nuevos Equipos

Cualquier agente que trabaje en este repositorio debe seguir esta secuencia exacta:

```mermaid
flowchart TD
    A["Nueva Sesión de IA / Nuevo Dispositivo"] --> B["1. Leer HANDOFF.md y AGENTS.md"]
    B --> C["2. Confirmar al usuario estado actual y últimos cambios leídos"]
    C --> D["3. Atender requerimiento con enfoque Database-First"]
    D --> E["4. Si se cambia código: ejecutar 'npm test' y 'npm run build'"]
    E --> F["5. Actualizar HANDOFF.md con los nuevos cambios realizados"]
    F --> G["6. Responder al usuario detallando las acciones ejecutadas"]
```

### Reglas Clave:
1. **Local-Database-First (Zero-MCP Redundancy):** Toda información se consulta primero en `data/activities/`, `data/daily/`, `data/streams/` y `data/athlete/`. Solo sincronizar de Garmin Connect si faltan fechas o actividades concretas.
2. **Validación de Integridad:** Antes de dar por finalizada una tarea sobre el código:
   * Ejecutar tests: `npm test`
   * Compilar frontend: `cmd /c "npm.cmd run build"` (en Windows usar `cmd /c npm.cmd` para evitar bloqueos de PowerShell).
3. **Registro Vivo en HANDOFF.md:** Mantener actualizada la sección de cambios cronológicos y el estado de la aplicación.

---

## 📋 5. Hoja de Ruta y Próximas Mejoras Planificadas (Backlog)

* [x] Ejecutables autónomos Windows (`Garmin Running Lab.exe`, `Sincronizar Garmin.exe`, `Detener Servidor.exe`).
* [x] Detección automática de huecos al sincronizar por fecha (`sync-gap-detector.mjs`).
* [x] Resolución de tokens de Garmin Connect (`~/.garminconnect`).
* [x] Corrección TDD del bug de Leaflet/ECharts en sesión GPS (`Invalid LatLng object`).
* [x] **Optimización de Chunks Vite:** Code-splitting dinámico (`dynamic import()`) para el visor de mapas y gráficos pesados para reducir el bundle principal por debajo de 1 MB.
* [x] **Exportación de Informes en PDF:** Botón de descarga directa a PDF en la vista de *Ciencia & Notas* e informes diarios de recuperación.
* [x] **Plataforma Integral Multideporte (OpenSpec `multisport-endurance-platform`):** Transformación de raíz hacia un hub de resistencia completo: Salud, Carrera, Ciclismo (potencia Coggan, NP, IF, cTSS, VI, curva 5s-60m), Natación (SWOLF, CSS, ritmo/100m, DPS), PMC compuesto y preparación para triatlón.
* [ ] **Constructor Visual de Workouts en UI:** Diseñador interactivo de entrenamientos estructurados por bloques (intervalos, umbral, VO2max) con previsualización gráfica de potencia/ritmo antes de enviarlos al reloj.
* [ ] **Sincronización Periódica en Segundo Plano:** Opción configurable en la aplicación para sincronizar automáticamente cada mañana sin interacción manual.


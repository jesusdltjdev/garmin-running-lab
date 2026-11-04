# 🧭 HANDOFF & CONTINUIDAD MULTI-AGENTE — Garmin Running Lab v2.5 ("Cortex Run")

> **Propósito de este documento:**
> Este archivo es la **fuente única de verdad (Single Source of Truth)** sobre el estado del proyecto, el contexto acumulado de todas las conversaciones, los cambios realizados y la hoja de ruta.
> 
> **PROTOCOLO OBLIGATORIO DE CONTINUIDAD:**
> Todo asistente de IA (Gemini, Antigravity, Claude, etc.) que inicie una sesión en cualquier ordenador o conversación en este espacio de trabajo **DEBE SEGUIR ESTRICTAMENTE ESTA SECUENCIA**:
> 1. **Paso 1 (Lectura Obligatoria):** Leer este archivo `HANDOFF.md` completo al inicio de la sesión antes de responder o actuar.
> 2. **Paso 2 (Confirmación de Estado):** En su primera respuesta al usuario, debe confirmar expresamente que ha leído `HANDOFF.md`, detallando el estado actual y los últimos cambios reconocidos.
> 3. **Paso 3 (Registro de Cambios):** Cada vez que se implementen mejoras, correcciones, ejecutables o sincronizaciones, es OBLIGATORIO actualizar este archivo `HANDOFF.md` registrando la fecha, los cambios realizados y el nuevo estado.

---

## 📌 1. Estado Actual de la Aplicación y del Sistema

* **Fecha de corte y última verificación:** `2026-11-04`
* **Estado de la suite de pruebas:** ✅ **19 / 19 tests unitarios en verde (`npm test`)**
  * `tests/analytics.test.mjs`: 7 tests de física biomecánica (Minetti GAP, Morin spring-mass, Banister PMC, Daniels VDOT, D'_bal 1Hz, Garmin Workout Bridge, Biomechanics Lab v2.5).
  * `tests/gps-map-bounds.test.mjs`: 7 tests de coordenadas GPS en Leaflet/ECharts.
  * `tests/ai-canvas.test.mjs`: 5 tests del motor de Pizarra Dinámica IA (umbral, deuda de sueño, biomecánica Morin k_leg, Iso-HR 150 bpm y carga PMC).
* **Estado del Frontend:** ✅ **Compilado y empaquetado al 100% con Code-Splitting** en `dist/` vía `tsc -b && vite build` (React 19 + TypeScript + Tailwind CSS v4 + ECharts 5.6 + Leaflet 1.9 + Pizarra IA + Exportación PDF). Bundle inicial reducido de `1.65 MB` a `267 KB` (`82.5 KB` gzip).
* **Estado del Servidor Local:** ✅ Servidor Node.js nativo en `server.mjs` escuchando en el puerto `3333` (`http://localhost:3333`) con daemon activo, Live Reload mediante Server-Sent Events (SSE) y soporte para actualización reactiva de la pizarra (`ai_canvas_updated`).
* **Estado de Git / GitHub:** ✅ Sincronizado con repositorio remoto `origin/main` (`https://github.com/jesusdltjdev/garmin-running-lab.git`).
  * `Garmin Running Lab.exe`: Lanza el servidor en segundo plano, comprueba el puerto 3333 y abre el navegador por defecto.
  * `Sincronizar Garmin.exe`: Ejecuta la sincronización incremental en consola interactiva.
  * `Sincronizar Entre PCs.exe`: Verifica dependencias locales (`node_modules`), descarga cambios del otro PC (`git pull --rebase --autostash`) y sube datos nuevos a GitHub automáticamente.
  * `Detener Servidor.exe`: Cierra de forma limpia los procesos de Node en el puerto 3333.
  * `Probar Conexion Garmin.exe`: Verifica tokens y conectividad con Garmin Connect.
* **Estado de la Base de Datos Local (`data/`):**
  * `55` carreras enriquecidas en `data/activities/` con telemetría, Running Dynamics y clima (incluyendo sesión `24956430062`).
  * `32` streams multicanal de 1 Hz + polilíneas GPS en `data/streams/` (incluyendo carreras recientes de noviembre 2026).
  * `37` registros diarios completos en `data/daily/` hasta `2026-11-04` con hipnograma, Readiness, Body Battery y curvas HRV nocturnas cada 5 minutos.
  * Serie temporal consolidada `data/history.csv` actualizada hasta `2026-11-04`.
  * Perfil del atleta y umbrales en `data/athlete/profile.json`, `data/athlete/records.json` y `data/athlete/workouts.json`.

---

## 🧬 2. Fisiología y Biomecánica del Atleta (Datos Reales Verificados)

* **Dispositivo Primario:** Garmin Forerunner 265 (`deviceId: 3529528726`).
* **Datos Antropométricos:** Hombre, 21 años, estatura `172 cm` ($L_0 = 0.9116\text{ m}$), peso `70.9 kg`.
* **Umbrales Fisiológicos:**
  * Frecuencia Cardíaca Umbral (`LTHR`): `178 bpm`.
  * Ritmo Umbral Lactato (`LTP`): `4:39 /km`.
  * Velocidad Crítica (`CS`): `4:40 /km` ($D' = 178\text{ m}$).
  * Potencia Umbral de Carrera (`rFTP`): `352 W` (`4.96 W/kg`).
  * $\dot{V}\text{O}_2\max$: `52.5 ml/kg/min`.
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
* [ ] **Constructor Visual de Workouts en UI:** Diseñador interactivo de entrenamientos estructurados por bloques (intervalos, umbral, VO2max) con previsualización gráfica de potencia/ritmo antes de enviarlos al reloj.
* [ ] **Sincronización Periódica en Segundo Plano:** Opción configurable en la aplicación para sincronizar automáticamente cada mañana sin interacción manual.

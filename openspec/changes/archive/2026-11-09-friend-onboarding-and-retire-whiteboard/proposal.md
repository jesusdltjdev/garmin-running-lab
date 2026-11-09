# Proposal

## Why

El sistema actual está configurado exclusivamente para carrera a pie y para un único usuario en su máquina local. Para que amigos y otros atletas puedan usar Cortex Run de forma autónoma, privada y multideporte, se requiere: (1) un asistente ejecutable de onboarding seguro que configure su entorno y sincronice su base de datos local desde cero, (2) soporte de primer nivel para **Ciclismo y Natación** junto con Carrera (capturando potencia normalizada, TSS, IF, cadencia RPM y balance I/D en ciclismo; y SWOLF, brazadas, ritmo /100m, longitud de piscina y estilos en natación), (3) una nueva página dedicada de **Centro IA & Exportación Flexible** para descargar datasets JSON configurables (con filtros por deporte, fechas, exclusión de GPS para reducir peso un 90% y estimador de tokens) junto a prompts maestros para ChatGPT, Claude y Gemini, (4) un servidor MCP local integrado en segundo plano en `server.mjs`, y (5) la retirada definitiva de la Pizarra IA experimental.

## What Changes

* **Soporte Multideporte Integral (Ciclismo y Natación) en Ingesta, Almacenamiento y Analítica:**
  * **Ciclismo (`cycling`, `road_biking`, `gravel_cycling`, `mountain_biking`, `indoor_cycling`):**
    * Métricas de potencia: Potencia media, Potencia Normalizada (`normalizedPower` / NP), Factor de Intensidad (`IF` = NP / FTP), Training Stress Score (`TSS`), Índice de Variabilidad (`VI` = NP / AvgPower), Trabajo Mecánico Total (`total_work_kj`).
    * Métricas de pedaleo: Cadencia media y máxima en RPM (`averageBikingCadenceInRPM`), Balance Izquierda/Derecha (`leftRightBalance`), velocidad en km/h y desnivel.
  * **Natación (`swimming`, `lap_swimming`, `open_water_swimming`):**
    * Métricas de eficiencia: Índice SWOLF medio y mejor (`averageSWOLF`), brazadas totales (`totalStrokes`), brazadas por largo (`averageStrokes`), distancia por brazada en metros (`averageStrokeDistance`), cadencia de nado en brazadas/minuto (`averageSwimCadenceInStrokesPerMinute`).
    * Métricas de piscina y ritmo: Ritmo medio por 100 metros (`avg_pace_100m`), longitud de piscina configurada (`poolLength`), largos totales (`totalLengths`), y detección de tipo de brazada/estilo (`FREESTYLE`, `BACKSTROKE`, `BREASTSTROKE`, `BUTTERFLY`, `MIXED`).
* **Nueva Página en la UI: "Centro IA & Exportación Flexible":**
  * Espacio de trabajo dedicado en la aplicación web (`src/views/AiBridgeView.tsx`) para la interacción con IAs.
  * Presets listos para usar:
    * *Todas las Actividades Consolidadas (sin GPS):* Todas las sesiones con métricas deportivas específicas (carrera, bici, natación), excluyendo polilíneas GPS para ahorrar más del 90% del peso.
    * *Salud & Recuperación Longitudinal:* Serie temporal de sueño, hipnograma, HRV nocturno, RHR, estrés y Body Battery.
    * *Paquete Completo (Salud + Todas las Actividades):* Perfil del atleta + salud + sesiones multideporte.
  * Configurador modular multideporte:
    * Selector de deporte con iconos: Carrera (👟), Ciclismo (🚴), Natación (🏊), Fuerza (🏋️) y Todo (🌐).
    * Filtro por rangos de fechas (últimos 7 días, 30 días, 90 días, histórico completo o rango personalizado).
    * Selector granular de inclusión: métricas resumen, parciales/splits/largos, dinámica/brazadas/pedaleo, zonas FC/potencia, telemetría y GPS (desactivado por defecto).
    * Contador dinámico en tiempo real de tamaño aproximado en disco (KB) y tokens estimados para el contexto de la IA.
    * Botón de descarga de archivo JSON optimizado y botón de copiado de *System Prompt Maestro Deportivo* adaptado al deporte seleccionado.
* **Servidor MCP Integrado en Segundo Plano (`server.mjs` & `scripts/cortex-mcp-server.mjs`):**
  * El servidor local ejecuta el protocolo Model Context Protocol (MCP) en segundo plano dentro del mismo proceso de `Garmin Running Lab.exe` (`/mcp` SSE y puente stdio).
  * Exposición de herramientas deterministas multideporte: `get_athlete_overview`, `get_activities` (filtrable por deporte), `get_activity_details`, `get_daily_recovery`, `get_training_load_pmc` y `get_biomechanics_summary`.
  * Generación de snippet de configuración de 1 clic para `claude_desktop_config.json` y Cursor en la nueva página.
* **Asistente Ejecutable de Onboarding (`Instalador Cortex Run.exe` + `scripts/onboarding_wizard.py`):**
  * Solicitud interactiva y confidencial de credenciales de Garmin Connect (correo y contraseña enmascarada con `getpass`, con soporte para MFA de 6 dígitos).
  * Comprobación automática de requisitos (Node.js 18+ y Python 3.10+ con `garminconnect`).
  * Aprovisionamiento del árbol de directorios locales limpios (`data/activities/`, `data/streams/`, `data/daily/`, `data/athlete/`, `data/history.csv`, `data/sync_state.json`).
  * Sincronización bootstrap guiada (primeras 30 actividades multideporte y 30 días de biometría) y calibración del perfil.
  * Arranque automático del servidor en `http://localhost:3333` y apertura del navegador.
* **Retiro Completo de la Capacidad "Pizarra IA" (`ai-whiteboard`) — BREAKING:**
  * Eliminación de `src/views/AiCanvasView.tsx`, rutas `/api/canvas`, eventos SSE `ai_canvas_updated`, `data/ai_whiteboard.json` y la suite `tests/ai-canvas.test.mjs`.
* **Empaquetador de Distribución Portátil (`scripts/package-distribution.mjs`):**
  * Script reproducible que genera `distribucion-amigos/` listo para comprimir en `.zip` con `Instalador Cortex Run.exe` en la raíz, guía rápida `LEEME_AMIGOS.txt` de 3 pasos, y cero datos personales ni tokens del autor.

## Capabilities

### New Capabilities
- `standalone-onboarding-installer`: Asistente ejecutable seguro de configuración inicial, captura de credenciales OAuth de Garmin Connect, aprovisionamiento de la base de datos local y sincronización bootstrap para nuevos atletas.
- `ai-chatbot-bridge`: Centro integral de IA que incluye: nueva página de exportación flexible de datos JSON multideporte (con presets, filtros por deporte/fecha, exclusión opcional de GPS y estimador de tokens), servidor MCP local integrado en segundo plano en `server.mjs`, y compatibilidad nativa con Antigravity.

### Modified Capabilities
- `local-database`: Ampliación del esquema de entidades atómicas de actividad (`data/activities/{id}.json`) para almacenar formalmente métricas de Ciclismo (potencia normalizada, TSS, IF, VI, cadencia RPM, balance I/D) y Natación (SWOLF, brazadas, longitud de piscina, ritmo /100m, estilos de nado).
- `ai-whiteboard`: Retiro total de la capacidad de pizarra dinámica experimental (eliminación de requisitos de generación de widgets dinámicos, persistencia de esquema, eventos SSE y catálogo de plantillas).
- `design-system-ui`: Actualización de la interfaz para suprimir la Pizarra IA e integrar la nueva vista de primer nivel "Centro IA & Exportación" con diseño OKLCH y selector multideporte.

## Impact

* **Ingesta y Base de Datos:** Actualización de `scripts/garmin_collector.py` y `server/data-repository.mjs` para parsear y almacenar esquemas de Ciclismo y Natación.
* **Frontend:** Retiro de `AiCanvasView.tsx`, creación de `src/views/AiBridgeView.tsx` con tabs multideporte, actualización de `src/App.tsx`, tipos y barra de navegación. Recompilación en `dist/`.
* **Backend:** Endpoints `/api/v2/export/ai-bundle`, `/api/v2/export/estimate` y `/mcp` integrados en `server.mjs`, y puente stdio en `scripts/cortex-mcp-server.mjs`. Limpieza de rutas `/api/canvas`.
* **Tests:** Retiro de `tests/ai-canvas.test.mjs` y adición de tests para el exportador multideporte y servidor MCP en `tests/ai-bridge.test.mjs`.
* **Distribución:** Creación de `Instalador Cortex Run.exe`, `LEEME_AMIGOS.txt` y `scripts/package-distribution.mjs`.

## Out of Scope

* No se envían datos biométricos a APIs cloud externas de pago; el usuario elige si descarga sus JSONs para su propio ChatGPT/Claude o si usa el MCP local.
* No se almacenan contraseñas en texto plano: las credenciales se usan en memoria y se descartan tras generar tokens OAuth locales.

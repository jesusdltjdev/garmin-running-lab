# Tasks

## 1. Retiro de la Capacidad AI Whiteboard (Frontend, Backend y Pruebas)

- [x] 1.1 Eliminar `src/views/AiCanvasView.tsx` y suprimir referencias en `src/App.tsx`, `src/types/index.ts` y componentes de navegación, verificando tipos limpios con `npx tsc --noEmit`.
- [x] 1.2 Retirar endpoints `/api/canvas` y eventos `ai_canvas_updated` en `server.mjs` y `server/data-repository.mjs`, verificando arranque limpio de `node server.mjs`.
- [x] 1.3 Eliminar suite `tests/ai-canvas.test.mjs` y actualizar referencias en `package.json` y `tests/analytics.test.mjs`, verificando que `npm test` pase al 100%.
- [x] 1.4 Eliminar archivo local `data/ai_whiteboard.json` y recompilar producción con `npm run build`, verificando la desaparición del chunk `AiCanvasView-*.js`.

## 2. Motor Multideporte: Modelado y Estandarización de Ciclismo y Natación

- [x] 2.1 Actualizar `scripts/garmin_collector.py` para parsear campos específicos de Ciclismo (`normalizedPower`, `averageBikingCadenceInRPM`, `functionalThresholdPower`, `trainingStressScore`, `intensityFactor`, `totalWork`, `leftRightBalance`) y Natación (`poolLength`, `totalLengths`, `averageSWOLF`, `totalStrokes`, `averageStrokes`, `averageSwimCadenceInStrokesPerMinute`, `strokeType`).
- [x] 2.2 Actualizar `server/data-repository.mjs` con soporte de clasificación multideporte (`isRun`, `isBike`, `isSwim`, `isStrength`) y enriquecimiento de objetos de actividad con `cycling_metrics` y `swimming_metrics`.
- [x] 2.3 Crear tests unitarios en `tests/multisport.test.mjs` validando esquemas, cálculos de TSS/IF de ciclismo y SWOLF/ritmo /100m de natación.

## 3. Nueva Página: Centro IA & Exportación Flexible Multideporte (Frontend & Backend)

- [x] 3.1 Desarrollar el generador de paquetes JSON en `server/ai-export.mjs` y el endpoint `/api/v2/export/ai-bundle` con soporte para rangos de fechas, filtro por deporte (carrera, bici, natación, fuerza), inclusión granular de campos y exclusión de GPS por defecto.
- [x] 3.2 Implementar el estimador de tamaño en KB y tokens aproximados en `server/ai-export.mjs` expuesto vía `/api/v2/export/estimate`.
- [x] 3.3 Redactar el System Prompt Maestro Deportivo para Chatbots en `server/prompts/master-sports-prompt.md` con instrucciones adaptativas según la disciplina (running, cycling, swimming o triatlón).
- [x] 3.4 Construir la nueva página `src/views/AiBridgeView.tsx` con selector multideporte, tarjetas de presets, configurador modular, estimador reactivo de tokens, y botón de copia del prompt maestro.
- [x] 3.5 Añadir la ruta y enlace de navegación para "Centro IA" en `src/App.tsx`, verificando renderizado responsive y accesibilidad.

## 4. Servidor Local MCP Integrado en Segundo Plano (`server.mjs` y Stdio Bridge)

- [x] 4.1 Implementar el módulo Model Context Protocol en `server/mcp-server-handler.mjs` integrado en `server.mjs` en segundo plano con herramientas (`get_athlete_overview`, `get_activities`, `get_activity_details`, `get_daily_recovery`, `get_training_load_pmc`).
- [x] 4.2 Crear el script puente stdio `scripts/cortex-mcp-server.mjs` para clientes de escritorio como Claude Desktop y Cursor.
- [x] 4.3 Integrar en `src/views/AiBridgeView.tsx` la pestaña de conexión MCP con generador de snippet para `claude_desktop_config.json` y estado del servidor en vivo.
- [x] 4.4 Crear tests unitarios en `tests/ai-bridge.test.mjs` verificando el exportador JSON sin GPS, el filtrado y las herramientas MCP.

## 5. Asistente Seguro de Onboarding y Configuración (Python & C# Launcher)

- [x] 5.1 Desarrollar `scripts/onboarding_wizard.py` con verificación de pre-requisitos (Node.js 18+, Python 3.10+ y módulo `garminconnect`), solicitud enmascarada de credenciales (`getpass`) y soporte para token MFA de 6 dígitos.
- [x] 5.2 Implementar en `scripts/onboarding_wizard.py` el aprovisionamiento de una base de datos local limpia (`data/activities/`, `data/streams/`, `data/daily/`, `data/athlete/`, `data/history.csv`, `data/sync_state.json`) libre de datos del autor.
- [x] 5.3 Conectar la sincronización bootstrap inicial (`sync-incremental.mjs 30`) y el arranque automático del servidor local en el puerto 3333 con apertura del navegador predeterminado.
- [x] 5.4 Crear el código fuente `launcher_src/InstaladorCortexRun.cs` y compilar el ejecutable nativo `Instalador Cortex Run.exe` mediante `csc.exe`, verificando su ejecución en Windows.

## 6. Generador de Paquete de Distribución Portátil para Amigos

- [x] 6.1 Implementar `scripts/package-distribution.mjs` para ensamblar automáticamente el directorio distribuible `distribucion-amigos/` (incluyendo ejecutables `.exe`, `dist/`, dependencias mínimas de producción y `scripts/`).
- [x] 6.2 Crear la guía rápida de inicio `distribucion-amigos/LEEME_AMIGOS.txt` explicando el flujo de 3 pasos ("1. Doble clic en Instalador Cortex Run.exe", "2. Introduce tus credenciales Garmin", "3. ¡Listo!").
- [x] 6.3 Ejecutar `node scripts/package-distribution.mjs` y verificar que el paquete resultante no contiene ningún token OAuth, credenciales, historial personal ni archivos `.git`.

## 7. Verificación de Integridad y Cierre de Especificación

- [x] 7.1 Ejecutar `npm run openspec -- validate --changes --strict` verificando conformidad estricta de todos los artefactos de la propuesta.
- [x] 7.2 Ejecutar la suite completa de pruebas con `npm test` confirmando que todos los tests unitarios pasen en verde.
- [x] 7.3 Ejecutar `npm run build` y registrar los cambios y nuevo hito en `HANDOFF.md`.

## Workflow follow-up

- Aplicar el cambio con `/opsx-apply friend-onboarding-and-retire-whiteboard`.
- Sincronizar y archivar especificaciones con `/opsx-archive friend-onboarding-and-retire-whiteboard`.

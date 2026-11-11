# Tasks: Implementación de Plataforma Integral de Resistencia Multideporte

## 1. Capa de Modelado de Datos y Tipos (Database & Types)

- [x] 1.1 Extender `src/types/telemetry.ts` con interfaces completas para ciclismo (`CyclingMetrics`, `PowerDurationCurve`, `CogganPowerZones`), natación (`SwimmingMetrics`, `SwimLengthSplit`, `SwolfMetrics`) y `ViewId` con `"cycling"` y `"swimming"`, verificando tipado con `npx tsc --noEmit`.
- [x] 1.2 Extender el perfil del atleta en `data/athlete/profile.json` para alojar umbrales específicos de ciclismo (`ftp_watts`, zonas Coggan) y natación (`css_sec_100m`, longitud de piscina), verificando su carga en `server/bootstrap-v2.mjs`.
- [x] 1.3 Adaptar el catálogo maestro `data/activities/_index.json` y la serie temporal `data/history.csv` para clasificar y filtrar actividades por deporte (`running`, `cycling`, `swimming`), verificando que no se rompan las sesiones existentes mediante `npm test`.

## 2. Capa de Física y Motor Analítico Backend (Analytics & Backend Engine)

- [x] 2.1 Implementar el motor de física de potencia ciclista en `server/analytics/multisport.mjs` calculando Normalized Power (NP) con media móvil de 30s a la cuarta potencia, IF, cTSS, VI y curva de potencia (5s a 60m), verificando con `tests/multisport.test.mjs`.
- [x] 2.2 Implementar el motor de cinética de natación en `server/analytics/multisport.mjs` calculando ritmo por 100m, índice SWOLF por largo y sesión, distancia por brazada (DPS) y sTSS, verificando con `tests/multisport.test.mjs`.
- [x] 2.3 Actualizar `server/analytics/pmc.mjs` para computar el impulso diario compuesto de triatlón (rTSS + cTSS + sTSS) preservando el desglose de impacto muscular, verificando que la serie temporal PMC procese días multisesión sin errores.
- [x] 2.4 Extender el endpoint `/api/v2/bootstrap` en `server/bootstrap-v2.mjs` para entregar datos segregados por disciplina y métricas acumuladas de triatlón, verificando la respuesta JSON local.

## 3. Capa de Interfaz de Usuario: Vistas Especializadas (Frontend Views)

- [x] 3.1 Crear la vista especializada de ciclismo `src/views/CyclingView.tsx` con KPIs de potencia (NP, IF, cTSS, VI), gráfico ECharts de zonas Coggan, curva de potencia y mapa interactivo con telemetría de 1 Hz, verificando renderizado sin errores.
- [x] 3.2 Crear la vista especializada de natación `src/views/SwimmingView.tsx` con KPIs de ritmo/100m, SWOLF medio, DPS, desglose de parciales de piscina y trazados GPS de aguas abiertas, verificando renderizado sin errores.
- [x] 3.3 Integrar `CyclingView` y `SwimmingView` en `src/App.tsx` con lazy loading (`Suspense`), iconos ergonómicos de Lucide (`Bike`, `Waves`) y adición a `NAV_ITEMS`, verificando la navegación fluida.
- [x] 3.4 Actualizar la paleta de comandos `src/components/CommandPalette.tsx` para indexar las nuevas vistas y permitir filtrar actividades de ciclismo y natación, verificando con `Ctrl+K`.

## 4. Capa de Integración Multideporte en la Suite Existente (Cross-Discipline Hub)

- [x] 4.1 Incorporar selector de disciplina (Todas / Triatlón, Carrera, Ciclismo, Natación) en `src/views/CommandCenterView.tsx` ("Hoy") para alternar entre el resumen integral o el foco en un deporte específico, verificando la reactividad del dashboard.
- [x] 4.2 Añadir selector de deporte en `src/views/TelemetryLabView.tsx` ("Sesiones & GPS") para filtrar y analizar telemetría de sesiones ciclistas y de nado, verificando la sincronización de mapas y gráficas.
- [x] 4.3 Actualizar el gráfico de evolución en `src/views/LoadPmcView.tsx` para representar el volumen y la carga crónica (CTL) con barras o áreas apiladas por disciplina, verificando la correcta visualización de la carga compuesta.

## 5. Pruebas Unitarias, Calidad y Verificación Global (Verification & CI)

- [x] 5.1 Ampliar la suite de pruebas unitarias en `tests/multisport.test.mjs` cubriendo casos límite de ciclismo (sin potenciómetro, alta variabilidad) y natación (aguas abiertas, piscina corta/larga), verificando con `npm test`.
- [x] 5.2 Compilar el proyecto completo en producción con `cmd /c "npm.cmd run build"`, verificando que TypeScript no reporte errores de tipos y que Vite genere los chunks de código optimizados.
- [x] 5.3 Validar la suite estricta de OpenSpec ejecutando `npm run openspec -- validate --specs --strict`, verificando que todas las especificaciones y deltas pasen al 100%.


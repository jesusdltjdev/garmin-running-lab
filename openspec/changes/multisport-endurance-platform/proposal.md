# Proposal: Plataforma Integral de Resistencia Multideporte (Salud, Carrera, Ciclismo, Natación y Triatlón)

## Why

La aplicación actual está concebida casi con exclusividad para corredores ("Cortex Run" / Garmin Running Lab), limitando el valor analítico de los datos capturados por el reloj multideporte Garmin Forerunner 265 y sensores periféricos (potenciómetros, bandas de frecuencia cardíaca, cadenciómetros). Conectar y estructurar el entrenamiento de resistencia moderno exige evolucionar desde las raíces hacia un observatorio fisiológico integral que englobe salud y recuperación autonómica, carrera a pie, ciclismo, natación y preparación para triatlón, unificando la cuantificación de carga transversal (PMC compuesto) y ofreciendo interfaces especializadas para cada disciplina.

## What Changes

- **Evolución de Identidad de Marca y Arquitectura Core**: Reconceptualización de "Cortex Run" a "Cortex Multi-Sport Lab" (o Cortex Endurance Hub), soportando de forma nativa desde las raíces las 3 disciplinas fundamentales del triatlón y la salud autonómica global.
- **Nueva Sección Especializada de Ciclismo ("Ciclismo")**:
  - Modelado fisiológico de potencia Coggan: Potencia Normalizada (NP), Factor de Intensidad (IF), Training Stress Score de ciclismo (cTSS) e Índice de Variabilidad (VI).
  - Umbral de Potencia Funcional (FTP) y ratio potencia-peso ($W/\text{kg}$).
  - Curva de potencia media máxima (Power Duration Curve a 5s, 1m, 5m, 20m, 60m).
  - Telemetría 1 Hz ciclista: potencia, cadencia (rpm), equilibrio izq/der, velocidad, altimetría e inclinación.
- **Nueva Sección Especializada de Natación ("Natación")**:
  - Métricas de piscina (lap swimming) y aguas abiertas (open water).
  - Ritmo por 100 m ($min/100m$), índice SWOLF (eficiencia de nado), cadencia de brazada (spm) y distancia por brazada (DPS).
  - Velocidad Crítica de Nado (CSS - Critical Swim Speed) y descomposición por estilos (crol, espalda, braza, mariposa).
- **Consolidación de Carga Multideporte y Triatlón (Banister PMC Compuesto)**:
  - Cuantificación unificada de estrés diario sumando running (rTSS / GAP), ciclismo (cTSS / NP) y natación (sTSS / CSS).
  - Desglose por disciplina en gráficos de CTL, ATL y TSB para monitorizar la polarización y prevenir el sobreentrenamiento biomecánico de impacto.
  - Soporte para sesiones combinadas (Brick workouts) y futuras transiciones de triatlón (T1 / T2).
- **Filtro y Selector Global de Disciplina en UI**:
  - Filtros en "Hoy" (Command Center), "Sesiones & GPS" (Telemetry Lab) y "Carga & Forma" (PMC) para alternar entre vista combinada de triatlón o aislar carrera, ciclismo o natación.
- **Ampliación del Perfil del Atleta**:
  - Soporte en `data/athlete/profile.json` para umbrales específicos de ciclismo (`FTP`, curvas de potencia) y natación (`CSS`, ritmos base 100m), junto a los actuales de carrera (`LTHR`, `LTP`, `CS`).
- **Compatibilidad Hacia Atrás**:
  - Todas las carreras históricas y datos de salud ya registrados se mantienen intactos.

### Límites de Alcance y Lo que Queda Fuera (Out of Scope)
- No se implementa aún un motor de workouts estructurados en tiempo real para rodillos interactivos (smart trainers vía Bluetooth FTMS / ANT+ FE-C); la creación de entrenamientos se apoya en el ecosistema Garmin Connect.
- No se añade analítica de biomecánica 3D de pedaleo compleja (ángulos de par de torsión / Torque Effectiveness en tiempo real a >50 Hz), centrándose en métricas estándar de 1 Hz provistas por Garmin.

## Capabilities

### New Capabilities
- `multisport-discipline-hub`: Gestiona la clasificación multideporte nativa, perfiles de umbral por disciplina (FTP de ciclismo, CSS de nado, CS/LTP de carrera), modelado de transiciones/brick workouts y simulación de carga global para triatletas.

### Modified Capabilities
- `sports-science-analytics`: Modifica los requerimientos de cuantificación de estrés e impulso para soportar el cálculo de NP, IF, cTSS, VI, CSS, SWOLF, sTSS y el PMC Banister desacoplado multideporte.
- `design-system-ui`: Incorpora vistas dedicadas para Ciclismo y Natación, conmutador de disciplina multideporte, esquemas de color OKLCH específicos para agua/potencia y paleta de comandos adaptada a actividades no pedestres.
- `local-database`: Amplía el almacenamiento atómico para persistir métricas de potencia en ciclismo (W/kg, NP, balance de pedaleo) y natación (longitudes de piscina, SWOLF, brazadas) tanto en el catálogo de actividades como en el perfil del atleta y las series CSV.

## Impact

- **Código Frontend (`src/`)**: Nuevas vistas `CyclingView.tsx` y `SwimmingView.tsx`; ampliación de navegación `NAV_ITEMS`, `ViewId` y `CommandPalette.tsx` en `src/App.tsx`; conmutador multideporte en `CommandCenterView.tsx` y `TelemetryLabView.tsx`.
- **Tipos TypeScript (`src/types/telemetry.ts`)**: Extensión de interfaces de disciplina, métricas de sesión, umbrales de atleta y tipos de vista.
- **Motor Analítico Backend (`server/analytics/`)**: Creación/extensión de módulos de física de potencia ciclista y cinética de nado; cálculo de TSS compuestos en `pmc.mjs`.
- **Estructura de Datos Local (`data/`)**: Compatibilidad garantizada con `data/activities/`, `data/streams/` y enriquecimiento de `data/athlete/profile.json`.
- **Tests Unitarios (`tests/`)**: Adición de suites de prueba de física de ciclismo, nado y agregación compuesta de estrés multideporte.

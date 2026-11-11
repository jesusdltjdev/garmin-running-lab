# Technical Design: Plataforma Integral de Resistencia Multideporte

## Context

La aplicación "Cortex Run" opera como un observatorio local desacoplado (Local-First) con base de datos en JSON/CSV bajo `data/`, backend Node.js 24 con Server-Sent Events (SSE) y frontend React 19 + TypeScript + Tailwind CSS v4 + ECharts + Leaflet. El atleta utiliza un Garmin Forerunner 265, dispositivo multideporte capaz de registrar actividades de carrera, ciclismo en ruta/rodillo y natación en piscina/aguas abiertas. Ver `proposal.md` para la motivación de negocio y `specs/` para los requerimientos funcionales de cada capacidad.

## Goals / Non-Goals

**Goals:**
- Estructurar el núcleo del sistema para soportar de manera nativa e integrada: Carrera, Ciclismo, Natación, sesiones combinadas (Brick) y eventos de Triatlón.
- Crear dos vistas científicas especializadas:
  - `CyclingView.tsx`: Potencia normalizada (NP), Factor de Intensidad (IF), cTSS, Índice de Variabilidad (VI), curva de potencia (5s a 60m), zonas de potencia Coggan, cadencia y perfil altimétrico.
  - `SwimmingView.tsx`: Ritmo por 100m, índice de eficiencia SWOLF, cadencia y distancia por brazada (DPS), Velocidad Crítica de Nado (CSS), parciales de piscina y trazados GPS de aguas abiertas.
- Unificar la cuantificación de carga diaria mediante un PMC Banister Compuesto (rTSS + cTSS + sTSS) con descomposición visual por disciplina.
- Incorporar un selector global de disciplina (Todas / Triatlón, Carrera, Ciclismo, Natación) en CommandCenter ("Hoy"), Telemetry Lab ("Sesiones & GPS") y PMC ("Carga & Forma").
- Garantizar retrocompatibilidad con las 56+ carreras ya almacenadas y el histórico de biometría.

**Non-Goals:**
- Conexión directa BLE / ANT+ por WebBluetooth en el navegador (los datos se ingieren desde la base local y Garmin Connect).
- Análisis cinemático 3D de brazada mediante visión artificial por cámara.
- Control de rodillos inteligentes mediante protocolos FTMS en tiempo real durante la sesión.

## Decisions

### Decisión 1: Módulo Analítico Multideporte Centralizado (`server/analytics/multisport.mjs`)
- **Elección:** Consolidar el cálculo matemático de NP (media móvil 30s a la cuarta potencia), IF, cTSS, VI, SWOLF, ritmo/100m y CSS en un módulo puro de Node.js desacoplado, exportando funciones deterministas y tipadas.
- **Alternativa descartada:** Computar métricas complejas en el hilo principal del navegador dentro de componentes React.
- **Razón:** El precalculo en el servidor durante la sincronización o el bootstrap garantiza respuestas de API <100ms y evita micro-tirones (jank) al renderizar streams de 1 Hz.

### Decisión 2: PMC Banister Compuesto con Desglose de Impacto Biomecánico
- **Elección:** Calcular un impulso diario total $TL_d = \text{rTSS} + \text{cTSS} + \text{sTSS}$, pero manteniendo en paralelo la carga crónica específica de carrera $\text{CTL}_{\text{run}}$ frente a la carga no traumática de bajo impacto ($\text{CTL}_{\text{bike}} + \text{CTL}_{\text{swim}}$).
- **Alternativa descartada:** Un único número agregado sin etiquetado de disciplina.
- **Razón:** En triatlón, un aumento brusco de CTL ciclista o de natación no lesiona el tejido conectivo de las piernas, mientras que el mismo incremento en carrera dispararía el riesgo de periostitis o fascitis. Separar el impacto permite alertar al atleta con rigor biomecánico.

### Decisión 3: Arquitectura de Vistas en Frontend mediante `ViewId` Extendido
- **Elección:** Añadir `"cycling"` y `"swimming"` al tipo `ViewId` en `src/types/telemetry.ts` y montar las vistas con lazy loading (`Suspense`) e iconos de Lucide (`Bike`, `Waves`).
- **Alternativa descartada:** Anidar ciclismo y nado como subpestañas dentro de Telemetría.
- **Razón:** Ciclismo y Natación tienen identidades científicas y métricas completamente distintas (Watts vs min/100m vs GAP). Merecen observatorios de primer nivel en la barra lateral con su propio espacio analítico.

### Decisión 4: Enriquecimiento No Destructivo de `data/athlete/profile.json`
- **Elección:** Añadir objetos opcionales `cycling` (`ftp_watts`, `power_zones`, `power_duration_records`) y `swimming` (`css_sec_100m`, `pool_length_m`) en el perfil existente del atleta.
- **Alternativa descartada:** Crear archivos de perfil separados para cada deporte.
- **Razón:** Mantener un único `profile.json` consolida la identidad antropométrica del atleta (peso, edad, L0) evitando duplicidades.

## Risks / Trade-offs

- **[Riesgo: Actividades ciclistas sin potenciómetro]** → *Mitigación:* Cuando una salida en bici no tenga sensor de vatios, el motor calcula hrTSS basado en Frecuencia Cardíaca Umbral de ciclismo o TRIMP exponencial, asegurando que la sesión sume carga al PMC.
- **[Riesgo: Dispersión GPS en natación en aguas abiertas]** → *Mitigación:* Se aplica el módulo de saneamiento geográfico (`geo-utils.ts`) para eliminar saltos satelitales aberrantes producidos cuando la mano del reloj se sumerge en el agua.
- **[Riesgo: Saturación de la navegación lateral]** → *Mitigación:* Las vistas principales se ordenan ergonómicamente: Hoy, Centro IA, Carrera (Biomecánica, Sesiones), Ciclismo, Natación, Recuperación, Carga & Forma, Rendimiento, aprovechando la barra colapsable (Ctrl+B).

## Migration Plan

1. **Fase 1 (Tipos y Fórmulas Core):** Ampliar `src/types/telemetry.ts` y afianzar las suites de pruebas de física en `tests/multisport.test.mjs`.
2. **Fase 2 (Motor de Datos y Perfil):** Actualizar `server/analytics/` para procesar sesiones de bici y nado en el bootstrap v2 y sincronización incremental.
3. **Fase 3 (Frontend Views):** Desarrollar `CyclingView.tsx` y `SwimmingView.tsx` utilizando los componentes compartidos (`Card`, `StatTile`, `EChartBox`, `InteractiveRunMap`).
4. **Fase 4 (Integración Global):** Conectar el conmutador multideporte en `CommandCenterView.tsx`, `TelemetryLabView.tsx` y `LoadPmcView.tsx`.
5. **Fase 5 (Validación):** Ejecutar `npm test`, `npm run build` y validación estricta de OpenSpec.

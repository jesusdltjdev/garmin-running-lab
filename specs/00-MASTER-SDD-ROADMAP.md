# SPEC-00: Master Spec-Driven Development (SDD) Roadmap — Garmin Running Lab v2.0 ("Cortex Run")

> **Estado del Proyecto:** ✅ **v2.0 Producción Completada al 100%** (Arquitectura Local-First + Motor Científico + SPA React 19)
> **Dispositivo Principal Detectado:** Garmin Forerunner 265 (ID `3529528726`)
> **Perfil Fisiológico Base:** LTHR `178 bpm` | Ritmo Umbral `4:39 /km` (`3.583 m/s`) | rFTP `352 W` (`4.96 W/kg` @ `70.9 kg`) | FC Máx `199 bpm` | Altura `172 cm`

---

## 1. Visión del Proyecto

Transformar **Garmin Running Lab** desde un prototipo monolítico de visualización básica en una **plataforma local-first de ciencia del deporte, biomecánica y prescripción inteligente de élite** (nivel *WKO5 + Intervals.icu + Whoop + Stryd PowerCenter*), diseñada específicamente en torno a:

1. **Extracción Total de la API de Garmin Connect y Garmin MCP (100% de cobertura):** Aprovechando tanto las 28 herramientas del servidor `garmin-mcp` (incluyendo escritura y programación de entrenamientos en el reloj) como la telemetría profunda de alta frecuencia (1 Hz, 24 canales, GPS, biomecánica de impacto, potencia en zonas, curvas nocturnas de HRV cada 5 min, umbral de lactato autodetectado y balance de carga de 4 semanas) registrada por el **Forerunner 265**.
2. **Ciencia del Deporte de Vanguardia (Literatura 2020–2026):** Sustituyendo heurísticas simplistas o erróneas por modelos matemáticos validados por revisión por pares (*Maunder & Zanini* en durabilidad fisiológica por kJ, *Plews & Nuuttila* en $\ln\text{RMSSD}$ + $\text{CV}$ + $\text{SWC}$, *Smyth & Muniz-Pumares* en Velocidad Crítica $CS$ y $D'$ de campo, *Morin* en rigidez elástica de la pierna $k_{\text{leg}}$, *Minetti* en ritmo ajustado por pendiente GAP, *Impellizzeri* en carga desacoplada EWMA, *Treff* en Índice de Polarización y *Windred* en Índice de Regularidad del Sueño SRI).
3. **Estética y Experiencia de Usuario 2026 ("Precision Bio-Telemetry Observatory"):** Aplicación moderna en **React 19 + TypeScript + Vite + Tailwind CSS v4 + ECharts + Mapas Interactivos GPS**, con diseño oscuro de precisión milimétrica, tipografía tabular (`JetBrains Mono`), micro-interacciones fluidas, paleta de comandos (`Ctrl+K`) y reactividad instantánea vía SSE.
4. **Arquitectura Guiada por Especificaciones (Spec-Driven Development) y Continuidad Multi-Agente:** Documentación modular exhaustiva para que cualquier agente de IA (Gemini / Antigravity) comprenda cada ecuación, esquema de datos, endpoint y estado de implementación sin pérdida de contexto.

---

## 2. Índice de Especificaciones Técnicas (`specs/`)

Todo cambio de código en este repositorio se rige por estos documentos maestros:

| Código | Archivo | Propósito |
| :--- | :--- | :--- |
| **SPEC-00** | [`specs/00-MASTER-SDD-ROADMAP.md`](./00-MASTER-SDD-ROADMAP.md) | Hoja de ruta maestra, principios SDD y checklist de hitos. |
| **SPEC-01** | [`specs/01-AUDIT-AND-API-CAPABILITIES.md`](./01-AUDIT-AND-API-CAPABILITIES.md) | Auditoría forense de v1.0 y catálogo completo de capacidades de la API de Garmin + MCP. |
| **SPEC-02** | [`specs/02-SPORTS-SCIENCE-ANALYTICS-SPEC.md`](./02-SPORTS-SCIENCE-ANALYTICS-SPEC.md) | Fórmulas matemáticas exactas, algoritmos fisiológicos y bibliografía científica (2002–2026). |
| **SPEC-03** | [`specs/03-UX-UI-DESIGN-SYSTEM-SPEC.md`](./03-UX-UI-DESIGN-SYSTEM-SPEC.md) | Sistema de diseño visual 2026, arquitectura de 7 vistas, mapas GPS y oscilógrafo 1 Hz. |
| **SPEC-04** | [`specs/04-SYSTEM-ARCHITECTURE-SPEC.md`](./04-SYSTEM-ARCHITECTURE-SPEC.md) | Esquemas JSON/CSV v2 (compatibles con `AGENTS.md`), pipeline de sincronización, API REST/SSE y pruebas. |
| **SPEC-05** | [`specs/05-V2.5-APPLE-UX-BIOMECHANICS-ACTIONABLE-SPEC.md`](./05-V2.5-APPLE-UX-BIOMECHANICS-ACTIONABLE-SPEC.md) | Evolución v2.5: Home sintetizada Cupertino Obsidian, ampliación universal a pantalla completa, métricas actuables y Laboratorio de Biomecánica 1 Hz. |
| **HANDOFF** | [`../HANDOFF.md`](../HANDOFF.md) | Registro vivo de estado, decisiones, pruebas y protocolo de continuación inmediata entre agentes IA. |

---

## 3. Fases de Ejecución (Checklist Maestro — 100% Completado)

- [x] **Fase 1: Investigación Científica, Sondeo Real de API Garmin y Especificaciones SDD**
  - [x] Auditoría completa del código v1.0 (`server.mjs`, `public/index.html`, `scripts/*.mjs`, `data/`).
  - [x] Inspección de las 28 herramientas de `garmin-mcp` v0.5.0 y verificación empírica de payloads del Forerunner 265.
  - [x] Revisión bibliográfica actualizada (Durabilidad kJ, $\ln\text{RMSSD}$/CV/SWC, $CS/D'$, Rigidez $k_{\text{leg}}$ de Morin, EWMA desacoplado, SRI).
  - [x] Redacción completa de `specs/00` a `specs/04` y `HANDOFF.md`.
- [x] **Fase 2: Motor de Datos Local-First v2 y Sincronización Profunda (`scripts/` + `data/`)**
  - [x] Colector profundo sancionado (`scripts/garmin_collector.py` + `scripts/sync-incremental.mjs` + `scripts/garmin_workout_cli.py`) usando el entorno `garmin-mcp` y tokens OAuth existentes.
  - [x] Sincronización al día y enriquecimiento retroactivo de `53` carreras v2, `30` streams 1 Hz + GPS, `32` días de salud avanzada, perfil fisiológico (`LTHR`, `LTP`, `rFTP`, `Load Focus`), `12` récords personales y biblioteca de entrenamientos.
  - [x] Preservación estricta de retrocompatibilidad con `data/activities/_index.json`, `data/activities/{id}.json`, `data/daily/{date}.json`, `data/history.csv` (`31` filas limpias) y `data/sync_state.json`.
- [x] **Fase 3: Motor Analítico Científico y Backend API v2 (`server/`)**
  - [x] Implementación modular pura en `server/analytics/*.mjs` de todos los modelos matemáticos de `SPEC-02`.
  - [x] Suite de tests automatizados (`tests/analytics.test.mjs` con `node --test`, `6/6` tests aprobados).
  - [x] Servidor HTTP/SSE ultrarrápido (`server.mjs` + `server/data-repository.mjs` + `server/mcp-workout-bridge.mjs`) con endpoints `/api/v2/*`, puente seguro de creación/programación de entrenamientos en Garmin Connect y retrocompatibilidad `/api/summary`.
- [x] **Fase 4: Aplicación Web de Nueva Generación (`src/` -> `dist/`)**
  - [x] Configuración de **React 19 + TypeScript + Vite + Tailwind CSS v4 + ECharts + Leaflet Dark Maps + Lucide**.
  - [x] Construcción de las 7 vistas interactivas de alta precisión visual (`SPEC-03`) + Paleta de Comandos `Ctrl+K` + Sincronización en vivo desde la UI.
  - [x] Compilación limpia de producción (`npm run build` -> `dist/`) servida por `node server.mjs` y compatible con `abrir-visualizador.bat`, `launch.vbs` y `run-dashboard.ps1`.
- [x] **Fase 5: Actualización de Reglas/Skills IA y Verificación Integral End-to-End**
  - [x] Actualización de `AGENTS.md`, `GEMINI.md`, `.agents/rules/garmin-database-protocol.md`, `.agents/skills/garmin-morning-analyst/SKILL.md` y creación de `.agents/skills/garmin-workout-architect/SKILL.md`.
  - [x] Verificación automatizada de tests (`npm test`), compilación (`npm run build`) y endpoints HTTP en vivo en `http://localhost:3333`.

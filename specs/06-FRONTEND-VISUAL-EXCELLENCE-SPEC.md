# SPEC-06: Excelencia Visual del Front-End — "Design System 3.0"

> **Estado:** 🟢 IMPLEMENTADO Y VERIFICADO (Fases 1, 2, 3 y 4 completadas con commits individuales).
> **Fecha:** 2026-11-09
> **Metodología:** Spec-Driven Development → (1) investigación → (2) requisitos → (3) aviso al usuario → (4) implementación por fases → (5) verificación (`npm test` + `npm run build`).
> **Relación con otras specs:** extiende y unifica SPEC-03 (sistema de diseño) y SPEC-05 (estilo Apple). Si hay conflicto, **SPEC-06 prevalece**.

---

## 1. Investigación: cómo lo hacen las compañías punteras

> Nota de fiabilidad: las conclusiones salen de búsquedas web agregadas (artículos de terceros, no documentación oficial de cada empresa). Son patrones consistentes entre fuentes, pero conviene tratarlos como "buenas prácticas contrastadas", no como hechos verificados de cada empresa.

### 1.1 Linear / Vercel / Stripe — ingeniería de producto
| Patrón | Qué hacen | Aplicabilidad aquí |
|---|---|---|
| **Tokens como fuente única** | Colores, radios, espaciado y tipografía viven en tokens semánticos (`--surface-1`, `--text-muted`), no en hex sueltos. | **Alta.** Hoy hay ~220 hex hardcodeados en vistas. |
| **Color perceptual (OKLCH)** | Escalas en OKLCH: la luminosidad (L) fija el contraste, croma/matiz se varían por separado. | **Alta.** Tailwind v4 lo soporta nativamente. |
| **Escalera de superficies + 1 acento** | Fondo casi negro (no `#000`), 3–4 niveles de elevación, bordes de 1 px, **un solo acento cromático** disciplinado. | **Alta.** Hoy conviven sky, emerald, violet, amber, rose a la vez sin jerarquía. |
| **Rendimiento = parte del diseño** | Presupuestos de render/JS aplicados en los primitivos (botón, tarjeta), no auditorías finales. | Media (ya hay code-splitting). |
| **Movimiento funcional** | Animación solo para preservar contexto espacial; respeta `prefers-reduced-motion`; solo `transform`/`opacity`. | **Alta.** Hoy: cero soporte reduced-motion. |
| **Local-first / UI optimista** | La interfaz responde de inmediato desde estado local. | Ya cumplido (base local + SSE). |

### 1.2 WHOOP / Oura / Apple Fitness — salud y biometría
1. **Compresión antes que complejidad:** un único score accionable (Recovery/Readiness/Anillos) como puerta de entrada; nunca HRV crudo en primer plano.
2. **Divulgación progresiva en 3 niveles:** *Vistazo* (estado + recomendación) → *Contexto* (tendencias, baselines) → *Forense* (curvas crudas 1 Hz, hipnograma).
3. **Texto proactivo > gráficos pasivos:** frases en lenguaje natural ("tu cuerpo muestra señales de carga…") con el mismo peso visual que el gráfico.
4. **Modo oscuro funcional:** fondo oscuro + color de estado (verde/ámbar/rojo) que comunica al instante, sin decoración.
5. **Tarjetas modulares tocables** que expanden a tendencia semanal/mensual/anual.

### 1.3 Intervals.icu / WKO5 / Strava — analítica deportiva
- **Jerarquía macro→micro:** KPIs (CTL/ATL/TSB) → distribución/curvas de potencia-duración → actividad individual.
- **Sparklines junto a cada KPI** y **small multiples** (mismo gráfico repetido por bloque) en vez de un único gráfico "espagueti".
- **Paleta apta para daltonismo:** el clásico PMC verde/rojo (forma vs fatiga) es ilegible para ~8 % de hombres. Se recomienda Okabe-Ito o equivalente y **no depender solo del color** (forma, etiqueta, patrón).
- **ECharts a escala:** `sampling: 'lttb'` para series 1 Hz, tema global registrado, `axisPointer` enlazado entre gráficos (ya existe parcialmente).

### 1.4 CSS/Web moderno (2026)
- **Container queries** → widgets que se adaptan a su contenedor (tarjeta en grid, en modal o en móvil).
- **`@property`** → anillos/contadores animados en GPU sin JS.
- **`font-variant-numeric: tabular-nums`** global en cifras (ya se usa `JetBrains Mono` en parte).
- **View Transitions API** (con *feature check*) → transición entre vistas y apertura de tarjeta→detalle.
- **Scroll-driven animations** → elevación de cabecera sin listeners JS.
- **Stack típico:** Tailwind v4 `@theme` (tokens en CSS) + primitivos headless accesibles (Radix) + Motion para gestos/layout, cuidando **INP** (`startTransition`, animar solo `transform`/`opacity`).

---

## 2. Auditoría del estado actual (medida sobre el código)

| # | Hallazgo | Evidencia | Impacto |
|---|---|---|---|
| A1 | **Tokens incompletos y duplicados.** `index.css` define 4 variables pero las vistas usan ~220 hex literales; `index.html` usa `#07090e`, `index.css` `#040508`, SPEC-03 `#06090f`, SPEC-05 `#030508`. | grep de `#RRGGBB` en `src/{views,components}` | Inconsistencia visual; cambiar tema es costoso |
| A2 | **Tipografía diminuta:** ~110 usos de `text-[9px..11px]`. | grep | Legibilidad/fatiga; incumple mínimos de accesibilidad |
| A3 | **Accesibilidad casi nula:** 0 `aria-*`/`prefers-reduced-motion` en vistas y componentes, 1 coincidencia en `App.tsx`; `FullscreenModal` cierra con `Escape` pero sin `role="dialog"`, `aria-modal` ni *focus trap*. | grep + lectura | Barrera de uso por teclado/lector de pantalla |
| A4 | **Gráficos sin tema global:** ninguna llamada a `echarts.registerTheme`; cada una de las 19 `EChartBox` define sus colores; sin `sampling`. | grep | Paleta incoherente; coste en series 1 Hz |
| A5 | **Fuentes desde Google Fonts (CDN)** en una app *local-first*. | `index.html` | Sin internet cae a fuentes del sistema; FOUT; dependencia externa |
| A6 | **Mapa oscuro por filtro CSS** (`invert/hue-rotate`) sobre teselas OSM, no teselas oscuras nativas (SPEC-03 pedía CartoDB Dark Matter). | `InteractiveRunMap.tsx`, `index.css` | Colores de ruta distorsionados; rutas poco legibles |
| A7 | **`backdrop-filter` en 11 puntos** (tarjetas, cabecera, sidebar). | grep | Coste de GPU en pantallas con muchas tarjetas |
| A8 | **Estados de carga genéricos:** spinner circular en vez de *skeletons* con la forma del contenido. | `App.tsx` | Percepción de lentitud y saltos de layout |
| A9 | **Sin sistema de acento:** 5 colores semánticos compiten; el acento de marca (sky) se mezcla con los de estado. | `App.tsx`, vistas | Jerarquía visual débil |
| A10 | **Vistas monolíticas** (`TelemetryLabView` 35 KB, `BiomechanicsView` 31 KB, `CommandCenterView` 29 KB) con UI inline sin primitivos compartidos (`Card`, `Stat`, `Segmented`…). | tamaños de archivo | Duplicación; difícil mantener coherencia |
| A11 | Tarea previa en el árbol git: cambios sin commitear en `data/`, `dist/`, `AGENTS.md`, `GEMINI.md`, `HANDOFF.md`. | `git status` | Hay que aislar los commits del front-end |

**Lo que ya está bien (se conserva):** estética Obsidian + glass, `tabular-nums`, paleta de comandos `Ctrl+K`, code-splitting, ampliación a pantalla completa de gráficos, SSE en vivo, `ErrorBoundary`.

---

## 3. Requisitos

Convención: **MUST** = obligatorio; **SHOULD** = deseable; cada requisito tiene criterio de aceptación (CA) verificable.

### Fase 1 — Fundamentos (tokens, tipografía, accesibilidad) · riesgo bajo
- **FR-1.1 (MUST) Tokens semánticos en `@theme` (Tailwind v4, OKLCH).** Superficies (`canvas`, `surface-1..3`), texto (`primary/secondary/muted`), bordes, acento único de marca y 5 colores de estado fisiológico (recuperación, carga crónica, umbral, fatiga, neuro).
  *CA:* un solo fichero define la paleta; el fondo es idéntico en `index.html`, CSS y gráficos; ≥90 % de los hex de `src/views` y `src/components` sustituidos por tokens (los restantes justificados: datos/ECharts).
- **FR-1.2 (MUST) Escala tipográfica con mínimo 12 px** para texto informativo; 11 px solo en etiquetas decorativas en mayúsculas. Jerarquía: *display* (KPI 40–56 px), título, cuerpo, etiqueta. `tabular-nums` en toda cifra.
  *CA:* 0 usos de `text-[9px]`/`text-[10px]`; ≤10 de `text-[11px]`, listados.
- **FR-1.3 (MUST) Fuentes autoalojadas** (`@fontsource-variable/inter`, `jetbrains-mono`, `plus-jakarta-sans`) con `font-display: swap`; sin peticiones a Google Fonts.
  *CA:* la app renderiza con la tipografía correcta sin red.
- **FR-1.4 (MUST) Accesibilidad base:** foco visible (`:focus-visible`) coherente; `FullscreenModal` y `CommandPalette` con `role="dialog"`, `aria-modal`, *focus trap* y devolución de foco; `aria-label` en botones solo-icono; `prefers-reduced-motion` desactiva animaciones no esenciales; contraste de texto ≥ 4.5:1 (≥ 3:1 en texto grande y UI).
  *CA:* navegación completa por teclado; verificación con Lighthouse/axe ≥ 95 en accesibilidad.
- **FR-1.5 (SHOULD) Preferencia de tema:** respetar `prefers-color-scheme` solo si se aprueba tema claro (ver §6, pregunta 3).

### Fase 2 — Primitivos de UI y composición · riesgo medio
- **FR-2.1 (MUST) Librería interna `src/ui/`:** `Card`, `StatTile` (valor + unidad + delta + sparkline), `SegmentedControl`, `Badge/StatusPill`, `Skeleton`, `SectionHeader`, `Disclosure` (divulgación progresiva), `Tooltip`.
  *CA:* las 3 vistas más grandes los usan; se elimina CSS/markup duplicado.
- **FR-2.2 (MUST) Skeletons** con la forma del contenido en carga inicial y en `Suspense` de cada vista (sin saltos de layout, CLS ≈ 0).
- **FR-2.3 (MUST) Navegación pulida:** transición entre vistas (View Transitions con *feature check* + fallback instantáneo), sidebar colapsable a iconos, barra inferior en móvil, cabecera con elevación al hacer scroll (CSS puro).
- **FR-2.4 (SHOULD) Container queries** en `StatTile`/`Card` para adaptarse a su ancho real (grid, modal, móvil).
- **FR-2.5 (SHOULD) Reducir `backdrop-filter`** a cabecera, sidebar y modales; las tarjetas pasan a superficies sólidas con degradado (mejor rendimiento, mismo aspecto).

### Fase 3 — Visualización de datos · riesgo medio
- **FR-3.1 (MUST) Tema ECharts global** (`registerTheme("cortex-dark")`) con paleta apta para daltonismo, rejillas tenues, tipografía de tokens y tooltips unificados; las 19 gráficas lo heredan y se eliminan colores locales redundantes.
  *CA:* cambiar un token cambia todas las gráficas; PMC (CTL/ATL/TSB) legible simulando deuteranopia.
- **FR-3.2 (MUST) Series 1 Hz con `sampling: "lttb"`** y `progressive` donde proceda, sin perder los picos relevantes.
  *CA:* hover/zoom fluido en el stream más largo (>10 km); tests GPS existentes siguen verdes.
- **FR-3.3 (MUST) No depender solo del color:** zonas y estados llevan además icono/etiqueta/patrón.
- **FR-3.4 (SHOULD) Mapa con teselas oscuras nativas** (CartoDB Dark Matter) en lugar del filtro `invert`, con fallback a OSM si falla; verificar licencia/atribución.
- **FR-3.5 (SHOULD) Anillo de *Readiness* animado** con `@property` y contador numérico animado (solo `transform/opacity` o propiedades registradas), respetando reduced-motion.
- **FR-3.6 (SHOULD) Sparklines y *small multiples*** en los 6 pilares de Hoy y en Biomecánica (mismo eje por faceta).

### Fase 4 — Experiencia "Hoy" (síntesis) · riesgo medio
- **FR-4.1 (MUST) Divulgación en 3 niveles** en Hoy: Vistazo (veredicto + sesión del día) → Contexto (tarjetas con tendencia 7/30 d) → Forense (enlace a la vista profunda). Cada tarjeta se expande en sitio o abre detalle.
- **FR-4.2 (MUST) Un único acento de marca**; el color de estado solo aparece cuando comunica estado.
- **FR-4.3 (SHOULD) Microinteracciones funcionales:** *press/hover* con `transform`, entrada escalonada de tarjetas (máx. 200 ms totales), sin animaciones de layout continuas.

### Requisitos no funcionales (aplican a todas las fases)
- **NFR-1 Rendimiento:** bundle inicial ≤ 300 KB (hoy 267 KB); LCP < 2.0 s en local; INP < 200 ms; sin regresión en tiempo de build (~19 s ±25 %).
- **NFR-2 Compatibilidad:** Chromium/Edge/Firefox actuales; las APIs nuevas (View Transitions, scroll-driven) con *progressive enhancement*.
- **NFR-3 Seguridad de datos:** ningún cambio en `data/`, `server.mjs` ni en analítica; solo `src/`, `index.html`, `package.json`, `vite.config.ts`.
- **NFR-4 Calidad:** `npm test` (19/19) y `npm run build` en verde tras **cada fase**; commit convencional por fase; `HANDOFF.md` actualizado.

---

## 4. Dependencias nuevas propuestas

| Paquete | Para qué | Peso aprox. | Decisión |
|---|---|---|---|
| `@fontsource-variable/*` (3) | Fuentes autoalojadas | solo fuentes (cargadas bajo demanda) | **Recomendado** |
| `@radix-ui/react-dialog` | Modal/paleta accesibles (foco, aria) | ~10 KB | **Recomendado** (alternativa: implementar focus-trap propio) |
| `clsx` + `tailwind-merge` | Composición de clases en primitivos | ~3 KB | Recomendado |
| `motion` | Animación avanzada | ~15–30 KB | **Opcional / no recomendado de inicio**: CSS + View Transitions cubren el caso |

---

## 5. Plan de ejecución y verificación

```mermaid
flowchart LR
  F1["Fase 1<br/>Tokens, tipografía, a11y"] --> F2["Fase 2<br/>Primitivos UI + navegación"]
  F2 --> F3["Fase 3<br/>Tema ECharts + mapa + sampling"]
  F3 --> F4["Fase 4<br/>Hoy: divulgación progresiva"]
```

Cada fase: implementar → `npm test` → `cmd /c npm.cmd run build` → comprobación visual en `http://localhost:3333` (capturas antes/después) → commit → nota en `HANDOFF.md`. Una fase no empieza si la anterior no está verde.

**Riesgos y mitigación**
| Riesgo | Mitigación |
|---|---|
| Refactor masivo rompe vistas | Fases pequeñas, sustitución progresiva, `ErrorBoundary` ya presente, build tras cada fase |
| Cambiar colores altera significado fisiológico | Mapeo 1:1 de los 5 colores semánticos de SPEC-03; solo se ajustan L/C en OKLCH |
| `dist/` versionado genera ruido en git | Commits separados; confirmar si se sigue versionando `dist/` (pregunta 4) |
| Teselas CartoDB: términos de uso | Atribución obligatoria + fallback; opcional |

---

## 6. Decisiones que necesito del usuario

1. **Alcance:** ¿las 4 fases completas, o solo Fase 1+2 (base sólida) y revisamos?
2. **Acento de marca:** ¿mantener el azul cielo actual (recomendado) o cambiar a otro (esmeralda, violeta…)?
3. **Tema claro:** ¿solo oscuro (recomendado, coherente con Whoop/Linear) o añadir modo claro?
4. **Dependencias:** ¿OK con `@fontsource`, `@radix-ui/react-dialog`, `clsx`/`tailwind-merge`? ¿Se descarta `motion`?
5. **`dist/` y git:** ¿sigo commiteando `dist/` y hago commit por fase? (Hay cambios previos sin commitear en `data/` y `HANDOFF.md` que no tocaré.)
6. **Teselas del mapa:** ¿permitido usar CartoDB Dark Matter (servicio externo) o prefieres mantener OSM con filtro?

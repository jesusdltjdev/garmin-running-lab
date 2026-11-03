# SPEC-03: Sistema de Diseño Estético y Experiencia de Usuario 2026 ("Precision Bio-Telemetry Observatory")

---

## 1. Dirección Estética y Referentes de Diseño

**Garmin Running Lab v2.0** adopta el paradigma visual **"Precision Bio-Telemetry Observatory"**, inspirado en los estándares de producto digital más exigentes de 2026:
* **Densidad informativa y limpieza estructural:** *Linear*, *Raycast*, *Vercel Geist*.
* **Biometría y salud circadiana:** *Whoop 5.0*, *Oura Ring Gen 4*, *Apple Bevel / Athlytic*.
* **Telemetría de rendimiento y potencia:** *WKO5*, *Intervals.icu*, *Stryd PowerCenter*, *F1 Mission Control*.

### Principios Innegociables de Interfaz
1. **Cero Estética Genérica:** Prohibidos los bordes gruesos pesados, sombras difusas turbias o colores chillones saturados sin propósito. Superficies construidas por **elevación cromática sutil** y bordes especulares de `1px` (`rgba(255, 255, 255, 0.07)`).
2. **Precisión Tipográfica Tabular:** Toda cifra métrica, ritmo (`4:39 /km`), potencia (`352 W`), frecuencia cardíaca (`178 bpm`), HRV (`92 ms`) y tabla de parciales utiliza obligatoriamente `JetBrains Mono` o `font-variant-numeric: tabular-nums` para alineación vertical milimétrica sin saltos visuales.
3. **Jerarquía Semántica de Color:** El color comunica estado fisiológico al instante:
   * **Obsidian Surfaces:** Base `#06090f` $\rightarrow$ Panel `#0b101b` $\rightarrow$ Elevado `#111827` $\rightarrow$ Hover `#172033`.
   * **Bio-Emerald (`#10b981`):** Dominio parasimpático óptimo, Zona 1–2 aeróbica, estado Prime/Verde.
   * **Aero-Cyan (`#06b6d4`):** Capacidad crónica (CTL), Velocidad Crítica ($CS$), eficiencia aeróbica.
   * **Threshold-Amber (`#f59e0b`):** Precaución autonómica, umbral de lactato (Z3–Z4), déficit de foco.
   * **Strain-Coral (`#f43f5e`):** Fatiga aguda (ATL), deriva cardíaca alta, Zona 5 anaeróbica, semáforo rojo.
   * **Neuro-Violet (`#8b5cf6`):** Potencia de carrera (W), rigidez elástica $k_{\text{leg}}$, fase REM del sueño.
4. **Interactividad Sincronizada:** Pasar el cursor sobre el oscilógrafo 1 Hz mueve simultáneamente el marcador sobre el **mapa GPS de la ruta** y muestra en tiempo real ritmo, GAP, pulso, vatios, cadencia, GCT y pendiente de ese metro exacto.

---

## 2. Arquitectura de Navegación y 7 Espacios de Trabajo

Barra lateral retráctil de precisión (en escritorio) + barra inferior ergonómica (en móvil) + **Cabecera de Estado en Vivo** con:
* Indicador de dispositivo conectado (**Garmin Forerunner 265** con miniatura real + estado de batería/sincronización).
* Botón **"Sincronizar Garmin"** con progreso en tiempo real vía SSE.
* Acceso rápido a la **Paleta de Comandos (`Ctrl + K`)** para saltar a cualquier carrera, fecha, métrica o crear un entrenamiento en 1 segundo.

### Vista 1: Command Center 360° (`Centro de Mando`)
* **Hero Bio-Cockpit:** Anillo radial dual animado de *Training Readiness* + *Semáforo Autonómico Inteligente* con diagnóstico clínico del día, cuadrante SNA actual y prescripción recomendada con botón directo **"Previsualizar y Enviar al Reloj"**.
* **6 Pilares Vitales con Sparklines de 14 Días:**
  1. $\ln\text{RMSSD}$ / HRV Nocturno vs Banda Dinámica SWC + $\text{CV}_{7d}$.
  2. Arquitectura de Sueño + Regularidad Circadiana (SRI) + Deuda 14d.
  3. Body Battery (nivel al despertar, recarga nocturna, curva intradía).
  4. FC en Reposo (RHR) + Z-score + Frecuencia Respiratoria / SpO2.
  5. Estado de Forma PMC Real (`CTL`, `ATL`, `TSB`, Ramp Rate).
  6. Umbrales Fisiológicos Activos (`VO2max 52.5`, `LTHR 178 bpm`, `LTP 4:39/km`, `rFTP 352 W`).
* **Foco de Carga de 4 Semanas Garmin:** Barras horizontales con rangos óptimos para *Aeróbico Bajo*, *Aeróbico Alto* y *Anaeróbico* (destacando visualmente cualquier déficit como `AEROBIC_HIGH_SHORTAGE`).
* **Tarjeta Destacada de Última Carrera:** Mini-trazado vectorial GPS de la ruta, métricas clave, durabilidad, $k_{\text{leg}}$ y acceso en 1 clic a su telemetría profunda.

### Vista 2: Laboratorio de Carrera y Telemetría 1 Hz (`Telemetría & GPS`)
* **Explorador Lateral / Superior de Actividades:** Búsqueda instantánea, filtros por tipo (Rodaje Z2, Umbral/Series, Tirada Larga, Fuerza) y ordenación por fecha, distancia, carga o eficiencia.
* **Mapa GPS Vectorial Oscuro Interactivo (Leaflet + CartoDB Dark Matter / Polilínea Gradiente):**
  * Selector de color de ruta en vivo: *Ritmo*, *Frecuencia Cardíaca*, *Potencia (W)*, *Cadencia*, *Contacto Suelo (GCT)* o *Altitud*.
  * Marcadores de inicio, fin, cada kilómetro y punto exacto bajo el cursor del gráfico.
* **Oscilógrafo Multi-Canal 1 Hz Sincronizado (Zoom / DataZoom):**
  * Ritmo / GAP (invertido) + FC + Potencia (W) + Cadencia / GCT (ms) + Perfil Altimétrico sombreado + *Reserva Anaeróbica $D'_{\text{bal}}$ en vivo*!
* **Panel de Biomecánica Masa-Resorte (Morin) y Durabilidad (Zanini/Maunder):**
  * $k_{\text{leg}}$ ($\text{kN/m}$), $k_{\text{vert}}$ ($\text{kN/m}$), Fuerza Pico $F_{\max}$ ($\times\text{BW}$), Duty Factor %, Longitud de Zancada, Ratio Vertical %, Running Effectiveness ($RE$).
  * Curva de degradación por cuartiles de trabajo mecánico ($\text{kJ}$), Desacoplamiento $Pa:HR_{\text{GAP}}$ y $Pw:HR$, Recuperación Cardíaca $\text{HRR}_{2\min}$ y Sudoración estimada ($\text{ml}$).
* **Matriz Conmutable de Parciales:** Vista de *Splits por Km* (con barra visual de ritmo, GAP, FC, W y pendiente) y vista de *Intervalos Tipados* (`RWD_RUN` vs `RWD_WALK`) + Zonas duales de FC y Potencia.

### Vista 3: Fisiología Autonómica, HRV y Cronobiología (`SNA & Sueño`)
* **Gráfico Maestro Plews HRV:** Serie de RMSSD y $\ln\text{RMSSD}$ con media móvil 7d, corredor sombreado **SWC individual** y subgráfico de $\text{CV}_{\ln\text{RMSSD}}\%$.
* **Plano de Fase Autonómico (4 Cuadrantes):** Scatter plot interactivo de los últimos 30 días ($Z_{\text{HRV}}$ vs $-Z_{\text{RHR}}$) coloreado por antigüedad para ver hacia qué cuadrante se desplaza el organismo.
* **Inspector Nocturno de Alta Resolución (Cinética Vagal cada 5 min):** Selector de noche que dibuja las ~97 muestras de HRV a lo largo de la madrugada con su recta de regresión ($\text{ms/h}$) superpuesta al **Hipnograma real** (Profundo, REM, Ligero, Despierto).
* **Regularidad del Sueño (SRI), Deuda 14d, Estrés Diario y NEAT:** Gráficos de consistencia horaria, minutos de estrés simpático diurno y balance energético diario (BMR + Activas + Pasos).

### Vista 4: Carga, PMC Corregido y Durabilidad Longitudinal (`Carga & PMC`)
* **Performance Management Chart (PMC) Interactivo + Simulador de Tapering a 14 Días:**
  * Curvas reales corregidas de `CTL`, `ATL` y `TSB` + botones de proyección futura (*"Simular Descarga Pre-Carrera"*, *"Mantenimiento"*, *"Bloque de Carga"*), mostrando cómo evolucionará la frescura (`TSB`) de cara a un objetivo.
* **Control de Carga Multivariable:** Ratio desacoplado ACWR + Monotonía y Strain de Foster + Túnel Crónico Oficial de Garmin.
* **Distribución de Intensidad (TID) y Polarización de Treff:** Evolución semanal del tiempo en Zona I / II / III con cálculo en vivo del **Polarization Index ($\text{PI}$)** y clasificación automática (*Polarizado*, *Piramidal*, *Umbral*).
* **Tendencia Longitudinal de Eficiencia y Durabilidad:** Evolución histórica de $EF_{\text{GAP}}$, Running Effectiveness ($RE$) y rigidez $k_{\text{leg}}$ a lo largo de los meses.

### Vista 5: Velocidad Crítica ($CS/D'$) y Laboratorio de Competición (`Récords & Predicción`)
* **Curva Hiperbólica Velocidad–Duración y Potencia–Duración:**
  * Puntos reales de mejores esfuerzos extraídos de los streams 1 Hz (400m, 800m, 1K, 1500m, 3K, 5K, 10K) + curva ajustada $v(t) = CS + D'/t$ mostrando visualmente la asíntota **Critical Speed ($CS$)** y la batería **$D'$**.
* **Matriz Comparativa de 4 Modelos de Predicción (5K, 10K, 21K, 42K):**
  * Compara lado a lado *Garmin Firstbeat*, *VDOT Daniels*, *Riegel Individualizado ($b_{\text{ind}}$)* y *Modelo $CS$ + Durabilidad*, explicando la divergencia entre potencial aeróbico fresco y resistencia muscular real.
* **Calculadora Estratégica de Ritmo de Carrera y Clima:** El corredor elige distancia, temperatura esperada y desnivel, y obtiene tabla de paso por kilómetro, % de $CS$ utilizado y medidor de riesgo de *Pacing Blow-Up*.
* **Vitrina Oficial de Récords Personales Garmin:** Los 12 récords verificados de Garmin Connect + mejores marcas detectadas por telemetría.

### Vista 6: Garmin Workout Studio (`Entrenamientos & Reloj`)
* **Generador IA con 1 Clic:** Plantillas dinámicas calibradas automáticamente a la $CS$, LTHR (`178 bpm`) y rFTP (`352 W`) actuales del corredor:
  * *Sesión Sugerida de Hoy* (según semáforo + déficit de carga).
  * *Rodaje Regenerativo Z2 Estricto*, *Intervalos Umbral Cruise (ej. 4x2000m @ LTP)*, *Series VO2max (ej. 6x800m @ 105% CS)*, *Tirada Larga Progresiva de Durabilidad*, y *Fuerza Reactiva & Pliometría para Rigidez $k_{\text{leg}}$*.
* **Constructor Visual Paso a Paso:** Añade/edita calentamiento, bloques de repeticiones, distancias/tiempos y ritmos objetivo con gráfica visual de bloques de intensidad y estimación de carga TSS/duración.
* **Sincronización Segura en Dos Pasos con Garmin Connect:**
  1. **Previsualizar (`preview_running_workout` / `preview_strength_workout`):** Valida estructura, muestra advertencias y genera el `confirmation_token`.
  2. **Crear y Programar en el Forerunner 265 (`create_*_workout` + `schedule_workout`):** Selector de fecha en calendario para que el entrenamiento aparezca automáticamente en el reloj al despertar.
* **Gestor de Biblioteca Garmin:** Lista los entrenamientos guardados actualmente en Garmin Connect (`list_workouts`) con opción de programar o eliminar con confirmación.

### Vista 7: Informes Matutinos y Laboratorio de Correlaciones (`Informes & Ciencia`)
* **Lector Editorial de Informes IA (`reports/*.md`):** Renderizador Markdown tipográfico con selector de fechas para leer cómodamente todos los informes matutinos y longitudinales sin salir de la app.
* **Explorador Interactivo de Correlaciones Fisiológicas ($X$ vs $Y$):**
  * El usuario elige dos variables cualesquiera (ej. *Sueño Profundo $\rightarrow$ HRV siguiente día*, *Carga Aguda $\rightarrow$ RHR*, *Temperatura $\rightarrow$ Deriva Cardíaca*, *Cadencia $\rightarrow$ GCT*, *Velocidad $\rightarrow$ $k_{\text{leg}}$*) y visualiza al instante el diagrama de dispersión, la recta de regresión lineal, el coeficiente de correlación de Pearson ($r$), $R^2$ e interpretación automática.

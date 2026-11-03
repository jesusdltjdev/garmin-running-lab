# SPEC-02: Especificación Científica de Analítica Deportiva y Fisiológica (2020–2026)

Este documento define las ecuaciones matemáticas exactas, los parámetros fisiológicos y las referencias académicas implementadas en el motor analítico de **Garmin Running Lab v2.0** (`server/analytics/`). Ninguna métrica se calcula con aproximaciones mágicas: todo módulo es determinista, auditable y respaldado por literatura científica.

---

## 1. Módulo A: Cuantificación de Carga Interna, Externa y Modelo Impulso-Respuesta (PMC)

### 1.1. Reserva de Frecuencia Cardíaca ($\Delta HR_r$) y TRIMP Exponencial de Banister
Dados $HR_{\text{rest}}$ (FC en reposo del día o media basal, ej. $45\text{ bpm}$), $HR_{\max}$ ($199\text{ bpm}$) y la duración en minutos $D$ (o integración segundo a segundo sobre el stream 1 Hz):

$$\Delta HR_r = \text{clamp}\left(\frac{HR - HR_{\text{rest}}}{HR_{\max} - HR_{\text{rest}}},\; 0,\; 1.1\right)$$

Para corredor masculino ($k_1 = 0.64,\; k_2 = 1.92$) y femenino ($k_1 = 0.86,\; k_2 = 1.67$) (*Banister, 1991*):

$$\text{TRIMP}_{\text{Banister}} = \sum_{t} \Delta t_{\min} \cdot \Delta HR_r(t) \cdot k_1 \cdot e^{k_2 \cdot \Delta HR_r(t)}$$

### 1.2. luTRIMP Fisiológico de 3 Zonas (*Lucía et al., 2003*)
Anclado a los dos umbrales ventilatorios/metabólicos reales del atleta:
* **Zona I ($< VT_1 / LT_1$):** Zonas Garmin Z1 + Z2 ($< 161\text{ bpm}$) $\rightarrow$ peso $w_1 = 1$
* **Zona II ($VT_1 \text{ a } VT_2 / LTHR$):** Zona Garmin Z3 + Z4 ($161\text{ a } 178\text{ bpm}$) $\rightarrow$ peso $w_2 = 2$
* **Zona III ($> VT_2 / LTHR$):** Zona Garmin Z5 ($> 178\text{ bpm}$) $\rightarrow$ peso $w_3 = 3$

$$\text{luTRIMP} = 1 \cdot t_{Z_I,\min} + 2 \cdot t_{Z_{II},\min} + 3 \cdot t_{Z_{III},\min}$$

### 1.3. Running Stress Score por Potencia ($\text{RSS}_{\text{Power}}$) y por GAP ($\text{rTSS}$)
Usando la Potencia Funcional de Umbral en Carrera autodetectada por Garmin ($\text{rFTP} = 352\text{ W}$) y la Velocidad de Umbral de Lactato ($\text{LTP} = 3.5833\text{ m/s}$):

$$IF_{\text{power}} = \frac{NP}{\text{rFTP}}, \qquad \text{RSS}_{\text{Power}} = \frac{T_{\text{sec}} \cdot NP \cdot IF_{\text{power}}}{\text{rFTP} \cdot 3600} \times 100 = \frac{T_{\text{sec}}}{36} \cdot IF_{\text{power}}^2$$

$$IF_{\text{pace}} = \frac{v_{\text{GAP}}}{\text{LTP}}, \qquad \text{rTSS} = \frac{T_{\text{sec}}}{36} \cdot IF_{\text{pace}}^2$$

### 1.4. Corrección del Performance Management Chart (PMC) Verdadero
Para cada día calendario continuo $d$ desde el inicio del histórico de actividades hasta hoy, sea $L_d$ el impulso diario unificado (priorizando $\text{RSS}_{\text{Power}}$ si hay potencia, o $\text{rTSS}$, o $\text{TRIMP}_{\text{Banister}}$, con $L_d = 0$ en días sin entrenamiento):

$$\text{CTL}_d = \text{CTL}_{d-1} + (L_d - \text{CTL}_{d-1}) \cdot \left(1 - e^{-1/\tau_f}\right), \quad \tau_f = 42\text{ días}$$

$$\text{ATL}_d = \text{ATL}_{d-1} + (L_d - \text{ATL}_{d-1}) \cdot \left(1 - e^{-1/\tau_a}\right), \quad \tau_a = 7\text{ días}$$

$$\text{TSB}_d = \text{CTL}_{d-1} - \text{ATL}_{d-1} \quad \text{(Frescura al despertar antes de entrenar el día } d\text{)}$$

* **Ramp Rate Semanal:** $\Delta\text{CTL}_{7d} = \text{CTL}_d - \text{CTL}_{d-7}$ (zona óptima de progresión sostenible: $+3\text{ a }+6\text{ pts/semana}$; alerta de sobrecarga estructural si $> +8\text{ pts/semana}$).

### 1.5. Ratio Aguda:Crónica Desacoplado EWMA + Monotonía y Strain (*Impellizzeri et al., 2020; Lolli et al., 2019; Foster, 1998*)
Siguiendo la revisión crítica de *Impellizzeri et al. (2020, BJSM)*, evitamos el acoplamiento matemático del ratio clásico 7:28 (donde los 7 días agudos están incluidos en el denominador de 28 días) y nunca tratamos el ACWR como predictor determinista aislado:
1. **Uncoupled ACWR:**
   $$\text{ACWR}_{\text{uncoupled}, d} = \frac{\text{Media carga días } [d-6 \dots d]}{\text{Media carga previa desacoplada } [d-27 \dots d-7]}$$
2. **EWMA Ratio:** $\text{ACWR}_{\text{EWMA}, d} = \text{ATL}_d / \max(\text{CTL}_{d-7}, 10)$.
3. **Monotonía y Strain de Foster (7 días):**
   $$\text{Monotony}_{7d} = \frac{\mu(L_{d-6\dots d})}{\max(\sigma(L_{d-6\dots d}),\; 5.0)}, \qquad \text{Strain}_{7d} = \left(\sum_{k=d-6}^{d} L_k\right) \cdot \text{Monotony}_{7d}$$
   * *Interpretación clínica:* $\text{Monotony} > 2.0$ alerta de falta de contraste día duro / día suave (riesgo de estancamiento neuroendocrino).

---

## 2. Módulo B: Sistema Nervioso Autónomo (SNA), $\ln\text{RMSSD}$ y Cronobiología del Sueño

### 2.1. Marco de Variabilidad Cardíaca (*Plews et al., 2013; Nuuttila et al., 2022*)
Dado el RMSSD nocturno en milisegundos ($\text{HRV}_{\text{ms}}$):
1. **Transformación logarítmica natural:**
   $$\ln\text{RMSSD}_d = \ln(\text{HRV}_{\text{ms}, d})$$
2. **Tendencia Parasimpática Móvil (7 días):**
   $$\overline{\ln\text{RMSSD}}_{7d} = \frac{1}{N} \sum_{k=d-6}^{d} \ln\text{RMSSD}_k$$
3. **Coeficiente de Variación ("Variation in Variability"):**
   $$\text{CV}_{\ln\text{RMSSD}, 7d} = \frac{\sigma(\ln\text{RMSSD}_{d-6\dots d})}{\overline{\ln\text{RMSSD}}_{7d}} \times 100\%$$
4. **Corredor Individual de Cambio Mínimo Relevante (SWC, ventana basal 28 días):**
   $$\text{SWC}_{\text{low}} = \mu_{28d}(\ln\text{RMSSD}) - 0.5 \cdot \sigma_{28d}(\ln\text{RMSSD}), \qquad \text{SWC}_{\text{high}} = \mu_{28d}(\ln\text{RMSSD}) + 0.5 \cdot \sigma_{28d}(\ln\text{RMSSD})$$
   *(Se proyecta también en milisegundos mediante $\exp(\text{SWC})$ para lectura intuitiva en gráficos).*

### 2.2. Plano de Fase Autonómico en 4 Cuadrantes ($\ln\text{RMSSD}$ Z-Score vs $-\text{RHR}$ Z-Score)
Calculando $Z_{\text{HRV}} = \frac{\ln\text{RMSSD}_d - \mu_{28d}}{\sigma_{28d}}$ y $Z_{\text{RHR}} = \frac{\text{RHR}_d - \mu_{28d}(\text{RHR})}{\sigma_{28d}(\text{RHR})}$:
* **Cuadrante I — Asimilación Óptima / Estado Prime ($Z_{\text{HRV}} \ge -0.3,\; Z_{\text{RHR}} \le +0.3$, CV estable):** Freno vagal robusto y tono simpático basal bajo. Luz verde para series VO2max / Umbral.
* **Cuadrante II — Estrés Simpático Agudo / Alerta Inmunológica ($Z_{\text{HRV}} < -0.5,\; Z_{\text{RHR}} > +0.5$):** Fatiga residual alta, deshidratación, estrés vital o proceso infeccioso incipiente.
* **Cuadrante III — Hiperactividad Parasimpática / Sobrecarga Funcional FOR ($Z_{\text{HRV}} > +0.75,\; Z_{\text{RHR}} < -0.75$ con $\text{ATL}$ elevado o $\text{CV}$ comprimido):** Señal clásica descrita por *Le Meur & Plews* en bloques de volumen intenso donde el SNA se satura vagalmente pese a fatiga periférica alta. Requiere precaución y test de respuesta en calentamiento.
* **Cuadrante IV — Fatiga Acumulada / Desajuste Autonómico ($Z_{\text{HRV}} < -0.5,\; Z_{\text{RHR}} \le +0.5$ con $\text{CV}$ en aumento):** Asimilación incompleta; priorizar Zona 1–2 regenerativa.

### 2.3. Cinética Vagal Intra-Noche, Deuda de Sueño e Índice de Regularidad (SRI)
1. **Pendiente Vagal Nocturna ($\beta_{\text{HRV}}$, ms/hora):** Regresión lineal por mínimos cuadrados sobre los ~90–100 puntos de 5 min de `hrvData` desde el inicio del sueño hasta el despertar. Una pendiente positiva ($\beta_{\text{HRV}} > +1.5\text{ ms/h}$) confirma restauración parasimpática progresiva durante la noche; una pendiente plana/negativa con media baja indica estrés metabólico nocturno (cena tardía, entrenamiento vespertino intenso o calor).
2. **Deuda de Sueño Ponderada (14 días):** Comparando horas dormidas reales + siestas (`napTimeSeconds`) frente a `sleepNeed` dinámico de Garmin (o base $8.0\text{ h}$), con decaimiento exponencial ($\lambda = 0.85$/día).
3. ** Consistencia Circadiana / SRI Proxy (*Windred et al., 2024, Sleep*):** Desviación estándar del punto medio del sueño ($\text{MidSleep} = t_{\text{bed}} + \frac{1}{2} D_{\text{sleep}}$) y de las horas de acostarse/levantarse en los últimos 7–14 días, puntuada de $0\text{ a }100$:
   $$\text{SRI} = \text{clamp}\left(100 - 22 \cdot \sigma_{\text{MidSleep, horas}},\; 0,\; 100\right)$$

---

## 3. Módulo C: Durabilidad Fisiológica, GAP de Minetti y Ajuste Termorregulador

### 3.1. Coste Energético en Pendiente y GAP (*Minetti et al., 2002*)
Dada la pendiente fraccional $i = \Delta \text{elevación} / \Delta \text{distancia}$ (acotada a $[-0.35, +0.35]$), el coste metabólico de correr en pendiente ($\text{J}\cdot\text{kg}^{-1}\cdot\text{m}^{-1}$) respecto al llano ($C_r(0) = 3.6$) es:

$$C_r(i) = 155.4 i^5 - 30.4 i^4 - 43.3 i^3 + 46.3 i^2 + 19.5 i + 3.6$$

$$v_{\text{GAP}} = v \cdot \frac{C_r(i)}{3.6}$$

*(Cuando el Forerunner 265 proporciona `directGradeAdjustedSpeed` / `avgGradeAdjustedSpeed`, se almacena nativamente y se emplea Minetti para cualquier split o simulación de ruta).*

### 3.2. Ajuste Ambiental por Estrés Térmico y Punto de Rocío (*Ely et al., 2007*)
Usando `temp` ($T_{^\circ\text{C}}$) y `dew_point` ($DP_{^\circ\text{C}}$) de `get_activity_weather` (convirtiendo a métrico si viniera en °F, e infiriendo punto de rocío por fórmula de Magnus si solo hay humedad relativa $RH$):
* Índice Térmico Combinado (método Magnus/Hanson adaptado en fisiología de maratón): $S_{\text{thermal}} = T_{\text{F}} + DP_{\text{F}}$.
* Penalización metabólica porcentual: $0\%$ si $S_{\text{thermal}} \le 100$; de $0.5\%$ a $6.5\%$ progresivo para $S_{\text{thermal}} \in (100, 170]$; $>7\%$ para calor extremo. Permite calcular **Ritmo Equivalente en Condiciones Ideales ($12\,^\circ\text{C}$)**.

### 3.3. Durabilidad Fisiológica Indexada por Trabajo Mecánico (*Maunder et al., 2021; Zanini et al., 2025*)
En carreras continuas ($\ge 25\text{ min}$):
1. **Exclusión de Cinética Inicial:** En streams 1 Hz, se descartan los primeros $480\text{ s}$ (8 minutos de estabilización de $\dot{V}\text{O}_2$ y pulso) antes de medir deriva cardíaca.
2. **Desacoplamiento Aeróbico Real ($Pa:HR_{\text{GAP}}$ y $Pw:HR$):**
   $$EF_1 = \frac{\overline{v_{\text{GAP}, 1}}}{\overline{HR_1}}, \qquad EF_2 = \frac{\overline{v_{\text{GAP}, 2}}}{\overline{HR_2}}, \qquad \text{Decoupling}_{\text{GAP}}\% = \frac{EF_1 - EF_2}{EF_1} \times 100\%$$
   *(Análogamente con potencia $\overline{P} / \overline{HR}$).*
3. **Curva de Durabilidad por Bloques de Trabajo ($k\text{J}$ y $k\text{J/kg}$):**
   Usando el canal 1 Hz `sumAccumulatedPower` (Julios $\rightarrow \text{kJ}$), dividimos la sesión en tramos de energía gastada ($0\text{–}150\text{ kJ}$, $150\text{–}300\text{ kJ}$, $300\text{–}500\text{ kJ}$, $>500\text{ kJ}$, o cuartiles Q1–Q4) y medimos:
   * Retención de Eficiencia Cardíaca: $EF(Q_4) / EF(Q_1)$
   * **Durabilidad Biomecánica:** Deriva del Tiempo de Contacto $\Delta\text{GCT}\% = \frac{\text{GCT}_{Q4} - \text{GCT}_{Q1}}{\text{GCT}_{Q1}} \times 100\%$ y retención de Rigidez de Pierna $k_{\text{leg}}(Q_4) / k_{\text{leg}}(Q_1)$!
   * **Durability Score (0–100):** Puntuación compuesta de resistencia a la fatiga cardiovascular y musculotendinosa.

---

## 4. Módulo D: Biomecánica Masa-Resorte de Morin y Efectividad de Potencia

### 4.1. Modelo Sine-Wave de Rigidez Elástica (*Morin et al., 2005*)
Con masa corporal $m$ ($\text{kg}$, dinámica desde `body_composition` o `70.9 kg`), estatura $H$ ($1.72\text{ m} \rightarrow$ longitud de miembro inferior en apoyo $L_0 = 0.53 \cdot H = 0.9116\text{ m}$), velocidad horizontal $v$ ($\text{m/s}$), cadencia total $f_{\text{spm}}$ ($\text{pasos/min}$) y tiempo de contacto $t_c = \text{GCT}_{\text{ms}} / 1000$ ($\text{s}$):

1. **Periodo de Paso y Tiempo de Vuelo Aéreo ($t_f$):**
   $$T_{\text{step}} = \frac{60}{f_{\text{spm}}}, \qquad t_f = \max\left(T_{\text{step}} - t_c,\; 0.01\right)$$
2. **Factor de Trabajo Biomecánico (Duty Factor, $\text{DF}$):**
   $$\text{DF}\% = \frac{t_c}{2 \cdot T_{\text{step}}} \times 100 = \frac{t_c \cdot f_{\text{spm}}}{1.2}\%$$
3. **Fuerza Vertical Pico de Reacción del Suelo ($F_{\max}$):**
   $$F_{\max} = m \cdot g \cdot \frac{\pi}{2} \cdot \left(\frac{t_f}{t_c} + 1\right) \quad (g = 9.81\text{ m/s}^2)$$
   Expresada tanto en $\text{kN}$ como en múltiplos del peso corporal ($\text{BW} = F_{\max} / (m\cdot g)$, típicamente $2.1\text{–}3.1\times\text{BW}$).
4. **Desplazamiento Vertical del Centro de Masas ($\Delta y_c$) y Rigidez Vertical ($k_{\text{vert}}$):**
   $$\Delta y_c = \frac{F_{\max} \cdot t_c^2}{m \cdot \pi^2} - g \cdot \frac{t_c^2}{8}, \qquad k_{\text{vert}} = \frac{F_{\max}}{\Delta y_c} \quad (\text{en kN/m})$$
5. **Compresión de la Pierna ($\Delta L$) y Rigidez del Resorte de Pierna ($k_{\text{leg}}$):**
   $$\Delta L = L_0 - \sqrt{L_0^2 - \left(\frac{v \cdot t_c}{2}\right)^2} + \Delta y_c, \qquad k_{\text{leg}} = \frac{F_{\max}}{\Delta L} \quad (\text{en kN/m})$$

### 4.2. Running Effectiveness ($RE$) y Economía Mecánica (*Palladino / Barnes & Kilding, 2015*)
$$RE = \frac{v\text{ (m/s)}}{P\text{ (W)} / m\text{ (kg)}} \quad \left(\text{kg}\cdot\text{m}\cdot\text{s}^{-1}\cdot\text{W}^{-1},\;\text{rango élite } 0.98\text{–}1.06\right)$$
$$\text{Coste Energético Mecánico } ECOR = \frac{P\text{ (W)}}{m\text{ (kg)} \cdot v\text{ (m/s)}} = \frac{1}{RE} \quad (\text{kJ}\cdot\text{kg}^{-1}\cdot\text{km}^{-1})$$

---

## 5. Módulo E: Velocidad Crítica ($CS$), Reserva Anaeróbica ($D'$), Polarización y Predicción Multi-Modelo

### 5.1. Curva de Mejores Esfuerzos (MMP) y Modelo Hiperbólico $CS / D'$ (*Smyth & Muniz-Pumares, 2020–2025*)
Escaneando mediante ventanas deslizantes todos los streams 1 Hz (`data/streams/*.json`) y splits de los últimos 90 días (y global histórico), extraemos los mejores tiempos reales en duraciones/distancias fisiológicas del dominio *Severe* ($2\text{ min a }20\text{ min}$: $400\text{ m}$, $800\text{ m}$, $1000\text{ m}$, $1500\text{ m}$, $3000\text{ m}$, $5000\text{ m}$) y ajustamos la relación lineal Distancia–Tiempo por regresión ponderada:

$$D(t) = CS \cdot t + D'$$

* **$CS$ (Critical Speed, m/s y min/km):** Asíntota aeróbica sostenible; frontera fisiológica estricta entre el dominio *Heavy* y el dominio *Severe*.
* **$D'$ (D-prime, metros):** Capacidad de trabajo finita por encima de $CS$ (batería anaeróbica/tolerancia a acidosis, típicamente $120\text{–}320\text{ m}$).
* **$CP$ y $W'$ en Potencia:** De forma homóloga sobre la curva de potencia máxima media: $W_{\text{joules}}(t) = CP \cdot t + W'$.
* **Balance dinámico $D'_{\text{bal}}(t)$ (*Skiba et al., 2012*):** Permite visualizar en sesiones de series cuánta reserva $D'$ se vació en cada repetición y cuánto se recargó en cada descanso!

### 5.2. Índice Matemático de Polarización (*Treff et al., 2019*) y Taxonomía TID
Con las proporciones de tiempo $p_1, p_2, p_3$ ($\sum p_i = 1.0$) en el modelo trifásico fisiológico ($Z_I < LT_1$, $Z_{II} \in [LT_1, LT_2]$, $Z_{III} > LT_2$):

$$\text{PI} = \log_{10}\left(\frac{p_1}{p_2 \cdot p_3 \cdot 100}\right)$$

*(Con regularización $\max(p_2, 0.01)$ y $\max(p_3, 0.01)$ cuando una zona es cero).*
* **Polarizado:** $p_1 > p_3 > p_2$ y $\text{PI} > 2.00$
* **Piramidal:** $p_1 > p_2 \ge p_3$ y $\text{PI} \le 2.00$
* **Umbral (Threshold):** $p_2 > 0.20$ con $\text{PI} \le 2.00$
* **Base Aeróbica Pura:** $p_1 \ge 0.90$ y $p_3 < 0.03$

### 5.3. Ensemble de Predicción de Competición (4 Modelos Cruzados)
Para **5K, 10K, Media Maratón (21.0975 km) y Maratón (42.195 km)**:
1. **Garmin Firstbeat Race Predictor** (`race_predictions` nativo del Forerunner 265).
2. **Modelo VDOT de Daniels-Gilbert** ($\dot{V}\text{O}_2$ de coste de oxígeno + fracción sostenible por duración).
3. **Ley de Potencia de Riegel con Exponente de Fatiga Individualizado ($b_{\text{ind}}$):**
   Ajustado sobre la curva real del corredor ($b \in [1.05, 1.14]$, en lugar del $1.06$ genérico que sobreestima maratones en corredores de bajo volumen semanal).
4. **Modelo $CS$ + Durabilidad (*Smyth & Muniz-Pumares*):**
   Predice ritmo de Media Maratón y Maratón como fracción sostenible de $CS$ ($\approx 88\text{–}93\%\text{ de }CS$ en 21K y $\approx 80\text{–}89\%\text{ de }CS$ en 42K) modulada por el **Durability Score** y el kilometraje semanal crónico. Incluye **Alerta de Pacing Blow-Up** si el ritmo objetivo supera el $94\%$ de $CS$ en la primera mitad.

---

## 6. Módulo F: Motor Prescriptivo Cerrado y Sintetizador de Entrenamientos Garmin

El motor evalúa simultáneamente:
1. **Readiness & Plano Autonómico** ($\ln\text{RMSSD}$ vs SWC, $\text{CV}$, RHR, Sueño, Deuda de Sueño, Body Battery).
2. **Carga & Riesgo Mecánico** (TSB, Ramp Rate, Monotonía de Foster, horas de recuperación restantes).
3. **Déficit de Estímulo de 4 Semanas** (`trainingBalanceFeedbackPhrase`, p. ej. `AEROBIC_HIGH_SHORTAGE` o `ANAEROBIC_SHORTAGE`).
4. **Preferencias del Corredor** (`availableTrainingDays`, `preferredLongTrainingDays`).

Con ello sintetiza **plantillas JSON exactas compatibles con `RunningWorkoutInput` y `StrengthWorkoutInput`** de `garmin-mcp` (calentamiento, bloques de repeticiones, recuperaciones y enfriamiento con bandas de ritmo `pace_min_per_km` / `pace_max_per_km` derivadas de $CS$ y LTHR), listas para previsualizar y programar directamente en el calendario del **Forerunner 265**.

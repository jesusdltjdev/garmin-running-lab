# 🏃 Garmin Running Lab

> Centro de análisis fisiológico, visualizador web reactivo y base de datos local desacoplada para corredores Garmin, potenciado por Inteligencia Artificial (Antigravity).

---

## 🚀 Inicio Rápido en un Nuevo Ordenador

### 1. Requisitos Previos
* [Git](https://git-scm.com/)
* [Node.js](https://nodejs.org/) (versión 18 o superior)
* [Google Antigravity](https://antigravity.google) (para el asistente de IA y chat)

### 2. Clonar el Repositorio
```bash
git clone https://github.com/jesusdltjdev/garmin-running-lab.git
cd garmin-running-lab
```

### 3. Iniciar el Visualizador Web
Puedes abrirlo de dos formas:
* **Doble clic en:** `abrir-visualizador.bat` (o `launch.vbs` para iniciarlo en segundo plano de forma silenciosa).
* **Desde la terminal:**
  ```bash
  npm start
  ```
El panel web se abrirá automáticamente en [http://localhost:3333](http://localhost:3333).

---

## 🤖 Uso con el Asistente AI en Antigravity

Al abrir esta carpeta como Workspace en Antigravity en cualquier ordenador:
1. **Reglas y habilidades automáticas:** El asistente carga de inmediato las reglas de protocolo de base de datos (`.agents/rules/`) y el analista fisiológico (`.agents/skills/garmin-morning-analyst/`).
2. **Autenticación inicial de Garmin (Solo la primera vez en el nuevo equipo):**
   Para permitir que el asistente descargue nuevas actividades desde Garmin Connect en ese equipo:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\garmin-login.ps1
   ```
   Introduce tu correo y contraseña de Garmin. Tus credenciales no se guardarán en ningún archivo; los tokens se mantendrán de forma segura y privada en tu carpeta de usuario local (`~/.garmin-mcp`).

3. **Interactuar en el Chat:**
   Pregúntale cualquier cosa al asistente en el chat:
   * *"¿Qué entrenamiento me toca hoy según mi HRV y recuperación?"*
   * *"Sincroniza las últimas carreras y analiza el progreso de las últimas 4 semanas."*
   * *"¿Cómo va mi distribución polarizada de zonas?"*

---

## 🗄️ Arquitectura Local-First

* **Catálogo de carreras:** `data/activities/_index.json`
* **Detalle atómico por carrera:** `data/activities/{activity_id}.json` (ritmos, parciales, frecuencia cardíaca, zonas, potencia).
* **Biometría diaria:** `data/daily/{YYYY-MM-DD}.json` (sueño, HRV, Body Battery, Readiness).
* **Serie temporal consolidada:** `data/history.csv`
* **Informes de análisis:** `reports/`

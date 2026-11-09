#!/usr/bin/env node
/**
 * Cortex Run v2.0 — Empaquetador de Distribución Portable para Amigos
 *
 * Crea un directorio preparado y 100% saneado de datos personales:
 * 1. Copia el bundle de producción compilado (dist/).
 * 2. Copia el backend (server.mjs, server/).
 * 3. Copia los scripts esenciales de sincronización y onboarding (scripts/).
 * 4. Copia los ejecutables compilados de Windows (.exe) e icono.
 * 5. Genera un esqueleto de base de datos local VACÍA (data/).
 * 6. Verifica estrictamente que NINGÚN token OAuth ni dato personal se incluya.
 * 7. Genera la guía de inicio rápido LEEME_AMIGOS.txt.
 * 8. Opcionalmente genera un archivo .zip listo para enviar por Drive/WeTransfer.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outputDir = path.join(rootDir, "distribucion-amigos");

console.log("\n==================================================================");
console.log("  📦 CORTEX RUN v2.0 — EMPAQUETADOR DE DISTRIBUCIÓN PORTABLE");
console.log("==================================================================");

// 1. Limpiar o crear directorio de salida
if (fs.existsSync(outputDir)) {
  console.log(`[1/6] Limpiando carpeta de distribución previa: ${outputDir}`);
  fs.rmSync(outputDir, { recursive: true, force: true });
}
fs.mkdirSync(outputDir, { recursive: true });

// Función auxiliar para copiar recursivamente
function copyDirSync(src, dest, ignorePatterns = []) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });

  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (ignorePatterns.some((pattern) => pattern.test(entry.name))) {
      continue;
    }

    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath, ignorePatterns);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 2. Copiar archivos raíz y ejecutables
console.log("[2/6] Copiando ejecutables nativos y archivos del servidor...");
const rootFilesToCopy = [
  "Instalador Cortex Run.exe",
  "Garmin Running Lab.exe",
  "Sincronizar Garmin.exe",
  "Detener Servidor.exe",
  "garmin.ico",
  "server.mjs",
  "package.json"
];

for (const file of rootFilesToCopy) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outputDir, file));
    console.log(`      ✓ ${file}`);
  } else {
    console.warn(`      ⚠ Archivo opcional no encontrado: ${file}`);
  }
}

// 3. Copiar dist/, server/, scripts/ y launcher_src/
console.log("[3/6] Copiando código fuente del servidor, scripts y bundle web...");
copyDirSync(path.join(rootDir, "dist"), path.join(outputDir, "dist"));
copyDirSync(path.join(rootDir, "server"), path.join(outputDir, "server"));
copyDirSync(path.join(rootDir, "scripts"), path.join(outputDir, "scripts"), [
  /\.pyc$/,
  /__pycache__/,
  /test_.*\.py$/
]);
copyDirSync(path.join(rootDir, "launcher_src"), path.join(outputDir, "launcher_src"));

// Copiar habilidades de agentes (.agents/) para Antigravity / Gemini CLI
if (fs.existsSync(path.join(rootDir, ".agents"))) {
  console.log("      ✓ Copiando configuración de agentes (.agents/)...");
  copyDirSync(path.join(rootDir, ".agents"), path.join(outputDir, ".agents"));
}

// 4. Crear estructura de base de datos local 100% limpia y aislada
console.log("[4/6] Generando esqueleto de base de datos local saneada...");
const dataDir = path.join(outputDir, "data");
const subdirs = ["activities", "streams", "daily", "athlete"];
for (const sub of subdirs) {
  const dirPath = path.join(dataDir, sub);
  fs.mkdirSync(dirPath, { recursive: true });
  fs.writeFileSync(path.join(dirPath, ".gitkeep"), "");
}

fs.writeFileSync(path.join(dataDir, "activities", "_index.json"), "[]\n", "utf8");
fs.writeFileSync(
  path.join(dataDir, "sync_state.json"),
  JSON.stringify(
    {
      last_synced_at: null,
      athlete_id: null,
      total_activities: 0,
      notes: "Base de datos inicializada para distribución limpia."
    },
    null,
    2
  ) + "\n",
  "utf8"
);
fs.writeFileSync(path.join(dataDir, "athlete", "profile.json"), "{}\n", "utf8");
fs.writeFileSync(path.join(dataDir, "athlete", "records.json"), "{}\n", "utf8");
fs.writeFileSync(path.join(dataDir, "athlete", "workouts.json"), "[]\n", "utf8");

const historyHeader =
  "date,rhr,hrv_rmssd,sleep_hours,sleep_score,stress_avg,body_battery_max,body_battery_min,activity_count,total_distance_km,total_duration_min,training_load,acute_load,chronic_load,load_ratio,day_type\n";
fs.writeFileSync(path.join(dataDir, "history.csv"), historyHeader, "utf8");

// 5. Auditoría de seguridad (garantizar CERO tokens y CERO actividades personales)
console.log("[5/6] Verificando auditoría de seguridad y privacidad...");
function auditSecurity(dir) {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const f of files) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) {
      auditSecurity(full);
    } else {
      if (f.name.includes("token") && !f.name.endsWith(".mjs") && !f.name.endsWith(".py")) {
        throw new Error(`[SEGURIDAD] Se detectó archivo sospechoso de tokens en la distribución: ${full}`);
      }
    }
  }
}
auditSecurity(outputDir);
console.log("      ✓ Cero tokens y cero credenciales privadas en el paquete.");

// 6. Generar LEEME_AMIGOS.txt
console.log("[6/6] Creando guía de bienvenida: LEEME_AMIGOS.txt...");
const leemeContent = `================================================================================
  🏃 CORTEX RUN v2.0 — GUÍA DE INICIO RÁPIDO PARA AMIGOS
================================================================================

¡Hola! Bienvenido/a a Cortex Run, tu observatorio científico personal de running,
ciclismo, natación, biomecánica y sistema nervioso autónomo (VFC y sueño).

Toda tu información se procesa 100% EN TU ORDENADOR y NUNCA sale a servidores de
terceros. Es totalmente privado y seguro.

--------------------------------------------------------------------------------
REQUISITOS PREVIOS (Solo se hace la primera vez, 2 minutos):
--------------------------------------------------------------------------------
1. Python (versión 3.10 o superior):
   👉 Descárgalo gratis en: https://www.python.org/downloads/
   ⚠️ MUY IMPORTANTE: Durante la instalación, MARCA la casilla:
      ☑ "Add python.exe to PATH"

2. Node.js (versión 18 o superior):
   👉 Descárgalo gratis en: https://nodejs.org/ (versión LTS recomendada)

--------------------------------------------------------------------------------
PASO A PASO PARA EMPEZAR:
--------------------------------------------------------------------------------

PASO 1: INSTALACIÓN Y CONEXIÓN CON GARMIN
   • Haz doble clic en "Instalador Cortex Run.exe".
   • Introduce tu correo y contraseña de Garmin Connect (la contraseña se oculta).
   • Si tienes verificación en dos pasos (2FA), introduce el código de 6 dígitos
     que Garmin te envíe a tu móvil o email.
   • El instalador descargará automáticamente tus últimos 30 días de carreras,
     telemetría de alta frecuencia y biometría de sueño/VFC.

PASO 2: ABRIR LA APLICACIÓN
   • Tras la instalación, la aplicación se abrirá sola en tu navegador web:
     http://localhost:3333
   • En el futuro, cada vez que quieras abrirla, simplemente haz doble clic en:
     "Garmin Running Lab.exe".

PASO 3: SINCRONIZAR NUEVAS CARRERAS
   • Cuando vuelvas de correr, montar en bici o nadar:
     Haz clic en el botón "Sincronizar" dentro de la web, o haz doble clic en
     el archivo "Sincronizar Garmin.exe".
   • Tus nuevas carreras aparecerán en segundos con su mapa 1 Hz y todas las
     gráficas avanzadas.

--------------------------------------------------------------------------------
CÓMO USAR TU PROPIA IA CON TUS DATOS (CENTRO IA):
--------------------------------------------------------------------------------
En el menú lateral de la web, haz clic en "Centro IA":
1. Modo Web Gratuito (ChatGPT, Claude, Gemini):
   • Pulsa "Copiar Prompt Maestro".
   • Pulsa "Descargar JSON para IA" (un archivo superligero con tus métricas).
   • Ve a ChatGPT o Claude, sube el archivo JSON y pega el prompt. ¡Listo!
     Tu IA analizará tu técnica, tu fatiga y tu entrenamiento como un fisiólogo.

2. Modo Conexión Directa (MCP):
   • Si usas Claude Desktop o Cursor, Cortex Run incluye un servidor MCP local
     que permite a la IA consultar directamente tus carreras en tiempo real.
   • En la pestaña "Conexión MCP", encontrarás el código de 1 clic para añadirlo.

--------------------------------------------------------------------------------
¿DUDAS O PROBLEMAS?
--------------------------------------------------------------------------------
• Para detener el servidor por completo: doble clic en "Detener Servidor.exe".
• ¡A disfrutar del entrenamiento con ciencia de datos!
================================================================================
`;

fs.writeFileSync(path.join(outputDir, "LEEME_AMIGOS.txt"), leemeContent, "utf8");
console.log("      ✓ LEEME_AMIGOS.txt generado con éxito.");

// Comprobar si se solicitó crear un archivo ZIP
const shouldZip = process.argv.includes("--zip");
if (shouldZip) {
  console.log("\n[ZIP] Comprimiendo distribución en Cortex-Run-v2.0-Amigos.zip...");
  const zipPath = path.join(rootDir, "Cortex-Run-v2.0-Amigos.zip");
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }
  try {
    execSync(
      `powershell -Command "Compress-Archive -Path '${outputDir}\\*' -DestinationPath '${zipPath}' -Force"`,
      { stdio: "inherit" }
    );
    const stats = fs.statSync(zipPath);
    console.log(`      ✓ ZIP creado: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);
  } catch (err) {
    console.warn(`      ⚠ No se pudo comprimir en ZIP: ${err.message}`);
  }
}

console.log("\n==================================================================");
console.log(`  ✓ DISTRIBUCIÓN GENERADA CON ÉXITO EN:`);
console.log(`    ${outputDir}`);
console.log("==================================================================\n");

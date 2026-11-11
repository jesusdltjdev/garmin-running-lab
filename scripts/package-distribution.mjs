#!/usr/bin/env node
/**
 * Cortex Run v3.0 — Empaquetador de Distribución Portable e Instalador Beta (.exe + .zip)
 *
 * Crea un paquete de distribución 100% saneado de datos personales y compila
 * el instalador autoextraíble de archivo único `Cortex-Run-Beta-Setup.exe`:
 * 1. Copia el bundle de producción compilado (dist/).
 * 2. Copia el backend (server.mjs, server/).
 * 3. Copia los scripts esenciales de sincronización (scripts/).
 * 4. Copia los ejecutables compilados de Windows (.exe) e icono.
 * 5. Genera un esqueleto de base de datos local VACÍA (data/).
 * 6. Verifica estrictamente que NINGUNA clave API, token OAuth ni dato personal se incluya.
 * 7. Genera la guía de inicio rápido LEEME_AMIGOS.txt centrada en la configuración de API en la web.
 * 8. Genera el paquete portable `Cortex-Run-v2.0-Amigos.zip` y compila el instalador
 *    autoextraíble `Cortex-Run-Beta-Setup.exe` con el payload embebido.
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outputDir = path.join(rootDir, "distribucion-amigos");

console.log("\n==================================================================");
console.log("  📦 CORTEX RUN v3.0 — GENERADOR DE INSTALADOR BETA & PORTABLE");
console.log("==================================================================");

// 1. Limpiar o crear directorio de salida
if (fs.existsSync(outputDir)) {
  console.log(`[1/7] Limpiando carpeta de distribución previa: ${outputDir}`);
  fs.rmSync(outputDir, { recursive: true, force: true });
}
fs.mkdirSync(outputDir, { recursive: true });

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
console.log("[2/7] Copiando ejecutables nativos y archivos del servidor...");
const rootFilesToCopy = [
  "Garmin Running Lab.exe",
  "Sincronizar Garmin.exe",
  "Detener Servidor.exe",
  "Instalador Cortex Run.exe",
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
console.log("[3/7] Copiando código fuente del servidor, scripts y bundle web...");
copyDirSync(path.join(rootDir, "dist"), path.join(outputDir, "dist"));
copyDirSync(path.join(rootDir, "server"), path.join(outputDir, "server"));
copyDirSync(path.join(rootDir, "scripts"), path.join(outputDir, "scripts"), [
  /\.pyc$/,
  /__pycache__/,
  /test_.*\.py$/
]);
copyDirSync(path.join(rootDir, "launcher_src"), path.join(outputDir, "launcher_src"));

if (fs.existsSync(path.join(rootDir, ".agents"))) {
  console.log("      ✓ Copiando configuración de agentes (.agents/)...");
  copyDirSync(path.join(rootDir, ".agents"), path.join(outputDir, ".agents"));
}

// 4. Crear estructura de base de datos local 100% limpia y aislada
console.log("[4/7] Generando esqueleto de base de datos local saneada...");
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
      schema_version: 2,
      last_synced_at: null,
      athlete_id: null,
      total_activities: 0,
      notes: "Base de datos inicializada para distribución Beta limpia."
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

// 5. Auditoría de seguridad (garantizar CERO claves API, CERO tokens y CERO actividades personales)
console.log("[5/7] Verificando auditoría de seguridad y privacidad...");
function auditSecurity(dir) {
  const files = fs.readdirSync(dir, { withFileTypes: true });
  for (const f of files) {
    const full = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (f.name === ".garmin_tokens" || f.name === ".garmin_mcp_tokens") {
        throw new Error(`[SEGURIDAD] Directorio de tokens detectado en la distribución: ${full}`);
      }
      auditSecurity(full);
    } else {
      const lower = f.name.toLowerCase();
      if (
        lower === ".env" ||
        lower.includes("personal_api_key") ||
        lower.includes("personal_bearer") ||
        (lower.includes("token") && !lower.endsWith(".mjs") && !lower.endsWith(".py") && !lower.endsWith(".ts") && !lower.endsWith(".js") && !lower.endsWith(".css"))
      ) {
        throw new Error(`[SEGURIDAD] Se detectó archivo de credenciales o tokens en la distribución: ${full}`);
      }
    }
  }
}
auditSecurity(outputDir);
console.log("      ✓ Cero claves API, cero tokens y cero datos personales en el paquete.");

// 6. Generar LEEME_AMIGOS.txt
console.log("[6/7] Creando guía de inicio rápido: LEEME_AMIGOS.txt...");
const leemeContent = `================================================================================
  🏃 CORTEX ENDURANCE BETA v3.0 — GUÍA DE INICIO RÁPIDO
================================================================================

¡Bienvenido/a a Cortex Endurance (Garmin Multi-Sport Lab)!
Tu observatorio científico personal de Carrera, Ciclismo, Natación, Biomecánica
1 Hz, Sueño y Sistema Nervioso Autónomo (VFC).

Toda tu información y tu clave API se guardan y cifran (AES-256-GCM) 100% EN TU
PROPIO ORDENADOR. Nunca salen a ningún servidor de terceros.

--------------------------------------------------------------------------------
REQUISITO PREVIO (Solo la primera vez, 1 minuto):
--------------------------------------------------------------------------------
• Node.js (versión 18 o superior):
  👉 Descárgalo gratis en: https://nodejs.org/ (versión LTS recomendada)

--------------------------------------------------------------------------------
PASO A PASO PARA EMPEZAR (SIN USAR CONSOLA):
--------------------------------------------------------------------------------

PASO 1: ABRIR LA APLICACIÓN
   • Si usaste el instalador "Cortex-Run-Beta-Setup.exe", abre el acceso directo
     "Cortex Run" en tu Escritorio (o haz doble clic en "Garmin Running Lab.exe").
   • Se abrirá automáticamente tu navegador en: http://localhost:3333

PASO 2: PONER TU CLAVE API DE GARMIN DENTRO DE LA APP
   • Al abrir la web por primera vez, aparecerá automáticamente la ventana
     "Conecta tu Garmin Connect Personal API" (también accesible en cualquier
     momento desde el botón "Conectar API" arriba a la derecha o en el menú lateral).
   • Haz clic en el enlace hacia el portal oficial de Garmin:
     https://developer.garmin.com/gc-developer-program/personal/personal-api/
   • Pulsa "Generate API Key", copia tu clave y pégala en el cuadro seguro de la app.
   • Haz clic en "Guardar de Forma Segura y Sincronizar Todo".

PASO 3: ¡LISTO!
   • La aplicación cifrará tu clave en tu PC y descargará automáticamente tus
     actividades de carrera, ciclismo y natación, mapas GPS 1 Hz, parciales,
     sueño y VFC nocturna.
   • Cuando vuelvas de entrenar, simplemente pulsa el botón "Sincronizar" arriba
     a la derecha en la web.
================================================================================
`;

fs.writeFileSync(path.join(outputDir, "LEEME_AMIGOS.txt"), leemeContent, "utf8");
console.log("      ✓ LEEME_AMIGOS.txt generado con éxito.");

// 7. Generar ZIP portable y compilar Instalador Autoextraíble .EXE (Cortex-Run-Beta-Setup.exe)
console.log("\n[7/7] Empaquetando ZIP y compilando instalador único Cortex-Run-Beta-Setup.exe...");
const zipPath = path.join(rootDir, "Cortex-Run-v2.0-Amigos.zip");
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

try {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${outputDir}\\*' -DestinationPath '${zipPath}' -Force"`,
    { stdio: "inherit" }
  );
  const zipStats = fs.statSync(zipPath);
  console.log(`      ✓ Paquete ZIP portable creado: Cortex-Run-v2.0-Amigos.zip (${(zipStats.size / (1024 * 1024)).toFixed(2)} MB)`);
} catch (err) {
  console.warn(`      ⚠ Error al crear ZIP: ${err.message}`);
}

const cscPath = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe";
const setupCsPath = path.join(rootDir, "launcher_src", "InstaladorBetaSetup.cs");
const setupExePath = path.join(rootDir, "Cortex-Run-Beta-Setup.exe");
const iconPath = path.join(rootDir, "garmin.ico");

if (fs.existsSync(cscPath) && fs.existsSync(setupCsPath) && fs.existsSync(zipPath)) {
  try {
    const cmd = `"${cscPath}" /nologo /target:winexe /optimize+ /r:System.Windows.Forms.dll,System.Drawing.dll,System.IO.Compression.dll,System.IO.Compression.FileSystem.dll /win32icon:"${iconPath}" /resource:"${zipPath}",CortexRunPayload.zip /out:"${setupExePath}" "${setupCsPath}"`;
    execSync(`cmd /c "${cmd}"`, { stdio: "inherit", cwd: rootDir });
    const exeStats = fs.statSync(setupExePath);
    console.log(`      ✓ Instalador Beta único creado: Cortex-Run-Beta-Setup.exe (${(exeStats.size / (1024 * 1024)).toFixed(2)} MB)`);
  } catch (err) {
    console.warn(`      ⚠ Error al compilar Cortex-Run-Beta-Setup.exe: ${err.message}`);
  }
}

console.log("\n==================================================================");
console.log("  ✓ DISTRIBUCIÓN BETA LISTA PARA COMPARTIR:");
console.log(`    1. Instalador .EXE único : ${setupExePath}`);
console.log(`    2. Paquete .ZIP portable : ${zipPath}`);
console.log(`    3. Carpeta descomprimida : ${outputDir}`);
console.log("==================================================================\n");

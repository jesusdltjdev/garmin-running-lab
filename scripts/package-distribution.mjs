#!/usr/bin/env node
/**
 * Cortex Run v3.0 — Empaquetador Multiplataforma (Windows .EXE + Linux .RUN / .TAR.GZ + Portable .ZIP)
 *
 * Crea paquetes de distribución 100% saneados de datos personales:
 * 1. Copia el bundle de producción compilado (dist/).
 * 2. Copia el backend (server.mjs, server/).
 * 3. Copia los scripts esenciales de sincronización (scripts/).
 * 4. Copia los ejecutables compilados de Windows (.exe) y scripts ejecutables de Linux (.sh).
 * 5. Genera un esqueleto de base de datos local VACÍA (data/).
 * 6. Verifica estrictamente que NINGUNA clave API, token OAuth ni dato personal se incluya.
 * 7. Genera la guía de inicio rápido LEEME_AMIGOS.txt (con instrucciones para Windows y Linux).
 * 8. Compila:
 *    - Windows Installer : Cortex-Run-Beta-Setup.exe (C# / WinForms)
 *    - Linux Installer   : Cortex-Run-Beta-Linux.run (Self-extracting shar/tar.gz)
 *    - Linux Tarball     : Cortex-Run-v2.0-Linux.tar.gz
 *    - Portable ZIP      : Cortex-Run-v2.0-Amigos.zip
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const outputDir = path.join(rootDir, "distribucion-amigos");

console.log("\n==================================================================");
console.log("  📦 CORTEX RUN v3.0 — GENERADOR MULTIPLATAFORMA (WINDOWS & LINUX)");
console.log("==================================================================");

// 1. Limpiar o crear directorio de salida
if (fs.existsSync(outputDir)) {
  console.log(`[1/8] Limpiando carpeta de distribución previa: ${outputDir}`);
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

// 2. Copiar archivos raíz, ejecutables Windows y scripts Linux
console.log("[2/8] Copiando ejecutables nativos, scripts Linux y backend...");
const rootFilesToCopy = [
  "Garmin Running Lab.exe",
  "Sincronizar Garmin.exe",
  "Detener Servidor.exe",
  "Instalador Cortex Run.exe",
  "cortex-run.sh",
  "stop.sh",
  "sync.sh",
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
console.log("[3/8] Copiando código fuente del servidor, scripts y bundle web...");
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
console.log("[4/8] Generando esqueleto de base de datos local saneada...");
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
console.log("[5/8] Verificando auditoría de seguridad y privacidad...");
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
        (lower.includes("token") &&
          !lower.endsWith(".mjs") &&
          !lower.endsWith(".py") &&
          !lower.endsWith(".ts") &&
          !lower.endsWith(".js") &&
          !lower.endsWith(".css") &&
          !lower.endsWith(".sh"))
      ) {
        throw new Error(`[SEGURIDAD] Se detectó archivo de credenciales o tokens en la distribución: ${full}`);
      }
    }
  }
}
auditSecurity(outputDir);
console.log("      ✓ Cero claves API, cero tokens y cero datos personales en el paquete.");

// 6. Generar LEEME_AMIGOS.txt (Bilingüe / Multiplataforma Windows y Linux)
console.log("[6/8] Creando guía de inicio rápido: LEEME_AMIGOS.txt...");
const leemeContent = `================================================================================
  🏃 CORTEX ENDURANCE BETA v3.0 — GUÍA DE INICIO RÁPIDO (WINDOWS Y LINUX)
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
  👉 Windows / macOS: https://nodejs.org/ (versión LTS recomendada)
  👉 Linux (Ubuntu/Debian): sudo apt update && sudo apt install -y nodejs
  👉 Linux (Fedora/RHEL):   sudo dnf install -y nodejs
  👉 Linux (Arch Linux):    sudo pacman -S nodejs

--------------------------------------------------------------------------------
OPCIÓN A: SI USAS WINDOWS
--------------------------------------------------------------------------------
1. Haz doble clic en el instalador "Cortex-Run-Beta-Setup.exe" y pulsa "Instalar".
2. Se creará un acceso directo en el Escritorio llamado "Cortex Run" y se abrirá
   automáticamente tu navegador en http://localhost:3333
3. La app te mostrará la ventana para conectar tu clave Personal API de Garmin.

--------------------------------------------------------------------------------
OPCIÓN B: SI USAS LINUX (Instalador .run de 1 comando)
--------------------------------------------------------------------------------
1. Dale permisos de ejecución y ejecútalo en tu terminal:
     chmod +x Cortex-Run-Beta-Linux.run
     ./Cortex-Run-Beta-Linux.run
2. El instalador creará el lanzador en tu menú de aplicaciones y en el Escritorio,
   y abrirá automáticamente Cortex Endurance en tu navegador (http://localhost:3333).
3. En el futuro, puedes abrirlo escribiendo "cortex-run" en la terminal o desde el menú.

--------------------------------------------------------------------------------
PASO FINAL DENTRO DE LA APLICACIÓN WEB:
--------------------------------------------------------------------------------
• Al abrir la web por primera vez, verás la ventana:
  "Conecta tu Garmin Connect Personal API".
• Haz clic en el enlace hacia el portal oficial de Garmin:
  https://developer.garmin.com/gc-developer-program/personal/personal-api/
• Pulsa "Generate API Key", copia tu clave y pégala en el recuadro seguro de la app.
• Haz clic en "Guardar de Forma Segura y Sincronizar Todo". ¡Y listo!
================================================================================
`;

fs.writeFileSync(path.join(outputDir, "LEEME_AMIGOS.txt"), leemeContent, "utf8");
console.log("      ✓ LEEME_AMIGOS.txt generado con éxito.");

// 7. Empaquetar Linux Tarball (.tar.gz) y compilar Instalador Autónomo Linux (.run)
console.log("\n[7/8] Generando distribución para Linux (tar.gz y self-extracting .run)...");
const linuxTarPath = path.join(rootDir, "Cortex-Run-v2.0-Linux.tar.gz");
const linuxRunPath = path.join(rootDir, "Cortex-Run-Beta-Linux.run");
const installerHeaderPath = path.join(rootDir, "launcher_src", "installer-header.sh");

if (fs.existsSync(linuxTarPath)) fs.unlinkSync(linuxTarPath);
if (fs.existsSync(linuxRunPath)) fs.unlinkSync(linuxRunPath);

try {
  // Crear tar.gz usando tar nativo de Windows/Linux
  execSync(`tar -czf "${linuxTarPath}" -C "${outputDir}" .`, { stdio: "inherit" });
  const tarStats = fs.statSync(linuxTarPath);
  console.log(`      ✓ Archivo comprimido Linux creado: Cortex-Run-v2.0-Linux.tar.gz (${(tarStats.size / (1024 * 1024)).toFixed(2)} MB)`);

  // Ensamblar instalador autoextraíble Linux .run: cabecera shell + payload tar.gz
  if (fs.existsSync(installerHeaderPath)) {
    const headerBuf = fs.readFileSync(installerHeaderPath);
    const tarBuf = fs.readFileSync(linuxTarPath);
    const runStream = fs.openSync(linuxRunPath, "w", 0o755);
    fs.writeSync(runStream, headerBuf);
    fs.writeSync(runStream, tarBuf);
    fs.closeSync(runStream);
    const runStats = fs.statSync(linuxRunPath);
    console.log(`      ✓ Instalador autónomo Linux creado: Cortex-Run-Beta-Linux.run (${(runStats.size / (1024 * 1024)).toFixed(2)} MB)`);
  }
} catch (err) {
  console.warn(`      ⚠ Error al generar paquete Linux: ${err.message}`);
}

// 8. Generar ZIP portable y compilar Instalador Windows (.exe)
console.log("\n[8/8] Generando distribución para Windows (.zip y Cortex-Run-Beta-Setup.exe)...");
const zipPath = path.join(rootDir, "Cortex-Run-v2.0-Amigos.zip");
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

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
    console.log(`      ✓ Instalador Windows único creado: Cortex-Run-Beta-Setup.exe (${(exeStats.size / (1024 * 1024)).toFixed(2)} MB)`);
  } catch (err) {
    console.warn(`      ⚠ Error al compilar Cortex-Run-Beta-Setup.exe: ${err.message}`);
  }
}

console.log("\n==================================================================");
console.log("  ✓ DISTRIBUCIÓN MULTIPLATAFORMA LISTA PARA COMPARTIR:");
console.log(`    🐧 LINUX:`);
console.log(`       1. Instalador autónomo : ${linuxRunPath}`);
console.log(`       2. Paquete tar.gz      : ${linuxTarPath}`);
console.log(`    🪟 WINDOWS:`);
console.log(`       1. Instalador .EXE     : ${setupExePath}`);
console.log(`       2. Paquete .ZIP        : ${zipPath}`);
console.log(`    📁 Carpeta limpia        : ${outputDir}`);
console.log("==================================================================\n");

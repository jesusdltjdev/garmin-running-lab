import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function resolveGarminPython() {
  if (process.env.GARMIN_PYTHON_PATH && fs.existsSync(process.env.GARMIN_PYTHON_PATH)) {
    return process.env.GARMIN_PYTHON_PATH;
  }
  const directPys = [
    "C:\\Python314\\python.exe",
    "C:\\Python313\\python.exe",
    "C:\\Python312\\python.exe",
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python314", "python.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python313", "python.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Python", "Python312", "python.exe")
  ];
  for (const p of directPys) {
    if (fs.existsSync(p)) return p;
  }
  return "python";
}

function resolveTokenDir() {
  if (process.env.GARMIN_TOKEN_DIR && fs.existsSync(process.env.GARMIN_TOKEN_DIR)) {
    return process.env.GARMIN_TOKEN_DIR;
  }
  if (process.env.GARMINTOKENS && fs.existsSync(process.env.GARMINTOKENS)) {
    return process.env.GARMINTOKENS;
  }
  const userHome = process.env.USERPROFILE || process.env.HOME || "";
  const candidates = [
    path.join(userHome, ".garminconnect"),
    path.join(userHome, ".garmin_mcp_tokens"),
    path.join(userHome, ".garmin")
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      try {
        const files = fs.readdirSync(c);
        if (files.length > 0) return c;
      } catch {}
    }
  }
  return path.join(userHome, ".garminconnect");
}

const pyExe = resolveGarminPython();
const tokenDir = resolveTokenDir();

console.log("[INFO] Motor Python:", pyExe);
console.log("[INFO] Directorio de credenciales:", tokenDir);

const pythonSnippet = `
import sys
from garminconnect import Garmin

try:
    client = Garmin()
    client.login(r"""${tokenDir}""")
    name = client.get_full_name()
    print(f"[OK] Sesión verificada para atleta: {name}")
    try:
        acts = client.get_activities(0, 1)
        if acts:
            last = acts[0]
            print(f"[INFO] Última actividad en la nube: {last.get('activityName')} ({last.get('startTimeLocal')})")
    except Exception as e:
        pass
    sys.exit(0)
except Exception as exc:
    print(f"[ERROR] Error validando sesión: {exc}", file=sys.stderr)
    sys.exit(1)
`;

const child = spawn(pyExe, ["-c", pythonSnippet], {
  env: { ...process.env, PYTHONIOENCODING: "utf-8" },
  stdio: ["inherit", "inherit", "inherit"]
});

child.on("exit", (code) => {
  if (code === 0) {
    console.log("\n[EXITO] ¡Tu cuenta de Garmin Connect está autenticada y lista para sincronizar!");
    process.exit(0);
  } else {
    console.error("\n[ERROR] No se pudo autenticar. Comprueba la conexión a internet o tus credenciales.");
    process.exit(1);
  }
});

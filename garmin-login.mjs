import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveTokenDir, getCandidateTokenDirs, rootDir, STANDARD_TOKEN_LOCATIONS } from "./server/token-resolver.mjs";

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

const pyExe = resolveGarminPython();
const tokenDir = resolveTokenDir();
const candidates = getCandidateTokenDirs().map(c => c.dir);

console.log("[INFO] Motor Python:", pyExe);
console.log("[INFO] Directorio principal de credenciales:", tokenDir);
console.log("[INFO] Candidatos detectados:", candidates.length > 0 ? candidates.join(", ") : "Ninguno previo");

const pythonSnippet = `
import sys, os
from pathlib import Path
from garminconnect import Garmin

email = os.environ.get("GARMIN_EMAIL")
password = os.environ.get("GARMIN_PASSWORD")
root_dir = Path(r"""${rootDir}""")
targets = [
    root_dir / ".garmin_tokens",
    Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "") / ".garmin_mcp_tokens",
    Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "") / ".garminconnect",
]

def mirror(client):
    for t in targets:
        try:
            t.mkdir(parents=True, exist_ok=True)
            client.client.dump(str(t))
            print(f"[SYNC] Tokens replicados a: {t}")
        except Exception as e:
            print(f"[WARN] No se pudo replicar a {t}: {e}", file=sys.stderr)

try:
    if email and password:
        print("[INFO] Autenticando con credenciales interactivas (email/password)...")
        client = Garmin(email, password)
        client.login()
        name = client.get_full_name()
        print(f"[OK] ¡Autenticación exitosa para atleta: {name}!")
        mirror(client)
        sys.exit(0)

    # Probar candidatos en orden de fecha más reciente
    cand_dirs = [r"""${tokenDir}"""]
    user_home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
    extras = [
        root_dir / ".garmin_tokens",
        user_home / ".garmin_mcp_tokens",
        user_home / ".garminconnect",
    ]
    for ex in extras:
        s = str(ex)
        if s not in cand_dirs and ex.exists():
            cand_dirs.append(s)

    authenticated = False
    for cdir in cand_dirs:
        try:
            print(f"[INFO] Probando sesión OAuth en: {cdir}")
            client = Garmin()
            client.login(cdir)
            name = client.get_full_name()
            print(f"[OK] Sesión verificada para atleta: {name}")
            try:
                acts = client.get_activities(0, 1)
                if acts:
                    last = acts[0]
                    print(f"[INFO] Última actividad en la nube: {last.get('activityName')} ({last.get('startTimeLocal')})")
            except Exception:
                pass
            mirror(client)
            authenticated = True
            break
        except Exception as exc:
            print(f"[WARN] Error en {cdir}: {str(exc)[:100]}", file=sys.stderr)

    if not authenticated:
        print("[ERROR] No se pudo autenticar con ningún token guardado.", file=sys.stderr)
        sys.exit(1)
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

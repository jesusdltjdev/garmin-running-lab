#!/usr/bin/env python3
"""
Cortex Run v2.0 — Asistente de Bienvenida y Configuración Inicial (Onboarding Wizard)

Guía a nuevos usuarios o amigos para:
1. Validar entorno local (Python, paquetes y Node.js).
2. Solicitar de forma segura sus credenciales de Garmin Connect (contraseña enmascarada).
3. Gestionar desafío 2FA/MFA de 6 dígitos si está activado en su cuenta.
4. Guardar tokens OAuth autorizados en las rutas estándar (sin guardar la contraseña en texto plano).
5. Crear y estructurar la base de datos local vacía y aislada (data/).
6. Ejecutar la sincronización inicial de los últimos 30 días.
7. Lanzar el servidor o ejecutable y abrir el navegador web.
"""

from __future__ import annotations

import getpass
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

# Configurar salida UTF-8 en consola de Windows
if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
DATA_DIR = ROOT_DIR / "data"


def print_banner() -> None:
    print("\n" + "=" * 70)
    print("  🏃 CORTEX RUN v2.0 — ASISTENTE DE BIENVENIDA Y CONFIGURACIÓN")
    print("=" * 70)
    print("  Bienvenido/a a Cortex Run, tu laboratorio personal de ciencia deportiva.")
    print("  Este asistente configurará tu entorno local en 1 solo paso:")
    print("   • Conectará tu cuenta de Garmin Connect de forma 100% privada.")
    print("   • Guardará tokens OAuth autorizados (tu contraseña NUNCA se guarda en disco).")
    print("   • Creará tu base de datos local aislada en tu equipo.")
    print("   • Sincronizará tus primeras actividades y métricas de salud.")
    print("=" * 70 + "\n")


def check_and_install_garminconnect() -> bool:
    try:
        import garminconnect  # noqa: F401
        return True
    except ImportError:
        print("[INFO] Instalando librería requerida 'garminconnect'...")
        try:
            subprocess.check_call(
                [sys.executable, "-m", "pip", "install", "--quiet", "garminconnect"],
                cwd=str(ROOT_DIR),
            )
            print("[OK] Librería 'garminconnect' instalada correctamente.\n")
            return True
        except Exception as e:
            print(f"[ERROR] No se pudo instalar 'garminconnect': {e}")
            print("Por favor, ejecuta manualmente: pip install garminconnect")
            return False


def check_node_environment() -> str | None:
    # 1. Comprobar si node está en PATH
    node_cmd = shutil.which("node")
    if node_cmd:
        return node_cmd

    # 2. Rutas estándar en Windows
    candidates = [
        r"C:\Program Files\nodejs\node.exe",
        r"C:\Program Files (x86)\nodejs\node.exe",
        str(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "nodejs" / "node.exe"),
        str(Path(os.environ.get("APPDATA", "")) / "npm" / "node.exe"),
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def init_database_skeleton() -> None:
    print("[1/4] Inicializando directorios de base de datos local...")
    dirs = [
        DATA_DIR / "activities",
        DATA_DIR / "streams",
        DATA_DIR / "daily",
        DATA_DIR / "athlete",
    ]
    for d in dirs:
        d.mkdir(parents=True, exist_ok=True)

    # Catálogo maestro de actividades
    catalog_path = DATA_DIR / "activities" / "_index.json"
    if not catalog_path.exists():
        catalog_path.write_text("[]\n", encoding="utf-8")

    # Sync state
    sync_state_path = DATA_DIR / "sync_state.json"
    if not sync_state_path.exists():
        sync_state_path.write_text(
            json.dumps(
                {
                    "last_synced_at": None,
                    "athlete_id": None,
                    "total_activities": 0,
                    "updated_by": "onboarding_wizard",
                },
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

    # Perfiles del atleta
    athlete_profile = DATA_DIR / "athlete" / "profile.json"
    if not athlete_profile.exists():
        athlete_profile.write_text("{}\n", encoding="utf-8")

    athlete_records = DATA_DIR / "athlete" / "records.json"
    if not athlete_records.exists():
        athlete_records.write_text("{}\n", encoding="utf-8")

    athlete_workouts = DATA_DIR / "athlete" / "workouts.json"
    if not athlete_workouts.exists():
        athlete_workouts.write_text("[]\n", encoding="utf-8")

    # CSV Histórico diario
    history_csv = DATA_DIR / "history.csv"
    if not history_csv.exists():
        header = (
            "date,rhr,hrv_rmssd,sleep_hours,sleep_score,stress_avg,"
            "body_battery_max,body_battery_min,activity_count,total_distance_km,"
            "total_duration_min,training_load,acute_load,chronic_load,load_ratio,day_type\n"
        )
        history_csv.write_text(header, encoding="utf-8")

    print("      ✓ Estructura de base de datos creada en: data/\n")


def authenticate_garmin() -> tuple[str, str]:
    from garminconnect import Garmin

    print("[2/4] Autenticación con Garmin Connect:")
    print("      (Tus credenciales se usarán ÚNICAMENTE para obtener tokens autorizados")
    print("       y NUNCA se guardarán en ningún archivo de texto).\n")

    email = ""
    while not email:
        email = input("  » Correo electrónico de Garmin Connect: ").strip()
        if not email:
            print("    [!] El correo electrónico no puede estar vacío.")

    password = ""
    while not password:
        password = getpass.getpass("  » Contraseña de Garmin Connect (no se mostrará): ").strip()
        if not password:
            print("    [!] La contraseña no puede estar vacía.")

    def prompt_mfa() -> str:
        print("\n  [2FA / Verificación en dos pasos]")
        print("  Garmin ha enviado un código de verificación por SMS o Email.")
        code = ""
        while not code:
            code = input("  » Introduce el código de 6 dígitos: ").strip()
        return code

    print("\n[INFO] Conectando con los servidores seguros de Garmin...")
    try:
        garmin = Garmin(email=email, password=password, prompt_mfa=prompt_mfa)
        
        user_home = Path(os.environ.get("USERPROFILE") or os.environ.get("HOME") or "")
        token_dir = user_home / ".garminconnect"
        token_dir.mkdir(parents=True, exist_ok=True)

        garmin.login(tokenstore=str(token_dir))

        # Replicar a rutas alternativas estándar
        targets = [
            ROOT_DIR / ".garmin_tokens",
            user_home / ".garmin_mcp_tokens",
        ]
        for t in targets:
            try:
                t.mkdir(parents=True, exist_ok=True)
                if hasattr(garmin, "client") and hasattr(garmin.client, "dump"):
                    garmin.client.dump(str(t))
            except Exception:
                pass

        try:
            full_name = garmin.get_full_name() or "Atleta"
        except Exception:
            full_name = "Atleta"

        print(f"\n      ✓ ¡Autenticación completada con éxito!")
        print(f"      ✓ Atleta detectado: {full_name}")
        print(f"      ✓ Tokens autorizados guardados en: {token_dir}\n")

        # Limpiar contraseña de memoria
        del password
        return email, full_name

    except Exception as exc:
        err_msg = str(exc)
        print(f"\n[ERROR] Falló la autenticación con Garmin Connect: {err_msg}")
        if "401" in err_msg or "unauthorized" in err_msg.lower():
            print("Verifica que tu correo y contraseña sean correctos en https://connect.garmin.com")
        elif "429" in err_msg or "too many" in err_msg.lower():
            print("Garmin ha limitado temporalmente las peticiones. Por favor, espera 5-10 minutos.")
        sys.exit(1)


def trigger_initial_sync(node_exe: str, limit: int = 30) -> None:
    print(f"[3/4] Sincronización inicial de datos (últimos {limit} días)...")
    sync_script = ROOT_DIR / "scripts" / "sync-incremental.mjs"

    if not sync_script.exists():
        print(f"[WARN] No se encontró el script {sync_script}. Omitiendo sincronización.")
        return

    cmd = [node_exe, str(sync_script), str(limit)]
    print(f"      Ejecutando: node scripts/sync-incremental.mjs {limit}\n")
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(ROOT_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if proc.stdout:
            for line in proc.stdout:
                line_str = line.strip()
                if line_str:
                    print(f"      {line_str}")
        proc.wait()
        if proc.returncode == 0:
            print("\n      ✓ Sincronización inicial finalizada con éxito.\n")
        else:
            print(f"\n      [WARN] La sincronización terminó con código {proc.returncode}.\n")
    except Exception as e:
        print(f"[WARN] No se pudo ejecutar la sincronización automática: {e}\n")


def launch_app(node_exe: str) -> None:
    print("[4/4] Iniciando Cortex Run...")
    launcher_exe = ROOT_DIR / "Garmin Running Lab.exe"

    if launcher_exe.exists() and sys.platform == "win32":
        print(f"      Lanzando ejecutable nativo: {launcher_exe.name}")
        try:
            subprocess.Popen([str(launcher_exe)], cwd=str(ROOT_DIR))
            print("      ✓ Cortex Run se ha iniciado correctamente.")
            return
        except Exception as e:
            print(f"      [INFO] Falló al lanzar {launcher_exe.name} ({e}), iniciando servidor Node...")

    server_script = ROOT_DIR / "server.mjs"
    if server_script.exists():
        print("      Iniciando servidor local (server.mjs)...")
        try:
            subprocess.Popen([node_exe, str(server_script)], cwd=str(ROOT_DIR))
            time.sleep(1.5)
            # Abrir navegador
            import webbrowser
            webbrowser.open("http://localhost:3333")
            print("      ✓ Servidor activo en http://localhost:3333 (abierto en navegador).")
        except Exception as e:
            print(f"[ERROR] No se pudo iniciar el servidor local: {e}")


def main() -> None:
    print_banner()

    # 1. Comprobar Python y paquetes
    if not check_and_install_garminconnect():
        input("\nPresione ENTER para salir...")
        sys.exit(1)

    # 2. Comprobar Node.js
    node_exe = check_node_environment()
    if not node_exe:
        print("[ERROR] No se encontró Node.js en este equipo.")
        print("Cortex Run requiere Node.js (versión 18 o superior) para ejecutar su servidor local.")
        print("Por favor, descárgalo e instálalo gratis desde: https://nodejs.org/")
        input("\nPresione ENTER para salir...")
        sys.exit(1)
    else:
        print(f"[OK] Node.js detectado: {node_exe}\n")

    # 3. Inicializar directorios limpios de base de datos
    init_database_skeleton()

    # 4. Autenticar credenciales
    email, full_name = authenticate_garmin()

    # 5. Sincronización inicial
    trigger_initial_sync(node_exe, limit=30)

    # 6. Lanzar la aplicación
    launch_app(node_exe)

    print("\n" + "=" * 70)
    print(f"  ✓ ¡CONFIGURACIÓN COMPLETADA! DISFRUTA DE CORTEX RUN, {full_name.upper()}.")
    print("=" * 70)
    print("  Puedes iniciar Cortex Run en cualquier momento haciendo doble clic")
    print("  sobre 'Garmin Running Lab.exe'.")
    print("=" * 70 + "\n")

    input("Presiona ENTER para cerrar este asistente...")


if __name__ == "__main__":
    main()

#!/usr/bin/env bash
# ==============================================================================
# Cortex Endurance Beta v3.0 — Instalador Autónomo para Linux (.run)
# ==============================================================================
set -e

# Extraer argumentos
TARGET_DIR=""
AUTO_LAUNCH=1
SILENT=0

while [[ $# -gt 0 ]]; do
    case "$1" in
        --prefix|-d)
            TARGET_DIR="$2"
            shift 2
            ;;
        --no-launch)
            AUTO_LAUNCH=0
            shift
            ;;
        --silent|-s)
            SILENT=1
            shift
            ;;
        --help|-h)
            echo "Uso: $0 [--prefix <directorio>] [--no-launch] [--silent]"
            exit 0
            ;;
        *)
            TARGET_DIR="$1"
            shift
            ;;
    esac
done

if [ -z "$TARGET_DIR" ]; then
    TARGET_DIR="$HOME/.local/share/cortex-run"
fi

if [ "$SILENT" -eq 0 ]; then
    echo "=================================================================="
    echo "  🏃 CORTEX ENDURANCE v3.0 — INSTALADOR BETA LINUX"
    echo "=================================================================="
    echo "  Observatorio Local-First de Carrera, Ciclismo, Natación y Salud."
    echo "  Tu clave Garmin Personal API se cifra localmente (AES-256-GCM)."
    echo "=================================================================="
    echo ""
    echo "📁 Carpeta de instalación: $TARGET_DIR"
fi

# 1. Comprobar Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "❌ [ERROR] Node.js no está instalado en este equipo."
    echo "   Cortex Endurance requiere Node.js (versión 18 o superior)."
    echo "   Por favor, instálalo con tu gestor de paquetes:"
    echo "   👉 Ubuntu/Debian: sudo apt update && sudo apt install -y nodejs"
    echo "   👉 Fedora/RHEL:   sudo dnf install -y nodejs"
    echo "   👉 Arch Linux:    sudo pacman -S nodejs"
    echo "   👉 O desde:       https://nodejs.org/"
    exit 1
fi

NODE_MAJOR=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_MAJOR" -lt 18 ]; then
    echo "⚠️  [AVISO] Se detectó Node.js v$(node -v). Se recomienda versión 18 o superior."
fi

# 2. Encontrar el inicio del archivo tar.gz binario embebido
ARCHIVE_LINE=$(awk '/^__PAYLOAD_ARCHIVE_BEGINS_HERE__/ {print NR + 1; exit 0; }' "$0")
if [ -z "$ARCHIVE_LINE" ]; then
    echo "❌ [ERROR] No se encontró el archivo de datos embebido en este instalador."
    exit 1
fi

# 3. Preparar directorio y preservar datos si ya existía instalación previa
mkdir -p "$TARGET_DIR"

if [ "$SILENT" -eq 0 ]; then
    echo "📦 Extrayendo archivos de Cortex Endurance Beta..."
fi

# Descomprimir saltando la cabecera del script
tail -n +"$ARCHIVE_LINE" "$0" | tar -xz -C "$TARGET_DIR" --skip-old-files 2>/dev/null || \
tail -n +"$ARCHIVE_LINE" "$0" | tar -xz -C "$TARGET_DIR"

# Asegurar permisos de ejecución en scripts
chmod +x "$TARGET_DIR"/*.sh "$TARGET_DIR"/scripts/*.mjs 2>/dev/null || true

# 4. Crear lanzador .desktop para el menú de aplicaciones y escritorio de Linux
DESKTOP_DIR="$HOME/.local/share/applications"
mkdir -p "$DESKTOP_DIR"

ICON_PATH="$TARGET_DIR/dist/garmin.ico"
if [ ! -f "$ICON_PATH" ]; then
    ICON_PATH="$TARGET_DIR/garmin.ico"
fi

cat <<EOF > "$DESKTOP_DIR/cortex-run.desktop"
[Desktop Entry]
Version=1.0
Type=Application
Name=Cortex Endurance
Comment=Observatorio Científico de Carrera, Ciclismo, Natación y Salud Garmin
Exec="$TARGET_DIR/cortex-run.sh"
Icon=$ICON_PATH
Terminal=false
Categories=Sports;Utility;Science;
StartupNotify=true
EOF
chmod +x "$DESKTOP_DIR/cortex-run.desktop"

# Copiar también al Escritorio si existe la carpeta ~/Desktop o ~/Escritorio
if [ -d "$HOME/Desktop" ]; then
    cp "$DESKTOP_DIR/cortex-run.desktop" "$HOME/Desktop/cortex-run.desktop" 2>/dev/null || true
    chmod +x "$HOME/Desktop/cortex-run.desktop" 2>/dev/null || true
elif [ -d "$HOME/Escritorio" ]; then
    cp "$DESKTOP_DIR/cortex-run.desktop" "$HOME/Escritorio/cortex-run.desktop" 2>/dev/null || true
    chmod +x "$HOME/Escritorio/cortex-run.desktop" 2>/dev/null || true
fi

# 5. Crear enlace simbólico en ~/.local/bin para ejecutar 'cortex-run' desde cualquier terminal
LOCAL_BIN="$HOME/.local/bin"
mkdir -p "$LOCAL_BIN"
ln -sf "$TARGET_DIR/cortex-run.sh" "$LOCAL_BIN/cortex-run"

if [ "$SILENT" -eq 0 ]; then
    echo "✅ [OK] Instalación completada con éxito."
    echo ""
    echo "🚀 Puedes iniciar la app de cualquiera de estas formas:"
    echo "   1. Desde el menú de aplicaciones de tu sistema (busca 'Cortex Endurance')."
    echo "   2. Escribiendo 'cortex-run' en tu terminal."
    echo "   3. Ejecutando: $TARGET_DIR/cortex-run.sh"
    echo ""
fi

# 6. Lanzar la aplicación si está habilitado
if [ "$AUTO_LAUNCH" -eq 1 ]; then
    if [ "$SILENT" -eq 0 ]; then
        echo "🌐 Abriendo Cortex Endurance en tu navegador..."
    fi
    "$TARGET_DIR/cortex-run.sh"
fi

exit 0

__PAYLOAD_ARCHIVE_BEGINS_HERE__

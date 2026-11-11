#!/usr/bin/env bash
# ==============================================================================
# Cortex Endurance Beta v3.0 — Lanzador / Launcher para Linux y macOS
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-3333}"

echo "=================================================================="
echo "  🏃 CORTEX ENDURANCE v3.0 — GARMIN MULTI-SPORT LAB (LINUX)"
echo "=================================================================="

# 1. Comprobar Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "❌ [ERROR] Node.js no está instalado o no está en el PATH."
    echo "   Por favor, instala Node.js (versión 18 o superior):"
    echo "   👉 En Ubuntu/Debian: sudo apt update && sudo apt install -y nodejs"
    echo "   👉 O desde: https://nodejs.org/"
    exit 1
fi

NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VER" -lt 18 ]; then
    echo "⚠️  [AVISO] Se detectó Node.js v$(node -v). Se recomienda versión 18+."
fi

# 2. Comprobar si el servidor ya está activo en el puerto
if command -v lsof >/dev/null 2>&1; then
    if lsof -i :"$PORT" >/dev/null 2>&1; then
        echo "ℹ️  [INFO] Cortex Endurance ya se está ejecutando en el puerto $PORT."
    else
        echo "🚀 [INFO] Iniciando servidor Cortex Endurance en segundo plano..."
        nohup node server.mjs > /dev/null 2>&1 &
        sleep 1.2
    fi
else
    # Fallback si no está lsof
    echo "🚀 [INFO] Iniciando servidor Cortex Endurance en segundo plano..."
    nohup node server.mjs > /dev/null 2>&1 &
    sleep 1.2
fi

# 3. Abrir en el navegador por defecto
URL="http://localhost:$PORT"
echo "🌐 [INFO] Abriendo en el navegador: $URL"

if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
elif command -v sensible-browser >/dev/null 2>&1; then
    sensible-browser "$URL" >/dev/null 2>&1 || true
elif command -v open >/dev/null 2>&1; then
    open "$URL" >/dev/null 2>&1 || true
else
    echo "ℹ️  Abre manualmente en tu navegador: $URL"
fi

echo "✅ [OK] Servidor activo. Para detenerlo, ejecuta ./stop.sh"
echo "=================================================================="

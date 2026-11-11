#!/usr/bin/env bash
# ==============================================================================
# Cortex Endurance Beta v3.0 — Detener servidor en Linux y macOS
# ==============================================================================
PORT="${PORT:-3333}"

echo "🛑 Deteniendo Cortex Endurance en el puerto $PORT..."

STOPPED=0

# Intentar por lsof
if command -v lsof >/dev/null 2>&1; then
    PIDS=$(lsof -ti :"$PORT" 2>/dev/null || true)
    if [ -n "$PIDS" ]; then
        kill -9 $PIDS 2>/dev/null || true
        STOPPED=1
    fi
fi

# Intentar por fuser si no se detuvo
if [ "$STOPPED" -eq 0 ] && command -v fuser >/dev/null 2>&1; then
    fuser -k "$PORT/tcp" >/dev/null 2>&1 && STOPPED=1 || true
fi

# Intentar por pkill buscando server.mjs
pkill -f "node.*server\.mjs" 2>/dev/null && STOPPED=1 || true

echo "✅ Servidor detenido correctamente."

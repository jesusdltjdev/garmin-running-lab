#!/usr/bin/env bash
# ==============================================================================
# Cortex Endurance Beta v3.0 — Sincronización manual en Linux / macOS
# ==============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1; then
    echo "❌ [ERROR] Node.js no está instalado."
    exit 1
fi

echo "=================================================================="
echo "  🔄 CORTEX ENDURANCE — SINCRONIZACIÓN GARMIN CONNECT"
echo "=================================================================="

LIMIT="${1:-40}"
node scripts/sync-incremental.mjs "$LIMIT"
